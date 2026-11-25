# Nexus – Multi-Tenant SaaS Business Management Platform
## Complete Technical Architecture & Backend Implementation Plan

---

### Executive Summary & Problem Formulation
Modern enterprises and SMBs require software platforms to orchestrate their day-to-day operations: managing personnel, maintaining client relationships, cataloging products/services, tracking orders, billing subscriptions, and maintaining auditable transaction trails. 

In a multi-tenant Software-as-a-Service (SaaS) ecosystem, the primary challenge is **data isolation**:
> **Core Guarantee**: Under zero circumstances can Tenant $A$ access, mutate, or infer data belonging to Tenant $B$. All queries, transactions, caches, and background tasks must be strictly scoped to the active tenant while providing high throughput, maintainability, and clean code architecture.

This document serves as the master implementation blueprint for the **Nexus** backend platform built with **Node.js, Express.js, TypeScript, PostgreSQL, Prisma ORM, Redis, BullMQ, Docker, and Jest**.

---

## 1. System Architecture & Multi-Tenancy Strategy

### 1.1 Tenancy Architecture Comparison & Decision Matrix

| Model | Description | Pros | Cons | Decision |
|---|---|---|---|---|
| **Database-per-Tenant** | Each tenant gets an isolated PostgreSQL database. | Maximum physical isolation; trivial backup/restore per tenant. | High operational cost; pool exhaustion; complex schema migrations across 1,000s of DBs. | Overkill for mid-market SaaS; rejected. |
| **Schema-per-Tenant** | Shared database, isolated PostgreSQL schemas (`tenant_1`, `tenant_2`). | Logical separation; easy drop of tenant schema. | Prisma migration complexity; connection pool overhead; limit on schemas (~tens of thousands). | High maintenance overhead; rejected. |
| **Row-Level Shared Schema (Selected)** | Single database and schema; every tenant-scoped table contains `tenantId`. Enforced via Prisma extensions and application context. | Cost-effective; instant tenant provisioning; unified schema migrations; optimal connection pool efficiency. | Requires rigorous, automated fail-safe isolation at the ORM/middleware layer to avoid developer bugs. | **SELECTED ARCHITECTURE** |

### 1.2 Defense-in-Depth Isolation Model
Nexus enforces tenant isolation at three distinct layers:
1. **Network & Ingress Layer**:
   - Tenant resolution via Subdomain (`tenant-slug.nexusapi.com`), Request Header (`X-Tenant-ID`), or Cryptographically Verified JWT Claim (`tenantId`).
   - Tenant Verification Middleware checks that the tenant exists, is in `ACTIVE` status, and that the authenticated user possesses an active membership in this tenant.
2. **Context Layer (AsyncLocalStorage)**:
   - Node.js `AsyncLocalStorage` stores the current execution context (`tenantId`, `userId`, `roles`, `requestId`) across asynchronous callbacks without needing to pass `tenantId` manually through service layers.
3. **Data Access Layer (Prisma Client Extension & PostgreSQL RLS)**:
   - Prisma Client Extension (`$extends`) intercepts all database queries (`findMany`, `findFirst`, `create`, `update`, `delete`, `count`, etc.).
   - It automatically injects `where: { tenantId }` on reads/updates/deletions and `data: { tenantId }` on insertions.
   - Any query attempting to access a tenant-scoped table without a valid tenant context throws a fatal `TenantContextMissingException`.
   - **Optional PostgreSQL Row-Level Security (RLS)** is applied as a second line of defense: `SET LOCAL app.current_tenant_id = '...'` before raw SQL or sensitive operations.

```mermaid
flowchart TD
    Client([Client Request]) --> Ingress[Reverse Proxy / Ingress / Cloudflare]
    Ingress --> RateLimiter[Redis Rate Limiter Middleware]
    RateLimiter --> AuthMiddleware[JWT Auth & Token Verification]
    AuthMiddleware --> TenantResolver[Tenant Resolution & Membership Validator]
    TenantResolver --> ALS[Initialize AsyncLocalStorage Context]
    ALS --> RBAC[Role-Based Access Control Middleware]
    RBAC --> Controller[API Controller]
    Controller --> Validator[Zod DTO Validation]
    Validator --> Service[Domain Business Logic Service]
    Service --> PrismaExtended[Prisma Client Extension - Auto Scoping]
    PrismaExtended --> DB[(PostgreSQL Database)]
    Service -.-> Queue[BullMQ Job Producer]
    Queue -.-> Redis[(Redis Broker)]
```

---

## 2. Production Project Directory Structure

Nexus utilizes a clean, domain-driven modular structure that separates HTTP transport, domain logic, data persistence, and background jobs.

