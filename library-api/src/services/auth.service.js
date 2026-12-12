import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma, publicUserSelect } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

// Параметры Argon2id (рекомендации OWASP: 19 МиБ памяти, 2 прохода, 1 поток)
const ARGON_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export const hashPassword = (password) => argon2.hash(password, ARGON_OPTIONS);

// Фиктивный хеш: чтобы время ответа login не выдавало, существует ли email
const DUMMY_HASH = await hashPassword('dummy-password-for-timing');

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: env.jwtExpiresIn,
  });
}

/** Публичная регистрация: роль ВСЕГДА user, что бы ни прислал клиент. */
export async function register({ email, name, password }) {
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new AppError(409, 'Пользователь с таким email уже зарегистрирован');
  }

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { email, name, passwordHash, role: 'user' },
    select: publicUserSelect,
  });

  return { user, accessToken: signAccessToken(user) };
}

export async function login({ email, password }) {
  const record = await prisma.user.findUnique({ where: { email } });
  const isValid = await argon2.verify(record ? record.passwordHash : DUMMY_HASH, password);

  if (!record || !isValid) {
    throw new AppError(401, 'Неверный email или пароль');
  }

  const user = {
    id: record.id,
    email: record.email,
    name: record.name,
    role: record.role,
    createdAt: record.createdAt,
  };
  return { user, accessToken: signAccessToken(user) };
}
