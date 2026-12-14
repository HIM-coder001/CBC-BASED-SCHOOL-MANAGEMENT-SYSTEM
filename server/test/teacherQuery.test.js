import test from "node:test";
import assert from "node:assert/strict";
import { buildTeacherWhere } from "../src/utils/teacherQuery.js";

test("builds a school-scoped teacher search filter with staff-only fields", () => {
  assert.deepEqual(buildTeacherWhere({ schoolId: 4, search: "Jane" }), {
    schoolId: 4,
    OR: [
      { fullName: { contains: "Jane" } },
      { tscNo: { contains: "Jane" } },
      { subject: { contains: "Jane" } },
    ],
  });
});

test("omits TSC search for non-staff teacher listings", () => {
  const where = buildTeacherWhere({ schoolId: 4, search: "Jane", canViewPii: false });
  assert.deepEqual(where.OR, [
    { fullName: { contains: "Jane" } },
    { subject: { contains: "Jane" } },
  ]);
});

test("supports class, unassigned class, and subject filters", () => {
  assert.deepEqual(buildTeacherWhere({ schoolId: 4, classId: 7 }), {
    schoolId: 4,
    classId: 7,
  });
  assert.deepEqual(buildTeacherWhere({ schoolId: 4, classId: "unassigned" }), {
    schoolId: 4,
    classId: null,
  });
  assert.deepEqual(buildTeacherWhere({ schoolId: 4, subject: " Mathematics " }), {
    schoolId: 4,
    subject: "Mathematics",
  });
});
