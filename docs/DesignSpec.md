# Software Engineering: Design Specification

## Cover Page

| Field | Details |
|---|---|
| Course | BLG 411E Software Engineering |
| Report name | Design Specification |
| Project title | İTÜ ShareMaxxing |
| Group name / number | The Goys |
| Group members | Mehmet Fuat Karakaya (150230084), Ege Demir (150220007), Alperen Akbaş (150220078), Bünyamin İbrahim Kalaycı (150230030), Egemen Çevik (150220012) |
| Instructors | Tolga Ovatman, Ayşe Tosun Kühn |
| Submission date | 2026-12-19 |
| Document version | 1.0 |

## Change Log

Task (`T-##`), deliverable (`D-##`), and WBS (`WBS-#.#`) identifiers match Project Plan v1.2. Requirement (`FR-##`, `NFR-##`), user type (`UT-##`), and use case (`UC-##`) identifiers match Requirements Analysis v2.0.

| Version | Date | Author(s) | Section(s) affected | Change type | Description of change |
|---|---|---|---|---|---|
| 1.0 | 2026-12-19 | All members | All | Added | Initial Design Specification covering system architecture, eight components (`CMP-01` to `CMP-08`), class diagrams, sequence diagrams for `UC-01` to `UC-19`, and updated DFDs. |

## 1. Introduction

İTÜ ShareMaxxing is a web platform for verified `@itu.edu.tr` students. Drivers and passengers share intercity rides to and from İstanbul, pay through iyzico sandbox while funds stay held until trip completion, request or fund anonymous *askıda bilet* seats, list İstanbul rooms, and use a six-category campus forum with AI-assisted moderation.

This specification maps Requirements Analysis v2.0 (`FR-01` to `FR-43`, `NFR-01` to `NFR-11`, `UC-01` to `UC-19`) and Project Plan v1.2 (`T-01` to `T-34`) to a three-tier TypeScript design: a React 18 SPA (`frontend/`), an Express REST API on Node 22 (`backend/`), and PostgreSQL 16 managed with Prisma migrations, SQL constraints, triggers, and views.

## 2. System Architecture

### 2.1 System Architecture Diagram

```mermaid
flowchart LR
    Actors["Users (UT-01..UT-04)"]

    subgraph System["İTÜ ShareMaxxing"]
        FE["CMP-01: React SPA (Render)"]
        BE["Express API (Render, Node 22)"]
        DB[("PostgreSQL 16 (Neon)")]
    end

    IYZ["UT-05: iyzico Sandbox"]
    MAIL["UT-06: SMTP Relay"]
    AI["UT-07: AI Provider"]

    Actors -->|"HTTPS UI"| FE
    FE -->|"HTTPS JSON + JWT"| BE
    BE -->|"JSON"| FE
    BE -->|"SQL / Prisma"| DB
    DB -->|"Rows & views"| BE
    BE <-->|"Checkout & refunds"| IYZ
    Actors -.->|"Hosted card entry"| IYZ
    BE -->|"SMTP TLS 2525"| MAIL
    BE <-->|"Moderation & embeddings"| AI
```

#### Internal Components

The system runs in three tiers. Render serves the Vite-built React frontend (`sharemaxxing-web`) over HTTPS in Turkish across mobile and desktop viewports (`NFR-05`). A Render Node 22 web service (`sharemaxxing-api`) handles request validation, JWT auth, role checks, domain rules, and external API calls. Neon hosts the PostgreSQL 16 database containing 19 tables, partial unique indexes, an append-only ledger trigger, and two views (`revealed_ride_ratings` and `payment_reconciliation`).

#### External Components

Three outside services integrate with the backend. iyzico Sandbox (`UT-05`) hosts card entry, executes sandbox charges, sends payment callbacks, and processes refunds (`FR-19`, `FR-20`). An SMTP relay on TLS port 2525 (`UT-06`) sends 10-minute verification codes because Render's free tier blocks ports 25, 465, and 587 (`FR-02`). An OpenAI-compatible AI provider (`UT-07`) runs asynchronous content moderation checks and produces forum search embeddings (`FR-37`, `FR-40`).

#### System Architecture Notes

The browser talks to `/api/*` with `Authorization: Bearer <jwt>`. Express checks `FRONTEND_ORIGIN` via CORS, caps JSON bodies at `16kb`, and verifies the caller's `ACTIVE` and `emailVerifiedAt` status in PostgreSQL on every protected request (`NFR-01`). During payment, the browser redirects to iyzico's hosted page so card data never hits ShareMaxxing servers; iyzico posts the checkout token back to the API callback. Mail and AI credentials live only in backend environment variables (`VITE_*` holds no secrets).

#### Architectural Decisions and Constraints

1. Single PostgreSQL database with row locks (`NFR-04`, `NFR-06`): Seat holds, waitlist offers, *askıda bilet* funding, and payment callbacks update several tables together. Running one Express API against one PostgreSQL instance lets services acquire `SELECT ... FOR UPDATE` locks inside ACID transactions.
2. Append-only ledger and integer money (`FR-25`, `NFR-06`): A database trigger blocks `UPDATE` and `DELETE` on `payment_ledger`, and all prices use integer kuruş (`BIGINT`) to avoid rounding errors.
3. Server-enforced anonymity (`FR-24`, `NFR-07`): Drivers never receive funded booking rows (`sponsorship_request_id IS NOT NULL`), the funding pool sends only ID, amount, and creation date, and public profiles omit email addresses.
4. Fail-open AI moderation (`NFR-10`): New forum posts and room listings save to PostgreSQL first. AI checks run asynchronously; outages queue an `AI_UNAVAILABLE` moderation case while the content stays visible.
5. Free-tier hosting limits (`NFR-09`): Render's free API sleeps after 15 idle minutes and takes roughly one minute to wake. GitHub Actions CI blocks automatic deployment on failed checks (`NFR-08`).

### 2.2 Component (Package) Diagram

```mermaid
flowchart TB
    CMP01["CMP-01: Web Frontend"]

    subgraph Backend["Express Backend (backend/src/app.ts)"]
        ENTRY["Express Router & Auth Middleware"]
        CMP02["CMP-02: Auth & Profiles"]
        CMP03["CMP-03: Trips, Bookings, Waitlist, Completion"]
        CMP04["CMP-04: Payments, Ledger & Askida Bilet"]
        CMP05["CMP-05: Ride History, Ratings & No-Shows"]
        CMP06["CMP-06: Housing & Forum"]
        CMP07["CMP-07: Notifications"]
        CMP08["CMP-08: AI, Reports, Moderation & Admin"]
    end

    DB[("PostgreSQL 16")]
    IYZ["iyzico Sandbox"]
    MAIL["SMTP Relay"]
    AI["AI Provider"]

    CMP01 --> ENTRY
    ENTRY --> CMP02 & CMP03 & CMP04 & CMP05 & CMP06 & CMP07 & CMP08
    CMP02 --> MAIL
    CMP03 --> CMP04 & CMP07
    CMP04 --> IYZ & CMP07
    CMP06 --> CMP07 & CMP08
    CMP08 --> CMP07 & AI
    CMP02 & CMP03 & CMP04 & CMP05 & CMP06 & CMP07 & CMP08 --> DB
```

#### Component Diagram Notes

`createApp()` in `backend/src/app.ts` mounts all domain routers behind `authenticate` (plus `requireModerator` or `requireAdmin` on staff routes) and finishes with one `errorHandler` returning `{ error: { code, message } }`. Cross-module calls stay one-way: `CMP-03` calls `CMP-04` for refunds and payment releases, `CMP-06` triggers `CMP-08` for AI checks and embeddings, and domain services emit alerts through `CMP-07`. All backend components share one Prisma client (`backend/src/lib/prisma.ts`).

#### Component and Service Responsibilities

