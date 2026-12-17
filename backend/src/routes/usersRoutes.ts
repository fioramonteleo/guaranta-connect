import { Router } from 'express';
import {
  createUser,
  deleteUser,
  listUsers,
  toggleUserActive,
  updateUser,
} from '../controllers/usersController';
import { requireAuth, requireRole } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);
router.use(requireRole('ADMIN'));

router.get('/', listUsers);
router.post('/', createUser);
router.put('/:id', updateUser);
router.patch('/:id/toggle-active', toggleUserActive);
router.delete('/:id', deleteUser);

export default router;
