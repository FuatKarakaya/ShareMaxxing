import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { createNotification, type DbClient } from './service';

// ShareMaxxing sends a ride-end confirmation reminder 24 hours after departure.
export const REMINDER_AFTER_HOURS = 24;

type RouteLabels = {
  originCityName: string;
  destinationCityName: string;
};

type BookingNotificationInput = RouteLabels & {
  tripId: string;
  bookingId: string;
  driverId: string;
  passengerId: string;
};

type BookingCancellationInput = BookingNotificationInput & {
  isFundedSeat: boolean;
};

type TripCancellationInput = RouteLabels & {
  tripId: string;
  driverId: string;
  passengerIds: string[];
};

type FundingRequestsCancelledInput = RouteLabels & {
  tripId: string;
  recipientIds: string[];
};

type PaymentNotificationInput = RouteLabels & {
  paymentId: string;
  bookingId: string;
  tripId: string;
};

type PaymentHeldInput = PaymentNotificationInput & {
  passengerId: string;
  driverId: string;
  isFundedSeat: boolean;
};

type PaymentLateExpiredInput = RouteLabels & {
  paymentId: string;
  bookingId: string;
  passengerId: string;
};

type FundingNotificationInput = {
  passengerId: string;
  donorId?: string | null;
};

type ModerationNotificationInput = {
  recipientId: string;
  targetKind: 'TRIP' | 'QUESTION' | 'ANSWER' | 'HOUSING' | 'USER';
  outcome: 'REMOVED' | 'CLEARED' | 'RESTRICTED';
  link?: string | null;
  targetId?: string;
};

type ReminderPayload = {
  tripId?: unknown;
  bookingId?: unknown;
  role?: unknown;
};

const MODERATION_TEXT: Record<ModerationNotificationInput['outcome'], string> = {
  REMOVED: 'Paylaşımınız topluluk kuralları kapsamında yayından kaldırıldı.',
  CLEARED: 'İnceleme sonucunda içeriğinizle ilgili kısıtlama uygulanmadı.',
  RESTRICTED: 'Hesabınızla ilgili moderasyon incelemesi sonucunda geçici kısıtlama uygulandı.',
};

function formatRoute({ originCityName, destinationCityName }: RouteLabels): string {
  return `${originCityName} – ${destinationCityName}`;
}

function extractReminderKeys(payload: Prisma.JsonValue): string[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const data = payload as ReminderPayload;
  const keys: string[] = [];
  if (data.role === 'DRIVER' && typeof data.tripId === 'string') {
    keys.push(`DRIVER:${data.tripId}`);
  }
  if (data.role === 'PASSENGER') {
    if (typeof data.bookingId === 'string') keys.push(`PASSENGER_BOOKING:${data.bookingId}`);
    if (typeof data.tripId === 'string') keys.push(`PASSENGER_TRIP:${data.tripId}`);
  }
  return keys;
}

/**
 * Notify both the driver and passenger when a booking holds a seat.
 */
export async function notifyBookingCreated(db: DbClient, input: BookingNotificationInput) {
  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.driverId,
      kind: 'BOOKING',
      text: `${route} yolculuğunuz için yeni bir rezervasyon oluşturuldu.`,
      link: `/yolculuklar/${input.tripId}`,
      metadata: { tripId: input.tripId, bookingId: input.bookingId, role: 'DRIVER' },
    },
    db,
  );
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'BOOKING',
      text: `${route} yolculuğu için rezervasyonunuz oluşturuldu. Ödemeyi tamamlayın.`,
      link: '/yolculuklar/rezervasyonlarim',
      metadata: { tripId: input.tripId, bookingId: input.bookingId, role: 'PASSENGER' },
    },
    db,
  );
}

/**
 * Notify affected participants when a passenger cancels a booking.
 * Funded seats skip driver notifications so askıda bilet activity stays hidden from drivers.
 */
export async function notifyBookingCancelled(db: DbClient, input: BookingCancellationInput) {
  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'CANCELLATION',
      text: `${route} yolculuğundaki rezervasyonunuz iptal edildi.`,
      link: '/yolculuklar/rezervasyonlarim',
      metadata: { tripId: input.tripId, bookingId: input.bookingId, role: 'PASSENGER' },
    },
    db,
  );

  // Funded seats stay indistinguishable to drivers (databaseplan.md §5.G).
  if (input.isFundedSeat) return;

  await createNotification(
    {
      recipientId: input.driverId,
      kind: 'CANCELLATION',
      text: `${route} yolculuğunuzdaki bir rezervasyon yolcu tarafından iptal edildi.`,
      link: `/yolculuklar/${input.tripId}`,
      metadata: { tripId: input.tripId, bookingId: input.bookingId, role: 'DRIVER' },
    },
    db,
  );
}

/**
 * Notify each passenger whose booking was closed by a driver trip cancellation.
 */
