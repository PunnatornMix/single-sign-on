/*
  Warnings:

  - You are about to drop the column `facebook_id` on the `users` table. All the data in the column will be lost.
  - You are about to drop the `facebook_user_tokens` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `facebook_user_tokens` DROP FOREIGN KEY `facebook_user_tokens_user_id_fkey`;

-- DropIndex
DROP INDEX `users_facebook_id_key` ON `users`;

-- AlterTable
ALTER TABLE `users` DROP COLUMN `facebook_id`;

-- DropTable
DROP TABLE `facebook_user_tokens`;

-- CreateTable
CREATE TABLE `user_identities` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `provider` ENUM('FACEBOOK', 'GOOGLE', 'LINE') NOT NULL,
    `provider_user_id` VARCHAR(191) NOT NULL,
    `provider_email` VARCHAR(190) NULL,
    `display_name` VARCHAR(190) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `user_identities_user_id_idx`(`user_id`),
    UNIQUE INDEX `user_identities_provider_provider_user_id_key`(`provider`, `provider_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_provider_tokens` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `provider` ENUM('FACEBOOK', 'GOOGLE', 'LINE') NOT NULL,
    `access_token` TEXT NOT NULL,
    `refresh_token` TEXT NULL,
    `expires_at` DATETIME(3) NULL,
    `scope` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `user_provider_tokens_provider_idx`(`provider`),
    UNIQUE INDEX `user_provider_tokens_user_id_provider_key`(`user_id`, `provider`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `user_identities` ADD CONSTRAINT `user_identities_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `user_provider_tokens` ADD CONSTRAINT `user_provider_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
