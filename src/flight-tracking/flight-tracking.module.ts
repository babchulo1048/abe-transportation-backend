import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { FlightTrackingService } from './flight-tracking.service';

@Module({
  imports: [HttpModule],
  providers: [FlightTrackingService],
  exports: [FlightTrackingService],
})
export class FlightTrackingModule {}
