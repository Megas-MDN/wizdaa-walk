import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, ValidateIf } from 'class-validator';

const trimmed = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Trimmed text whose length is checked after trimming. */
export const TextField = (min: number, max: number) =>
  applyDecorators(
    trimmed(),
    IsString(),
    Length(min, max),
    ApiProperty({ type: String, minLength: min, maxLength: max }),
  );

export const NameField = () => TextField(1, 120);

/** Stored in lowercase: emails are unique whatever their case. */
export const EmailField = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsEmail(),
    ApiProperty({ type: String, format: 'email' }),
  );

/** For setting a password, not for signing in with one. Never trimmed. */
export const NewPasswordField = () =>
  applyDecorators(
    IsString(),
    Length(12, 128),
    ApiProperty({ type: String, minLength: 12, maxLength: 128 }),
  );

/** The field may be left out, but null is validated. @IsOptional() accepts null. */
export const MayBeOmitted = () => ValidateIf((_, value) => value !== undefined);
