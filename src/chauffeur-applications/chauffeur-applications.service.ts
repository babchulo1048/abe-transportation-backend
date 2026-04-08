import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { DriversService } from '../drivers/drivers.service';
import { RegisterChauffeurDto } from '../drivers/dto/register-chauffeur.dto';
import { v4 as uuid } from 'uuid';

@Injectable()
export class ChauffeurApplicationsService {
  constructor(
    private prisma: PrismaService,
    private driversService: DriversService,
  ) {}

  async generateLink() {
    const token = uuid();
    // Store the token so we can validate it later
    // Token is valid until used or manually invalidated
    return {
      token,
      link: `${process.env.WEBSITE_URL || 'http://localhost:8080'}/apply/${token}`,
    };
  }

  async validateToken(token: string) {
    // Check if token has already been used
    const existing = await this.prisma.chauffeurApplication.findUnique({
      where: { token },
    });
    if (existing) {
      throw new BadRequestException(
        'This registration link has already been used',
      );
    }
    return { valid: true };
  }

  async submitApplication(
    token: string,
    dto: RegisterChauffeurDto,
    files?: {
      vehicleImage?: Express.Multer.File[];
      insuranceCert?: Express.Multer.File[];
      portPermit?: Express.Multer.File[];
      forHirePermit?: Express.Multer.File[];
      limoCredentials?: Express.Multer.File[];
    },
  ) {
    // Check if token already used
    const existing = await this.prisma.chauffeurApplication.findUnique({
      where: { token },
    });
    if (existing) {
      throw new BadRequestException(
        'This registration link has already been used',
      );
    }

    return this.prisma.chauffeurApplication.create({
      data: {
        token,
        fullName: dto.fullName,
        nickname: dto.nickname,
        mobile: dto.mobile,
        email: dto.email,
        vehicleYear: dto.vehicleYear,
        vehicleMake: dto.vehicleMake,
        vehicleModel: dto.vehicleModel,
        vehicleColor: dto.vehicleColor,
        vehiclePlate: dto.vehiclePlate,
        vehicleCategory: dto.vehicleCategory,
        licenseNumber: dto.licenseNumber,
        licenseExpiryDate: new Date(dto.licenseExpiryDate),
        insuranceExpiryDate: new Date(dto.insuranceExpiryDate),
        vehicleImagePath: files?.vehicleImage?.[0]?.filename || null,
        insuranceCertPath: files?.insuranceCert?.[0]?.filename || null,
        portPermitPath: files?.portPermit?.[0]?.filename || null,
        forHirePermitPath: files?.forHirePermit?.[0]?.filename || null,
        limoCredentialsPath: files?.limoCredentials?.[0]?.filename || null,
      },
    });
  }

  async findAll() {
    return this.prisma.chauffeurApplication.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const app = await this.prisma.chauffeurApplication.findUnique({
      where: { id },
    });
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async approve(id: string, adminUserId: string) {
    const application = await this.findOne(id);
    if (application.status !== 'PENDING_REVIEW') {
      throw new BadRequestException('Application already processed');
    }

    // Create the chauffeur using the existing service
    // Pass stored vehicle image filename so the vehicle gets the image
    // const vehicleImageFiles = application.vehicleImagePath
    //   ? {
    //       vehicleImage: [
    //         { filename: application.vehicleImagePath } as Express.Multer.File,
    //       ],
    //     }
    //   : undefined;
    const storedFiles: Record<string, Express.Multer.File[]> = {};

    if (application.vehicleImagePath)
      storedFiles.vehicleImage = [
        { filename: application.vehicleImagePath } as Express.Multer.File,
      ];
    if (application.insuranceCertPath)
      storedFiles.insuranceCert = [
        { filename: application.insuranceCertPath } as Express.Multer.File,
      ];
    if (application.portPermitPath)
      storedFiles.portPermit = [
        { filename: application.portPermitPath } as Express.Multer.File,
      ];
    if (application.forHirePermitPath)
      storedFiles.forHirePermit = [
        { filename: application.forHirePermitPath } as Express.Multer.File,
      ];
    if (application.limoCredentialsPath)
      storedFiles.limoCredentials = [
        { filename: application.limoCredentialsPath } as Express.Multer.File,
      ];

    const result = await this.driversService.registerChauffeur(
      {
        fullName: application.fullName,
        nickname: application.nickname,
        mobile: application.mobile,
        email: application.email,
        vehicleYear: application.vehicleYear,
        vehicleMake: application.vehicleMake,
        vehicleModel: application.vehicleModel,
        vehicleColor: application.vehicleColor,
        vehiclePlate: application.vehiclePlate,
        vehicleCategory: application.vehicleCategory,
        licenseNumber: application.licenseNumber,
        licenseExpiryDate: application.licenseExpiryDate.toISOString(),
        insuranceExpiryDate: application.insuranceExpiryDate.toISOString(),
      },
      storedFiles,
    );

    // Mark application as approved
    await this.prisma.chauffeurApplication.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedBy: adminUserId,
        reviewedAt: new Date(),
      },
    });

    return result;
  }

  async reject(id: string, adminUserId: string, reason?: string) {
    const application = await this.findOne(id);
    if (application.status !== 'PENDING_REVIEW') {
      throw new BadRequestException('Application already processed');
    }

    return this.prisma.chauffeurApplication.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: adminUserId,
        reviewNotes: reason,
        reviewedAt: new Date(),
      },
    });
  }
}
