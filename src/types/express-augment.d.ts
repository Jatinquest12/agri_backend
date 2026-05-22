import type { UserRole } from "./domain";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; role: UserRole; phone: string };
      requestId?: string;
    }
  }
}

export {};
