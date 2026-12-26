import path from "path";
import { fileURLToPath } from "url";
import { mkdirSync } from "fs";
import ExcelJS from "exceljs";
import { CBC_CURRICULUM } from "../src/data/cbcCurriculum.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outDir = path.join(root, "templates", "import");
mkdirSync(outDir, { recursive: true });

const BRAND = "FF0F766E";
const LIGHT = "FFF0FDFA";
const BORDER = "FFD1D5DB";

const grades = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const classRows = grades.flatMap((grade) => [
  [`Grade ${grade} East`, `Grade ${grade}`, "East"],
  [`Grade ${grade} West`, `Grade ${grade}`, "West"],
]);

const learners = [
  ["Amina Wanjiku", "Female", "2020-05-12"],
  ["Brian Otieno", "Male", "2020-09-03"],
  ["Chloe Wambui", "Female", "2020-02-21"],
  ["David Kiprop", "Male", "2020-11-15"],
  ["Esther Njeri", "Female", "2019-04-08"],
  ["Felix Mutua", "Male", "2019-08-19"],
  ["Grace Achieng", "Female", "2019-01-30"],
  ["Henry Kariuki", "Male", "2019-06-25"],
  ["Irene Chebet", "Female", "2018-03-14"],
  ["Joseph Mwangi", "Male", "2018-07-02"],
  ["Karen Atieno", "Female", "2018-10-11"],
  ["Lewis Kiptoo", "Male", "2018-12-05"],
  ["Mercy Wairimu", "Female", "2017-05-18"],
  ["Nathan Ochieng", "Male", "2017-09-27"],
  ["Olive Nafula", "Female", "2017-02-09"],
  ["Peter Musyoka", "Male", "2017-11-30"],
  ["Queen Muthoni", "Female", "2016-04-22"],
  ["Samuel Kipchoge", "Male", "2016-08-16"],
  ["Tabitha Wanjala", "Female", "2016-01-12"],
  ["Victor Njoroge", "Male", "2016-06-03"],
  ["Winnie Adhiambo", "Female", "2015-03-25"],
  ["Xavier Maina", "Male", "2015-07-14"],
  ["Yvonne Nyambura", "Female", "2015-10-29"],
  ["Zachary Mutai", "Male", "2015-12-08"],
  ["Alice Wafula", "Female", "2014-05-06"],
  ["Benard Korir", "Male", "2014-09-21"],
  ["Caroline Mueni", "Female", "2014-02-17"],
  ["Dennis Omondi", "Male", "2014-11-04"],
  ["Edith Wanjiku", "Female", "2013-04-30"],
  ["Francis Githinji", "Male", "2013-08-12"],
  ["Gladys Akinyi", "Female", "2013-01-19"],
  ["Isaac Kiprotich", "Male", "2013-06-28"],
  ["Jane Wambua", "Female", "2012-03-11"],
  ["Kevin Mbugua", "Male", "2012-07-23"],
  ["Lydia Chepkoech", "Female", "2012-10-07"],
  ["Martin Barasa", "Male", "2012-12-17"],
];

const studentRows = learners.map(([name, gender, dob], index) => {
  const classRow = classRows[Math.floor(index / 2)];
  const admissionNo = `JMA-2027-${String(index + 1).padStart(3, "0")}`;
  return [admissionNo, name, gender, dob, classRow[0], ""];
});

