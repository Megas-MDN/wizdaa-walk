import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ProjectsService } from './projects.service.js';

describe('ProjectsService', () => {
  const user = { id: 'user', organizationId: 'org' } as AuthUser;
  const collection = {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    cursor: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    all: vi.fn(),
    first: vi.fn(),
    create: vi.fn(),
  };
  const prisma = { db: { orm: { public: { Project: collection } } } };
  const service = new ProjectsService(prisma as unknown as PrismaService);

  beforeEach(() => vi.clearAllMocks());

  it("creates the project in the caller's organization", async () => {
    await service.create(user, { name: 'Website' });

    expect(collection.create).toHaveBeenCalledWith({
      organizationId: 'org',
      name: 'Website',
      description: null,
    });
  });

  it("lists one page of the caller's organization", async () => {
    collection.all.mockResolvedValue([{ id: 'a' }, { id: 'b' }]);

    await expect(service.list(user, { limit: 1 })).resolves.toEqual({
      items: [{ id: 'a' }],
      nextCursor: 'a',
    });
    expect(collection.where).toHaveBeenCalledWith({ organizationId: 'org' });
    expect(collection.limit).toHaveBeenCalledWith(2);
  });

  it("looks a project up by name within the caller's organization", async () => {
    collection.first.mockResolvedValueOnce({ id: 'p' });
    await expect(service.get(user, 'Website')).resolves.toEqual({ id: 'p' });
    expect(collection.where).toHaveBeenCalledWith({
      organizationId: 'org',
      name: 'Website',
    });

    collection.first.mockResolvedValueOnce(null);
    await expect(service.get(user, 'Website')).rejects.toThrow(
      new NotFoundException('Project not found'),
    );
  });
});
