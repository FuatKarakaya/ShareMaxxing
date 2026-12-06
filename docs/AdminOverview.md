# Admin askıda bilet overview & usage statistics — WBS-26.2

Admin-only overview API and dashboard on `/yonetim` showing open and funded
*askıda bilet* requests reconciled against `payment_ledger` /
`payment_reconciliation`, plus platform usage numbers (FR-43, D-09, SC-08).

## Endpoint

| Endpoint | Access | Response |
| --- | --- | --- |
| `GET /api/admin/overview` | `ADMIN` only (`authenticate` + `requireAdmin`, `Cache-Control: no-store`) | `200 { generatedAt, askidaBilet, usage }` |

- `askidaBilet.requests`: counts and `amountMinor` totals for `OPEN` (plus live
  `open_sponsorship_pool` count/amount), `FUNDING`, `FUNDED`, `CANCELLED`, and
  `EXPIRED` requests.
- `askidaBilet.ledger`: sums `receivedMinor`, `heldMinor`, `releasedMinor`, and
  `refundedMinor` directly from `payment_reconciliation` joined to funded
  bookings (`bookings.sponsorship_request_id IS NOT NULL`), plus
  `mismatchCount` and `balanced` checked via `findLedgerMismatches`.
- `askidaBilet.platformLedger`: platform-wide reconciliation totals from
  `payment_reconciliation`.
- `askidaBilet.recentRequests`: up to 25 most recent `OPEN`/`FUNDING`/`FUNDED`
  requests with status, amount, payment status, and ledger totals — **never**
  exposes donor, payer, or recipient identities or emails.
- `usage`: counts for `users`, `trips`, `bookings`, `housing`, `forum`, and
  `moderation`.

## Frontend

- `frontend/src/features/admin/AdminOverview.tsx` (rendered inside `/yonetim`
  via `RolePages.tsx`, guarded by `RequireRole` for `ADMIN` only):
  - Displays the reconciliation badge (`Defterle uyumlu` / `Defter uyuşmazlığı`),
    *askıda bilet* summary tiles, anonymous recent requests table, usage
    statistics grid, refresh button, loading skeletons, and error retry state.

## Tests

- Backend: `backend/tests/admin-overview.test.ts` (401/403/200 access control,
  exact open/funded & `payment_ledger` reconciliation deltas across `OPEN`,
  `HELD`, and `RELEASED` states, anonymity check, and usage deltas).
- Frontend: `frontend/tests/admin-overview.test.tsx` (rendering overview &
  stats, refresh reload, ledger mismatch warning, error retry, moderator block).