const teacherRows = [
  ["grace.mwangi@joymaxacademy.ac.ke", "Grace Wanjiku Mwangi", "TSC/100001", "0700000101", "English"],
  ["peter.ochieng@joymaxacademy.ac.ke", "Peter Otieno Ochieng", "TSC/100002", "0700000102", "Kiswahili"],
  ["faith.kamau@joymaxacademy.ac.ke", "Faith Njeri Kamau", "TSC/100003", "0700000103", "Mathematics"],
  ["daniel.mutai@joymaxacademy.ac.ke", "Daniel Kipchoge Mutai", "TSC/100004", "0700000104", "Science and Technology"],
  ["mercy.odhiambo@joymaxacademy.ac.ke", "Mercy Achieng Odhiambo", "TSC/100005", "0700000105", "Social Studies"],
  ["james.karanja@joymaxacademy.ac.ke", "James Mwangi Karanja", "TSC/100006", "0700000106", "Religious Education"],
  ["esther.njoroge@joymaxacademy.ac.ke", "Esther Wambui Njoroge", "TSC/100007", "0700000107", "Agriculture and Nutrition"],
  ["samuel.onyango@joymaxacademy.ac.ke", "Samuel Ouma Onyango", "TSC/100008", "0700000108", "Creative Arts"],
  ["lucy.maina@joymaxacademy.ac.ke", "Lucy Wanjiru Maina", "TSC/100009", "0700000109", "Pre-Technical and Pre-Career Education"],
  ["brian.korir@joymaxacademy.ac.ke", "Brian Kiprotich Korir", "TSC/100010", "0700000110", "Integrated Science"],
  ["ann.githinji@joymaxacademy.ac.ke", "Ann Wairimu Githinji", "TSC/100011", "0700000111", "Creative Arts and Sports"],
  ["joseph.musyoka@joymaxacademy.ac.ke", "Joseph Mutua Musyoka", "TSC/100012", "0700000112", "Environmental Activities"],
  ["catherine.omondi@joymaxacademy.ac.ke", "Catherine Atieno Omondi", "TSC/100013", "0700000113", "Hygiene and Nutrition Activities"],
  ["michael.njuguna@joymaxacademy.ac.ke", "Michael Kariuki Njuguna", "TSC/100014", "0700000114", "Movement and Creative Activities"],
  ["sarah.ruto@joymaxacademy.ac.ke", "Sarah Chebet Ruto", "TSC/100015", "0700000115", "Mathematical Activities"],
  ["paul.kimani@joymaxacademy.ac.ke", "Paul Mbugua Kimani", "TSC/100016", "0700000116", "Language Activities"],
  ["rebecca.waweru@joymaxacademy.ac.ke", "Rebecca Nyambura Waweru", "TSC/100017", "0700000117", "English"],
  ["stephen.oduor@joymaxacademy.ac.ke", "Stephen Ochieng Oduor", "TSC/100018", "0700000118", "Kiswahili"],
];

const parentRows = [
  ["Mary Wanjiku Kamau", "mary.wanjiku@example.com", "0722000201", "Farmer"],
  ["John Otieno Ouma", "john.ouma@example.com", "0722000202", "Teacher"],
  ["Alice Wambui Njoroge", "alice.njoroge@example.com", "0722000203", "Business Owner"],
  ["David Kiprop Chepkwony", "david.chepkwony@example.com", "0722000204", "Driver"],
  ["Esther Njeri Mwangi", "esther.mwangi@example.com", "0722000205", "Tailor"],
  ["Peter Mutua Musyoka", "peter.musyoka@example.com", "0722000206", "Mason"],
  ["Grace Achieng Owino", "grace.owino@example.com", "0722000207", "Nurse"],
  ["James Kariuki Mburu", "james.mburu@example.com", "0722000208", "Civil Servant"],
  ["Irene Chebet Langat", "irene.langat@example.com", "0722000209", "Shopkeeper"],
  ["Joseph Mwangi Kinyua", "joseph.kinyua@example.com", "0722000210", "Mechanic"],
  ["Karen Atieno Odhiambo", "karen.odhiambo@example.com", "0722000211", "Accountant"],
  ["Lewis Kiptoo Sang", "lewis.sang@example.com", "0722000212", "Farmer"],
  ["Mercy Wairimu Gathogo", "mercy.gathogo@example.com", "0722000213", "Hairdresser"],
  ["Nathan Ochieng Owuor", "nathan.owuor@example.com", "0722000214", "Fisherman"],
  ["Olive Nafula Wanyama", "olive.wanyama@example.com", "0722000215", "Caterer"],
  ["Peter Musyoka Ndambuki", "peter.ndambuki@example.com", "0722000216", "Carpenter"],
  ["Queen Muthoni Wachira", "queen.wachira@example.com", "0722000217", "Banker"],
  ["Samuel Kipchoge Bett", "samuel.bett@example.com", "0722000218", "Police Officer"],
];

