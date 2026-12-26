import test from "node:test";
import assert from "node:assert/strict";
import {
  ALL_GRADES,
  CBC_BANDS,
  CBC_CORE_COMPETENCIES,
  SENIOR_PATHWAYS,
  bandForGrade,
  formatGradeLabel,
  formatPathwayLabel,
  gradeRank,
  isKnownGrade,
  isSeniorGrade,
  normalizeGrade,
  normalizePathway,
} from "../src/data/cbcLevels.js";
import { CBC_CURRICULUM } from "../src/data/cbcCurriculum.js";
import {
  filterLearningAreasByGrade,
  orderLearningAreas,
} from "../src/utils/kjsea.js";
import { syncCurriculumCatalog } from "../src/utils/cbcCatalog.js";

test("CBC bands cover Pre-Primary through Senior School with expected grade labels", () => {
  assert.deepEqual(CBC_BANDS.map((band) => band.key), [
    "PRE_PRIMARY",
    "LOWER_PRIMARY",
    "UPPER_PRIMARY",
    "JUNIOR_SCHOOL",
    "SENIOR_SCHOOL",
  ]);
  assert.deepEqual(CBC_BANDS.map((band) => band.grades), [
    ["PP1", "PP2"],
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
    ["10", "11", "12"],
  ]);
  assert.equal(CBC_BANDS[0].areaLabel, "Activity Areas");
  assert.equal(CBC_BANDS[4].label, "Senior School");
  assert.equal(ALL_GRADES.length, 14);
  assert.equal(CBC_CORE_COMPETENCIES.length, 7);
  assert.deepEqual(SENIOR_PATHWAYS.map((pathway) => pathway.key), [
    "STEM",
    "SOCIAL_SCIENCES",
    "ARTS_SPORTS_SCIENCE",
  ]);
});

test("grade normalization handles legacy labels and ordering", () => {
  assert.equal(normalizeGrade("Grade 4"), "4");
  assert.equal(normalizeGrade("04"), "4");
  assert.equal(normalizeGrade("pp 1"), "PP1");
  assert.equal(normalizeGrade("Pre-Primary 2"), "PP2");
  assert.equal(normalizeGrade("PP2"), "PP2");
  assert.equal(normalizeGrade(""), "");
  assert.equal(bandForGrade("PP2").key, "PRE_PRIMARY");
  assert.equal(bandForGrade("Grade 3").key, "LOWER_PRIMARY");
  assert.equal(bandForGrade("5").key, "UPPER_PRIMARY");
  assert.equal(bandForGrade("8").key, "JUNIOR_SCHOOL");
  assert.equal(bandForGrade("Grade 11").key, "SENIOR_SCHOOL");
  assert.equal(isKnownGrade("PP1"), true);
  assert.equal(isKnownGrade("13"), false);
  assert.equal(isSeniorGrade("Grade 10"), true);
  assert.equal(isSeniorGrade("Grade 9"), false);
  assert.equal(formatGradeLabel("PP1"), "PP1");
  assert.equal(formatGradeLabel("4"), "Grade 4");
  assert.equal(formatGradeLabel(""), "Unassigned");
  assert.ok(gradeRank("PP1") < gradeRank("1"));
  assert.ok(gradeRank("9") < gradeRank("Grade 10"));
  assert.equal(gradeRank("unknown"), 999);
});

test("pathway normalization accepts aliases and rejects unknown values", () => {
  assert.equal(normalizePathway("stem"), "STEM");
  assert.equal(normalizePathway("Science"), "STEM");
  assert.equal(normalizePathway("Social Sciences"), "SOCIAL_SCIENCES");
  assert.equal(normalizePathway("social science"), "SOCIAL_SCIENCES");
  assert.equal(normalizePathway("Arts & Sports Science"), "ARTS_SPORTS_SCIENCE");
  assert.equal(normalizePathway("arts and sports science"), "ARTS_SPORTS_SCIENCE");
  assert.equal(normalizePathway(""), null);
  assert.equal(normalizePathway("Business"), null);
  assert.equal(formatPathwayLabel("SOCIAL_SCIENCES"), "Social Sciences");
  assert.equal(formatPathwayLabel("unknown"), null);
});

