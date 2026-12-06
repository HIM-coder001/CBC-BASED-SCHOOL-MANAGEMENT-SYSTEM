-- AlterTable
ALTER TABLE `Subject` ADD COLUMN `schoolId` INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE `TimetableSettings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `schoolId` INTEGER NOT NULL DEFAULT 1,
    `termId` INTEGER NOT NULL,
    `classGroup` VARCHAR(191) NOT NULL DEFAULT 'default',
    `workingDays` JSON NOT NULL,
    `maxPeriodsPerDay` INTEGER NOT NULL DEFAULT 8,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TimetableSettings_schoolId_termId_classGroup_key`(`schoolId`, `termId`, `classGroup`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetablePeriod` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `settingsId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `startTime` VARCHAR(191) NOT NULL,
    `endTime` VARCHAR(191) NOT NULL,
    `isBreak` BOOLEAN NOT NULL DEFAULT false,
    `orderIndex` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `TimetablePeriod_settingsId_orderIndex_key`(`settingsId`, `orderIndex`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ClassSubjectRequirement` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `settingsId` INTEGER NOT NULL,
    `classId` INTEGER NOT NULL,
    `subjectId` INTEGER NOT NULL,
    `assignedTeacherId` INTEGER NULL,
    `lessonsPerWeek` INTEGER NOT NULL,
    `maxLessonsPerDay` INTEGER NOT NULL DEFAULT 2,
    `requiresDoublePeriod` BOOLEAN NOT NULL DEFAULT false,
    `preferredRoomType` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ClassSubjectRequirement_classId_subjectId_idx`(`classId`, `subjectId`),
    UNIQUE INDEX `ClassSubjectRequirement_settingsId_classId_subjectId_key`(`settingsId`, `classId`, `subjectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeacherSubject` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `teacherId` INTEGER NOT NULL,
    `subjectId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TeacherSubject_subjectId_idx`(`subjectId`),
    UNIQUE INDEX `TeacherSubject_teacherId_subjectId_key`(`teacherId`, `subjectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeacherAvailability` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `settingsId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `day` INTEGER NOT NULL,
    `periodId` INTEGER NOT NULL,
    `status` ENUM('AVAILABLE', 'UNAVAILABLE', 'PREFERRED') NOT NULL DEFAULT 'AVAILABLE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TeacherAvailability_teacherId_day_idx`(`teacherId`, `day`),
    UNIQUE INDEX `TeacherAvailability_settingsId_teacherId_day_periodId_key`(`settingsId`, `teacherId`, `day`, `periodId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetableTeacherRule` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `settingsId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `maxPeriodsPerDay` INTEGER NULL,
    `maxPeriodsPerWeek` INTEGER NULL,

    UNIQUE INDEX `TimetableTeacherRule_settingsId_teacherId_key`(`settingsId`, `teacherId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Room` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `schoolId` INTEGER NOT NULL DEFAULT 1,
    `name` VARCHAR(191) NOT NULL,
    `capacity` INTEGER NULL,
    `type` VARCHAR(191) NOT NULL DEFAULT 'CLASSROOM',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Room_schoolId_name_key`(`schoolId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetableVersion` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `settingsId` INTEGER NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `status` ENUM('DRAFT', 'PUBLISHED', 'ARCHIVED') NOT NULL DEFAULT 'DRAFT',
    `createdById` INTEGER NOT NULL,
    `generationScore` INTEGER NULL,
    `notes` TEXT NULL,
    `publishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TimetableVersion_settingsId_status_idx`(`settingsId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetableEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `versionId` INTEGER NOT NULL,
    `classId` INTEGER NOT NULL,
    `subjectId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `roomId` INTEGER NULL,
    `periodId` INTEGER NOT NULL,
    `day` INTEGER NOT NULL,
    `isLocked` BOOLEAN NOT NULL DEFAULT false,
    `isDoubleStart` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TimetableEntry_classId_day_periodId_idx`(`classId`, `day`, `periodId`),
    INDEX `TimetableEntry_teacherId_day_periodId_idx`(`teacherId`, `day`, `periodId`),
    UNIQUE INDEX `TimetableEntry_versionId_classId_day_periodId_key`(`versionId`, `classId`, `day`, `periodId`),
    UNIQUE INDEX `TimetableEntry_versionId_teacherId_day_periodId_key`(`versionId`, `teacherId`, `day`, `periodId`),
    UNIQUE INDEX `TimetableEntry_versionId_roomId_day_periodId_key`(`versionId`, `roomId`, `day`, `periodId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetableGenerationJob` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `jobId` VARCHAR(191) NOT NULL,
    `settingsId` INTEGER NOT NULL,
    `requestedById` INTEGER NOT NULL,
    `versionId` INTEGER NULL,
    `status` ENUM('PENDING', 'RUNNING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `progress` INTEGER NOT NULL DEFAULT 0,
    `result` JSON NULL,
    `error` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TimetableGenerationJob_jobId_key`(`jobId`),
    INDEX `TimetableGenerationJob_settingsId_status_idx`(`settingsId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimetableTemplate` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `schoolId` INTEGER NOT NULL DEFAULT 1,
    `name` VARCHAR(191) NOT NULL,
    `classGroup` VARCHAR(191) NOT NULL DEFAULT 'default',
    `settings` JSON NOT NULL,
    `entries` JSON NOT NULL,
    `createdById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `TimetableTemplate_schoolId_name_key`(`schoolId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Substitution` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `entryId` INTEGER NOT NULL,
    `date` DATE NOT NULL,
    `originalTeacherId` INTEGER NOT NULL,
    `substituteTeacherId` INTEGER NOT NULL,
    `reason` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'ASSIGNED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Substitution_date_status_idx`(`date`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Subject_schoolId_grade_idx` ON `Subject`(`schoolId`, `grade`);

-- AddForeignKey
ALTER TABLE `Subject` ADD CONSTRAINT `Subject_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableSettings` ADD CONSTRAINT `TimetableSettings_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableSettings` ADD CONSTRAINT `TimetableSettings_termId_fkey` FOREIGN KEY (`termId`) REFERENCES `Term`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetablePeriod` ADD CONSTRAINT `TimetablePeriod_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClassSubjectRequirement` ADD CONSTRAINT `ClassSubjectRequirement_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClassSubjectRequirement` ADD CONSTRAINT `ClassSubjectRequirement_classId_fkey` FOREIGN KEY (`classId`) REFERENCES `Class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClassSubjectRequirement` ADD CONSTRAINT `ClassSubjectRequirement_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ClassSubjectRequirement` ADD CONSTRAINT `ClassSubjectRequirement_assignedTeacherId_fkey` FOREIGN KEY (`assignedTeacherId`) REFERENCES `Teacher`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSubject` ADD CONSTRAINT `TeacherSubject_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSubject` ADD CONSTRAINT `TeacherSubject_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherAvailability` ADD CONSTRAINT `TeacherAvailability_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherAvailability` ADD CONSTRAINT `TeacherAvailability_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherAvailability` ADD CONSTRAINT `TeacherAvailability_periodId_fkey` FOREIGN KEY (`periodId`) REFERENCES `TimetablePeriod`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableTeacherRule` ADD CONSTRAINT `TimetableTeacherRule_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableTeacherRule` ADD CONSTRAINT `TimetableTeacherRule_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Room` ADD CONSTRAINT `Room_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableVersion` ADD CONSTRAINT `TimetableVersion_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableVersion` ADD CONSTRAINT `TimetableVersion_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `TimetableVersion`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_classId_fkey` FOREIGN KEY (`classId`) REFERENCES `Class`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `Room`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableEntry` ADD CONSTRAINT `TimetableEntry_periodId_fkey` FOREIGN KEY (`periodId`) REFERENCES `TimetablePeriod`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableGenerationJob` ADD CONSTRAINT `TimetableGenerationJob_settingsId_fkey` FOREIGN KEY (`settingsId`) REFERENCES `TimetableSettings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableGenerationJob` ADD CONSTRAINT `TimetableGenerationJob_requestedById_fkey` FOREIGN KEY (`requestedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableGenerationJob` ADD CONSTRAINT `TimetableGenerationJob_versionId_fkey` FOREIGN KEY (`versionId`) REFERENCES `TimetableVersion`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimetableTemplate` ADD CONSTRAINT `TimetableTemplate_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Substitution` ADD CONSTRAINT `Substitution_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `TimetableEntry`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Substitution` ADD CONSTRAINT `Substitution_originalTeacherId_fkey` FOREIGN KEY (`originalTeacherId`) REFERENCES `Teacher`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Substitution` ADD CONSTRAINT `Substitution_substituteTeacherId_fkey` FOREIGN KEY (`substituteTeacherId`) REFERENCES `Teacher`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