```
nexus-api/
├── .github/
│   └── workflows/
│       ├── ci.yml                 # Lint, Typecheck, Unit & Integration Tests
│       └── cd.yml                 # Docker Build, Push, and Deploy
├── docker/
│   ├── Dockerfile
│   ├── Dockerfile.dev
│   └── docker-compose.yml         # App, PostgreSQL, Redis, Mailpit
├── prisma/
│   ├── migrations/
│   ├── schema.prisma              # Complete multi-tenant Prisma schema
│   └── seed.ts                    # Idempotent database seeder
├── src/
│   ├── @types/                    # Global ambient types & Express augmentations
│   │   └── express.d.ts
│   ├── config/                    # Validated environment configurations
│   │   ├── env.config.ts          # Zod-validated process.env
│   │   ├── logger.config.ts       # Pino / Winston structured logger
│   │   └── redis.config.ts        # Redis connection pools
│   ├── constants/                 # Domain constants, Enums, Error Codes
│   │   ├── error-codes.ts
│   │   ├── permissions.ts
│   │   └── roles.ts
│   ├── database/                  # Prisma client initialization & extensions
│   │   ├── prisma.service.ts      # Extended Prisma client with tenant scoping
│   │   └── tenant-context.ts      # AsyncLocalStorage context manager
│   ├── errors/                    # Standardized RFC 7807 Error hierarchy
│   │   ├── app-error.ts
│   │   ├── bad-request.error.ts
│   │   ├── forbidden.error.ts
│   │   ├── not-found.error.ts
│   │   ├── tenant-violation.error.ts
│   │   └── unauthorized.error.ts
│   ├── middlewares/               # Express middlewares
│   │   ├── async-handler.ts
│   │   ├── audit.middleware.ts
│   │   ├── auth.middleware.ts
│   │   ├── error-handler.ts
│   │   ├── rate-limiter.ts
│   │   ├── rbac.middleware.ts
│   │   ├── tenant.middleware.ts
│   │   └── validate.middleware.ts
│   ├── modules/                   # Domain Modules (Clean Architecture)
│   │   ├── auth/
│   │   │   ├── auth.controller.ts
│   │   │   ├── auth.routes.ts
│   │   │   ├── auth.service.ts
│   │   │   └── auth.validator.ts
│   │   ├── tenants/
│   │   │   ├── tenant.controller.ts
│   │   │   ├── tenant.routes.ts
│   │   │   ├── tenant.service.ts
│   │   │   └── tenant.validator.ts
│   │   ├── users/
│   │   ├── employees/
│   │   ├── customers/
│   │   ├── catalog/               # Products & Services
│   │   ├── orders/                # Orders & Transactions
│   │   ├── billing/               # Subscriptions & Stripe Webhooks
│   │   ├── audit/                 # Audit Trail Viewer
│   │   └── analytics/             # Tenant Dashboard Aggregations
│   ├── queues/                    # BullMQ Queues and Workers
│   │   ├── queue.registry.ts
│   │   ├── workers/
│   │   │   ├── email.worker.ts
│   │   │   ├── audit.worker.ts
│   │   │   ├── invoice.worker.ts
│   │   │   └── subscription.worker.ts
│   │   └── producers/
│   │       ├── email.producer.ts
│   │       └── audit.producer.ts
│   ├── services/                  # Shared infrastructure services
│   │   ├── email/                 # Nodemailer / Resend integration
│   │   ├── payment/               # Stripe SDK wrapper
│   │   └── token/                 # JWT & Refresh token engine
│   ├── utils/                     # Pure utility helpers
│   │   ├── api-response.ts
│   │   ├── crypto.ts
│   │   └── pagination.ts
│   ├── app.ts                     # Express App composition
│   └── server.ts                  # Server entrypoint & graceful shutdown
├── tests/
│   ├── fixtures/                  # Reusable test seeds & factories
│   ├── helpers/                   # Test client, auth token helpers
│   ├── integration/
│   │   ├── auth.test.ts
│   │   ├── multi-tenancy.test.ts  # Critical isolation test suite
│   │   ├── orders.test.ts
│   │   └── rbac.test.ts
│   └── unit/
│       ├── services/
│       └── utils/
├── .env.example
├── jest.config.ts
├── package.json
├── tsconfig.json
└── README.md
```

---

## 3. Comprehensive Database Schema (`prisma/schema.prisma`)

Below is the complete database model with explicit indexes, foreign keys, cascades, enums, and row-level tenancy anchors.

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// ----------------------------------------------------
// ENUMS
// ----------------------------------------------------
enum TenantStatus {
  TRIAL
  ACTIVE
  PAST_DUE
  SUSPENDED
  CANCELLED
}

enum UserStatus {
  PENDING_VERIFICATION
  ACTIVE
  SUSPENDED
  DEACTIVATED
}

enum MemberRole {
  OWNER
  ADMIN
  MANAGER
  STAFF
  CUSTOM
}

enum CustomerType {
  INDIVIDUAL
  ENTERPRISE
}

enum ItemType {
  PHYSICAL_PRODUCT
  DIGITAL_SERVICE
  SUBSCRIPTION_SERVICE
}

enum OrderStatus {
  DRAFT
  PENDING_PAYMENT
  PAID
  PROCESSING
  COMPLETED
  CANCELLED
  REFUNDED
}

enum PaymentStatus {
  PENDING
  SUCCEEDED
  FAILED
  REFUNDED
}

enum PaymentMethod {
  STRIPE_CREDIT_CARD
  BANK_TRANSFER
  CASH
  MANUAL_ENTRY
}

enum SubscriptionTier {
  FREE
  STARTER
  PROFESSIONAL
  ENTERPRISE
}

