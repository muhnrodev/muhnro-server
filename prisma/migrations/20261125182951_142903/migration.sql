/*
  Warnings:

  - You are about to drop the column `logoId` on the `Client` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Client" DROP CONSTRAINT "Client_logoId_fkey";

-- AlterTable
ALTER TABLE "Client" DROP COLUMN "logoId",
ADD COLUMN     "logo" TEXT,
ADD COLUMN     "website" TEXT;
