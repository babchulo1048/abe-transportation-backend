import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  TravelMode,
  Status,
} from '@googlemaps/google-maps-services-js';
import {
  FREE_DISPATCH_RADIUS_MILES,
  DISPATCH_FEE_PER_MILE,
} from './constants/pricing.constants';

export interface DistanceResult {
  distanceMiles: number;
  distanceMeters: number;
  durationMinutes: number;
  durationSeconds: number;
  durationInTraffic?: number;
}

export interface GeocodingResult {
  lat: number;
  lng: number;
  formattedAddress: string;
  placeId: string;
}

@Injectable()
export class DistanceService {
  private readonly logger = new Logger(DistanceService.name);
  private readonly client: Client;
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.client = new Client({});
    this.apiKey = this.configService.get<string>('GOOGLE_MAPS_API_KEY') || '';

    if (!this.apiKey) {
      this.logger.error('GOOGLE_MAPS_API_KEY is not configured!');
    }
  }

  /**
   * Geocode an address string to coordinates
   */
  async geocodeAddress(address: string): Promise<GeocodingResult> {
    this.validateApiKey();

    try {
      const response = await this.client.geocode({
        params: {
          address,
          key: this.apiKey,
        },
      });

      if (response.data.status !== Status.OK || !response.data.results[0]) {
        throw new HttpException(
          `Geocoding failed: ${response.data.status}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const result = response.data.results[0];
      return {
        lat: result.geometry.location.lat,
        lng: result.geometry.location.lng,
        formattedAddress: result.formatted_address,
        placeId: result.place_id,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Geocoding error: ${error.message}`);
      throw new HttpException(
        'Failed to geocode address',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Calculate distance (returns miles only - used by pricing service)
   */
  async calculateDistance(
    origin: string,
    destination: string,
  ): Promise<number> {
    const result = await this.getDistanceMatrix(origin, destination);
    return result.distanceMiles;
  }

  /**
   * Get full distance matrix with duration information
   */
  async getDistanceMatrix(
    origin: string,
    destination: string,
  ): Promise<DistanceResult> {
    this.validateApiKey();

    try {
      const response = await this.client.distancematrix({
        params: {
          origins: [origin],
          destinations: [destination],
          mode: TravelMode.driving,
          departure_time: Date.now(),
          key: this.apiKey,
        },
      });

      const element = response.data.rows[0]?.elements[0];

      if (element?.status !== 'OK') {
        throw new HttpException(
          `Distance Matrix API error: ${element?.status || 'Unknown error'}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const distanceMeters = element.distance.value;
      const durationSeconds = element.duration.value;

      return {
        distanceMiles: Math.round((distanceMeters / 1609.34) * 10) / 10,
        distanceMeters,
        durationMinutes: Math.round(durationSeconds / 60),
        durationSeconds,
        durationInTraffic: element.duration_in_traffic?.value
          ? Math.round(element.duration_in_traffic.value / 60)
          : undefined,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Distance Matrix error: ${error.message}`);
      throw new HttpException(
        'Failed to calculate distance',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Get directions with polyline
   */
  async getDirections(origin: string, destination: string) {
    this.validateApiKey();

    try {
      const response = await this.client.directions({
        params: {
          origin,
          destination,
          mode: TravelMode.driving,
          alternatives: true,
          key: this.apiKey,
        },
      });

      if (response.data.status !== Status.OK) {
        throw new HttpException(
          `Directions API error: ${response.data.status}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      return response.data.routes.map((route) => ({
        summary: route.summary,
        distance: route.legs[0].distance,
        duration: route.legs[0].duration,
        polyline: route.overview_polyline.points,
        steps: route.legs[0].steps.map((step) => ({
          instruction: step.html_instructions,
          distance: step.distance,
          duration: step.duration,
        })),
      }));
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Directions error: ${error.message}`);
      throw new HttpException(
        'Failed to get directions',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  /**
   * Calculate distance from HQ to pickup location
   */
  async getDistanceFromHQ(pickupAddress: string): Promise<number> {
    const hqAddress = '98101, Seattle, WA'; // Or full address

    const result = await this.getDistanceMatrix(hqAddress, pickupAddress);

    if (!result.distanceMiles) {
      throw new Error('Unable to calculate distance from headquarters');
    }

    return result.distanceMiles; // in miles
  }

  /**
   * Calculate dispatch fee if pickup is beyond free zone
   */
  async calculateDispatchFee(pickupAddress: string): Promise<{
    distanceFromHQ: number;
    dispatchFee: number;
    isBeyondFreeZone: boolean;
  }> {
    const distanceFromHQ = await this.getDistanceFromHQ(pickupAddress);
    const isBeyondFreeZone = distanceFromHQ > FREE_DISPATCH_RADIUS_MILES;

    const dispatchFee = isBeyondFreeZone
      ? (distanceFromHQ - FREE_DISPATCH_RADIUS_MILES) * DISPATCH_FEE_PER_MILE
      : 0;

    return {
      distanceFromHQ,
      dispatchFee,
      isBeyondFreeZone,
    };
  }

  /**
   * Calculate straight-line distance from Seattle center (for hourly validation)
   * Seattle center coordinates: 47.6062° N, 122.3321° W
   */
  calculateDistanceFromSeattle(lat: number, lng: number): number {
    const SEATTLE_LAT = 47.6062;
    const SEATTLE_LNG = -122.3321;
    return this.haversineDistance(SEATTLE_LAT, SEATTLE_LNG, lat, lng);
  }

  /**
   * Haversine formula to calculate distance between two points on Earth
   * Returns distance in miles
   */
  private haversineDistance(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
  ): number {
    const R = 3959; // Earth's radius in miles
    const dLat = this.toRadians(lat2 - lat1);
    const dLng = this.toRadians(lng2 - lng1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10; // Round to 1 decimal
  }

  private toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  private validateApiKey(): void {
    if (!this.apiKey) {
      throw new HttpException(
        'Google Maps API key is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }
}
