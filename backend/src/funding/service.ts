import { Prisma, type SponsorshipStatus } from '@prisma/client';
import { expireStaleReservations, lockTrip } from '../bookings/service';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { refreshWaitlist, seatsOfferedToOthers } from '../waitlist/service';
import { isLiveFundedBooking, SEAT_HOLDING } from './holds';

// Askıda bilet requests (WBS-12.1, docs/FundingRequests.md).
// A request holds no seat. Unpaid requests expire at the trip's departure.
// Privacy (NFR-07): every response is built from an explicit field list. The pool shows
// only the request ID, the amount and the request day: no trip, route or person.

type Tx = Prisma.TransactionClient;

// A student may have only one of these at a time, across all trips.
const LIVE: SponsorshipStatus[] = ['OPEN', 'FUNDING'];
const POOL_LIMIT = 100;

const ownRequestSelect = {
  id: true,
  status: true,
  amountMinor: true,
  createdAt: true,
  expiresAt: true,
  trip: {
    select: {
      id: true,
      departureAt: true,
      originCity: { select: { code: true, name: true } },
      destinationCity: { select: { code: true, name: true } },
    },
  },
  // Only read to work out the status. Never sent to the client.
  bookings: {
    where: { status: { in: SEAT_HOLDING } },
    select: { status: true, reservationExpiresAt: true },
  },
} satisfies Prisma.SponsorshipRequestSelect;

type OwnRequestRow = Prisma.SponsorshipRequestGetPayload<{ select: typeof ownRequestSelect }>;

// A FUNDING request whose donor never finished paying is given back to the pool under the
// trip lock (funding/holds.ts). Until that happens, it is shown as it will be.
function currentStatus(row: Pick<OwnRequestRow, 'status' | 'expiresAt' | 'bookings'>, now: Date): SponsorshipStatus {
  if (row.status !== 'FUNDING' || row.bookings.some(booking => isLiveFundedBooking(booking, now))) return row.status;
  return row.expiresAt > now ? 'OPEN' : 'EXPIRED';
}

// The requester's own view. It never has donor or payment fields.
function toOwnRequest(row: OwnRequestRow, now = new Date()) {
  return {
    id: row.id,
    status: currentStatus(row, now),
    amountMinor: Number(row.amountMinor),
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    trip: row.trip,
  };
}

// Unpaid requests past the trip's departure become EXPIRED: OPEN ones, and FUNDING ones whose
// donor never finished paying. Safe without the trip lock: after departure nobody can fund.
export async function expireStaleRequests(db: Tx | typeof prisma, where: Prisma.SponsorshipRequestWhereInput, now = new Date()) {
  await db.sponsorshipRequest.updateMany({
    where: {
      ...where,
      expiresAt: { lte: now },
      OR: [
        { status: 'OPEN' },
        {
          status: 'FUNDING',
          bookings: {
            none: {
              OR: [
                { status: { in: ['CONFIRMED', 'COMPLETED'] } },
                { status: 'PENDING_PAYMENT', reservationExpiresAt: { gt: now } },
              ],
            },
          },
        },
      ],
    },
    data: { status: 'EXPIRED' },
  });
}

