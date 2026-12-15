#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/e0efe4e4c12f040ff9f73c9e124596625093532bf92ece78b23929e3bb257a36/contract';
import endContract from '../../snapshots/e0efe4e4c12f040ff9f73c9e124596625093532bf92ece78b23929e3bb257a36/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'Product',
        columns: [
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
