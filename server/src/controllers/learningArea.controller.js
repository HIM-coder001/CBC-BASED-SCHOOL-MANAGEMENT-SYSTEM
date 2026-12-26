import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import {
  bandForGrade,
  formatGradeLabel,
  isSeniorGrade,
  normalizeGrade,
  normalizePathway,
} from "../data/cbcLevels.js";
import { syncCurriculumCatalog } from "../utils/cbcCatalog.js";

const normalizeText = (value) => String(value ?? "").trim();
const comparableName = (value) =>
  normalizeText(value).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const sameName = (left, right) => comparableName(left) === comparableName(right);

const curriculumInclude = {
  strands: {
    include: { subStrands: true },
    orderBy: { name: "asc" },
  },
};

const enrichArea = (area) => {
  const level = bandForGrade(area.grade)?.key ?? area.level ?? null;
  return {
    ...area,
    level,
    pathway: level === "SENIOR_SCHOOL" ? normalizePathway(area.pathway) : null,
  };
};

const normalizeStrandInputs = (strands = []) => {
  if (!Array.isArray(strands)) return [];
  const seen = new Set();
  const result = [];
  for (const strand of strands) {
    const name = normalizeText(strand?.name);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const subStrands = Array.isArray(strand?.subStrands)
      ? strand.subStrands.map(normalizeText).filter(Boolean)
      : [];
    result.push({ name, subStrands: [...new Set(subStrands)] });
  }
  return result;
};

const strandCreateData = (strands) => strands.map((strand) => ({
  name: strand.name,
  ...(strand.subStrands.length > 0
    ? { subStrands: { create: strand.subStrands.map((name) => ({ name })) } }
    : {}),
}));

const findDuplicateArea = async (name, grade, pathway, excludeId = null) => {
  const areas = await prisma.learningArea.findMany({
    select: { id: true, name: true, grade: true, pathway: true },
  });
  return (
    areas.find(
      (area) =>
        area.id !== excludeId &&
        (!normalizeGrade(area.grade) || normalizeGrade(area.grade) === grade) &&
        (normalizePathway(area.pathway) ?? null) === (pathway ?? null) &&
        sameName(area.name, name)
    ) ?? null
  );
};

const resolveLevelPathway = (grade, rawPathway) => {
  const level = bandForGrade(grade)?.key ?? null;
  const pathwayInput = normalizeText(rawPathway);
  if (level !== "SENIOR_SCHOOL") {
    if (pathwayInput) {
      return { error: "Pathways are only available for Senior School (Grades 10–12)" };
    }
    return { level, pathway: null };
  }
  if (!pathwayInput) return { level, pathway: null };
  const pathway = normalizePathway(pathwayInput);
  if (!pathway) {
    return { error: "Pathway must be STEM, Social Sciences or Arts & Sports Science" };
  }
  return { level, pathway };
};

