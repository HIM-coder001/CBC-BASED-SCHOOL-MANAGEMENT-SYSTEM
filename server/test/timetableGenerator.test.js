import test from "node:test";
import assert from "node:assert/strict";
import { generateTimetable } from "../src/services/timetableGenerator.js";

const period = (id, orderIndex, isBreak = false) => ({ id, orderIndex, isBreak });
const requirement = (overrides = {}) => ({
  id: 1,
  classId: 10,
  subjectId: 20,
  lessonsPerWeek: 2,
  maxLessonsPerDay: 1,
  requiresDoublePeriod: false,
  assignedTeacherId: null,
  preferredRoomType: null,
  ...overrides,
});
const teacher = (overrides = {}) => ({ id: 30, subjectIds: [20], ...overrides });

test("schedules exact weekly load and skips break periods", async () => {
  const result = await generateTimetable({
    workingDays: [1, 2],
    periods: [period(1, 1), period(2, 2, true), period(3, 3)],
    requirements: [requirement()],
    teachers: [teacher()],
    availability: [],
    teacherRules: [],
    rooms: [],
  });

  assert.equal(result.success, true);
  assert.equal(result.entries.length, 2);
  assert.deepEqual(result.entries.map((entry) => entry.day).sort(), [1, 2]);
  assert.ok(result.entries.every((entry) => entry.periodId !== 2));
});

test("does not produce a partial schedule when the assignment is impossible", async () => {
  const result = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1)],
    requirements: [
      requirement({ id: 1, subjectId: 20, lessonsPerWeek: 1, maxLessonsPerDay: 1 }),
      requirement({ id: 2, subjectId: 21, lessonsPerWeek: 1, maxLessonsPerDay: 1 }),
    ],
    teachers: [teacher({ subjectIds: [20, 21] })],
    availability: [],
    teacherRules: [],
    rooms: [],
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.entries, []);
  assert.match(result.errors[0], /cannot fit/i);
});

test("rejects unqualified teachers and unavailable slots", async () => {
  const noQualifiedTeacher = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1)],
    requirements: [requirement({ lessonsPerWeek: 1, maxLessonsPerDay: 1 })],
    teachers: [teacher({ subjectIds: [21] })],
    availability: [],
    teacherRules: [],
    rooms: [],
  });
  const unavailable = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1)],
    requirements: [requirement({ lessonsPerWeek: 1, maxLessonsPerDay: 1 })],
    teachers: [teacher()],
    availability: [{ teacherId: 30, day: 1, periodId: 1, status: "UNAVAILABLE" }],
    teacherRules: [],
    rooms: [],
  });

  assert.equal(noQualifiedTeacher.success, false);
  assert.equal(unavailable.success, false);
  assert.deepEqual(noQualifiedTeacher.entries, []);
  assert.deepEqual(unavailable.entries, []);
});

test("cannot place a double lesson across a break", async () => {
  const result = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1), period(2, 2, true), period(3, 3)],
    requirements: [requirement({
      lessonsPerWeek: 2,
      maxLessonsPerDay: 2,
      requiresDoublePeriod: true,
    })],
    teachers: [teacher()],
    availability: [],
    teacherRules: [],
    rooms: [],
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.entries, []);
});

test("places double periods consecutively and marks only the first entry", async () => {
  const result = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1), period(2, 2)],
    requirements: [requirement({
      lessonsPerWeek: 2,
      maxLessonsPerDay: 2,
      requiresDoublePeriod: true,
    })],
    teachers: [teacher()],
    availability: [],
    teacherRules: [],
    rooms: [],
  });

  assert.equal(result.success, true);
  assert.deepEqual(result.entries.map((entry) => entry.isDoubleStart), [true, false]);
  assert.deepEqual(result.entries.map((entry) => entry.periodId), [1, 2]);
});

test("preserves locked entries while completing the remaining weekly load", async () => {
  const lockedEntry = {
    classId: 10,
    subjectId: 20,
    teacherId: 30,
    roomId: null,
    periodId: 1,
    day: 1,
    isLocked: true,
    isDoubleStart: false,
  };
  const result = await generateTimetable({
    workingDays: [1, 2],
    periods: [period(1, 1), period(2, 2)],
    requirements: [requirement({ lessonsPerWeek: 2, maxLessonsPerDay: 1 })],
    teachers: [teacher()],
    availability: [],
    teacherRules: [],
    rooms: [],
    lockedEntries: [lockedEntry],
  });

  assert.equal(result.success, true);
  assert.equal(result.entries.filter((entry) => entry.isLocked).length, 1);
  assert.deepEqual(result.entries.find((entry) => entry.isLocked), lockedEntry);
  assert.equal(result.entries.length, 2);
});

test("rejects a schedule that cannot satisfy room uniqueness", async () => {
  const result = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1)],
    requirements: [
      requirement({ id: 1, classId: 10, lessonsPerWeek: 1, maxLessonsPerDay: 1, preferredRoomType: "LAB" }),
      requirement({ id: 2, classId: 11, subjectId: 21, lessonsPerWeek: 1, maxLessonsPerDay: 1, preferredRoomType: "LAB" }),
    ],
    teachers: [teacher(), teacher({ id: 31, subjectIds: [21] })],
    availability: [],
    teacherRules: [],
    rooms: [{ id: 40, type: "LAB" }],
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.entries, []);
});

test("enforces teacher weekly workload limits", async () => {
  const result = await generateTimetable({
    workingDays: [1, 2],
    periods: [period(1, 1)],
    requirements: [requirement({ lessonsPerWeek: 2, maxLessonsPerDay: 1 })],
    teachers: [teacher()],
    availability: [],
    teacherRules: [{ teacherId: 30, maxPeriodsPerWeek: 1 }],
    rooms: [],
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.entries, []);
});

test("does not assign a room below the class capacity", async () => {
  const result = await generateTimetable({
    workingDays: [1],
    periods: [period(1, 1)],
    requirements: [requirement({
      lessonsPerWeek: 1,
      maxLessonsPerDay: 1,
      preferredRoomType: "LAB",
      classSize: 24,
    })],
    teachers: [teacher()],
    availability: [],
    teacherRules: [],
    rooms: [{ id: 40, type: "LAB", capacity: 20 }],
  });

  assert.equal(result.success, false);
  assert.deepEqual(result.entries, []);
});
