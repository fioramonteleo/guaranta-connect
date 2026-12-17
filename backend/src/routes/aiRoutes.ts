import { Router } from 'express';
import {
  extractContactData,
  getAiStatus,
  suggestReply,
  testAiConnection,
} from '../controllers/aiController';
import { requireAuth } from '../middlewares/auth';
import { aiRateLimiter } from '../middlewares/rateLimiter';

const router = Router();

router.use(requireAuth);
router.use(aiRateLimiter);

router.get('/status', getAiStatus);
router.post('/test-connection', testAiConnection);
router.post('/suggest-reply', suggestReply);
router.post('/extract-contact-data', extractContactData);

export default router;
