import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TaskPolicy } from './task.policy.js';
import { TasksService } from './tasks.service.js';

const member: AuthUser = {
  id: 'member',
  organizationId: 'org',
  email: 'member@example.com',
  name: 'Member',
  role: 'MEMBER',
};
const admin: AuthUser = { ...member, id: 'admin', role: 'ADMIN' };
const ids = { organizationId: 'org', projectId: 'project', id: 'task' };
const taskOf = (over: object = {}) => ({
  id: 'task',
  projectId: 'project',
  title: 'Title',
  description: null,
  status: 'TODO',
  assigneeId: null,
  createdById: 'member',
  ...over,
});

describe('TasksService', () => {
  // Chainable stand-in for an ORM collection. The real SQL runs in the e2e tests.
  const collection = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    cursor: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn(),
    first: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const { all, first, create, update, where } = collection;
  let service: TasksService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [
        TasksService,
        TaskPolicy,
        {
          provide: PrismaService,
          useValue: {
            db: { orm: { public: { Task: collection, Project: collection } } },
          },
        },
      ],
    }).compile();
    await moduleRef.init();
    service = moduleRef.get(TasksService);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    for (const run of [all, first, create, update, collection.delete]) {
      run.mockReset();
    }
  });

  describe('create', () => {
    it('takes the organization and the creator from the caller', async () => {
      create.mockResolvedValue(taskOf());

      await service.create(member, 'project', { title: 'Title' });

      expect(create).toHaveBeenCalledWith({
        title: 'Title',
        organizationId: 'org',
        projectId: 'project',
        createdById: 'member',
      });
    });

    it('refuses a member assigning someone else without any query', async () => {
      await expect(
        service.create(member, 'project', { title: 'x', assigneeId: 'other' }),
      ).rejects.toMatchObject({ status: 403 });
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    it('looks for the project only when the page is empty', async () => {
      all.mockResolvedValue([taskOf()]);
      await expect(
        service.list(member, 'project', { limit: 20 }),
      ).resolves.toEqual({ items: [taskOf()], nextCursor: null });
      expect(first).not.toHaveBeenCalled();

      all.mockResolvedValue([]);
      first.mockResolvedValue({ id: 'project' });
      await expect(
        service.list(member, 'project', { limit: 20 }),
      ).resolves.toEqual({ items: [], nextCursor: null });
    });

    it('answers 404 when the project does not exist', async () => {
      all.mockResolvedValue([]);
      first.mockResolvedValue(null);

      await expect(
        service.list(member, 'project', { limit: 20 }),
      ).rejects.toMatchObject({ status: 404, message: 'Project not found' });
    });
  });

  describe('update', () => {
    it('writes a claim only while the task is free', async () => {
      const claimed = taskOf({ assigneeId: 'member', createdById: 'other' });
      first.mockResolvedValue(taskOf({ createdById: 'other' }));
      update.mockResolvedValue(claimed);

      await expect(
        service.update(member, 'project', 'task', { assigneeId: 'member' }),
      ).resolves.toEqual(claimed);
      expect(where).toHaveBeenLastCalledWith({ ...ids, assigneeId: null });
    });

    it('puts no condition on the write of an admin', async () => {
      first.mockResolvedValue(taskOf({ assigneeId: 'member' }));
      update.mockResolvedValue(taskOf());

      await service.update(admin, 'project', 'task', { assigneeId: null });

      expect(where).toHaveBeenLastCalledWith(ids);
    });

    it('writes nothing when every value is the current one', async () => {
      const task = taskOf({ assigneeId: 'other' });
      first.mockResolvedValue(task);

      await expect(
        service.update(member, 'project', 'task', {
          title: undefined,
          status: 'TODO',
          assigneeId: 'other',
        }),
      ).resolves.toEqual(task);
      expect(update).not.toHaveBeenCalled();
    });

    it('writes nothing when the caller may not edit the task', async () => {
      first.mockResolvedValue(taskOf({ createdById: 'other' }));

      await expect(
        service.update(member, 'project', 'task', { title: 'New' }),
      ).rejects.toMatchObject({ status: 403 });
      expect(update).not.toHaveBeenCalled();
    });

    it('answers 409 when another claim won the race', async () => {
      first
        .mockResolvedValueOnce(taskOf())
        .mockResolvedValueOnce(taskOf({ assigneeId: 'other' }));
      update.mockResolvedValue(null);

      await expect(
        service.update(member, 'project', 'task', { assigneeId: 'member' }),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Task is already assigned',
      });
    });

    it('answers 409 when the caller stopped being the assignee', async () => {
      first
        .mockResolvedValueOnce(
          taskOf({ createdById: 'other', assigneeId: 'member' }),
        )
        .mockResolvedValueOnce(taskOf({ createdById: 'other' }));
      update.mockResolvedValue(null);

      await expect(
        service.update(member, 'project', 'task', { title: 'New' }),
      ).rejects.toMatchObject({
        status: 409,
        message: 'Task assignee has changed',
      });
      expect(where).toHaveBeenNthCalledWith(2, {
        ...ids,
        assigneeId: 'member',
      });
    });

    it('answers 404 when the task was deleted meanwhile', async () => {
      first.mockResolvedValueOnce(taskOf()).mockResolvedValueOnce(null);
      update.mockResolvedValue(null);

      await expect(
        service.update(member, 'project', 'task', { title: 'New' }),
      ).rejects.toMatchObject({ status: 404, message: 'Task not found' });
    });
  });

  describe('delete', () => {
    it('deletes within the organization and project', async () => {
      first.mockResolvedValue(taskOf());
      collection.delete.mockResolvedValue(taskOf());

      await service.delete(member, 'project', 'task');

      expect(where).toHaveBeenLastCalledWith(ids);
    });

    it('answers 404 when another delete won the race', async () => {
      first.mockResolvedValue(taskOf());
      collection.delete.mockResolvedValue(null);

      await expect(
        service.delete(member, 'project', 'task'),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('refuses the assignee', async () => {
      first.mockResolvedValue(
        taskOf({ createdById: 'other', assigneeId: 'member' }),
      );

      await expect(
        service.delete(member, 'project', 'task'),
      ).rejects.toMatchObject({ status: 403 });
      expect(collection.delete).not.toHaveBeenCalled();
    });
  });
});
