import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  DATABASE_URL: Joi.string().required(),
  BETTER_AUTH_SECRET: Joi.string().min(32).required(),
  BETTER_AUTH_URL: Joi.string().uri().required(),
  SESSION_MAX_AGE: Joi.number().default(604800000), // 7 days
  CORS_ORIGINS: Joi.string().default('http://localhost:3000'),
  TWILIO_ACCOUNT_SID: Joi.string().required(),
  TWILIO_AUTH_TOKEN: Joi.string().required(),
  TWILIO_PHONE_NUMBER: Joi.string().required(),
  SMS_ENABLED: Joi.string().default('true'),
  RESEND_API_KEY: Joi.string().required().messages({
    'any.required': 'Resend API key is required',
  }),
  EMAIL_FROM: Joi.string().email().required().messages({
    'string.email': 'Valid email address is required',
    'any.required': 'Email From address is required',
  }),
  EMAIL_FROM_NAME: Joi.string().default('Abe Town Car Service'),
  EMAIL_ENABLED: Joi.string().default('true'),

  // Google Maps API Key - REQUIRED
  GOOGLE_MAPS_API_KEY: Joi.string().required().messages({
    'any.required': 'Google Maps API key is required for distance calculations',
  }),
  ADMIN_PHONE_NUMBER: Joi.string().optional().default(''),
});
