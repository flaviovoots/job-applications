import "express-session";

declare module "express-session" {
  interface SessionData {
    userId: string;
    email: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      // Set by requireAuth, so every /api route can read it. deviceId is set
      // only for a phone's request, signed in by its bearer token.
      user?: { id: string; email: string; deviceId?: string };
    }
  }
}
