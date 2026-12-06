import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `ratings-${randomUUID()}`;
const api = request(createApp());

let driverId: string;
let passengerId: string;
let fundedPassengerId: string;
let outsiderId: string;

let driverToken: string;
let passengerToken: string;
let fundedPassengerToken: string;
let outsiderToken: string;

let completedTripId: string;
let completedBookingId: string;
let uncompletedBookingId: string;
let fundedBookingId: string;

const postRating = (token: string, body: object) =>
  api.post('/api/ratings').auth(token, { type: 'bearer' }).send(body);
const getAuthed = (token: string, path: string) =>
  api.get(path).auth(token, { type: 'bearer' });

beforeAll(async () => {
  process.env.JWT_SECRET = 'ratings-test-secret-only-at-least-32-chars';

  const makeUser = (name: string) =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Rating ${name}`,
        passwordHash: 'unused',
        emailVerifiedAt: new Date(),
      },
    });

  driverId = (await makeUser('driver')).id;
  passengerId = (await makeUser('passenger')).id;
  fundedPassengerId = (await makeUser('funded')).id;
  outsiderId = (await makeUser('outsider')).id;

  driverToken = issueAccessToken(driverId);
  passengerToken = issueAccessToken(passengerId);
  fundedPassengerToken = issueAccessToken(fundedPassengerId);
  outsiderToken = issueAccessToken(outsiderId);

  const pastDeparture = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const completedAt = new Date(Date.now() - 60 * 60 * 1000);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  const completedTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: pastDeparture,
      seatCapacity: 3,
      priceMinor: 25000n,
      status: 'COMPLETED',
      driverCompletedAt: completedAt,
    },
  });
  completedTripId = completedTrip.id;

  completedBookingId = (
    await prisma.booking.create({
      data: {
        tripId: completedTripId,
        passengerId,
        priceMinor: 25000n,
        reservationExpiresAt: expiresAt,
        status: 'COMPLETED',
        passengerCompletedAt: completedAt,
        completedAt,
      },
    })
  ).id;

  const activeTrip = await prisma.trip.create({
    data: {
      driverId,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      seatCapacity: 2,
      priceMinor: 30000n,
      status: 'PUBLISHED',
    },
  });

  uncompletedBookingId = (
    await prisma.booking.create({
      data: {
        tripId: activeTrip.id,
        passengerId,
        priceMinor: 30000n,
        reservationExpiresAt: expiresAt,
        status: 'CONFIRMED',
      },
    })
  ).id;

  const sponsorship = await prisma.sponsorshipRequest.create({
    data: {
      tripId: completedTripId,
      recipientId: fundedPassengerId,
      amountMinor: 25000n,
      status: 'FUNDED',
      expiresAt,
    },
  });

  fundedBookingId = (
    await prisma.booking.create({
      data: {
        tripId: completedTripId,
        passengerId: fundedPassengerId,
        sponsorshipRequestId: sponsorship.id,
        priceMinor: 25000n,
        reservationExpiresAt: expiresAt,
        status: 'COMPLETED',
        passengerCompletedAt: completedAt,
        completedAt,
      },
    })
  ).id;
});

afterAll(async () => {
  try {
    const userIds = [driverId, passengerId, fundedPassengerId, outsiderId];
    await prisma.rideRating.deleteMany({
      where: { bookingId: { in: [completedBookingId, uncompletedBookingId, fundedBookingId] } },
    });
    await prisma.booking.deleteMany({ where: { passengerId: { in: userIds } } });
    await prisma.sponsorshipRequest.deleteMany({ where: { recipientId: { in: userIds } } });
    await prisma.trip.deleteMany({ where: { driverId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  } finally {
    await prisma.$disconnect();
  }
});

describe('two-way ride ratings backend (WBS-16.1)', () => {
  test('requires authentication, validates input, and blocks non-participants or uncompleted rides', async () => {
    await api.post('/api/ratings').send({ bookingId: completedBookingId, score: 5 }).expect(401);
    await api.get('/api/ratings/pending').expect(401);
    await api.get(`/api/ratings/booking/${completedBookingId}`).expect(401);
    await api.get(`/api/ratings/user/${driverId}`).expect(401);

    for (const bad of [
      { bookingId: 'not-a-uuid', score: 5 },
      { bookingId: completedBookingId, score: 0 },
      { bookingId: completedBookingId, score: 6 },
      { bookingId: completedBookingId, score: 4.5 },
      { bookingId: completedBookingId, score: '5' },
      { bookingId: completedBookingId, score: 5, review: 'x'.repeat(1001) },
      { bookingId: completedBookingId, score: 5, direction: 'PASSENGER_TO_DRIVER' },
    ]) {
      await postRating(passengerToken, bad).expect(400);
    }

    // Outsider cannot view or rate someone else's booking.
    await getAuthed(outsiderToken, `/api/ratings/booking/${completedBookingId}`).expect(404);
    await postRating(outsiderToken, { bookingId: completedBookingId, score: 5 }).expect(404);

    // Uncompleted booking cannot be rated.
    const statusBefore = await getAuthed(passengerToken, `/api/ratings/booking/${uncompletedBookingId}`).expect(200);
    expect(statusBefore.body.canRate).toBe(false);
    const uncompletedRes = await postRating(passengerToken, { bookingId: uncompletedBookingId, score: 5 }).expect(409);
    expect(uncompletedRes.body.error.code).toBe('BOOKING_NOT_COMPLETED');
  });

  test('hides a one-sided rating until both driver and passenger submit, then reveals both everywhere', async () => {
    // Both sides see the completed booking in /pending initially.
    const driverPendingBefore = await getAuthed(driverToken, '/api/ratings/pending').expect(200);
    expect(driverPendingBefore.headers['cache-control']).toBe('no-store');
    expect(driverPendingBefore.body.pending.map((p: { bookingId: string }) => p.bookingId)).toContain(completedBookingId);
    // Funded booking must NOT appear in the driver's pending ratings!
    expect(driverPendingBefore.body.pending.map((p: { bookingId: string }) => p.bookingId)).not.toContain(fundedBookingId);

    const passengerPendingBefore = await getAuthed(passengerToken, '/api/ratings/pending').expect(200);
    expect(passengerPendingBefore.body.pending.map((p: { bookingId: string }) => p.bookingId)).toContain(completedBookingId);

    // Driver submits first (also verify concurrent duplicate gives [201, 409]).
    const race = await Promise.all([
      postRating(driverToken, { bookingId: completedBookingId, score: 5, review: '  Çok dakik ve nazik yolcu.  ' }),
      postRating(driverToken, { bookingId: completedBookingId, score: 5, review: 'Tekrar' }),
    ]);
    expect(race.map(r => r.status).sort()).toEqual([201, 409]);
    const driverCreated = race.find(r => r.status === 201)!;
    expect(driverCreated.body).toMatchObject({
      revealed: false,
      rating: {
        bookingId: completedBookingId,
        direction: 'DRIVER_TO_PASSENGER',
        score: 5,
        review: 'Çok dakik ve nazik yolcu.',
      },
    });
    expect(race.find(r => r.status === 409)!.body.error.code).toBe('RATING_ALREADY_SUBMITTED');

    // While only driver has rated: passenger CANNOT see driver's rating anywhere!
    const passengerBookingView = await getAuthed(passengerToken, `/api/ratings/booking/${completedBookingId}`).expect(200);
    expect(passengerBookingView.body).toMatchObject({
      bookingId: completedBookingId,
      direction: 'PASSENGER_TO_DRIVER',
      canRate: true,
      revealed: false,
      myRating: null,
      otherRating: null,
    });

    const driverBookingView = await getAuthed(driverToken, `/api/ratings/booking/${completedBookingId}`).expect(200);
    expect(driverBookingView.body).toMatchObject({
      canRate: false,
      revealed: false,
      myRating: { score: 5, review: 'Çok dakik ve nazik yolcu.' },
      otherRating: null,
    });

    const hiddenUserRatings = await getAuthed(outsiderToken, `/api/ratings/user/${passengerId}`).expect(200);
    expect(hiddenUserRatings.body).toEqual({
      userId: passengerId,
      ratingCount: 0,
      averageRating: null,
      ratings: [],
    });

    const hiddenProfile = await getAuthed(outsiderToken, `/api/profiles/${passengerId}`).expect(200);
    expect(hiddenProfile.body.profile).toMatchObject({ ratingCount: 0, averageRating: null, recentRatings: [] });

    // Passenger submits second → BOTH ratings are revealed immediately!
    const passengerCreated = await postRating(passengerToken, {
      bookingId: completedBookingId,
      score: 4,
      review: 'Güvenli ve rahat yolculuk.',
    }).expect(201);
    expect(passengerCreated.body).toMatchObject({
      revealed: true,
      rating: {
        bookingId: completedBookingId,
        direction: 'PASSENGER_TO_DRIVER',
        score: 4,
        review: 'Güvenli ve rahat yolculuk.',
      },
    });

    // Both sides now see both ratings on /booking/:id.
    const passengerRevealed = await getAuthed(passengerToken, `/api/ratings/booking/${completedBookingId}`).expect(200);
    expect(passengerRevealed.body).toMatchObject({
      canRate: false,
      revealed: true,
      myRating: { score: 4, review: 'Güvenli ve rahat yolculuk.' },
      otherRating: { score: 5, review: 'Çok dakik ve nazik yolcu.' },
    });

    const driverRevealed = await getAuthed(driverToken, `/api/ratings/booking/${completedBookingId}`).expect(200);
    expect(driverRevealed.body).toMatchObject({
      canRate: false,
      revealed: true,
      myRating: { score: 5, review: 'Çok dakik ve nazik yolcu.' },
      otherRating: { score: 4, review: 'Güvenli ve rahat yolculuk.' },
    });

    // Public endpoints and profiles now include both revealed ratings.
    const driverPublic = await getAuthed(outsiderToken, `/api/ratings/user/${driverId}`).expect(200);
    expect(driverPublic.body).toMatchObject({
      userId: driverId,
      ratingCount: 1,
      averageRating: 4,
      ratings: [expect.objectContaining({ direction: 'PASSENGER_TO_DRIVER', score: 4, review: 'Güvenli ve rahat yolculuk.' })],
    });

    const passengerPublic = await getAuthed(outsiderToken, `/api/ratings/user/${passengerId}`).expect(200);
    expect(passengerPublic.body).toMatchObject({
      userId: passengerId,
      ratingCount: 1,
      averageRating: 5,
      ratings: [expect.objectContaining({ direction: 'DRIVER_TO_PASSENGER', score: 5, review: 'Çok dakik ve nazik yolcu.' })],
    });

    const driverProfile = await getAuthed(outsiderToken, `/api/profiles/${driverId}`).expect(200);
    expect(driverProfile.body.profile).toMatchObject({ ratingCount: 1, averageRating: 4 });

    // Removed from both pending lists.
    const driverPendingAfter = await getAuthed(driverToken, '/api/ratings/pending').expect(200);
    expect(driverPendingAfter.body.pending.map((p: { bookingId: string }) => p.bookingId)).not.toContain(completedBookingId);
    const passengerPendingAfter = await getAuthed(passengerToken, '/api/ratings/pending').expect(200);
    expect(passengerPendingAfter.body.pending.map((p: { bookingId: string }) => p.bookingId)).not.toContain(completedBookingId);
  });

  test('protects funded-seat anonymity by blocking drivers from viewing or rating funded bookings', async () => {
    await getAuthed(driverToken, `/api/ratings/booking/${fundedBookingId}`).expect(404);
    await postRating(driverToken, { bookingId: fundedBookingId, score: 5 }).expect(404);

    // Funded passenger can still check their own booking without exposing themselves to the driver.
    const fundedStatus = await getAuthed(fundedPassengerToken, `/api/ratings/booking/${fundedBookingId}`).expect(200);
    expect(fundedStatus.body).toMatchObject({
      bookingId: fundedBookingId,
      direction: 'PASSENGER_TO_DRIVER',
      canRate: true,
      revealed: false,
    });
  });
});
