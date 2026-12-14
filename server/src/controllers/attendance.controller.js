import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { notifyAbsence } from "../utils/notify.js";
import { logAudit } from "../utils/audit.js";

const parseDateOnly = (value) => {
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  }
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  }
  return new Date(value);
};

const DAY_MS = 24 * 60 * 60 * 1000;

// CREATE ATTENDANCE
export const createAttendance = async (req, res) => {
  try {
    const { studentId, date, status, remarks, term, year } = req.body;

    // Confirm student belongs to the same school
    const student = await prisma.student.findUnique({ where: { id: Number(studentId) } });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }

    const attendanceDate = parseDateOnly(date);
    const attendance = await prisma.attendance.create({
      data: {
        studentId: Number(studentId),
        date: attendanceDate,
        status,
        remarks,
        term,
        year: Number(year),
      },
      include: {
        student: true,
      },
    });

    if (["ABSENT", "LATE"].includes(status)) {
      notifyAbsence(studentId, attendanceDate, status).catch(() => {});
    }

    await logAudit({
      userId: req.user.id,
      action: "CREATE",
      entity: "Attendance",
      entityId: attendance.id,
      after: { studentId, status, date },
    });

    return success(res, attendance, "Attendance recorded successfully");
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "Attendance already recorded for this date", 400);
    }
    return error(res, err.message);
  }
};

// BULK UPSERT ATTENDANCE FOR A CLASS REGISTER
export const bulkCreateAttendance = async (req, res) => {
  try {
    const { classId, date, term, year, records } = req.body;
    const schoolId = req.user.schoolId;
    const classIdNum = Number(classId);
    const yearNum = Number(year);

    const cls = await prisma.class.findUnique({ where: { id: classIdNum } });
    if (!cls || cls.schoolId !== schoolId) {
      return error(res, "Class not found", 404);
    }

    const deduped = [...new Map(
      records.map((record) => [
        Number(record.studentId),
        { ...record, studentId: Number(record.studentId) },
      ]),
    ).values()];
    const studentIds = deduped.map((record) => record.studentId);
    const students = await prisma.student.findMany({
      where: { id: { in: studentIds }, schoolId, classId: classIdNum },
      select: { id: true },
    });
    if (students.length !== studentIds.length) {
      return error(res, "Some learners are not in the selected class", 400);
    }

    const attendanceDate = parseDateOnly(date);
    const existing = await prisma.attendance.findMany({
      where: { studentId: { in: studentIds }, date: attendanceDate },
      select: { studentId: true, status: true },
    });
    const existingByStudent = new Map(existing.map((record) => [record.studentId, record.status]));

    const operations = deduped.map((record) => prisma.attendance.upsert({
      where: { studentId_date: { studentId: record.studentId, date: attendanceDate } },
      update: {
        status: record.status,
        term,
        year: yearNum,
        ...(record.remarks !== undefined ? { remarks: record.remarks } : {}),
      },
      create: {
        studentId: record.studentId,
        date: attendanceDate,
        status: record.status,
        term,
        year: yearNum,
        remarks: record.remarks ?? null,
      },
    }));
    const saved = await prisma.$transaction(operations);

    const updated = deduped.filter((record) => existingByStudent.has(record.studentId)).length;
    const created = deduped.length - updated;

    for (const record of deduped) {
      if (
        ["ABSENT", "LATE"].includes(record.status) &&
        existingByStudent.get(record.studentId) !== record.status
      ) {
        notifyAbsence(record.studentId, attendanceDate, record.status).catch(() => {});
      }
    }

    await logAudit({
      userId: req.user.id,
      action: "BULK_MARK",
      entity: "Attendance",
      entityId: null,
      after: { classId: classIdNum, date: attendanceDate.toISOString().slice(0, 10), term, year: yearNum, created, updated },
    });

    return success(
      res,
      { saved: deduped.length, created, updated, records: saved },
      `Attendance saved: ${created} created, ${updated} updated`,
    );
  } catch (err) {
    return error(res, err.message);
  }
};

