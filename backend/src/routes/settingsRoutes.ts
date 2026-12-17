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
router.post('/quick-replies', createQuickReply);
router.delete('/quick-replies/:id', deleteQuickReply);
router.get('/audit-logs', requireRole('ADMIN', 'SUPERVISOR'), listAuditLogs);
router.post('/backup', requireRole('ADMIN'), triggerDatabaseBackup);

export default router;
