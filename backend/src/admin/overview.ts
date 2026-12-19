import type { PaymentStatus, SponsorshipStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { findLedgerMismatches } from '../payments/ledger';

type LedgerTotalsRow = {
  receivedMinor: bigint;
  heldMinor: bigint;
  releasedMinor: bigint;
  refundedMinor: bigint;
};

type PoolTotalsRow = {
  count: number;
  amountMinor: bigint;
};

type RecentSponsorshipRow = {
  id: string;
  status: SponsorshipStatus;
  amountMinor: bigint;
  createdAt: Date;
  expiresAt: Date;
  paymentStatus: PaymentStatus | null;
  ledgerReceivedMinor: bigint;
  ledgerHeldMinor: bigint;
  ledgerReleasedMinor: bigint;
  ledgerRefundedMinor: bigint;
};

function toMinorNumber(value: bigint | number | null | undefined): number {
  return Number(value ?? 0n);
}

// Admin overview & statistics (WBS-26.2, FR-43, SC-08).
// Askıda bilet totals come from sponsorship_requests and payment_reconciliation (payment_ledger).
// Never exposes donor, payer, or recipient identities.
export async function getAdminOverview() {
  const [
    sponsorshipByStatus,
    poolRows,
    askidaLedgerRows,
    platformLedgerRows,
    fundedPaymentRows,
    allMismatches,
    recentRequests,
    userCounts,
    verifiedUsers,
    activeUsers,
    suspendedUsers,
    tripCounts,
    bookingCounts,
    fundedBookings,
    housingCounts,
    hiddenHousing,
    questionCount,
    answerCount,
    hiddenPosts,
    activeModCases,
    solvedModCases,
    activeUserReports,
    activeAiFlags,
    activeAiUnavailable,
  ] = await Promise.all([
    prisma.sponsorshipRequest.groupBy({
      by: ['status'],
      _count: { _all: true },
      _sum: { amountMinor: true },
    }),
    prisma.$queryRaw<PoolTotalsRow[]>`
      SELECT count(*)::int AS count, coalesce(sum(amount_minor), 0)::bigint AS "amountMinor"
      FROM open_sponsorship_pool
    `,
    prisma.$queryRaw<LedgerTotalsRow[]>`
      SELECT
        coalesce(sum(r.received_minor), 0)::bigint AS "receivedMinor",
        coalesce(sum(r.held_minor), 0)::bigint AS "heldMinor",
        coalesce(sum(r.released_minor), 0)::bigint AS "releasedMinor",
        coalesce(sum(r.refunded_minor), 0)::bigint AS "refundedMinor"
      FROM payment_reconciliation r
      JOIN payments p ON p.id = r.payment_id
      JOIN bookings b ON b.id = p.booking_id
      WHERE b.sponsorship_request_id IS NOT NULL
    `,
    prisma.$queryRaw<LedgerTotalsRow[]>`
      SELECT
        coalesce(sum(received_minor), 0)::bigint AS "receivedMinor",
        coalesce(sum(held_minor), 0)::bigint AS "heldMinor",
        coalesce(sum(released_minor), 0)::bigint AS "releasedMinor",
        coalesce(sum(refunded_minor), 0)::bigint AS "refundedMinor"
      FROM payment_reconciliation
    `,
    prisma.payment.findMany({
      where: { booking: { sponsorshipRequestId: { not: null } } },
      select: { id: true },
    }),
    findLedgerMismatches(),
    prisma.$queryRaw<RecentSponsorshipRow[]>`
      SELECT
        sr.id,
        sr.status::text AS status,
        sr.amount_minor::bigint AS "amountMinor",
        sr.created_at AS "createdAt",
        sr.expires_at AS "expiresAt",
        p.status::text AS "paymentStatus",
        coalesce(r.received_minor, 0)::bigint AS "ledgerReceivedMinor",
        coalesce(r.held_minor, 0)::bigint AS "ledgerHeldMinor",
        coalesce(r.released_minor, 0)::bigint AS "ledgerReleasedMinor",
        coalesce(r.refunded_minor, 0)::bigint AS "ledgerRefundedMinor"
      FROM sponsorship_requests sr
      LEFT JOIN LATERAL (
        SELECT p2.id, p2.status
        FROM bookings b2
        JOIN payments p2 ON p2.booking_id = b2.id
        WHERE b2.sponsorship_request_id = sr.id AND p2.status <> 'FAILED'
        ORDER BY p2.created_at DESC
        LIMIT 1
      ) p ON TRUE
      LEFT JOIN payment_reconciliation r ON r.payment_id = p.id
      WHERE sr.status IN ('OPEN', 'FUNDING', 'FUNDED')
      ORDER BY sr.created_at DESC, sr.id DESC
      LIMIT 25
    `,
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.user.count({ where: { emailVerifiedAt: { not: null } } }),
    prisma.user.count({ where: { status: 'ACTIVE' } }),
    prisma.user.count({ where: { status: 'SUSPENDED' } }),
    prisma.trip.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.count({ where: { sponsorshipRequestId: { not: null } } }),
    prisma.housingListing.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.housingListing.count({ where: { hiddenAt: { not: null } } }),
    prisma.forumPost.count({ where: { kind: 'QUESTION' } }),
    prisma.forumPost.count({ where: { kind: 'ANSWER' } }),
    prisma.forumPost.count({ where: { hiddenAt: { not: null } } }),
    prisma.moderationCase.count({ where: { status: 'ACTIVE' } }),
    prisma.moderationCase.count({ where: { status: 'SOLVED' } }),
    prisma.moderationCase.count({ where: { status: 'ACTIVE', source: 'USER' } }),
    prisma.moderationCase.count({ where: { status: 'ACTIVE', source: 'AI', aiUnavailable: false } }),
    prisma.moderationCase.count({ where: { status: 'ACTIVE', source: 'AI', aiUnavailable: true } }),
  ]);

  const statusStat = (status: SponsorshipStatus) => {
    const row = sponsorshipByStatus.find(item => item.status === status);
    return { count: row?._count._all ?? 0, amountMinor: toMinorNumber(row?._sum.amountMinor) };
  };

  const open = statusStat('OPEN');
  const funding = statusStat('FUNDING');
  const funded = statusStat('FUNDED');
  const cancelled = statusStat('CANCELLED');
  const expired = statusStat('EXPIRED');
  const pool = poolRows[0] ?? { count: 0, amountMinor: 0n };

  const fundedPaymentIds = new Set(fundedPaymentRows.map(row => row.id));
  const askidaMismatchCount = allMismatches.filter(m => fundedPaymentIds.has(m.paymentId)).length;

  const askidaLedgerRaw = askidaLedgerRows[0] ?? {
    receivedMinor: 0n,
    heldMinor: 0n,
    releasedMinor: 0n,
    refundedMinor: 0n,
  };
  const askidaLedger = {
    receivedMinor: toMinorNumber(askidaLedgerRaw.receivedMinor),
    heldMinor: toMinorNumber(askidaLedgerRaw.heldMinor),
    releasedMinor: toMinorNumber(askidaLedgerRaw.releasedMinor),
    refundedMinor: toMinorNumber(askidaLedgerRaw.refundedMinor),
    mismatchCount: askidaMismatchCount,
    balanced:
      askidaMismatchCount === 0
      && askidaLedgerRaw.receivedMinor
        === askidaLedgerRaw.heldMinor + askidaLedgerRaw.releasedMinor + askidaLedgerRaw.refundedMinor,
  };

  const platformLedgerRaw = platformLedgerRows[0] ?? {
    receivedMinor: 0n,
    heldMinor: 0n,
    releasedMinor: 0n,
    refundedMinor: 0n,
  };
  const platformLedger = {
    receivedMinor: toMinorNumber(platformLedgerRaw.receivedMinor),
    heldMinor: toMinorNumber(platformLedgerRaw.heldMinor),
    releasedMinor: toMinorNumber(platformLedgerRaw.releasedMinor),
    refundedMinor: toMinorNumber(platformLedgerRaw.refundedMinor),
    mismatchCount: allMismatches.length,
    balanced:
      allMismatches.length === 0
      && platformLedgerRaw.receivedMinor
        === platformLedgerRaw.heldMinor + platformLedgerRaw.releasedMinor + platformLedgerRaw.refundedMinor,
  };

  const roleCount = (role: 'USER' | 'MODERATOR' | 'ADMIN') =>
    userCounts.find(item => item.role === role)?._count._all ?? 0;
  const tripCount = (status: 'PUBLISHED' | 'COMPLETED' | 'CANCELLED') =>
    tripCounts.find(item => item.status === status)?._count._all ?? 0;
  const bookingCount = (status: 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED') =>
    bookingCounts.find(item => item.status === status)?._count._all ?? 0;
  const housingCount = (status: 'ACTIVE' | 'CLOSED') =>
    housingCounts.find(item => item.status === status)?._count._all ?? 0;

  const students = roleCount('USER');
  const moderators = roleCount('MODERATOR');
  const admins = roleCount('ADMIN');
  const publishedTrips = tripCount('PUBLISHED');
  const completedTrips = tripCount('COMPLETED');
  const cancelledTrips = tripCount('CANCELLED');
  const pendingPaymentBookings = bookingCount('PENDING_PAYMENT');
  const confirmedBookings = bookingCount('CONFIRMED');
  const completedBookings = bookingCount('COMPLETED');
  const cancelledBookings = bookingCount('CANCELLED');
  const expiredBookings = bookingCount('EXPIRED');
  const activeHousing = housingCount('ACTIVE');
  const closedHousing = housingCount('CLOSED');

  return {
    generatedAt: new Date().toISOString(),
    askidaBilet: {
      requests: {
        openCount: open.count,
        openAmountMinor: open.amountMinor,
        poolOpenCount: pool.count,
        poolOpenAmountMinor: toMinorNumber(pool.amountMinor),
        fundingCount: funding.count,
        fundingAmountMinor: funding.amountMinor,
        fundedCount: funded.count,
        fundedAmountMinor: funded.amountMinor,
        cancelledCount: cancelled.count,
        expiredCount: expired.count,
        totalCount: open.count + funding.count + funded.count + cancelled.count + expired.count,
      },
      ledger: askidaLedger,
      platformLedger,
      recentRequests: recentRequests.map(row => ({
        id: row.id,
        status: row.status,
        amountMinor: toMinorNumber(row.amountMinor),
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        paymentStatus: row.paymentStatus,
        ledgerReceivedMinor: toMinorNumber(row.ledgerReceivedMinor),
        ledgerHeldMinor: toMinorNumber(row.ledgerHeldMinor),
        ledgerReleasedMinor: toMinorNumber(row.ledgerReleasedMinor),
        ledgerRefundedMinor: toMinorNumber(row.ledgerRefundedMinor),
      })),
    },
    usage: {
      users: {
        total: students + moderators + admins,
        verified: verifiedUsers,
        active: activeUsers,
        suspended: suspendedUsers,
        students,
        moderators,
        admins,
      },
      trips: {
        total: publishedTrips + completedTrips + cancelledTrips,
        published: publishedTrips,
        completed: completedTrips,
        cancelled: cancelledTrips,
      },
      bookings: {
        total: pendingPaymentBookings + confirmedBookings + completedBookings + cancelledBookings + expiredBookings,
        pendingPayment: pendingPaymentBookings,
        confirmed: confirmedBookings,
        completed: completedBookings,
        cancelled: cancelledBookings,
        expired: expiredBookings,
        funded: fundedBookings,
      },
      housing: {
        total: activeHousing + closedHousing,
        active: activeHousing,
        closed: closedHousing,
        hidden: hiddenHousing,
      },
      forum: {
        questions: questionCount,
        answers: answerCount,
        hidden: hiddenPosts,
      },
      moderation: {
        active: activeModCases,
        solved: solvedModCases,
        activeUserReports,
        activeAiFlags,
        activeAiUnavailable,
      },
    },
  };
}
