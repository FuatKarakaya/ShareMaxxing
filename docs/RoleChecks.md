# Role-based access control — WBS-2.2

Role enforcement across both backend API routes and frontend pages (FR-04,
NFR-01, UC-02). Each verified user has one role: `USER` (student), `MODERATOR`,
or `ADMIN`.

## Access matrix

| Area | Visitor | `USER` (Student) | `MODERATOR` | `ADMIN` |
| --- | --- | --- | --- | --- |
| Public auth (`/kayit`, `/dogrula`, `/giris`, `/api/auth/*`) | Allowed | Allowed | Allowed | Allowed |
| Student features (`/yolculuklar`, `/askida-bilet`, `/barinma`, `/forum`, `/profil` & matching APIs) | Sign-in / `401` | Allowed | Allowed | Allowed |
| Moderation (`/moderasyon/*`, `/api/moderation/*`) | Sign-in / `401` | Forbidden (`403`) | Allowed | Allowed |
| Admin (`/yonetim/*`, `/api/admin/*`) | Sign-in / `401` | Forbidden (`403`) | Forbidden (`403`) | Allowed |

Unverified accounts receive `403 EMAIL_NOT_VERIFIED` and suspended accounts
receive `403 ACCOUNT_SUSPENDED` on every protected API request. Roles and
account status are read live from PostgreSQL on every request, so a role change
or suspension takes effect immediately even for an already-issued JWT.

## Implementation

- **Backend:**
  - `backend/src/auth/middleware.ts`: `authenticate` validates the JWT and live
    database user/role/status; `requireRole(...allowed)`, `requireModerator`,
    and `requireAdmin` return `403 FORBIDDEN` when the user's role is not
    allowed.
  - `backend/src/moderation/router.ts`: guarded by `authenticate, requireModerator`.
  - `backend/src/admin/router.ts` (mounted at `/api/admin`): guarded by
    `authenticate, requireAdmin` before all sub-routes so non-admins always get
    `403 FORBIDDEN` (including `GET /api/admin/access`). Ready for WBS-26.1 and
    WBS-26.2 endpoints.
- **Frontend:**
  - `frontend/src/features/auth/roles.ts`: `ROLE_LABELS`, `MODERATOR_ROLES`,
    `ADMIN_ROLES`, `hasRole`, `canModerate`, `isAdmin`.
  - `frontend/src/features/auth/RequireRole.tsx`: route guard showing the
    sign-in prompt to visitors and a Turkish `403` forbidden screen (with the
    user's current role and recovery links) to signed-in users whose role is not
    allowed.
  - `frontend/src/features/auth/AccountMenu.tsx`: shows `Moderasyon`
    (`/moderasyon`) for `MODERATOR`/`ADMIN` and `Yönetim` (`/yonetim`) for
    `ADMIN` only.
  - `frontend/src/config/navigation.ts` & `frontend/src/App.tsx`: wraps
    role-restricted standalone routes (`/moderasyon/*`, `/yonetim/*`) in
    `RequireRole`.

## Tests

- Backend: `backend/tests/role-checks.test.ts` (401/403 matrix across all tiers,
  unverified/suspended accounts, live DB role downgrade on existing JWTs).
- Frontend: `frontend/tests/role-checks.test.tsx` (role helpers, visitor sign-in
  prompt, student/moderator/admin access to `/moderasyon` and `/yonetim`,
  role-aware header menu, immediate lock on logout).
