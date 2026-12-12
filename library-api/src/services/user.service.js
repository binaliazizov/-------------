import { prisma, publicUserSelect } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

export function list() {
  return prisma.user.findMany({ select: publicUserSelect, orderBy: { id: 'asc' } });
}

export async function setRole(targetId, role, actor) {
  if (targetId === actor.id) {
    throw new AppError(400, 'Нельзя изменить собственную роль');
  }
  // Если пользователя нет, Prisma выбросит P2025 -> errorHandler вернёт 404
  return prisma.user.update({
    where: { id: targetId },
    data: { role },
    select: publicUserSelect,
  });
}
