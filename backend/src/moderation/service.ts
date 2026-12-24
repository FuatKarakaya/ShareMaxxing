import type { ModerationResolution, Prisma, UserRole, UserStatus } from '@prisma/client';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { createNotification } from '../notifications/service';
import {
  parseCaseId,
  parseListQuery,
  parseResolveInput,
  type ModerationAction,
  type ModerationTargetType,
} from './validation';

const PAGE_SIZE = 20;

export type ModeratorActor = {
  id: string;
  role: UserRole;
};

const userSummarySelect = {
  id: true,
  displayName: true,
} satisfies Prisma.UserSelect;

const userModerationSelect = {
  id: true,
  displayName: true,
  role: true,
  status: true,
} satisfies Prisma.UserSelect;

const caseInclude = {
  reporter: { select: userSummarySelect },
  reviewer: { select: userSummarySelect },
  targetUser: { select: { ...userModerationSelect, bio: true } },
  targetTrip: {
    select: {
      id: true,
      departureAt: true,
      status: true,
      description: true,
      originCity: { select: { name: true } },
      destinationCity: { select: { name: true } },
      driver: { select: userModerationSelect },
    },
  },
  targetHousing: {
    select: {
      id: true,
      title: true,
      description: true,
      listingType: true,
      status: true,
      hiddenAt: true,
      district: { select: { name: true } },
      author: { select: userModerationSelect },
    },
  },
  targetPost: {
    select: {
      id: true,
      kind: true,
      parentPostId: true,
      title: true,
      body: true,
      hiddenAt: true,
      author: { select: userModerationSelect },
    },
  },
} satisfies Prisma.ModerationCaseInclude;

type LoadedCase = Prisma.ModerationCaseGetPayload<{ include: typeof caseInclude }>;

function serializeTarget(row: LoadedCase) {
  if (row.targetUser) {
    return {
      targetType: 'USER' as const,
      targetId: row.targetUser.id,
      target: {
        type: 'USER' as const,
        id: row.targetUser.id,
        displayName: row.targetUser.displayName,
        role: row.targetUser.role,
        status: row.targetUser.status,
        bio: row.targetUser.bio,
      },
    };
  }
  if (row.targetTrip) {
    return {
      targetType: 'TRIP' as const,
      targetId: row.targetTrip.id,
      target: {
        type: 'TRIP' as const,
        id: row.targetTrip.id,
        originCity: row.targetTrip.originCity.name,
        destinationCity: row.targetTrip.destinationCity.name,
        departureAt: row.targetTrip.departureAt,
        status: row.targetTrip.status,
        description: row.targetTrip.description,
        driver: row.targetTrip.driver,
      },
    };
  }
  if (row.targetHousing) {
    return {
      targetType: 'HOUSING' as const,
      targetId: row.targetHousing.id,
      target: {
        type: 'HOUSING' as const,
        id: row.targetHousing.id,
        title: row.targetHousing.title,
        description: row.targetHousing.description,
        listingType: row.targetHousing.listingType,
        district: row.targetHousing.district.name,
        status: row.targetHousing.status,
        hiddenAt: row.targetHousing.hiddenAt,
        author: row.targetHousing.author,
      },
    };
  }
  if (row.targetPost) {
    return {
      targetType: 'POST' as const,
      targetId: row.targetPost.id,
      target: {
        type: 'POST' as const,
        id: row.targetPost.id,
        kind: row.targetPost.kind,
        parentPostId: row.targetPost.parentPostId,
        title: row.targetPost.title,
        body: row.targetPost.body,
        hiddenAt: row.targetPost.hiddenAt,
        author: row.targetPost.author,
      },
    };
  }
  return { targetType: null, targetId: null, target: null };
}

function serializeCase(row: LoadedCase) {
  const { targetType, targetId, target } = serializeTarget(row);
  return {
    id: row.id,
    source: row.source,
    status: row.status,
    reason: row.reason,
    aiModel: row.aiModel,
    aiScore: row.aiScore !== null ? Number(row.aiScore) : null,
    aiUnavailable: row.aiUnavailable,
    resolution: row.resolution,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reporter: row.reporter,
    reviewer: row.reviewer,
    targetType,
    targetId,
    target,
  };
}

function targetTypeFilter(targetType?: ModerationTargetType): Prisma.ModerationCaseWhereInput {
  switch (targetType) {
    case 'USER':
      return { targetUserId: { not: null } };
    case 'TRIP':
      return { targetTripId: { not: null } };
    case 'HOUSING':
      return { targetHousingId: { not: null } };
    case 'POST':
      return { targetPostId: { not: null } };
    default:
      return {};
  }
}

