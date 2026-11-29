import 'dotenv/config';
import { prisma } from '../src/lib/prisma';
import { sendDueRideEndReminders } from '../src/notifications/events';

// npm run notifications:reminders — sends one-time 24h ride-end confirmation reminders (WBS-22.2).
async function main() {
  const result = await sendDueRideEndReminders();
  console.log(`Ride reminders checked: ${result.tripCount} due trip(s), ${result.sentCount} notification(s) sent.`);
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'Ride reminder run failed.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
