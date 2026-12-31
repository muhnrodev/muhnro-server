-- CreateEnum
CREATE TYPE "DataSection" AS ENUM ('ACCOUNT', 'SETTINGS', 'LOGINS', 'BILLING');

-- CreateEnum
CREATE TYPE "DataRequestStatus" AS ENUM ('PENDING', 'READY');

-- CreateTable
CREATE TABLE "DataRequest" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "userId" TEXT NOT NULL,
    "sections" "DataSection"[],
    "status" "DataRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableUntil" TIMESTAMP(3),

    CONSTRAINT "DataRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DataRequest_userId_key" ON "DataRequest"("userId");

-- AddForeignKey
ALTER TABLE "DataRequest" ADD CONSTRAINT "DataRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
