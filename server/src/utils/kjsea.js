import {
  isSeniorGrade,
  normalizeGradeKey as cbcNormalizeGradeKey,
  normalizePathway,
} from "../data/cbcLevels.js";

export const KJSEA_LEVELS = [
  { code: "EE1", band: "EE", bandLabel: "Exceeding Expectations", label: "Exceeding Expectations 1", points: 8, min: 90, max: 100 },
  { code: "EE2", band: "EE", bandLabel: "Exceeding Expectations", label: "Exceeding Expectations 2", points: 7, min: 75, max: 89 },
  { code: "ME1", band: "ME", bandLabel: "Meeting Expectations", label: "Meeting Expectations 1", points: 6, min: 58, max: 74 },
  { code: "ME2", band: "ME", bandLabel: "Meeting Expectations", label: "Meeting Expectations 2", points: 5, min: 41, max: 57 },
  { code: "AE1", band: "AE", bandLabel: "Approaching Expectations", label: "Approaching Expectations 1", points: 4, min: 31, max: 40 },
  { code: "AE2", band: "AE", bandLabel: "Approaching Expectations", label: "Approaching Expectations 2", points: 3, min: 21, max: 30 },
  { code: "BE1", band: "BE", bandLabel: "Below Expectations", label: "Below Expectations 1", points: 2, min: 11, max: 20 },
  { code: "BE2", band: "BE", bandLabel: "Below Expectations", label: "Below Expectations 2", points: 1, min: 0, max: 10 },
];

export const KJSEA_LEVEL_BY_CODE = Object.fromEntries(KJSEA_LEVELS.map((level) => [level.code, level]));
export const KJSEA_LEVEL_BY_POINTS = Object.fromEntries(KJSEA_LEVELS.map((level) => [level.points, level]));
export const KJSEA_LEVEL_CODES = KJSEA_LEVELS.map((level) => level.code);

export const isKjseaLevelCode = (score) => {
  const raw = String(score ?? "").trim().toUpperCase();
  return Boolean(KJSEA_LEVEL_BY_CODE[raw]);
};

// Legacy four-band scores map to the first sub-level of the same band.
export const LEGACY_SCORE_MAP = { EE: "EE1", ME: "ME1", AE: "AE1", BE: "BE1" };
export const VALID_ASSESSMENT_SCORES = [
  ...KJSEA_LEVELS.map((level) => level.code),
  ...Object.keys(LEGACY_SCORE_MAP),
];
export const ASSESSMENT_SCORE_VALUES = VALID_ASSESSMENT_SCORES;

const normalizeName = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const SUBJECT_DEFINITIONS = [
  { key: "english", name: "English", aliases: ["english", "english language"] },
  { key: "kiswahili", name: "Kiswahili", aliases: ["kiswahili", "kiswahili ksl", "kiswahili and ksl", "kenyan sign language"] },
  { key: "mathematics", name: "Mathematics", aliases: ["mathematics", "maths", "math"] },
  { key: "integrated_science", name: "Integrated Science", aliases: ["integrated science", "science and technology", "science"] },
  { key: "agriculture", name: "Agriculture", aliases: ["agriculture", "agriculture and nutrition"] },
  { key: "social_studies", name: "Social Studies", aliases: ["social studies"] },
  {
    key: "religious_education",
    name: "CRE",
    aliases: [
      "religious education",
      "cre",
      "christian religious education",
      "ire",
      "islamic religious education",
      "hre",
      "hindu religious education",
    ],
  },
  {
    key: "creative_arts_sports",
    name: "Creative Arts and Sports",
    aliases: ["creative arts and sports", "creative arts", "creative arts and sports science"],
  },
  {
    key: "pre_technical",
    name: "Pre-Technical Studies",
    aliases: [
      "pre technical studies",
      "pre technical and pre career education",
      "pre technical",
      "pretechnical studies",
      "pretechnical",
      "pre career education",
    ],
  },
];

export const KJSEA_SUBJECTS = SUBJECT_DEFINITIONS.map((subject) => ({
  key: subject.key,
  name: subject.name,
  aliasSet: new Set(subject.aliases.map(normalizeName)),
}));

export const KJSEA_MAX_POINTS = KJSEA_SUBJECTS.length * 8;

export const normalizeLevelCode = (score) => {
  const raw = String(score ?? "").trim().toUpperCase();
  if (!raw) return null;
  if (KJSEA_LEVEL_BY_CODE[raw]) return raw;
  return LEGACY_SCORE_MAP[raw] ?? null;
};

export const isValidAssessmentScore = (score) => normalizeLevelCode(score) !== null;

export const getAssessmentLevel = (score) => {
  const code = normalizeLevelCode(score);
  return code ? KJSEA_LEVEL_BY_CODE[code] : null;
};

