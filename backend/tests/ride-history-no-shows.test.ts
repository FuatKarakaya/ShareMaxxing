import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const url = process.env.TEST_DATABASE_URL;
if (!url || url !== process.env.DATABASE_URL || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `ride-history-${randomUUID()}`;
const api = request(app);

let driverId: string;
let passengerId: string;
let fundedPassengerId: string;
let outsiderId: string;
let unverifiedId: string;

let driverToken: string;
let passengerToken: string;
let fundedToken: string;
let outsiderToken: string;
let unverifiedToken: string;

const HOUR = 60 * 60 * 1000;

beforeAll(async () => {
  process.env.JWT_SECRET = 'ride-history-test-secret-at-least-32-chars';

  const makeUser = (name: string, verified = true) =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Test ${name}`,
        emailVerifiedAt: verified ? new Date() : null,
        passwordHash: 'unused',
      },
    });

  const [driver, passenger, funded, outsider, unverified] = await Promise.all([
    makeUser('driver'),
    makeUser('passenger'),
    makeUser('funded'),
    makeUser('outsider'),
    makeUser('unverified', false),
  ]);

  driverId = driver.id;
  passengerId = passenger.id;
  fundedPassengerId = funded.id;
  outsiderId = outsider.id;
  unverifiedId = unverified.id;

  driverToken = issueAccessToken(driverId);
  passengerToken = issueAccessToken(passengerId);
  fundedToken = issueAccessToken(fundedPassengerId);
  outsiderToken = issueAccessToken(outsiderId);
  unverifiedToken = issueAccessToken(unverifiedId);
});

afterAll(async () => {
  const users = { email: { startsWith: prefix } };
  try {
    await prisma.noShowReport.deleteMany({ where: { booking: { passenger: users } } });
    await prisma.rideRating.deleteMany({ where: { booking: { passenger: users } } });
    await prisma.payment.deleteMany({ where: { booking: { passenger: users } } });
    await prisma.booking.deleteMany({ where: { passenger: users } });
    await prisma.sponsorshipRequest.deleteMany({ where: { recipient: users } });
    await prisma.trip.deleteMany({ where: { driver: users } });
    await prisma.user.deleteMany({ where: users });
  } finally {
    await prisma.$disconnect();
  }
});

test('authentication and input validation are enforced on ride history and no-show endpoints', async () => {
  const someId = randomUUID();

  await api.get('/api/ride-history').expect(401);
  await api.post('/api/no-shows').send({ bookingId: someId }).expect(401);
  await api.get(`/api/no-shows/booking/${someId}`).expect(401);
  await api.get(`/api/no-shows/user/${driverId}`).expect(401);

  await api.get('/api/ride-history').auth(unverifiedToken, { type: 'bearer' }).expect(403);
  await api.post('/api/no-shows').auth(unverifiedToken, { type: 'bearer' }).send({ bookingId: someId }).expect(403);

  for (const query of ['role=ADMIN', 'status=UNKNOWN', 'page=0', 'extra=1']) {
    const res = await api.get(`/api/ride-history?${query}`).auth(driverToken, { type: 'bearer' }).expect(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  }

  for (const body of [
    {},
    { bookingId: 'not-a-uuid' },
    { bookingId: someId, missingParty: 'DRIVER' },
    { bookingId: someId, details: 123 },
    { bookingId: someId, details: 'x'.repeat(1001) },
  ]) {
    const res = await api.post('/api/no-shows').auth(driverToken, { type: 'bearer' }).send(body).expect(400);
    expect(res.body.error.code).toBe('INVALID_INPUT');
  }

  await api.get('/api/no-shows/booking/bad-id').auth(driverToken, { type: 'bearer' }).expect(400);
  await api.get('/api/no-shows/user/bad-id').auth(driverToken, { type: 'bearer' }).expect(400);
  await api.get(`/api/no-shows/user/${unverifiedId}`).auth(driverToken, { type: 'bearer' }).expect(404);
  await api.get(`/api/no-shows/user/${randomUUID()}`).auth(driverToken, { type: 'bearer' }).expect(404);
});

test('ride history lists ended rides for both driver and passenger and hides funded bookings from drivers', async () => {
  const pastDeparture = new Date(Date.now() - 48 * HOUR);
  const completedAt = new Date(Date.now() - 40 * HOUR);
  const futureDeparture = new Date(Date.now() + 24 * HOUR);
  const later = new Date(Date.now() + 72 * HOUR);

  const completedTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: pastDeparture,
      seatCapacity: 3,
      priceMinor: 35000,
      status: 'COMPLETED',
      driverCompletedAt: completedAt,
    },
  });

  const ordinaryCompleted = await prisma.booking.create({
    data: {
      tripId: completedTrip.id,
      passengerId,
      priceMinor: 35000,
      status: 'COMPLETED',
      reservationExpiresAt: later,
      passengerCompletedAt: completedAt,
      completedAt,
    },
  });

  const fundingReq = await prisma.sponsorshipRequest.create({
    data: {
      tripId: completedTrip.id,
      recipientId: fundedPassengerId,
      amountMinor: 35000,
      status: 'FUNDED',
      expiresAt: later,
    },
  });

  const fundedCompleted = await prisma.booking.create({
    data: {
      tripId: completedTrip.id,
      passengerId: fundedPassengerId,
      sponsorshipRequestId: fundingReq.id,
      priceMinor: 35000,
      status: 'COMPLETED',
      reservationExpiresAt: later,
      passengerCompletedAt: completedAt,
      completedAt,
    },
  });

  // Also add one rating by the passenger to verify rating flags in ride history.
  await prisma.rideRating.create({
    data: {
      bookingId: ordinaryCompleted.id,
      direction: 'PASSENGER_TO_DRIVER',
      score: 5,
      review: 'Harika yolculuk.',
    },
  });

  // Add a past CONFIRMED trip (departed, not completed) and a future CONFIRMED trip.
  const pastConfirmedTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: new Date(Date.now() - 3 * HOUR),
      seatCapacity: 2,
      priceMinor: 42000,
      status: 'PUBLISHED',
    },
  });

  const pastConfirmedBooking = await prisma.booking.create({
    data: {
      tripId: pastConfirmedTrip.id,
      passengerId,
      priceMinor: 42000,
      status: 'CONFIRMED',
      reservationExpiresAt: later,
    },
  });

  const futureTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 6,
      destinationCityCode: 34,
      departureAt: futureDeparture,
      seatCapacity: 2,
      priceMinor: 30000,
      status: 'PUBLISHED',
    },
  });

  await prisma.booking.create({
    data: {
      tripId: futureTrip.id,
      passengerId,
      priceMinor: 30000,
      status: 'CONFIRMED',
      reservationExpiresAt: later,
    },
  });

  // Driver's default history (COMPLETED): sees ordinaryCompleted, NEVER fundedCompleted or future/pastConfirmed.
  const driverHist = await api
    .get('/api/ride-history')
    .auth(driverToken, { type: 'bearer' })
    .expect(200);

  expect(driverHist.headers['cache-control']).toBe('no-store');
  expect(driverHist.body.rides).toHaveLength(1);
  expect(driverHist.body.rides[0]).toMatchObject({
    bookingId: ordinaryCompleted.id,
    tripId: completedTrip.id,
    role: 'DRIVER',
    bookingStatus: 'COMPLETED',
    originCity: { code: 34 },
    destinationCity: { code: 6 },
    priceMinor: 35000,
    counterpart: { id: passengerId, displayName: 'Test passenger' },
    isFunded: false,
    myRatingSubmitted: false,
    bothRated: false,
    noShowReportedByMe: false,
    canReportNoShow: true,
  });
  expect(driverHist.body.summary).toMatchObject({
    ridesAsDriver: 1,
    ridesAsPassenger: 0,
    totalNoShows: 0,
  });
  expect(JSON.stringify(driverHist.body)).not.toContain(fundedPassengerId);
  expect(JSON.stringify(driverHist.body)).not.toContain(fundedCompleted.id);

  // Passenger's default history: sees ordinaryCompleted with myRatingSubmitted: true.
  const passengerHist = await api
    .get('/api/ride-history?role=PASSENGER')
    .auth(passengerToken, { type: 'bearer' })
    .expect(200);

  expect(passengerHist.body.rides).toHaveLength(1);
  expect(passengerHist.body.rides[0]).toMatchObject({
    bookingId: ordinaryCompleted.id,
    role: 'PASSENGER',
    counterpart: { id: driverId, displayName: 'Test driver' },
    isFunded: false,
    myRatingSubmitted: true,
    bothRated: false,
    canReportNoShow: true,
  });

  // Driver filtering role=PASSENGER returns empty list.
  const driverAsPassenger = await api
    .get('/api/ride-history?role=PASSENGER')
    .auth(driverToken, { type: 'bearer' })
    .expect(200);
  expect(driverAsPassenger.body.rides).toEqual([]);

  // Funded passenger can see their OWN funded ride with isFunded: true.
  const fundedHist = await api
    .get('/api/ride-history')
    .auth(fundedToken, { type: 'bearer' })
    .expect(200);
  expect(fundedHist.body.rides).toHaveLength(1);
  expect(fundedHist.body.rides[0]).toMatchObject({
    bookingId: fundedCompleted.id,
    role: 'PASSENGER',
    isFunded: true,
    counterpart: { id: driverId },
  });

  // status=ALL includes pastConfirmedBooking but never the future CONFIRMED trip.
  const allHist = await api
    .get('/api/ride-history?status=ALL')
    .auth(driverToken, { type: 'bearer' })
    .expect(200);
  const allIds = allHist.body.rides.map((r: { bookingId: string }) => r.bookingId);
  expect(allIds).toContain(ordinaryCompleted.id);
  expect(allIds).toContain(pastConfirmedBooking.id);
  expect(allIds).toHaveLength(2);
});

test('no-shows enforce eligibility, funded anonymity, record-only semantics, concurrency, and profile counts', async () => {
  const pastDeparture = new Date(Date.now() - 6 * HOUR);
  const futureDeparture = new Date(Date.now() + 12 * HOUR);
  const later = new Date(Date.now() + 48 * HOUR);

  const pastTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: pastDeparture,
      seatCapacity: 3,
      priceMinor: 25000,
      status: 'PUBLISHED',
    },
  });

  const confirmedPastBooking = await prisma.booking.create({
    data: {
      tripId: pastTrip.id,
      passengerId,
      priceMinor: 25000,
      status: 'CONFIRMED',
      reservationExpiresAt: later,
    },
  });

  const payment = await prisma.payment.create({
    data: {
      bookingId: confirmedPastBooking.id,
      payerId: passengerId,
      amountMinor: 25000,
      idempotencyKey: randomUUID(),
      status: 'HELD',
      heldAt: new Date(),
    },
  });

  const cancelledPastBooking = await prisma.booking.create({
    data: {
      tripId: pastTrip.id,
      passengerId: outsiderId,
      priceMinor: 25000,
      status: 'CANCELLED',
      cancelledAt: new Date(),
      reservationExpiresAt: later,
    },
  });

  const fundingReq = await prisma.sponsorshipRequest.create({
    data: {
      tripId: pastTrip.id,
      recipientId: fundedPassengerId,
      amountMinor: 25000,
      status: 'FUNDED',
      expiresAt: later,
    },
  });

  const fundedPastBooking = await prisma.booking.create({
    data: {
      tripId: pastTrip.id,
      passengerId: fundedPassengerId,
      sponsorshipRequestId: fundingReq.id,
      priceMinor: 25000,
      status: 'CONFIRMED',
      reservationExpiresAt: later,
    },
  });

  const futureTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: futureDeparture,
      seatCapacity: 2,
      priceMinor: 20000,
      status: 'PUBLISHED',
    },
  });

  const futureBooking = await prisma.booking.create({
    data: {
      tripId: futureTrip.id,
      passengerId,
      priceMinor: 20000,
      status: 'CONFIRMED',
      reservationExpiresAt: later,
    },
  });

  // Outsider gets 404 on both POST and GET.
  await api
    .post('/api/no-shows')
    .auth(outsiderToken, { type: 'bearer' })
    .send({ bookingId: confirmedPastBooking.id })
    .expect(404);
  await api
    .get(`/api/no-shows/booking/${confirmedPastBooking.id}`)
    .auth(outsiderToken, { type: 'bearer' })
    .expect(404);

  // Driver gets 404 on a funded booking (anonymity).
  await api
    .post('/api/no-shows')
    .auth(driverToken, { type: 'bearer' })
    .send({ bookingId: fundedPastBooking.id })
    .expect(404);
  await api
    .get(`/api/no-shows/booking/${fundedPastBooking.id}`)
    .auth(driverToken, { type: 'bearer' })
    .expect(404);

  // Before departure -> 409 RIDE_NOT_STARTED.
  const preDep = await api
    .post('/api/no-shows')
    .auth(driverToken, { type: 'bearer' })
    .send({ bookingId: futureBooking.id })
    .expect(409);
  expect(preDep.body.error.code).toBe('RIDE_NOT_STARTED');

  // Cancelled booking -> 409 BOOKING_NOT_ELIGIBLE.
  const cancelledRes = await api
    .post('/api/no-shows')
    .auth(outsiderToken, { type: 'bearer' })
    .send({ bookingId: cancelledPastBooking.id })
    .expect(409);
  expect(cancelledRes.body.error.code).toBe('BOOKING_NOT_ELIGIBLE');

  // Status check before reporting.
  const beforeStatus = await api
    .get(`/api/no-shows/booking/${confirmedPastBooking.id}`)
    .auth(driverToken, { type: 'bearer' })
    .expect(200);
  expect(beforeStatus.body).toEqual({
    bookingId: confirmedPastBooking.id,
    bookingStatus: 'CONFIRMED',
    missingPartyTarget: 'PASSENGER',
    canReport: true,
    reportedByMe: false,
    myReport: null,
  });

  // Concurrent duplicate submission by driver -> deterministically [201, 409].
  const payload = { bookingId: confirmedPastBooking.id, details: '  Buluşma noktasında 20 dk bekledim.  ' };
  const [r1, r2] = await Promise.all([
    api.post('/api/no-shows').auth(driverToken, { type: 'bearer' }).send(payload),
    api.post('/api/no-shows').auth(driverToken, { type: 'bearer' }).send(payload),
  ]);
  const statuses = [r1.status, r2.status].sort((a, b) => a - b);
  expect(statuses).toEqual([201, 409]);

  const createdRes = r1.status === 201 ? r1 : r2;
  const conflictRes = r1.status === 409 ? r1 : r2;
  expect(createdRes.body.noShow).toMatchObject({
    bookingId: confirmedPastBooking.id,
    missingParty: 'PASSENGER',
    details: 'Buluşma noktasında 20 dk bekledim.',
  });
  expect(conflictRes.body.error.code).toBe('NO_SHOW_ALREADY_REPORTED');

  // Record-only check: booking, trip, payment, and ledger are untouched.
  const [bookingAfter, tripAfter, paymentAfter, ledgerCount] = await Promise.all([
    prisma.booking.findUniqueOrThrow({ where: { id: confirmedPastBooking.id } }),
    prisma.trip.findUniqueOrThrow({ where: { id: pastTrip.id } }),
    prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    prisma.paymentLedgerEntry.count({ where: { paymentId: payment.id } }),
  ]);
  expect(bookingAfter.status).toBe('CONFIRMED');
  expect(tripAfter.status).toBe('PUBLISHED');
  expect(paymentAfter.status).toBe('HELD');
  expect(ledgerCount).toBe(0);

  // Passenger checking booking status does NOT see driver's report against them and can still report driver.
  const passengerStatus = await api
    .get(`/api/no-shows/booking/${confirmedPastBooking.id}`)
    .auth(passengerToken, { type: 'bearer' })
    .expect(200);
  expect(passengerStatus.body).toEqual({
    bookingId: confirmedPastBooking.id,
    bookingStatus: 'CONFIRMED',
    missingPartyTarget: 'DRIVER',
    canReport: true,
    reportedByMe: false,
    myReport: null,
  });

  // Passenger marks driver as no-show (with whitespace-only details -> stored as null).
  const driverNoShow = await api
    .post('/api/no-shows')
    .auth(passengerToken, { type: 'bearer' })
    .send({ bookingId: confirmedPastBooking.id, details: '   ' })
    .expect(201);
  expect(driverNoShow.body.noShow).toMatchObject({
    bookingId: confirmedPastBooking.id,
    missingParty: 'DRIVER',
    details: null,
  });

  // Driver's own status now reflects reportedByMe: true and canReport: false.
  const afterStatus = await api
    .get(`/api/no-shows/booking/${confirmedPastBooking.id}`)
    .auth(driverToken, { type: 'bearer' })
    .expect(200);
  expect(afterStatus.body).toMatchObject({
    reportedByMe: true,
    canReport: false,
    myReport: { missingParty: 'PASSENGER', details: 'Buluşma noktasında 20 dk bekledim.' },
  });

  // User no-show summary and public profile expose accurate counts without leaking details.
  const passengerSummary = await api
    .get(`/api/no-shows/user/${passengerId}`)
    .auth(outsiderToken, { type: 'bearer' })
    .expect(200);
  expect(passengerSummary.body.summary).toEqual({
    userId: passengerId,
    noShowAsDriver: 0,
    noShowAsPassenger: 1,
    totalNoShows: 1,
  });
  expect(JSON.stringify(passengerSummary.body)).not.toContain('Buluşma');

  const driverSummary = await api
    .get(`/api/no-shows/user/${driverId}`)
    .auth(outsiderToken, { type: 'bearer' })
    .expect(200);
  expect(driverSummary.body.summary).toEqual({
    userId: driverId,
    noShowAsDriver: 1,
    noShowAsPassenger: 0,
    totalNoShows: 1,
  });

  const [driverProfile, passengerProfile] = await Promise.all([
    api.get(`/api/profiles/${driverId}`).auth(outsiderToken, { type: 'bearer' }).expect(200),
    api.get(`/api/profiles/${passengerId}`).auth(outsiderToken, { type: 'bearer' }).expect(200),
  ]);
  expect(driverProfile.body.profile.noShowCount).toBe(1);
  expect(passengerProfile.body.profile.noShowCount).toBe(1);

  // Ride history flags update to reflect the no-show report.
  const pastConfirmedHist = await api
    .get('/api/ride-history?status=PAST_CONFIRMED')
    .auth(driverToken, { type: 'bearer' })
    .expect(200);
  const matching = pastConfirmedHist.body.rides.find(
    (r: { bookingId: string }) => r.bookingId === confirmedPastBooking.id,
  );
  expect(matching).toMatchObject({
    noShowReportedByMe: true,
    canReportNoShow: false,
  });
  expect(pastConfirmedHist.body.summary).toMatchObject({
    noShowCountAsDriver: 1,
    noShowCountAsPassenger: 0,
    totalNoShows: 1,
  });

  // COMPLETED bookings also allow no-show reports after departure without mutating completion state.
  const completedTrip2 = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: pastDeparture,
      seatCapacity: 2,
      priceMinor: 28000,
      status: 'COMPLETED',
      driverCompletedAt: new Date(),
    },
  });
  const completedBooking2 = await prisma.booking.create({
    data: {
      tripId: completedTrip2.id,
      passengerId,
      priceMinor: 28000,
      status: 'COMPLETED',
      reservationExpiresAt: later,
      passengerCompletedAt: new Date(),
      completedAt: new Date(),
    },
  });
  await api
    .post('/api/no-shows')
    .auth(driverToken, { type: 'bearer' })
    .send({ bookingId: completedBooking2.id, details: 'Tamamlandı sonrası kayıt.' })
    .expect(201);
  const completedBookingAfter = await prisma.booking.findUniqueOrThrow({
    where: { id: completedBooking2.id },
  });
  expect(completedBookingAfter.status).toBe('COMPLETED');

  // Defense-in-depth: even if a funded booking has a PASSENGER no-show row in DB,
  // public summary and profile counts exclude funded seats.
  await prisma.noShowReport.create({
    data: { bookingId: fundedPastBooking.id, missingParty: 'PASSENGER', details: 'hidden' },
  });
  const fundedSummary = await api
    .get(`/api/no-shows/user/${fundedPassengerId}`)
    .auth(outsiderToken, { type: 'bearer' })
    .expect(200);
  expect(fundedSummary.body.summary).toEqual({
    userId: fundedPassengerId,
    noShowAsDriver: 0,
    noShowAsPassenger: 0,
    totalNoShows: 0,
  });
  const fundedProfile = await api
    .get(`/api/profiles/${fundedPassengerId}`)
    .auth(outsiderToken, { type: 'bearer' })
    .expect(200);
  expect(fundedProfile.body.profile.noShowCount).toBe(0);
});
