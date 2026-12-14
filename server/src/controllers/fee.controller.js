import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { SAFE_USER_SELECT } from "../utils/session.js";
import { initiateSTKPush } from "../utils/mpesa.js";
import { completeSubscriptionPayment, failSubscriptionPayment } from "../utils/subscription.js";
import { notifyPaymentReceived } from "../utils/notify.js";
import { generateReceiptPDF } from "../utils/pdf/receipt.pdf.js";
import { syncInvoice, syncInvoicesForStructure, syncTermInvoices } from "../utils/feeInvoices.js";
import { getStudentFeePeriods, resolveActiveFeePeriod } from "../utils/feePeriods.js";
import logger from "../utils/logger.js";

 //fee structure

export const createFeeStructure = async (req, res) => {
  try {
    const { grade, term, year, amount, description } = req.body;
    if (!grade || !term || !year || !amount) {
      return error(res, "grade, term, year, and amount are required", 400);
    }
    const structure = await prisma.feeStructure.upsert({
      where: { schoolId_grade_term_year: { schoolId: req.user.schoolId, grade, term: String(term), year: Number(year) } },
      update: { amount: Number(amount), description },
      create: { schoolId: req.user.schoolId, grade, term: String(term), year: Number(year), amount: Number(amount), description },
    });
    const appliedStudents = await syncInvoicesForStructure(req.user.schoolId, {
      grade,
      term: String(term),
      year: Number(year),
    });
    return success(res, { ...structure, appliedStudents }, "Fee structure saved and applied");
  } catch (err) {
    return error(res, err.message);
  }
};

