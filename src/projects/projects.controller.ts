import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { PageQueryDto } from '../common/pagination.js';
import { ProjectPolicy } from './project.policy.js';
import {
  CreateProjectDto,
  ProjectDto,
  ProjectPageDto,
} from './projects.dto.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('projects')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid or unknown fields' })
@ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post()
  @Can(ProjectPolicy, 'create')
  @ApiCreatedResponse({ type: ProjectDto })
  @ApiForbiddenResponse({ description: 'Only an ADMIN can create projects' })
  @ApiConflictResponse({ description: 'Project name already in use' })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateProjectDto,
  ): Promise<ProjectDto> {
    return this.projects.create(user, body);
  }

  @Get()
  @Can.Anyone()
  @ApiOkResponse({ type: ProjectPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: PageQueryDto,
  ): Promise<ProjectPageDto> {
    return this.projects.list(user, query);
  }

  @Get(':name')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get a project by its name',
    description:
      "Names are unique within an organization. Use the project's id for the task routes.",
  })
  @ApiParam({
    name: 'name',
    description: 'Exact name, case-sensitive',
    example: 'Website',
  })
  @ApiOkResponse({ type: ProjectDto })
  @ApiNotFoundResponse({ description: 'Project not found' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('name') name: string,
  ): Promise<ProjectDto> {
    return this.projects.get(user, name);
  }
}
