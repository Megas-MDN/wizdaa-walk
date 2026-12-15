import { execFileSync } from 'node:child_process';
import pg from 'pg';

/** Creates the test database if it's missing and applies the real migrations. */
export default async function setup(): Promise<void> {
  const url = process.env.DATABASE_URL!;
  const name = new URL(url).pathname.slice(1);
  if (!name.includes('test')) {
    throw new Error(
      `Refusing to run e2e tests on "${name}": not a test database`,
    );
  }

  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: maintenanceUrl.href });
  await client.connect();
  try {
    const { rowCount } = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [name],
    );
    if (!rowCount) {
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
    }
  } finally {
    await client.end();
  }

  try {
    execFileSync('npx', ['prisma', 'db', 'migrate', '--db', url], {
      stdio: 'pipe',
      encoding: 'utf8',
    });
  } catch (error) {
    const { stdout, stderr } = error as { stdout: string; stderr: string };
    throw new Error(`Test migrations failed:\n${stdout}${stderr}`, {
      cause: error,
    });
  }
}
