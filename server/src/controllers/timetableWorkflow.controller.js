import prisma from "../../prisma/client.js";
import { error, success } from "../utils/response.js";
import { validateTimetable } from "../services/timetableGenerator.js";

const entryInclude = {
  class: true,
  subject: true,
  teacher: true,
  room: true,
  period: true,
};

const parseDateOnly = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const loadValidationContext = async (settingsId, schoolId) => {
  const [settings, teachers, rooms] = await Promise.all([
    prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId },
      include: {
        periods: { orderBy: { orderIndex: "asc" } },
        requirements: {
          include: {
            class: { include: { _count: { select: { students: true } } } },
            subject: true,
          },
        },
        teacherAvailability: true,
        teacherRules: true,
        term: true,
      },
    }),
    prisma.teacher.findMany({ where: { schoolId }, include: { subjectQualifications: true } }),
    prisma.room.findMany({ where: { schoolId } }),
  ]);
  if (!settings) return null;
  const input = {
    workingDays: settings.workingDays,
    periods: settings.periods,
    requirements: settings.requirements.map((requirement) => ({
      ...requirement,
      classSize: requirement.class._count.students,
    })),
    teachers: teachers.map((teacher) => ({
      id: teacher.id,
      subjectIds: teacher.subjectQualifications.map((qualification) => qualification.subjectId),
    })),
    rooms,
    availability: settings.teacherAvailability,
    teacherRules: settings.teacherRules,
  };
  const tenantErrors = settings.requirements
    .filter((requirement) =>
      requirement.class.schoolId !== schoolId ||
      requirement.subject.schoolId !== schoolId ||
      (requirement.subject.grade &&
        String(requirement.subject.grade).trim().toLowerCase() !==
          String(requirement.class.grade).trim().toLowerCase())
    )
    .map((requirement) =>
      `Class/subject assignment ${requirement.classId}/${requirement.subjectId} is invalid for this school or grade.`,
    );
  return { settings, input, tenantErrors };
};

const getVersion = (versionId, schoolId) => prisma.timetableVersion.findFirst({
  where: { id: versionId, settings: { schoolId } },
  include: {
    settings: { include: { term: true, periods: { orderBy: { orderIndex: "asc" } } } },
    entries: { include: entryInclude, orderBy: [{ day: "asc" }, { period: { orderIndex: "asc" } }] },
  },
});

const getRoleEntryWhere = async (user, classId = null) => {
  if (user.role === "ADMIN") return classId == null ? {} : { classId };
  if (user.role === "TEACHER") {
    const teacher = await prisma.teacher.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!teacher) return { id: -1 };
    return classId == null ? {} : { classId };
  }
  if (user.role === "STUDENT") {
    const student = await prisma.student.findUnique({
      where: { userId: user.id },
      select: { classId: true },
    });
    if (!student?.classId) return { id: -1 };
    if (classId != null && Number(student.classId) !== Number(classId)) return { id: -1 };
    return { classId: student.classId };
  }
  return { id: -1 };
};

const getClassFilter = async (query, schoolId) => {
  if (query.classId == null || query.classId === "") return { classId: null, class: null };
  const classId = Number(query.classId);
  if (!Number.isInteger(classId) || classId < 1) {
    return { error: "classId must be a positive integer" };
  }
  const schoolClass = await prisma.class.findFirst({
    where: { id: classId, schoolId },
    select: { id: true, name: true },
  });
  if (!schoolClass) return { error: "Class not found in this school", status: 404 };
  return { classId, class: schoolClass };
};

const getVisibleVersion = async (versionId, user, classId = null) => {
  const entryWhere = await getRoleEntryWhere(user, classId);
  const version = await prisma.timetableVersion.findFirst({
    where: {
      id: versionId,
      settings: { schoolId: user.schoolId },
      ...(user.role === "ADMIN" ? {} : { status: "PUBLISHED" }),
    },
    include: {
      settings: { include: { term: true, periods: { orderBy: { orderIndex: "asc" } } } },
      entries: {
        where: entryWhere,
        include: entryInclude,
        orderBy: [{ day: "asc" }, { period: { orderIndex: "asc" } }],
      },
    },
  });
  return version;
};

