import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import apiRouter from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

const app = express();

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      // Отключаем автоподмену http -> https, иначе на localhost часть браузеров ломает запросы
      directives: { 'upgrade-insecure-requests': null },
    },
  }),
);
app.use(express.json({ limit: '100kb' }));

// Учебный фронтенд (необязательное дополнение, п. 6.1 ТЗ)
app.use(express.static(publicDir));

// REST API
app.use('/api', apiRouter);
app.use('/api', notFoundHandler);

// Остальные несуществующие адреса и централизованная обработка ошибок
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
