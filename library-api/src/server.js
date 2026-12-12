import app from './app.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';

async function start() {
  try {
    await prisma.$connect();
  } catch (err) {
    console.error('Не удалось подключиться к PostgreSQL. Проверьте DATABASE_URL в .env и что сервер БД запущен.');
    console.error(err.message);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.log(`Library API запущен: http://localhost:${env.port}`);
    console.log(`Проверка: http://localhost:${env.port}/api/health`);
  });

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