| Component ID | Package path | Responsibilities | Related FR / WBS IDs |
|---|---|---|---|
| `CMP-01` | `frontend/src/` | Turkish React SPA, shared layout, role route guards, forms, `contentRequest` client. | `FR-01` to `FR-43`; `WBS-1.3`, `2.3`, `3.2`, `4.2`, `5.2`, `6.2`, `7.2`, `8.2`, `10.3`, `12.2`, `13.2`, `16.2`, `18.2`, `19.2`, `22.3`, `23.3`, `25.2`, `26.1`, `26.2` |
| `CMP-02` | `backend/src/auth/`, `profiles/` | `@itu.edu.tr` sign-up, bcrypt hashing, 10-minute verification codes, JWT login, `authenticate`/`requireRole`, profile edits, public profile stats. | `FR-01` to `FR-05`; `WBS-1.1`, `1.2`, `2.1`, `2.2`, `3.1` |
| `CMP-03` | `backend/src/trips/`, `bookings/`, `waitlist/`, `completion/` | Trip CRUD with İstanbul rule and edit freeze, trip search, 15-minute seat holds, cancellations, 6-hour waitlist offers, two-sided and 48-hour ride completion. | `FR-07` to `FR-18`; `WBS-5.1`, `6.1`, `7.1`, `8.1`, `9.1` |
| `CMP-04` | `backend/src/payments/`, `funding/` | `PaymentProvider` adapter (`iyzico` and local fake), hosted checkout, idempotent callbacks, release, refunds, append-only ledger, reconciliation, *askıda bilet* requests and donations. | `FR-19` to `FR-25`; `WBS-10.1`, `10.2`, `11.1`, `12.1`, `13.1`, `14.1` |
| `CMP-05` | `backend/src/rides/`, `ratings/` | Driver and passenger ride history (funded bookings hidden from drivers), two-way blind ratings (`revealed_ride_ratings`), pending ratings, record-only no-shows. | `FR-26` to `FR-28`; `WBS-15.1`, `16.1` |
| `CMP-06` | `backend/src/housing/`, `forum/` | İstanbul district room listings, six-category campus forum, keyword search, optional embedding-based AI forum search. | `FR-30` to `FR-37`; `WBS-18.1`, `19.1`, `21.1`, `23.2` |
| `CMP-07` | `backend/src/notifications/` | Transactional event notifications, unread badge count, paginated inbox, mark-read actions. | `FR-38`, `FR-39`; `WBS-22.1`, `22.2` |
| `CMP-08` | `backend/src/ai/`, `content/review.ts`, `reports/`, `moderation/`, `admin/` | OpenAI-compatible client (`chatJson`, `embed`), fail-open AI review, user reports, moderation queue and actions, user role management, ledger-backed admin overview. | `FR-29`, `FR-40` to `FR-43`; `WBS-17.1`, `23.1`, `24.1`, `25.1`, `26.1`, `26.2` |

## 3. Low Level Design

### 3.1 Class Diagrams

Each backend module combines an Express router, validation helpers, service functions, and Prisma entity models. One class diagram is given for each of the eight components.

#### 3.1.1 CMP-01: Web Frontend

```mermaid
classDiagram
    class AppRoutes {
        +render(): Element
    }
    class SessionStore {
        -storageKey: string
        -session: StudentSession
        +useStudentSession(): StudentSession
        +signIn(email, pw): StudentSession
        +clearStudentSession(): void
        +contentRequest(path, init): T
    }
    class ResourceHooks {
        +useResource(path): ResourceState
        +useAction(): ActionState
    }
    class RoleGuard {
        +allowedRoles: StudentRole[]
        +render(): Element
    }
    class FeaturePages {
        +AuthPages()
        +TripsAndBookings()
        +FundingPages()
        +RideHistoryScreen()
        +HousingAndForum()
        +ProfilePage()
        +ModerationAndAdmin()
    }
    class NotificationBell {
        -unreadCount: number
        +markRead(id): void
        +markAllRead(): void
    }

    AppRoutes --> RoleGuard
    AppRoutes --> FeaturePages : mounts 1..*
    AppRoutes --> NotificationBell
    FeaturePages --> ResourceHooks
    ResourceHooks --> SessionStore
    RoleGuard --> SessionStore
    NotificationBell --> SessionStore
```

`AppRoutes` mounts public auth views, student screens, and role-guarded routes (`/moderasyon`, `/yonetim`). `SessionStore` saves the JWT in `localStorage`, sends `Bearer` tokens through `contentRequest`, and clears the session on logout or `401`.

#### 3.1.2 CMP-02: Accounts, Auth and Profiles

```mermaid
classDiagram
    class AuthMiddleware {
        +authenticate(req, res, next): void
        +requireRole(allowed): Handler
        +requireModerator: Handler
        +requireAdmin: Handler
    }
    class AuthService {
        +signup(input): UserSummary
        +login(input): AuthTokens
        +requireActiveVerified(user): void
    }
    class VerificationService {
        -codeTtlMinutes: number
        -maxFailedAttempts: number
        +issueVerificationCode(email): string
        +verifyEmailCode(email, code): UserSummary
    }
    class SendVerificationCode {
        <<interface>>
        +send(email, code): void
    }
    class ProfilesRouter {
        +getPublicProfile(id): PublicProfile
        +updateOwnProfile(actorId, body): ProfileFields
    }
    class User {
        +id: UUID
        +email: string
        +passwordHash: string
        +displayName: string
        +bio: string
        +role: UserRole
        +status: UserStatus
        +emailVerifiedAt: Date
    }
    class EmailVerificationCode {
        +userId: UUID
        +codeHash: string
        +failedAttempts: number
        +expiresAt: Date
    }

    AuthService --> User
    VerificationService --> EmailVerificationCode
    VerificationService --> SendVerificationCode
    AuthMiddleware --> User
    ProfilesRouter --> User
    User "1" --> "0..1" EmailVerificationCode
```

`AuthService` enforces `@itu.edu.tr` addresses and bcrypt password hashes. `VerificationService` hashes 6-digit codes with a 10-minute expiry and a 5-attempt cap. `AuthMiddleware` queries PostgreSQL on every protected request so suspensions and role edits take effect immediately. `ProfilesRouter` aggregates completed rides, `noShowCount`, and `revealed_ride_ratings` without exposing emails or funded passenger details.

#### 3.1.3 CMP-03: Trips, Bookings, Waitlist and Completion

```mermaid
classDiagram
    class TripService {
        +listCities(): City[]
        +createTrip(driverId, body): TripDto
        +updateTrip(driverId, tripId, body): TripDto
        +cancelTrip(provider, driverId, tripId): TripDto
        +searchTrips(query): TripDto[]
        +getTripDetail(tripId): TripDetailDto
    }
    class BookingService {
        +RESERVATION_MINUTES: number
        +lockTrip(tx, tripId): Trip
        +expireStaleReservations(tx, tripId, now): void
        +createBooking(passengerId, tripId): BookingDto
        +listMyBookings(passengerId): BookingDto[]
        +cancelBooking(provider, passengerId, bookingId): BookingDto
    }
    class WaitlistService {
        +OFFER_HOURS: number
        +joinWaitlist(userId, tripId): WaitlistDto
        +leaveWaitlist(userId, tripId): void
        +refreshWaitlist(tx, trip, now): void
        +markBooked(tx, tripId, userId): void
    }
    class CompletionService {
        +AUTO_COMPLETE_HOURS: number
        +confirmDriverCompletion(driverId, tripId): CompletionResult
        +confirmPassengerCompletion(passengerId, bookingId): BookingDto
        +autoCompleteOverdueRides(now): AutoCompleteSummary
    }
    class Trip {
        +id: UUID
        +driverId: UUID
        +originCityCode: number
        +destinationCityCode: number
        +departureAt: Date
        +seatCapacity: number
        +priceMinor: bigint
        +status: TripStatus
    }
    class Booking {
        +id: UUID
        +tripId: UUID
        +passengerId: UUID
        +sponsorshipRequestId: UUID
        +priceMinor: bigint
        +status: BookingStatus
        +reservationExpiresAt: Date
    }
    class WaitlistEntry {
        +id: UUID
        +tripId: UUID
        +userId: UUID
        +status: WaitlistStatus
        +offerExpiresAt: Date
    }

    TripService --> Trip
    BookingService --> Booking
    WaitlistService --> WaitlistEntry
    CompletionService --> Trip
    CompletionService --> Booking
    Trip "1" --> "0..*" Booking
    Trip "1" --> "0..*" WaitlistEntry
```

`BookingService` locks the parent `Trip` row (`FOR UPDATE`), expires stale 15-minute `PENDING_PAYMENT` bookings, checks remaining seats against live waitlist offers, and inserts the hold. `CompletionService` records driver and passenger confirmations, completes overdue rides at 48 hours, and triggers payment release in `CMP-04`.

#### 3.1.4 CMP-04: Payments, Ledger and Askıda Bilet

