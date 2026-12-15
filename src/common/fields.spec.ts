import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  EmailField,
  MayBeOmitted,
  NameField,
  NewPasswordField,
} from './fields.js';

class Dto {
  @MayBeOmitted()
  @NameField()
  name?: string;

  @MayBeOmitted()
  @EmailField()
  email?: string;

  @MayBeOmitted()
  @NewPasswordField()
  password?: string;
}

describe('fields', () => {
  const parse = (body: object) => plainToInstance(Dto, body);

  it('trims names and lowercases emails', () => {
    const dto = parse({ name: ' Ana ', email: ' Ana@Example.COM ' });

    expect(validateSync(dto)).toEqual([]);
    expect(dto).toMatchObject({ name: 'Ana', email: 'ana@example.com' });
  });

  it('keeps the spaces in a password', () => {
    expect(parse({ password: ' twelve chars ' }).password).toBe(
      ' twelve chars ',
    );
  });

  it('accepts an omitted field', () => {
    expect(validateSync(parse({}))).toEqual([]);
  });

  it.each([
    { name: null },
    { name: '   ' },
    { name: 'x'.repeat(121) },
    { name: 1 },
    { email: 'nope' },
    { email: null },
    { password: 'x'.repeat(11) },
    { password: 'x'.repeat(129) },
  ])('refuses %o', (body) => {
    expect(validateSync(parse(body))).toHaveLength(1);
  });
});
