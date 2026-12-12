import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const loanInclude = {
  book: { select: { id: true, title: true, isbn: true } },
  user: { select: { id: true, name: true, email: true } },
};

/** Выдача книги. userId приходит из подтверждённого req.user.id, а не из тела запроса. */
export function create(userId, bookId) {
  return prisma.$transaction(async (tx) => {
    const book = await tx.book.findUnique({ where: { id: bookId }, select: { id: true } });
    if (!book) throw new AppError(404, 'Книга не найдена');

    const active = await tx.loan.findFirst({ where: { userId, bookId, returnedAt: null } });
    if (active) throw new AppError(409, 'Эта книга уже выдана вам и ещё не возвращена');

    // Атомарное уменьшение: условие availableCopies > 0 защищает от гонки запросов
    const updated = await tx.book.updateMany({
      where: { id: bookId, availableCopies: { gt: 0 } },
      data: { availableCopies: { decrement: 1 } },
    });
    if (updated.count === 0) throw new AppError(409, 'Свободных экземпляров этой книги нет');

    return tx.loan.create({
      data: { userId, bookId, dueAt: new Date(Date.now() + env.loanDays * DAY_MS) },
      include: loanInclude,
    });
  });
}

export function listMine(userId) {
  return prisma.loan.findMany({
    where: { userId },
    include: { book: loanInclude.book },
    orderBy: { borrowedAt: 'desc' },
  });
}

export function listAll({ status }) {
  const where =
    status === 'active' ? { returnedAt: null } : status === 'returned' ? { returnedAt: { not: null } } : {};
  return prisma.loan.findMany({ where, include: loanInclude, orderBy: { borrowedAt: 'desc' } });
}

/** Возврат книги: владелец выдачи или администратор. */
export function giveBack(loanId, actor) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({ where: { id: loanId } });
    if (!loan) throw new AppError(404, 'Выдача не найдена');

    if (loan.userId !== actor.id && actor.role !== 'admin') {
      throw new AppError(403, 'Недостаточно прав: это чужая выдача');
    }

    // Условие returnedAt: null защищает от двойного возврата при параллельных запросах
    const closed = await tx.loan.updateMany({
      where: { id: loanId, returnedAt: null },
      data: { returnedAt: new Date() },
    });
    if (closed.count === 0) throw new AppError(409, 'Книга уже возвращена');

    await tx.book.update({ where: { id: loan.bookId }, data: { availableCopies: { increment: 1 } } });
    return tx.loan.findUnique({ where: { id: loanId }, include: loanInclude });
  });
}