enum AuditAction {
  CREATE
  UPDATE
  DELETE
  LOGIN
  LOGOUT
  PERMISSION_OVERRIDE
  EXPORT
}

// ----------------------------------------------------
// 1. TENANT & SUBSCRIPTION MODEL
// ----------------------------------------------------
model Tenant {
  id              String        @id @default(uuid()) @db.Uuid
  name            String        @db.VarChar(100)
  slug            String        @unique @db.VarChar(50)
  domain          String?       @unique @db.VarChar(100)
  status          TenantStatus  @default(TRIAL)
  logoUrl         String?
  currency        String        @default("USD") @db.VarChar(3)
  timezone        String        @default("UTC") @db.VarChar(50)
  trialEndsAt     DateTime?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  // SaaS Billing Link
  subscription    TenantSubscription?
  
  // Scoped Data
  members         TenantMember[]
  roles           Role[]
  customers       Customer[]
  categories      Category[]
  items           CatalogItem[]
  orders          Order[]
  transactions    Transaction[]
  auditLogs       AuditLog[]
  invitations     TenantInvitation[]

  @@index([status])
  @@index([slug])
}

model SubscriptionPlan {
  id              String            @id @default(uuid()) @db.Uuid
  tier            SubscriptionTier  @unique
  name            String            @db.VarChar(50)
  description     String?
  monthlyPriceCents Int
  annualPriceCents  Int
  maxEmployees    Int               @default(5)
  maxCustomers    Int               @default(100)
  maxProducts     Int               @default(50)
  hasAdvancedReporting Boolean       @default(false)
  hasAuditTrails  Boolean           @default(false)
  stripePriceIdMonthly String?
  stripePriceIdAnnual  String?
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  subscriptions   TenantSubscription[]
}

model TenantSubscription {
  id                  String            @id @default(uuid()) @db.Uuid
  tenantId            String            @unique @db.Uuid
  tenant              Tenant            @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  planId              String            @db.Uuid
  plan                SubscriptionPlan  @relation(fields: [planId], references: [id])
  stripeCustomerId    String?           @unique
  stripeSubscriptionId String?          @unique
  currentPeriodStart  DateTime
  currentPeriodEnd    DateTime
  cancelAtPeriodEnd   Boolean           @default(false)
  createdAt           DateTime          @default(now())
  updatedAt           DateTime          @updatedAt

  @@index([tenantId])
}

// ----------------------------------------------------
// 2. USER, AUTH & REFRESH TOKENS
// ----------------------------------------------------
model User {
  id              String        @id @default(uuid()) @db.Uuid
  email           String        @unique @db.VarChar(255)
  passwordHash    String
  firstName       String        @db.VarChar(50)
  lastName        String        @db.VarChar(50)
  phoneNumber     String?       @db.VarChar(25)
  avatarUrl       String?
  status          UserStatus    @default(PENDING_VERIFICATION)
  emailVerified   Boolean       @default(false)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  memberships     TenantMember[]
  refreshTokens   RefreshToken[]
  auditLogs       AuditLog[]

  @@index([email])
}

model RefreshToken {
  id              String        @id @default(uuid()) @db.Uuid
  tokenHash       String        @unique
  familyId        String        @db.Uuid // For Refresh Token Rotation & Reuse Detection
  userId          String        @db.Uuid
  user            User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  isRevoked       Boolean       @default(false)
  ipAddress       String?       @db.VarChar(45)
  userAgent       String?       @db.Text
  expiresAt       DateTime
  createdAt       DateTime      @default(now())

  @@index([userId])
  @@index([familyId])
}

// ----------------------------------------------------
// 3. MEMBERSHIP & RBAC
// ----------------------------------------------------
model TenantMember {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  userId          String        @db.Uuid
  user            User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  roleType        MemberRole    @default(STAFF)
  customRoleId    String?       @db.Uuid
  customRole      Role?         @relation(fields: [customRoleId], references: [id], onDelete: SetNull)
  jobTitle        String?       @db.VarChar(100)
  department      String?       @db.VarChar(100)
  joinedAt        DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  ordersCreated   Order[]       @relation("OrderCreatedBy")

  @@unique([tenantId, userId]) // A user has exactly one membership per tenant
  @@index([tenantId])
  @@index([userId])
}

model Role {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  name            String        @db.VarChar(50)
  description     String?
  isSystem        Boolean       @default(false)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  permissions     RolePermission[]
  members         TenantMember[]

  @@unique([tenantId, name])
  @@index([tenantId])
}

model Permission {
  id              String        @id @default(uuid()) @db.Uuid
  slug            String        @unique @db.VarChar(100) // e.g. "customers:read", "orders:create"
  resource        String        @db.VarChar(50)
  action          String        @db.VarChar(50)
  description     String?

  rolePermissions RolePermission[]

  @@index([slug])
}

model RolePermission {
  roleId          String        @db.Uuid
  role            Role          @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permissionId    String        @db.Uuid
  permission      Permission    @relation(fields: [permissionId], references: [id], onDelete: Cascade)

  @@id([roleId, permissionId])
}

