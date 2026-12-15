import { plainToInstance, Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  registerDecorator,
  validateSync,
} from 'class-validator';

const JWT_SECRET_MIN_BYTES = 32; // what HS256 requires

function MinBytes(min: number): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'minBytes',
      target: target.constructor,
      propertyName: propertyName as string,
      validator: {
        validate: (value) =>
          typeof value === 'string' && Buffer.byteLength(value) >= min,
        defaultMessage: () =>
          `$property must be at least ${min} bytes (generate one with: openssl rand -base64 32)`,
      },
    });
}

export class Env {
  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @MinBytes(JWT_SECRET_MIN_BYTES)
  JWT_SECRET: string;

  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : Number(value)))
  @IsInt()
  @Min(0)
  @Max(65535)
  PORT: number = 3000;
}

/** Stops the app at startup when the environment is incomplete. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const env = plainToInstance(Env, raw, { exposeDefaultValues: true });
  const problems = validateSync(env).flatMap((error) =>
    Object.values(error.constraints ?? {}),
  );
  if (problems.length > 0) {
    // Only the rules are listed, never the values: they are secrets.
    throw new Error(`Invalid environment:\n- ${problems.join('\n- ')}`);
  }
  return env;
}
