import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { cursorOf, PageDto, PageQueryDto, toPage } from './pagination.js';

describe('toPage', () => {
  const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('drops the extra row and points at the last item returned', () => {
    expect(toPage(rows, 2)).toEqual({
      items: [{ id: 'a' }, { id: 'b' }],
      nextCursor: 'b',
    });
  });

  it('has no next cursor when the rows fit exactly', () => {
    expect(toPage(rows, 3)).toEqual({ items: rows, nextCursor: null });
  });

  it('handles an empty list', () => {
    expect(toPage([], 20)).toEqual({ items: [], nextCursor: null });
  });
});

describe('PageQueryDto', () => {
  const parse = (query: object) => plainToInstance(PageQueryDto, query);

  it('defaults to 20 items from the start', () => {
    const query = parse({});

    expect(query.limit).toBe(20);
    expect(cursorOf(query)).toEqual({});
  });

  it('reads the limit from a query string and keeps the cursor', () => {
    const cursor = '0198c7a0-0000-7000-8000-000000000000';
    const query = parse({ limit: '5', cursor });

    expect(validateSync(query)).toEqual([]);
    expect(query.limit).toBe(5);
    expect(cursorOf(query)).toEqual({ id: cursor });
  });

  it.each([{ limit: '0' }, { limit: '101' }, { cursor: 'x' }])(
    'refuses %o',
    (query) => {
      expect(validateSync(parse(query))).toHaveLength(1);
    },
  );
});

describe('PageDto', () => {
  it('gives each item type a model of its own', () => {
    class Item {}

    expect(PageDto(Item)).not.toBe(PageDto(Item));
  });
});
