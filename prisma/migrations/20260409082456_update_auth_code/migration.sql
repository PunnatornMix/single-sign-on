/*
  Warnings:

  - You are about to drop the column `callback_urls` on the `auth_apps` table. All the data in the column will be lost.
  - Added the required column `callback_url` to the `auth_apps` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `auth_apps` DROP COLUMN `callback_urls`,
    ADD COLUMN `callback_url` TEXT NOT NULL;
