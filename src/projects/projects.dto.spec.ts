import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateProjectDto } from './projects.dto.js';

describe('CreateProjectDto', () => {
  const invalidFields = (body: object) =>
    validateSync(plainToInstance(CreateProjectDto, body)).map(
      (error) => error.property,
    );

  it.each([undefined, null, '', 'x'.repeat(5000)])(
    'accepts an absent, null, empty or long description',
    (description) => {
      expect(invalidFields({ name: 'Website', description })).toEqual([]);
    },
  );

  it.each(['x'.repeat(5001), 1])('refuses a bad description', (description) => {
    expect(invalidFields({ name: 'Website', description })).toEqual([
      'description',
    ]);
  });

  it('requires a name', () => {
    expect(invalidFields({})).toEqual(['name']);
  });
});
