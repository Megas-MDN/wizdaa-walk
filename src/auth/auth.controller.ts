import {
  applyDecorators,
  Body,
  Controller,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentSession, type JwtClaims, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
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

const PublicAndLimited = () =>
  applyDecorators(
    Public(),
    UseGuards(ThrottlerGuard),
    ApiBadRequestResponse({ description: 'Invalid or unknown fields' }),
    ApiTooManyRequestsResponse({ description: 'Over 10 requests in a minute' }),
  );

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('sign-up')
  @PublicAndLimited()
  @ApiOperation({ summary: 'Create an organization and its first admin' })
  @ApiCreatedResponse({ type: SignUpResultDto })
  @ApiConflictResponse({ description: 'Email already in use' })
  signUp(@Body() body: SignUpDto): Promise<SignUpResultDto> {
    return this.auth.signUp(body);
  }

  @Post('sign-in')
  @PublicAndLimited()
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange an email and password for a token' })
  @ApiOkResponse({ type: AccessTokenDto })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  signIn(@Body() body: SignInDto): Promise<AccessTokenDto> {
    return this.auth.signIn(body);
  }

  @Post('sign-out')
  @Can.Anyone()
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Revoke the token of this request',
    description: 'Tokens from other sign-ins keep working.',
  })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ description: 'Missing or invalid token' })
  signOut(@CurrentSession() claims: JwtClaims): Promise<void> {
    return this.auth.signOut(claims);
  }
}
