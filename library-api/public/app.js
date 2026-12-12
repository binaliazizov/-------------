// Учебный фронтенд для REST API библиотеки. Все данные приходят из /api (см. README.md).
// Весь пользовательский текст вставляется через textContent (без innerHTML) — защита от XSS.

const state = { token: null, user: null, view: 'catalog', adminTab: 'books' };
const TOKEN_KEY = 'library.accessToken';

// ---------------------------------------------------------------- утилиты
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—');

function toast(message, type = '') {
  const node = el('div', { class: `toast ${type ? `toast--${type}` : ''}`, role: 'status' }, message);
  document.getElementById('toasts').append(node);
  setTimeout(() => node.remove(), 4000);
}

class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function saveToken(token) {
  state.token = token;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* хранилище недоступно — токен живёт только до перезагрузки */
  }
}

async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && state.token) {
      logout();
      toast('Сессия истекла. Войдите снова.', 'error');
    }
    throw new ApiError(res.status, json?.error?.message || 'Ошибка запроса', json?.error?.details);
  }
  return json;
}

// Выполнить действие и показать ошибку API тостом
async function safe(action) {
  try {
    return await action();
  } catch (err) {
    toast(err instanceof ApiError ? `${err.message} (${err.status})` : 'Сервер недоступен', 'error');
    return undefined;
  }
}

// ---------------------------------------------------------------- диалоги
const dialog = document.getElementById('dialog');

function openDialog(title, content) {
  dialog.replaceChildren(
    el('div', { class: 'dialog__head' },
      el('h2', {}, title),
      el('button', { class: 'dialog__close', type: 'button', 'aria-label': 'Закрыть', onClick: () => dialog.close() }, '×')),
    el('div', { class: 'dialog__body' }, content),
  );
  dialog.showModal();
}

function confirmDialog(text, onConfirm) {
  openDialog('Подтверждение', [
    el('p', {}, text),
    el('div', { class: 'dialog__actions' },
      el('button', { class: 'btn btn--ghost', type: 'button', onClick: () => dialog.close() }, 'Отмена'),
      el('button', {
        class: 'btn btn--danger',
        type: 'button',
        onClick: async () => {
          dialog.close();
          await onConfirm();
        },
      }, 'Удалить')),
  ]);
}