```mermaid
classDiagram
    class PaymentProvider {
        <<interface>>
        +startCheckout(req): StartCheckoutResult
        +retrieveCheckout(token): CheckoutResult
        +refund(payment): RefundResult
    }
    class IyzicoPaymentProvider {
        -baseUrl: string
        -apiKey: string
        -secretKey: string
        +startCheckout(req): StartCheckoutResult
        +retrieveCheckout(token): CheckoutResult
        +refund(payment): RefundResult
    }
    class FakePaymentProvider {
        +startCheckout(req): StartCheckoutResult
        +retrieveCheckout(token): CheckoutResult
        +refund(payment): RefundResult
    }
    class PaymentService {
        +startCheckout(provider, actorId, bookingId, req): CheckoutStart
        +handleCheckoutCallback(provider, token): CallbackOutcome
        +releaseHeldPayments(tx, tripId, bookingIds, now): UUID[]
        +requestRefund(provider, payment): RefundResult
    }
    class LedgerService {
        +recordLedgerEvent(tx, paymentId, type, amount): void
        +findLedgerMismatches(paymentIds): LedgerMismatch[]
    }
    class FundingService {
        +createFundingRequest(recipientId, tripId): FundingRequestDto
        +cancelFundingRequest(recipientId, requestId): FundingRequestDto
        +listFundingPool(viewerId): AnonymousPoolItem[]
        +fundRequest(provider, donorId, requestId, req): CheckoutStart
        +getDonation(donorId, paymentId): DonationStatusDto
    }
    class Payment {
        +id: UUID
        +bookingId: UUID
        +payerId: UUID
        +amountMinor: bigint
        +idempotencyKey: UUID
        +status: PaymentStatus
    }
    class PaymentLedgerEntry {
        +id: UUID
        +paymentId: UUID
        +eventType: LedgerEventType
        +amountMinor: bigint
    }
    class SponsorshipRequest {
        +id: UUID
        +tripId: UUID
        +recipientId: UUID
        +amountMinor: bigint
        +status: SponsorshipStatus
        +expiresAt: Date
    }

    IyzicoPaymentProvider ..|> PaymentProvider
    FakePaymentProvider ..|> PaymentProvider
    PaymentService --> PaymentProvider
    PaymentService --> LedgerService
    PaymentService --> Payment
    FundingService --> SponsorshipRequest
    FundingService --> PaymentService
    Payment "1" --> "0..3" PaymentLedgerEntry
```

`PaymentProvider` separates iyzico sandbox signing (`IyzicoPaymentProvider`) from local fake checkout (`FakePaymentProvider`). Unique `idempotencyKey` values stop duplicate callbacks from double-holding funds. `FundingService.listFundingPool` selects only `id`, `amountMinor`, and `createdAt`, omitting all identities and route fields.

#### 3.1.5 CMP-05: Ride History, Ratings and No-Shows

```mermaid
classDiagram
    class RideHistoryService {
        -PAGE_SIZE: number
        +getRideHistory(actorId, query): RideHistoryResult
        +createNoShowReport(actorId, body): NoShowRecord
        +getBookingNoShowStatus(actorId, bookingId): BookingNoShowStatus
        +getUserNoShowSummary(userId): UserNoShowSummary
    }
    class RatingsService {
        +submitRating(actorId, body): SubmitRatingResult
        +getBookingRatingStatus(actorId, bookingId): BookingRatingStatus
        +listPendingRatings(actorId): PendingRatingItem[]
        +getUserRevealedRatings(userId): UserRatingsSummary
    }
    class RideRating {
        +bookingId: UUID
        +direction: RatingDirection
        +score: number
        +review: string
    }
    class NoShowReport {
        +id: UUID
        +bookingId: UUID
        +missingParty: MissingParty
        +details: string
    }

    RatingsService --> RideRating
    RideHistoryService --> NoShowReport
    RideHistoryService --> RideRating
```

Both services derive rating `direction` and `missingParty` from the authenticated user, lock the booking row (`FOR UPDATE`) to block duplicates, and return `404` when a driver accesses a funded booking. No-show reports write records only and never modify booking, trip, or payment state.

#### 3.1.6 CMP-06: Housing and Student Forum

```mermaid
classDiagram
    class HousingService {
        +listHousing(actor, query, mine): HousingPage
        +getHousing(actor, id): HousingDto
        +createHousing(actor, value): HousingDto
        +changeHousing(actor, id, value, remove): HousingDto
    }
    class ForumService {
        +listQuestions(actor, query, mine): ForumPage
        +questionDetail(actor, id, query): QuestionDetail
        +createQuestion(actor, value): ForumPostDto
        +createAnswer(actor, id, value): ForumPostDto
        +changePost(actor, id, value, remove): ForumPostDto
    }
    class AiForumSearchService {
        +indexPost(post): void
        +searchPosts(query): AiSearchResult
    }
    class HousingListing {
        +id: UUID
        +authorId: UUID
        +districtId: UUID
        +listingType: HousingListingType
        +title: string
        +hiddenAt: Date
    }
    class ForumPost {
        +id: UUID
        +authorId: UUID
        +kind: PostKind
        +parentPostId: UUID
        +categoryId: UUID
        +title: string
        +body: string
        +hiddenAt: Date
    }
    class ForumPostEmbedding {
        +postId: UUID
        +model: string
        +vector: number[]
    }

    HousingService --> HousingListing
    ForumService --> ForumPost
    ForumPost "0..1" <-- "0..*" ForumPost : answers
    AiForumSearchService --> ForumPostEmbedding
    ForumPost "1" --> "0..1" ForumPostEmbedding
```

`HousingService` filters visible listings by `IstanbulDistrict` and `HousingListingType`. `ForumService` enforces the question/answer schema check, filters by six categories and a PostgreSQL GIN keyword index, and calls `AiForumSearchService` for optional embedding search.

#### 3.1.7 CMP-07: Notifications

```mermaid
classDiagram
    class NotificationService {
        +createNotification(input, db): NotificationDto
        +listNotifications(recipientId, query): NotificationPage
        +getUnreadCount(recipientId): number
        +markNotificationRead(recipientId, id): NotificationDto
        +markAllNotificationsRead(recipientId): number
    }
    class CreateNotificationInput {
        <<interface>>
        +recipientId: UUID
        +kind: NotificationKind
        +text: string
        +link: string
        +metadata: Json
    }
    class Notification {
        +id: UUID
        +recipientId: UUID
        +kind: NotificationKind
        +payload: Json
        +readAt: Date
    }

    NotificationService --> CreateNotificationInput
    NotificationService --> Notification
```

`createNotification` accepts a Prisma transaction client so alerts commit atomically with domain state changes. Payloads hold display-safe Turkish text and internal links without donor or requester identities on funding events.

#### 3.1.8 CMP-08: AI Provider, Reporting, Moderation and Admin

```mermaid
classDiagram
    class AiProviderClient {
        +chatJson(messages): ChatJsonResult
        +embed(texts): EmbedResult
        +resetAiUsage(): void
    }
    class ContentReviewService {
        +reviewContent(target): void
    }
    class ReportRouter {
        +createReport(actorId, body): ModerationCaseDto
    }
    class ModerationService {
        +listModerationCases(query): ModerationListResponse
        +getModerationCase(id): ModerationDetailResponse
        +resolveModerationCase(actor, id, body): ResolveResult
    }
    class AdminService {
        +getAdminOverview(): AdminOverviewDto
        +listUsers(query): AdminUserPage
        +updateUserRole(actorId, targetId, role): UserSummary
    }
    class ModerationCase {
        +id: UUID
        +source: ModerationSource
        +status: ModerationStatus
        +reporterId: UUID
        +reviewerId: UUID
        +reason: string
        +resolution: ModerationResolution
    }

    ContentReviewService --> AiProviderClient
    ContentReviewService --> ModerationCase
    ReportRouter --> ModerationCase
    ModerationService --> ModerationCase
    AdminService --> ModerationCase
```

`ContentReviewService` catches `AiUnavailableError` and queues an `ACTIVE` case with reason `AI_UNAVAILABLE` while leaving content published (`NFR-10`). `ModerationService.resolveModerationCase` locks the case row, applies the sanction, closes optional sibling cases, and notifies affected users. `AdminService.getAdminOverview` reads *askıda bilet* balances from `payments` and `payment_reconciliation` (`FR-43`).

### 3.2 Sequence Diagrams

