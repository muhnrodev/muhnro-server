import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';

export const LEVEL_LIMIT = 5;

export type OrganizationNode = {
  id: string;
  name: string;
  username: string;
  logo: string | null;
  parentId: string | null;
  level: number;
};

@Injectable()
export class OrganizationTreeService {
  constructor(private readonly prisma: PrismaService) {}

  async getLevels(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();

    const rows = await this.prisma.$queryRaw<{ id: string; level: number }[]>`
      WITH RECURSIVE climb AS (
        SELECT "id" AS "startId", "parentId", 1 AS "level"
        FROM "Organization"
        WHERE "id" IN (${Prisma.join(ids)})
        UNION ALL
        SELECT climb."startId", parent."parentId", climb."level" + 1
        FROM climb
        JOIN "Organization" parent ON parent."id" = climb."parentId"
      )
      SELECT "startId" AS "id", MAX("level")::int AS "level"
      FROM climb
      GROUP BY "startId"
    `;

    return new Map(rows.map(({ id, level }) => [id, level]));
  }

  async getAncestors(
    id: string,
    client: TxClient = this.prisma,
  ): Promise<OrganizationNode[]> {
    return client.$queryRaw<OrganizationNode[]>`
      WITH RECURSIVE climb AS (
        SELECT parent."id", parent."name", parent."username", parent."logo", parent."parentId", 1 AS "distance"
        FROM "Organization" child
        JOIN "Organization" parent ON parent."id" = child."parentId"
        WHERE child."id" = ${id}
        UNION ALL
        SELECT parent."id", parent."name", parent."username", parent."logo", parent."parentId", climb."distance" + 1
        FROM climb
        JOIN "Organization" parent ON parent."id" = climb."parentId"
      )
      SELECT "id", "name", "username", "logo", "parentId",
        (ROW_NUMBER() OVER (ORDER BY "distance" DESC))::int AS "level"
      FROM climb
      ORDER BY "level"
    `;
  }

  async getDescendants(
    id: string,
    level: number,
    client: TxClient = this.prisma,
  ): Promise<OrganizationNode[]> {
    return client.$queryRaw<OrganizationNode[]>`
      WITH RECURSIVE descend AS (
        SELECT "id", "name", "username", "logo", "parentId", ${level}::int + 1 AS "level",
          ARRAY[lower("name"), "id"] AS "path"
        FROM "Organization"
        WHERE "parentId" = ${id}
        UNION ALL
        SELECT child."id", child."name", child."username", child."logo", child."parentId", descend."level" + 1,
          descend."path" || ARRAY[lower(child."name"), child."id"]
        FROM descend
        JOIN "Organization" child ON child."parentId" = descend."id"
      )
      SELECT "id", "name", "username", "logo", "parentId", "level"
      FROM descend
      ORDER BY "path"
    `;
  }
}
