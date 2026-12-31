/*
  Warnings:

  - You are about to drop the column `createdAt` on the `EmailVerification` table. All the data in the column will be lost.
  - You are about to drop the column `token` on the `EmailVerification` table. All the data in the column will be lost.
  - You are about to drop the column `token` on the `PasswordReset` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[tokenHash]` on the table `PasswordReset` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `codeHash` to the `EmailVerification` table without a default value. This is not possible if the table is not empty.
  - Added the required column `email` to the `EmailVerification` table without a default value. This is not possible if the table is not empty.
  - Added the required column `tokenHash` to the `PasswordReset` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "EmailVerification_token_key";

-- DropIndex
DROP INDEX "PasswordReset_token_key";

-- AlterTable
ALTER TABLE "EmailVerification" DROP COLUMN "createdAt",
DROP COLUMN "token",
ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "codeHash" TEXT NOT NULL,
ADD COLUMN     "email" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PasswordReset" DROP COLUMN "token",
ADD COLUMN     "tokenHash" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "EmailVerification_userId_sentAt_idx" ON "EmailVerification"("userId", "sentAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordReset_userId_sentAt_idx" ON "PasswordReset"("userId", "sentAt");

-- AddForeignKey
ALTER TABLE "EmailVerification" ADD CONSTRAINT "EmailVerification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordReset" ADD CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
