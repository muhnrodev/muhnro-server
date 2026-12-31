/*
  Warnings:

  - You are about to drop the column `isEnabled` on the `UserMFA` table. All the data in the column will be lost.
  - You are about to drop the `OAuthToken` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[userId,method]` on the table `UserMFA` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "UserMFA" DROP CONSTRAINT "UserMFA_userId_fkey";

-- AlterTable
ALTER TABLE "UserMFA" DROP COLUMN "isEnabled",
ADD COLUMN     "enabledAt" TIMESTAMP(3),
ADD COLUMN     "lastUsedStep" INTEGER,
ADD COLUMN     "pendingSecret" TEXT,
ALTER COLUMN "secret" DROP NOT NULL;

-- DropTable
DROP TABLE "OAuthToken";

-- CreateTable
CREATE TABLE "RecoveryCode" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryCode_userId_codeHash_key" ON "RecoveryCode"("userId", "codeHash");

-- CreateIndex
CREATE UNIQUE INDEX "UserMFA_userId_method_key" ON "UserMFA"("userId", "method");

-- AddForeignKey
ALTER TABLE "UserMFA" ADD CONSTRAINT "UserMFA_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryCode" ADD CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
