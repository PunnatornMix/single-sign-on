-- AlterTable
ALTER TABLE `user_identities` ADD COLUMN `email_verified` BOOLEAN NULL,
    ADD COLUMN `family_name` VARCHAR(191) NULL,
    ADD COLUMN `given_name` VARCHAR(191) NULL,
    ADD COLUMN `locale` VARCHAR(50) NULL,
    ADD COLUMN `picture_url` TEXT NULL,
    ADD COLUMN `profile_url` TEXT NULL,
    ADD COLUMN `raw_profile_json` JSON NULL,
    ADD COLUMN `status_message` TEXT NULL,
    MODIFY `provider_email` VARCHAR(191) NULL,
    MODIFY `display_name` VARCHAR(191) NULL;
