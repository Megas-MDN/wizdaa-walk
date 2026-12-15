import { randomUUID } from 'node:crypto';
import { PasswordHasher } from '@nestjs/authentication';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './support/app.js';
import {
  createTenant,
  type Tenant,
  type TestUser,
} from './support/fixtures.js';

describe('Users (e2e)', () => {
  let app: NestExpressApplication;
  let tenant: Tenant;
  let other: Tenant;

  const http = () => request(app.getHttpServer());
  const create = (user: TestUser, body: object) =>
    http().post('/users').set('authorization', user.authorization).send(body);
  const list = (user: TestUser, query: object = {}) =>
    http().get('/users').query(query).set('authorization', user.authorization);
  const validBody = () => ({
    name: 'Ana',
    email: `${randomUUID()}@example.com`,
    password: 'correct horse battery',
    role: 'MEMBER',
  });

  beforeAll(async () => {
    app = await createTestApp();
    tenant = await createTenant(app);
    other = await createTenant(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('answers 401 without a token', async () => {
    await http().post('/users').send(validBody()).expect(401);
    await http().get('/users').expect(401);
  });

  describe('POST /users', () => {
    it.each(['ADMIN', 'MEMBER'])('lets an ADMIN create a %s', async (role) => {
      const input = { ...validBody(), role };
      const { body } = await create(tenant.admin, input).expect(201);

      expect(body).toEqual({
        id: expect.any(String),
        name: input.name,
        email: input.email,
        role,
        createdAt: expect.any(String),
      });
      const row = await app
        .get(PrismaService)
        .db.orm.public.User.first({ id: body.id });
      expect(row?.organizationId).toBe(tenant.organization.id);
      await expect(
        app.get(PasswordHasher).verify(input.password, row?.passwordHash),
      ).resolves.toBe(true);
    });

    it('answers 403 to a MEMBER', async () => {
      await create(tenant.member, validBody()).expect(403);
    });

    it('answers 409 to an email in use in any organization', async () => {
      const input = validBody();
      await create(tenant.admin, input).expect(201);

      const email = input.email.toUpperCase();
      for (const admin of [tenant.admin, other.admin]) {
        const { body } = await create(admin, { ...input, email }).expect(409);
        expect(body.message).toBe('Email already in use');
      }
    });

    it.each([
      ['a missing role', { role: undefined }],
      ['an unknown role', { role: 'OWNER' }],
      ['a blank name', { name: ' ' }],
      ['an invalid email', { email: 'nope' }],
      ['a short password', { password: 'short' }],
      ['an organizationId', { organizationId: randomUUID() }],
    ])('answers 400 to %s', async (_, override) => {
      await create(tenant.admin, { ...validBody(), ...override }).expect(400);
    });
  });

  describe('GET /users', () => {
    it("pages through the caller's organization only", async () => {
      const org = await createTenant(app);
      const first = await list(org.member, { limit: 2 }).expect(200);
      expect(first.body.items).toHaveLength(2);
      const second = await list(org.member, {
        limit: 2,
        cursor: first.body.nextCursor,
      }).expect(200);
      expect(second.body.nextCursor).toBeNull();

      const items = [...first.body.items, ...second.body.items];
      const expected = [org.admin, org.member, org.otherMember]
        .map(({ id, email, name, role }) => ({
          id,
          email,
          name,
          role,
          createdAt: expect.any(String),
        }))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
      // Exact objects, so neither passwordHash nor organizationId is there.
      expect(items).toEqual(expected);
    });

    it('answers 400 to an invalid query', async () => {
      await list(tenant.admin, { limit: 0 }).expect(400);
      await list(tenant.admin, {
        organizationId: other.organization.id,
      }).expect(400);
    });
  });
});
