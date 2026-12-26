import PDFDocument from "pdfkit";
import { KJSEA_LEVELS } from "../kjsea.js";
import { formatGradeLabel, formatPathwayLabel } from "../../data/cbcLevels.js";

const C = {
  navy: "#0f2f4f",
  indigo: "#3730a3",
  blue: "#2563eb",
  lightBg: "#f8fafc",
  border: "#dbe3ec",
  text: "#1e293b",
  muted: "#64748b",
  white: "#ffffff",
};

const BAND = {
  EE: { fg: "#15803d", bg: "#dcfce7", soft: "#f0fdf4" },
  ME: { fg: "#1d4ed8", bg: "#dbeafe", soft: "#eff6ff" },
  AE: { fg: "#a16207", bg: "#fef3c7", soft: "#fffbeb" },
  BE: { fg: "#b91c1c", bg: "#fee2e2", soft: "#fef2f2" },
};

const LEVEL_BY_CODE = Object.fromEntries(KJSEA_LEVELS.map((level) => [level.code, level]));

const fillRect = (doc, x, y, w, h, color) => doc.save().rect(x, y, w, h).fill(color).restore();
const strokeRect = (doc, x, y, w, h, color = C.border, lw = 0.5) =>
  doc.save().lineWidth(lw).rect(x, y, w, h).stroke(color).restore();
const hLine = (doc, x, y, w, color = C.border, lw = 0.5) =>
  doc.save().lineWidth(lw).moveTo(x, y).lineTo(x + w, y).stroke(color).restore();

function text(doc, str, x, y, opts = {}) {
  const { font = "Helvetica", size = 9, color = C.text, width, align = "left", lineBreak = false } = opts;
  doc.save().font(font).fontSize(size).fillColor(color)
    .text(String(str ?? "—"), x, y, { width, align, lineBreak })
    .restore();
}

function measureHeight(doc, str, width, fontSize = 8, font = "Helvetica") {
  return doc.font(font).fontSize(fontSize).heightOfString(String(str ?? ""), { width });
}

const bandStyle = (band) => BAND[band] ?? { fg: C.muted, bg: "#f1f5f9", soft: C.lightBg };
const levelOf = (subject) => subject?.level ?? LEVEL_BY_CODE[subject?.code] ?? null;