export const pointsForScore = (score) => getAssessmentLevel(score)?.points ?? null;

export const bandForScore = (score) => getAssessmentLevel(score)?.band ?? null;

export const levelForPoints = (points) => {
  const rounded = Math.min(8, Math.max(1, Math.round(Number(points) || 1)));
  return KJSEA_LEVEL_BY_POINTS[rounded];
};

const subjectDisplayName = (subject, sourceName) => {
  const normalized = normalizeName(sourceName);
  if (subject.key === "religious_education") {
    if (normalized.includes("islamic")) return "IRE";
    if (normalized.includes("hindu")) return "HRE";
    return "CRE";
  }
  if (subject.key === "kiswahili" && normalized.includes("sign")) {
    return "Kenyan Sign Language";
  }
  return subject.name;
};

export const matchKjseaSubject = (areaName) => {
  const normalized = normalizeName(areaName);
  if (!normalized) return null;
  return KJSEA_SUBJECTS.find((subject) => subject.aliasSet.has(normalized)) ?? null;
};

export const normalizeGradeKey = (grade) => cbcNormalizeGradeKey(grade);

export const filterLearningAreasByGrade = (learningAreas = [], grade, pathway = null) => {
  const gradeKey = normalizeGradeKey(grade);
  if (!gradeKey) return [];
  const senior = isSeniorGrade(grade);
  const pathwayKey = senior ? normalizePathway(pathway) : null;
  return learningAreas.filter((area) => {
    const areaGrade = normalizeGradeKey(area?.grade);
    if (areaGrade && areaGrade !== gradeKey) return false;
    if (!senior || !areaGrade) return true;
    const areaPathway = normalizePathway(area?.pathway);
    if (!areaPathway) return true;
    return Boolean(pathwayKey) && areaPathway === pathwayKey;
  });
};

const SENIOR_PATHWAY_ORDER = new Map([
  ["STEM", 1],
  ["SOCIAL_SCIENCES", 2],
  ["ARTS_SPORTS_SCIENCE", 3],
]);

export const orderLearningAreas = (learningAreas = []) => {
  const seniorAreas = learningAreas.length > 0 && learningAreas.every((area) => isSeniorGrade(area?.grade));
  if (seniorAreas) {
    return learningAreas
      .map((area, index) => {
        const pathway = normalizePathway(area?.pathway);
        return {
          area,
          index,
          rank: pathway ? SENIOR_PATHWAY_ORDER.get(pathway) ?? 9 : 0,
        };
      })
      .sort((a, b) => a.rank - b.rank || a.index - b.index)
      .map((entry) => entry.area);
  }

  const subjectOrder = new Map(KJSEA_SUBJECTS.map((subject, index) => [subject.key, index]));
  return learningAreas
    .map((area, index) => {
      const subject = matchKjseaSubject(area?.name);
      return {
        area,
        index,
        rank: subject ? subjectOrder.get(subject.key) : Infinity,
      };
    })
    .sort((a, b) => {
      const aFinite = Number.isFinite(a.rank);
      const bFinite = Number.isFinite(b.rank);
      if (aFinite && bFinite) return a.rank - b.rank || a.index - b.index;
      if (aFinite !== bFinite) return aFinite ? -1 : 1;
      return a.index - b.index;
    })
    .map((entry) => entry.area);
};

const KJSEA_SUBJECT_ORDER = new Map(KJSEA_SUBJECTS.map((subject, index) => [subject.key, index]));

const slugifyAreaKey = (name) =>
  normalizeName(name).replace(/\s+/g, "_") || "learning_area";

const assessmentAreaName = (assessment) =>
  assessment?.learningArea?.name ??
  assessment?.subStrand?.strand?.learningArea?.name ??
  assessment?.learningAreaName ??
  assessment?.areaName;

const assessmentAreaId = (assessment) =>
  assessment?.learningArea?.id ?? assessment?.learningAreaId ?? null;

