-- CreateTable
CREATE TABLE `users` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(190) NULL,
    `full_name` VARCHAR(190) NULL,
    `facebook_id` VARCHAR(64) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `users_email_key`(`email`),
    UNIQUE INDEX `users_facebook_id_key`(`facebook_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauth_clients` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `client_id` VARCHAR(100) NOT NULL,
    `client_secret` VARCHAR(255) NOT NULL,
    `redirect_uris` TEXT NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `default_return_to` VARCHAR(255) NOT NULL DEFAULT '/',

    UNIQUE INDEX `oauth_clients_client_id_key`(`client_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_codes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `code_hash` CHAR(64) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `client_id` VARCHAR(100) NOT NULL,
    `redirect_uri` TEXT NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `oAuthClientId` BIGINT NULL,

    UNIQUE INDEX `auth_codes_code_hash_key`(`code_hash`),
    INDEX `auth_codes_client_id_idx`(`client_id`),
    INDEX `auth_codes_user_id_idx`(`user_id`),
    INDEX `auth_codes_oAuthClientId_fkey`(`oAuthClientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facebook_user_tokens` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT NOT NULL,
    `access_token` TEXT NOT NULL,
    `expires_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NULL,

    UNIQUE INDEX `facebook_user_tokens_user_id_key`(`user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `auth_codes` ADD CONSTRAINT `auth_codes_oAuthClientId_fkey` FOREIGN KEY (`oAuthClientId`) REFERENCES `oauth_clients`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `auth_codes` ADD CONSTRAINT `auth_codes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `facebook_user_tokens` ADD CONSTRAINT `facebook_user_tokens_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
