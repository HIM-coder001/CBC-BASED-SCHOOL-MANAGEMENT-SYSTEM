-- CreateTable
CREATE TABLE `SchoolSubscription` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `schoolId` INTEGER NOT NULL,
    `plan` ENUM('MSINGI', 'SHULE', 'TAASISI') NOT NULL DEFAULT 'SHULE',
    `trialEndsAt` DATETIME(3) NULL,
    `periodStart` DATETIME(3) NULL,
    `periodEnd` DATETIME(3) NULL,
    `graceDays` INTEGER NOT NULL DEFAULT 7,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SchoolSubscription_schoolId_key`(`schoolId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscriptionPayment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `schoolId` INTEGER NOT NULL,
    `plan` ENUM('MSINGI', 'SHULE', 'TAASISI') NOT NULL,
    `termId` INTEGER NULL,
    `termName` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `phone` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'COMPLETED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `method` VARCHAR(191) NOT NULL DEFAULT 'MPESA',
    `checkoutRequestId` VARCHAR(191) NULL,
    `mpesaReceipt` VARCHAR(191) NULL,
    `reference` VARCHAR(191) NULL,
    `notes` VARCHAR(191) NULL,
    `periodStart` DATETIME(3) NULL,
    `periodEnd` DATETIME(3) NULL,
    `initiatedById` INTEGER NULL,
    `confirmedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SubscriptionPayment_checkoutRequestId_key`(`checkoutRequestId`),
    INDEX `SubscriptionPayment_schoolId_createdAt_idx`(`schoolId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SchoolSubscription` ADD CONSTRAINT `SchoolSubscription_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SubscriptionPayment` ADD CONSTRAINT `SubscriptionPayment_schoolId_fkey` FOREIGN KEY (`schoolId`) REFERENCES `School`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SubscriptionPayment` ADD CONSTRAINT `SubscriptionPayment_termId_fkey` FOREIGN KEY (`termId`) REFERENCES `Term`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing schools: paid coverage through their latest upcoming academic term,
-- or a 14-day Shule trial when the school has no upcoming term dates configured.
INSERT INTO `SchoolSubscription` (`schoolId`, `plan`, `trialEndsAt`, `periodStart`, `periodEnd`, `graceDays`, `updatedAt`)
SELECT
    s.`id`,
    'SHULE',
    CASE WHEN upcoming.`maxEnd` IS NULL THEN DATE_ADD(NOW(3), INTERVAL 14 DAY) ELSE NULL END,
    upcoming.`minStart`,
    upcoming.`maxEnd`,
    7,
    NOW(3)
FROM `School` s
LEFT JOIN (
    SELECT ay.`schoolId`, MIN(t.`startDate`) AS `minStart`, MAX(t.`endDate`) AS `maxEnd`
    FROM `Term` t
    INNER JOIN `AcademicYear` ay ON ay.`id` = t.`academicYearId`
    WHERE t.`endDate` >= NOW(3)
    GROUP BY ay.`schoolId`
) upcoming ON upcoming.`schoolId` = s.`id`;
