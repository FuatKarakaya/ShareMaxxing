# Speed and load checks — WBS-28.3

Two checks are run against the live site and their results go into the
Software Test Report (WBS-30.4):

| Check | Requirement | Passes when |
|---|---|---|
| Load test | NFR-04: about 100 students use the site at the same time | The run below ends with `Result: PASSED` |
| Speed check | NFR-03: pages load within 5 seconds on a phone | Each main page shows its main content within 5 s in Lighthouse |

## Load test

`backend/scripts/load-test.ts` starts 100 virtual users. Each one repeats this
five times, with a short pause between the requests: search trips, open a
trip, book a seat, open "my bookings", cancel the booking, open the forum
list, search the forum and open a question.

The test passes when:

- fewer than 1% of the requests fail;
- in every step, 95% of the requests are answered within 5 seconds;
- no trip ever has more booked seats than its capacity;
- no seat is still booked at the end.

Ten users share the four seats of one trip, so some booking attempts get the
answer "trip is full". That is expected and is counted separately.

### Run it on the live site

From `backend/`:

```sh
# 1. Create the load test accounts, trips and forum questions in the live database.
DATABASE_URL='<Neon connection string>' LOADTEST_PASSWORD='<a new throwaway password>' npm run loadtest:seed

# 2. Run the test.
LOADTEST_PASSWORD='<the same password>' LOADTEST_API_URL='https://sharemaxxing-api.onrender.com' npm run loadtest

# 3. Remove the accounts and their data again.
DATABASE_URL='<Neon connection string>' npm run loadtest:clean
```

On PowerShell set each variable first with `$env:NAME = 'value'`.

- The data belongs to accounts whose e-mail starts with `loadtest-`. Cleaning
  removes only these accounts and what they created.
- Always clean after the test. Until then the accounts can log in with the
  password you chose.
- One run logs in 11 times. Login allows 30 attempts in 15 minutes from one
  address, so run the test at most twice in 15 minutes.
- The script waits until the API is awake before it starts to measure.

### Run it locally

Start the API with `npm run dev`, then run the three commands without
`DATABASE_URL` and `LOADTEST_API_URL`. They use `backend/.env` and
`http://localhost:3000`.

A local run on 17.11.2026 sent 3874 requests in 28 seconds with no failed
request; the slowest step answered 95% of its requests within 20 ms. This
only shows that the script works. The result that counts is the one from the
live site.

`backend/tests/load-test.test.ts` runs a small version of the test in CI, so
the script keeps working when the endpoints change.

## Speed check

Lighthouse imitates a mid-range phone on a slow mobile connection. Run it for
these pages of the live website: `/`, `/yolculuklar`, `/barinma`, `/forum`.

Either open <https://pagespeed.web.dev>, enter the page address and look at the
**Mobile** result, or in Chrome open DevTools > **Lighthouse**, choose
**Mobile** and **Performance**, and click **Analyze page load**.

A page passes when **Largest Contentful Paint** is under 5 seconds.

Lighthouse opens each page without logging in, so it measures how fast the
page frame and the sign-in form appear. How fast search results arrive is
measured by the "Search trips" step of the load test.

## Results on the live site

### Speed check — 03.12.2026

PageSpeed Insights (Lighthouse 13.6.0, emulated Moto G Power, slow 4G),
`https://sharemaxxing-web.onrender.com`, not logged in:

| Page | Performance score | First Contentful Paint | Largest Contentful Paint | Passes (LCP < 5 s) |
|---|---|---|---|---|
| `/` | 98 | 1.4 s | 1.4 s | yes |
| `/yolculuklar` | 100 | 0.9 s | 1.4 s | yes |
| `/barinma` | 100 | 0.9 s | 1.4 s | yes |
| `/forum` | 100 | 0.9 s | 1.4 s | yes |

Total Blocking Time was 0 ms and Cumulative Layout Shift 0 on every page.

### Load test

#### Run 1 — 03.12.2026, 00:29: FAILED

100 virtual users, 5 rounds each, 3723 requests in 139.5 s. 223 seats were
booked and cancelled again; 150 booking attempts got "trip is full".

| Step | Requests | Failed | Median (ms) | 95% under (ms) | Slowest (ms) |
|---|---|---|---|---|---|
| Search trips | 500 | 0 | 2548 | 3902 | 5670 |
| Open trip | 500 | 0 | 3213 | 5955 | 6767 |
| Book seat | 500 | 124 | 3459 | 4491 | 5989 |
| My bookings | 500 | 0 | 3889 | 4995 | 5347 |
| Cancel booking | 223 | 3 | 3529 | 4638 | 5343 |
| Forum list | 500 | 0 | 2714 | 3683 | 3856 |
| Forum search | 500 | 0 | 1859 | 2634 | 4369 |
| Open question | 500 | 0 | 2533 | 3227 | 5061 |

Problems reported by the script:

- 124 bookings and 3 cancellations answered `500 INTERNAL_ERROR`.
- One booking got `ALREADY_BOOKED` and one seat was still booked at the end.
  Both come from the failed cancellations: that user still had a booking in
  the next round.
- "Open trip" took longer than 5 s for more than 5% of its requests.

No trip ever had more booked seats than its capacity.

**Cause.** The free Render instance is limited to 0.15 CPU, so under this load
every request waits about 3 s for the CPU. Booking, cancelling and the payment
steps run in Prisma transactions, and Prisma aborts a transaction that cannot
start within 2 s or finish within 5 s (error `P2028`, logged on Render as
`PrismaClientKnownRequestError`). The same run on a laptop passes with every
step under 20 ms, so the code itself is correct.

**Fix.** `src/lib/prisma.ts` now gives transactions 10 s to start and 20 s to
finish, and unexpected errors are logged with their Prisma code. The test is
run again after this change is live.

#### Run 2 — 05.12.2026, after the fix (#110): FAILED on speed only

100 virtual users, 5 rounds each, 3704 requests in 142.1 s. 204 seats were
booked and cancelled again; 296 booking attempts got "trip is full".

| Step | Requests | Failed | Median (ms) | 95% under (ms) | Slowest (ms) |
|---|---|---|---|---|---|
| Search trips | 500 | 0 | 2558 | 3452 | 5338 |
| Open trip | 500 | 0 | 3058 | 6045 | 7835 |
| Book seat | 500 | 0 | 4187 | 5244 | 6014 |
| My bookings | 500 | 0 | 4210 | 5579 | 6294 |
| Cancel booking | 204 | 0 | 3691 | 4941 | 6626 |
| Forum list | 500 | 0 | 3041 | 3977 | 4179 |
| Forum search | 500 | 0 | 1859 | 2756 | 4367 |
| Open question | 500 | 0 | 2340 | 3310 | 4948 |

No request failed, no trip had more booked seats than its capacity, and no
seat was left booked. Three steps were still slower than 5 s for more than 5%
of their requests: "Open trip", "Book seat" and "My bookings". The cause is
the same CPU limit of the free instance (0.15 CPU). A paid instance (0.5 CPU)
should bring these steps under 5 s; that is a team decision.
