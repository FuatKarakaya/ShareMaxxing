# Demo Test Data — WBS-32.2

Deterministic, idempotent seed dataset aligned with [DemoScript.md](DemoScript.md) (`SC-01` – `SC-09`).

## Usage

From `backend/`, after migrations have applied lookup tables (`npm run db:setup` or `npm run db:migrate`):

```sh
npm run db:seed:demo
```

### Environment overrides & safety
- **Default password:** `ShareMaxxingDemo!2026` (override with `DEMO_SEED_PASSWORD`). Passwords are hashed with `hashPassword` (`scrypt`) so every demo account can sign in immediately through `/api/auth/login`.
- **Production protection:** Refuses to run when `NODE_ENV=production` unless `ALLOW_DEMO_SEED_IN_PRODUCTION=true` is explicitly set.
- **Idempotency & collision freedom:** Uses fixed UUID group range `201..211` (disjoint from `seed.ts` groups `1..11` and `seed-mock.ts` groups `101..111`) and `skipDuplicates: true`, preserving append-only `payment_ledger` entries across repeated runs.

## Demo Accounts

| Email | Name | Role | DemoScript Responsibility |
|---|---|---|---|
| `elif.demo@itu.edu.tr` | Elif Yılmaz | `USER` | Passenger (SC-01, SC-02/03, SC-09) |
| `mert.demo@itu.edu.tr` | Mert Kaya | `USER` | Driver (SC-02, SC-03) |
| `zeynep.demo@itu.edu.tr` | Zeynep Demir | `USER` | Askıda bilet requester (SC-04) |
| `can.demo@itu.edu.tr` | Can Öztürk | `USER` | Askıda bilet donor (SC-04) |
| `deniz.demo@itu.edu.tr` | Deniz Arslan | `USER` | Housing & forum student (SC-05, SC-06) |
| `ayse.demo@itu.edu.tr` | Ayşe Çelik | `MODERATOR` | Moderation queue reviewer (SC-07) |
| `burak.demo@itu.edu.tr` | Burak Şahin | `ADMIN` | Admin panel & usage stats (SC-08) |

## Seeded Scenario Coverage

- **Block 1 & 2 (Search, Booking, Waitlist):** Open İstanbul → Ankara trip (`+48h`, 2 free seats) and full İstanbul → Ankara trip (`+54h`, 0 free seats), plus completed Eskişehir → İstanbul ride giving Mert mutual 5★ revealed ratings.
- **Block 3 (Ride Completion & Releases):** Past unconfirmed İstanbul → İzmir trip (`-4h`, `PUBLISHED` with `CONFIRMED` booking + `HELD` payment) ready for ride-end confirmation, alongside a reconciled `COMPLETED` / `RELEASED` ride ledger trail.
- **Block 4 (Askıda Bilet):** Open Bursa trip (`+72h`) with a pre-seeded `OPEN` `SponsorshipRequest` for Zeynep (`180 TL`) and privacy-safe `FUNDING` notification.
- **Block 5 (Housing & Forum):** `Sarıyer` (`HAVE_ROOM` × 2, `NEED_ROOM` × 1) and `Beşiktaş` (`HAVE_ROOM` × 1) listings, plus `"Yemekhane cumartesi günleri açık mı?"` Q&A thread in `CAFETERIA` alongside `COURSE` and `TRANSPORT` questions.
- **Block 6 (Moderation):** Active `USER` report, active `AI` flag (`demo-moderation-v1`), and resolved (`DISMISSED`) moderation case reviewed by Ayşe.

## Verification

From `backend/`:

```sh
npm run build:code
npm test
npm run ledger:check
```