model TenantInvitation {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  email           String        @db.VarChar(255)
  roleType        MemberRole    @default(STAFF)
  token           String        @unique
  expiresAt       DateTime
  acceptedAt      DateTime?
  createdAt       DateTime      @default(now())

  @@index([tenantId])
  @@index([token])
}

// ----------------------------------------------------
// 4. CUSTOMER MANAGEMENT (CRM)
// ----------------------------------------------------
model Customer {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  type            CustomerType  @default(INDIVIDUAL)
  name            String        @db.VarChar(100)
  email           String        @db.VarChar(255)
  phone           String?       @db.VarChar(25)
  companyName     String?       @db.VarChar(100)
  taxId           String?       @db.VarChar(50)
  addressLine1    String?
  addressLine2    String?
  city            String?       @db.VarChar(50)
  state           String?       @db.VarChar(50)
  postalCode      String?       @db.VarChar(20)
  country         String?       @db.VarChar(2)
  notes           String?       @db.Text
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  orders          Order[]

  @@unique([tenantId, email])
  @@index([tenantId])
  @@index([tenantId, name])
}

// ----------------------------------------------------
// 5. PRODUCTS & SERVICES CATALOG
// ----------------------------------------------------
model Category {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  name            String        @db.VarChar(100)
  slug            String        @db.VarChar(100)
  description     String?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  items           CatalogItem[]

  @@unique([tenantId, slug])
  @@index([tenantId])
}

model CatalogItem {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  categoryId      String?       @db.Uuid
  category        Category?     @relation(fields: [categoryId], references: [id], onDelete: SetNull)
  type            ItemType      @default(PHYSICAL_PRODUCT)
  name            String        @db.VarChar(150)
  sku             String        @db.VarChar(50)
  description     String?       @db.Text
  unitPriceCents  Int           // Stored in smallest currency unit (cents)
  costPriceCents  Int?
  stockQuantity   Int           @default(0) // Inventory counter
  isActive        Boolean       @default(true)
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  orderItems      OrderItem[]

  @@unique([tenantId, sku])
  @@index([tenantId])
  @@index([tenantId, isActive])
}

// ----------------------------------------------------
// 6. ORDERS & TRANSACTIONS
// ----------------------------------------------------
model Order {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  orderNumber     String        @db.VarChar(50) // Human-friendly e.g. ORD-2026-0001
  customerId      String        @db.Uuid
  customer        Customer      @relation(fields: [customerId], references: [id])
  createdById     String?       @db.Uuid
  createdBy       TenantMember? @relation("OrderCreatedBy", fields: [createdById], references: [id], onDelete: SetNull)
  status          OrderStatus   @default(DRAFT)
  subtotalCents   Int
  taxCents        Int           @default(0)
  discountCents   Int           @default(0)
  totalCents      Int
  notes           String?       @db.Text
  dueDate         DateTime?
  completedAt     DateTime?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  items           OrderItem[]
  transactions    Transaction[]

  @@unique([tenantId, orderNumber])
  @@index([tenantId])
  @@index([tenantId, status])
  @@index([tenantId, customerId])
}

model OrderItem {
  id              String        @id @default(uuid()) @db.Uuid
  orderId         String        @db.Uuid
  order           Order         @relation(fields: [orderId], references: [id], onDelete: Cascade)
  itemId          String?       @db.Uuid
  item            CatalogItem?  @relation(fields: [itemId], references: [id], onDelete: SetNull)
  itemName        String        @db.VarChar(150) // Snapshot in case catalog item changes
  unitPriceCents  Int
  quantity        Int
  subtotalCents   Int
  createdAt       DateTime      @default(now())

  @@index([orderId])
}

model Transaction {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  orderId         String        @db.Uuid
  order           Order         @relation(fields: [orderId], references: [id], onDelete: Restrict)
  referenceCode   String        @unique @db.VarChar(100)
  status          PaymentStatus @default(PENDING)
  method          PaymentMethod @default(STRIPE_CREDIT_CARD)
  amountCents     Int
  currency        String        @default("USD") @db.VarChar(3)
  externalTxId    String?       @db.VarChar(100) // Stripe charge / payment intent id
  gatewayResponse Json?         @db.JsonB
  paidAt          DateTime?
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@index([tenantId])
  @@index([orderId])
  @@index([tenantId, status])
}

// ----------------------------------------------------
// 7. AUDIT LOGS & ACTIVITY TRACKING
// ----------------------------------------------------
model AuditLog {
  id              String        @id @default(uuid()) @db.Uuid
  tenantId        String        @db.Uuid
  tenant          Tenant        @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  userId          String?       @db.Uuid
  user            User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  action          AuditAction
  entityName      String        @db.VarChar(50) // e.g. "Customer", "Order", "CatalogItem"
  entityId        String        @db.VarChar(100)
  oldValues       Json?         @db.JsonB
  newValues       Json?         @db.JsonB
  ipAddress       String?       @db.VarChar(45)
  userAgent       String?       @db.Text
  createdAt       DateTime      @default(now())

  @@index([tenantId])
  @@index([tenantId, entityName])
  @@index([tenantId, createdAt])
}
```

---

## 4. Core Modules & Implementation Specifications

### 4.1 Module 1: The Multi-Tenancy Engine & Fail-Safe Isolation
To guarantee absolute tenant boundary integrity without human error in everyday controller/service coding, we leverage **Node.js `AsyncLocalStorage`** and **Prisma Client Extensions**.

#### Context Manager (`src/database/tenant-context.ts`)
```typescript
import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContextPayload {
  tenantId: string;
  userId: string;
  role: string;
  permissions: string[];
}

