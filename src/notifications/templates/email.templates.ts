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
}
