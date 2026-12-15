import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { db } from './db.js';

@Injectable()
export class PrismaService implements OnApplicationShutdown {
  readonly db = db;

  async ping(): Promise<void> {
    await this.db.query(
      this.db.raw.sql`SELECT 1 AS ok`.returnsRow({ ok: 'pg/int4@1' }).build(),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
  }
}
