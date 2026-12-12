import { asyncHandler } from '../middleware/errors.js';
import * as bookService from '../services/book.service.js';

export const list = asyncHandler(async (req, res) => {
  const { data, meta } = await bookService.list(req.valid.query);
  res.status(200).json({ data, meta });
});

export const getById = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await bookService.getById(req.valid.params.id) });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await bookService.create(req.valid.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await bookService.update(req.valid.params.id, req.valid.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await bookService.remove(req.valid.params.id);
  res.status(200).json({ data: { message: 'Книга удалена' } });
});
