import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';
import { recordLedgerEvent } from '../src/payments/ledger';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `admin-overview-${randomUUID()}`;
const api = request(createApp());

let studentToken: string;
let moderatorToken: string;
let adminToken: string;
let driverId: string;
let recipient1Id: string;
let recipient2Id: string;
let recipient3Id: string;
let donorId: string;
let districtId: string;
let categoryId: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'admin-overview-test-secret-32-characters';

  const makeUser = (name: string, role: 'USER' | 'MODERATOR' | 'ADMIN' = 'USER') =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Overview ${name}`,
        passwordHash: 'unused',
        role,
        emailVerifiedAt: new Date(),
      },
    });

  const student = await makeUser('student', 'USER');
  const moderator = await makeUser('moderator', 'MODERATOR');
  const admin = await makeUser('admin', 'ADMIN');
  const driver = await makeUser('driver', 'USER');
  const r1 = await makeUser('recipient1', 'USER');
  const r2 = await makeUser('recipient2', 'USER');
  const r3 = await makeUser('recipient3', 'USER');
  const donor = await makeUser('donor', 'USER');

  studentToken = issueAccessToken(student.id);
  moderatorToken = issueAccessToken(moderator.id);
  adminToken = issueAccessToken(admin.id);

  driverId = driver.id;
  recipient1Id = r1.id;
  recipient2Id = r2.id;
  recipient3Id = r3.id;
  donorId = donor.id;

  districtId = (await prisma.istanbulDistrict.findFirstOrThrow()).id;
  categoryId = (await prisma.forumCategory.findFirstOrThrow()).id;
});

afterAll(async () => {
  // Append-only payment_ledger entries prevent deleting payments/bookings/users created here.
  await prisma.$disconnect();
});

describe('GET /api/admin/overview (WBS-26.2)', () => {
  test('allows only ADMIN accounts (401 unauthenticated, 403 student & moderator)', async () => {
    await api.get('/api/admin/overview').expect(401);
    await api.get('/api/admin/overview').auth(studentToken, { type: 'bearer' }).expect(403);
    await api.get('/api/admin/overview').auth(moderatorToken, { type: 'bearer' }).expect(403);

    const res = await api.get('/api/admin/overview').auth(adminToken, { type: 'bearer' }).expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({
      generatedAt: expect.any(String),
      askidaBilet: {
        requests: expect.any(Object),
        ledger: expect.any(Object),
        platformLedger: expect.any(Object),
        recentRequests: expect.any(Array),
      },
      usage: {
        users: expect.any(Object),
        trips: expect.any(Object),
        bookings: expect.any(Object),
        housing: expect.any(Object),
        forum: expect.any(Object),
        moderation: expect.any(Object),
      },
    });
  });

  test('matches open and funded askıda bilet totals against payment_ledger without exposing identities', async () => {
    const beforeRes = await api.get('/api/admin/overview').auth(adminToken, { type: 'bearer' }).expect(200);
    const before = beforeRes.body;

    const futureDeparture = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const futureExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const trip = await prisma.trip.create({
      data: {
        driverId,
        originCityCode: 34,
        destinationCityCode: 6,
        departureAt: futureDeparture,
        seatCapacity: 4,
        priceMinor: 25000n,
        status: 'PUBLISHED',
      },
    });

    // 1. Open askıda bilet request (180 TL)
    const openReq = await prisma.sponsorshipRequest.create({
      data: {
        tripId: trip.id,
        recipientId: recipient1Id,
        amountMinor: 18000n,
        status: 'OPEN',
        expiresAt: futureExpiry,
      },
    });

    // 2. Funded askıda bilet request with HELD payment + ledger rows (250 TL)
    const heldReq = await prisma.sponsorshipRequest.create({
      data: {
        tripId: trip.id,
        recipientId: recipient2Id,
        amountMinor: 25000n,
        status: 'FUNDED',
        expiresAt: futureExpiry,
      },
    });
    const heldBooking = await prisma.booking.create({
      data: {
        tripId: trip.id,
        passengerId: recipient2Id,
        sponsorshipRequestId: heldReq.id,
        priceMinor: 25000n,
        reservationExpiresAt: futureExpiry,
        status: 'CONFIRMED',
      },
    });
    const heldPayment = await prisma.payment.create({
      data: {
        bookingId: heldBooking.id,
        payerId: donorId,
        amountMinor: 25000n,
        idempotencyKey: randomUUID(),
        status: 'HELD',
        heldAt: new Date(),
      },
    });
    await prisma.$transaction(async tx => {
      await recordLedgerEvent(tx, heldPayment.id, 'PAYMENT', 25000n);
      await recordLedgerEvent(tx, heldPayment.id, 'HOLD', 25000n);
    });

    // 3. Funded askıda bilet request with RELEASED payment + ledger rows (300 TL)
    const releasedReq = await prisma.sponsorshipRequest.create({
      data: {
        tripId: trip.id,
        recipientId: recipient3Id,
        amountMinor: 30000n,
        status: 'FUNDED',
        expiresAt: futureExpiry,
      },
    });
    const releasedBooking = await prisma.booking.create({
      data: {
        tripId: trip.id,
        passengerId: recipient3Id,
        sponsorshipRequestId: releasedReq.id,
        priceMinor: 30000n,
        reservationExpiresAt: futureExpiry,
        status: 'COMPLETED',
        passengerCompletedAt: new Date(),
        completedAt: new Date(),
      },
    });
    const releasedPayment = await prisma.payment.create({
      data: {
        bookingId: releasedBooking.id,
        payerId: donorId,
        amountMinor: 30000n,
        idempotencyKey: randomUUID(),
        status: 'RELEASED',
        heldAt: new Date(),
        releasedAt: new Date(),
      },
    });
    await prisma.$transaction(async tx => {
      await recordLedgerEvent(tx, releasedPayment.id, 'PAYMENT', 30000n);
      await recordLedgerEvent(tx, releasedPayment.id, 'HOLD', 30000n);
      await recordLedgerEvent(tx, releasedPayment.id, 'RELEASE', 30000n);
    });

    // 4. Usage items (housing listing + forum question)
    await prisma.housingListing.create({
      data: {
        authorId: driverId,
        districtId,
        listingType: 'HAVE_ROOM',
        title: `${prefix} oda`,
        description: 'İstatistik testi ilanı',
      },
    });
    await prisma.forumPost.create({
      data: {
        authorId: driverId,
        kind: 'QUESTION',
        categoryId,
        title: `${prefix} soru`,
        body: 'İstatistik testi sorusu',
      },
    });

    const afterRes = await api.get('/api/admin/overview').auth(adminToken, { type: 'bearer' }).expect(200);
    const after = afterRes.body;

    // Askıda bilet request counts & sums
    expect(after.askidaBilet.requests.openCount - before.askidaBilet.requests.openCount).toBe(1);
    expect(after.askidaBilet.requests.openAmountMinor - before.askidaBilet.requests.openAmountMinor).toBe(18000);
    expect(after.askidaBilet.requests.poolOpenCount - before.askidaBilet.requests.poolOpenCount).toBe(1);
    expect(after.askidaBilet.requests.poolOpenAmountMinor - before.askidaBilet.requests.poolOpenAmountMinor).toBe(18000);
    expect(after.askidaBilet.requests.fundedCount - before.askidaBilet.requests.fundedCount).toBe(2);
    expect(after.askidaBilet.requests.fundedAmountMinor - before.askidaBilet.requests.fundedAmountMinor).toBe(55000);

    // Ledger totals match exact kuruş deltas and introduce zero mismatches
    expect(after.askidaBilet.ledger.receivedMinor - before.askidaBilet.ledger.receivedMinor).toBe(55000);
    expect(after.askidaBilet.ledger.heldMinor - before.askidaBilet.ledger.heldMinor).toBe(25000);
    expect(after.askidaBilet.ledger.releasedMinor - before.askidaBilet.ledger.releasedMinor).toBe(30000);
    expect(after.askidaBilet.ledger.refundedMinor - before.askidaBilet.ledger.refundedMinor).toBe(0);
    expect(after.askidaBilet.ledger.balanced).toBe(true);
    expect(after.askidaBilet.ledger.mismatchCount).toBe(0);
    expect(after.askidaBilet.platformLedger.receivedMinor - before.askidaBilet.platformLedger.receivedMinor).toBe(55000);
    expect(after.askidaBilet.platformLedger.mismatchCount).toBe(before.askidaBilet.platformLedger.mismatchCount);

    // Recent requests include our 3 records with ledger breakdowns
    const recent = after.askidaBilet.recentRequests as Array<{
      id: string;
      status: string;
      amountMinor: number;
      paymentStatus: string | null;
      ledgerReceivedMinor: number;
      ledgerHeldMinor: number;
      ledgerReleasedMinor: number;
    }>;
    expect(recent.find(r => r.id === openReq.id)).toMatchObject({
      status: 'OPEN',
      amountMinor: 18000,
      paymentStatus: null,
      ledgerReceivedMinor: 0,
    });
    expect(recent.find(r => r.id === heldReq.id)).toMatchObject({
      status: 'FUNDED',
      amountMinor: 25000,
      paymentStatus: 'HELD',
      ledgerReceivedMinor: 25000,
      ledgerHeldMinor: 25000,
    });
    expect(recent.find(r => r.id === releasedReq.id)).toMatchObject({
      status: 'FUNDED',
      amountMinor: 30000,
      paymentStatus: 'RELEASED',
      ledgerReceivedMinor: 30000,
      ledgerReleasedMinor: 30000,
    });

    // Privacy: no donor/recipient IDs or emails anywhere in the overview payload
    const serialized = JSON.stringify(after);
    for (const secret of [donorId, recipient1Id, recipient2Id, recipient3Id, driverId, '@itu.edu.tr']) {
      expect(serialized).not.toContain(secret);
    }

    // Usage numbers incremented accurately
    expect(after.usage.trips.total - before.usage.trips.total).toBe(1);
    expect(after.usage.bookings.funded - before.usage.bookings.funded).toBe(2);
    expect(after.usage.housing.total - before.usage.housing.total).toBe(1);
    expect(after.usage.forum.questions - before.usage.forum.questions).toBe(1);
  });
});
