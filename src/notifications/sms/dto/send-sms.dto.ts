import { IsString, IsPhoneNumber } from 'class-validator';

export class SendSmsDto {
  @IsPhoneNumber()
  to: string;

  @IsString()
  message: string;
}
