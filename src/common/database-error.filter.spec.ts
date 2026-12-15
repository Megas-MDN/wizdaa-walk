import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import { toHttpException } from './database-error.filter.js';

describe('toHttpException', () => {
  it.each([
    ['User_email_key', 409],
    ['Project_organizationId_name_key', 409],
    ['Task_organizationId_projectId_fkey', 404],
    ['Task_organizationId_assigneeId_fkey', 422],
  ])('maps %s to %i', (constraint, status) => {
    const error = new SqlQueryError('violation', { constraint });

    expect(toHttpException(error)?.getStatus()).toBe(status);
  });

  it('maps text PostgreSQL cannot store to 400', () => {
    const error = new SqlQueryError('invalid byte', { sqlState: '22021' });

    expect(toHttpException(error)?.getStatus()).toBe(400);
  });

  it('leaves every other error alone', () => {
    expect(toHttpException(new Error('boom'))).toBeNull();
    expect(
      toHttpException(new SqlQueryError('x', { constraint: 'Other_key' })),
    ).toBeNull();
  });
});
