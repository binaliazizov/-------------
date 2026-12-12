import { asyncHandler } from '../middleware/errors.js';
import * as authorService from '../services/author.service.js';

export const list = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await authorService.list() });
});

export const getById = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await authorService.getById(req.valid.params.id) });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await authorService.create(req.valid.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await authorService.update(req.valid.params.id, req.valid.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await authorService.remove(req.valid.params.id);
  res.status(200).json({ data: { message: 'Автор удалён' } });
});
