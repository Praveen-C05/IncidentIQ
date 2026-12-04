import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  LoginInput,
  RegisterInput,
  loginSchema,
  registerSchema,
} from '@incidentiq/validation';

export class RegisterDto implements RegisterInput {
  static readonly zodSchema = registerSchema;

  @ApiProperty({ example: 'sre.lead@example.com' })
  email!: string;

  @ApiProperty({ example: 'StrongPass123', minLength: 8, maxLength: 128 })
  password!: string;

  @ApiProperty({ example: 'Praveen P' })
  fullName!: string;

  @ApiProperty({ example: 'Acme Reliability' })
  organizationName!: string;
}

export class LoginDto implements LoginInput {
  static readonly zodSchema = loginSchema;

  @ApiProperty({ example: 'sre.lead@example.com' })
  email!: string;

  @ApiProperty({ example: 'StrongPass123' })
  password!: string;

  @ApiPropertyOptional({
    example: '11111111-1111-4111-8111-111111111111',
    description: 'Required when the user belongs to multiple organizations',
  })
  organizationId?: string;
}
