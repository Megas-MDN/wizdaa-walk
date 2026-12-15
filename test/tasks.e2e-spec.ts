import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './support/app.js';
import {
  createTenant,
  createUser,
  type Tenant,
  type TestUser,
} from './support/fixtures.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('Tasks (e2e)', () => {
  let app: NestExpressApplication;
  let tenant: Tenant;
  let foreign: Tenant;
  let admin: TestUser;
  // The three members of every permission test, by what they are to the task.
  let creator: TestUser;
  let assignee: TestUser;
  let outsider: TestUser;

  beforeAll(async () => {
    app = await createTestApp();
    [tenant, foreign] = await Promise.all([
      createTenant(app),
      createTenant(app),
    ]);
    ({ admin, member: creator, otherMember: assignee } = tenant);
    outsider = await createUser(app, tenant.organization.id, 'MEMBER');
  });

  afterAll(async () => {
    await app?.close();
  });

  const orm = () => app.get(PrismaService).db.orm.public;

  const call = (
    user: TestUser,
    method: Method,
    path = '',
    projectId = tenant.project.id,
  ) =>
    request(app.getHttpServer())
      [method](`/projects/${projectId}/tasks${path}`)
      .set('authorization', user.authorization);

  const patch = (user: TestUser, id: string, body: object) =>
    call(user, 'patch', `/${id}`).send(body);

  const createProject = (name: string) =>
    orm().Project.create({ organizationId: tenant.organization.id, name });

  /** A task by `creator`, written straight to the database. */
  const seed = (over: { assigneeId?: string; projectId?: string } = {}) =>
    orm().Task.create({
      organizationId: tenant.organization.id,
      projectId: tenant.project.id,
      createdById: creator.id,
      title: 'Seeded',
      ...over,
    });

  const stored = (id: string) => orm().Task.first({ id });

  describe('CRUD', () => {
    it('creates, reads, edits and deletes a task', async () => {
      const created = await call(creator, 'post')
        .send({ title: '  Write docs ', description: 'All of them' })
        .expect(201);
      expect(created.body).toEqual({
        id: expect.any(String),
        projectId: tenant.project.id,
        title: 'Write docs',
        description: 'All of them',
        status: 'TODO',
        assigneeId: null,
        createdById: creator.id,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      const { id } = created.body;

      const read = await call(outsider, 'get', `/${id}`).expect(200);
      expect(read.body).toEqual(created.body);

      const edited = await patch(creator, id, {
        title: 'Docs',
        description: null,
        status: 'DONE',
      }).expect(200);
      expect(edited.body).toEqual({
        ...created.body,
        title: 'Docs',
        description: null,
        status: 'DONE',
        updatedAt: expect.any(String),
      });

      const reopened = await patch(creator, id, { status: 'TODO' }).expect(200);
      expect(reopened.body.status).toBe('TODO');

      const deleted = await call(creator, 'delete', `/${id}`).expect(204);
      expect(deleted.body).toEqual({});
      const gone = await call(creator, 'get', `/${id}`).expect(404);
      expect(gone.body.message).toBe('Task not found');
    });

    it('accepts an initial status and null optional fields', async () => {
      const { body } = await call(creator, 'post')
        .send({
          title: 'x',
          status: 'IN_PROGRESS',
          description: null,
          assigneeId: null,
        })
        .expect(201);
      expect(body).toMatchObject({ status: 'IN_PROGRESS', description: null });
    });
  });

  describe('assigning on creation', () => {
    const create = (user: TestUser, assigneeId: string) =>
      call(user, 'post').send({ title: 'x', assigneeId });

    it('lets a member assign only themselves', async () => {
      const { body } = await create(creator, creator.id).expect(201);
      expect(body.assigneeId).toBe(creator.id);

      // Same answer whether or not the user exists, so nothing leaks.
      for (const id of [assignee.id, foreign.member.id, randomUUID()]) {
        await create(creator, id).expect(403);
      }
    });

    it('lets an admin assign anyone in the organization', async () => {
      for (const { id } of [admin, assignee]) {
        const { body } = await create(admin, id).expect(201);
        expect(body.assigneeId).toBe(id);
      }
    });
  });

  it('answers an admin the same for a missing and a foreign assignee', async () => {
    const { id } = await seed({ assigneeId: assignee.id });
    const bodies: unknown[] = [];
    for (const assigneeId of [randomUUID(), foreign.member.id]) {
      const created = await call(admin, 'post')
        .send({ title: 'x', assigneeId })
        .expect(422);
      const patched = await patch(admin, id, { assigneeId }).expect(422);
      bodies.push(created.body, patched.body);
    }

    expect(bodies[0]).toMatchObject({ message: 'Assignee is not eligible' });
    for (const body of bodies) expect(body).toEqual(bodies[0]);
    expect((await stored(id))?.assigneeId).toBe(assignee.id);
  });

  describe('permissions on an existing task', () => {
    // Read when a test runs: the users don't exist yet when tests are declared.
    const people = () => ({ admin, creator, assignee, outsider });
    type Person = keyof ReturnType<typeof people>;
    const idOf = (person: Person | null) => person && people()[person].id;

    it.each<[Person, number]>([
      ['admin', 200],
      ['creator', 200],
      ['assignee', 200],
      ['outsider', 403],
    ])('edit by %s: %i', async (person, status) => {
      const { id } = await seed({ assigneeId: assignee.id });
      const changes = { title: 'New', description: 'New', status: 'DONE' };

      for (const [field, value] of Object.entries(changes)) {
        await patch(people()[person], id, { [field]: value }).expect(status);
      }

      const task = await stored(id);
      if (status === 200) expect(task).toMatchObject(changes);
      else expect(task).toMatchObject({ title: 'Seeded', status: 'TODO' });
    });

    it.each<[Person, number]>([
      ['admin', 204],
      ['creator', 204],
      ['assignee', 403],
      ['outsider', 403],
    ])('delete by %s: %i', async (person, status) => {
      const { id } = await seed({ assigneeId: assignee.id });

      await call(people()[person], 'delete', `/${id}`).expect(status);

      expect((await stored(id)) === null).toBe(status === 204);
    });

    // Who asks, the current assignee, the assignee asked for, the status.
    it.each<[Person, Person | null, Person | null, number]>([
      // Claim
      ['admin', null, 'admin', 200],
      ['creator', null, 'creator', 200],
      ['outsider', null, 'outsider', 200],
      ['creator', 'assignee', 'creator', 409],
      ['outsider', 'assignee', 'outsider', 409],
      // Drop, or unassign someone else
      ['assignee', 'assignee', null, 200],
      ['admin', 'assignee', null, 200],
      ['creator', 'assignee', null, 403],
      ['outsider', 'assignee', null, 403],
      // Assign someone else
      ['admin', null, 'outsider', 200],
      ['admin', 'assignee', 'outsider', 200],
      ['admin', 'assignee', 'admin', 200],
      ['creator', null, 'outsider', 403],
      ['creator', 'assignee', 'outsider', 403],
      ['assignee', 'assignee', 'outsider', 403],
      ['outsider', null, 'assignee', 403],
      // The current value
      ['admin', 'assignee', 'assignee', 200],
      ['creator', 'assignee', 'assignee', 200],
      ['assignee', 'assignee', 'assignee', 200],
      ['creator', null, null, 200],
      ['outsider', 'assignee', 'assignee', 403],
      ['outsider', null, null, 403],
    ])('%s changes assignee %s to %s: %i', async (person, from, to, status) => {
      const { id } = await seed({ assigneeId: idOf(from) ?? undefined });

      const { body } = await patch(people()[person], id, {
        assigneeId: idOf(to),
      }).expect(status);

      if (status === 200) expect(body.assigneeId).toBe(idOf(to));
      if (status === 409) expect(body.message).toBe('Task is already assigned');
      const expected = status === 200 ? to : from;
      expect((await stored(id))?.assigneeId).toBe(idOf(expected));
    });

    it('does not tell a member whether an assignee exists', async () => {
      const { id } = await seed();
      for (const assigneeId of [foreign.member.id, randomUUID()]) {
        await patch(creator, id, { assigneeId }).expect(403);
      }
    });

    it('lets a claim edit the task in the same request', async () => {
      const { id } = await seed();
      const changes = { assigneeId: outsider.id, status: 'IN_PROGRESS' };
      const { body } = await patch(outsider, id, changes).expect(200);
      expect(body).toMatchObject(changes);
    });

    it('changes nothing else when a claim is refused', async () => {
      const { id } = await seed({ assigneeId: assignee.id });
      await patch(outsider, id, {
        assigneeId: outsider.id,
        title: 'Stolen',
      }).expect(409);
      expect((await stored(id))?.title).toBe('Seeded');
    });
  });

  it('gives a task to exactly one of several simultaneous claims', async () => {
    const claimers = [creator, assignee, outsider];
    // Repeated because a single round may happen to run one after the other.
    for (let round = 0; round < 10; round++) {
      const { id } = await seed();
      const responses = await Promise.all(
        claimers.map((user) => patch(user, id, { assigneeId: user.id })),
      );

      const statuses = responses.map((r) => r.status);
      expect(statuses.toSorted((a, b) => a - b)).toEqual([200, 409, 409]);
      const winner = claimers[responses.findIndex((r) => r.status === 200)];
      expect((await stored(id))?.assigneeId).toBe(winner.id);
    }
  });

  describe('list', () => {
    let projectId: string;
    let ids: string[];

    beforeAll(async () => {
      projectId = (await createProject('Listed')).id;
      ids = [];
      for (const body of [
        { title: 'a' },
        { title: 'b', status: 'DONE' },
        { title: 'c', assigneeId: assignee.id },
        { title: 'd', status: 'DONE', assigneeId: assignee.id },
        { title: 'e' },
      ]) {
        const created = await call(admin, 'post', '', projectId)
          .send(body)
          .expect(201);
        ids.push(created.body.id);
      }
    });

    const list = async (query: object) => {
      const { body } = await call(outsider, 'get', '', projectId)
        .query(query)
        .expect(200);
      return {
        ids: body.items.map((task: { id: string }) => task.id),
        nextCursor: body.nextCursor,
      };
    };

    it('lists only the tasks of the project', async () => {
      await seed();
      expect(await list({})).toEqual({ ids, nextCursor: null });
    });

    it('filters by status, assignee and both', async () => {
      const assigneeId = assignee.id;
      const [, b, c, d] = ids;
      expect((await list({ status: 'DONE' })).ids).toEqual([b, d]);
      expect((await list({ assigneeId })).ids).toEqual([c, d]);
      expect((await list({ status: 'DONE', assigneeId })).ids).toEqual([d]);
      expect((await list({ assigneeId: randomUUID() })).ids).toEqual([]);
    });

    it('walks the pages, with and without a filter', async () => {
      const first = await list({ limit: 3 });
      expect(first).toEqual({ ids: ids.slice(0, 3), nextCursor: ids[2] });
      expect(await list({ limit: 3, cursor: first.nextCursor })).toEqual({
        ids: ids.slice(3),
        nextCursor: null,
      });

      const done = await list({ status: 'DONE', limit: 1 });
      expect(done).toEqual({ ids: [ids[1]], nextCursor: ids[1] });
      expect(
        await list({ status: 'DONE', limit: 1, cursor: done.nextCursor }),
      ).toEqual({ ids: [ids[3]], nextCursor: null });
    });

    it('tells an empty project from a missing one', async () => {
      const empty = await createProject('Empty');
      const { body } = await call(creator, 'get', '', empty.id).expect(200);
      expect(body).toEqual({ items: [], nextCursor: null });

      const missing = await call(creator, 'get', '', randomUUID()).expect(404);
      expect(missing.body.message).toBe('Project not found');
    });

    it.each([
      { status: 'NOPE' },
      { assigneeId: 'x' },
      { limit: 0 },
      { q: 'x' },
    ])('refuses the query %o', async (query) => {
      await call(creator, 'get').query(query).expect(400);
    });
  });

  describe('validation', () => {
    const invalid = [
      { title: '  ' },
      { title: 'x'.repeat(201) },
      { title: null },
      { title: 'x', description: 'x'.repeat(5001) },
      { title: 'x', status: 'NOPE' },
      { title: 'x', status: null },
      { title: 'x', assigneeId: 'not-a-uuid' },
      { title: 'x', organizationId: randomUUID() },
      { title: 'x', createdById: randomUUID() },
      { title: 'x', projectId: randomUUID() },
    ];

    it('refuses invalid and unknown fields', async () => {
      const { id } = await seed();
      for (const body of invalid) {
        await call(admin, 'post').send(body).expect(400);
        await patch(admin, id, body).expect(400);
      }
      expect((await stored(id))?.title).toBe('Seeded');
    });

    it('requires a title to create and some field to edit', async () => {
      const { id } = await seed();
      await call(admin, 'post').send({}).expect(400);
      await call(admin, 'post').expect(400);
      await patch(admin, id, {}).expect(400);
      await call(admin, 'patch', `/${id}`).expect(400);
    });

    it('refuses malformed ids', async () => {
      await call(admin, 'get', '', 'nope').expect(400);
      await call(admin, 'get', '/nope').expect(400);
      await patch(admin, 'nope', { title: 'x' }).expect(400);
      await call(admin, 'delete', '/nope').expect(400);
    });
  });

  describe('isolation', () => {
    const routes: [Method, boolean, object?][] = [
      ['post', false, { title: 'x' }],
      ['get', false],
      ['get', true],
      ['patch', true, { title: 'Hacked', assigneeId: null }],
      ['delete', true],
    ];

    it('answers 401 without a token on every route', async () => {
      const { id } = await seed();
      for (const [method, onTask, body] of routes) {
        await request(app.getHttpServer())
          [method](
            `/projects/${tenant.project.id}/tasks${onTask ? `/${id}` : ''}`,
          )
          .send(body)
          .expect(401);
      }
    });

    it('answers 404 to the admin of another organization on every route', async () => {
      const task = await seed({ assigneeId: assignee.id });
      const count = () =>
        orm()
          .Task.where({ projectId: tenant.project.id })
          .all()
          .then((rows) => rows.length);
      const before = await count();

      for (const [method, onTask, body] of routes) {
        const path = onTask ? `/${task.id}` : '';
        const response = await call(foreign.admin, method, path)
          .send(body)
          .expect(404);
        expect(response.body.message).toBe(
          onTask ? 'Task not found' : 'Project not found',
        );
        // Nor through a project of their own.
        if (onTask) {
          await call(foreign.admin, method, path, foreign.project.id)
            .send(body)
            .expect(404);
        }
      }

      expect(await stored(task.id)).toEqual(task);
      expect(await count()).toBe(before);
    });

    it('answers 404 for a task reached through another project', async () => {
      const task = await seed();
      const other = await createProject('Other');

      for (const [method, onTask, body] of routes) {
        if (!onTask) continue;
        const { body: error } = await call(
          admin,
          method,
          `/${task.id}`,
          other.id,
        )
          .send(body)
          .expect(404);
        expect(error.message).toBe('Task not found');
      }

      expect(await stored(task.id)).toEqual(task);
    });
  });
});
