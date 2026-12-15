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

  // Runs on every request, so a changed role or a deleted user takes effect at
  // once. The token carries only the user id.
  protected async validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    return isUUID(sub) ? findAuthUser(this.prisma, sub as string) : null;
  }
}
