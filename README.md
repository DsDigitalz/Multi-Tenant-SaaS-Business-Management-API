# Nexus – Multi-Tenant SaaS Business Management Platform

Nexus is a production-grade multi-tenant backend API engineered for modern SaaS applications. It enables businesses to manage personnel, client relationships, catalogs, orders, transactions, and subscriptions with absolute data isolation.

---

## Key Features

- **Multi-Tenant Data Isolation**: Row-level tenant partitioning enforced automatically via Prisma Client Extensions and Node.js `AsyncLocalStorage`.
- **Role-Based Access Control (RBAC)**: Fine-grained permissions matrix with system and custom tenant roles.
- **Security & Authentication**: Short-lived JWT access tokens + rotating refresh tokens with reuse detection, password hashing (`bcrypt`/`argon2`), and rate limiting.
- **Catalog & Inventory Engine**: Atomic stock decrementing and multi-tier pricing.
- **Order State Machine**: ACID transactions for order workflows and financial ledger tracking.
- **Background Task Processing**: BullMQ queues backed by Redis for transactional emails, audit trails, and cleanup jobs.
- **OpenAPI 3.0 Documentation**: Full interactive Swagger documentation.

---

## Tech Stack

- **Runtime**: Node.js 20+ & TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL 16 & Prisma ORM
- **In-Memory Cache & Queue**: Redis 7 & BullMQ
- **Email Service**: Nodemailer / Mailpit
- **Testing**: Jest, Supertest & Testcontainers
- **Containerization**: Docker & Docker Compose

---

## Getting Started

### 1. Prerequisites
- Node.js >= 20.x
- Docker & Docker Compose

### 2. Infrastructure Setup
Start the local PostgreSQL, Redis, and Mailpit services:
```bash
docker compose up -d
```

### 3. Environment Setup
Copy the sample environment file:
```bash
cp .env.example .env
```

### 4. Database Setup & Seeding
```bash
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
```

### 5. Running the API
```bash
npm run dev
```
The server will start at `http://localhost:4000`.
- Health check: `http://localhost:4000/health`
- Mailpit UI: `http://localhost:8025`

### 6. Running Tests
```bash
npm test
```
