/**
 * Demo test data matching the live demo script (docs/DemoScript.md, WBS-32.2).
 *
 *   npm run db:seed:demo
 *
 * Deterministic UUIDs start at group 201 so they never collide with seed.ts (1-11)
 * or seed-mock.ts (101-111). All rows are inserted with `skipDuplicates: true`, so
 * re-running is safe and never mutates append-only `payment_ledger` rows.
 */
import { PrismaClient, type UserRole } from '@prisma/client';
import { hashPassword } from '../src/lib/passwords';

export const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD ?? 'ShareMaxxingDemo!2026';

const uid = (group: number, n: number): string =>
  `${group.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString().padStart(12, '0')}`;

const G = {
  user: 201,
  trip: 202,
  booking: 203,
  request: 204,
  payment: 205,
  ledger: 206,
  housing: 207,
  post: 208,
  notification: 209,
  moderation: 210,
  idem: 211,
} as const;

const HOUR = 3_600_000;

export type DemoAccountSpec = {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  bio: string;
  scenarioRole: string;
};

export const DEMO_ACCOUNTS: readonly DemoAccountSpec[] = [
  {
    id: uid(G.user, 1),
    email: 'elif.demo@itu.edu.tr',
    displayName: 'Elif Yılmaz',
    role: 'USER',
    bio: 'İTÜ Endüstri Mühendisliği öğrencisi',
    scenarioRole: 'Passenger (SC-01, SC-02/03, SC-09)',
  },
  {
    id: uid(G.user, 2),
    email: 'mert.demo@itu.edu.tr',
    displayName: 'Mert Kaya',
    role: 'USER',
    bio: 'İTÜ Makine Mühendisliği, hafta sonları İstanbul – Ankara yolculukları',
    scenarioRole: 'Driver (SC-02, SC-03)',
  },
  {
    id: uid(G.user, 3),
    email: 'zeynep.demo@itu.edu.tr',
    displayName: 'Zeynep Demir',
    role: 'USER',
    bio: 'İTÜ Mimarlık öğrencisi',
    scenarioRole: 'Askıda bilet requester (SC-04)',
  },
  {
    id: uid(G.user, 4),
    email: 'can.demo@itu.edu.tr',
    displayName: 'Can Öztürk',
    role: 'USER',
    bio: 'İTÜ Bilgisayar Mühendisliği öğrencisi ve dayanışma destekçisi',
    scenarioRole: 'Askıda bilet donor (SC-04)',
  },
  {
    id: uid(G.user, 5),
    email: 'deniz.demo@itu.edu.tr',
    displayName: 'Deniz Arslan',
    role: 'USER',
    bio: 'İTÜ Elektronik Mühendisliği öğrencisi, Ayazağa kampüsü',
    scenarioRole: 'Housing & forum student (SC-05, SC-06)',
  },
  {
    id: uid(G.user, 6),
    email: 'ayse.demo@itu.edu.tr',
    displayName: 'Ayşe Çelik',
    role: 'MODERATOR',
    bio: 'ShareMaxxing topluluk moderatörü',
    scenarioRole: 'Moderator (SC-07)',
  },
  {
    id: uid(G.user, 7),
    email: 'burak.demo@itu.edu.tr',
    displayName: 'Burak Şahin',
    role: 'ADMIN',
    bio: 'ShareMaxxing platform yöneticisi',
    scenarioRole: 'Admin (SC-08)',
  },
] as const;