export async function notifyTripCancelled(db: DbClient, input: TripCancellationInput) {
  const route = formatRoute(input);
  const recipients = [...new Set(input.passengerIds)].filter(id => id !== input.driverId);
  for (const recipientId of recipients) {
    await createNotification(
      {
        recipientId,
        kind: 'CANCELLATION',
        text: `${route} yolculuğu sürücü tarafından iptal edildi. Rezervasyonunuz sonlandırıldı.`,
        link: '/yolculuklar/rezervasyonlarim',
        metadata: { tripId: input.tripId, role: 'PASSENGER' },
      },
      db,
    );
  }
}

/**
 * Tell students whose open askıda bilet request closed because the driver cancelled the trip.
 * Only the requester is told; the text has their own route and no one else's identity.
 */
export async function notifyFundingRequestsCancelled(db: DbClient, input: FundingRequestsCancelledInput) {
  const route = formatRoute(input);
  for (const recipientId of new Set(input.recipientIds)) {
    await createNotification(
      {
        recipientId,
        kind: 'CANCELLATION',
        text: `${route} yolculuğu sürücü tarafından iptal edildi. Askıda bilet talebiniz kapatıldı.`,
        link: '/askida-bilet',
        metadata: { tripId: input.tripId, role: 'FUNDING_REQUESTER' },
      },
      db,
    );
  }
}

/**
 * Notify participants when a booking payment succeeds into HELD and confirms the seat.
 */
export async function notifyPaymentHeld(db: DbClient, input: PaymentHeldInput) {
  if (input.isFundedSeat) return;

  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'PAYMENT',
      text: `${route} yolculuğu ödemeniz alındı ve rezervasyonunuz onaylandı.`,
      link: '/yolculuklar/rezervasyonlarim',
      metadata: {
        paymentId: input.paymentId,
        bookingId: input.bookingId,
        tripId: input.tripId,
        role: 'PASSENGER',
      },
    },
    db,
  );
  await createNotification(
    {
      recipientId: input.driverId,
      kind: 'BOOKING',
      text: `${route} yolculuğunuzda bir yolcu koltuğu kesinleşti.`,
      link: `/yolculuklar/${input.tripId}`,
      metadata: {
        bookingId: input.bookingId,
        tripId: input.tripId,
        role: 'DRIVER',
      },
    },
    db,
  );
}

/**
 * Notify the passenger when a late payment was settled after expiry or cancellation.
 */
export async function notifyPaymentLateExpired(db: DbClient, input: PaymentLateExpiredInput) {
  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'PAYMENT',
      text: `${route} rezervasyon süreniz dolduğu için ödeme iade sürecine alındı.`,
      link: '/yolculuklar/rezervasyonlarim',
      metadata: {
        paymentId: input.paymentId,
        bookingId: input.bookingId,
        outcome: 'EXPIRED_REFUND',
      },
    },
    db,
  );
}

/**
 * Notify the driver when held trip earnings are released.
 */
export async function notifyPaymentReleased(
  db: DbClient,
  input: PaymentNotificationInput & { driverId: string },
) {
  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.driverId,
      kind: 'PAYMENT',
      text: `${route} yolculuğuna ait ödeme hesabınıza aktarıldı.`,
      link: `/yolculuklar/${input.tripId}`,
      metadata: {
        paymentId: input.paymentId,
        bookingId: input.bookingId,
        tripId: input.tripId,
        outcome: 'RELEASED',
      },
    },
    db,
  );
}

/**
 * Notify the passenger when a held booking payment is refunded.
 */
export async function notifyPaymentRefunded(
  db: DbClient,
  input: PaymentNotificationInput & { passengerId: string },
) {
  const route = formatRoute(input);
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'PAYMENT',
      text: `${route} rezervasyonunuza ait ödeme iade edildi.`,
      link: '/yolculuklar/rezervasyonlarim',
      metadata: {
        paymentId: input.paymentId,
        bookingId: input.bookingId,
        tripId: input.tripId,
        outcome: 'REFUNDED',
      },
    },
    db,
  );
}

/**
 * Send anonymous askıda bilet funding notifications without any trip, route, or identity metadata.
 */
export async function notifyAskidaBiletFunded(db: DbClient, input: FundingNotificationInput) {
  await createNotification(
    {
      recipientId: input.passengerId,
      kind: 'FUNDING',
      text: 'Askıda bilet desteğiniz onaylandı; koltuğunuz güvence altında.',
      link: '/yolculuklar/rezervasyonlarim',
    },
    db,
  );

  if (input.donorId && input.donorId !== input.passengerId) {
    await createNotification(
      {
        recipientId: input.donorId,
        kind: 'FUNDING',
        text: 'Bir öğrencinin askıda bilet talebine desteğiniz tamamlandı. Dayanışmanız için teşekkürler.',
        link: '/askida-bilet',
      },
      db,
    );
  }
}

