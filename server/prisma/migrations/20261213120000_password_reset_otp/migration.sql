ALTER TABLE `User`
    ADD COLUMN `passwordResetAttempts` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `passwordResetLastSentAt` DATETIME(3) NULL;
