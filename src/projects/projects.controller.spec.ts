import type { AuthUser } from '../auth/auth-user.js';
import { PageQueryDto } from '../common/pagination.js';
import { ProjectsController } from './projects.controller.js';
import type { ProjectsService } from './projects.service.js';

describe('ProjectsController', () => {
  const service = { create: vi.fn(), list: vi.fn(), get: vi.fn() };
  const controller = new ProjectsController(
    service as unknown as ProjectsService,
  );
  const user = { id: 'u1', organizationId: 'o1' } as AuthUser;

  it('acts as the signed-in user', async () => {
    const body = { name: 'Website' };
    const query = new PageQueryDto();
    service.create.mockResolvedValue('created');
    service.list.mockResolvedValue('page');
    service.get.mockResolvedValue('project');

    await expect(controller.create(user, body)).resolves.toBe('created');
    await expect(controller.list(user, query)).resolves.toBe('page');
    await expect(controller.get(user, 'Website')).resolves.toBe('project');
    expect(service.create).toHaveBeenCalledWith(user, body);
    expect(service.list).toHaveBeenCalledWith(user, query);
    expect(service.get).toHaveBeenCalledWith(user, 'Website');
  });
});
