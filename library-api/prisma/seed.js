// Тестовые данные: 2 пользователя (admin и user), авторы, жанры, книги и одна выдача.
// Запуск: npm run db:seed  (скрипт можно запускать повторно — дубликаты не создаются)
import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const hash = (password) =>
  argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });

const users = [
  { email: 'admin@library.kz', name: 'Администратор', password: 'Admin123!', role: 'admin' },
  { email: 'user@library.kz', name: 'Читатель Тестовый', password: 'User12345!', role: 'user' },
];

const authors = [
  { fullName: 'Абай Кунанбаев', country: 'Казахстан', birthYear: 1845 },
  { fullName: 'Мухтар Ауэзов', country: 'Казахстан', birthYear: 1897 },
  { fullName: 'Фёдор Достоевский', country: 'Россия', birthYear: 1821 },
  { fullName: 'Лев Толстой', country: 'Россия', birthYear: 1828 },
  { fullName: 'Рэй Брэдбери', country: 'США', birthYear: 1920 },
  { fullName: 'Роберт Мартин', country: 'США', birthYear: 1952 },
];

const genres = [
  { name: 'Классика', description: 'Признанные произведения мировой литературы' },
  { name: 'Роман', description: 'Крупная форма художественной прозы' },
  { name: 'Научная фантастика', description: 'Фантастика, основанная на научных допущениях' },
  { name: 'Программирование', description: 'Книги по разработке программного обеспечения' },
];

// ISBN в тестовых данных условные
const books = [
  { title: 'Слова назидания', isbn: '978-0-00-000001-1', publishYear: 1904, author: 'Абай Кунанбаев', genre: 'Классика', totalCopies: 3 },
  { title: 'Путь Абая', isbn: '978-0-00-000002-2', publishYear: 1942, author: 'Мухтар Ауэзов', genre: 'Роман', totalCopies: 4 },
  { title: 'Преступление и наказание', isbn: '978-0-00-000003-3', publishYear: 1866, author: 'Фёдор Достоевский', genre: 'Роман', totalCopies: 5 },
  { title: 'Идиот', isbn: '978-0-00-000004-4', publishYear: 1869, author: 'Фёдор Достоевский', genre: 'Классика', totalCopies: 2 },
  { title: 'Война и мир', isbn: '978-0-00-000005-5', publishYear: 1869, author: 'Лев Толстой', genre: 'Роман', totalCopies: 3 },
  { title: '451 градус по Фаренгейту', isbn: '978-0-00-000006-6', publishYear: 1953, author: 'Рэй Брэдбери', genre: 'Научная фантастика', totalCopies: 4 },
  { title: 'Марсианские хроники', isbn: '978-0-00-000007-7', publishYear: 1950, author: 'Рэй Брэдбери', genre: 'Научная фантастика', totalCopies: 1 },
  { title: 'Чистый код', isbn: '978-0-00-000008-8', publishYear: 2008, author: 'Роберт Мартин', genre: 'Программирование', totalCopies: 2 },
];

async function main() {
  for (const { password, ...data } of users) {
    const passwordHash = await hash(password);
    await prisma.user.upsert({
      where: { email: data.email },
      update: {},
      create: { ...data, passwordHash },
    });
  }

  for (const a of authors) {
    await prisma.author.upsert({ where: { fullName: a.fullName }, update: {}, create: a });
  }
  for (const g of genres) {
    await prisma.genre.upsert({ where: { name: g.name }, update: {}, create: g });
  }

  for (const { author, genre, ...b } of books) {
    const [a, g] = await Promise.all([
      prisma.author.findUnique({ where: { fullName: author } }),
      prisma.genre.findUnique({ where: { name: genre } }),
    ]);
    await prisma.book.upsert({
      where: { isbn: b.isbn },
      update: {},
      create: { ...b, availableCopies: b.totalCopies, authorId: a.id, genreId: g.id },
    });
  }

  // Одна тестовая выдача (только если выдач ещё нет)
  if ((await prisma.loan.count()) === 0) {
    const reader = await prisma.user.findUnique({ where: { email: 'user@library.kz' } });
    const book = await prisma.book.findUnique({ where: { isbn: '978-0-00-000003-3' } });
    await prisma.$transaction([
      prisma.loan.create({
        data: { userId: reader.id, bookId: book.id, dueAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) },
      }),
      prisma.book.update({ where: { id: book.id }, data: { availableCopies: { decrement: 1 } } }),
    ]);
  }

  console.log('Тестовые данные загружены.');
  console.log('  admin: admin@library.kz / Admin123!');
  console.log('  user:  user@library.kz  / User12345!');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
