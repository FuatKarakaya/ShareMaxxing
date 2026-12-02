# Software Engineering — Requirements Analysis

## Cover Page

|Field|Details|
|---|---|
|**Course**|BLG 411E Software Engineering|
|**Report name**|Requirements Analysis|
|**Project title**|İTÜ ShareMaxxing|
|**Group name / number**|The Goys|
|**Group members**|Mehmet Fuat Karakaya — 150230084, Ege Demir — 150220007, Alperen Akbaş — 150220078, Bünyamin İbrahim Kalaycı — 150230030, Egemen Çevik — 150220012|
|**Instructors**|Tolga Ovatman, Ayşe Tosun Kühn|
|**Submission date**|2026-11-29|
|**Document version**|2.0|

---

## Change Log

Task (`T-##`), deliverable (`D-##`) and WBS IDs match Project Plan v1.2.

|Version|Date|Author(s)|Section(s) affected|Change type|Description of change|
|---|---|---|---|---|---|
|1.0|2026-11-08|All members|1–3|Added|First Requirements Specification.|
|2.0|2026-11-29|All members|3.2|Updated|Personas in five columns, stories numbered `US-01`–`US-28`; each scenario now lists the requirements of its stories (TA review).|
|2.0|2026-11-29|All members|All|Added / Updated|Added Sections 4 and 5; shortened Sections 1–3 for the 7,500-word limit.|

---

## 1. Introduction

İTÜ ShareMaxxing is a web platform for verified `@itu.edu.tr` students. Its core is intercity cost-sharing rides to and from İstanbul: drivers post trips, passengers book seats, and iyzico sandbox payments are held until the ride ends. Students in need can ask for an anonymous *askıda bilet* paid by donors. The same account also covers İstanbul room listings and a campus forum with AI-assisted moderation.

Section 2 lists the requirements, Section 3 the use cases, Section 4 the screens and Section 5 the data model and data flows. *(optional)* marks optional scope.

---

## 2. System Requirements

### 2.1 Functional Requirements

Mandatory requirements use *shall* (`Must`); optional ones use *should* (`Could`).

|Requirement ID|Related task ID(s)|Related deliverable ID(s)|Functional requirement (natural language)|Priority|Verification / acceptance condition|
|---|---|---|---|---|---|
|FR-01|T-01|D-01|The system shall allow sign-up only with an `@itu.edu.tr` email.|Must|Other emails rejected.|
|FR-02|T-01|D-01|The system shall email an expiring code (resend allowed) and activate the account only after a valid code.|Must|Unverified login blocked.|
|FR-03|T-02|D-01|The system shall let verified active users log in and out.|Must|Suspended or unverified users refused.|
|FR-04|T-02|D-01|The system shall enforce `student`, `moderator` and `admin` permissions on all pages and APIs.|Must|Wrong-role requests rejected.|
|FR-05|T-03|D-01, D-04|The system shall let users edit their profile and view public profiles with ride history and revealed ratings.|Must|Edits saved; stats shown.|
|FR-06|T-04|D-01|The system shall use one navigation bar and a responsive layout on all pages.|Must|Every page uses the shared layout.|
|FR-07|T-05|D-02, D-03|The system shall let drivers post trips with cities, departure time, free seats, seat price and optional contact info.|Must|Saved trips appear in search.|
|FR-08|T-05|D-02|The system shall reject trips unless the cities differ and one is İstanbul.|Must|Invalid routes fail.|
|FR-09|T-05, T-11|D-02, D-03|The system shall let drivers edit or cancel trips; cancelling cancels bookings and refunds held payments.|Must|Bookings cancelled, payments refunded.|
|FR-10|T-05|D-02|The system shall show trip contact info only to logged-in verified students.|Must|Logged-out views omit it.|
|FR-11|T-06|D-02|The system shall list trips on a route with free-seat trips first and full trips last, marked full.|Must|Full trips listed last.|
|FR-12|T-06|D-02|The system shall show a trip page with route, price, driver ratings and optional contact info.|Must|All fields shown.|
|FR-13|T-07, T-10|D-02, D-03|The system shall let passengers book a free seat, lowering free seats and starting payment; full trips are rejected.|Must|Seat count drops by one.|
|FR-14|T-07, T-11|D-02, D-03|The system shall let passengers cancel bookings before completion, freeing the seat and refunding payment.|Must|Seat freed, refund done.|
|FR-15|T-07|D-02|The system shall show a "My bookings" page with each booking and payment status.|Must|Own bookings listed.|
|FR-16|T-08|D-02, D-07|*(optional)* The system should offer freed seats on full trips to waitlisted users in queue order, each offer valid 6 hours (or until departure).|Could|Offers follow queue order.|
|FR-17|T-09|D-02, D-03, D-04|The system shall let driver and passenger mark the ride ended after departure, releasing payment, saving history and opening ratings.|Must|Payment released, ratings open.|
|FR-18|T-09|D-02, D-03|The system shall complete unconfirmed rides automatically 48 hours after departure.|Must|Ride completes at +48h.|
|FR-19|T-10|D-03|The system shall take payment via iyzico sandbox and hold it until the ride is completed.|Must|Payment goes `HELD` → `RELEASED`.|
|FR-20|T-10, T-11|D-03|The system shall show clear errors on payment or refund failures and never confirm unpaid bookings.|Must|Declined card confirms nothing.|
|FR-21|T-12|D-03, D-02|The system shall let students create *askıda bilet* requests that hold no seat and expire unpaid at departure.|Must|No seat held.|
|FR-22|T-12|D-03|The system shall list open *askıda bilet* requests with only amount and request date.|Must|No names or routes shown.|
|FR-23|T-13|D-03, D-02|The system shall let donors pay an open request while a seat is free, booking it for the requester and showing a thank-you view.|Must|Requester gets a booking.|
|FR-24|T-13|D-03|The system shall keep donor, requester and driver anonymous to each other and hide ride details from donors.|Must|No identities in responses.|
|FR-25|T-14|D-03, D-09|The system shall log every payment, hold, release, refund and donation in an append-only ledger.|Must|received = held + released + refunded.|
|FR-26|T-15|D-04|The system shall record completed rides in driver and passenger histories.|Must|Ride in both histories.|
|FR-27|T-15|D-04|The system shall let driver or passenger mark the other side as a no-show.|Must|No-show saved.|
|FR-28|T-16|D-04|The system shall let driver and passenger rate each other after the ride, showing scores only after both rate.|Must|Single ratings stay hidden.|
|FR-29|T-17|D-04, D-09|The system shall let students report users, trips, listings or posts.|Must|Report opens a queue case.|
|FR-30|T-18|D-05|The system shall let owners post, edit and delete "have room" or "need room" listings with an İstanbul district and optional contact info.|Must|Only owners can edit.|
|FR-31|T-18|D-05|The system shall filter room listings by district and type.|Must|Filters match.|
|FR-32|T-19|D-06|The system shall let students post questions in six categories (course-related, general, yemekhane, housing, transport, campus life) and answer them.|Must|Posts saved and shown.|
|FR-33|T-19|D-06|The system shall filter forum questions by category.|Must|Filter matches.|
|FR-34|T-21|D-06|The system shall search forum posts by keyword.|Must|Matching posts returned.|
|FR-35|T-20|D-06|*(optional)* The system should let students vote on posts and rank higher-voted posts first.|Could|Votes change order.|
|FR-36|T-34|D-14, D-06|*(optional)* The system should let students tag and filter course-related posts by course code.|Could|Course filter matches.|
|FR-37|T-23|D-13, D-06|*(optional)* The system should answer natural-language questions with links to related posts, offering keyword search when none match.|Could|Links or fallback shown.|
|FR-38|T-22|D-07|The system shall notify users about bookings, cancellations, payments, funded requests, forum replies, 24-hour reminders and optional waitlist offers.|Must|Each event creates a notification.|
|FR-39|T-22|D-07|The system shall show a notification bell with unread count and mark-read actions.|Must|Badge updates.|
|FR-40|T-24|D-08, D-09|The system shall check new posts and listings with AI and queue flagged or failed checks, without hiding content or punishing users automatically.|Must|Flagged and failed checks queued.|
|FR-41|T-25|D-09, D-04|The system shall let moderators and admins hide content, warn or suspend users, or dismiss cases.|Must|Action applied, case closed.|
|FR-42|T-26|D-09|The system shall let admins search users and change roles; moderators cannot.|Must|Only admins change roles.|
|FR-43|T-26|D-09, D-03|The system shall show admins usage numbers and an *askıda bilet* overview that matches the ledger.|Must|Totals match ledger.|

