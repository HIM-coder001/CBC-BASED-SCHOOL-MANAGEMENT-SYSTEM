const keyOf = (...parts) => parts.join(":");

const isAvailable = (availability, teacherId, day, periodId) => {
  const record = availability.get(keyOf(teacherId, day, periodId));
  return !record || record.status !== "UNAVAILABLE";
};

const hasQualification = (teacher, subjectId) =>
  (teacher.subjectIds ?? []).some((id) => Number(id) === Number(subjectId));

const makeSessions = (requirement, count) => {
  const sessions = [];
  let remaining = count;
  if (requirement.requiresDoublePeriod) {
    while (remaining >= 2) {
      sessions.push({ length: 2 });
      remaining -= 2;
    }
  }
  while (remaining > 0) {
    sessions.push({ length: 1 });
    remaining -= 1;
  }
  return sessions;
};

const canPlace = (candidate, session, state, requirement) => {
  const { classId, teacherId, roomId, day, periodIds } = candidate;
  const teacher = state.teacherById.get(Number(teacherId));
  const teacherRule = state.ruleByTeacher.get(Number(teacherId));
  const dayLoad = state.subjectDayLoad.get(keyOf(classId, requirement.subjectId, day)) ?? 0;
  if (dayLoad + periodIds.length > Number(requirement.maxLessonsPerDay ?? 2)) return false;
  if (teacherRule?.maxPeriodsPerDay != null &&
      (state.teacherDayLoad.get(keyOf(teacherId, day)) ?? 0) + periodIds.length > teacherRule.maxPeriodsPerDay) return false;
  if (teacherRule?.maxPeriodsPerWeek != null &&
      (state.teacherWeekLoad.get(Number(teacherId)) ?? 0) + periodIds.length > teacherRule.maxPeriodsPerWeek) return false;

  for (const periodId of periodIds) {
    if (state.classOccupancy.has(keyOf(classId, day, periodId)) ||
        state.teacherOccupancy.has(keyOf(teacherId, day, periodId)) ||
        (roomId != null && state.roomOccupancy.has(keyOf(roomId, day, periodId))) ||
        !isAvailable(state.availability, teacherId, day, periodId)) {
      return false;
    }
  }
  return teacher && session.length === periodIds.length;
};

const place = (candidate, requirement, state, entries) => {
  const { classId, subjectId } = requirement;
  const { teacherId, roomId, day, periodIds } = candidate;
  for (let index = 0; index < periodIds.length; index += 1) {
    const periodId = periodIds[index];
    state.classOccupancy.add(keyOf(classId, day, periodId));
    state.teacherOccupancy.add(keyOf(teacherId, day, periodId));
    if (roomId != null) state.roomOccupancy.add(keyOf(roomId, day, periodId));
    entries.push({
      classId,
      subjectId,
      teacherId,
      roomId: roomId ?? null,
      periodId,
      day,
      isLocked: false,
      isDoubleStart: periodIds.length === 2 && index === 0,
    });
  }
  state.subjectDayLoad.set(
    keyOf(classId, subjectId, day),
    (state.subjectDayLoad.get(keyOf(classId, subjectId, day)) ?? 0) + periodIds.length,
  );
  state.teacherDayLoad.set(
    keyOf(teacherId, day),
    (state.teacherDayLoad.get(keyOf(teacherId, day)) ?? 0) + periodIds.length,
  );
  state.teacherWeekLoad.set(
    Number(teacherId),
    (state.teacherWeekLoad.get(Number(teacherId)) ?? 0) + periodIds.length,
  );
};

const remove = (candidate, requirement, state, entries) => {
  const { classId, subjectId } = requirement;
  const { teacherId, roomId, day, periodIds } = candidate;
  for (const periodId of periodIds) {
    state.classOccupancy.delete(keyOf(classId, day, periodId));
    state.teacherOccupancy.delete(keyOf(teacherId, day, periodId));
    if (roomId != null) state.roomOccupancy.delete(keyOf(roomId, day, periodId));
    entries.pop();
  }
  const subjectKey = keyOf(classId, subjectId, day);
  const teacherDayKey = keyOf(teacherId, day);
  state.subjectDayLoad.set(subjectKey, state.subjectDayLoad.get(subjectKey) - periodIds.length);
  state.teacherDayLoad.set(teacherDayKey, state.teacherDayLoad.get(teacherDayKey) - periodIds.length);
  state.teacherWeekLoad.set(
    Number(teacherId),
    state.teacherWeekLoad.get(Number(teacherId)) - periodIds.length,
  );
};

