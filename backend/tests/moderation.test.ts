import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { issueAccessToken } from '../src/lib/tokens';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.env.DATABASE_URL !== url || !new URL(url).pathname.endsWith('_test')) {
  throw new Error('Use npm test.');
}

const prefix = `moderation-${randomUUID()}`;
const api = request(createApp());

let studentId: string;
let otherStudentId: string;
let suspendableStudentId: string;
let moderatorId: string;
let secondModeratorId: string;
let adminId: string;
let secondAdminId: string;

let studentToken: string;
let suspendableToken: string;
let moderatorToken: string;
let adminToken: string;

let districtId: string;
let categoryId: string;
let tripId: string;
let housingId: string;
let postId: string;
let answerId: string;
let aiUnavailablePostId: string;

let userReportCaseId: string;
let tripReportCaseId: string;
let aiFlagHousingCaseId: string;
let postReportCase1Id: string;
let postReportCase2Id: string;
let aiUnavailableCaseId: string;

const modGet = (path: string, token = moderatorToken) => api.get(path).auth(token, { type: 'bearer' });
const modPost = (path: string, body: object, token = moderatorToken) =>
  api.post(path).auth(token, { type: 'bearer' }).send(body);

beforeAll(async () => {
  process.env.JWT_SECRET = 'moderation-test-secret-only-at-least-32-chars';

  const makeUser = (name: string, role: 'USER' | 'MODERATOR' | 'ADMIN' = 'USER') =>
    prisma.user.create({
      data: {
        email: `${prefix}-${name}@itu.edu.tr`,
        displayName: `Test ${name}`,
        passwordHash: 'unused-hash-value',
        role,
        emailVerifiedAt: new Date(),
      },
    });

  studentId = (await makeUser('student', 'USER')).id;
  otherStudentId = (await makeUser('target', 'USER')).id;
  suspendableStudentId = (await makeUser('suspendable', 'USER')).id;
  moderatorId = (await makeUser('moderator', 'MODERATOR')).id;
  secondModeratorId = (await makeUser('moderator2', 'MODERATOR')).id;
  adminId = (await makeUser('admin', 'ADMIN')).id;
  secondAdminId = (await makeUser('admin2', 'ADMIN')).id;

  studentToken = issueAccessToken(studentId);
  suspendableToken = issueAccessToken(suspendableStudentId);
  moderatorToken = issueAccessToken(moderatorId);
  adminToken = issueAccessToken(adminId);

  districtId = (await prisma.istanbulDistrict.findFirstOrThrow()).id;
  categoryId = (await prisma.forumCategory.findFirstOrThrow()).id;

  const trip = await prisma.trip.create({
    data: {
      driverId: otherStudentId,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: new Date(Date.now() + 86_400_000),
      seatCapacity: 3,
      priceMinor: 25000,
      description: 'Ankara yolculuğu',
    },
  });
  tripId = trip.id;

  const housing = await prisma.housingListing.create({
    data: {
      authorId: otherStudentId,
      districtId,
      listingType: 'HAVE_ROOM',
      title: 'Şüpheli oda ilanı',
      description: 'Hakaret içeren test ilanı',
    },
  });
  housingId = housing.id;

  const question = await prisma.forumPost.create({
    data: {
      authorId: otherStudentId,
      kind: 'QUESTION',
      categoryId,
      title: 'Kampüs sorusu',
      body: 'Bildirilen soru metni',
    },
  });
  postId = question.id;

  const answer = await prisma.forumPost.create({
    data: {
      authorId: otherStudentId,
      kind: 'ANSWER',
      parentPostId: postId,
      body: 'Bildirilen yanıt metni',
    },
  });
  answerId = answer.id;

  const aiUnavailablePost = await prisma.forumPost.create({
    data: {
      authorId: otherStudentId,
      kind: 'QUESTION',
      categoryId,
      title: 'AI kesintisi sorusu',
      body: 'AI servisi erişilemezken eklenen gönderi',
    },
  });
  aiUnavailablePostId = aiUnavailablePost.id;

  userReportCaseId = (
    await prisma.moderationCase.create({
      data: {
        source: 'USER',
        reporterId: studentId,
        targetUserId: suspendableStudentId,
        reason: 'Tekrarlayan rahatsız edici mesajlar',
      },
    })
  ).id;

  tripReportCaseId = (
    await prisma.moderationCase.create({
      data: {
        source: 'USER',
        reporterId: studentId,
        targetTripId: tripId,
        reason: 'Yanıltıcı rota bilgisi',
      },
    })
  ).id;

  aiFlagHousingCaseId = (
    await prisma.moderationCase.create({
      data: {
        source: 'AI',
        targetHousingId: housingId,
        reason: 'İlan metninde hakaret tespit edildi.',
        aiModel: 'test-mod-v1',
        aiScore: 0.9125,
        aiUnavailable: false,
      },
    })
  ).id;

  postReportCase1Id = (
    await prisma.moderationCase.create({
      data: {
        source: 'USER',
        reporterId: studentId,
        targetPostId: postId,
        reason: 'İlk kullanıcı bildirimi',
      },
    })
  ).id;

  postReportCase2Id = (
    await prisma.moderationCase.create({
      data: {
        source: 'USER',
        reporterId: suspendableStudentId,
        targetPostId: postId,
        reason: 'İkinci kullanıcı bildirimi',
      },
    })
  ).id;

  aiUnavailableCaseId = (
    await prisma.moderationCase.create({
      data: {
        source: 'AI',
        targetPostId: aiUnavailablePostId,
        reason: 'AI_UNAVAILABLE',
        aiUnavailable: true,
      },
    })
  ).id;
});

