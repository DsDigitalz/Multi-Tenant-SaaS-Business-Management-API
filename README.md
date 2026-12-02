# Nexus – Multi-Tenant SaaS Business Management Platform API

[![CI/CD Pipeline](https://github.com/organization/nexus-api/actions/workflows/ci.yml/badge.svg)](https://github.com/organization/nexus-api/actions/workflows/ci.yml)
[![Node.js Version](https://img.shields.io/badge/Node.js-v20%2B-brightgreen.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-v5.6-blue.svg)](https://www.typescriptlang.org/)
[![Database](https://img.shields.io/badge/PostgreSQL-16-blue.svg)](https://www.postgresql.org/)
[![ORM](https://img.shields.io/badge/Prisma-v5.22-darkblue.svg)](https://www.prisma.io/)
[![Queue](https://img.shields.io/badge/BullMQ-v5.21-red.svg)](https://bullmq.io/)
[![License](https://img.shields.io/badge/License-ISC-green.svg)](LICENSE)

Nexus is a production-grade multi-tenant SaaS business management backend API. It empowers modern enterprises to manage team members, client relationships (CRM), product/service catalogs, order lifecycles, financial transactions, subscription billing tiers with usage quotas, and compliance audit trails with mathematical row-level tenant isolation.

---

## 🏛 Architecture & Tenancy Model

Nexus employs a **Shared Database, Shared Schema** tenancy architecture with strict row-level isolation enforced via **Node.js `AsyncLocalStorage`** and **Prisma Client Extensions**.

```mermaid
flowchart TD
    Req[Incoming HTTP Request] --> TenantMD[Tenant Resolution Middleware]
    TenantMD -->|Extracts X-Tenant-ID / Subdomain / Token| ALS[(AsyncLocalStorage Context)]
    ALS --> AuthMD[Auth & RBAC Middleware]
    AuthMD --> Controllers[Domain Controllers]
    Controllers --> Services[Domain Services]
    Services --> PrismaExt[Extended Prisma Client]
    PrismaExt -->|Injects where: tenantId into reads & data: tenantId into writes| Postgres[(PostgreSQL 16 Database)]
    Services -.->|Non-blocking Async Events| BullMQ[BullMQ Message Broker]
    BullMQ --> Redis[(Redis 7)]
    Redis --> Workers[Background Workers: Email, Audit, Cleanup]
```

### Absolute Fail-Safe Isolation
Every tenant-scoped query automatically has `{ tenantId }` injected into its `where` filter and creation payload. Even if a developer forgets to filter by tenant in their controller or service, cross-tenant data leakage is fundamentally impossible at the ORM layer.

---

## ⚡ Core Feature Matrix

| Module | Capabilities |
|---|---|
| **Core Multi-Tenancy** | Request context via `AsyncLocalStorage`, dynamic header/subdomain resolution, auto-injected Prisma queries. |
| **Authentication & RBAC** | Dual-token authentication (short-lived JWT access tokens + rotating refresh tokens with token family reuse detection), bcrypt hashing, granular permission guards (`<resource>:<action>`). |
| **Members & CRM** | Employee directory with 48h secure invite tokens, customer directory supporting B2C and B2B corporate profiles. |
| **Catalog & Inventory** | Categories, physical products with atomic non-negative stock deduction (`adjustStock`), digital services, integer cents monetary storage. |
| **Orders & Transactions** | Finite order state machine (`DRAFT` $\to$ `PENDING_PAYMENT` $\to$ `PAID` $\to$ `PROCESSING` $\to$ `COMPLETED` / `CANCELLED` / `REFUNDED`), sequential tenant-scoped order numbers (`ORD-YYYY-NNNN`), idempotent payment reference tracking. |
| **Billing & Quota Enforcement** | Multi-tier subscriptions (`FREE`, `STARTER`, `PROFESSIONAL`, `ENTERPRISE`), pre-request quota middleware (`checkQuota`), Stripe Customer Portal and resilient webhook sync. |
| **Async Task Queues** | BullMQ + Redis queues for non-blocking email dispatch, asynchronous audit logging, and automated order timeout cancellation (restocking reserved inventory after 30 min). |
| **Audit Logs & Analytics** | Auto-auditing middleware with sensitive field redaction (passwords, tokens), KPI overview dashboard (gross revenue, order status distribution, customer metrics, inventory stats). |
| **OpenAPI / Swagger** | Interactive API documentation at `/docs` with live request sandbox and complete schema definitions. |
| **DevOps & Containers** | Multi-stage Alpine Dockerfile, Docker Compose orchestration for API, worker, PostgreSQL, Redis, and Mailpit, automated GitHub Actions CI/CD. |

---

## 📁 Repository Structure

```
├── .github/
│   └── workflows/
│       └── ci.yml               # GitHub Actions CI/CD pipeline
├── prisma/
│   ├── schema.prisma            # 12 relational multi-tenant models
│   └── seed.ts                  # Default permissions, subscription plans & demo tenant
├── src/
│   ├── config/                  # Zod environment validation, Redis & Swagger configuration
│   ├── constants/               # System permissions & role permission matrices
│   ├── database/                # Extended Prisma client & AsyncLocalStorage tenant store
│   ├── errors/                  # RFC 7807 problem details error hierarchy
│   ├── middlewares/             # Tenant context, Auth JWT, RBAC, Quota, Audit & Error handling
│   ├── modules/
│   │   ├── analytics/           # Executive KPI overview metrics
│   │   ├── audit/               # Compliance audit trail queries
│   │   ├── auth/                # Register, login, refresh token rotation, logout, me
│   │   ├── billing/             # Subscription plans, quotas, Stripe portal & webhooks
│   │   ├── catalog/             # Categories, products, services & atomic inventory
│   │   ├── customers/           # CRM customer directory
│   │   ├── members/             # Team members & invitation workflows
│   │   └── orders/              # Orders state machine, sequential numbering & transactions
│   ├── queues/
│   │   ├── producers/           # BullMQ event publishers (email, audit)
│   │   └── workers/             # Background job processors (email, audit, order cleanup)
│   ├── services/                # Email templating & Nodemailer delivery
│   ├── utils/                   # Crypto helpers, standard API response envelope, pagination
│   ├── app.ts                   # Express application setup
│   ├── server.ts                # HTTP server bootstrap & graceful shutdown
│   └── worker.ts                # Dedicated background worker process
├── tests/
│   └── integration/             # 7 integration & penetration test suites (88+ tests)
├── Dockerfile                   # Multi-stage production container definition
├── docker-compose.yml           # Local & production service orchestration
└── package.json
```

---

## 🚀 Quickstart

### Option 1: Docker Compose (All-in-One Production Stack)

Run the entire platform (API, Background Worker, PostgreSQL, Redis, Mailpit) with a single command:

```bash
docker compose up --build -d
```

Services exposed:
- **API Server**: `http://localhost:4000`
- **Swagger Docs**: `http://localhost:4000/docs`
- **Mailpit Web UI**: `http://localhost:8025`
- **PostgreSQL**: `localhost:5432`
- **Redis**: `localhost:6379`

To view logs or shut down:
```bash
docker compose logs -f api
docker compose down
```

---

### Option 2: Local Development Setup

#### 1. Prerequisites
- Node.js >= 20.x
- Docker (for supporting Postgres, Redis, and Mailpit services)

#### 2. Start Supporting Infrastructure
```bash
docker compose up -d postgres redis mailpit
```

#### 3. Configure Environment
```bash
cp .env.example .env
```

#### 4. Run Migrations & Database Seeder
```bash
npx prisma generate
npx prisma db push
npm run prisma:seed
```

#### 5. Start the Development Server
```bash
npm run dev
```

In a separate terminal, optionally run background workers:
```bash
npm run start:worker
```

---

## 📋 API Endpoints Summary

All API routes are prefixed with `/api/v1`.

### Authentication & Identification
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Register new organization & owner | No |
| `POST` | `/api/v1/auth/login` | Authenticate & issue token pair | No |
| `POST` | `/api/v1/auth/refresh` | Rotate refresh token with reuse detection | No |
| `POST` | `/api/v1/auth/logout` | Revoke active refresh token family | Yes |
| `GET` | `/api/v1/auth/me` | Fetch active user profile & tenant memberships | Yes |

### Team Members & Invitations
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `GET` | `/api/v1/members` | List tenant members | `members:read` |
| `POST` | `/api/v1/members/invite` | Send employee invitation (48h token) | `members:invite` |
| `POST` | `/api/v1/members/accept-invite` | Accept invitation & join tenant | No |
| `PATCH` | `/api/v1/members/:id` | Update member role or status | `members:update` |
| `DELETE` | `/api/v1/members/:id` | Remove member (OWNER protected) | `members:remove` |

### Customer Relationship Management (CRM)
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/customers` | Create customer (Quota enforced) | `customers:create` |
| `GET` | `/api/v1/customers` | List customers with search & pagination | `customers:read` |
| `GET` | `/api/v1/customers/:id` | Get customer details | `customers:read` |
| `PATCH` | `/api/v1/customers/:id` | Update customer | `customers:update` |
| `DELETE` | `/api/v1/customers/:id` | Remove customer | `customers:delete` |

### Product & Service Catalog
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/catalog/categories` | Create product category | `catalog:create` |
| `GET` | `/api/v1/catalog/categories` | List categories | `catalog:read` |
| `POST` | `/api/v1/catalog/items` | Create item (Quota enforced) | `catalog:create` |
| `GET` | `/api/v1/catalog/items` | List catalog items with filtering | `catalog:read` |
| `GET` | `/api/v1/catalog/items/:id` | Get catalog item | `catalog:read` |
| `PATCH` | `/api/v1/catalog/items/:id` | Update item | `catalog:update` |
| `POST` | `/api/v1/catalog/items/:id/stock` | Atomic non-negative stock adjustment | `catalog:update` |
| `DELETE` | `/api/v1/catalog/items/:id` | Delete catalog item | `catalog:delete` |

### Orders & Financial Ledger
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/orders` | Create order with price snapshotting | `orders:create` |
| `GET` | `/api/v1/orders` | List tenant orders with pagination | `orders:read` |
| `GET` | `/api/v1/orders/:id` | Get order details and line items | `orders:read` |
| `PATCH` | `/api/v1/orders/:id/status` | Advance order state machine | `orders:update` |
| `POST` | `/api/v1/orders/:id/cancel` | Cancel order & restore inventory | `orders:cancel` |
| `POST` | `/api/v1/orders/transactions` | Record payment with idempotent ref | `orders:update` |
| `GET` | `/api/v1/orders/transactions` | List tenant payment transactions | `orders:read` |
| `GET` | `/api/v1/orders/transactions/:id` | Get transaction details | `orders:read` |
| `PATCH` | `/api/v1/orders/transactions/:id/status` | Update transaction status | `orders:update` |

### SaaS Billing & Quotas
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `GET` | `/api/v1/billing/plans` | List available subscription tiers | None |
| `GET` | `/api/v1/billing/subscription` | Get active subscription & usage quotas | `billing:read` |
| `POST` | `/api/v1/billing/upgrade` | Change subscription plan | `billing:manage` |
| `POST` | `/api/v1/billing/portal` | Create Stripe customer portal session | `billing:manage` |
| `POST` | `/api/v1/billing/webhook` | Stripe webhook listener | Signature |

### Audit Logs & Business Analytics
| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `GET` | `/api/v1/audit` | Query immutable tenant audit logs | `audit:read` |
| `GET` | `/api/v1/analytics/overview` | Executive KPI dashboard | `orders:read` |

---

## 🧪 Testing & Verification

The test suite contains **7 comprehensive test suites with 88 integration tests** validating multi-tenant row isolation, authorization barriers, and financial transactions.

```bash
# Run all tests with Jest
npm test

# Run tests with test coverage reporting
npm run test:coverage

# Run TypeScript compilation check
npx tsc --noEmit
```

---

## 🛡 Security Architecture Highlights

1. **Dual-Token Architecture with Token Family Invalidation**: When a revoked refresh token is re-submitted, the entire token family is purged immediately, neutralizing replay attacks.
2. **Auto-Auditing with Credential Redaction**: Every mutating HTTP request (`POST`, `PUT`, `PATCH`, `DELETE`) is recorded in the immutable audit log with passwords, JWTs, and API tokens automatically redacted.
3. **Helmet & Security Headers**: Disables `X-Powered-By`, enforces `Strict-Transport-Security`, and sets protective `Content-Security-Policy`.
4. **Rate Limiting**: Defends against brute force attempts on authentication endpoints and limits traffic across tenant boundaries.
