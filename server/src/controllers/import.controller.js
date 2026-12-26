import ExcelJS from "exceljs";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { getStudentCapacity } from "../utils/subscription.js";
import { syncStudentFeeInvoices } from "../utils/feeInvoices.js";
import logger from "../utils/logger.js";
import {
  findImportedClass,
  getImportRowError,
  normalizeImportHeader,
  normalizeImportedGender,
  parseImportedDate,
} from "../utils/studentImport.js";

const parseSheet = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    const parseError = new Error("Upload a valid .xlsx workbook.");
    parseError.status = 400;
    throw parseError;
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    const parseError = new Error("The workbook must contain a worksheet.");
    parseError.status = 400;
    throw parseError;
  }
  const rows = [];
  const headers = [];
  sheet.getRow(1).eachCell((cell, col) => { headers[col] = normalizeImportHeader(cell.value); });
  if (!headers.some(Boolean)) {
    const parseError = new Error("The first worksheet row must contain column headings.");
    parseError.status = 400;
    throw parseError;
  }
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    row.eachCell((cell, col) => { obj[headers[col]] = cell.value; });
    if (Object.values(obj).some((v) => v != null && v !== "")) rows.push(obj);
  });
  if (rows.length === 0) {
    const parseError = new Error("The worksheet must contain at least one data row.");
    parseError.status = 400;
    throw parseError;
  }
  return rows;
};

const getImportSchoolId = (req) => {
  const schoolId = req.user?.schoolId;
  return Number.isSafeInteger(schoolId) && schoolId > 0 ? schoolId : null;
};

