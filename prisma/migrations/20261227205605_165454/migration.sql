/*
  Warnings:

  - The primary key for the `UserCredentialWebAuthn` table will be changed. If it partially fails, the table could be left without primary key constraint.
  - You are about to drop the column `attestationFmt` on the `UserCredentialWebAuthn` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `UserCredentialWebAuthn` table. All the data in the column will be lost.
  - The `transports` column on the `UserCredentialWebAuthn` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Added the required column `deviceType` to the `UserCredentialWebAuthn` table without a default value. This is not possible if the table is not empty.
  - Added the required column `name` to the `UserCredentialWebAuthn` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "UserCredentialWebAuthn" DROP CONSTRAINT "UserCredentialWebAuthn_pkey",
DROP COLUMN "attestationFmt",
DROP COLUMN "updatedAt",
ADD COLUMN     "deviceType" TEXT NOT NULL,
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "lastUsedOn" TEXT,
ADD COLUMN     "name" TEXT NOT NULL,
ALTER COLUMN "id" SET DEFAULT gen_random_uuid(),
ALTER COLUMN "id" DROP DEFAULT,
ALTER COLUMN "id" SET DATA TYPE TEXT,
ALTER COLUMN "signCount" SET DATA TYPE BIGINT,
DROP COLUMN "transports",
ADD COLUMN     "transports" TEXT[],
ADD CONSTRAINT "UserCredentialWebAuthn_pkey" PRIMARY KEY ("id");
DROP SEQUENCE "UserCredentialWebAuthn_id_seq";

-- CreateIndex
CREATE INDEX "UserCredentialWebAuthn_userId_idx" ON "UserCredentialWebAuthn"("userId");

-- AddForeignKey
ALTER TABLE "UserCredentialWebAuthn" ADD CONSTRAINT "UserCredentialWebAuthn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
