import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth-user.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const password = 'correct horse battery';
  const passwords = new PasswordHasher({ logN: 10 });
  const exp = 1_800_000_000;
  const accessToken = `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.s`;

  function collection() {
    const methods = {
      select: vi.fn(() => methods),
      where: vi.fn(() => methods),
      include: vi.fn(() => methods),
      first: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      upsert: vi.fn(),
      deleteAll: vi.fn(),
    };
    return methods;
  }

  function setup() {
    const User = collection();
    const Organization = collection();
    const RevokedToken = collection();
    const orm = { public: { User, Organization, RevokedToken } };
    const transaction = vi.fn((run: (tx: object) => unknown) => run({ orm }));
    const issue = vi.fn().mockResolvedValue({
      accessToken,
      expiresIn: 3600,
      internal: 'x',
    });
    const service = new AuthService(
      { db: { orm, transaction } } as unknown as PrismaService,
      passwords,
      { issue } as unknown as TokenService,
    );
    return { service, User, Organization, RevokedToken, transaction, issue };
  }

  afterEach(() => vi.restoreAllMocks());

  describe('signUp', () => {
    const body = {
      organizationName: 'Acme',
      name: 'Ana',
      email: 'ana@example.com',
      password,
    };

    it('creates the organization and an admin who owns the hashed password', async () => {
      const { service, User, Organization } = setup();
      Organization.create.mockResolvedValue({ id: 'org' });
      User.create.mockResolvedValue({ id: 'user' });

      await expect(service.signUp(body)).resolves.toEqual({
        organization: { id: 'org' },
        user: { id: 'user' },
      });

      expect(Organization.create).toHaveBeenCalledWith({ name: 'Acme' });
      const [created] = User.create.mock.calls[0];
      expect(created).toEqual({
        organizationId: 'org',
        email: 'ana@example.com',
        name: 'Ana',
        role: 'ADMIN',
        passwordHash: expect.any(String),
      });
      expect(await passwords.verify(password, created.passwordHash)).toBe(true);
      expect(User.select.mock.calls.flat()).not.toContain('passwordHash');
    });

    it('opens no transaction until the password is hashed', async () => {
      const { service, transaction } = setup();
      vi.spyOn(passwords, 'hash').mockRejectedValue(new Error('no memory'));

      await expect(service.signUp(body)).rejects.toThrow('no memory');
      expect(transaction).not.toHaveBeenCalled();
    });
  });

  describe('signIn', () => {
    const email = 'ana@example.com';

    it('returns only the token and its lifetime', async () => {
      const { service, User, issue } = setup();
      const passwordHash = await passwords.hash(password);
      User.first.mockResolvedValue({ id: 'user', passwordHash });

      await expect(service.signIn({ email, password })).resolves.toEqual({
        accessToken,
        expiresIn: 3600,
        expiresAt: new Date(exp * 1000),
      });
      expect(issue).toHaveBeenCalledWith('user');
      expect(User.update).not.toHaveBeenCalled();
    });

    it('refuses a wrong password', async () => {
      const { service, User, issue } = setup();
      const passwordHash = await passwords.hash(password);
      User.first.mockResolvedValue({ id: 'user', passwordHash });

      await expect(
        service.signIn({ email, password: 'wrong' }),
      ).rejects.toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });
      expect(issue).not.toHaveBeenCalled();
    });

    it('does the password work for an unknown email too', async () => {
      const { service, User } = setup();
      User.first.mockResolvedValue(null);
      const verify = vi.spyOn(passwords, 'verify');

      await expect(service.signIn({ email, password })).rejects.toMatchObject({
        status: 401,
        message: 'Invalid email or password',
      });
      expect(verify).toHaveBeenCalledWith(password, undefined);
    });

    it('replaces a hash made with other parameters', async () => {
      const { service, User } = setup();
      const old = await new PasswordHasher({ logN: 11 }).hash(password);
      User.first.mockResolvedValue({ id: 'user', passwordHash: old });

      await service.signIn({ email, password });

      expect(User.where).toHaveBeenCalledWith({
        id: 'user',
        passwordHash: old,
      });
      const [{ passwordHash }] = User.update.mock.calls[0];
      expect(passwords.needsRehash(passwordHash)).toBe(false);
      expect(await passwords.verify(password, passwordHash)).toBe(true);
    });
  });

  describe('signOut', () => {
    it('revokes the token until it expires and clears expired ones', async () => {
      const { service, RevokedToken } = setup();

      await service.signOut({ jti: 'token-id', exp });

      const expiresAt = new Date(exp * 1000);
      expect(RevokedToken.upsert).toHaveBeenCalledWith({
        create: { id: 'token-id', expiresAt },
        update: { expiresAt },
      });
      expect(RevokedToken.deleteAll).toHaveBeenCalled();
    });
  });

  describe('me', () => {
    const user = { id: 'user', organizationId: 'org' } as AuthUser;

    it('loads the user within their organization', async () => {
      const { service, User } = setup();
      const profile = { id: 'user', organization: { id: 'org', name: 'Acme' } };
      User.first.mockResolvedValue(profile);

      await expect(service.me(user)).resolves.toEqual(profile);
      expect(User.where).toHaveBeenCalledWith(user);
    });

    it('answers 401 when the user was just deleted', async () => {
      const { service, User } = setup();
      User.first.mockResolvedValue(null);

      await expect(service.me(user)).rejects.toMatchObject({ status: 401 });
    });
  });
});
