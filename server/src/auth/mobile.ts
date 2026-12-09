import { Router } from "express";
import { HttpError } from "../http/errors.js";
import { MobileDevice, expiresAfter, hashToken, makeToken } from "./devices.js";
import { requireAuth } from "./requireAuth.js";
import { allowedIdentity, type AuthRouterDeps } from "./routes.js";

// The phone makes its device id with a UUID function that writes lowercase.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isDeviceName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim() !== "" &&
    value.trim().length <= 100
  );
}

// Mounted on /auth/mobile. The phone signs in with a Google ID token, like
// the web app, but gets a bearer token in the body instead of a cookie.
export function mobileAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();

  router.post("/google", async (req, res) => {
    const { idToken, deviceId, deviceName } = req.body ?? {};
    if (typeof idToken !== "string" || idToken === "") {
      throw new HttpError(400, "Missing credential");
    }
    if (typeof deviceId !== "string" || !uuid.test(deviceId)) {
      throw new HttpError(400, "Invalid device");
    }
    if (!isDeviceName(deviceName)) {
      throw new HttpError(400, "Invalid device");
    }
    const identity = await allowedIdentity(req, idToken, deps);

    const token = makeToken();
    const now = new Date();
    const fields = {
      userId: identity.sub,
      email: identity.email,
      deviceName: deviceName.trim(),
      tokenHash: hashToken(token),
      lastSeenAt: now,
      expiresAt: expiresAfter(now),
    };
    // The same phone and account keep lastAppliedSeq, so operations already
    // applied are still skipped. Another account on this phone starts over:
    // the phone erased its data when the account changed.
    const kept = await MobileDevice.findOneAndUpdate(
      { _id: deviceId, userId: identity.sub },
      { $set: fields },
    );
    if (!kept) {
      await MobileDevice.deleteOne({ _id: deviceId });
      await MobileDevice.create({ _id: deviceId, ...fields });
    }
    req.log.info("auth.signin");
    res.json({ token, email: identity.email });
  });

  // Signs out this phone only. A web session's cookie gets no deviceId from
  // requireAuth, so it can't sign a phone out.
  router.post("/logout", requireAuth(deps.getAllowlist), async (req, res) => {
    const deviceId = req.user?.deviceId;
    if (deviceId === undefined) {
      throw new HttpError(401, "Not signed in");
    }
    await MobileDevice.deleteOne({ _id: deviceId });
    res.status(204).end();
  });

  return router;
}
