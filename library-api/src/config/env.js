import 'dotenv/config';

const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Не заданы переменные окружения: ${missing.join(', ')}.`);
  console.error('Скопируйте .env.example в .env и заполните значения (см. README.md).');
  process.exit(1);
}

if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET слишком короткий: нужно не менее 32 символов.');
  process.exit(1);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  loanDays: Number(process.env.LOAN_DAYS) || 14,
};
