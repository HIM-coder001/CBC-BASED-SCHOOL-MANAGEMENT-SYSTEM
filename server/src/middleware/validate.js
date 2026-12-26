import { z } from "zod";
import { KJSEA_LEVEL_CODES } from "../utils/kjsea.js";

const assessmentScoreSchema = z.enum(KJSEA_LEVEL_CODES, {
  errorMap: () => ({ message: "Score must be a KJSEA performance level (EE1–BE2)" }),
});

/**
 * Express middleware factory.
 * Usage: router.post("/", validate(schemas.createStudent), controller)
 *
 * On failure returns 400 with field-specific validation errors.
 * On success, the parsed (coerced + stripped) body replaces req.body.
 */
export const sendValidationError = (res, errors) => {
  const shownErrors = errors.slice(0, 20);
  const message = shownErrors
    .map(({ field, message: issueMessage }) => `${field}: ${issueMessage}`)
    .join("; ");
  const remaining = errors.length - shownErrors.length;
  return res.status(400).json({
    success: false,
    message: remaining ? `${message}; and ${remaining} more validation error(s)` : message,
    errors: shownErrors,
  });
};

export const validateRequest = ({ body, params, query } = {}) => (req, res, next) => {
  const parsed = {};
  const errors = [];

  for (const [source, schema] of Object.entries({ body, params, query })) {
    if (!schema) continue;
    const result = schema.safeParse(req[source]);
    if (result.success) {
      parsed[source] = result.data;
      continue;
    }

    for (const issue of result.error.issues) {
      const field = [source, ...issue.path].join(".");
      errors.push({ field, message: issue.message });
    }
  }

  if (errors.length) {
    return sendValidationError(res, errors);
  }

  if (parsed.body) req.body = parsed.body;
  req.validated = { ...(req.validated ?? {}), ...parsed };
  next();
};

export const validate = (schema) => validateRequest({ body: schema });
export const validateParams = (schema) => validateRequest({ params: schema });
export const validateQuery = (schema) => validateRequest({ query: schema });

// ── Reusable field definitions ────────────────────────────────────────────

const email    = z.string().email("Invalid email format").toLowerCase().trim();
const password = z.string().min(10, "Password must be at least 10 characters");
const phone    = z.string().min(7, "Invalid phone number").trim();
const role     = z.enum(["PLATFORM_ADMIN", "ADMIN", "TEACHER", "STUDENT", "PARENT"], {
  errorMap: () => ({ message: "Role must be ADMIN, TEACHER, STUDENT, PARENT, or PLATFORM_ADMIN" }),
});
const positiveInt = z.coerce.number().int().positive();
const optPositiveInt = z.preprocess(
  (value) => value === "" || value == null ? undefined : value,
  z.coerce.number().int().positive().optional(),
);
const yearNumber = z.coerce.number().int().min(2000).max(2100);
const optionalYear = z.preprocess(
  (value) => value === "" || value == null ? undefined : value,
  yearNumber.optional(),
);
const nonEmptyUpdate = (schema) => schema.refine(
  (value) => Object.keys(value).length > 0,
  { message: "Provide at least one field to update" },
);
const idParams = (name = "id") => z.object({ [name]: positiveInt });
const optionalText = (max = 2000) => z.string().trim().max(max).optional();
const studentDob = z.coerce.date({ errorMap: () => ({ message: "Invalid date of birth" }) })
  .refine((date) => {
    const age = (Date.now() - date.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
    return age >= 3 && age <= 25;
  }, "Student age must be between 3 and 25 years");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "Date must be a real calendar date in YYYY-MM-DD format");

// ── Auth ──────────────────────────────────────────────────────────────────

