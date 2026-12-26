import path from "path";
import { fileURLToPath } from "url";
import { mkdirSync } from "fs";
import ExcelJS from "exceljs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "templates", "import");
mkdirSync(outDir, { recursive: true });

const BRAND = "FF0F766E";
const LIGHT = "FFF0FDFA";
const BORDER = "FFD1D5DB";

const TEMPLATES = [
  {
    file: "classes.xlsx",
    sheetName: "Classes",
    columns: [
      { header: "Name", width: 24, required: true, note: "Class name as you want it shown, e.g. Grade 1 East" },
      { header: "Grade", width: 14, required: true, note: "Grade label, e.g. Grade 1 or 1" },
      { header: "Stream", width: 16, required: false, note: "Optional stream, e.g. East" },
    ],
    examples: [
      ["Grade 1 East", "Grade 1", "East"],
      ["Grade 1 West", "Grade 1", "West"],
      ["Grade 7", "Grade 7", ""],
    ],
    rules: [
      "Import classes before students so learners can be assigned to a class.",
      "A class with the same Name, Grade and Stream already in the school is skipped.",
      "Name and Grade are required. Stream is optional.",
    ],
  },
  {
    file: "students.xlsx",
    sheetName: "Students",
    columns: [
      { header: "Admission number", width: 22, required: true, note: "Unique admission number, e.g. ADM-001", text: true },
      { header: "Full name", width: 30, required: true, note: "Learner's full name" },
      { header: "Gender", width: 14, required: true, note: "Male, Female or Other", validation: "gender" },
      { header: "Date of birth", width: 18, required: true, note: "Date format yyyy-mm-dd. Learner must be aged 3–25.", date: true },
      { header: "Class", width: 22, required: false, note: "Optional. Must match an existing class name (or grade if that grade has one class)." },
      { header: "NEMIS UPI", width: 22, required: false, note: "Optional NEMIS UPI number", text: true },
    ],
    examples: [
      ["ADM-001", "Amina Wanjiku", "Female", "2018-05-12", "Grade 1 East", "01234567890"],
      ["ADM-002", "Brian Otieno", "Male", "2017-11-03", "Grade 7", ""],
    ],
    rules: [
      "Admission number, Full name, Gender and Date of birth are required.",
      "Gender must be Male, Female or Other.",
      "Date of birth must be yyyy-mm-dd (or a real Excel date) and the learner must be aged 3–25.",
      "Class is optional, but when supplied it must match an existing class name in the school.",
      "Import is blocked once your plan's learner limit is reached.",
      "Learners automatically inherit any matching fee structure invoices.",
    ],
  },
  {
    file: "teachers.xlsx",
    sheetName: "Teachers",
    columns: [
      { header: "Email", width: 30, required: true, note: "Unique login email" },
      { header: "Full name", width: 30, required: true, note: "Teacher's full name" },
      { header: "TSC No", width: 18, required: true, note: "TSC number (any text format)", text: true },
      { header: "Phone", width: 16, required: true, note: "Phone number, at least 7 digits", text: true },
      { header: "Subject", width: 22, required: false, note: "Optional, defaults to General" },
    ],
    examples: [
      ["jane.wanjiku@school.ac.ke", "Jane Wanjiku", "TSC/123456", "0712345678", "Mathematics"],
      ["peter.omondi@school.ac.ke", "Peter Omondi", "TSC/654321", "0723456789", "English"],
    ],
    rules: [
      "Email, Full name, TSC No and Phone are required.",
      "Email must be valid and unique across the system; phone must be at least 7 characters.",
      "Each teacher gets a user account with a random initial password.",
      "Staff should use Forgot password on the login page to set their own password.",
    ],
  },
  {
    file: "parents.xlsx",
    sheetName: "Parents",
    columns: [
      { header: "Full name", width: 30, required: true, note: "Parent or guardian's full name" },
      { header: "Email", width: 30, required: true, note: "Unique login email" },
      { header: "Phone", width: 16, required: true, note: "Phone number, at least 7 digits", text: true },
      { header: "Occupation", width: 22, required: false, note: "Optional occupation" },
    ],
    examples: [
      ["Mary Wanjiku", "mary.wanjiku@example.com", "0722111222", "Farmer"],
      ["John Otieno", "john.otieno@example.com", "0733444555", "Teacher"],
    ],
    rules: [
      "Full name, Email and Phone are required.",
      "Email must be valid and unique across the system; phone must be at least 7 characters.",
      "Each parent gets a user account with a random initial password.",
      "Parents should use Forgot password on the login page to set their own password.",
    ],
  },
];