afterAll(async () => {
  try {
    const userIds = [
      studentId,
      otherStudentId,
      suspendableStudentId,
      moderatorId,
      secondModeratorId,
      adminId,
      secondAdminId,
    ];
    await prisma.notification.deleteMany({ where: { recipientId: { in: userIds } } });
    await prisma.moderationCase.deleteMany({
      where: {
        OR: [
          { reporterId: { in: userIds } },
          { reviewedById: { in: userIds } },
          { targetUserId: { in: userIds } },
          { targetTripId: tripId },
          { targetHousingId: housingId },
          { targetPostId: { in: [postId, answerId, aiUnavailablePostId] } },
        ],
      },
    });
    await prisma.trip.deleteMany({ where: { driverId: { in: userIds } } });
    await prisma.housingListing.deleteMany({ where: { authorId: { in: userIds } } });
    await prisma.forumPost.deleteMany({ where: { authorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  } finally {
    await prisma.$disconnect();
  }
});

describe('moderation access control', () => {
  test('blocks unauthenticated users (401), students (403), and suspended moderators (403)', async () => {
    await api.get('/api/moderation/cases').expect(401);
    await api.get(`/api/moderation/cases/${userReportCaseId}`).expect(401);
    await api.post(`/api/moderation/cases/${userReportCaseId}/resolve`).send({ action: 'DISMISS' }).expect(401);

    const studentRes = await modGet('/api/moderation/cases', studentToken).expect(403);
    expect(studentRes.body.error.code).toBe('FORBIDDEN');
    await modGet(`/api/moderation/cases/${userReportCaseId}`, studentToken).expect(403);
    await modPost(`/api/moderation/cases/${userReportCaseId}/resolve`, { action: 'DISMISS' }, studentToken).expect(403);

    await prisma.user.update({ where: { id: moderatorId }, data: { status: 'SUSPENDED' } });
    try {
      const suspended = await modGet('/api/moderation/cases', moderatorToken).expect(403);
      expect(suspended.body.error.code).toBe('ACCOUNT_SUSPENDED');
    } finally {
      await prisma.user.update({ where: { id: moderatorId }, data: { status: 'ACTIVE' } });
    }

    const modRes = await modGet('/api/moderation/cases', moderatorToken).expect(200);
    expect(modRes.headers['cache-control']).toBe('no-store');
    await modGet('/api/moderation/cases', adminToken).expect(200);
  });
});

describe('moderation queue listing and detail', () => {
  test('lists user reports, AI flags, and AI-unavailable cases with filters, counts, and no leaked credentials', async () => {
    // AI-flagged listing remains visible to regular students until a moderator acts (NFR-10).
    await api.get(`/api/housing/${housingId}`).auth(studentToken, { type: 'bearer' }).expect(200);

    const aiFlags = await modGet('/api/moderation/cases?source=AI&aiUnavailable=false&targetType=HOUSING').expect(200);
    const housingCase = aiFlags.body.cases.find((item: { id: string }) => item.id === aiFlagHousingCaseId);
    expect(housingCase).toMatchObject({
      id: aiFlagHousingCaseId,
      source: 'AI',
      status: 'ACTIVE',
      aiModel: 'test-mod-v1',
      aiScore: 0.9125,
      aiUnavailable: false,
      targetType: 'HOUSING',
      targetId: housingId,
      target: {
        type: 'HOUSING',
        title: 'Şüpheli oda ilanı',
        hiddenAt: null,
        author: { id: otherStudentId, displayName: 'Test target', role: 'USER', status: 'ACTIVE' },
      },
    });
    expect(JSON.stringify(aiFlags.body)).not.toContain('passwordHash');
    expect(JSON.stringify(aiFlags.body)).not.toContain('@itu.edu.tr');
    expect(aiFlags.body.counts.active).toBeGreaterThanOrEqual(6);
    expect(aiFlags.body.counts.activeAiFlags).toBeGreaterThanOrEqual(1);
    expect(aiFlags.body.counts.activeAiUnavailable).toBeGreaterThanOrEqual(1);

    const unavailable = await modGet('/api/moderation/cases?source=AI&aiUnavailable=true').expect(200);
    expect(unavailable.body.cases.some((item: { id: string }) => item.id === aiUnavailableCaseId)).toBe(true);

    const detail = await modGet(`/api/moderation/cases/${postReportCase1Id}`).expect(200);
    expect(detail.body.case.target).toMatchObject({ type: 'POST', id: postId, title: 'Kampüs sorusu' });
    expect(detail.body.relatedOpenCaseCount).toBe(1);

    // Rejects invalid filters and bad IDs.
    await modGet('/api/moderation/cases?status=INVALID').expect(400);
    await modGet('/api/moderation/cases?source=BOT').expect(400);
    await modGet('/api/moderation/cases?aiUnavailable=yes').expect(400);
    await modGet('/api/moderation/cases?unknown=1').expect(400);
    await modGet('/api/moderation/cases/not-a-uuid').expect(400);
    await modGet(`/api/moderation/cases/${randomUUID()}`).expect(404);
  });
});

describe('moderation actions', () => {
  test('hides AI-flagged housing listing and warns its owner (SC-07), making it invisible to students', async () => {
    const res = await modPost(`/api/moderation/cases/${aiFlagHousingCaseId}/resolve`, {
      action: 'HIDE_CONTENT',
      warnUser: true,
      note: 'İlan dili kurallara aykırı.',
    }).expect(200);

    expect(res.body.case).toMatchObject({
      id: aiFlagHousingCaseId,
      status: 'SOLVED',
      resolution: 'CONTENT_HIDDEN',
      resolutionNote: 'İlan dili kurallara aykırı.',
      reviewer: { id: moderatorId },
    });
    expect(res.body.case.target.hiddenAt).not.toBeNull();

    // Hidden from regular students, still visible to moderators.
    await api.get(`/api/housing/${housingId}`).auth(studentToken, { type: 'bearer' }).expect(404);
    await api.get(`/api/housing/${housingId}`).auth(moderatorToken, { type: 'bearer' }).expect(200);

    // Owner receives a MODERATION notification mentioning hiding, warning, and note.
    const notifications = await prisma.notification.findMany({
      where: { recipientId: otherStudentId, kind: 'MODERATION' },
      orderBy: { createdAt: 'desc' },
    });
    expect(notifications.length).toBeGreaterThanOrEqual(1);
    const payload = notifications[0].payload as Record<string, unknown>;
    expect(payload.text).toEqual(expect.stringContaining('oda ilanınız'));
    expect(payload.text).toEqual(expect.stringContaining('uyarıldınız'));
    expect(payload.text).toEqual(expect.stringContaining('İlan dili kurallara aykırı.'));
    expect(payload.link).toBe(`/barinma/${housingId}`);
  });

  test('hides a forum post and optionally closes sibling open reports on the same post', async () => {
    const res = await modPost(`/api/moderation/cases/${postReportCase1Id}/resolve`, {
      action: 'HIDE_CONTENT',
      resolveRelated: true,
      note: 'Spam gönderi gizlendi.',
    }).expect(200);

    expect(res.body.case.resolution).toBe('CONTENT_HIDDEN');
    expect(res.body.closedRelatedCount).toBe(1);

    const sibling = await prisma.moderationCase.findUniqueOrThrow({ where: { id: postReportCase2Id } });
    expect(sibling.status).toBe('SOLVED');
    expect(sibling.resolution).toBe('CONTENT_HIDDEN');
    expect(sibling.reviewedById).toBe(moderatorId);

    // Hidden post disappears from student view, stays visible to moderators.
    await api.get(`/api/forum/questions/${postId}`).auth(studentToken, { type: 'bearer' }).expect(404);
    await api.get(`/api/forum/questions/${postId}`).auth(moderatorToken, { type: 'bearer' }).expect(200);
  });

  test('dismisses an AI-unavailable case without hiding content or notifying the author', async () => {
    const beforeCount = await prisma.notification.count({
      where: { recipientId: otherStudentId, kind: 'MODERATION' },
    });

    const res = await modPost(`/api/moderation/cases/${aiUnavailableCaseId}/resolve`, {
      action: 'DISMISS',
      note: 'İçerik uygun.',
    }).expect(200);

    expect(res.body.case).toMatchObject({ status: 'SOLVED', resolution: 'DISMISSED' });
    await api.get(`/api/forum/questions/${aiUnavailablePostId}`).auth(studentToken, { type: 'bearer' }).expect(200);

    const afterCount = await prisma.notification.count({
      where: { recipientId: otherStudentId, kind: 'MODERATION' },
    });
    expect(afterCount).toBe(beforeCount);
  });

  test('warns a driver from a trip report and rejects HIDE_CONTENT for trips or users', async () => {
    const badTrip = await modPost(`/api/moderation/cases/${tripReportCaseId}/resolve`, {
      action: 'HIDE_CONTENT',
    }).expect(400);
    expect(badTrip.body.error.code).toBe('ACTION_NOT_ALLOWED_FOR_TARGET');

    const badUser = await modPost(`/api/moderation/cases/${userReportCaseId}/resolve`, {
      action: 'HIDE_CONTENT',
    }).expect(400);
    expect(badUser.body.error.code).toBe('ACTION_NOT_ALLOWED_FOR_TARGET');

    const warnRes = await modPost(`/api/moderation/cases/${tripReportCaseId}/resolve`, {
      action: 'WARN_USER',
      note: 'Rota bilgisini doğru girin.',
    }).expect(200);
    expect(warnRes.body.case.resolution).toBe('USER_WARNED');

    const driver = await prisma.user.findUniqueOrThrow({ where: { id: otherStudentId } });
    expect(driver.status).toBe('ACTIVE');

    const notif = await prisma.notification.findFirstOrThrow({
      where: { recipientId: otherStudentId, kind: 'MODERATION' },
      orderBy: { createdAt: 'desc' },
    });
    expect((notif.payload as Record<string, unknown>).link).toBe(`/yolculuklar/${tripId}`);
    expect((notif.payload as Record<string, unknown>).text).toEqual(expect.stringContaining('Rota bilgisini doğru girin.'));
  });

  test('suspends a reported user so their existing JWT is rejected immediately, and blocks duplicate resolution', async () => {
    await api.get('/api/auth/me').auth(suspendableToken, { type: 'bearer' }).expect(200);

    const results = await Promise.all([
      modPost(`/api/moderation/cases/${userReportCaseId}/resolve`, {
        action: 'SUSPEND_USER',
        note: 'Tekrarlayan ihlal.',
      }),
      modPost(`/api/moderation/cases/${userReportCaseId}/resolve`, {
        action: 'DISMISS',
      }),
    ]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);

    const solved = results.find(r => r.status === 200)!;
    const conflict = results.find(r => r.status === 409)!;
    expect(conflict.body.error.code).toBe('CASE_ALREADY_RESOLVED');

    if (solved.body.case.resolution === 'USER_SUSPENDED') {
      const me = await api.get('/api/auth/me').auth(suspendableToken, { type: 'bearer' }).expect(403);
      expect(me.body.error.code).toBe('ACCOUNT_SUSPENDED');
    } else {
      // If DISMISS won the race, verify suspension cleanly on a fresh case.
      const freshCase = await prisma.moderationCase.create({
        data: { source: 'USER', reporterId: studentId, targetUserId: suspendableStudentId, reason: 'Askıya alma testi' },
      });
      await modPost(`/api/moderation/cases/${freshCase.id}/resolve`, { action: 'SUSPEND_USER' }).expect(200);
      const me = await api.get('/api/auth/me').auth(suspendableToken, { type: 'bearer' }).expect(403);
      expect(me.body.error.code).toBe('ACCOUNT_SUSPENDED');
    }
  });

  test('enforces role hierarchy and rejects invalid resolve payloads', async () => {
    const selfCase = await prisma.moderationCase.create({
      data: { source: 'USER', reporterId: studentId, targetUserId: moderatorId, reason: 'Kendi hesabı' },
    });
    const modPeerCase = await prisma.moderationCase.create({
      data: { source: 'USER', reporterId: studentId, targetUserId: secondModeratorId, reason: 'Diğer moderatör' },
    });
    const adminCase = await prisma.moderationCase.create({
      data: { source: 'USER', reporterId: studentId, targetUserId: secondAdminId, reason: 'Admin raporu' },
    });

    // Moderator cannot warn/suspend/dismiss/view self, cannot warn/suspend peer moderator, cannot sanction/hide admin.
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'WARN_USER' }, moderatorToken).expect(403);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'SUSPEND_USER' }, moderatorToken).expect(403);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'DISMISS', resolveRelated: true }, moderatorToken).expect(403);
    await modGet(`/api/moderation/cases/${selfCase.id}`, moderatorToken).expect(403);
    const modList = await modGet('/api/moderation/cases?status=ACTIVE', moderatorToken).expect(200);
    expect(modList.body.cases.some((item: { id: string }) => item.id === selfCase.id)).toBe(false);
    // Admin retains visibility of cases targeting a moderator.
    await modGet(`/api/moderation/cases/${selfCase.id}`, adminToken).expect(200);

    await modPost(`/api/moderation/cases/${modPeerCase.id}/resolve`, { action: 'WARN_USER' }, moderatorToken).expect(403);
    await modPost(`/api/moderation/cases/${modPeerCase.id}/resolve`, { action: 'SUSPEND_USER' }, moderatorToken).expect(403);
    await modPost(`/api/moderation/cases/${adminCase.id}/resolve`, { action: 'WARN_USER' }, moderatorToken).expect(403);
    await modPost(`/api/moderation/cases/${adminCase.id}/resolve`, { action: 'SUSPEND_USER' }, moderatorToken).expect(403);

    // Moderator cannot hide an admin's content even without warning the user.
    const adminPost = await prisma.forumPost.create({
      data: { authorId: secondAdminId, kind: 'QUESTION', categoryId, title: 'Yönetici duyurusu', body: 'Resmi duyuru.' },
    });
    const adminPostCase = await prisma.moderationCase.create({
      data: { source: 'USER', reporterId: studentId, targetPostId: adminPost.id, reason: 'Admin gönderi testi' },
    });
    try {
      await modPost(`/api/moderation/cases/${adminPostCase.id}/resolve`, { action: 'HIDE_CONTENT', warnUser: false }, moderatorToken).expect(403);
      expect((await prisma.forumPost.findUniqueOrThrow({ where: { id: adminPost.id } })).hiddenAt).toBeNull();
    } finally {
      await prisma.moderationCase.delete({ where: { id: adminPostCase.id } });
      await prisma.forumPost.delete({ where: { id: adminPost.id } });
    }

    // Admin cannot suspend another admin, but can suspend a moderator.
    await modPost(`/api/moderation/cases/${adminCase.id}/resolve`, { action: 'SUSPEND_USER' }, adminToken).expect(403);
    await modPost(`/api/moderation/cases/${modPeerCase.id}/resolve`, { action: 'SUSPEND_USER' }, adminToken).expect(200);

    // Invalid payloads.
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'DELETE_ALL' }).expect(400);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'DISMISS', warnUser: true }).expect(400);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'WARN_USER', hideContent: true }).expect(400);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'DISMISS', note: 'x'.repeat(1001) }).expect(400);
    await modPost(`/api/moderation/cases/${selfCase.id}/resolve`, { action: 'DISMISS', extra: true }).expect(400);
    await modPost(`/api/moderation/cases/${randomUUID()}/resolve`, { action: 'DISMISS' }).expect(404);
  });
});
