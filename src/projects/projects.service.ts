import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import {
  cursorOf,
  type Page,
  type PageQueryDto,
  toPage,
} from '../common/pagination.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateProjectDto, ProjectDto } from './projects.dto.js';

@Injectable()
export class ProjectsService {
  constructor(private readonly prisma: PrismaService) {}

  create(
    user: AuthUser,
    { name, description }: CreateProjectDto,
  ): Promise<ProjectDto> {
    return this.projects().create({
      organizationId: user.organizationId,
      name,
      description: description ?? null,
    });
  }

  async list(user: AuthUser, query: PageQueryDto): Promise<Page<ProjectDto>> {
    const rows = await this.projects()
      .where({ organizationId: user.organizationId })
      .orderBy((p) => p.id.asc())
      .cursor(cursorOf(query))
      .limit(query.limit + 1)
      .all();
    return toPage(rows, query.limit);
  }

  /** Names are unique within an organization. */
  async get(user: AuthUser, name: string): Promise<ProjectDto> {
    const project = await this.projects()
      .where({ organizationId: user.organizationId, name })
      .first();
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  private projects() {
    return this.prisma.db.orm.public.Project.select(
      'id',
      'name',
      'description',
      'createdAt',
      'updatedAt',
    );
  }
}