**Notes:** One booking is one seat; an unpaid booking frees its seat after 15 minutes. Tasks `T-27`–`T-33` are internal work verified through Section 2.2.

### 2.2 Non-functional Requirements

|Requirement ID|Quality attribute|Non-functional requirement (natural language)|Applies to|Verification / measurement|
|---|---|---|---|---|
|NFR-01|Security|The system shall require verified `@itu.edu.tr` accounts, check roles, hash passwords and keep secrets out of git.|Whole system|Auth tests, PR review.|
|NFR-02|Security|Users shall see only their own bookings and payments.|FR-13 – FR-20|Cross-user tests.|
|NFR-03|Performance|Main pages and searches shall load within 5 seconds on mobile networks.|Whole system|Lighthouse mobile check.|
|NFR-04|Performance|The system shall work with about 100 simultaneous users.|Search, booking, forum|Load test with 100 virtual users.|
|NFR-05|Usability|The interface shall be in Turkish and usable from 360 px phones to desktop.|Whole system|Phone tests with 3–5 students.|
|NFR-06|Reliability|No payment shall be lost: repeated callbacks are ignored, the ledger is append-only and provider errors are shown.|FR-13 – FR-25|Ledger check, failed-card tests.|
|NFR-07|Privacy|*Askıda bilet* shall stay anonymous, contact info shall be shown only to verified students and emails never on public profiles.|FR-05, FR-10, FR-21 – FR-24, FR-30|Privacy tests on responses.|
|NFR-08|Maintainability|Code shall use TypeScript, reviewed PRs and CI that blocks failing merges.|Whole system|CI and PR logs.|
|NFR-09|Deployment|The system shall run at a public URL and deploy merges to `main` automatically.|Whole system|Live `/health` check.|
|NFR-10|AI reliability|AI flags shall only advise moderators; AI errors queue the item as "AI unavailable" and the content stays published.|FR-40, FR-41|Simulated AI errors.|
|NFR-11|AI reliability|*(optional)* AI search results should link to existing posts and fall back to keyword search.|FR-37|Empty-result tests.|

**Assumptions:** Payments use iyzico sandbox in Turkish lira, stored as integer kuruş. Cloud and AI services use free or student tiers.

---

## 3. Use Cases

### 3.1 User Types