const scoreCandidate = (candidate, requirement, state) => {
  const availability = candidate.periodIds.reduce((score, periodId) => {
    const status = state.availability.get(keyOf(candidate.teacherId, candidate.day, periodId))?.status;
    return score + (status === "PREFERRED" ? -4 : 0);
  }, 0);
  const dayLoad = state.subjectDayLoad.get(
    keyOf(candidate.classId, requirement.subjectId, candidate.day),
  ) ?? 0;
  const teacherLoad = state.teacherDayLoad.get(keyOf(candidate.teacherId, candidate.day)) ?? 0;
  return availability + (dayLoad * 3) + teacherLoad;
};

const buildCandidates = (requirement, session, context, state) => {
  const qualified = context.teachers.filter((teacher) =>
    (!requirement.assignedTeacherId || Number(teacher.id) === Number(requirement.assignedTeacherId)) &&
    hasQualification(teacher, requirement.subjectId),
  );
  const candidates = [];
  for (const teacher of qualified) {
    for (const day of context.workingDays) {
      for (let index = 0; index <= context.periods.length - session.length; index += 1) {
        const periodWindow = context.periods.slice(index, index + session.length);
        if (periodWindow.some((period, offset) =>
          offset > 0 && period.orderIndex !== periodWindow[offset - 1].orderIndex + 1
        )) continue;
        const periodIds = periodWindow.map((period) => Number(period.id));
        if (periodIds.some((periodId) => !isAvailable(state.availability, teacher.id, day, periodId))) continue;

        const matchingRooms = requirement.preferredRoomType
          ? context.rooms.filter((room) =>
            room.type === requirement.preferredRoomType &&
            (room.capacity == null || requirement.classSize == null ||
              Number(room.capacity) >= Number(requirement.classSize))
          )
          : [null];
        for (const room of matchingRooms) {
          candidates.push({
            classId: Number(requirement.classId),
            teacherId: Number(teacher.id),
            roomId: room?.id ?? null,
            day: Number(day),
            periodIds,
          });
        }
      }
    }
  }
  return candidates;
};

const createState = ({ teachers, availability, teacherRules }) => ({
  teachers,
  teacherById: new Map(teachers.map((teacher) => [Number(teacher.id), teacher])),
  availability: new Map(availability.map((record) => [
    keyOf(record.teacherId, record.day, record.periodId),
    record,
  ])),
  ruleByTeacher: new Map(teacherRules.map((rule) => [Number(rule.teacherId), rule])),
  classOccupancy: new Set(),
  teacherOccupancy: new Set(),
  roomOccupancy: new Set(),
  subjectDayLoad: new Map(),
  teacherDayLoad: new Map(),
  teacherWeekLoad: new Map(),
});

