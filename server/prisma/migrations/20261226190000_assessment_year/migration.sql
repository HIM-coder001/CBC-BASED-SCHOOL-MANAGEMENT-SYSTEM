-- Assessments belong to an academic year so dashboard, grades, and report cards
-- for different years never share or overwrite each other's marks.
ALTER TABLE `Assessment` ADD COLUMN `year` INTEGER NULL;

UPDATE `Assessment` SET `year` = YEAR(`createdAt`) WHERE `year` IS NULL;

ALTER TABLE `Assessment` MODIFY `year` INTEGER NOT NULL;

-- Create the new unique index first: the student FK previously relied on the old one.
CREATE UNIQUE INDEX `Assessment_studentId_learningAreaId_term_year_key` ON `Assessment`(`studentId`, `learningAreaId`, `term`, `year`);
DROP INDEX `Assessment_studentId_learningAreaId_term_key` ON `Assessment`;
