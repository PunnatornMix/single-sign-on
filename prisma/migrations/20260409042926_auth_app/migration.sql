/*
  Warnings:

  - You are about to drop the `auth_codes` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `oauth_clients` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE `auth_codes` DROP FOREIGN KEY `auth_codes_oAuthClientId_fkey`;

-- DropForeignKey
ALTER TABLE `auth_codes` DROP FOREIGN KEY `auth_codes_user_id_fkey`;

-- DropTable
DROP TABLE `auth_codes`;

-- DropTable
DROP TABLE `oauth_clients`;

-- CreateTable
CREATE TABLE `auth_apps` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `app_key` VARCHAR(100) NOT NULL,
    `app_name` VARCHAR(190) NOT NULL,
    `callback_urls` TEXT NOT NULL,
    `allowed_providers` TEXT NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `auth_apps_app_key_key`(`app_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