/** Универсальная форма. fields: {name,label,type,required,numeric,nullable,options,hint} */
function formDialog({ title, fields, initial = {}, isEdit = false, submitText, onSubmit, extra }) {
  const errorBox = el('div', { class: 'form-error', hidden: true, role: 'alert' });
  const inputs = {};

  const rows = fields.map((f) => {
    const id = `f_${f.name}`;
    let input;
    if (f.type === 'select') {
      input = el('select', { id, name: f.name },
        f.options.map((o) => el('option', { value: o.value, selected: String(o.value) === String(initial[f.name] ?? '') }, o.label)));
    } else if (f.type === 'textarea') {
      input = el('textarea', { id, name: f.name, value: initial[f.name] ?? '' });
    } else {
      input = el('input', {
        id, name: f.name, type: f.type || 'text', value: initial[f.name] ?? '',
        autocomplete: f.autocomplete, min: f.min, max: f.max,
      });
    }
    inputs[f.name] = input;
    return el('div', { class: 'field' },
      el('label', { htmlFor: id }, f.label + (f.required ? ' *' : '')),
      input,
      f.hint ? el('div', { class: 'hint' }, f.hint) : null);
  });

  const submit = el('button', { class: 'btn', type: 'submit' }, submitText || 'Сохранить');
  const form = el('form', { noValidate: true },
    errorBox, rows,
    el('div', { class: 'dialog__actions' },
      el('button', { class: 'btn btn--ghost', type: 'button', onClick: () => dialog.close() }, 'Отмена'),
      submit),
    extra || null);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = {};
    for (const f of fields) {
      const raw = inputs[f.name].value.trim();
      if (raw === '') {
        if (f.nullable && isEdit) data[f.name] = null; // очистка необязательного поля
        continue;
      }
      data[f.name] = f.numeric ? Number(raw) : raw;
    }
    submit.disabled = true;
    errorBox.hidden = true;
    try {
      await onSubmit(data);
      dialog.close();
    } catch (err) {
      if (!(err instanceof ApiError)) {
        errorBox.replaceChildren('Сервер недоступен');
      } else {
        errorBox.replaceChildren(
          err.message,
          err.details?.length
            ? el('ul', {}, err.details.map((d) => el('li', {}, d.field ? `${d.field}: ${d.message}` : JSON.stringify(d))))
            : null);
      }
      errorBox.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  openDialog(title, form);
}

// ---------------------------------------------------------------- вход и регистрация
function authDialog(mode = 'login') {
  const isLogin = mode === 'login';
  const fields = [
    ...(isLogin ? [] : [{ name: 'name', label: 'Имя', required: true, autocomplete: 'name' }]),
    { name: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email' },
    {
      name: 'password', label: 'Пароль', type: 'password', required: true,
      autocomplete: isLogin ? 'current-password' : 'new-password',
      hint: isLogin ? null : 'Не короче 8 символов, минимум одна буква и одна цифра',
    },
  ];
  const switcher = el('div', { class: 'switch' },
    isLogin ? 'Нет аккаунта? ' : 'Уже есть аккаунт? ',
    el('button', { type: 'button', onClick: () => authDialog(isLogin ? 'register' : 'login') }, isLogin ? 'Зарегистрироваться' : 'Войти'));

  formDialog({
    title: isLogin ? 'Вход' : 'Регистрация',
    fields,
    submitText: isLogin ? 'Войти' : 'Создать аккаунт',
    extra: switcher,
    onSubmit: async (data) => {
      const { data: result } = await api(isLogin ? '/auth/login' : '/auth/register', { method: 'POST', body: data });
      saveToken(result.accessToken);
      state.user = result.user;
      toast(`Добро пожаловать, ${result.user.name}!`, 'ok');
      render();
    },
  });
}

function logout() {
  saveToken(null);
  state.user = null;
  state.view = 'catalog';
  render();
}

// ---------------------------------------------------------------- каркас
function renderChrome() {
  const auth = document.getElementById('auth');
  if (state.user) {
    auth.replaceChildren(
      el('div', { class: 'badge-user' }, el('span', {}, state.user.name), el('small', {}, state.user.role === 'admin' ? 'администратор' : 'читатель')),
      el('button', { class: 'btn btn--ghost btn--sm', onClick: logout }, 'Выйти'));
  } else {
    auth.replaceChildren(
      el('button', { class: 'btn btn--ghost btn--sm', onClick: () => authDialog('login') }, 'Войти'),
      el('button', { class: 'btn btn--sm', onClick: () => authDialog('register') }, 'Регистрация'));
  }

  const allowed = { catalog: true, loans: Boolean(state.user), admin: state.user?.role === 'admin' };
  if (!allowed[state.view]) state.view = 'catalog';
  document.querySelectorAll('.nav__btn').forEach((btn) => {
    btn.hidden = !allowed[btn.dataset.view];
    btn.classList.toggle('is-active', btn.dataset.view === state.view);
  });
}

function render() {
  renderChrome();
  const root = document.getElementById('view');
  const views = { catalog: viewCatalog, loans: viewLoans, admin: viewAdmin };
  safe(() => views[state.view](root));
}

document.getElementById('nav').addEventListener('click', (event) => {
  const btn = event.target.closest('.nav__btn');
  if (!btn) return;
  state.view = btn.dataset.view;
  render();
});

// ---------------------------------------------------------------- каталог
const catalog = { page: 1, search: '', genreId: '', authorId: '', available: false };

async function takeBook(bookId) {
  if (!state.user) return authDialog('login');
  const done = await safe(() => api('/loans', { method: 'POST', body: { bookId } }));
  if (done) {
    toast('Книга выдана. Срок возврата — ' + fmtDate(done.data.dueAt), 'ok');
    render();
  }
  return undefined;
}

function bookCard(book) {
  const free = book.availableCopies > 0;
  return el('article', { class: 'book' },
    el('div', { class: 'book__spine' }),
    el('div', { class: 'book__body' },
      el('span', { class: 'book__genre' }, book.genre.name),
      el('h3', { class: 'book__title' }, book.title),
      el('span', { class: 'book__author' }, book.author.fullName),
      el('span', { class: 'book__meta' }, `${book.publishYear} г. · ISBN ${book.isbn}`),
      book.description ? el('p', { class: 'book__meta' }, book.description) : null,
      el('div', { class: 'book__foot' },
        el('span', { class: `pill ${free ? 'pill--ok' : 'pill--none'}` }, free ? `В наличии: ${book.availableCopies} из ${book.totalCopies}` : 'Нет в наличии'),
        el('button', { class: 'btn btn--sm', disabled: !free, onClick: () => takeBook(book.id) }, 'Взять'))));
}

function pager(meta, onPage) {
  if (meta.totalPages <= 1) return el('div');
  return el('div', { class: 'pager' },
    el('button', { class: 'btn btn--ghost btn--sm', disabled: meta.page <= 1, onClick: () => onPage(meta.page - 1) }, '← Назад'),
    el('span', {}, `Страница ${meta.page} из ${meta.totalPages} · всего ${meta.total}`),
    el('button', { class: 'btn btn--ghost btn--sm', disabled: meta.page >= meta.totalPages, onClick: () => onPage(meta.page + 1) }, 'Вперёд →'));
}

async function viewCatalog(root) {
  const [{ data: genres }, { data: authors }] = await Promise.all([api('/genres'), api('/authors')]);
  const grid = el('div', { class: 'grid' });
  const pagerBox = el('div');

  const search = el('input', { id: 'q', type: 'search', placeholder: 'Название книги или автор', value: catalog.search });
  const genre = el('select', { id: 'g' }, el('option', { value: '' }, 'Все жанры'),
    genres.map((g) => el('option', { value: g.id, selected: String(g.id) === String(catalog.genreId) }, g.name)));
  const author = el('select', { id: 'a' }, el('option', { value: '' }, 'Все авторы'),
    authors.map((a) => el('option', { value: a.id, selected: String(a.id) === String(catalog.authorId) }, a.fullName)));
  const avail = el('input', { type: 'checkbox', checked: catalog.available });

  const filters = el('form', { class: 'filters' },
    el('div', { class: 'field' }, el('label', { htmlFor: 'q' }, 'Поиск'), search),
    el('div', { class: 'field' }, el('label', { htmlFor: 'g' }, 'Жанр'), genre),
    el('div', { class: 'field' }, el('label', { htmlFor: 'a' }, 'Автор'), author),
    el('label', { class: 'check' }, avail, 'Только в наличии'));

  async function load() {
    const params = new URLSearchParams({ page: catalog.page, limit: 9 });
    if (catalog.search) params.set('search', catalog.search);
    if (catalog.genreId) params.set('genreId', catalog.genreId);
    if (catalog.authorId) params.set('authorId', catalog.authorId);
    if (catalog.available) params.set('available', 'true');
    const { data, meta } = await api(`/books?${params}`);
    grid.replaceChildren(...(data.length ? data.map(bookCard) : [el('div', { class: 'empty' }, 'По вашему запросу книг не найдено')]));
    pagerBox.replaceChildren(pager(meta, (p) => { catalog.page = p; safe(load); }));
  }

  let timer;
  const apply = () => {
    catalog.search = search.value.trim();
    catalog.genreId = genre.value;
    catalog.authorId = author.value;
    catalog.available = avail.checked;
    catalog.page = 1;
    safe(load);
  };
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 300); });
  [genre, author, avail].forEach((node) => node.addEventListener('change', apply));
  filters.addEventListener('submit', (e) => e.preventDefault());

  root.replaceChildren(
    el('section', { class: 'hero' },
      el('h1', {}, 'Каталог библиотеки'),
      el('p', {}, 'Ищите книги по названию, автору и жанру. Чтобы взять книгу, войдите в систему или зарегистрируйтесь.')),
    filters, grid, pagerBox);
  await load();
}