export const renderReportCard = (doc, data) => {
  const PW = 595.28, PH = 841.89, ML = 40, CW = PW - 80;
  let y = 0;

  const school = data.schoolSettings ?? {};
  const schoolName = school.schoolName ?? "SchoolHub CBC Academy";
  const schoolSub = [school.address, school.county].filter(Boolean).join("  ·  ")
    || "Competency Based Curriculum — KJSEA Aligned Progress Report";

  fillRect(doc, 0, 0, PW, 78, C.navy);
  fillRect(doc, 0, 74, PW, 4, C.blue);

  if (school.logoUrl) {
    try { doc.image(school.logoUrl, ML, 14, { width: 46, height: 46 }); } catch {}
  }

  text(doc, schoolName, ML, 13, { font: "Helvetica-Bold", size: 17, color: C.white, width: CW, align: "center" });
  text(doc, schoolSub, ML, 34, { size: 8, color: "#bfdbfe", width: CW, align: "center" });

  const pillW = 152, pillH = 17, pillX = (PW - pillW) / 2, pillY = 52;
  doc.save().roundedRect(pillX, pillY, pillW, pillH, 8.5).fill(C.blue).restore();
  text(doc, `Term ${data.term}  ·  ${data.year}`, pillX, pillY + 4,
    { font: "Helvetica-Bold", size: 7.5, color: C.white, width: pillW, align: "center" });

  // Student information
  const infoY = 88, infoH = 56;
  fillRect(doc, ML, infoY, CW, infoH, "#eff6ff");
  strokeRect(doc, ML, infoY, CW, infoH, "#bfdbfe", 1);

  const classGrade = data.student?.class?.grade ? formatGradeLabel(data.student.class.grade) : null;
  const classPathway = formatPathwayLabel(data.student?.class?.pathway);
  const row1 = [
    ["Student Name", data.student?.fullName],
    ["Admission No.", data.student?.admissionNo],
    ["Grade / Pathway", classGrade ? `${classGrade}${classPathway ? ` · ${classPathway}` : ""}` : data.student?.class?.name],
    ["Stream", data.student?.class?.stream],
  ];
  const row2 = [
    ["Academic Year", data.year],
    ["Term", `Term ${data.term}`],
    ["Class Teacher", data.classTeacher],
    ["Gender", data.student?.gender],
  ];
  const colW = CW / 4;
  row1.forEach(([label, val], i) => {
    const fx = ML + i * colW + 8;
    text(doc, label, fx, infoY + 6, { size: 6.8, color: C.muted });
    text(doc, val ?? "—", fx, infoY + 16, { font: "Helvetica-Bold", size: 9.2, color: C.text, width: colW - 12 });
  });
  row2.forEach(([label, val], i) => {
    const fx = ML + i * colW + 8;
    text(doc, label, fx, infoY + 30, { size: 6.8, color: C.muted });
    text(doc, val ?? "—", fx, infoY + 40, { font: "Helvetica-Bold", size: 8.8, color: C.text, width: colW - 12 });
  });

  const summary = data.kjsea ?? {
    subjects: [],
    assessedCount: 0,
    totalSubjects: 9,
    totalPoints: 0,
    maxPoints: 72,
    meanPoints: null,
    meanLevel: null,
  };
  const subjects = summary.subjects ?? [];
  const areaCount = summary.totalSubjects ?? subjects.length;
  const maxPoints = summary.maxPoints ?? areaCount * 8;
  const areaNoun = areaCount === 1 ? "learning area" : "learning areas";

  // Learning areas table
  y = 156;
  text(doc, "LEARNING AREAS PERFORMANCE", ML, y, { font: "Helvetica-Bold", size: 9.5, color: C.navy });
  text(doc, `${areaCount} ${areaNoun}  ·  maximum ${maxPoints} points`, ML, y + 1,
    { size: 7, color: C.muted, width: CW, align: "right" });
  hLine(doc, ML, y + 12, CW, C.blue, 1.4);
  y += 20;

  const cols = {
    subject: { x: ML,       w: 185 },
    level:   { x: ML + 185, w: 50  },
    band:    { x: ML + 235, w: 150 },
    range:   { x: ML + 385, w: 65  },
    points:  { x: ML + 450, w: 65  },
  };
  const headerH = 20, rowH = 20, totalH = 22;
  const tableTop = y;

  fillRect(doc, ML, y, CW, headerH, C.navy);
  [
    ["Learning Area", cols.subject, "left"],
    ["Level", cols.level, "center"],
    ["Performance Band", cols.band, "left"],
    ["Score Range", cols.range, "center"],
    ["Points (/8)", cols.points, "center"],
  ].forEach(([label, col, align]) => {
    text(doc, label, col.x + 5, y + 7, {
      font: "Helvetica-Bold",
      size: 7,
      color: C.white,
      width: col.w - 8,
      align,
    });
  });
  y += headerH;

  subjects.forEach((subject, idx) => {
    const lvl = levelOf(subject);
    const style = bandStyle(lvl?.band);
    const assessed = Boolean(subject.assessed && lvl);
    fillRect(doc, ML, y, CW, rowH, idx % 2 === 0 ? C.white : C.lightBg);
    text(doc, subject.name, cols.subject.x + 6, y + 6, {
      font: assessed ? "Helvetica-Bold" : "Helvetica",
      size: 8.2,
      color: assessed ? C.text : C.muted,
      width: cols.subject.w - 10,
    });

    if (assessed) {
      const bw = 34, bh = 14, bx = cols.level.x + (cols.level.w - bw) / 2, by = y + (rowH - bh) / 2;
      doc.save().roundedRect(bx, by, bw, bh, 6).fill(style.bg).restore();
      text(doc, lvl.code, bx, by + 3, {
        font: "Helvetica-Bold",
        size: 7.4,
        color: style.fg,
        width: bw,
        align: "center",
      });
      text(doc, lvl.bandLabel, cols.band.x + 5, y + 6, {
        size: 7.6,
        color: C.text,
        width: cols.band.w - 8,
      });
      text(doc, `${lvl.min}–${lvl.max}%`, cols.range.x, y + 6, {
        size: 7.6,
        color: C.muted,
        width: cols.range.w,
        align: "center",
      });
      text(doc, `${subject.points}`, cols.points.x, y + 5, {
        font: "Helvetica-Bold",
        size: 9.5,
        color: style.fg,
        width: cols.points.w,
        align: "center",
      });
    } else {
      text(doc, "—", cols.level.x, y + 6, { size: 8, color: C.muted, width: cols.level.w, align: "center" });
      text(doc, "Not assessed", cols.band.x + 5, y + 6, { size: 7.4, color: C.muted, width: cols.band.w - 8 });
      text(doc, "—", cols.range.x, y + 6, { size: 8, color: C.muted, width: cols.range.w, align: "center" });
      text(doc, "—", cols.points.x, y + 6, { size: 8, color: C.muted, width: cols.points.w, align: "center" });
    }
    hLine(doc, ML, y + rowH, CW, C.border);
    y += rowH;
  });

  fillRect(doc, ML, y, CW, totalH, "#eef2ff");
  hLine(doc, ML, y, CW, C.blue, 0.8);
  text(doc, "TOTAL POINTS (SCHOOL SUMMARY)", ML + 8, y + 7, {
    font: "Helvetica-Bold",
    size: 7.4,
    color: C.navy,
  });
  text(doc, `Assessed ${summary.assessedCount} of ${areaCount}`, cols.band.x, y + 7, {
    size: 7.2,
    color: C.muted,
    width: cols.band.w,
    align: "center",
  });
  text(doc, `${summary.totalPoints} / ${maxPoints}`, cols.points.x, y + 6, {
    font: "Helvetica-Bold",
    size: 9.5,
    color: C.blue,
    width: cols.points.w,
    align: "center",
  });
  y += totalH;
  strokeRect(doc, ML, tableTop, CW, y - tableTop, C.border, 0.8);

  const note = `KNEC reports each learning area separately and does not combine them into an aggregate. The total out of ${maxPoints} is a school tracking summary.`;
  const noteY = y + 5;
  text(doc, note, ML, noteY, { size: 6.4, color: C.muted, width: CW, lineBreak: true });
  y = noteY + measureHeight(doc, note, CW, 6.4) + 8;

  // Performance summary + attendance
  const cardH = 64;
  const sumW = (CW - 10) / 2;
  fillRect(doc, ML, y, sumW, cardH, C.lightBg);
  strokeRect(doc, ML, y, sumW, cardH, C.border);
  text(doc, "PERFORMANCE SUMMARY", ML + 8, y + 7, { font: "Helvetica-Bold", size: 8, color: C.navy });

  const meanLevel = summary.meanLevel;
  const stats = [
    {
      value: `${summary.totalPoints}/${maxPoints}`,
      label: "TOTAL POINTS",
      color: C.blue,
    },
    {
      value: summary.meanPoints != null ? Number(summary.meanPoints).toFixed(2) : "—",
      label: "MEAN POINTS (/8)",
      color: C.indigo,
    },
    {
      value: meanLevel?.code ?? "—",
      label: "MEAN LEVEL",
      color: bandStyle(meanLevel?.band).fg,
    },
  ];
  stats.forEach((stat, i) => {
    const sx = ML + i * (sumW / 3) + 2;
    text(doc, stat.value, sx, y + 22, {
      font: "Helvetica-Bold",
      size: 13,
      color: stat.color,
      width: sumW / 3 - 4,
      align: "center",
    });
    text(doc, stat.label, sx, y + 43, {
      size: 6.2,
      color: C.muted,
      width: sumW / 3 - 4,
      align: "center",
    });
  });

  const att = data.attendance ?? {};
  const attX = ML + sumW + 10;
  fillRect(doc, attX, y, sumW, cardH, C.lightBg);
  strokeRect(doc, attX, y, sumW, cardH, C.border);
  text(doc, "ATTENDANCE", attX + 8, y + 7, { font: "Helvetica-Bold", size: 8, color: C.navy });

  [
    ["Present", att.present, "#15803d"],
    ["Absent", att.absent, "#b91c1c"],
    ["Total Days", att.total, C.blue],
  ].forEach(([label, val, color], i) => {
    const ax = attX + i * (sumW / 3) + 2;
    text(doc, String(val ?? "—"), ax, y + 20, {
      font: "Helvetica-Bold",
      size: 14,
      color,
      width: sumW / 3 - 4,
      align: "center",
    });
    text(doc, label, ax, y + 37, { size: 6.2, color: C.muted, width: sumW / 3 - 4, align: "center" });
  });

  if (att.total && att.present !== undefined) {
    const attPct = Math.round((att.present / att.total) * 100);
    text(doc, `Attendance Rate: ${attPct}%`, attX + 8, y + 51, {
      font: "Helvetica-Bold",
      size: 7.2,
      color: attPct >= 75 ? "#15803d" : "#a16207",
      width: sumW - 16,
      align: "center",
    });
  }

  y += cardH + 10;

  if (data.remark) {
    text(doc, "SCHOOL REMARK", ML, y, { font: "Helvetica-Bold", size: 7.6, color: C.navy });
    const remarkY = y + 11;
    text(doc, data.remark, ML, remarkY, { size: 7.8, width: CW, lineBreak: true });
    y = remarkY + measureHeight(doc, data.remark, CW, 7.8) + 9;
  }

  if (data.learnerProfileSummary) {
    text(doc, "LEARNER PROFILE SUMMARY", ML, y, { font: "Helvetica-Bold", size: 7.6, color: C.navy });
    const profileY = y + 11;
    text(doc, data.learnerProfileSummary, ML, profileY, { size: 7.6, width: CW, lineBreak: true });
    y = profileY + measureHeight(doc, data.learnerProfileSummary, CW, 7.6) + 9;
  }

  if (data.strengths || data.nextSteps) {
    const cardW = (CW - 12) / 2;
    const textW = cardW - 16;
    const bodyH = Math.max(
      data.strengths ? measureHeight(doc, data.strengths, textW, 7.2) : 0,
      data.nextSteps ? measureHeight(doc, data.nextSteps, textW, 7.2) : 0
    );
    const boxH = Math.max(40, 18 + bodyH + 7);
    if (data.strengths) {
      fillRect(doc, ML, y, cardW, boxH, "#eff6ff");
      strokeRect(doc, ML, y, cardW, boxH, "#bfdbfe");
      text(doc, "STRENGTHS", ML + 8, y + 6, { font: "Helvetica-Bold", size: 7.4, color: C.navy });
      text(doc, data.strengths, ML + 8, y + 17, { size: 7.2, width: textW, lineBreak: true });
    }
    if (data.nextSteps) {
      const rx = ML + cardW + 12;
      fillRect(doc, rx, y, cardW, boxH, "#f7fee7");
      strokeRect(doc, rx, y, cardW, boxH, "#d9f99d");
      text(doc, "NEXT STEPS", rx + 8, y + 6, { font: "Helvetica-Bold", size: 7.4, color: "#166534" });
      text(doc, data.nextSteps, rx + 8, y + 17, { size: 7.2, width: textW, lineBreak: true });
    }
    y += boxH + 9;
  }

  if (data.competencies?.length) {
    text(doc, "CORE COMPETENCIES", ML, y, { font: "Helvetica-Bold", size: 7.6, color: C.navy });
    y += 11;
    let cx = ML, cy = y;
    data.competencies.forEach((comp) => {
      const cw = doc.font("Helvetica").fontSize(7).widthOfString(String(comp)) + 14;
      if (cx + cw > ML + CW) { cx = ML; cy += 17; }
      doc.save().roundedRect(cx, cy, cw, 13, 6.5).fill("#e0e7ff").restore();
      text(doc, comp, cx + 7, cy + 3, { size: 7, color: "#3730a3" });
      cx += cw + 6;
    });
    y = cy + 18;
  }

  if (data.teacherRemark || data.principalRemark) {
    const remW = (CW - 10) / 2;
    const textW = remW - 16;
    const bodyH = Math.max(
      data.teacherRemark ? measureHeight(doc, data.teacherRemark, textW, 7.2) : 0,
      data.principalRemark ? measureHeight(doc, data.principalRemark, textW, 7.2) : 0
    );
    const remH = Math.max(40, 18 + bodyH + 7);
    if (data.teacherRemark) {
      fillRect(doc, ML, y, remW, remH, "#eff6ff");
      strokeRect(doc, ML, y, remW, remH, "#bfdbfe");
      text(doc, "CLASS TEACHER'S REMARK", ML + 8, y + 6, { font: "Helvetica-Bold", size: 7.4, color: C.navy });
      text(doc, data.teacherRemark, ML + 8, y + 17, { size: 7.2, width: textW, lineBreak: true });
    }
    if (data.principalRemark) {
      const rx = ML + remW + 10;
      fillRect(doc, rx, y, remW, remH, "#f0fdf4");
      strokeRect(doc, rx, y, remW, remH, "#bbf7d0");
      text(doc, "PRINCIPAL'S REMARK", rx + 8, y + 6, { font: "Helvetica-Bold", size: 7.4, color: "#14532d" });
      text(doc, data.principalRemark, rx + 8, y + 17, { size: 7.2, width: textW, lineBreak: true });
    }
    y += remH + 9;
  }

  // Signatures
  hLine(doc, ML, y, CW, C.border);
  y += 10;
  const sigW = CW / 3;
  [
    ["Class Teacher", data.classTeacher],
    ["Headteacher / Principal", data.principal],
    ["Parent / Guardian", ""],
  ].forEach(([label, name], i) => {
    const sx = ML + i * sigW;
    text(doc, label, sx, y, { size: 7, color: C.muted, width: sigW - 10 });
    if (name) text(doc, name, sx, y + 9, { font: "Helvetica-Bold", size: 8, width: sigW - 10 });
    hLine(doc, sx, y + 25, sigW - 20, C.border, 0.8);
    text(doc, "Signature & Date", sx, y + 29, { size: 6.5, color: C.muted });
  });
  y += 42;

  // KJSEA achievement scale
  hLine(doc, ML, y, CW, C.border);
  y += 7;
  text(doc, "KJSEA ACHIEVEMENT SCALE", ML, y, { font: "Helvetica-Bold", size: 7.2, color: C.navy });
  text(doc, "Points per learning area (maximum 8)", ML, y, {
    size: 6.5,
    color: C.muted,
    width: CW,
    align: "right",
  });
  y += 10;
  const keyColW = CW / 4;
  KJSEA_LEVELS.forEach((lvl, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    const kx = ML + col * keyColW;
    const ky = y + row * 11;
    const style = bandStyle(lvl.band);
    text(doc, `${lvl.code}  ${lvl.min}–${lvl.max}%  =  ${lvl.points} pts`, kx, ky, {
      font: "Helvetica-Bold",
      size: 6.7,
      color: style.fg,
    });
  });
  y += 24;

  // Footer
  fillRect(doc, 0, PH - 22, PW, 22, C.navy);
  text(doc,
    `Generated by ${schoolName} CBC Management System  ·  ${new Date().toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })}`,
    0, PH - 15, { size: 7, color: "#bfdbfe", width: PW, align: "center" });
};

export const createReportPDFBuffer = (data) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 0, size: "A4" });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    renderReportCard(doc, data);
    doc.end();
  });

export const generateReportPDF = (data, res) => {
  const doc = new PDFDocument({ margin: 0, size: "A4" });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition",
    `attachment; filename=report-card-${data.student?.admissionNo ?? "student"}.pdf`);
  doc.pipe(res);
  renderReportCard(doc, data);
  doc.end();
};
