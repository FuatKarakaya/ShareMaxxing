# Moderation backend — WBS-25.1

Moderation queue and resolution API for moderators and admins (FR-41, NFR-10,
SC-07). Builds on user reports ([UserReports.md](UserReports.md), WBS-17.1), AI
content flagging ([AiFlagging.md](AiFlagging.md), WBS-24.1), and in-app
notifications ([NotificationBackend.md](NotificationBackend.md), WBS-22.1).

All endpoints require a verified, active `MODERATOR` or `ADMIN` Bearer token
(`authenticate` + `requireRole('MODERATOR', 'ADMIN')`). Students receive
`403 FORBIDDEN`. Every response sets `Cache-Control: no-store`.

## Endpoints

| Endpoint | Query / Body | Success | Main errors |
| --- | --- | --- | --- |
| `GET /api/moderation/cases` | Optional `status` (`ACTIVE` default, `SOLVED`, `ALL`), `source` (`USER`, `AI`), `aiUnavailable` (`true`, `false`), `targetType` (`USER`, `TRIP`, `HOUSING`, `POST`), `page` (`1..9999`) | `200 { cases, counts, page, hasMore }` | `400` invalid filter, `401`, `403` |
| `GET /api/moderation/cases/:id` | `:id` UUID | `200 { case, relatedOpenCaseCount }` | `400`, `401`, `403`, `404` |
| `POST /api/moderation/cases/:id/resolve` | `action`, optional `note` (1–1000 chars), optional `warnUser` (with `HIDE_CONTENT`), optional `hideContent` (with `SUSPEND_USER`), optional `resolveRelated` | `200 { case, closedRelatedCount }` | `400`, `401`, `403`, `404`, `409` |

## Resolution actions

| `action` | Saved `resolution` | Effect |
| --- | --- | --- |
| `DISMISS` | `DISMISSED` | Closes the case; keeps content visible and user active; sends no warning notification |
| `HIDE_CONTENT` | `CONTENT_HIDDEN` | Sets `hidden_at` on the reported forum post or room listing (invisible to regular students, still visible to author/staff) and sends a `MODERATION` notification to the owner. Pass `warnUser: true` to include a formal warning in the notification (SC-07). Rejected with `400` on `USER` or `TRIP` targets |
| `WARN_USER` | `USER_WARNED` | Keeps user `ACTIVE` and sends a `MODERATION` notification to the target user / content owner / trip driver |
| `SUSPEND_USER` | `USER_SUSPENDED` | Sets `users.status = 'SUSPENDED'` (existing JWTs are rejected immediately on the next request) and sends a `MODERATION` notification. Pass `hideContent: true` to also hide a reported post or room listing |

Pass `resolveRelated: true` to close any other `ACTIVE` cases targeting the same
item with the same resolution and reviewer in the same transaction.

## Rules & safeguards

- **Human control (NFR-10):** AI flags only add `ACTIVE` cases. Content stays
  published until a moderator or admin resolves the case.
- **Role hierarchy:** Moderators cannot warn or suspend themselves, cannot
  sanction admins, and cannot suspend other moderators. Admins can suspend
  moderators or students, but not themselves or other admins.
- **Concurrency:** Resolution locks the case row (`SELECT ... FOR UPDATE`). A
  second attempt returns `409 CASE_ALREADY_RESOLVED`.
- **Privacy:** Queue responses include target previews and user display names,
  roles, and statuses; they never expose `passwordHash`, `email`, or
  `contactDetails`.

## Tests

`backend/tests/moderation.test.ts` exercises the full Express routes against
PostgreSQL: access control (401/403/suspended moderator), queue filtering and
counts, AI-unavailable cases, hiding housing listings and forum posts (and
verifying they disappear from student endpoints), warnings, immediate JWT
rejection after suspension, `resolveRelated`, role hierarchy, and concurrent
resolution races.

```bash
cd backend
npm test
```