export const setupTermFees = async (req, res) => {
  try {
    const { term, year, structures } = req.body;
    const termText = String(term).trim();
    const yearNum = Number(year);
    const seenGrades = new Set();
    for (const entry of structures) {
      if (seenGrades.has(entry.grade)) {
        return error(res, `Grade "${entry.grade}" appears more than once in this setup.`, 400);
      }
      seenGrades.add(entry.grade);
    }

    const saved = [];
    let appliedStudents = 0;
    for (const entry of structures) {
      const structure = await prisma.feeStructure.upsert({
        where: { schoolId_grade_term_year: { schoolId: req.user.schoolId, grade: entry.grade, term: termText, year: yearNum } },
        update: { amount: Number(entry.amount), description: entry.description },
        create: {
          schoolId: req.user.schoolId,
          grade: entry.grade,
          term: termText,
          year: yearNum,
          amount: Number(entry.amount),
          description: entry.description,
        },
      });
      const applied = await syncInvoicesForStructure(req.user.schoolId, {
        grade: entry.grade,
        term: termText,
        year: yearNum,
      });
      saved.push({ ...structure, appliedStudents: applied });
      appliedStudents += applied;
    }

    return success(res, {
      term: termText,
      year: yearNum,
      gradesConfigured: saved.length,
      appliedStudents,
      structures: saved,
    }, "Term fee setup saved and applied");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getFeeStructures = async (req, res) => {
  try {
    const structures = await prisma.feeStructure.findMany({
      where: { schoolId: req.user.schoolId },
      orderBy: [{ year: "desc" }, { grade: "asc" }, { term: "asc" }],
    });
    return success(res, structures, "Fee structures fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const deleteFeeStructure = async (req, res) => {
  try {
    const existing = await prisma.feeStructure.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) {
      return error(res, "Record not found", 404);
    }
    const issuedInvoices = await prisma.feeInvoice.count({ where: { feeStructureId: existing.id } });
    if (issuedInvoices > 0) {
      return error(res, `Cannot delete this fee structure because ${issuedInvoices} invoice${issuedInvoices === 1 ? "" : "s"} have already been issued. Update the structure amount instead.`, 409);
    }
    await prisma.feeStructure.delete({ where: { id: existing.id } });
    return success(res, null, "Fee structure deleted");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Record not found", 404);
    return error(res, err.message);
  }
};

// ── FEE PAYMENTS ──────────────────────────────────────────────────────────

// Admin records a manual payment (cash/bank)
export const recordPayment = async (req, res) => {
  try {
    const { studentId, amount, method, mpesaRef, notes, term, year } = req.body;
    if (!studentId || !amount || !term || !year) {
      return error(res, "studentId, amount, term, and year are required", 400);
    }
    const student = await prisma.student.findUnique({ where: { id: Number(studentId) } });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }
    if (mpesaRef) {
      const duplicate = await prisma.feePayment.findFirst({
        where: { mpesaRef, student: { schoolId: req.user.schoolId } },
        select: { id: true },
      });
      if (duplicate) return error(res, "A payment with this reference already exists", 400);
    }
    const payment = await prisma.feePayment.create({
      data: {
        studentId: Number(studentId),
        amount: Number(amount),
        method: method ?? "CASH",
        mpesaRef,
        notes,
        term,
        year: Number(year),
        status: "COMPLETED",
        recordedById: req.user.id,
      },
      include: { student: true },
    });
    await syncInvoice(Number(studentId), term, Number(year));
    notifyPaymentReceived(payment).catch(() => {});
    return success(res, payment, "Payment recorded");
  } catch (err) {
    return error(res, err.message);
  }
};

export const generateInvoices = async (req, res) => {
  try {
    const { term, year } = req.body;
    if (!term || !year) return error(res, "term and year required", 400);

    const created = await syncTermInvoices(req.user.schoolId, String(term), Number(year));
    return success(res, { created }, "Invoices synced");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getInvoices = async (req, res) => {
  try {
    const { term, year, status } = req.query;
    const schoolId = req.user.schoolId;
    const where = { student: { schoolId } };
    if (term)   where.term   = term;
    if (year)   where.year   = Number(year);
    if (status) where.status = status;

    const invoices = await prisma.feeInvoice.findMany({
      where,
      include: { student: { include: { class: true } } },
      orderBy: { updatedAt: "desc" },
    });
    return success(res, invoices, "Invoices fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getDefaulters = async (req, res) => {
  try {
    const { term, year, grade } = req.query;
    if (!term || !year) return error(res, "term and year required", 400);

    const invoices = await prisma.feeInvoice.findMany({
      where: {
        term,
        year:   Number(year),
        status: { in: ["UNPAID", "PARTIAL"] },
        student: {
          schoolId: req.user.schoolId,
          ...(grade ? { class: { grade } } : {}),
        },
      },
      include: { student: { include: { class: true, parent: true } } },
      orderBy: { amountDue: "desc" },
    });
    return success(res, invoices, "Defaulters fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const exportReceipt = async (req, res) => {
  try {
    const payment = await prisma.feePayment.findUnique({
      where: { id: Number(req.params.paymentId) },
      include: { student: true },
    });
    if (!payment || payment.student?.schoolId !== req.user.schoolId) {
      return error(res, "Payment not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({
        where: { userId: Number(req.user.id) },
        include: { students: { where: { id: payment.studentId, schoolId: req.user.schoolId } } },
      });
      if (!parent || parent.students.length === 0) return error(res, "Payment not found", 404);
    }
    if (req.user.role === "STUDENT") {
      const student = await prisma.student.findUnique({ where: { userId: Number(req.user.id) } });
      if (
        !student ||
        student.id !== payment.studentId ||
        student.schoolId !== req.user.schoolId ||
        payment.student.userId !== Number(req.user.id)
      ) {
        return error(res, "Payment not found", 404);
      }
    }

    const school = await prisma.schoolSettings.findFirst({ where: { schoolId: req.user.schoolId } });
    const pdf = await generateReceiptPDF(payment, payment.student, school);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=receipt-${payment.id}.pdf`);
    return res.send(pdf);
  } catch (err) {
    return error(res, err.message);
  }
};

export const paybillCallback = async (req, res) => {
  try {
    const body = req.body;
    const transId = body.TransID ?? body.transId;
    const amount = parseFloat(body.TransAmount ?? body.amount ?? 0);
    const phone = body.MSISDN ?? body.phone;
    const billRef = body.BillRefNumber ?? body.billRefNumber;
    if (!transId) return res.json({ ResultCode: 0, ResultDesc: "Accepted" });

    const existingTx = await prisma.mpesaTransaction.findUnique({ where: { transId } });
    if (existingTx?.matchedPaymentId) {
      return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    await prisma.mpesaTransaction.upsert({
      where: { transId },
      update: { amount, phone, billRefNumber: billRef, rawPayload: body },
      create: { transId, amount, phone, billRefNumber: billRef, rawPayload: body },
    });

    if (billRef && amount > 0) {
      const rawRef = String(billRef).trim();
      const qualified = rawRef.match(/^(\d+):(.+)$/);
      let matchingStudents = [];
      if (qualified) {
        const student = await prisma.student.findFirst({
          where: { schoolId: Number(qualified[1]), admissionNo: qualified[2].trim() },
          select: { id: true, schoolId: true, fullName: true, admissionNo: true },
        });
        matchingStudents = student ? [student] : [];
      } else if (rawRef) {
        matchingStudents = await prisma.student.findMany({
          where: { admissionNo: rawRef },
          select: { id: true, schoolId: true, fullName: true, admissionNo: true },
        });
      }
      const student = matchingStudents.length === 1 ? matchingStudents[0] : null;

      if (matchingStudents.length > 1) {
        logger.warn({
          msg: "M-Pesa Paybill reference is ambiguous; transaction left unmatched",
          transId,
        });
      }

      if (student) {
        const now = new Date();
        const fallbackTerm = String(Math.ceil((now.getMonth() + 1) / 4) || 1);
        const studentPeriods = await getStudentFeePeriods(student.id);
        const period = resolveActiveFeePeriod(studentPeriods, {
          term: fallbackTerm,
          year: now.getFullYear(),
        });
        const existingPayment = await prisma.feePayment.findFirst({
          where: { mpesaRef: transId },
          select: { id: true },
        });
        if (!existingPayment) {
          const payment = await prisma.feePayment.create({
            data: {
              studentId: student.id,
              amount,
              method: "MPESA",
              mpesaRef: transId,
              mpesaPhone: phone,
              term: period.term,
              year: period.year,
              status: "COMPLETED",
            },
          });
          await prisma.mpesaTransaction.update({
            where: { transId },
            data: { matchedPaymentId: payment.id },
          });
          await syncInvoice(student.id, period.term, period.year);
          notifyPaymentReceived(payment).catch(() => {});
        }
      }
    }

    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    logger.error({ msg: "Paybill callback failed", error: err.message });
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
};

// Get all payments (admin view)
export const getPayments = async (req, res) => {
  try {
    const { term, year, studentId, grade } = req.query;
    const schoolId = req.user.schoolId;
    const where = { student: { schoolId } };
    if (term)      where.term      = term;
    if (year)      where.year      = Number(year);
    if (studentId) where.studentId = Number(studentId);
    if (grade)     where.student   = { ...where.student, class: { grade } };

    const payments = await prisma.feePayment.findMany({
      where,
      include: {
        student: { include: { class: true } },
        recordedBy: { select: SAFE_USER_SELECT },
      },
      orderBy: { createdAt: "desc" },
    });
    return success(res, payments, "Payments fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

// Get fee statement for a single student
export const getStudentFeeStatement = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { term, year } = req.query;

    const student = await prisma.student.findUnique({
      where: { id: Number(studentId) },
      include: { class: true },
    });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }
    if (req.user.role === "STUDENT") {
      const ownStudent = await prisma.student.findUnique({ where: { userId: Number(req.user.id) } });
      if (!ownStudent || ownStudent.id !== student.id) return error(res, "Student not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || student.parentId !== parent.id) return error(res, "Student not found", 404);
    }

    const availablePeriods = await getStudentFeePeriods(student.id);
    let selectedTerm = term ? String(term) : null;
    let selectedYear = year ? Number(year) : null;
    if (!term && !year) {
      const active = resolveActiveFeePeriod(availablePeriods, null);
      selectedTerm = active?.term ?? null;
      selectedYear = active?.year ?? null;
    }

    const payments = await prisma.feePayment.findMany({
      where: {
        studentId: Number(studentId),
        ...(selectedTerm ? { term: selectedTerm } : {}),
        ...(selectedYear ? { year: selectedYear } : {}),
      },
      orderBy: { paymentDate: "desc" },
    });

    const invoices = await prisma.feeInvoice.findMany({
      where: {
        studentId: student.id,
        ...(selectedTerm ? { term: selectedTerm } : {}),
        ...(selectedYear ? { year: selectedYear } : {}),
      },
      include: { feeStructure: true },
      orderBy: [{ year: "desc" }, { term: "asc" }],
    });
    const totalFees = invoices.reduce((sum, inv) => sum + Number(inv.amountDue), 0);
    const feeStructure = selectedTerm && selectedYear ? (invoices[0]?.feeStructure ?? null) : null;
    const totalPaid = payments
      .filter(p => p.status === "COMPLETED")
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const balance = totalFees - totalPaid;

    return success(res, {
      student,
      period: selectedTerm && selectedYear
        ? { term: selectedTerm, year: selectedYear }
        : null,
      availablePeriods,
      feeStructure,
      invoices,
      payments,
      summary: { totalFees, totalPaid, balance },
    }, "Fee statement fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

// Get all students with balances (admin overview)
export const getFeeOverview = async (req, res) => {
  try {
    const { term, year, grade } = req.query;
    if (!term || !year) return error(res, "term and year are required", 400);

    const studentWhere = { schoolId: req.user.schoolId };
    if (grade) studentWhere.class = { grade };

    const invoices = await prisma.feeInvoice.findMany({
      where: {
        term: String(term),
        year: Number(year),
        student: studentWhere,
      },
      include: { student: { include: { class: true } } },
    });

    const results = invoices.map((invoice) => {
      const totalFees = Number(invoice.amountDue);
      const totalPaid = Number(invoice.amountPaid);
      return {
        invoiceId: invoice.id,
        student: invoice.student,
        totalFees,
        totalPaid,
        balance: totalFees - totalPaid,
        status: invoice.status,
      };
    }).sort((a, b) => (
      String(a.student?.class?.grade ?? '').localeCompare(String(b.student?.class?.grade ?? ''), undefined, { numeric: true })
      || String(a.student?.fullName ?? '').localeCompare(String(b.student?.fullName ?? ''))
    ));

    return success(res, results, "Fee overview fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

// ── M-PESA STK PUSH ───────────────────────────────────────────────────────

export const initiateMpesaPayment = async (req, res) => {
  try {
    const { studentId, amount, phone, term, year } = req.body;
    if (!studentId || !amount || !phone || !term || !year) {
      return error(res, "studentId, amount, phone, term, and year are required", 400);
    }

    const student = await prisma.student.findUnique({
      where: { id: Number(studentId) },
      include: { class: true },
    });
    if (!student || student.schoolId !== req.user.schoolId) {
      return error(res, "Student not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || student.parentId !== parent.id) {
        return error(res, "Student not found", 404);
      }
    }

    // Create a PENDING payment record first
    const payment = await prisma.feePayment.create({
      data: {
        studentId: Number(studentId),
        amount: Number(amount),
        method: "MPESA",
        mpesaPhone: phone,
        term,
        year: Number(year),
        status: "PENDING",
      },
    });

    // Initiate STK Push
    let stkResponse;
    try {
      stkResponse = await initiateSTKPush({
        phone,
        amount: Number(amount),
        accountRef: `${student.admissionNo}`,
        description: `Fees: ${student.fullName} | ${student.admissionNo} | Term ${term} ${year}`,
      });
    } catch (stkErr) {
      // Mark the pending payment as failed so it doesn't sit as a ghost record
      await prisma.feePayment.update({
        where: { id: payment.id },
        data: { status: "FAILED", notes: "STK Push could not be initiated" },
      });

      // Distinguish between config errors and network/Safaricom errors
      const isNetworkError = stkErr.code === "ENOTFOUND" || stkErr.code === "ECONNREFUSED" || stkErr.code === "ETIMEDOUT";
      const isMissingCreds = !process.env.MPESA_CONSUMER_KEY || process.env.MPESA_CONSUMER_KEY.includes("your_");

      if (isMissingCreds) {
        return error(res, "M-Pesa is not configured. Add your Daraja API credentials to enable mobile payments.", 503);
      }
      if (isNetworkError) {
        return error(res, "M-Pesa service is currently unreachable. Please try again shortly.", 503);
      }

      // Safaricom API error (e.g. wrong credentials, invalid shortcode)
      const safaricomMsg = stkErr.response?.data?.errorMessage ?? stkErr.response?.data?.ResultDesc ?? stkErr.message;
      return error(res, `M-Pesa error: ${safaricomMsg}`, 502);
    }

    // Store the CheckoutRequestID so we can match the callback
    await prisma.feePayment.update({
      where: { id: payment.id },
      data: { mpesaRef: stkResponse.CheckoutRequestID },
    });

    return success(res, {
      paymentId: payment.id,
      checkoutRequestId: stkResponse.CheckoutRequestID,
      message: "Payment prompt sent to phone. Enter your M-Pesa PIN to complete.",
    }, "STK Push initiated");
  } catch (err) {
    return error(res, err.message, 500);
  }
};

// Poll payment status by checkoutRequestId
export const getPaymentStatus = async (req, res) => {
  try {
    const { checkoutRequestId } = req.params;
    const payment = await prisma.feePayment.findFirst({
      where: { mpesaRef: checkoutRequestId, student: { schoolId: req.user.schoolId } },
      include: { student: true },
    });
    if (!payment || payment.student?.schoolId !== req.user.schoolId) {
      return error(res, "Payment not found", 404);
    }
    if (req.user.role === "PARENT") {
      const parent = await prisma.parent.findUnique({ where: { userId: Number(req.user.id) } });
      if (!parent || payment.student.parentId !== parent.id) {
        return error(res, "Payment not found", 404);
      }
    }
    if (req.user.role === "STUDENT" && payment.student.userId !== Number(req.user.id)) {
      return error(res, "Payment not found", 404);
    }
    return success(res, {
      status: payment.status,
      notes: payment.notes,
      amount: payment.amount,
      mpesaRef: payment.mpesaRef,
    }, "Payment status fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

// ── M-Pesa CALLBACK ───────────────────────────────────────────────────────
// Safaricom calls this URL after the parent completes or cancels payment

export const mpesaCallback = async (req, res) => {
  try {
    const { Body } = req.body;
    const stk = Body?.stkCallback;

    if (!stk) return res.json({ ResultCode: 0, ResultDesc: "Accepted" });

    const checkoutRequestId = stk.CheckoutRequestID;
    const resultCode        = stk.ResultCode;

    // Find the pending payment by CheckoutRequestID
    const payment = await prisma.feePayment.findFirst({
      where: { mpesaRef: checkoutRequestId },
      include: { student: true },
    });

    if (!payment) {
      const subscriptionPayment = await prisma.subscriptionPayment.findUnique({
        where: { checkoutRequestId },
      });
      if (!subscriptionPayment) return res.json({ ResultCode: 0, ResultDesc: "Accepted" });

      if (resultCode === 0) {
        const items = stk.CallbackMetadata?.Item ?? [];
        const receipt = items.find(i => i.Name === "MpesaReceiptNumber")?.Value ?? checkoutRequestId;
        const callbackAmount = Number(items.find(i => i.Name === "Amount")?.Value ?? 0);
        await completeSubscriptionPayment(subscriptionPayment.id, {
          receipt,
          amount: callbackAmount > 0 ? callbackAmount : null,
        });
      } else {
        const reason = resultCode === 1032
          ? "Payment cancelled by user"
          : resultCode === 1037
          ? "Payment timed out"
          : `Payment failed (code ${resultCode})`;
        await failSubscriptionPayment(subscriptionPayment.id, reason);
      }
      return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    if (resultCode === 0) {
      // Payment successful — extract M-Pesa receipt number
      const items = stk.CallbackMetadata?.Item ?? [];
      const receipt = items.find(i => i.Name === "MpesaReceiptNumber")?.Value ?? checkoutRequestId;
      const callbackAmount = Number(items.find(i => i.Name === "Amount")?.Value ?? 0);
      if (callbackAmount > 0 && callbackAmount !== Number(payment.amount)) {
        await prisma.feePayment.update({
          where: { id: payment.id },
          data: { status: "FAILED", notes: "Callback amount does not match the initiated payment" },
        });
        return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
      }
      if (payment.status === "COMPLETED") {
        return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
      }

      const updated = await prisma.feePayment.update({
        where: { id: payment.id },
        data: { status: "COMPLETED", mpesaRef: receipt },
        include: { student: true },
      });
      await syncInvoice(updated.studentId, updated.term, updated.year);
      notifyPaymentReceived(updated).catch(() => {});
    } else {
      // Payment failed or cancelled (1032 = user cancelled, 1037 = timeout)
      const reason = resultCode === 1032
        ? "Payment cancelled by user"
        : resultCode === 1037
        ? "Payment timed out"
        : `Payment failed (code ${resultCode})`;

      await prisma.feePayment.update({
        where: { id: payment.id },
        data: { status: "FAILED", notes: reason },
      });
    }

    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    console.error("M-Pesa callback error:", err.message);
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" }); // always 200 to Safaricom
  }
};
