import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validate, validateParams, schemas } from "../src/middleware/validate.js";
import { paginate } from "../src/middleware/paginate.js";

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test("returns all body field errors in a 400 response", () => {
  const req = {
    body: { admissionNo: "", fullName: "A", gender: "INVALID", dob: "not-a-date" },
  };
  const res = response();
  let calledNext = false;

  validate(schemas.createStudent)(req, res, () => { calledNext = true; });

  assert.equal(res.statusCode, 400);
  assert.equal(calledNext, false);
  assert.match(res.body.message, /body\.admissionNo/);
  assert.ok(res.body.errors.some((issue) => issue.field === "body.gender"));
  assert.ok(res.body.errors.some((issue) => issue.field === "body.dob"));
});

test("validates URL parameters with field-specific errors", () => {
  const req = { params: { id: "abc" } };
  const res = response();
  let calledNext = false;

  validateParams(schemas.idParams)(req, res, () => { calledNext = true; });

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.errors[0].field, "params.id");
  assert.equal(calledNext, false);
});

test("preserves password whitespace instead of silently rewriting credentials", () => {
  const req = {
    body: {
      fullName: "Test User",
      email: "test@example.com",
      password: "  valid passphrase  ",
      role: "TEACHER",
    },
  };
  const res = response();
  let calledNext = false;

  validate(schemas.createUser)(req, res, () => { calledNext = true; });

  assert.equal(calledNext, true);
  assert.equal(req.body.password, "  valid passphrase  ");
});

test("rejects malformed pagination instead of silently resetting to page one", () => {
  const req = { query: { page: "nope" } };
  const res = response();
  let calledNext = false;

  paginate()(req, res, () => { calledNext = true; });

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /query\.page/);
  assert.equal(calledNext, false);
});

test("accepts nullable optional exam term and structured TPAD fields from the client", () => {
  assert.equal(schemas.createExamSession.safeParse({
    name: "Mid-term",
    type: "MOCK",
    year: "2026",
    term: null,
    subjects: ["Mathematics"],
  }).success, true);

  assert.equal(schemas.upsertTpadSubmission.safeParse({
    term: "1",
    year: 2026,
    overallRating: "Good",
    comments: "Making progress",
    status: "DRAFT",
  }).success, true);
});

test("all route references point to a defined validation schema", () => {
  const routesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/routes");
  const missing = [];

  for (const file of fs.readdirSync(routesDir).filter((name) => name.endsWith(".js"))) {
    const source = fs.readFileSync(path.join(routesDir, file), "utf8");
    for (const [, name] of source.matchAll(/schemas\.([A-Za-z0-9_]+)/g)) {
      if (!schemas[name]) missing.push(`${file}: ${name}`);
    }
  }

  assert.deepEqual(missing, []);
});