|User type ID|User type / actor|Description and responsibilities|Goals / typical actions|Related requirement ID(s)|
|---|---|---|---|---|
|UT-01|Visitor|Person with an `@itu.edu.tr` email, not logged in.|Sign up, verify email, log in.|FR-01 – FR-03|
|UT-02|Student|Verified İTÜ student (driver, passenger, requester, donor, lister, forum user).|Rides, payments, *askıda bilet*, ratings, reports, housing, forum, notifications.|FR-05 – FR-39|
|UT-03|Moderator|Student with moderation rights.|Review reports and AI cases; hide, warn, suspend, dismiss.|FR-41|
|UT-04|Admin|Moderator rights plus role management.|Change roles; view *askıda bilet* and usage numbers.|FR-25, FR-41 – FR-43|
|UT-05|iyzico (external)|Sandbox payment service.|Hold, release and refund payments.|FR-19, FR-20, FR-23|
|UT-06|Email service (external)|SMTP mail relay.|Send verification codes.|FR-02|
|UT-07|AI provider (external)|Hosted language model.|Check content; optional AI search.|FR-37, FR-40|

**Access:** Visitors see only sign-up and login; students use all main features; moderators also see `/moderasyon`; admins also see `/yonetim`. Suspended users are refused on every request.

### 3.2 User Scenarios

#### Personas

|Persona ID|Persona name|User type ID|Goals and context|Relevant needs or constraints|
|---|---|---|---|---|
|P-01|Elif|UT-01, UT-02|2nd-year student who goes home to Ankara monthly.|Uses her phone; wants cheap seats and rated drivers.|
|P-02|Mert|UT-02|4th-year student who drives to İzmir on weekends.|Shares fuel costs; wants reliable payment after the ride.|
|P-03|Zeynep|UT-02|3rd-year student who cannot pay for a Bursa ride.|Needs support without revealing who she is.|
|P-04|Can|UT-02|Graduate student who pays for others' rides.|Wants a quick, fully anonymous donation.|
|P-05|Deniz|UT-02|1st-year student looking for a room in Sarıyer.|Needs district filters and fast forum answers.|
|P-06|Ayşe|UT-03|Senior student who moderates content.|Needs one queue for AI flags and user reports.|
|P-07|Burak|UT-04|Student affairs administrator.|Needs role controls and correct *askıda bilet* totals.|

#### Scenario Narratives

**SC-01 — Signing up and booking a ride** (P-01 | FR-01–FR-03, FR-06, FR-11–FR-13, FR-15, FR-19, FR-20, FR-38): Elif signs up with her İTÜ email, enters the emailed code and logs in on her phone. She searches İstanbul → Ankara, checks the driver's ratings and books a seat. Her first card is declined with an error; the second payment works, the money is held and she is notified. The booking appears on "My bookings".

**SC-02 — Posting and completing a trip** (P-02 | FR-05, FR-07–FR-10, FR-17, FR-18, FR-26–FR-28): Mert posts an İstanbul → İzmir trip with his phone number, visible only to verified students, and later edits it. After arrival two passengers mark the ride ended; a third never confirms, so it completes after 48 hours. A fourth did not come and is marked no-show. Payment is released, profiles update, and ratings appear once both sides rate.

**SC-03 — Cancellations and refunds** (P-01, P-02 | FR-09, FR-14, FR-20, FR-25, FR-38): Elif cancels a booking she no longer needs and gets her money back. Later Mert's car breaks down and he cancels his trip: all bookings are cancelled, iyzico refunds the passengers, refund rows are added to the ledger and passengers are notified. If a refund fails, the passenger sees a clear error.

**SC-04 — Askıda bilet request and donation** (P-03, P-04 | FR-21–FR-25, FR-38): Zeynep requests an *askıda bilet* on a Bursa trip. Can sees only the amount and date on `/askida-bilet` and pays through iyzico. Zeynep gets the seat; donor, requester and driver stay anonymous to each other.

**SC-05 — Room listing search and post** (P-05 | FR-30, FR-31, FR-40): Deniz filters `/barinma` by Sarıyer and "have room", finds nothing, and posts a "need room" listing with her email. The AI check runs in the background.

**SC-06 — Forum search and Q&A** (P-05 | FR-32–FR-39): Deniz asks the AI search whether the dining hall opens on Saturdays and gets links to old posts; a keyword search in *Yemekhane* finds more. She posts a question with a course code, upvotes a helpful answer, and the bell shows a new reply.

**SC-07 — Content moderation** (P-06 | FR-29, FR-40, FR-41): Ayşe hides an abusive room listing flagged by AI, warns its author, checks a post marked "AI unavailable", and dismisses a harmless user report.

**SC-08 — Admin work** (P-07 | FR-04, FR-25, FR-42, FR-43): Burak makes Ayşe a moderator and checks usage numbers and *askıda bilet* totals that match the ledger.

**SC-09 — Waitlist *(optional)*** (P-01 | FR-16, FR-38): Elif joins the waitlist of a full Friday trip to Ankara. After a cancellation she gets a 6-hour seat offer and books it.

#### User Stories Linked to the Project Plan

