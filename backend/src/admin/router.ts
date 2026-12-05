import { Router } from 'express';
import { authenticate, requireAdmin } from '../auth/middleware';
import { getAdminOverview } from './overview';
import { listAdminUsers, updateAdminUser } from './users';

// Admin-only API namespace (FR-04, FR-42, FR-43).
// Role enforcement runs before any sub-route so non-admins always receive 403.
export function createAdminRouter(): Router {
  const router = Router();

  router.use(authenticate, requireAdmin, (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/access', (_req, res) => {
    res.json({
      role: res.locals.user.role,
      capabilities: ['USER_MANAGEMENT', 'ROLE_MANAGEMENT', 'SPONSORSHIP_OVERVIEW', 'USAGE_STATS'],
    });
  });

  router.get('/overview', async (_req, res, next) => {
    try {
      res.json(await getAdminOverview());
    } catch (error) {
      next(error);
    }
  });

  router.get('/users', async (req, res, next) => {
    try {
      res.json(await listAdminUsers(req.query));
    } catch (error) {
      next(error);
    }
  });

  router.patch('/users/:id', async (req, res, next) => {
    try {
      res.json(await updateAdminUser(res.locals.user.id, req.params.id, req.body));
    } catch (error) {
      next(error);
    }
  });

  return router;
}
