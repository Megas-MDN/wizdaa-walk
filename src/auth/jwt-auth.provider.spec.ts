import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { PrismaService } from '../prisma/prisma.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';

describe('JwtAuthProvider', () => {
  const id = '0198c7a0-0000-7000-8000-000000000000';
  const first = vi.fn();
  const select = vi.fn(() => ({ first }));
  const prisma = { db: { orm: { public: { User: { select } } } } };
  const registry = { registerProvider: vi.fn() };
  const provider = new JwtAuthProvider(
    prisma as unknown as PrismaService,
    registry as unknown as AuthenticationRegistry,
  );

  beforeEach(() => first.mockReset());

  it('registers itself with the global guard', () => {
    expect(registry.registerProvider).toHaveBeenCalledWith(provider);
  });

  it('loads the current user without selecting the password hash', async () => {
    first.mockResolvedValue({ id });

    await expect(provider['validate']({ sub: id })).resolves.toEqual({ id });
    expect(first).toHaveBeenCalledWith({ id });
    expect(select.mock.calls.flat()).not.toContain('passwordHash');
  });

  it('rejects a subject that is not a UUID without a query', async () => {
    await expect(provider['validate']({ sub: 'x' })).resolves.toBeNull();
    await expect(provider['validate']({})).resolves.toBeNull();
    expect(first).not.toHaveBeenCalled();
  });
});
