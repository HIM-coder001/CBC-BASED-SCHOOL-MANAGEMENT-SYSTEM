import crypto from "crypto";

export const RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const RESET_CODE_RESEND_COOLDOWN_MS = 60 * 1000;
export const RESET_CODE_MAX_ATTEMPTS = 5;

export const generateResetCode = () =>
  String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");

export const hashResetCode = (code) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not configured");
  return crypto.createHmac("sha256", secret).update(String(code)).digest("hex");
};

export const resetCodeMatches = (code, storedHash) => {
  if (!storedHash) return false;
  try {
    const candidate = Buffer.from(hashResetCode(code), "hex");
    const stored = Buffer.from(storedHash, "hex");
    return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
  } catch {
    return false;
  }
};
