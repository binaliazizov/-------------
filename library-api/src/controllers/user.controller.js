import { asyncHandler } from '../middleware/errors.js';
import * as userService from '../services/user.service.js';

export const list = asyncHandler(async (req, res) => {
  res.status(200).json({ data: await userService.list() });
});

export const setRole = asyncHandler(async (req, res) => {
  const user = await userService.setRole(req.valid.params.id, req.valid.body.role, req.user);
  res.status(200).json({ data: user });
});
