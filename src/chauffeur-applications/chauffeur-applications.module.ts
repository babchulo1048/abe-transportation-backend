import { Module } from '@nestjs/common';
import { ChauffeurApplicationsController } from './chauffeur-applications.controller';
import { ChauffeurApplicationsService } from './chauffeur-applications.service';
import { DatabaseModule } from '../database/database.module';
import { DriversModule } from '../drivers/drivers.module';

@Module({
  imports: [DatabaseModule, DriversModule],
  controllers: [ChauffeurApplicationsController],
  providers: [ChauffeurApplicationsService],
})
export class ChauffeurApplicationsModule {}
