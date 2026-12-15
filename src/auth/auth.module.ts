import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthProvider } from './jwt-auth.provider.js';
import { MeController } from './me.controller.js';

@Module({
  controllers: [AuthController, MeController],
  providers: [AuthService, JwtAuthProvider],
})
export class AuthModule {}
