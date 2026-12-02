# ShareMaxxing Backend

## Prerequisites

- Node.js 22.12+ and npm
- Docker & Docker Compose (or local PostgreSQL 14+)

## Local Quick Start

### macOS / Linux

```sh
npm install
cp .env.example .env
docker compose up -d
npm run db:setup
```

### Windows PowerShell

```powershell
npm.cmd ci
Copy-Item .env.example .env
docker compose up -d
npm.cmd run db:setup
```

Set `DATABASE_URL` and `JWT_SECRET` (at least 32 characters) in `backend/.env`. When using the bundled `docker-compose.yml` database:

```env
DATABASE_URL="postgresql://sharemaxxing:sharemaxxing@localhost:5432/sharemaxxing?schema=public"
JWT_SECRET="replace-with-a-random-secret-of-at-least-32-characters"
```

`db:setup` generates the Prisma client and runs committed migrations (including raw-SQL constraints, indexes, triggers, views, and lookup data). Do not use `prisma db push`.

## Useful Commands

```sh
npm run dev            # start Express + TypeScript watch server
npm run build:code     # generate Prisma client and compile TypeScript
npm run db:setup       # generate Prisma client and apply committed migrations
npm run db:migrate     # create or apply migrations during schema development
npm run db:reset       # wipe local DB, re-apply migrations, and run base seed
npm run db:test:setup  # prepare the *_test database with committed migrations
npm run db:test:reset  # reset the *_test database
npm run db:seed              # add the minimal seed dataset (requires SEED_PASSWORD)
npm run db:seed:mock         # add deterministic mock dataset (mock01..mock10@itu.edu.tr)
npm run db:seed:demo         # add deterministic demo dataset aligned with docs/DemoScript.md
npm run ledger:check         # check payment balances against append-only ledger
npm run forum:index          # backfill forum embeddings for optional AI search
npm run rides:auto-complete  # auto-complete overdue rides 48h past departure
npm run notifications:reminders # send idempotent 24h post-departure ride-end reminders
npm test                     # compile and run Jest integration & unit test suites
```

## Mock Seed

`prisma/seed-mock.ts` populates deterministic development rows (including `mock01@itu.edu.tr` through `mock10@itu.edu.tr`). After migrations have run, populate or re-run it safely with:

```sh
npm run db:seed:mock
```

It skips existing UUIDs and refuses to run when `NODE_ENV=production`.
