import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

export class EmailTemplates {
  private static compileTemplate(
    templateName: string,
  ): Handlebars.TemplateDelegate {
    const templatePath = path.join(__dirname, 'email', `${templateName}.hbs`);
    const templateContent = fs.readFileSync(templatePath, 'utf-8');
    return Handlebars.compile(templateContent);
  }

  static welcomeEmail(data: { name: string; email: string }): string {
    const template = this.compileTemplate('welcome');
    return template(data);
  }

  static bookingConfirmation(data: {
    passengerName: string;
    confirmationId: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupDateTime: string;
    bookingType: string;
    estimatedFare: number;
  }): string {
    const template = this.compileTemplate('booking-confirmation');
    return template(data);
  }

  static driverAssignment(data: {
    passengerName: string;
    confirmationId: string;
    driverName: string;
    driverPhone: string;
    licenseNumber: string;
    vehicleMake: string;
    vehicleModel: string;
    vehicleColor: string;
    vehiclePlate: string;
    pickupAddress: string;
    pickupDateTime: string;
  }): string {
    const template = this.compileTemplate('driver-assignment');
    return template(data);
  }

  static bookingReceipt(data: {
    passengerName: string;
    confirmationId: string;
    completedDate: string;
    pickupAddress: string;
    dropoffAddress: string;
    distance: number;
    duration: string;
    baseFare: number;
    perMileRate: number;
    distanceCharge: number;
    tip?: number;
    totalFare: number;
    paymentMethod: string;
  }): string {
    const template = this.compileTemplate('booking-receipt');
    return template(data);
  }

  static passwordReset(data: { name: string; resetLink: string }): string {
    const template = this.compileTemplate('password-reset');
    return template(data);
  }

  static driverAssignmentToDriver(data: {
    driverName: string;
    confirmationId: string;
    passengerName: string;
    passengerPhone: string;
    pickupAddress: string;
    dropoffAddress: string;
    pickupDateTime: string;
    vehicleMake: string;
    vehicleModel: string;
    vehiclePlate: string;
    specialInstructions?: string;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>New Assignment</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: #d4af37; margin: 0; font-size: 28px;">🚗 New Assignment</h1>
        </div>
        
        <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
          <p style="font-size: 18px;">Hello <strong>${data.driverName}</strong>,</p>
          
          <p>You have been assigned a new trip!</p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #d4af37;">
            <h3 style="margin-top: 0; color: #1a1a2e;">Booking Details</h3>
            <p><strong>Confirmation:</strong> ${data.confirmationId}</p>
            <p><strong>Pickup:</strong> ${data.pickupDateTime}</p>
          </div>

          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #1a1a2e;">📍 Route</h3>
            <p><strong>Pickup:</strong> ${data.pickupAddress}</p>
            <p><strong>Dropoff:</strong> ${data.dropoffAddress}</p>
          </div>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #1a1a2e;">👤 Passenger</h3>
            <p><strong>Name:</strong> ${data.passengerName}</p>
            <p><strong>Phone:</strong> <a href="tel:${data.passengerPhone}">${data.passengerPhone}</a></p>
          </div>

          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #1a1a2e;">🚘 Vehicle</h3>
            <p><strong>${data.vehicleMake} ${data.vehicleModel}</strong></p>
            <p>Plate: ${data.vehiclePlate}</p>
          </div>

          ${
            data.specialInstructions
              ? `
          <div style="background: #fff3cd; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #856404;">📝 Special Instructions</h3>
            <p>${data.specialInstructions}</p>
          </div>
          `
              : ''
          }
          
          <p style="margin-top: 30px; color: #666;">Please arrive at the pickup location on time. Contact the passenger if needed.</p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© 2026 Abe Town Car Service. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }

  static paymentLinkEmail(data: {
    passengerName: string;
    confirmationId: string;
    pickupAddress: string;
    dropoffAddress?: string;
    pickupDateTime: string;
    amount: number;
    paymentLink: string;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Complete Your Payment</title>
      </head>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
          <h1 style="color: #d4af37; margin: 0; font-size: 28px;">💳 Complete Your Payment</h1>
        </div>
        
        <div style="background: #f8f9fa; padding: 30px; border-radius: 0 0 10px 10px;">
          <p style="font-size: 18px;">Hello <strong>${data.passengerName}</strong>,</p>
          
          <p>Thank you for booking with Abe Town Car Service! Please complete your payment to confirm your reservation.</p>
          
          <div style="background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #d4af37;">
            <h3 style="margin-top: 0; color: #1a1a2e;">Booking Details</h3>
            <p><strong>Confirmation:</strong> ${data.confirmationId}</p>
            <p><strong>Pickup:</strong> ${data.pickupDateTime}</p>
            <p><strong>From:</strong> ${data.pickupAddress}</p>
            ${data.dropoffAddress ? `<p><strong>To:</strong> ${data.dropoffAddress}</p>` : ''}
          </div>

          <div style="background: #d4af37; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
            <p style="margin: 0 0 10px 0; font-size: 16px; color: #1a1a2e;">Amount Due</p>
            <p style="margin: 0; font-size: 32px; font-weight: bold; color: #1a1a2e;">$${data.amount.toFixed(2)}</p>
          </div>
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${data.paymentLink}" style="display: inline-block; background: #1a1a2e; color: #d4af37; padding: 15px 40px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 18px;">
              Pay Now →
            </a>
          </div>

          <p style="text-align: center; color: #666; font-size: 14px;">
            This link will take you to our secure payment page powered by Square.
          </p>
          
          <div style="background: #fff3cd; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0; color: #856404; font-size: 14px;">
              <strong>⚠️ Important:</strong> Please complete your payment before your pickup time to ensure your reservation is confirmed.
            </p>
          </div>

          <p style="margin-top: 30px;">Questions? Contact us at <a href="tel:+12067014455" style="color: #d4af37;">(206) 701-4455</a></p>
          
          <p style="color: #666;">Best regards,<br><strong>The Abe Town Car Service Team</strong></p>
        </div>
        
        <div style="text-align: center; padding: 20px; color: #666; font-size: 12px;">
          <p>© 2026 Abe Town Car Service. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;
  }
}
