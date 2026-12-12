import './env.js';
import { PrismaClient } from '@prisma/client';

// Единый экземпляр клиента Prisma на всё приложение
export const prisma = new PrismaClient();

// Поля пользователя, которые разрешено возвращать клиенту.
// passwordHash сюда намеренно НЕ входит.
export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
};
