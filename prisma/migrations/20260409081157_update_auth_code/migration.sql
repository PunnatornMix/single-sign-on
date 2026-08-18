-- CreateTable
CREATE TABLE `auth_codes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `code_hash` CHAR(64) NOT NULL,
    `user_id` BIGINT NOT NULL,
    `app_key` VARCHAR(100) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `used_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `auth_codes_code_hash_key`(`code_hash`),
    INDEX `auth_codes_user_id_idx`(`user_id`),
    INDEX `auth_codes_app_key_idx`(`app_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `auth_codes` ADD CONSTRAINT `auth_codes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
