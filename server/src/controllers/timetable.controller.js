import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { generateTimetable, validateTimetable } from "../services/timetableGenerator.js";
import logger from "../utils/logger.js";

export const getSubjects = async (req, res) => {
  try {
    const subjects = await prisma.subject.findMany({
      where: { schoolId: req.user.schoolId },
      orderBy: { name: "asc" },
    });
    return success(res, subjects, "Subjects fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createSubject = async (req, res) => {
  try {
    const { name, code, grade } = req.body;
    if (!name?.trim()) return error(res, "name required", 400);
    const subject = await prisma.subject.create({
      data: { name: name.trim(), code: code?.trim() || null, grade: grade?.trim() || null, schoolId: req.user.schoolId },
    });
    return success(res, subject, "Subject created");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getTimetable = async (req, res) => {
  try {
    const { classId, teacherId } = req.query;
    const where = {
      class: { schoolId: req.user.schoolId },
      teacher: { schoolId: req.user.schoolId },
      subject: { schoolId: req.user.schoolId },
    };
    if (classId) where.classId = Number(classId);
    if (teacherId) where.teacherId = Number(teacherId);

    if (req.user.role === "STUDENT") {
      const own = await prisma.student.findUnique({
        where: { userId: Number(req.user.id) },
        select: { classId: true },
      });
      if (!own?.classId) return success(res, [], "Timetable fetched");
      where.classId = own.classId;
    } else if (req.user.role === "TEACHER") {
      const own = await prisma.teacher.findUnique({
        where: { userId: Number(req.user.id) },
        select: { id: true },
      });
      if (!own) return success(res, [], "Timetable fetched");
      where.teacherId = own.id;
    }

    const slots = await prisma.timetableSlot.findMany({
      where,
      include: { class: true, teacher: true, subject: true },
      orderBy: [{ dayOfWeek: "asc" }, { period: "asc" }],
    });
    return success(res, slots, "Timetable fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createSlot = async (req, res) => {
  try {
    const { dayOfWeek, period, room, classId, teacherId, subjectId } = req.body;
    const ids = [classId, teacherId, subjectId].map(Number);
    const day = Number(dayOfWeek);
    const periodNumber = Number(period);
    if (!ids.every(Number.isInteger) || ids.some((id) => id < 1) ||
        !Number.isInteger(day) || day < 1 || day > 5 ||
        !Number.isInteger(periodNumber) || periodNumber < 1) {
      return error(res, "Valid dayOfWeek (1-5), period, classId, teacherId, and subjectId are required", 400);
    }

    const [cls, teacher, subject] = await Promise.all([
      prisma.class.findUnique({ where: { id: ids[0] } }),
      prisma.teacher.findUnique({ where: { id: ids[1] } }),
      prisma.subject.findUnique({ where: { id: ids[2] } }),
    ]);
    if (!cls || cls.schoolId !== req.user.schoolId ||
        !teacher || teacher.schoolId !== req.user.schoolId ||
        !subject || subject.schoolId !== req.user.schoolId) {
      return error(res, "Class, teacher, or subject not found in this school", 404);
    }
    if (subject.grade && String(subject.grade).trim().toLowerCase() !== String(cls.grade).trim().toLowerCase()) {
      return error(res, "Subject grade does not match the selected class", 400);
    }

    const qualification = await prisma.teacherSubject.findUnique({
      where: { teacherId_subjectId: { teacherId: teacher.id, subjectId: subject.id } },
    });
    const legacySubjectMatch = teacher.subject?.trim().toLocaleLowerCase() === subject.name.trim().toLocaleLowerCase() ||
      (subject.code && teacher.subject?.trim().toLocaleLowerCase() === subject.code.trim().toLocaleLowerCase());
    if (!qualification && !legacySubjectMatch) {
      return error(res, "Teacher is not qualified for this subject. Configure the teacher's subject assignments first.", 400);
    }

    const conflict = await prisma.timetableSlot.findFirst({
      where: {
        OR: [
          { classId: cls.id, dayOfWeek: day, period: periodNumber },
          { teacherId: teacher.id, dayOfWeek: day, period: periodNumber },
        ],
      },
    });
    if (conflict) return error(res, "Timetable conflict detected", 400);

    const slot = await prisma.timetableSlot.create({
      data: {
        dayOfWeek: day,
        period: periodNumber,
        room: room?.trim() || null,
        classId: cls.id,
        teacherId: teacher.id,
        subjectId: subject.id,
      },
      include: { class: true, teacher: true, subject: true },
    });
    return success(res, slot, "Slot created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Timetable conflict detected", 400);
    return error(res, err.message);
  }
};

export const deleteSlot = async (req, res) => {
  try {
    const slot = await prisma.timetableSlot.findUnique({
      where: { id: Number(req.params.id) },
      include: { class: true },
    });
    if (!slot || slot.class?.schoolId !== req.user.schoolId) {
      return error(res, "Not found", 404);
    }
    await prisma.timetableSlot.delete({ where: { id: slot.id } });
    return success(res, null, "Slot deleted");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Not found", 404);
    return error(res, err.message);
  }
};

export const getTimetableSettings = async (req, res) => {
  try {
    const termId = Number(req.query.termId);
    if (!Number.isInteger(termId) || termId < 1) return error(res, "termId is required", 400);
    const settings = await prisma.timetableSettings.findFirst({
      where: { schoolId: req.user.schoolId, termId, classGroup: req.query.classGroup || "default" },
      include: {
        periods: { orderBy: { orderIndex: "asc" } },
        requirements: { include: { class: true, subject: true, assignedTeacher: true } },
        teacherAvailability: true,
        teacherRules: true,
      },
    });
    return success(res, settings, "Timetable settings fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const saveTimetableSettings = async (req, res) => {
  try {
    const { termId, classGroup = "default", workingDays = [1, 2, 3, 4, 5], maxPeriodsPerDay = 8, periods = [] } = req.body;
    if (!Array.isArray(workingDays) || !Array.isArray(periods)) {
      return error(res, "workingDays and periods must be arrays", 400);
    }
    if (periods.some((period) => !period || typeof period !== "object" || Array.isArray(period))) {
      return error(res, "Each period must be an object", 400);
    }
    const parsedTermId = Number(termId);
    const days = [...new Set(workingDays.map(Number))];
    if (!Number.isInteger(parsedTermId) || parsedTermId < 1 ||
        typeof classGroup !== "string" || !classGroup.trim() || classGroup.length > 100 ||
        days.length === 0 || days.some((day) => !Number.isInteger(day) || day < 1 || day > 7) ||
        periods.length === 0 ||
        !Number.isInteger(Number(maxPeriodsPerDay)) || Number(maxPeriodsPerDay) < 1) {
      return error(res, "Valid termId, workingDays, maxPeriodsPerDay, and periods are required", 400);
    }
    const normalizedClassGroup = classGroup.trim();
    const term = await prisma.term.findFirst({
      where: { id: parsedTermId, academicYear: { schoolId: req.user.schoolId } },
      select: { id: true, isLocked: true },
    });
    if (!term) return error(res, "Term not found in this school", 404);
    if (term.isLocked) return error(res, "Cannot change timetable settings for a locked term", 400);
    const periodData = periods.map((period, index) => ({
      id: period.id == null ? null : Number(period.id),
      name: String(period.name || `Period ${index + 1}`).trim(),
      startTime: String(period.startTime || ""),
      endTime: String(period.endTime || ""),
      isBreak: Boolean(period.isBreak),
      orderIndex: Number(period.orderIndex ?? index + 1),
    })).sort((a, b) => a.orderIndex - b.orderIndex);
    if (periodData.some((period) =>
      (period.id != null && (!Number.isInteger(period.id) || period.id < 1)) ||
      !period.name || !/^\d{2}:\d{2}$/.test(period.startTime) ||
      !/^\d{2}:\d{2}$/.test(period.endTime) ||
      !Number.isInteger(period.orderIndex) || period.orderIndex < 1
    ) || periodData.some((period) => {
      const [startHour, startMinute] = period.startTime.split(":").map(Number);
      const [endHour, endMinute] = period.endTime.split(":").map(Number);
      return startHour > 23 || endHour > 23 || startMinute > 59 || endMinute > 59 ||
        endHour * 60 + endMinute <= startHour * 60 + startMinute;
    }) || new Set(periodData.map((period) => period.orderIndex)).size !== periodData.length) {
      return error(res, "Each period needs a name, valid 24-hour start/end times, and a unique positive orderIndex", 400);
    }
    if (periodData.some((period, index) => period.orderIndex !== index + 1)) {
      return error(res, "Period orderIndex values must be consecutive, starting at 1", 400);
    }
    if (periodData.some((period, index) => {
      if (index === 0) return false;
      const previous = periodData[index - 1];
      return Number(period.startTime.replace(":", "")) < Number(previous.endTime.replace(":", ""));
    })) {
      return error(res, "Configured periods cannot overlap and must be ordered by start time", 400);
    }
    if (periodData.filter((period) => !period.isBreak).length > Number(maxPeriodsPerDay)) {
      return error(res, "Teaching periods cannot exceed maxPeriodsPerDay", 400);
    }
    const existing = await prisma.timetableSettings.findUnique({
      where: {
        schoolId_termId_classGroup: {
          schoolId: req.user.schoolId,
          termId: parsedTermId,
          classGroup: normalizedClassGroup,
        },
      },
    });
    const existingPeriods = existing
      ? await prisma.timetablePeriod.findMany({ where: { settingsId: existing.id }, select: { id: true } })
      : [];
    const existingPeriodIds = new Set(existingPeriods.map((period) => period.id));
    if (periodData.some((period) => period.id != null && !existingPeriodIds.has(period.id)) ||
        new Set(periodData.filter((period) => period.id != null).map((period) => period.id)).size !==
          periodData.filter((period) => period.id != null).length) {
      return error(res, "A period ID is invalid or duplicated for these timetable settings", 400);
    }
    if (existing) {
      const hasEntries = await prisma.timetableVersion.findFirst({
        where: { settingsId: existing.id, entries: { some: {} } },
        select: { id: true },
      });
      if (hasEntries) {
        return error(res, "Cannot replace periods after timetable entries exist. Create new settings for a new schedule.", 409);
      }
    }
    const settings = await prisma.$transaction(async (tx) => {
      const saved = await tx.timetableSettings.upsert({
        where: {
          schoolId_termId_classGroup: {
            schoolId: req.user.schoolId,
            termId: parsedTermId,
            classGroup: normalizedClassGroup,
          },
        },
        create: {
          schoolId: req.user.schoolId,
          termId: parsedTermId,
          classGroup: normalizedClassGroup,
          workingDays: days,
          maxPeriodsPerDay: Number(maxPeriodsPerDay),
        },
        update: {
          workingDays: days,
          maxPeriodsPerDay: Number(maxPeriodsPerDay),
        },
      });
      const oldPeriods = await tx.timetablePeriod.findMany({
        where: { settingsId: saved.id },
        orderBy: { orderIndex: "asc" },
      });
      for (const period of oldPeriods) {
        await tx.timetablePeriod.update({
          where: { id: period.id },
          data: { orderIndex: -period.id },
        });
      }
      const retainedPeriodIds = new Set();
      for (const period of periodData) {
        const { id, ...periodFields } = period;
        if (period.id != null) {
          retainedPeriodIds.add(period.id);
          await tx.timetablePeriod.update({
            where: { id: period.id },
            data: periodFields,
          });
        } else {
          const created = await tx.timetablePeriod.create({
            data: { ...periodFields, settingsId: saved.id },
            select: { id: true },
          });
          retainedPeriodIds.add(created.id);
        }
      }
      const removedPeriodIds = oldPeriods
        .map((period) => period.id)
        .filter((id) => !retainedPeriodIds.has(id));
      if (removedPeriodIds.length) {
        await tx.timetablePeriod.deleteMany({
          where: { id: { in: removedPeriodIds } },
        });
      }
      return tx.timetableSettings.findUnique({
        where: { id: saved.id },
        include: { periods: { orderBy: { orderIndex: "asc" } } },
      });
    });
    return success(res, settings, "Timetable settings saved");
  } catch (err) {
    return error(res, err.message);
  }
};

export const saveRequirements = async (req, res) => {
  try {
    const settingsId = Number(req.params.settingsId);
    const { requirements } = req.body;
    if (!Number.isInteger(settingsId) || settingsId < 1 || !Array.isArray(requirements)) {
      return error(res, "A valid settingsId and requirements array are required", 400);
    }
    const settings = await prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId: req.user.schoolId },
      include: { term: { select: { isLocked: true } } },
    });
    if (!settings) return error(res, "Timetable settings not found", 404);
    if (settings.term.isLocked) return error(res, "Cannot change requirements for a locked term", 400);
    if (requirements.some((item) =>
      !item || typeof item !== "object" || Array.isArray(item) ||
      !Number.isInteger(Number(item.classId)) || Number(item.classId) < 1 ||
      !Number.isInteger(Number(item.subjectId)) || Number(item.subjectId) < 1 ||
      !Number.isInteger(Number(item.lessonsPerWeek)) || Number(item.lessonsPerWeek) < 1 ||
      !Number.isInteger(Number(item.maxLessonsPerDay ?? 2)) || Number(item.maxLessonsPerDay ?? 2) < 1 ||
      (item.assignedTeacherId != null && item.assignedTeacherId !== "" &&
        (!Number.isInteger(Number(item.assignedTeacherId)) || Number(item.assignedTeacherId) < 1))
    )) {
      return error(res, "Each requirement needs valid classId, subjectId, lessonsPerWeek, and maxLessonsPerDay", 400);
    }
    const classIds = [...new Set(requirements.map((item) => Number(item.classId)))];
    const subjectIds = [...new Set(requirements.map((item) => Number(item.subjectId)))];
    const teacherIds = [...new Set(requirements.map((item) => Number(item.assignedTeacherId)).filter((id) => id > 0))];
    const [classes, subjects, teachers] = await Promise.all([
      prisma.class.findMany({ where: { id: { in: classIds }, schoolId: req.user.schoolId }, select: { id: true, grade: true } }),
      prisma.subject.findMany({ where: { id: { in: subjectIds }, schoolId: req.user.schoolId }, select: { id: true, grade: true } }),
      prisma.teacher.findMany({ where: { id: { in: teacherIds }, schoolId: req.user.schoolId }, select: { id: true } }),
    ]);
    if (classes.length !== classIds.length || subjects.length !== subjectIds.length || teachers.length !== teacherIds.length) {
      return error(res, "A class, subject, or teacher is not part of this school", 400);
    }
    const classById = new Map(classes.map((item) => [item.id, item]));
    const subjectById = new Map(subjects.map((item) => [item.id, item]));
    const gradeMismatch = requirements.find((item) => {
      const classGrade = classById.get(Number(item.classId))?.grade;
      const subjectGrade = subjectById.get(Number(item.subjectId))?.grade;
      return subjectGrade && String(subjectGrade).trim().toLowerCase() !== String(classGrade).trim().toLowerCase();
    });
    if (gradeMismatch) {
      return error(res, `Subject ${gradeMismatch.subjectId} is not configured for the grade of class ${gradeMismatch.classId}`, 400);
    }
    const assignments = await prisma.teacherSubject.findMany({
      where: { teacherId: { in: teacherIds }, subjectId: { in: subjectIds } },
      select: { teacherId: true, subjectId: true },
    });
    const assignmentKeys = new Set(assignments.map((item) => `${item.teacherId}:${item.subjectId}`));
    const invalidAssignment = requirements.find((item) =>
      item.assignedTeacherId && !assignmentKeys.has(`${Number(item.assignedTeacherId)}:${Number(item.subjectId)}`),
    );
    if (invalidAssignment) {
      return error(res, `Teacher ${invalidAssignment.assignedTeacherId} is not qualified for subject ${invalidAssignment.subjectId}`, 400);
    }
    await prisma.$transaction(async (tx) => {
      await tx.classSubjectRequirement.deleteMany({ where: { settingsId } });
      if (requirements.length) {
        await tx.classSubjectRequirement.createMany({
          data: requirements.map((item) => ({
            settingsId,
            classId: Number(item.classId),
            subjectId: Number(item.subjectId),
            assignedTeacherId: item.assignedTeacherId ? Number(item.assignedTeacherId) : null,
            lessonsPerWeek: Number(item.lessonsPerWeek),
            maxLessonsPerDay: Number(item.maxLessonsPerDay ?? 2),
            requiresDoublePeriod: Boolean(item.requiresDoublePeriod),
            preferredRoomType: item.preferredRoomType || null,
          })),
        });
      }
    });
    return success(res, { count: requirements.length }, "Timetable requirements saved");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Duplicate class/subject requirement", 400);
    return error(res, err.message);
  }
};

export const saveTeacherSubjects = async (req, res) => {
  try {
    const teacherId = Number(req.params.teacherId);
    if (!Array.isArray(req.body.subjectIds)) {
      return error(res, "subjectIds must be an array", 400);
    }
    const subjectIds = [...new Set(req.body.subjectIds.map(Number))];
    if (!Number.isInteger(teacherId) || teacherId < 1 ||
        subjectIds.some((id) => !Number.isInteger(id) || id < 1)) {
      return error(res, "A valid teacherId and subjectIds array are required", 400);
    }
    const teacher = await prisma.teacher.findFirst({
      where: { id: teacherId, schoolId: req.user.schoolId },
      select: { id: true },
    });
    const subjects = await prisma.subject.findMany({
      where: { id: { in: subjectIds }, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (!teacher || subjects.length !== subjectIds.length) {
      return error(res, "Teacher or subject not found in this school", 404);
    }
    await prisma.$transaction(async (tx) => {
      await tx.teacherSubject.deleteMany({ where: { teacherId } });
      if (subjectIds.length) {
        await tx.teacherSubject.createMany({
          data: subjectIds.map((subjectId) => ({ teacherId, subjectId })),
        });
      }
    });
    return success(res, { teacherId, subjectIds }, "Teacher subject assignments saved");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getTeacherSubjects = async (req, res) => {
  try {
    const teacherId = Number(req.params.teacherId);
    if (!Number.isInteger(teacherId) || teacherId < 1) return error(res, "Valid teacherId is required", 400);
    const teacher = await prisma.teacher.findFirst({
      where: { id: teacherId, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (!teacher) return error(res, "Teacher not found in this school", 404);
    const assignments = await prisma.teacherSubject.findMany({
      where: { teacherId },
      select: { subjectId: true },
    });
    return success(res, assignments.map((assignment) => assignment.subjectId), "Teacher subjects fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

export const saveTeacherAvailability = async (req, res) => {
  try {
    const settingsId = Number(req.params.settingsId);
    const { availability } = req.body;
    if (!Number.isInteger(settingsId) || settingsId < 1 || !Array.isArray(availability)) {
      return error(res, "A valid settingsId and availability array are required", 400);
    }
    if (availability.some((item) => !item || typeof item !== "object" || Array.isArray(item))) {
      return error(res, "Each availability entry must be an object", 400);
    }
    const settings = await prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId: req.user.schoolId },
      include: { periods: true, term: { select: { isLocked: true } } },
    });
    if (!settings) return error(res, "Timetable settings not found", 404);
    if (settings.term.isLocked) return error(res, "Cannot change availability for a locked term", 400);
    const validPeriods = new Set(settings.periods.map((period) => period.id));
    const validDays = new Set(settings.workingDays.map(Number));
    const teacherIds = [...new Set(availability.map((item) => Number(item.teacherId)))];
    if (availability.some((item) =>
      !Number.isInteger(Number(item.teacherId)) || Number(item.teacherId) < 1 ||
      !Number.isInteger(Number(item.day)) || !validDays.has(Number(item.day)) ||
      !Number.isInteger(Number(item.periodId)) || !validPeriods.has(Number(item.periodId)) ||
      !["AVAILABLE", "UNAVAILABLE", "PREFERRED"].includes(item.status)
    )) {
      return error(res, "Availability entries must reference a configured teacher, working day, period, and valid status", 400);
    }
    const teachers = await prisma.teacher.findMany({
      where: { id: { in: teacherIds }, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (teachers.length !== teacherIds.length) return error(res, "A teacher is not part of this school", 400);
    const keys = availability.map((item) => `${item.teacherId}:${item.day}:${item.periodId}`);
    if (new Set(keys).size !== keys.length) return error(res, "Duplicate teacher availability entries are not allowed", 400);
    await prisma.$transaction(async (tx) => {
      await tx.teacherAvailability.deleteMany({ where: { settingsId } });
      if (availability.length) {
        await tx.teacherAvailability.createMany({
          data: availability.map((item) => ({
            settingsId,
            teacherId: Number(item.teacherId),
            day: Number(item.day),
            periodId: Number(item.periodId),
            status: item.status,
          })),
        });
      }
    });
    return success(res, { count: availability.length }, "Teacher availability saved");
  } catch (err) {
    return error(res, err.message);
  }
};

export const saveTeacherRules = async (req, res) => {
  try {
    const settingsId = Number(req.params.settingsId);
    const { rules } = req.body;
    if (!Number.isInteger(settingsId) || settingsId < 1 || !Array.isArray(rules)) {
      return error(res, "A valid settingsId and rules array are required", 400);
    }
    if (rules.some((rule) => !rule || typeof rule !== "object" || Array.isArray(rule))) {
      return error(res, "Each teacher rule must be an object", 400);
    }
    const settings = await prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId: req.user.schoolId },
      include: { periods: true, term: { select: { isLocked: true } } },
    });
    if (!settings) return error(res, "Timetable settings not found", 404);
    if (settings.term.isLocked) return error(res, "Cannot change teacher limits for a locked term", 400);
    const maxPerDay = settings.periods.filter((period) => !period.isBreak).length;
    const maxPerWeek = maxPerDay * settings.workingDays.length;
    if (rules.some((rule) =>
      !Number.isInteger(Number(rule.teacherId)) || Number(rule.teacherId) < 1 ||
      (rule.maxPeriodsPerDay != null &&
        (!Number.isInteger(Number(rule.maxPeriodsPerDay)) || Number(rule.maxPeriodsPerDay) < 1 || Number(rule.maxPeriodsPerDay) > maxPerDay)) ||
      (rule.maxPeriodsPerWeek != null &&
        (!Number.isInteger(Number(rule.maxPeriodsPerWeek)) || Number(rule.maxPeriodsPerWeek) < 1 || Number(rule.maxPeriodsPerWeek) > maxPerWeek))
    )) {
      return error(res, "Teacher limits must be positive and cannot exceed available periods", 400);
    }
    const teacherIds = [...new Set(rules.map((rule) => Number(rule.teacherId)))];
    const teachers = await prisma.teacher.findMany({
      where: { id: { in: teacherIds }, schoolId: req.user.schoolId },
      select: { id: true },
    });
    if (teachers.length !== teacherIds.length) return error(res, "A teacher is not part of this school", 400);
    if (new Set(teacherIds).size !== rules.length) return error(res, "Only one limit rule per teacher is allowed", 400);
    await prisma.$transaction(async (tx) => {
      await tx.timetableTeacherRule.deleteMany({ where: { settingsId } });
      if (rules.length) {
        await tx.timetableTeacherRule.createMany({
          data: rules.map((rule) => ({
            settingsId,
            teacherId: Number(rule.teacherId),
            maxPeriodsPerDay: rule.maxPeriodsPerDay == null ? null : Number(rule.maxPeriodsPerDay),
            maxPeriodsPerWeek: rule.maxPeriodsPerWeek == null ? null : Number(rule.maxPeriodsPerWeek),
          })),
        });
      }
    });
    return success(res, { count: rules.length }, "Teacher limits saved");
  } catch (err) {
    return error(res, err.message);
  }
};

export const createRoom = async (req, res) => {
  try {
    const { name, type = "CLASSROOM", capacity } = req.body;
    if (!name?.trim() || !type?.trim() ||
        (capacity != null && (!Number.isInteger(Number(capacity)) || Number(capacity) < 1))) {
      return error(res, "A room name, type, and positive capacity when supplied are required", 400);
    }
    const room = await prisma.room.create({
      data: {
        schoolId: req.user.schoolId,
        name: name.trim(),
        type: type.trim(),
        capacity: capacity == null ? null : Number(capacity),
      },
    });
    return success(res, room, "Room created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "A room with this name already exists", 400);
    return error(res, err.message);
  }
};

export const getRooms = async (req, res) => {
  try {
    const rooms = await prisma.room.findMany({
      where: { schoolId: req.user.schoolId },
      orderBy: { name: "asc" },
    });
    return success(res, rooms, "Rooms fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

const runGenerationJob = async (jobId, settingsId, schoolId, requestedById, sourceVersionId) => {
  try {
    await prisma.timetableGenerationJob.update({
      where: { jobId },
      data: { status: "RUNNING", progress: 10 },
    });
    const settings = await prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId },
      include: {
        periods: { orderBy: { orderIndex: "asc" } },
        requirements: {
          include: { class: { include: { _count: { select: { students: true } } } } },
        },
        teacherAvailability: true,
        teacherRules: true,
        term: { select: { isLocked: true } },
      },
    });
    if (!settings) throw new Error("Timetable settings were not found.");
    if (settings.term.isLocked) throw new Error("Cannot generate a timetable for a locked term.");
    const [teachers, rooms, sourceVersion] = await Promise.all([
      prisma.teacher.findMany({
        where: { schoolId },
        include: { subjectQualifications: true },
      }),
      prisma.room.findMany({ where: { schoolId } }),
      sourceVersionId
        ? prisma.timetableVersion.findFirst({
          where: { id: sourceVersionId, settingsId },
          include: { entries: { where: { isLocked: true } } },
        })
        : Promise.resolve(null),
    ]);
    if (sourceVersionId && !sourceVersion) throw new Error("Source timetable version not found for these settings.");
    let lastProgress = 10;
    const generationInput = {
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
      lockedEntries: sourceVersion?.entries ?? [],
      onProgress: async (visitedNodes) => {
        const progress = Math.min(75, 10 + Math.floor((visitedNodes / 250000) * 65));
        if (progress > lastProgress) {
          lastProgress = progress;
          await prisma.timetableGenerationJob.update({ where: { jobId }, data: { progress } });
        }
      },
    };
    const result = await generateTimetable(generationInput);
    if (!result.success) {
      await prisma.timetableGenerationJob.update({
        where: { jobId },
        data: { status: "FAILED", progress: 100, result: { errors: result.errors }, error: result.errors.join(" ") },
      });
      return;
    }

    const [freshSettings, freshTeachers, freshRooms] = await Promise.all([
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
        },
      }),
      prisma.teacher.findMany({ where: { schoolId }, include: { subjectQualifications: true } }),
      prisma.room.findMany({ where: { schoolId } }),
    ]);
    if (!freshSettings) throw new Error("Timetable settings changed or were removed during generation.");
    const currentInput = {
      workingDays: freshSettings.workingDays,
      periods: freshSettings.periods,
      requirements: freshSettings.requirements.map((requirement) => ({
        ...requirement,
        classSize: requirement.class._count.students,
      })),
      teachers: freshTeachers.map((teacher) => ({
        id: teacher.id,
        subjectIds: teacher.subjectQualifications.map((qualification) => qualification.subjectId),
      })),
      rooms: freshRooms,
      availability: freshSettings.teacherAvailability,
      teacherRules: freshSettings.teacherRules,
      lockedEntries: sourceVersion?.entries ?? [],
    };
    const tenantErrors = freshSettings.requirements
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
    const finalErrors = [...tenantErrors, ...validateTimetable(currentInput, result.entries)];
    if (finalErrors.length) {
      await prisma.timetableGenerationJob.update({
        where: { jobId },
        data: { status: "FAILED", progress: 100, result: { errors: finalErrors }, error: finalErrors.join(" ") },
      });
      return;
    }

    await prisma.timetableGenerationJob.update({ where: { jobId }, data: { progress: 80 } });
    const saved = await prisma.$transaction(async (tx) => {
      const currentSettings = await tx.timetableSettings.findFirst({
        where: { id: settingsId, schoolId },
        include: { term: { select: { isLocked: true } } },
      });
      if (!currentSettings || currentSettings.term.isLocked) {
        throw new Error("Timetable settings are unavailable or the term has been locked.");
      }
      const generatedAt = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "UTC",
      }).format(new Date());
      const version = await tx.timetableVersion.create({
        data: {
          settingsId,
          name: `Generated ${generatedAt}`,
          createdById: requestedById,
        },
      });
      if (result.entries.length) {
        await tx.timetableEntry.createMany({
          data: result.entries.map((entry) => ({ ...entry, versionId: version.id })),
        });
      }
      await tx.timetableGenerationJob.update({
        where: { jobId },
        data: {
          status: "COMPLETED",
          progress: 100,
          versionId: version.id,
          result: { entryCount: result.entries.length, visitedNodes: result.visitedNodes },
        },
      });
      return version;
    });
    return saved;
  } catch (err) {
    try {
      await prisma.timetableGenerationJob.update({
        where: { jobId },
        data: { status: "FAILED", progress: 100, error: err.message },
      });
    } catch (updateError) {
      logger.error("Failed to persist timetable generation failure", {
        jobId,
        error: err.message,
        updateError: updateError.message,
      });
    }
  }
};

const validateGenerationRequest = (settings) => {
  const errors = [];
  const workingDays = [...new Set((settings.workingDays ?? []).map(Number))];
  const periods = settings.periods ?? [];
  const requirements = settings.requirements ?? [];
  const teachingPeriods = periods.filter((period) => !period.isBreak);
  if (!workingDays.length) errors.push("Configure at least one working day before generating.");
  if (!teachingPeriods.length) errors.push("Configure at least one teaching period before generating.");
  if (!requirements.length) {
    errors.push("Add at least one weekly class/subject requirement before generating.");
    return errors;
  }
  if (!workingDays.length || !teachingPeriods.length) return errors;

  const weeklyCapacity = workingDays.length * teachingPeriods.length;
  const classLoad = new Map();
  for (const requirement of requirements) {
    const classId = Number(requirement.classId);
    const classLabel = requirement.class?.name ?? `Class ${classId}`;
    const subjectLabel = requirement.subject?.name ?? `Subject ${requirement.subjectId}`;
    const lessons = Number(requirement.lessonsPerWeek);
    const dailyLimit = Number(requirement.maxLessonsPerDay ?? 2);
    if (!Number.isInteger(lessons) || lessons < 1) {
      errors.push(`${classLabel}: ${subjectLabel} must have at least one weekly lesson.`);
      continue;
    }
    if (requirement.requiresDoublePeriod && lessons < 2) {
      errors.push(`${classLabel}: ${subjectLabel} needs at least two weekly lessons to form a double period.`);
    }
    if (Number.isInteger(dailyLimit) && dailyLimit > 0 && lessons > dailyLimit * workingDays.length) {
      errors.push(
        `${classLabel}: ${subjectLabel} needs ${lessons} weekly lessons, but a daily limit of ${dailyLimit} across ${workingDays.length} days only allows ${dailyLimit * workingDays.length}.`,
      );
    }
    const current = classLoad.get(classId) ?? { label: classLabel, lessons: 0 };
    current.lessons += lessons;
    if (requirement.class?.name) current.label = requirement.class.name;
    classLoad.set(classId, current);
  }
  for (const { label, lessons } of classLoad.values()) {
    if (lessons > weeklyCapacity) {
      errors.push(
        `${label}: ${lessons} weekly lessons exceed the ${weeklyCapacity} available periods (${workingDays.length} days × ${teachingPeriods.length} periods).`,
      );
    }
  }
  return errors;
};

export const createGenerationJob = async (req, res) => {
  try {
    const settingsId = Number(req.body.settingsId);
    const sourceVersionId = req.body.sourceVersionId == null ? null : Number(req.body.sourceVersionId);
    if (!Number.isInteger(settingsId) || settingsId < 1 ||
        (sourceVersionId != null && (!Number.isInteger(sourceVersionId) || sourceVersionId < 1))) {
      return error(res, "Valid settingsId and optional sourceVersionId are required", 400);
    }
    const settings = await prisma.timetableSettings.findFirst({
      where: { id: settingsId, schoolId: req.user.schoolId },
      include: {
        term: { select: { isLocked: true } },
        periods: { orderBy: { orderIndex: "asc" } },
        requirements: {
          include: {
            class: { select: { id: true, name: true } },
            subject: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!settings) return error(res, "Timetable settings not found", 404);
    if (settings.term.isLocked) return error(res, "Cannot generate a timetable for a locked term", 400);
    const readinessErrors = validateGenerationRequest(settings);
    if (readinessErrors.length) return error(res, readinessErrors.join(" "), 400);
    const job = await prisma.timetableGenerationJob.create({
      data: { settingsId, requestedById: req.user.id },
      select: { jobId: true, status: true, progress: true, createdAt: true },
    });
    setImmediate(() => {
      runGenerationJob(job.jobId, settingsId, req.user.schoolId, req.user.id, sourceVersionId);
    });
    return res.status(202).json({ success: true, message: "Timetable generation started", data: job });
  } catch (err) {
    return error(res, err.message);
  }
};

export const getGenerationJob = async (req, res) => {
  try {
    const job = await prisma.timetableGenerationJob.findFirst({
      where: {
        jobId: req.params.jobId,
        settings: { schoolId: req.user.schoolId },
      },
      include: {
        version: {
          include: {
            entries: {
              include: { class: true, subject: true, teacher: true, period: true, room: true },
              orderBy: [{ day: "asc" }, { period: { orderIndex: "asc" } }],
            },
          },
        },
      },
    });
    if (!job) return error(res, "Generation job not found", 404);
    return success(res, job, "Generation job fetched");
  } catch (err) {
    return error(res, err.message);
  }
};
