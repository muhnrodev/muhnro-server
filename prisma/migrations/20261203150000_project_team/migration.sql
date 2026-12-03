ALTER TABLE "ProjectTeamMember" DROP CONSTRAINT "ProjectTeamMember_projectId_fkey";

ALTER TABLE "ProjectTeamMember" ALTER COLUMN "allocationPercent" DROP NOT NULL,
ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "ProjectTeamMember_projectId_memberId_key" ON "ProjectTeamMember"("projectId", "memberId");

ALTER TABLE "ProjectTeamMember" ADD CONSTRAINT "ProjectTeamMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
