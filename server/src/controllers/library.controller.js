import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { schoolIdOf } from "../utils/tenant.js";

export const getBooks = async (req, res) => {
  try {
    const books = await prisma.book.findMany({
      where: { schoolId: schoolIdOf(req) },
      orderBy: { title: "asc" },
    });
    return success(res, books, "Books fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createBook = async (req, res) => {
  try {
    const { title, author, isbn, copies } = req.body;
    if (!title) return error(res, "title required", 400);
    const c = Number(copies ?? 1);
    const book = await prisma.book.create({
      data: {
        schoolId: schoolIdOf(req),
        title,
        author,
        isbn,
        copies: c,
        available: c,
      },
    });
    return success(res, book, "Book created");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const loanBook = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { bookId, studentId, dueDate } = req.body;
    const book = await prisma.book.findFirst({
      where: { id: Number(bookId), schoolId },
    });
    if (!book || book.available < 1) return error(res, "Book not available", 400);

    const student = await prisma.student.findFirst({
      where: { id: Number(studentId), schoolId },
    });
    if (!student) return error(res, "Student not found", 404);

    const due = new Date(dueDate);
    if (Number.isNaN(due.getTime()) || due.getTime() <= Date.now()) {
      return error(res, "dueDate must be a valid future date", 400);
    }

    const loan = await prisma.$transaction(async (tx) => {
      const claimed = await tx.book.updateMany({
        where: { id: book.id, schoolId, available: { gt: 0 } },
        data: { available: { decrement: 1 } },
      });
      if (claimed.count === 0) {
        const err = new Error("Book not available");
        err.status = 400;
        throw err;
      }
      return tx.bookLoan.create({
        data: {
          bookId: book.id,
          studentId: student.id,
          dueDate: due,
        },
        include: { book: true, student: true },
      });
    });
    return success(res, loan, "Book loaned");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const returnBook = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const loan = await prisma.bookLoan.findFirst({
      where: { id: Number(req.params.id), book: { schoolId } },
    });
    if (!loan) return error(res, "Loan not found", 404);
    if (loan.returnedAt) return error(res, "Already returned", 400);

    await prisma.$transaction([
      prisma.bookLoan.update({
        where: { id: loan.id },
        data: { returnedAt: new Date() },
      }),
      prisma.book.update({
        where: { id: loan.bookId },
        data: { available: { increment: 1 } },
      }),
    ]);
    return success(res, null, "Book returned");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getLoans = async (req, res) => {
  try {
    const loans = await prisma.bookLoan.findMany({
      where: { returnedAt: null, book: { schoolId: schoolIdOf(req) } },
      include: { book: true, student: true },
      orderBy: { dueDate: "asc" },
    });
    return success(res, loans, "Active loans fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};
