import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth-user.js';
import {
  cursorOf,
  type Page,
  type PageQueryDto,
  toPage,
} from '../common/pagination.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto, UserDto } from './users.dto.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
  ) {}

  async create(
    user: AuthUser,
    { name, email, password, role }: CreateUserDto,
  ): Promise<UserDto> {
    const passwordHash = await this.hasher.hash(password);
    return this.users().create({
      organizationId: user.organizationId,
      name,
      email,
      passwordHash,
      role,
    });
  }

  async list(user: AuthUser, query: PageQueryDto): Promise<Page<UserDto>> {
    const rows = await this.users()
      .where({ organizationId: user.organizationId })
      .orderBy((u) => u.id.asc())
      .cursor(cursorOf(query))
      .limit(query.limit + 1)
      .all();
    return toPage(rows, query.limit);
  }

  private users() {
    return this.prisma.db.orm.public.User.select(
      'id',
      'email',
      'name',
      'role',
      'createdAt',
    );
  }
}
