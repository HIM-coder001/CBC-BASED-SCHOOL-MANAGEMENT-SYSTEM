import test from "node:test";
import assert from "node:assert/strict";
import {
  KJSEA_LEVELS,
  KJSEA_MAX_POINTS,
  bandForScore,
  buildKjseaSummary,
  filterLearningAreasByGrade,
  isValidAssessmentScore,
  levelForPoints,
  normalizeGradeKey,
  pointsForScore,
} from "../src/utils/kjsea.js";

const assessment = (learningAreaName, score) => ({
  score,
  learningArea: { name: learningAreaName },
});

const legacySubStrandAssessment = (learningAreaName, score) => ({
  score,
  subStrand: {
    strand: {
      learningArea: { name: learningAreaName },
    },
  },
});

test("KJSEA levels match the KNEC eight-performance-level scale", () => {
  assert.deepEqual(
    KJSEA_LEVELS.map(({ code, min, max, points }) => ({ code, min, max, points })),
    [
      { code: "EE1", min: 90, max: 100, points: 8 },
      { code: "EE2", min: 75, max: 89, points: 7 },
      { code: "ME1", min: 58, max: 74, points: 6 },
      { code: "ME2", min: 41, max: 57, points: 5 },
      { code: "AE1", min: 31, max: 40, points: 4 },
      { code: "AE2", min: 21, max: 30, points: 3 },
      { code: "BE1", min: 11, max: 20, points: 2 },
      { code: "BE2", min: 0, max: 10, points: 1 },
    ]
  );
  assert.equal(KJSEA_MAX_POINTS, 72);
  assert.equal(pointsForScore("ME1"), 6);
  assert.equal(pointsForScore("EE2"), 7);
  assert.equal(pointsForScore("BE2"), 1);
  assert.equal(levelForPoints(6).code, "ME1");
});

test("legacy four-band scores remain valid and map to their band", () => {
  for (const score of ["EE", "ME", "AE", "BE"]) {
    assert.equal(isValidAssessmentScore(score), true);
  }
  assert.equal(isValidAssessmentScore("XX"), false);
  assert.equal(bandForScore("EE2"), "EE");
  assert.equal(bandForScore("ME2"), "ME");
  assert.equal(bandForScore("AE1"), "AE");
  assert.equal(bandForScore("BE1"), "BE");
});

test("buildKjseaSummary keeps the nine learning areas in KJSEA order", () => {
  const subjects = [
    ["English", "EE1"],
    ["Kiswahili", "EE2"],
    ["Mathematics", "ME1"],
    ["Integrated Science", "ME2"],
    ["Agriculture and Nutrition", "AE1"],
    ["Social Studies", "AE2"],
    ["Religious Education", "BE1"],
    ["Creative Arts and Sports", "BE2"],
    ["Pre-Technical and Pre-Career Education", "EE1"],
  ];
  const summary = buildKjseaSummary(subjects.map(([name, score]) => assessment(name, score)));

  assert.deepEqual(
    summary.subjects.map((subject) => [subject.name, subject.level?.code, subject.points]),
    [
      ["English", "EE1", 8],
      ["Kiswahili", "EE2", 7],
      ["Mathematics", "ME1", 6],
      ["Integrated Science", "ME2", 5],
      ["Agriculture", "AE1", 4],
      ["Social Studies", "AE2", 3],
      ["CRE", "BE1", 2],
      ["Creative Arts and Sports", "BE2", 1],
      ["Pre-Technical Studies", "EE1", 8],
    ]
  );
  assert.equal(summary.assessedCount, 9);
  assert.equal(summary.totalPoints, 44);
  assert.equal(summary.maxPoints, 72);
  assert.equal(summary.meanPoints.toFixed(2), "4.89");
  assert.equal(summary.meanLevel.code, "ME2");
});

test("multiple assessments in one learning area average and round to a valid level", () => {
  const summary = buildKjseaSummary([
    assessment("English", "EE1"),
    assessment("English", "EE2"),
    assessment("English", "ME1"),
  ]);
  const english = summary.subjects.find((subject) => subject.key === "english");
  assert.equal(english.assessmentCount, 3);
  assert.equal(english.meanPoints, 7);
  assert.equal(english.level.code, "EE2");
  assert.equal(english.points, 7);
  assert.equal(summary.totalPoints, 7);
  assert.equal(summary.assessedCount, 1);
  assert.equal(summary.subjects.find((subject) => subject.key === "mathematics").assessed, false);
});

test("all EE1 across nine learning areas totals 72 points", () => {
  const names = [
    "English",
    "Kiswahili",
    "Mathematics",
    "Integrated Science",
    "Agriculture",
    "Social Studies",
    "CRE",
    "Creative Arts and Sports",
    "Pre-Technical Studies",
  ];
  const summary = buildKjseaSummary(names.map((name) => assessment(name, "EE1")));
  assert.equal(summary.assessedCount, 9);
  assert.equal(summary.totalPoints, 72);
  assert.equal(summary.meanPoints, 8);
  assert.equal(summary.meanLevel.code, "EE1");
});