// GET ATTENDANCE FOR STUDENT
export const getStudentAttendance = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { term, year } = req.query;

    // Confirm student belongs to the same school
    const student = await prisma.student.findUnique({ where: { id: Number(studentId) } });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }
    if (req.user.role === "STUDENT") {
      if (student.userId !== Number(req.user.id)) return error(res, "Student not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || student.parentId !== parent.id) return error(res, "Student not found", 404);
    }

    let whereClause = { studentId: Number(studentId) };

    if (term) whereClause.term = term;
    if (year) whereClause.year = Number(year);

    const attendance = await prisma.attendance.findMany({
      where: whereClause,
      include: {
        student: true,
      },
      orderBy: { date: "desc" },
    });

    const summary = {
      total: attendance.length,
      present: attendance.filter((a) => a.status === "PRESENT").length,
      absent: attendance.filter((a) => a.status === "ABSENT").length,
      late: attendance.filter((a) => a.status === "LATE").length,
      excused: attendance.filter((a) => a.status === "EXCUSED").length,
      records: attendance,
    };

    return success(res, summary, "Attendance retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET CLASS ATTENDANCE
export const getClassAttendance = async (req, res) => {
  try {
    const { classId } = req.params;
    const { date, term, year } = req.query;

    // Confirm class belongs to the same school
    const cls = await prisma.class.findUnique({ where: { id: Number(classId) } });
    if (!cls || cls.schoolId !== req.user.schoolId) {
      return error(res, "Class not found", 404);
    }

    let whereClause = { student: { classId: Number(classId) } };

    if (date) {
      const startDate = parseDateOnly(date);
      const endDate = new Date(startDate.getTime() + DAY_MS);
      whereClause.date = { gte: startDate, lt: endDate };
    }

    if (term) whereClause.term = term;
    if (year) whereClause.year = Number(year);

    const attendance = await prisma.attendance.findMany({
      where: whereClause,
      include: {
        student: true,
      },
      orderBy: { date: "desc" },
    });

    return success(res, attendance, "Class attendance retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// UPDATE ATTENDANCE
export const updateAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, remarks } = req.body;
    const existing = await prisma.attendance.findUnique({
      where: { id: Number(id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Attendance record not found", 404);
    }

    const updated = await prisma.attendance.update({
      where: { id: Number(id) },
      data: {
        ...(status && { status }),
        ...(remarks !== undefined && { remarks }),
      },
      include: {
        student: true,
      },
    });

    return success(res, updated, "Attendance updated successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// DELETE ATTENDANCE
export const deleteAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.attendance.findUnique({
      where: { id: Number(id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Attendance record not found", 404);
    }

    await prisma.attendance.delete({
      where: { id: Number(id) },
    });

    return success(res, null, "Attendance deleted successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET ATTENDANCE REPORT
export const getAttendanceReport = async (req, res) => {
  try {
    const { term, year, classId } = req.query;
    const schoolId = req.user.schoolId;

    let whereClause = { student: { schoolId } };

    if (classId) {
      whereClause.student = { ...whereClause.student, classId: Number(classId) };
    }

    if (term) whereClause.term = term;
    if (year) whereClause.year = Number(year);

    const attendances = await prisma.attendance.findMany({
      where: whereClause,
      include: { student: true },
      orderBy: [{ student: { fullName: "asc" } }, { date: "asc" }],
    });

    const report = {};
    attendances.forEach((att) => {
      if (!report[att.student.id]) {
        report[att.student.id] = {
          studentId: att.student.id,
          studentName: att.student.fullName,
          admissionNo: att.student.admissionNo,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          total: 0,
        };
      }

      const statusKey = typeof att.status === "string" ? att.status.toLowerCase() : "";
      if (statusKey in report[att.student.id]) {
        report[att.student.id][statusKey]++;
      }
      report[att.student.id].total++;
    });

    const reportArray = Object.values(report).map(r => ({
      ...r,
      percentage: r.total > 0 ? ((r.present / r.total) * 100).toFixed(1) : "0.0",
    }));

    return success(res, reportArray, "Attendance report generated successfully");
  } catch (err) {
    return error(res, err.message);
  }
};
