# Refunds (WBS-11.1)

Returns a held payment when a passenger cancels a paid booking or the driver cancels the trip (`FR-20`, `NFR-06`). Code: `backend/src/payments/refunds.ts`.

## Rules

- Only a `HELD` payment can be refunded. A `RELEASED` payment never is (the ledger's `one_terminal_ledger_event` index also forbids it). See [PaymentRelease.md](PaymentRelease.md).
- The payment provider is always called **outside** a database transaction: no row lock is held across the network.
- A refund is recorded only after the provider confirms it: payment `HELD → REFUNDED`, `refunded_at`, `provider_refund_id`, and a `REFUND` ledger row, all in one transaction.
- The refund goes to the payer. For a funded seat (askıda bilet) that is the donor. The donor gets one anonymous `FUNDING` notice ("Askıda bilet desteğiniz kartınıza iade edildi.", no trip or route). The recipient gets no refund message, and no one learns who the donor is (`NFR-07`).
- Cancelling a funded seat also sets its askıda bilet request to `CANCELLED` (WBS-13.1).

## Passenger cancels a booking: `POST /api/bookings/:bookingId/cancel`

1. Lock the trip, check that the booking can be cancelled, and find its `HELD` payment. Nothing is written yet.
2. Call `provider.refund()`.
3. On success, in one transaction: record the refund, cancel the booking, offer the seat to the waitlist, and notify.

If the refund fails, the API answers **`502 REFUND_FAILED`** with a Turkish message, and the booking stays `CONFIRMED` with its payment `HELD`. The passenger can try again. An unpaid `PENDING_PAYMENT` reservation is cancelled at once, without calling the provider.

## Driver cancels a trip: `POST /api/trips/:tripId/cancel`

The trip and all its active bookings are always cancelled. After commit, each `HELD` payment is refunded one at a time. A refund that fails stays `HELD` on its `CANCELLED` booking and is picked up by the retry sweep. The driver's response does not change.

## Late payments

A payment confirmed after its reservation expired is held but does not confirm the seat (WBS-10.1). The callback route refunds it right after the callback commits. If that fails, the sweep retries it.

## Retry sweep

A `HELD` payment on a `CANCELLED` or `EXPIRED` booking means a refund is still owed. No extra column is needed. `retryOwedRefunds()` finds these payments (50 per run) and refunds them.

`startRefundRetries()` runs the sweep when the API starts and then every 60 seconds (`backend/src/server.ts`). The state is in the database, so the retry survives Render's sleep and redeploys. Sweeps never overlap. Each failure is logged with its payment ID and failure code. Tests never start the timer.

## Fake provider

`FakePaymentProvider.refund()` refunds an unknown transaction ID, because the fake forgets everything on restart and seeded payments (`demo-item-*`, `mock-item-*`) were never made through it. Tests use `failRefund(result | null)` to simulate provider errors and `refundCalls` to count calls.

## Known limits

- If the server stops after the provider refunds but before the refund is saved, the booking stays `CONFIRMED` with a `HELD` payment. A later cancel then gets `502`, because the provider has already refunded it. This is rare and is logged.
- A payment the provider can never refund (for example a seeded fake ID on the live site with the iyzico sandbox) is retried and logged every minute.

## Tests

`backend/tests/refunds.test.ts`: booking refund, failed refund (502, nothing changed), unpaid reservation (no provider call), trip refunds, failed trip refunds retried by the sweep, late payment refund, a payment that is not owed, `HELD`-only refunds, funded seats, and a ledger balance check for every payment in the file.
