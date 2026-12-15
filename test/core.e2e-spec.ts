import { randomUUID } from 'node:crypto';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { IsString } from 'class-validator';
import request from 'supertest';
import type { AuthUser } from '../src/auth/auth-user.js';
import { cursorOf, PageQueryDto, toPage } from '../src/common/pagination.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './support/app.js';
import { createTenant, createUser, type Tenant } from './support/fixtures.js';

class ProbeDto {
  @IsString()
  name: string;
}

// Test-only routes that exercise what every feature module relies on.
@Controller('probe')
class ProbeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  @Can.Anyone()
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Get('undeclared')
  undeclared() {
    return 'never reached';
  }

  @Post()
  @Can.Anyone()
  create(@Body() body: ProbeDto) {
    return body;
  }

  @Post('duplicate')
  @Can.Anyone()
  async duplicate(@CurrentUser() user: AuthUser) {
    await this.prisma.db.orm.public.Project.create({
      organizationId: user.organizationId,
      name: 'Test project',
    });
  }

  @Get('users')
  @Can.Anyone()
  async users(@CurrentUser() user: AuthUser, @Query() query: PageQueryDto) {
    const rows = await this.prisma.db.orm.public.User.where({
      organizationId: user.organizationId,
    })
      .select('id')
      .orderBy((u) => u.id.asc())
      .cursor(cursorOf(query))
      .limit(query.limit + 1)
      .all();
    return toPage(rows, query.limit);
  }
}

describe('Core (e2e)', () => {
  let app: NestExpressApplication;
  let tenant: Tenant;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp({ controllers: [ProbeController] });
    tenant = await createTenant(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('public routes', () => {
    it('reports a healthy database', async () => {
      const { body } = await http().get('/health').expect(200);
      expect(body.status).toBe('ok');
    });

    it('serves the API documentation', async () => {
      await http().get('/docs').expect(200);
      await http().get('/docs-json').expect(200);
    });
  });

  describe('authentication', () => {
    const me = (authorization: string) =>
      http().get('/probe/me').set('authorization', authorization);

    it('loads the user behind the token, without the password hash', async () => {
      const { authorization, ...user } = tenant.member;
      const { body } = await me(authorization).expect(200);
      expect(body).toEqual(user);
    });

    it('answers 401 without a token or with a bad one', async () => {
      await http().get('/probe/me').expect(401);
      await me('Bearer not-a-token').expect(401);
      await me(`${tenant.member.authorization}x`).expect(401);
    });

    it('answers 401 when the token names no existing user', async () => {
      const tokens = app.get(TokenService);
      for (const id of [randomUUID(), 'not-a-uuid']) {
        const { accessToken } = await tokens.issue(id);
        await me(`Bearer ${accessToken}`).expect(401);
      }
    });

    it('applies a role change and a deletion to tokens already issued', async () => {
      const user = await createUser(app, tenant.organization.id, 'ADMIN');
      const users = app.get(PrismaService).db.orm.public.User;

      await users.where({ id: user.id }).update({ role: 'MEMBER' });
      const { body } = await me(user.authorization).expect(200);
      expect(body.role).toBe('MEMBER');

      await users.where({ id: user.id }).delete();
      await me(user.authorization).expect(401);
    });

    it('denies a route that declares no permission', async () => {
      await http()
        .get('/probe/undeclared')
        .set('authorization', tenant.admin.authorization)
        .expect(403);
    });
  });

  describe('validation and errors', () => {
    const post = (path: string, body: object) =>
      http()
        .post(path)
        .set('authorization', tenant.admin.authorization)
        .send(body);

    it('rejects unknown and invalid fields', async () => {
      await post('/probe', { name: 'ok' }).expect(201);
      await post('/probe', { name: 1 }).expect(400);
      await post('/probe', { name: 'ok', organizationId: 'x' }).expect(400);
    });

    it('turns a real unique violation into 409', async () => {
      const { body } = await post('/probe/duplicate', {}).expect(409);
      expect(body.message).toBe('Project name already in use');
    });
  });

  describe('pagination', () => {
    const page = (query: object) =>
      http()
        .get('/probe/users')
        .query(query)
        .set('authorization', tenant.admin.authorization);

    it('walks every row once', async () => {
      const first = await page({ limit: 2 }).expect(200);
      expect(first.body.items).toHaveLength(2);
      const second = await page({
        limit: 2,
        cursor: first.body.nextCursor,
      }).expect(200);
      expect(second.body.nextCursor).toBeNull();

      const ids = [...first.body.items, ...second.body.items].map((u) => u.id);
      expect(ids).toHaveLength(3);
      expect(new Set(ids)).toEqual(
        new Set([tenant.admin.id, tenant.member.id, tenant.otherMember.id]),
      );
    });

    it('rejects a limit or cursor that makes no sense', async () => {
      await page({ limit: 0 }).expect(400);
      await page({ limit: 101 }).expect(400);
      await page({ cursor: 'nope' }).expect(400);
    });
  });

  describe('tenant foreign keys', () => {
    let other: Tenant;
    beforeAll(async () => {
      other = await createTenant(app);
    });

    const insertTask = (override: object) =>
      app.get(PrismaService).db.orm.public.Task.create({
        organizationId: tenant.organization.id,
        projectId: tenant.project.id,
        createdById: tenant.admin.id,
        title: 'Task',
        ...override,
      });

    it('accepts a task within one organization', async () => {
      const task = await insertTask({ assigneeId: tenant.member.id });
      expect(task).toMatchObject({ status: 'TODO' });
    });

    it.each([
      ['project', () => ({ projectId: other.project.id }), 'projectId'],
      ['assignee', () => ({ assigneeId: other.member.id }), 'assigneeId'],
      ['creator', () => ({ createdById: other.admin.id }), 'createdById'],
    ])(
      'rejects a %s from another organization',
      async (_, override, column) => {
        await expect(insertTask(override())).rejects.toMatchObject({
          constraint: `Task_organizationId_${column}_fkey`,
        });
      },
    );
  });
});
