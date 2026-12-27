import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsPhoneNumber,
  IsString,
  IsStrongPassword,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { IsMatch } from '../../../common/decorator/match.decorator.js';
import { GenderEnum } from '../../../common/enum/user.enum.js';

export class ResendConfirmEmailDto {
  @IsEmail()
  email: string;
}

export class ConfirmEmailDto extends ResendConfirmEmailDto {
  @Matches(/^\d{6}$/)
  otp: string;
}

export class LoginDto extends ResendConfirmEmailDto {
  @IsStrongPassword(
    { minLength: 2, minUppercase: 1 },
    { message: 'Password is not strong' },
  )
  password: string;

  @IsOptional()
  FCM?: string;
}

export class SignUpDto extends LoginDto {
  @Length(5, 32, {
    message: 'username length must be greater then  5 and less than 53',
  })
  @IsNotEmpty()
  username: string;

  @ValidateIf((value) => {
    return value.password;
  })
  @IsMatch('password')
  confirmPassword: string;

  @IsString()
  @IsOptional()
  DOB?: string;

  @IsOptional()
  @IsEnum(GenderEnum)
  gender?: GenderEnum;

  @IsPhoneNumber()
  phone: string;
}
