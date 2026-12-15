import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import type { AuthUser } from '../auth/auth-user.js';
import { EmailField, NameField, NewPasswordField } from '../common/fields.js';
import { PageDto } from '../common/pagination.js';

type Role = AuthUser['role'];
const ROLES: Role[] = ['ADMIN', 'MEMBER'];

export class CreateUserDto {
  @NameField()
  name: string;

  @EmailField()
  email: string;

  @NewPasswordField()
  password: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  @IsIn(ROLES)
  role: Role;
}

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'email' })
  email: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  role: Role;

  @ApiProperty()
  createdAt: Date;
}

export class UserPageDto extends PageDto(UserDto) {}