export function validateTimetable(input, entries) {
  const errors = [];
  const workingDays = new Set((input.workingDays ?? []).map(Number));
  const periods = (input.periods ?? []).filter((period) => !period.isBreak).slice()
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const periodById = new Map(periods.map((period) => [Number(period.id), period]));
  const teacherById = new Map((input.teachers ?? []).map((teacher) => [Number(teacher.id), teacher]));
  const roomById = new Map((input.rooms ?? []).map((room) => [Number(room.id), room]));
  const requirementByKey = new Map((input.requirements ?? []).map((requirement) => [
    keyOf(requirement.classId, requirement.subjectId),
    requirement,
  ]));
  const availability = new Map((input.availability ?? []).map((record) => [
    keyOf(record.teacherId, record.day, record.periodId),
    record,
  ]));
  const teacherRules = new Map((input.teacherRules ?? []).map((rule) => [Number(rule.teacherId), rule]));
  const classOccupancy = new Set();
  const teacherOccupancy = new Set();
  const roomOccupancy = new Set();
  const countByRequirement = new Map();
  const dailyClassLoad = new Map();
  const dailyTeacherLoad = new Map();
  const weeklyTeacherLoad = new Map();
  const entryBySlot = new Map();

  for (const entry of entries) {
    const requirement = requirementByKey.get(keyOf(entry.classId, entry.subjectId));
    const teacher = teacherById.get(Number(entry.teacherId));
    const period = periodById.get(Number(entry.periodId));
    const day = Number(entry.day);
    if (!requirement) {
      errors.push(`Class ${entry.classId} has an unconfigured subject ${entry.subjectId}.`);
      continue;
    }
    if (!teacher || !hasQualification(teacher, entry.subjectId) ||
        (requirement.assignedTeacherId && Number(requirement.assignedTeacherId) !== Number(entry.teacherId))) {
      errors.push(`Teacher ${entry.teacherId} is not qualified or assigned for subject ${entry.subjectId}.`);
    }
    if (!period || !workingDays.has(day)) {
      errors.push(`Class ${entry.classId} is scheduled outside configured working periods.`);
      continue;
    }
    const slotKey = keyOf(day, entry.periodId);
    const classKey = keyOf(entry.classId, day, entry.periodId);
    const teacherKey = keyOf(entry.teacherId, day, entry.periodId);
    if (classOccupancy.has(classKey)) errors.push(`Class ${entry.classId} has a period conflict on day ${day}.`);
    if (teacherOccupancy.has(teacherKey)) errors.push(`Teacher ${entry.teacherId} has a period conflict on day ${day}.`);
    classOccupancy.add(classKey);
    teacherOccupancy.add(teacherKey);
    entryBySlot.set(`${entry.classId}:${entry.subjectId}:${slotKey}`, entry);

    const loadKey = keyOf(entry.classId, entry.subjectId, day);
    dailyClassLoad.set(loadKey, (dailyClassLoad.get(loadKey) ?? 0) + 1);
    const teacherDayKey = keyOf(entry.teacherId, day);
    dailyTeacherLoad.set(teacherDayKey, (dailyTeacherLoad.get(teacherDayKey) ?? 0) + 1);
    weeklyTeacherLoad.set(Number(entry.teacherId), (weeklyTeacherLoad.get(Number(entry.teacherId)) ?? 0) + 1);
    const requirementKey = keyOf(entry.classId, entry.subjectId);
    countByRequirement.set(requirementKey, (countByRequirement.get(requirementKey) ?? 0) + 1);
    if (availability.get(keyOf(entry.teacherId, day, entry.periodId))?.status === "UNAVAILABLE") {
      errors.push(`Teacher ${entry.teacherId} is unavailable for period ${entry.periodId} on day ${day}.`);
    }
    if (entry.roomId != null) {
      const room = roomById.get(Number(entry.roomId));
      if (!room ||
          (requirement.preferredRoomType && room.type !== requirement.preferredRoomType) ||
          (room.capacity != null && requirement.classSize != null &&
            Number(room.capacity) < Number(requirement.classSize))) {
        errors.push(`Room ${entry.roomId} does not meet the requirement for class ${entry.classId}.`);
      }
      const roomKey = keyOf(entry.roomId, day, entry.periodId);
      if (roomOccupancy.has(roomKey)) errors.push(`Room ${entry.roomId} has a period conflict on day ${day}.`);
      roomOccupancy.add(roomKey);
    } else if (requirement.preferredRoomType) {
      errors.push(`Class ${entry.classId} requires a ${requirement.preferredRoomType} room.`);
    }
  }

  for (const requirement of input.requirements ?? []) {
    const requirementKey = keyOf(requirement.classId, requirement.subjectId);
    const count = countByRequirement.get(requirementKey) ?? 0;
    if (count !== Number(requirement.lessonsPerWeek)) {
      errors.push(`Class ${requirement.classId}, subject ${requirement.subjectId} has ${count} of ${requirement.lessonsPerWeek} required weekly periods.`);
    }
    let doubleStarts = 0;
    for (const entry of entries.filter((item) =>
      Number(item.classId) === Number(requirement.classId) &&
      Number(item.subjectId) === Number(requirement.subjectId) &&
      item.isDoubleStart
    )) {
      doubleStarts += 1;
      const index = periods.findIndex((period) => Number(period.id) === Number(entry.periodId));
      const period = periodById.get(Number(entry.periodId));
      const nextPeriod = periods[index + 1];
      const continuation = nextPeriod && entryBySlot.get(
        `${entry.classId}:${entry.subjectId}:${keyOf(entry.day, nextPeriod.id)}`,
      );
      if (!requirement.requiresDoublePeriod || !nextPeriod ||
          Number(nextPeriod.orderIndex) !== Number(period.orderIndex) + 1 ||
          !continuation || Number(continuation.teacherId) !== Number(entry.teacherId) ||
          (continuation.roomId ?? null) !== (entry.roomId ?? null) || continuation.isDoubleStart) {
        errors.push(`Double period for class ${entry.classId}, subject ${entry.subjectId} is not a valid consecutive pair.`);
      }
    }
    const expectedDoubles = requirement.requiresDoublePeriod
      ? Math.floor(Number(requirement.lessonsPerWeek) / 2)
      : 0;
    if (doubleStarts !== expectedDoubles) {
      errors.push(`Class ${requirement.classId}, subject ${requirement.subjectId} does not meet its double-period requirement.`);
    }
  }

  for (const [loadKey, load] of dailyClassLoad) {
    const [classId, subjectId] = loadKey.split(":").map(Number);
    const requirement = requirementByKey.get(keyOf(classId, subjectId));
    if (load > Number(requirement.maxLessonsPerDay ?? 2)) {
      errors.push(`Class ${classId}, subject ${subjectId} exceeds its daily limit.`);
    }
  }
  for (const rule of input.teacherRules ?? []) {
    for (const [loadKey, load] of dailyTeacherLoad) {
      const [teacherId] = loadKey.split(":").map(Number);
      if (teacherId === Number(rule.teacherId) && rule.maxPeriodsPerDay != null && load > rule.maxPeriodsPerDay) {
        errors.push(`Teacher ${teacherId} exceeds the daily teaching limit.`);
      }
    }
    const weeklyLoad = weeklyTeacherLoad.get(Number(rule.teacherId)) ?? 0;
    if (rule.maxPeriodsPerWeek != null && weeklyLoad > rule.maxPeriodsPerWeek) {
      errors.push(`Teacher ${rule.teacherId} exceeds the weekly teaching limit.`);
    }
  }
  for (const locked of input.lockedEntries ?? []) {
    if (!entries.some((entry) =>
      entry.isLocked && Number(entry.classId) === Number(locked.classId) &&
      Number(entry.subjectId) === Number(locked.subjectId) &&
      Number(entry.teacherId) === Number(locked.teacherId) &&
      Number(entry.periodId) === Number(locked.periodId) &&
      Number(entry.day) === Number(locked.day) &&
      (entry.roomId ?? null) === (locked.roomId ?? null)
    )) errors.push(`Locked lesson for class ${locked.classId}, subject ${locked.subjectId} was not preserved.`);
  }

  return errors;
}

