# Moderation pages — WBS-25.2

Turkish moderation queue and case resolution UI on `/moderasyon` for moderators
and admins (FR-41, NFR-10, SC-07), wired to the WBS-25.1 backend API
([ModerationBackend.md](ModerationBackend.md)) and gated by `RequireRole`
(WBS-2.2).

## Routes & components

| Route | Component | Backend calls |
| --- | --- | --- |
| `/moderasyon` | `frontend/src/features/moderation/ModerationQueue.tsx` | `GET /api/moderation/cases` |
| `/moderasyon/:id` | `frontend/src/features/moderation/ModerationCaseDetail.tsx` | `GET /api/moderation/cases/:id`, `POST /api/moderation/cases/:id/resolve` |

## Behaviour

- **Queue (`/moderasyon`):** displays live summary tiles (`Açık kayıtlar`,
  `Kullanıcı bildirimleri`, `Yapay zeka uyarıları`, `Yapay zeka erişilemedi`),
  filters by status (`ACTIVE` / `SOLVED` / `ALL`), source (`USER` / `AI` flag /
  `AI` unavailable), and target type (`POST` / `HOUSING` / `TRIP` / `USER`),
  and shows target previews with source/resolution/hidden/suspended badges.
- **Case detail & actions (`/moderasyon/:id`):** shows full target content with
  an internal link to the live item, explains `AI_UNAVAILABLE` cases clearly
  (content stays visible until a human decides, NFR-10), and lets the moderator
  choose:
  - **İçeriği gizle** (`HIDE_CONTENT`, shown only for `POST` / `HOUSING`, with
    optional `warnUser: true` checkbox for SC-07)
  - **Kullanıcıyı uyar** (`WARN_USER`)
  - **Kullanıcıyı askıya al** (`SUSPEND_USER`, with optional `hideContent: true`
    on posts/listings)
  - **Bildirimi reddet** (`DISMISS`)
  - Optional moderator note (`1–1000` chars) and sibling-case closure checkbox
    when `relatedOpenCaseCount > 0`.
- **Access control:** students receive the 403 forbidden screen and never call
  `/api/moderation/*`.

## Tests

`frontend/tests/moderation-pages.test.tsx` tests queue rendering and filtering,
the SC-07 hide-and-warn flow, dismissing an `AI_UNAVAILABLE` case, omitting
`HIDE_CONTENT` for `USER` targets with sibling-case closure, and student 403
blocking.