const buildGradeRows = (learningAreas = []) => {
  const seen = new Set();
  const collected = [];
  learningAreas.forEach((area) => {
    const name = String(area?.name ?? "").trim();
    if (!name) return;
    const dedupeKey = area?.id != null ? `id:${area.id}` : `name:${normalizeName(name)}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const subject = matchKjseaSubject(name);
    collected.push({
      id: area?.id ?? null,
      areaName: name,
      normalizedName: normalizeName(name),
      subject,
      sortIndex: subject ? KJSEA_SUBJECT_ORDER.get(subject.key) : Infinity,
      originalIndex: collected.length,
    });
  });

  collected.sort((a, b) => {
    if (Number.isFinite(a.sortIndex) && Number.isFinite(b.sortIndex)) {
      return a.sortIndex - b.sortIndex;
    }
    if (Number.isFinite(a.sortIndex) !== Number.isFinite(b.sortIndex)) {
      return Number.isFinite(a.sortIndex) ? -1 : 1;
    }
    return a.originalIndex - b.originalIndex;
  });

  const keyCounts = new Map();
  return collected.map((row) => {
    const baseKey = row.subject?.key ?? slugifyAreaKey(row.areaName);
    const seenCount = keyCounts.get(baseKey) ?? 0;
    keyCounts.set(baseKey, seenCount + 1);
    return {
      ...row,
      key: seenCount === 0 ? baseKey : `${baseKey}_${seenCount + 1}`,
    };
  });
};

const buildSummaryRows = (assessments, options) => {
  if (Array.isArray(options?.learningAreas)) {
    let rows = buildGradeRows(options.learningAreas);
    if (rows.length === 0) {
      rows = buildGradeRows(
        assessments.map((assessment) => ({
          id: assessmentAreaId(assessment),
          name: assessmentAreaName(assessment),
        }))
      );
    }
    return { rows, dynamic: true };
  }
  return {
    dynamic: false,
    rows: KJSEA_SUBJECTS.map((subject) => ({
      key: subject.key,
      subject,
      areaName: subject.name,
      normalizedName: null,
      id: null,
    })),
  };
};

export const buildKjseaSummary = (assessments = [], options = {}) => {
  const { rows, dynamic } = buildSummaryRows(assessments, options);
  const buckets = new Map(
    rows.map((row) => [row.key, { row, points: [], sourceNames: new Set() }])
  );

  const findDynamicRow = (assessment, areaName) => {
    const areaId = assessmentAreaId(assessment);
    if (areaId != null) {
      const byId = rows.find((row) => row.id != null && Number(row.id) === Number(areaId));
      if (byId) return byId;
    }
    if (!areaName) return null;
    const normalized = normalizeName(areaName);
    const byName = rows.find((row) => row.normalizedName === normalized);
    if (byName) return byName;
    return rows.find((row) => row.subject?.aliasSet.has(normalized)) ?? null;
  };

  for (const assessment of assessments) {
    const areaName = assessmentAreaName(assessment);
    const level = getAssessmentLevel(assessment?.score);
    if (!level) continue;

    let row = null;
    if (dynamic) {
      row = findDynamicRow(assessment, areaName);
    } else {
      const subject = matchKjseaSubject(areaName);
      if (subject) row = rows.find((candidate) => candidate.key === subject.key) ?? null;
    }
    if (!row) continue;

    const bucket = buckets.get(row.key);
    bucket.points.push(level.points);
    if (areaName) bucket.sourceNames.add(areaName);
  }

  const subjects = rows.map((row) => {
    const bucket = buckets.get(row.key);
    const sourceName = [...bucket.sourceNames][0] ?? null;
    const total = bucket.points.reduce((sum, value) => sum + value, 0);
    const meanPoints = bucket.points.length ? total / bucket.points.length : null;
    const level = meanPoints != null ? levelForPoints(meanPoints) : null;
    const name = row.subject
      ? subjectDisplayName(row.subject, sourceName ?? row.areaName)
      : row.areaName;
    return {
      key: row.key,
      name,
      sourceName,
      assessed: level !== null,
      assessmentCount: bucket.points.length,
      points: level?.points ?? null,
      meanPoints,
      level: level
        ? {
            code: level.code,
            label: level.label,
            band: level.band,
            bandLabel: level.bandLabel,
            points: level.points,
            min: level.min,
            max: level.max,
          }
        : null,
    };
  });

  const assessed = subjects.filter((subject) => subject.assessed);
  const totalPoints = assessed.reduce((sum, subject) => sum + subject.points, 0);
  const assessedCount = assessed.length;
  const totalSubjects = subjects.length;
  const maxPoints = totalSubjects * 8;
  const meanPoints = assessedCount ? totalPoints / assessedCount : null;
  const meanLevel = meanPoints != null ? levelForPoints(meanPoints) : null;
  const percentage = assessedCount ? (totalPoints / (assessedCount * 8)) * 100 : null;
  const overallGrade =
    percentage == null ? "D" : percentage >= 80 ? "A" : percentage >= 65 ? "B" : percentage >= 50 ? "C" : "D";

  return {
    subjects,
    assessedCount,
    totalSubjects,
    totalPoints,
    maxPoints,
    meanPoints,
    meanLevel: meanLevel
      ? {
          code: meanLevel.code,
          label: meanLevel.label,
          band: meanLevel.band,
          bandLabel: meanLevel.bandLabel,
          points: meanLevel.points,
        }
      : null,
    percentage,
    overallGrade,
  };
};
