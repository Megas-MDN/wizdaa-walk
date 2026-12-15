import {
  AuthorizationModule,
  AuthorizationService,
} from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import type { AuthUser } from '../auth/auth-user.js';
import { requiredState, TaskPolicy } from './task.policy.js';

const userOf = (id: string, role: AuthUser['role']): AuthUser => ({
  id,
  role,
  organizationId: 'org',
  email: `${id}@example.com`,
  name: id,
});

const admin = userOf('admin', 'ADMIN');
const creator = userOf('creator', 'MEMBER');
const assignee = userOf('assignee', 'MEMBER');
const outsider = userOf('outsider', 'MEMBER');

const assigned = { createdById: 'creator', assigneeId: 'assignee' };
const unassigned = { createdById: 'creator', assigneeId: null };

describe('TaskPolicy', () => {
  // Through the real service, so before() runs as it does in the app.
  let authorization: AuthorizationService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [TaskPolicy],
    }).compile();
    await moduleRef.init();
    authorization = moduleRef.get(AuthorizationService);
  });

  it.each([
    [creator, undefined, true],
    [creator, null, true],
    [creator, 'creator', true],
    [creator, 'outsider', false],
    [admin, 'outsider', true],
  ])('create: $id assigning %s is %s', async (user, assigneeId, allowed) => {
    await expect(
      authorization.can(TaskPolicy, 'create', user, assigneeId),
    ).resolves.toBe(allowed);
  });

  it.each([
    // Editing title, description or status
    [admin, assigned, {}, true],
    [creator, assigned, {}, true],
    [assignee, assigned, {}, true],
    [outsider, assigned, {}, false],
    [outsider, unassigned, {}, false],
    // Claiming; a task taken by someone else is refused by the write, with 409
    [outsider, unassigned, { assigneeId: 'outsider' }, true],
    [creator, unassigned, { assigneeId: 'creator' }, true],
    [outsider, assigned, { assigneeId: 'outsider' }, true],
    // Dropping
    [assignee, assigned, { assigneeId: null }, true],
    [creator, assigned, { assigneeId: null }, false],
    [outsider, assigned, { assigneeId: null }, false],
    // Assigning somebody else
    [creator, unassigned, { assigneeId: 'outsider' }, false],
    [assignee, assigned, { assigneeId: 'outsider' }, false],
    [outsider, unassigned, { assigneeId: 'creator' }, false],
    [admin, assigned, { assigneeId: 'outsider' }, true],
    [admin, assigned, { assigneeId: null }, true],
    // Sending the current value
    [creator, assigned, { assigneeId: 'assignee' }, true],
    [assignee, assigned, { assigneeId: 'assignee' }, true],
    [creator, unassigned, { assigneeId: null }, true],
    [outsider, assigned, { assigneeId: 'assignee' }, false],
    [outsider, unassigned, { assigneeId: null }, false],
  ])(
    'update: $id on %o with %o is %s',
    async (user, task, changes, allowed) => {
      await expect(
        authorization.can(TaskPolicy, 'update', user, task, changes),
      ).resolves.toBe(allowed);
    },
  );

  it.each([
    [admin, true],
    [creator, true],
    [assignee, false],
    [outsider, false],
  ])('delete: $id is %s', async (user, allowed) => {
    await expect(
      authorization.can(TaskPolicy, 'delete', user, assigned),
    ).resolves.toBe(allowed);
  });
});

describe('requiredState', () => {
  it.each([
    ['an admin relies on nothing', admin, assigned, { assigneeId: null }, {}],
    ['a creator editing relies on nothing', creator, assigned, {}, {}],
    [
      'an assignee editing must still be the assignee',
      assignee,
      assigned,
      {},
      { assigneeId: 'assignee' },
    ],
    [
      'a drop needs the caller to still be the assignee',
      assignee,
      assigned,
      { assigneeId: null },
      { assigneeId: 'assignee' },
    ],
    [
      'a claim needs the task to be free, whatever was read',
      outsider,
      assigned,
      { assigneeId: 'outsider' },
      { assigneeId: null },
    ],
    [
      'a creator repeating the assignee needs it to be current',
      creator,
      assigned,
      { assigneeId: 'assignee' },
      { assigneeId: 'assignee' },
    ],
  ])('%s', (_, user, task, changes, expected) => {
    expect(requiredState(user, task, changes)).toEqual(expected);
  });
});