export async function createFundingRequest(recipientId: string, tripId: string) {
  try {
    const row = await prisma.$transaction(async tx => {
      const trip = await lockTrip(tx, tripId);
      // Serialises one student's creates, so two trips at once cannot both pass the limit.
      // (Selected as a row, because Prisma cannot read the function's void result.)
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`funding-request:${recipientId}`}, 0))`;
      const now = new Date();
      if (trip.status !== 'PUBLISHED' || trip.departureAt <= now) {
        throw new ApiError(409, 'TRIP_NOT_REQUESTABLE', 'Bu yolculuk için askıda bilet talebi oluşturulamaz.');
      }
      if (trip.driverId === recipientId) {
        throw new ApiError(409, 'OWN_TRIP', 'Kendi yolculuğunuz için askıda bilet talebi oluşturamazsınız.');
      }
      await expireStaleReservations(tx, tripId, now);
      await expireStaleRequests(tx, { recipientId }, now);
      await refreshWaitlist(tx, trip, now);

      const live = await tx.booking.findMany({
        where: { tripId, status: { in: SEAT_HOLDING } },
        select: { passengerId: true },
      });
      if (live.some(booking => booking.passengerId === recipientId)) {
        throw new ApiError(409, 'ALREADY_BOOKED', 'Bu yolculukta zaten bir rezervasyonunuz var.');
      }
      const liveRequests = await tx.sponsorshipRequest.count({ where: { recipientId, status: { in: LIVE } } });
      if (liveRequests > 0) {
        throw new ApiError(
          409,
          'FUNDING_REQUEST_LIMIT',
          'Aynı anda yalnızca bir açık askıda bilet talebiniz olabilir. Yeni talep için önce mevcut talebinizi iptal edin.',
        );
      }
      // The request holds no seat, but it is pointless on a trip with no free seat.
      if (live.length + await seatsOfferedToOthers(tx, tripId, recipientId, now) >= trip.seatCapacity) {
        throw new ApiError(409, 'TRIP_FULL', 'Bu yolculukta boş koltuk kalmadı.');
      }

      return tx.sponsorshipRequest.create({
        data: { tripId, recipientId, amountMinor: trip.priceMinor, expiresAt: trip.departureAt },
        select: ownRequestSelect,
      });
    });
    return toOwnRequest(row);
  } catch (error) {
    // one_live_funding_request: a FUNDED request on this trip is still live.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(409, 'FUNDING_REQUEST_EXISTS', 'Bu yolculuk için zaten bir askıda bilet talebiniz var.');
    }
    throw error;
  }
}

export async function cancelFundingRequest(recipientId: string, requestId: string) {
  const row = await prisma.$transaction(async tx => {
    const owned = await tx.sponsorshipRequest.findFirst({ where: { id: requestId, recipientId }, select: { tripId: true } });
    // Another student's request looks the same as a missing one.
    if (!owned) throw new ApiError(404, 'FUNDING_REQUEST_NOT_FOUND', 'Askıda bilet talebi bulunamadı.');
    // Lock order: trip first, then the request.
    await lockTrip(tx, owned.tripId);
    // A donor payment that never finished gives the request back as OPEN, so it can be cancelled.
    await expireStaleReservations(tx, owned.tripId, new Date());
    await tx.$queryRaw`SELECT id FROM sponsorship_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
    await expireStaleRequests(tx, { id: requestId });
    const current = await tx.sponsorshipRequest.findUniqueOrThrow({ where: { id: requestId }, select: { status: true } });
    // A funded seat is cancelled through its booking, which refunds the donor.
    if (current.status !== 'OPEN') {
      throw new ApiError(409, 'FUNDING_REQUEST_NOT_CANCELLABLE', 'Bu askıda bilet talebi iptal edilemez.');
    }
    return tx.sponsorshipRequest.update({
      where: { id: requestId },
      data: { status: 'CANCELLED' },
      select: ownRequestSelect,
    });
  });
  return toOwnRequest(row);
}

export async function listMyFundingRequests(recipientId: string) {
  await expireStaleRequests(prisma, { recipientId });
  const rows = await prisma.sponsorshipRequest.findMany({
    where: { recipientId },
    orderBy: { createdAt: 'desc' },
    select: ownRequestSelect,
  });
  const now = new Date();
  return rows.map(row => toOwnRequest(row, now));
}

type PoolRow = { id: string; amount_minor: bigint; requested_on: string };

// The anonymous pool (FR-22). Only OPEN, unexpired requests on a published future trip
// that has a free seat right now. A FUNDING request whose donor never finished paying counts
// as OPEN (funding/holds.ts). The viewer's own requests, and requests on trips the viewer
// drives, are left out: a driver must not fund, or learn of, a seat on their own trip.
export async function listFundingPool(viewerId: string) {
  await expireStaleRequests(prisma, {});
  const rows = await prisma.$queryRaw<PoolRow[]>`
    SELECT r.id, r.amount_minor,
           to_char(r.created_at AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS requested_on
    FROM sponsorship_requests r
    JOIN trips t ON t.id = r.trip_id
    WHERE (r.status = 'OPEN' OR (r.status = 'FUNDING' AND NOT EXISTS (
            SELECT 1 FROM bookings fb
            WHERE fb.sponsorship_request_id = r.id
              AND (fb.status IN ('CONFIRMED', 'COMPLETED')
                   OR (fb.status = 'PENDING_PAYMENT' AND fb.reservation_expires_at > now())))))
      AND r.expires_at > now()
      AND r.recipient_id <> ${viewerId}::uuid
      AND t.driver_id <> ${viewerId}::uuid
      AND t.status = 'PUBLISHED'
      AND t.departure_at > now()
      AND t.seat_capacity > (
        SELECT count(*) FROM bookings b
        WHERE b.trip_id = t.id
          AND (b.status IN ('CONFIRMED', 'COMPLETED')
               OR (b.status = 'PENDING_PAYMENT' AND b.reservation_expires_at > now()))
      ) + (
        SELECT count(*) FROM waitlist_entries w
        WHERE w.trip_id = t.id AND w.status = 'OFFERED' AND w.offer_expires_at > now()
      )
    ORDER BY r.created_at, r.id
    LIMIT ${POOL_LIMIT}`;
  return rows.map(row => ({ id: row.id, amountMinor: Number(row.amount_minor), requestedOn: row.requested_on }));
}
