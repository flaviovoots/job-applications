import { promisify } from "node:util";
import type { RequestHandler } from "express";
import { HttpError } from "../http/errors.js";
import { isAllowed } from "./allowlist.js";
import { MobileDevice, expiresAfter, findDeviceByToken } from "./devices.js";

const oneHour = 60 * 60 * 1000;

type User = NonNullable<Express.Request["user"]>;

// A phone's request. lastSeenAt and expiresAt are written at most once an
// hour, so a request doesn't always cost a write.
async function userFromToken(
  authorization: string,
  getAllowlist: () => Set<string>,
): Promise<User> {
  const match = /^bearer (\S+)$/i.exec(authorization);
  if (!match) {
    throw new HttpError(401, "Not signed in");
  }
  const now = new Date();
  const device = await findDeviceByToken(match[1], now);
  if (!device) {
    throw new HttpError(401, "Not signed in");
  }
  if (!isAllowed(getAllowlist(), device.email)) {
    await MobileDevice.deleteOne({ _id: device._id });
    throw new HttpError(401, "Not signed in");
  }
  if (now.getTime() - device.lastSeenAt.getTime() > oneHour) {
    await MobileDevice.updateOne(
      { _id: device._id },
      { lastSeenAt: now, expiresAt: expiresAfter(now) },
    );
  }
  return { id: device.userId, email: device.email, deviceId: device._id };
}

// A request with an Authorization header is signed in by its token only,
// never by a cookie: the write guard lets bearer requests skip its Origin
// check. Without the header, the cookie session works as before. Either way,
// the allowlist is checked again on every request, so removing an email ends
// that account's sessions and tokens.
export function requireAuth(getAllowlist: () => Set<string>): RequestHandler {
  return async (req, _res, next) => {
    const authorization = req.get("Authorization");
    if (authorization !== undefined) {
      req.user = await userFromToken(authorization, getAllowlist);
      next();
      return;
    }
    const { userId, email } = req.session;
    if (!userId || !email) {
      throw new HttpError(401, "Not signed in");
    }
    if (!isAllowed(getAllowlist(), email)) {
      await promisify(req.session.destroy.bind(req.session))();
      throw new HttpError(401, "Not signed in");
    }
    req.user = { id: userId, email };
    next();
  };
}
