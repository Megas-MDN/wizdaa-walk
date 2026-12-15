import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  type JwtClaims,
  PasswordHasher,
  TokenService,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './auth-user.js';
import type {
  AccessTokenDto,
  MeDto,
  SignInDto,
  SignUpDto,
  SignUpResultDto,
} from './auth.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  /** Creates an organization and its first admin, or neither. */
  async signUp(body: SignUpDto): Promise<SignUpResultDto> {
    // Hashing is slow on purpose, so it's done before a connection is taken.
    const passwordHash = await this.passwords.hash(body.password);

    return this.prisma.db.transaction(async ({ orm }) => {
      const organization = await orm.public.Organization.select(
        'id',
        'name',
        'createdAt',
      ).create({ name: body.organizationName });
      const user = await orm.public.User.select(
        'id',
        'email',
        'name',
        'role',
        'createdAt',
      ).create({
        organizationId: organization.id,
        email: body.email,
        name: body.name,
        passwordHash,
        role: 'ADMIN',
      });
      return { organization, user };
    });
  }

  async signIn({ email, password }: SignInDto): Promise<AccessTokenDto> {
    const users = this.prisma.db.orm.public.User;
    const found = await users.select('id', 'passwordHash').first({ email });

    // Also verified for an unknown email, so that neither the answer nor its
    // timing tells which emails have an account.
    const valid = await this.passwords.verify(password, found?.passwordHash);
    if (!found || !valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const { id, passwordHash } = found;
    if (this.passwords.needsRehash(passwordHash)) {
      // Matching the old hash keeps a password changed in the meantime.
      await users
        .where({ id, passwordHash })
        .update({ passwordHash: await this.passwords.hash(password) });
    }

    const { accessToken, expiresIn } = await this.tokens.issue(id);
    return { accessToken, expiresIn, expiresAt: expiryOf(accessToken) };
  }

  /** Revokes one token, named by its verified claims, until it expires. */
  async signOut({ jti, exp }: JwtClaims): Promise<void> {
    const revoked = this.prisma.db.orm.public.RevokedToken;
    const expiresAt = new Date(exp! * 1000);
    // An upsert, so that two sign-outs at once both succeed.
    await revoked.upsert({
      create: { id: jti!, expiresAt },
      update: { expiresAt },
    });
    await revoked.where((t) => t.expiresAt.lt(new Date())).deleteAll();
  }

  async me({ id, organizationId }: AuthUser): Promise<MeDto> {
    const me = await this.prisma.db.orm.public.User.where({
      id,
      organizationId,
    })
      .select('id', 'email', 'name', 'role', 'createdAt')
      .include('organization', (o) => o.select('id', 'name'))
      .first();
    // Deleted since the guard loaded the user.
    if (!me?.organization) throw new UnauthorizedException();
    return { ...me, organization: me.organization };
  }
}

/** Read from the token itself, so it's exactly when the API stops accepting it. */
function expiryOf(accessToken: string): Date {
  const payload = Buffer.from(accessToken.split('.')[1], 'base64url');
  const { exp } = JSON.parse(payload.toString()) as { exp: number };
  return new Date(exp * 1000);
}
