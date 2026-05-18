**This is the backend API and server codebase for https://abe1.com/.**

# A.B.E. Backend API

Backend API for Absolute Best Executives (A.B.E.) luxury transportation booking system. Built with NestJS, Prisma, and PostgreSQL.

## Features

- RESTful API for booking management
- JWT Authentication with role-based access (Admin, Driver, Customer)
- 4-Tier pricing system (SEA Standard & PAE Premium rates)
- Multi-stop booking support
- Driver & vehicle assignment
- Email notifications (Resend)
- Square payment integration

## Prerequisites

- Node.js 18+
- PostgreSQL database
- npm or yarn

## Installation

1. **Clone and install dependencies**

   ```bash
   cd Backend/luxury-transportation-backend
   npm install
   ```

2. **Set up environment variables**

   Create a `.env` file in the root directory:

   ```env
   # Database
   DATABASE_URL="postgresql://username:password@localhost:5432/abe_booking"

   # JWT Authentication
   JWT_SECRET="your-super-secret-jwt-key-change-this"
   JWT_EXPIRES_IN="7d"

   # Server
   PORT=3000
   NODE_ENV=development

   # Frontend URLs (for CORS)
   FRONTEND_URL=http://localhost:5173
   DASHBOARD_URL=http://localhost:3001

   # Email (Resend)
   RESEND_API_KEY=re_xxxxxxxxxxxx
   EMAIL_FROM=noreply@abetowncar.com

   # Google Maps API (for distance calculation)
   GOOGLE_MAPS_API_KEY=your-google-maps-api-key

   # Square Payments (optional)
   SQUARE_ACCESS_TOKEN=your-square-access-token
   SQUARE_ENVIRONMENT=sandbox
   SQUARE_LOCATION_ID=your-location-id
   ```

3. **Set up the database**

   ```bash
   # Generate Prisma client
   npx prisma generate

   # Run migrations
   npx prisma migrate dev

   # Build the project (required before seeding)
   npm run build

   # (Optional) Seed the database
   npx prisma db seed
   ```

4. **Start the server**

   ```bash
   # Development mode (with hot reload)
   npm run start:dev

   # Production mode
   npm run start:prod
   ```

   The API will be available at `http://localhost:3000`

## API Documentation

Once running, view Swagger docs at: `http://localhost:3000/api`

## Available Scripts

| Command              | Description                               |
| -------------------- | ----------------------------------------- |
| `npm run start:dev`  | Start in development mode with hot reload |
| `npm run start:prod` | Start in production mode                  |
| `npm run build`      | Build for production                      |
| `npm run test`       | Run unit tests                            |
| `npx prisma studio`  | Open Prisma database GUI                  |

## Project Structure

```
src/
├── auth/           # Authentication & JWT
├── bookings/       # Booking CRUD & workflow
├── drivers/        # Driver management
├── vehicles/       # Vehicle management
├── pricing/        # 4-tier pricing calculator
├── payments/       # Square payment integration
├── notifications/  # Email notifications
└── common/         # Shared utilities & guards
```

## Default Admin Account

After seeding, use these credentials:

- Email: `admin@abetowncar.com`
- Password: `admin123`

## License

MIT License
