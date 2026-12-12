import { Router } from 'express';
import authRoutes from './auth.routes.js';
import authorRoutes from './author.routes.js';
import bookRoutes from './book.routes.js';
import genreRoutes from './genre.routes.js';
import loanRoutes from './loan.routes.js';
import userRoutes from './user.routes.js';

const router = Router();

router.get('/health', (req, res) => {
  res.status(200).json({ data: { status: 'ok', time: new Date().toISOString() } });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/books', bookRoutes);
router.use('/authors', authorRoutes);
router.use('/genres', genreRoutes);
router.use('/loans', loanRoutes);

export default router;
