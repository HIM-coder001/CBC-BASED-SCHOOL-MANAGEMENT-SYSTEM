import test from "node:test";
import assert from "node:assert/strict";
import { exportGradesToCSV } from "../src/utils/export.utils.js";
import { SAFE_USER_SELECT } from "../src/utils/session.js";
import { schoolIdOf, assertSameSchool } from "../src/utils/tenant.js";

test("grades CSV escapes quotes and neutralizes spreadsheet formulas", () => {
  const csv = exportGradesToCSV([
    {
      student: { fullName: '=HYPERLINK("http://evil.example","click")', admissionNo: "A,1" },
      learningArea: { name: 'Say "hi"' },
      score: "EE1",
      term: "1",
      createdAt: new Date("2026-01-01"),
    },
  ]);
  const dataLine = csv.split("\n")[1];
  assert.match(dataLine, /"'=HYPERLINK\(""http:\/\/evil\.example"",""click""\)"/);
  assert.match(dataLine, /"A,1"/);
  assert.match(dataLine, /"Say ""hi"""/);
  assert.match(dataLine, /"EE1","8"/);
});

test("SAFE_USER_SELECT never exposes credentials", () => {
  assert.equal("password" in SAFE_USER_SELECT, false);
  assert.equal("passwordResetToken" in SAFE_USER_SELECT, false);
  assert.equal("passwordResetExpires" in SAFE_USER_SELECT, false);
  assert.equal(SAFE_USER_SELECT.id, true);
});

test("tenant helpers reject missing school ids and mismatched schools", () => {
  assert.throws(() => schoolIdOf({ user: { schoolId: null } }), (err) => err.status === 403);
  assert.throws(
    () => assertSameSchool(2, { user: { role: "ADMIN", schoolId: 1 } }),
    (err) => err.status === 404
  );
  assert.doesNotThrow(() => assertSameSchool(1, { user: { role: "ADMIN", schoolId: 1 } }));
});
