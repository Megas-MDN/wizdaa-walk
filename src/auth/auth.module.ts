import { Module } from '@nestjs/common';
import { JwtAuthProvider } from './jwt-auth.provider.js';

@Module({
  providers: [JwtAuthProvider],
})
export class AuthModule {}
