import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  IsOptional,
  IsEnum,
  IsBoolean,
  ValidateIf,
} from 'class-validator';
import { UserRole } from '@prisma/client';

export class RegisterDto {
  @IsString()
  @MinLength(1, { message: 'First name is required' })
  @MaxLength(50)
  firstName: string;

  @IsString()
  @MinLength(1, { message: 'Last name is required' })
  @MaxLength(50)
  lastName: string;

  @IsEmail({}, { message: 'Invalid email format' })
  email: string;

  @IsOptional()
  @IsEmail({}, { message: 'Invalid secondary email format' })
  @ValidateIf((o) => o.secondaryEmail && o.secondaryEmail.trim() !== '')
  secondaryEmail?: string;

  @IsString()
  @MinLength(7, { message: 'Phone number must be at least 7 digits' })
  @MaxLength(20)
  phone: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(50)
  @Matches(/((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/, {
    message:
      'Password must contain uppercase, lowercase, and number/special character',
  })
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  countryCode?: string; // e.g., "+1", "+44", "+971"

  @IsOptional()
  @IsBoolean()
  whatsappEnabled?: boolean;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
