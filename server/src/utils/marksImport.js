import ExcelJS from "exceljs";

const ADMISSION_HEADER_KEYS = new Set([
  "admissionno",
  "admissionnumber",
  "admissionnum",
  "admno",
  "admnumber",
  "admission",
  "regno",
  "registrationno",
  "registrationnumber",
  "studentadmissionno",
]);

const IGNORED_HEADER_KEYS = new Set([
  "studentname",
  "learnername",
  "fullname",
  "name",
  "student",
  "sn",
  "no",
  "number",
  "index",
]);

const httpError = (message, status = 400) => Object.assign(new Error(message), { status });

export const normalizeMarksHeader = (value) =>
  String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");

export const cellText = (value) => {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (Array.isArray(value.richText)) return value.richText.map((part) => part.text ?? "").join("");
  if (value.text != null) return String(value.text);
  if (value.result != null) return String(value.result);
  return "";
};

const splitCsvRows = (text) => {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        value += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      row.push(value);
      value = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      row.push(value);
      value = "";
      rows.push(row);
      row = [];
      continue;
    }
    value += char;
  }
  if (value !== "" || row.length > 0) {
    row.push(value);
    rows.push(row);
  }
  return rows;
};

export const parseMarksCsv = (buffer) => {
  const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const rows = splitCsvRows(text);
  const headerIndex = rows.findIndex((cells) => cells.some((cell) => String(cell ?? "").trim() !== ""));
  if (headerIndex === -1) throw httpError("The CSV file is empty.", 400);
  const headers = rows[headerIndex].map((cell) => String(cell ?? "").trim());
  if (!headers.some(Boolean)) throw httpError("The first row must contain column headings.", 400);
  const dataRows = [];
  for (let index = headerIndex + 1; index < rows.length; index++) {
    const cells = rows[index].map((cell) => String(cell ?? "").trim());
    if (!cells.some(Boolean)) continue;
    dataRows.push({ rowNumber: index + 1, cells });
  }
  if (dataRows.length === 0) throw httpError("The file must contain at least one data row.", 400);
  return { headers, dataRows };
};

export const parseMarksXlsx = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw httpError("Upload a valid .xlsx workbook.", 400);
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw httpError("The workbook must contain a worksheet.", 400);
  const headerRow = sheet.getRow(1);
  const headerColumnCount = Math.max(headerRow.cellCount, sheet.columnCount ?? 0);
  const headers = [];
  for (let col = 1; col <= headerColumnCount; col++) {
    headers.push(cellText(headerRow.getCell(col).value).trim());
  }
  if (!headers.some(Boolean)) {
    throw httpError("The first worksheet row must contain column headings.", 400);
  }
  const dataRows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const cells = [];
    for (let col = 1; col <= Math.max(headers.length, row.cellCount); col++) {
      cells.push(cellText(row.getCell(col).value).trim());
    }
    if (cells.some(Boolean)) dataRows.push({ rowNumber, cells });
  });
  if (dataRows.length === 0) {
    throw httpError("The file must contain at least one data row.", 400);
  }
  return { headers, dataRows };
};

export const parseMarksFile = async (buffer, filename) => {
  const name = String(filename ?? "").toLowerCase();
  if (name.endsWith(".csv")) return parseMarksCsv(buffer);
  if (name.endsWith(".xlsx")) return parseMarksXlsx(buffer);
  throw httpError("Upload an Excel (.xlsx) or CSV (.csv) file.", 400);
};

export const mapMarksHeaders = (headers, learningAreas = []) => {
  const areaByHeader = new Map();
  for (const area of learningAreas) {
    const key = normalizeMarksHeader(area?.name);
    if (key && !areaByHeader.has(key)) areaByHeader.set(key, area);
  }

  let admissionIndex = -1;
  const areaColumns = [];
  const unknownHeaders = [];
  const seenAreas = new Set();

  headers.forEach((header, index) => {
    const key = normalizeMarksHeader(header);
    if (!key) return;
    if (ADMISSION_HEADER_KEYS.has(key)) {
      if (admissionIndex === -1) admissionIndex = index;
      return;
    }
    if (IGNORED_HEADER_KEYS.has(key)) return;
    const area = areaByHeader.get(key);
    if (!area) {
      unknownHeaders.push(String(header ?? "").trim());
      return;
    }
    if (!seenAreas.has(area.id)) {
      seenAreas.add(area.id);
      areaColumns.push({ index, area });
    }
  });

  if (admissionIndex === -1) {
    throw httpError("The file must include an Admission No column.", 400);
  }
  if (unknownHeaders.length > 0) {
    throw httpError(
      `Unrecognized column${unknownHeaders.length === 1 ? "" : "s"}: ${unknownHeaders.join(", ")}. Remove or rename them to match the learning areas for this class.`,
      400
    );
  }
  if (areaColumns.length === 0) {
    const examples = learningAreas.map((area) => area.name).join(", ");
    throw httpError(`No learning area columns were found. Expected columns such as: ${examples}.`, 400);
  }
  return { admissionIndex, areaColumns };
};
