/*
  Warnings:

  - You are about to drop the column `coverImageId` on the `Report` table. All the data in the column will be lost.
  - The `status` column on the `Report` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - A unique constraint covering the columns `[reportId,authorId]` on the table `ReportAuthor` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[reportId,industryId]` on the table `ReportIndustry` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[reportId,topicId]` on the table `ReportTopic` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `content` to the `Report` table without a default value. This is not possible if the table is not empty.
  - Added the required column `createdById` to the `Report` table without a default value. This is not possible if the table is not empty.
  - Added the required column `title` to the `ReportFile` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ReportAccess" AS ENUM ('OPEN', 'LOGIN', 'PAID');

-- CreateEnum
CREATE TYPE "ReportReferenceStyle" AS ENUM ('NONE', 'REFERENCES', 'ENDNOTES');

-- DropForeignKey
ALTER TABLE "ReportAuthor" DROP CONSTRAINT "ReportAuthor_reportId_fkey";

-- DropForeignKey
ALTER TABLE "ReportFile" DROP CONSTRAINT "ReportFile_reportId_fkey";

-- DropForeignKey
ALTER TABLE "ReportIndustry" DROP CONSTRAINT "ReportIndustry_reportId_fkey";

-- DropForeignKey
ALTER TABLE "ReportServiceActivity" DROP CONSTRAINT "ReportServiceActivity_reportId_fkey";

-- DropForeignKey
ALTER TABLE "ReportTopic" DROP CONSTRAINT "ReportTopic_reportId_fkey";

-- AlterTable
ALTER TABLE "Report" DROP COLUMN "coverImageId",
ADD COLUMN     "accentColor" VARCHAR(7),
ADD COLUMN     "access" "ReportAccess" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "allowOneTimeRead" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "backgroundColor" VARCHAR(7),
ADD COLUMN     "content" JSONB NOT NULL,
ADD COLUMN     "createdById" TEXT NOT NULL,
ADD COLUMN     "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "featuredImage" TEXT,
ADD COLUMN     "featuredImageAlt" TEXT,
ADD COLUMN     "includedInMembership" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "isDeleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "oneTimePrice" DECIMAL(10,2),
ADD COLUMN     "previewParagraphs" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "readingTime" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "referenceStyle" "ReportReferenceStyle" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "scheduledPublish" TIMESTAMP(3),
ADD COLUMN     "seoDescription" TEXT,
ADD COLUMN     "seoTitle" TEXT,
ADD COLUMN     "subtitle" TEXT,
ADD COLUMN     "unpublishedAt" TIMESTAMP(3),
ADD COLUMN     "wordCount" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "abstract" DROP NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "ReportAuthor" ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "role" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ReportFile" ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "title" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "ReportChart" (
    "chartId" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "reportId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "interactive" BOOLEAN NOT NULL DEFAULT true,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT,
    "source" TEXT,
    "columns" JSONB NOT NULL,
    "rows" JSONB NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportChart_pkey" PRIMARY KEY ("chartId")
);

-- CreateTable
CREATE TABLE "ReportImage" (
    "imageId" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "reportId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "caption" TEXT,
    "altText" TEXT,
    "credit" TEXT,
    "sequence" INTEGER NOT NULL,

    CONSTRAINT "ReportImage_pkey" PRIMARY KEY ("imageId")
);

-- CreateTable
CREATE TABLE "ReportReference" (
    "referenceId" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "reportId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "publisher" TEXT,
    "annotation" TEXT,
    "url" TEXT,
    "locator" TEXT,
    "publishedAt" TIMESTAMP(3),
    "accessedAt" TIMESTAMP(3),
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ReportReference_pkey" PRIMARY KEY ("referenceId")
);

-- CreateTable
CREATE TABLE "ReportTag" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "reportId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    CONSTRAINT "ReportTag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReportChart_reportId_order_idx" ON "ReportChart"("reportId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "ReportChart_reportId_key_key" ON "ReportChart"("reportId", "key");

-- CreateIndex
CREATE INDEX "ReportImage_reportId_sequence_idx" ON "ReportImage"("reportId", "sequence");

-- CreateIndex
CREATE INDEX "ReportReference_reportId_order_idx" ON "ReportReference"("reportId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "ReportReference_reportId_key_key" ON "ReportReference"("reportId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ReportTag_reportId_tagId_key" ON "ReportTag"("reportId", "tagId");

-- CreateIndex
CREATE INDEX "Report_status_isDeleted_idx" ON "Report"("status", "isDeleted");

-- CreateIndex
CREATE INDEX "Report_publishedAt_idx" ON "Report"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReportAuthor_reportId_authorId_key" ON "ReportAuthor"("reportId", "authorId");

-- CreateIndex
CREATE INDEX "ReportFile_reportId_order_idx" ON "ReportFile"("reportId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "ReportIndustry_reportId_industryId_key" ON "ReportIndustry"("reportId", "industryId");

-- CreateIndex
CREATE UNIQUE INDEX "ReportTopic_reportId_topicId_key" ON "ReportTopic"("reportId", "topicId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportChart" ADD CONSTRAINT "ReportChart_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportImage" ADD CONSTRAINT "ReportImage_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportReference" ADD CONSTRAINT "ReportReference_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportIndustry" ADD CONSTRAINT "ReportIndustry_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportTopic" ADD CONSTRAINT "ReportTopic_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportTag" ADD CONSTRAINT "ReportTag_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportTag" ADD CONSTRAINT "ReportTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag"("tagId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportServiceActivity" ADD CONSTRAINT "ReportServiceActivity_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportFile" ADD CONSTRAINT "ReportFile_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReportAuthor" ADD CONSTRAINT "ReportAuthor_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "Report"("reportId") ON DELETE CASCADE ON UPDATE CASCADE;