export const DEMO_IDS = {
  users: {
    elif: DEMO_ACCOUNTS[0].id,
    mert: DEMO_ACCOUNTS[1].id,
    zeynep: DEMO_ACCOUNTS[2].id,
    can: DEMO_ACCOUNTS[3].id,
    deniz: DEMO_ACCOUNTS[4].id,
    ayse: DEMO_ACCOUNTS[5].id,
    burak: DEMO_ACCOUNTS[6].id,
  },
  trips: {
    openAnkara: uid(G.trip, 1),
    fullAnkara: uid(G.trip, 2),
    pastIzmir: uid(G.trip, 3),
    futureBursa: uid(G.trip, 4),
    completedEskisehir: uid(G.trip, 5),
  },
  bookings: {
    openAnkaraDeniz: uid(G.booking, 1),
    fullAnkaraCan: uid(G.booking, 2),
    pastIzmirElif: uid(G.booking, 3),
    completedEskisehirElif: uid(G.booking, 4),
  },
  sponsorshipRequests: {
    bursaZeynepOpen: uid(G.request, 1),
  },
  payments: {
    openAnkaraDeniz: uid(G.payment, 1),
    fullAnkaraCan: uid(G.payment, 2),
    pastIzmirElif: uid(G.payment, 3),
    completedEskisehirElif: uid(G.payment, 4),
  },
  housing: {
    sariyerHaveRoomMert: uid(G.housing, 1),
    sariyerHaveRoomCan: uid(G.housing, 2),
    sariyerNeedRoomDeniz: uid(G.housing, 3),
    besiktasHaveRoomElif: uid(G.housing, 4),
  },
  forumPosts: {
    cafeteriaQuestion: uid(G.post, 1),
    courseQuestion: uid(G.post, 2),
    transportQuestion: uid(G.post, 3),
    cafeteriaAnswerMert: uid(G.post, 4),
    cafeteriaAnswerElif: uid(G.post, 5),
  },
  notifications: [
    uid(G.notification, 1),
    uid(G.notification, 2),
    uid(G.notification, 3),
    uid(G.notification, 4),
    uid(G.notification, 5),
  ] as const,
  moderationCases: [
    uid(G.moderation, 1),
    uid(G.moderation, 2),
    uid(G.moderation, 3),
  ] as const,
} as const;

export type SeedDemoTally = Record<string, { inserted: number; total: number }>;

