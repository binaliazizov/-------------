import { Router } from 'express';
import * as controller from '../controllers/book.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { bookCreateBody, bookListQuery, bookUpdateBody, idParam } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Чтение каталога доступно всем (guest, user, admin)
router.get('/', validate(bookListQuery, 'query'), controller.list);
router.get('/:id', validate(idParam, 'params'), controller.getById);

// Изменение каталога — только admin
router.post('/', requireAuth, requireRole('admin'), validate(bookCreateBody), controller.create);
router.patch(
  '/:id',
  requireAuth,
  requireRole('admin'),
  validate(idParam, 'params'),
  validate(bookUpdateBody),
  controller.update,
);
router.delete('/:id', requireAuth, requireRole('admin'), validate(idParam, 'params'), controller.remove);

export default router;
