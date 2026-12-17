import { Router } from 'express';
import {
  connectWhatsApp,
  disconnectWhatsApp,
  getWhatsAppStatus,
  refreshWhatsAppQr,
} from '../controllers/whatsappController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/status', getWhatsAppStatus);
router.post('/connect', connectWhatsApp);
router.post('/disconnect', disconnectWhatsApp);
router.post('/refresh-qr', refreshWhatsAppQr);

export default router;
