import { Prisma, type BookingStatus, type MissingParty } from '@prisma/client';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  parseCreateNoShowInput,
  parseRideHistoryQuery,
  parseUuidParam,
  type RideHistoryRoleFilter,
} from './validation';

const PAGE_SIZE = 20;

export type RideHistoryItem = {
  bookingId: string;
  tripId: string;
  role: RideHistoryRoleFilter;
  bookingStatus: 'COMPLETED' | 'CONFIRMED';
  originCity: { code: number; name: string };
  destinationCity: { code: number; name: string };
  departureAt: string;
  completedAt: string | null;
  priceMinor: number;
  counterpart: { id: string; displayName: string };
  isFunded: boolean;
  myRatingSubmitted: boolean;
  bothRated: boolean;
  noShowReportedByMe: boolean;
  canReportNoShow: boolean;
};

export type RideHistorySummary = {
  ridesAsDriver: number;
  ridesAsPassenger: number;
  noShowCountAsDriver: number;
  noShowCountAsPassenger: number;
  totalNoShows: number;
};

export type RideHistoryResult = {
  rides: RideHistoryItem[];
  summary: RideHistorySummary;
  page: number;
  hasMore: boolean;
};

export type NoShowRecord = {
  id: string;
  bookingId: string;
  missingParty: MissingParty;
  details: string | null;
  createdAt: string;
};

export type BookingNoShowStatus = {
  bookingId: string;
  bookingStatus: BookingStatus;
  missingPartyTarget: MissingParty;
  canReport: boolean;
  reportedByMe: boolean;
  myReport: NoShowRecord | null;
};

export type UserNoShowSummary = {
  userId: string;
  noShowAsDriver: number;
  noShowAsPassenger: number;
  totalNoShows: number;
};

type RawHistoryRow = {
  bookingId: string;
  tripId: string;
  role: RideHistoryRoleFilter;
  bookingStatus: 'COMPLETED' | 'CONFIRMED';
  originCityCode: number;
  originCityName: string;
  destinationCityCode: number;
  destinationCityName: string;
  departureAt: Date;
  completedAt: Date | null;
  priceMinor: bigint;
  counterpartId: string;
  counterpartDisplayName: string;
  isFunded: boolean;
  myRatingSubmitted: boolean;
  bothRated: boolean;
  noShowReportedByMe: boolean;
};

type RawHistorySummary = {
  ridesAsDriver: number;
  ridesAsPassenger: number;
  noShowCountAsDriver: number;
  noShowCountAsPassenger: number;
};

type LockedBookingRow = {
  bookingId: string;
  tripId: string;
  passengerId: string;
  driverId: string;
  sponsorshipRequestId: string | null;
  status: BookingStatus;
  departureAt: Date;
};

type RawUserNoShowRow = {
  userId: string;
  noShowAsDriver: number;
  noShowAsPassenger: number;
};

function isEligibleStatus(status: BookingStatus): boolean {
  return status === 'CONFIRMED' || status === 'COMPLETED';
}

