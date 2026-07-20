# Business Operations SaaS Platform

Multi-tenant Business Operations Platform for companies with multiple branches.

Manage customers, products, inventory, orders, approvals, notifications, and analytics — built as a production-quality portfolio project.

## Problem statement

Growing distributors and multi-branch businesses juggle spreadsheets, chat threads, and disconnected tools for inventory, order approvals, and branch visibility. There is no single system of record that enforces roles, isolates tenant data, and provides realtime operational feedback.

## Solution

A multi-tenant SaaS workspace where each organization gets:

- Isolated data (shared schema + application tenant context + PostgreSQL RLS)
- Role-based access (`OWNER`, `ADMIN`, `MANAGER`, `STAFF`)
- Branch-aware inventory and order workflows
- Dashboard KPIs and realtime notifications

## Architecture

```
Browser → Nginx → Next.js (web) + NestJS (api)
                       │
                       ├── PostgreSQL (Prisma + RLS)
                       ├── Redis (cache / Socket.io adapter)
                       └── MinIO (S3-compatible storage)
```

Monorepo layout:

```
apps/web      Next.js 15 App Router
apps/api      NestJS REST API + Prisma
packages/types   Shared Zod contracts
packages/ui      Shared UI primitives
packages/config  Shared TS / Tailwind configs
```

## Tech stack

| Layer | Stack |
|-------|-------|
| Frontend | Next.js 15, React 19, TypeScript, Tailwind, shadcn/ui, TanStack Query, Zustand, RHF, Zod |
| Backend | NestJS, Prisma, PostgreSQL, JWT + refresh cookies, argon2, Swagger |
| Infra | Docker Compose, Redis, MinIO, Nginx, GitHub Actions (Phase 5) |

## Features (roadmap)

- [x] **Phase 1** — Monorepo, full DB schema, JWT auth, register organization, login/logout/refresh, Swagger, dark/light UI
- [x] **Phase 2** — Tenant transactions, fail-closed RLS, RBAC, Branch CRUD
- [x] **Phase 3** — Customers, products, inventory, orders + approval workflow + seed data
- [x] **Phase 4** — Dashboard charts, Socket.io notifications, multi-stage approvals, audit log, AI assistant
- [ ] **Phase 5** — File uploads, GitHub Actions CI

## Getting started

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker Desktop

### 1. Install dependencies

```bash
pnpm install
```

### 2. Environment

```bash
cp .env.example .env
```

### 3. Start infrastructure

```bash
docker compose up -d postgres redis minio minio-init
```

> **Note:** Postgres is published on host port **5434** (mapped to container 5432) to avoid clashing with a local Postgres install on 5432.
### 4. Migrate database

```bash
pnpm --filter @repo/api prisma:generate
pnpm --filter @repo/api exec prisma migrate dev --name init
# Apply RLS policies
pnpm --filter @repo/api exec prisma migrate deploy
```

### 5. Seed demo data

```bash
pnpm --filter @repo/api prisma:seed
```

### 6. Run apps

```bash
pnpm --filter @repo/types build
pnpm --filter @repo/api dev
pnpm --filter @repo/web dev
```

- Web: http://localhost:3001
- API: http://localhost:4000/api/v1
- Swagger: http://localhost:4000/api/docs
- MinIO console: http://localhost:9001

## Demo account

```
email:    demo@example.com
password: Demo1234!
org slug: abc-distribution
```

Seeded volumes: 5 branches, 500 customers, 100 products, 1,000 orders.

## Screenshots

_Add screenshots of login, dashboard, CRM, and order flows here as phases land._

## License

Private portfolio project.
