import type { Request, Response, NextFunction } from 'express';

export function requireSession(req: Request, res: Response, next: NextFunction): void {
  if (req.sessionUser) {
    next();
    return;
  }
  res.status(401).json({ error: 'Session required' });
}
