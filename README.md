# İTÜ ShareMaxxing

A full-stack web platform where verified İTÜ students (`@itu.edu.tr`) share intercity rides to and from İstanbul, fund seats anonymously through **askıda bilet**, post or browse İstanbul housing listings, and ask questions in the student forum.

## Team

All five members contribute as full-stack developers alongside their project roles (see [Plan_v1.2.md](docs/Plan_v1.2.md) §4.1):

| Member | Role(s) | Main Responsibilities |
|---|---|---|
| Mehmet Fuat Karakaya | Product Owner, Full-Stack Developer | Forum, Housing, Shared Web UI |
| Ege Demir | Configuration Manager, Full-Stack Developer | Ride Posting & Search, Cost Sharing, Notifications |
| Alperen Akbaş | QA Manager, Full-Stack Developer | Payments, Askıda Bilet, CI Pipeline |
| Bünyamin İbrahim Kalaycı | Project Manager (GitHub Projects), Full-Stack Developer | Booking & Waitlist, AI Features, Cloud Deployment |
| Egemen Çevik | UI/UX Coordinator, Full-Stack Developer | Trust & Safety, Admin Panel, Authentication |

## Prerequisites

- **Node.js 22.12+** and **npm** (CI runs on Node 22)
- **Docker & Docker Compose** (recommended for local PostgreSQL 16) or a local **PostgreSQL 14+** instance

Backend (`backend/`) and frontend (`frontend/`) are independent npm packages with separate lockfiles.

## Local Setup

### 1. Start PostgreSQL and configure environment variables

From `backend/`:

- **macOS / Linux:**

```sh
cd backend
npm install
cp .env.example .env
docker compose up -d
```

- **Windows PowerShell:**

```powershell
cd backend
npm.cmd ci
Copy-Item .env.example .env
docker compose up -d
```

> On Windows PowerShell, use `npm.cmd` instead of `npm` if script execution policy blocks `npm.ps1`.

Open `backend/.env` and set at least `DATABASE_URL` and `JWT_SECRET` (minimum 32 characters). With the bundled `backend/docker-compose.yml` container (`postgres:16`), use:

```env
DATABASE_URL="postgresql://sharemaxxing:sharemaxxing@localhost:5432/sharemaxxing?schema=public"
JWT_SECRET="replace-with-a-random-secret-of-at-least-32-characters"
```

### 2. Initialize database schema & seed data

From `backend/`:

```sh
npm run db:setup
```

`db:setup` generates the Prisma client and runs committed migrations (including PostgreSQL `CHECK` constraints, partial unique indexes, views, triggers, and Turkish city/district/forum category lookup data).

> **Important:** Never use `prisma db push`. Migrations maintain raw-SQL constraints, indexes, triggers, and lookup tables.

Optional development data seeds:

```sh
npm run db:seed:mock    # deterministic development dataset (mock01@itu.edu.tr ... mock10@itu.edu.tr)
npm run db:seed:demo    # deterministic demo dataset aligned with docs/DemoScript.md (see docs/DemoData.md)
# Or set SEED_PASSWORD in backend/.env and run:
npm run db:seed         # minimal seed data
```

See [backend/README.md](backend/README.md) for all backend database and maintenance scripts.

### 3. Start backend & frontend dev servers

Terminal 1 (`backend/`):

```sh
cd backend
npm run dev
```

The API listens on `http://localhost:3000` by default (configurable via `PORT`).

Terminal 2 (`frontend/`):

```sh
cd frontend
npm ci
npm run dev
```

Open the Vite URL printed in the terminal (normally `http://localhost:5173`). Vite proxies `/api` and `/health` requests to `http://localhost:3000`.

To test from a phone on the same local network:

```sh
npm run dev -- --host 0.0.0.0
```

Active frontend application routes: `/`, `/yolculuklar`, `/askida-bilet`, `/barinma`, `/forum`, `/profil`, `/giris`, `/kayit`, `/dogrula`, `/moderasyon`, and `/yonetim` (unknown routes render the shared 404 page).

## Environment Variables (`backend/.env`)

Reference values are in [backend/.env.example](backend/.env.example). Prisma, migrations, and secrets stay strictly inside `backend/`; never place secrets in frontend `VITE_*` variables.