Every use case from Requirements Analysis v2.0 (`UC-01` to `UC-19`) is traced across `CMP-01` through `CMP-08`, PostgreSQL, and external providers.

#### 3.2.1 Use Case Design Coverage Matrix

| Use case ID | Use case name | Related FR ID(s) | Participating component ID(s) | Section |
|---|---|---|---|---|
| `UC-01` | Sign up | `FR-01`, `FR-02` | `CMP-01`, `CMP-02` | 3.2.2 |
| `UC-02` | Log in and log out | `FR-03`, `FR-04`, `FR-06` | `CMP-01`, `CMP-02` | 3.2.3 |
| `UC-03` | Manage profile | `FR-05` | `CMP-01`, `CMP-02`, `CMP-05` | 3.2.4 |
| `UC-04` | Post, edit or cancel a trip | `FR-07` to `FR-10` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07` | 3.2.5 |
| `UC-05` | Search trips | `FR-11`, `FR-12` | `CMP-01`, `CMP-03`, `CMP-05` | 3.2.6 |
| `UC-06` | Book a seat and pay | `FR-13`, `FR-15`, `FR-19`, `FR-20`, `FR-25` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07` | 3.2.7 |
| `UC-07` | Cancel a booking | `FR-14`, `FR-20`, `FR-25` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07` | 3.2.8 |
| `UC-08` | Join a waitlist *(optional)* | `FR-16` | `CMP-01`, `CMP-03`, `CMP-07` | 3.2.9 |
| `UC-09` | Mark ride as ended | `FR-17`, `FR-18`, `FR-19`, `FR-25` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07` | 3.2.10 |
| `UC-10` | Rate or mark a no-show | `FR-26`, `FR-27`, `FR-28` | `CMP-01`, `CMP-05` | 3.2.11 |
| `UC-11` | Create an askıda bilet request | `FR-21`, `FR-22` | `CMP-01`, `CMP-04` | 3.2.12 |
| `UC-12` | Pay for a request | `FR-23`, `FR-24`, `FR-25` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07` | 3.2.13 |
| `UC-13` | Report a user or content | `FR-29` | `CMP-01`, `CMP-08` | 3.2.14 |
| `UC-14` | Post and browse room listings | `FR-30`, `FR-31`, `FR-40` | `CMP-01`, `CMP-06`, `CMP-08` | 3.2.15 |
| `UC-15` | Use the forum | `FR-32` to `FR-36`, `FR-38`, `FR-40` | `CMP-01`, `CMP-06`, `CMP-07`, `CMP-08` | 3.2.16 |
| `UC-16` | AI forum search *(optional)* | `FR-37` | `CMP-01`, `CMP-06`, `CMP-08` | 3.2.17 |
| `UC-17` | Read notifications | `FR-38`, `FR-39` | `CMP-01`, `CMP-07` | 3.2.18 |
| `UC-18` | Handle the moderation queue | `FR-40`, `FR-41` | `CMP-01`, `CMP-07`, `CMP-08` | 3.2.19 |
| `UC-19` | Use admin tools | `FR-25`, `FR-42`, `FR-43` | `CMP-01`, `CMP-02`, `CMP-04`, `CMP-08` | 3.2.20 |

#### 3.2.2 UC-01: Sign up

Trace: `T-01` (`WBS-1.1` to `1.3`) | `FR-01`, `FR-02` | `UT-01`, `UT-06` | `CMP-01`, `CMP-02`. Pre: unregistered `@itu.edu.tr` email. Post: active verified account.

```mermaid
sequenceDiagram
    actor V as UT-01 Visitor
    participant UI as SignUpPage / VerifyEmailPage
    participant A as AuthService / VerificationService
    participant DB as PostgreSQL
    participant M as UT-06 SMTP

    V->>UI: Submit name, email, password
    UI->>A: POST /api/auth/signup
    alt Valid @itu.edu.tr and unused
        A->>DB: INSERT users + hashed code (+10m)
        A->>M: sendVerificationCode(email, code)
        A-->>UI: 201 UserSummary
        V->>UI: Enter 6-digit code
        UI->>A: POST /api/auth/verify-email
        A->>DB: Check hash, expiry, attempts < 5
        alt Valid code
            A->>DB: UPDATE users SET email_verified_at
            A-->>UI: 200 Verified
        else Wrong or expired
            A->>DB: Increment failedAttempts
            A-->>UI: 400 / 429 Error
        end
    else Invalid domain or duplicate
        A-->>UI: 400 / 409 Error
    end
```

`AuthService.signup` checks the `@itu.edu.tr` suffix, hashes the password with bcrypt, saves the user, and calls `issueVerificationCode` to store a 10-minute hashed code and email it over SMTP. Entering the code runs `verifyEmailCode` and activates the account. Non-İTÜ emails return `400`, duplicates return `409`, failed SMTP leaves the user saved for `POST /api/auth/resend-verification`, and 5 wrong tries lock the code.

#### 3.2.3 UC-02: Log in and log out

Trace: `T-02`, `T-04` (`WBS-2.1` to `2.3`, `4.2`) | `FR-03`, `FR-04`, `FR-06` | `UT-01` to `UT-04` | `CMP-01`, `CMP-02`. Pre: active verified account. Post: role-matched session or cleared session.

```mermaid
sequenceDiagram
    actor U as UT-01..UT-04 User
    participant UI as LoginPage / SessionStore
    participant A as AuthService / AuthMiddleware
    participant DB as PostgreSQL

    U->>UI: Submit email and password
    UI->>A: POST /api/auth/login
    A->>DB: SELECT user by email
    alt Valid password, verified, ACTIVE
        A-->>UI: 200 { accessToken, user }
        UI->>UI: Persist JWT and render role menu
        U->>UI: Open staff route
        UI->>A: GET /api/moderation/cases (Bearer JWT)
        A->>DB: authenticate() + requireRole()
        alt Allowed role
            A-->>UI: 200 Data
        else Wrong role or suspended
            A-->>UI: 403 Forbidden
        end
        U->>UI: Logout
        UI->>UI: clearStudentSession()
    else Bad password, unverified, or suspended
        A-->>UI: 401 / 403 Error
    end
```

`AuthService.login` checks the password and `requireActiveVerified`, signs a JWT, and returns the user summary. `SessionStore` saves the token and renders role links, while every protected endpoint runs `authenticate` and `requireRole` against PostgreSQL. Logout calls `clearStudentSession`. Bad credentials return `401`; unverified or suspended accounts return `403`.

#### 3.2.4 UC-03: Manage profile

Trace: `T-03` (`WBS-3.1`, `3.2`) | `FR-05` | `UT-02` | `CMP-01`, `CMP-02`, `CMP-05`. Pre: logged in. Post: edits saved; public profile omits email.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as ProfilePage
    participant P as ProfilesRouter
    participant DB as PostgreSQL

    S->>UI: Edit displayName and bio
    UI->>P: PATCH /api/profiles/me
    alt Valid fields
        P->>DB: UPDATE users SET display_name, bio
        P-->>UI: 200 { profile }
    else Invalid input
        P-->>UI: 400 INVALID_INPUT
    end
    S->>UI: Open /profil/:id
    UI->>P: GET /api/profiles/:id
    P->>DB: Aggregate trips, bookings, no_show_reports, revealed_ride_ratings
    P-->>UI: 200 PublicProfile (no email, no funded details)
```

`PATCH /api/profiles/me` saves name and bio updates and refreshes the cached session name. `GET /api/profiles/:id` aggregates completed trips, `noShowCount`, and `revealed_ride_ratings` in one SQL query, excluding funded bookings from passenger no-shows and public reviews. Invalid input returns `400`; missing, unverified, or suspended profiles return `404`.

#### 3.2.5 UC-04: Post, edit or cancel a trip

Trace: `T-05`, `T-11` (`WBS-5.1`, `5.2`, `11.1`) | `FR-07` to `FR-10` | `UT-02`, `UT-05` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07`. Pre: driver logged in. Post: trip published, edited, or cancelled with refunds.

```mermaid
sequenceDiagram
    actor D as UT-02 Driver
    participant UI as TripsPage
    participant T as TripService
    participant P as PaymentService
    participant I as UT-05 iyzico
    participant N as NotificationService
    participant DB as PostgreSQL

    D->>UI: Submit trip form
    UI->>T: POST /api/trips
    alt Distinct cities, Istanbul endpoint, future date
        T->>DB: INSERT trips (PUBLISHED)
        T-->>UI: 201 { trip }
    else Invalid route or date
        T-->>UI: 400 VALIDATION_ERROR
    end
    D->>UI: Cancel trip
    UI->>T: POST /api/trips/:tripId/cancel
    T->>DB: Lock trip, cancel bookings and live funding requests
    loop Each HELD payment
        T->>P: requestRefund(provider, payment)
        P->>I: refund(payment)
        I-->>P: RefundResult
        P->>DB: UPDATE payments REFUNDED + INSERT ledger REFUND
    end
    T->>N: createNotification(CANCELLATION)
    T-->>UI: 200 { trip }
