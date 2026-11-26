/*
  Warnings:

  - The `value` column on the `ProjectMetric` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "ProjectMetric" ADD COLUMN     "prefix" TEXT,
ADD COLUMN     "suffix" TEXT,
DROP COLUMN "value",
ADD COLUMN     "value" DOUBLE PRECISION;
