import { Router } from 'express';
import { authenticate } from '../auth/middleware';
import {
  createNoShowReport,
  getBookingNoShowStatus,
  getRideHistory,
  getUserNoShowSummary,
} from './service';

export function createRideHistoryRouter(): Router {
  const router = Router();
  router.use(authenticate, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/', async (req, res, next) => {
    try {
      const result = await getRideHistory(res.locals.user.id, req.query);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

export function createNoShowsRouter(): Router {
  const router = Router();
  router.use(authenticate, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/', async (req, res, next) => {
    try {
      const result = await createNoShowReport(res.locals.user.id, req.body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/booking/:bookingId', async (req, res, next) => {
    try {
      const result = await getBookingNoShowStatus(res.locals.user.id, req.params.bookingId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/user/:userId', async (req, res, next) => {
    try {
      const result = await getUserNoShowSummary(req.params.userId);
      res.json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
