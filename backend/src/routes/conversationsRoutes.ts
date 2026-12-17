import { Router } from 'express';
import {
  forwardMessage,
  getConversationById,
  listConversationMessages,
  listConversations,
  markConversationRead,
  markConversationUnread,
  postMessage,
  updateConversationStatus,
} from '../controllers/conversationsController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/', listConversations);
router.get('/:id', getConversationById);
router.get('/:id/messages', listConversationMessages);
router.post('/:id/messages', postMessage);
router.post('/:id/forward', forwardMessage);
router.patch('/:id/status', updateConversationStatus);
router.post('/:id/read', markConversationRead);
router.post('/:id/unread', markConversationUnread);

export default router;