```

`TripService.createTrip` validates the İstanbul endpoint (`34`), future departure, capacity, and kuruş price. `cancelTrip` locks the trip, cancels live bookings and funding requests, refunds held payments via iyzico, appends `REFUND` ledger rows, and notifies passengers. Once any live booking or funding request exists, changing route, time, or price via `PATCH` returns `409 TRIP_FIELDS_FROZEN`; failed refunds are logged for retry.

#### 3.2.6 UC-05: Search trips

Trace: `T-06` (`WBS-6.1`, `6.2`) | `FR-11`, `FR-12` | `UT-02` | `CMP-01`, `CMP-03`, `CMP-05`. Pre: logged in. Post: trips listed (free seats first) and detail shown.

```mermaid
sequenceDiagram
    actor S as UT-02 Passenger
    participant UI as TripsPage
    participant T as TripService
    participant DB as PostgreSQL

    S->>UI: Pick origin, destination, optional date
    UI->>T: GET /api/trips?originCityCode&destinationCityCode&date
    T->>DB: Expire stale PENDING_PAYMENT holds
    T->>DB: SELECT published future trips ordered by freeSeats > 0, departureAt
    T-->>UI: 200 { trips }
    S->>UI: Open trip detail
    UI->>T: GET /api/trips/:tripId
    T->>DB: SELECT trip, contactDetails, driver revealed_ride_ratings
    T-->>UI: 200 { trip }
```

`searchTrips` expires stale 15-minute holds first, fetches future `PUBLISHED` trips, and orders open trips ahead of full ones. `getTripDetail` joins `revealed_ride_ratings` and includes contact info for verified students. Invalid city codes return `400`, empty results show an empty state, and full trips show "Dolu" with the waitlist button (`UC-08`).

#### 3.2.7 UC-06: Book a seat and pay

Trace: `T-07`, `T-10`, `T-14` (`WBS-7.1`, `7.2`, `10.1`, `10.3`, `14.1`) | `FR-13`, `FR-15`, `FR-19`, `FR-20`, `FR-25` | `UT-02`, `UT-05` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07`. Pre: free seat on trip. Post: booking `CONFIRMED`, payment `HELD`, ledger updated.

```mermaid
sequenceDiagram
    actor S as UT-02 Passenger
    participant UI as BookingScreens
    participant B as BookingService
    participant P as PaymentService
    participant I as UT-05 iyzico
    participant N as NotificationService
    participant DB as PostgreSQL

    S->>UI: Click Rezervasyon yap
    UI->>B: POST /api/bookings { tripId }
    B->>DB: lockTrip() + expireStaleReservations()
    alt Seat free
        B->>DB: INSERT bookings (PENDING_PAYMENT, +15m)
        B-->>UI: 201 { booking }
        UI->>P: POST /api/payments/checkout { bookingId }
        P->>DB: INSERT payments (CREATED, idempotencyKey)
        P->>I: startCheckout(req)
        I-->>P: paymentPageUrl
        P-->>UI: 201 { paymentPageUrl }
        S->>I: Pay on hosted page
        I->>P: POST /api/payments/callback (token)
        P->>I: retrieveCheckout(token)
        alt Paid and amount matches
            P->>DB: UPDATE payments HELD, bookings CONFIRMED, INSERT ledger (PAYMENT, HOLD)
            P->>N: createNotification(BOOKING, PAYMENT)
            P-->>UI: Redirect /yolculuklar/odeme/sonuc?status=success
        else Declined or expired
            P->>DB: UPDATE payments FAILED
            P-->>UI: Redirect /yolculuklar/odeme/sonuc?status=failed
        end
    else Full or duplicate booking
        B-->>UI: 409 Conflict
    end
```

`createBooking` locks the trip row and holds a seat for 15 minutes; `startCheckout` creates a `Payment` with a UUID `idempotencyKey` and opens iyzico checkout. `handleCheckoutCallback` verifies the paid amount, marks the payment `HELD` and booking `CONFIRMED`, appends `PAYMENT` and `HOLD` ledger entries, and sends alerts. Duplicate callbacks are ignored (`NFR-06`), declined cards fail without confirming (`FR-20`), and unpaid holds expire at 15 minutes.

#### 3.2.8 UC-07: Cancel a booking

Trace: `T-07`, `T-11`, `T-14` (`WBS-7.1`, `7.2`, `11.1`, `14.1`) | `FR-14`, `FR-20`, `FR-25` | `UT-02`, `UT-05` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07`. Pre: active booking. Post: booking `CANCELLED`, seat freed, payment `REFUNDED`.

```mermaid
sequenceDiagram
    actor S as UT-02 Passenger
    participant UI as BookingScreens
    participant B as BookingService
    participant P as PaymentService
    participant I as UT-05 iyzico
    participant W as WaitlistService
    participant N as NotificationService
    participant DB as PostgreSQL

    S->>UI: Confirm cancel
    UI->>B: POST /api/bookings/:bookingId/cancel
    B->>DB: Load booking and HELD payment
    alt HELD payment exists
        B->>P: requestRefund(provider, payment)
        P->>I: refund(payment)
        alt Refund succeeds
            I-->>P: providerRefundId
            B->>DB: Tx: bookings CANCELLED, payments REFUNDED, ledger REFUND
            B->>W: refreshWaitlist(tx, trip, now)
            B->>N: createNotification(CANCELLATION)
            B-->>UI: 200 { booking }
        else Refund fails
            I-->>P: ProviderFailure
            B-->>UI: 502 REFUND_FAILED (booking kept)
        end
    else PENDING_PAYMENT
        B->>DB: Tx: bookings CANCELLED + refreshWaitlist()
        B-->>UI: 200 { booking }
    end
```

`cancelBooking` refunds a `HELD` payment through iyzico before cancelling, appends a `REFUND` ledger row, calls `refreshWaitlist` to offer the seat, and notifies both sides. Failed refunds return `502 REFUND_FAILED` with the booking unchanged (`FR-20`); unpaid holds cancel immediately.

#### 3.2.9 UC-08: Join a waitlist *(optional)*

Trace: `T-08` (`WBS-8.1`, `8.2`) | `FR-16` | `UT-02` | `CMP-01`, `CMP-03`, `CMP-07`. Pre: full trip. Post: FIFO queue slot or 6-hour seat offer.

```mermaid
sequenceDiagram
    actor S as UT-02 Passenger
    participant UI as WaitlistScreens
    participant W as WaitlistService
    participant N as NotificationService
    participant DB as PostgreSQL

    S->>UI: Click Join waitlist
    UI->>W: POST /api/waitlist { tripId }
    W->>DB: lockTrip() and verify trip is full
    alt Not already waiting
        W->>DB: INSERT waitlist_entries (WAITING)
        W-->>UI: 201 { entry, position }
    else Duplicate entry
        W-->>UI: 409 Conflict
    end
    Note over W,N: On seat release
    W->>DB: refreshWaitlist() -> earliest WAITING to OFFERED (+6h)
    W->>N: createNotification(BOOKING, offer link)
```

`joinWaitlist` locks the trip, verifies zero free seats, and inserts a `WAITING` row. When a seat frees, `refreshWaitlist` promotes the earliest student to `OFFERED` for 6 hours (capped at departure) and notifies them; booking via `UC-06` calls `markBooked`. Expired offers move to `EXPIRED` and advance onward; `DELETE /api/waitlist/:tripId` leaves the queue.

#### 3.2.10 UC-09: Mark ride as ended

Trace: `T-09`, `T-10`, `T-14` (`WBS-9.1`, `10.2`, `14.1`) | `FR-17` to `FR-19`, `FR-25` | `UT-02`, `UT-05` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07`. Pre: past departure. Post: ride `COMPLETED`, payment `RELEASED`, ratings open.

