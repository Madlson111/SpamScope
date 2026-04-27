import type { Request, Response, NextFunction } from 'express';
import { User } from '../models/User.js';

export async function sessionUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.session) {
      next();
      return;
    }

    const userId = (req.session as Record<string, unknown>).userId as string | undefined;

    if (userId) {
      const user = await User.findById(userId).lean();
      if (user) {
        req.sessionUser = user;
      } else {
        (req.session as Record<string, unknown>).userId = undefined;
      }
    }

    next();
  } catch (err) {
    console.error('Session user middleware error:', err);
    next();
  }
}
