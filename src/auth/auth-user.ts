import type { Models } from '../prisma/contract.d.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/** The signed-in user: everything but the password hash. */
export type AuthUser = Pick<
  Models.public_User,
  'id' | 'organizationId' | 'email' | 'name' | 'role'
>;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}

export function findAuthUser(
  prisma: PrismaService,
  id: string,
): Promise<AuthUser | null> {
  return prisma.db.orm.public.User.select(
    'id',
    'organizationId',
    'email',
    'name',
    'role',
  ).first({ id });
}
