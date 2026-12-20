import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";

// 32 random bytes; the jat_ prefix lets secret scanners spot a leaked token.
export function makeToken(): string {
  return `jat_${randomBytes(32).toString("base64url")}`;
}

// Only this hash is stored, so a database leak gives no working token.
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

const ninetyDays = 90 * 24 * 60 * 60 * 1000;

// A token unused for 90 days expires: the TTL index removes its document.
export function expiresAfter(lastSeenAt: Date): Date {
  return new Date(lastSeenAt.getTime() + ninetyDays);
}

// One document per signed-in phone. _id is the device id the phone makes at
// sign-in; deviceName lets a lost phone's document be found in Atlas.
const mobileDeviceSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String, required: true },
    email: { type: String, required: true },
    deviceName: { type: String, required: true },
    tokenHash: { type: String, required: true },
    lastAppliedSeq: { type: Number, default: 0 },
    // Results of operations refused (rejected or notFound) that the phone may
    // not have yet: one sent again gets its result back, not duplicate, so
    // its text still reaches Sync problems. A sync drops those below its
    // first seq, which the phone no longer queues.
    refused: [
      {
        _id: false,
        seq: { type: Number, required: true },
        outcome: { type: String, required: true },
        error: String,
        fields: Object,
      },
    ],
    lastSeenAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  {
    collection: "mobiledevices",
    timestamps: { createdAt: true, updatedAt: false },
  },
);

mobileDeviceSchema.index({ tokenHash: 1 }, { unique: true });
mobileDeviceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const MobileDevice = mongoose.model("MobileDevice", mobileDeviceSchema);

// The TTL monitor runs about once a minute, so an expired document may still
// be there: the look-up skips it.
export function findDeviceByToken(token: string, now: Date) {
  return MobileDevice.findOne({
    tokenHash: hashToken(token),
    expiresAt: { $gt: now },
  });
}