|User story ID|Scenario ID|Project Plan WBS activity ID|User story|Related requirement ID(s)|
|---|---|---|---|---|
|US-01|SC-01|WBS-1.1, WBS-1.2, WBS-1.3|As a visitor, I want sign-up with my `@itu.edu.tr` email and a code so only İTÜ students join.|FR-01, FR-02|
|US-02|SC-01|WBS-2.1, WBS-2.3|As a student, I want to log in and out so my account stays safe.|FR-03|
|US-03|SC-08|WBS-2.2|As an admin, I want role checks on every page so unauthorized actions fail.|FR-04|
|US-04|SC-02|WBS-3.1, WBS-3.2|As a student, I want profiles with ride ratings so I can choose trusted people.|FR-05|
|US-05|SC-01|WBS-4.2, WBS-4.3|As a student, I want the same phone-friendly menu and layout on every page.|FR-06|
|US-06|SC-02|WBS-5.1, WBS-5.2|As a driver, I want to post, edit and cancel İstanbul trips to share fuel costs.|FR-07 – FR-10|
|US-07|SC-01|WBS-6.1, WBS-6.2|As a passenger, I want route search that shows trips with free seats first.|FR-11, FR-12|
|US-08|SC-01|WBS-7.1, WBS-7.2|As a passenger, I want to book seats and track my bookings.|FR-13, FR-15|
|US-09|SC-09|WBS-8.1, WBS-8.2|*(optional)* As a passenger, I want to join the waitlist of a full trip.|FR-16|
|US-10|SC-02|WBS-9.1, WBS-9.2|As a driver or passenger, I want rides to end by confirmation or after 48 hours so payment and ratings unlock.|FR-17, FR-18|
|US-11|SC-01|WBS-10.1, WBS-10.2, WBS-10.3|As a passenger, I want my payment held until the ride ends.|FR-19, FR-20|
|US-12|SC-03|WBS-11.1|As a payer, I want automatic refunds when bookings or trips are cancelled.|FR-09, FR-14, FR-20|
|US-13|SC-04|WBS-12.1, WBS-12.2|As a student in need, I want private seat requests that show only amount and date.|FR-21, FR-22|
|US-14|SC-04|WBS-13.1, WBS-13.2|As a donor, I want to pay a request anonymously.|FR-23, FR-24|
|US-15|SC-03|WBS-14.1|As an admin, I want an append-only ledger so all payments add up.|FR-25|
|US-16|SC-02|WBS-15.1|As a student, I want ride history and no-shows recorded.|FR-26, FR-27|
|US-17|SC-02|WBS-16.1, WBS-16.2|As a driver or passenger, I want ratings hidden until both sides rate.|FR-28|
|US-18|SC-07|WBS-17.1|As a student, I want to report users or content to moderators.|FR-29|
|US-19|SC-05|WBS-18.1, WBS-18.2|As a student, I want room listings I can filter by district and type.|FR-30, FR-31|
|US-20|SC-06|WBS-19.1, WBS-19.2|As a student, I want forum questions and answers in categories.|FR-32, FR-33|
|US-21|SC-06|WBS-19.3|*(optional)* As a student, I want course-code tags and filters in the forum.|FR-36|
|US-22|SC-06|WBS-20.1|*(optional)* As a student, I want voting so the best answers rank higher.|FR-35|
|US-23|SC-06|WBS-21.1|As a student, I want keyword search to find existing answers.|FR-34|
|US-24|SC-06|WBS-22.1, WBS-22.2, WBS-22.3|As a student, I want a notification bell with an unread count.|FR-38, FR-39|
|US-25|SC-06|WBS-23.2, WBS-23.3|*(optional)* As a student, I want AI forum search with links to sources.|FR-37|
|US-26|SC-07|WBS-23.1, WBS-24.1|As a moderator, I want AI to queue flagged posts, and posts it could not check.|FR-40|
|US-27|SC-07|WBS-25.1, WBS-25.2|As a moderator, I want one queue to hide content, warn or suspend users, or dismiss cases.|FR-41|
|US-28|SC-08|WBS-26.1, WBS-26.2|As an admin, I want role management and *askıda bilet* and usage numbers.|FR-42, FR-43|
|—|—|WBS-4.1, WBS-27.1 – WBS-29.2|Internal setup (app skeleton, database, CI, load and phone checks, deployment); verified by NFR-03 – NFR-09.|—|
|—|—|WBS-30.1 – WBS-33.1|Reports, guides, demo and slides; not software.|—|

### 3.3 Use Case Diagrams

#### 3.3.1 Whole-System Use Case Diagram

```mermaid
flowchart LR
    V["Visitor"] --> G1(["Accounts (UC-01..03)"])
    S["Student"] --> G1 & G2(["Rides & Payments (UC-04..09)"]) & G3(["Askıda Bilet (UC-11..12)"]) & G4(["Trust (UC-10,13)"]) & G5(["Community & Alerts (UC-14..17)"])
    M["Moderator"] --> G6(["Moderation (UC-18)"])
    A["Admin"] --> G6 & G7(["Admin Tools (UC-19)"])
    G1 --- Mail["Email"]
    G2 & G3 --- Iyz["iyzico"]
    G5 & G6 --- AI["AI Provider"]
```

#### 3.3.2 Accounts

```mermaid
flowchart LR
    V["Visitor"] --> UC01(["UC-01 Sign up"]) & UC02(["UC-02 Log in/out"])
    S["Student"] --> UC02 & UC03(["UC-03 Manage profile"])
    UC01 --- Mail["Email"]
```


#### 3.3.3 Ride Sharing and Payments

```mermaid
flowchart LR
    D["Driver"] --> UC04(["UC-04 Post/edit/cancel trip"]) & UC09(["UC-09 Mark ride ended"])
    P["Passenger"] --> UC05(["UC-05 Search"]) & UC06(["UC-06 Book & pay"]) & UC07(["UC-07 Cancel"]) & UC08(["UC-08 Waitlist (opt)"]) & UC09
    UC04 & UC06 & UC07 & UC09 --- Iyz["iyzico"]
```