export const tenantContext = new AsyncLocalStorage<TenantContextPayload>();

export function getTenantContext(): TenantContextPayload {
  const ctx = tenantContext.getStore();
  if (!ctx || !ctx.tenantId) {
    throw new Error('FATAL: Tenant context missing from current execution stack');
  }
  return ctx;
}
```

#### Extended Prisma Client with Auto Tenant Scoping (`src/database/prisma.service.ts`)
```typescript
import { PrismaClient } from '@prisma/client';
import { tenantContext } from './tenant-context';

const basePrisma = new PrismaClient();

const TENANT_SCOPED_MODELS = [
  'Customer',
  'CatalogItem',
  'Category',
  'Order',
  'OrderItem',
  'Transaction',
  'AuditLog',
  'Role',
  'TenantMember',
  'TenantInvitation'
];

export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!model || !TENANT_SCOPED_MODELS.includes(model)) {
          return query(args);
        }

        const ctx = tenantContext.getStore();
        if (!ctx?.tenantId) {
          throw new Error(`TenantIsolationViolation: Blocked ${operation} on ${model} without tenant context.`);
        }

        const tenantId = ctx.tenantId;

        // Auto-inject tenantId into query where clauses
        if (['findFirst', 'findMany', 'count', 'update', 'updateMany', 'delete', 'deleteMany'].includes(operation)) {
          args.where = { ...args.where, tenantId };
        }

        // Auto-inject tenantId into create mutations
        if (['create'].includes(operation)) {
          args.data = { ...args.data, tenantId };
        }

        if (['createMany'].includes(operation)) {
          if (Array.isArray(args.data)) {
            args.data = args.data.map((item: any) => ({ ...item, tenantId }));
          }
        }

        return query(args);
      }
    }
  }
});
```

---

### 4.2 Module 2: Authentication & Token Security Architecture
Authentication must be immune to token leakage, replay attacks, and brute force attempts.

1. **Dual-Token System**:
   - **Access Token**: Short-lived JWT (15 minutes). Signed with asymmetric `RS256` or secure `HS256` with 256-bit entropy. Payload: `{ sub: userId, email: user.email }`.
   - **Refresh Token**: Long-lived opaque cryptographically random string (7 days). Stored hashed (SHA-256) in the PostgreSQL `RefreshToken` table.
2. **Refresh Token Rotation (RTR) & Reuse Detection**:
   - Every refresh operation issues a brand new Refresh Token and revokes the used token.
   - All tokens in a session belong to a `familyId`. If a revoked token is presented (indicating a replay or stolen token), **the entire token family is immediately purged**, forcing re-authentication across all devices.
3. **Password Hashing**:
   - `argon2id` (or `bcrypt` with work factor 12) with unique salting to protect against GPU rainbow table attacks.
4. **Brute Force Defense**:
   - Redis-backed rate limiter on `/api/v1/auth/login`: max 5 attempts per 15 minutes per IP + email tuple.

---

### 4.3 Module 3: Granular Role-Based Access Control (RBAC)
Instead of hardcoding boolean role checks throughout controllers, Nexus uses permission-based authorization with resource-action strings (`<resource>:<action>`).

#### Permissions Matrix
| Resource | Available Permissions | Default System Role Mappings |
|---|---|---|
| **Customers** | `customers:create`, `customers:read`, `customers:update`, `customers:delete` | **OWNER / ADMIN**: All<br>**MANAGER**: Read, Create, Update<br>**STAFF**: Read, Create |
| **Catalog** | `catalog:create`, `catalog:read`, `catalog:update`, `catalog:delete` | **OWNER / ADMIN**: All<br>**MANAGER**: All<br>**STAFF**: Read |
| **Orders** | `orders:create`, `orders:read`, `orders:update`, `orders:cancel` | **OWNER / ADMIN**: All<br>**MANAGER**: All<br>**STAFF**: Create, Read |
| **Billing** | `billing:read`, `billing:manage` | **OWNER / ADMIN**: All<br>**MANAGER / STAFF**: None |
| **Members** | `members:invite`, `members:read`, `members:update`, `members:remove` | **OWNER**: All<br>**ADMIN**: All (except owner removal)<br>**MANAGER / STAFF**: None |
| **Audit Logs** | `audit:read` | **OWNER / ADMIN**: Read<br>**MANAGER / STAFF**: None |

#### RBAC Middleware Implementation (`src/middlewares/rbac.middleware.ts`)
```typescript
import { Request, Response, NextFunction } from 'express';
import { getTenantContext } from '../database/tenant-context';
import { ForbiddenError } from '../errors/forbidden.error';

