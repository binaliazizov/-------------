import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

// Связанные данные, которые возвращаются вместе с книгой (Prisma include + select)
const bookInclude = {
  author: { select: { id: true, fullName: true } },
  genre: { select: { id: true, name: true } },
};

async function ensureRelationsExist({ authorId, genreId }) {
  if (authorId !== undefined) {
    const author = await prisma.author.findUnique({ where: { id: authorId }, select: { id: true } });
    if (!author) throw new AppError(404, 'Указанный автор не найден');
  }
  if (genreId !== undefined) {
    const genre = await prisma.genre.findUnique({ where: { id: genreId }, select: { id: true } });
    if (!genre) throw new AppError(404, 'Указанный жанр не найден');
  }
}

export async function list({ page, limit, search, authorId, genreId, available }) {
  const where = {
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { author: { fullName: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
    ...(authorId ? { authorId } : {}),
    ...(genreId ? { genreId } : {}),
    ...(available ? { availableCopies: { gt: 0 } } : {}),
  };

  const [total, data] = await prisma.$transaction([
    prisma.book.count({ where }),
    prisma.book.findMany({
      where,
      include: bookInclude,
      orderBy: { id: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

export async function getById(id) {
  const book = await prisma.book.findUnique({ where: { id }, include: bookInclude });
  if (!book) throw new AppError(404, 'Книга не найдена');
  return book;
}

export async function create(input) {
  await ensureRelationsExist(input);
  const totalCopies = input.totalCopies ?? 1;
  return prisma.book.create({
    data: { ...input, totalCopies, availableCopies: totalCopies },
    include: bookInclude,
  });
}

export async function update(id, input) {
  const current = await getById(id);
  await ensureRelationsExist(input);

  const data = { ...input };
  if (input.totalCopies !== undefined) {
    // Сохраняем число выданных экземпляров: свободных = новое всего − выдано
    const onLoan = current.totalCopies - current.availableCopies;
    const available = input.totalCopies - onLoan;
    if (available < 0) {
      throw new AppError(409, `Нельзя установить ${input.totalCopies} экз.: сейчас выдано ${onLoan}`);
    }
    data.availableCopies = available;
  }

  return prisma.book.update({ where: { id }, data, include: bookInclude });
}

export async function remove(id) {
  await getById(id);
  // Если по книге есть выдачи (в т.ч. в истории), БД не даст удалить -> 409
  await prisma.book.delete({ where: { id } });
}