#### 3.3.4 Askıda Bilet

```mermaid
flowchart LR
    R["Requester"] --> UC11(["UC-11 Request seat"])
    Dn["Donor"] --> UC12(["UC-12 Fund request"])
    UC12 --- Iyz["iyzico"]
```


#### 3.3.5 Trust and Safety

```mermaid
flowchart LR
    S["Student"] --> UC10(["UC-10 Rate / no-show"]) & UC13(["UC-13 Report"])
```


#### 3.3.6 Housing, Forum and Notifications

```mermaid
flowchart LR
    S["Student"] --> UC14(["UC-14 Room listings"]) & UC15(["UC-15 Forum"]) & UC16(["UC-16 AI search (opt)"]) & UC17(["UC-17 Notifications"])
    UC14 & UC15 & UC16 --- AI["AI Provider"]
```


#### 3.3.7 Moderation and Admin

```mermaid
flowchart LR
    M["Moderator"] --> UC18(["UC-18 Moderation queue"])
    A["Admin"] --> UC18 & UC19(["UC-19 Admin tools"])
    AI["AI Provider"] --- UC18
```


### 3.4 Use Cases

#### 3.4.1 Use Case Coverage Matrix

|Project Plan task ID|Functional requirement ID(s)|Use case ID(s)|Scenario ID(s)|
|---|---|---|---|
|T-01|FR-01, FR-02|UC-01|SC-01|
|T-02|FR-03, FR-04|UC-02|SC-01, SC-08|
|T-03|FR-05|UC-03|SC-02|
|T-04|FR-06|UC-02, UC-03|SC-01|
|T-05|FR-07 – FR-10|UC-04|SC-02, SC-03|
|T-06|FR-11, FR-12|UC-05|SC-01|
|T-07|FR-13 – FR-15|UC-06, UC-07|SC-01, SC-03|
|T-08 *(optional)*|FR-16|UC-08|SC-09|
|T-09|FR-17, FR-18|UC-09|SC-02|
|T-10|FR-19, FR-20|UC-06, UC-09|SC-01|
|T-11|FR-09, FR-14, FR-20|UC-04, UC-07|SC-03|
|T-12|FR-21, FR-22|UC-11|SC-04|
|T-13|FR-23, FR-24|UC-12|SC-04|
|T-14|FR-25|UC-06, UC-07, UC-09, UC-12, UC-19|SC-03, SC-04, SC-08|
|T-15|FR-26, FR-27|UC-10|SC-02|
|T-16|FR-28|UC-10|SC-02|
|T-17|FR-29|UC-13|SC-07|
|T-18|FR-30, FR-31|UC-14|SC-05|
|T-19|FR-32, FR-33|UC-15|SC-06|
|T-20 *(optional)*|FR-35|UC-15|SC-06|
|T-21|FR-34|UC-15|SC-06|
|T-22|FR-38, FR-39|UC-17|SC-01, SC-06|
|T-23 *(optional)*|FR-37|UC-16|SC-06|
|T-24|FR-40|UC-18|SC-05, SC-07|
|T-25|FR-41|UC-18|SC-07|
|T-26|FR-42, FR-43|UC-19|SC-08|
|T-27 – T-33|Internal work (NFR-03 – NFR-09)|—|—|
|T-34 *(optional)*|FR-36|UC-15|SC-06|

#### 3.4.2 UC-01 — Sign up
- **Goal / Actors / Trace:** Create a verified account | UT-01, UT-06 | T-01; FR-01, FR-02.
- **Pre-condition:** Visitor has an unregistered `@itu.edu.tr` email.
- **Main flow:** 1. Actor enters name, email and password. 2. System emails a code valid for 10 minutes. 3. Actor enters it. 4. System activates the account.
- **Alternative / Exceptions:** A1: Actor asks for a new code. E1: Non-İTÜ email rejected. E2: Wrong or expired code rejected; 5 wrong tries need a new code.
- **Post-condition:** Account active.

#### 3.4.3 UC-02 — Log in and log out
- **Goal / Actors / Trace:** Start and end a session | UT-01 – UT-04 | T-02, T-04; FR-03, FR-04, FR-06.
- **Pre-condition:** Account is active.
- **Main flow:** 1. Actor enters email and password. 2. System shows the menu for the user's role. 3. Actor logs out. 4. System ends the session.
- **Alternative / Exceptions:** A1: Pages outside the role are refused. E1: Wrong password, unverified or suspended account refused.
- **Post-condition:** Session matches the role, or has ended.

#### 3.4.4 UC-03 — Manage profile
- **Goal / Actors / Trace:** Edit own profile, see others' reputation | UT-02 | T-03; FR-05.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Actor edits name and bio. 2. System saves them. 3. Actor opens another profile. 4. System shows rides, no-shows and revealed ratings.
- **Alternative / Exceptions:** E1: Invalid input rejected.
- **Post-condition:** Profile saved; no email shown publicly.

#### 3.4.5 UC-04 — Post, edit or cancel a trip
- **Goal / Actors / Trace:** Manage own trips | UT-02 Driver, UT-05 | T-05, T-11; FR-07 – FR-10.
- **Pre-condition:** Driver is logged in.
- **Main flow:** 1. Actor enters cities, time, seats, price and optional contact. 2. System checks the route includes İstanbul and publishes the trip.
- **Alternative / Exceptions:** A1: Actor edits the trip. A2: Actor cancels; System cancels bookings, refunds, logs the refunds and notifies passengers. E1: Invalid route rejected.
- **Post-condition:** Trip published, changed or cancelled.

