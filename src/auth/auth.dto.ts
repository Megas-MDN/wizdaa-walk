import { ApiProperty, OmitType } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { EmailField, NameField, NewPasswordField } from '../common/fields.js';
import type { Models } from '../prisma/contract.d.js';
import { UserDto } from '../users/users.dto.js';

export class SignUpDto {
  @NameField()
  organizationName: string;

  @NameField()
  name: string;

  @EmailField()
  email: string;

  @NewPasswordField()
  password: string;
}

export class SignInDto {
  @EmailField()
  email: string;

  // No minimum: the rules for new passwords may change after one was set.
  @ApiProperty({ type: String, maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password: string;
}

export class OrganizationDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String })
  name: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: Models.public_Organization['createdAt'];
}

export class SignUpResultDto {
  @ApiProperty({ type: OrganizationDto })
  organization: OrganizationDto;

  @ApiProperty({ type: UserDto })
  user: UserDto;
}

export class AccessTokenDto {
  @ApiProperty({
    type: String,
    description: 'Send it as `Authorization: Bearer <accessToken>`',
  })
  accessToken: string;

  @ApiProperty({
    type: 'integer',
    example: 3600,
    description: 'Seconds until the token expires',
  })
  expiresIn: number;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When the token expires',
  })
  expiresAt: Date;
}

export class OrganizationSummaryDto extends OmitType(OrganizationDto, [
  'createdAt',
]) {}

export class MeDto extends UserDto {
  @ApiProperty({ type: OrganizationSummaryDto })
  organization: OrganizationSummaryDto;
}
