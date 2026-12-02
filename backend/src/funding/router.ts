import { Router } from 'express';
import { authenticate } from '../auth/middleware';
import { ApiError } from '../lib/errors';
import { cancelFundingRequest, createFundingRequest, listFundingPool, listMyFundingRequests } from './service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuid(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UUID.test(value)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${field} geçerli bir kimlik olmalıdır.`);
  }
  return value.toLowerCase();
}

// Askıda bilet requests (WBS-12.1). Donor payment is WBS-13.1.
export function createFundingRouter(): Router {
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

  return router;
}
