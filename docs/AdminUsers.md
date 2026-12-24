# Admin user and role management — WBS-26.1

Admin-only user search and role/account-status management API and UI on
`/yonetim/kullanicilar` (FR-42, SC-08). Moderators and students are blocked with
`403 FORBIDDEN`.

## Endpoints

| Endpoint | Query / Body | Success | Main errors |
| --- | --- | --- | --- |
| `GET /api/admin/users` | Optional `q` (1–100 chars, matches name or email), `role` (`USER`, `MODERATOR`, `ADMIN`), `status` (`ACTIVE`, `SUSPENDED`), `page` (`1..9999`) | `200 { users, total, page, hasMore }` | `400`, `401`, `403` |
| `PATCH /api/admin/users/:id` | `{ role?, status? }` (at least one required) | `200 { user }` | `400`, `401`, `403`, `404`, `409` |

## Safeguards

- **Admin-only:** gated by `authenticate` + `requireAdmin` (`Cache-Control: no-store`).
- **Immediate effect:** `authenticate` reads `role` and `status` live from
  PostgreSQL on every request, so promotions, demotions, suspensions, and
  reactivations take effect without waiting for JWT expiry.
- **No self-lockout:** admins cannot change their own role or suspend themselves
  (`403 CANNOT_MODIFY_OWN_ACCOUNT`).
- **Last active admin:** demoting or suspending the last remaining active admin
  returns `409 LAST_ADMIN_REQUIRED`.
- **Verified accounts only for staff roles:** granting `MODERATOR` or `ADMIN` to
  an unverified account returns `400 UNVERIFIED_USER`.
- **Notification:** role or status updates create a `MODERATION` notification
  for the affected user in the same transaction.
- **Privacy:** `passwordHash` is never returned.

## Frontend

- `frontend/src/features/admin/AdminUsers.tsx`, mounted under the
  **Kullanıcı ve rol yönetimi** tab at `/yonetim/kullanicilar` (inside
  `AdminPage`, guarded by `RequireRole` for `ADMIN` only).

## Tests

- Backend: `backend/tests/admin-users.test.ts` (401/403 access control, search
  & filters, immediate role/status effect, notifications, self-lockout and
  unverified-promotion safeguards).
- Frontend: `frontend/tests/admin-users.test.tsx` (search, role promotion,
  account reactivation, disabled self/unverified controls, moderator 403 guard).
