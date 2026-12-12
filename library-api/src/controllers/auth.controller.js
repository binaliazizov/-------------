import { asyncHandler } from '../middleware/errors.js';
import * as authService from '../services/auth.service.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.valid.body);
  res.status(201).json({ data: result });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.valid.body);
  res.status(200).json({ data: result });
});

export const me = (req, res) => {
  res.status(200).json({ data: req.user });
};
