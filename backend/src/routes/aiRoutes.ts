import { Router } from 'express';
import {
  extractContactData,
  getAiStatus,
  suggestReply,
  testAiConnection,
} from '../controllers/aiController';
import { requireAuth, requireRole } from '../middlewares/auth';
import { aiRateLimiter } from '../middlewares/rateLimiter';
import { runAiClassificationCycle } from '../jobs/aiClassificationJob';

const router = Router();

router.use(requireAuth);
router.use(aiRateLimiter);

router.get('/status', requireRole('ADMIN'), getAiStatus);
router.post('/test-connection', requireRole('ADMIN'), testAiConnection);
router.post('/suggest-reply', suggestReply);
router.post('/extract-contact-data', extractContactData);
router.post('/run-cron', requireRole('ADMIN'), async (_req, res, next) => {
  try {
    const summary = await runAiClassificationCycle();
    res.json({ ok: true, summary });
  } catch (err) {
    next(err);
  }
});

export default router;
