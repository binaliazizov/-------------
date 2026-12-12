import { asyncHandler } from '../middleware/errors.js';
import * as genreService from '../services/genre.service.js';

export const list = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await genreService.list() });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await genreService.create(req.valid.body) });
});

export const update = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await genreService.update(req.valid.params.id, req.valid.body) });
});

export const remove = asyncHandler(async (req, res) => {
  await genreService.remove(req.valid.params.id);
  res.status(200).json({ data: { message: 'Жанр удалён' } });
});
