import test from "node:test";
import assert from "node:assert/strict";
import { buildStudentWhere } from "../src/utils/studentQuery.js";

test("builds a school-scoped grade filter before pagination", () => {
  assert.deepEqual(buildStudentWhere({ schoolId: 7, grade: "3" }), {
    schoolId: 7,
    class: { is: { schoolId: 7, grade: "3" } },
  });
});

test("combines grade and search filters without losing school scope", () => {
  assert.deepEqual(buildStudentWhere({ schoolId: 7, grade: "3", search: "Amina" }), {
    schoolId: 7,
    OR: [
      { fullName: { contains: "Amina" } },
      { admissionNo: { contains: "Amina" } },
    ],
    class: { is: { schoolId: 7, grade: "3" } },
  });
});

test("supports filtering students without a class", () => {
  assert.deepEqual(buildStudentWhere({ schoolId: 7, grade: "unassigned" }), {
    schoolId: 7,
    classId: null,
  });
});

test("supports school-scoped class roster filtering", () => {
  assert.deepEqual(buildStudentWhere({ schoolId: 7, classId: "4" }), {
    schoolId: 7,
    classId: 4,
  });
});