```mermaid
sequenceDiagram
    actor D as UT-02 Driver
    actor S as UT-02 Passenger
    participant UI as TripsPage / BookingScreens
    participant C as CompletionService
    participant P as PaymentService
    participant N as NotificationService
    participant DB as PostgreSQL

    D->>UI: Click Yolculuk tamamlandi
    UI->>C: POST /api/trips/:tripId/complete
    C->>DB: Verify departureAt <= now, set driver_completed_at
    C-->>UI: 200 { trip, completedBookingIds }
    S->>UI: Click Yolculuk tamamlandi
    UI->>C: POST /api/bookings/:bookingId/complete
    C->>DB: Tx: set passenger_completed_at, status = COMPLETED
    C->>P: releaseHeldPayments(tx, tripId, [bookingId], now)
    P->>DB: UPDATE payments RELEASED + INSERT ledger RELEASE
    C->>N: createNotification(PAYMENT) to driver
    C-->>UI: 200 { booking }
```

After departure, `confirmDriverCompletion` and `confirmPassengerCompletion` record each confirmation; once both exist, `CompletionService` marks the booking `COMPLETED`, runs `releaseHeldPayments` to append `RELEASE` to `payment_ledger`, and notifies the driver. Calls before departure return `409`. Unconfirmed rides trigger a 24-hour reminder and auto-complete at 48 hours via `autoCompleteOverdueRides` (`FR-18`).

#### 3.2.11 UC-10: Rate or mark a no-show

Trace: `T-15`, `T-16` (`WBS-15.1`, `16.1`, `16.2`) | `FR-26` to `FR-28` | `UT-02` | `CMP-01`, `CMP-05`. Pre: completed or departed booking. Post: blind rating or record-only no-show saved.

```mermaid
sequenceDiagram
    actor S as UT-02 Driver or Passenger
    participant UI as RideHistoryScreen / RatingPanel / NoShowPanel
    participant R as RatingsService
    participant H as RideHistoryService
    participant DB as PostgreSQL

    S->>UI: Open /yolculuklar/gecmis
    UI->>H: GET /api/ride-history
    H->>DB: Query bookings (hide funded rows from drivers)
    H-->>UI: 200 { rides, summary }
    alt Rate counterpart
        S->>UI: Pick 1-5 stars and optional review
        UI->>R: POST /api/ratings { bookingId, score, review }
        R->>DB: Lock booking, derive direction, INSERT ride_ratings
        R-->>UI: 201 { rating, revealed }
    else Report no-show
        S->>UI: Confirm no-show
        UI->>H: POST /api/no-shows { bookingId, details }
        H->>DB: Lock booking, derive missingParty, INSERT no_show_reports
        H-->>UI: 201 { noShow }
    end
```

`RideHistoryScreen` loads history and summary counts. `submitRating` locks the booking, derives direction, inserts the score, and sets `revealed: true` once both directions exist (`revealed_ride_ratings`). `createNoShowReport` derives `missingParty` server-side and saves a record-only row. Duplicates return `409`, pre-departure no-shows return `409 RIDE_NOT_STARTED`, and drivers receive `404` on funded bookings.

#### 3.2.12 UC-11: Create an askıda bilet request

Trace: `T-12` (`WBS-12.1`, `12.2`) | `FR-21`, `FR-22` | `UT-02` | `CMP-01`, `CMP-04`. Pre: future trip with free seat, no duplicate request. Post: open anonymous pool request, no seat held.

```mermaid
sequenceDiagram
    actor R as UT-02 Requester
    participant UI as FundingScreens
    participant F as FundingService
    participant DB as PostgreSQL

    R->>UI: Click Askida Bilet Iste
    UI->>F: POST /api/funding-requests { tripId }
    F->>DB: Check future trip, free seat, no duplicate live request
    alt Valid request
        F->>DB: INSERT sponsorship_requests (OPEN, expires_at = departureAt)
        F-->>UI: 201 { request }
    else Duplicate, self-request, or full trip
        F-->>UI: 409 Conflict
    end
    R->>UI: Open /askida-bilet
    UI->>F: GET /api/funding-requests/pool
    F->>DB: expireStaleRequests() + SELECT id, amount_minor, created_at
    F-->>UI: 200 { requests } (anonymous)
```

`createFundingRequest` inserts an `OPEN` row expiring at departure without reserving a seat, and `listFundingPool` expires overdue rows before returning only `id`, `amountMinor`, and `createdAt` (`FR-22`). `one_live_funding_request` rejects duplicates, `POST /api/funding-requests/:id/cancel` cancels open requests, and unpaid ones expire at departure.

#### 3.2.13 UC-12: Pay for a request

Trace: `T-13`, `T-14` (`WBS-13.1`, `13.2`, `14.1`) | `FR-23` to `FR-25` | `UT-02`, `UT-05` | `CMP-01`, `CMP-03`, `CMP-04`, `CMP-07`. Pre: open request and free seat. Post: funded `CONFIRMED` booking, `HELD` payment, all sides anonymous.

```mermaid
sequenceDiagram
    actor D as UT-02 Donor
    participant UI as FundingPage
    participant F as FundingService
    participant P as PaymentService
    participant I as UT-05 iyzico
    participant N as NotificationService
    participant DB as PostgreSQL

    D->>UI: Click Bu talebi karsila
    UI->>F: POST /api/funding-requests/:id/fund
    F->>DB: Lock trip and request, set FUNDING + temporary Booking
    F->>P: startCheckout(donorId, bookingId)
    P->>I: startCheckout(req)
    I-->>P: paymentPageUrl
    P-->>UI: 201 { paymentId, paymentPageUrl }
    D->>I: Pay on hosted page
    I->>P: POST /api/payments/callback (token)
    P->>I: retrieveCheckout(token)
    alt Paid
        P->>DB: UPDATE payments HELD, bookings CONFIRMED, requests FUNDED, ledger (PAYMENT, HOLD)
        P->>N: createNotification(FUNDING) to requester (anonymous)
        P-->>UI: Redirect to thank-you screen
    else Declined or expired
        P->>DB: UPDATE payments FAILED, releaseFundingHold(), request OPEN
        P-->>UI: Redirect to failure screen
    end
```

`fundRequest` locks the trip and request, creates a temporary funded booking, and opens iyzico checkout. A successful callback confirms the booking, marks the request `FUNDED`, appends `PAYMENT` and `HOLD` ledger rows, shows an anonymous thank-you view (`getDonation`), and notifies the requester without the donor's identity (`FR-24`). Failed or abandoned payments call `releaseFundingHold` so the request returns to `OPEN`.

#### 3.2.14 UC-13: Report a user or content

Trace: `T-17` (`WBS-17.1`) | `FR-29` | `UT-02` | `CMP-01`, `CMP-08`. Pre: logged in. Post: `ACTIVE` user report in `moderation_cases`.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as ReportButton
    participant R as ReportRouter
    participant DB as PostgreSQL

    S->>UI: Click Bildir and enter reason
    UI->>R: POST /api/reports { targetType, targetId, reason }
    alt Valid target and non-empty reason
        R->>DB: Check target exists, INSERT moderation_cases (source = USER, ACTIVE)
        R-->>UI: 201 { report }
    else Empty reason, self-report, or missing target
        R-->>UI: 400 / 404 Error
    end
```

`ReportRouter` validates `targetType`, `targetId`, and `reason`, checks target existence, and inserts an `ACTIVE` case matching the single-target constraint without hiding content automatically. Blank reasons return `400` and missing targets return `404`.

#### 3.2.15 UC-14: Post and browse room listings

Trace: `T-18`, `T-24` (`WBS-18.1`, `18.2`, `24.1`) | `FR-30`, `FR-31`, `FR-40` | `UT-02`, `UT-07` | `CMP-01`, `CMP-06`, `CMP-08`. Pre: logged in. Post: listing live, filterable, queued for async AI check.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as HousingPage
    participant H as HousingService
    participant R as ContentReviewService
    participant AI as UT-07 AI Provider
    participant DB as PostgreSQL

    S->>UI: Filter by district and listingType
    UI->>H: GET /api/housing?districtId&listingType
    H->>DB: SELECT active non-hidden housing_listings
    H-->>UI: 200 { listings, page, hasMore }
    S->>UI: Submit new listing
    UI->>H: POST /api/housing { districtId, listingType, title, description, contactDetails? }
    H->>DB: INSERT housing_listings (ACTIVE)
    H-->>UI: 201 { listing }
    H-)R: reviewContent(HOUSING, listing)
    R->>AI: chatJson(moderationPrompt)
    alt Flagged or AiUnavailableError
        R->>DB: INSERT moderation_cases (source = AI)
    end
```

