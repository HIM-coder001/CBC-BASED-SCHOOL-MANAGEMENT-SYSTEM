import prisma from "../../prisma/client.js";
import { success, error as errorResponse } from "../utils/response.js";
import { buildKjseaSummary, filterLearningAreasByGrade } from "../utils/kjsea.js";
import { buildReportCardFields } from "../utils/reportCardBuilder.js";
import { formatGradeLabel, normalizeGrade } from "../data/cbcLevels.js";

const ASSESSMENT_INCLUDE = { learningArea: true };
const AREA_SELECT = { id: true, name: true, grade: true, pathway: true };
const CREATE_CHUNK_SIZE = 100;

const loadLearningAreaCatalog = () =>
  prisma.learningArea.findMany({ select: AREA_SELECT });

const buildGradeSummary = (assessments, grade, catalog = [], pathway = null) =>
  buildKjseaSummary(assessments, {
    learningAreas: filterLearningAreasByGrade(catalog, grade, pathway),
  });

const attachKjseaSummaries = async (reports) => {
  const studentIds = [...new Set(reports.map((report) => report.studentId))];
  if (studentIds.length === 0) return reports;
  const years = [...new Set(reports.map((report) => Number(report.year)).filter(Number.isInteger))];
  const [assessments, catalog] = await Promise.all([
    prisma.assessment.findMany({
      where: {
        studentId: { in: studentIds },
        ...(years.length ? { year: { in: years } } : {}),
      },
      include: ASSESSMENT_INCLUDE,
    }),
    loadLearningAreaCatalog(),
  ]);
  const grouped = new Map();
  for (const assessment of assessments) {
    const key = `${assessment.studentId}:${assessment.term}:${assessment.year}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(assessment);
  }
  return reports.map((report) => ({
    ...report,
    kjsea: buildGradeSummary(
      grouped.get(`${report.studentId}:${report.term}:${report.year}`) ?? [],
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
        where: { studentId: Number(studentId), term: String(term), year: Number(year) },
        include: ASSESSMENT_INCLUDE,
      }),
      prisma.learnerProfile.findMany({
        where: { studentId: Number(studentId), term: String(term), year: String(year) },
      }),
      loadLearningAreaCatalog(),
    ]);
    if (assessments.length === 0) {
      return errorResponse(res, "No assessments found for this student, term, and year", 400);
    }

    const { fields, kjsea } = buildReportCardFields({
      assessments,
      learnerProfiles,
      catalog,
      grade: student.class?.grade,
      pathway: student.class?.pathway,
    });

    const report = await prisma.reportCard.create({
      data: {
        studentId:       Number(studentId),
        term:            String(term),
        year:            String(year),
        ...fields,
        strengths:       strengths ?? fields.strengths,
        nextSteps:       nextSteps ?? fields.nextSteps,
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

export const previewBulkReportCards = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const classId = Number(query.classId);
    const term = String(query.term ?? "").trim();
    const year = String(query.year ?? "").trim();
    const schoolId = req.user.schoolId;

    const klass = await prisma.class.findFirst({
      where: { id: classId, schoolId },
      select: { id: true, name: true, grade: true, stream: true, pathway: true },
    });
    if (!klass) return errorResponse(res, "Class not found", 404);

    const [students, catalog] = await Promise.all([
      prisma.student.findMany({
        where: { schoolId, classId },
        select: { id: true, fullName: true, admissionNo: true },
        orderBy: [{ fullName: "asc" }, { id: "asc" }],
      }),
      loadLearningAreaCatalog(),
    ]);
    const totalAreas = filterLearningAreasByGrade(catalog, klass.grade, klass.pathway).length;
    const studentIds = students.map((student) => student.id);
    const [assessments, reports] = studentIds.length
      ? await Promise.all([
          prisma.assessment.findMany({
            where: { term, year: Number(year), studentId: { in: studentIds } },
            select: { studentId: true, learningAreaId: true },
          }),
          prisma.reportCard.findMany({
            where: { term, year, studentId: { in: studentIds } },
            select: { id: true, studentId: true },
          }),
        ])
      : [[], []];

    const areasByStudent = new Map();
    for (const assessment of assessments) {
      if (!areasByStudent.has(assessment.studentId)) areasByStudent.set(assessment.studentId, new Set());
      areasByStudent.get(assessment.studentId).add(assessment.learningAreaId);
    }
    const reportByStudent = new Map(reports.map((report) => [report.studentId, report]));

    const summary = { total: students.length, ready: 0, partial: 0, noMarks: 0, existing: 0 };
    const learners = students.map((student) => {
      const assessedAreas = areasByStudent.get(student.id)?.size ?? 0;
      const report = reportByStudent.get(student.id);
      let status = "READY";
      if (assessedAreas === 0) status = "NO_MARKS";
      else if (totalAreas > 0 && assessedAreas < totalAreas) status = "PARTIAL";

      if (status === "READY") summary.ready += 1;
      else if (status === "PARTIAL") summary.partial += 1;
      else summary.noMarks += 1;
      if (report) summary.existing += 1;

      return {
        id: student.id,
        fullName: student.fullName,
        admissionNo: student.admissionNo,
        assessedAreas,
        totalAreas,
        status,
        hasReport: Boolean(report),
        reportCardId: report?.id ?? null,
      };
    });

    return success(
      res,
      { class: klass, term, year, totalAreas, summary, learners },
      "Bulk report card preview fetched"
    );
  } catch (err) {
    return errorResponse(res, err.message);
  }
};

export const bulkGenerateReportCards = async (req, res) => {
  try {
    const { classId, term, year, studentIds, regenerateExisting } = req.body;
    const termKey = String(term);
    const yearKey = String(year);
    const schoolId = req.user.schoolId;
    const requestedIds = Array.isArray(studentIds)
      ? [...new Set(studentIds.map(Number))]
      : null;

    const klass = await prisma.class.findFirst({
      where: { id: Number(classId), schoolId },
      select: { id: true, name: true, grade: true, stream: true, pathway: true },
    });
    if (!klass) return errorResponse(res, "Class not found", 404);

    const students = await prisma.student.findMany({
      where: {
        schoolId,
        classId: klass.id,
        ...(requestedIds ? { id: { in: requestedIds } } : {}),
      },
      select: { id: true, fullName: true, admissionNo: true },
      orderBy: [{ fullName: "asc" }, { id: "asc" }],
    });
    if (requestedIds && students.length !== requestedIds.length) {
      return errorResponse(res, "One or more selected learners are not in this class", 400);
    }
    if (students.length === 0) {
      return errorResponse(res, "No students found in this class", 400);
    }

    const studentIdsInClass = students.map((student) => student.id);
    const [assessments, learnerProfiles, catalog, existingReports] = await Promise.all([
      prisma.assessment.findMany({
        where: { term: termKey, year: Number(yearKey), studentId: { in: studentIdsInClass } },
        include: ASSESSMENT_INCLUDE,
      }),
      prisma.learnerProfile.findMany({
        where: { studentId: { in: studentIdsInClass }, term: termKey, year: yearKey },
      }),
      loadLearningAreaCatalog(),
      prisma.reportCard.findMany({
        where: { term: termKey, year: yearKey, studentId: { in: studentIdsInClass } },
        select: { id: true, studentId: true },
      }),
    ]);

    const assessmentsByStudent = new Map();
    for (const assessment of assessments) {
      if (!assessmentsByStudent.has(assessment.studentId)) {
        assessmentsByStudent.set(assessment.studentId, []);
      }
      assessmentsByStudent.get(assessment.studentId).push(assessment);
    }
    const profilesByStudent = new Map();
    for (const profile of learnerProfiles) {
      if (!profilesByStudent.has(profile.studentId)) profilesByStudent.set(profile.studentId, []);
      profilesByStudent.get(profile.studentId).push(profile);
    }
    const reportByStudent = new Map(existingReports.map((report) => [report.studentId, report]));

    let skippedExisting = 0;
    let skippedNoMarks = 0;
    const toCreate = [];
    const toUpdate = [];
    const failed = [];

    for (const student of students) {
      const marks = assessmentsByStudent.get(student.id) ?? [];
      if (marks.length === 0) {
        skippedNoMarks += 1;
        continue;
      }
      const existing = reportByStudent.get(student.id);
      if (existing && !regenerateExisting) {
        skippedExisting += 1;
        continue;
      }
      try {
        const { fields } = buildReportCardFields({
          assessments: marks,
          learnerProfiles: profilesByStudent.get(student.id) ?? [],
          catalog,
          grade: klass.grade,
          pathway: klass.pathway,
        });
        if (existing) {
          toUpdate.push({ id: existing.id, data: fields });
        } else {
          toCreate.push({
            studentId: student.id,
            term: termKey,
            year: yearKey,
            ...fields,
          });
        }
      } catch (err) {
        failed.push({ studentId: student.id, fullName: student.fullName, reason: err.message });
      }
    }

    let created = 0;
    for (let index = 0; index < toCreate.length; index += CREATE_CHUNK_SIZE) {
      const batch = toCreate.slice(index, index + CREATE_CHUNK_SIZE);
      const result = await prisma.reportCard.createMany({ data: batch, skipDuplicates: true });
      const inserted = typeof result?.count === "number" ? result.count : batch.length;
      created += inserted;
      skippedExisting += batch.length - inserted;
    }

    let refreshed = 0;
    for (let index = 0; index < toUpdate.length; index += CREATE_CHUNK_SIZE) {
      const batch = toUpdate.slice(index, index + CREATE_CHUNK_SIZE);
      await prisma.$transaction(
        batch.map((item) => prisma.reportCard.update({
          where: { id: item.id },
          data: item.data,
        }))
      );
      refreshed += batch.length;
    }

    return success(
      res,
      {
        class: klass,
        term: termKey,
        year: yearKey,
        created,
        refreshed,
        skippedExisting,
        skippedNoMarks,
        failed,
      },
      "Report cards generated"
    );
  } catch (err) {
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
