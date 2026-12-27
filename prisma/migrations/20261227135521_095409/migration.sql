-- CreateEnum
CREATE TYPE "SignInMethod" AS ENUM ('PASSWORD', 'GOOGLE', 'APPLE', 'PASSKEY');

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "ipAddress" TEXT,
ADD COLUMN     "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "signInMethod" "SignInMethod",
ADD COLUMN     "userAgent" TEXT;

-- CreateIndex
CREATE INDEX "AuthEvent_userId_occurredAt_idx" ON "AuthEvent"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
