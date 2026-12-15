import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';

/** The real app on the test database. `controllers` adds test-only routes. */
export async function createTestApp(
  options: { controllers?: Type[] } = {},
): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers,
  })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 })) // the real cost is ~0.3 s a hash
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: ['error', 'fatal'],
  });
  configureApp(app);
  await app.init();
  return app;
}