export function requirePermissions(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ctx = getTenantContext();

    if (ctx.role === 'OWNER') {
      return next(); // Tenant Owner possesses unconditional super-privileges within tenant
    }

    const hasAllPermissions = requiredPermissions.every((perm) =>
      ctx.permissions.includes(perm)
    );

    if (!hasAllPermissions) {
      throw new ForbiddenError(`Insufficient permissions. Required: [${requiredPermissions.join(', ')}]`);
    }

    next();
  };
}
```

---

### 4.4 Module 4: Organization & Employee / Customer CRM
- **Organization Provisioning**: On registration, a User, Tenant, and OWNER `TenantMember` are created in an atomic transaction.
- **Tenant Invitations**:
  - Secure time-limited tokens (48-hour expiration).
  - Background worker dispatches transactional invitation emails with a one-time signup/accept link.
- **Customer Directory**:
  - Customer records indexed by `[tenantId, email]` and `[tenantId, name]`.
  - Supports both individual B2C contacts and enterprise B2B accounts (with tax IDs and corporate billing addresses).

---

### 4.5 Module 5: Catalog, Inventory & Service Management
- **Universal Item Model**: Supports both physical goods (`PHYSICAL_PRODUCT`) requiring stock balance management and digital services (`DIGITAL_SERVICE`) requiring no inventory decrement.
- **Atomic Inventory Updates**:
  - Prevent race conditions (e.g., negative stock) using conditional SQL execution:
  ```typescript
  await prisma.catalogItem.update({
    where: { id: itemId, stockQuantity: { gte: quantityRequested } },
    data: { stockQuantity: { decrement: quantityRequested } }
  });
  ```
- **Monetary Representation**: All currency values are stored as **integers representing the lowest currency unit (cents/pence)** to eliminate floating-point arithmetic errors.

---

### 4.6 Module 6: Orders & Financial Transactions
- **Order State Machine**:
  ```mermaid
  stateDiagram-v2
      [*] --> DRAFT
      DRAFT --> PENDING_PAYMENT: Submit Order
      PENDING_PAYMENT --> PAID: Payment Gateway Success
      PENDING_PAYMENT --> CANCELLED: Payment Timeout / Void
      PAID --> PROCESSING: Fulfillment Starts
      PROCESSING --> COMPLETED: Fulfillment Complete
      PAID --> REFUNDED: Admin Refund Issued
      COMPLETED --> REFUNDED: Returned & Refunded
  ```
- **Sequential Order Numbers**:
  - Human-friendly order identifiers scoped per tenant (e.g., `ORD-2026-0001`) generated using PostgreSQL sequences or atomic counter tables.
- **ACID Transaction Guarantees**:
  - Order creation, item snapshotting, inventory verification, and audit event staging are wrapped in a single `prisma.$transaction`.

---

### 4.7 Module 7: Subscription Billing & Quota Enforcement
- **Stripe Integration**:
  - Customer Portal Sessions for self-serve billing and card management.
  - Webhook listener handling `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_failed`.
- **Tier Quota Enforcement Middleware**:
  - Guards create endpoints against plan limit breaches:
  ```typescript
  export function checkQuota(resource: 'employees' | 'customers' | 'products') {
    return async (req: Request, res: Response, next: NextFunction) => {
      const { tenantId } = getTenantContext();
      const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        include: { subscription: { include: { plan: true } } }
      });

      const plan = tenant?.subscription?.plan;
      if (!plan) throw new ForbiddenError('No active subscription found');

      const count = await getResourceCount(tenantId, resource);
      const limit = plan[`max${capitalize(resource)}`];

      if (count >= limit) {
        throw new ForbiddenError(`Plan limit reached for ${resource} (${count}/${limit}). Please upgrade.`);
      }

      next();
    };
  }
  ```

---

### 4.8 Module 8: Background Tasks & Queue Architecture (BullMQ + Redis)
Long-running, I/O-intensive, and non-blocking tasks are offloaded to BullMQ workers:

```mermaid
flowchart LR
    API[API Request] --> Producer[BullMQ Producer]
    Producer --> Redis[(Redis Queue)]
    Redis --> Worker1[Email Worker]
    Redis --> Worker2[Audit Flusher Worker]
    Redis --> Worker3[Order Timeout Worker]
    Redis --> Worker4[Stripe Webhook Worker]
    Worker1 --> SMTP[SMTP / Resend API]
    Worker2 --> DB[(PostgreSQL)]
