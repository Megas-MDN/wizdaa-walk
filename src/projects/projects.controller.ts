import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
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
@ApiBadRequestResponse({ description: 'Invalid id, or invalid fields' })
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

  @Get(':projectId')
  @Can.Anyone()
  @ApiOkResponse({ type: ProjectDto })
  @ApiNotFoundResponse({ description: 'Project not found' })
  get(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
  ): Promise<ProjectDto> {
    return this.projects.get(user, projectId);
  }
}
