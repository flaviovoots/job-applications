import type { Request, RequestHandler } from "express";
import helmet from "helmet";
import { HttpError } from "./errors.js";

const googleSignIn = "https://accounts.google.com/gsi/";

export function securityHeaders(): ReturnType<typeof helmet> {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", googleSignIn],
        frameSrc: ["'self'", googleSignIn],
        connectSrc: ["'self'", googleSignIn],
        styleSrc: ["'self'", googleSignIn],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    // Google's button checks the page's origin, which no-referrer hides.
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });
}

// Phone requests have no Origin. A browser never adds a bearer token by
// itself, a cross-site page can't add one without a CORS preflight the server
// never approves, and requireAuth ignores the cookie when one is sent. The
// phone's sign-in needs a Google ID token, sets no cookie, and returns its
// token in the body, which a cross-site page can't read.
function skipsOriginCheck(req: Request): boolean {
  return (
    /^bearer /i.test(req.get("Authorization") ?? "") ||
    (req.method === "POST" && req.baseUrl + req.path === "/auth/mobile/google")
  );
}

// CSRF defense: every write must come from the app's own origin, except the
// phone's requests above, and POST and PATCH must send JSON, which a
// cross-site form can't.
export function writeGuard(appOrigin: string): RequestHandler {
  return (req, _res, next) => {
    if (req.method === "GET" || req.method === "HEAD") {
      next();
    } else if (!skipsOriginCheck(req) && req.get("Origin") !== appOrigin) {
      next(new HttpError(403, "Forbidden"));
    } else if (
      (req.method === "POST" || req.method === "PATCH") &&
      !req.is("application/json")
    ) {
      next(new HttpError(415, "Send JSON"));
    } else {
      next();
    }
  };
}
