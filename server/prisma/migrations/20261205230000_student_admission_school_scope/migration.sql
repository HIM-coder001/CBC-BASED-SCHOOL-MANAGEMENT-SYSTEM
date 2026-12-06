DROP INDEX `Student_admissionNo_key` ON `Student`;

CREATE UNIQUE INDEX `Student_schoolId_admissionNo_key`
  ON `Student`(`schoolId`, `admissionNo`);
