import test, { before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import jwt from "jsonwebtoken";
import { CBC_CURRICULUM } from "../src/data/cbcCurriculum.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "integration-test-secret-0123456789abcdef";

const calls = [];
const handlers = new Map();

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

const prismaMock = new Proxy({}, {
  get: (_target, model) => {
    if (typeof model !== "string") return undefined;
    if (model === "$transaction") {
      return async (arg) => (typeof arg === "function" ? arg(prismaMock) : Promise.all(arg));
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
const { rotateRefreshToken, appendCookie } = await import("../src/utils/session.js");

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
});

const tokenFor = (user) => jwt.sign(
  { id: user.id, role: user.role, schoolId: user.schoolId },
  process.env.JWT_SECRET,
  { expiresIn: "15m", issuer: "schoolhub-api", audience: "schoolhub-client" }
);

const activeSubscription = (schoolId, plan = "SHULE", overrides = {}) => ({
  schoolId,
  plan,
  trialEndsAt: null,
  periodStart: new Date(Date.now() - 24 * 60 * 60 * 1000),
  periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  graceDays: 7,
  ...overrides,
});

const api = async (path, { user, method = "GET", body } = {}) => {
  if (user) {
    handlers.set("user.findUnique", () => user);
    if (!handlers.has("schoolSubscription.findUnique")) {
      handlers.set("schoolSubscription.findUnique", () => activeSubscription(user.schoolId));
    }
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(user ? { Authorization: `Bearer ${tokenFor(user)}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return response;
};

const callsFor = (model, method) => calls.filter((c) => c.model === model && c.method === method);

const admin = { id: 1, role: "ADMIN", schoolId: 1, fullName: "Admin", email: "admin@a.test" };

test("dashboard analytics are scoped to the caller's school", async () => {
  const res = await api("/api/v1/analytics/dashboard", { user: admin });
  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("student", "count")[0].args.where, { schoolId: 1 });
  assert.deepEqual(callsFor("teacher", "count")[0].args.where, { schoolId: 1 });
  assert.deepEqual(callsFor("assessment", "findMany")[0].args.where.student, { schoolId: 1 });
  assert.deepEqual(callsFor("attendance", "findMany")[0].args.where.student, { schoolId: 1 });
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, { student: { schoolId: 1 } });
  assert.equal(callsFor("feePayment", "groupBy").length, 0);
});

test("dashboard analytics fee totals come from the invoice ledger for the selected period", async () => {
  handlers.set("feeInvoice.findMany", () => [
    { amountDue: 2000, amountPaid: 1000, status: "PARTIAL" },
    { amountDue: 1000, amountPaid: 500, status: "UNPAID" },
    { amountDue: 3000, amountPaid: 3000, status: "PAID" },
  ]);
  const res = await api("/api/v1/analytics/dashboard?term=Term%202&year=2026", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, {
    student: { schoolId: 1 },
    term: "2",
    year: 2026,
  });
  assert.equal(body.data.feeTotals.expected, 6000);
  assert.equal(body.data.feeTotals.collected, 4500);
  assert.equal(body.data.feeTotals.outstanding, 1500);
  assert.equal(body.data.feeTotals.pending, 1500);
  assert.equal(body.data.feeTotals.collectionRate, 75);
  assert.equal(body.data.feeTotals.unpaidInvoices, 2);
});

test("analytics fee periods are school-scoped and expose ledger totals", async () => {
  handlers.set("feeInvoice.groupBy", () => [
    { year: 2027, term: "1", _sum: { amountDue: 504000, amountPaid: 21000 }, _count: 24 },
    { year: 2027, term: "3", _sum: { amountDue: 252000, amountPaid: 0 }, _count: 12 },
  ]);
  const res = await api("/api/v1/analytics/fee-periods", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(callsFor("feeInvoice", "groupBy")[0].args.where, { student: { schoolId: 1 } });
  const termOne = body.data.find((period) => period.year === 2027 && period.term === "1");
  assert.deepEqual(termOne, {
    year: 2027,
    term: "1",
    count: 24,
    expected: 504000,
    collected: 21000,
    outstanding: 483000,
  });
});

test("admin dashboard summary defaults to the active ledger period", async () => {
  handlers.set("academicYear.findMany", () => [
    {
      id: 1,
      year: 2026,
      isCurrent: true,
      terms: [{ id: 1, name: "Term 2", startDate: new Date("2027-01-04"), endDate: new Date("2027-03-31") }],
    },
  ]);
  handlers.set("feeInvoice.groupBy", () => [
    { year: 2027, term: "3", _sum: { amountDue: 252000, amountPaid: 0 }, _count: 12 },
    { year: 2027, term: "1", _sum: { amountDue: 504000, amountPaid: 21000 }, _count: 24 },
  ]);
  handlers.set("feeInvoice.findMany", () => [
    { amountDue: 504000, amountPaid: 21000, status: "UNPAID" },
  ]);

  const res = await api("/api/v1/analytics/summary", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.filters.term, "1");
  assert.equal(body.data.filters.year, 2027);
  assert.ok(body.data.filters.yearOptions.includes(2027));
  assert.equal(body.data.fees.expected, 504000);
  assert.equal(body.data.fees.collected, 21000);
  assert.equal(body.data.fees.outstanding, 483000);
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, {
    student: { schoolId: 1 },
    term: "1",
    year: 2027,
  });
});

test("students can be filtered by class within the caller's school", async () => {
  const res = await api("/api/v1/students?classId=4", { user: admin });
  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("student", "findMany")[0].args.where, {
    schoolId: 1,
    classId: 4,
  });
});

test("attendance dates are stored as UTC calendar dates", async () => {
  handlers.set("student.findUnique", () => ({ id: 11, schoolId: 1 }));
  handlers.set("attendance.create", (args) => ({ id: 1, ...args.data }));
  const res = await api("/api/v1/attendance", {
    user: admin,
    method: "POST",
    body: {
      studentId: 11,
      date: "2026-12-13",
      status: "PRESENT",
      term: "3",
      year: 2026,
    },
  });
  assert.equal(res.status, 200);
  const call = callsFor("attendance", "create")[0];
  assert.equal(call.args.data.date.toISOString(), "2026-12-13T00:00:00.000Z");
});

test("bulk attendance upserts a class register and reports created/updated counts", async () => {
  handlers.set("class.findUnique", () => ({ id: 4, schoolId: 1 }));
  handlers.set("student.findMany", () => [{ id: 11 }, { id: 12 }]);
  handlers.set("attendance.findMany", () => [{ studentId: 11, status: "PRESENT" }]);
  handlers.set("attendance.upsert", (args) => ({ id: args.where.studentId_date.studentId, ...args.create }));

  const res = await api("/api/v1/attendance/bulk", {
    user: admin,
    method: "POST",
    body: {
      classId: 4,
      date: "2026-12-13",
      term: "3",
      year: 2026,
      records: [
        { studentId: 11, status: "EXCUSED" },
        { studentId: 12, status: "PRESENT" },
      ],
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.saved, 2);
  assert.equal(body.data.created, 1);
  assert.equal(body.data.updated, 1);

  const studentQuery = callsFor("student", "findMany")[0].args.where;
  assert.equal(studentQuery.schoolId, 1);
  assert.equal(studentQuery.classId, 4);

  const upserts = callsFor("attendance", "upsert");
  assert.equal(upserts.length, 2);
  assert.equal(upserts[0].args.where.studentId_date.date.toISOString(), "2026-12-13T00:00:00.000Z");
  assert.equal(upserts[0].args.update.status, "EXCUSED");
  assert.equal(upserts[0].args.update.remarks, undefined);
  assert.equal(upserts[1].args.create.remarks, null);
});

test("bulk attendance rejects learners outside the selected class", async () => {
  handlers.set("class.findUnique", () => ({ id: 4, schoolId: 1 }));
  handlers.set("student.findMany", () => [{ id: 11 }]);

  const res = await api("/api/v1/attendance/bulk", {
    user: admin,
    method: "POST",
    body: {
      classId: 4,
      date: "2026-12-13",
      term: "3",
      year: 2026,
      records: [
        { studentId: 11, status: "PRESENT" },
        { studentId: 12, status: "PRESENT" },
      ],
    },
  });

  assert.equal(res.status, 400);
  assert.equal(callsFor("attendance", "upsert").length, 0);
});

test("admin dashboard summary is school-scoped and term/year filtered", async () => {
  handlers.set("academicYear.findMany", () => [
    {
      id: 1,
      year: 2026,
      isCurrent: true,
      terms: [{ id: 1, name: "Term 2", startDate: new Date("2026-05-01"), endDate: new Date("2026-08-31") }],
    },
  ]);
  handlers.set("student.count", (args) => (args.where.classId === null ? 2 : 10));
  handlers.set("feeInvoice.findMany", () => [
    { amountDue: 2000, amountPaid: 1000, status: "PARTIAL" },
    { amountDue: 1000, amountPaid: 500, status: "UNPAID" },
  ]);
  handlers.set("assessment.findMany", () => [{ score: "EE" }, { score: "EE" }, { score: "ME" }, { score: "AE" }]);
  const today = new Date();
  handlers.set("attendance.findMany", () => [
    { date: today, status: "PRESENT" },
    { date: today, status: "ABSENT" },
    { date: today, status: "PRESENT" },
    { date: today, status: "LATE" },
  ]);
  handlers.set("studentAssignment.count", () => 4);
  handlers.set("message.count", () => 2);

  const res = await api("/api/v1/analytics/summary?term=2&year=2026", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.success, true);
  assert.equal(body.data.filters.term, "2");
  assert.equal(body.data.filters.year, 2026);
  assert.equal(body.data.counts.students, 10);
  assert.equal(body.data.capacity.cap, 800);
  assert.equal(body.data.capacity.remaining, 790);
  assert.equal(body.data.fees.expected, 3000);
  assert.equal(body.data.fees.collected, 1500);
  assert.equal(body.data.fees.outstanding, 1500);
  assert.equal(body.data.fees.collectionRate, 50);
  const cbcByGrade = Object.fromEntries(body.data.cbc.distribution.map((d) => [d.grade, d.percentage]));
  assert.deepEqual(cbcByGrade, { EE: 50, ME: 25, AE: 25, BE: 0 });
  assert.equal(body.data.attendanceToday.total, 4);
  assert.equal(body.data.attendanceToday.rate, 50);
  assert.equal(body.data.attendanceToday.absent, 1);
  assert.equal(body.data.attendanceTrend.length, 7);
  const pending = Object.fromEntries(body.data.pendingActions.map((action) => [action.key, action.count]));
  assert.deepEqual(pending, {
    unpaidInvoices: 2,
    ungradedSubmissions: 4,
    unreadMessages: 2,
    absentToday: 1,
    unassignedStudents: 2,
  });

  assert.deepEqual(callsFor("academicYear", "findMany")[0].args.where, { schoolId: 1 });
  for (const call of callsFor("student", "count")) {
    assert.equal(call.args.where.schoolId, 1);
  }
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, {
    student: { schoolId: 1 },
    term: "2",
    year: 2026,
  });
  const assessmentWhere = callsFor("assessment", "findMany")[0].args.where;
  assert.deepEqual(assessmentWhere.student, { schoolId: 1 });
  assert.equal(assessmentWhere.term, "2");
  assert.equal(assessmentWhere.year, 2026);
  assert.deepEqual(callsFor("attendance", "findMany")[0].args.where.student, { schoolId: 1 });
  assert.deepEqual(callsFor("studentAssignment", "count")[0].args.where, {
    submitted: true,
    grade: null,
    student: { schoolId: 1 },
    assignment: { term: "2", class: { schoolId: 1 } },
  });
  assert.deepEqual(callsFor("message", "count")[0].args.where, {
    recipientId: 1,
    isRead: false,
    recipient: { schoolId: 1 },
  });
});

test("admin dashboard summary is restricted to admins", async () => {
  const teacher = { id: 5, role: "TEACHER", schoolId: 1, fullName: "Teacher", email: "t@a.test" };
  const res = await api("/api/v1/analytics/summary", { user: teacher });
  assert.equal(res.status, 403);
  assert.equal(callsFor("student", "count").length, 0);
});

test("class performance rejects a class outside the caller's school", async () => {
  const res = await api("/api/v1/analytics/class-performance?classId=42", { user: admin });
  assert.equal(res.status, 404);
  assert.equal(callsFor("student", "findMany").length, 0);
  assert.deepEqual(callsFor("class", "findFirst")[0].args.where, { id: 42, schoolId: 1 });
});

test("settings reads and creates are scoped to the caller's school", async () => {
  const otherSchoolAdmin = { ...admin, id: 2, schoolId: 2 };
  handlers.set("schoolSettings.findFirst", () => null);
  handlers.set("school.findUnique", () => ({ name: "School Two" }));
  handlers.set("schoolSettings.create", (args) => args.data);
  const res = await api("/api/v1/settings", { user: otherSchoolAdmin });
  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("schoolSettings", "findFirst")[0].args.where, { schoolId: 2 });
  assert.equal(callsFor("schoolSettings", "create")[0].args.data.schoolId, 2);
});

test("parent grade export without studentId is restricted to their children", async () => {
  const parent = { id: 30, role: "PARENT", schoolId: 1, fullName: "P", email: "p@a.test" };
  handlers.set("parent.findUnique", () => ({ id: 7, userId: 30, students: [{ id: 11 }, { id: 12 }] }));
  const res = await api("/api/v1/export/grades/json", { user: parent });
  assert.equal(res.status, 404);
  const query = callsFor("assessment", "findMany")[0].args.where;
  assert.deepEqual(query.student, { schoolId: 1 });
  assert.deepEqual(query.studentId, { in: [11, 12] });
});

test("parent grade export cannot target another family's student", async () => {
  const parent = { id: 30, role: "PARENT", schoolId: 1, fullName: "P", email: "p@a.test" };
  handlers.set("parent.findUnique", () => ({ id: 7, userId: 30, students: [{ id: 11 }, { id: 12 }] }));
  const res = await api("/api/v1/export/grades/json?studentId=99", { user: parent });
  assert.equal(res.status, 404);
  assert.equal(callsFor("assessment", "findMany").length, 0);
});

test("students cannot export another student's report card PDF", async () => {
  const student = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  handlers.set("reportCard.findUnique", () => ({
    id: 9,
    studentId: 5,
    student: { id: 5, schoolId: 1, userId: 999, class: null },
  }));
  const res = await api("/api/v1/export/report-card/9/pdf", { user: student });
  assert.equal(res.status, 404);
  assert.equal(callsFor("assessment", "findMany").length, 0);
});

test("students can export their own report card PDF", async () => {
  const student = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  handlers.set("reportCard.findUnique", () => ({
    id: 9,
    studentId: 5,
    term: "1",
    year: "2026",
    overallGrade: "B",
    remark: "Good",
    student: { id: 5, schoolId: 1, userId: 40, class: null, fullName: "S", admissionNo: "A1" },
  }));
  const res = await api("/api/v1/export/report-card/9/pdf", { user: student });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/pdf/);
  await res.arrayBuffer();
});

test("teachers cannot self-approve TPAD submissions but can submit for review", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("teacher.findUnique", () => ({ id: 3, userId: 50, schoolId: 1 }));
  handlers.set("tpadSubmission.upsert", (args) => ({ id: 1, ...args.create }));

  const approved = await api("/api/v1/tpad", {
    user: teacherUser,
    method: "POST",
    body: { term: "1", year: 2026, status: "APPROVED" },
  });
  assert.equal(approved.status, 403);
  assert.equal(callsFor("tpadSubmission", "upsert").length, 0);

  const submitted = await api("/api/v1/tpad", {
    user: teacherUser,
    method: "POST",
    body: { term: "1", year: 2026, status: "SUBMITTED" },
  });
  assert.equal(submitted.status, 200);
  assert.equal(callsFor("tpadSubmission", "upsert")[0].args.create.status, "SUBMITTED");
});

test("teacher listings request a safe user projection", async () => {
  const res = await api("/api/v1/teachers", { user: admin });
  assert.equal(res.status, 200);
  const include = callsFor("teacher", "findMany")[0].args.include;
  assert.equal(include.user.select.password, undefined);
  assert.equal(include.user.select.id, true);
  assert.deepEqual(callsFor("teacher", "findMany")[0].args.where, { schoolId: 1 });
  const subjectQuery = callsFor("teacher", "findMany")[1];
  assert.deepEqual(subjectQuery.args.where, { schoolId: 1 });
  assert.deepEqual(subjectQuery.args.distinct, ["subject"]);
});

test("teacher assignment creation resolves the teacher profile from the authenticated user", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("class.findUnique", () => ({ id: 4, schoolId: 1 }));
  handlers.set("teacher.findUnique", () => ({ id: 3, userId: 50, schoolId: 1 }));
  handlers.set("assignment.create", (args) => ({ id: 8, ...args.data }));
  handlers.set("student.findMany", () => []);

  const res = await api("/api/v1/assignments", {
    user: teacherUser,
    method: "POST",
    body: {
      title: "Integration assignment",
      description: "Verify teacher identity resolution",
      dueDate: "2099-01-01",
      term: "1",
      teacherId: 999,
      classId: 4,
    },
  });

  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("teacher", "findUnique")[0].args.where, { userId: 50 });
  assert.equal(callsFor("assignment", "create")[0].args.data.teacherId, 3);
});

test("report cards can be generated and deleted only within the caller's school", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("student.findUnique", () => ({ id: 2, schoolId: 1 }));
  handlers.set("reportCard.findFirst", () => null);
  handlers.set("assessment.findMany", () => [{ score: "EE" }]);
  handlers.set("learnerProfile.findMany", () => []);
  handlers.set("reportCard.create", (args) => ({ id: 12, ...args.data }));

  const generated = await api("/api/v1/report-cards/generate", {
    user: teacherUser,
    method: "POST",
    body: { studentId: 2, term: "1", year: 2026 },
  });
  assert.equal(generated.status, 200);
  const created = callsFor("reportCard", "create")[0].args.data;
  assert.equal(created.studentId, 2);
  assert.equal(created.year, "2026");
  assert.equal(callsFor("assessment", "findMany")[0].args.where.year, 2026);

  handlers.set("reportCard.findUnique", () => ({ id: 12, student: { schoolId: 2 } }));
  const denied = await api("/api/v1/report-cards/12", { user: teacherUser, method: "DELETE" });
  assert.equal(denied.status, 404);
  assert.equal(callsFor("reportCard", "delete").length, 0);

  handlers.set("reportCard.findUnique", () => ({ id: 12, student: { schoolId: 1 } }));
  handlers.set("reportCard.delete", (args) => ({ id: args.where.id }));
  const deleted = await api("/api/v1/report-cards/12", { user: teacherUser, method: "DELETE" });
  assert.equal(deleted.status, 200);
  assert.deepEqual(callsFor("reportCard", "delete")[0].args.where, { id: 12 });
});

test("students only see their own assessments regardless of requested studentId", async () => {
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  handlers.set("student.findUnique", () => ({ id: 77, schoolId: 1 }));

  const res = await api("/api/v1/assessments?studentId=88", { user: studentUser });
  assert.equal(res.status, 200);
  const query = callsFor("assessment", "findMany")[0].args.where;
  assert.equal(query.studentId, 77);
  assert.deepEqual(query.student, { schoolId: 1 });
});

test("students cannot list every class assignment and submission", async () => {
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  const res = await api("/api/v1/assignments", { user: studentUser });
  assert.equal(res.status, 403);
  assert.equal(callsFor("assignment", "findMany").length, 0);
});

test("students and parents receive redacted teacher listings", async () => {
  const parentUser = { id: 30, role: "PARENT", schoolId: 1, fullName: "P", email: "p@a.test" };
  const res = await api("/api/v1/teachers", { user: parentUser });
  assert.equal(res.status, 200);
  const args = callsFor("teacher", "findMany")[0].args;
  assert.equal(args.include, undefined);
  assert.equal(args.select.email, undefined);
  assert.equal(args.select.phone, undefined);
  assert.equal(args.select.tscNo, undefined);
  assert.equal(args.select.user, undefined);
  assert.equal(args.select.id, true);
  assert.equal(args.select.fullName, true);
});

test("admins can save a term fee setup in bulk and bill matching learners", async () => {
  handlers.set("feeStructure.upsert", (args) => ({ id: 9, ...args.create }));
  handlers.set("feeStructure.findUnique", () => ({
    id: 9,
    schoolId: 1,
    grade: "Grade 1",
    term: "1",
    year: 2027,
    amount: 21000,
  }));
  handlers.set("student.findMany", () => [{ id: 11 }, { id: 12 }]);
  handlers.set("feePayment.findMany", () => [{ studentId: 11, amount: 5000 }]);
  handlers.set("feeInvoice.upsert", (args) => ({ id: args.where.studentId_term_year.studentId, ...args.create }));

  const res = await api("/api/v1/fees/structures/bulk", {
    user: admin,
    method: "POST",
    body: {
      term: "1",
      year: 2027,
      structures: [{ grade: "Grade 1", amount: 21000, description: "Tuition" }],
    },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.gradesConfigured, 1);
  assert.equal(body.data.appliedStudents, 2);
  assert.equal(callsFor("feeStructure", "upsert")[0].args.where.schoolId_grade_term_year.schoolId, 1);
  assert.equal(callsFor("feeStructure", "upsert")[0].args.create.grade, "Grade 1");
  const invoiceUpserts = callsFor("feeInvoice", "upsert");
  assert.equal(invoiceUpserts.length, 2);
  assert.equal(Number(invoiceUpserts[0].args.create.amountDue), 21000);
  assert.equal(Number(invoiceUpserts[0].args.create.amountPaid), 5000);
  assert.equal(invoiceUpserts[0].args.create.status, "PARTIAL");
  assert.equal(Number(invoiceUpserts[1].args.create.amountPaid), 0);
  assert.equal(invoiceUpserts[1].args.create.status, "UNPAID");
});

test("fee overview reads balances from the invoice ledger and scopes by school", async () => {
  handlers.set("feeInvoice.findMany", () => [
    {
      id: 5,
      amountDue: "21000",
      amountPaid: "5000",
      status: "PARTIAL",
      student: { id: 11, fullName: "Amina", admissionNo: "001", class: { grade: "Grade 1" } },
    },
    {
      id: 6,
      amountDue: "21000",
      amountPaid: "21000",
      status: "PAID",
      student: { id: 12, fullName: "Baraka", admissionNo: "002", class: { grade: "Grade 2" } },
    },
  ]);

  const res = await api("/api/v1/fees/overview?term=1&year=2027", { user: admin });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.length, 2);
  assert.equal(body.data[0].student.fullName, "Amina");
  assert.equal(body.data[0].totalFees, 21000);
  assert.equal(body.data[0].totalPaid, 5000);
  assert.equal(body.data[0].balance, 16000);
  assert.equal(body.data[0].status, "PARTIAL");
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, {
    term: "1",
    year: 2027,
    student: { schoolId: 1 },
  });
});

test("fee statement defaults to the student's active ledger period", async () => {
  handlers.set("student.findUnique", () => ({
    id: 11,
    schoolId: 1,
    fullName: "Amina",
    admissionNo: "001",
    class: { grade: "Grade 1" },
  }));
  handlers.set("feeInvoice.groupBy", () => [
    { year: 2027, term: "3", _sum: { amountDue: 21000, amountPaid: 0 }, _count: 1 },
    { year: 2027, term: "1", _sum: { amountDue: 21000, amountPaid: 5000 }, _count: 1 },
  ]);
  handlers.set("feeInvoice.findMany", () => [
    { id: 1, term: "1", year: 2027, amountDue: "21000", amountPaid: "5000", status: "PARTIAL", feeStructure: { amount: "21000" } },
  ]);
  handlers.set("feePayment.findMany", () => [
    { id: 4, amount: "5000", status: "COMPLETED", term: "1", year: 2027 },
  ]);

  const res = await api("/api/v1/fees/statement/11", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body.data.period, { term: "1", year: 2027 });
  assert.equal(body.data.availablePeriods.length, 2);
  assert.equal(body.data.summary.totalFees, 21000);
  assert.equal(body.data.summary.totalPaid, 5000);
  assert.equal(body.data.summary.balance, 16000);
  assert.deepEqual(callsFor("feeInvoice", "groupBy")[0].args.where, { studentId: 11 });
  assert.deepEqual(callsFor("feeInvoice", "findMany")[0].args.where, {
    studentId: 11,
    term: "1",
    year: 2027,
  });
  assert.deepEqual(callsFor("feePayment", "findMany")[0].args.where, {
    studentId: 11,
    term: "1",
    year: 2027,
  });
});

test("teachers cannot access school-wide fee payment listings", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  const res = await api("/api/v1/fees/payments", { user: teacherUser });
  assert.equal(res.status, 403);
  assert.equal(callsFor("feePayment", "findMany").length, 0);
});

test("students cannot read another student's payment status or receipt", async () => {
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  handlers.set("feePayment.findFirst", (args) => ({
    id: 3,
    mpesaRef: "ws_CO_1",
    status: "PENDING",
    student: args.where.student ? { id: 5, schoolId: 1, userId: 999 } : { id: 5, schoolId: 1, userId: 999 },
  }));
  handlers.set("feePayment.findUnique", () => ({
    id: 3,
    studentId: 5,
    student: { id: 5, schoolId: 1, userId: 999 },
  }));
  handlers.set("student.findUnique", (args) => (
    args.where.userId === 40 ? { id: 77, schoolId: 1, userId: 40 } : null
  ));

  const statusRes = await api("/api/v1/fees/mpesa/status/ws_CO_1", { user: studentUser });
  assert.equal(statusRes.status, 404);
  assert.deepEqual(callsFor("feePayment", "findFirst")[0].args.where, {
    mpesaRef: "ws_CO_1",
    student: { schoolId: 1 },
  });

  const receiptRes = await api("/api/v1/fees/receipt/3/pdf", { user: studentUser });
  assert.equal(receiptRes.status, 404);
});

test("school admins cannot mark a cross-school message as read", async () => {
  handlers.set("message.findUnique", () => ({
    id: 4,
    senderId: 1,
    recipientId: 99,
    sender: { id: 1, schoolId: 1 },
    recipient: { id: 99, schoolId: 2 },
  }));
  const res = await api("/api/v1/messages/4/read", { user: admin, method: "PUT" });
  assert.equal(res.status, 404);
  assert.equal(callsFor("message", "update").length, 0);
});

const timetableVersionFixture = (entries = []) => ({
  id: 20,
  name: "Term 1 Draft",
  status: "PUBLISHED",
  settings: {
    schoolId: 1,
    workingDays: [1, 2, 3, 4, 5],
    periods: [{ id: 1, name: "Period 1", startTime: "08:00", endTime: "08:40", isBreak: false }],
    term: { id: 1, name: "Term 1", isLocked: false },
  },
  entries,
});

const timetableEntryFixture = (overrides = {}) => ({
  id: 1,
  day: 1,
  periodId: 1,
  classId: 3,
  class: { id: 3, name: "Grade 6 Acacia" },
  subject: { id: 1, name: "Mathematics" },
  teacher: { id: 1, fullName: "Teacher One" },
  period: { id: 1, name: "Period 1" },
  room: null,
  ...overrides,
});

test("admins can export a class-specific timetable CSV within their school", async () => {
  handlers.set("class.findFirst", (args) => (args.where.id === 3 && args.where.schoolId === 1
    ? { id: 3, name: "Grade 6 Acacia" }
    : null));
  handlers.set("timetableVersion.findFirst", () => timetableVersionFixture([timetableEntryFixture()]));

  const res = await api("/api/v1/timetable/versions/20/export.csv?classId=3", { user: admin });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/csv/);
  assert.match(res.headers.get("content-disposition"), /timetable-Grade-6-Acacia\.csv/);
  const csv = await res.text();
  assert.match(csv, /Grade 6 Acacia/);
  assert.match(csv, /Mathematics/);
  const query = callsFor("timetableVersion", "findFirst")[0].args;
  assert.deepEqual(query.where, { id: 20, settings: { schoolId: 1 } });
  assert.deepEqual(query.include.entries.where, { classId: 3 });
});

test("class timetable exports reject classes from another school", async () => {
  handlers.set("class.findFirst", () => null);
  const res = await api("/api/v1/timetable/versions/20/export.csv?classId=99", { user: admin });
  assert.equal(res.status, 404);
  assert.equal(callsFor("timetableVersion", "findFirst").length, 0);
});

test("teachers can export published class timetables on any class in their school", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("teacher.findUnique", () => ({ id: 7, userId: 50, schoolId: 1 }));
  handlers.set("class.findFirst", () => ({ id: 4, name: "Grade 1 Acacia" }));
  handlers.set("timetableVersion.findFirst", () => timetableVersionFixture([
    timetableEntryFixture({ classId: 4, class: { id: 4, name: "Grade 1 Acacia" } }),
  ]));

  const res = await api("/api/v1/timetable/versions/20/export.csv?classId=4", { user: teacherUser });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-disposition"), /timetable-Grade-1-Acacia\.csv/);
  const csv = await res.text();
  assert.match(csv, /Grade 1 Acacia/);
  const query = callsFor("timetableVersion", "findFirst")[0].args;
  assert.equal(query.where.status, "PUBLISHED");
  assert.deepEqual(query.where.settings, { schoolId: 1 });
  assert.deepEqual(query.include.entries.where, { classId: 4 });

  handlers.set("timetableVersion.findFirst", () => null);
  const draft = await api("/api/v1/timetable/versions/21/export.csv?classId=4", { user: teacherUser });
  assert.equal(draft.status, 404);
  assert.equal(callsFor("timetableVersion", "findFirst")[1].args.where.status, "PUBLISHED");
});

test("students can only export their own class timetable", async () => {
  const studentUser = { id: 60, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  handlers.set("student.findUnique", () => ({ classId: 1, schoolId: 1 }));
  handlers.set("class.findFirst", (args) => ({ id: args.where.id, name: `Class ${args.where.id}` }));
  handlers.set("timetableVersion.findFirst", (args) => {
    const where = args.include.entries.where;
    if (where.id === -1) return null;
    return timetableVersionFixture([timetableEntryFixture({ classId: 1, class: { id: 1, name: "Grade 4 Mango" } })]);
  });

  const other = await api("/api/v1/timetable/versions/20/export.csv?classId=2", { user: studentUser });
  assert.equal(other.status, 404);
  assert.deepEqual(callsFor("timetableVersion", "findFirst")[0].args.include.entries.where, { id: -1 });

  const own = await api("/api/v1/timetable/versions/20/export.csv?classId=1", { user: studentUser });
  assert.equal(own.status, 200);
  const csv = await own.text();
  assert.match(csv, /Grade 4 Mango/);
  assert.equal(callsFor("timetableVersion", "findFirst")[1].args.include.entries.where.classId, 1);
  assert.equal(callsFor("timetableVersion", "findFirst")[1].args.where.status, "PUBLISHED");
});

test("timetable generation preflight rejects locked terms and missing or impossible requirements", async () => {
  const settingsBase = {
    id: 5,
    term: { isLocked: false },
    workingDays: [1, 2, 3, 4, 5],
    maxPeriodsPerDay: 2,
    periods: [{ id: 1, name: "Period 1", isBreak: false }, { id: 2, name: "Period 2", isBreak: false }],
    requirements: [],
  };

  handlers.set("timetableSettings.findFirst", () => ({ ...settingsBase, term: { isLocked: true } }));
  const locked = await api("/api/v1/timetable/generate", {
    user: admin,
    method: "POST",
    body: { settingsId: 5 },
  });
  assert.equal(locked.status, 400);
  assert.match((await locked.json()).message, /locked term/i);
  assert.equal(callsFor("timetableGenerationJob", "create").length, 0);

  handlers.set("timetableSettings.findFirst", () => settingsBase);
  const empty = await api("/api/v1/timetable/generate", {
    user: admin,
    method: "POST",
    body: { settingsId: 5 },
  });
  assert.equal(empty.status, 400);
  assert.match((await empty.json()).message, /at least one weekly/i);

  handlers.set("timetableSettings.findFirst", () => ({
    ...settingsBase,
    requirements: [{
      classId: 1,
      subjectId: 1,
      lessonsPerWeek: 20,
      maxLessonsPerDay: 2,
      requiresDoublePeriod: false,
      class: { id: 1, name: "Grade 4 Mango" },
      subject: { id: 1, name: "Mathematics" },
    }],
  }));
  const impossible = await api("/api/v1/timetable/generate", {
    user: admin,
    method: "POST",
    body: { settingsId: 5 },
  });
  assert.equal(impossible.status, 400);
  assert.match((await impossible.json()).message, /Grade 4 Mango/);
  assert.equal(callsFor("timetableGenerationJob", "create").length, 0);
});

const stubRes = () => ({
  headers: {},
  getHeader(name) { return this.headers[name]; },
  setHeader(name, value) { this.headers[name] = value; },
});

test("reusing a revoked refresh token revokes the user's whole session family", async () => {
  const existing = {
    id: 1,
    userId: 8,
    revokedAt: new Date(),
    expiresAt: new Date(Date.now() + 10000),
    user: { id: 8, role: "ADMIN", schoolId: 1 },
  };
  handlers.set("refreshToken.findUnique", () => existing);
  handlers.set("refreshToken.updateMany", (args) => ({ count: args.where.tokenHash ? 0 : 1 }));

  const rotated = await rotateRefreshToken({ headers: {}, ip: "127.0.0.1" }, stubRes(), "stale-token");
  assert.equal(rotated, null);
  const familyRevocation = callsFor("refreshToken", "updateMany").find((c) => c.args.where.userId === 8);
  assert.ok(familyRevocation, "expected all user sessions to be revoked");
  assert.deepEqual(familyRevocation.args.where, { userId: 8, revokedAt: null });
  assert.equal(callsFor("refreshToken", "create").length, 0);
});

test("a live refresh token rotates atomically and issues a new pair", async () => {
  const existing = {
    id: 1,
    userId: 8,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 10000),
    user: { id: 8, role: "ADMIN", schoolId: 1, fullName: "A", email: "a@a.test" },
  };
  handlers.set("refreshToken.findUnique", () => existing);
  handlers.set("refreshToken.updateMany", (args) => ({ count: args.where.tokenHash ? 1 : 0 }));

  const res = stubRes();
  const rotated = await rotateRefreshToken({ headers: {}, ip: "127.0.0.1" }, res, "live-token");
  assert.ok(rotated?.access);
  const consumed = callsFor("refreshToken", "updateMany")[0];
  assert.equal(consumed.args.where.revokedAt, null);
  assert.ok(consumed.args.where.expiresAt.gt instanceof Date);
  assert.equal(callsFor("refreshToken", "create").length, 1);
  assert.ok(res.headers["Set-Cookie"]);
});

test("production auth cookies are cross-site safe on HTTPS", () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    RENDER: process.env.RENDER,
    RENDER_SERVICE_ID: process.env.RENDER_SERVICE_ID,
    VERCEL: process.env.VERCEL,
    COOKIE_SAME_SITE: process.env.COOKIE_SAME_SITE,
    COOKIE_SECURE: process.env.COOKIE_SECURE,
  };
  process.env.NODE_ENV = "production";
  delete process.env.RENDER;
  delete process.env.RENDER_SERVICE_ID;
  delete process.env.VERCEL;
  delete process.env.COOKIE_SAME_SITE;
  delete process.env.COOKIE_SECURE;
  try {
    const res = stubRes();
    appendCookie(res, "refresh_token", "sample", { maxAge: 60000 });
    const cookie = res.headers["Set-Cookie"];
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=None/);
    assert.match(cookie, /Path=\//);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("CORS preflight allows the Vercel frontend with credentials", async () => {
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://edulink-tan.vercel.app",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization",
    },
  });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://edulink-tan.vercel.app");
  assert.equal(res.headers.get("access-control-allow-credentials"), "true");
});

test("missing session cookies return clean 401s for /me and /refresh", async () => {
  const me = await api("/api/v1/auth/me");
  assert.equal(me.status, 401);
  const refresh = await api("/api/v1/auth/refresh", { method: "POST" });
  assert.equal(refresh.status, 401);
});

test("school registration starts a trial on the selected plan", async () => {
  handlers.set("user.findUnique", () => null);
  handlers.set("school.findUnique", () => null);
  handlers.set("school.create", (args) => ({ id: 77, ...args.data }));
  handlers.set("schoolSettings.create", (args) => args.data);
  handlers.set("schoolSubscription.create", (args) => args.data);
  handlers.set("user.create", (args) => ({
    id: 88,
    fullName: args.data.fullName,
    email: args.data.email,
    role: "ADMIN",
    schoolId: 77,
  }));
  handlers.set("refreshToken.create", (args) => ({ id: 1, ...args.data }));

  const res = await api("/api/v1/auth/register-school", {
    method: "POST",
    body: {
      schoolName: "Mwangaza Academy",
      subdomain: "mwangaza",
      county: "Nairobi",
      fullName: "Jane Admin",
      email: "jane@mwangaza.test",
      password: "StrongPass123",
      planCode: "MSINGI",
    },
  });

  assert.equal(res.status, 200);
  const subscription = callsFor("schoolSubscription", "create")[0].args.data;
  assert.equal(subscription.plan, "MSINGI");
  assert.ok(subscription.trialEndsAt instanceof Date);
  assert.ok(subscription.trialEndsAt > new Date());
});

test("school registration rejects an unknown plan", async () => {
  const res = await api("/api/v1/auth/register-school", {
    method: "POST",
    body: {
      schoolName: "Mwangaza Academy",
      subdomain: "mwangaza",
      county: "Nairobi",
      fullName: "Jane Admin",
      email: "jane@mwangaza.test",
      password: "StrongPass123",
      planCode: "UNKNOWN",
    },
  });

  assert.equal(res.status, 400);
  assert.equal(callsFor("schoolSubscription", "create").length, 0);
});

test("admins can delete an unused academic year with its terms", async () => {
  handlers.set("academicYear.findUnique", () => ({
    id: 3,
    schoolId: 1,
    year: 2025,
    terms: [{ id: 8 }, { id: 9 }],
  }));
  handlers.set("timetableSettings.count", () => 0);
  handlers.set("subscriptionPayment.count", () => 0);

  const res = await api("/api/v1/academic/years/3", { user: admin, method: "DELETE" });

  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("term", "deleteMany")[0].args.where, { id: { in: [8, 9] } });
  assert.deepEqual(callsFor("academicYear", "delete")[0].args.where, { id: 3 });
});

test("academic year deletion is blocked when terms are linked to timetables or billing", async () => {
  handlers.set("academicYear.findUnique", () => ({
    id: 3,
    schoolId: 1,
    year: 2025,
    terms: [{ id: 8 }],
  }));
  handlers.set("timetableSettings.count", () => 1);
  handlers.set("subscriptionPayment.count", () => 0);

  const res = await api("/api/v1/academic/years/3", { user: admin, method: "DELETE" });

  assert.equal(res.status, 409);
  assert.equal(callsFor("academicYear", "delete").length, 0);
  assert.equal(callsFor("term", "deleteMany").length, 0);
});

test("academic year deletion cannot target another school", async () => {
  handlers.set("academicYear.findUnique", () => ({
    id: 3,
    schoolId: 2,
    year: 2025,
    terms: [],
  }));

  const res = await api("/api/v1/academic/years/3", { user: admin, method: "DELETE" });

  assert.equal(res.status, 404);
  assert.equal(callsFor("academicYear", "delete").length, 0);
});

test("locked subscriptions block operational APIs but allow billing access", async () => {
  handlers.set("schoolSubscription.findUnique", () => activeSubscription(1, "SHULE", {
    trialEndsAt: null,
    periodStart: null,
    periodEnd: null,
  }));

  const blocked = await api("/api/v1/students", { user: admin });
  assert.equal(blocked.status, 402);
  const payload = await blocked.json();
  assert.equal(payload.code, "SUBSCRIPTION_LOCKED");
  assert.equal(callsFor("student", "findMany").length, 0);

  handlers.set("school.findUnique", () => ({ name: "Test School" }));
  const billing = await api("/api/v1/billing/subscription", { user: admin });
  assert.equal(billing.status, 200);
  const summary = (await billing.json()).data;
  assert.equal(summary.status, "LOCKED");
  assert.equal(summary.isLocked, true);
  assert.equal(summary.plans.length, 3);
});

test("grace period is read-only for non-GET requests", async () => {
  handlers.set("schoolSubscription.findUnique", () => activeSubscription(1, "SHULE", {
    trialEndsAt: null,
    periodStart: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
    periodEnd: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
  }));

  const read = await api("/api/v1/students", { user: admin });
  assert.equal(read.status, 200);

  const write = await api("/api/v1/students", {
    user: admin,
    method: "POST",
    body: { admissionNo: "ADM-900", fullName: "Grace Pupil", gender: "MALE", dob: "2012-05-10" },
  });
  assert.equal(write.status, 402);
  assert.equal((await write.json()).code, "SUBSCRIPTION_READ_ONLY");
  assert.equal(callsFor("student", "create").length, 0);
});

test("features outside the school's plan are denied", async () => {
  handlers.set("schoolSubscription.findUnique", () => activeSubscription(1, "MSINGI"));

  const res = await api("/api/v1/timetable", { user: admin });
  assert.equal(res.status, 403);
  const payload = await res.json();
  assert.equal(payload.code, "FEATURE_NOT_IN_PLAN");
  assert.equal(payload.feature, "timetable");
});

test("student creation is blocked once the plan cap is reached", async () => {
  handlers.set("schoolSubscription.findUnique", () => activeSubscription(1, "MSINGI"));
  handlers.set("student.count", () => 250);

  const res = await api("/api/v1/students", {
    user: admin,
    method: "POST",
    body: { admissionNo: "ADM-901", fullName: "Capped Pupil", gender: "FEMALE", dob: "2011-08-12" },
  });
  assert.equal(res.status, 409);
  const payload = await res.json();
  assert.equal(payload.code, "STUDENT_CAP_REACHED");
  assert.equal(payload.data.studentCap, 250);
  assert.equal(payload.data.studentCount, 250);
  assert.equal(callsFor("student", "create").length, 0);
});

test("parent directory listing is paginated, searchable, and school-scoped", async () => {
  handlers.set("parent.findMany", () => [
    { id: 7, fullName: "Grace Mwangi", email: "grace@a.test", phone: "0712345678", students: [] },
  ]);
  handlers.set("parent.count", () => 1);

  const res = await api("/api/v1/parents?search=Grace&linked=linked&page=2&limit=10", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.total, 1);
  assert.equal(body.data.page, 2);
  assert.equal(body.data.limit, 10);
  assert.equal(body.data.parents.length, 1);

  const query = callsFor("parent", "findMany")[0].args;
  assert.deepEqual(query.where, {
    user: { schoolId: 1 },
    OR: [
      { fullName: { contains: "Grace" } },
      { email: { contains: "Grace" } },
      { phone: { contains: "Grace" } },
    ],
    students: { some: { schoolId: 1 } },
  });
  assert.equal(query.skip, 10);
  assert.equal(query.take, 10);
  assert.deepEqual(query.include.students.where, { schoolId: 1 });
});

test("user directory listing filters by role and returns school role counts", async () => {
  handlers.set("user.findMany", () => [
    { id: 4, fullName: "Ann Teacher", email: "ann@a.test", role: "TEACHER" },
  ]);
  handlers.set("user.count", () => 1);
  handlers.set("user.groupBy", () => [
    { role: "ADMIN", _count: { _all: 1 } },
    { role: "TEACHER", _count: 3 },
  ]);

  const res = await api("/api/v1/users?search=Ann&role=TEACHER&page=1&limit=20", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.total, 1);
  assert.deepEqual(body.data.roleCounts, { ADMIN: 1, TEACHER: 3 });

  assert.deepEqual(callsFor("user", "findMany")[0].args.where, {
    schoolId: 1,
    OR: [
      { fullName: { contains: "Ann" } },
      { email: { contains: "Ann" } },
    ],
    role: "TEACHER",
  });
  assert.deepEqual(callsFor("user", "groupBy")[0].args.where, { schoolId: 1 });
});

test("admins can atomically replace a parent's linked students", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 1 },
    students: [],
  }));
  handlers.set("student.findMany", () => [
    { id: 11, parentId: null },
    { id: 12, parentId: 7 },
  ]);

  const res = await api("/api/v1/parents/7/students", {
    user: admin,
    method: "PUT",
    body: { studentIds: [11, 12, 11] },
  });
  assert.equal(res.status, 200);

  const updates = callsFor("student", "updateMany");
  assert.equal(updates.length, 2);
  assert.deepEqual(updates[0].args.where, { schoolId: 1, parentId: 7 });
  assert.deepEqual(updates[0].args.data, { parentId: null });
  assert.deepEqual(updates[1].args.where, { schoolId: 1, id: { in: [11, 12] } });
  assert.deepEqual(updates[1].args.data, { parentId: 7 });
  assert.deepEqual(callsFor("student", "findMany")[0].args.where, {
    id: { in: [11, 12] },
    schoolId: 1,
  });
});

test("admins can clear a parent's linked students with an empty selection", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 1 },
    students: [],
  }));

  const res = await api("/api/v1/parents/7/students", {
    user: admin,
    method: "PUT",
    body: { studentIds: [] },
  });
  assert.equal(res.status, 200);
  assert.equal(callsFor("student", "findMany").length, 0);
  const updates = callsFor("student", "updateMany");
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0].args.where, { schoolId: 1, parentId: 7 });
});

test("linking rejects students already assigned to another parent", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 1 },
    students: [],
  }));
  handlers.set("student.findMany", () => [
    { id: 11, parentId: null },
    { id: 12, parentId: 9 },
  ]);

  const res = await api("/api/v1/parents/7/students", {
    user: admin,
    method: "PUT",
    body: { studentIds: [11, 12] },
  });
  assert.equal(res.status, 409);
  assert.equal(callsFor("student", "updateMany").length, 0);
});

test("linking rejects students outside the caller's school", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 1 },
    students: [],
  }));
  handlers.set("student.findMany", () => [{ id: 11, parentId: null }]);

  const res = await api("/api/v1/parents/7/students", {
    user: admin,
    method: "PUT",
    body: { studentIds: [11, 12] },
  });
  assert.equal(res.status, 400);
  assert.equal(callsFor("student", "updateMany").length, 0);
});

test("admins cannot link students to a parent from another school", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 2 },
    students: [],
  }));

  const res = await api("/api/v1/parents/7/students", {
    user: admin,
    method: "PUT",
    body: { studentIds: [11] },
  });
  assert.equal(res.status, 404);
  assert.equal(callsFor("student", "findMany").length, 0);
});

test("updating a parent syncs name and email to the linked login account", async () => {
  handlers.set("parent.findUnique", () => ({
    id: 7,
    userId: 30,
    user: { id: 30, schoolId: 1, fullName: "Old Name", email: "old@a.test" },
    students: [],
  }));

  const res = await api("/api/v1/parents/7", {
    user: admin,
    method: "PUT",
    body: { fullName: "Grace Mwangi", email: "grace@a.test", phone: "0712345678", occupation: "Trader" },
  });
  assert.equal(res.status, 200);
  const userUpdate = callsFor("user", "update")[0];
  assert.deepEqual(userUpdate.args.data, { fullName: "Grace Mwangi", email: "grace@a.test" });
  const parentUpdate = callsFor("parent", "update")[0];
  assert.deepEqual(parentUpdate.args.data, {
    fullName: "Grace Mwangi",
    email: "grace@a.test",
    phone: "0712345678",
    occupation: "Trader",
  });
});

test("admins can create a learning area with strands and normalized grade", async () => {
  handlers.set("learningArea.findMany", () => []);
  handlers.set("learningArea.create", (args) => ({ id: 15, ...args.data }));

  const res = await api("/api/v1/learning-areas", {
    user: admin,
    method: "POST",
    body: {
      name: "Environmental Activities",
      grade: "Grade 2",
      strands: [
        { name: "Weather", subStrands: ["Sunny Days", "Rainy Days"] },
        { name: "Water", subStrands: [] },
      ],
    },
  });
  assert.equal(res.status, 200);
  const createCall = callsFor("learningArea", "create")[0];
  assert.equal(createCall.args.data.name, "Environmental Activities");
  assert.equal(createCall.args.data.grade, "2");
  assert.deepEqual(createCall.args.data.strands.create, [
    { name: "Weather", subStrands: { create: [{ name: "Sunny Days" }, { name: "Rainy Days" }] } },
    { name: "Water" },
  ]);
});

test("creating a duplicate learning area in the same grade is rejected", async () => {
  handlers.set("learningArea.findMany", () => [{ id: 1, name: "English" }]);

  const res = await api("/api/v1/learning-areas", {
    user: admin,
    method: "POST",
    body: { name: "english", grade: "1" },
  });
  assert.equal(res.status, 409);
  assert.equal(callsFor("learningArea", "create").length, 0);
});

test("teachers cannot manage learning areas", async () => {
  const teacher = { id: 5, role: "TEACHER", schoolId: 1, fullName: "Teacher", email: "t@a.test" };
  const res = await api("/api/v1/learning-areas", {
    user: teacher,
    method: "POST",
    body: { name: "Environmental Activities", grade: "2" },
  });
  assert.equal(res.status, 403);
  assert.equal(callsFor("learningArea", "create").length, 0);
});

test("admins can delete an unused learning area with its strands", async () => {
  handlers.set("learningArea.findUnique", () => ({
    id: 9,
    name: "Environmental Activities",
    strands: [{ id: 31 }, { id: 32 }],
  }));
  handlers.set("assessment.count", () => 0);
  handlers.set("competency.count", () => 0);

  const res = await api("/api/v1/learning-areas/9", { user: admin, method: "DELETE" });
  assert.equal(res.status, 200);
  assert.deepEqual(callsFor("subStrand", "deleteMany")[0].args.where, { strandId: { in: [31, 32] } });
  assert.deepEqual(callsFor("strand", "deleteMany")[0].args.where, { id: { in: [31, 32] } });
  assert.deepEqual(callsFor("learningArea", "delete")[0].args.where, { id: 9 });
});

test("learning area deletion is blocked when assessments exist", async () => {
  handlers.set("learningArea.findUnique", () => ({ id: 9, name: "English", strands: [] }));
  handlers.set("assessment.count", () => 3);

  const res = await api("/api/v1/learning-areas/9", { user: admin, method: "DELETE" });
  assert.equal(res.status, 409);
  assert.equal(callsFor("learningArea", "delete").length, 0);
});

test("admins can create Senior School learning areas with validated pathways", async () => {
  handlers.set("learningArea.findMany", () => []);
  handlers.set("learningArea.create", (args) => ({ id: 20, ...args.data }));

  const res = await api("/api/v1/learning-areas", {
    user: admin,
    method: "POST",
    body: { name: "Biology", grade: "Grade 10", pathway: "stem" },
  });
  assert.equal(res.status, 200);
  const createCall = callsFor("learningArea", "create")[0];
  assert.equal(createCall.args.data.grade, "10");
  assert.equal(createCall.args.data.level, "SENIOR_SCHOOL");
  assert.equal(createCall.args.data.pathway, "STEM");
});

test("learning area pathways are restricted to Senior School and valid values", async () => {
  const invalidPathway = await api("/api/v1/learning-areas", {
    user: admin,
    method: "POST",
    body: { name: "Biology", grade: "10", pathway: "Business" },
  });
  assert.equal(invalidPathway.status, 400);

  const nonSenior = await api("/api/v1/learning-areas", {
    user: admin,
    method: "POST",
    body: { name: "Science", grade: "Grade 4", pathway: "STEM" },
  });
  assert.equal(nonSenior.status, 400);
  assert.equal(callsFor("learningArea", "create").length, 0);
});

test("updating a Senior School learning area normalizes its pathway", async () => {
  handlers.set("learningArea.findUnique", () => ({
    id: 21,
    name: "History",
    grade: "10",
    level: "SENIOR_SCHOOL",
    pathway: "STEM",
    strands: [],
  }));
  handlers.set("learningArea.findMany", () => []);
  handlers.set("learningArea.update", (args) => ({ id: 21, ...args.data, strands: [] }));

  const res = await api("/api/v1/learning-areas/21", {
    user: admin,
    method: "PUT",
    body: { pathway: "Social Sciences" },
  });
  assert.equal(res.status, 200);
  const updateCall = callsFor("learningArea", "update")[0];
  assert.equal(updateCall.args.data.level, "SENIOR_SCHOOL");
  assert.equal(updateCall.args.data.pathway, "SOCIAL_SCIENCES");
});

test("catalog sync endpoint is admin-only and idempotent for an existing catalog", async () => {
  const teacher = { id: 5, role: "TEACHER", schoolId: 1, fullName: "Teacher", email: "t@a.test" };
  const forbidden = await api("/api/v1/learning-areas/catalog/sync", { user: teacher, method: "POST" });
  assert.equal(forbidden.status, 403);

  let id = 1;
  handlers.set("learningArea.findMany", () => CBC_CURRICULUM.map((area) => ({
    id: id++,
    name: area.name,
    grade: area.grade,
    level: area.level,
    pathway: area.pathway,
    strands: area.strands.map((strand) => ({
      id: id++,
      name: strand.name,
      subStrands: strand.subStrands.map((name) => ({ id: id++, name })),
    })),
  })));
  handlers.set("learningArea.count", () => CBC_CURRICULUM.length);

  const res = await api("/api/v1/learning-areas/catalog/sync", { user: admin, method: "POST" });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.areasAdded, 0);
  assert.equal(body.data.strandsAdded, 0);
  assert.equal(body.data.subStrandsAdded, 0);
  assert.equal(body.data.totalAreas, CBC_CURRICULUM.length);
  assert.equal(body.message, "CBC catalog is already up to date");
  assert.equal(callsFor("learningArea", "create").length, 0);
  assert.equal(callsFor("learningArea", "update").length, 0);
});

test("class creation stores Senior School pathways and rejects invalid values", async () => {
  handlers.set("class.create", (args) => ({ id: 7, ...args.data }));

  const created = await api("/api/v1/classes", {
    user: admin,
    method: "POST",
    body: { name: "Grade 10 North", grade: "Grade 10", stream: "North", pathway: "arts & sports science" },
  });
  assert.equal(created.status, 200);
  const createCall = callsFor("class", "create")[0];
  assert.equal(createCall.args.data.grade, "Grade 10");
  assert.equal(createCall.args.data.pathway, "ARTS_SPORTS_SCIENCE");

  const invalidSenior = await api("/api/v1/classes", {
    user: admin,
    method: "POST",
    body: { name: "Grade 10 South", grade: "10", pathway: "Business" },
  });
  assert.equal(invalidSenior.status, 400);

  const nonSenior = await api("/api/v1/classes", {
    user: admin,
    method: "POST",
    body: { name: "Grade 5 East", grade: "Grade 5", pathway: "STEM" },
  });
  assert.equal(nonSenior.status, 400);
  assert.equal(callsFor("class", "create").length, 1);
});

const summaryStudent = (overrides = {}) => ({
  id: 12,
  fullName: "Amina Wanjiku",
  admissionNo: "JMA-2027-001",
  class: { id: 3, name: "Grade 4 East", grade: "Grade 4", pathway: null },
  ...overrides,
});

test("assessment summaries group a learner's marks into one row per term", async () => {
  const student = summaryStudent();
  handlers.set("assessment.findMany", () => [
    { id: 1, studentId: 12, learningAreaId: 21, score: "EE1", term: "1", year: 2026, assessmentType: "FORMATIVE", student, learningArea: { id: 21, name: "English" } },
    { id: 2, studentId: 12, learningAreaId: 22, score: "ME1", term: "1", year: 2026, assessmentType: "FORMATIVE", student, learningArea: { id: 22, name: "Mathematics" } },
    { id: 3, studentId: 12, learningAreaId: 23, score: "BE2", term: "1", year: 2026, assessmentType: "SUMMATIVE", student, learningArea: { id: 23, name: "Integrated Science" } },
  ]);

  const res = await api("/api/v1/assessments/summary?term=1&year=2026&search=Amina", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.total, 1);
  assert.equal(body.data.groups.length, 1);
  const [group] = body.data.groups;
  assert.equal(group.student.fullName, "Amina Wanjiku");
  assert.equal(group.term, "1");
  assert.equal(group.year, 2026);
  assert.equal(group.kjsea.assessedCount, 3);
  assert.equal(group.kjsea.totalPoints, 15);
  assert.equal(group.kjsea.maxPoints, 24);
  assert.equal(group.kjsea.meanLevel.code, "ME2");
  assert.deepEqual(
    group.kjsea.subjects.map((subject) => [subject.name, subject.level?.code, subject.points]),
    [
      ["English", "EE1", 8],
      ["Mathematics", "ME1", 6],
      ["Integrated Science", "BE2", 1],
    ]
  );
  const call = callsFor("assessment", "findMany")[0];
  assert.equal(call.args.where.term, "1");
  assert.equal(call.args.where.year, 2026);
  assert.equal(call.args.where.student.schoolId, 1);
  assert.deepEqual(call.args.where.student.OR, [
    { fullName: { contains: "Amina" } },
    { admissionNo: { contains: "Amina" } },
  ]);
});

test("assessment markbook loads marks for the selected term and year", async () => {
  handlers.set("class.findFirst", () => ({
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Amina Wanjiku", admissionNo: "ADM-1" },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 21, name: "English", grade: "7", pathway: null },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, learningAreaId: 21, score: "EE1" },
  ]);

  const res = await api("/api/v1/assessments/markbook?classId=3&term=1&year=2027", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.year, 2027);
  assert.equal(body.data.assessments[0].score, "EE1");
  const where = callsFor("assessment", "findMany")[0].args.where;
  assert.equal(where.term, "1");
  assert.equal(where.year, 2027);
  assert.deepEqual(where.studentId, { in: [11] });
});

test("assessment summaries paginate distinct learners", async () => {
  const amina = summaryStudent();
  const brian = summaryStudent({ id: 13, fullName: "Brian Otieno", admissionNo: "JMA-2027-002" });
  handlers.set("assessment.findMany", () => [
    { id: 1, studentId: 13, learningAreaId: 21, score: "ME2", term: "1", assessmentType: null, student: brian, learningArea: { id: 21, name: "English" } },
    { id: 2, studentId: 12, learningAreaId: 21, score: "EE2", term: "1", assessmentType: null, student: amina, learningArea: { id: 21, name: "English" } },
    { id: 3, studentId: 12, learningAreaId: 22, score: "EE1", term: "1", assessmentType: null, student: amina, learningArea: { id: 22, name: "Mathematics" } },
  ]);

  const res = await api("/api/v1/assessments/summary?page=2&limit=1", { user: admin });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.total, 2);
  assert.equal(body.data.totalPages, 2);
  assert.equal(body.data.page, 2);
  assert.equal(body.data.groups.length, 1);
  assert.equal(body.data.groups[0].student.fullName, "Brian Otieno");
  assert.equal(body.data.groups[0].kjsea.assessedCount, 1);
});

test("assessment summaries force students to only see their own results", async () => {
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "Amina Wanjiku", email: "amina@a.test" };
  handlers.set("student.findUnique", () => ({ id: 12, schoolId: 1 }));
  handlers.set("assessment.findMany", () => [
    {
      id: 1,
      studentId: 12,
      learningAreaId: 21,
      score: "EE1",
      term: "1",
      assessmentType: null,
      student: summaryStudent(),
      learningArea: { id: 21, name: "English" },
    },
  ]);

  const res = await api("/api/v1/assessments/summary?studentId=999", { user: studentUser });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.total, 1);
  const call = callsFor("assessment", "findMany")[0];
  assert.equal(call.args.where.student.id, 12);
  assert.deepEqual(callsFor("assessment", "findMany")[0].args.where.student, { schoolId: 1, id: 12 });
});

test("bulk report card preview reports learner readiness within the school", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("class.findFirst", () => ({
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Amina Wanjiku", admissionNo: "ADM-1" },
    { id: 12, fullName: "Brian Otieno", admissionNo: "ADM-2" },
    { id: 13, fullName: "Cynthia Mwangi", admissionNo: "ADM-3" },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 1, name: "English", grade: "7", pathway: null },
    { id: 2, name: "Mathematics", grade: "7", pathway: null },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, learningAreaId: 1 },
    { studentId: 11, learningAreaId: 2 },
    { studentId: 12, learningAreaId: 1 },
  ]);
  handlers.set("reportCard.findMany", () => [{ id: 90, studentId: 12 }]);

  const res = await api("/api/v1/report-cards/bulk/preview?classId=3&term=1&year=2026", {
    user: teacherUser,
  });
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.equal(data.totalAreas, 2);
  assert.deepEqual(data.summary, { total: 3, ready: 1, partial: 1, noMarks: 1, existing: 1 });
  assert.deepEqual(
    data.learners.map((learner) => [learner.id, learner.status, learner.assessedAreas, learner.hasReport]),
    [
      [11, "READY", 2, false],
      [12, "PARTIAL", 1, true],
      [13, "NO_MARKS", 0, false],
    ]
  );
  assert.deepEqual(callsFor("class", "findFirst")[0].args.where, { id: 3, schoolId: 1 });
  assert.deepEqual(callsFor("assessment", "findMany")[0].args.where, {
    term: "1",
    year: 2026,
    studentId: { in: [11, 12, 13] },
  });
  assert.deepEqual(callsFor("reportCard", "findMany")[0].args.where, {
    term: "1",
    year: "2026",
    studentId: { in: [11, 12, 13] },
  });
});

test("bulk report cards skip existing and unmarked learners by default", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("class.findFirst", () => ({
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Amina Wanjiku", admissionNo: "ADM-1" },
    { id: 12, fullName: "Brian Otieno", admissionNo: "ADM-2" },
    { id: 13, fullName: "Cynthia Mwangi", admissionNo: "ADM-3" },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 1, name: "English", grade: "7", pathway: null },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, score: "EE1", learningArea: { id: 1, name: "English" } },
    { studentId: 13, score: "ME1", learningArea: { id: 1, name: "English" } },
  ]);
  handlers.set("learnerProfile.findMany", () => []);
  handlers.set("reportCard.findMany", () => [{ id: 77, studentId: 13 }]);
  handlers.set("reportCard.createMany", (args) => ({ count: args.data.length }));

  const res = await api("/api/v1/report-cards/bulk", {
    user: teacherUser,
    method: "POST",
    body: { classId: 3, term: "1", year: 2026 },
  });
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.equal(data.created, 1);
  assert.equal(data.refreshed, 0);
  assert.equal(data.skippedExisting, 1);
  assert.equal(data.skippedNoMarks, 1);
  assert.deepEqual(data.failed, []);

  const createCall = callsFor("reportCard", "createMany")[0];
  assert.equal(createCall.args.skipDuplicates, true);
  assert.equal(createCall.args.data.length, 1);
  assert.equal(createCall.args.data[0].studentId, 11);
  assert.equal(createCall.args.data[0].term, "1");
  assert.equal(createCall.args.data[0].year, "2026");
  assert.equal(createCall.args.data[0].overallGrade, "A");
  assert.equal(callsFor("reportCard", "update").length, 0);
});

test("bulk report cards refresh auto fields while preserving manual remarks", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("class.findFirst", () => ({
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Amina Wanjiku", admissionNo: "ADM-1" },
    { id: 12, fullName: "Brian Otieno", admissionNo: "ADM-2" },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 1, name: "English", grade: "7", pathway: null },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, score: "EE1", learningArea: { id: 1, name: "English" } },
    { studentId: 12, score: "BE2", learningArea: { id: 1, name: "English" } },
  ]);
  handlers.set("learnerProfile.findMany", () => [
    { studentId: 11, category: "COMMUNICATION", level: "BEGINNING" },
  ]);
  handlers.set("reportCard.findMany", () => [
    { id: 71, studentId: 11 },
    { id: 72, studentId: 12 },
  ]);
  handlers.set("reportCard.update", (args) => ({ id: args.where.id, ...args.data }));

  const res = await api("/api/v1/report-cards/bulk", {
    user: teacherUser,
    method: "POST",
    body: { classId: 3, term: "1", year: "2026", regenerateExisting: true },
  });
  assert.equal(res.status, 200);
  const { data } = await res.json();
  assert.equal(data.created, 0);
  assert.equal(data.refreshed, 2);
  assert.equal(data.skippedExisting, 0);
  assert.equal(callsFor("reportCard", "createMany").length, 0);

  const updates = callsFor("reportCard", "update");
  assert.deepEqual(updates.map((call) => call.args.where.id), [71, 72]);
  for (const call of updates) {
    assert.ok("overallGrade" in call.args.data);
    assert.ok("remark" in call.args.data);
    assert.ok("nextSteps" in call.args.data);
    assert.equal("teacherRemark" in call.args.data, false);
    assert.equal("principalRemark" in call.args.data, false);
  }
  assert.match(updates[0].args.data.remark, /closer support/);
});

test("bulk report cards reject learners outside the selected class", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("class.findFirst", () => ({
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  }));
  handlers.set("student.findMany", () => [
    { id: 11, fullName: "Amina Wanjiku", admissionNo: "ADM-1" },
  ]);

  const res = await api("/api/v1/report-cards/bulk", {
    user: teacherUser,
    method: "POST",
    body: { classId: 3, term: "1", year: "2026", studentIds: [11, 99] },
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.message, /not in this class/);
  assert.equal(callsFor("assessment", "findMany").length, 0);
  assert.equal(callsFor("reportCard", "createMany").length, 0);
  assert.deepEqual(callsFor("student", "findMany")[0].args.where, {
    schoolId: 1,
    classId: 3,
    id: { in: [11, 99] },
  });
});

test("students cannot preview or generate bulk report cards", async () => {
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };
  const preview = await api("/api/v1/report-cards/bulk/preview?classId=3&term=1&year=2026", {
    user: studentUser,
  });
  assert.equal(preview.status, 403);
  const bulk = await api("/api/v1/report-cards/bulk", {
    user: studentUser,
    method: "POST",
    body: { classId: 3, term: "1", year: "2026" },
  });
  assert.equal(bulk.status, 403);
  assert.equal(callsFor("class", "findFirst").length, 0);
});

test("single report card generation returns a friendly duplicate error", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  handlers.set("student.findUnique", () => ({
    id: 2,
    schoolId: 1,
    class: { grade: "7", pathway: null },
  }));
  handlers.set("reportCard.findFirst", () => null);
  handlers.set("assessment.findMany", () => [
    { studentId: 2, score: "EE1", learningArea: { id: 1, name: "English" } },
  ]);
  handlers.set("reportCard.create", () => {
    const err = new Error("Unique constraint failed");
    err.code = "P2002";
    throw err;
  });

  const res = await api("/api/v1/report-cards/generate", {
    user: teacherUser,
    method: "POST",
    body: { studentId: 2, term: "1", year: "2026" },
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.match(body.message, /already exists/);
});

test("teachers can download a class ZIP of individual report card PDFs", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  const klass = {
    id: 3,
    name: "Grade 7 North",
    grade: "7",
    stream: "North",
    pathway: null,
  };
  handlers.set("class.findFirst", () => klass);
  handlers.set("reportCard.findMany", () => [
    {
      id: 71,
      studentId: 11,
      term: "1",
      year: "2026",
      overallGrade: "A",
      remark: "Excellent performance.",
      strengths: "Strong communication",
      nextSteps: "Keep practicing",
      learnerProfileSummary: null,
      teacherRemark: "Great work",
      principalRemark: null,
      student: {
        id: 11,
        schoolId: 1,
        fullName: "Amina Wanjiku",
        admissionNo: "ADM-1",
        gender: "F",
        class: { ...klass },
      },
    },
    {
      id: 72,
      studentId: 12,
      term: "1",
      year: "2026",
      overallGrade: "B",
      remark: "Good performance.",
      strengths: null,
      nextSteps: "Keep practicing",
      learnerProfileSummary: null,
      teacherRemark: null,
      principalRemark: null,
      student: {
        id: 12,
        schoolId: 1,
        fullName: "Brian Otieno",
        admissionNo: "ADM-2",
        gender: "M",
        class: { ...klass },
      },
    },
  ]);
  handlers.set("assessment.findMany", () => [
    { studentId: 11, term: "1", year: 2026, score: "EE1", learningArea: { id: 1, name: "English" } },
    { studentId: 12, term: "1", year: 2026, score: "ME1", learningArea: { id: 1, name: "English" } },
  ]);
  handlers.set("learningArea.findMany", () => [
    { id: 1, name: "English", grade: "7", pathway: null },
  ]);
  handlers.set("schoolSettings.findFirst", () => ({ schoolName: "EDU LINK Academy" }));
  handlers.set("attendance.findMany", () => [
    { studentId: 11, term: "1", year: 2026, status: "PRESENT" },
    { studentId: 11, term: "1", year: 2026, status: "ABSENT" },
  ]);
  handlers.set("competency.findMany", () => [
    { studentId: 11, name: "Communication" },
  ]);
  handlers.set("teacher.findMany", () => [{ classId: 3, fullName: "Mrs Teacher" }]);

  const res = await api("/api/v1/export/report-cards/class/zip?classId=3&term=1&year=2026", {
    user: teacherUser,
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/zip/);
  assert.match(
    res.headers.get("content-disposition"),
    /report-cards-Grade-7-North-term-1-2026\.zip/
  );
  const buffer = Buffer.from(await res.arrayBuffer());
  assert.equal(buffer.subarray(0, 2).toString(), "PK");
  assert.ok(buffer.includes(Buffer.from("ReportCard_ADM-1_Term1_2026.pdf")));
  assert.ok(buffer.includes(Buffer.from("ReportCard_ADM-2_Term1_2026.pdf")));

  assert.deepEqual(callsFor("class", "findFirst")[0].args.where, { id: 3, schoolId: 1 });
  assert.deepEqual(callsFor("reportCard", "findMany")[0].args.where, {
    term: "1",
    year: "2026",
    student: { schoolId: 1, classId: 3 },
  });
  assert.equal(callsFor("reportCard", "findUnique").length, 0);
  assert.equal(callsFor("assessment", "findMany").length, 1);
  assert.equal(callsFor("teacher", "findMany").length, 1);
});

test("class report card ZIP export is scoped and restricted to staff", async () => {
  const teacherUser = { id: 50, role: "TEACHER", schoolId: 1, fullName: "T", email: "t@a.test" };
  const studentUser = { id: 40, role: "STUDENT", schoolId: 1, fullName: "S", email: "s@a.test" };

  const forbidden = await api("/api/v1/export/report-cards/class/zip?classId=3&term=1&year=2026", {
    user: studentUser,
  });
  assert.equal(forbidden.status, 403);
  assert.equal(callsFor("class", "findFirst").length, 0);

  handlers.set("class.findFirst", () => null);
  const notFound = await api("/api/v1/export/report-cards/class/zip?classId=99&term=1&year=2026", {
    user: teacherUser,
  });
  assert.equal(notFound.status, 404);
  assert.equal(callsFor("reportCard", "findMany").length, 0);
});
