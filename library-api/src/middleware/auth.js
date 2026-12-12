import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma, publicUserSelect } from '../config/prisma.js';
import { AppError, asyncHandler } from './errors.js';

/**
 * requireAuth — проверяет заголовок Authorization: Bearer <accessToken>,
 * валидирует JWT и кладёт подтверждённого пользователя в req.user.
 * Нет/неверный/просроченный токен -> 401.
 */
export const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Требуется авторизация: передайте заголовок Authorization: Bearer <accessToken>');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Срок действия токена истёк' : 'Недействительный токен';
    throw new AppError(401, message);
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(userId)) {
    throw new AppError(401, 'Недействительный токен');
  }

  // Роль и существование пользователя берём из БД, а не из токена, чтобы изменения прав действовали сразу
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user) {
    throw new AppError(401, 'Пользователь токена не найден');
  }

  req.user = user;
  next();
});

/**
 * requireRole('admin') — пропускает только пользователей с указанными ролями.
 * Должен стоять ПОСЛЕ requireAuth. Недостаточно прав -> 403.
 */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError(401, 'Требуется авторизация'));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError(403, 'Недостаточно прав для выполнения операции'));
  }
  return next();
};
