import type { AuthUser } from '../auth/auth-user.js';
import { UserPolicy } from './user.policy.js';

describe('UserPolicy', () => {
  const policy = new UserPolicy();

  it('lets only an ADMIN create', () => {
    expect(policy.create({ role: 'ADMIN' } as AuthUser)).toBe(true);
    expect(policy.create({ role: 'MEMBER' } as AuthUser)).toBe(false);
    expect(policy.create(null)).toBe(false);
  });
});