function serializeNoShow(row: {
  id: string;
  bookingId: string;
  missingParty: MissingParty;
  details: string | null;
  createdAt: Date;
}): NoShowRecord {
  return {
    id: row.id,
    bookingId: row.bookingId,
    missingParty: row.missingParty,
    details: row.details,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getRideHistory(actorId: string, rawQuery: unknown): Promise<RideHistoryResult> {
  const { role, status, page } = parseRideHistoryQuery(rawQuery);
  const offset = (page - 1) * PAGE_SIZE;
  const limit = PAGE_SIZE + 1;

  const statusFilter =
    status === 'COMPLETED'
      ? Prisma.sql`b.status = 'COMPLETED'`
      : status === 'PAST_CONFIRMED'
        ? Prisma.sql`b.status = 'CONFIRMED' AND t.departure_at <= now()`
        : Prisma.sql`(b.status = 'COMPLETED' OR (b.status = 'CONFIRMED' AND t.departure_at <= now()))`;

  // Funded bookings (sponsorship_request_id IS NOT NULL) are strictly hidden from drivers
  // to preserve askıda bilet anonymity; passengers can always view their own rides.
  const roleFilter =
    role === 'DRIVER'
      ? Prisma.sql`t.driver_id = ${actorId}::uuid AND b.sponsorship_request_id IS NULL`
      : role === 'PASSENGER'
        ? Prisma.sql`b.passenger_id = ${actorId}::uuid`
        : Prisma.sql`(b.passenger_id = ${actorId}::uuid OR (t.driver_id = ${actorId}::uuid AND b.sponsorship_request_id IS NULL))`;

  const [rows, summaryRows] = await Promise.all([
    prisma.$queryRaw<RawHistoryRow[]>`
      SELECT
        b.id AS "bookingId",
        t.id AS "tripId",
        CASE WHEN b.passenger_id = ${actorId}::uuid THEN 'PASSENGER' ELSE 'DRIVER' END AS "role",
        b.status::text AS "bookingStatus",
        oc.code AS "originCityCode",
        oc.name AS "originCityName",
        dc.code AS "destinationCityCode",
        dc.name AS "destinationCityName",
        t.departure_at AS "departureAt",
        b.completed_at AS "completedAt",
        b.price_minor AS "priceMinor",
        CASE WHEN b.passenger_id = ${actorId}::uuid THEN d.id ELSE p.id END AS "counterpartId",
        CASE WHEN b.passenger_id = ${actorId}::uuid THEN d.display_name ELSE p.display_name END AS "counterpartDisplayName",
        (b.passenger_id = ${actorId}::uuid AND b.sponsorship_request_id IS NOT NULL) AS "isFunded",
        EXISTS (
          SELECT 1 FROM ride_ratings rr
          WHERE rr.booking_id = b.id
            AND rr.direction = CASE
              WHEN b.passenger_id = ${actorId}::uuid THEN 'PASSENGER_TO_DRIVER'::rating_direction
              ELSE 'DRIVER_TO_PASSENGER'::rating_direction
            END
        ) AS "myRatingSubmitted",
        EXISTS (
          SELECT 1 FROM revealed_ride_ratings rrr
          WHERE rrr.booking_id = b.id
        ) AS "bothRated",
        EXISTS (
          SELECT 1 FROM no_show_reports ns
          WHERE ns.booking_id = b.id
            AND ns.missing_party = CASE
              WHEN b.passenger_id = ${actorId}::uuid THEN 'DRIVER'::missing_party
              ELSE 'PASSENGER'::missing_party
            END
        ) AS "noShowReportedByMe"
      FROM bookings b
      JOIN trips t ON t.id = b.trip_id
      JOIN cities oc ON oc.code = t.origin_city_code
      JOIN cities dc ON dc.code = t.destination_city_code
      JOIN users d ON d.id = t.driver_id
      JOIN users p ON p.id = b.passenger_id
      WHERE ${statusFilter}
        AND ${roleFilter}
      ORDER BY COALESCE(b.completed_at, t.departure_at) DESC, b.id DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `,
    prisma.$queryRaw<RawHistorySummary[]>`
      SELECT
        (SELECT count(*)::int FROM trips
         WHERE driver_id = ${actorId}::uuid AND status = 'COMPLETED') AS "ridesAsDriver",
        (SELECT count(DISTINCT trip_id)::int FROM bookings
         WHERE passenger_id = ${actorId}::uuid AND status = 'COMPLETED') AS "ridesAsPassenger",
        (SELECT count(*)::int
         FROM no_show_reports ns
         JOIN bookings b ON b.id = ns.booking_id
         JOIN trips t ON t.id = b.trip_id
         WHERE ns.missing_party = 'DRIVER' AND t.driver_id = ${actorId}::uuid) AS "noShowCountAsDriver",
        (SELECT count(*)::int
         FROM no_show_reports ns
         JOIN bookings b ON b.id = ns.booking_id
         WHERE ns.missing_party = 'PASSENGER'
           AND b.passenger_id = ${actorId}::uuid
           AND b.sponsorship_request_id IS NULL) AS "noShowCountAsPassenger"
    `,
  ]);

  const now = Date.now();
  const hasMore = rows.length > PAGE_SIZE;
  const pageRows = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
  const rawSummary = summaryRows[0] ?? {
    ridesAsDriver: 0,
    ridesAsPassenger: 0,
    noShowCountAsDriver: 0,
    noShowCountAsPassenger: 0,
  };

  return {
    rides: pageRows.map((row) => ({
      bookingId: row.bookingId,
      tripId: row.tripId,
      role: row.role,
      bookingStatus: row.bookingStatus,
      originCity: { code: row.originCityCode, name: row.originCityName },
      destinationCity: { code: row.destinationCityCode, name: row.destinationCityName },
      departureAt: row.departureAt.toISOString(),
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      priceMinor: Number(row.priceMinor),
      counterpart: {
        id: row.counterpartId,
        displayName: row.counterpartDisplayName,
      },
      isFunded: row.isFunded,
      myRatingSubmitted: row.myRatingSubmitted,
      bothRated: row.bothRated,
      noShowReportedByMe: row.noShowReportedByMe,
      canReportNoShow:
        !row.noShowReportedByMe &&
        row.departureAt.getTime() <= now &&
        isEligibleStatus(row.bookingStatus),
    })),
    summary: {
      ridesAsDriver: rawSummary.ridesAsDriver,
      ridesAsPassenger: rawSummary.ridesAsPassenger,
      noShowCountAsDriver: rawSummary.noShowCountAsDriver,
      noShowCountAsPassenger: rawSummary.noShowCountAsPassenger,
      totalNoShows: rawSummary.noShowCountAsDriver + rawSummary.noShowCountAsPassenger,
    },
    page,
    hasMore,
  };
}

export async function createNoShowReport(actorId: string, rawBody: unknown): Promise<{ noShow: NoShowRecord }> {
  const { bookingId, details } = parseCreateNoShowInput(rawBody);

  try {
    const created = await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<LockedBookingRow[]>`
        SELECT
          b.id AS "bookingId",
          b.trip_id AS "tripId",
          b.passenger_id AS "passengerId",
          t.driver_id AS "driverId",
          b.sponsorship_request_id AS "sponsorshipRequestId",
          b.status AS "status",
          t.departure_at AS "departureAt"
        FROM bookings b
        JOIN trips t ON t.id = b.trip_id
        WHERE b.id = ${bookingId}::uuid
        FOR UPDATE OF b
      `;

      if (!row) {
        throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
      }

      const isPassenger = row.passengerId === actorId;
      // Drivers must never access or act on funded bookings (askıda bilet anonymity).
      const isDriver = row.driverId === actorId && row.sponsorshipRequestId === null;

      if (!isPassenger && !isDriver) {
        throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
      }

      if (!isEligibleStatus(row.status)) {
        throw new ApiError(
          409,
          'BOOKING_NOT_ELIGIBLE',
          'Yalnızca onaylanmış veya tamamlanmış rezervasyonlar için gelmeme kaydı oluşturulabilir.',
        );
      }

      if (row.departureAt.getTime() > Date.now()) {
        throw new ApiError(
          409,
          'RIDE_NOT_STARTED',
          'Yolculuk kalkış saatinden önce gelmeme kaydı oluşturulamaz.',
        );
      }

      const missingParty: MissingParty = isPassenger ? 'DRIVER' : 'PASSENGER';

      const existing = await tx.noShowReport.findUnique({
        where: { bookingId_missingParty: { bookingId, missingParty } },
        select: { id: true },
      });

      if (existing) {
        throw new ApiError(
          409,
          'NO_SHOW_ALREADY_REPORTED',
          'Bu yolculuk için gelmeme kaydı zaten oluşturuldu.',
        );
      }

      // Record only: never alter booking status, trip status, payments, or ledger entries.
      return tx.noShowReport.create({
        data: { bookingId, missingParty, details },
        select: { id: true, bookingId: true, missingParty: true, details: true, createdAt: true },
      });
    });

    return { noShow: serializeNoShow(created) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ApiError(
        409,
        'NO_SHOW_ALREADY_REPORTED',
        'Bu yolculuk için gelmeme kaydı zaten oluşturuldu.',
      );
    }
    throw error;
  }
}

