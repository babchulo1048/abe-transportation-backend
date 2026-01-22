import { PrismaClient, UserRole, DriverStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seeding...\n');

  // ============================================
  // 1. SEED ADMIN USER (REQUIRED)
  // ============================================
  console.log('1. Creating Admin User...');

  const adminPassword = await bcrypt.hash('Admin123!@#', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@luxurytransport.com' },
    update: {},
    create: {
      email: 'admin@luxurytransport.com',
      name: 'System Admin',
      phone: '+1234567890',
      role: UserRole.ADMIN,
      emailVerified: true,
      accounts: {
        create: {
          accountId: 'admin@luxurytransport.com',
          providerId: 'credential',
          password: adminPassword,
        },
      },
    },
  });
  console.log(`   ✅ Admin created: ${admin.email}`);

  // ============================================
  // 2. SEED SUPERVISOR USER (REQUIRED)
  // ============================================
  console.log('2. Creating Supervisor User...');

  const supervisorPassword = await bcrypt.hash('Super123!@#', 10);

  const supervisor = await prisma.user.upsert({
    where: { email: 'supervisor@luxurytransport.com' },
    update: {},
    create: {
      email: 'supervisor@luxurytransport.com',
      name: 'Fleet Supervisor',
      phone: '+1234567891',
      role: UserRole.SUPERVISOR,
      emailVerified: true,
      accounts: {
        create: {
          accountId: 'supervisor@luxurytransport.com',
          providerId: 'credential',
          password: supervisorPassword,
        },
      },
    },
  });
  console.log(`   ✅ Supervisor created: ${supervisor.email}`);

  // ============================================
  // 3. SEED DRIVER USERS (REQUIRED)
  // ============================================
  console.log('3. Creating Driver Users...');

  const driverPassword = await bcrypt.hash('Driver123!@#', 10);

  const drivers = [
    {
      // TEST DRIVER - Uses test EMAIL for email notifications
      email: 'eyoeldemis1048@gmail.com',
      name: 'Test Driver',
      phone: '+1234567801',
      license: 'DL-TEST-2024',
    },
    {
      email: 'driver2@luxurytransport.com',
      name: 'Jane Driver',
      phone: '+1234567802',
      license: 'DL-002-2024',
    },
    {
      email: 'driver3@luxurytransport.com',
      name: 'Mike Driver',
      phone: '+1234567803',
      license: 'DL-003-2024',
    },
  ];

  for (const d of drivers) {
    const driver = await prisma.user.upsert({
      where: { email: d.email },
      update: {},
      create: {
        email: d.email,
        name: d.name,
        phone: d.phone,
        role: UserRole.DRIVER,
        emailVerified: true,
        accounts: {
          create: {
            accountId: d.email,
            providerId: 'credential',
            password: driverPassword,
          },
        },
        driverProfile: {
          create: {
            licenseNumber: d.license,
            licenseExpiryDate: new Date('2027-12-31'),
            insuranceExpiryDate: new Date('2027-12-31'),
            status: DriverStatus.AVAILABLE,
          },
        },
      },
    });
    console.log(`   ✅ Driver created: ${driver.email}`);
  }

  // ============================================
  // 4. SEED CUSTOMER USERS (REQUIRED)
  // ============================================
  console.log('4. Creating Customer Users...');

  const customerPassword = await bcrypt.hash('Customer123!@#', 10);

  const customers = [
    {
      // TEST CUSTOMER - Uses test PHONE for SMS notifications
      email: 'customer1@example.com',
      name: 'Test Customer',
      phone: '+251934931069',
    },
    { email: 'customer2@example.com', name: 'Bob Smith', phone: '+1234567902' },
    {
      email: 'customer3@example.com',
      name: 'Carol Williams',
      phone: '+1234567903',
    },
  ];

  for (const c of customers) {
    const customer = await prisma.user.upsert({
      where: { email: c.email },
      update: {},
      create: {
        email: c.email,
        name: c.name,
        phone: c.phone,
        role: UserRole.CUSTOMER,
        emailVerified: true,
        accounts: {
          create: {
            accountId: c.email,
            providerId: 'credential',
            password: customerPassword,
          },
        },
      },
    });
    console.log(`   ✅ Customer created: ${customer.email}`);
  }

  // ============================================
  // 5. SEED PRICING SETTINGS (REQUIRED)
  // ============================================
  console.log('5. Creating Pricing Settings...');

  const existingPricing = await prisma.pricingSettings.findFirst();

  if (!existingPricing) {
    const pricing = await prisma.pricingSettings.create({
      data: {
        baseFare: 50.0, // Base fare for airport transfers
        perMileRate: 3.5, // Cost per mile
        hourlyRate: 75.0, // Cost per hour for charter
        minimumHours: 2, // Minimum hours for hourly charter
      },
    });
    console.log(
      `   ✅ Pricing created: Base $${pricing.baseFare}, Per Mile $${pricing.perMileRate}, Hourly $${pricing.hourlyRate}`,
    );
  } else {
    console.log(`   ⏭️  Pricing already exists, skipping...`);
  }

  // ============================================
  // SUMMARY
  // ============================================
  console.log('\n========================================');
  console.log('🎉 Database seeding completed!');
  console.log('========================================\n');

  console.log('📋 LOGIN CREDENTIALS:');
  console.log('────────────────────────────────────────');
  console.log('Admin:');
  console.log('  Email:    admin@luxurytransport.com');
  console.log('  Password: Admin123!@#');
  console.log('');
  console.log('Supervisor:');
  console.log('  Email:    supervisor@luxurytransport.com');
  console.log('  Password: Super123!@#');
  console.log('');
  console.log('Drivers:');
  console.log(
    '  Email:    eyoeldemis1048@gmail.com (TEST - receives SMS/Email)',
  );
  console.log('  Email:    driver2@luxurytransport.com');
  console.log('  Email:    driver3@luxurytransport.com');
  console.log('  Password: Driver123!@#');
  console.log('');
  console.log('Customers:');
  console.log(
    '  Email:    customer1@example.com (TEST - receives SMS on +251934931069)',
  );
  console.log('  Email:    customer2@example.com');
  console.log('  Email:    customer3@example.com');
  console.log('  Password: Customer123!@#');
  console.log('────────────────────────────────────────');
  console.log('');
  console.log('⚠️  IMPORTANT: Add vehicles manually via Dashboard');
  console.log('   (Vehicles have images that need to be uploaded)');
  console.log('────────────────────────────────────────\n');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
