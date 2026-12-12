import { Router } from 'express';
import * as controller from '../controllers/loan.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { idParam, loanCreateBody, loanListQuery } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// Все операции с выдачами требуют входа (guest получает 401)
router.use(requireAuth);

router.post('/', validate(loanCreateBody), controller.create);
router.get('/my', controller.listMine);
router.get('/', requireRole('admin'), validate(loanListQuery, 'query'), controller.listAll);
router.patch('/:id/return', validate(idParam, 'params'), controller.giveBack);

export default router;
