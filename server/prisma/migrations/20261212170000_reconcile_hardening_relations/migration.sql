-- Repair databases where the hardening tables predated the migration and were
-- skipped by CREATE TABLE IF NOT EXISTS. Fresh databases already have these columns.
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `Book` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'book' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `Driver` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'driver' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `Vehicle` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'vehicle' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `Route` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'route' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `SchoolEvent` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'schoolevent' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE `NotificationLog` ADD COLUMN `schoolId` INTEGER NULL', 'SELECT 1') FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'notificationlog' AND COLUMN_NAME = 'schoolId');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- These tables were global before tenant scoping; preserve their existing rows
-- under the original default school used by the application.
UPDATE `Book` SET `schoolId` = 1 WHERE `schoolId` IS NULL;
UPDATE `Driver` SET `schoolId` = 1 WHERE `schoolId` IS NULL;
UPDATE `Vehicle` SET `schoolId` = 1 WHERE `schoolId` IS NULL;
UPDATE `Route` SET `schoolId` = 1 WHERE `schoolId` IS NULL;
UPDATE `SchoolEvent` SET `schoolId` = 1 WHERE `schoolId` IS NULL;
UPDATE `NotificationLog` SET `schoolId` = 1 WHERE `schoolId` IS NULL;

ALTER TABLE `Book` MODIFY `schoolId` INTEGER NOT NULL;
ALTER TABLE `Driver` MODIFY `schoolId` INTEGER NOT NULL;
ALTER TABLE `Vehicle` MODIFY `schoolId` INTEGER NOT NULL;
ALTER TABLE `Route` MODIFY `schoolId` INTEGER NOT NULL;
ALTER TABLE `SchoolEvent` MODIFY `schoolId` INTEGER NOT NULL;

SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `Book_schoolId_idx` ON `Book`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'book' AND INDEX_NAME = 'Book_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `Driver_schoolId_idx` ON `Driver`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'driver' AND INDEX_NAME = 'Driver_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `Vehicle_schoolId_idx` ON `Vehicle`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'vehicle' AND INDEX_NAME = 'Vehicle_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `Route_schoolId_idx` ON `Route`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'route' AND INDEX_NAME = 'Route_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `SchoolEvent_schoolId_idx` ON `SchoolEvent`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'schoolevent' AND INDEX_NAME = 'SchoolEvent_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE INDEX `NotificationLog_schoolId_idx` ON `NotificationLog`(`schoolId`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'notificationlog' AND INDEX_NAME = 'NotificationLog_schoolId_idx');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = (SELECT IF(COUNT(*) > 0, 'DROP INDEX `Vehicle_plateNumber_key` ON `Vehicle`', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'vehicle' AND INDEX_NAME = 'Vehicle_plateNumber_key');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @ddl = (SELECT IF(COUNT(*) = 0, 'CREATE UNIQUE INDEX `Vehicle_schoolId_plateNumber_key` ON `Vehicle`(`schoolId`, `plateNumber`)', 'SELECT 1') FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND LOWER(TABLE_NAME) = 'vehicle' AND INDEX_NAME = 'Vehicle_schoolId_plateNumber_key');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE `Book` ADD CONSTRAINT `Book_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Driver` ADD CONSTRAINT `Driver_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Vehicle` ADD CONSTRAINT `Vehicle_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `Route` ADD CONSTRAINT `Route_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `SchoolEvent` ADD CONSTRAINT `SchoolEvent_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `NotificationLog` ADD CONSTRAINT `NotificationLog_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `RefreshToken` ADD CONSTRAINT `RefreshToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
