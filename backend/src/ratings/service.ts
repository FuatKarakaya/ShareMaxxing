import type { RatingDirection, RideRating } from '@prisma/client';
import { ApiError } from '../lib/errors';
import { prisma } from '../lib/prisma';
import { parseSubmitRatingInput, parseUuidParam } from './validation';

const bookingParticipantSelect = {
  id: true,
  status: true,
  passengerId: true,
  sponsorshipRequestId: true,
  completedAt: true,
  trip: {
    select: {
      id: true,
      driverId: true,
      departureAt: true,
      originCity: { select: { name: true } },
      destinationCity: { select: { name: true } },
      driver: { select: { id: true, displayName: true } },
    },
  },
  passenger: { select: { id: true, displayName: true } },
  ratings: {
    select: {
      bookingId: true,
      direction: true,
      score: true,
      review: true,
      createdAt: true,
    },
  },
} as const;

type ParticipantBooking = {
  id: string;
  status: string;
  passengerId: string;
  sponsorshipRequestId: string | null;
  trip: { driverId: string };
};

function resolveDirection(booking: ParticipantBooking, actorId: string): RatingDirection {
  if (booking.passengerId === actorId) {
    return 'PASSENGER_TO_DRIVER';
  }
  if (booking.trip.driverId === actorId) {
    // Funded seats (askıda bilet) are never visible to the driver (databaseplan.md §5.G).
    if (booking.sponsorshipRequestId !== null) {
      throw notFound();
    }
    return 'DRIVER_TO_PASSENGER';
  }
  throw notFound();
}

function notFound() {
  return new ApiError(404, 'BOOKING_NOT_FOUND', 'Rezervasyon bulunamadı.');
}

function serializeRating(rating: Pick<RideRating, 'bookingId' | 'direction' | 'score' | 'review' | 'createdAt'>) {
  return {
    bookingId: rating.bookingId,
    direction: rating.direction,
    score: rating.score,
    review: rating.review,
    createdAt: rating.createdAt,
  };
}

