import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { schoolIdOf } from "../utils/tenant.js";

export const getDisciplineRecords = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { studentId } = req.query;
    const where = {
      student: { schoolId },
      ...(studentId ? { studentId: Number(studentId) } : {}),
    };
    const records = await prisma.disciplineRecord.findMany({
      where,
      include: { student: true },
      orderBy: { date: "desc" },
    });
    return success(res, records, "Discipline records fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createDisciplineRecord = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { studentId, incident, action, severity, date } = req.body;
    if (!studentId || !incident) return error(res, "studentId and incident required", 400);
    const student = await prisma.student.findFirst({ where: { id: Number(studentId), schoolId } });
    if (!student) return error(res, "Student not found", 404);
    const record = await prisma.disciplineRecord.create({
      data: {
        studentId: student.id,
        incident,
        action,
        severity: severity ?? "MINOR",
        date: date ? new Date(date) : new Date(),
        recordedById: req.user.id,
      },
      include: { student: true },
    });
    return success(res, record, "Record created");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getEvents = async (req, res) => {
  try {
    const events = await prisma.schoolEvent.findMany({
      where: { schoolId: schoolIdOf(req) },
      orderBy: { startDate: "asc" },
    });
    return success(res, events, "Events fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createEvent = async (req, res) => {
  try {
    const { title, description, startDate, endDate, location } = req.body;
    if (!title || !startDate) return error(res, "title and startDate required", 400);
    const event = await prisma.schoolEvent.create({
      data: {
        schoolId: schoolIdOf(req),
        title,
        description,
        startDate: new Date(startDate),
        endDate: endDate ? new Date(endDate) : null,
        location,
      },
    });
    return success(res, event, "Event created");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const deleteDisciplineRecord = async (req, res) => {
  try {
    const existing = await prisma.disciplineRecord.findFirst({
      where: { id: Number(req.params.id), student: { schoolId: schoolIdOf(req) } },
    });
    if (!existing) return error(res, "Not found", 404);
    await prisma.disciplineRecord.delete({ where: { id: existing.id } });
    return success(res, null, "Deleted");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Not found", 404);
    return error(res, err.message, err.status ?? 500);
  }
};