export async function getBookingNoShowStatus(
  actorId: string,
  rawBookingId: unknown,
): Promise<BookingNoShowStatus> {
  const bookingId = parseUuidParam(rawBookingId);

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      passengerId: true,
      sponsorshipRequestId: true,
      status: true,
      trip: { select: { driverId: true, departureAt: true } },
    },
  });

  if (!booking) {
    throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
  }

  const isPassenger = booking.passengerId === actorId;
  const isDriver = booking.trip.driverId === actorId && booking.sponsorshipRequestId === null;

  if (!isPassenger && !isDriver) {
    throw new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
  }

  const missingPartyTarget: MissingParty = isPassenger ? 'DRIVER' : 'PASSENGER';

  const myReportRow = await prisma.noShowReport.findUnique({
    where: { bookingId_missingParty: { bookingId, missingParty: missingPartyTarget } },
    select: { id: true, bookingId: true, missingParty: true, details: true, createdAt: true },
  });

  const reportedByMe = myReportRow !== null;
  const canReport =
    !reportedByMe &&
    isEligibleStatus(booking.status) &&
    booking.trip.departureAt.getTime() <= Date.now();

  return {
    bookingId: booking.id,
    bookingStatus: booking.status,
    missingPartyTarget,
    canReport,
    reportedByMe,
    myReport: myReportRow ? serializeNoShow(myReportRow) : null,
  };
}

export async function getUserNoShowSummary(rawUserId: unknown): Promise<{ summary: UserNoShowSummary }> {
  const userId = parseUuidParam(rawUserId);

  // Return aggregate counts only; never expose booking IDs, reporters, details, or funded seats.
  const [row] = await prisma.$queryRaw<RawUserNoShowRow[]>`
    SELECT
      u.id AS "userId",
      (SELECT count(*)::int
       FROM no_show_reports ns
       JOIN bookings b ON b.id = ns.booking_id
       JOIN trips t ON t.id = b.trip_id
       WHERE ns.missing_party = 'DRIVER' AND t.driver_id = u.id) AS "noShowAsDriver",
      (SELECT count(*)::int
       FROM no_show_reports ns
       JOIN bookings b ON b.id = ns.booking_id
       WHERE ns.missing_party = 'PASSENGER'
         AND b.passenger_id = u.id
         AND b.sponsorship_request_id IS NULL) AS "noShowAsPassenger"
    FROM users u
    WHERE u.id = ${userId}::uuid
      AND u.status = 'ACTIVE'
      AND u.email_verified_at IS NOT NULL
  `;

  if (!row) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
  }

  return {
    summary: {
      userId: row.userId,
      noShowAsDriver: row.noShowAsDriver,
      noShowAsPassenger: row.noShowAsPassenger,
      totalNoShows: row.noShowAsDriver + row.noShowAsPassenger,
    },
  };
}
