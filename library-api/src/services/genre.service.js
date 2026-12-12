import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

async function ensureExists(id) {
  const genre = await prisma.genre.findUnique({ where: { id } });
  if (!genre) throw new AppError(404, 'Жанр не найден');
  return genre;
}

export function list() {
  return prisma.genre.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { books: true } } },
  });
}

export function create(data) {
  return prisma.genre.create({ data });
}

export async function update(id, data) {
  await ensureExists(id);
  return prisma.genre.update({ where: { id }, data });
}

export async function remove(id) {
  await ensureExists(id);
  // Если в жанре есть книги, БД не даст удалить (onDelete: Restrict) -> 409
  await prisma.genre.delete({ where: { id } });
}
