import prisma from "../../prisma/client.js";

const invoiceStatus = (amountDue, totalPaid) => (
  totalPaid >= amountDue ? "PAID" : totalPaid > 0 ? "PARTIAL" : "UNPAID"
);

export const syncInvoice = async (studentId, term, year) => {
  const yearNum = Number(year);
  const student = await prisma.student.findUnique({
    where: { id: Number(studentId) },
    include: { class: true },
  });
  if (!student?.class?.grade) return null;

  const structure = await prisma.feeStructure.findUnique({
    where: { schoolId_grade_term_year: { schoolId: student.schoolId, grade: student.class.grade, term, year: yearNum } },
  });
  if (!structure) return null;

  const payments = await prisma.feePayment.findMany({
    where: { studentId: Number(studentId), term, year: yearNum, status: "COMPLETED" },
  });
  const totalPaid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const amountDue = Number(structure.amount);
  const status = invoiceStatus(amountDue, totalPaid);

  return prisma.feeInvoice.upsert({
    where: { studentId_term_year: { studentId: Number(studentId), term, year: yearNum } },
    update: { amountDue, amountPaid: totalPaid, status, feeStructureId: structure.id },
    create: { studentId: Number(studentId), term, year: yearNum, amountDue, amountPaid: totalPaid, status, feeStructureId: structure.id },
  });
};

export const syncInvoicesForStructure = async (schoolId, { grade, term, year }) => {
  const yearNum = Number(year);
  const structure = await prisma.feeStructure.findUnique({
    where: { schoolId_grade_term_year: { schoolId, grade, term, year: yearNum } },
  });
  if (!structure) return 0;

  const students = await prisma.student.findMany({
    where: { schoolId, class: { grade } },
    select: { id: true },
  });
  if (students.length === 0) return 0;

  const payments = await prisma.feePayment.findMany({
    where: {
      term,
      year: yearNum,
      status: "COMPLETED",
      studentId: { in: students.map((student) => student.id) },
    },
    select: { studentId: true, amount: true },
  });
  const paidByStudent = new Map();
  for (const payment of payments) {
    paidByStudent.set(payment.studentId, (paidByStudent.get(payment.studentId) ?? 0) + Number(payment.amount));
  }

  const amountDue = Number(structure.amount);
  const operations = students.map((student) => {
    const totalPaid = paidByStudent.get(student.id) ?? 0;
    const status = invoiceStatus(amountDue, totalPaid);
    return prisma.feeInvoice.upsert({
      where: { studentId_term_year: { studentId: student.id, term, year: yearNum } },
      update: { amountDue, amountPaid: totalPaid, status, feeStructureId: structure.id },
      create: { studentId: student.id, term, year: yearNum, amountDue, amountPaid: totalPaid, status, feeStructureId: structure.id },
    });
  });

  if (operations.length > 0) await prisma.$transaction(operations);
  return students.length;
};

export const syncTermInvoices = async (schoolId, term, year) => {
  const yearNum = Number(year);
  const structures = await prisma.feeStructure.findMany({
    where: { schoolId, term, year: yearNum },
    select: { grade: true },
  });
  let applied = 0;
  for (const structure of structures) {
    applied += await syncInvoicesForStructure(schoolId, { grade: structure.grade, term, year: yearNum });
  }
  return applied;
};

export const syncStudentFeeInvoices = async (studentId, { fromYear = new Date().getFullYear() } = {}) => {
  const student = await prisma.student.findUnique({
    where: { id: Number(studentId) },
    include: { class: true },
  });
  if (!student?.class?.grade) return 0;

  const structures = await prisma.feeStructure.findMany({
    where: {
      schoolId: student.schoolId,
      grade: student.class.grade,
      year: { gte: Number(fromYear) },
    },
    select: { term: true, year: true },
  });
  for (const structure of structures) {
    await syncInvoice(student.id, structure.term, structure.year);
  }
  return structures.length;
};