export const importStudents = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const schoolId = getImportSchoolId(req);
    if (!schoolId) return error(res, "Your account must be assigned to a school before importing records.", 403);
    const capacity = await getStudentCapacity(schoolId);
    if (capacity.reached) {
      return res.status(409).json({
        success: false,
        code: "STUDENT_CAP_REACHED",
        message: capacity.message,
        data: {
          planCode: capacity.summary.planCode,
          planName: capacity.summary.plan.name,
          studentCap: capacity.cap,
          studentCount: capacity.count,
        },
      });
    }
    let remaining = capacity.cap == null ? Infinity : capacity.remaining;
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [], capReached: false };
    const classes = await prisma.class.findMany({
      where: { schoolId },
      select: { id: true, name: true, grade: true, stream: true },
    });

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (remaining <= 0) {
        results.capReached = true;
        results.errors.push({
          row: i + 2,
          message: `Your ${capacity.summary.plan.name} plan allows up to ${capacity.cap} learners. Upgrade your plan to add more students.`,
        });
        continue;
      }
      const admissionNo = String(r.admissionnumber ?? r.admissionno ?? r.admission ?? "").trim();
      const fullName = String(r.fullname ?? r.name ?? "").trim();
      const gender = normalizeImportedGender(r.gender);
      const dob = parseImportedDate(r.dob ?? r.dateofbirth);
      const classValue = r.class ?? r.classname ?? "";
      if (!admissionNo || !fullName) {
        results.errors.push({ row: i + 2, message: "Missing admissionNo or fullName" });
        continue;
      }
      if (!gender) {
        results.errors.push({ row: i + 2, message: "Gender is required and must be Male, Female, or Other" });
        continue;
      }
      if (!dob) {
        results.errors.push({ row: i + 2, message: "A valid date of birth is required (student age must be 3–25)" });
        continue;
      }
      const classMatch = findImportedClass(classValue, classes);
      if (classMatch.error) {
        results.errors.push({ row: i + 2, message: classMatch.error });
        continue;
      }
      try {
        const created = await prisma.student.create({
          data: {
            admissionNo,
            fullName,
            gender,
            dob: new Date(dob),
            nemisUpi: r.nemisupi ? String(r.nemisupi) : undefined,
            ...(classMatch.classId == null ? {} : { classId: classMatch.classId }),
            schoolId,
          },
        });
        await syncStudentFeeInvoices(created.id).catch((err) => {
          logger.warn(`Could not apply fee structures to imported student ${created.id}: ${err.message}`);
        });
        results.created++;
        remaining -= 1;
      } catch (e) {
        results.errors.push({ row: i + 2, message: getImportRowError(e) });
      }
    }

    await prisma.importJob.create({
      data: { type: "STUDENTS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Import completed");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const importTeachers = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const schoolId = getImportSchoolId(req);
    if (!schoolId) return error(res, "Your account must be assigned to a school before importing records.", 403);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const email = String(r.email ?? "").trim().toLowerCase();
      const fullName = String(r.fullname ?? r.name ?? "").trim();
      const tscNo = String(r.tscno ?? r.tscnumber ?? r.tsc ?? "").trim();
      const phone = String(r.phone ?? "").trim();
      const subject = String(r.subject ?? "General").trim();
      if (!email || !fullName || !tscNo) {
        results.errors.push({ row: i + 2, message: "Missing email, fullName, or tscNo" });
        continue;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 7) {
        results.errors.push({ row: i + 2, message: "A valid email and phone number are required" });
        continue;
      }
      try {
        const initialPassword = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
        await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: { fullName, email, password: initialPassword, role: "TEACHER", schoolId },
          });
          await tx.teacher.create({
            data: { fullName, email, tscNo, phone, subject, userId: user.id, schoolId },
          });
        });
        results.created++;
      } catch (e) {
        results.errors.push({ row: i + 2, message: getImportRowError(e) });
      }
    }

    await prisma.importJob.create({
      data: { type: "TEACHERS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Import completed");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const importClasses = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const schoolId = getImportSchoolId(req);
    if (!schoolId) return error(res, "Your account must be assigned to a school before importing records.", 403);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = String(row.name ?? row.classname ?? "").trim();
      const grade = String(row.grade ?? "").trim();
      const stream = String(row.stream ?? "").trim();
      if (!name || !grade) {
        results.errors.push({ row: i + 2, message: "Missing name or grade" });
        continue;
      }

      try {
        const existing = await prisma.class.findFirst({
          where: { schoolId, name, grade, stream },
          select: { id: true },
        });
        if (existing) {
          results.errors.push({ row: i + 2, message: "Class already exists in this school" });
          continue;
        }

        await prisma.class.create({
          data: { name, grade, stream, schoolId },
        });
        results.created++;
      } catch (err) {
        results.errors.push({ row: i + 2, message: getImportRowError(err) });
      }
    }

    await prisma.importJob.create({
      data: { type: "CLASSES", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Class import completed");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const importParents = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const schoolId = getImportSchoolId(req);
    if (!schoolId) return error(res, "Your account must be assigned to a school before importing records.", 403);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const fullName = String(row.fullname ?? row.name ?? "").trim();
      const email = String(row.email ?? "").trim().toLowerCase();
      const phone = String(row.phone ?? "").trim();
      const occupation = String(row.occupation ?? "").trim();
      if (!fullName || !email || !phone) {
        results.errors.push({ row: i + 2, message: "Missing fullName, email, or phone" });
        continue;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 7) {
        results.errors.push({ row: i + 2, message: "Invalid email or phone number" });
        continue;
      }

      try {
        const initialPassword = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
        await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              fullName,
              email,
              password: initialPassword,
              role: "PARENT",
              schoolId,
            },
          });
          await tx.parent.create({
            data: { fullName, email, phone, occupation: occupation || null, userId: user.id },
          });
        });
        results.created++;
      } catch (err) {
        const message = err.code === "P2002"
          ? "Email or phone already exists"
          : getImportRowError(err);
        results.errors.push({ row: i + 2, message });
      }
    }

    await prisma.importJob.create({
      data: { type: "PARENTS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Parent import completed");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getImportJobs = async (req, res) => {
  try {
    const jobs = await prisma.importJob.findMany({
      where: { createdBy: { schoolId: req.user.schoolId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { createdBy: { select: { fullName: true } } },
    });
    return success(res, jobs, "Import jobs fetched");
  } catch (err) {
    return error(res, err.message);
  }
};
