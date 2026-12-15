import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SignInDto, SignUpDto } from './auth.dto.js';

describe('SignInDto', () => {
  const parse = (body: object) =>
    plainToInstance(SignInDto, { email: 'ana@example.com', ...body });

  it('normalizes the email exactly like sign-up', () => {
    const email = ' Ana@Example.COM ';

    expect(parse({ email }).email).toBe('ana@example.com');
    expect(plainToInstance(SignUpDto, { email }).email).toBe('ana@example.com');
  });

  it.each(['x', ' ', 'x'.repeat(128)])(
    'accepts a password whatever the rules for new ones (%j)',
    (password) => {
      const dto = parse({ password });

      expect(validateSync(dto)).toEqual([]);
      expect(dto.password).toBe(password);
    },
  );

  it.each(['', 'x'.repeat(129), null, undefined, 123456789012])(
    'refuses %j as a password',
    (password) => {
      expect(validateSync(parse({ password }))).toHaveLength(1);
    },
  );
});
