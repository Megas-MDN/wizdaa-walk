import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './support/app.js';

const PASSWORD = 'correct horse battery';

// Real routes only: no row or token here comes from a fixture.
describe('The whole API (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  type Method = 'get' | 'post' | 'patch' | 'delete';
  const call = (method: Method, path: string, token?: string) => {
    const req = request(app.getHttpServer())[method](path);
    return token ? req.set('authorization', `Bearer ${token}`) : req;
  };

  async function signIn(email: string): Promise<string> {
    const { body } = await call('post', '/auth/sign-in')
      .send({ email, password: PASSWORD })
      .expect(200);
    return body.accessToken;
  }

  async function signUp(): Promise<string> {
    const email = `${randomUUID()}@example.com`;
    await call('post', '/auth/sign-up')
      .send({
        organizationName: 'Acme',
        name: 'Ana',
        email,
        password: PASSWORD,
      })
      .expect(201);
    return signIn(email);
  }

  it('takes a task from sign-up to DONE, out of reach of another organization', async () => {
    const admin = await signUp();

    const email = `${randomUUID()}@example.com`;
    const { body: bob } = await call('post', '/users', admin)
      .send({ name: 'Bob', email, password: PASSWORD, role: 'MEMBER' })
      .expect(201);
    const member = await signIn(email);

    const { body: project } = await call('post', '/projects', admin)
      .send({ name: 'Website' })
      .expect(201);
    const tasks = `/projects/${project.id}/tasks`;
    const { body: created } = await call('post', tasks, admin)
      .send({ title: 'Write the docs' })
      .expect(201);
    expect(created).toMatchObject({ status: 'TODO', assigneeId: null });
    const task = `${tasks}/${created.id}`;

    await call('patch', task, admin).send({ assigneeId: bob.id }).expect(200);
    await call('patch', task, member)
      .send({ status: 'IN_PROGRESS' })
      .expect(200);
    const { body: done } = await call('patch', task, member)
      .send({ status: 'DONE' })
      .expect(200);
    expect(done).toMatchObject({ status: 'DONE', assigneeId: bob.id });

    // An admin elsewhere, holding every id, finds and changes nothing.
    const stranger = await signUp();
    await call('get', `/projects/${project.id}`, stranger).expect(404);
    await call('get', tasks, stranger).expect(404);
    await call('post', tasks, stranger).send({ title: 'x' }).expect(404);
    await call('get', task, stranger).expect(404);
    await call('patch', task, stranger).send({ title: 'x' }).expect(404);
    await call('delete', task, stranger).expect(404);
    const { body: projects } = await call('get', '/projects', stranger);
    expect(projects.items).toEqual([]);
    const { body: users } = await call('get', '/users', stranger);
    expect(users.items).toHaveLength(1);

    const { body: untouched } = await call('get', task, admin).expect(200);
    expect(untouched).toEqual(done);
    await call('delete', task, admin).expect(204);
    await call('get', task, admin).expect(404);
  });

  it('keeps every documented route but the public ones behind sign-in', async () => {
    const { body } = await call('get', '/docs-json').expect(200);
    const routes = Object.entries<object>(body.paths).flatMap(([path, item]) =>
      Object.keys(item).map((method) => `${method} ${path}`),
    );
    expect(routes).toHaveLength(14);

    const open: string[] = [];
    for (const route of routes) {
      const [method, path] = route.split(' ');
      const url = path.replace(/\{\w+\}/g, randomUUID());
      const { status } = await call(method as Method, url);
      if (status !== 401) open.push(route);
    }
    expect(open.sort()).toEqual([
      'get /health',
      'post /auth/sign-in',
      'post /auth/sign-up',
    ]);
  });
});
