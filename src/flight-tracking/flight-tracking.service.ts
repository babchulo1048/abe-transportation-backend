import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';

export interface FlightStatus {
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  scheduledArrival: string; // ISO datetime
  estimatedArrival: string; // ISO datetime (live)
  status:
    | 'scheduled'
    | 'active'
    | 'landed'
    | 'cancelled'
    | 'delayed'
    | 'unknown';
  delayMinutes: number;
  gate?: string;
  terminal?: string;
}

@Injectable()
export class FlightTrackingService {
  private readonly logger = new Logger(FlightTrackingService.name);
  private readonly apiKey: string;
  private readonly baseUrl = 'http://api.aviationstack.com/v1';

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.apiKey = this.configService.get<string>('AVIATIONSTACK_API_KEY') || '';
  }

  // Phase 1: Validate flight exists in schedule (for advance bookings)
  async validateFlightSchedule(
    flightNumber: string,
    flightDate: string, // YYYY-MM-DD
  ): Promise<{ valid: boolean; scheduledArrival?: string; error?: string }> {
    try {
      // Note: flight_date param requires paid plan ($49+).
      // Free tier only supports flight_iata lookup (returns today's flight).
      const response: AxiosResponse<any> = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/flights`, {
          params: {
            access_key: this.apiKey,
            flight_iata: flightNumber,
          },
          timeout: 5000,
        }),
      );

      const flights = response.data?.data;
      if (!flights || flights.length === 0) {
        return { valid: false, error: 'Flight not found in schedule' };
      }

      const flight = flights[0];
      return {
        valid: true,
        scheduledArrival: flight.arrival?.scheduled,
      };
    } catch (error: any) {
      this.logger.warn(
        `Schedule validation failed for ${flightNumber}: ${error.message}`,
      );
      // Fail open — don't block booking if API is down
      return { valid: true };
    }
  }

  // Phase 2: Get live real-time flight status (for 24-hour window)
  async getLiveFlightStatus(
    flightNumber: string,
  ): Promise<FlightStatus | null> {
    try {
      const response: AxiosResponse<any> = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/flights`, {
          params: {
            access_key: this.apiKey,
            flight_iata: flightNumber,
          },
          timeout: 8000,
        }),
      );

      const flights = response.data?.data;
      if (!flights || flights.length === 0) return null;

      const f = flights[0];
      const scheduledArr = f.arrival?.scheduled;
      const estimatedArr = f.arrival?.estimated || scheduledArr;

      const delayMinutes =
        scheduledArr && estimatedArr
          ? Math.round(
              (new Date(estimatedArr).getTime() -
                new Date(scheduledArr).getTime()) /
                60000,
            )
          : 0;

      return {
        flightNumber,
        airline: f.airline?.name || '',
        origin: f.departure?.iata || '',
        destination: f.arrival?.iata || '',
        scheduledArrival: scheduledArr,
        estimatedArrival: estimatedArr,
        status: this.mapStatus(f.flight_status, delayMinutes),
        delayMinutes,
        gate: f.arrival?.gate,
        terminal: f.arrival?.terminal,
      };
    } catch (error: any) {
      this.logger.error(
        `Live status failed for ${flightNumber}: ${error.message}`,
      );
      return null;
    }
  }

  // Check if booking is within 24-hour window
  isWithin24Hours(pickupDateTime: Date): boolean {
    const now = new Date();
    const hoursUntilPickup =
      (pickupDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);
    return hoursUntilPickup <= 24 && hoursUntilPickup > 0;
  }

  private mapStatus(
    apiStatus: string,
    delayMinutes: number,
  ): FlightStatus['status'] {
    if (apiStatus === 'cancelled') return 'cancelled';
    if (apiStatus === 'landed') return 'landed';
    if (apiStatus === 'active') return delayMinutes > 0 ? 'delayed' : 'active';
    if (apiStatus === 'scheduled')
      return delayMinutes > 0 ? 'delayed' : 'scheduled';
    return 'unknown';
  }
}
