-- CreateEnum
CREATE TYPE "ArticleAccess" AS ENUM ('OPEN', 'LOGIN', 'PAID');

-- AlterTable
ALTER TABLE "Article" ADD COLUMN     "accentColor" VARCHAR(7),
ADD COLUMN     "access" "ArticleAccess" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "allowOneTimeRead" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "backgroundColor" VARCHAR(7),
ADD COLUMN     "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
ADD COLUMN     "includedInMembership" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "oneTimePrice" DECIMAL(10,2),
ADD COLUMN     "previewParagraphs" INTEGER NOT NULL DEFAULT 2;

-- AlterTable
ALTER TABLE "ArticleImage" ADD COLUMN     "credit" TEXT;

-- AlterTable
ALTER TABLE "News" ADD COLUMN     "accentColor" VARCHAR(7);

-- CreateTable
CREATE TABLE "ArticleResource" (
    "resourceId" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "articleId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArticleResource_pkey" PRIMARY KEY ("resourceId")
);

-- CreateIndex
CREATE INDEX "ArticleResource_articleId_order_idx" ON "ArticleResource"("articleId", "order");

-- AddForeignKey
ALTER TABLE "ArticleResource" ADD CONSTRAINT "ArticleResource_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("articleId") ON DELETE CASCADE ON UPDATE CASCADE;
