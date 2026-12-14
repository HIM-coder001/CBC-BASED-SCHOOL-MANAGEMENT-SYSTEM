import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { buildStudentWhere } from "../utils/studentQuery.js";
import { SAFE_USER_SELECT } from "../utils/session.js";
import { getStudentCapacity } from "../utils/subscription.js";
import { syncStudentFeeInvoices } from "../utils/feeInvoices.js";
import logger from "../utils/logger.js";

const deleteStudentRecords = (studentIds, schoolId) => {
  const relationWhere = { studentId: { in: studentIds } };
  const deleteStudents = prisma.student.deleteMany({ where: { id: { in: studentIds }, schoolId } });

  return prisma.$transaction([
    prisma.feePayment.deleteMany({ where: relationWhere }),
    prisma.feeInvoice.deleteMany({ where: relationWhere }),
    prisma.skillAssessment.deleteMany({ where: relationWhere }),
    prisma.competency.deleteMany({ where: relationWhere }),
    prisma.learnerProfile.deleteMany({ where: relationWhere }),
    prisma.studentAssignment.deleteMany({ where: relationWhere }),
    prisma.attendance.deleteMany({ where: relationWhere }),
    prisma.assessment.deleteMany({ where: relationWhere }),
    prisma.reportCard.deleteMany({ where: relationWhere }),
    prisma.disciplineRecord.deleteMany({ where: relationWhere }),
    prisma.studentRoute.deleteMany({ where: relationWhere }),
    prisma.bookLoan.deleteMany({ where: relationWhere }),
    prisma.examResult.deleteMany({ where: relationWhere }),
    deleteStudents,
  ]);
};

export const getMyStudentRecord = async (req, res) => {
  try {
    const student = await prisma.student.findUnique({
      where: { userId: Number(req.user.id) },
      include: { class: true, user: { select: SAFE_USER_SELECT } },
    });
    if (!student) return error(res, "Student record not found for this user", 404);
    return success(res, student, "Student record fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createStudent = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const { admissionNo, fullName, gender, dob, classId, parentId, userId, nemisUpi } = req.body;
    if (classId) {
      const cls = await prisma.class.findUnique({ where: { id: Number(classId) } });
      if (!cls || cls.schoolId !== schoolId) return error(res, "Class not found", 404);
    }
    if (parentId) {
      const parent = await prisma.parent.findUnique({ where: { id: Number(parentId) }, include: { user: { select: { schoolId: true } } } });
      if (!parent || parent.user?.schoolId !== schoolId) return error(res, "Parent not found", 404);
    }
    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: Number(userId) } });
      if (!user || user.schoolId !== schoolId || user.role !== "STUDENT") {
        return error(res, "Student user not found", 404);
      }
    }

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

    const student = await prisma.student.create({
      data: {
        admissionNo,
        fullName,
        gender,
        dob: new Date(dob),
        schoolId,
        ...(classId  && { classId:  Number(classId)  }),
        ...(parentId && { parentId: Number(parentId) }),
        ...(userId   && { userId:   Number(userId)   }),
        ...(nemisUpi && { nemisUpi }),
      },
      include: { class: true, user: { select: SAFE_USER_SELECT } },
    });
    await syncStudentFeeInvoices(student.id).catch((err) => {
      logger.warn(`Could not apply fee structures to new student ${student.id}: ${err.message}`);
    });
    return success(res, student, "Student created successfully");
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "Admission number already exists in this school or the linked user is already assigned", 400);
    }
    return error(res, err.message);
  }
};

