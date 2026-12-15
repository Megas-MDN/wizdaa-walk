import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { SqlQueryError } from '@prisma/orm-family-sql/errors';

// Constraints that a valid request can violate. Anything not listed is a bug
// on our side and stays a 500.
const RESPONSES: Record<string, () => HttpException> = {
  User_email_key: () => new ConflictException('Email already in use'),
  Project_organizationId_name_key: () =>
    new ConflictException('Project name already in use'),
  Task_organizationId_projectId_fkey: () =>
    new NotFoundException('Project not found'),
  // Same answer for a user who doesn't exist and one in another organization.
  Task_organizationId_assigneeId_fkey: () =>
    new UnprocessableEntityException('Assignee is not eligible'),
};

// PostgreSQL can't store a NUL character in text, though JSON can carry one.
const INVALID_TEXT = '22021';

export function toHttpException(error: unknown): HttpException | null {
  if (!SqlQueryError.is(error)) return null;
  if (error.sqlState === INVALID_TEXT) {
    return new BadRequestException('Text contains an invalid character');
  }
  if (!error.constraint) return null;
  return RESPONSES[error.constraint]?.() ?? null;
}

@Catch()
export class DatabaseErrorFilter extends BaseExceptionFilter {
  override catch(error: unknown, host: ArgumentsHost): void {
    super.catch(toHttpException(error) ?? error, host);
  }
}
