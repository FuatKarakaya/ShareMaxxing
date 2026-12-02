# Release to the driver (WBS-10.2)

When a ride has ended for a booking, its held payment is released to the driver and the ledger records `RELEASE` (`FR-19`, `NFR-06`). Code: `backend/src/payments/release.ts`.

## Rules

- **No provider call.** Payments use iyzico's normal Checkout Form, not the marketplace, so there is no approval call. `HELD` and `RELEASED` are application states kept in the ledger (`payments/provider.ts`).
- The release happens **in the same transaction** that sets the booking `COMPLETED`: payment `HELD → RELEASED`, `released_at`, and a `RELEASE` ledger row. It happens once or not at all.
- **Exactly once.** The payment row is locked (lock order: trip, then payment) and must still be `HELD`. Ending a ride again finds nothing to release. The database backs this up with `UNIQUE (payment_id, event_type)`.
- Only `HELD` payments are released. A booking with no payment, or a payment on a `CANCELLED` or `EXPIRED` booking (a refund is owed, see [Refunds.md](Refunds.md)), is never released.
- **A released payment is never refunded.** Refunds only touch `HELD` payments, a `COMPLETED` booking cannot be cancelled, and the `one_terminal_ledger_event` index refuses a `REFUND` row after a `RELEASE`.

## When it happens

A booking becomes `COMPLETED` when both the driver and the passenger have marked the ride as ended ([RideCompletion.md](RideCompletion.md)):

| Path | Released |
|---|---|
| `POST /api/trips/:tripId/complete` (driver) | Every booking whose passenger had already confirmed |
| `POST /api/bookings/:bookingId/complete` (passenger) | That booking, if the driver had already confirmed |
| `npm run rides:auto-complete` (48 hours after departure) | Every booking it completes |

**Catch-up.** After the 48-hour job, the same script runs `releaseCompletedPayments()`. It releases any `HELD` payment whose booking is already `COMPLETED`, for example a booking completed before this code existed. It works from status alone, 50 payments per run, each in its own transaction. A failure is logged with the payment ID and the script exits non-zero.

## Notification

The driver gets one `PAYMENT` notification per released payment: "… yolculuğuna ait ödeme hesabınıza aktarıldı." (`notifyPaymentReleased`). It names no passenger and no donor, so a funded seat (askıda bilet) stays anonymous (`NFR-07`). The passenger and the donor get no release notification.

## Known limits

- A passenger cancel calls the provider refund outside the transaction. If that refund finished only after the ride had ended and been released, the refund would not be recorded (only a `HELD` payment is refunded). This is very unlikely: cancelling needs a future departure and ending the ride needs a past one.

## Tests

`backend/tests/payment-release.test.ts`:
- release when the driver confirms last, and when the passenger confirms last;
- ending a ride again changes nothing (one `RELEASE` row, one notification);
- only ended bookings are released;
- the 48-hour job releases;
- a released payment cannot be refunded (refund, sweep, `markRefunded`, booking cancel, and a direct `REFUND` ledger insert);
- the catch-up;
- a ledger balance check for every payment in the file.
