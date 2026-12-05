# Notification Event Producers — WBS-22.2

All backend business events emit persisted in-app notifications through `backend/src/notifications/events.ts` wrapping `createNotification` (`backend/src/notifications/service.ts`). Whenever an event executes inside a database transaction (`tx`), its notifications commit or roll back atomically with the state change.

## Connected Events

| Event / Trigger | Where wired | Recipient(s) | Kind | Link |
|---|---|---|---|---|
| Booking created (`createBooking`) | `backend/src/bookings/service.ts` | Driver & passenger | `BOOKING` | `/yolculuklar/:tripId` / `/yolculuklar/rezervasyonlarim` |
| Booking cancelled by passenger (`cancelBooking`) | `backend/src/bookings/service.ts` | Passenger (always) & driver (only if not a funded seat) | `CANCELLATION` | `/yolculuklar/rezervasyonlarim` / `/yolculuklar/:tripId` |
| Trip cancelled by driver (`cancelTrip`) | `backend/src/trips/service.ts` | All affected `PENDING_PAYMENT` / `CONFIRMED` passengers | `CANCELLATION` | `/yolculuklar/rezervasyonlarim` |
| Payment held & seat confirmed (`handleCheckoutCallback`) | `backend/src/payments/service.ts` | Passenger (`PAYMENT`) & driver (`BOOKING`) for regular seats | `PAYMENT` / `BOOKING` | `/yolculuklar/rezervasyonlarim` / `/yolculuklar/:tripId` |
| Late payment after expiry/cancellation (`handleCheckoutCallback`) | `backend/src/payments/service.ts` | Passenger; for a funded seat only the donor (`notifyDonationLateExpired`, anonymous) | `PAYMENT` / `FUNDING` | `/yolculuklar/rezervasyonlarim` / `/askida-bilet` |
| Askıda bilet seat funded (`handleCheckoutCallback` + `notifyAskidaBiletFunded`) | `backend/src/payments/service.ts`, `backend/src/notifications/events.ts` | Passenger & optional donor (anonymous, no trip/route/identity metadata) | `FUNDING` | `/yolculuklar/rezervasyonlarim` / `/askida-bilet` |
| Waitlist seat offered (`refreshWaitlist`) | `backend/src/waitlist/service.ts` | Offered waitlist student | `BOOKING` | `/yolculuklar/:tripId` |
| Forum reply (`createAnswer`) | `backend/src/forum/service.ts` | Question author | `FORUM_REPLY` | `/forum/...` |
| Payment released / refunded (`notifyPaymentReleased`, `notifyPaymentRefunded`) | `backend/src/notifications/events.ts` | Driver / passenger | `PAYMENT` | `/yolculuklar/:tripId` / `/yolculuklar/rezervasyonlarim` |
| Donor payment refunded (`notifyRefund` → `notifyDonationRefunded`) | `backend/src/payments/refunds.ts` | Donor only (anonymous; the recipient is not told) | `FUNDING` | `/askida-bilet` |
| Moderation decision (`notifyModerationAction`) | `backend/src/notifications/events.ts` | Content owner / affected user | `MODERATION` | Target screen or `null` |
| 24h ride-end confirmation reminder (`sendDueRideEndReminders`) | `backend/src/notifications/events.ts` + `backend/scripts/send-ride-reminders.ts` | Driver & `CONFIRMED` passengers of `PUBLISHED` trips past `departureAt + 24h` | `RIDE_REMINDER` | `/yolculuklar/benim` / `/yolculuklar/rezervasyonlarim` |

## Privacy & Deduplication

- **Funded seat confidentiality (`databaseplan.md` §5.G):** Cancelled funded bookings skip driver notifications, and `FUNDING` notifications never attach donor, recipient, driver, trip, or route metadata.
- **24h ride-end reminders:** `npm run notifications:reminders` (from `backend/`) calls `sendDueRideEndReminders()` and deduplicates against existing `RIDE_REMINDER` notifications keyed by `(recipientId, tripId/bookingId, role)` so repeated scheduled runs never spam participants.

## Verification

Run from `backend/`:

```sh
npm run build:code
npm test
npm run notifications:reminders
```