test("legacy sub-strand assessment shape still builds a KJSEA summary", () => {
  const summary = buildKjseaSummary([
    legacySubStrandAssessment("English", "EE1"),
    legacySubStrandAssessment("Mathematics", "BE1"),
  ]);
  assert.equal(summary.assessedCount, 2);
  assert.equal(summary.totalPoints, 10);
  assert.equal(summary.subjects.find((subject) => subject.key === "english").level.code, "EE1");
});

test("grade-based learning areas drive the summary and maximum points", () => {
  const learningAreas = [
    { id: 3, name: "Mathematics", grade: "1" },
    { id: 1, name: "English", grade: "1" },
    { id: 2, name: "Kiswahili", grade: "1" },
  ];
  const summary = buildKjseaSummary(
    [
      { score: "EE1", learningArea: { id: 1, name: "English", grade: "1" } },
      { score: "ME1", learningArea: { id: 2, name: "Kiswahili", grade: "1" } },
      { score: "AE1", learningArea: { id: 3, name: "Mathematics", grade: "1" } },
    ],
    { learningAreas }
  );

  assert.equal(summary.totalSubjects, 3);
  assert.equal(summary.maxPoints, 24);
  assert.equal(summary.totalPoints, 18);
  assert.equal(summary.assessedCount, 3);
  assert.deepEqual(
    summary.subjects.map((subject) => [subject.name, subject.points]),
    [
      ["English", 8],
      ["Kiswahili", 6],
      ["Mathematics", 4],
    ]
  );
});

test("unassessed grade learning areas remain listed and keep the grade maximum", () => {
  const learningAreas = [
    { id: 1, name: "English", grade: "1" },
    { id: 2, name: "Kiswahili", grade: "1" },
    { id: 3, name: "Mathematics", grade: "1" },
  ];
  const summary = buildKjseaSummary(
    [{ score: "EE1", learningArea: { id: 1, name: "English", grade: "1" } }],
    { learningAreas }
  );

  assert.equal(summary.totalSubjects, 3);
  assert.equal(summary.maxPoints, 24);
  assert.equal(summary.totalPoints, 8);
  assert.equal(summary.assessedCount, 1);
  assert.equal(summary.subjects.find((subject) => subject.key === "kiswahili").assessed, false);
});

test("grade 4-6 curriculum maps to eight learning areas and 64 points", () => {
  const learningAreas = [
    "Mathematics",
    "English",
    "Kiswahili",
    "Science and Technology",
    "Social Studies",
    "Religious Education",
    "Agriculture and Nutrition",
    "Creative Arts",
  ].map((name, index) => ({ id: index + 1, name, grade: "5" }));
  const summary = buildKjseaSummary(
    learningAreas.map((area) => ({
      score: "EE1",
      learningArea: { id: area.id, name: area.name, grade: area.grade },
    })),
    { learningAreas }
  );

  assert.equal(summary.totalSubjects, 8);
  assert.equal(summary.maxPoints, 64);
  assert.equal(summary.totalPoints, 64);
  assert.equal(summary.subjects.some((subject) => subject.key === "pre_technical"), false);
  assert.equal(summary.subjects.some((subject) => subject.name === "Integrated Science"), true);
});

test("non-KJSEA learning areas are included with their own names", () => {
  const learningAreas = [
    { id: 10, name: "Hygiene and Nutrition", grade: "1" },
    { id: 11, name: "English", grade: "1" },
  ];
  const summary = buildKjseaSummary(
    [
      { score: "BE2", learningArea: { id: 10, name: "Hygiene and Nutrition", grade: "1" } },
      { score: "EE2", learningArea: { id: 11, name: "English", grade: "1" } },
    ],
    { learningAreas }
  );

  assert.equal(summary.maxPoints, 16);
  assert.equal(summary.totalPoints, 8);
  assert.deepEqual(
    summary.subjects.map((subject) => [subject.name, subject.level?.code, subject.points]),
    [
      ["English", "EE2", 7],
      ["Hygiene and Nutrition", "BE2", 1],
    ]
  );
});

test("learning areas filter by normalized grade strings", () => {
  const catalog = [
    { id: 1, name: "English", grade: "1" },
    { id: 2, name: "English", grade: "Grade 2" },
    { id: 3, name: "General", grade: "" },
  ];
  assert.equal(normalizeGradeKey("Grade 1"), "1");
  assert.deepEqual(
    filterLearningAreasByGrade(catalog, "Grade 1").map((area) => area.id),
    [1, 3]
  );
  assert.deepEqual(filterLearningAreasByGrade(catalog, ""), []);
});
