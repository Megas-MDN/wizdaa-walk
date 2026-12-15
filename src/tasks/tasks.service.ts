import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import { cursorOf, type Page, toPage } from '../common/pagination.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  CreateTaskDto,
  TaskDto,
  TaskQueryDto,
  UpdateTaskDto,
} from './task.dto.js';
import { isClaim, requiredState, TaskPolicy } from './task.policy.js';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authorization: AuthorizationService,
  ) {}

  async create(
    user: AuthUser,
    projectId: string,
    { title, description, status, assigneeId }: CreateTaskDto,
  ): Promise<TaskDto> {
    await this.authorization.authorize(TaskPolicy, 'create', user, assigneeId);
    return this.tasks.create({
      title,
      description,
      status,
      assigneeId,
      organizationId: user.organizationId,
      projectId,
      createdById: user.id,
    });
  }

  async list(
    user: AuthUser,
    projectId: string,
    query: TaskQueryDto,
  ): Promise<Page<TaskDto>> {
    const { organizationId } = user;
    const { status, assigneeId } = query;
    // The ORM leaves out a filter whose value is undefined.
    const rows = await this.tasks
      .where({ organizationId, projectId, status, assigneeId })
      .orderBy((t) => t.id.asc())
      .cursor(cursorOf(query))
      .limit(query.limit + 1)
      .all();
    // A task proves that its project exists, so only an empty page needs this.
    if (rows.length === 0) {
      const project = await this.prisma.db.orm.public.Project.select('id')
        .where({ organizationId, id: projectId })
        .first();
      if (!project) throw new NotFoundException('Project not found');
    }
    return toPage(rows, query.limit);
  }

  async get(user: AuthUser, projectId: string, id: string): Promise<TaskDto> {
    const task = await this.tasks
      .where({ organizationId: user.organizationId, projectId, id })
      .first();
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  async update(
    user: AuthUser,
    projectId: string,
    id: string,
    changes: UpdateTaskDto,
  ): Promise<TaskDto> {
    const task = await this.get(user, projectId, id);
    await this.authorization.authorize(
      TaskPolicy,
      'update',
      user,
      task,
      changes,
    );
    if (changesNothing(task, changes)) return task;

    const updated = await this.tasks
      .where({
        organizationId: user.organizationId,
        projectId,
        id,
        ...requiredState(user, task, changes),
      })
      .update(changes);
    if (updated) return updated;

    await this.get(user, projectId, id); // 404 when the task is gone
    throw new ConflictException(
      isClaim(user, task, changes)
        ? 'Task is already assigned'
        : 'Task assignee has changed',
    );
  }

  async delete(user: AuthUser, projectId: string, id: string): Promise<void> {
    const task = await this.get(user, projectId, id);
    await this.authorization.authorize(TaskPolicy, 'delete', user, task);
    const deleted = await this.tasks
      .where({ organizationId: user.organizationId, projectId, id })
      .delete();
    if (!deleted) throw new NotFoundException('Task not found');
  }

  /** Every read and write returns exactly the fields of TaskDto. */
  private get tasks() {
    return this.prisma.db.orm.public.Task.select(
      'id',
      'projectId',
      'title',
      'description',
      'status',
      'assigneeId',
      'createdById',
      'createdAt',
      'updatedAt',
    );
  }
}

function changesNothing(task: TaskDto, changes: UpdateTaskDto): boolean {
  const fields = Object.keys(changes) as (keyof UpdateTaskDto)[];
  return fields.every(
    (field) => changes[field] === undefined || changes[field] === task[field],
  );
}