#### 3.4.6 UC-05 — Search trips
- **Goal / Actors / Trace:** Find trips on a route | UT-02 Passenger | T-06; FR-11, FR-12.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Actor picks two cities. 2. System lists trips, full ones last. 3. Actor opens a trip. 4. System shows details, driver ratings and contact.
- **Alternative / Exceptions:** A1: A full trip offers the waitlist (UC-08). E1: "No trips found".
- **Post-condition:** Trip details shown.

#### 3.4.7 UC-06 — Book a seat and pay
- **Goal / Actors / Trace:** Book a seat, hold the payment | UT-02 Passenger, UT-05 | T-07, T-10, T-14; FR-13, FR-15, FR-19, FR-20, FR-25.
- **Pre-condition:** The trip has a free seat.
- **Main flow:** 1. Actor clicks book. 2. System keeps the seat 15 minutes and opens iyzico. 3. Actor pays. 4. System holds the payment, writes the ledger, confirms the booking and notifies both sides.
- **Alternative / Exceptions:** A1: Unpaid after 15 minutes, the seat is freed. E1: Declined card shows an error.
- **Post-condition:** Booking confirmed; payment held.

#### 3.4.8 UC-07 — Cancel a booking
- **Goal / Actors / Trace:** Cancel and get a refund | UT-02 Passenger, UT-05 | T-07, T-11, T-14; FR-14, FR-20, FR-25.
- **Pre-condition:** Active booking before departure.
- **Main flow:** 1. Actor cancels on "My bookings". 2. System frees the seat, refunds through iyzico, writes the ledger and notifies both sides.
- **Alternative / Exceptions:** A1 (optional): Seat offered to the waitlist (UC-08). E1: Refund error shown.
- **Post-condition:** Booking cancelled; money refunded.

#### 3.4.9 UC-08 — Join a waitlist *(optional)*
- **Goal / Actors / Trace:** Wait for a seat | UT-02 Passenger | T-08; FR-16.
- **Pre-condition:** The trip is full.
- **Main flow:** 1. Actor joins. 2. System saves the position. 3. A freed seat is offered to the first person for 6 hours. 4. Actor books via UC-06.
- **Alternative / Exceptions:** A1: Expired offers move to the next person. E1: Joining twice shows the position.
- **Post-condition:** Seat booked or offered onward.

#### 3.4.10 UC-09 — Mark ride as ended
- **Goal / Actors / Trace:** Finish the ride, pay the driver | UT-02, UT-05 | T-09, T-10, T-14; FR-17 – FR-19, FR-25.
- **Pre-condition:** Departure has passed.
- **Main flow:** 1. Driver and passenger click *Yolculuk Tamamlandı*. 2. System releases the payment, writes the ledger, updates history and opens ratings.
- **Alternative / Exceptions:** A1: Reminder after 24 hours; automatic completion after 48. E1: Button disabled before departure.
- **Post-condition:** Payment released.

#### 3.4.11 UC-10 — Rate or mark a no-show
- **Goal / Actors / Trace:** Rate each other or record a no-show | UT-02 | T-15, T-16; FR-26 – FR-28.
- **Pre-condition:** The ride has ended.
- **Main flow:** 1. Actor gives 1–5 stars. 2. System hides it until the other side rates, then shows both.
- **Alternative / Exceptions:** A1: Actor marks a no-show. E1: Second rating rejected.
- **Post-condition:** Rating or no-show saved.

#### 3.4.12 UC-11 — Create an askıda bilet request
- **Goal / Actors / Trace:** Ask for a paid seat anonymously | UT-02 Requester | T-12; FR-21, FR-22.
- **Pre-condition:** A future trip has free seats.
- **Main flow:** 1. Actor clicks *Askıda Bilet İste*. 2. System lists the request in the pool with only amount and date; no seat is held.
- **Alternative / Exceptions:** A1: Unpaid requests expire at departure. E1: Repeated request rejected.
- **Post-condition:** Request in the pool.

#### 3.4.13 UC-12 — Pay for a request
- **Goal / Actors / Trace:** Pay for a seat anonymously | UT-02 Donor, UT-05 | T-13, T-14; FR-23 – FR-25.
- **Pre-condition:** Request open; seat free.
- **Main flow:** 1. Actor picks a request and pays through iyzico. 2. System holds the payment, writes the ledger, books the seat for the requester, thanks the donor and notifies the requester.
- **Alternative / Exceptions:** E1: Declined or abandoned payment leaves the request open.
- **Post-condition:** Requester booked; all sides anonymous.

#### 3.4.14 UC-13 — Report a user or content
- **Goal / Actors / Trace:** Send something to moderation | UT-02 | T-17; FR-29.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Actor clicks *Bildir* and gives a reason. 2. System opens a case.
- **Alternative / Exceptions:** E1: Empty reason rejected.
- **Post-condition:** Case waits for review.

#### 3.4.15 UC-14 — Post and browse room listings
- **Goal / Actors / Trace:** Find or post a room | UT-02, UT-07 | T-18, T-24; FR-30, FR-31, FR-40.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Actor filters by district and type. 2. System shows listings. 3. Actor posts a listing. 4. System publishes it and starts the AI check.
- **Alternative / Exceptions:** A1: Owner edits or deletes. E1: Missing fields rejected.
- **Post-condition:** Listing published.

