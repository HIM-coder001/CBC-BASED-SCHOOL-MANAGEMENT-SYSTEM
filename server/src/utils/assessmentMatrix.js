import prisma from "../../prisma/client.js";

const CHUNK_SIZE = 500;

export const writeAssessmentMatrix = async ({ entries, term, year, assessmentType }) => {
  const normalizedTerm = String(term);
  const normalizedYear = Number(year);
  const hasType = Boolean(assessmentType);
  const columns = hasType
    ? "studentId, learningAreaId, score, term, year, assessmentType"
    : "studentId, learningAreaId, score, term, year";
  const placeholdersFor = (count) =>
    Array.from({ length: count }, () => (hasType ? "(?, ?, ?, ?, ?, ?)" : "(?, ?, ?, ?, ?)")).join(", ");
  const updateClause = hasType
    ? "score = VALUES(score), assessmentType = VALUES(assessmentType), updatedAt = CURRENT_TIMESTAMP(3)"
    : "score = VALUES(score), updatedAt = CURRENT_TIMESTAMP(3)";

  await prisma.$transaction(
    async (tx) => {
      for (let index = 0; index < entries.length; index += CHUNK_SIZE) {
        const chunk = entries.slice(index, index + CHUNK_SIZE);
        const params = [];
        for (const entry of chunk) {
          params.push(entry.studentId, entry.learningAreaId, entry.score, normalizedTerm, normalizedYear);
          if (hasType) params.push(assessmentType);
        }
        await tx.$executeRawUnsafe(
          `INSERT INTO Assessment (${columns}) VALUES ${placeholdersFor(chunk.length)} ON DUPLICATE KEY UPDATE ${updateClause}`,
          ...params
        );
      }
    },
    { maxWait: 10000, timeout: 60000 }
  );
};
