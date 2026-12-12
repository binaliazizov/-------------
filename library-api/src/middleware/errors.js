import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

/** Ожидаемая (прикладная) ошибка с HTTP-статусом. */
export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
  }
}

/** Оборачивает async-обработчик, чтобы ошибки попадали в errorHandler. */
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/** 404 для несуществующих маршрутов. */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: { status: 404, message: `Маршрут ${req.method} ${req.originalUrl} не найден` },
  });
}

/** Централизованная обработка ошибок: единый JSON-формат { error: { status, message, details? } }. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = 500;
  let message = 'Внутренняя ошибка сервера';
  let details;

  if (err instanceof AppError) {
    status = err.status;
    message = err.message;
    details = err.details;
  } else if (err instanceof ZodError) {
    status = 400;
    message = 'Ошибка валидации входных данных';
    details = err.issues.map((issue) => ({
      field: issue.path.join('.') || '(body)',
      message: issue.message,
    }));
  } else if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      status = 409;
      message = 'Запись с такими уникальными данными уже существует';
      details = { fields: err.meta?.target };
    } else if (err.code === 'P2003') {
      status = 409;
      message = 'Операция нарушает связи между данными (есть связанные записи)';
    } else if (err.code === 'P2025') {
      status = 404;
      message = 'Запись не найдена';
    }
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Некорректный JSON в теле запроса';
  } else if (err.type === 'entity.too.large') {
    status = 400;
    message = 'Тело запроса слишком большое';
  }

  if (status === 500) {
    // Подробности пишем только в лог сервера, клиенту их не отдаём
    console.error(err);
  }

  res.status(status).json({ error: { status, message, ...(details ? { details } : {}) } });
}
