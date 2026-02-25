import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SquareClient, SquareEnvironment, Currency } from 'square';
import { randomUUID } from 'crypto';

@Injectable()
export class SquareService {
  private readonly logger = new Logger(SquareService.name);
  private readonly client: SquareClient;
  private readonly locationId: string;

  constructor(private configService: ConfigService) {
    const accessToken =
      this.configService.get<string>('SQUARE_ACCESS_TOKEN') || 'sandbox-token';
    const environment = this.configService.get<string>('SQUARE_ENVIRONMENT');

    this.client = new SquareClient({
      token: accessToken,
      environment:
        environment === 'production'
          ? SquareEnvironment.Production
          : SquareEnvironment.Sandbox,
    });

    this.locationId =
      this.configService.get<string>('SQUARE_LOCATION_ID') || '';
  }

  async createPayment(amount: number, currency: string = 'USD', note?: string) {
    try {
      const amountInCents = Math.round(amount * 100);

      const response = await this.client.payments.create({
        sourceId: 'EXTERNAL', // For external payments (cash, bank transfer, etc.)
        idempotencyKey: randomUUID(),
        amountMoney: {
          amount: BigInt(amountInCents),
          currency: currency as Currency,
        },
        locationId: this.locationId,
        note: note,
        externalDetails: {
          type: 'OTHER',
          source: 'Abe Town Car Service Booking System',
          sourceFeeMoney: {
            amount: BigInt(0),
            currency: currency as Currency,
          },
        },
      });

      return {
        paymentId: response.payment?.id,
        status: response.payment?.status,
        amount: amount,
        currency: currency,
      };
    } catch (error) {
      this.logger.error(`Square API Error: ${JSON.stringify(error)}`);
      throw new Error(`Square payment failed: ${error}`);
    }
  }

  async createCardPayment(
    amount: number,
    sourceId: string,
    currency: string = 'USD',
    note?: string,
  ) {
    try {
      const amountInCents = Math.round(amount * 100);

      const response = await this.client.payments.create({
        sourceId: sourceId, // Card nonce from frontend
        idempotencyKey: randomUUID(),
        amountMoney: {
          amount: BigInt(amountInCents),
          currency: currency as Currency,
        },
        locationId: this.locationId,
        autocomplete: true,
        note: note,
      });

      return {
        paymentId: response.payment?.id,
        status: response.payment?.status,
        amount: amount,
        currency: currency,
        receiptUrl: response.payment?.receiptUrl,
      };
    } catch (error) {
      this.logger.error(`Square Card Payment Error: ${JSON.stringify(error)}`);
      throw new Error(`Square card payment failed: ${error.message}`);
    }
  }

  async getPayment(paymentId: string) {
    try {
      const response = await this.client.payments.get({ paymentId });
      return response.payment;
    } catch (error) {
      this.logger.error(`Square API Error: ${JSON.stringify(error)}`);
      throw new Error(`Failed to retrieve payment: ${error}`);
    }
  }

  verifyWebhookSignature(
    body: string,
    signature: string,
    signatureKey: string,
  ): boolean {
    const crypto = require('crypto');
    const hmac = crypto.createHmac('sha256', signatureKey);
    hmac.update(body);
    const hash = hmac.digest('base64');

    return hash === signature;
  }
}
