// Интеграционные тесты REST API на встроенном тест-раннере Node.js (node:test), без доп. зависимостей.
//
// Перед запуском: БД создана и заполнена (npm run db:seed), сервер запущен (npm start).
// Запуск:        npm test
// Другой адрес:  BASE_URL=http://localhost:4000 npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const ADMIN = { email: 'admin@library.kz', password: 'Admin123!' };

async function api(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    // тело ответа не JSON
  }
  return { status: res.status, body: json };
}

// Общее состояние сценария (тесты выполняются последовательно, сверху вниз)
const stamp = Date.now();
const user = { email: `reader${stamp}@example.com`, name: 'Тест Читатель', password: 'Password123' };
const s = {};

test('T01 GET /api/health -> 200', async () => {
  const r = await api('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, 'ok');
});

test('T02 guest: GET /api/books -> 200, книги со связанными автором и жанром', async () => {
  const r = await api('GET', '/api/books?limit=5');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.data) && r.body.data.length > 0, 'каталог пуст — выполните npm run db:seed');
  assert.ok(r.body.data[0].author.fullName);
  assert.ok(r.body.data[0].genre.name);
  assert.ok(r.body.meta.total >= 1);
});

test('T03 POST /api/auth/register -> 201, роль всегда user, без passwordHash', async () => {
  const r = await api('POST', '/api/auth/register', { body: { ...user, role: 'admin' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.role, 'user');
  assert.ok(r.body.data.accessToken);
  assert.equal(JSON.stringify(r.body).includes('passwordHash'), false);
});

test('T04 повторная регистрация с тем же email -> 409', async () => {
  const r = await api('POST', '/api/auth/register', { body: user });
  assert.equal(r.status, 409);
});

test('T05 регистрация с некорректными данными -> 400', async () => {
  const r = await api('POST', '/api/auth/register', { body: { email: 'bad', name: 'A', password: '123' } });
  assert.equal(r.status, 400);
  assert.ok(r.body.error.details.length >= 3);
});

test('T06 POST /api/auth/login -> 200 и JWT', async () => {
  const r = await api('POST', '/api/auth/login', { body: { email: user.email, password: user.password } });
  assert.equal(r.status, 200);
  s.userToken = r.body.data.accessToken;
  s.userId = r.body.data.user.id;
  assert.ok(s.userToken);
});

test('T07 login с неверным паролем -> 401', async () => {
  const r = await api('POST', '/api/auth/login', { body: { email: user.email, password: 'WrongPass1' } });
  assert.equal(r.status, 401);
});

test('T08 GET /api/auth/me без токена -> 401', async () => {
  const r = await api('GET', '/api/auth/me');
  assert.equal(r.status, 401);
});

test('T09 GET /api/auth/me с недействительным токеном -> 401', async () => {
  const r = await api('GET', '/api/auth/me', { token: 'not.a.jwt' });
  assert.equal(r.status, 401);
});

test('T10 GET /api/auth/me с токеном -> 200', async () => {
  const r = await api('GET', '/api/auth/me', { token: s.userToken });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.email, user.email);
});

test('T11 guest: POST /api/books без токена -> 401', async () => {
  const r = await api('POST', '/api/books', { body: {} });
  assert.equal(r.status, 401);
});

test('T12 user: POST /api/books -> 403', async () => {
  const r = await api('POST', '/api/books', { token: s.userToken, body: {} });
  assert.equal(r.status, 403);
});

test('T13 user: GET /api/users -> 403', async () => {
  const r = await api('GET', '/api/users', { token: s.userToken });
  assert.equal(r.status, 403);
});

test('T14 admin: login -> 200', async () => {
  const r = await api('POST', '/api/auth/login', { body: ADMIN });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.user.role, 'admin');
  s.adminToken = r.body.data.accessToken;
});

test('T15 admin: POST /api/authors -> 201', async () => {
  const r = await api('POST', '/api/authors', {
    token: s.adminToken,
    body: { fullName: `Тестовый Автор ${stamp}`, country: 'Казахстан', birthYear: 1980 },
  });
  assert.equal(r.status, 201);
  s.authorId = r.body.data.id;
});

test('T16 admin: POST /api/genres -> 201', async () => {
  const r = await api('POST', '/api/genres', { token: s.adminToken, body: { name: `Тестовый жанр ${stamp}` } });
  assert.equal(r.status, 201);
  s.genreId = r.body.data.id;
});

test('T17 admin: POST /api/books -> 201 (создание)', async () => {
  const r = await api('POST', '/api/books', {
    token: s.adminToken,
    body: {
      title: `Тестовая книга ${stamp}`,
      isbn: `978-1-${String(stamp).slice(-8)}-1`,
      publishYear: 2020,
      totalCopies: 2,
      authorId: s.authorId,
      genreId: s.genreId,
    },
  });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.availableCopies, 2);
  s.bookId = r.body.data.id;
});

test('T18 admin: POST /api/books с невалидными данными -> 400', async () => {
  const r = await api('POST', '/api/books', {
    token: s.adminToken,
    body: { title: '', isbn: 'x', publishYear: 'abc', authorId: s.authorId, genreId: s.genreId },
  });
  assert.equal(r.status, 400);
});

test('T19 admin: POST /api/books с несуществующим автором -> 404', async () => {
  const r = await api('POST', '/api/books', {
    token: s.adminToken,
    body: { title: 'X', isbn: '978-2-00000000-2', publishYear: 2020, authorId: 999999, genreId: s.genreId },
  });
  assert.equal(r.status, 404);
});

