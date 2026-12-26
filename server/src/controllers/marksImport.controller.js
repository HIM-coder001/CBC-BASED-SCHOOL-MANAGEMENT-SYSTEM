import ExcelJS from "exceljs";
import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import {
  KJSEA_LEVELS,
  filterLearningAreasByGrade,
  orderLearningAreas,
  normalizeLevelCode,
} from "../utils/kjsea.js";
import { parseMarksFile, mapMarksHeaders } from "../utils/marksImport.js";
import { writeAssessmentMatrix } from "../utils/assessmentMatrix.js";
import { normalizeAssessmentYear } from "../utils/assessmentYear.js";
import { formatGradeLabel, formatPathwayLabel } from "../data/cbcLevels.js";

const AREA_SELECT = { id: true, name: true, grade: true, pathway: true };
const MAX_REPORTED_ERRORS = 50;
const LEVEL_CODES_FORMULA = '"EE1,EE2,ME1,ME2,AE1,AE2,BE1,BE2"';

const columnLetter = (columnNumber) => {
  let result = "";
  let n = columnNumber;
  while (n > 0) {
    const remainder = (n - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
};

const getQuery = (req) => {
  const query = req.validated?.query ?? req.query;
  const term = String(query.term ?? "").trim();
  const year = normalizeAssessmentYear(query.year);
  return {
    classId: Number(query.classId),
    term,
    year,
  };
};

const loadMarksContext = async ({ classId, term, year, schoolId }) => {
  if (!year) return { error: "A valid four-digit year is required", status: 400 };
  const klass = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: { id: true, name: true, grade: true, stream: true, pathway: true },
  });
  if (!klass) return { error: "Class not found", status: 404 };

  const [students, catalog] = await Promise.all([
    prisma.student.findMany({
      where: { schoolId, classId },
      select: { id: true, fullName: true, admissionNo: true },
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
    }),
    prisma.learningArea.findMany({ select: AREA_SELECT }),
  ]);
  const learningAreas = orderLearningAreas(filterLearningAreasByGrade(catalog, klass.grade, klass.pathway));
  if (learningAreas.length === 0) {
    const pathwayLabel = formatPathwayLabel(klass.pathway);
    const scope = `${formatGradeLabel(klass.grade)}${pathwayLabel ? ` (${pathwayLabel} pathway)` : ""}`;
    return {
      error: `No learning areas are configured for ${scope}. Add or sync learning areas first.`,
      status: 400,
    };
  }
  return { klass, students, learningAreas, term, year };
};

