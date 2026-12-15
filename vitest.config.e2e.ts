import 'dotenv/config';
import { defineConfig } from 'vitest/config';

// Never the development database. Set here so that both the global setup and
// the app, whose .env loading keeps existing values, use it.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://wizdaa:wizdaa@localhost:5432/wizdaa_test';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    globalSetup: ['./test/support/global-setup.ts'],
    env: {
      DATABASE_URL: process.env.DATABASE_URL,
      JWT_SECRET: 'e2e-tests-only-secret-of-at-least-32-bytes',
    },
  },
});