#### 3.4.16 UC-15 — Use the forum
- **Goal / Actors / Trace:** Find, ask and answer | UT-02, UT-07 | T-19 – T-21, T-24, T-34; FR-32 – FR-36, FR-38, FR-40.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Actor filters by category or keyword. 2. System lists questions. 3. Actor posts. 4. System saves it, starts the AI check and notifies the question owner.
- **Alternative / Exceptions:** A1 (optional): Voting reorders posts. A2 (optional): Course-code filter. E1: Missing text rejected.
- **Post-condition:** Post published.

#### 3.4.17 UC-16 — AI forum search *(optional)*
- **Goal / Actors / Trace:** Find related posts by question | UT-02, UT-07 | T-23; FR-37.
- **Pre-condition:** Posts are indexed.
- **Main flow:** 1. Actor types a question. 2. System shows linked related posts.
- **Alternative / Exceptions:** E1: No match or AI error offers keyword search.
- **Post-condition:** Links or keyword search shown.

#### 3.4.18 UC-17 — Read notifications
- **Goal / Actors / Trace:** Read alerts | UT-02 | T-22; FR-38, FR-39.
- **Pre-condition:** Student is logged in.
- **Main flow:** 1. Bell shows the unread count. 2. Actor marks alerts read. 3. System updates the count and opens the link.
- **Alternative / Exceptions:** A1: Empty list notice. E1: Removed target notice.
- **Post-condition:** Badge updated.

#### 3.4.19 UC-18 — Handle the moderation queue
- **Goal / Actors / Trace:** Decide on flagged or reported items | UT-03, UT-04, UT-07 | T-24, T-25; FR-40, FR-41.
- **Pre-condition:** The queue has open cases.
- **Main flow:** 1. System queues AI flags and reports without hiding anything. 2. Actor chooses hide, warn, suspend or dismiss. 3. System applies it and closes the case.
- **Alternative / Exceptions:** A1: AI failure keeps content published and queues it as "AI unavailable". E1: Students refused.
- **Post-condition:** Decision applied.

#### 3.4.20 UC-19 — Use admin tools
- **Goal / Actors / Trace:** Manage roles, see numbers | UT-04 | T-14, T-26; FR-25, FR-42, FR-43.
- **Pre-condition:** Admin is logged in.
- **Main flow:** 1. Actor changes a user's role. 2. System saves it. 3. Actor opens the overview. 4. System shows usage and *askıda bilet* totals matching the ledger.
- **Alternative / Exceptions:** E1: Non-admins refused.
- **Post-condition:** Roles updated.

---

## 4. User Interface Model

UI-02 – UI-05 and UI-07 – UI-09 are screenshots of the current app with sample data. UI-01, UI-06 and UI-10 are not built yet, so they are mock-ups made with the app's own styles. All screens share the menu (FR-06), are in Turkish (NFR-05) and support light and dark themes; light is shown. Payment happens on iyzico's own page.

|Screen ID|Screen name|User story ID(s)|Project Plan component(s)|Related requirement or use case ID(s)|
|---|---|---|---|---|
|UI-01|Sign up and verification|US-01, US-02|WBS-1.3, WBS-2.3|FR-01 – FR-03; UC-01, UC-02|
|UI-02|Trip search|US-05, US-07|WBS-6.2|FR-06, FR-11; UC-05|
|UI-03|Trip detail|US-07, US-08, US-18|WBS-6.2, WBS-7.2|FR-12, FR-13, FR-29; UC-05, UC-06, UC-13|
|UI-04|Post a trip|US-06|WBS-5.2|FR-07, FR-08, FR-10; UC-04|
|UI-05|My bookings|US-08, US-09, US-11, US-12|WBS-7.2, WBS-8.2, WBS-10.3|FR-14 – FR-16; UC-06 – UC-08|
|UI-06|Askıda bilet pool|US-13, US-14|WBS-12.2, WBS-13.2|FR-21 – FR-24; UC-11, UC-12|
|UI-07|Room listings|US-19|WBS-18.2|FR-30, FR-31; UC-14|
|UI-08|Student forum|US-20, US-23, US-25|WBS-19.2, WBS-21.1, WBS-23.3|FR-32 – FR-34, FR-37; UC-15, UC-16|
|UI-09|My profile|US-04, US-16, US-17|WBS-3.2|FR-05, FR-26, FR-28; UC-03, UC-10|
|UI-10|Moderation queue|US-26, US-27|WBS-25.2|FR-40, FR-41; UC-18|

### 4.1 UI-01 — Sign up and verification *(mock-up)*

Visitors enter name, İTÜ email and password; other emails show an error. Step 2 takes the emailed code or sends a new one.

![UI-01 Sign up and verification](images/requirements-analysis/ui01-signup.png)

### 4.2 UI-02 — Trip search

Passengers pick two cities or a popular route. Cards show driver, time, price and free seats; full trips come last as "Dolu".

![UI-02 Trip search](images/requirements-analysis/ui02-trip-search.png)

### 4.3 UI-03 — Trip detail

Shows the trip, contact info and driver ratings. "Rezervasyon yap" opens the iyzico page; the report buttons open the report form.

![UI-03 Trip detail](images/requirements-analysis/ui03-trip-detail.png)

### 4.4 UI-04 — Post a trip

Drivers fill required and optional fields beside a live preview; invalid cities show an error (FR-08). The same form edits a trip.

![UI-04 Post a trip](images/requirements-analysis/ui04-post-trip.png)

### 4.5 UI-05 — My bookings

Lists bookings with booking and payment status and progress steps. "Rezervasyonu iptal et" cancels and refunds; waitlist places are listed below.

![UI-05 My bookings](images/requirements-analysis/ui05-my-bookings.png)

