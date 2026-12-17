import { Router } from 'express';
import {
  archiveContact,
  createContact,
  getContactById,
  listContactDivergences,
  listContacts,
  resolveContactDivergence,
  updateContact,
  updateContactCategory,
} from '../controllers/contactsController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/', listContacts);
router.post('/', createContact);
router.patch('/divergences/:divergenceId', resolveContactDivergence);
router.get('/:id', getContactById);
router.get('/:id/divergences', listContactDivergences);
router.put('/:id', updateContact);
router.patch('/:id/category', updateContactCategory);
router.post('/:id/archive', archiveContact);

export default router;
