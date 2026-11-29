import 'dotenv/config';
import { autoCompleteOverdueRides } from '../src/completion/service';
import { prisma } from '../src/lib/prisma';

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set.');
  }

  const summary = await autoCompleteOverdueRides();
  console.log(
    `Auto-complete finished: tripsChecked=${summary.processedTrips}, driverAutoConfirmed=${summary.driverAutoConfirmedCount}, bookingsCompleted=${summary.completedBookingIds.length}, tripsCompleted=${summary.completedTripIds.length}`,
  );
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'Auto-complete script failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
