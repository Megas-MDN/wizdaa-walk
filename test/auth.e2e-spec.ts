import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createTestApp } from './support/app.js';

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let ip: string;
  let tests = 0;

  beforeAll(async () => {
    app = await createTestApp();
    app.set('trust proxy', true);
  });

  // The rate limit counts per IP, so each test calls from its own.
  beforeEach(() => {
    ip = `10.0.0.${++tests}`;
  });

  afterAll(async () => {
    await app?.close();
  });

  const post = (path: string, body: object) =>
    request(app.getHttpServer())
      .post(path)
      .set('x-forwarded-for', ip)
      .send(body);
  const signUp = (body: object) => post('/auth/sign-up', body);
  const signIn = (body: object) => post('/auth/sign-in', body);
  const me = () => request(app.getHttpServer()).get('/me');

  const account = () => ({
    organizationName: `Org ${randomUUID()}`,
    name: 'Ana',
    email: `${randomUUID()}@example.com`,
    password: 'correct horse battery',
  });

  it('signs up, signs in and reads the profile', async () => {
    const input = account();

    const created = await signUp(input).expect(201);
    expect(created.body).toEqual({
      organization: {
        id: expect.any(String),
        name: input.organizationName,
        createdAt: expect.any(String),
      },
      user: {
        id: expect.any(String),
        email: input.email,
        name: 'Ana',
        role: 'ADMIN',
        createdAt: expect.any(String),
      },
    });
    const { organization, user } = created.body;
    expect(new Date(user.createdAt).getTime()).not.toBeNaN();

    const signedIn = await signIn({
      email: ` ${input.email.toUpperCase()} `,
      password: input.password,
    }).expect(200);
    expect(signedIn.body).toEqual({
      accessToken: expect.any(String),
      expiresIn: 3600,
      expiresAt: expect.any(String),
    });
    const lifetime = Date.parse(signedIn.body.expiresAt) - Date.now();
    expect(lifetime).toBeGreaterThan(3_590_000);
    expect(lifetime).toBeLessThanOrEqual(3_600_000);

    const profile = await me()
      .set('authorization', `Bearer ${signedIn.body.accessToken}`)
      .expect(200);
    expect(profile.body).toEqual({
      ...user,
      organization: { id: organization.id, name: organization.name },
    });

    const stored = await app
      .get(PrismaService)
      .db.orm.public.User.select('passwordHash')
      .first({ id: user.id });
    expect(stored?.passwordHash).toMatch(/^\$scrypt\$/);
    for (const { text } of [created, signedIn, profile]) {
      expect(text).not.toContain(input.password);
      expect(text).not.toContain(stored!.passwordHash);
      expect(text).not.toMatch(/password/i);
    }
  });

  it('refuses an email in use, whatever its case, and leaves no organization', async () => {
    const first = account();
    await signUp(first).expect(201);

    const second = { ...account(), email: first.email.toUpperCase() };
    const { body, text } = await signUp(second).expect(409);

    expect(body.message).toBe('Email already in use');
    expect(text).not.toContain(second.password);
    const organizations = app.get(PrismaService).db.orm.public.Organization;
    expect(
      await organizations.where({ name: second.organizationName }).first(),
    ).toBeNull();
    expect(
      await organizations.where({ name: first.organizationName }).first(),
    ).not.toBeNull();
  });

  it('answers a wrong password and an unknown email identically', async () => {
    const { email, password } = account();
    await signUp({ ...account(), email, password }).expect(201);

    const wrong = await signIn({ email, password: 'wrong' }).expect(401);
    const unknown = await signIn({
      email: `${randomUUID()}@example.com`,
      password,
    }).expect(401);

    expect(wrong.body.message).toBe('Invalid email or password');
    expect(unknown.body).toEqual(wrong.body);
  });

  it.each([
    ['a blank organization name', { organizationName: ' ' }],
    ['a missing name', { name: undefined }],
    ['a malformed email', { email: 'nope' }],
    ['a short password', { password: 'x'.repeat(11) }],
    ['a role', { role: 'MEMBER' }],
    ['an organizationId', { organizationId: randomUUID() }],
  ])('refuses a sign-up with %s', async (_, override) => {
    await signUp({ ...account(), ...override }).expect(400);
  });

  it.each([
    ['a malformed email', { email: 'nope' }],
    ['an empty password', { password: '' }],
    ['a password that is not text', { password: { length: 12 } }],
    ['an endless password', { password: 'x'.repeat(129) }],
    ['a role', { role: 'ADMIN' }],
    ['an organizationId', { organizationId: randomUUID() }],
  ])('refuses a sign-in with %s', async (_, override) => {
    const { email, password } = account();
    await signIn({ email, password, ...override }).expect(400);
  });

  it('signs out one token and leaves the others alone', async () => {
    const { email, password } = account();
    await signUp({ ...account(), email, password }).expect(201);
    const [first, second] = await Promise.all(
      [1, 2].map(async () => {
        const { body } = await signIn({ email, password }).expect(200);
        return `Bearer ${body.accessToken}`;
      }),
    );
    const signOut = (token: string) =>
      post('/auth/sign-out', {}).set('authorization', token);

    const { body } = await signOut(first).expect(204);
    expect(body).toEqual({});

    await me().set('authorization', first).expect(401);
    await signOut(first).expect(401);
    await me().set('authorization', second).expect(200);
    await signIn({ email, password }).expect(200);
  });

  it('forgets revoked tokens once they have expired', async () => {
    const { email, password } = account();
    await signUp({ ...account(), email, password }).expect(201);
    const { body } = await signIn({ email, password }).expect(200);
    const revoked = app.get(PrismaService).db.orm.public.RevokedToken;
    const id = randomUUID();
    await revoked.create({ id, expiresAt: new Date(Date.now() - 1000) });

    await post('/auth/sign-out', {})
      .set('authorization', `Bearer ${body.accessToken}`)
      .expect(204);

    expect(await revoked.first({ id })).toBeNull();
  });

  it('answers 401 on sign-out without a token', async () => {
    await post('/auth/sign-out', {}).expect(401);
  });

  it('answers 401 on /me without a token', async () => {
    await me().expect(401);
  });

  it.each(['/auth/sign-up', '/auth/sign-in'])(
    'limits %s to 10 requests a minute per IP',
    async (path) => {
      for (let i = 0; i < 10; i++) await post(path, {}).expect(400);

      const { headers } = await post(path, {}).expect(429);
      expect(Number(headers['retry-after'])).toBeGreaterThan(0);

      ip = `10.0.1.${tests}`;
      await post(path, {}).expect(400);
    },
  );
});
