import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  AddWorkToProjectDto,
  CreateProjectMetricDto,
  CreateProjectNoteDto,
  ProjectCreateDto,
  UpdateProjectDto,
  UpdateProjectMetricDto,
} from './project.dto';
import { GeneratorService } from 'src/common/generator/generator.service';
import { ProjectMetricService } from './services/project-metric.service';

const PROJECT_INCLUDE = {
  metrics: { orderBy: { order: 'asc' } },
  work: { include: { work: true }, orderBy: { order: 'asc' } },
  industries: { orderBy: { order: 'asc' } },
  locations: { orderBy: { order: 'asc' } },
  tags: true,
  features: { orderBy: { order: 'asc' } },
  showcase: { orderBy: { order: 'asc' } },
  partners: { orderBy: { order: 'asc' } },
  images: {
    include: {
      media: { select: { id: true, url: true, width: true, height: true } },
    },
    orderBy: { order: 'asc' },
  },
  teamMembers: {
    include: {
      teamRole: { select: { id: true, role: true } },
      teamMember: {
        select: { teamMemberId: true, firstName: true, lastName: true },
      },
    },
    orderBy: { order: 'asc' },
  },
  stakeholders: {
    include: {
      stakeholder: {
        select: { stakeholderId: true, name: true, organization: true },
      },
    },
    orderBy: { order: 'asc' },
  },
  notes: {
    include: {
      author: {
        select: { teamMemberId: true, firstName: true, lastName: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  },
} satisfies Prisma.ProjectInclude;

const optional = (value?: string | null) =>
  value === undefined ? undefined : value || null;

const optionalDate = (value?: string | null) =>
  value === undefined ? undefined : value ? new Date(value) : null;

const unique = (ids: string[]) => [...new Set(ids)];

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: GeneratorService,
    private readonly metricService: ProjectMetricService,
  ) {}

  async getAllProjects() {
    try {
      return await this.prisma.project.findMany({
        where: { isDeleted: false },
        include: {
          client: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          metrics: { select: { status: true } },
          work: { select: { workId: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });
    } catch (error) {
      this.logger.error('Error fetching projects', error);
      throw error;
    }
  }

  async getAllProjectsForClient() {}

  async getProjectById(projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, isDeleted: false },
      include: PROJECT_INCLUDE,
    });

    if (!project) throw new NotFoundException('Project not found');

    return { project };
  }

  async getProjectByCode(code: string) {
    const project = await this.prisma.project.findFirst({
      where: { code, isDeleted: false },
      include: PROJECT_INCLUDE,
    });

    if (!project) throw new NotFoundException('Project not found');

    return project;
  }

  async createProject(data: ProjectCreateDto) {
    try {
      const slug = await this.generator.generateProjectSlug(data.title);

      const project = await this.prisma.project.create({
        data: {
          title: data.title,
          slug,
          code: data.code,
          clientId: data.clientId,
        },
      });

      return {
        message: 'Project created successfully',
        project,
        projects: await this.getAllProjects(),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('A project with this code already exists');
      }
      this.logger.error('Error creating project', error);
      throw error;
    }
  }

  async updateProject(data: UpdateProjectDto) {
    const existing = await this.prisma.project.findFirst({
      where: { id: data.id, isDeleted: false },
      select: { id: true, publishedAt: true },
    });

    if (!existing) throw new NotFoundException('Project not found');

    const id = data.id;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.project.update({
          where: { id },
          data: {
            code: data.code || undefined,
            title: data.title || undefined,
            slug: data.slug || undefined,
            clientId: data.clientId || undefined,
            categoryId: optional(data.categoryId),

            heroDescription: data.heroDescription,
            heroImageUrl: optional(data.heroImageUrl),
            heroImageAlt: data.heroImageAlt,
            introLead: data.introLead,
            introBody: data.introBody,
            story: data.story,
            clientContext: data.clientContext,

            detailMode: data.detailMode,
            hiddenSections: data.hiddenSections,
            status: data.status,
            publishStatus: data.publishStatus,
            publishedAt:
              data.publishStatus === 'PUBLISHED' && !existing.publishedAt
                ? new Date()
                : undefined,

            startDate: optionalDate(data.startDate),
            endDate: optionalDate(data.endDate),
            projectLeadId: optional(data.projectLeadId),
            budget: data.budget,
            budgetCurrency: data.budgetCurrency,
          },
        });

        if (data.industryIds) {
          await tx.projectIndustry.deleteMany({ where: { projectId: id } });
          await tx.projectIndustry.createMany({
            data: unique(data.industryIds).map((industryId, order) => ({
              projectId: id,
              industryId,
              order,
            })),
          });
        }

        if (data.locationIds) {
          await tx.projectLocation.deleteMany({ where: { projectId: id } });
          await tx.projectLocation.createMany({
            data: unique(data.locationIds).map((locationId, order) => ({
              projectId: id,
              locationId,
              order,
            })),
          });
        }

        if (data.tagIds) {
          await tx.projectTag.deleteMany({ where: { projectId: id } });
          await tx.projectTag.createMany({
            data: unique(data.tagIds).map((tagId) => ({
              projectId: id,
              tagId,
            })),
          });
        }

        if (data.features) {
          await tx.projectFeature.deleteMany({ where: { projectId: id } });
          await tx.projectFeature.createMany({
            data: data.features.map((f, order) => ({
              projectId: id,
              title: f.title,
              description: f.description || null,
              image: f.image || null,
              imageAlt: f.imageAlt || null,
              order,
            })),
          });
        }

        if (data.showcase) {
          await tx.projectShowcaseBlock.deleteMany({
            where: { projectId: id },
          });
          await tx.projectShowcaseBlock.createMany({
            data: data.showcase.map((b, order) => ({
              projectId: id,
              heading: b.heading,
              body: b.body || null,
              image: b.image || null,
              imageAlt: b.imageAlt || null,
              layout: b.layout,
              textPosition: b.textPosition ?? 'LEFT',
              order,
            })),
          });
        }

        if (data.partners) {
          await tx.projectPartner.deleteMany({ where: { projectId: id } });
          await tx.projectPartner.createMany({
            data: data.partners.map((p, order) => ({
              projectId: id,
              name: p.name,
              logo: p.logo || null,
              logoAlt: p.logoAlt || null,
              url: p.url || null,
              published: p.published ?? false,
              order,
            })),
          });
        }

        if (data.teamMembers) {
          const members = data.teamMembers.filter(
            (m, i, all) =>
              all.findIndex((x) => x.memberId === m.memberId) === i,
          );
          const roleNames = [
            ...new Set(members.map((m) => m.role.trim()).filter(Boolean)),
          ];
          const roles = await Promise.all(
            roleNames.map((role) =>
              tx.teamRole.upsert({
                where: { role },
                update: {},
                create: { role, description: '' },
              }),
            ),
          );
          const roleId = new Map(roles.map((r) => [r.role, r.id]));

          await tx.projectTeamMember.deleteMany({ where: { projectId: id } });
          await tx.projectTeamMember.createMany({
            data: members
              .filter((m) => roleId.has(m.role.trim()))
              .map((m, order) => ({
                projectId: id,
                memberId: m.memberId,
                roleId: roleId.get(m.role.trim())!,
                allocationPercent: m.allocationPercent ?? null,
                order,
              })),
          });
        }

        if (data.stakeholders) {
          const stakeholders = data.stakeholders.filter(
            (s, i, all) =>
              all.findIndex((x) => x.stakeholderId === s.stakeholderId) === i,
          );
          await tx.projectStakeholder.deleteMany({ where: { projectId: id } });
          await tx.projectStakeholder.createMany({
            data: stakeholders.map((s, order) => ({
              projectId: id,
              stakeholderId: s.stakeholderId,
              roleTitle: s.roleTitle || null,
              order,
            })),
          });
        }

        if (data.images) {
          const seen = new Set<string>();
          const images = data.images.filter((img) =>
            seen.has(img.mediaId) ? false : (seen.add(img.mediaId), true),
          );
          await tx.projectImage.deleteMany({ where: { projectId: id } });
          await tx.projectImage.createMany({
            data: images.map((img, order) => ({
              projectId: id,
              mediaId: img.mediaId,
              slot: img.slot,
              altText: img.altText || null,
              caption: img.caption || null,
              order,
            })),
          });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'That URL or project code is already used by another project',
          );
        }
        if (error.code === 'P2003') {
          throw new BadRequestException(
            'Something linked to this project no longer exists. Reload and try again.',
          );
        }
      }
      this.logger.error('Error updating project', error);
      throw error;
    }

    const { project } = await this.getProjectById(id);
    return project;
  }

  async deleteProject(projectId: string) {
    try {
      const existingProject = await this.prisma.project.findFirst({
        where: { id: projectId, isDeleted: false },
      });

      if (!existingProject) {
        this.logger.warn(`Project with ID "${projectId}" not found`);
        throw new NotFoundException('Project not found');
      }

      await this.prisma.project.update({
        where: { id: projectId },
        data: { isDeleted: true, deletedAt: new Date() },
      });

      return {
        message: 'Project deleted successfully',
        projects: await this.getAllProjects(),
      };
    } catch (error) {
      this.logger.error('Error deleting project', error);
      throw error;
    }
  }

  async createProjectMetric(data: CreateProjectMetricDto) {
    return this.metricService.createMetric(data);
  }

  async updateProjectMetric(data: UpdateProjectMetricDto) {
    return this.metricService.updateMetric(data);
  }

  async deleteProjectMetric(id: string) {
    return this.metricService.deleteMetric(id);
  }

  private getProjectWork(projectId: string) {
    return this.prisma.projectWork.findMany({
      where: { projectId },
      include: { work: true },
      orderBy: { order: 'asc' },
    });
  }

  async addWorkToProject(data: AddWorkToProjectDto) {
    try {
      await this.getProjectById(data.projectId);

      const count = await this.prisma.projectWork.count({
        where: { projectId: data.projectId },
      });

      await this.prisma.projectWork.createMany({
        data: unique(data.selectedWork).map((workId, i) => ({
          projectId: data.projectId,
          workId,
          order: count + i,
        })),
        skipDuplicates: true,
      });

      return {
        message: 'Work added successfully',
        work: await this.getProjectWork(data.projectId),
      };
    } catch (error) {
      this.logger.error('Error adding work to project', data);
      throw error;
    }
  }

  async removeWorkFromProject(projectId: string, workId: string) {
    await this.prisma.projectWork.deleteMany({ where: { projectId, workId } });

    return {
      message: 'Work removed successfully',
      work: await this.getProjectWork(projectId),
    };
  }

  private getProjectNotes(projectId: string) {
    return this.prisma.projectNote.findMany({
      where: { projectId },
      include: PROJECT_INCLUDE.notes.include,
      orderBy: { createdAt: 'desc' },
    });
  }

  async createProjectNote(data: CreateProjectNoteDto, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    const author = user
      ? await this.prisma.teamMember.findUnique({
          where: { email: user.email },
          select: { teamMemberId: true },
        })
      : null;

    if (!author) {
      throw new BadRequestException(
        'Your account isn’t linked to a team member, so notes can’t be signed. Add a team member with your email first.',
      );
    }

    await this.getProjectById(data.projectId);

    await this.prisma.projectNote.create({
      data: {
        projectId: data.projectId,
        authorId: author.teamMemberId,
        noteType: data.noteType,
        body: data.body,
      },
    });

    return {
      message: 'Note added',
      notes: await this.getProjectNotes(data.projectId),
    };
  }

  async deleteProjectNote(id: string) {
    const note = await this.prisma.projectNote.findUnique({ where: { id } });
    if (!note) throw new NotFoundException('Note not found');

    await this.prisma.projectNote.delete({ where: { id } });

    return {
      message: 'Note deleted',
      notes: await this.getProjectNotes(note.projectId),
    };
  }
}
