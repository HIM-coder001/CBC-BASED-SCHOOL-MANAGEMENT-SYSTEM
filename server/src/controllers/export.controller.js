import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { generateReportPDF } from "../utils/pdf/reportCard.pdf.js";
import { buildKjseaSummary, filterLearningAreasByGrade } from "../utils/kjsea.js";
import {
  exportGradesToJSON,
  exportGradesToCSV,
  exportGradesToExcel,
  exportReportCardToPDF,
  exportCompetencyReportToExcel,
} from "../utils/export.utils.js";

const getAllowedStudentFilter = async (req) => {
  if (req.user.role === "PARENT") {
    const parent = await prisma.parent.findUnique({
      where: { userId: Number(req.user.id) },
      include: { students: true },
    });
    if (!parent) return null;
    const studentIds = parent.students.map((student) => student.id);
    return {
      studentIds,
      where: { student: { schoolId: req.user.schoolId }, studentId: { in: studentIds } },
    };
  }
  return {
    studentIds: null,
    where: { student: { schoolId: req.user.schoolId } },
  };
};

// EXPORT GRADES TO JSON
export const exportGradesToJSONController = async (req, res) => {
  try {
    const { studentId, term } = req.query;
    const allowed = await getAllowedStudentFilter(req);
    if (!allowed) return error(res, "Parent record not found", 404);

    let whereClause = { ...allowed.where };
    if (studentId) {
      const id = Number(studentId);
      if (allowed.studentIds && !allowed.studentIds.includes(id)) {
        return error(res, "No grades found", 404);
      }
      whereClause.studentId = id;
    }
    if (term) whereClause.term = term;

    const grades = await prisma.assessment.findMany({
      where: whereClause,
      include: {
        student: true,
        learningArea: true,
      },
    });

    if (grades.length === 0) {
      return error(res, "No grades found", 404);
    }

    const jsonData = exportGradesToJSON(grades);

    res.setHeader("Content-Type", "application/json");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=grades.json"
    );

    return res.send(jsonData);
  } catch (err) {
    return error(res, err.message);
  }
};

// EXPORT GRADES TO CSV
export const exportGradesToCSVController = async (req, res) => {
  try {
    const { studentId, term } = req.query;
    const allowed = await getAllowedStudentFilter(req);
    if (!allowed) return error(res, "Parent record not found", 404);

    let whereClause = { ...allowed.where };
    if (studentId) {
      const id = Number(studentId);
      if (allowed.studentIds && !allowed.studentIds.includes(id)) {
        return error(res, "No grades found", 404);
      }
      whereClause.studentId = id;
    }
    if (term) whereClause.term = term;

    const grades = await prisma.assessment.findMany({
      where: whereClause,
      include: {
        student: true,
        learningArea: true,
      },
    });

    if (grades.length === 0) {
      return error(res, "No grades found", 404);
    }

    const csvData = exportGradesToCSV(grades);

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=grades.csv"
    );

    return res.send(csvData);
  } catch (err) {
    return error(res, err.message);
  }
};

// EXPORT GRADES TO EXCEL
export const exportGradesToExcelController = async (req, res) => {
  try {
    const { studentId, term } = req.query;
    const allowed = await getAllowedStudentFilter(req);
    if (!allowed) return error(res, "Parent record not found", 404);

    let whereClause = { ...allowed.where };
    if (studentId) {
      const id = Number(studentId);
      if (allowed.studentIds && !allowed.studentIds.includes(id)) {
        return error(res, "No grades found", 404);
      }
      whereClause.studentId = id;
    }
    if (term) whereClause.term = term;

    const grades = await prisma.assessment.findMany({
      where: whereClause,
      include: {
        student: true,
        learningArea: true,
      },
    });

    if (grades.length === 0) {
      return error(res, "No grades found", 404);
    }

    const excelBuffer = await exportGradesToExcel(grades);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=grades.xlsx"
    );

    return res.send(excelBuffer);
  } catch (err) {
    return error(res, err.message);
  }
};

