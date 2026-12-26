-- Keep the newest report card per student/term/year and prevent duplicates.
DELETE r1 FROM `ReportCard` r1
INNER JOIN `ReportCard` r2
  ON r1.`studentId` = r2.`studentId`
  AND r1.`term` = r2.`term`
  AND r1.`year` = r2.`year`
  AND r1.`id` < r2.`id`;

CREATE UNIQUE INDEX `ReportCard_studentId_term_year_key` ON `ReportCard`(`studentId`, `term`, `year`);