export const downloadMarksTemplate = async (req, res) => {
  try {
    const { classId, term, year } = getQuery(req);
    const context = await loadMarksContext({ classId, term, year, schoolId: req.user.schoolId });
    if (context.error) return error(res, context.error, context.status);
    const { klass, students, learningAreas } = context;
    if (students.length === 0) return error(res, "No learners are enrolled in this class.", 400);

    const studentIds = students.map((student) => student.id);
    const areaIds = learningAreas.map((area) => area.id);
    const assessments = await prisma.assessment.findMany({
      where: {
        term,
        year,
        studentId: { in: studentIds },
        learningAreaId: { in: areaIds },
      },
      select: { studentId: true, learningAreaId: true, score: true },
    });
    const scoreByCell = new Map(
      assessments.map((row) => [
        `${row.studentId}:${row.learningAreaId}`,
        normalizeLevelCode(row.score) ?? "",
      ])
    );

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "EDU LINK";
    workbook.title = `KJSEA marks template - ${klass.name} - Term ${term} ${year}`;

    const sheet = workbook.addWorksheet("Marks");
    const headers = ["Admission No", "Student Name", ...learningAreas.map((area) => area.name)];
    sheet.addRow(headers);

    for (const student of students) {
      sheet.addRow([
        student.admissionNo,
        student.fullName,
        ...learningAreas.map((area) => scoreByCell.get(`${student.id}:${area.id}`) ?? ""),
      ]);
    }

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FF0F172A" } };
    headerRow.alignment = { vertical: "middle", wrapText: true };
    headerRow.height = 32;
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE0F2FE" } };
      cell.border = { bottom: { style: "thin", color: { argb: "FF7DD3FC" } } };
    });

    sheet.columns = headers.map((header, index) => ({
      width: index === 0 ? 18 : index === 1 ? 28 : Math.min(30, Math.max(16, header.length + 3)),
    }));
    sheet.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];

    const lastRow = students.length + 1;
    for (let column = 3; column <= headers.length; column++) {
      const letter = columnLetter(column);
      sheet.dataValidations.add(`${letter}2:${letter}${lastRow}`, {
        type: "list",
        allowBlank: true,
        formulae: [LEVEL_CODES_FORMULA],
        showErrorMessage: true,
        errorTitle: "Invalid KJSEA level",
        error: "Use EE1, EE2, ME1, ME2, AE1, AE2, BE1, or BE2.",
      });
    }

    const info = workbook.addWorksheet("Instructions");
    info.addRow(["EDU LINK — CBC Marks Import"]);
    info.addRow([`Class: ${klass.name}`]);
    info.addRow([`Grade: ${formatGradeLabel(klass.grade)}${klass.pathway ? ` · ${formatPathwayLabel(klass.pathway)} pathway` : ""}`]);
    info.addRow([`Term: ${term}`]);
    info.addRow([`Year: ${year}`]);
    info.addRow([]);
    info.addRow(["How to use this template"]);
    info.addRow(["1. Enter a CBC performance level for each learning area, or leave a cell blank to skip it."]);
    info.addRow(["2. Valid levels are EE1–EE2, ME1–ME2, AE1–AE2, and BE1–BE2. Legacy EE/ME/AE/BE are also accepted on upload."]);
    info.addRow(["3. Do not rename the Admission No or learning area column headings."]);
    info.addRow(["4. Existing marks are pre-filled. Uploading updates changed cells and adds new ones."]);
    info.addRow(["5. Learners not enrolled in this class are reported as row errors and skipped."]);
    info.addRow([]);
    info.addRow(["Level", "Meaning", "Points"]);
    for (const level of KJSEA_LEVELS) {
      info.addRow([level.code, level.label, level.points]);
    }
    info.getRow(1).font = { bold: true, size: 14 };
    info.getRow(7).font = { bold: true };
    info.getRow(14).font = { bold: true };
    info.getColumn(1).width = 85;
    info.getColumn(2).width = 30;
    info.getColumn(3).width = 12;

    const buffer = await workbook.xlsx.writeBuffer();
    const safeClass = String(klass.name).replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 40) || `class-${klass.id}`;
    const safeTerm = term.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 20) || "term";
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="marks-template-${safeClass}-${safeTerm}-${year}.xlsx"`);
    return res.send(Buffer.from(buffer));
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const importMarks = async (req, res) => {
  try {
    if (!req.file) return error(res, "Upload an Excel (.xlsx) or CSV (.csv) file.", 400);
    const { classId, term, year } = getQuery(req);
    const context = await loadMarksContext({ classId, term, year, schoolId: req.user.schoolId });
    if (context.error) return error(res, context.error, context.status);
    const { klass, students, learningAreas } = context;
    if (students.length === 0) return error(res, "No learners are enrolled in this class.", 400);

    const { headers, dataRows } = await parseMarksFile(req.file.buffer, req.file.originalname);
    const { admissionIndex, areaColumns } = mapMarksHeaders(headers, learningAreas);

    const studentByAdmission = new Map();
    for (const student of students) {
      const key = String(student.admissionNo ?? "").trim().toLowerCase();
      if (key && !studentByAdmission.has(key)) studentByAdmission.set(key, student);
    }

    const entriesMap = new Map();
    const rowErrors = [];

    for (const { rowNumber, cells } of dataRows) {
      if (!cells.some((cell) => String(cell ?? "").trim() !== "")) continue;
      const admissionNo = String(cells[admissionIndex] ?? "").trim();
      if (!admissionNo) {
        rowErrors.push({ row: rowNumber, message: "Admission No is required." });
        continue;
      }
      const student = studentByAdmission.get(admissionNo.toLowerCase());
      if (!student) {
        rowErrors.push({
          row: rowNumber,
          message: `Admission No "${admissionNo}" is not enrolled in ${klass.name}.`,
        });
        continue;
      }

      const rowEntries = [];
      const rowIssues = [];
      for (const { index, area } of areaColumns) {
        const raw = String(cells[index] ?? "").trim();
        if (!raw) continue;
        const normalized = normalizeLevelCode(raw);
        if (!normalized) {
          rowIssues.push(`Invalid level "${raw}" for ${area.name} (use EE1–BE2).`);
          continue;
        }
        rowEntries.push({
          studentId: student.id,
          learningAreaId: area.id,
          score: normalized,
        });
      }
      if (rowIssues.length > 0) {
        rowErrors.push({ row: rowNumber, message: rowIssues.join(" ") });
        continue;
      }
      for (const entry of rowEntries) {
        entriesMap.set(`${entry.studentId}:${entry.learningAreaId}`, entry);
      }
    }

    const entries = [...entriesMap.values()];
    let updated = 0;
    if (entries.length > 0) {
      const studentIds = [...new Set(entries.map((entry) => entry.studentId))];
      const areaIds = [...new Set(entries.map((entry) => entry.learningAreaId))];
      const existing = await prisma.assessment.findMany({
        where: {
          term,
          year,
          studentId: { in: studentIds },
          learningAreaId: { in: areaIds },
        },
        select: { studentId: true, learningAreaId: true },
      });
      const existingKeys = new Set(existing.map((row) => `${row.studentId}:${row.learningAreaId}`));
      await writeAssessmentMatrix({ entries, term, year });
      updated = entries.filter((entry) => existingKeys.has(`${entry.studentId}:${entry.learningAreaId}`)).length;
    }

    const result = {
      created: entries.length - updated,
      updated,
      total: entries.length,
      errorCount: rowErrors.length,
      errors: rowErrors.slice(0, MAX_REPORTED_ERRORS),
    };
    const message = entries.length > 0
      ? `Imported ${entries.length} mark${entries.length === 1 ? "" : "s"}`
      : "No marks were imported";
    return success(res, result, message);
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};
