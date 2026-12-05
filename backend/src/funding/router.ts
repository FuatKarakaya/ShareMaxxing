import { Router } from 'express';
import { authenticate } from '../auth/middleware';
import { ApiError } from '../lib/errors';
import type { PaymentProvider } from '../payments/provider';
import { requireProvider } from '../payments/refunds';
import { clientIp } from '../payments/router';
import { fundRequest, getDonation } from './donations';
import { cancelFundingRequest, createFundingRequest, listFundingPool, listMyFundingRequests } from './service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} geçerli bir kimlik olmalıdır.`);
  }
  return value.toLowerCase();
}

// Askıda bilet requests (WBS-12.1) and anonymous donor payment (WBS-13.1).
export function createFundingRouter(getProvider: () => PaymentProvider): Router {
  const router = Router();
  router.use(authenticate, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.post('/', async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      res.status(201).json({ request: await createFundingRequest(res.locals.user.id, uuid(body.tripId, 'tripId')) });
    } catch (error) { next(error); }
  });

  // The caller's own requests, with their trip.
  router.get('/mine', async (_req, res, next) => {
    try { res.json({ requests: await listMyFundingRequests(res.locals.user.id) }); } catch (error) { next(error); }
  });

  // The anonymous pool: ID, amount and request day only.
  router.get('/pool', async (_req, res, next) => {
    try { res.json({ requests: await listFundingPool(res.locals.user.id) }); } catch (error) { next(error); }
  });

  router.post('/:requestId/cancel', async (req, res, next) => {
    try {
      res.json({ request: await cancelFundingRequest(res.locals.user.id, uuid(req.params.requestId, 'requestId')) });
    } catch (error) { next(error); }
  });

  // A donor pays for a request from the pool. The frontend redirects to paymentPageUrl.
  router.post('/:requestId/fund', async (req, res, next) => {
    try {
      const requestId = uuid(req.params.requestId, 'requestId');
      const result = await fundRequest(requireProvider(getProvider), res.locals.user.id, requestId, {
        ip: clientIp(req),
        apiOrigin: `${req.protocol}://${req.get('host')}`,
      });
      res.status(201).json(result);
    } catch (error) { next(error); }
  });

  // The donor's own receipt: status and amount only.
  router.get('/donations/:paymentId', async (req, res, next) => {
    try {
      res.json({ donation: await getDonation(res.locals.user.id, uuid(req.params.paymentId, 'paymentId')) });
    } catch (error) { next(error); }
  });

  return router;
}
