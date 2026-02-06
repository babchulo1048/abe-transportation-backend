import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';

interface PayPalAccessToken {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface PayPalOrder {
  id: string;
  status: string;
  links: Array<{
    href: string;
    rel: string;
    method: string;
  }>;
}

interface PayPalCaptureResponse {
  id: string;
  status: string;
  purchase_units: Array<{
    payments: {
      captures: Array<{
        id: string;
        status: string;
      }>;
    };
  }>;
  payer: {
    payer_id: string;
    email_address: string;
    name: {
      given_name: string;
      surname: string;
    };
  };
  payment_source?: {
    paypal?: {
      account_id?: string;
      vault_id?: string; // Vault token for future payments
    };
  };
}

@Injectable()
export class PaypalService {
  private readonly logger = new Logger(PaypalService.name);
  private readonly apiClient: AxiosInstance;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly apiUrl: string;
  private accessToken: string | null = null;
  private tokenExpiry: Date | null = null;

  constructor(private configService: ConfigService) {
    this.clientId = this.configService.get<string>('PAYPAL_CLIENT_ID') || '';
    this.clientSecret =
      this.configService.get<string>('PAYPAL_CLIENT_SECRET') || '';
    this.apiUrl =
      this.configService.get<string>('PAYPAL_API_URL') ||
      'https://api-m.sandbox.paypal.com';

    this.apiClient = axios.create({
      baseURL: this.apiUrl,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!this.clientId || !this.clientSecret) {
      this.logger.warn(
        'PayPal credentials not configured. PayPal payments will not work.',
      );
    }
  }

  /**
   * Get OAuth access token from PayPal
   */
  private async getAccessToken(): Promise<string> {
    // Return cached token if still valid
    if (this.accessToken && this.tokenExpiry && new Date() < this.tokenExpiry) {
      return this.accessToken;
    }

    try {
      const auth = Buffer.from(
        `${this.clientId}:${this.clientSecret}`,
      ).toString('base64');

      const response = await axios.post<PayPalAccessToken>(
        `${this.apiUrl}/v1/oauth2/token`,
        'grant_type=client_credentials',
        {
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
        },
      );

      this.accessToken = response.data.access_token;
      // Set expiry 5 minutes before actual expiry for safety
      this.tokenExpiry = new Date(
        Date.now() + (response.data.expires_in - 300) * 1000,
      );

      this.logger.log('PayPal access token obtained successfully');
      return this.accessToken;
    } catch (error: any) {
      this.logger.error(`PayPal authentication error: ${error.message}`);
      throw new BadRequestException('Failed to authenticate with PayPal');
    }
  }

  /**
   * Create a PayPal order
   */
  async createOrder(
    amount: number,
    currency: string = 'USD',
    returnUrl: string,
    cancelUrl: string,
  ): Promise<{ orderId: string; approvalUrl: string }> {
    try {
      const accessToken = await this.getAccessToken();

      const orderData = {
        intent: 'CAPTURE',
        purchase_units: [
          {
            amount: {
              currency_code: currency,
              value: amount.toFixed(2),
            },
            description: 'Abe Town Car Service - Luxury Transportation',
          },
        ],
        application_context: {
          brand_name: 'Abe Town Car Service',
          landing_page: 'LOGIN',
          return_url: returnUrl,
          cancel_url: cancelUrl,
        },
        payment_source: {
          paypal: {
            experience_context: {
              payment_method_preference: 'IMMEDIATE_PAYMENT_REQUIRED',
              user_action: 'PAY_NOW',
            },
            attributes: {
              vault: {
                store_in_vault: 'ON_SUCCESS', // Save payment method for future
                usage_type: 'MERCHANT',
              },
            },
          },
        },
      };

      const response = await this.apiClient.post<PayPalOrder>(
        '/v2/checkout/orders',
        orderData,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      // Log the full response to see what PayPal is returning
      this.logger.log(
        `PayPal order response: ${JSON.stringify(response.data)}`,
      );

      const approvalLink = response.data.links?.find(
        (link) => link.rel === 'approve' || link.rel === 'payer-action',
      );

      if (!approvalLink) {
        this.logger.error(
          `PayPal links: ${JSON.stringify(response.data.links)}`,
        );
        throw new BadRequestException('PayPal approval link not found');
      }

      this.logger.log(`PayPal order created: ${response.data.id}`);

      return {
        orderId: response.data.id,
        approvalUrl: approvalLink.href,
      };
    } catch (error: any) {
      this.logger.error(
        `PayPal order creation error: ${JSON.stringify(error.response?.data || error.message)}`,
      );
      throw new BadRequestException('Failed to create PayPal order');
    }
  }

  /**
   * Capture payment for an approved order
   */
  async captureOrder(orderId: string): Promise<{
    captureId: string;
    payerId: string;
    vaultToken: string | null;
    status: string;
  }> {
    try {
      const accessToken = await this.getAccessToken();

      const response = await this.apiClient.post<PayPalCaptureResponse>(
        `/v2/checkout/orders/${orderId}/capture`,
        {},
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      const capture = response.data.purchase_units[0]?.payments?.captures[0];

      if (!capture || capture.status !== 'COMPLETED') {
        throw new BadRequestException('PayPal payment capture failed');
      }

      this.logger.log(
        `PayPal order captured: ${orderId}, Capture ID: ${capture.id}`,
      );

      // Extract vault token if available
      const vaultToken = response.data.payment_source?.paypal?.vault_id || null;

      return {
        captureId: capture.id,
        payerId: response.data.payer.payer_id,
        vaultToken,
        status: capture.status,
      };
    } catch (error: any) {
      this.logger.error(
        `PayPal capture error: ${JSON.stringify(error.response?.data || error.message)}`,
      );
      throw new BadRequestException('Failed to capture PayPal payment');
    }
  }

  /**
   * Get order details
   */
  async getOrderDetails(orderId: string): Promise<any> {
    try {
      const accessToken = await this.getAccessToken();

      const response = await this.apiClient.get(
        `/v2/checkout/orders/${orderId}`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(`PayPal get order error: ${error.message}`);
      throw new BadRequestException('Failed to retrieve PayPal order');
    }
  }

  /**
   * Check if PayPal is configured
   */
  isConfigured(): boolean {
    return !!(this.clientId && this.clientSecret);
  }
}
