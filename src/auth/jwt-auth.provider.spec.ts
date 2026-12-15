import type { AuthenticationRegistry } from '@nestjs/authentication';
import type { PrismaService } from '../prisma/prisma.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';

describe('JwtAuthProvider', () => {
  const id = '0198c7a0-0000-7000-8000-000000000000';
  const jti = 'token-id';
  const first = vi.fn();
  const revoked = vi.fn();
  const select = vi.fn(() => ({ first }));
  const prisma = {
    db: {
      orm: { public: { User: { select }, RevokedToken: { first: revoked } } },
    },
  };
  const registry = { registerProvider: vi.fn() };
  const provider = new JwtAuthProvider(
    prisma as unknown as PrismaService,
    registry as unknown as AuthenticationRegistry,
  );

  beforeEach(() => {
    first.mockReset();
    revoked.mockReset().mockResolvedValue(null);
  });

  it('registers itself with the global guard', () => {
    expect(registry.registerProvider).toHaveBeenCalledWith(provider);
  });

  it('loads the current user without selecting the password hash', async () => {
    first.mockResolvedValue({ id });

    await expect(provider['validate']({ sub: id, jti })).resolves.toEqual({
      id,
    });
    expect(first).toHaveBeenCalledWith({ id });
    expect(select.mock.calls.flat()).not.toContain('passwordHash');
  });

  it('rejects a token that was signed out', async () => {
    first.mockResolvedValue({ id });
    revoked.mockResolvedValue({ id: jti });

    await expect(provider['validate']({ sub: id, jti })).resolves.toBeNull();
    expect(revoked).toHaveBeenCalledWith({ id: jti });
  });

  it('rejects a token without an id, which could never be revoked', async () => {
    await expect(provider['validate']({ sub: id })).resolves.toBeNull();
  });

  it('rejects a subject that is not a UUID without a query', async () => {
    await expect(provider['validate']({ sub: 'x', jti })).resolves.toBeNull();
    await expect(provider['validate']({})).resolves.toBeNull();
    expect(first).not.toHaveBeenCalled();
  });
});
