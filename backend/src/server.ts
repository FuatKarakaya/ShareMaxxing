import 'dotenv/config';
import { createApp } from './app';
import { getJwtSecret } from './lib/tokens';
import { createPaymentProvider, type PaymentProvider } from './payments';
import { startRefundRetries } from './payments/refunds';

// Fail on missing configuration before accepting requests.
getJwtSecret();
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be set.');
}

// One provider for the API and the refund sweep: the fake provider keeps its state in
// memory. A missing payment configuration does not stop the API; payment endpoints
// then answer 503 and owed refunds wait until the provider is configured.
let paymentProvider: PaymentProvider | undefined;
try {
  paymentProvider = createPaymentProvider();
} catch (error) {
  console.error('Payments are not configured:', error instanceof Error ? error.message : error);
}

const app = createApp(undefined, paymentProvider);
// Retries refunds that are still owed, at start-up and every minute (WBS-11.1).
if (paymentProvider) startRefundRetries(paymentProvider);

const port = Number(process.env.PORT ?? 3000);

app.listen(port, () => {
  console.log(`ShareMaxxing API listening on port ${port}`);
});
