import { Router } from 'express';
import {
  connectWhatsApp,
  disconnectWhatsApp,
  getWhatsAppStatus,
  refreshWhatsAppQr,
} from '../controllers/whatsappController';
import { requireAuth, requireRole } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/status', getWhatsAppStatus);
router.post('/connect', requireRole('ADMIN'), connectWhatsApp);
router.post('/disconnect', requireRole('ADMIN'), disconnectWhatsApp);
router.post('/refresh-qr', requireRole('ADMIN'), refreshWhatsAppQr);

export default router;