test("full CBC curriculum has expected areas for every band and pathway", () => {
  const byGrade = new Map();
  for (const area of CBC_CURRICULUM) {
    byGrade.set(area.grade, (byGrade.get(area.grade) ?? 0) + 1);
  }
  assert.equal(CBC_CURRICULUM.length, 190);
  assert.equal(byGrade.get("PP1"), 5);
  assert.equal(byGrade.get("PP2"), 5);
  for (const grade of ["1", "2", "3"]) assert.equal(byGrade.get(grade), 7, `grade ${grade}`);
  for (const grade of ["4", "5", "6"]) assert.equal(byGrade.get(grade), 8, `grade ${grade}`);
  for (const grade of ["7", "8", "9"]) assert.equal(byGrade.get(grade), 9, `grade ${grade}`);
  for (const grade of ["10", "11", "12"]) assert.equal(byGrade.get(grade), 36, `grade ${grade}`);

  for (const area of CBC_CURRICULUM) {
    assert.ok(area.strands.length > 0, `${area.grade} ${area.name} has strands`);
    const band = bandForGrade(area.grade);
    assert.equal(area.level, band.key);
    if (band.key !== "SENIOR_SCHOOL") assert.equal(area.pathway, null);
  }

  const juniorNames = [...new Set(
    CBC_CURRICULUM.filter((area) => area.grade === "9").map((area) => area.name)
  )];
  assert.deepEqual(juniorNames.slice().sort(), [
    "Agriculture & Nutrition",
    "Creative Arts & Sports",
    "English",
    "Integrated Science",
    "Kiswahili / KSL",
    "Mathematics",
    "Pre-Technical Studies",
    "Religious Education",
    "Social Studies",
  ]);

  const senior = CBC_CURRICULUM.filter((area) => area.grade === "10");
  const core = senior.filter((area) => area.pathway === null);
  assert.equal(core.length, 6);
  const pathwayCounts = senior.reduce((counts, area) => {
    if (area.pathway) counts[area.pathway] = (counts[area.pathway] ?? 0) + 1;
    return counts;
  }, {});
  assert.deepEqual(pathwayCounts, {
    STEM: 13,
    SOCIAL_SCIENCES: 9,
    ARTS_SPORTS_SCIENCE: 8,
  });

  const keys = CBC_CURRICULUM.map((area) => `${area.grade}|${area.name.toLowerCase()}|${area.pathway ?? ""}`);
  assert.equal(new Set(keys).size, CBC_CURRICULUM.length);
});

test("senior learning areas filter by class pathway and keep core subjects", () => {
  const areas = [
    { id: 1, name: "English", grade: "10", pathway: null },
    { id: 2, name: "Biology", grade: "10", pathway: "STEM" },
    { id: 3, name: "History", grade: "10", pathway: "SOCIAL_SCIENCES" },
    { id: 4, name: "Sports Science", grade: "10", pathway: "ARTS_SPORTS_SCIENCE" },
    { id: 5, name: "Physics", grade: "Grade 10", pathway: "stem" },
    { id: 6, name: "Grade 9 Maths", grade: "9", pathway: null },
  ];

  assert.deepEqual(
    filterLearningAreasByGrade(areas, "Grade 10", "STEM").map((area) => area.id),
    [1, 2, 5]
  );
  assert.deepEqual(
    filterLearningAreasByGrade(areas, "10", null).map((area) => area.id),
    [1]
  );
  assert.deepEqual(
    filterLearningAreasByGrade(areas, "Grade 10", "SOCIAL_SCIENCES").map((area) => area.id),
    [1, 3]
  );
  assert.deepEqual(
    filterLearningAreasByGrade(areas, "10", "unknown").map((area) => area.id),
    [1]
  );
  assert.deepEqual(
    filterLearningAreasByGrade(areas, "Grade 4", "STEM").map((area) => area.id),
    []
  );
});

test("non-senior learning areas match legacy grade formats and ignore pathway", () => {
  const areas = [
    { id: 1, name: "English", grade: "4", pathway: "STEM" },
    { id: 2, name: "Science", grade: "Grade 5", pathway: null },
    { id: 3, name: "Mathematics", grade: "5", pathway: null },
  ];
  assert.deepEqual(
    filterLearningAreasByGrade(areas, "5", "STEM").map((area) => area.id),
    [2, 3]
  );
  assert.deepEqual(filterLearningAreasByGrade(areas, "", "STEM"), []);
});

