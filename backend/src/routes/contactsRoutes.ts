import { Router } from 'express';
import {
  archiveContact,
  createContact,
  getContactById,
  listContacts,
  updateContact,
  updateContactCategory,
} from '../controllers/contactsController';
import { requireAuth } from '../middlewares/auth';

const router = Router();

router.use(requireAuth);

router.get('/', listContacts);
router.post('/', createContact);
router.get('/:id', getContactById);
router.put('/:id', updateContact);
router.patch('/:id/category', updateContactCategory);
router.post('/:id/archive', archiveContact);

export default router;
