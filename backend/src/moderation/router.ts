import { Router } from 'express';
import { authenticate, requireRole } from '../auth/middleware';
import { getModerationCase, listModerationCases, resolveModerationCase } from './service';

export function createModerationRouter(): Router {
  const router = Router();

  router.use(authenticate, requireRole('MODERATOR', 'ADMIN'), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/cases', async (req, res, next) => {
    try {
      res.json(await listModerationCases(req.query));
    } catch (error) {
      next(error);
    }
  });

  router.get('/cases/:id', async (req, res, next) => {
    try {
      res.json(await getModerationCase(req.params.id));
    } catch (error) {
      next(error);
    }
  });

  router.post('/cases/:id/resolve', async (req, res, next) => {
    try {
      res.json(await resolveModerationCase(res.locals.user, req.params.id, req.body));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
