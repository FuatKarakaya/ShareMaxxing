# Rating & No-Show Screens (`WBS-16.2`)

Implements the frontend screens for **FR-26**, **FR-27**, **FR-28**, **UC-10**, and **UI-09**, connecting to the WBS-15.1 (`/api/ride-history`, `/api/no-shows`, `profile.noShowCount`) and WBS-16.1 (`/api/ratings`) backend APIs.

## Routes & Entry Points

- **`/yolculuklar/gecmis`** (`RideHistoryScreen`): accessible from the **Geçmişim** tab in the *Yol arkadaşlığı* navigation bar (`TripsPage`) and via the **Geçmiş ve değerlendirmeler** shortcut on the signed-in student's profile (`ProfilePage`).
- **`/profil` and `/profil/:id`** (`ProfilePage`): displays the aggregate `noShowCount` badge inside the completed rides card whenever provided by `GET /api/profiles/:id`.

## Key Components (`frontend/src/features/rides/`)

| File | Responsibility |
| --- | --- |
| `rideHistoryTypes.ts` | Request/response TypeScript types matching WBS-15.1 and WBS-16.1 contracts. |
| `RideHistoryScreen.tsx` | Summary tiles (driver/passenger rides, pending ratings, no-shows), role & status filters (`DRIVER`/`PASSENGER`, `ALL`/`COMPLETED`/`PAST_CONFIRMED`), paginated ride list with counterpart profile links, and expandable panels. |
| `RatingPanel.tsx` | Accessible 1–5 star radiogroup, optional review (1000-char limit), submission to `POST /api/ratings`, hidden-until-both-rate status notice, and revealed two-way counterpart rating view (`GET /api/ratings/booking/:bookingId`). |
| `NoShowPanel.tsx` | Confirmation form with record-only explanation, optional details (1000-char limit), submission to `POST /api/no-shows` (never sends `missingParty`), Escape-to-close support, and recorded status display (`GET /api/no-shows/booking/:bookingId`). |

## Tests

`frontend/tests/ride-history-ratings-no-shows.test.tsx` verifies authentication gating, role/status filtering, two-way rating submission and waiting/revealed states, no-show reporting and error recovery, and `noShowCount` + history link rendering on own and public profiles.