// ---------------------------------------------------------------- мои выдачи
function loanStatus(loan) {
  if (loan.returnedAt) return el('span', { class: 'pill pill--role' }, 'Возвращена');
  const overdue = new Date(loan.dueAt) < new Date();
  return el('span', { class: `pill ${overdue ? 'pill--none' : 'pill--ok'}` }, overdue ? 'Просрочена' : 'На руках');
}

function table(headers, rows) {
  return el('div', { class: 'table-wrap' },
    el('table', {},
      el('thead', {}, el('tr', {}, headers.map((h) => el('th', {}, h)))),
      el('tbody', {}, rows)));
}

async function giveBack(loanId) {
  const done = await safe(() => api(`/loans/${loanId}/return`, { method: 'PATCH' }));
  if (done) {
    toast('Книга возвращена', 'ok');
    render();
  }
}

async function viewLoans(root) {
  const { data } = await api('/loans/my');
  root.replaceChildren(
    el('h1', {}, 'Мои книги'),
    data.length
      ? table(['Книга', 'Выдана', 'Вернуть до', 'Статус', ''], data.map((l) =>
        el('tr', {},
          el('td', {}, l.book.title), el('td', {}, fmtDate(l.borrowedAt)), el('td', {}, fmtDate(l.dueAt)),
          el('td', {}, loanStatus(l)),
          el('td', { class: 'actions' }, l.returnedAt ? null : el('button', { class: 'btn btn--sm', onClick: () => giveBack(l.id) }, 'Вернуть')))))
      : el('div', { class: 'empty' }, 'У вас пока нет выданных книг. Выберите книгу в каталоге.'));
}

