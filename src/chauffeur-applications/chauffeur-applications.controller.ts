import {
  Controller,
  Post,
  Get,
  Patch,
  Param,
  Body,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { ChauffeurApplicationsService } from './chauffeur-applications.service';
import { Public } from '../auth/guards/public.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '@prisma/client';
import { ChauffeurDocsInterceptor } from '../drivers/interceptors/chauffeur-docs.interceptor';
import { RegisterChauffeurDto } from '../drivers/dto/register-chauffeur.dto';

@Controller('chauffeur-applications')
export class ChauffeurApplicationsController {
  constructor(private readonly service: ChauffeurApplicationsService) {}

  // Admin — generate a new registration link (must be before :token wildcard)
  @Post('generate-link')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async generateLink() {
    return this.service.generateLink();
  }

  // Public — validate token is valid
  @Public()
  @Get('validate/:token')
  async validateToken(@Param('token') token: string) {
    return this.service.validateToken(token);
  }

  // Public — subcontractor submits application
  @Public()
  @Post(':token')
  @UseInterceptors(ChauffeurDocsInterceptor)
  async submitApplication(
    @Param('token') token: string,
    @Body() dto: RegisterChauffeurDto,
    @UploadedFiles()
    files: {
      vehicleImage?: Express.Multer.File[];
      insuranceCert?: Express.Multer.File[];
      portPermit?: Express.Multer.File[];
      forHirePermit?: Express.Multer.File[];
      limoCredentials?: Express.Multer.File[];
    },
  ) {
    return this.service.submitApplication(token, dto, files);
  }

  // Admin — list all applications
  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async findAll() {
    return this.service.findAll();
  }

  // Admin — get single application
  @Get(':id')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  // Admin — approve application (creates chauffeur account)
  @Patch(':id/approve')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async approve(
    @Param('id') id: string,
    @Body('adminUserId') adminUserId: string,
  ) {
    return this.service.approve(id, adminUserId);
  }

  // Admin — reject application
  @Patch(':id/reject')
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  async reject(
    @Param('id') id: string,
    @Body('adminUserId') adminUserId: string,
    @Body('reason') reason?: string,
  ) {
    return this.service.reject(id, adminUserId, reason);
  }
}