`listHousing` filters visible listings by İstanbul district and type (`HAVE_ROOM` or `NEED_ROOM`). `createHousing` saves the listing, responds `201`, and triggers `reviewContent` asynchronously. Non-owners get `403` on edits or deletes, missing fields return `400`, and AI errors queue `AI_UNAVAILABLE` without hiding the listing (`NFR-10`).

#### 3.2.16 UC-15: Use the forum

Trace: `T-19` to `T-21`, `T-24`, `T-34` (`WBS-19.1`, `19.2`, `21.1`, `24.1`) | `FR-32` to `FR-36`, `FR-38`, `FR-40` | `UT-02`, `UT-07` | `CMP-01`, `CMP-06`, `CMP-07`, `CMP-08`. Pre: logged in. Post: post saved, indexed, checked by AI, author notified on replies.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as ForumPage
    participant F as ForumService
    participant N as NotificationService
    participant R as ContentReviewService
    participant DB as PostgreSQL

    S->>UI: Filter by category or keyword
    UI->>F: GET /api/forum/questions?category&q
    F->>DB: Query forum_posts (GIN keyword index)
    F-->>UI: 200 { questions, page, hasMore }
    S->>UI: Post answer
    UI->>F: POST /api/forum/questions/:id/answers { body }
    F->>DB: INSERT forum_posts (ANSWER, parent_post_id)
    F->>N: createNotification(FORUM_REPLY) to question author
    F-->>UI: 201 { answer }
    F-)R: reviewContent(POST, answer) and indexPost(answer)
```

`listQuestions` filters six categories and runs GIN keyword search. Creating an answer saves the row, sends `FORUM_REPLY` to the question owner, returns `201`, and runs AI review plus embedding indexing asynchronously. Empty text returns `400`, non-owner edits return `403`, and deleting a question cascades to its answers.

#### 3.2.17 UC-16: AI forum search *(optional)*

Trace: `T-23` (`WBS-23.1` to `23.3`) | `FR-37` | `UT-02`, `UT-07` | `CMP-01`, `CMP-06`, `CMP-08`. Pre: post embeddings exist. Post: linked posts shown or keyword fallback offered.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as AiSearchBox
    participant A as AiForumSearchService
    participant AI as UT-07 AI Provider
    participant DB as PostgreSQL

    S->>UI: Type natural-language question
    UI->>A: POST /api/forum/ai-search { q }
    A->>AI: embed([q])
    alt Embedding succeeds
        AI-->>A: queryVector
        A->>DB: Load non-hidden forum_post_embeddings and rank by cosine similarity
        alt Matches above threshold
            A-->>UI: 200 { results: [linked posts] }
        else No match
            A-->>UI: 200 { results: [], fallbackKeyword: q }
        end
    else AiUnavailableError
        A-->>UI: 503 AI_UNAVAILABLE
    end
```

`AiForumSearchService.searchPosts` embeds the question via `AiProviderClient.embed`, scores stored vectors by cosine similarity, and links only existing visible posts (`NFR-11`). No match or `503 AI_UNAVAILABLE` makes `AiSearchBox` offer a one-click keyword search fallback (`UC-15`).

#### 3.2.18 UC-17: Read notifications

Trace: `T-22` (`WBS-22.1` to `22.3`) | `FR-38`, `FR-39` | `UT-02` | `CMP-01`, `CMP-07`. Pre: logged in. Post: unread badge decreases as alerts are read.

```mermaid
sequenceDiagram
    actor S as UT-02 Student
    participant UI as NotificationBell
    participant N as NotificationService
    participant DB as PostgreSQL

    UI->>N: GET /api/notifications/unread-count
    N->>DB: COUNT unread notifications
    N-->>UI: 200 { unreadCount }
    S->>UI: Open bell menu
    UI->>N: GET /api/notifications
    N->>DB: SELECT recipient notifications DESC
    N-->>UI: 200 { notifications, unreadCount, hasMore }
    S->>UI: Click alert or Mark all read
    UI->>N: POST /api/notifications/:id/read (or /read-all)
    N->>DB: UPDATE notifications SET read_at = now()
    N-->>UI: 200 Updated unreadCount
```

`NotificationBell` polls unread counts in the header and loads the paginated inbox on open; clicking an alert calls `markNotificationRead` and opens `payload.link`. Empty lists show a neutral notice, and alerts pointing to removed targets open the target route's not-found view.

#### 3.2.19 UC-18: Handle the moderation queue

Trace: `T-24`, `T-25` (`WBS-24.1`, `25.1`, `25.2`) | `FR-40`, `FR-41` | `UT-03`, `UT-04`, `UT-07` | `CMP-01`, `CMP-07`, `CMP-08`. Pre: moderator/admin with open cases. Post: action applied, case `SOLVED`, user notified.

```mermaid
sequenceDiagram
    actor M as UT-03/UT-04 Staff
    participant UI as ModerationQueue / ModerationCaseDetail
    participant S as ModerationService
    participant N as NotificationService
    participant DB as PostgreSQL

    M->>UI: Open /moderasyon and filter
    UI->>S: GET /api/moderation/cases?status&source&targetType
    S->>DB: requireModerator + SELECT cases and counts
    S-->>UI: 200 { cases, counts, hasMore }
    M->>UI: Submit decision on case detail
    UI->>S: POST /api/moderation/cases/:id/resolve { action, note, warnUser?, hideContent?, resolveRelated? }
    S->>DB: Lock case (FOR UPDATE), check status = ACTIVE
    alt Valid action and target available
        S->>DB: Apply hide / suspend, UPDATE case SOLVED
        S->>N: createNotification(MODERATION)
        S-->>UI: 200 { case, closedRelatedCount }
    else Already solved or target deleted
        S-->>UI: 409 Conflict
    end
```

`ModerationQueue` lists user reports, AI flags, and `AI_UNAVAILABLE` items. `resolveModerationCase` locks the case, enforces role hierarchy, applies the sanction, closes optional sibling cases, and sends a `MODERATION` alert. Students get `403`; when target content was deleted (`target === null`), `ModerationCaseDetail` defaults to `DISMISS` and hides user/content sanctions.

#### 3.2.20 UC-19: Use admin tools

Trace: `T-14`, `T-26` (`WBS-14.1`, `26.1`, `26.2`) | `FR-25`, `FR-42`, `FR-43` | `UT-04` | `CMP-01`, `CMP-02`, `CMP-04`, `CMP-08`. Pre: `ADMIN` logged in. Post: role updated; overview matches ledger.

```mermaid
sequenceDiagram
    actor A as UT-04 Admin
    participant UI as AdminPage / AdminOverview
    participant S as AdminService
    participant L as LedgerService
    participant DB as PostgreSQL

    A->>UI: Open /yonetim
    UI->>S: GET /api/admin/overview
    S->>DB: requireAdmin + query usage counts and askida bilet totals
    S->>L: findLedgerMismatches() via payment_reconciliation
    S-->>UI: 200 { overview, ledgerBalanced }
    A->>UI: Search user and change role
    UI->>S: PATCH /api/admin/users/:id/role { role }
    alt Valid role and target != self
        S->>DB: UPDATE users SET role
        S-->>UI: 200 { user }
    else Self-edit or non-admin
        S-->>UI: 400 / 403 Error
    end
```

`getAdminOverview` runs behind `requireAdmin`, aggregates platform usage and *askıda bilet* totals, and verifies `payment_reconciliation` against `payment_ledger` (`FR-43`). Role management updates `users.role` (`FR-42`), blocking non-admins with `403` and rejecting self-demotion.

### 3.3 Data Flow Diagram

The Data Flow Diagrams below extend Requirements Analysis Section 5.3 with the implemented service boundaries, SQL views, and asynchronous AI review paths.

#### 3.3.1 Level 0: Context Diagram

![DFD Level 0](images/requirements-analysis/dfd-level-0.png)

