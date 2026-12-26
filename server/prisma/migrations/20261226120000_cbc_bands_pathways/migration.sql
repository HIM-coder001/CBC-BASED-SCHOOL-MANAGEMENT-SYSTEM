-- Add CBC band and Senior School pathway fields
ALTER TABLE `Class` ADD COLUMN `pathway` VARCHAR(191) NULL;

ALTER TABLE `LearningArea`
  ADD COLUMN `level` VARCHAR(191) NULL,
  ADD COLUMN `pathway` VARCHAR(191) NULL;

-- Backfill levels for existing learning areas based on their grade
UPDATE `LearningArea`
SET `level` = CASE
  WHEN LOWER(TRIM(`grade`)) IN ('pp1', 'pp 1', 'pp2', 'pp 2') THEN 'PRE_PRIMARY'
  WHEN LOWER(TRIM(`grade`)) IN ('1', 'grade 1', 'grade1', '2', 'grade 2', 'grade2', '3', 'grade 3', 'grade3') THEN 'LOWER_PRIMARY'
  WHEN LOWER(TRIM(`grade`)) IN ('4', 'grade 4', 'grade4', '5', 'grade 5', 'grade5', '6', 'grade 6', 'grade6') THEN 'UPPER_PRIMARY'
  WHEN LOWER(TRIM(`grade`)) IN ('7', 'grade 7', 'grade7', '8', 'grade 8', 'grade8', '9', 'grade 9', 'grade9') THEN 'JUNIOR_SCHOOL'
  WHEN LOWER(TRIM(`grade`)) IN ('10', 'grade 10', 'grade10', '11', 'grade 11', 'grade11', '12', 'grade 12', 'grade12') THEN 'SENIOR_SCHOOL'
  ELSE NULL
END
WHERE `level` IS NULL;

CREATE INDEX `LearningArea_level_idx` ON `LearningArea`(`level`);