### 4.6 UI-06 — Askıda bilet pool *(mock-up)*

Cards show only amount and date. "Bu talebi karşıla" opens the iyzico page, then a thank-you message.

![UI-06 Askıda bilet pool](images/requirements-analysis/ui06-askida-bilet.png)

### 4.7 UI-07 — Room listings

Students filter by district and type. Owners can edit or delete their listings; "İlan ver" opens the form.

![UI-07 Room listings](images/requirements-analysis/ui07-room-listings.png)

### 4.8 UI-08 — Student forum

The optional AI search box suggests example questions and offers keyword search when it finds nothing. Below are keyword search, category filters and questions.

![UI-08 Student forum](images/requirements-analysis/ui08-forum.png)

### 4.9 UI-09 — My profile

Shows completed rides and ratings (shown after both sides rated). Students edit their name and bio below.

![UI-09 My profile](images/requirements-analysis/ui09-profile.png)

### 4.10 UI-10 — Moderation queue *(mock-up)*

Only for moderators and admins. Each case shows source, target, reason and excerpt, with hide, warn, suspend and dismiss buttons.

![UI-10 Moderation queue](images/requirements-analysis/ui10-moderation.png)

---

## 5. Flow Diagrams

### 5.1 General Data Model

Figure 5.1 shows the 19 PostgreSQL tables with keys and cardinalities.

![Figure 5.1 ER Diagram](images/requirements-analysis/er-diagram.png)

- **Accounts:** `users` (unique email, role, status) has 0..1 `email_verification_codes`. `cities` and `istanbul_districts` are lookup tables.
- **Rides:** A user drives 0..* `trips` (one city must be İstanbul; prices in kuruş). A trip has 0..* `bookings` and 0..* `waitlist_entries`; one active entry per student per trip.
- **Askıda bilet and payments:** A `sponsorship_requests` row links to a booking only after payment, so open requests hold no seat. A booking has 0..* `payments` (one not failed); a payment has up to three `payment_ledger` rows, which a database trigger protects from changes.
- **Trust and community:** A booking has up to two `ride_ratings` (shown when both exist) and `no_show_reports`. `housing_listings`, `forum_posts` (answers point to their question), `forum_post_embeddings` and `notifications` belong to users. Each `moderation_cases` row targets exactly one user, trip, listing or post.

### 5.2 Important Data Considerations

|Interface or data exchange|Format or mechanism|Reason for choice|Validation or compatibility constraints|
|---|---|---|---|
|Browser ↔ backend|HTTPS, JSON, login token|Separates React pages from the Express server.|Input checks; role and status checked per request.|
|Money and time|Integer kuruş, UTC timestamps|No rounding errors.|Positive TRY amounts; İstanbul time shown.|
|Backend ↔ iyzico sandbox|HTTPS JSON checkout and callback|Card numbers stay on iyzico's page.|One key per payment, so repeated callbacks are ignored.|
|Backend ↔ email service|SMTP (port 2525, TLS)|Allowed by the cloud host.|Hashed code, 10-minute expiry, 5 tries.|
|Backend ↔ AI provider|HTTPS JSON after saving the post|AI delays do not slow posting.|Errors mark the case "AI unavailable" (NFR-10).|
|Private data in responses|Only chosen fields sent|Keeps *askıda bilet* anonymous; hides emails.|Pool sends only id, amount and date.|

Row locks during booking and the append-only ledger keep seats and money correct under load (NFR-04, NFR-06).

### 5.3 Data Flow Diagrams

#### 5.3.1 Level 0

Figure 5.2 shows the platform as one process with seven external entities: visitors, students, moderators and admins, plus the email service, iyzico and the AI provider.

![Figure 5.2 DFD Level 0](images/requirements-analysis/dfd-level-0.png)

#### 5.3.2 Level 1

Figure 5.3 splits the platform into six processes and seven data stores (D1–D7):

- **1.0 Accounts:** users and codes in D1; codes sent by email.
- **2.0 Rides and payments:** trips, bookings and ratings in D2; payments with iyzico into D4; events to 5.0.
- **3.0 Askıda bilet:** requests in D3; donor payments into D4; seats booked in D2.
- **4.0 Housing and forum:** listings and posts in D5; optional AI search; new content to 6.0.
- **5.0 Notifications:** events from 2.0, 3.0, 4.0 and 6.0 stored in D6 and shown to students.
- **6.0 Moderation and admin:** AI checks and cases in D7; decisions applied to D1 and D5; admin totals from D2–D4.

![Figure 5.3 DFD Level 1](images/requirements-analysis/dfd-level-1.png)

#### 5.3.3 Level 2

Figures 5.4 and 5.5 split Processes 2.0 and 6.0; their outside flows match Level 1.

**Process 2.0:** 2.1 saves and searches trips. 2.2 keeps seats for 15 minutes and makes waitlist offers. 2.3 holds, releases and refunds payments with iyzico and writes D4. 2.4 completes rides and asks 2.3 to release payment. 2.5 saves ratings and no-shows.

![Figure 5.4 DFD Level 2, Process 2.0](images/requirements-analysis/dfd-level-2-rides.png)

**Process 6.0:** 6.1 sends new content to the AI provider and queues flagged or failed checks in D7. 6.2 stores reports. 6.3 applies moderator decisions to D5, D1 and 5.0 and closes cases. 6.4 handles admin roles and totals.

![Figure 5.5 DFD Level 2, Process 6.0](images/requirements-analysis/dfd-level-2-moderation.png)
