import { db } from './db.js';
import { PrismaService } from './prisma.service.js';

// The real client connects lazily, so stubbing query() and close() keeps these
// tests away from the database while still building the real SQL plan.
describe('PrismaService', () => {
  const service = new PrismaService();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('pings the database with one query', async () => {
    const query = vi.spyOn(db, 'query').mockResolvedValue([] as never);

    await service.ping();

    expect(query).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(query.mock.calls[0])).toContain('SELECT 1');
  });

  it('rejects the ping when the query fails', async () => {
    vi.spyOn(db, 'query').mockRejectedValue(new Error('connect ECONNREFUSED'));

    await expect(service.ping()).rejects.toThrow('ECONNREFUSED');
  });

  it('closes the connection on shutdown', async () => {
    const close = vi.spyOn(db, 'close').mockResolvedValue();

    await service.onApplicationShutdown();

    expect(close).toHaveBeenCalledTimes(1);
  });
});
