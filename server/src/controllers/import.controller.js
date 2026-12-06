import ExcelJS from "exceljs";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import {
  findImportedClass,
  normalizeImportHeader,
  normalizeImportedGender,
} from "../utils/studentImport.js";

const parseSheet = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  const rows = [];
  const headers = [];
  sheet.getRow(1).eachCell((cell, col) => { headers[col] = normalizeImportHeader(cell.value); });
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    row.eachCell((cell, col) => { obj[headers[col]] = cell.value; });
    if (Object.values(obj).some((v) => v != null && v !== "")) rows.push(obj);
  });
  return rows;
};

export const importStudents = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };
    const schoolId = req.user.schoolId ?? 1;
    const classes = await prisma.class.findMany({
      where: { schoolId },
      select: { id: true, name: true, grade: true, stream: true },
    });

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const admissionNo = String(r.admissionnumber ?? r.admissionno ?? r.admission ?? "").trim();
      const fullName = String(r.fullname ?? r.name ?? "").trim();
      const gender = normalizeImportedGender(r.gender ?? "M");
      const dob = r.dob ?? r.dateofbirth ?? "2015-01-01";
      const classValue = r.class ?? r.classname ?? "";
      if (!admissionNo || !fullName) {
        results.errors.push({ row: i + 2, message: "Missing admissionNo or fullName" });
        continue;
      }
      if (!gender) {
        results.errors.push({ row: i + 2, message: "Gender must be Male, Female, or Other" });
        continue;
      }
      const classMatch = findImportedClass(classValue, classes);
      if (classMatch.error) {
        results.errors.push({ row: i + 2, message: classMatch.error });
        continue;
      }
      try {
        await prisma.student.create({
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
        results.created++;
      } catch (e) {
        results.errors.push({ row: i + 2, message: e.message });
      }
    }

    await prisma.importJob.create({
      data: { type: "STUDENTS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Import completed");
  } catch (err) {
    return error(res, err.message);
  }
};

export const importTeachers = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };
    const hashed = await bcrypt.hash("password", 10);

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const email = String(r.email ?? "").trim().toLowerCase();
      const fullName = String(r.fullname ?? r.name ?? "").trim();
      const tscNo = String(r.tscno ?? r.tsc ?? "").trim();
      const phone = String(r.phone ?? "").trim();
      const subject = String(r.subject ?? "General").trim();
      if (!email || !fullName || !tscNo) {
        results.errors.push({ row: i + 2, message: "Missing email, fullName, or tscNo" });
        continue;
      }
      try {
        const user = await prisma.user.create({
          data: { fullName, email, password: hashed, role: "TEACHER", schoolId: req.user.schoolId ?? 1 },
        });
        await prisma.teacher.create({
          data: { fullName, email, tscNo, phone: phone || "0700000000", subject, userId: user.id, schoolId: req.user.schoolId ?? 1 },
        });
        results.created++;
      } catch (e) {
        results.errors.push({ row: i + 2, message: e.message });
      }
    }

    await prisma.importJob.create({
      data: { type: "TEACHERS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Import completed");
  } catch (err) {
    return error(res, err.message);
  }
};

export const importClasses = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };
    const schoolId = req.user.schoolId;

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
        results.errors.push({ row: i + 2, message: err.message });
      }
    }

    await prisma.importJob.create({
      data: { type: "CLASSES", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Class import completed");
  } catch (err) {
    return error(res, err.message);
  }
};

export const importParents = async (req, res) => {
  try {
    if (!req.file) return error(res, "Excel file required", 400);
    const rows = await parseSheet(req.file.buffer);
    const results = { created: 0, errors: [] };
    const schoolId = req.user.schoolId;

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
          : err.message;
        results.errors.push({ row: i + 2, message });
      }
    }

    await prisma.importJob.create({
      data: { type: "PARENTS", status: "COMPLETED", errors: results.errors, createdById: req.user.id },
    });
    return success(res, results, "Parent import completed");
  } catch (err) {
    return error(res, err.message);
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
