import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { isKjseaLevelCode, buildKjseaSummary, filterLearningAreasByGrade, orderLearningAreas } from "../utils/kjsea.js";
import { isSeniorGrade, normalizeGradeKey, normalizePathway } from "../data/cbcLevels.js";
import { writeAssessmentMatrix } from "../utils/assessmentMatrix.js";
import { normalizeAssessmentYear } from "../utils/assessmentYear.js";

const VALID_TYPES = ["FORMATIVE", "SUMMATIVE", "PRACTICAL", "PROJECT"];
const SCORE_ERROR = "Invalid score value. Must be a KJSEA performance level (EE1–BE2)";
const ASSESSMENT_INCLUDE = { student: true, learningArea: true };

const areaMatchesGrade = (learningArea, student) => {
  const areaGrade = normalizeGradeKey(learningArea?.grade);
  const classGrade = normalizeGradeKey(student?.class?.grade);
  if (areaGrade && classGrade && areaGrade !== classGrade) return false;
  if (!isSeniorGrade(classGrade)) return true;
  const areaPathway = normalizePathway(learningArea?.pathway);
  if (!areaPathway) return true;
  const classPathway = normalizePathway(student?.class?.pathway);
  return Boolean(classPathway) && areaPathway === classPathway;
};

export const createAssessment = async (req, res) => {
  try {
    const { studentId, learningAreaId, score, term, year, assessmentType } = req.body;
    if (!studentId || !learningAreaId || !score || !term) {
      return error(res, "studentId, learningAreaId, score, and term are required", 400);
    }
    const assessmentYear = normalizeAssessmentYear(year);
    if (!assessmentYear) return error(res, "A valid four-digit year is required", 400);
    if (!isKjseaLevelCode(score)) {
      return error(res, SCORE_ERROR, 400);
    }
    if (assessmentType && !VALID_TYPES.includes(assessmentType)) {
      return error(res, `Invalid assessmentType. Must be one of: ${VALID_TYPES.join(", ")}`, 400);
    }
    const student = await prisma.student.findUnique({
      where: { id: Number(studentId) },
      include: { class: { select: { grade: true, pathway: true } } },
    });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }
    const learningArea = await prisma.learningArea.findUnique({
      where: { id: Number(learningAreaId) },
      select: { id: true, grade: true, pathway: true },
    });
    if (!learningArea) return error(res, "Learning area not found", 404);
    if (!areaMatchesGrade(learningArea, student)) {
      return error(res, "Learning area is not assigned to the student's grade or pathway", 400);
    }
    const assessment = await prisma.assessment.create({
      data: {
        studentId: Number(studentId),
        learningAreaId: Number(learningAreaId),
        score,
        term: String(term),
        year: assessmentYear,
        assessmentType: assessmentType || undefined,
      },
      include: ASSESSMENT_INCLUDE,
    });
    return success(res, assessment, "Assessment created successfully");
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "Assessment already exists for this student, learning area, term, and year", 400);
    }
    return error(res, err.message);
  }
};