```

1. **Email Queue (`emailQueue`)**:
   - Welcome emails, tenant invites, invoice PDFs, password reset links.
   - Exponential backoff retry strategy: 3 attempts with initial delay of 5 seconds.
2. **Audit Queue (`auditQueue`)**:
   - High-throughput non-blocking writes for audit events so API response latency remains sub-50ms.
3. **Scheduled Cleanup (`cronQueue`)**:
   - Purge expired refresh tokens daily.
   - Cancel unpaid orders pending for over 30 minutes and restore inventory.

---

### 4.9 Module 9: Transactional Email & Notifications Engine
- **Provider Abstraction**: Unified `MailerService` interface allowing zero-downtime swaps between Nodemailer (local testing with Mailpit), Resend, SendGrid, and AWS SES.
- **Templating**: Pre-compiled, responsive HTML templates (using Handlebars or React-Email) with fallback plain-text rendering.

---

### 4.10 Module 10: Immutable Audit Trails & Compliance Logging
- Every mutating HTTP action (`POST`, `PUT`, `PATCH`, `DELETE`) generates an `AuditLog` entry.
- Stores:
  - `tenantId`
  - `userId` (actor)
  - `action` (`CREATE`, `UPDATE`, `DELETE`, etc.)
  - `entityName` and `entityId`
  - `oldValues` vs `newValues` JSON delta (excluding sensitive fields like passwords, API keys, or credit card tokens)
  - Client IP and User-Agent
- Audit records are immutable; no `UPDATE` or `DELETE` endpoints exist for audit logs.

---

## 5. Advanced Backend Architecture & Quality Standards

### 5.1 REST API Design & Standards
- **Versioned Routes**: All endpoints prefixed with `/api/v1/`.
- **Standardized Response Envelope**:
  ```json
  {
    "success": true,
    "data": { ... },
    "meta": {
      "page": 1,
      "limit": 20,
      "totalItems": 150,
      "totalPages": 8
    }
  }
  ```
- **Error Format (RFC 7807 Problem Details)**:
  ```json
  {
    "success": false,
    "error": {
      "code": "RESOURCE_NOT_FOUND",
      "message": "Customer with ID c8a9f4d1-923c not found",
      "details": [],
      "timestamp": "2026-11-25T12:00:00.000Z",
      "path": "/api/v1/customers/c8a9f4d1-923c"
    }
  }
  ```

### 5.2 OpenAPI / Swagger Documentation
- Auto-generated or code-first OpenAPI 3.0 specification available at `/docs`.
- Full request/response schemas, security definitions (Bearer JWT), query parameter specifications, and interactive testing sandbox.

### 5.3 Data Validation & Error Handling Pipeline
- Strict request validation via **Zod schemas**.
- Global Express error middleware intercepts all unhandled rejections, converts known domain errors to structured HTTP responses, and hides stack traces in production environments.

### 5.4 Security Hardening
- **Helmet**: Disables `X-Powered-By`, sets `Content-Security-Policy`, enforces `Strict-Transport-Security`.
- **CORS**: Whitelisted origins with tenant subdomains supported dynamically.
- **Rate Limiting**:
  - Public endpoints: 100 requests per 15 minutes per IP.
  - Auth endpoints: 5 attempts per 15 minutes per IP.
  - Authenticated API: 1,000 requests per 15 minutes per tenant ID.

---

## 6. Testing Strategy & Quality Assurance

```mermaid
pie title Test Suite Distribution
    "Unit Tests (Services & Utilities)" : 45
    "Integration Tests (APIs & Database)" : 40
    "Multi-Tenant Isolation Penetration Tests" : 15
```

### 6.1 Multi-Tenant Boundary Penetration Suite (`multi-tenancy.test.ts`)
The most crucial test in the repository. It explicitly asserts:
1. Tenant $A$ creates a customer, product, and order.
2. Tenant $B$ requests `GET /api/v1/customers` $\rightarrow$ Result contains **0** items.
3. Tenant $B$ attempts `GET /api/v1/customers/:idTenantA` $\rightarrow$ Returns `404 Not Found`.
4. Tenant $B$ attempts `PUT /api/v1/customers/:idTenantA` $\rightarrow$ Returns `404 Not Found` or `403 Forbidden`.
5. Background worker processing Tenant $A$ queue items never leaks data into Tenant $B$ notifications.

### 6.2 Test Environment Setup
- **Jest** with `ts-jest`.
- **Testcontainers for Node.js** to spin up clean, ephemeral PostgreSQL and Redis instances during CI test runs, ensuring 100% reproducible test isolation without mock divergence.

---

## 7. DevOps, Containerization & CI/CD Pipeline

### 7.1 Multi-Stage Production Dockerfile (`docker/Dockerfile`)
```dockerfile
# Stage 1: Build & Dependencies
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json tsconfig.json ./
COPY prisma ./prisma/
RUN npm ci
COPY src ./src
RUN npx prisma generate
RUN npm run build
RUN npm prune --production

# Stage 2: Minimal Production Runner
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S nexus && adduser -S nexus -G nexus
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

