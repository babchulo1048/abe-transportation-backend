import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { SmsService } from '../notifications/sms/sms.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private smsService: SmsService,
  ) {}

  async register(dto: RegisterDto) {
    // Check if user already exists
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    // Also check by phone number
    if (dto.phone) {
      const existingByPhone = await this.prisma.user.findFirst({
        where: { phone: dto.phone },
      });
      if (existingByPhone) {
        throw new ConflictException(
          'User with this phone number already exists',
        );
      }
    }

    // Hash password with bcrypt (12 rounds as per Better Auth standards)
    const hashedPassword = await bcrypt.hash(dto.password, 12);

    // Create user with Better Auth compatible structure
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        secondaryEmail: dto.secondaryEmail, // ✅ ADD THIS
        name: `${dto.firstName} ${dto.lastName}`, // ✅ Keep for compatibility
        firstName: dto.firstName, // ✅ ADD THIS
        lastName: dto.lastName, // ✅ ADD THIS
        phone: dto.phone,
        countryCode: dto.countryCode || '+1',
        whatsappEnabled: dto.whatsappEnabled || false,
        role: dto.role || undefined,
        emailVerified: false,
        accounts: {
          create: {
            accountId: dto.email,
            providerId: 'credential',
            password: hashedPassword,
          },
        },
      },
      select: {
        id: true,
        email: true,
        secondaryEmail: true,
        name: true,
        firstName: true, // ✅ ADD THIS
        lastName: true, // ✅ ADD THIS
        phone: true,
        countryCode: true,
        whatsappEnabled: true,
        role: true,
        createdAt: true,
      },
    });

    return {
      message: 'User registered successfully',
      user,
    };
  }

  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    // Find user with account
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        accounts: {
          where: {
            providerId: 'credential',
          },
        },
      },
    });

    if (!user || user.accounts.length === 0) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const account = user.accounts[0];

    // Verify password
    if (!account.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      account.password,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Generate session token (Better Auth compatible)
    const sessionToken = this.generateSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Create session
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        token: sessionToken,
        expiresAt,
        ipAddress,
        userAgent,
      },
    });

    return {
      accessToken: sessionToken,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        email: user.email,
        secondaryEmail: user.secondaryEmail,
        name: user.name,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        countryCode: user.countryCode,
        whatsappEnabled: user.whatsappEnabled,
        role: user.role,
      },
    };
  }

  async refreshSession(sessionToken: string) {
    // Find session
    const session = await this.prisma.session.findUnique({
      where: { token: sessionToken },
      include: { user: true },
    });

    if (!session) {
      throw new UnauthorizedException('Invalid session');
    }

    // Check if expired
    if (session.expiresAt < new Date()) {
      await this.prisma.session.delete({ where: { id: session.id } });
      throw new UnauthorizedException('Session expired');
    }

    // Generate new token
    const newToken = this.generateSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Update session
    const updatedSession = await this.prisma.session.update({
      where: { id: session.id },
      data: {
        token: newToken,
        expiresAt,
        updatedAt: new Date(),
      },
    });

    return {
      accessToken: newToken,
      expiresAt: updatedSession.expiresAt,
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        firstName: session.user.firstName, // ✅ Easy to return now
        lastName: session.user.lastName, // ✅ Easy to return now
        phone: session.user.phone,
        countryCode: session.user.countryCode,
        whatsappEnabled: session.user.whatsappEnabled,
        role: session.user.role,
      },
    };
  }

  async logout(userId: string, sessionToken?: string) {
    if (sessionToken) {
      // Delete specific session
      await this.prisma.session.deleteMany({
        where: {
          userId,
          token: sessionToken,
        },
      });
    } else {
      // Delete all user sessions
      await this.prisma.session.deleteMany({
        where: { userId },
      });
    }

    return { message: 'Logged out successfully' };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        emailVerified: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return user;
  }

  async verifySession(sessionToken: string) {
    const session = await this.prisma.session.findUnique({
      where: { token: sessionToken },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    return {
      userId: session.userId,
      sessionId: session.id,
      user: session.user,
    };
  }

  // ============================================
  // PHONE-BASED OTP LOGIN
  // ============================================

  async sendOtp(phone: string, countryCode: string = '+1') {
    const fullPhone = `${countryCode}${phone.replace(/\D/g, '')}`;

    // Generate 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Store OTP in Verification model
    await this.prisma.verification.upsert({
      where: {
        identifier_value: {
          identifier: fullPhone,
          value: 'phone-otp',
        },
      },
      update: {
        value: otpCode,
        expiresAt,
        updatedAt: new Date(),
      },
      create: {
        identifier: fullPhone,
        value: otpCode,
        expiresAt,
      },
    });

    // Send OTP via SMS
    await this.smsService.sendOtp(fullPhone, otpCode);

    return {
      message: 'OTP sent successfully',
      phone: fullPhone,
      expiresInSeconds: 300,
    };
  }

  async verifyOtp(
    phone: string,
    otpCode: string,
    countryCode: string = '+1',
    ipAddress?: string,
    userAgent?: string,
  ) {
    const fullPhone = `${countryCode}${phone.replace(/\D/g, '')}`;

    // Find OTP
    const verification = await this.prisma.verification.findFirst({
      where: {
        identifier: fullPhone,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verification) {
      throw new UnauthorizedException(
        'No OTP found. Please request a new code.',
      );
    }

    if (verification.expiresAt < new Date()) {
      throw new UnauthorizedException(
        'OTP expired. Please request a new code.',
      );
    }

    if (verification.value !== otpCode) {
      throw new UnauthorizedException('Invalid OTP code.');
    }

    // Delete used OTP
    await this.prisma.verification.delete({
      where: { id: verification.id },
    });

    // Find user by phone
    let user = await this.prisma.user.findFirst({
      where: { phone: { contains: phone.replace(/\D/g, '') } },
    });

    if (!user) {
      throw new UnauthorizedException(
        'No account found with this phone number. Please register first.',
      );
    }

    // Generate session
    const sessionToken = this.generateSessionToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.session.create({
      data: {
        userId: user.id,
        token: sessionToken,
        expiresAt,
        ipAddress,
        userAgent,
      },
    });

    return {
      accessToken: sessionToken,
      expiresAt,
      user: {
        id: user.id,
        email: user.email,
        secondaryEmail: user.secondaryEmail,
        name: user.name,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        countryCode: user.countryCode,
        whatsappEnabled: user.whatsappEnabled,
        role: user.role,
      },
    };
  }

  private generateSessionToken(): string {
    // Generate secure random token (Better Auth compatible format)
    return randomBytes(32).toString('base64url');
  }
}
