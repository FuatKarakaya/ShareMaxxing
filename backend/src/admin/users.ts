import type { Prisma, UserRole, UserStatus } from '@prisma/client';
import { invalid, object, page, uuid } from '../content/validation';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { createNotification } from '../notifications/service';

const PAGE_SIZE = 20;
const VALID_ROLES = new Set<string>(['USER', 'MODERATOR', 'ADMIN']);
const VALID_STATUSES = new Set<string>(['ACTIVE', 'SUSPENDED']);

const ROLE_LABELS_TR: Record<UserRole, string> = {
  USER: 'Öğrenci',
  MODERATOR: 'Moderatör',
  ADMIN: 'Yönetici',
};

const adminUserSelect = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export async function listAdminUsers(rawQuery: unknown) {
  const query = object(rawQuery ?? {}, ['q', 'role', 'status', 'page']);

  let search = '';
  if (query.q !== undefined) {
    if (typeof query.q !== 'string' || query.q.trim().length > 100) throw invalid();
    search = query.q.trim();
  }

  let role: UserRole | undefined;
  if (query.role !== undefined && query.role !== '') {
    if (typeof query.role !== 'string' || !VALID_ROLES.has(query.role)) throw invalid();
    role = query.role as UserRole;
  }

  let status: UserStatus | undefined;
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_STATUSES.has(query.status)) throw invalid();
    status = query.status as UserStatus;
  }

  const pageNumber = query.page === '' ? 1 : page(query.page);

  const where: Prisma.UserWhereInput = {
    ...(role ? { role } : {}),
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { displayName: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: adminUserSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (pageNumber - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.user.count({ where }),
  ]);

  const hasMore = rows.length > PAGE_SIZE;
  const users = hasMore ? rows.slice(0, PAGE_SIZE) : rows;

  return {
    users,
    total,
    page: pageNumber,
    hasMore,
  };
}

export async function updateAdminUser(actorId: string, rawUserId: unknown, rawBody: unknown) {
  const targetId = uuid(rawUserId).toLowerCase();
  const body = object(rawBody, ['role', 'status']);

  let nextRole: UserRole | undefined;
  if ('role' in body) {
    if (typeof body.role !== 'string' || !VALID_ROLES.has(body.role)) throw invalid();
    nextRole = body.role as UserRole;
  }

  let nextStatus: UserStatus | undefined;
  if ('status' in body) {
    if (typeof body.status !== 'string' || !VALID_STATUSES.has(body.status)) throw invalid();
    nextStatus = body.status as UserStatus;
  }

  if (nextRole === undefined && nextStatus === undefined) {
    throw invalid();
  }

  return prisma.$transaction(async tx => {
    // One account change at a time, and the actor is checked again under that lock: otherwise two
    // admins who demote each other at the same moment could both succeed and leave no admin.
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('admin-user-update', 0))`;
    const actor = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, status: true } });
    if (!actor || actor.role !== 'ADMIN' || actor.status !== 'ACTIVE') {
      throw new ApiError(403, 'FORBIDDEN', 'Bu işlem için yetkiniz yok.');
    }

    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM users WHERE id = ${targetId}::uuid FOR UPDATE
    `;
    if (!locked.length) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
    }

    const current = await tx.user.findUniqueOrThrow({ where: { id: targetId }, select: adminUserSelect });
    const targetRole = nextRole ?? current.role;
    const targetStatus = nextStatus ?? current.status;

    if (targetId === actorId) {
      if (targetRole !== current.role) {
        throw new ApiError(403, 'CANNOT_MODIFY_OWN_ACCOUNT', 'Kendi rolünüzü değiştiremezsiniz.');
      }
      if (targetStatus !== 'ACTIVE') {
        throw new ApiError(403, 'CANNOT_MODIFY_OWN_ACCOUNT', 'Kendi hesabınızı askıya alamazsınız.');
      }
    }

    if (!current.emailVerifiedAt && targetRole !== 'USER' && targetRole !== current.role) {
      throw new ApiError(400, 'UNVERIFIED_USER', 'Doğrulanmamış bir hesaba moderatör veya yönetici rolü verilemez.');
    }

    const removingActiveAdmin =
      current.role === 'ADMIN'
      && current.status === 'ACTIVE'
      && (targetRole !== 'ADMIN' || targetStatus !== 'ACTIVE');

    if (removingActiveAdmin) {
      const otherActiveAdmins = await tx.user.count({
        where: { role: 'ADMIN', status: 'ACTIVE', id: { not: targetId } },
      });
      if (otherActiveAdmins === 0) {
        throw new ApiError(409, 'LAST_ADMIN_REQUIRED', 'Sistemde en az bir aktif yönetici bulunmalıdır.');
      }
    }

    const roleChanged = targetRole !== current.role;
    const statusChanged = targetStatus !== current.status;

    const updated =
      roleChanged || statusChanged
        ? await tx.user.update({
            where: { id: targetId },
            data: { role: targetRole, status: targetStatus },
            select: adminUserSelect,
          })
        : current;

    if (roleChanged || statusChanged) {
      const parts: string[] = [];
      if (roleChanged) {
        parts.push(`Hesap rolünüz yönetici tarafından "${ROLE_LABELS_TR[targetRole]}" olarak güncellendi.`);
      }
      if (statusChanged) {
        parts.push(
          targetStatus === 'ACTIVE'
            ? 'Hesabınız yönetici tarafından yeniden etkinleştirildi.'
            : 'Hesabınız yönetici tarafından askıya alındı.',
        );
      }
      await createNotification(
        {
          recipientId: targetId,
          kind: 'MODERATION',
          text: parts.join(' '),
          link: targetRole === 'MODERATOR' ? '/moderasyon' : targetRole === 'ADMIN' ? '/yonetim' : '/profil',
          metadata: { role: targetRole, status: targetStatus },
        },
        tx,
      );
    }

    return { user: updated };
  });
}
