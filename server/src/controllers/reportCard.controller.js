import prisma from "../../prisma/client.js";
import { success, error as errorResponse } from "../utils/response.js";
import { buildKjseaSummary, filterLearningAreasByGrade } from "../utils/kjsea.js";
import { formatGradeLabel, normalizeGrade } from "../data/cbcLevels.js";

const ASSESSMENT_INCLUDE = { learningArea: true };
const AREA_SELECT = { id: true, name: true, grade: true, pathway: true };

const loadLearningAreaCatalog = () =>
  prisma.learningArea.findMany({ select: AREA_SELECT });

const buildGradeSummary = (assessments, grade, catalog = [], pathway = null) =>
  buildKjseaSummary(assessments, {
    learningAreas: filterLearningAreasByGrade(catalog, grade, pathway),
  });

const attachKjseaSummaries = async (reports) => {
  const studentIds = [...new Set(reports.map((report) => report.studentId))];
  if (studentIds.length === 0) return reports;
  const [assessments, catalog] = await Promise.all([
    prisma.assessment.findMany({
      where: { studentId: { in: studentIds } },
      include: ASSESSMENT_INCLUDE,
    }),
    loadLearningAreaCatalog(),
  ]);
  const grouped = new Map();
  for (const assessment of assessments) {
    const key = `${assessment.studentId}:${assessment.term}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(assessment);
  }
  return reports.map((report) => ({
    ...report,
    kjsea: buildGradeSummary(
      grouped.get(`${report.studentId}:${report.term}`) ?? [],
      report.student?.class?.grade,
      catalog,
      report.student?.class?.pathway
    ),
  }));
};

export const generateReportCard = async (req, res) => {
  try {
    const { studentId, term, year, teacherRemark, principalRemark, strengths, nextSteps } = req.body;
    if (!studentId || !term || !year) {
      return errorResponse(res, "studentId, term, and year are required", 400);
    }
    const student = await prisma.student.findUnique({
      where: { id: Number(studentId) },
      include: { class: { select: { grade: true, pathway: true } } },
    });
    if (!student || student.schoolId !== req.user.schoolId) {
      return errorResponse(res, "Student not found", 404);
    }

    // Prevent duplicate report cards for the same student/term/year
    const existing = await prisma.reportCard.findFirst({
      where: { studentId: Number(studentId), term: String(term), year: String(year) },
    });
    if (existing) {
      return errorResponse(
        res,
        `A report card for Term ${term} ${year} already exists for this student. Delete it first to regenerate.`,
        400
      );
    }

    const [assessments, learnerProfiles, catalog] = await Promise.all([
      prisma.assessment.findMany({
        where: { studentId: Number(studentId), term: String(term) },
        include: ASSESSMENT_INCLUDE,
      }),
      prisma.learnerProfile.findMany({
        where: { studentId: Number(studentId), term: String(term), year: String(year) },
      }),
      loadLearningAreaCatalog(),
    ]);
    if (assessments.length === 0) {
      return errorResponse(res, "No assessments found for this student and term", 400);
    }

    const kjsea = buildGradeSummary(assessments, student.class?.grade, catalog, student.class?.pathway);
    const grade = kjsea.overallGrade;
    const remarkMap = {
      A: "Excellent performance. Keep demonstrating strong CBC competencies.",
      B: "Good performance. Continue strengthening identified learning areas.",
      C: "Satisfactory performance. Focus on consistency and mastery.",
      D: "Needs improvement. Targeted support will help the learner grow.",
    };

    const profileSummary = learnerProfiles.length
      ? learnerProfiles
          .map((p) => `${p.category.replace(/_/g, " ")}: ${p.level}`)
          .join(" • ")
      : null;

    const dispositionNote = learnerProfiles.some((p) => ["BEGINNING", "DEVELOPING"].includes(p.level))
      ? "The learner profile indicates areas where habits and dispositions need closer support."
      : learnerProfiles.length
      ? "Learner dispositions are strong across CBC profile categories."
      : "";

    const report = await prisma.reportCard.create({
      data: {
        studentId:       Number(studentId),
        term:            String(term),
        year:            String(year),
        overallGrade:    grade,
        remark:          `${remarkMap[grade]} ${dispositionNote}`.trim(),
        strengths:       strengths ?? (profileSummary ? `Strong profile traits: ${profileSummary}` : null),
        nextSteps:       nextSteps ?? "Continue to build mastery through practical tasks and learner reflection.",
        learnerProfileSummary: profileSummary,
        teacherRemark:   teacherRemark ?? null,
        principalRemark: principalRemark ?? null,
      },
      include: { student: true },
    });

    return success(res, { ...report, kjsea }, "Report card generated");
  } catch (err) {
    if (err.code === "P2002") {
      return errorResponse(
        res,
        "A report card for this student, term, and year already exists. Delete it first to regenerate.",
        400
      );
    }
    return errorResponse(res, err.message);
  }
};

export const deleteReportCard = async (req, res) => {
  try {
    const report = await prisma.reportCard.findUnique({
      where: { id: Number(req.params.reportCardId) },
      include: { student: { select: { schoolId: true } } },
    });
    if (!report || report.student?.schoolId !== req.user.schoolId) {
      return errorResponse(res, "Report card not found", 404);
    }
    await prisma.reportCard.delete({ where: { id: report.id } });
    return success(res, { id: report.id }, "Report card deleted");
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const getReportCards = async (req, res) => {
  try {
    const schoolId = req.user.schoolId;
    const query = req.validated?.query ?? req.query;
    const { grade, classId, term, year, search } = query;
    const reportFilters = {
      ...(term ? { term: String(term) } : {}),
      ...(year ? { year: String(year) } : {}),
    };
    let reports;
    if (req.user.role === "STUDENT") {
      const student = await prisma.student.findUnique({ where: { userId: req.user.id } });
      if (!student) return errorResponse(res, "Student record not found", 404);
      reports = await prisma.reportCard.findMany({
        where: { ...reportFilters, studentId: student.id },
        include: { student: { include: { class: true } } },
        orderBy: { createdAt: "desc" },
      });
    } else {
      const studentWhere = { schoolId };
      if (classId) studentWhere.classId = Number(classId);
      if (grade) {
        const rawGrade = String(grade).trim();
        const normalizedGrade = normalizeGrade(rawGrade);
        const gradeVariants = [...new Set([
          rawGrade,
          normalizedGrade,
          normalizedGrade ? formatGradeLabel(normalizedGrade) : null,
        ].filter(Boolean))];
        studentWhere.class = { is: { grade: { in: gradeVariants } } };
      }
      if (search) {
        studentWhere.OR = [
          { fullName: { contains: String(search) } },
          { admissionNo: { contains: String(search) } },
        ];
      }
      reports = await prisma.reportCard.findMany({
        where: { ...reportFilters, student: { is: studentWhere } },
        include: { student: { include: { class: true } } },
        orderBy: { createdAt: "desc" },
      });
    }
    const enrichedReports = await attachKjseaSummaries(reports);
    return success(res, enrichedReports, "Report cards fetched");
  } catch (err) {
    return errorResponse(res, err.message);
  }
};
