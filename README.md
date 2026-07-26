# Business Operations SaaS

A production-quality, multi-tenant operations workspace built as an Upwork portfolio project. It gives multi-branch distributors a single operational view of customers, catalog, inventory, order approvals, and audit history.

## The case study

**Problem:** growing operations teams commonly run stock, orders, and approvals in spreadsheets and chat. That creates conflicting records, weak access control, and no reliable branch-level picture.

**Solution:** Business Operations SaaS is a tenant-safe workspace where teams create orders at a branch, reserve and fulfill stock through controlled status transitions, route approvals, and retain a timeline/audit trail.

**Portfolio highlights**

- Multi-tenant application context plus PostgreSQL row-level security
- Roles: `OWNER`, `ADMIN`, `MANAGER`, and `STAFF`
- Branch-aware inventory, filters, and order access
- Catalog management with activity and audit logging
- Product image uploads to tenant-scoped MinIO object keys
- Multi-stage order approvals, realtime notifications, dashboard KPIs, and AI-assisted analytics
- CSV import/export for branch inventory, with reservation-safe absolute stock updates
- CSV export for the current filtered orders view

The public `/` page is the compact marketing case study; `/login` opens the working application.

## Architecture

```text
Browser → Next.js 15 web → NestJS API
                              ├─ PostgreSQL + Prisma + RLS
                              ├─ Redis / Socket.io
                              └─ MinIO (S3-compatible product images)
```

```text
apps/web        Next.js App Router UI
apps/api        NestJS REST API + Prisma
packages/types  shared Zod contracts
packages/ui     shared UI primitives
packages/config shared TypeScript / Tailwind configuration
```

## Stack

- Frontend: Next.js 15, React 19, TypeScript, Tailwind, shadcn-style primitives, TanStack Query, Zustand, React Hook Form, Zod
- Backend: NestJS, Prisma, PostgreSQL, JWT refresh cookies, Argon2, Swagger
- Infrastructure: Docker Compose, Redis, MinIO, Nginx, GitHub Actions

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

## Demo accounts

```
password: Demo1234!
org slug: abc-distribution

demo@example.com    OWNER
admin@example.com   ADMIN
manager@example.com MANAGER
staff@example.com   STAFF
```

Seeded volumes: 5 branches, 500 customers, 100 products, 1,000 orders.

### Demo walkthrough

1. Open `/` to review the portfolio case study, then choose **Open demo workspace**.
2. Use a **Demo persona** button on `/login` to fill a seeded account, then sign in and inspect the branch-aware dashboard.
3. Open **Branches** to manage locations (manager/staff access is intentionally restricted by RBAC).
4. Create a product and upload a JPEG, PNG, or WebP image (maximum 5 MB), then view branch inventory.
5. Create an order, submit it, and use a manager role to approve it; the status timeline shows each transition.
6. Filter **Orders** by branch and use **Export CSV**.

## Product images with MinIO

`docker compose up -d ... minio minio-init` starts MinIO and creates the `business-ops` bucket. Product images are sent as multipart uploads to `POST /api/v1/uploads/product-image`; the API validates type/size, prefixes keys with the current organization ID, and writes the object to `public/<tenant-id>/products/...`.

The development public URL is derived from `S3_ENDPOINT`. For a reverse proxy or hosted object storage, set `S3_PUBLIC_URL` to the externally reachable bucket URL.

## CI

`.github/workflows/ci.yml` runs on pushes and pull requests. It installs with pnpm, builds shared types, typechecks the API and web app, and runs focused deterministic Jest coverage for money arithmetic, catalog snapshots, workflow matching, and order transition rules.

## Deploying

No cloud deployment is included because it would require credentials. The project is deployment-ready with Docker Compose:

1. Provision PostgreSQL, Redis, and S3-compatible object storage (MinIO works unchanged).
2. Set production `DATABASE_URL`, JWT secrets, `CORS_ORIGIN`, `COOKIE_SECURE=true`, and the `S3_*` variables.
3. Run `pnpm --filter @repo/api prisma:migrate:deploy`, build packages/apps, and run API plus web behind a TLS reverse proxy.
4. Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` to the deployed API URL.

For Railway/Fly, deploy the API as a Node service and attach managed Postgres/Redis; deploy `apps/web` to Vercel or another Node host. Use an S3/MinIO endpoint accessible from the API and `S3_PUBLIC_URL` accessible from browsers.

## Demo video

`pnpm demo:video` records a captioned end-to-end walkthrough (marketing page → staff order →
manager approval → catalog image upload → inventory CSV round-trip → printable invoice) and
writes `tools/demo-video/output/demo-tutorial.mp4` (~90 seconds, 1280×720, English captions,
no audio).

Requirements: the dev stack running (infrastructure, API, web) with a seeded database. The
script warms up the Next.js dev server first, drives the app with Playwright using the seeded
demo personas, and converts the recording to mp4 with the bundled ffmpeg. Rerun it any time
the product changes to refresh the video — output files are never committed.

## Screenshots

Add local captures for your proposal after running the demo:

- `docs/screenshots/landing.png` — public case-study page
- `docs/screenshots/dashboard.png` — branch-aware dashboard
- `docs/screenshots/order-workflow.png` — order status timeline
- `docs/screenshots/catalog-upload.png` — product image upload

## License

Private portfolio project.
