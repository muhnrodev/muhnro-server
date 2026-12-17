/*
  Warnings:

  - You are about to drop the column `featuredImageId` on the `Article` table. All the data in the column will be lost.
  - You are about to drop the column `avatarImageId` on the `Author` table. All the data in the column will be lost.
  - You are about to drop the `AvatarImage` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[articleId,authorId]` on the table `ArticleAuthor` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[articleId,key]` on the table `ArticleReference` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[articleId,tagId]` on the table `ArticleTag` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[articleId,topicId]` on the table `ArticleTopic` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[teamMemberId]` on the table `Author` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `key` to the `ArticleReference` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ArticleReferenceStyle" AS ENUM ('NONE', 'REFERENCES', 'ENDNOTES');

-- DropForeignKey
ALTER TABLE "Article" DROP CONSTRAINT "Article_featuredImageId_fkey";

-- DropForeignKey
ALTER TABLE "ArticleAuthor" DROP CONSTRAINT "ArticleAuthor_articleId_fkey";

-- DropForeignKey
ALTER TABLE "ArticleReference" DROP CONSTRAINT "ArticleReference_articleId_fkey";

-- DropForeignKey
ALTER TABLE "ArticleServiceActivity" DROP CONSTRAINT "ArticleServiceActivity_articleId_fkey";

-- DropForeignKey
ALTER TABLE "ArticleTag" DROP CONSTRAINT "ArticleTag_articleId_fkey";

-- DropForeignKey
ALTER TABLE "ArticleTopic" DROP CONSTRAINT "ArticleTopic_articleId_fkey";

-- DropForeignKey
ALTER TABLE "Author" DROP CONSTRAINT "Author_avatarImageId_fkey";

-- AlterTable
ALTER TABLE "Article" DROP COLUMN "featuredImageId",
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "featuredImage" TEXT,
ADD COLUMN     "isDeleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "referenceStyle" "ArticleReferenceStyle" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "seoDescription" TEXT,
ADD COLUMN     "seoTitle" TEXT,
ALTER COLUMN "readingTime" SET DEFAULT 0,
ALTER COLUMN "wordCount" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "ArticleAuthor" ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "role" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ArticleReference" ADD COLUMN     "annotation" TEXT,
ADD COLUMN     "key" TEXT NOT NULL,
ADD COLUMN     "locator" TEXT,
ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "url" DROP NOT NULL,
ALTER COLUMN "publisher" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Author" DROP COLUMN "avatarImageId",
ADD COLUMN     "avatarImage" TEXT,
ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "teamMemberId" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- DropTable
DROP TABLE "AvatarImage";

-- CreateIndex
CREATE INDEX "Article_status_isDeleted_idx" ON "Article"("status", "isDeleted");

-- CreateIndex
CREATE INDEX "Article_publishedAt_idx" ON "Article"("publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleAuthor_articleId_authorId_key" ON "ArticleAuthor"("articleId", "authorId");

-- CreateIndex
CREATE INDEX "ArticleReference_articleId_order_idx" ON "ArticleReference"("articleId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleReference_articleId_key_key" ON "ArticleReference"("articleId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleTag_articleId_tagId_key" ON "ArticleTag"("articleId", "tagId");

-- CreateIndex
CREATE UNIQUE INDEX "ArticleTopic_articleId_topicId_key" ON "ArticleTopic"("articleId", "topicId");

-- CreateIndex
CREATE UNIQUE INDEX "Author_teamMemberId_key" ON "Author"("teamMemberId");

-- AddForeignKey
ALTER TABLE "ArticleTopic" ADD CONSTRAINT "ArticleTopic_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleServiceActivity" ADD CONSTRAINT "ArticleServiceActivity_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleTag" ADD CONSTRAINT "ArticleTag_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleReference" ADD CONSTRAINT "ArticleReference_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Author" ADD CONSTRAINT "Author_teamMemberId_fkey" FOREIGN KEY ("teamMemberId") REFERENCES "TeamMember"("teamMemberId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArticleAuthor" ADD CONSTRAINT "ArticleAuthor_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;
