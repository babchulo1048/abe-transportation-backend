import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { SquareService } from './square.service';
import { DatabaseModule } from '../database/database.module';
import { PaypalService } from './paypal.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [DatabaseModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, SquareService, PaypalService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
