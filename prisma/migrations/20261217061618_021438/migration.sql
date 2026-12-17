/*
  Warnings:

  - A unique constraint covering the columns `[websiteId,template]` on the table `Webpage` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PageTemplate" AS ENUM ('PROJECT', 'ARTICLE', 'NEWS', 'SERVICE');

-- AlterTable
ALTER TABLE "Webpage" ADD COLUMN     "template" "PageTemplate";

-- CreateIndex
CREATE UNIQUE INDEX "Webpage_websiteId_template_key" ON "Webpage"("websiteId", "template");
