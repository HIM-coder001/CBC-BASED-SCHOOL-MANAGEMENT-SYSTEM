-- KJSEA results are recorded once per learner, learning area, and term.
-- Preserve any existing sub-strand assessments by mapping them to their learning area.
ALTER TABLE `Assessment` ADD COLUMN `learningAreaId` INTEGER NULL;

UPDATE `Assessment` a
JOIN `SubStrand` ss ON ss.`id` = a.`subStrandId`
JOIN `Strand` st ON st.`id` = ss.`strandId`
SET a.`learningAreaId` = st.`learningAreaId`
WHERE a.`learningAreaId` IS NULL;

-- Keep the newest row if legacy data had multiple sub-strand scores in one learning area/term.
DELETE a1 FROM `Assessment` a1
INNER JOIN `Assessment` a2
  ON a1.`studentId` = a2.`studentId`
  AND a1.`learningAreaId` = a2.`learningAreaId`
  AND a1.`term` = a2.`term`
  AND a1.`id` < a2.`id`;

ALTER TABLE `Assessment` DROP FOREIGN KEY `Assessment_subStrandId_fkey`;
ALTER TABLE `Assessment` MODIFY `learningAreaId` INTEGER NOT NULL;

CREATE INDEX `Assessment_learningAreaId_idx` ON `Assessment`(`learningAreaId`);
CREATE UNIQUE INDEX `Assessment_studentId_learningAreaId_term_key` ON `Assessment`(`studentId`, `learningAreaId`, `term`);

-- Create the new index first: the student FK previously relied on the old unique index.
DROP INDEX `Assessment_studentId_subStrandId_term_key` ON `Assessment`;
ALTER TABLE `Assessment` DROP COLUMN `subStrandId`;

ALTER TABLE `Assessment` ADD CONSTRAINT `Assessment_learningAreaId_fkey` FOREIGN KEY (`learningAreaId`) REFERENCES `LearningArea`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