function sameTargetFilter(row: {
  targetUserId: string | null;
  targetTripId: string | null;
  targetHousingId: string | null;
  targetPostId: string | null;
}): Prisma.ModerationCaseWhereInput | null {
  if (row.targetUserId) return { targetUserId: row.targetUserId };
  if (row.targetTripId) return { targetTripId: row.targetTripId };
  if (row.targetHousingId) return { targetHousingId: row.targetHousingId };
  if (row.targetPostId) return { targetPostId: row.targetPostId };
  return null;
}

function excludeSelfCasesForModerator(actor: ModeratorActor): Prisma.ModerationCaseWhereInput {
  if (actor.role === 'ADMIN') return {};
  return {
    AND: [
      { OR: [{ targetUserId: null }, { targetUserId: { not: actor.id } }] },
      { OR: [{ targetTripId: null }, { targetTrip: { driverId: { not: actor.id } } }] },
      { OR: [{ targetHousingId: null }, { targetHousing: { authorId: { not: actor.id } } }] },
      { OR: [{ targetPostId: null }, { targetPost: { authorId: { not: actor.id } } }] },
    ],
  };
}

export async function listModerationCases(actor: ModeratorActor, rawQuery: unknown) {
  const query = parseListQuery(rawQuery);
  const visibility = excludeSelfCasesForModerator(actor);
  const where: Prisma.ModerationCaseWhereInput = {
    ...visibility,
    ...(query.status === 'ALL' ? {} : { status: query.status }),
    ...(query.source ? { source: query.source } : {}),
    ...(query.aiUnavailable !== undefined ? { aiUnavailable: query.aiUnavailable } : {}),
    ...targetTypeFilter(query.targetType),
  };

  const orderBy: Prisma.ModerationCaseOrderByWithRelationInput[] =
    query.status === 'ACTIVE'
      ? [{ createdAt: 'asc' }, { id: 'asc' }]
      : query.status === 'SOLVED'
        ? [{ resolvedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
        : [{ createdAt: 'desc' }, { id: 'desc' }];

  const [rows, active, activeUserReports, activeAiFlags, activeAiUnavailable, solved] = await Promise.all([
    prisma.moderationCase.findMany({
      where,
      include: caseInclude,
      orderBy,
      skip: (query.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE + 1,
    }),
    prisma.moderationCase.count({ where: { ...visibility, status: 'ACTIVE' } }),
    prisma.moderationCase.count({ where: { ...visibility, status: 'ACTIVE', source: 'USER' } }),
    prisma.moderationCase.count({ where: { ...visibility, status: 'ACTIVE', source: 'AI', aiUnavailable: false } }),
    prisma.moderationCase.count({ where: { ...visibility, status: 'ACTIVE', source: 'AI', aiUnavailable: true } }),
    prisma.moderationCase.count({ where: { ...visibility, status: 'SOLVED' } }),
  ]);

  const hasMore = rows.length > PAGE_SIZE;
  const cases = (hasMore ? rows.slice(0, PAGE_SIZE) : rows).map(serializeCase);

  return {
    cases,
    counts: {
      active,
      activeUserReports,
      activeAiFlags,
      activeAiUnavailable,
      solved,
    },
    page: query.page,
    hasMore,
  };
}

export async function getModerationCase(actor: ModeratorActor, rawId: unknown) {
  const id = parseCaseId(rawId);
  const row = await prisma.moderationCase.findUnique({ where: { id }, include: caseInclude });
  if (!row) {
    throw new ApiError(404, 'CASE_NOT_FOUND', 'Moderasyon kaydı bulunamadı.');
  }
  const affectedUser = getAffectedUser(row);
  if (actor.role !== 'ADMIN' && affectedUser && affectedUser.id === actor.id) {
    throw new ApiError(
      403,
      'CANNOT_SANCTION_SELF',
      'Kendi hesabınızı veya içeriğinizi ilgilendiren moderasyon kaydını görüntüleyemezsiniz.',
    );
  }

  const targetFilter = sameTargetFilter(row);
  const relatedOpenCaseCount = targetFilter
    ? await prisma.moderationCase.count({
        where: { ...targetFilter, status: 'ACTIVE', id: { not: row.id } },
      })
    : 0;

  return {
    case: serializeCase(row),
    relatedOpenCaseCount,
  };
}

function getAffectedUser(row: LoadedCase): { id: string; role: UserRole; status: UserStatus } | null {
  if (row.targetUser) return row.targetUser;
  if (row.targetPost) return row.targetPost.author;
  if (row.targetHousing) return row.targetHousing.author;
  if (row.targetTrip) return row.targetTrip.driver;
  return null;
}

function getTargetLink(row: LoadedCase): string {
  if (row.targetPost) {
    return `/forum/${row.targetPost.parentPostId ?? row.targetPost.id}`;
  }
  if (row.targetHousing) {
    return `/barinma/${row.targetHousing.id}`;
  }
  if (row.targetTrip) {
    return `/yolculuklar/${row.targetTrip.id}`;
  }
  return '/profil';
}

function formatNoteSuffix(note: string | null): string {
  if (!note) return '';
  const snippet = note.length > 250 ? `${note.slice(0, 247)}...` : note;
  return ` Not: ${snippet}`;
}

function buildNotificationText(action: ModerationAction, row: LoadedCase, note: string | null, warnUser: boolean): string {
  const suffix = formatNoteSuffix(note);
  if (action === 'HIDE_CONTENT') {
    const label = row.targetHousing ? 'oda ilanınız' : 'forum gönderiniz';
    const warning = warnUser ? ' Ayrıca topluluk kurallarına uymanız konusunda uyarıldınız.' : '';
    return `Bir moderatör ${label} içeriğini gizledi.${warning}${suffix}`;
  }
  if (action === 'WARN_USER') {
    return `Topluluk kuralları kapsamında moderatör tarafından uyarıldınız.${suffix}`;
  }
  return `Hesabınız topluluk kuralları ihlali nedeniyle askıya alındı.${suffix}`;
}

function ensureCanSanction(
  actor: ModeratorActor,
  affected: { id: string; role: UserRole },
  _action: 'HIDE_CONTENT' | 'WARN_USER' | 'SUSPEND_USER',
) {
  if (affected.id === actor.id) {
    throw new ApiError(403, 'CANNOT_SANCTION_SELF', 'Kendi hesabınız veya içeriğiniz üzerinde işlem yapamazsınız.');
  }
  if (affected.role === 'ADMIN') {
    throw new ApiError(403, 'CANNOT_SANCTION_ROLE', 'Yönetici hesapları üzerinde bu işlem yapılamaz.');
  }
  if (affected.role === 'MODERATOR' && actor.role !== 'ADMIN') {
    throw new ApiError(403, 'CANNOT_SANCTION_ROLE', 'Başka bir moderatör hesabı üzerinde yalnızca yönetici işlem yapabilir.');
  }
}

const ACTION_TO_RESOLUTION: Record<ModerationAction, ModerationResolution> = {
  DISMISS: 'DISMISSED',
  HIDE_CONTENT: 'CONTENT_HIDDEN',
  WARN_USER: 'USER_WARNED',
  SUSPEND_USER: 'USER_SUSPENDED',
};

export async function resolveModerationCase(actor: ModeratorActor, rawId: unknown, rawBody: unknown) {
  const id = parseCaseId(rawId);
  const input = parseResolveInput(rawBody);

  return prisma.$transaction(async tx => {
    const locked = await tx.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status::text AS status FROM moderation_cases WHERE id = ${id}::uuid FOR UPDATE
    `;
    if (!locked.length) {
      throw new ApiError(404, 'CASE_NOT_FOUND', 'Moderasyon kaydı bulunamadı.');
    }
    if (locked[0].status !== 'ACTIVE') {
      throw new ApiError(409, 'CASE_ALREADY_RESOLVED', 'Bu moderasyon kaydı zaten çözümlenmiş.');
    }

    const current = await tx.moderationCase.findUniqueOrThrow({ where: { id }, include: caseInclude });
    const now = new Date();
    const resolution = ACTION_TO_RESOLUTION[input.action];
    const affectedUser = getAffectedUser(current);
    if (affectedUser && affectedUser.id === actor.id) {
      throw new ApiError(
        403,
        'CANNOT_SANCTION_SELF',
        'Kendi hesabınızı veya içeriğinizi ilgilendiren moderasyon kaydını çözümleyemezsiniz.',
      );
    }

    if (input.action === 'HIDE_CONTENT') {
      if (affectedUser) {
        ensureCanSanction(actor, affectedUser, input.warnUser ? 'WARN_USER' : 'HIDE_CONTENT');
      }
      if (current.targetPost) {
        if (!current.targetPost.hiddenAt) {
          await tx.forumPost.update({ where: { id: current.targetPost.id }, data: { hiddenAt: now } });
        }
      } else if (current.targetHousing) {
        if (!current.targetHousing.hiddenAt) {
          await tx.housingListing.update({ where: { id: current.targetHousing.id }, data: { hiddenAt: now } });
        }
      } else if (current.targetUser || current.targetTrip) {
        throw new ApiError(
          400,
          'ACTION_NOT_ALLOWED_FOR_TARGET',
          'Bu hedef türü gizlenemez; kullanıcıyı uyarabilir, askıya alabilir veya kaydı reddedebilirsiniz.',
        );
      } else {
        throw new ApiError(409, 'TARGET_UNAVAILABLE', 'Gizlenecek hedef içerik artık mevcut değil.');
      }

      if (affectedUser && affectedUser.id !== actor.id) {
        await createNotification(
          {
            recipientId: affectedUser.id,
            kind: 'MODERATION',
            text: buildNotificationText('HIDE_CONTENT', current, input.note, input.warnUser),
            link: getTargetLink(current),
            metadata: { caseId: current.id, resolution, warned: input.warnUser },
          },
          tx,
        );
      }
    } else if (input.action === 'WARN_USER') {
      if (!affectedUser) {
        throw new ApiError(409, 'TARGET_UNAVAILABLE', 'Uyarılacak kullanıcı bulunamadı.');
      }
      ensureCanSanction(actor, affectedUser, 'WARN_USER');
      await createNotification(
        {
          recipientId: affectedUser.id,
          kind: 'MODERATION',
          text: buildNotificationText('WARN_USER', current, input.note, false),
          link: getTargetLink(current),
          metadata: { caseId: current.id, resolution },
        },
        tx,
      );
    } else if (input.action === 'SUSPEND_USER') {
      if (!affectedUser) {
        throw new ApiError(409, 'TARGET_UNAVAILABLE', 'Askıya alınacak kullanıcı bulunamadı.');
      }
      const lockedUsers = await tx.$queryRaw<{ id: string; role: string }[]>`
        SELECT id, role::text AS role FROM users WHERE id = ${affectedUser.id}::uuid FOR UPDATE
      `;
      if (!lockedUsers.length) {
        throw new ApiError(409, 'TARGET_UNAVAILABLE', 'Askıya alınacak kullanıcı bulunamadı.');
      }
      ensureCanSanction(actor, { id: lockedUsers[0].id, role: lockedUsers[0].role as UserRole }, 'SUSPEND_USER');
      await tx.user.update({ where: { id: affectedUser.id }, data: { status: 'SUSPENDED' } });

      if (input.hideContent) {
        if (current.targetPost) {
          if (!current.targetPost.hiddenAt) {
            await tx.forumPost.update({ where: { id: current.targetPost.id }, data: { hiddenAt: now } });
          }
        } else if (current.targetHousing) {
          if (!current.targetHousing.hiddenAt) {
            await tx.housingListing.update({ where: { id: current.targetHousing.id }, data: { hiddenAt: now } });
          }
        } else {
          throw new ApiError(400, 'ACTION_NOT_ALLOWED_FOR_TARGET', 'Bu hedef türü gizlenemez.');
        }
      }

      await createNotification(
        {
          recipientId: affectedUser.id,
          kind: 'MODERATION',
          text: buildNotificationText('SUSPEND_USER', current, input.note, false),
          link: '/profil',
          metadata: { caseId: current.id, resolution },
        },
        tx,
      );
    }

    const updated = await tx.moderationCase.update({
      where: { id },
      data: {
        status: 'SOLVED',
        reviewedById: actor.id,
        resolution,
        resolutionNote: input.note,
        resolvedAt: now,
      },
      include: caseInclude,
    });

    let closedRelatedCount = 0;
    if (input.resolveRelated) {
      const targetFilter = sameTargetFilter(current);
      if (targetFilter) {
        const result = await tx.moderationCase.updateMany({
          where: { ...targetFilter, status: 'ACTIVE', id: { not: id } },
          data: {
            status: 'SOLVED',
            reviewedById: actor.id,
            resolution,
            resolutionNote: input.note,
            resolvedAt: now,
          },
        });
        closedRelatedCount = result.count;
      }
    }

    return {
      case: serializeCase(updated),
      closedRelatedCount,
    };
  });
}