const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = { style: "thin", color: { argb: BORDER } };

const styleHeader = (row, columnCount) => {
  row.height = 24;
  for (let col = 1; col <= columnCount; col++) {
    const cell = row.getCell(col);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = fill(BRAND);
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
  }
};

const buildDataSheet = (workbook, template) => {
  const sheet = workbook.addWorksheet(template.sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.columns = template.columns.map((col) => ({
    header: col.header,
    key: col.header,
    width: col.width,
  }));
  styleHeader(sheet.getRow(1), template.columns.length);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: template.columns.length },
  };

  template.columns.forEach((col, index) => {
    const letter = sheet.getColumn(index + 1).letter;
    if (col.text) {
      sheet.getColumn(index + 1).numFmt = "@";
    }
    if (col.date) {
      sheet.getColumn(index + 1).numFmt = "yyyy-mm-dd";
    }
    if (col.validation === "gender") {
      sheet.dataValidations.add(`${letter}2:${letter}1000`, {
        type: "list",
        allowBlank: false,
        formulae: ['"Male,Female,Other"'],
        showErrorMessage: true,
        errorTitle: "Invalid gender",
        error: "Choose Male, Female or Other.",
      });
    }
  });

  return sheet;
};

const buildInstructionsSheet = (workbook, template) => {
  const sheet = workbook.addWorksheet("Instructions & Example");
  sheet.columns = [
    { width: 26 },
    { width: 48 },
    { width: 22 },
  ];

  const addTitle = (text, size = 14) => {
    const row = sheet.addRow([text]);
    row.getCell(1).font = { bold: true, size, color: { argb: "FF0F172A" } };
    return row;
  };

  addTitle(`EDU LINK — ${template.sheetName} import template`, 15);
  sheet.addRow([]);

  addTitle("How to use this workbook", 12);
  const steps = [
    "Do not upload this template blank: enter your rows in the first worksheet (" + template.sheetName + "), starting at row 2.",
    "Keep the column headings in row 1 exactly as provided. Do not rename, reorder or remove them.",
    "The importer only reads the FIRST worksheet. This Instructions sheet is ignored and can stay.",
    "Save as Excel Workbook (.xlsx), max file size 5 MB, then upload it from Import Data in EDU LINK.",
    "Rows with errors are skipped and reported by row number; other valid rows are still imported.",
  ];
  steps.forEach((text, i) => {
    const row = sheet.addRow([`${i + 1}.`, text]);
    row.getCell(1).alignment = { horizontal: "right" };
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });
  sheet.addRow([]);

  addTitle("Columns", 12);
  const headerRow = sheet.addRow(["Column heading", "Required?", "Notes"]);
  for (let c = 1; c <= 3; c++) {
    const cell = headerRow.getCell(c);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = fill(BRAND);
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
  }
  template.columns.forEach((col) => {
    const row = sheet.addRow([col.header, col.required ? "Required" : "Optional", col.note]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).font = { color: { argb: col.required ? "FFB91C1C" : "FF047857" }, bold: true };
    row.getCell(3).alignment = { wrapText: true, vertical: "top" };
    for (let c = 1; c <= 3; c++) row.getCell(c).border = { top: thin, left: thin, bottom: thin, right: thin };
  });
  sheet.addRow([]);

  addTitle("Important rules", 12);
  template.rules.forEach((rule) => {
    const row = sheet.addRow(["", `• ${rule}`]);
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });
  sheet.addRow([]);

  addTitle("Example rows (for reference only)", 12);
  const exampleHeader = sheet.addRow(template.columns.map((col) => col.header));
  exampleHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FF0F172A" } };
    cell.fill = fill(LIGHT);
    cell.border = { top: thin, left: thin, bottom: thin, right: thin };
  });
  template.examples.forEach((example) => {
    const row = sheet.addRow(example);
    row.eachCell((cell) => {
      cell.border = { top: thin, left: thin, bottom: thin, right: thin };
    });
  });
  sheet.addRow([]);
  const note = sheet.addRow(["", "Copy your real data into the first worksheet, not into this example table."]);
  note.getCell(2).font = { italic: true, color: { argb: "FF64748B" } };
};

for (const template of TEMPLATES) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EDU LINK";
  workbook.created = new Date();
  buildDataSheet(workbook, template);
  buildInstructionsSheet(workbook, template);
  const target = path.join(outDir, template.file);
  await workbook.xlsx.writeFile(target);
  console.log(`Wrote ${target}`);
}
