import { Router } from 'express';
import * as controller from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { idParam, roleBody } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Все маршруты управления пользователями — только для администратора
router.use(requireAuth, requireRole('admin'));

router.get('/', controller.list);
router.patch('/:id/role', validate(idParam, 'params'), validate(roleBody), controller.setRole);

export default router;
