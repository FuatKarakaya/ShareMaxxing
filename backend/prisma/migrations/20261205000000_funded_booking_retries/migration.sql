-- WBS-13.1: a donor's payment that is declined or abandoned gives the request back to the pool
-- (UC-12 E1/A1). Its booking becomes EXPIRED and keeps the request link, and the next donor
-- creates a new booking for the same request. So the request may have several bookings over
-- time, but at most one live (seat-holding) booking at once.
DROP INDEX "bookings_sponsorship_request_id_key";

CREATE UNIQUE INDEX "one_live_funded_booking"
  ON "bookings"("sponsorship_request_id")
  WHERE status IN ('PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED');
