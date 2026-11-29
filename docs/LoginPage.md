# Login page and browser session — WBS-2.3

Turkish login page (`/giris`), header account menu, and persistent browser
session on top of the existing auth backend ([AuthBackend.md](AuthBackend.md),
WBS-2.1). No backend changes are needed.

| Element | Location | Backend calls |
| --- | --- | --- |
| Login page (`/giris`) | `frontend/src/features/auth/LoginPage.tsx` | `POST /api/auth/login` |
| Header login link / account menu | `frontend/src/features/auth/AccountMenu.tsx` | — |
| Persistent session store | `frontend/src/features/content/session.ts` | `POST /api/auth/login`, `GET /api/auth/me` |

## Behaviour

- **Login (`/giris`):** validates that the email ends with `@itu.edu.tr` and a
  password was entered before sending a request, focusing the first invalid
  field. Trims and lowercases the email; passwords are never trimmed.
- **Errors:** surfaces backend errors for invalid credentials (`401`),
  suspended accounts (`403`), and rate limiting (`429`). For unverified accounts
  (`403 EMAIL_NOT_VERIFIED`), the error also links to `/dogrula` with the email
  in route state.
- **Session persistence:** stores `{ token, user, expiresAt }` in
  `localStorage` (`sharemaxxing-session`) so logged-in state survives
  navigation between pages and full page reloads until the 1-hour token expires
  or the user logs out. On reload, `AppLayout` validates the restored session
  once against `GET /api/auth/me` to refresh the user's name/role or clear an
  expired/suspended session. Logout syncs across open tabs via the `storage`
  event.
- **Header & logout:** while logged out, the header shows a **Giriş** link to
  `/giris`. While logged in, it shows the user's avatar/account menu with their
  display name, role badge (`Öğrenci` / `Moderatör` / `Yönetici`), profile
  link, and **Çıkış yap** button. Visiting `/giris` while signed in shows the
  active session card with a logout option.

## Tests

`frontend/tests/login.test.tsx` covers `/giris` routing, validation, password
visibility toggle, invalid/unverified errors, login + cross-page persistence,
safe post-login redirects, header account menu + Escape/logout, reload recovery
with `GET /api/auth/me`, rejection on 401/403, expired token cleanup, and
cross-tab logout sync.

```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```
