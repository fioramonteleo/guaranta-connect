import { Router } from 'express';
import authRoutes from './authRoutes';
import contactsRoutes from './contactsRoutes';
import conversationsRoutes from './conversationsRoutes';
import aiRoutes from './aiRoutes';
import whatsappRoutes from './whatsappRoutes';
import settingsRoutes from './settingsRoutes';
import usersRoutes from './usersRoutes';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'guaranta-connect-backend',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
router.use('/contacts', contactsRoutes);
router.use('/conversations', conversationsRoutes);
router.use('/ai', aiRoutes);
router.use('/whatsapp', whatsappRoutes);
router.use('/settings', settingsRoutes);

export default router;
