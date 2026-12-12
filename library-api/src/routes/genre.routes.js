import { Router } from 'express';
import * as controller from '../controllers/genre.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { genreCreateBody, genreUpdateBody, idParam } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.get('/', controller.list);

router.post('/', requireAuth, requireRole('admin'), validate(genreCreateBody), controller.create);
router.patch(
  '/:id',
  requireAuth,
  requireRole('admin'),
  validate(idParam, 'params'),
  validate(genreUpdateBody),
  controller.update,
);
router.delete('/:id', requireAuth, requireRole('admin'), validate(idParam, 'params'), controller.remove);

export default router;
