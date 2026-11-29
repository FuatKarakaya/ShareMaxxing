# Sign-up and verification pages — WBS-1.3

Turkish pages for creating an İTÜ account and activating it with the emailed
code. They use the existing backend contract in [AuthBackend.md](AuthBackend.md)
(WBS-1.1 and WBS-1.2); no backend change is needed.

| Route | Page | Backend calls |
| --- | --- | --- |
| `/kayit` | Sign-up form (display name, İTÜ email, password, password again) | `POST /api/auth/signup` |
| `/dogrula` | Verification form (email, six-digit code) and "new code" button | `POST /api/auth/verification/verify`, `POST /api/auth/verification/resend` |

Both routes are outside the main menu. They are linked from the sign-in prompt
shown on protected sections (forum, trips, housing, profile). The proper login
page and logged-in navigation belong to WBS-2.3.

## Behaviour

- The form checks input before sending, using the backend rules: only
  `@itu.edu.tr` (trimmed, lowercased), password 8–128 characters (never
  trimmed), display name 1–100 characters, and matching password confirmation.
  The confirmation is not sent to the API. Errors are shown under each field and
  the first invalid field receives focus. Backend errors (duplicate email, rate
  limit) are shown as returned.
- After sign-up the user goes to `/dogrula` with the email already filled in.
  If the backend reports `verificationEmailSent: false`, the page says the
  account exists and a new code can be requested.
- A duplicate-email error links to `/dogrula`. It does not claim that a new code
  was sent.
- The code field opens the numeric keyboard on phones (`inputmode="numeric"`),
  supports one-time-code autofill and keeps only the first six digits, so a
  pasted `123 456` works.
- The resend button is disabled for 60 seconds after sign-up or a resend,
  matching the backend cooldown. The backend gives the same reply for every
  address, so the page shows that reply instead of confirming an account exists.
- After a correct code the page confirms activation and links to sign-in.

## Tests

`frontend/tests/auth-pages.test.tsx` covers the validation rules, the request
payloads, navigation from sign-up to verification, duplicate email, a failed
email delivery, wrong and correct codes, digit filtering, the resend cooldown,
rate-limit errors, page titles and the link from the sign-in prompt.

```bash
cd frontend
npm test
```

## Manual check

1. Start the backend with `SMTP_URL`/`MAIL_FROM` pointing to a local mail
   catcher (see [AuthBackend.md](AuthBackend.md)), then `npm run dev` in
   `frontend` and open `http://localhost:5173/kayit`.
2. Sign up with a new `@itu.edu.tr` address, read the code from the mail
   catcher and enter it on `/dogrula`.
3. Sign in from `/profil` with the same address and password.
4. Repeat on a phone-sized viewport (browser device mode, or a phone on the
   same network with `npm run dev -- --host`).
