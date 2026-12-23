import { Router } from 'express';
import { authenticate } from '../auth/middleware';
import {
  getBookingRatingStatus,
  getUserRevealedRatings,
  listPendingRatings,
  submitRating,
} from './service';

export function createRatingsRouter(): Router {
  const router = Router();

  router.use(authenticate, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/pending', async (_req, res, next) => {
    try {
      res.json(await listPendingRatings(res.locals.user.id));
    } catch (error) {
      next(error);
    }
  });

  router.get('/booking/:bookingId', async (req, res, next) => {
    try {
      res.json(await getBookingRatingStatus(res.locals.user.id, req.params.bookingId));
    } catch (error) {
      next(error);
    }
  });

  router.get('/user/:userId', async (req, res, next) => {
    try {
      res.json(await getUserRevealedRatings(req.params.userId));
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      res.status(201).json(await submitRating(res.locals.user.id, req.body));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