| Variable | Required | Default / Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string for the API & CLI scripts |
| `JWT_SECRET` | Yes | Signing secret for auth tokens (minimum 32 characters) |
| `PORT` | No | Backend HTTP port (default `3000`) |
| `FRONTEND_ORIGIN` | Production | Allowed CORS origin in production (leave unset locally) |
| `TRUST_PROXY_HOPS` | Production | Number of trusted reverse-proxy hops (`1` on Render) |
| `SEED_PASSWORD` | For `db:seed` | Password assigned when running `npm run db:seed` |
| `TEST_DATABASE_URL` | No | Test DB override (defaults to `<DATABASE_NAME>_test`; must end in `_test`) |
| `SMTP_URL` | No | SMTP URL or local mail catcher (e.g. Mailpit on port `1025`) |
| `MAIL_FROM` | No | Sender address for verification & notification emails |
| `PAYMENT_PROVIDER` | No | `"fake"` (default locally/CI) or `"iyzico"` |
| `IYZICO_API_KEY` | For iyzico | Sandbox/production iyzico API key (keep out of git) |
| `IYZICO_SECRET_KEY` | For iyzico | Sandbox/production iyzico secret key |
| `IYZICO_BASE_URL` | For iyzico | iyzico endpoint (e.g. `https://sandbox-api.iyzipay.com`) |
| `AI_BASE_URL` | No | OpenAI-compatible AI endpoint; leave unset to disable AI features |
| `AI_API_KEY` | If AI enabled | Provider API key |
| `AI_MODEL` | If AI enabled | Moderation / chat model name |
| `AI_DAILY_LIMIT` | No | Daily AI moderation budget cap (e.g. `200`) |
| `AI_EMBEDDING_MODEL` | No | Embedding model for optional AI forum search (`docs/AiForumSearch.md`) |

## Tests & Verification

From `backend/` (requires running PostgreSQL for integration tests; test suites automatically prepare the `*_test` database):

```sh
npx prisma validate
npm run build:code
npm test
npm run ledger:check
```

From `frontend/`:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview
```

## Development & Workflow Rules

- Work on feature branches created from `main`; open pull requests targeting `main` and link closing issues (`Closes #<id>`).
- Never commit directly to `main`, and include automated tests with every feature or bug fix.
- Coordinate shared `backend/prisma/schema.prisma` changes carefully, always create a Prisma migration, and commit `schema.prisma` + migration SQL together.

## Cloud Deployment

Production runs on Render (API + static frontend) and Neon PostgreSQL, deploying automatically from `main` after `ci-checks` passes. See [CloudSetup.md](docs/CloudSetup.md) for deployment configuration and free-tier constraints, and [frontend/README.md](frontend/README.md) for frontend static hosting & extension notes.

## Documentation Index

- **Project Planning & Specifications:** [Charter_v1.1.md](docs/Charter_v1.1.md) · [Plan_v1.2.md](docs/Plan_v1.2.md) · [RequirementsSpec.md](docs/RequirementsSpec.md) · [RequirementsAnalysis.md](docs/RequirementsAnalysis.md) · [DesignSpec.md](docs/DesignSpec.md) · [databaseplan.md](docs/databaseplan.md) · [DemoScript.md](docs/DemoScript.md) · [DemoData.md](docs/DemoData.md)
- **API Reference & Backend Features:** [ApiDocumentation.md](docs/ApiDocumentation.md) · [AuthBackend.md](docs/AuthBackend.md) · [RoleChecks.md](docs/RoleChecks.md) · [TripBackend.md](docs/TripBackend.md) · [RideCompletion.md](docs/RideCompletion.md) · [BookingBackend.md](docs/BookingBackend.md) · [Waitlist.md](docs/Waitlist.md) · [PaymentRelease.md](docs/PaymentRelease.md) · [Refunds.md](docs/Refunds.md) · [FundingRequests.md](docs/FundingRequests.md) · [RideHistoryAndNoShows.md](docs/RideHistoryAndNoShows.md) · [RatingsBackend.md](docs/RatingsBackend.md) · [HousingBackend.md](docs/HousingBackend.md) · [ForumBackend.md](docs/ForumBackend.md) · [ForumSearch.md](docs/ForumSearch.md) · [UserReports.md](docs/UserReports.md) · [ModerationBackend.md](docs/ModerationBackend.md) · [AdminOverview.md](docs/AdminOverview.md) · [NotificationBackend.md](docs/NotificationBackend.md) · [NotificationEvents.md](docs/NotificationEvents.md)
- **Frontend Modules:** [AuthPages.md](docs/AuthPages.md) · [LoginPage.md](docs/LoginPage.md) · [TripPages.md](docs/TripPages.md) · [BookingPages.md](docs/BookingPages.md) · [RatingAndNoShowScreens.md](docs/RatingAndNoShowScreens.md) · [HousingPages.md](docs/HousingPages.md) · [ForumPages.md](docs/ForumPages.md) · [ModerationPages.md](docs/ModerationPages.md) · [NotificationBell.md](docs/NotificationBell.md)
- **AI & Operations:** [AiProvider.md](docs/AiProvider.md) · [AiFlagging.md](docs/AiFlagging.md) · [AiForumSearch.md](docs/AiForumSearch.md) · [CloudSetup.md](docs/CloudSetup.md) · [SpeedAndLoadChecks.md](docs/SpeedAndLoadChecks.md)