// ---------------------------------------------------------------- администрирование
const adminPage = { books: 1 };

async function viewAdmin(root) {
  const tabs = [['books', 'Книги'], ['authors', 'Авторы'], ['genres', 'Жанры'], ['users', 'Пользователи'], ['loans', 'Выдачи']];
  const body = el('div');
  root.replaceChildren(
    el('h1', {}, 'Администрирование'),
    el('div', { class: 'tabs', role: 'tablist' }, tabs.map(([key, label]) =>
      el('button', {
        class: `tab ${state.adminTab === key ? 'is-active' : ''}`, role: 'tab',
        onClick: () => { state.adminTab = key; render(); },
      }, label))),
    body);
  const renderers = { books: adminBooks, authors: adminAuthors, genres: adminGenres, users: adminUsers, loans: adminLoans };
  await renderers[state.adminTab](body);
}

function toolbar(title, addLabel, onAdd) {
  return el('div', { class: 'toolbar' }, el('h2', {}, title),
    addLabel ? el('button', { class: 'btn', onClick: onAdd }, addLabel) : null);
}

const rowActions = (onEdit, onDelete) =>
  el('td', { class: 'actions' },
    el('button', { class: 'btn btn--ghost btn--sm', onClick: onEdit }, 'Изменить'),
    el('button', { class: 'btn btn--danger btn--sm', onClick: onDelete }, 'Удалить'));

async function adminBooks(root) {
  const [{ data: authors }, { data: genres }, { data, meta }] = await Promise.all([
    api('/authors'), api('/genres'), api(`/books?page=${adminPage.books}&limit=10`),
  ]);

  const openForm = (book) => formDialog({
    title: book ? 'Изменить книгу' : 'Новая книга',
    isEdit: Boolean(book),
    initial: book ? { ...book } : { totalCopies: 1 },
    fields: [
      { name: 'title', label: 'Название', required: true },
      { name: 'isbn', label: 'ISBN', required: true, hint: 'Например: 978-5-00000-001-1' },
      { name: 'publishYear', label: 'Год издания', type: 'number', numeric: true, required: true },
      { name: 'totalCopies', label: 'Количество экземпляров', type: 'number', numeric: true, min: 1 },
      { name: 'authorId', label: 'Автор', type: 'select', numeric: true, required: true,
        options: authors.map((a) => ({ value: a.id, label: a.fullName })) },
      { name: 'genreId', label: 'Жанр', type: 'select', numeric: true, required: true,
        options: genres.map((g) => ({ value: g.id, label: g.name })) },
      { name: 'description', label: 'Описание', type: 'textarea', nullable: true },
    ],
    onSubmit: async (payload) => {
      await api(book ? `/books/${book.id}` : '/books', { method: book ? 'PATCH' : 'POST', body: payload });
      toast(book ? 'Книга обновлена' : 'Книга создана', 'ok');
      render();
    },
  });

  root.replaceChildren(
    toolbar('Книги (полный CRUD)', 'Добавить книгу', () => openForm()),
    table(['ID', 'Название', 'Автор', 'Жанр', 'Экз. (своб./всего)', ''], data.map((b) =>
      el('tr', {},
        el('td', {}, b.id), el('td', {}, b.title), el('td', {}, b.author.fullName), el('td', {}, b.genre.name),
        el('td', {}, `${b.availableCopies} / ${b.totalCopies}`),
        rowActions(() => openForm(b), () => confirmDialog(`Удалить книгу «${b.title}»?`, async () => {
          const done = await safe(() => api(`/books/${b.id}`, { method: 'DELETE' }));
          if (done) { toast('Книга удалена', 'ok'); render(); }
        }))))),
    pager(meta, (p) => { adminPage.books = p; render(); }));
}

