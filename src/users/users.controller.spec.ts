import type { AuthUser } from '../auth/auth-user.js';
import { PageQueryDto } from '../common/pagination.js';
import { UsersController } from './users.controller.js';
import type { CreateUserDto } from './users.dto.js';
import type { UsersService } from './users.service.js';

describe('UsersController', () => {
  const service = { create: vi.fn(), list: vi.fn() };
  const controller = new UsersController(service as unknown as UsersService);
  const user = { id: 'u1', organizationId: 'o1' } as AuthUser;

  it('acts as the signed-in user', async () => {
    const body = { name: 'Ana' } as CreateUserDto;
    const query = new PageQueryDto();
    service.create.mockResolvedValue('created');
    service.list.mockResolvedValue('page');

    await expect(controller.create(user, body)).resolves.toBe('created');
    await expect(controller.list(user, query)).resolves.toBe('page');
    expect(service.create).toHaveBeenCalledWith(user, body);
    expect(service.list).toHaveBeenCalledWith(user, query);
  });
});
