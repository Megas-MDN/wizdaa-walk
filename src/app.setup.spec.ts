import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import { IsString } from 'class-validator';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { configureApp } from './app.setup.js';
import { DatabaseErrorFilter } from './common/database-error.filter.js';
import { APP_FILTER } from '@nestjs/core';

class ThingDto {
  @IsString()
  name: string;
}

@Controller('things')
class ThingsController {
  @Post()
  create(@Body() body: ThingDto) {
    if (body.name === 'taken') {
      throw new SqlQueryError('dup', { constraint: 'User_email_key' });
    }
    if (body.name === 'bug') {
      throw new SqlQueryError('secret detail', { constraint: 'Unexpected' });
    }
    return body;
  }
}

describe('configureApp', () => {
  let app: INestApplication<App>;
  const create = (body: object) =>
    request(app.getHttpServer()).post('/things').send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThingsController],
      providers: [{ provide: APP_FILTER, useClass: DatabaseErrorFilter }],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('validates bodies and rejects unknown fields', async () => {
    await create({ name: 'ok' }).expect(201);
    await create({}).expect(400);
    await create({ name: 'ok', extra: true }).expect(400);
  });

  it('answers 409 for a known constraint and a bare 500 otherwise', async () => {
    await create({ name: 'taken' }).expect(409);
    const { body } = await create({ name: 'bug' }).expect(500);
    expect(JSON.stringify(body)).not.toContain('secret detail');
  });

  it('serves the OpenAPI document', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    expect(body.paths).toHaveProperty('/things');
  });
});
