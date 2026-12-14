import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { logAudit } from "../utils/audit.js";

export const createSkillAssessment = async (req, res) => {
  try {
    const { skillName, level, evidence, term, year, studentId, competencyId } = req.body;
    if (!skillName || !term || !year || !studentId || !competencyId) {
      return error(res, "skillName, term, year, studentId, competencyId required", 400);
    }
    const student = await prisma.student.findUnique({
      where: { id: Number(studentId) },
      include: { competencies: { where: { id: Number(competencyId) } } },
    });
    if (
      !student ||
      student.schoolId !== req.user.schoolId ||
      student.competencies.length === 0
    ) {
      return error(res, "Student or competency not found", 404);
    }
    const record = await prisma.skillAssessment.create({
      data: {
        skillName,
        level: level ?? "DEVELOPING",
        evidence: evidence ?? "",
        term,
        year: Number(year),
        studentId: Number(studentId),
        competencyId: Number(competencyId),
        teacherId: req.user.id,
      },
      include: { competency: true, student: true },
    });
    await logAudit({ userId: req.user.id, action: "CREATE", entity: "SkillAssessment", entityId: record.id, after: record });
    return success(res, record, "Skill assessment created");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getByCompetency = async (req, res) => {
  try {
    const competency = await prisma.competency.findUnique({
      where: { id: Number(req.params.competencyId) },
      include: { student: true },
    });
    if (!competency || competency.student?.schoolId !== req.user.schoolId) {
      return error(res, "Competency not found", 404);
    }
    if (req.user.role === "STUDENT") {
      const own = await prisma.student.findUnique({ where: { userId: Number(req.user.id) } });
      if (!own || own.id !== competency.studentId) return error(res, "Competency not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || competency.student?.parentId !== parent.id) {
        return error(res, "Competency not found", 404);
      }
    }
    const list = await prisma.skillAssessment.findMany({
      where: { competencyId: Number(req.params.competencyId) },
      orderBy: { createdAt: "desc" },
    });
    return success(res, list, "Skill assessments fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateSkillAssessment = async (req, res) => {
  try {
    const { skillName, level, evidence, term, year } = req.body;
    const existing = await prisma.skillAssessment.findUnique({
      where: { id: Number(req.params.id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Not found", 404);
    }
    const updated = await prisma.skillAssessment.update({
      where: { id: Number(req.params.id) },
      data: {
        ...(skillName && { skillName }),
        ...(level && { level }),
        ...(evidence !== undefined && { evidence }),
        ...(term && { term }),
        ...(year && { year: Number(year) }),
      },
    });
    return success(res, updated, "Skill assessment updated");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Not found", 404);
    return error(res, err.message);
  }
};

export const deleteSkillAssessment = async (req, res) => {
  try {
    const existing = await prisma.skillAssessment.findUnique({
      where: { id: Number(req.params.id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Not found", 404);
    }
    await prisma.skillAssessment.delete({ where: { id: existing.id } });
    return success(res, null, "Deleted");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Not found", 404);
    return error(res, err.message);
  }
};