const learningAreasByGrade = new Map();
for (const area of CBC_CURRICULUM) {
  if (!learningAreasByGrade.has(area.grade)) learningAreasByGrade.set(area.grade, []);
  learningAreasByGrade.get(area.grade).push(area.name);
}

const CBC_LEVELS = [
  ["Pre-Primary (PP1–PP2)", "Language, Mathematical, Environmental, Psychomotor and Creative, Religious Activities"],
  ["Lower Primary (Grade 1–3)", "English, Kiswahili/KSL, Mathematics, Environmental Activities, Hygiene and Nutrition Activities, Religious Education Activities, Movement and Creative Activities"],
  ["Upper Primary (Grade 4–6)", "English, Kiswahili/KSL, Mathematics, Science and Technology, Social Studies, Religious Education, Agriculture and Nutrition, Creative Arts"],
  ["Junior School (Grade 7–9)", "English, Kiswahili/KSL, Mathematics, Integrated Science, Social Studies, Religious Education, Pre-Technical and Pre-Career Education, Agriculture and Nutrition, Creative Arts and Sports"],
];

const TEMPLATES = [
  {
    file: "classes.xlsx",
    sheetName: "Classes",
    columns: [
      { header: "Name", width: 24, required: true, note: "Class name as you want it shown, e.g. Grade 1 East" },
      { header: "Grade", width: 14, required: true, note: "CBC grade label, e.g. Grade 1 or 1" },
      { header: "Stream", width: 16, required: false, note: "Optional stream, e.g. East" },
    ],
    rows: classRows,
    rules: [
      "Import classes before students so learners can be assigned to a class.",
      "Starter rows cover CBC Grade 1–9 with East and West streams; rename or delete streams to match your school.",
      "A class with the same Name, Grade and Stream already in the school is skipped.",
      "Name and Grade are required. Stream is optional.",
    ],
  },
  {
    file: "students.xlsx",
    sheetName: "Students",
    columns: [
      { header: "Admission number", width: 22, required: true, note: "Unique admission number, e.g. JMA-2027-001", text: true },
      { header: "Full name", width: 30, required: true, note: "Learner's full name" },
      { header: "Gender", width: 14, required: true, note: "Male, Female or Other", validation: "gender" },
      { header: "Date of birth", width: 18, required: true, note: "Date format yyyy-mm-dd. Learner must be aged 3–25.", date: true },
      { header: "Class", width: 22, required: false, note: "Optional. Must match an existing class name (or grade if that grade has one class)." },
      { header: "NEMIS UPI", width: 22, required: false, note: "Optional NEMIS UPI number", text: true },
    ],
    rows: studentRows,
    rules: [
      "Starter rows place two learners in each CBC Grade 1–9 stream with age-appropriate dates of birth; replace with your real learner list before uploading.",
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
      { header: "Email", width: 34, required: true, note: "Unique login email" },
      { header: "Full name", width: 30, required: true, note: "Teacher's full name" },
      { header: "TSC No", width: 18, required: true, note: "TSC number (any text format)", text: true },
      { header: "Phone", width: 16, required: true, note: "Phone number, at least 7 digits", text: true },
      { header: "Subject", width: 30, required: false, note: "Optional CBC learning area, defaults to General" },
    ],
    rows: teacherRows,
    rules: [
      "Starter rows cover CBC learning areas across Lower Primary, Upper Primary and Junior School; replace names, TSC numbers and contacts with real staff before uploading.",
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
    rows: parentRows,
    rules: [
      "Starter rows provide one parent/guardian contact sample per two CBC classes; replace emails and phone numbers with real contacts before uploading.",
      "Full name, Email and Phone are required.",
      "Email must be valid and unique across the system; phone must be at least 7 characters.",
      "Each parent gets a user account with a random initial password.",
      "Parents should use Forgot password on the login page to set their own password.",
    ],
  },
];

const fill = (argb) => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = { style: "thin", color: { argb: BORDER } };

const styleHeaderRow = (row, columnCount, light = false) => {
  row.height = 24;
  for (let col = 1; col <= columnCount; col++) {
    const cell = row.getCell(col);
    cell.font = light
      ? { bold: true, color: { argb: "FF0F172A" }, size: 11 }
      : { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    if (light) cell.fill = fill(LIGHT);
    else cell.fill = fill(BRAND);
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
  styleHeaderRow(sheet.getRow(1), template.columns.length);
  sheet.addRows(template.rows);
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: template.rows.length + 1, column: template.columns.length },
  };

  template.columns.forEach((col, index) => {
    const letter = sheet.getColumn(index + 1).letter;
    if (col.text) sheet.getColumn(index + 1).numFmt = "@";
    if (col.date) sheet.getColumn(index + 1).numFmt = "yyyy-mm-dd";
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
  sheet.columns = [{ width: 26 }, { width: 60 }, { width: 26 }];

  const addTitle = (text, size = 14) => {
    const row = sheet.addRow([text]);
    row.getCell(1).font = { bold: true, size, color: { argb: "FF0F172A" } };
    return row;
  };

  addTitle(`EDU LINK — ${template.sheetName} import template (CBC starter data)`, 15);
  sheet.addRow([]);

  addTitle("Before you upload", 12);
  const steps = [
    `The first worksheet (${template.sheetName}) already contains editable CBC-aligned starter rows. Replace or delete them with your school's real records before uploading.`,
    "Keep the column headings in row 1 exactly as provided. Do not rename, reorder or remove them.",
    "The importer only reads the FIRST worksheet. This Instructions sheet and the CBC Reference sheet are ignored.",
    "Blank rows are skipped. Save as Excel Workbook (.xlsx), max 5 MB, then upload from Import Data in EDU LINK.",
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
  styleHeaderRow(headerRow, 3);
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
};

const buildCbcReferenceSheet = (workbook) => {
  const sheet = workbook.addWorksheet("CBC Reference");
  sheet.columns = [{ width: 28 }, { width: 76 }, { width: 48 }];

  const addTitle = (text, size = 14) => {
    const row = sheet.addRow([text]);
    row.getCell(1).font = { bold: true, size, color: { argb: "FF0F172A" } };
  };

  addTitle("Competency-Based Curriculum (CBC) structure in Kenya", 15);
  sheet.addRow([]);
  sheet.addRow(["Level", "Learning areas", ""]);
  styleHeaderRow(sheet.getRow(sheet.rowCount), 2);
  CBC_LEVELS.forEach(([level, areas]) => {
    const row = sheet.addRow([level, areas]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });
  sheet.addRow([]);

  addTitle("Learning areas tracked per grade in EDU LINK", 12);
  const gradeHeader = sheet.addRow(["Grade", "Learning areas", "Total"]);
  styleHeaderRow(gradeHeader, 3);
  grades.forEach((grade) => {
    const areas = learningAreasByGrade.get(grade) ?? [];
    const row = sheet.addRow([`Grade ${grade}`, areas.join(", "), `${areas.length} areas`]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
  });
  sheet.addRow([]);
  const note = sheet.addRow([
    "",
    "CBC levels: Pre-Primary (PP1–PP2), Primary (Grade 1–6: Lower Primary Grade 1–3, Upper Primary Grade 4–6), Junior School (Grade 7–9), Senior School (Grade 10–12). EDU LINK report cards follow the KJSEA 8-level scale (EE1–BE2) for Grade 1–9 learning areas.",
  ]);
  note.getCell(2).alignment = { wrapText: true, vertical: "top" };
  note.getCell(2).font = { italic: true, color: { argb: "FF475569" } };
};

for (const template of TEMPLATES) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "EDU LINK";
  workbook.created = new Date();
  buildDataSheet(workbook, template);
  buildInstructionsSheet(workbook, template);
  buildCbcReferenceSheet(workbook);
  const target = path.join(outDir, template.file);
  await workbook.xlsx.writeFile(target);
  console.log(`Wrote ${target} (${template.rows.length} starter rows)`);
}
