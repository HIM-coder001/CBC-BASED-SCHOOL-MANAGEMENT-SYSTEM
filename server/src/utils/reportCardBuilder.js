import { buildKjseaSummary, filterLearningAreasByGrade } from "./kjsea.js";

const REMARK_MAP = {
  A: "Excellent performance. Keep demonstrating strong CBC competencies.",
  B: "Good performance. Continue strengthening identified learning areas.",
  C: "Satisfactory performance. Focus on consistency and mastery.",
  D: "Needs improvement. Targeted support will help the learner grow.",
};

export const DEFAULT_NEXT_STEPS =
  "Continue to build mastery through practical tasks and learner reflection.";

export const buildReportCardFields = ({
  assessments = [],
  learnerProfiles = [],
  catalog = [],
  grade,
  pathway = null,
}) => {
  const kjsea = buildKjseaSummary(assessments, {
    learningAreas: filterLearningAreasByGrade(catalog, grade, pathway),
  });
  const overallGrade = kjsea.overallGrade;

  const profileSummary = learnerProfiles.length
    ? learnerProfiles
        .map((profile) => `${profile.category.replace(/_/g, " ")}: ${profile.level}`)
        .join(" • ")
    : null;

  const dispositionNote = learnerProfiles.some((profile) =>
    ["BEGINNING", "DEVELOPING"].includes(profile.level)
  )
    ? "The learner profile indicates areas where habits and dispositions need closer support."
    : learnerProfiles.length
    ? "Learner dispositions are strong across CBC profile categories."
    : "";

  return {
    kjsea,
    fields: {
      overallGrade,
      remark: `${REMARK_MAP[overallGrade]} ${dispositionNote}`.trim(),
      strengths: profileSummary ? `Strong profile traits: ${profileSummary}` : null,
      nextSteps: DEFAULT_NEXT_STEPS,
      learnerProfileSummary: profileSummary,
    },
  };
};
