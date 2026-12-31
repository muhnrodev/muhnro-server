ALTER TABLE "Organization" RENAME TO "AuthorOrganization";

ALTER TABLE "AuthorOrganization" RENAME CONSTRAINT "Organization_pkey" TO "AuthorOrganization_pkey";

CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

CREATE TYPE "OrganizationJoinMethod" AS ENUM ('CREATED', 'CODE', 'LINK', 'EMAIL');

CREATE TYPE "OrganizationJoinRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'CANCELLED');

CREATE TYPE "OrganizationInviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED');

CREATE TYPE "OrganizationEventType" AS ENUM ('CREATED', 'DETAILS_UPDATED', 'OWNER_CHANGED', 'SUSPENDED', 'REINSTATED', 'JOIN_CODE_REPLACED', 'JOIN_SETTINGS_CHANGED', 'JOIN_REQUESTED', 'JOIN_REQUEST_APPROVED', 'JOIN_REQUEST_DECLINED', 'MEMBER_INVITED', 'MEMBER_JOINED', 'MEMBER_ROLE_CHANGED', 'MEMBER_REMOVED', 'MEMBER_LEFT', 'DEPENDENT_INVITED', 'DEPENDENT_ADDED', 'DEPENDENT_REMOVED', 'PARENT_JOINED', 'PARENT_LEFT');

CREATE TABLE "Organization" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "logo" TEXT,
    "joinCode" TEXT NOT NULL,
    "isJoiningEnabled" BOOLEAN NOT NULL DEFAULT true,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
    "parentId" TEXT,
    "parentJoinedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Organization_parent_not_self" CHECK ("parentId" <> "id")
);

CREATE TABLE "OrganizationMember" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
    "joinedVia" "OrganizationJoinMethod" NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationJoinRequest" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "joinedVia" "OrganizationJoinMethod" NOT NULL,
    "status" "OrganizationJoinRequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "decidedById" TEXT,

    CONSTRAINT "OrganizationJoinRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationInvite" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "organizationId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
    "tokenHash" TEXT NOT NULL,
    "status" "OrganizationInviteStatus" NOT NULL DEFAULT 'PENDING',
    "invitedById" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "OrganizationInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DependentInvite" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "parentId" TEXT NOT NULL,
    "dependentId" TEXT NOT NULL,
    "message" TEXT,
    "status" "OrganizationInviteStatus" NOT NULL DEFAULT 'PENDING',
    "invitedById" TEXT,
    "respondedById" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "DependentInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationEvent" (
    "id" SERIAL NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorId" TEXT,
    "eventType" "OrganizationEventType" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB,

    CONSTRAINT "OrganizationEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OrganizationMember_userId_idx" ON "OrganizationMember"("userId");

CREATE UNIQUE INDEX "OrganizationMember_organizationId_userId_key" ON "OrganizationMember"("organizationId", "userId");

CREATE INDEX "OrganizationJoinRequest_organizationId_status_requestedAt_idx" ON "OrganizationJoinRequest"("organizationId", "status", "requestedAt");

CREATE INDEX "OrganizationJoinRequest_userId_idx" ON "OrganizationJoinRequest"("userId");

CREATE UNIQUE INDEX "OrganizationInvite_tokenHash_key" ON "OrganizationInvite"("tokenHash");

CREATE INDEX "OrganizationInvite_organizationId_status_sentAt_idx" ON "OrganizationInvite"("organizationId", "status", "sentAt");

CREATE INDEX "OrganizationInvite_email_idx" ON "OrganizationInvite"("email");

CREATE INDEX "DependentInvite_parentId_status_idx" ON "DependentInvite"("parentId", "status");

CREATE INDEX "DependentInvite_dependentId_status_idx" ON "DependentInvite"("dependentId", "status");

CREATE INDEX "OrganizationEvent_organizationId_occurredAt_idx" ON "OrganizationEvent"("organizationId", "occurredAt");

CREATE UNIQUE INDEX "Organization_username_key" ON "Organization"("username");

CREATE UNIQUE INDEX "Organization_joinCode_key" ON "Organization"("joinCode");

CREATE INDEX "Organization_parentId_idx" ON "Organization"("parentId");

CREATE INDEX "Organization_name_idx" ON "Organization"("name");

CREATE UNIQUE INDEX "OrganizationMember_one_owner_key" ON "OrganizationMember"("organizationId") WHERE "role" = 'OWNER';

CREATE UNIQUE INDEX "OrganizationJoinRequest_one_pending_key" ON "OrganizationJoinRequest"("organizationId", "userId") WHERE "status" = 'PENDING';

CREATE UNIQUE INDEX "OrganizationInvite_one_pending_key" ON "OrganizationInvite"("organizationId", "email") WHERE "status" = 'PENDING';

CREATE UNIQUE INDEX "DependentInvite_one_pending_key" ON "DependentInvite"("parentId", "dependentId") WHERE "status" = 'PENDING';

ALTER TABLE "Organization" ADD CONSTRAINT "Organization_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationMember" ADD CONSTRAINT "OrganizationMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationJoinRequest" ADD CONSTRAINT "OrganizationJoinRequest_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationJoinRequest" ADD CONSTRAINT "OrganizationJoinRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationJoinRequest" ADD CONSTRAINT "OrganizationJoinRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "OrganizationInvite" ADD CONSTRAINT "OrganizationInvite_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationInvite" ADD CONSTRAINT "OrganizationInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DependentInvite" ADD CONSTRAINT "DependentInvite_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DependentInvite" ADD CONSTRAINT "DependentInvite_dependentId_fkey" FOREIGN KEY ("dependentId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DependentInvite" ADD CONSTRAINT "DependentInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "DependentInvite" ADD CONSTRAINT "DependentInvite_respondedById_fkey" FOREIGN KEY ("respondedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "OrganizationEvent" ADD CONSTRAINT "OrganizationEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationEvent" ADD CONSTRAINT "OrganizationEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
