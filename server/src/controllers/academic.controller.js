import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";

export const getAcademicYears = async (req, res) => {
  try {
    const years = await prisma.academicYear.findMany({
      where: { schoolId: req.user.schoolId },
      include: { terms: true },
      orderBy: { year: "desc" },
    });
    return success(res, years, "Academic years fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createAcademicYear = async (req, res) => {
  try {
    const { year, isCurrent } = req.body;
    if (!year) return error(res, "year required", 400);
    if (isCurrent) {
      await prisma.academicYear.updateMany({ where: { schoolId: req.user.schoolId }, data: { isCurrent: false } });
    }
    const ay = await prisma.academicYear.create({
      data: { schoolId: req.user.schoolId, year: Number(year), isCurrent: !!isCurrent },
    });
    return success(res, ay, "Academic year created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Year already exists", 400);
    return error(res, err.message);
  }
};

export const deleteAcademicYear = async (req, res) => {
  try {
    const yearId = Number(req.params.id);
    const academicYear = await prisma.academicYear.findUnique({
      where: { id: yearId },
      include: { terms: { select: { id: true } } },
    });
    if (!academicYear || academicYear.schoolId !== req.user.schoolId) {
      return error(res, "Academic year not found", 404);
    }

    const termIds = academicYear.terms.map((term) => term.id);
    if (termIds.length > 0) {
      const [timetableCount, paymentCount] = await Promise.all([
        prisma.timetableSettings.count({ where: { termId: { in: termIds } } }),
        prisma.subscriptionPayment.count({ where: { termId: { in: termIds } } }),
      ]);
      if (timetableCount > 0 || paymentCount > 0) {
        return error(
          res,
          "This academic year is linked to timetable or billing records and cannot be deleted.",
          409
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      if (termIds.length > 0) {
        await tx.term.deleteMany({ where: { id: { in: termIds } } });
      }
      await tx.academicYear.delete({ where: { id: yearId } });
    });

    return success(
      res,
      null,
      termIds.length > 0
        ? `Academic year ${academicYear.year} and its terms were deleted`
        : `Academic year ${academicYear.year} was deleted`
    );
  } catch (err) {
    if (err.code === "P2025") return error(res, "Academic year not found", 404);
    return error(res, err.message);
  }
};

export const createTerm = async (req, res) => {
  try {
    const { name, startDate, endDate, academicYearId, isLocked } = req.body;
    if (!name || !startDate || !endDate || !academicYearId) {
      return error(res, "name, startDate, endDate, academicYearId required", 400);
    }
    const academicYear = await prisma.academicYear.findUnique({
      where: { id: Number(academicYearId) },
    });
    if (!academicYear || academicYear.schoolId !== req.user.schoolId) {
      return error(res, "Academic year not found", 404);
    }
    const term = await prisma.term.create({
      data: {
        name,
        startDate: new Date(startDate),
        endDate: new Date(endDate),
        academicYearId: Number(academicYearId),
        isLocked: !!isLocked,
      },
    });
    return success(res, term, "Term created");
  } catch (err) {
    return error(res, err.message);
  }
};

export const lockTerm = async (req, res) => {
  try {
    const existing = await prisma.term.findUnique({
      where: { id: Number(req.params.id) },
      include: { academicYear: true },
    });
    if (!existing || existing.academicYear?.schoolId !== req.user.schoolId) {
      return error(res, "Not found", 404);
    }
    const term = await prisma.term.update({
      where: { id: existing.id },
      data: { isLocked: true },
    });
    return success(res, term, "Term locked");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Not found", 404);
    return error(res, err.message);
  }
};

export const checkTermLocked = async (termName, schoolId) => {
  if (!termName || !schoolId) throw new Error("termName and schoolId are required");
  const term = await prisma.term.findFirst({
    where: {
      name: termName,
      isLocked: true,
      academicYear: { schoolId },
    },
  });
  return !!term;
};