export const schemas = {

  login: z.object({
    email,
    password: z.string().min(1, "Password is required"),
  }),

  registerSchool: z.object({
    schoolName: z.string().min(2, "School name is required").trim(),
    subdomain: z.string()
      .min(2, "School subdomain is required")
      .max(63)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Subdomain must contain lowercase letters, numbers, or hyphens")
      .transform((value) => value.toLowerCase()),
    county: z.string().min(2, "County is required").trim(),
    schoolPhone: phone.optional(),
    schoolEmail: email.optional(),
    fullName: z.string().min(2, "Full name is required").trim(),
    email,
    password,
    planCode: z.enum(["MSINGI", "SHULE", "TAASISI"]).optional(),
  }).refine((value) => value.schoolEmail !== value.email, {
    message: "School email and administrator email must be different",
  }),

  forgotPassword: z.object({ email }),

  resetPassword: z.object({
    email,
    code:     z.string().trim().regex(/^\d{6}$/, "Reset code must be 6 digits"),
    password,
  }),

  adminResetPassword: z.object({
    userId:   positiveInt,
    password,
  }),

  // ── Users ───────────────────────────────────────────────────────────────

  createUser: z.object({
    fullName: z.string().min(2, "Full name must be at least 2 characters").trim(),
    email,
    password,
    role,
    schoolId: optPositiveInt,
  }),

  updateUser: z.object({
    fullName: z.string().min(2).trim().optional(),
    email:    email.optional(),
    password: password.optional(),
    role:     role.optional(),
  }).refine((d) => Object.keys(d).length > 0, { message: "No fields to update" }),

  // ── Students ─────────────────────────────────────────────────────────────

  createStudent: z.object({
    admissionNo: z.string().min(1, "Admission number is required").max(100).trim(),
    fullName:    z.string().min(2, "Full name is required").max(191).trim(),
    gender:      z.enum(["MALE", "FEMALE", "OTHER"], {
                   errorMap: () => ({ message: "Gender must be MALE, FEMALE, or OTHER" }),
                 }),
    dob:         studentDob,
    classId:     optPositiveInt,
    parentId:    optPositiveInt,
    userId:      optPositiveInt,
    nemisUpi:    z.string().trim().optional(),
  }),

  updateStudent: nonEmptyUpdate(z.object({
    admissionNo: z.string().min(1).max(100).trim().optional(),
    fullName:    z.string().min(2).max(191).trim().optional(),
    gender:      z.enum(["MALE", "FEMALE", "OTHER"]).optional(),
    dob:         studentDob.optional(),
    classId:     z.coerce.number().int().positive().nullable().optional(),
    parentId:    z.coerce.number().int().positive().nullable().optional(),
    nemisUpi:    z.string().trim().optional(),
  })),
  bulkDeleteStudents: z.object({
    ids: z.array(z.number().int().min(1).max(Number.MAX_SAFE_INTEGER)).min(1).max(500),
  }),

  // ── Teachers ─────────────────────────────────────────────────────────────

  createTeacher: z.object({
    tscNo:   z.string().min(1, "TSC number is required").trim(),
    fullName:z.string().min(2, "Full name is required").trim(),
    email,
    phone,
    subject: z.string().min(1, "Subject is required").trim(),
    userId:  positiveInt,
    classId: optPositiveInt,
    nemisUpi:z.string().trim().optional(),
  }),

  updateTeacher: nonEmptyUpdate(z.object({
    tscNo:   z.string().min(1).trim().optional(),
    fullName:z.string().min(2).trim().optional(),
    email:   email.optional(),
    phone:   phone.optional(),
    subject: z.string().min(1).trim().optional(),
    classId: z.coerce.number().int().positive().nullable().optional(),
    nemisUpi:z.string().trim().optional(),
  })),

  // ── Classes ───────────────────────────────────────────────────────────────

  createClass: z.object({
    name:    z.string().min(1, "Class name is required").trim(),
    grade:   z.string().min(1, "Grade is required").trim(),
    stream:  z.string().trim().optional(),
    pathway: z.string().trim().max(50).optional().nullable(),
  }),

  updateClass: nonEmptyUpdate(z.object({
    name:    z.string().min(1).trim().optional(),
    grade:   z.string().min(1).trim().optional(),
    stream:  z.string().trim().optional(),
    pathway: z.string().trim().max(50).optional().nullable(),
  })),

  // ── Learning areas ────────────────────────────────────────────────────────

  createLearningArea: z.object({
    name:  z.string().trim().min(2, "Learning area name is required").max(191),
    grade: z.string().trim().min(1, "Grade is required").max(50),
    pathway: z.string().trim().max(50).optional().nullable(),
    strands: z.array(z.object({
      name: z.string().trim().min(1, "Strand name is required").max(191),
      subStrands: z.array(z.string().trim().min(1, "Sub-strand name is required").max(191)).max(100).optional(),
    })).max(100).optional(),
  }),

  updateLearningArea: nonEmptyUpdate(z.object({
    name:  z.string().trim().min(2, "Learning area name is required").max(191).optional(),
    grade: z.string().trim().min(1, "Grade is required").max(50).optional(),
    pathway: z.string().trim().max(50).optional().nullable(),
  })),

  createStrand: z.object({
    name: z.string().trim().min(1, "Strand name is required").max(191),
    subStrands: z.array(z.string().trim().min(1, "Sub-strand name is required").max(191)).max(100).optional(),
  }),

  createSubStrand: z.object({
    name: z.string().trim().min(1, "Sub-strand name is required").max(191),
  }),

  // ── Parents ───────────────────────────────────────────────────────────────

  createParent: z.object({
    fullName:   z.string().min(2, "Full name is required").trim(),
    email,
    phone,
    occupation: z.string().trim().optional(),
    userId:     positiveInt,
  }),

  updateParent: nonEmptyUpdate(z.object({
    fullName:   z.string().min(2).trim().optional(),
    email:      email.optional(),
    phone:      phone.optional(),
    occupation: z.string().trim().optional(),
  })),

  linkParentStudents: z.object({
    studentIds: z.array(z.coerce.number().int().positive()).max(500),
  }),

  // ── Attendance ────────────────────────────────────────────────────────────

  createAttendance: z.object({
    studentId: positiveInt,
    date:      z.coerce.date({ errorMap: () => ({ message: "Invalid date" }) }),
    status:    z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"], {
                 errorMap: () => ({ message: "Status must be PRESENT, ABSENT, LATE, or EXCUSED" }),
               }),
    term:      z.string().min(1, "Term is required").trim(),
    year:      z.coerce.number().int().min(2000).max(2100),
    remarks:   z.string().trim().optional(),
  }),

  bulkAttendance: z.object({
    classId: positiveInt,
    date:    dateOnly,
    term:    z.string().trim().min(1, "Term is required"),
    year:    yearNumber,
    records: z.array(z.object({
      studentId: positiveInt,
      status: z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"], {
        errorMap: () => ({ message: "Status must be PRESENT, ABSENT, LATE, or EXCUSED" }),
      }),
      remarks: z.string().trim().optional(),
    })).min(1, "At least one learner is required").max(1000),
  }),

  updateAttendance: nonEmptyUpdate(z.object({
    status:  z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]).optional(),
    remarks: z.string().trim().optional(),
  })),

  // ── Assignments ───────────────────────────────────────────────────────────

  createAssignment: z.object({
    title:       z.string().min(1, "Title is required").trim(),
    description: z.string().min(1, "Description is required"),
    dueDate:     z.coerce.date({ errorMap: () => ({ message: "Invalid due date" }) })
                   .refine((d) => d > new Date(), "Due date must be in the future"),
    term:        z.string().min(1, "Term is required").trim(),
    teacherId:   optPositiveInt,
    classId:     positiveInt,
  }),

  // ── Assessments ───────────────────────────────────────────────────────────

  createAssessment: z.object({
    studentId:      positiveInt,
    learningAreaId: positiveInt,
    score:          assessmentScoreSchema,
    term:           z.string().min(1, "Term is required").trim(),
    year:           yearNumber,
    assessmentType: z.enum(["FORMATIVE", "SUMMATIVE", "PRACTICAL", "PROJECT"]).optional(),
  }),

  bulkCreateAssessments: z.object({
    learningAreaId: positiveInt,
    term:           z.string().min(1, "Term is required").trim(),
    year:           yearNumber,
    assessmentType: z.enum(["FORMATIVE", "SUMMATIVE", "PRACTICAL", "PROJECT"]).optional(),
    entries: z.array(z.object({
      studentId: positiveInt,
      score:     assessmentScoreSchema,
    })).min(1, "At least one entry is required"),
  }),

  saveAssessmentMatrix: z.object({
    term:           z.string().min(1, "Term is required").trim(),
    year:           yearNumber,
    assessmentType: z.enum(["FORMATIVE", "SUMMATIVE", "PRACTICAL", "PROJECT"]).optional(),
    entries: z.array(z.object({
      studentId:      positiveInt,
      learningAreaId: positiveInt,
      score:          assessmentScoreSchema,
    })).min(1, "At least one entry is required").max(12000, "Too many assessment entries in one save"),
  }),

  assessmentMarkbookQuery: z.object({
    classId: positiveInt,
    term:    z.string().min(1, "Term is required").trim().max(50),
    year:    yearNumber,
  }),

  // ── Fees ──────────────────────────────────────────────────────────────────

  createFeeStructure: z.object({
    grade:       z.string().min(1, "Grade is required").trim(),
    term:        z.string().min(1, "Term is required").trim(),
    year:        z.coerce.number().int().min(2000).max(2100),
    amount:      z.coerce.number().positive("Amount must be positive"),
    description: z.string().trim().optional(),
  }),

  setupTermFees: z.object({
    term: z.string().trim().min(1, "Term is required").max(50),
    year: yearNumber,
    structures: z.array(z.object({
      grade:       z.string().trim().min(1, "Grade is required").max(100),
      amount:      z.coerce.number().positive("Amount must be positive"),
      description: z.string().trim().max(500).optional(),
    })).min(1, "Add at least one grade amount").max(100),
  }),

  recordPayment: z.object({
    studentId: positiveInt,
    amount:    z.coerce.number().positive("Amount must be positive"),
    method:    z.enum(["MPESA", "CASH", "BANK"]).optional(),
    mpesaRef:  z.string().trim().optional(),
    notes:     z.string().trim().optional(),
    term:      z.string().min(1, "Term is required").trim(),
    year:      z.coerce.number().int().min(2000).max(2100),
  }),

  initiateMpesaPayment: z.object({
    studentId: positiveInt,
    amount:    z.coerce.number().positive("Amount must be positive"),
    phone:     z.string().regex(/^(?:\+?254|0)[17]\d{8}$/, "Invalid Kenyan phone number"),
    term:      z.string().min(1, "Term is required").trim(),
    year:      z.coerce.number().int().min(2000).max(2100),
  }),

  // ── Competencies ──────────────────────────────────────────────────────────

  createCompetency: z.object({
    code:          z.string().min(1, "Code is required").trim(),
    name:          z.string().min(1, "Name is required").trim(),
    description:   z.string().min(1, "Description is required"),
    grade:         z.string().min(1, "Grade is required").trim(),
    learningAreaId:positiveInt,
    studentId:     positiveInt,
    level:         z.enum(["DEVELOPING", "PROFICIENT", "ADVANCED", "MASTERED"], {
                     errorMap: () => ({ message: "Level must be DEVELOPING, PROFICIENT, ADVANCED, or MASTERED" }),
                   }),
    evidence:      z.string().trim().optional(),
  }),

  // ── Learner Profiles ──────────────────────────────────────────────────────

  createLearnerProfile: z.object({
    studentId: positiveInt,
    term:      z.string().min(1, "Term is required").trim(),
    year:      z.string().regex(/^\d{4}$/, "Year must be a four-digit year").trim(),
    category:  z.enum(
                 ["COMMUNICATION","CRITICAL_THINKING","CREATIVITY","CITIZENSHIP","DIGITAL_LITERACY","SELF_MANAGEMENT"],
                 { errorMap: () => ({ message: "Invalid profile category" }) }
               ),
    level:     z.enum(["BEGINNING","DEVELOPING","PROFICIENT","ADVANCED","MASTERED"], {
                 errorMap: () => ({ message: "Invalid profile level" }),
               }),
    comments:  z.string().trim().optional(),
  }),

  // ── Report Cards ──────────────────────────────────────────────────────────

  generateReportCard: z.object({
    studentId:        positiveInt,
    term:             z.string().min(1, "Term is required").trim(),
    year:             z.preprocess(
                        (value) => typeof value === "number" ? String(value) : value,
                        z.string().trim().regex(/^\d{4}$/, "Year must be a four-digit year")
                      ),
    teacherRemark:    z.string().trim().optional(),
    principalRemark:  z.string().trim().optional(),
    strengths:        z.string().trim().optional(),
    nextSteps:        z.string().trim().optional(),
  }),

  reportCardBulkQuery: z.object({
    classId: positiveInt,
    term:    z.string().min(1, "Term is required").trim(),
    year:    z.preprocess(
               (value) => typeof value === "number" ? String(value) : value,
               z.string().trim().regex(/^\d{4}$/, "Year must be a four-digit year")
             ),
  }),

  bulkGenerateReportCards: z.object({
    classId:            positiveInt,
    term:               z.string().min(1, "Term is required").trim(),
    year:               z.preprocess(
                          (value) => typeof value === "number" ? String(value) : value,
                          z.string().trim().regex(/^\d{4}$/, "Year must be a four-digit year")
                        ),
    studentIds:         z.array(positiveInt).min(1, "Select at least one learner").max(1000).optional(),
    regenerateExisting: z.boolean().optional(),
  }),

  // ── Messages ──────────────────────────────────────────────────────────────

  sendParentMessage: z.object({
    teacherId: positiveInt,
    subject:   z.string().min(1, "Subject is required").trim(),
    content:   z.string().min(1, "Content is required"),
  }),

  createAcademicYear: z.object({
    year: yearNumber,
    isCurrent: z.boolean().optional(),
  }),

  createTerm: z.object({
    name: z.string().trim().min(1).max(100),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    academicYearId: positiveInt,
    isLocked: z.boolean().optional(),
  }).refine((value) => value.endDate >= value.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  }),

  updateAssessment: nonEmptyUpdate(z.object({
    score: assessmentScoreSchema.optional(),
    assessmentType: z.enum(["FORMATIVE", "SUMMATIVE", "PRACTICAL", "PROJECT"]).optional(),
  })),

  updateAssignment: nonEmptyUpdate(z.object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().min(1).max(20000).optional(),
    dueDate: z.coerce.date().refine((date) => date > new Date(), "Due date must be in the future").optional(),
    term: z.string().trim().min(1).max(50).optional(),
  })),

  submitAssignment: z.object({
    submission: optionalText(20000),
    submissionUrl: z.string().url().max(2048).optional(),
  }),

  gradeAssignment: z.object({
    grade: optionalText(20),
    feedback: optionalText(10000),
  }).refine((value) => value.grade !== undefined || value.feedback !== undefined, {
    message: "Provide a grade or feedback",
  }),

  createDisciplineRecord: z.object({
    studentId: positiveInt,
    incident: z.string().trim().min(1).max(20000),
    action: optionalText(10000),
    severity: z.string().trim().min(1).max(50).optional(),
    date: z.coerce.date().optional(),
  }),

  createSchoolEvent: z.object({
    title: z.string().trim().min(1).max(200),
    description: optionalText(20000),
    startDate: z.coerce.date(),
    endDate: z.coerce.date().optional(),
    location: optionalText(500),
  }).refine((value) => !value.endDate || value.endDate >= value.startDate, {
    message: "End date must be on or after the start date",
    path: ["endDate"],
  }),

  createExamSession: z.object({
    name: z.string().trim().min(1).max(200),
    type: z.enum(["MOCK", "KCSE", "INTERNAL"]).optional(),
    year: yearNumber,
    term: z.union([z.null(), optionalText(50)]).optional(),
    subjects: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
  }),

  recordExamResult: z.object({
    studentId: positiveInt,
    examSubjectId: positiveInt,
    examSessionId: positiveInt,
    score: z.coerce.number().finite().min(0).max(100),
  }),

  createBook: z.object({
    title: z.string().trim().min(1).max(300),
    author: optionalText(200),
    isbn: optionalText(50),
    copies: z.coerce.number().int().min(1).max(100000).optional(),
  }),

  createBookLoan: z.object({
    bookId: positiveInt,
    studentId: positiveInt,
    dueDate: z.coerce.date(),
  }),

  createTransportRoute: z.object({
    name: z.string().trim().min(1).max(200),
    zone: optionalText(200),
    fee: z.coerce.number().finite().min(0).optional(),
    vehicleId: optPositiveInt,
  }),

  createDriver: z.object({
    fullName: z.string().trim().min(2).max(200),
    phone,
    licenseNo: optionalText(100),
  }),

  createVehicle: z.object({
    plateNumber: z.string().trim().min(1).max(30),
    capacity: z.coerce.number().int().positive().max(1000).optional(),
    driverId: optPositiveInt,
  }),

  assignStudentRoute: z.object({
    studentId: positiveInt,
    routeId: positiveInt,
    pickupPoint: optionalText(500),
  }),

  createSkillAssessment: z.object({
    skillName: z.string().trim().min(1).max(200),
    level: z.enum(["BEGINNING", "DEVELOPING", "PROFICIENT", "ADVANCED"]).optional(),
    evidence: optionalText(20000),
    term: z.string().trim().min(1).max(50),
    year: yearNumber,
    studentId: positiveInt,
    competencyId: positiveInt,
  }),

  updateSkillAssessment: nonEmptyUpdate(z.object({
    skillName: z.string().trim().min(1).max(200).optional(),
    level: z.enum(["BEGINNING", "DEVELOPING", "PROFICIENT", "ADVANCED"]).optional(),
    evidence: optionalText(20000),
    term: z.string().trim().min(1).max(50).optional(),
    year: optionalYear,
  })),

  updateSettings: z.object({
    schoolName: z.string().trim().min(1).max(200),
    address: optionalText(1000),
    phone: optionalText(50),
    email: z.union([z.literal(""), z.string().email().trim()]).optional(),
    motto: optionalText(500),
    county: optionalText(100),
    logoUrl: z.union([z.literal(""), z.string().url().max(2048)]).optional(),
    smsEnabled: z.boolean().optional(),
    smsAbsenceAlerts: z.boolean().optional(),
    smsFeeReminders: z.boolean().optional(),
    smsReportCardAlerts: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
  }),

  upsertTpadSubmission: z.object({
    teacherId: optPositiveInt,
    term: z.string().trim().min(1).max(50),
    year: yearNumber,
    data: z.record(z.string(), z.unknown()).optional(),
    overallRating: optionalText(100),
    comments: optionalText(20000),
    status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "REJECTED"]).optional(),
  }),

  reviewTpadSubmission: z.object({
    status: z.enum(["APPROVED", "REJECTED", "SUBMITTED"]),
  }),

  updateNemisUpi: z.object({
    type: z.enum(["student", "teacher"]),
    id: positiveInt,
    nemisUpi: optionalText(100),
  }),

  createTimetableSubject: z.object({
    name: z.string().trim().min(1).max(100),
    code: optionalText(30),
    grade: optionalText(50),
  }),

  createTimetableSlot: z.object({
    dayOfWeek: z.coerce.number().int().min(1).max(5),
    period: z.coerce.number().int().positive(),
    room: optionalText(100),
    classId: positiveInt,
    teacherId: positiveInt,
    subjectId: positiveInt,
  }),

  saveTimetableSettings: z.object({
    termId: positiveInt,
    classGroup: z.string().trim().min(1).max(100).optional(),
    workingDays: z.array(z.coerce.number().int().min(1).max(7)).min(1).max(7).optional(),
    maxPeriodsPerDay: z.coerce.number().int().positive().max(30).optional(),
    periods: z.array(z.object({
      id: positiveInt.nullable().optional(),
      name: z.string().trim().min(1).max(100).optional(),
      startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
      isBreak: z.boolean().optional(),
      orderIndex: z.coerce.number().int().positive().optional(),
    })).min(1).max(30).optional(),
  }),

  saveTimetableRequirements: z.object({
    requirements: z.array(z.object({
      classId: positiveInt,
      subjectId: positiveInt,
      assignedTeacherId: positiveInt.nullable().optional(),
      lessonsPerWeek: z.coerce.number().int().positive(),
      maxLessonsPerDay: z.coerce.number().int().positive().optional(),
      requiresDoublePeriod: z.boolean().optional(),
      preferredRoomType: optionalText(50),
    })).max(1000),
  }),

  saveTeacherSubjects: z.object({
    subjectIds: z.array(positiveInt).max(500),
  }),

  saveTeacherAvailability: z.object({
    availability: z.array(z.object({
      teacherId: positiveInt,
      day: z.coerce.number().int().min(1).max(7),
      periodId: positiveInt,
      status: z.enum(["AVAILABLE", "UNAVAILABLE", "PREFERRED"]),
    })).max(5000),
  }),

  saveTeacherRules: z.object({
    rules: z.array(z.object({
      teacherId: positiveInt,
      maxPeriodsPerDay: z.coerce.number().int().positive().nullable().optional(),
      maxPeriodsPerWeek: z.coerce.number().int().positive().nullable().optional(),
    })).max(500),
  }),

  createRoom: z.object({
    name: z.string().trim().min(1).max(100),
    type: z.string().trim().min(1).max(50).optional(),
    capacity: z.coerce.number().int().positive().max(10000).optional(),
  }),

  createTimetableTemplate: z.object({
    name: z.string().trim().min(1).max(200),
    versionId: positiveInt,
  }),

  applyTimetableTemplate: z.object({
    settingsId: positiveInt,
  }),

  createSubstitution: z.object({
    entryId: positiveInt,
    substituteTeacherId: positiveInt,
    date: dateOnly,
    reason: optionalText(191),
  }),

  createGenerationJob: z.object({
    settingsId: positiveInt,
    sourceVersionId: positiveInt.nullable().optional(),
  }),

  updateTimetableEntry: nonEmptyUpdate(z.object({
    day: z.coerce.number().int().min(1).max(7).optional(),
    periodId: positiveInt.optional(),
    teacherId: positiveInt.optional(),
    roomId: positiveInt.nullable().optional(),
  })),

  compareTimetableVersions: z.object({
    leftId: positiveInt,
    rightId: positiveInt,
  }).refine((value) => value.leftId !== value.rightId, {
    message: "Choose two different timetable versions",
  }),

  createSchool: z.object({
    name: z.string().trim().min(2).max(200),
    subdomain: z.string().trim().min(2).max(63).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    county: optionalText(100),
    phone: optionalText(50),
    email: z.string().email().trim().optional(),
  }),

  generateInvoices: z.object({
    term: z.string().trim().min(1).max(50),
    year: yearNumber,
  }),

  replyMessage: z.object({
    recipientId: positiveInt,
    subject: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(20000),
  }),

  updateCompetency: nonEmptyUpdate(z.object({
    code: z.string().trim().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(20000).optional(),
    grade: z.string().trim().min(1).max(50).optional(),
    learningAreaId: positiveInt.optional(),
    level: z.enum(["DEVELOPING", "PROFICIENT", "ADVANCED", "MASTERED"]).optional(),
    evidence: optionalText(20000),
  })),

  updateLearnerProfile: nonEmptyUpdate(z.object({
    term: z.string().trim().min(1).max(50).optional(),
    year: z.preprocess((value) => value === "" ? undefined : value, z.string().trim().regex(/^\d{4}$/).optional()),
    category: z.enum(["COMMUNICATION", "CRITICAL_THINKING", "CREATIVITY", "CITIZENSHIP", "DIGITAL_LITERACY", "SELF_MANAGEMENT"]).optional(),
    level: z.enum(["BEGINNING", "DEVELOPING", "PROFICIENT", "ADVANCED", "MASTERED"]).optional(),
    comments: optionalText(20000),
  })),

  idParams: idParams(),
  classIdParams: idParams("classId"),
  studentIdParams: idParams("studentId"),
  assignmentIdParams: idParams("assignmentId"),
  studentAssignmentParams: z.object({ assignmentId: positiveInt, studentId: positiveInt }),
  paymentIdParams: idParams("paymentId"),
  reportCardIdParams: idParams("reportCardId"),
  reportCardsQuery: z.object({
    search: z.string().trim().max(200).optional(),
    grade: optionalText(50),
    classId: optPositiveInt,
    term: optionalText(50),
    year: optionalYear,
  }),
  parentIdParams: idParams("parentId"),
  messageIdParams: idParams("id"),
  settingsIdParams: idParams("settingsId"),
  teacherIdParams: idParams("teacherId"),
  versionIdParams: idParams("versionId"),
  entryIdParams: z.object({ versionId: positiveInt, entryId: positiveInt }),
  templateIdParams: idParams("templateId"),
  substitutionIdParams: idParams("substitutionId"),
  competencyIdParams: idParams("competencyId"),
  strandIdParams: idParams("strandId"),
  subStrandIdParams: idParams("subStrandId"),
  checkoutRequestIdParams: z.object({ checkoutRequestId: z.string().trim().min(1).max(200) }),
  jobIdParams: z.object({ jobId: z.string().uuid() }),

  initiateSubscriptionPayment: z.object({
    planCode: z.enum(["MSINGI", "SHULE", "TAASISI"]),
    termId: positiveInt,
    phone: z.string().trim().min(7, "Enter a valid M-Pesa phone number").max(20),
  }),

  recordManualSubscriptionPayment: z.object({
    schoolId: positiveInt,
    planCode: z.enum(["MSINGI", "SHULE", "TAASISI"]),
    termId: positiveInt,
    reference: z.string().trim().min(3, "Payment reference is required").max(100),
    method: z.enum(["MPESA", "BANK", "CASH"]).optional(),
    notes: optionalText(500),
  }),

  studentsQuery: z.object({
    search: z.string().trim().max(200).optional(),
    grade: z.string().trim().max(50).optional(),
    classId: optPositiveInt,
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().optional(),
  }),

  assignmentsQuery: z.object({
    classId: optPositiveInt,
    teacherId: optPositiveInt,
    term: optionalText(50),
  }),

  timetableQuery: z.object({
    classId: optPositiveInt,
    teacherId: optPositiveInt,
  }),

  timetableSettingsQuery: z.object({
    termId: positiveInt,
    classGroup: z.string().trim().min(1).max(100).optional(),
  }),

  timetableVersionsQuery: z.object({
    settingsId: optPositiveInt,
  }),

  timetableVersionQuery: z.object({
    classId: optPositiveInt,
  }),

  timetableExportQuery: z.object({
    classId: optPositiveInt,
  }),

  substitutionsQuery: z.object({
    date: dateOnly.optional(),
  }),

  teacherQuery: z.object({
    search: z.string().trim().max(200).optional(),
    classId: z.preprocess(
      (value) => value === "" || value == null ? undefined : value,
      z.union([z.literal("unassigned"), z.coerce.number().int().positive()]).optional(),
    ),
    subject: optionalText(100),
  }),

  parentsQuery: z.object({
    search: z.string().trim().max(200).optional(),
    linked: z.preprocess(
      (value) => value === "" || value == null ? undefined : value,
      z.enum(["linked", "unlinked"]).optional(),
    ),
  }),

  userQuery: z.object({
    search: z.string().trim().max(200).optional(),
    role: z.preprocess(
      (value) => value === "" || value == null ? undefined : value,
      z.enum(["ADMIN", "TEACHER", "STUDENT", "PARENT"]).optional(),
    ),
  }),

  assessmentsQuery: z.object({
    term: optionalText(50),
    year: optionalYear,
    classId: optPositiveInt,
    studentId: optPositiveInt,
  }),

  assessmentSummaryQuery: z.object({
    term: optionalText(50),
    year: optionalYear,
    classId: optPositiveInt,
    studentId: optPositiveInt,
    search: optionalText(100),
  }),

  disciplineQuery: z.object({
    studentId: optPositiveInt,
  }),

  learnerProfilesQuery: z.object({
    studentId: optPositiveInt,
    term: optionalText(50),
    year: z.preprocess((value) => value === "" ? undefined : value, z.string().regex(/^\d{4}$/).optional()),
  }),

  feeQuery: z.object({
    term: optionalText(50),
    year: optionalYear,
    status: optionalText(50),
    studentId: optPositiveInt,
    grade: optionalText(50),
  }),

  exportQuery: z.object({
    studentId: optPositiveInt,
    grade: optionalText(50),
    term: optionalText(50),
    year: optionalYear,
  }),

  parentQuery: z.object({
    term: optionalText(50),
    year: z.string().regex(/^\d{4}$/).optional(),
    status: optionalText(50),
  }),

  competencyQuery: z.object({
    grade: optionalText(50),
    learningAreaId: optPositiveInt,
    studentId: optPositiveInt,
  }),

  analyticsQuery: z.object({
    classId: optPositiveInt,
    term: optionalText(50),
    year: optionalYear,
  }),

  attendanceQuery: z.object({
    term: optionalText(50),
    year: optionalYear,
    classId: optPositiveInt,
    date: dateOnly.optional(),
  }),

  tpadQuery: z.object({
    teacherId: optPositiveInt,
    term: optionalText(50),
    year: optionalYear,
  }),
};
