ALTER TABLE "Webpage" ADD COLUMN "seoTitle" TEXT,
ADD COLUMN "seoDescription" TEXT;

CREATE TABLE "PageBlock" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "webpageId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "props" JSONB NOT NULL DEFAULT '{}',
    "order" INTEGER NOT NULL DEFAULT 0,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "PageBlock_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PageBlock_webpageId_order_idx" ON "PageBlock"("webpageId", "order");

ALTER TABLE "PageBlock" ADD CONSTRAINT "PageBlock_webpageId_fkey" FOREIGN KEY ("webpageId") REFERENCES "Webpage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
