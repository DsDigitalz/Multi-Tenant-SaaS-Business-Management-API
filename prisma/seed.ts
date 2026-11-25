import { PrismaClient, SubscriptionTier, TenantStatus, UserStatus, MemberRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const SYSTEM_PERMISSIONS = [
  // Customer Permissions
  { slug: 'customers:read', resource: 'customers', action: 'read', description: 'View customer directory and details' },
  { slug: 'customers:create', resource: 'customers', action: 'create', description: 'Create new customer records' },
  { slug: 'customers:update', resource: 'customers', action: 'update', description: 'Update existing customer records' },
  { slug: 'customers:delete', resource: 'customers', action: 'delete', description: 'Delete customer records' },

  // Catalog Permissions
  { slug: 'catalog:read', resource: 'catalog', action: 'read', description: 'View products and services catalog' },
  { slug: 'catalog:create', resource: 'catalog', action: 'create', description: 'Create new products or services' },
  { slug: 'catalog:update', resource: 'catalog', action: 'update', description: 'Update product pricing and inventory' },
  { slug: 'catalog:delete', resource: 'catalog', action: 'delete', description: 'Delete catalog items' },

  // Order Permissions
  { slug: 'orders:read', resource: 'orders', action: 'read', description: 'View orders and transaction history' },
  { slug: 'orders:create', resource: 'orders', action: 'create', description: 'Create new customer orders' },
  { slug: 'orders:update', resource: 'orders', action: 'update', description: 'Update order status and fulfillment' },
  { slug: 'orders:cancel', resource: 'orders', action: 'cancel', description: 'Cancel existing orders' },

  // Billing Permissions
  { slug: 'billing:read', resource: 'billing', action: 'read', description: 'View subscription plan and invoices' },
  { slug: 'billing:manage', resource: 'billing', action: 'manage', description: 'Manage payment methods and upgrade plan' },

  // Tenant Member Permissions
  { slug: 'members:read', resource: 'members', action: 'read', description: 'View team members and employees' },
  { slug: 'members:invite', resource: 'members', action: 'invite', description: 'Invite new staff members' },
  { slug: 'members:update', resource: 'members', action: 'update', description: 'Update roles and titles' },
  { slug: 'members:remove', resource: 'members', action: 'remove', description: 'Remove members from organization' },

  // Audit Logs
  { slug: 'audit:read', resource: 'audit', action: 'read', description: 'Inspect compliance audit trails' }
];

const SUBSCRIPTION_PLANS = [
  {
    tier: SubscriptionTier.FREE,
    name: 'Free Trial',
    description: 'Essential business tooling for solo entrepreneurs',
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    maxEmployees: 2,
    maxCustomers: 25,
    maxProducts: 10,
    hasAdvancedReporting: false,
    hasAuditTrails: false
  },
  {
    tier: SubscriptionTier.STARTER,
    name: 'Starter Plan',
    description: 'Ideal for growing small businesses',
    monthlyPriceCents: 4900,
    annualPriceCents: 49000,
    maxEmployees: 10,
    maxCustomers: 500,
    maxProducts: 100,
    hasAdvancedReporting: false,
    hasAuditTrails: true
  },
  {
    tier: SubscriptionTier.PROFESSIONAL,
    name: 'Professional Plan',
    description: 'Complete operational power for scaling companies',
    monthlyPriceCents: 14900,
    annualPriceCents: 149000,
    maxEmployees: 50,
    maxCustomers: 5000,
    maxProducts: 1000,
    hasAdvancedReporting: true,
    hasAuditTrails: true
  },
  {
    tier: SubscriptionTier.ENTERPRISE,
    name: 'Enterprise Plan',
    description: 'Unlimited capacity and dedicated support for large operations',
    monthlyPriceCents: 49900,
    annualPriceCents: 499000,
    maxEmployees: 1000,
    maxCustomers: 100000,
    maxProducts: 50000,
    hasAdvancedReporting: true,
    hasAuditTrails: true
  }
];

async function main() {
  console.log('Seeding Nexus Database...');

  // 1. Seed System Permissions
  console.log('1. Seeding System Permissions...');
  for (const perm of SYSTEM_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { slug: perm.slug },
      update: { description: perm.description },
      create: perm
    });
  }

  // 2. Seed Subscription Plans
  console.log('2. Seeding Subscription Plans...');
  for (const plan of SUBSCRIPTION_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { tier: plan.tier },
      update: plan,
      create: plan
    });
  }

  // 3. Seed Default Demo Tenant
  console.log('3. Seeding Demo Tenant...');
  const demoPlan = await prisma.subscriptionPlan.findUniqueOrThrow({
    where: { tier: SubscriptionTier.PROFESSIONAL }
  });

  const demoTenant = await prisma.tenant.upsert({
    where: { slug: 'demo' },
    update: {},
    create: {
      name: 'Nexus Demo Corporation',
      slug: 'demo',
      status: TenantStatus.ACTIVE,
      currency: 'USD',
      timezone: 'America/New_York'
    }
  });

  // Link Subscription
  await prisma.tenantSubscription.upsert({
    where: { tenantId: demoTenant.id },
    update: {},
    create: {
      tenantId: demoTenant.id,
      planId: demoPlan.id,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }
  });

  // 4. Seed Demo Owner User
  console.log('4. Seeding Demo Users...');
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const ownerUser = await prisma.user.upsert({
    where: { email: 'owner@nexusdemo.com' },
    update: {},
    create: {
      email: 'owner@nexusdemo.com',
      passwordHash,
      firstName: 'Sarah',
      lastName: 'Connor',
      status: UserStatus.ACTIVE,
      emailVerified: true
    }
  });

  // Add Owner Membership
  await prisma.tenantMember.upsert({
    where: {
      tenantId_userId: {
        tenantId: demoTenant.id,
        userId: ownerUser.id
      }
    },
    update: {},
    create: {
      tenantId: demoTenant.id,
      userId: ownerUser.id,
      roleType: MemberRole.OWNER,
      jobTitle: 'Chief Executive Officer',
      department: 'Executive'
    }
  });

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
