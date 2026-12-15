#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/ae80db9a69b38b14ed2f78965e0a7ef0f41280325f7456f4994f50f030216228/contract';
import endContract from '../../snapshots/ae80db9a69b38b14ed2f78965e0a7ef0f41280325f7456f4994f50f030216228/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/d673c2c55397f1ebd7fd89962e3b496de5360c2784fd54763cffa5afadb64607/contract';
import startContract from '../../snapshots/d673c2c55397f1ebd7fd89962e3b496de5360c2784fd54763cffa5afadb64607/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'RevokedToken',
        columns: [
          col('expiresAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'RevokedToken',
        index: 'RevokedToken_expiresAt_idx_6b6b8c10',
        columns: ['expiresAt'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
