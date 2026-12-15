import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  AccessTokenDto,
  SignInDto,
  SignUpDto,
  SignUpResultDto,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';

@ApiTags('auth')
@ApiBadRequestResponse({ description: 'Invalid or unknown fields' })
@ApiTooManyRequestsResponse({ description: 'Over 10 requests in a minute' })
@Public()
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('sign-up')
  @ApiOperation({ summary: 'Create an organization and its first admin' })
  @ApiCreatedResponse({ type: SignUpResultDto })
  @ApiConflictResponse({ description: 'Email already in use' })
  signUp(@Body() body: SignUpDto): Promise<SignUpResultDto> {
    return this.auth.signUp(body);
  }

  @Post('sign-in')
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange an email and password for a token' })
  @ApiOkResponse({ type: AccessTokenDto })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  signIn(@Body() body: SignInDto): Promise<AccessTokenDto> {
    return this.auth.signIn(body);
  }
}
