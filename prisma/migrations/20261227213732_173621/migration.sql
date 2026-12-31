/*
  Warnings:

  - You are about to drop the column `profileJson` on the `UserIdentity` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[providerId,providerUserId]` on the table `UserIdentity` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[userId,providerId]` on the table `UserIdentity` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "UserIdentity" DROP COLUMN "profileJson";

-- CreateIndex
CREATE UNIQUE INDEX "UserIdentity_providerId_providerUserId_key" ON "UserIdentity"("providerId", "providerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "UserIdentity_userId_providerId_key" ON "UserIdentity"("userId", "providerId");
