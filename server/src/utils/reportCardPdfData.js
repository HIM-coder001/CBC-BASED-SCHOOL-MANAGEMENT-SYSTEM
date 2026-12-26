import prisma from "../../prisma/client.js";
import { buildKjseaSummary, filterLearningAreasByGrade } from "./kjsea.js";

const EMPTY_ATTENDANCE = { total: 0, present: 0, absent: 0, late: 0 };

export const loadReportCardPdfPayloads = async ({ reports = [], schoolId }) => {
  const payloads = new Map();
  if (reports.length === 0) return payloads;

  const studentIds = [...new Set(reports.map((report) => report.studentId))];
  const terms = [...new Set(reports.map((report) => String(report.term)))];
  const years = [...new Set(
    reports.map((report) => Number(report.year)).filter(Number.isInteger)
  )];
  const classIds = [...new Set(
    reports
      .map((report) => report.student?.class?.id)
      .filter((id) => id != null)
  )];

  const [assessments, catalog, schoolSettings, attendanceRows, competencyRows, teacherRows] =
    await Promise.all([
      prisma.assessment.findMany({
        where: {
          studentId: { in: studentIds },
          term: { in: terms },
          ...(years.length ? { year: { in: years } } : {}),
        },
        include: { learningArea: true },
      }),
      prisma.learningArea.findMany({
        select: { id: true, name: true, grade: true, pathway: true },
      }),
      prisma.schoolSettings.findFirst({ where: { schoolId } }),
      prisma.attendance.findMany({
        where: {
          studentId: { in: studentIds },
          term: { in: terms },
          ...(years.length ? { year: { in: years } } : {}),
        },
      }),
      prisma.competency.findMany({
        where: { studentId: { in: studentIds } },
        select: { studentId: true, name: true },
      }),
      classIds.length
        ? prisma.teacher.findMany({
            where: { classId: { in: classIds } },
            select: { classId: true, fullName: true },
          })
        : [],
    ]);

  const assessmentsByKey = new Map();
  for (const assessment of assessments) {
    const key = `${assessment.studentId}:${assessment.term}:${assessment.year}`;
    if (!assessmentsByKey.has(key)) assessmentsByKey.set(key, []);
    assessmentsByKey.get(key).push(assessment);
  }

  const attendanceByKey = new Map();
  for (const row of attendanceRows) {
    const key = `${row.studentId}:${row.term}:${row.year}`;
    if (!attendanceByKey.has(key)) {
      attendanceByKey.set(key, { total: 0, present: 0, absent: 0, late: 0 });
    }
    const stats = attendanceByKey.get(key);
    stats.total += 1;
    if (row.status === "PRESENT") stats.present += 1;
    else if (row.status === "ABSENT") stats.absent += 1;
    else if (row.status === "LATE") stats.late += 1;
  }

  const competenciesByStudent = new Map();
  for (const row of competencyRows) {
    if (!competenciesByStudent.has(row.studentId)) {
      competenciesByStudent.set(row.studentId, new Set());
    }
    if (row.name) competenciesByStudent.get(row.studentId).add(row.name);
  }

  const teacherByClass = new Map();
  for (const teacher of teacherRows) {
    if (!teacherByClass.has(teacher.classId)) {
      teacherByClass.set(teacher.classId, teacher.fullName ?? null);
    }
  }

  const settings = schoolSettings ?? { schoolName: "SchoolHub CBC Academy" };

  for (const reportCard of reports) {
    const key = `${reportCard.studentId}:${reportCard.term}:${reportCard.year}`;
    const studentAssessments = assessmentsByKey.get(key) ?? [];
    const kjsea = buildKjseaSummary(studentAssessments, {
      learningAreas: filterLearningAreasByGrade(
        catalog,
        reportCard.student?.class?.grade,
        reportCard.student?.class?.pathway
      ),
    });
    const competencies = competenciesByStudent.get(reportCard.studentId);

    payloads.set(reportCard.id, {
      student: reportCard.student,
      term: reportCard.term,
      year: reportCard.year,
      overallGrade: reportCard.overallGrade,
      remark: reportCard.remark,
      strengths: reportCard.strengths,
      nextSteps: reportCard.nextSteps,
      learnerProfileSummary: reportCard.learnerProfileSummary,
      teacherRemark: reportCard.teacherRemark,
      principalRemark: reportCard.principalRemark,
      kjsea,
      schoolSettings: settings,
      attendance: attendanceByKey.get(key) ?? { ...EMPTY_ATTENDANCE },
      competencies: competencies ? [...competencies] : [],
      classTeacher: reportCard.student?.class
        ? teacherByClass.get(reportCard.student.class.id) ?? null
        : null,
    });
  }

  return payloads;
};
