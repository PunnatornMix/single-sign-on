/*
  Warnings:

  - You are about to alter the column `allowed_providers` on the `auth_apps` table. The data in that column could be lost. The data in that column will be cast from `Text` to `Json`.
  - You are about to drop the column `scope` on the `user_provider_tokens` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX `user_provider_tokens_provider_idx` ON `user_provider_tokens`;

-- AlterTable
ALTER TABLE `auth_apps` ADD COLUMN `default_return_to` VARCHAR(255) NULL,
    ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `owner_user_id` BIGINT NULL,
    ADD COLUMN `updated_at` DATETIME(3) NULL,
    MODIFY `app_name` VARCHAR(191) NOT NULL,
    MODIFY `allowed_providers` JSON NOT NULL,
    MODIFY `callback_url` VARCHAR(500) NOT NULL;

-- AlterTable
ALTER TABLE `user_provider_tokens` DROP COLUMN `scope`;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `role` ENUM('END_USER', 'APP_OWNER', 'ADMIN') NOT NULL DEFAULT 'END_USER',
    ADD COLUMN `updated_at` DATETIME(3) NULL,
    MODIFY `email` VARCHAR(191) NULL,
    MODIFY `full_name` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `auth_apps_owner_user_id_idx` ON `auth_apps`(`owner_user_id`);

-- CreateIndex
CREATE INDEX `user_provider_tokens_user_id_idx` ON `user_provider_tokens`(`user_id`);

-- AddForeignKey
ALTER TABLE `auth_apps` ADD CONSTRAINT `auth_apps_owner_user_id_fkey` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auth_codes` ADD CONSTRAINT `auth_codes_app_key_fkey` FOREIGN KEY (`app_key`) REFERENCES `auth_apps`(`app_key`) ON DELETE CASCADE ON UPDATE CASCADE;
