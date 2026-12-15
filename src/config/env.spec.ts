import { validateEnv } from './env.js';

describe('validateEnv', () => {
  const valid = {
    DATABASE_URL: 'postgresql://localhost/db',
    JWT_SECRET: 'x'.repeat(32),
  };

  it('accepts a complete environment and defaults the port', () => {
    expect(validateEnv(valid)).toMatchObject({ ...valid, PORT: 3000 });
  });

  it('converts the port to a number', () => {
    expect(validateEnv({ ...valid, PORT: '4000' }).PORT).toBe(4000);
  });

  it.each([
    ['DATABASE_URL is missing', { DATABASE_URL: undefined }, 'DATABASE_URL'],
    ['JWT_SECRET is missing', { JWT_SECRET: undefined }, 'JWT_SECRET'],
    ['PORT is not a port', { PORT: 'abc' }, 'PORT'],
  ])('refuses to start when %s', (_, override, name) => {
    expect(() => validateEnv({ ...valid, ...override })).toThrow(name);
  });

  it('refuses a short secret without printing it', () => {
    const attempt = () => validateEnv({ ...valid, JWT_SECRET: 'hunter2' });

    expect(attempt).toThrow('JWT_SECRET must be at least 32 bytes');
    expect(attempt).not.toThrow('hunter2');
  });
});
