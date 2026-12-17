import { Router } from 'express';
import {
  createQuickReply,
  deleteQuickReply,
  listAuditLogs,
  listCategories,
  listQuickReplies,
  triggerDatabaseBackup,
} from '../controllers/settingsController';
import { requireAuth, requireRole } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/categories', listCategories);
router.get('/quick-replies', listQuickReplies);
router.post('/quick-replies', requireRole('ADMIN'), createQuickReply);
router.delete('/quick-replies/:id', requireRole('ADMIN'), deleteQuickReply);
router.get('/audit-logs', requireRole('ADMIN'), listAuditLogs);
router.post('/backup', requireRole('ADMIN'), triggerDatabaseBackup);

export default router;
