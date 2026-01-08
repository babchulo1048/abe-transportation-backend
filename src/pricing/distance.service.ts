import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, TravelMode } from '@googlemaps/google-maps-services-js';

@Injectable()
export class DistanceService {
  private readonly logger = new Logger(DistanceService.name);
  private readonly client: Client;
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.client = new Client({});
    this.apiKey = this.configService.get<string>('GOOGLE_MAPS_API_KEY') || '';
  }

  async calculateDistance(
    origin: string,
    destination: string,
  ): Promise<number> {
    // If no API key, use fallback simulator
    if (!this.apiKey) {
      this.logger.warn(
        'Google Maps API key not found. Using fallback distance simulator.',
      );
      return this.simulateDistance(origin, destination);
    }

    try {
      const response = await this.client.distancematrix({
        params: {
          origins: [origin],
          destinations: [destination],
          mode: TravelMode.driving,
          key: this.apiKey,
        },
      });

      const element = response.data.rows[0]?.elements[0];

      if (element?.status === 'OK' && element.distance) {
        // Convert meters to miles
        const miles = element.distance.value / 1609.34;
        return Math.round(miles * 10) / 10; // Round to 1 decimal place
      }

      this.logger.warn(
        `Google Maps API returned status: ${element?.status}. Using fallback.`,
      );
      return this.simulateDistance(origin, destination);
    } catch (error) {
      this.logger.error(
        `Error calling Google Maps API: ${error.message}. Using fallback.`,
      );
      return this.simulateDistance(origin, destination);
    }
  }

  /**
   * Fallback distance simulator for development/testing
   * Simulates distance based on string length (not accurate, just for demo)
   */
  private simulateDistance(origin: string, destination: string): number {
    // Simple simulation: use string lengths to generate a "distance"
    const baseDistance = 5;
    const variableDistance =
      ((origin.length + destination.length) % 20) + Math.random() * 10;

    const distance = baseDistance + variableDistance;
    return Math.round(distance * 10) / 10;
  }
}
