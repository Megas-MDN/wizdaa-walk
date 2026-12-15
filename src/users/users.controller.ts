import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.js';
import { PageQueryDto } from '../common/pagination.js';
import { UserPolicy } from './user.policy.js';
import { CreateUserDto, UserDto, UserPageDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid or unknown fields' })
@ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  @Can(UserPolicy, 'create')
  @ApiCreatedResponse({ type: UserDto })
  @ApiForbiddenResponse({ description: 'Only an ADMIN can create users' })
  @ApiConflictResponse({ description: 'Email already in use' })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateUserDto,
  ): Promise<UserDto> {
    return this.users.create(user, body);
  }

  @Get()
  @Can.Anyone()
  @ApiOkResponse({ type: UserPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: PageQueryDto,
  ): Promise<UserPageDto> {
    return this.users.list(user, query);
  }
}
