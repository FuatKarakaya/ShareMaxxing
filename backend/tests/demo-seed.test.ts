import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { findLedgerMismatches } from '../src/payments/ledger';
import { DEMO_ACCOUNTS, DEMO_IDS, DEMO_PASSWORD, seedDemo } from '../prisma/seed-demo';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const api = request(createApp());

beforeAll(async () => {
  process.env.JWT_SECRET = 'integration-test-secret-only-at-least-32-characters';
  await seedDemo(prisma);
});

afterAll(async () => {
  // Payment ledger entries created by seedDemo are append-only; leave seeded rows intact.
  await prisma.$disconnect();
});

async function loginAs(email: string) {
  const res = await api
    .post('/api/auth/login')
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return res.body as {
    accessToken: string;
    user: { id: string; email: string; displayName: string; role: string };
  };
}

test('seedDemo is idempotent across repeated invocations', async () => {
  const secondRun = await seedDemo(prisma);
  for (const counts of Object.values(secondRun)) {
    expect(counts.inserted).toBe(0);
    expect(counts.total).toBeGreaterThan(0);
  }
});

test('authenticates all demo personas via /api/auth/login with expected roles', async () => {
  const elif = await loginAs('elif.demo@itu.edu.tr');
  const mert = await loginAs('mert.demo@itu.edu.tr');
  const ayse = await loginAs('ayse.demo@itu.edu.tr');
  const burak = await loginAs('burak.demo@itu.edu.tr');

  expect(elif.user.role).toBe('USER');
  expect(mert.user.role).toBe('USER');
  expect(ayse.user.role).toBe('MODERATOR');
  expect(burak.user.role).toBe('ADMIN');
  expect(DEMO_ACCOUNTS).toHaveLength(7);
});

test('supports trip search order, driver rating summary, ledger integrity, housing filter, forum keyword, and notifications', async () => {
  const elif = await loginAs('elif.demo@itu.edu.tr');
  const token = elif.accessToken;

  // Block 1 & 2: İstanbul -> Ankara shows open trip before full trip.
  const tripsRes = await api
    .get('/api/trips?originCityCode=34&destinationCityCode=6')
    .auth(token, { type: 'bearer' })
    .expect(200);
  const trips = tripsRes.body.trips as Array<{ id: string; isFull: boolean; freeSeats: number }>;
  const openIdx = trips.findIndex(t => t.id === DEMO_IDS.trips.openAnkara);
  const fullIdx = trips.findIndex(t => t.id === DEMO_IDS.trips.fullAnkara);
  expect(openIdx).toBeGreaterThanOrEqual(0);
  expect(fullIdx).toBeGreaterThan(openIdx);
  expect(trips[openIdx].isFull).toBe(false);
  expect(trips[openIdx].freeSeats).toBe(2);
  expect(trips[fullIdx].isFull).toBe(true);
  expect(trips[fullIdx].freeSeats).toBe(0);

  // Driver Mert's revealed ratings appear on trip detail.
  const detailRes = await api
    .get(`/api/trips/${DEMO_IDS.trips.openAnkara}`)
    .auth(token, { type: 'bearer' })
    .expect(200);
  expect(detailRes.body.trip.driver.ratingSummary.ratingCount).toBeGreaterThanOrEqual(1);
  expect(detailRes.body.trip.driver.ratingSummary.averageScore).toBe(5);

  // Payment ledger reconciles cleanly across all seeded demo payments.
  const mismatches = await findLedgerMismatches(Object.values(DEMO_IDS.payments));
  expect(mismatches).toEqual([]);

  // Block 5: Sarıyer + HAVE_ROOM housing filter.
  const districtsRes = await api
    .get('/api/housing/districts')
    .auth(token, { type: 'bearer' })
    .expect(200);
  const sariyer = (districtsRes.body.districts as Array<{ id: string; name: string }>).find(d => d.name === 'Sarıyer');
  expect(sariyer).toBeDefined();

  const housingRes = await api
    .get(`/api/housing?districtId=${sariyer!.id}&listingType=HAVE_ROOM`)
    .auth(token, { type: 'bearer' })
    .expect(200);
  const housingIds = (housingRes.body.listings as Array<{ id: string }>).map(item => item.id);
  expect(housingIds).toContain(DEMO_IDS.housing.sariyerHaveRoomMert);
  expect(housingIds).toContain(DEMO_IDS.housing.sariyerHaveRoomCan);
  expect(housingIds).not.toContain(DEMO_IDS.housing.sariyerNeedRoomDeniz);
  expect(housingIds).not.toContain(DEMO_IDS.housing.besiktasHaveRoomElif);

  // Block 5: Forum keyword search for "cumartesi".
  const forumRes = await api
    .get('/api/forum/questions?q=cumartesi')
    .auth(token, { type: 'bearer' })
    .expect(200);
  const questionIds = (forumRes.body.questions as Array<{ id: string }>).map(item => item.id);
  expect(questionIds).toContain(DEMO_IDS.forumPosts.cafeteriaQuestion);

  // Notifications API returns display-safe string text and internal link.
  const notifRes = await api
    .get('/api/notifications?page=1')
    .auth(token, { type: 'bearer' })
    .expect(200);
  const notes = notifRes.body.notifications as Array<{ text: string; link: string | null }>;
  expect(notes.length).toBeGreaterThanOrEqual(2);
  for (const item of notes) {
    expect(typeof item.text).toBe('string');
    if (item.link !== null) expect(item.link.startsWith('/')).toBe(true);
  }
});
