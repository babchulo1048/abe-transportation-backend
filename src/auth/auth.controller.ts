import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  HttpCode,
  HttpStatus,
  Headers,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Public } from './guards/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import type { UserPayload } from '../common/types/user-payload.type';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Public()
  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() body: { phone: string; countryCode?: string }) {
    return this.authService.sendOtp(body.phone, body.countryCode);
  }

  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(
    @Body() body: { phone: string; otpCode: string; countryCode?: string },
    @Req() req: Request,
  ) {
    const ipAddress = req.ip;
    const userAgent = req.headers['user-agent'];
    return this.authService.verifyOtp(
      body.phone,
      body.otpCode,
      body.countryCode,
      ipAddress,
      userAgent,
    );
  }

  @Public()
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const ipAddress = req.ip;
    const userAgent = req.headers['user-agent'];
    return this.authService.login(dto, ipAddress, userAgent);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refreshSession(@Headers('authorization') authHeader: string) {
    const token = authHeader?.replace('Bearer ', '');
    if (!token) {
      throw new Error('No session token provided');
    }
    return this.authService.refreshSession(token);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @CurrentUser() user: UserPayload,
    @Headers('authorization') authHeader: string,
  ) {
    const token = authHeader?.replace('Bearer ', '');
    return this.authService.logout(user.id, token);
  }

  @Get('me')
  async getCurrentUser(@CurrentUser() user: UserPayload) {
    return this.authService.getCurrentUser(user.id);
  }

  @Get('session')
  async verifySession(@Headers('authorization') authHeader: string) {
    const token = authHeader?.replace('Bearer ', '');
    if (!token) {
      throw new Error('No session token provided');
    }

    const session = await this.authService.verifySession(token);
    if (!session) {
      throw new Error('Invalid or expired session');
    }

    return {
      valid: true,
      userId: session.userId,
      sessionId: session.sessionId,
    };
  }
}
