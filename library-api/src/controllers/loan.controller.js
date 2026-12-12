import { asyncHandler } from '../middleware/errors.js';
import * as loanService from '../services/loan.service.js';

// Владелец выдачи — ТОЛЬКО req.user.id (из проверенного JWT), userId из тела запроса не используется
export const create = asyncHandler(async (req, res) => {
  const loan = await loanService.create(req.user.id, req.valid.body.bookId);
  res.status(201).json({ data: loan });
});

export const listMine = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await loanService.listMine(req.user.id) });
});

export const listAll = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await loanService.listAll(req.valid.query) });
});

export const giveBack = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await loanService.giveBack(req.valid.params.id, req.user) });
});
