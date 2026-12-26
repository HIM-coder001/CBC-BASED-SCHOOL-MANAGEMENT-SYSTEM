import test, { before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import ExcelJS from "exceljs";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "integration-test-secret-0123456789abcdef";

const calls = [];
const handlers = new Map();
const rawWrites = [];

const defaultResult = (method) => {
  switch (method) {
    case "findMany": return [];
    case "groupBy": return [];
    case "count": return 0;
    case "updateMany":
    case "deleteMany": return { count: 0 };
    case "findUnique":
    case "findFirst": return null;
    default: return {};
  }
};

const txMock = {
  $executeRawUnsafe: async (sql, ...params) => {
    rawWrites.push({ sql, params });
    return 1;
  },
};

const prismaMock = new Proxy({}, {
  get: (_target, model) => {
    if (typeof model !== "string") return undefined;
    if (model === "$transaction") {
      return async (operations) => {
        if (typeof operations === "function") return operations(txMock);
        return Promise.all(operations);
      };
    }
    return new Proxy({}, {
      get: (_t, method) => {
        if (typeof method !== "string") return undefined;
        return async (args) => {
          calls.push({ model, method, args });
          const handler = handlers.get(`${model}.${method}`);
          return handler ? handler(args) : defaultResult(method);
        };
      },
    });
  },
});

mock.module("../prisma/client.js", { defaultExport: prismaMock });

const { default: app } = await import("../src/app.js");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await once(server, "close");
  mock.restoreAll();
});

beforeEach(() => {
  calls.length = 0;
  handlers.clear();
  rawWrites.length = 0;
});

const tokenFor = (user) => jwt.sign(
  { id: user.id, role: user.role, schoolId: user.schoolId },
  process.env.JWT_SECRET,
  { expiresIn: "15m", issuer: "schoolhub-api", audience: "schoolhub-client" }
);

const activeSubscription = (schoolId) => ({
  schoolId,
  plan: "SHULE",
  trialEndsAt: null,
  periodStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
  periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  graceDays: 7,
});

const teacher = { id: 2, role: "TEACHER", schoolId: 1, fullName: "Teacher", email: "t@a.test" };

const setupAuth = (user) => {
  handlers.set("user.findUnique", () => user);
  handlers.set("schoolSubscription.findUnique", () => activeSubscription(user.schoolId));
};

const setupMarksContext = () => {
  handlers.set("class.findFirst", () => ({ id: 7, name: "Grade 1 East", grade: "Grade 1", stream: "East" }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Jane Doe", admissionNo: "ADM-001" },
    { id: 12, fullName: "John Kim", admissionNo: "ADM-002" },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 1, name: "English", grade: "1" },
    { id: 2, name: "Kiswahili", grade: "1" },
    { id: 3, name: "Mathematics", grade: "1" },
  ]);
};

const authHeaders = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

test("marks template download includes grade learning areas and existing levels", async () => {
  setupAuth(teacher);
  setupMarksContext();
  handlers.set("assessment.findMany", () => [
    { studentId: 11, learningAreaId: 1, score: "ME1" },
  ]);

  const res = await fetch(
    `${baseUrl}/api/v1/assessments/import/template?classId=7&term=${encodeURIComponent("Term 1")}&year=2026`,
    { headers: authHeaders(teacher) }
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /spreadsheetml/);
  assert.match(res.headers.get("content-disposition"), /marks-template-Grade-1-East-Term-1-2026\.xlsx/);

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(await res.arrayBuffer()));
  const sheet = workbook.getWorksheet("Marks");
  assert.ok(sheet);
  assert.deepEqual(sheet.getRow(1).values.slice(1), [
    "Admission No", "Student Name", "English", "Kiswahili", "Mathematics",
  ]);
  assert.deepEqual(sheet.getRow(2).values.slice(1), ["ADM-001", "Jane Doe", "ME1", "", ""]);
  assert.deepEqual(sheet.getRow(3).values.slice(1), ["ADM-002", "John Kim", "", "", ""]);
  assert.ok(workbook.getWorksheet("Instructions"));
});

test("marks import upserts valid rows, updates existing marks, and reports row errors", async () => {
  setupAuth(teacher);
  setupMarksContext();
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Jane Doe", admissionNo: "ADM-001" },
    { id: 12, fullName: "John Kim", admissionNo: "ADM-002" },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, learningAreaId: 1 },
  ]);

  const csv = [
    "Admission No,Student Name,English,Kiswahili,Mathematics",
    "ADM-001,Jane Doe,EE1,ME2,AE1",
    "adM-002,John Kim,ZZ9,EE1,",
    "ADM-999,Ghost Learner,EE1,,",
  ].join("\n");
  const form = new FormData();
  form.append("file", new Blob([csv], { type: "text/csv" }), "marks.csv");

  const res = await fetch(
    `${baseUrl}/api/v1/assessments/import?classId=7&term=${encodeURIComponent("Term 1")}&year=2026`,
    { method: "POST", headers: authHeaders(teacher), body: form }
  );
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.data.total, 3);
  assert.equal(body.data.created, 2);
  assert.equal(body.data.updated, 1);
  assert.equal(body.data.errorCount, 2);
  assert.equal(body.data.errors[0].row, 3);
  assert.match(body.data.errors[0].message, /Invalid level "ZZ9"/);
  assert.equal(body.data.errors[1].row, 4);
  assert.match(body.data.errors[1].message, /ADM-999.*not enrolled/);

  assert.equal(rawWrites.length, 1);
  assert.match(rawWrites[0].sql, /INSERT INTO Assessment/);
  assert.deepEqual(rawWrites[0].params, [
    11, 1, "EE1", "Term 1", 2026,
    11, 2, "ME2", "Term 1", 2026,
    11, 3, "AE1", "Term 1", 2026,
  ]);
});

test("marks import rejects unknown column headings before writing", async () => {
  setupAuth(teacher);
  setupMarksContext();

  const form = new FormData();
  form.append(
    "file",
    new Blob(["Admission No,Student Name,Maths\nADM-001,Jane Doe,EE1\n"], { type: "text/csv" }),
    "marks.csv"
  );
  const res = await fetch(
    `${baseUrl}/api/v1/assessments/import?classId=7&term=${encodeURIComponent("Term 1")}&year=2026`,
    { method: "POST", headers: authHeaders(teacher), body: form }
  );
  const body = await res.json();
  assert.equal(res.status, 400);
  assert.match(body.message, /Unrecognized column: Maths/);
  assert.equal(rawWrites.length, 0);
});

test("marks import rejects files that are not xlsx or csv", async () => {
  setupAuth(teacher);
  setupMarksContext();

  const form = new FormData();
  form.append("file", new Blob(["hello"], { type: "text/plain" }), "marks.txt");
  const res = await fetch(
    `${baseUrl}/api/v1/assessments/import?classId=7&term=${encodeURIComponent("Term 1")}&year=2026`,
    { method: "POST", headers: authHeaders(teacher), body: form }
  );
  assert.equal(res.status, 400);
  assert.match(await res.text(), /File type not allowed/);
});