test('T20 admin: повторный ISBN -> 409', async () => {
  const r = await api('POST', '/api/books', {
    token: s.adminToken,
    body: {
      title: 'Дубликат',
      isbn: `978-1-${String(stamp).slice(-8)}-1`,
      publishYear: 2021,
      authorId: s.authorId,
      genreId: s.genreId,
    },
  });
  assert.equal(r.status, 409);
});

test('T21 GET /api/books/:id -> 200, связанные автор и жанр (include)', async () => {
  const r = await api('GET', `/api/books/${s.bookId}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.author.id, s.authorId);
  assert.equal(r.body.data.genre.id, s.genreId);
});

test('T22 GET /api/books/999999 -> 404; GET /api/books/abc -> 400', async () => {
  assert.equal((await api('GET', '/api/books/999999')).status, 404);
  assert.equal((await api('GET', '/api/books/abc')).status, 400);
});

test('T23 GET /api/authors/:id -> 200, книги автора', async () => {
  const r = await api('GET', `/api/authors/${s.authorId}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.books.length, 1);
});

test('T24 admin: PATCH /api/books/:id -> 200', async () => {
  const r = await api('PATCH', `/api/books/${s.bookId}`, {
    token: s.adminToken,
    body: { title: `Изменённая книга ${stamp}`, totalCopies: 3 },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.totalCopies, 3);
  assert.equal(r.body.data.availableCopies, 3);
});

test('T25 admin: PATCH с пустым телом -> 400', async () => {
  const r = await api('PATCH', `/api/books/${s.bookId}`, { token: s.adminToken, body: {} });
  assert.equal(r.status, 400);
});

test('T26 user: POST /api/loans -> 201, владелец из JWT (чужой userId игнорируется)', async () => {
  const r = await api('POST', '/api/loans', { token: s.userToken, body: { bookId: s.bookId, userId: 1 } });
  assert.equal(r.status, 201);
  assert.equal(r.body.data.user.id, s.userId);
  s.loanId = r.body.data.id;
});

test('T27 user: повторная выдача той же книги -> 409', async () => {
  const r = await api('POST', '/api/loans', { token: s.userToken, body: { bookId: s.bookId } });
  assert.equal(r.status, 409);
});

test('T28 guest: POST /api/loans без токена -> 401', async () => {
  const r = await api('POST', '/api/loans', { body: { bookId: s.bookId } });
  assert.equal(r.status, 401);
});

test('T29 user: GET /api/loans/my -> 200, видит свою выдачу', async () => {
  const r = await api('GET', '/api/loans/my', { token: s.userToken });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.some((l) => l.id === s.loanId));
});

test('T30 user: GET /api/loans (все выдачи) -> 403; admin -> 200', async () => {
  assert.equal((await api('GET', '/api/loans', { token: s.userToken })).status, 403);
  const r = await api('GET', '/api/loans', { token: s.adminToken });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.some((l) => l.id === s.loanId));
});

test('T31 admin: DELETE /api/books/:id при наличии выдач -> 409', async () => {
  const r = await api('DELETE', `/api/books/${s.bookId}`, { token: s.adminToken });
  assert.equal(r.status, 409);
});

test('T32 user: PATCH /api/loans/:id/return (своя) -> 200; повторно -> 409', async () => {
  const r = await api('PATCH', `/api/loans/${s.loanId}/return`, { token: s.userToken });
  assert.equal(r.status, 200);
  assert.ok(r.body.data.returnedAt);
  assert.equal((await api('PATCH', `/api/loans/${s.loanId}/return`, { token: s.userToken })).status, 409);
});

test('T33 admin: PATCH /api/users/:id/role -> 200, затем возврат роли', async () => {
  const up = await api('PATCH', `/api/users/${s.userId}/role`, { token: s.adminToken, body: { role: 'admin' } });
  assert.equal(up.status, 200);
  assert.equal(up.body.data.role, 'admin');
  const down = await api('PATCH', `/api/users/${s.userId}/role`, { token: s.adminToken, body: { role: 'user' } });
  assert.equal(down.body.data.role, 'user');
});

test('T34 admin: DELETE книги без выдач -> 200, затем GET -> 404', async () => {
  const created = await api('POST', '/api/books', {
    token: s.adminToken,
    body: {
      title: `Книга для удаления ${stamp}`,
      isbn: `978-3-${String(stamp).slice(-8)}-3`,
      publishYear: 2022,
      authorId: s.authorId,
      genreId: s.genreId,
    },
  });
  assert.equal(created.status, 201);
  const del = await api('DELETE', `/api/books/${created.body.data.id}`, { token: s.adminToken });
  assert.equal(del.status, 200);
  assert.equal((await api('GET', `/api/books/${created.body.data.id}`)).status, 404);
});

test('T35 admin: DELETE жанра/автора с книгами -> 409', async () => {
  assert.equal((await api('DELETE', `/api/genres/${s.genreId}`, { token: s.adminToken })).status, 409);
  assert.equal((await api('DELETE', `/api/authors/${s.authorId}`, { token: s.adminToken })).status, 409);
});

test('T36 несуществующий маршрут -> 404 (JSON)', async () => {
  const r = await api('GET', '/api/unknown');
  assert.equal(r.status, 404);
  assert.ok(r.body.error.message);
});

test('T37 некорректный JSON в теле -> 400', async () => {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email": ',
  });
  assert.equal(res.status, 400);
});