export const getStudentById = async (req, res) => {
  try {
    const student = await prisma.student.findUnique({
      where: { id: Number(req.params.id) },
      include: { class: true, user: { select: SAFE_USER_SELECT }, parent: true },
    });
    if (!student) return error(res, "Student not found", 404);
    // Enforce tenant isolation
    if (student.schoolId !== req.user.schoolId) return error(res, "Student not found", 404);
    if (req.user.role === "STUDENT") {
      if (student.userId !== Number(req.user.id)) return error(res, "Student not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || student.parentId !== parent.id) return error(res, "Student not found", 404);
    }
    return success(res, student, "Student fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getStudents = async (req, res) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const grade = typeof req.query.grade === "string" ? req.query.grade.trim() : "";
    const classId = req.query.classId;
    const { skip, take, page, limit } = req.pagination;
    const schoolId = req.user.schoolId;
    const where = buildStudentWhere({ schoolId, search, grade, classId });

    const [students, total] = await Promise.all([
      prisma.student.findMany({
        where,
        include: { class: true, user: { select: SAFE_USER_SELECT } },
        skip,
        take,
        orderBy: [
          { class: { grade: "asc" } },
          { class: { name: "asc" } },
          { fullName: "asc" },
          { id: "asc" },
        ],
      }),
      prisma.student.count({ where }),
    ]);
    return success(res, { students, total, page, limit }, "Students fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;

    // Confirm the record belongs to this school before updating
    const existing = await prisma.student.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "Student not found", 404);

    const { admissionNo, fullName, gender, dob, classId, parentId, nemisUpi } = req.body;
    if (classId) {
      const cls = await prisma.class.findUnique({ where: { id: Number(classId) } });
      if (!cls || cls.schoolId !== req.user.schoolId) return error(res, "Class not found", 404);
    }
    if (parentId) {
      const parent = await prisma.parent.findUnique({ where: { id: Number(parentId) }, include: { user: { select: { schoolId: true } } } });
      if (!parent || parent.user?.schoolId !== req.user.schoolId) return error(res, "Parent not found", 404);
    }
    const updated = await prisma.student.update({
      where: { id: Number(id) },
      data: {
        ...(admissionNo && { admissionNo }),
        ...(fullName    && { fullName }),
        ...(gender      && { gender }),
        ...(dob         && { dob: new Date(dob) }),
        ...(classId  !== undefined && { classId:  classId  ? Number(classId)  : null }),
        ...(parentId !== undefined && { parentId: parentId ? Number(parentId) : null }),
        ...(nemisUpi !== undefined && { nemisUpi }),
      },
      include: { class: true, user: { select: SAFE_USER_SELECT } },
    });
    await syncStudentFeeInvoices(updated.id).catch((err) => {
      logger.warn(`Could not refresh fee invoices for updated student ${updated.id}: ${err.message}`);
    });
    return success(res, updated, "Student updated successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    if (err.code === "P2002") {
      return error(res, "Admission number already exists in this school", 400);
    }
    return error(res, err.message);
  }
};

export const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const studentId = Number(id);

    // Confirm ownership before delete
    const existing = await prisma.student.findUnique({ where: { id: studentId } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "Student not found", 404);

    await deleteStudentRecords([studentId], req.user.schoolId);

    return success(res, null, "Student deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    return error(res, err.message);
  }
};

export const deleteStudents = async (req, res) => {
  try {
    const ids = req.body?.ids;
    if (
      !Array.isArray(ids)
      || ids.length === 0
      || ids.length > 500
      || ids.some(id => !Number.isSafeInteger(id) || id <= 0)
    ) {
      return error(res, "Provide between 1 and 500 valid student IDs", 400);
    }

    const studentIds = [...new Set(ids)];
    const existingStudents = await prisma.student.findMany({
      where: { id: { in: studentIds }, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (existingStudents.length !== studentIds.length) {
      return error(res, "One or more selected students were not found", 404);
    }

    const results = await deleteStudentRecords(studentIds, req.user.schoolId);
    const lastResult = results[results.length - 1];
    const deleted = typeof lastResult.count === "number" ? lastResult.count : 1;
    return success(res, { deleted }, "Selected students deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "One or more selected students were not found", 404);
    return error(res, err.message);
  }
};