// Submit one side of a two-way rating (FR-28, WBS-16.1).
// Direction is derived strictly from the authenticated caller.
export async function submitRating(actorId: string, rawBody: unknown) {
  const input = parseSubmitRatingInput(rawBody);

  return prisma.$transaction(async tx => {
    // Lock the booking row so duplicate submissions and simultaneous two-way reveals serialize cleanly.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${input.bookingId}::uuid FOR UPDATE
    `;
    if (!locked.length) throw notFound();

    const booking = await tx.booking.findUniqueOrThrow({
      where: { id: input.bookingId },
      select: bookingParticipantSelect,
    });

    const direction = resolveDirection(booking, actorId);

    if (booking.status !== 'COMPLETED') {
      throw new ApiError(409, 'BOOKING_NOT_COMPLETED', 'Yalnızca tamamlanan yolculuklar değerlendirilebilir.');
    }

    const alreadySubmitted = booking.ratings.some(r => r.direction === direction);
    if (alreadySubmitted) {
      throw new ApiError(409, 'RATING_ALREADY_SUBMITTED', 'Bu yolculuk için zaten değerlendirme yaptınız.');
    }

    const created = await tx.rideRating.create({
      data: {
        bookingId: booking.id,
        direction,
        score: input.score,
        review: input.review,
      },
    });

    // Revealed only when both DRIVER_TO_PASSENGER and PASSENGER_TO_DRIVER exist (count === 2).
    const revealed = booking.ratings.length + 1 >= 2;

    return {
      rating: serializeRating(created),
      revealed,
    };
  });
}

// Returns the caller's rating status for one booking.
// The other party's rating stays strictly null until both sides have submitted.
export async function getBookingRatingStatus(actorId: string, rawBookingId: unknown) {
  const bookingId = parseUuidParam(rawBookingId);
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: bookingParticipantSelect,
  });
  if (!booking) throw notFound();

  const direction = resolveDirection(booking, actorId);
  const oppositeDirection: RatingDirection =
    direction === 'PASSENGER_TO_DRIVER' ? 'DRIVER_TO_PASSENGER' : 'PASSENGER_TO_DRIVER';

  const myRating = booking.ratings.find(r => r.direction === direction) ?? null;
  const otherRating = booking.ratings.find(r => r.direction === oppositeDirection) ?? null;
  const revealed = myRating !== null && otherRating !== null;

  return {
    bookingId: booking.id,
    direction,
    canRate: booking.status === 'COMPLETED' && myRating === null,
    revealed,
    myRating: myRating ? serializeRating(myRating) : null,
    otherRating: revealed && otherRating ? serializeRating(otherRating) : null,
  };
}

// Completed rides where the authenticated caller still needs to submit their rating.
// Excludes funded bookings when the caller is the driver to preserve askıda bilet anonymity.
export async function listPendingRatings(actorId: string) {
  const bookings = await prisma.booking.findMany({
    where: {
      status: 'COMPLETED',
      OR: [
        {
          passengerId: actorId,
          ratings: { none: { direction: 'PASSENGER_TO_DRIVER' } },
        },
        {
          trip: { driverId: actorId },
          sponsorshipRequestId: null,
          ratings: { none: { direction: 'DRIVER_TO_PASSENGER' } },
        },
      ],
    },
    select: bookingParticipantSelect,
    orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
    take: 50,
  });

  return {
    pending: bookings.map(booking => {
      const asPassenger = booking.passengerId === actorId;
      return {
        bookingId: booking.id,
        tripId: booking.trip.id,
        direction: asPassenger ? ('PASSENGER_TO_DRIVER' as const) : ('DRIVER_TO_PASSENGER' as const),
        originCity: booking.trip.originCity.name,
        destinationCity: booking.trip.destinationCity.name,
        departureAt: booking.trip.departureAt,
        completedAt: booking.completedAt,
        counterpart: asPassenger ? booking.trip.driver : booking.passenger,
      };
    }),
  };
}

type RevealedRatingRow = {
  direction: RatingDirection;
  score: number;
  review: string | null;
  createdAt: Date;
};

type RevealedSummaryRow = {
  ratingCount: number;
  averageRating: number | null;
};

// Public revealed ratings received by a verified, active user.
// Reads strictly from revealed_ride_ratings (only pairs where both sides submitted)
// and omits DRIVER_TO_PASSENGER entries on funded seats, matching profiles/router.ts.
export async function getUserRevealedRatings(rawUserId: unknown) {
  const userId = parseUuidParam(rawUserId);
  const user = await prisma.user.findFirst({
    where: { id: userId, status: 'ACTIVE', emailVerifiedAt: { not: null } },
    select: { id: true },
  });
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Kullanıcı bulunamadı.');
  }

  const [summaryRows, rows] = await Promise.all([
    prisma.$queryRaw<RevealedSummaryRow[]>`
      SELECT
        count(*)::int AS "ratingCount",
        round(avg(r.score), 2)::float8 AS "averageRating"
      FROM revealed_ride_ratings r
      JOIN bookings b ON b.id = r.booking_id
      JOIN trips t ON t.id = b.trip_id
      WHERE b.status = 'COMPLETED'
        AND (
          (r.direction = 'PASSENGER_TO_DRIVER' AND t.driver_id = ${userId}::uuid)
          OR (r.direction = 'DRIVER_TO_PASSENGER' AND b.passenger_id = ${userId}::uuid
              AND b.sponsorship_request_id IS NULL)
        )
    `,
    prisma.$queryRaw<RevealedRatingRow[]>`
      SELECT r.direction::text AS direction, r.score::int AS score, r.review, r.created_at AS "createdAt"
      FROM revealed_ride_ratings r
      JOIN bookings b ON b.id = r.booking_id
      JOIN trips t ON t.id = b.trip_id
      WHERE b.status = 'COMPLETED'
        AND (
          (r.direction = 'PASSENGER_TO_DRIVER' AND t.driver_id = ${userId}::uuid)
          OR (r.direction = 'DRIVER_TO_PASSENGER' AND b.passenger_id = ${userId}::uuid
              AND b.sponsorship_request_id IS NULL)
        )
      ORDER BY r.created_at DESC, r.booking_id DESC
      LIMIT 50
    `,
  ]);

  const summary = summaryRows[0] ?? { ratingCount: 0, averageRating: null };

  return {
    userId,
    ratingCount: summary.ratingCount,
    averageRating: summary.averageRating,
    ratings: rows,
  };
}
