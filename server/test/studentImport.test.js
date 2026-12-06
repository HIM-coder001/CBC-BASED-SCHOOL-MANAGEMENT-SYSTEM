import test from "node:test";
import assert from "node:assert/strict";
import {
  findImportedClass,
  normalizeImportHeader,
  normalizeImportedGender,
} from "../src/utils/studentImport.js";

const classes = [
  { id: 1, name: "Grade 3 East", grade: "3", stream: "East" },
  { id: 2, name: "Grade 3 West", grade: "3", stream: "West" },
  { id: 3, name: "Grade 4", grade: "4", stream: "" },
];

test("normalizes common student spreadsheet column headings", () => {
  assert.equal(normalizeImportHeader("Admission Number"), "admissionnumber");
  assert.equal(normalizeImportHeader("Full Name"), "fullname");
  assert.equal(normalizeImportHeader("Date of Birth"), "dateofbirth");
  assert.equal(normalizeImportHeader("Class Name"), "classname");
});

test("resolves class names and grade-stream labels", () => {
  assert.deepEqual(findImportedClass("grade 3 east", classes), { classId: 1, error: null });
  assert.deepEqual(findImportedClass("3 - West", classes), { classId: 2, error: null });
  assert.deepEqual(findImportedClass("Grade 4", classes), { classId: 3, error: null });
});

test("rejects ambiguous or unknown classes instead of importing unassigned", () => {
  assert.match(findImportedClass("3", classes).error, /multiple classes/i);
  assert.match(findImportedClass("Grade 9", classes).error, /does not match/i);
});

test("allows a blank class field and normalizes common gender values", () => {
  assert.deepEqual(findImportedClass("", classes), { classId: null, error: null });
  assert.equal(normalizeImportedGender("Female"), "FEMALE");
  assert.equal(normalizeImportedGender("M"), "MALE");
  assert.equal(normalizeImportedGender("unknown"), null);
});