test("senior learning areas order core first, then pathways", () => {
  const ordered = orderLearningAreas([
    { id: 1, grade: "10", pathway: "ARTS_SPORTS_SCIENCE" },
    { id: 2, grade: "10", pathway: "SOCIAL_SCIENCES" },
    { id: 3, grade: "10", pathway: null },
    { id: 4, grade: "10", pathway: "STEM" },
    { id: 5, grade: "10", pathway: null },
  ]);
  assert.deepEqual(ordered.map((area) => area.id), [3, 5, 4, 2, 1]);
});

const createFakeDb = () => {
  let nextId = 1;
  const state = { areas: [] };

  const makeSubStrands = (names = []) =>
    names.map((name) => ({ id: nextId++, name }));

  const makeStrand = (data, areaId) => {
    const subStrands = makeSubStrands(data.subStrands?.create?.map((sub) => sub.name));
    return { id: nextId++, name: data.name, learningAreaId: areaId, subStrands };
  };

  return {
    state,
    learningArea: {
      findMany: async () => state.areas,
      count: async () => state.areas.length,
      create: async ({ data }) => {
        const area = {
          id: nextId++,
          name: data.name,
          grade: data.grade,
          level: data.level ?? null,
          pathway: data.pathway ?? null,
          strands: [],
        };
        for (const strandData of data.strands?.create ?? []) {
          area.strands.push(makeStrand(strandData, area.id));
        }
        state.areas.push(area);
        return area;
      },
      update: async ({ where, data }) => {
        const area = state.areas.find((item) => item.id === where.id);
        Object.assign(area, data);
        return area;
      },
    },
    strand: {
      create: async ({ data }) => {
        const area = state.areas.find((item) => item.id === data.learningAreaId);
        const strand = makeStrand(data, area.id);
        area.strands.push(strand);
        return strand;
      },
    },
    subStrand: {
      createMany: async ({ data }) => {
        for (const row of data) {
          const parent = state.areas
            .flatMap((area) => area.strands)
            .find((strand) => strand.id === row.strandId);
          parent.subStrands.push({ id: nextId++, name: row.name });
        }
        return { count: data.length };
      },
    },
  };
};

test("catalog sync is idempotent and preserves legacy learning area IDs and content", async () => {
  const db = createFakeDb();
  const legacySource = CBC_CURRICULUM.find(
    (area) => area.grade === "9" && area.name === "Pre-Technical Studies"
  );
  const firstStrand = legacySource.strands[0];
  const preservedSubStrand = firstStrand.subStrands[0];

  db.state.areas.push({
    id: 900,
    name: "Pre-Technical and Pre-Career Education",
    grade: "9",
    level: null,
    pathway: null,
    strands: [
      {
        id: 901,
        name: firstStrand.name,
        subStrands: [{ id: 902, name: preservedSubStrand }],
      },
    ],
  });

  const first = await syncCurriculumCatalog(db);
  assert.equal(first.catalogAreas, 190);
  assert.equal(first.areasAdded, 189);
  assert.ok(first.areasUpdated >= 1);
  assert.equal(first.totalAreas, 190);

  const migrated = db.state.areas.find((area) => area.id === 900);
  assert.equal(migrated.name, "Pre-Technical Studies");
  assert.equal(migrated.level, "JUNIOR_SCHOOL");
  assert.equal(migrated.pathway, null);
  const migratedStrand = migrated.strands.find((strand) => strand.id === 901);
  assert.ok(migratedStrand);
  assert.deepEqual(migratedStrand.subStrands[0], { id: 902, name: preservedSubStrand });
  assert.equal(
    migratedStrand.subStrands.filter((sub) => sub.name === preservedSubStrand).length,
    1
  );

  const second = await syncCurriculumCatalog(db);
  assert.deepEqual(
    {
      areasAdded: second.areasAdded,
      areasUpdated: second.areasUpdated,
      strandsAdded: second.strandsAdded,
      subStrandsAdded: second.subStrandsAdded,
      totalAreas: second.totalAreas,
    },
    { areasAdded: 0, areasUpdated: 0, strandsAdded: 0, subStrandsAdded: 0, totalAreas: 190 }
  );
});
