import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { TokenService } from '@nestjs/authentication';
import type { AuthUser } from '../../src/auth/auth-user.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';

/** `authorization` is ready for `.set('authorization', user.authorization)`. */
export type TestUser = AuthUser & { authorization: string };

export async function createUser(
  app: INestApplication,
  organizationId: string,
  role: AuthUser['role'],
): Promise<TestUser> {
  const user = await app.get(PrismaService).db.orm.public.User.create({
    organizationId,
    role,
    email: `${randomUUID()}@example.com`,
    name: `Test ${role}`,
    passwordHash: 'not-a-real-hash', // can't sign in with a password
  });
  const { accessToken } = await app.get(TokenService).issue(user.id);
  return {
    id: user.id,
    organizationId,
    email: user.email,
    name: user.name,
    role: user.role,
    authorization: `Bearer ${accessToken}`,
  };
}

/**
 * A new organization with an admin, two members and a project, written straight
 * to the database. Each call is independent, so tests need no cleanup.
 */
export async function createTenant(app: INestApplication) {
  const { orm } = app.get(PrismaService).db;
  const organization = await orm.public.Organization.create({
    name: `Org ${randomUUID()}`,
  });
  const [admin, member, otherMember] = await Promise.all([
    createUser(app, organization.id, 'ADMIN'),
    createUser(app, organization.id, 'MEMBER'),
    createUser(app, organization.id, 'MEMBER'),
  ]);
  const project = await orm.public.Project.create({
    organizationId: organization.id,
    name: 'Test project',
  });
  return { organization, admin, member, otherMember, project };
}

export type Tenant = Awaited<ReturnType<typeof createTenant>>;
