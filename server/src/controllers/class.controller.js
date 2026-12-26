import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { isSeniorGrade, normalizePathway } from "../data/cbcLevels.js";

const resolveClassGradePathway = (rawGrade, rawPathway) => {
  const grade = String(rawGrade ?? "").trim();
  const senior = isSeniorGrade(grade);
  const pathwayInput = String(rawPathway ?? "").trim();
  if (!senior) {
    if (pathwayInput) {
      return { error: "Pathways are only available for Senior School (Grades 10–12)" };
    }
    return { grade, pathway: null };
  }
  if (!pathwayInput) return { grade, pathway: null };
  const pathway = normalizePathway(pathwayInput);
  if (!pathway) {
    return { error: "Pathway must be STEM, Social Sciences or Arts & Sports Science" };
  }
  return { grade, pathway };
};

export const createClass = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const { name, grade: rawGrade, stream, pathway: rawPathway } = req.body;

    const resolved = resolveClassGradePathway(rawGrade, rawPathway);
    if (resolved.error) return error(res, resolved.error, 400);

    const newClass = await prisma.class.create({
      data: {
        name,
        grade: resolved.grade,
        stream: stream ?? "",
        pathway: resolved.pathway,
        schoolId,
      },
      include: { students: true, teachers: true },
    });
    return success(res, newClass, "Class created");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getClasses = async (req, res) => {
  try {
    const { skip, take, page, limit } = req.pagination;
    const schoolId = req.user.schoolId;

    const [classes, total] = await Promise.all([
      prisma.class.findMany({
        where: { schoolId },
        include: { students: true, teachers: true },
        skip,
        take,
        orderBy: { name: "asc" },
      }),
      prisma.class.count({ where: { schoolId } }),
    ]);
    return success(res, classes, "Classes fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getClassById = async (req, res) => {
  try {
    const cls = await prisma.class.findUnique({
      where: { id: Number(req.params.id) },
      include: { students: true, teachers: true },
    });
    if (!cls || cls.schoolId !== req.user.schoolId) return error(res, "Class not found", 404);
    return success(res, cls, "Class fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateClass = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.class.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "Class not found", 404);

    const { name, grade: rawGrade, stream, pathway: rawPathway } = req.body;
    const nextGrade = rawGrade !== undefined ? rawGrade : existing.grade;
    const nextPathway = rawPathway !== undefined
      ? rawPathway
      : isSeniorGrade(nextGrade)
        ? existing.pathway
        : null;
    const resolved = resolveClassGradePathway(nextGrade, nextPathway);
    if (resolved.error) return error(res, resolved.error, 400);

    const updated = await prisma.class.update({
      where: { id: Number(id) },
      data: {
        ...(name !== undefined && name !== "" && { name }),
        grade: resolved.grade,
        ...(stream !== undefined && { stream }),
        pathway: resolved.pathway,
      },
      include: { students: true, teachers: true },
    });
    return success(res, updated, "Class updated successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    return error(res, err.message);
  }
};

export const deleteClass = async (req, res) => {
  try {
    const { id } = req.params;
    const cls = await prisma.class.findUnique({
      where: { id: Number(id) },
      include: { students: true },
    });
    if (!cls || cls.schoolId !== req.user.schoolId) return error(res, "Class not found", 404);
    if (cls.students.length > 0) return error(res, "Cannot delete class with enrolled students", 400);

    await prisma.class.delete({ where: { id: Number(id) } });
    return success(res, null, "Class deleted successfully");
  } catch (err) {
    return error(res, err.message);
  }
};