Diagram notes: Process `0` is the whole İTÜ ShareMaxxing platform inside the system boundary. Four human external entities interact over HTTPS: Visitors (`UT-01`) send sign-up details, verification codes, and credentials and receive verification prompts or JWT sessions; Students (`UT-02`) submit ride, booking, payment, *askıda bilet*, rating, no-show, report, room, and forum inputs and receive listings, statuses, notifications, and profiles; Moderators (`UT-03`) inspect queue items and apply decisions; Admins (`UT-04`) edit roles and read usage and ledger summaries. Three external services connect to the backend: the SMTP Email Service (`UT-06`) receives verification codes, iyzico Sandbox (`UT-05`) exchanges checkout, callback, and refund traffic, and the AI Provider (`UT-07`) receives content texts or queries and returns moderation flags or embeddings. No external entity changed from Requirements Analysis v2.0.

#### 3.3.2 Level 1: Main System Processes

![DFD Level 1](images/requirements-analysis/dfd-level-1.png)

| Process ID | Process name | Input data flows | Output data flows | Data store(s) | FR / UC ID(s) |
|---|---|---|---|---|---|
| `1.0` | Accounts and Profiles | Sign-up, verification code, login, profile edits | Code email, JWT session, public profile stats | `D1` Users & Codes | `FR-01` to `FR-05`; `UC-01` to `UC-03` |
| `2.0` | Rides and Payments | Trip forms, searches, bookings, cancels, completions, ratings, no-shows, iyzico callbacks | Trip lists, checkout URLs, refunds, history, alerts | `D2` Trips & Feedback; `D4` Payments & Ledger | `FR-07` to `FR-20`, `FR-25` to `FR-28`; `UC-04` to `UC-10` |
| `3.0` | Askıda Bilet | Funding requests, pool reads, donor payments | Anonymous pool rows, checkout URLs, funded bookings, funding alerts | `D2`, `D3` Funding Requests, `D4` | `FR-21` to `FR-25`; `UC-11`, `UC-12` |
| `4.0` | Housing and Forum | Listing/post forms, filters, keyword or AI queries | Filtered listings, threads, AI search links, reply alerts, content for AI check | `D5` Housing, Forum & Embeddings | `FR-30` to `FR-37`; `UC-14` to `UC-16` |
| `5.0` | Notifications | Internal events from `2.0`, `3.0`, `4.0`, `6.0`; mark-read clicks | Unread count, notification list | `D6` Notifications | `FR-38`, `FR-39`; `UC-17` |
| `6.0` | Moderation and Admin | New content from `4.0`, user reports, AI verdicts, staff actions, role edits | AI prompts, updated user/content status, moderation alerts, admin overview | `D1`, `D2` to `D4`, `D5`, `D7` Moderation Cases | `FR-29`, `FR-40` to `FR-43`; `UC-13`, `UC-18`, `UC-19` |

Diagram notes: The six processes match `CMP-02` through `CMP-08` and map to the 19 PostgreSQL tables grouped into stores `D1` to `D7`. Every external input and output matches Level 0.

#### 3.3.3 Level 2: Process 2.0 (Rides and Payments)

Parent process: `2.0` Rides and Payments | Subtasks: `T-05` to `T-11`, `T-14` to `T-16` (`WBS-5.1` to `11.1`, `14.1`, `15.1`, `16.1`) | Use cases: `UC-04` to `UC-10` | FR: `FR-07` to `FR-20`, `FR-25` to `FR-28`.
Reason for decomposition: Seat locking, 15-minute expiry, 6-hour waitlist offers, iyzico callbacks, append-only ledger writes, completion, and blind ratings interact across two data stores (`D2` and `D4`).

![DFD Level 2, Process 2.0](images/requirements-analysis/dfd-level-2-rides.png)

| Subprocess ID | Subprocess name | Input data | Output data | Purpose |
|---|---|---|---|---|
| `2.1` | Manage and Search Trips | Trip forms, edits, cancels, route/date filters | Saved trips, sorted search results, cancellation refund triggers | Enforces İstanbul route rule, edit freeze, and availability sorting. |
| `2.2` | Reserve Seats and Waitlist | Bookings, waitlist joins, cancels, expiry timestamps | 15-minute holds, 6-hour waitlist offers, waitlist alerts | Serializes seat counts with `FOR UPDATE` trip locks. |
| `2.3` | Process Payments and Ledger | Checkout requests, iyzico callbacks, release/refund commands | Hosted payment URLs, payment status updates, append-only ledger rows | Ignores duplicate callbacks and keeps ledger totals balanced. |
| `2.4` | Complete Rides | Driver/passenger completion clicks, 24h/48h timers | `COMPLETED` rows, payment release commands, 24h reminders | Finalizes ended rides and triggers payment release. |
| `2.5` | Record Ratings and No-Shows | 1 to 5 star scores, reviews, no-show reports, history queries | `ride_ratings`, `no_show_reports`, filtered history, revealed scores | Hides one-sided ratings until both submit and hides funded bookings from drivers. |

Diagram notes: All boundary flows entering and leaving `2.1` through `2.5` account for Process `2.0` in Level 1 (student requests, iyzico traffic, `D2` and `D4` reads/writes, and alert events to `5.0`).

#### 3.3.4 Level 2: Process 6.0 (Moderation and Admin)

Parent process: `6.0` Moderation and Admin | Subtasks: `T-17`, `T-24` to `T-26` (`WBS-17.1`, `24.1`, `25.1`, `25.2`, `26.1`, `26.2`) | Use cases: `UC-13`, `UC-18`, `UC-19` | FR: `FR-29`, `FR-40` to `FR-43`.
Reason for decomposition: Separates fail-open AI checks from student reporting, human moderation sanctions, and admin ledger verification.

![DFD Level 2, Process 6.0](images/requirements-analysis/dfd-level-2-moderation.png)

| Subprocess ID | Subprocess name | Input data | Output data | Purpose |
|---|---|---|---|---|
| `6.1` | Run AI Content Check | New post or listing text from `4.0`, AI verdict or error | AI moderation prompt, `ACTIVE` AI or `AI_UNAVAILABLE` case in `D7` | Checks published content asynchronously without auto-hiding (`NFR-10`). |
| `6.2` | Intake User Reports | Report form (`targetType`, `targetId`, `reason`) | `ACTIVE` user report in `D7` | Validates target existence and queues student reports. |
| `6.3` | Apply Moderator Decisions | Queue filters, resolve action (`HIDE_CONTENT`, `WARN_USER`, `SUSPEND_USER`, `DISMISS`) | Hidden content in `D5`, suspended user in `D1`, `SOLVED` case in `D7`, alert to `5.0` | Executes human-approved sanctions and notifies affected users. |
| `6.4` | Admin Roles and Overview | User search, role changes, overview requests | Updated `users.role` in `D1`, usage metrics and ledger-matched *askıda bilet* totals | Restricts role edits and platform totals to `ADMIN` accounts. |

Diagram notes: Boundary flows across `6.1` through `6.4` match Process `6.0` in Level 1 (inputs from Students, Moderators, Admins, AI Provider, and `4.0`; outputs to staff views, AI Provider, stores `D1`, `D5`, `D7`, and `5.0`).

#### 3.3.5 DFD Updates from Requirements Analysis

| Diagram / process affected | Change from Requirements Specification | Reason for change | Related FR / CMP |
|---|---|---|---|
| Level 1 (`1.0`, `2.0`) & Level 2 (`2.5`) | Public profile (`1.0`) and ride history (`2.5`) read `no_show_reports` alongside `revealed_ride_ratings` and exclude funded seats from passenger counts. | Detailed design added `/api/ride-history`, `/api/no-shows/*`, and `noShowCount` on `/api/profiles/:id` while keeping funded seats anonymous. | `FR-05`, `FR-26`, `FR-27`, `NFR-07`; `CMP-02`, `CMP-05` |
| Level 2 (`2.3`) & (`6.4`) | `AdminService.getAdminOverview` checks balances through the `payment_reconciliation` SQL view. | Admin *askıda bilet* totals read straight from `payment_ledger` with no duplicated balance logic in TypeScript. | `FR-25`, `FR-43`, `NFR-06`; `CMP-04`, `CMP-08` |
| Level 2 (`6.1`) & (`6.3`) | `AI_UNAVAILABLE` cases carry an explicit warning flag, and deleted-target cases restrict UI actions to `DISMISS`. | Matches `NFR-10` fail-open review and prevents `409 TARGET_UNAVAILABLE` errors when owners delete reported content. | `FR-40`, `FR-41`, `NFR-10`; `CMP-08` |
| Level 0 | No changes to external entities or boundary flows. | All seven external entities and protocols remain unchanged from Requirements Analysis v2.0. | Whole system |
