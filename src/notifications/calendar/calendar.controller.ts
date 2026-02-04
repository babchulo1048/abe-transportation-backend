import { Controller, Post } from '@nestjs/common';
import { Public } from '../../auth/guards/public.decorator';
import { GoogleCalendarService } from './google-calendar.service';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarService: GoogleCalendarService) {}

  @Public()
  @Post('test')
  async testCreateEvent() {
    const eventId = await this.calendarService.createBookingEvent({
      id: 'test-123',
      confirmationId: 'A.B.E. 2026-TEST',
      passengerName: 'Test Customer',
      passengerPhone: '(206) 555-1234',
      passengerEmail: 'test@example.com',
      pickupAddress: '123 Main St, Seattle, WA',
      dropoffAddress: 'SEA - Seattle-Tacoma International Airport',
      pickupDateTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      serviceType: 'AIRPORT_TRANSFER',
      vehicleType: 'SEDAN',
      passengerCount: 2,
    });

    return { success: !!eventId, eventId };
  }
}
