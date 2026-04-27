import type { IUser } from '../models/User.js';

declare global {
  namespace Express {
    interface Request {
      sessionUser?: IUser;
    }
  }
}

export {};
