import { INestApplication } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let app: INestApplication<App>;
  const prisma = { ping: vi.fn<() => Promise<void>>() };

  beforeEach(async () => {
    prisma.ping.mockReset();
    const moduleRef = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();

    app = moduleRef.createNestApplication({ logger: false });
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('answers 200 when the database responds', async () => {
    prisma.ping.mockResolvedValue();

    const res = await request(app.getHttpServer()).get('/health').expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      info: { database: { status: 'up' } },
    });
  });

  it('answers 503 when the database is unreachable', async () => {
    prisma.ping.mockRejectedValue(new Error('connect ECONNREFUSED'));

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body).toMatchObject({
      status: 'error',
      error: { database: { status: 'down' } },
    });
  });

  it('answers 503 when the database hangs past the timeout', async () => {
    prisma.ping.mockReturnValue(new Promise(() => {}));

    const res = await request(app.getHttpServer()).get('/health').expect(503);

    expect(res.body).toMatchObject({
      error: { database: { status: 'down' } },
    });
  });
});
