import prisma from "../../prisma/client.js";

const CHUNK_SIZE = 500;

export const writeAssessmentMatrix = async ({ entries, term, assessmentType }) => {
  const normalizedTerm = String(term);
  const hasType = Boolean(assessmentType);
  const columns = hasType
    ? "studentId, learningAreaId, score, term, assessmentType"
    : "studentId, learningAreaId, score, term";
  const placeholdersFor = (count) =>
    Array.from({ length: count }, () => (hasType ? "(?, ?, ?, ?, ?)" : "(?, ?, ?, ?)")).join(", ");
  const updateClause = hasType
    ? "score = VALUES(score), assessmentType = VALUES(assessmentType), updatedAt = CURRENT_TIMESTAMP(3)"
    : "score = VALUES(score), updatedAt = CURRENT_TIMESTAMP(3)";

  await prisma.$transaction(
    async (tx) => {
      for (let index = 0; index < entries.length; index += CHUNK_SIZE) {
        const chunk = entries.slice(index, index + CHUNK_SIZE);
        const params = [];
        for (const entry of chunk) {
          params.push(entry.studentId, entry.learningAreaId, entry.score, normalizedTerm);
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
