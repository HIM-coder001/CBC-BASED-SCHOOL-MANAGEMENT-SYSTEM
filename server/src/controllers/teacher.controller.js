import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { SAFE_USER_SELECT } from "../utils/session.js";
import { buildTeacherWhere } from "../utils/teacherQuery.js";

const teacherInclude = {
  user: { select: SAFE_USER_SELECT },
  class: true,
};

const publicTeacherSelect = {
  id: true,
  schoolId: true,
  fullName: true,
  subject: true,
  classId: true,
  class: true,
};

const canViewTeacherPii = (req) => ["ADMIN", "TEACHER"].includes(req.user.role);

const validateTeacherLinks = async ({ schoolId, userId, classId }) => {
  if (userId !== undefined) {
    const user = await prisma.user.findUnique({ where: { id: Number(userId) } });
    if (!user || user.schoolId !== schoolId || user.role !== "TEACHER") {
      return "Teacher user not found in this school";
    }
  }
  if (classId) {
    const cls = await prisma.class.findUnique({ where: { id: Number(classId) } });
    if (!cls || cls.schoolId !== schoolId) return "Class not found";
  }
  return null;
};

export const createTeacher = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const { tscNo, fullName, email, phone, subject, userId, classId, nemisUpi } = req.body;
    if (!userId) return error(res, "userId is required", 400);

    const linkError = await validateTeacherLinks({ schoolId, userId, classId });
    if (linkError) return error(res, linkError, linkError === "Class not found" ? 404 : 400);

    const teacher = await prisma.teacher.create({
      data: {
        tscNo,
        fullName,
        email,
        phone,
        subject,
        schoolId,
        userId: Number(userId),
        ...(classId  ? { classId: Number(classId) } : {}),
        ...(nemisUpi ? { nemisUpi }                 : {}),
      },
      include: teacherInclude,
    });
    return success(res, teacher, "Teacher created successfully");
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "A teacher with these details already exists", 400);
    }
    return error(res, err.message);
  }
};

export const getTeachers = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const { search, classId, subject } = query;
    const { skip, take, page, limit } = req.pagination;
    const schoolId = req.user.schoolId;

    const staff = canViewTeacherPii(req);
    const where = buildTeacherWhere({ schoolId, search, classId, subject, canViewPii: staff });

    const [teachers, total, subjectRows] = await Promise.all([
      prisma.teacher.findMany({
        where,
        ...(staff ? { include: teacherInclude } : { select: publicTeacherSelect }),
        skip,
        take,
        orderBy: { fullName: "asc" },
      }),
      prisma.teacher.count({ where }),
      prisma.teacher.findMany({
        where: { schoolId },
        select: { subject: true },
        distinct: ["subject"],
        orderBy: { subject: "asc" },
      }),
    ]);
    const subjects = subjectRows
      .map((row) => String(row.subject ?? "").trim())
      .filter(Boolean);
    return success(res, { teachers, total, page, limit, subjects }, "Teachers fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getTeacherById = async (req, res) => {
  try {
    const teacher = await prisma.teacher.findUnique({
      where: { id: Number(req.params.id) },
      ...(canViewTeacherPii(req) ? { include: teacherInclude } : { select: publicTeacherSelect }),
    });
    if (!teacher || teacher.schoolId !== req.user.schoolId) return error(res, "Teacher not found", 404);
    return success(res, teacher, "Teacher fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.teacher.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "Teacher not found", 404);

    const { tscNo, fullName, email, phone, subject, classId, nemisUpi } = req.body;
    if (classId) {
      const cls = await prisma.class.findUnique({ where: { id: Number(classId) } });
      if (!cls || cls.schoolId !== req.user.schoolId) return error(res, "Class not found", 404);
    }
    const updated = await prisma.teacher.update({
      where: { id: Number(id) },
      data: {
        ...(tscNo    && { tscNo }),
        ...(fullName && { fullName }),
        ...(email    && { email }),
        ...(phone    && { phone }),
        ...(subject  && { subject }),
        ...(classId  !== undefined ? { classId: classId ? Number(classId) : null } : {}),
        ...(nemisUpi !== undefined && { nemisUpi }),
      },
      include: teacherInclude,
    });
    return success(res, updated, "Teacher updated successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    if (err.code === "P2002") return error(res, "TSC number or email already in use", 400);
    return error(res, err.message);
  }
};

export const deleteTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.teacher.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "Teacher not found", 404);

    await prisma.teacher.delete({ where: { id: Number(id) } });
    return success(res, null, "Teacher deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    if (err.code === "P2003") return error(res, "Teacher is linked to other records and cannot be deleted", 400);
    return error(res, err.message);
  }
};
