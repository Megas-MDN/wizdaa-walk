import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateUserDto } from './users.dto.js';

describe('CreateUserDto', () => {
  const invalidFields = (override: object) =>
    validateSync(
      plainToInstance(CreateUserDto, {
        name: 'Ana',
        email: 'ana@example.com',
        password: 'correct horse battery',
        role: 'MEMBER',
        ...override,
      }),
    ).map((error) => error.property);

  it.each(['ADMIN', 'MEMBER'])('accepts the role %s', (role) => {
    expect(invalidFields({ role })).toEqual([]);
  });

  it.each([undefined, null, 'OWNER', 'admin'])(
    'refuses the role %s',
    (role) => {
      expect(invalidFields({ role })).toEqual(['role']);
    },
  );

  it('requires every other field', () => {
    expect(
      invalidFields({ name: undefined, email: undefined, password: undefined }),
    ).toEqual(['name', 'email', 'password']);
  });
});
