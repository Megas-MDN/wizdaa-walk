import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';
import {
  createTenant,
  type Tenant,
  type TestUser,
} from './support/fixtures.js';

describe('Projects (e2e)', () => {
  let app: NestExpressApplication;
  let tenant: Tenant;
  let other: Tenant;

  const http = () => request(app.getHttpServer());
  const create = (user: TestUser, body: object) =>
    http()
      .post('/projects')
      .set('authorization', user.authorization)
      .send(body);
  const get = (user: TestUser, path = '', query: object = {}) =>
    http()
      .get(`/projects${path}`)
      .query(query)
      .set('authorization', user.authorization);

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await createTenant(app);
    other = await createTenant(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers 401 without a token', async () => {
    await http().post('/projects').send({ name: 'Website' }).expect(401);
    await http().get('/projects').expect(401);
    await http().get('/projects/Website').expect(401);
  });

  describe('POST /projects', () => {
    it('lets an ADMIN create a project that a MEMBER can read', async () => {
      const input = { name: 'Website', description: 'The new one' };
      const { body } = await create(tenant.admin, input).expect(201);

      expect(body).toEqual({
        ...input,
        id: expect.any(String),
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      const read = await get(tenant.member, `/${input.name}`).expect(200);
      expect(read.body).toEqual(body);
    });

    it('takes an omitted or null description as none', async () => {
      for (const extra of [{}, { description: null }]) {
        const { body } = await create(tenant.admin, {
          name: randomUUID(),
          ...extra,
        }).expect(201);
        expect(body.description).toBeNull();
      }
    });

    it('answers 403 to a MEMBER', async () => {
      await create(tenant.member, { name: 'Nope' }).expect(403);
    });

    it('keeps names unique within an organization, not across them', async () => {
      const input = { name: 'Shared name' };
      await create(tenant.admin, input).expect(201);
      const { body } = await create(tenant.admin, input).expect(409);
      expect(body.message).toBe('Project name already in use');

      await create(other.admin, input).expect(201);
    });

    it.each([
      ['a missing name', { name: undefined }],
      ['a blank name', { name: ' ' }],
      ['a long description', { description: 'x'.repeat(5001) }],
      ['a description that is not text', { description: 1 }],
      ['a NUL character', { name: 'a\u0000b' }],
      ['an organizationId', { organizationId: randomUUID() }],
    ])('answers 400 to %s', async (_, override) => {
      await create(tenant.admin, { name: 'Valid', ...override }).expect(400);
    });
  });

  describe('GET /projects', () => {
    it("pages through the caller's organization only", async () => {
      const org = await createTenant(app);
      const ids = [org.project.id];
      for (const name of ['Second', 'Third']) {
        const { body } = await create(org.admin, { name }).expect(201);
        ids.push(body.id);
      }

      const first = await get(org.member, '', { limit: 2 }).expect(200);
      expect(first.body.items).toHaveLength(2);
      const second = await get(org.member, '', {
        limit: 2,
        cursor: first.body.nextCursor,
      }).expect(200);
      expect(second.body.nextCursor).toBeNull();

      const items = [...first.body.items, ...second.body.items];
      expect(items.map((p) => p.id)).toEqual(ids);
      expect(items[0]).not.toHaveProperty('organizationId');
    });
  });

  describe('GET /projects/:name', () => {
    it.each(['New website', 'Q1/Q2 100% done?', 'Café ☕'])(
      'finds %s by its exact name',
      async (name) => {
        const { body } = await create(tenant.admin, { name }).expect(201);

        const path = `/${encodeURIComponent(name)}`;
        const read = await get(tenant.member, path).expect(200);
        expect(read.body).toEqual(body);
      },
    );

    it("returns the caller's project when two organizations share the name", async () => {
      // Every tenant has a "Test project".
      const path = '/Test%20project';
      const mine = await get(tenant.member, path).expect(200);
      const theirs = await get(other.member, path).expect(200);

      expect(mine.body.id).toBe(tenant.project.id);
      expect(theirs.body.id).toBe(other.project.id);
    });

    it("answers the same 404 to another organization's project as to none", async () => {
      const name = randomUUID();
      await create(other.admin, { name }).expect(201);

      const foreign = await get(tenant.admin, `/${name}`).expect(404);
      const missing = await get(tenant.admin, `/${randomUUID()}`).expect(404);
      expect(foreign.body.message).toBe('Project not found');
      expect(foreign.body).toEqual(missing.body);
    });

    it('no longer looks projects up by id', async () => {
      await get(tenant.admin, `/${tenant.project.id}`).expect(404);
    });
  });
});
