import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

export function list() {
  return prisma.author.findMany({
    orderBy: { fullName: 'asc' },
    include: { _count: { select: { books: true } } },
  });
}

/** Автор вместе со своими книгами (связанный запрос через include). */
export async function getById(id) {
  const author = await prisma.author.findUnique({
    where: { id },
    include: {
      books: {
        select: { id: true, title: true, isbn: true, publishYear: true, availableCopies: true },
        orderBy: { title: 'asc' },
      },
    },
  });
  if (!author) throw new AppError(404, 'Автор не найден');
  return author;
}

export function create(data) {
  return prisma.author.create({ data });
}

export async function update(id, data) {
  await getById(id);
  return prisma.author.update({ where: { id }, data });
}

export async function remove(id) {
  await getById(id);
  // Если у автора есть книги, БД не даст удалить (onDelete: Restrict) -> 409
  await prisma.author.delete({ where: { id } });
}
