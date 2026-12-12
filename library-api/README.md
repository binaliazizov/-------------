# Library API — REST API для системы управления библиотекой

Курсовая работа по ПМ4 «Разработка браузерных приложений», специальность 06130100 «Программное обеспечение (по видам)».
Тема: **«Разработка REST API для системы управления библиотекой»**.

Серверное приложение на **Node.js (ES Modules) + Express.js + Prisma ORM + PostgreSQL** с регистрацией, входом по JWT,
ролями `user` / `admin`, полным CRUD книг, связанными запросами, валидацией и централизованной обработкой ошибок.
Дополнительно (п. 6.1 ТЗ): Helmet и простой учебный фронтенд в каталоге `public/`.

## Содержание

1. [Быстрый старт](#1-быстрый-старт)
2. [ER-диаграмма](#2-er-диаграмма)
3. [Структура проекта](#3-структура-проекта)
4. [Роли и матрица доступа](#4-роли-и-матрица-доступа)
5. [Формат запросов и ответов, ошибки](#5-формат-запросов-и-ответов-ошибки)
6. [Документация endpoint'ов](#6-документация-endpointов)
7. [Получение JWT и проверка прав user/admin](#7-получение-jwt-и-проверка-прав-useradmin)
8. [Тестирование CRUD](#8-тестирование-crud)
9. [Публикация на GitHub](#9-публикация-на-github)

## 1. Быстрый старт

### 1.1. Установка Node.js

Нужна версия **20 или новее** (LTS): https://nodejs.org. Проверка:

```bash
node -v
npm -v
```

### 1.2. Установка PostgreSQL

Установите PostgreSQL 14+ (https://www.postgresql.org/download/). При установке запомните пароль пользователя `postgres`
и порт (по умолчанию `5432`). Проверка (в PowerShell/терминале):

```bash
psql --version
```

Создайте базу данных одним из способов:

```bash
# способ 1: командная строка (спросит пароль postgres)
psql -U postgres -c "CREATE DATABASE library_db;"
```

Способ 2: в pgAdmin — ПКМ по «Databases» → Create → Database → имя `library_db`.
Способ 3: Prisma сама создаст БД при первой миграции, если у пользователя есть права.

### 1.3. Установка зависимостей

```bash
cd library-api
npm install
```

Команда также выполнит `prisma generate` (скрипт `postinstall`).

### 1.4. Настройка `.env`

Скопируйте шаблон и заполните значения:

```bash
# Windows (PowerShell)
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
```

В `.env` укажите пароль PostgreSQL в `DATABASE_URL` и длинный случайный `JWT_SECRET` (не короче 32 символов):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

| Переменная | Назначение | Пример |
|---|---|---|
| `DATABASE_URL` | Подключение к PostgreSQL | `postgresql://postgres:ПАРОЛЬ@localhost:5432/library_db?schema=public` |
| `JWT_SECRET` | Секрет подписи JWT (≥ 32 симв.) | случайная строка |
| `JWT_EXPIRES_IN` | Срок жизни токена | `1h` |
| `PORT` | Порт сервера | `3000` |
| `LOAN_DAYS` | Срок выдачи книги, дней | `14` |

> Файл `.env` перечислен в `.gitignore` и **не должен** попадать в репозиторий. В репозитории хранится только `.env.example`.

### 1.5. Подготовка базы данных (Prisma)

```bash
npx prisma migrate dev --name init   # создаёт таблицы по prisma/schema.prisma и папку prisma/migrations
npm run db:seed                      # тестовые данные: пользователи, авторы, жанры, книги, выдача
```

Вариант без истории миграций: `npm run db:push`.
Просмотр данных: `npx prisma studio`.

Тестовые учётные записи (только для разработки):

| Роль | Email | Пароль |
|---|---|---|
| admin | `admin@library.kz` | `Admin123!` |
| user | `user@library.kz` | `User12345!` |

### 1.6. Запуск API

```bash
npm start        # обычный запуск
npm run dev      # запуск с автоперезагрузкой при изменении файлов
```

Проверка: http://localhost:3000/api/health → `{"data":{"status":"ok",...}}`.
Учебный фронтенд: http://localhost:3000/

### 1.7. Автотесты

Сначала запустите сервер (`npm start`) и заполните БД (`npm run db:seed`), затем в **другом** терминале:

```bash
npm test
```

Тесты (`tests/api.test.js`, встроенный `node:test`) проверяют CRUD, связанную выборку, регистрацию, вход, 401, 403, 404, 409 и 400.

## 2. ER-диаграмма

![ER-диаграмма](docs/er-diagram.png)

Исходник диаграммы: [`docs/er-diagram.mmd`](docs/er-diagram.mmd) (Mermaid). Определение таблиц — в [`prisma/schema.prisma`](prisma/schema.prisma).

Связи (все по внешнему ключу, `ON DELETE RESTRICT`):

- `authors` 1 — N `books` (`books.authorId` → `authors.id`)
- `genres` 1 — N `books` (`books.genreId` → `genres.id`)
- `users` 1 — N `loans` (`loans.userId` → `users.id`)
- `books` 1 — N `loans` (`loans.bookId` → `books.id`)

## 3. Структура проекта

```text
library-api/
├── prisma/
│   ├── schema.prisma        # описание БД
│   └── seed.js              # тестовые данные
├── src/
│   ├── config/              # env.js (переменные окружения), prisma.js (клиент БД)
│   ├── routes/              # URL и цепочки middleware
│   ├── controllers/         # приём запроса, формирование ответа
│   ├── services/            # бизнес-логика и обращения к Prisma
│   ├── middleware/          # auth.js (requireAuth, requireRole), validate.js, schemas.js, errors.js
│   ├── app.js               # сборка Express-приложения
│   └── server.js            # запуск сервера
├── public/                  # учебный фронтенд (необязательное дополнение)
├── tests/api.test.js        # автотесты API
├── docs/                    # ER-диаграмма и схемы
├── requests.http            # запросы для демонстрации (VS Code, расширение REST Client)
├── .env.example
└── .gitignore
```

Поток обработки: **Route → Controller → Service → Prisma → PostgreSQL**; ошибки любого слоя попадают в `errorHandler`.

![Слои приложения](docs/layers.png)

## 4. Роли и матрица доступа

| Операция | guest | user | admin |
|---|:--:|:--:|:--:|
| Регистрация, вход | ✔ | ✔ | ✔ |
| Просмотр книг, авторов, жанров | ✔ | ✔ | ✔ |
| `GET /api/auth/me` | — | ✔ | ✔ |
| Взять книгу, свои выдачи, вернуть свою книгу | — | ✔ | ✔ |
| Создание / изменение / удаление книг, авторов, жанров | — | — | ✔ |
| Список пользователей, изменение ролей | — | — | ✔ |
| Просмотр всех выдач, возврат любой выдачи | — | — | ✔ |

Правила безопасности:

- публичная регистрация всегда создаёт роль `user`, поле `role` из запроса игнорируется;
- пароли хранятся только в виде хеша **Argon2id**; поле `passwordHash` не возвращается ни одним endpoint'ом;
- владелец выдачи определяется по `req.user.id` из проверенного JWT, а не по `userId` из запроса;
- роль пользователя при каждом запросе читается из БД, поэтому смена роли действует сразу;
- секреты (`.env`) в репозиторий не попадают.

## 5. Формат запросов и ответов, ошибки

Все запросы и ответы — JSON (`Content-Type: application/json`). Защищённые маршруты требуют заголовок

```http
Authorization: Bearer <accessToken>
```

где `<accessToken>` — условное обозначение JWT, полученного при входе.

Успешный ответ: `{ "data": ... }` (для списков книг дополнительно `"meta"` с пагинацией).
Ответ с ошибкой — единый формат:

```json
{
  "error": {
    "status": 400,
    "message": "Ошибка валидации входных данных",
    "details": [{ "field": "email", "message": "Некорректный адрес электронной почты" }]
  }
}
```

| Код | Когда возвращается |
|---|---|
| 200 | Успешное чтение, изменение, удаление |
| 201 | Успешное создание (регистрация, книга, автор, жанр, выдача) |
| 400 | Невалидные поля/типы, некорректный JSON |
| 401 | Нет, неверный или просроченный JWT; неверный email/пароль |
| 403 | Роль не позволяет выполнить операцию |
| 404 | Запись или маршрут не найдены |
| 409 | Конфликт: дубликат уникального поля, нарушение связей, нет свободных экземпляров |
| 500 | Непредвиденная ошибка сервера (подробности только в логе сервера) |

## 6. Документация endpoint'ов

Всего 24 endpoint'а. Базовый адрес: `http://localhost:3000`.

### Служебные

#### `GET /api/health`

- **Назначение:** Проверка работоспособности сервера.
- **Доступ:** guest, user, admin (без токена)
- **Заголовки:** —
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "status": "ok",
    "time": "2026-12-08T12:00:00.000Z"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** —.

### Аутентификация

#### `POST /api/auth/register`

- **Назначение:** Публичная регистрация. Роль всегда user; поле role в теле игнорируется.
- **Доступ:** guest
- **Заголовки:** `Content-Type: application/json`
- **Параметры:** нет
- **Примечание:** Пароль: 8–128 символов, минимум одна буква и одна цифра.

**Request Body:**

```json
{
  "email": "student@example.com",
  "name": "Студент Колледжа",
  "password": "Password123"
}
```

**Response Body:**

```json
{
  "data": {
    "user": {
      "id": 3,
      "email": "student@example.com",
      "name": "Студент Колледжа",
      "role": "user",
      "createdAt": "2026-12-08T12:00:00.000Z"
    },
    "accessToken": "<JWT>"
  }
}
```

**Успешный код:** 201.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 409 — email уже зарегистрирован.

#### `POST /api/auth/login`

- **Назначение:** Вход: проверка пароля (Argon2id) и выдача JWT.
- **Доступ:** guest
- **Заголовки:** `Content-Type: application/json`
- **Параметры:** нет

**Request Body:**

```json
{
  "email": "user@library.kz",
  "password": "User12345!"
}
```

**Response Body:**

```json
{
  "data": {
    "user": {
      "id": 3,
      "email": "student@example.com",
      "name": "Студент Колледжа",
      "role": "user",
      "createdAt": "2026-12-08T12:00:00.000Z"
    },
    "accessToken": "<JWT>"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — неверный email или пароль.

#### `GET /api/auth/me`

- **Назначение:** Данные текущего пользователя по токену.
- **Доступ:** user, admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "id": 3,
    "email": "student@example.com",
    "name": "Студент Колледжа",
    "role": "user",
    "createdAt": "2026-12-08T12:00:00.000Z"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 401 — нет/неверный/просроченный JWT.

### Пользователи

#### `GET /api/users`

- **Назначение:** Список всех пользователей (без passwordHash).
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 3,
      "email": "student@example.com",
      "name": "Студент Колледжа",
      "role": "user",
      "createdAt": "2026-12-08T12:00:00.000Z"
    }
  ]
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin).

#### `PATCH /api/users/:id/role`

- **Назначение:** Изменение роли пользователя (user/admin).
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:**

```json
{
  "role": "admin"
}
```

**Response Body:**

```json
{
  "data": {
    "id": 3,
    "email": "student@example.com",
    "name": "Студент Колледжа",
    "role": "admin",
    "createdAt": "2026-12-08T12:00:00.000Z"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации или попытка изменить собственную роль; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена.

### Книги (основная сущность)

#### `GET /api/books`

- **Назначение:** Список книг с автором и жанром (include), поиск, фильтры, пагинация.
- **Доступ:** guest, user, admin
- **Заголовки:** —
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `page` | query | integer | нет | Страница, по умолчанию 1 |
| `limit` | query | integer | нет | Размер страницы 1–100, по умолчанию 10 |
| `search` | query | string | нет | Подстрока в названии книги или имени автора |
| `authorId` | query | integer | нет | Фильтр по автору |
| `genreId` | query | integer | нет | Фильтр по жанру |
| `available` | query | true | нет | true — только книги со свободными экземплярами |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 1,
      "title": "Слова назидания",
      "isbn": "978-0-00-000001-1",
      "publishYear": 1904,
      "description": null,
      "totalCopies": 3,
      "availableCopies": 3,
      "authorId": 1,
      "genreId": 1,
      "createdAt": "2026-12-08T12:00:00.000Z",
      "updatedAt": "2026-12-08T12:00:00.000Z",
      "author": {
        "id": 1,
        "fullName": "Абай Кунанбаев"
      },
      "genre": {
        "id": 1,
        "name": "Классика"
      }
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных.

#### `GET /api/books/:id`

- **Назначение:** Одна книга по ID с автором и жанром.
- **Доступ:** guest, user, admin
- **Заголовки:** —
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "id": 1,
    "title": "Слова назидания",
    "isbn": "978-0-00-000001-1",
    "publishYear": 1904,
    "description": null,
    "totalCopies": 3,
    "availableCopies": 3,
    "authorId": 1,
    "genreId": 1,
    "createdAt": "2026-12-08T12:00:00.000Z",
    "updatedAt": "2026-12-08T12:00:00.000Z",
    "author": {
      "id": 1,
      "fullName": "Абай Кунанбаев"
    },
    "genre": {
      "id": 1,
      "name": "Классика"
    }
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 404 — запись не найдена.

#### `POST /api/books`

- **Назначение:** Создание книги. availableCopies = totalCopies.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:** нет
- **Примечание:** Обязательные поля: title, isbn, publishYear, authorId, genreId. totalCopies по умолчанию 1.

**Request Body:**

```json
{
  "title": "Слова назидания",
  "isbn": "978-0-00-000001-1",
  "publishYear": 1904,
  "totalCopies": 3,
  "authorId": 1,
  "genreId": 1,
  "description": "Философская проза"
}
```

**Response Body:**

```json
{
  "data": {
    "id": 1,
    "title": "Слова назидания",
    "isbn": "978-0-00-000001-1",
    "publishYear": 1904,
    "description": null,
    "totalCopies": 3,
    "availableCopies": 3,
    "authorId": 1,
    "genreId": 1,
    "createdAt": "2026-12-08T12:00:00.000Z",
    "updatedAt": "2026-12-08T12:00:00.000Z",
    "author": {
      "id": 1,
      "fullName": "Абай Кунанбаев"
    },
    "genre": {
      "id": 1,
      "name": "Классика"
    }
  }
}
```

**Успешный код:** 201.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — автор или жанр не найден; 409 — книга с таким ISBN уже есть.

#### `PATCH /api/books/:id`

- **Назначение:** Частичное изменение книги. При изменении totalCopies пересчитывается availableCopies.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:**

```json
{
  "title": "Слова назидания (изд. 2)",
  "totalCopies": 5
}
```

**Response Body:**

```json
{
  "data": {
    "id": 1,
    "title": "Слова назидания (изд. 2)",
    "isbn": "978-0-00-000001-1",
    "publishYear": 1904,
    "description": null,
    "totalCopies": 5,
    "availableCopies": 5,
    "authorId": 1,
    "genreId": 1,
    "createdAt": "2026-12-08T12:00:00.000Z",
    "updatedAt": "2026-12-08T12:00:00.000Z",
    "author": {
      "id": 1,
      "fullName": "Абай Кунанбаев"
    },
    "genre": {
      "id": 1,
      "name": "Классика"
    }
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — нельзя уменьшить число экземпляров ниже числа выданных / ISBN занят.

#### `DELETE /api/books/:id`

- **Назначение:** Удаление книги.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "message": "Книга удалена"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — по книге есть выдачи (в т. ч. в истории).

### Авторы

#### `GET /api/authors`

- **Назначение:** Список авторов с количеством книг.
- **Доступ:** guest, user, admin
- **Заголовки:** —
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 7,
      "fullName": "Ерлан Сериков",
      "country": "Казахстан",
      "birthYear": 1980,
      "_count": {
        "books": 2
      }
    }
  ]
}
```

**Успешный код:** 200.  
**Типичные ошибки:** —.

#### `GET /api/authors/:id`

- **Назначение:** Автор вместе со своими книгами (связанный запрос, Prisma include + select).
- **Доступ:** guest, user, admin
- **Заголовки:** —
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "id": 7,
    "fullName": "Ерлан Сериков",
    "country": "Казахстан",
    "birthYear": 1980,
    "books": [
      {
        "id": 1,
        "title": "Слова назидания",
        "isbn": "978-0-00-000001-1",
        "publishYear": 1904,
        "availableCopies": 3
      }
    ]
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 404 — запись не найдена.

#### `POST /api/authors`

- **Назначение:** Создание автора.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:** нет

**Request Body:**

```json
{
  "fullName": "Ерлан Сериков",
  "country": "Казахстан",
  "birthYear": 1980
}
```

**Response Body:**

```json
{
  "data": {
    "id": 7,
    "fullName": "Ерлан Сериков",
    "country": "Казахстан",
    "birthYear": 1980
  }
}
```

**Успешный код:** 201.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 409 — автор с таким ФИО уже есть.

#### `PATCH /api/authors/:id`

- **Назначение:** Частичное изменение автора.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:**

```json
{
  "country": "Республика Казахстан"
}
```

**Response Body:**

```json
{
  "data": {
    "id": 7,
    "fullName": "Ерлан Сериков",
    "country": "Республика Казахстан",
    "birthYear": 1980
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — конфликт данных.

#### `DELETE /api/authors/:id`

- **Назначение:** Удаление автора.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "message": "Автор удалён"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — у автора есть книги.

### Жанры

#### `GET /api/genres`

- **Назначение:** Список жанров с количеством книг.
- **Доступ:** guest, user, admin
- **Заголовки:** —
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 5,
      "name": "Детектив",
      "description": "Остросюжетная проза",
      "_count": {
        "books": 0
      }
    }
  ]
}
```

**Успешный код:** 200.  
**Типичные ошибки:** —.

#### `POST /api/genres`

- **Назначение:** Создание жанра.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:** нет

**Request Body:**

```json
{
  "name": "Детектив",
  "description": "Остросюжетная проза"
}
```

**Response Body:**

```json
{
  "data": {
    "id": 5,
    "name": "Детектив",
    "description": "Остросюжетная проза"
  }
}
```

**Успешный код:** 201.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 409 — жанр уже существует.

#### `PATCH /api/genres/:id`

- **Назначение:** Частичное изменение жанра.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:**

```json
{
  "description": "Детективная проза"
}
```

**Response Body:**

```json
{
  "data": {
    "id": 5,
    "name": "Детектив",
    "description": "Детективная проза"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — конфликт данных.

#### `DELETE /api/genres/:id`

- **Назначение:** Удаление жанра.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "message": "Жанр удалён"
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin); 404 — запись не найдена; 409 — в жанре есть книги.

### Выдачи

#### `POST /api/loans`

- **Назначение:** Выдать книгу текущему пользователю. Владелец берётся из req.user.id; userId в теле игнорируется.
- **Доступ:** user, admin
- **Заголовки:** `Authorization: Bearer <accessToken>; Content-Type: application/json`
- **Параметры:** нет

**Request Body:**

```json
{
  "bookId": 1
}
```

**Response Body:**

```json
{
  "data": {
    "id": 2,
    "userId": 3,
    "bookId": 1,
    "borrowedAt": "2026-12-08T12:00:00.000Z",
    "dueAt": "2026-12-22T12:00:00.000Z",
    "returnedAt": null,
    "book": {
      "id": 1,
      "title": "Слова назидания",
      "isbn": "978-0-00-000001-1"
    },
    "user": {
      "id": 3,
      "name": "Студент Колледжа",
      "email": "student@example.com"
    }
  }
}
```

**Успешный код:** 201.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 404 — книга не найдена; 409 — нет свободных экземпляров или книга уже выдана этому пользователю.

#### `GET /api/loans/my`

- **Назначение:** Выдачи текущего пользователя.
- **Доступ:** user, admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:** нет

**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 2,
      "userId": 3,
      "bookId": 1,
      "borrowedAt": "2026-12-08T12:00:00.000Z",
      "dueAt": "2026-12-22T12:00:00.000Z",
      "returnedAt": null,
      "book": {
        "id": 1,
        "title": "Слова назидания",
        "isbn": "978-0-00-000001-1"
      }
    }
  ]
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 401 — нет/неверный/просроченный JWT.

#### `GET /api/loans`

- **Назначение:** Все выдачи с данными читателя и книги.
- **Доступ:** admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `status` | query | string | нет | active — на руках, returned — возвращённые |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": [
    {
      "id": 2,
      "userId": 3,
      "bookId": 1,
      "borrowedAt": "2026-12-08T12:00:00.000Z",
      "dueAt": "2026-12-22T12:00:00.000Z",
      "returnedAt": null,
      "book": {
        "id": 1,
        "title": "Слова назидания",
        "isbn": "978-0-00-000001-1"
      },
      "user": {
        "id": 3,
        "name": "Студент Колледжа",
        "email": "student@example.com"
      }
    }
  ]
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — недостаточно прав (роль не admin).

#### `PATCH /api/loans/:id/return`

- **Назначение:** Вернуть книгу. Доступно владельцу выдачи и администратору.
- **Доступ:** user (своя выдача), admin
- **Заголовки:** `Authorization: Bearer <accessToken>`
- **Параметры:**

| Имя | Где | Тип | Обязателен | Описание |
|---|---|---|---|---|
| `id` | path | integer | да | Идентификатор записи (целое число ≥ 1) |


**Request Body:** не требуется

**Response Body:**

```json
{
  "data": {
    "id": 2,
    "userId": 3,
    "bookId": 1,
    "borrowedAt": "2026-12-08T12:00:00.000Z",
    "dueAt": "2026-12-22T12:00:00.000Z",
    "returnedAt": "2026-12-10T09:30:00.000Z",
    "book": {
      "id": 1,
      "title": "Слова назидания",
      "isbn": "978-0-00-000001-1"
    },
    "user": {
      "id": 3,
      "name": "Студент Колледжа",
      "email": "student@example.com"
    }
  }
}
```

**Успешный код:** 200.  
**Типичные ошибки:** 400 — ошибка валидации входных данных; 401 — нет/неверный/просроченный JWT; 403 — чужая выдача; 404 — запись не найдена; 409 — книга уже возвращена.


## 7. Получение JWT и проверка прав user/admin

Ниже — примеры на `curl` (в Windows PowerShell используйте `curl.exe`; удобнее — файл `requests.http` и расширение VS Code «REST Client»).

**1. Регистрация и получение JWT**

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","name":"Студент","password":"Password123"}'
```

**2. Вход и сохранение токена**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@library.kz","password":"User12345!"}'
# скопируйте значение data.accessToken
```

**3. Запрос без токена → 401**

```bash
curl -i http://localhost:3000/api/loans/my
```

**4. user обращается к ресурсу admin → 403**

```bash
curl -i -X POST http://localhost:3000/api/books \
  -H "Authorization: Bearer <accessToken>" -H "Content-Type: application/json" \
  -d '{"title":"Тест","isbn":"978-5-00000-999-9","publishYear":2024,"authorId":1,"genreId":1}'
```

**5. admin выполняет ту же операцию → 201** (токен получен входом `admin@library.kz` / `Admin123!`).

## 8. Тестирование CRUD

Все шаги — в [`requests.http`](requests.http). Порядок проверки основной сущности **Book**:

| Действие | Запрос | Ожидаемый код |
|---|---|---|
| Список | `GET /api/books` | 200 |
| По ID со связанными данными | `GET /api/books/1` | 200 |
| Создание (admin) | `POST /api/books` | 201 |
| Изменение (admin) | `PATCH /api/books/:id` | 200 |
| Удаление (admin) | `DELETE /api/books/:id` | 200 |
| Несуществующая книга | `GET /api/books/999999` | 404 |
| Невалидные данные | `POST /api/books` с пустым `title` | 400 |
| Без токена | `POST /api/books` | 401 |
| Роль user | `POST /api/books` | 403 |
| Дубликат ISBN | `POST /api/books` | 409 |

Связанные запросы: `GET /api/books` и `GET /api/books/:id` (Prisma `include` автора и жанра), `GET /api/authors/:id` (автор с книгами).

## 9. Публикация на GitHub

```bash
git init
git add .
git status          # убедитесь, что в списке НЕТ .env и node_modules
git commit -m "Library REST API: курсовая работа ПМ4"
git branch -M main
git remote add origin https://github.com/<ваш-логин>/library-api.git
git push -u origin main
```

Перед публикацией проверьте: `.env`, реальные пароли, токены и `node_modules` в репозиторий не добавлены.
Воспроизводимость: на другом компьютере достаточно выполнить шаги раздела 1 (клонировать репозиторий → `npm install` → создать `.env` → миграция → seed → запуск).
