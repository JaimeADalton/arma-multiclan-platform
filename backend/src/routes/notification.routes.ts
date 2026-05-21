import { Router } from 'express';
import { PERMISSIONS } from '../auth/rbac';
import { notificationController } from '../controllers/notification.controller';
import { authenticate } from '../middlewares/auth.middleware';
import { requirePermission } from '../middlewares/permissions';

const router = Router();

router.use(authenticate);
router.post(
  '/:id/retry',
  requirePermission(PERMISSIONS.NOTIFICATION_MANAGE),
  notificationController.retryDelivery.bind(notificationController)
);

export { router as notificationRoutes };
