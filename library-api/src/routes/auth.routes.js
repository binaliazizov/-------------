import { Router } from 'express';
import * as controller from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { loginBody, registerBody } from '../middleware/schemas.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.post('/register', validate(registerBody), controller.register);
router.post('/login', validate(loginBody), controller.login);
router.get('/me', requireAuth, controller.me);

export default router;