// GET full curriculum tree: LearningArea → Strands → SubStrands
export const getLearningAreas = async (req, res) => {
  try {
    const areas = await prisma.learningArea.findMany({
      include: curriculumInclude,
      orderBy: { name: "asc" },
    });
    return success(res, areas.map(enrichArea), "Learning areas fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const syncCatalog = async (req, res) => {
  try {
    const summary = await syncCurriculumCatalog(prisma);
    const parts = [];
    if (summary.areasAdded) parts.push(`${summary.areasAdded} areas`);
    if (summary.strandsAdded) parts.push(`${summary.strandsAdded} strands`);
    if (summary.subStrandsAdded) parts.push(`${summary.subStrandsAdded} sub-strands`);
    const message = parts.length
      ? `CBC catalog synced: ${parts.join(", ")} added`
      : "CBC catalog is already up to date";
    return success(res, summary, message);
  } catch (err) {
    return error(res, err.message);
  }
};

export const createLearningArea = async (req, res) => {
  try {
    const name = normalizeText(req.body.name);
    const grade = normalizeGrade(req.body.grade);
    if (!name || !grade) return error(res, "Learning area name and grade are required", 400);

    const { level, pathway, error: pathwayError } = resolveLevelPathway(grade, req.body.pathway);
    if (pathwayError) return error(res, pathwayError, 400);

    const duplicate = await findDuplicateArea(name, grade, pathway);
    if (duplicate) {
      const scope = pathway ? ` (${pathway.replace(/_/g, " ")})` : "";
      return error(
        res,
        `Learning area "${name}" already exists for ${formatGradeLabel(grade)}${scope}`,
        409
      );
    }

    const strands = normalizeStrandInputs(req.body.strands);
    const area = await prisma.learningArea.create({
      data: {
        name,
        grade,
        level,
        pathway,
        ...(strands.length > 0 ? { strands: { create: strandCreateData(strands) } } : {}),
      },
      include: curriculumInclude,
    });
    return success(res, enrichArea(area), "Learning area created successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateLearningArea = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.learningArea.findUnique({ where: { id } });
    if (!existing) return error(res, "Learning area not found", 404);

    const name = req.body.name !== undefined ? normalizeText(req.body.name) : existing.name;
    const grade = req.body.grade !== undefined ? normalizeGrade(req.body.grade) : normalizeGrade(existing.grade);
    if (!name || !grade) return error(res, "Learning area name and grade are required", 400);

    const rawPathway = req.body.pathway !== undefined ? req.body.pathway : existing.pathway;
    const { level, pathway, error: pathwayError } = resolveLevelPathway(grade, rawPathway);
    if (pathwayError) return error(res, pathwayError, 400);

    const duplicate = await findDuplicateArea(name, grade, pathway, id);
    if (duplicate) {
      const scope = pathway ? ` (${pathway.replace(/_/g, " ")})` : "";
      return error(
        res,
        `Learning area "${name}" already exists for ${formatGradeLabel(grade)}${scope}`,
        409
      );
    }

    const area = await prisma.learningArea.update({
      where: { id },
      data: { name, grade, level, pathway },
      include: curriculumInclude,
    });
    return success(res, enrichArea(area), "Learning area updated successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Learning area not found", 404);
    return error(res, err.message);
  }
};

export const deleteLearningArea = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const area = await prisma.learningArea.findUnique({
      where: { id },
      include: { strands: { select: { id: true } } },
    });
    if (!area) return error(res, "Learning area not found", 404);

    const [assessmentCount, competencyCount] = await Promise.all([
      prisma.assessment.count({ where: { learningAreaId: id } }),
      prisma.competency.count({ where: { learningAreaId: id } }),
    ]);
    if (assessmentCount > 0 || competencyCount > 0) {
      return error(
        res,
        "This learning area is used by existing assessments or competencies and cannot be deleted.",
        409
      );
    }

    const strandIds = area.strands.map((strand) => strand.id);
    await prisma.$transaction(async (tx) => {
      if (strandIds.length > 0) {
        await tx.subStrand.deleteMany({ where: { strandId: { in: strandIds } } });
        await tx.strand.deleteMany({ where: { id: { in: strandIds } } });
      }
      await tx.learningArea.delete({ where: { id } });
    });

    return success(res, null, `Learning area "${area.name}" was deleted`);
  } catch (err) {
    if (err.code === "P2025") return error(res, "Learning area not found", 404);
    return error(res, err.message);
  }
};

export const createStrand = async (req, res) => {
  try {
    const learningAreaId = Number(req.params.id);
    const area = await prisma.learningArea.findUnique({
      where: { id: learningAreaId },
      include: { strands: { select: { id: true, name: true } } },
    });
    if (!area) return error(res, "Learning area not found", 404);

    const name = normalizeText(req.body.name);
    if (!name) return error(res, "Strand name is required", 400);
    if (area.strands.some((strand) => sameName(strand.name, name))) {
      return error(res, `Strand "${name}" already exists in ${area.name}`, 409);
    }

    const subStrands = Array.isArray(req.body.subStrands)
      ? [...new Set(req.body.subStrands.map(normalizeText).filter(Boolean))]
      : [];
    const strand = await prisma.strand.create({
      data: {
        name,
        learningAreaId,
        ...(subStrands.length > 0
          ? { subStrands: { create: subStrands.map((name) => ({ name })) } }
          : {}),
      },
      include: { subStrands: true },
    });
    return success(res, strand, "Strand created successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const deleteStrand = async (req, res) => {
  try {
    const id = Number(req.params.strandId);
    const strand = await prisma.strand.findUnique({
      where: { id },
      include: { subStrands: { select: { id: true } } },
    });
    if (!strand) return error(res, "Strand not found", 404);

    await prisma.$transaction(async (tx) => {
      await tx.subStrand.deleteMany({ where: { strandId: id } });
      await tx.strand.delete({ where: { id } });
    });
    return success(res, null, "Strand deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Strand not found", 404);
    return error(res, err.message);
  }
};

export const createSubStrand = async (req, res) => {
  try {
    const strandId = Number(req.params.strandId);
    const strand = await prisma.strand.findUnique({
      where: { id: strandId },
      include: { subStrands: { select: { id: true, name: true } } },
    });
    if (!strand) return error(res, "Strand not found", 404);

    const name = normalizeText(req.body.name);
    if (!name) return error(res, "Sub-strand name is required", 400);
    if (strand.subStrands.some((subStrand) => sameName(subStrand.name, name))) {
      return error(res, `Sub-strand "${name}" already exists in ${strand.name}`, 409);
    }

    const subStrand = await prisma.subStrand.create({
      data: { name, strandId },
    });
    return success(res, subStrand, "Sub-strand created successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const deleteSubStrand = async (req, res) => {
  try {
    const id = Number(req.params.subStrandId);
    const subStrand = await prisma.subStrand.findUnique({ where: { id } });
    if (!subStrand) return error(res, "Sub-strand not found", 404);

    await prisma.subStrand.delete({ where: { id } });
    return success(res, null, "Sub-strand deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Sub-strand not found", 404);
    return error(res, err.message);
  }
};