USER nexus
EXPOSE 4000
CMD ["node", "dist/server.js"]
```

### 7.2 Docker Compose (`docker/docker-compose.yml`)
Orchestrates:
- `nexus-api`: The Express backend application.
- `postgres`: PostgreSQL 16 with health checks.
- `redis`: Redis 7 Alpine for rate limiting and BullMQ.
- `mailpit`: Local SMTP mock server and web UI for verifying email delivery.

### 7.3 GitHub Actions CI/CD Pipeline (`.github/workflows/ci.yml`)
1. **Lint & Code Style**: Runs ESLint and Prettier check.
2. **Type Checking**: Runs `tsc --noEmit`.
3. **Database Validation**: Validates Prisma schema formatting and runs test migrations.
4. **Automated Test Matrix**: Executes unit tests and multi-tenant integration test suites with service containers for PostgreSQL and Redis.
5. **Docker Build & Vulnerability Scan**: Builds production container and runs Trivy vulnerability scan.

---

## 8. Phased Step-by-Step Implementation Roadmap

```mermaid
gantt
    title Nexus Platform Implementation Timeline
    dateFormat  YYYY-MM-DD
    section Phase 1: Foundation
    Core Infra & Prisma Setup          :2026-11-26, 3d
    Multi-Tenancy Engine & ALS         :after a1, 3d
    section Phase 2: Auth & RBAC
    Auth & Refresh Token Rotation      :after a2, 4d
    RBAC Permissions Matrix            :after a3, 3d
    section Phase 3: CRM & Catalog
    Customer Management (CRM)          :after a4, 3d
    Products, Services & Inventory     :after a5, 4d
    section Phase 4: Orders & Billing
    Orders & Transaction Engine        :after a6, 5d
    Stripe Subscriptions & Quotas      :after a7, 4d
    section Phase 5: Queues & Quality
    BullMQ Queues & Notifications      :after a8, 4d
    Audit Logs & Compliance            :after a9, 3d
    OpenAPI Specs & Security Audit     :after a10, 3d
    Docker, CI/CD & Final Verification :after a11, 4d
```

### Step-by-Step Milestones

#### Phase 1: Project Skeleton, Infrastructure & Multi-Tenancy Isolation
- [ ] Initialize TypeScript, ESLint, Prettier, and path aliases (`tsconfig.json`).
- [ ] Setup `docker-compose.yml` for local PostgreSQL, Redis, and Mailpit.
- [ ] Define environment validation using Zod in `src/config/env.config.ts`.
- [ ] Implement `AsyncLocalStorage` tenant context manager (`src/database/tenant-context.ts`).
- [ ] Implement extended Prisma client with automated query interceptors (`src/database/prisma.service.ts`).
- [ ] Build tenant extraction middleware (`subdomain`, `X-Tenant-ID`, and JWT).

#### Phase 2: Authentication & Role-Based Access Control (RBAC)
- [ ] Implement user registration and tenant creation transactional flow.
- [ ] Implement secure login with password hashing (`argon2` or `bcrypt`).
- [ ] Implement JWT generation and Refresh Token Rotation (RTR) with reuse detection.
- [ ] Implement dynamic RBAC middleware (`requirePermissions`) and seed default system permissions.

#### Phase 3: Tenant Member & Customer CRM Management
- [ ] Build employee invitation and acceptance workflow with token verification.
- [ ] Implement customer management CRUD with tenant isolation.
- [ ] Add pagination, fuzzy search, and column sorting utility.

#### Phase 4: Product Catalog & Order Transaction Engine
- [ ] Create category and catalog item management with SKU uniqueness per tenant.
- [ ] Implement stock decrement logic with race condition protection.
- [ ] Build order creation workflow with subtotal, tax, and discount calculation.
- [ ] Implement idempotent transaction record keeping and state machine transitions.

#### Phase 5: SaaS Subscriptions & Quota Enforcement
- [ ] Model subscription tiers (`FREE`, `STARTER`, `PROFESSIONAL`, `ENTERPRISE`).
- [ ] Integrate Stripe SDK for checkout sessions and customer portal.
- [ ] Implement Stripe webhook handler verifying signatures.
- [ ] Build `checkQuota` middleware restricting employee, customer, and catalog limits.

#### Phase 6: Async Background Processing & Notifications
- [ ] Configure BullMQ queues (`email`, `audit`, `order-timeout`) connected to Redis.
- [ ] Build `emailWorker` with Nodemailer / Mailpit for HTML transactional emails.
- [ ] Build `auditWorker` for non-blocking asynchronous audit logging.
- [ ] Implement scheduled cron worker for stale order cancellation and token purging.

#### Phase 7: Audit Logging, Analytics & OpenAPI Documentation
- [ ] Implement audit interceptor middleware capturing request deltas.
- [ ] Build tenant analytics endpoint (revenue, active customers, order volume).
- [ ] Configure Swagger UI / OpenAPI 3.0 documentation with interactive test sandbox.
- [ ] Implement RFC 7807 standard error response handler.

#### Phase 8: Testing, Containerization & CI/CD
- [ ] Write multi-tenant boundary penetration test suite with Jest and Supertest.
- [ ] Write integration test suites for Auth, RBAC, Orders, and Billing.
- [ ] Create multi-stage production `Dockerfile`.
- [ ] Implement GitHub Actions CI/CD pipeline with automated testing and linting.

---

## 9. Conclusion & Portfolio Demonstration Value
When completed, **Nexus** serves as an industry-standard blueprint demonstrating mastery of:
- **Architectural Rigor**: Clean separation of concerns with Domain-Driven Design principles.
- **Bulletproof Multi-Tenancy**: Automated row-level isolation via Prisma extensions that prevents cross-tenant data leaks.
- **Enterprise Security**: Dual-token rotation with reuse detection, granular RBAC, and rate limiting.
- **Resilience & Scalability**: Asynchronous background job queues with BullMQ and Redis connection pooling.
- **Production Readiness**: Docker orchestration, database migrations, comprehensive test coverage, and automated CI/CD pipelines.