export const getAssessments = async (req, res) => {
  try {
    const { term, year, classId, studentId } = req.query;
    const { skip, take } = req.pagination;
    const schoolId = req.user.schoolId;

    // Always scope via the student's school
    const where = { student: { schoolId } };
    if (term) where.term = term;
    if (year) where.year = Number(year);
    if (req.user.role === "STUDENT") {
      const ownStudent = await prisma.student.findUnique({
        where: { userId: Number(req.user.id) },
        select: { id: true, schoolId: true },
      });
      if (!ownStudent || ownStudent.schoolId !== schoolId) {
        return success(res, { assessments: [], total: 0 }, "Assessments fetched successfully");
      }
      where.studentId = ownStudent.id;
    } else if (studentId) {
      where.studentId = Number(studentId);
    }
    if (classId) where.student = { ...where.student, classId: Number(classId) };
    const [assessments, total] = await Promise.all([
      prisma.assessment.findMany({
        where,
        include: ASSESSMENT_INCLUDE,
        skip,
        take,
        orderBy: { createdAt: "desc" },
      }),
      prisma.assessment.count({ where }),
    ]);
    return success(res, { assessments, total }, "Assessments fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getAssessmentSummaries = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const term = String(query.term ?? "").trim();
    const year = query.year ? Number(query.year) : null;
    const classId = query.classId ? Number(query.classId) : null;
    const requestedStudentId = query.studentId ? Number(query.studentId) : null;
    const search = String(query.search ?? "").trim();
    const { page, limit, skip, take } = req.pagination;
    const schoolId = req.user.schoolId;

    const studentWhere = { schoolId };
    if (classId) studentWhere.classId = classId;

    if (req.user.role === "STUDENT") {
      const ownStudent = await prisma.student.findUnique({
        where: { userId: Number(req.user.id) },
        select: { id: true, schoolId: true },
      });
      if (!ownStudent || ownStudent.schoolId !== schoolId) {
        return success(res, { groups: [], total: 0, page, limit, totalPages: 1 }, "Assessment summaries fetched successfully");
      }
      studentWhere.id = ownStudent.id;
    } else if (requestedStudentId) {
      studentWhere.id = requestedStudentId;
    }

    if (search) {
      studentWhere.OR = [
        { fullName: { contains: search } },
        { admissionNo: { contains: search } },
      ];
    }

    const where = { student: studentWhere };
    if (term) where.term = term;
    if (year) where.year = year;

    const assessments = await prisma.assessment.findMany({
      where,
      select: {
        id: true,
        studentId: true,
        learningAreaId: true,
        score: true,
        term: true,
        year: true,
        assessmentType: true,
        student: {
          select: {
            id: true,
            fullName: true,
            admissionNo: true,
            class: { select: { id: true, name: true, grade: true, pathway: true } },
          },
        },
        learningArea: { select: { id: true, name: true } },
      },
    });

    const grouped = new Map();
    for (const assessment of assessments) {
      const studentId = assessment.student?.id ?? assessment.studentId;
      const assessmentTerm = String(assessment.term ?? "");
      const assessmentYear = assessment.year != null ? Number(assessment.year) : null;
      const key = `${studentId}:${assessmentTerm}:${assessmentYear ?? ""}`;
      let group = grouped.get(key);
      if (!group) {
        group = {
          key,
          student: assessment.student ?? { id: studentId },
          term: assessmentTerm,
          year: assessmentYear,
          assessments: [],
          areas: new Map(),
        };
        grouped.set(key, group);
      }
      group.assessments.push(assessment);
      const areaId = assessment.learningAreaId ?? assessment.learningArea?.id;
      const areaKey = areaId != null ? `id:${areaId}` : `name:${assessment.learningArea?.name ?? ""}`;
      if (!group.areas.has(areaKey)) {
        group.areas.set(areaKey, {
          id: areaId ?? null,
          name: assessment.learningArea?.name ?? "Learning area",
        });
      }
    }

    const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
    const groups = [...grouped.values()]
      .map((group) => ({
        key: group.key,
        student: group.student,
        term: group.term,
        year: group.year,
        kjsea: buildKjseaSummary(group.assessments, { learningAreas: [...group.areas.values()] }),
      }))
      .sort((left, right) =>
        collator.compare(left.student?.fullName ?? "", right.student?.fullName ?? "") ||
        collator.compare(left.student?.admissionNo ?? "", right.student?.admissionNo ?? "") ||
        collator.compare(left.term, right.term) ||
        Number(right.year ?? 0) - Number(left.year ?? 0) ||
        Number(left.student?.id ?? 0) - Number(right.student?.id ?? 0)
      );

    const total = groups.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return success(
      res,
      { groups: groups.slice(skip, skip + take), total, page, limit, totalPages },
      "Assessment summaries fetched successfully"
    );
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateAssessment = async (req, res) => {
  try {
    const { id } = req.params;
    const { score, assessmentType } = req.body;
    if (score && !isKjseaLevelCode(score)) {
      return error(res, SCORE_ERROR, 400);
    }
    if (assessmentType && !VALID_TYPES.includes(assessmentType)) {
      return error(res, `Invalid assessmentType. Must be one of: ${VALID_TYPES.join(", ")}`, 400);
    }
    const existing = await prisma.assessment.findUnique({
      where: { id: Number(id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Record not found", 404);
    }
    const assessment = await prisma.assessment.update({
      where: { id: Number(id) },
      data: {
        ...(score !== undefined && { score }),
        ...(assessmentType !== undefined && { assessmentType }),
      },
      include: ASSESSMENT_INCLUDE,
    });
    return success(res, assessment, "Assessment updated successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    if (err.code === "P2002") {
      return error(res, "Assessment already exists for this student, learning area, term, and year", 400);
    }
    return error(res, err.message);
  }
};

export const deleteAssessment = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.assessment.findUnique({
      where: { id: Number(id) },
      include: { student: true },
    });
    if (!existing || existing.student?.schoolId !== req.user.schoolId) {
      return error(res, "Record not found", 404);
    }
    await prisma.assessment.delete({ where: { id: existing.id } });
    return success(res, null, "Assessment deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    return error(res, err.message);
  }
};

// BULK CREATE / UPDATE — one learning area, one term, many students
export const bulkCreateAssessments = async (req, res) => {
  try {
    const { learningAreaId, term, year, assessmentType, entries } = req.body;
    // entries: [{ studentId, score }]

    if (!learningAreaId || !term || !Array.isArray(entries) || entries.length === 0) {
      return error(res, "learningAreaId, term, and entries[] are required", 400);
    }
    const assessmentYear = normalizeAssessmentYear(year);
    if (!assessmentYear) return error(res, "A valid four-digit year is required", 400);
    if (assessmentType && !VALID_TYPES.includes(assessmentType)) {
      return error(res, `Invalid assessmentType. Must be one of: ${VALID_TYPES.join(", ")}`, 400);
    }

    const learningArea = await prisma.learningArea.findUnique({
      where: { id: Number(learningAreaId) },
      select: { id: true, grade: true, pathway: true },
    });
    if (!learningArea) return error(res, "Learning area not found", 404);

    const invalid = entries.find((e) => !isKjseaLevelCode(e.score));
    if (invalid) {
      return error(res, `Invalid score "${invalid.score}". ${SCORE_ERROR}`, 400);
    }
    const uniqueEntries = [...new Map(entries.map((e) => [Number(e.studentId), e])).values()];
    const uniqueStudentIds = [...new Set(uniqueEntries.map((entry) => Number(entry.studentId)))];
    const students = await prisma.student.findMany({
      where: {
        schoolId: req.user.schoolId,
        id: { in: uniqueStudentIds },
      },
      select: { id: true, class: { select: { grade: true, pathway: true } } },
    });
    if (students.length !== uniqueStudentIds.length) {
      return error(res, "One or more students are not in this school", 404);
    }
    if (students.some((student) => !areaMatchesGrade(learningArea, student))) {
      return error(res, "One or more students are not in the grade or pathway for this learning area", 400);
    }

    const existing = await prisma.assessment.findMany({
      where: {
        learningAreaId: Number(learningAreaId),
        term: String(term),
        year: assessmentYear,
        studentId: { in: uniqueStudentIds },
      },
      select: { studentId: true },
    });
    const existingIds = new Set(existing.map((row) => row.studentId));

    await prisma.$transaction(
      uniqueEntries.map((entry) =>
        prisma.assessment.upsert({
          where: {
            studentId_learningAreaId_term_year: {
              studentId: Number(entry.studentId),
              learningAreaId: Number(learningAreaId),
              term: String(term),
              year: assessmentYear,
            },
          },
          update: {
            score: entry.score,
            ...(assessmentType !== undefined && { assessmentType }),
          },
          create: {
            studentId: Number(entry.studentId),
            learningAreaId: Number(learningAreaId),
            score: entry.score,
            term: String(term),
            year: assessmentYear,
            assessmentType: assessmentType || undefined,
          },
        })
      )
    );

    const updated = uniqueEntries.filter((entry) => existingIds.has(Number(entry.studentId))).length;
    return success(
      res,
      { created: uniqueEntries.length - updated, updated, total: uniqueEntries.length },
      "Bulk assessments saved successfully"
    );
  } catch (err) {
    return error(res, err.message);
  }
};

// MARKBOOK — class roster + grade learning areas + existing scores for a term
export const getAssessmentMarkbook = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const classId = Number(query.classId);
    const term = String(query.term ?? "").trim();
    const assessmentYear = normalizeAssessmentYear(query.year);
    if (!assessmentYear) return error(res, "A valid four-digit year is required", 400);
    const schoolId = req.user.schoolId;

    const klass = await prisma.class.findFirst({
      where: { id: classId, schoolId },
      select: { id: true, name: true, grade: true, stream: true, pathway: true },
    });
    if (!klass) return error(res, "Class not found", 404);

    const [students, catalog] = await Promise.all([
      prisma.student.findMany({
        where: { schoolId, classId },
        select: { id: true, fullName: true, admissionNo: true },
        orderBy: [{ fullName: "asc" }, { id: "asc" }],
      }),
      prisma.learningArea.findMany({ select: { id: true, name: true, grade: true, pathway: true } }),
    ]);

    const learningAreas = orderLearningAreas(filterLearningAreasByGrade(catalog, klass.grade, klass.pathway));
    const studentIds = students.map((student) => student.id);
    const areaIds = learningAreas.map((area) => area.id);
    const assessments = studentIds.length && areaIds.length
      ? await prisma.assessment.findMany({
          where: {
            term,
            year: assessmentYear,
            studentId: { in: studentIds },
            learningAreaId: { in: areaIds },
          },
          select: { studentId: true, learningAreaId: true, score: true },
        })
      : [];

    return success(
      res,
      { class: klass, term, year: assessmentYear, learningAreas, students, assessments },
      "Markbook fetched successfully"
    );
  } catch (err) {
    return error(res, err.message);
  }
};

// SAVE MATRIX — many learners × many learning areas for one term
export const saveAssessmentMatrix = async (req, res) => {
  try {
    const { term, year, assessmentType, entries } = req.body;
    if (!term || !Array.isArray(entries) || entries.length === 0) {
      return error(res, "term and entries[] are required", 400);
    }
    const assessmentYear = normalizeAssessmentYear(year);
    if (!assessmentYear) return error(res, "A valid four-digit year is required", 400);
    if (assessmentType && !VALID_TYPES.includes(assessmentType)) {
      return error(res, `Invalid assessmentType. Must be one of: ${VALID_TYPES.join(", ")}`, 400);
    }

    const uniqueMap = new Map();
    for (const entry of entries) {
      if (!isKjseaLevelCode(entry?.score)) {
        return error(res, `Invalid score "${entry?.score}". ${SCORE_ERROR}`, 400);
      }
      const studentId = Number(entry.studentId);
      const learningAreaId = Number(entry.learningAreaId);
      if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isInteger(learningAreaId) || learningAreaId <= 0) {
        return error(res, "Each entry must include a valid studentId and learningAreaId", 400);
      }
      uniqueMap.set(`${studentId}:${learningAreaId}`, {
        studentId,
        learningAreaId,
        score: entry.score,
      });
    }

    const uniqueEntries = [...uniqueMap.values()];
    const studentIds = [...new Set(uniqueEntries.map((entry) => entry.studentId))];
    const areaIds = [...new Set(uniqueEntries.map((entry) => entry.learningAreaId))];

    const [students, areas] = await Promise.all([
      prisma.student.findMany({
        where: { schoolId: req.user.schoolId, id: { in: studentIds } },
        select: { id: true, class: { select: { grade: true, pathway: true } } },
      }),
      prisma.learningArea.findMany({
        where: { id: { in: areaIds } },
        select: { id: true, grade: true, pathway: true },
      }),
    ]);
    if (students.length !== studentIds.length) {
      return error(res, "One or more students are not in this school", 404);
    }
    if (areas.length !== areaIds.length) {
      return error(res, "One or more learning areas were not found", 404);
    }

    const studentsById = new Map(students.map((student) => [student.id, student]));
    const areasById = new Map(areas.map((area) => [area.id, area]));
    const mismatched = uniqueEntries.find(
      (entry) => !areaMatchesGrade(areasById.get(entry.learningAreaId), studentsById.get(entry.studentId))
    );
    if (mismatched) {
      return error(res, "One or more entries do not match the student's grade or pathway learning areas", 400);
    }

    const existing = await prisma.assessment.findMany({
      where: {
        term: String(term),
        year: assessmentYear,
        studentId: { in: studentIds },
        learningAreaId: { in: areaIds },
      },
      select: { studentId: true, learningAreaId: true },
    });
    const existingKeys = new Set(
      existing.map((row) => `${row.studentId}:${row.learningAreaId}`)
    );

    await writeAssessmentMatrix({
      entries: uniqueEntries,
      term: String(term),
      year: assessmentYear,
      assessmentType,
    });

    const updated = uniqueEntries.filter((entry) =>
      existingKeys.has(`${entry.studentId}:${entry.learningAreaId}`)
    ).length;
    return success(
      res,
      { created: uniqueEntries.length - updated, updated, total: uniqueEntries.length },
      "Assessment matrix saved successfully"
    );
  } catch (err) {
    return error(res, err.message);
  }
};
