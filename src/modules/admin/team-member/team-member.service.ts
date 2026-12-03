import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateTeamMemberDto, UpdateTeamMemberDto } from './team-member.dto';

@Injectable()
export class TeamMemberService {
  private readonly logger = new Logger(TeamMemberService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getTeamMembers() {
    try {
      const teamMembers = await this.prisma.teamMember.findMany({
        where: { isDeleted: false },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      });
      return teamMembers;
    } catch (error) {
      this.logger.error('Error fetching team members', error);
      throw error;
    }
  }

  async getTeamMemberById(teamMemberId: string) {
    try {
      const teamMember = await this.prisma.teamMember.findUnique({
        where: { teamMemberId, isDeleted: false },
      });
      return teamMember;
    } catch (error) {
      this.logger.error(
        `Error fetching team member with ID ${teamMemberId}`,
        error,
      );
      throw error;
    }
  }

  async createTeamMember(data: CreateTeamMemberDto) {
    const email = data.email.trim().toLowerCase();
    const fields = {
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      email,
      phone: data.phone || null,
      position: data.position?.trim() || null,
      department: data.department?.trim() || null,
      employmentType: data.employmentType,
    };

    try {
      const existing = await this.prisma.teamMember.findUnique({
        where: { email },
      });

      if (existing && !existing.isDeleted) {
        throw new ConflictException(
          'A team member with this email already exists',
        );
      }

      const teamMember = existing
        ? await this.prisma.teamMember.update({
            where: { teamMemberId: existing.teamMemberId },
            data: { ...fields, isDeleted: false, deletedAt: null },
          })
        : await this.prisma.teamMember.create({
            data: { ...fields, isDeleted: false },
          });

      return {
        message: existing
          ? 'Team member restored'
          : 'Team member created successfully',
        teamMember,
        teamMembers: await this.getTeamMembers(),
      };
    } catch (error) {
      this.logger.error('Error creating team member', error);
      throw error;
    }
  }

  async updateTeamMember(data: UpdateTeamMemberDto) {
    try {
      const existingTeamMember = await this.getTeamMemberById(
        data.teamMemberId,
      );

      if (!existingTeamMember) {
        this.logger.error(`Team member with ID ${data.teamMemberId} not found`);
        throw new NotFoundException(`Team member not found`);
      }

      const updatedTeamMember = await this.prisma.teamMember.update({
        where: { teamMemberId: data.teamMemberId },
        data: {
          firstName: data.firstName.trim(),
          lastName: data.lastName.trim(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone || null,
          position: data.position?.trim() || null,
          department: data.department?.trim() || null,
          employmentType: data.employmentType,
        },
      });

      return {
        message: 'Team member updated successfully',
        teamMember: updatedTeamMember,
        teamMembers: await this.getTeamMembers(),
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another team member already uses this email',
        );
      }
      this.logger.error('Error updating team member', error);
      throw error;
    }
  }

  async deleteTeamMember(teamMemberId: string) {
    try {
      const existingTeamMember = await this.getTeamMemberById(teamMemberId);

      if (!existingTeamMember) {
        this.logger.error(`Team member with ID ${teamMemberId} not found`);
        throw new NotFoundException(`Team member not found`);
      }

      await this.prisma.teamMember.update({
        where: { teamMemberId },
        data: { isDeleted: true, deletedAt: new Date() },
      });

      return {
        message: 'Team member deleted successfully',
        teamMembers: await this.getTeamMembers(),
      };
    } catch (error) {
      this.logger.error('Error deleting team member', error);
      throw error;
    }
  }
}
