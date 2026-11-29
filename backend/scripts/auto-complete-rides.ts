import 'dotenv/config';
import { autoCompleteOverdueRides } from '../src/completion/service';
import { prisma } from '../src/lib/prisma';
import { releaseCompletedPayments } from '../src/payments/release';

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set.');
  }

  const summary = await autoCompleteOverdueRides();
  console.log(
    `Auto-complete finished: tripsChecked=${summary.processedTrips}, driverAutoConfirmed=${summary.driverAutoConfirmedCount}, bookingsCompleted=${summary.completedBookingIds.length}, tripsCompleted=${summary.completedTripIds.length}, paymentsReleased=${summary.releasedPaymentIds.length}`,
  );

  // Catch-up: held payments on bookings that were already COMPLETED (WBS-10.2).
  const catchUp = await releaseCompletedPayments();
  console.log(`Release catch-up finished: released=${catchUp.released}, failed=${catchUp.failed}`);
  if (catchUp.failed > 0) process.exitCode = 1;
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'Auto-complete script failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