/**
 * Tell a donor that their askıda bilet payment arrived after the seat hold ended, so it did not
 * fund the seat and is being refunded (WBS-13.1). No route, trip or identity: the donor never
 * learns which ride it was, and the recipient is not told anything.
 */
export async function notifyDonationLateExpired(db: DbClient, input: { donorId: string }) {
  await createNotification(
    {
      recipientId: input.donorId,
      kind: 'FUNDING',
      text: 'Askıda bilet ödemeniz koltuk ayırma süresi dolduktan sonra tamamlandı. Tutar kartınıza iade edilecek.',
      link: '/askida-bilet',
    },
    db,
  );
}

/**
 * Tell a donor that their askıda bilet payment was refunded (the seat or trip was cancelled, or
 * the payment came too late). Anonymous like every FUNDING notice.
 */
export async function notifyDonationRefunded(db: DbClient, input: { donorId: string }) {
  await createNotification(
    {
      recipientId: input.donorId,
      kind: 'FUNDING',
      text: 'Askıda bilet desteğiniz kartınıza iade edildi.',
      link: '/askida-bilet',
    },
    db,
  );
}

/**
 * Notify a user when moderation updates the status of their content or account.
 */
export async function notifyModerationAction(db: DbClient, input: ModerationNotificationInput) {
  await createNotification(
    {
      recipientId: input.recipientId,
      kind: 'MODERATION',
      text: MODERATION_TEXT[input.outcome],
      link: input.link ?? null,
      metadata: {
        targetKind: input.targetKind,
        outcome: input.outcome,
        ...(input.targetId ? { targetId: input.targetId } : {}),
      },
    },
    db,
  );
}

/**
 * Send deduplicated 24h ride-end confirmation reminders for published trips with confirmed bookings.
 */
export async function sendDueRideEndReminders(now = new Date(), db: DbClient = prisma) {
  const cutoff = new Date(now.getTime() - REMINDER_AFTER_HOURS * 3_600_000);
  const dueTrips = await db.trip.findMany({
    where: {
      status: 'PUBLISHED',
      departureAt: { lte: cutoff },
      bookings: { some: { status: 'CONFIRMED' } },
    },
    select: {
      id: true,
      driverId: true,
      originCity: { select: { name: true } },
      destinationCity: { select: { name: true } },
      bookings: {
        where: { status: 'CONFIRMED' },
        select: { id: true, passengerId: true },
      },
    },
  });

  if (!dueTrips.length) {
    return { tripCount: 0, sentCount: 0 };
  }

  const recipientIds = [...new Set(dueTrips.flatMap(t => [t.driverId, ...t.bookings.map(b => b.passengerId)]))];
  const existing = await db.notification.findMany({
    where: { kind: 'RIDE_REMINDER', recipientId: { in: recipientIds } },
    select: { recipientId: true, payload: true },
  });

  const sentKeys = new Set<string>();
  for (const row of existing) {
    for (const key of extractReminderKeys(row.payload)) {
      sentKeys.add(`${row.recipientId}:${key}`);
    }
  }

  let sentCount = 0;
  for (const trip of dueTrips) {
    const route = formatRoute({
      originCityName: trip.originCity.name,
      destinationCityName: trip.destinationCity.name,
    });

    const driverKey = `${trip.driverId}:DRIVER:${trip.id}`;
    if (!sentKeys.has(driverKey)) {
      await createNotification(
        {
          recipientId: trip.driverId,
          kind: 'RIDE_REMINDER',
          text: `${route} yolculuğunuzun kalkış saatinin üzerinden 24 saat geçti. Yolculuğu tamamladıysanız onaylayın.`,
          link: '/yolculuklar/benim',
          metadata: { tripId: trip.id, role: 'DRIVER' },
        },
        db,
      );
      sentKeys.add(driverKey);
      sentCount += 1;
    }

    for (const booking of trip.bookings) {
      const bookingKey = `${booking.passengerId}:PASSENGER_BOOKING:${booking.id}`;
      const tripKey = `${booking.passengerId}:PASSENGER_TRIP:${trip.id}`;
      if (sentKeys.has(bookingKey) || sentKeys.has(tripKey)) continue;

      await createNotification(
        {
          recipientId: booking.passengerId,
          kind: 'RIDE_REMINDER',
          text: `${route} yolculuğunuz tamamlandıysa lütfen rezervasyonlarım ekranından onaylayın.`,
          link: '/yolculuklar/rezervasyonlarim',
          metadata: { tripId: trip.id, bookingId: booking.id, role: 'PASSENGER' },
        },
        db,
      );
      sentKeys.add(bookingKey);
      sentKeys.add(tripKey);
      sentCount += 1;
    }
  }

  return { tripCount: dueTrips.length, sentCount };
}