const validateEntries = (context, entries) => [
  ...context.tenantErrors,
  ...validateTimetable(context.input, entries),
];

export const getTimetableVersions = async (req, res) => {
  try {
    const settingsId = req.query.settingsId == null ? null : Number(req.query.settingsId);
    if (settingsId != null && (!Number.isInteger(settingsId) || settingsId < 1)) {
      return error(res, "settingsId must be a positive integer", 400);
    }
    const entryWhere = await getRoleEntryWhere(req.user);
    const versions = await prisma.timetableVersion.findMany({
      where: {
        settings: { schoolId: req.user.schoolId },
        ...(settingsId == null ? {} : { settingsId }),
        ...(req.user.role === "ADMIN" ? {} : { status: "PUBLISHED" }),
      },
      include: {
        settings: { include: { term: true } },
        entries: { where: entryWhere, select: { id: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return success(res, versions, "Timetable versions fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getTimetableVersion = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) return error(res, "Invalid version ID", 400);
    const classFilter = await getClassFilter(req.query, req.user.schoolId);
    if (classFilter.error) return error(res, classFilter.error, classFilter.status ?? 400);
    const version = await getVisibleVersion(versionId, req.user, classFilter.classId);
    if (!version) return error(res, "Timetable version not found", 404);
    return success(res, version, "Timetable version fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const publishTimetableVersion = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) return error(res, "Invalid version ID", 400);
    const version = await getVersion(versionId, req.user.schoolId);
    if (!version) return error(res, "Timetable version not found", 404);
    if (version.status === "ARCHIVED") return error(res, "Archived timetables cannot be published", 409);
    if (version.settings.term.isLocked) return error(res, "Timetables for a locked term cannot be published", 409);
    const context = await loadValidationContext(version.settingsId, req.user.schoolId);
    const validationErrors = validateEntries(context, version.entries);
    if (validationErrors.length) {
      return error(res, `This draft has validation errors: ${validationErrors.join(" ")}`, 409);
    }
    const published = await prisma.$transaction(async (tx) => {
      await tx.timetableVersion.updateMany({
        where: {
          settingsId: version.settingsId,
          status: "PUBLISHED",
          id: { not: version.id },
        },
        data: { status: "ARCHIVED" },
      });
      return tx.timetableVersion.update({
        where: { id: version.id },
        data: { status: "PUBLISHED", publishedAt: new Date() },
        include: {
          settings: { include: { term: true } },
          entries: { include: entryInclude },
        },
      });
    });
    return success(res, published, "Timetable published");
  } catch (err) {
    return error(res, err.message);
  }
};

export const archiveTimetableVersion = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) return error(res, "Invalid version ID", 400);
    const version = await prisma.timetableVersion.findFirst({
      where: { id: versionId, settings: { schoolId: req.user.schoolId } },
      select: { id: true, status: true },
    });
    if (!version) return error(res, "Timetable version not found", 404);
    if (version.status === "PUBLISHED") {
      return error(res, "Unpublish the current timetable before archiving it", 409);
    }
    const archived = await prisma.timetableVersion.update({
      where: { id: version.id },
      data: { status: "ARCHIVED" },
    });
    return success(res, archived, "Timetable archived");
  } catch (err) {
    return error(res, err.message);
  }
};

export const unpublishTimetableVersion = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) return error(res, "Invalid version ID", 400);
    const version = await prisma.timetableVersion.findFirst({
      where: { id: versionId, settings: { schoolId: req.user.schoolId } },
      select: { id: true, status: true, settings: { select: { term: { select: { isLocked: true } } } } },
    });
    if (!version) return error(res, "Timetable version not found", 404);
    if (version.status !== "PUBLISHED") return error(res, "Only published timetables can be unpublished", 409);
    if (version.settings.term.isLocked) return error(res, "A timetable for a locked term cannot be unpublished", 409);
    const draft = await prisma.timetableVersion.update({
      where: { id: version.id },
      data: { status: "DRAFT", publishedAt: null },
    });
    return success(res, draft, "Timetable unpublished");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateTimetableEntry = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    const entryId = Number(req.params.entryId);
    if (!Number.isInteger(versionId) || versionId < 1 || !Number.isInteger(entryId) || entryId < 1) {
      return error(res, "Invalid version or entry ID", 400);
    }
    const version = await getVersion(versionId, req.user.schoolId);
    if (!version) return error(res, "Timetable version not found", 404);
    if (version.status !== "DRAFT" || version.settings.term.isLocked) {
      return error(res, "Only drafts for unlocked terms can be edited", 409);
    }
    const entry = version.entries.find((item) => item.id === entryId);
    if (!entry) return error(res, "Timetable entry not found", 404);
    if (entry.isLocked) return error(res, "Locked timetable entries cannot be edited", 409);
    const nextEntry = {
      ...entry,
      day: req.body.day == null ? entry.day : Number(req.body.day),
      periodId: req.body.periodId == null ? entry.periodId : Number(req.body.periodId),
      teacherId: req.body.teacherId == null ? entry.teacherId : Number(req.body.teacherId),
      roomId: req.body.roomId === undefined ? entry.roomId : req.body.roomId == null ? null : Number(req.body.roomId),
    };
    if (!Number.isInteger(nextEntry.day) || !Number.isInteger(nextEntry.periodId) ||
        !Number.isInteger(nextEntry.teacherId) ||
        (nextEntry.roomId != null && !Number.isInteger(nextEntry.roomId))) {
      return error(res, "Entry day, period, teacher, and room values must be valid integers", 400);
    }
    const entries = version.entries.map((item) => item.id === entryId ? nextEntry : item);
    const context = await loadValidationContext(version.settingsId, req.user.schoolId);
    const validationErrors = validateEntries(context, entries);
    if (validationErrors.length) {
      return error(res, `Edit rejected: ${validationErrors.join(" ")}`, 409);
    }
    const updated = await prisma.timetableEntry.update({
      where: { id: entryId },
      data: {
        day: nextEntry.day,
        periodId: nextEntry.periodId,
        teacherId: nextEntry.teacherId,
        roomId: nextEntry.roomId,
      },
      include: entryInclude,
    });
    return success(res, updated, "Timetable entry updated");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Edit rejected because it creates a timetable conflict", 409);
    return error(res, err.message);
  }
};

export const compareTimetableVersions = async (req, res) => {
  try {
    const leftId = Number(req.query.leftId);
    const rightId = Number(req.query.rightId);
    if (!Number.isInteger(leftId) || leftId < 1 || !Number.isInteger(rightId) || rightId < 1 || leftId === rightId) {
      return error(res, "Choose two different valid timetable versions", 400);
    }
    const [left, right] = await Promise.all([
      getVersion(leftId, req.user.schoolId),
      getVersion(rightId, req.user.schoolId),
    ]);
    if (!left || !right) return error(res, "Timetable version not found", 404);
    if (left.settingsId !== right.settingsId) return error(res, "Only versions from the same timetable settings can be compared", 400);
    const identity = (entry) => `${entry.classId}:${entry.day}:${entry.periodId}`;
    const leftEntries = new Map(left.entries.map((entry) => [identity(entry), entry]));
    const rightEntries = new Map(right.entries.map((entry) => [identity(entry), entry]));
    const changes = [];
    for (const [key, before] of leftEntries) {
      const after = rightEntries.get(key);
      if (!after) {
        changes.push({ type: "REMOVED", before });
      } else if (before.subjectId !== after.subjectId || before.teacherId !== after.teacherId || before.roomId !== after.roomId) {
        changes.push({ type: "CHANGED", before, after });
      }
    }
    for (const [key, after] of rightEntries) {
      if (!leftEntries.has(key)) changes.push({ type: "ADDED", after });
    }
    return success(res, {
      left: { id: left.id, name: left.name, status: left.status },
      right: { id: right.id, name: right.name, status: right.status },
      changeCount: changes.length,
      changes,
    }, "Timetable versions compared");
  } catch (err) {
    return error(res, err.message);
  }
};

export const exportTimetableVersion = async (req, res) => {
  try {
    const versionId = Number(req.params.versionId);
    if (!Number.isInteger(versionId) || versionId < 1) return error(res, "Invalid version ID", 400);
    const classFilter = await getClassFilter(req.query, req.user.schoolId);
    if (classFilter.error) return error(res, classFilter.error, classFilter.status ?? 400);
    const version = await getVisibleVersion(versionId, req.user, classFilter.classId);
    if (!version) return error(res, "Timetable version not found", 404);
    if (classFilter.classId != null && version.entries.length === 0) {
      return error(res, "No timetable entries were found for this class in the selected version", 404);
    }
    const csvValue = (value) => {
      const text = String(value ?? "");
      const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text;
      return `"${safeText.replaceAll('"', '""')}"`;
    };
    const rows = [
      ["Day", "Period", "Class", "Subject", "Teacher", "Room"],
      ...version.entries.map((entry) => [
        ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][entry.day],
        entry.period?.name,
        entry.class?.name,
        entry.subject?.name,
        entry.teacher?.fullName,
        entry.room?.name,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
    const filenamePart = classFilter.class
      ? classFilter.class.name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || `class-${classFilter.classId}`
      : String(version.id);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="timetable-${filenamePart}.csv"`);
    return res.status(200).send(`\uFEFF${csv}`);
  } catch (err) {
    return error(res, err.message);
  }
};

export const getTimetableTemplates = async (req, res) => {
  try {
    const templates = await prisma.timetableTemplate.findMany({
      where: { schoolId: req.user.schoolId },
      orderBy: { createdAt: "desc" },
    });
    return success(res, templates, "Timetable templates fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createTimetableTemplate = async (req, res) => {
  try {
    const { name, versionId } = req.body;
    const parsedVersionId = Number(versionId);
    if (!name?.trim() || !Number.isInteger(parsedVersionId) || parsedVersionId < 1) {
      return error(res, "A template name and valid versionId are required", 400);
    }
    const version = await getVersion(parsedVersionId, req.user.schoolId);
    if (!version) return error(res, "Timetable version not found", 404);
    const template = await prisma.timetableTemplate.create({
      data: {
        schoolId: req.user.schoolId,
        name: name.trim(),
        classGroup: version.settings.classGroup,
        createdById: req.user.id,
        settings: {
          workingDays: version.settings.workingDays,
          maxPeriodsPerDay: version.settings.maxPeriodsPerDay,
          periods: version.settings.periods.map(({ name: periodName, startTime, endTime, isBreak, orderIndex }) => ({
            name: periodName,
            startTime,
            endTime,
            isBreak,
            orderIndex,
          })),
        },
        entries: version.entries.map((entry) => ({
          classId: entry.classId,
          subjectId: entry.subjectId,
          teacherId: entry.teacherId,
          roomId: entry.roomId,
          periodOrderIndex: entry.period.orderIndex,
          day: entry.day,
          isDoubleStart: entry.isDoubleStart,
        })),
      },
    });
    return success(res, template, "Timetable template created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "A template with this name already exists", 409);
    return error(res, err.message);
  }
};

export const applyTimetableTemplate = async (req, res) => {
  try {
    const templateId = Number(req.params.templateId);
    const settingsId = Number(req.body.settingsId);
    if (!Number.isInteger(templateId) || templateId < 1 || !Number.isInteger(settingsId) || settingsId < 1) {
      return error(res, "Valid templateId and settingsId are required", 400);
    }
    const template = await prisma.timetableTemplate.findFirst({
      where: { id: templateId, schoolId: req.user.schoolId },
    });
    if (!template) return error(res, "Timetable template not found", 404);
    const context = await loadValidationContext(settingsId, req.user.schoolId);
    if (!context) return error(res, "Timetable settings not found", 404);
    if (context.settings.term.isLocked) return error(res, "Cannot apply a template to a locked term", 409);
    if (template.classGroup !== context.settings.classGroup) {
      return error(res, "Template class group does not match the target timetable", 409);
    }
    const targetPeriods = new Map(context.settings.periods.map((period) => [period.orderIndex, period]));
    const entries = template.entries.map((entry) => ({
      classId: Number(entry.classId),
      subjectId: Number(entry.subjectId),
      teacherId: Number(entry.teacherId),
      roomId: entry.roomId == null ? null : Number(entry.roomId),
      periodId: targetPeriods.get(Number(entry.periodOrderIndex))?.id,
      day: Number(entry.day),
      isLocked: false,
      isDoubleStart: Boolean(entry.isDoubleStart),
    }));
    if (entries.some((entry) => !entry.periodId)) {
      return error(res, "Template periods do not fit the target schedule", 409);
    }
    const validationErrors = validateEntries(context, entries);
    if (validationErrors.length) {
      return error(res, `Template cannot be applied: ${validationErrors.join(" ")}`, 409);
    }
    const version = await prisma.$transaction(async (tx) => {
      const draft = await tx.timetableVersion.create({
        data: {
          settingsId,
          name: `${template.name} - ${new Date().toISOString()}`,
          createdById: req.user.id,
        },
      });
      await tx.timetableEntry.createMany({
        data: entries.map((entry) => ({ ...entry, versionId: draft.id })),
      });
      return tx.timetableVersion.findUnique({
        where: { id: draft.id },
        include: { entries: { include: entryInclude } },
      });
    });
    return success(res, version, "Template applied as a new draft");
  } catch (err) {
    return error(res, err.message);
  }
};

export const deleteTimetableTemplate = async (req, res) => {
  try {
    const templateId = Number(req.params.templateId);
    const template = await prisma.timetableTemplate.findFirst({
      where: { id: templateId, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (!template) return error(res, "Timetable template not found", 404);
    await prisma.timetableTemplate.delete({ where: { id: template.id } });
    return success(res, null, "Timetable template deleted");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createSubstitution = async (req, res) => {
  try {
    const entryId = Number(req.body.entryId);
    const substituteTeacherId = Number(req.body.substituteTeacherId);
    const { date, reason } = req.body;
    if (!Number.isInteger(entryId) || entryId < 1 ||
        !Number.isInteger(substituteTeacherId) || substituteTeacherId < 1 ||
        typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return error(res, "Valid entryId, substituteTeacherId, and YYYY-MM-DD date are required", 400);
    }
    const targetDate = parseDateOnly(date);
    if (!targetDate) {
      return error(res, "Invalid substitution date", 400);
    }
    const entry = await prisma.timetableEntry.findFirst({
      where: { id: entryId, version: { status: "PUBLISHED", settings: { schoolId: req.user.schoolId } } },
      include: {
        class: true,
        subject: true,
        teacher: true,
        version: { include: { settings: { include: { term: true } } } },
      },
    });
    if (!entry) return error(res, "Published timetable entry not found", 404);
    const term = entry.version.settings.term;
    if (targetDate < new Date(term.startDate) || targetDate > new Date(term.endDate)) {
      return error(res, "Substitution date must fall within the timetable term", 400);
    }
    const weekday = targetDate.getUTCDay() || 7;
    if (weekday !== entry.day) return error(res, "Substitution date does not match this timetable weekday", 400);
    if (substituteTeacherId === entry.teacherId) return error(res, "Choose a different substitute teacher", 400);
    const [substitute, qualification, unavailable, scheduleConflict, existing] = await Promise.all([
      prisma.teacher.findFirst({
        where: { id: substituteTeacherId, schoolId: req.user.schoolId },
        select: { id: true },
      }),
      prisma.teacherSubject.findUnique({
        where: { teacherId_subjectId: { teacherId: substituteTeacherId, subjectId: entry.subjectId } },
      }),
      prisma.teacherAvailability.findFirst({
        where: {
          settingsId: entry.version.settingsId,
          teacherId: substituteTeacherId,
          day: weekday,
          periodId: entry.periodId,
          status: "UNAVAILABLE",
        },
      }),
      prisma.timetableEntry.findFirst({
        where: {
          teacherId: substituteTeacherId,
          day: weekday,
          periodId: entry.periodId,
          id: { not: entry.id },
          version: {
            status: "PUBLISHED",
            settings: {
              schoolId: req.user.schoolId,
              term: { startDate: { lte: targetDate }, endDate: { gte: targetDate } },
            },
          },
        },
        select: { id: true },
      }),
      prisma.substitution.findFirst({
        where: { entryId, date: targetDate, status: "ASSIGNED" },
        select: { id: true },
      }),
    ]);
    if (!substitute) return error(res, "Substitute teacher is not part of this school", 404);
    if (!qualification) return error(res, "Substitute teacher is not qualified for this subject", 400);
    if (unavailable) return error(res, "Substitute teacher is unavailable for this period", 409);
    if (scheduleConflict) return error(res, "Substitute teacher already has a class at this time", 409);
    if (existing) return error(res, "A substitute is already assigned to this lesson on that date", 409);
    const substituteConflict = await prisma.substitution.findFirst({
      where: {
        date: targetDate,
        status: "ASSIGNED",
        substituteTeacherId,
        entry: { day: weekday, periodId: entry.periodId },
      },
      select: { id: true },
    });
    if (substituteConflict) return error(res, "Substitute teacher is already covering another lesson at this time", 409);
    const substitution = await prisma.substitution.create({
      data: {
        entryId,
        date: targetDate,
        originalTeacherId: entry.teacherId,
        substituteTeacherId,
        reason: typeof reason === "string" ? reason.trim().slice(0, 191) || null : null,
        status: "ASSIGNED",
      },
      include: { entry: { include: entryInclude }, originalTeacher: true, substituteTeacher: true },
    });
    return success(res, substitution, "Substitute teacher assigned");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getSubstitutions = async (req, res) => {
  try {
    const date = req.query.date;
    const where = {
      entry: { version: { settings: { schoolId: req.user.schoolId } } },
    };
    if (date != null) {
      const parsedDate = parseDateOnly(date);
      if (!parsedDate) {
        return error(res, "date must use YYYY-MM-DD format", 400);
      }
      where.date = parsedDate;
    }
    if (req.user.role === "TEACHER") {
      const teacher = await prisma.teacher.findUnique({ where: { userId: req.user.id }, select: { id: true } });
      if (!teacher) return success(res, [], "Substitutions fetched");
      where.OR = [{ originalTeacherId: teacher.id }, { substituteTeacherId: teacher.id }];
    } else if (req.user.role === "STUDENT") {
      const student = await prisma.student.findUnique({ where: { userId: req.user.id }, select: { classId: true } });
      if (!student?.classId) return success(res, [], "Substitutions fetched");
      where.entry.classId = student.classId;
    }
    const substitutions = await prisma.substitution.findMany({
      where,
      include: { entry: { include: entryInclude }, originalTeacher: true, substituteTeacher: true },
      orderBy: { date: "desc" },
      take: 200,
    });
    return success(res, substitutions, "Substitutions fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const cancelSubstitution = async (req, res) => {
  try {
    const substitutionId = Number(req.params.substitutionId);
    if (!Number.isInteger(substitutionId) || substitutionId < 1) return error(res, "Invalid substitution ID", 400);
    const substitution = await prisma.substitution.findFirst({
      where: {
        id: substitutionId,
        entry: { version: { settings: { schoolId: req.user.schoolId } } },
      },
      select: { id: true, status: true },
    });
    if (!substitution) return error(res, "Substitution not found", 404);
    if (substitution.status !== "ASSIGNED") return error(res, "Only assigned substitutions can be cancelled", 409);
    const cancelled = await prisma.substitution.update({
      where: { id: substitution.id },
      data: { status: "CANCELLED" },
    });
    return success(res, cancelled, "Substitution cancelled");
  } catch (err) {
    return error(res, err.message);
  }
};
