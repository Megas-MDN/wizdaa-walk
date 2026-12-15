import { PasswordHasher } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-user.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  const admin = { id: 'admin', organizationId: 'org' } as AuthUser;
  const collection = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    cursor: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn(),
    create: vi.fn(),
  };
  const prisma = { db: { orm: { public: { User: collection } } } };
  const hasher = new PasswordHasher({ logN: 10 });
  const service = new UsersService(prisma as unknown as PrismaService, hasher);

  beforeEach(() => vi.clearAllMocks());

  it("creates the user in the admin's organization with a hashed password", async () => {
    const password = 'correct horse battery';
    const body = {
      name: 'Ana',
      email: 'ana@example.com',
      role: 'MEMBER',
    } as const;
    await service.create(admin, { ...body, password });

    const [row] = collection.create.mock.calls[0];
    expect(row).toEqual({
      ...body,
      organizationId: 'org',
      passwordHash: expect.any(String),
    });
    await expect(hasher.verify(password, row.passwordHash)).resolves.toBe(true);
    expect(collection.select.mock.calls.flat()).not.toContain('passwordHash');
  });

  it("lists one page of the caller's organization", async () => {
    collection.all.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

    await expect(service.list(admin, { limit: 1 })).resolves.toEqual({
      items: [{ id: 'a' }],
      nextCursor: 'a',
    });
    expect(collection.where).toHaveBeenCalledWith({ organizationId: 'org' });
    expect(collection.limit).toHaveBeenCalledWith(2);
    expect(collection.select.mock.calls.flat()).not.toContain('passwordHash');
  });
});
