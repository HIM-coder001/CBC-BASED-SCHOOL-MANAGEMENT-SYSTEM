import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseMarksCsv, parseMarksXlsx, mapMarksHeaders, normalizeMarksHeader } from "../src/utils/marksImport.js";

const AREAS = [
  { id: 1, name: "English", grade: "1" },
  { id: 2, name: "Mathematics", grade: "1" },
  { id: 3, name: "Science and Technology", grade: "4" },
];

test("CSV marks parser handles BOM, quoted fields, and blank rows", () => {
  const csv = "\uFEFFAdmission No,Student Name,Mathematics\r\nADM-001,\"Doe, Jane\",EE1\r\n\r\nADM-002,John, ME2 \r\n";
  const parsed = parseMarksCsv(Buffer.from(csv, "utf8"));
  assert.deepEqual(parsed.headers, ["Admission No", "Student Name", "Mathematics"]);
  assert.equal(parsed.dataRows.length, 2);
  assert.deepEqual(parsed.dataRows[0], { rowNumber: 2, cells: ["ADM-001", "Doe, Jane", "EE1"] });
  assert.deepEqual(parsed.dataRows[1], { rowNumber: 4, cells: ["ADM-002", "John", "ME2"] });
});

test("Excel marks parser reads headers and data rows", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Marks");
  sheet.addRow(["Admission No", "Student Name", "English", "Mathematics"]);
  sheet.addRow(["ADM-001", "Jane Doe", "EE1", "ME2"]);
  sheet.addRow(["ADM-002", "John Kim", "", "AE1"]);
  const buffer = await workbook.xlsx.writeBuffer();
  const parsed = await parseMarksXlsx(Buffer.from(buffer));
  assert.deepEqual(parsed.headers, ["Admission No", "Student Name", "English", "Mathematics"]);
  assert.equal(parsed.dataRows.length, 2);
  assert.deepEqual(parsed.dataRows[0].cells, ["ADM-001", "Jane Doe", "EE1", "ME2"]);
  assert.deepEqual(parsed.dataRows[1].cells, ["ADM-002", "John Kim", "", "AE1"]);
});

test("marks header mapper resolves admission and learning area columns", () => {
  const headers = ["Adm No", "Learner Name", "English", "MATHS"];
  assert.throws(
    () => mapMarksHeaders(headers, AREAS),
    /Unrecognized column: MATHS/
  );

  const mapped = mapMarksHeaders(["Admission Number", "Student Name", "English", "Mathematics"], AREAS);
  assert.equal(mapped.admissionIndex, 0);
  assert.deepEqual(mapped.areaColumns.map((column) => column.area.name), ["English", "Mathematics"]);
});

test("marks header mapper rejects missing admission or learning area columns", () => {
  assert.throws(
    () => mapMarksHeaders(["Student Name", "English"], AREAS),
    /Admission No column/
  );
  assert.throws(
    () => mapMarksHeaders(["Admission No", "Student Name"], AREAS),
    /No learning area columns/
  );
});

test("marks header normalization ignores punctuation and spacing", () => {
  assert.equal(normalizeMarksHeader("Pre-Technical & Pre-Career Education"), "pretechnicalprecareereducation");
});
