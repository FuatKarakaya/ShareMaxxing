import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `roles-${randomUUID()}`;
const api = request(createApp());

let studentId: string;
let unverifiedId: string;
let moderatorId: string;
let adminId: string;
let dynamicRoleId: string;

let studentToken: string;
let unverifiedToken: string;
let moderatorToken: string;
let adminToken: string;
let dynamicRoleToken: string;

const authedGet = (path: string, token: string) => api.get(path).auth(token, { type: 'bearer' });

beforeAll(async () => {
  process.env.JWT_SECRET = 'role-checks-test-secret-at-least-32-chars';

  const makeUser = (
    name: string,
    role: 'USER' | 'MODERATOR' | 'ADMIN',
    verified = true,
  ) =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Role ${name}`,
        passwordHash: 'unused',
        role,
        emailVerifiedAt: verified ? new Date() : null,
      },
    });

  studentId = (await makeUser('student', 'USER')).id;
  unverifiedId = (await makeUser('unverified', 'USER', false)).id;
  moderatorId = (await makeUser('moderator', 'MODERATOR')).id;
  adminId = (await makeUser('admin', 'ADMIN')).id;
  dynamicRoleId = (await makeUser('dynamic', 'ADMIN')).id;

  studentToken = issueAccessToken(studentId);
  unverifiedToken = issueAccessToken(unverifiedId);
  moderatorToken = issueAccessToken(moderatorId);
  adminToken = issueAccessToken(adminId);
  dynamicRoleToken = issueAccessToken(dynamicRoleId);
});

afterAll(async () => {
  try {
    await prisma.user.deleteMany({ where: { email: { startsWith: prefix } } });
  } finally {
    await prisma.$disconnect();
  }
});

describe('API role-based access control (WBS-2.2)', () => {
  const studentGetRoutes = [
    '/api/auth/me',
    '/api/trips',
    '/api/bookings',
    '/api/forum/questions',
    '/api/housing',
    '/api/notifications',
    '/api/funding-requests/pool',
    '/api/waitlist',
  ];

  test('blocks unauthenticated requests (401) across student, moderator, and admin APIs', async () => {
    for (const path of [...studentGetRoutes, `/api/profiles/${studentId}`, '/api/moderation/cases', '/api/admin/access']) {
      const res = await api.get(path).expect(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
    await api.post('/api/reports').send({}).expect(401);
  });

  test('blocks unverified and suspended accounts (403) across all protected tiers', async () => {
    for (const path of ['/api/trips', '/api/moderation/cases', '/api/admin/access']) {
      const res = await authedGet(path, unverifiedToken).expect(403);
      expect(res.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    }

    await prisma.user.update({ where: { id: adminId }, data: { status: 'SUSPENDED' } });
    try {
      for (const path of ['/api/trips', '/api/moderation/cases', '/api/admin/access']) {
        const res = await authedGet(path, adminToken).expect(403);
        expect(res.body.error.code).toBe('ACCOUNT_SUSPENDED');
      }
    } finally {
      await prisma.user.update({ where: { id: adminId }, data: { status: 'ACTIVE' } });
    }
  });

  test('enforces student / moderator / admin role matrix on endpoints', async () => {
    // Student can use student endpoints, but is refused on moderation and admin endpoints.
    await authedGet('/api/forum/questions', studentToken).expect(200);
    await authedGet('/api/housing', studentToken).expect(200);
    await authedGet('/api/moderation/cases', studentToken).expect(403);
    const studentAdmin = await authedGet('/api/admin/access', studentToken).expect(403);
    expect(studentAdmin.body.error.code).toBe('FORBIDDEN');
    await authedGet('/api/admin/nonexistent', studentToken).expect(403);

    // Moderator can use student + moderation endpoints, but is refused on admin endpoints.
    await authedGet('/api/forum/questions', moderatorToken).expect(200);
    await authedGet('/api/moderation/cases', moderatorToken).expect(200);
    const modAdmin = await authedGet('/api/admin/access', moderatorToken).expect(403);
    expect(modAdmin.body.error.code).toBe('FORBIDDEN');
    await authedGet('/api/admin/nonexistent', moderatorToken).expect(403);

    // Admin can access student, moderation, and admin endpoints.
    await authedGet('/api/forum/questions', adminToken).expect(200);
    await authedGet('/api/moderation/cases', adminToken).expect(200);
    const adminRes = await authedGet('/api/admin/access', adminToken).expect(200);
    expect(adminRes.headers['cache-control']).toBe('no-store');
    expect(adminRes.body).toMatchObject({
      role: 'ADMIN',
      capabilities: expect.arrayContaining(['USER_MANAGEMENT', 'ROLE_MANAGEMENT', 'SPONSORSHIP_OVERVIEW', 'USAGE_STATS']),
    });
  });

  test('reads updated roles live from the database even for an already-issued JWT', async () => {
    await authedGet('/api/admin/access', dynamicRoleToken).expect(200);
    await authedGet('/api/moderation/cases', dynamicRoleToken).expect(200);

    await prisma.user.update({ where: { id: dynamicRoleId }, data: { role: 'MODERATOR' } });
    await authedGet('/api/admin/access', dynamicRoleToken).expect(403);
    await authedGet('/api/moderation/cases', dynamicRoleToken).expect(200);

    await prisma.user.update({ where: { id: dynamicRoleId }, data: { role: 'USER' } });
    await authedGet('/api/admin/access', dynamicRoleToken).expect(403);
    await authedGet('/api/moderation/cases', dynamicRoleToken).expect(403);
    await authedGet('/api/auth/me', dynamicRoleToken).expect(200);
  });
});