export async function seedDemo(prisma: PrismaClient): Promise<SeedDemoTally> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED_IN_PRODUCTION !== 'true') {
    throw new Error(
      'Refusing to run demo seed when NODE_ENV=production. Set ALLOW_DEMO_SEED_IN_PRODUCTION=true if intentional.',
    );
  }

  const [cityCount, districts, categories] = await Promise.all([
    prisma.city.count(),
    prisma.istanbulDistrict.findMany({ select: { id: true, name: true } }),
    prisma.forumCategory.findMany({ select: { id: true, code: true } }),
  ]);
  if (cityCount !== 81 || districts.length === 0 || categories.length === 0) {
    throw new Error('Lookup data is missing. Run `npm run db:setup` or `npm run db:migrate` before seeding demo data.');
  }

  const findDistrictId = (name: string): string => {
    const match = districts.find(item => item.name === name);
    if (!match) throw new Error(`Unknown district: ${name}`);
    return match.id;
  };
  const findCategoryId = (code: string): string => {
    const match = categories.find(item => item.code === code);
    if (!match) throw new Error(`Unknown forum category: ${code}`);
    return match.id;
  };

  const now = Date.now();
  const at = (hoursFromNow: number): Date => new Date(now + hoursFromNow * HOUR);
  const tally: SeedDemoTally = {};
  const record = (table: string, res: { count: number }, total: number): void => {
    tally[table] = { inserted: res.count, total };
  };

  // 1) Demo users with live scrypt password hashes compatible with /api/auth/login.
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const userRows = DEMO_ACCOUNTS.map(account => ({
    id: account.id,
    email: account.email,
    passwordHash,
    displayName: account.displayName,
    bio: account.bio,
    role: account.role,
    emailVerifiedAt: at(-24 * 60),
    createdAt: at(-24 * 60),
  }));
  record('users', await prisma.user.createMany({ data: userRows, skipDuplicates: true }), userRows.length);

  // 2) Trips covering Blocks 1-4 (open, full, past unconfirmed, future Bursa, completed Eskişehir).
  const tripRows = [
    {
      id: DEMO_IDS.trips.openAnkara,
      driverId: DEMO_IDS.users.mert,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: at(48),
      seatCapacity: 3,
      priceMinor: 25000n,
      description: 'Maslak çıkışlı İstanbul – Ankara yolculuğu. İki boş koltuk var.',
      contactDetails: 'WhatsApp: 0555 201 00 01',
      status: 'PUBLISHED' as const,
      createdAt: at(-72),
    },
    {
      id: DEMO_IDS.trips.fullAnkara,
      driverId: DEMO_IDS.users.mert,
      originCityCode: 34,
      destinationCityCode: 6,
      departureAt: at(54),
      seatCapacity: 1,
      priceMinor: 28000n,
      description: 'Bekleme listesi senaryosu için tüm koltukları dolu Ankara yolculuğu.',
      contactDetails: 'WhatsApp: 0555 201 00 01',
      status: 'PUBLISHED' as const,
      createdAt: at(-70),
    },
    {
      id: DEMO_IDS.trips.pastIzmir,
      driverId: DEMO_IDS.users.mert,
      originCityCode: 34,
      destinationCityCode: 35,
      departureAt: at(-4),
      seatCapacity: 2,
      priceMinor: 35000n,
      description: 'Tamamlanma onayı bekleyen İstanbul – İzmir yolculuğu.',
      contactDetails: null,
      status: 'PUBLISHED' as const,
      createdAt: at(-96),
    },
    {
      id: DEMO_IDS.trips.futureBursa,
      driverId: DEMO_IDS.users.mert,
      originCityCode: 34,
      destinationCityCode: 16,
      departureAt: at(72),
      seatCapacity: 3,
      priceMinor: 18000n,
      description: 'Askıda bilet desteği için uygun İstanbul – Bursa yolculuğu.',
      contactDetails: 'Telegram: @mertdemo',
      status: 'PUBLISHED' as const,
      createdAt: at(-48),
    },
    {
      id: DEMO_IDS.trips.completedEskisehir,
      driverId: DEMO_IDS.users.mert,
      originCityCode: 26,
      destinationCityCode: 34,
      departureAt: at(-72),
      seatCapacity: 2,
      priceMinor: 20000n,
      description: 'Her iki tarafça onaylanmış Eskişehir – İstanbul yolculuğu.',
      contactDetails: null,
      status: 'COMPLETED' as const,
      driverCompletedAt: at(-68),
      createdAt: at(-120),
    },
  ];
  record('trips', await prisma.trip.createMany({ data: tripRows, skipDuplicates: true }), tripRows.length);

  // 3) Bookings with createdAt < reservationExpiresAt (bookings_expiry_chk).
  const bookingRows = [
    {
      id: DEMO_IDS.bookings.openAnkaraDeniz,
      tripId: DEMO_IDS.trips.openAnkara,
      passengerId: DEMO_IDS.users.deniz,
      priceMinor: 25000n,
      status: 'CONFIRMED' as const,
      createdAt: at(-12),
      reservationExpiresAt: at(-11),
    },
    {
      id: DEMO_IDS.bookings.fullAnkaraCan,
      tripId: DEMO_IDS.trips.fullAnkara,
      passengerId: DEMO_IDS.users.can,
      priceMinor: 28000n,
      status: 'CONFIRMED' as const,
      createdAt: at(-10),
      reservationExpiresAt: at(-9),
    },
    {
      id: DEMO_IDS.bookings.pastIzmirElif,
      tripId: DEMO_IDS.trips.pastIzmir,
      passengerId: DEMO_IDS.users.elif,
      priceMinor: 35000n,
      status: 'CONFIRMED' as const,
      createdAt: at(-20),
      reservationExpiresAt: at(-19),
    },
    {
      id: DEMO_IDS.bookings.completedEskisehirElif,
      tripId: DEMO_IDS.trips.completedEskisehir,
      passengerId: DEMO_IDS.users.elif,
      priceMinor: 20000n,
      status: 'COMPLETED' as const,
      createdAt: at(-96),
      reservationExpiresAt: at(-95),
      passengerCompletedAt: at(-68),
      completedAt: at(-67),
    },
  ];
  record('bookings', await prisma.booking.createMany({ data: bookingRows, skipDuplicates: true }), bookingRows.length);

  // 4) Pre-seeded OPEN askıda bilet request for Zeynep on future Bursa trip (expiresAt > createdAt).
  const sponsorshipRows = [
    {
      id: DEMO_IDS.sponsorshipRequests.bursaZeynepOpen,
      tripId: DEMO_IDS.trips.futureBursa,
      recipientId: DEMO_IDS.users.zeynep,
      amountMinor: 18000n,
      status: 'OPEN' as const,
      createdAt: at(-6),
      expiresAt: at(72),
    },
  ];
  record(
    'sponsorship_requests',
    await prisma.sponsorshipRequest.createMany({ data: sponsorshipRows, skipDuplicates: true }),
    sponsorshipRows.length,
  );

  // 5) Payments and append-only ledger entries matching every payment's held/released balance.
  const paymentRows = [
    {
      id: DEMO_IDS.payments.openAnkaraDeniz,
      bookingId: DEMO_IDS.bookings.openAnkaraDeniz,
      payerId: DEMO_IDS.users.deniz,
      amountMinor: 25000n,
      providerPaymentId: 'demo-payment-01',
      providerTransactionId: 'demo-item-01',
      idempotencyKey: uid(G.idem, 1),
      status: 'HELD' as const,
      heldAt: at(-11),
      createdAt: at(-12),
    },
    {
      id: DEMO_IDS.payments.fullAnkaraCan,
      bookingId: DEMO_IDS.bookings.fullAnkaraCan,
      payerId: DEMO_IDS.users.can,
      amountMinor: 28000n,
      providerPaymentId: 'demo-payment-02',
      providerTransactionId: 'demo-item-02',
      idempotencyKey: uid(G.idem, 2),
      status: 'HELD' as const,
      heldAt: at(-9),
      createdAt: at(-10),
    },
    {
      id: DEMO_IDS.payments.pastIzmirElif,
      bookingId: DEMO_IDS.bookings.pastIzmirElif,
      payerId: DEMO_IDS.users.elif,
      amountMinor: 35000n,
      providerPaymentId: 'demo-payment-03',
      providerTransactionId: 'demo-item-03',
      idempotencyKey: uid(G.idem, 3),
      status: 'HELD' as const,
      heldAt: at(-19),
      createdAt: at(-20),
    },
    {
      id: DEMO_IDS.payments.completedEskisehirElif,
      bookingId: DEMO_IDS.bookings.completedEskisehirElif,
      payerId: DEMO_IDS.users.elif,
      amountMinor: 20000n,
      providerPaymentId: 'demo-payment-04',
      providerTransactionId: 'demo-item-04',
      idempotencyKey: uid(G.idem, 4),
      status: 'RELEASED' as const,
      heldAt: at(-95),
      releasedAt: at(-67),
      createdAt: at(-96),
    },
  ];
  record('payments', await prisma.payment.createMany({ data: paymentRows, skipDuplicates: true }), paymentRows.length);

  const ledgerRows: {
    id: string;
    paymentId: string;
    eventType: 'PAYMENT' | 'HOLD' | 'RELEASE';
    amountMinor: bigint;
    createdAt: Date;
  }[] = [
    { id: uid(G.ledger, 1), paymentId: DEMO_IDS.payments.openAnkaraDeniz, eventType: 'PAYMENT', amountMinor: 25000n, createdAt: at(-11) },
    { id: uid(G.ledger, 2), paymentId: DEMO_IDS.payments.openAnkaraDeniz, eventType: 'HOLD', amountMinor: 25000n, createdAt: at(-11) },
    { id: uid(G.ledger, 3), paymentId: DEMO_IDS.payments.fullAnkaraCan, eventType: 'PAYMENT', amountMinor: 28000n, createdAt: at(-9) },
    { id: uid(G.ledger, 4), paymentId: DEMO_IDS.payments.fullAnkaraCan, eventType: 'HOLD', amountMinor: 28000n, createdAt: at(-9) },
    { id: uid(G.ledger, 5), paymentId: DEMO_IDS.payments.pastIzmirElif, eventType: 'PAYMENT', amountMinor: 35000n, createdAt: at(-19) },
    { id: uid(G.ledger, 6), paymentId: DEMO_IDS.payments.pastIzmirElif, eventType: 'HOLD', amountMinor: 35000n, createdAt: at(-19) },
    { id: uid(G.ledger, 7), paymentId: DEMO_IDS.payments.completedEskisehirElif, eventType: 'PAYMENT', amountMinor: 20000n, createdAt: at(-95) },
    { id: uid(G.ledger, 8), paymentId: DEMO_IDS.payments.completedEskisehirElif, eventType: 'HOLD', amountMinor: 20000n, createdAt: at(-95) },
    { id: uid(G.ledger, 9), paymentId: DEMO_IDS.payments.completedEskisehirElif, eventType: 'RELEASE', amountMinor: 20000n, createdAt: at(-67) },
  ];
  record('payment_ledger', await prisma.paymentLedgerEntry.createMany({ data: ledgerRows, skipDuplicates: true }), ledgerRows.length);

  // 6) Mutual revealed ratings on the completed Eskişehir ride so Mert shows a public rating.
  const ratingRows = [
    {
      bookingId: DEMO_IDS.bookings.completedEskisehirElif,
      direction: 'PASSENGER_TO_DRIVER' as const,
      score: 5,
      review: 'Zamanında ve çok güvenli bir yolculuktu, teşekkürler.',
      createdAt: at(-66),
    },
    {
      bookingId: DEMO_IDS.bookings.completedEskisehirElif,
      direction: 'DRIVER_TO_PASSENGER' as const,
      score: 5,
      review: 'Dakik ve iletişimi çok iyi bir yolcu.',
      createdAt: at(-65),
    },
  ];
  record('ride_ratings', await prisma.rideRating.createMany({ data: ratingRows, skipDuplicates: true }), ratingRows.length);

  // 7) Housing listings for Block 5 (Sarıyer HAVE_ROOM/NEED_ROOM + Beşiktaş comparison).
  const sariyerId = findDistrictId('Sarıyer');
  const besiktasId = findDistrictId('Beşiktaş');
  const housingRows = [
    {
      id: DEMO_IDS.housing.sariyerHaveRoomMert,
      authorId: DEMO_IDS.users.mert,
      districtId: sariyerId,
      listingType: 'HAVE_ROOM' as const,
      title: 'Sarıyer Merkezde İTÜ’lü Ev Arkadaşı Arıyorum',
      description: 'Ayazağa kampüsüne tek otobüsle 15 dakika mesafede, 2+1 dairede boş oda.',
      contactDetails: 'Telegram: @mertdemo',
      status: 'ACTIVE' as const,
      createdAt: at(-36),
    },
    {
      id: DEMO_IDS.housing.sariyerHaveRoomCan,
      authorId: DEMO_IDS.users.can,
      districtId: sariyerId,
      listingType: 'HAVE_ROOM' as const,
      title: 'Maslak Metro Yakını Sarıyer’de Kiralık Oda',
      description: 'Sessiz ve düzenli çalışma ortamına sahip evde tek kişilik aydınlık oda.',
      contactDetails: 'E-posta: can.demo@itu.edu.tr',
      status: 'ACTIVE' as const,
      createdAt: at(-24),
    },
    {
      id: DEMO_IDS.housing.sariyerNeedRoomDeniz,
      authorId: DEMO_IDS.users.deniz,
      districtId: sariyerId,
      listingType: 'NEED_ROOM' as const,
      title: 'Ayazağa Kampüsü Yakını Sarıyer’de Oda Arıyorum',
      description: 'Güz dönemi için Sarıyer veya Maslak çevresinde paylaşımlı ev arıyorum.',
      contactDetails: 'E-posta: deniz.demo@itu.edu.tr',
      status: 'ACTIVE' as const,
      createdAt: at(-18),
    },
    {
      id: DEMO_IDS.housing.besiktasHaveRoomElif,
      authorId: DEMO_IDS.users.elif,
      districtId: besiktasId,
      listingType: 'HAVE_ROOM' as const,
      title: 'Beşiktaş Çarşıda Paylaşımlı Evde Tek Oda',
      description: 'Vapur ve metro duraklarına yürüme mesafesinde eşyalı oda.',
      contactDetails: null,
      status: 'ACTIVE' as const,
      createdAt: at(-12),
    },
  ];
  record('housing_listings', await prisma.housingListing.createMany({ data: housingRows, skipDuplicates: true }), housingRows.length);

  // 8) Forum Q&A covering Block 5 ("cumartesi" keyword + cafeteria/course/transport).
  const cafeteriaCategoryId = findCategoryId('CAFETERIA');
  const courseCategoryId = findCategoryId('COURSE');
  const transportCategoryId = findCategoryId('TRANSPORT');
  const forumRows = [
    {
      id: DEMO_IDS.forumPosts.cafeteriaQuestion,
      authorId: DEMO_IDS.users.deniz,
      kind: 'QUESTION' as const,
      categoryId: cafeteriaCategoryId,
      title: 'Yemekhane cumartesi günleri açık mı?',
      body: 'Hafta sonu Ayazağa yemekhanesi cumartesi öğle servisi veriyorsa gitmek istiyorum, bilgisi olan var mı?',
      createdAt: at(-30),
    },
    {
      id: DEMO_IDS.forumPosts.courseQuestion,
      authorId: DEMO_IDS.users.elif,
      kind: 'QUESTION' as const,
      categoryId: courseCategoryId,
      title: 'BLG411E proje sunumu için hazırlık önerileri',
      body: 'Demo günü öncesi hangi akışları ve test senaryolarını önceliklendirmeliyiz?',
      createdAt: at(-20),
    },
    {
      id: DEMO_IDS.forumPosts.transportQuestion,
      authorId: DEMO_IDS.users.mert,
      kind: 'QUESTION' as const,
      categoryId: transportCategoryId,
      title: 'Sabah M2 metro yoğunluğu hangi saatte azalıyor?',
      body: 'İTÜ Ayazağa durağına 08.30 dersi için en rahat kaçta binmeli?',
      createdAt: at(-10),
    },
    {
      id: DEMO_IDS.forumPosts.cafeteriaAnswerMert,
      authorId: DEMO_IDS.users.mert,
      kind: 'ANSWER' as const,
      parentPostId: DEMO_IDS.forumPosts.cafeteriaQuestion,
      body: 'Cumartesi günleri sadece merkezi yemekhanede kısıtlı saatlerde servis oluyor.',
      createdAt: at(-28),
    },
    {
      id: DEMO_IDS.forumPosts.cafeteriaAnswerElif,
      authorId: DEMO_IDS.users.elif,
      kind: 'ANSWER' as const,
      parentPostId: DEMO_IDS.forumPosts.cafeteriaQuestion,
      body: 'Geçen cumartesi 12.00-14.00 arası açıktı, öğrenci kartıyla giriş yapılabiliyor.',
      createdAt: at(-26),
    },
  ];
  record('forum_posts', await prisma.forumPost.createMany({ data: forumRows, skipDuplicates: true }), forumRows.length);

  // 9) Notifications with display-safe { text, link } payloads and anonymous FUNDING entry.
  const notificationRows = [
    {
      id: DEMO_IDS.notifications[0],
      recipientId: DEMO_IDS.users.elif,
      kind: 'BOOKING' as const,
      payload: {
        text: 'İstanbul – İzmir yolculuğu için rezervasyonunuz onaylandı.',
        link: '/yolculuklar/rezervasyonlarim',
      },
      createdAt: at(-18),
    },
    {
      id: DEMO_IDS.notifications[1],
      recipientId: DEMO_IDS.users.mert,
      kind: 'BOOKING' as const,
      payload: {
        text: 'İstanbul – Ankara yolculuğunuz için yeni bir rezervasyon oluşturuldu.',
        link: `/yolculuklar/${DEMO_IDS.trips.openAnkara}`,
      },
      createdAt: at(-11),
    },
    {
      id: DEMO_IDS.notifications[2],
      recipientId: DEMO_IDS.users.deniz,
      kind: 'FORUM_REPLY' as const,
      payload: {
        text: 'Sorunuza yeni bir yanıt geldi.',
        link: `/forum/${DEMO_IDS.forumPosts.cafeteriaQuestion}`,
      },
      createdAt: at(-26),
    },
    {
      id: DEMO_IDS.notifications[3],
      recipientId: DEMO_IDS.users.zeynep,
      kind: 'FUNDING' as const,
      payload: {
        text: 'Askıda bilet talebiniz havuzda yayına alındı.',
        link: '/askida-bilet',
      },
      createdAt: at(-6),
    },
    {
      id: DEMO_IDS.notifications[4],
      recipientId: DEMO_IDS.users.elif,
      kind: 'PAYMENT' as const,
      payload: {
        text: 'İstanbul – İzmir rezervasyon ödemeniz güvence hesabına alındı.',
        link: '/yolculuklar/rezervasyonlarim',
      },
      readAt: at(-15),
      createdAt: at(-19),
    },
  ];
  record('notifications', await prisma.notification.createMany({ data: notificationRows, skipDuplicates: true }), notificationRows.length);

  // 10) Moderation cases (1 active USER report, 1 active AI flag, 1 solved case) for Block 6.
  const moderationRows = [
    {
      id: DEMO_IDS.moderationCases[0],
      source: 'USER' as const,
      reporterId: DEMO_IDS.users.elif,
      targetPostId: DEMO_IDS.forumPosts.transportQuestion,
      reason: 'Ulaşım başlığında güncel olmayan saat bilgisi bildirildi.',
      status: 'ACTIVE' as const,
      createdAt: at(-8),
    },
    {
      id: DEMO_IDS.moderationCases[1],
      source: 'AI' as const,
      targetHousingId: DEMO_IDS.housing.besiktasHaveRoomElif,
      reason: 'İlan açıklamasında ek doğrulama gerektiren ifade tespit edildi.',
      aiModel: 'demo-moderation-v1',
      aiScore: '0.8900',
      status: 'ACTIVE' as const,
      createdAt: at(-7),
    },
    {
      id: DEMO_IDS.moderationCases[2],
      source: 'USER' as const,
      reporterId: DEMO_IDS.users.deniz,
      targetPostId: DEMO_IDS.forumPosts.courseQuestion,
      reason: 'Spam şüphesi bildirimi',
      status: 'SOLVED' as const,
      reviewedById: DEMO_IDS.users.ayse,
      resolution: 'DISMISSED' as const,
      resolutionNote: 'Topluluk kurallarına uygun içerik.',
      resolvedAt: at(-2),
      createdAt: at(-16),
    },
  ];
  record('moderation_cases', await prisma.moderationCase.createMany({ data: moderationRows, skipDuplicates: true }), moderationRows.length);

  return tally;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    const tally = await seedDemo(prisma);
    console.log('Demo seed completed (inserted / defined):');
    for (const [table, { inserted, total }] of Object.entries(tally)) {
      console.log(`  ${table.padEnd(24)} ${inserted} / ${total}`);
    }
    console.log(`\nDemo accounts password: ${DEMO_PASSWORD}`);
    for (const account of DEMO_ACCOUNTS) {
      console.log(`  - ${account.email} (${account.displayName}, ${account.role}) — ${account.scenarioRole}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(error);
    process.exit(1);
  });
}
