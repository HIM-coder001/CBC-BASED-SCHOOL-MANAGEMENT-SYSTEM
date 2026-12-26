import test from "node:test";
import assert from "node:assert/strict";
import {
  findImportedClass,
  getImportRowError,
  normalizeImportHeader,
  normalizeImportedGender,
  parseImportedDate,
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
  assert.equal(normalizeImportHeader("TSC number"), "tscnumber");
  assert.equal(normalizeImportHeader("Class (optional)"), "class");
  assert.equal(normalizeImportHeader("Stream (optional)"), "stream");
  assert.equal(normalizeImportHeader("Occupation (optional)"), "occupation");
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

test("parses Excel dates and rejects missing, invalid, or out-of-range dates", () => {
  const expected = new Date("2015-01-01T00:00:00.000Z");
  const excelSerial = (expected.getTime() - Date.UTC(1899, 11, 30)) / 86400000;
  assert.equal(parseImportedDate(expected)?.toISOString(), expected.toISOString());
  assert.equal(parseImportedDate(excelSerial)?.toISOString(), expected.toISOString());
  assert.equal(parseImportedDate("not-a-date"), null);
  assert.equal(parseImportedDate("2015-02-30"), null);
  assert.equal(parseImportedDate(""), null);
  assert.equal(parseImportedDate(new Date()), null);
});

test("converts spreadsheet database failures to safe row-level messages", () => {
  assert.equal(getImportRowError({ code: "P2002" }), "A record with this unique value already exists.");
  assert.equal(getImportRowError({ code: "P2003" }), "A referenced record is invalid.");
  assert.equal(getImportRowError(new Error("database credentials")), "Could not import this row. Check the values and try again.");
});