export async function generateTimetable(input) {
  const errors = [];
  const workingDays = [...new Set((input.workingDays ?? []).map(Number))].sort((a, b) => a - b);
  const periods = (input.periods ?? [])
    .filter((period) => !period.isBreak)
    .slice()
    .sort((a, b) => a.orderIndex - b.orderIndex);
  const requirements = input.requirements ?? [];
  const context = {
    workingDays,
    periods,
    teachers: input.teachers ?? [],
    rooms: input.rooms ?? [],
  };
  if (workingDays.length === 0 || workingDays.some((day) => day < 1 || day > 7)) {
    errors.push("Configure at least one valid working day (1-7).");
  }
  if (periods.length === 0 || periods.some((period) => !Number.isInteger(Number(period.id)))) {
    errors.push("Configure at least one valid teaching period.");
  }
  if (requirements.length === 0) errors.push("Add weekly class/subject requirements before generation.");
  for (const requirement of requirements) {
    if (!Number.isInteger(Number(requirement.lessonsPerWeek)) || requirement.lessonsPerWeek < 1) {
      errors.push(`Requirement ${requirement.id} must have at least one weekly lesson.`);
    }
    if (!Number.isInteger(Number(requirement.maxLessonsPerDay)) || requirement.maxLessonsPerDay < 1) {
      errors.push(`Requirement ${requirement.id} must have a positive daily lesson limit.`);
    }
    if (requirement.requiresDoublePeriod && Number(requirement.lessonsPerWeek) < 2) {
      errors.push(`Requirement ${requirement.id} needs at least two weekly lessons to form a double period.`);
    }
  }
  if (errors.length) return { success: false, entries: [], errors };

  const state = createState(input);
  const entries = [];
  const remaining = new Map(requirements.map((requirement) => [Number(requirement.id), Number(requirement.lessonsPerWeek)]));
  const requirementByKey = new Map(requirements.map((requirement) => [
    keyOf(requirement.classId, requirement.subjectId),
    requirement,
  ]));

  for (const locked of input.lockedEntries ?? []) {
    const requirement = requirementByKey.get(keyOf(locked.classId, locked.subjectId));
    const period = periods.find((item) => Number(item.id) === Number(locked.periodId));
    const teacher = state.teacherById.get(Number(locked.teacherId));
    if (!requirement || !period || !workingDays.includes(Number(locked.day)) ||
        !teacher || !hasQualification(teacher, locked.subjectId) ||
        (requirement.assignedTeacherId && Number(requirement.assignedTeacherId) !== Number(locked.teacherId)) ||
        !isAvailable(state.availability, locked.teacherId, locked.day, locked.periodId)) {
      errors.push(`Locked lesson for class ${locked.classId}, subject ${locked.subjectId} is invalid or has no qualified available teacher.`);
      continue;
    }
    const roomId = locked.roomId ?? null;
    if (roomId != null && !context.rooms.some((room) => Number(room.id) === Number(roomId))) {
      errors.push(`Locked lesson for class ${locked.classId}, subject ${locked.subjectId} references a room outside this school.`);
      continue;
    }
    if (requirement.preferredRoomType &&
        !context.rooms.some((room) => Number(room.id) === Number(roomId) && room.type === requirement.preferredRoomType)) {
      errors.push(`Locked lesson for class ${locked.classId}, subject ${locked.subjectId} needs a ${requirement.preferredRoomType} room.`);
      continue;
    }
    const candidate = {
      classId: Number(locked.classId),
      teacherId: Number(locked.teacherId),
      roomId: roomId == null ? null : Number(roomId),
      day: Number(locked.day),
      periodIds: [Number(locked.periodId)],
    };
    if (!canPlace(candidate, { length: 1 }, state, requirement)) {
      errors.push(`Locked lesson conflicts with another lesson or exceeds a daily/weekly limit.`);
      continue;
    }
    place(candidate, requirement, state, entries);
    entries[entries.length - 1].isLocked = true;
    entries[entries.length - 1].isDoubleStart = Boolean(locked.isDoubleStart);
    remaining.set(Number(requirement.id), remaining.get(Number(requirement.id)) - 1);
  }
  if (errors.length) return { success: false, entries: [], errors };

  const tasks = [];
  for (const requirement of requirements) {
    const remainingCount = remaining.get(Number(requirement.id));
    if (remainingCount < 0) {
      errors.push(`Locked lessons exceed the weekly load for class ${requirement.classId}, subject ${requirement.subjectId}.`);
      continue;
    }
    for (const session of makeSessions(requirement, remainingCount)) {
      tasks.push({ requirement, session });
    }
  }
  if (errors.length) return { success: false, entries: [], errors };

  const candidateCount = new Map();
  for (const task of tasks) {
    const candidates = buildCandidates(task.requirement, task.session, context, state);
    task.candidates = candidates;
    candidateCount.set(task, candidates.length);
    if (candidates.length === 0) {
      errors.push(`No qualified teacher, available period, or matching room can satisfy class ${task.requirement.classId}, subject ${task.requirement.subjectId}.`);
    }
  }
  if (errors.length) return { success: false, entries: [], errors };
  tasks.sort((a, b) => candidateCount.get(a) - candidateCount.get(b));

  let visited = 0;
  const maxSearchNodes = input.maxSearchNodes ?? 250000;
  const search = async (taskIndex) => {
    if (taskIndex === tasks.length) return true;
    if (++visited > maxSearchNodes) return false;
    if (visited % 1000 === 0) {
      await input.onProgress?.(visited);
      await new Promise((resolve) => setImmediate(resolve));
    }
    const { requirement, session, candidates } = tasks[taskIndex];
    for (const candidate of candidates.slice().sort((a, b) =>
      scoreCandidate(a, requirement, state) - scoreCandidate(b, requirement, state),
    )) {
      if (!canPlace(candidate, session, state, requirement)) continue;
      place(candidate, requirement, state, entries);
      if (await search(taskIndex + 1)) return true;
      remove(candidate, requirement, state, entries);
    }
    return false;
  };

  if (!await search(0)) {
    return {
      success: false,
      entries: [],
      errors: [visited > maxSearchNodes
        ? "Generation search limit reached. Reduce the workload or add teacher availability/assignment details, then retry."
        : "The configured weekly loads cannot fit without a class, teacher, room, availability, or workload conflict."],
    };
  }

  const sortedEntries = entries.sort((a, b) =>
      a.day - b.day || periods.findIndex((period) => Number(period.id) === a.periodId) -
        periods.findIndex((period) => Number(period.id) === b.periodId) ||
        a.classId - b.classId,
    );
  const validationErrors = validateTimetable(input, sortedEntries);
  if (validationErrors.length) return { success: false, entries: [], errors: validationErrors };
  return {
    success: true,
    entries: sortedEntries,
    errors: [],
    visitedNodes: visited,
  };
}
