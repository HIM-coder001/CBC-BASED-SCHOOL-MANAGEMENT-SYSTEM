-- Deduplicate assessments (keep newest row) and enforce one score per student/sub-strand/term.
DELETE a1 FROM `Assessment` a1
INNER JOIN `Assessment` a2
  ON a1.`studentId` = a2.`studentId`
  AND a1.`subStrandId` = a2.`subStrandId`
  AND a1.`term` = a2.`term`
  AND a1.`id` < a2.`id`;
CREATE UNIQUE INDEX `Assessment_studentId_subStrandId_term_key` ON `Assessment`(`studentId`, `subStrandId`, `term`);

-- Keep one settings row per school and enforce uniqueness.
DELETE s1 FROM `SchoolSettings` s1
INNER JOIN `SchoolSettings` s2
  ON s1.`schoolId` = s2.`schoolId`
  AND s1.`id` > s2.`id`;
CREATE UNIQUE INDEX `SchoolSettings_schoolId_key` ON `SchoolSettings`(`schoolId`);