// EXPORT REPORT CARD TO PDF
export const exportReportCardToPDFController = async (req, res) => {
  try {
    const { reportCardId } = req.params;

    const reportCard = await prisma.reportCard.findUnique({
      where: { id: Number(reportCardId) },
      include: {
        student: { include: { class: true } },
      },
    });
    if (!reportCard) {
      return error(res, "Report card not found", 404);
    }
    if (reportCard.student?.schoolId !== req.user.schoolId) {
      return error(res, "Report card not found", 404);
    }
    if (req.user.role === "STUDENT") {
      if (reportCard.student?.userId !== Number(req.user.id)) {
        return error(res, "Report card not found", 404);
      }
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({
        where: { userId: Number(req.user.id) },
        include: { students: { where: { id: reportCard.studentId } } },
      });
      if (!parent || parent.students.length === 0) {
        return error(res, "Report card not found", 404);
      }
    }

    // Fetch all assessments for this student + term, grouped into KJSEA learning areas
    const [assessments, learningAreaCatalog] = await Promise.all([
      prisma.assessment.findMany({
        where: {
          studentId: reportCard.studentId,
          term: reportCard.term,
        },
        include: { learningArea: true },
      }),
      prisma.learningArea.findMany({ select: { id: true, name: true, grade: true, pathway: true } }),
    ]);

    const kjsea = buildKjseaSummary(assessments, {
      learningAreas: filterLearningAreasByGrade(
        learningAreaCatalog,
        reportCard.student?.class?.grade,
        reportCard.student?.class?.pathway
      ),
    });

    const pdfData = {
      student:         reportCard.student,
      term:            reportCard.term,
      year:            reportCard.year,
      overallGrade:    reportCard.overallGrade,
      remark:          reportCard.remark,
      strengths:       reportCard.strengths,
      nextSteps:       reportCard.nextSteps,
      learnerProfileSummary: reportCard.learnerProfileSummary,
      teacherRemark:   reportCard.teacherRemark,
      principalRemark: reportCard.principalRemark,
      kjsea,
      // School settings for header
      schoolSettings: await prisma.schoolSettings.findFirst({ where: { schoolId: req.user.schoolId } })
        ?? { schoolName: "SchoolHub CBC Academy" },
      // Attendance for this student
      attendance: await (async () => {
        const att = await prisma.attendance.findMany({
          where: { studentId: reportCard.studentId, term: reportCard.term },
        });
        return {
          total:   att.length,
          present: att.filter(a => a.status === "PRESENT").length,
          absent:  att.filter(a => a.status === "ABSENT").length,
          late:    att.filter(a => a.status === "LATE").length,
        };
      })(),
      // Core competencies for this student
      competencies: await (async () => {
        const comps = await prisma.competency.findMany({
          where: { studentId: reportCard.studentId },
          select: { name: true },
        });
        return [...new Set(comps.map(c => c.name))];
      })(),
      // Class teacher name
      classTeacher: reportCard.student?.class
        ? await (async () => {
            const teacher = await prisma.teacher.findFirst({
              where: { classId: reportCard.student.class.id },
            });
            return teacher?.fullName ?? null;
          })()
        : null,
    };

    generateReportPDF(pdfData, res);
  } catch (err) {
    return error(res, err.message);
  }
};

// EXPORT COMPETENCY REPORT TO EXCEL
export const exportCompetencyReportController = async (req, res) => {
  try {
    const { studentId, grade } = req.query;
    const allowed = await getAllowedStudentFilter(req);
    if (!allowed) return error(res, "Parent record not found", 404);

    let whereClause = { ...allowed.where };
    if (studentId) {
      const id = Number(studentId);
      if (allowed.studentIds && !allowed.studentIds.includes(id)) {
        return error(res, "No competencies found", 404);
      }
      whereClause.studentId = id;
    }
    if (grade) whereClause.grade = grade;

    const competencies = await prisma.competency.findMany({
      where: whereClause,
      include: {
        student: true,
        learningArea: true,
        skillAssessments: true,
      },
    });

    if (competencies.length === 0) {
      return error(res, "No competencies found", 404);
    }

    const excelBuffer = await exportCompetencyReportToExcel(competencies);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=competency-report.xlsx"
    );

    return res.send(excelBuffer);
  } catch (err) {
    return error(res, err.message);
  }
};

// EXPORT ALL REPORT CARDS TO EXCEL
export const exportAllReportCardsController = async (req, res) => {
  try {
    const { term, year } = req.query;

    let whereClause = { student: { schoolId: req.user.schoolId } };
    if (term) whereClause.term = term;
    if (year) whereClause.year = year;

    const reportCards = await prisma.reportCard.findMany({
      where: whereClause,
      include: {
        student: true,
      },
    });

    if (reportCards.length === 0) {
      return error(res, "No report cards found", 404);
    }

    const workbook = new (await import("exceljs")).Workbook();
    const worksheet = workbook.addWorksheet("Report Cards");

    // Add headers
    worksheet.columns = [
      { header: "Student Name", key: "studentName", width: 20 },
      { header: "Admission No", key: "admissionNo", width: 15 },
      { header: "Overall Grade", key: "overallGrade", width: 15 },
      { header: "Term", key: "term", width: 10 },
      { header: "Year", key: "year", width: 10 },
      { header: "Remark", key: "remark", width: 30 },
      { header: "Date Generated", key: "dateGenerated", width: 15 },
    ];

    // Style header row
    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF366092" },
    };

    // Add data
    reportCards.forEach((rc) => {
      worksheet.addRow({
        studentName: rc.student?.fullName || "",
        admissionNo: rc.student?.admissionNo || "",
        overallGrade: rc.overallGrade || "",
        term: rc.term || "",
        year: rc.year || "",
        remark: rc.remark || "",
        dateGenerated: new Date(rc.createdAt).toLocaleDateString() || "",
      });
    });

    const excelBuffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=report-cards.xlsx"
    );

    return res.send(excelBuffer);
  } catch (err) {
    return error(res, err.message);
  }
};
