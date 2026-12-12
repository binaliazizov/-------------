import { z } from 'zod';

// ---------- Сообщения об ошибках на русском языке ----------
const typeNames = {
  string: 'строка',
  number: 'число',
  integer: 'целое число',
  boolean: 'логическое значение',
  object: 'объект',
  array: 'массив',
};

z.setErrorMap((issue, ctx) => {
  switch (issue.code) {
    case z.ZodIssueCode.invalid_type:
      if (issue.received === 'undefined') return { message: 'Поле обязательно' };
      return { message: `Ожидался тип: ${typeNames[issue.expected] ?? issue.expected}` };
    case z.ZodIssueCode.too_small:
      if (issue.type === 'string') return { message: `Минимальная длина — ${issue.minimum} симв.` };
      if (issue.type === 'number') return { message: `Значение не может быть меньше ${issue.minimum}` };
      break;
    case z.ZodIssueCode.too_big:
      if (issue.type === 'string') return { message: `Максимальная длина — ${issue.maximum} симв.` };
      if (issue.type === 'number') return { message: `Значение не может быть больше ${issue.maximum}` };
      break;
    case z.ZodIssueCode.invalid_string:
      if (issue.validation === 'email') return { message: 'Некорректный адрес электронной почты' };
      break;
    case z.ZodIssueCode.invalid_enum_value:
      return { message: `Допустимые значения: ${issue.options.join(', ')}` };
    default:
      break;
  }
  return { message: ctx.defaultError };
});

// ---------- Общие элементы ----------
const currentYear = new Date().getFullYear();
const id = z.coerce.number().int().min(1);

const atLeastOne = (schema) =>
  schema.refine((obj) => Object.keys(obj).length > 0, {
    message: 'Передайте хотя бы одно поле для изменения',
  });

export const idParam = z.object({ id });

// ---------- Аутентификация и пользователи ----------
export const registerBody = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  name: z.string().trim().min(2).max(100),
  password: z
    .string()
    .min(8)
    .max(128)
    .regex(/\p{L}/u, 'Пароль должен содержать хотя бы одну букву')
    .regex(/\d/, 'Пароль должен содержать хотя бы одну цифру'),
  // Любое другое поле (в том числе role) отбрасывается: роль при регистрации всегда "user"
});

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
});

export const roleBody = z.object({
  role: z.enum(['user', 'admin']),
});

// ---------- Книги ----------
const bookFields = z.object({
  title: z.string().trim().min(1).max(255),
  isbn: z
    .string()
    .trim()
    .regex(/^[0-9Xx-]{10,17}$/, 'ISBN: от 10 до 17 символов (цифры, дефис, X)'),
  publishYear: z.number().int().min(1000).max(currentYear + 1),
  description: z.string().trim().max(2000).nullable().optional(),
  totalCopies: z.number().int().min(1).max(1000).optional(),
  authorId: z.number().int().min(1),
  genreId: z.number().int().min(1),
});

export const bookCreateBody = bookFields;
export const bookUpdateBody = atLeastOne(bookFields.partial());

export const bookListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  authorId: id.optional(),
  genreId: id.optional(),
  available: z.enum(['true', 'false']).optional().transform((v) => v === 'true'),
});

// ---------- Авторы ----------
const authorFields = z.object({
  fullName: z.string().trim().min(2).max(150),
  country: z.string().trim().max(100).nullable().optional(),
  birthYear: z.number().int().min(1).max(currentYear).nullable().optional(),
});

export const authorCreateBody = authorFields;
export const authorUpdateBody = atLeastOne(authorFields.partial());

// ---------- Жанры ----------
const genreFields = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).nullable().optional(),
});

export const genreCreateBody = genreFields;
export const genreUpdateBody = atLeastOne(genreFields.partial());

// ---------- Выдачи ----------
// Поле userId здесь намеренно отсутствует: владелец берётся из req.user.id
export const loanCreateBody = z.object({
  bookId: z.number().int().min(1),
});

export const loanListQuery = z.object({
  status: z.enum(['active', 'returned']).optional(),
});
