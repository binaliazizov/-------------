import { Router } from 'express';
import * as controller from '../controllers/author.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { authorCreateBody, authorUpdateBody, idParam } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.get('/', controller.list);
router.get('/:id', validate(idParam, 'params'), controller.getById);

router.post('/', requireAuth, requireRole('admin'), validate(authorCreateBody), controller.create);
router.patch(
  '/:id',
  requireAuth,
  requireRole('admin'),
  validate(idParam, 'params'),
  validate(authorUpdateBody),
  controller.update,
);
router.delete('/:id', requireAuth, requireRole('admin'), validate(idParam, 'params'), controller.remove);

export default router;
