import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `admin-users-${randomUUID()}`;
const api = request(createApp());

let adminId: string;
let secondAdminId: string;
let moderatorId: string;
let studentId: string;
let unverifiedId: string;

let adminToken: string;
let moderatorToken: string;
let studentToken: string;

beforeAll(async () => {
  process.env.JWT_SECRET = 'admin-users-test-secret-at-least-32-chars';

  const makeUser = (name: string, role: 'USER' | 'MODERATOR' | 'ADMIN' = 'USER', verified = true) =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Mgmt ${name} ${prefix.slice(0, 8)}`,
        passwordHash: 'secret-hash-must-never-appear',
        role,
        emailVerifiedAt: verified ? new Date() : null,
      },
    });

  adminId = (await makeUser('admin1', 'ADMIN')).id;
  secondAdminId = (await makeUser('admin2', 'ADMIN')).id;
  moderatorId = (await makeUser('mod', 'MODERATOR')).id;
  studentId = (await makeUser('ayse', 'USER')).id;
  unverifiedId = (await makeUser('unverified', 'USER', false)).id;

  adminToken = issueAccessToken(adminId);
  moderatorToken = issueAccessToken(moderatorId);
  studentToken = issueAccessToken(studentId);
});

afterAll(async () => {
  try {
    const ids = [adminId, secondAdminId, moderatorId, studentId, unverifiedId];
    await prisma.notification.deleteMany({ where: { recipientId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
  } finally {
    await prisma.$disconnect();
  }
});

describe('admin user and role management API (WBS-26.1)', () => {
  test('blocks unauthenticated (401), students (403), and moderators (403)', async () => {
    await api.get('/api/admin/users').expect(401);
    await api.patch(`/api/admin/users/${studentId}`).send({ role: 'MODERATOR' }).expect(401);

    await api.get('/api/admin/users').auth(studentToken, { type: 'bearer' }).expect(403);
    await api.get('/api/admin/users').auth(moderatorToken, { type: 'bearer' }).expect(403);
    await api.patch(`/api/admin/users/${studentId}`).auth(moderatorToken, { type: 'bearer' }).send({ role: 'MODERATOR' }).expect(403);
  });

  test('searches by displayName/email, filters by role and status, and never exposes passwordHash', async () => {
    const res = await api
      .get(`/api/admin/users?q=${encodeURIComponent(`${prefix}-ayse`)}&role=USER&status=ACTIVE`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);

    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.total).toBe(1);
    expect(res.body.users[0]).toMatchObject({
      id: studentId,
      email: `${prefix}-ayse@itu.edu.tr`,
      role: 'USER',
      status: 'ACTIVE',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('secret-hash');

    const byName = await api
      .get(`/api/admin/users?q=${encodeURIComponent(`Mgmt mod ${prefix.slice(0, 8)}`)}`)
      .auth(adminToken, { type: 'bearer' })
      .expect(200);
    expect(byName.body.users.some((u: { id: string }) => u.id === moderatorId)).toBe(true);

    await api.get('/api/admin/users?role=SUPERADMIN').auth(adminToken, { type: 'bearer' }).expect(400);
    await api.get('/api/admin/users?status=BANNED').auth(adminToken, { type: 'bearer' }).expect(400);
    await api.get('/api/admin/users?unknown=1').auth(adminToken, { type: 'bearer' }).expect(400);
  });

  test('promotes a verified student to MODERATOR (SC-08), takes effect immediately, and notifies the user', async () => {
    // Before promotion: student cannot open moderation queue.
    await api.get('/api/moderation/cases').auth(studentToken, { type: 'bearer' }).expect(403);

    const promote = await api
      .patch(`/api/admin/users/${studentId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'MODERATOR' })
      .expect(200);
    expect(promote.body.user).toMatchObject({ id: studentId, role: 'MODERATOR', status: 'ACTIVE' });

    // Existing JWT immediately gains moderation access without re-login.
    await api.get('/api/moderation/cases').auth(studentToken, { type: 'bearer' }).expect(200);
    // Still cannot open admin routes.
    await api.get('/api/admin/users').auth(studentToken, { type: 'bearer' }).expect(403);

    const notif = await prisma.notification.findFirstOrThrow({
      where: { recipientId: studentId, kind: 'MODERATION' },
      orderBy: { createdAt: 'desc' },
    });
    expect((notif.payload as Record<string, unknown>).text).toEqual(expect.stringContaining('Moderatör'));

    // Demoting back immediately removes moderation access.
    await api
      .patch(`/api/admin/users/${studentId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'USER' })
      .expect(200);
    await api.get('/api/moderation/cases').auth(studentToken, { type: 'bearer' }).expect(403);
  });

  test('suspends and reactivates a user account with immediate effect', async () => {
    await api
      .patch(`/api/admin/users/${studentId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ status: 'SUSPENDED' })
      .expect(200);
    const suspended = await api.get('/api/auth/me').auth(studentToken, { type: 'bearer' }).expect(403);
    expect(suspended.body.error.code).toBe('ACCOUNT_SUSPENDED');

    await api
      .patch(`/api/admin/users/${studentId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ status: 'ACTIVE' })
      .expect(200);
    await api.get('/api/auth/me').auth(studentToken, { type: 'bearer' }).expect(200);
  });

  test('enforces self-modification, unverified-promotion, and validation safeguards', async () => {
    const selfRole = await api
      .patch(`/api/admin/users/${adminId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'USER' })
      .expect(403);
    expect(selfRole.body.error.code).toBe('CANNOT_MODIFY_OWN_ACCOUNT');

    const selfSuspend = await api
      .patch(`/api/admin/users/${adminId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ status: 'SUSPENDED' })
      .expect(403);
    expect(selfSuspend.body.error.code).toBe('CANNOT_MODIFY_OWN_ACCOUNT');

    const unverifiedPromote = await api
      .patch(`/api/admin/users/${unverifiedId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'MODERATOR' })
      .expect(400);
    expect(unverifiedPromote.body.error.code).toBe('UNVERIFIED_USER');

    // Another admin CAN be demoted when at least one active admin remains.
    await api
      .patch(`/api/admin/users/${secondAdminId}`)
      .auth(adminToken, { type: 'bearer' })
      .send({ role: 'MODERATOR' })
      .expect(200);

    await api.patch(`/api/admin/users/${studentId}`).auth(adminToken, { type: 'bearer' }).send({}).expect(400);
    await api.patch(`/api/admin/users/${studentId}`).auth(adminToken, { type: 'bearer' }).send({ role: 'ROOT' }).expect(400);
    await api.patch(`/api/admin/users/${studentId}`).auth(adminToken, { type: 'bearer' }).send({ role: 'USER', extra: 1 }).expect(400);
    await api.patch(`/api/admin/users/${randomUUID()}`).auth(adminToken, { type: 'bearer' }).send({ role: 'USER' }).expect(404);
  });

  test('two admins demoting each other at the same moment: only one change goes through', async () => {
    const makeAdmin = (name: string) =>
      prisma.user.create({
        data: {
          email: `${prefix}-${name}@itu.edu.tr`,
          displayName: `Mgmt ${name} ${prefix.slice(0, 8)}`,
          passwordHash: 'secret-hash-must-never-appear',
          role: 'ADMIN',
          emailVerifiedAt: new Date(),
        },
      });
    const a = await makeAdmin('race-a');
    const b = await makeAdmin('race-b');
    try {
      const [first, second] = await Promise.all([
        api.patch(`/api/admin/users/${b.id}`).auth(issueAccessToken(a.id), { type: 'bearer' }).send({ role: 'USER' }),
        api.patch(`/api/admin/users/${a.id}`).auth(issueAccessToken(b.id), { type: 'bearer' }).send({ role: 'USER' }),
      ]);
      expect([first.status, second.status].sort()).toEqual([200, 403]);
      const roles = await prisma.user.findMany({ where: { id: { in: [a.id, b.id] } }, select: { role: true } });
      expect(roles.filter(row => row.role === 'ADMIN')).toHaveLength(1);
    } finally {
      await prisma.notification.deleteMany({ where: { recipientId: { in: [a.id, b.id] } } });
      await prisma.user.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    }
  });
});
