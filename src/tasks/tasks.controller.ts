import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import type { Page } from '../common/pagination.js';
import {
  CreateTaskDto,
  TaskDto,
  TaskPageDto,
  TaskQueryDto,
  UpdateTaskDto,
} from './task.dto.js';
import { TasksService } from './tasks.service.js';

// Everyone in the organization reads and creates tasks. What depends on the
// body or on the task is checked by the service, after the 404.
@ApiTags('tasks')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid id, query or body' })
@ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
@ApiNotFoundResponse({ description: 'Project or task not found' })
@Can.Anyone()
@Controller('projects/:projectId/tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Post()
  @ApiCreatedResponse({ type: TaskDto })
  @ApiForbiddenResponse({ description: 'A member assigned someone else' })
  @ApiUnprocessableEntityResponse({ description: 'Assignee is not eligible' })
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Body() body: CreateTaskDto,
  ): Promise<TaskDto> {
    return this.tasks.create(user, projectId, body);
  }

  @Get()
  @ApiOkResponse({ type: TaskPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Query() query: TaskQueryDto,
  ): Promise<Page<TaskDto>> {
    return this.tasks.list(user, projectId, query);
  }

  @Get(':taskId')
  @ApiOkResponse({ type: TaskDto })
  get(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ): Promise<TaskDto> {
    return this.tasks.get(user, projectId, taskId);
  }

  @Patch(':taskId')
  @ApiOkResponse({ type: TaskDto })
  @ApiForbiddenResponse({ description: 'Not allowed to make this change' })
  @ApiConflictResponse({
    description: 'Already assigned, or the assignee changed meanwhile',
  })
  @ApiUnprocessableEntityResponse({ description: 'Assignee is not eligible' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() body: UpdateTaskDto,
  ): Promise<TaskDto> {
    if (Object.values(body ?? {}).every((value) => value === undefined)) {
      throw new BadRequestException('Send at least one field to change');
    }
    return this.tasks.update(user, projectId, taskId, body);
  }

  @Delete(':taskId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ description: 'Not the creator of the task' })
  delete(
    @CurrentUser() user: AuthUser,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
  ): Promise<void> {
    return this.tasks.delete(user, projectId, taskId);
  }
}
