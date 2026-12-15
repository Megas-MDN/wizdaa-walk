import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import { type AuthUser, findAuthUser } from './auth-user.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  // Runs on every request, so a changed role, a deleted user or a sign-out takes
  // effect at once. The token carries only the user id.
  protected async validate({ sub, jti }: JwtClaims): Promise<AuthUser | null> {
    if (!sub || !isUUID(sub) || !jti) return null;
    const [user, revoked] = await Promise.all([
      findAuthUser(this.prisma, sub),
      this.prisma.db.orm.public.RevokedToken.first({ id: jti }),
    ]);
    return revoked ? null : user;
  }
}