async function adminAuthors(root) {
  const { data } = await api('/authors');
  const openForm = (author) => formDialog({
    title: author ? 'Изменить автора' : 'Новый автор',
    isEdit: Boolean(author),
    initial: author || {},
    fields: [
      { name: 'fullName', label: 'ФИО', required: true },
      { name: 'country', label: 'Страна', nullable: true },
      { name: 'birthYear', label: 'Год рождения', type: 'number', numeric: true, nullable: true },
    ],
    onSubmit: async (payload) => {
      await api(author ? `/authors/${author.id}` : '/authors', { method: author ? 'PATCH' : 'POST', body: payload });
      toast(author ? 'Автор обновлён' : 'Автор создан', 'ok');
      render();
    },
  });
  root.replaceChildren(
    toolbar('Авторы', 'Добавить автора', () => openForm()),
    table(['ID', 'ФИО', 'Страна', 'Год рожд.', 'Книг', ''], data.map((a) =>
      el('tr', {},
        el('td', {}, a.id), el('td', {}, a.fullName), el('td', {}, a.country || '—'), el('td', {}, a.birthYear || '—'),
        el('td', {}, a._count.books),
        rowActions(() => openForm(a), () => confirmDialog(`Удалить автора «${a.fullName}»?`, async () => {
          const done = await safe(() => api(`/authors/${a.id}`, { method: 'DELETE' }));
          if (done) { toast('Автор удалён', 'ok'); render(); }
        }))))));
}

async function adminGenres(root) {
  const { data } = await api('/genres');
  const openForm = (genre) => formDialog({
    title: genre ? 'Изменить жанр' : 'Новый жанр',
    isEdit: Boolean(genre),
    initial: genre || {},
    fields: [
      { name: 'name', label: 'Название', required: true },
      { name: 'description', label: 'Описание', type: 'textarea', nullable: true },
    ],
    onSubmit: async (payload) => {
      await api(genre ? `/genres/${genre.id}` : '/genres', { method: genre ? 'PATCH' : 'POST', body: payload });
      toast(genre ? 'Жанр обновлён' : 'Жанр создан', 'ok');
      render();
    },
  });
  root.replaceChildren(
    toolbar('Жанры', 'Добавить жанр', () => openForm()),
    table(['ID', 'Название', 'Описание', 'Книг', ''], data.map((g) =>
      el('tr', {},
        el('td', {}, g.id), el('td', {}, g.name), el('td', {}, g.description || '—'), el('td', {}, g._count.books),
        rowActions(() => openForm(g), () => confirmDialog(`Удалить жанр «${g.name}»?`, async () => {
          const done = await safe(() => api(`/genres/${g.id}`, { method: 'DELETE' }));
          if (done) { toast('Жанр удалён', 'ok'); render(); }
        }))))));
}

async function adminUsers(root) {
  const { data } = await api('/users');
  root.replaceChildren(
    toolbar('Пользователи и роли'),
    table(['ID', 'Имя', 'Email', 'Роль', 'Регистрация'], data.map((u) => {
      const select = el('select', { 'aria-label': `Роль пользователя ${u.name}`, disabled: u.id === state.user.id },
        ['user', 'admin'].map((r) => el('option', { value: r, selected: r === u.role }, r)));
      select.addEventListener('change', async () => {
        const done = await safe(() => api(`/users/${u.id}/role`, { method: 'PATCH', body: { role: select.value } }));
        if (done) toast('Роль изменена', 'ok');
        else render();
      });
      return el('tr', {}, el('td', {}, u.id), el('td', {}, u.name), el('td', {}, u.email),
        el('td', {}, select), el('td', {}, fmtDate(u.createdAt)));
    })));
}

async function adminLoans(root) {
  const { data } = await api('/loans');
  root.replaceChildren(
    toolbar('Все выдачи'),
    data.length
      ? table(['ID', 'Читатель', 'Книга', 'Выдана', 'Вернуть до', 'Статус', ''], data.map((l) =>
        el('tr', {},
          el('td', {}, l.id), el('td', {}, `${l.user.name} (${l.user.email})`), el('td', {}, l.book.title),
          el('td', {}, fmtDate(l.borrowedAt)), el('td', {}, fmtDate(l.dueAt)), el('td', {}, loanStatus(l)),
          el('td', { class: 'actions' }, l.returnedAt ? null : el('button', { class: 'btn btn--sm', onClick: () => giveBack(l.id) }, 'Принять возврат')))))
      : el('div', { class: 'empty' }, 'Выдач пока нет'));
}

// ---------------------------------------------------------------- старт
async function init() {
  try {
    state.token = localStorage.getItem(TOKEN_KEY);
  } catch {
    state.token = null;
  }
  if (state.token) {
    try {
      state.user = (await api('/auth/me')).data;
    } catch {
      saveToken(null);
    }
  }
  render();
}

init();
