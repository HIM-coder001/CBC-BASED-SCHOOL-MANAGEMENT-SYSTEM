ALTER TABLE `FeeStructure`
  ADD COLUMN `schoolId` INTEGER NOT NULL DEFAULT 1;

DROP INDEX `FeeStructure_grade_term_year_key` ON `FeeStructure`;

CREATE UNIQUE INDEX `FeeStructure_schoolId_grade_term_year_key`
  ON `FeeStructure`(`schoolId`, `grade`, `term`, `year`);

ALTER TABLE `FeeStructure`
  ADD CONSTRAINT `FeeStructure_schoolId_fkey`
  FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `AcademicYear`
  ADD COLUMN `schoolId` INTEGER NOT NULL DEFAULT 1;
DROP INDEX `AcademicYear_year_key` ON `AcademicYear`;
CREATE UNIQUE INDEX `AcademicYear_schoolId_year_key` ON `AcademicYear`(`schoolId`, `year`);
ALTER TABLE `AcademicYear`
  ADD CONSTRAINT `AcademicYear_schoolId_fkey`
  FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `ExamSession`
  ADD COLUMN `schoolId` INTEGER NOT NULL DEFAULT 1;
ALTER TABLE `ExamSession`
  ADD CONSTRAINT `ExamSession_schoolId_fkey`
  FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;
