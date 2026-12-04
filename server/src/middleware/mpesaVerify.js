import crypto from "crypto";
import logger from "../utils/logger.js";

/**
 * Verifies the X-Callback-Signature header sent by Safaricom on M-Pesa callbacks.
 *
 * Safaricom signs the raw request body with HMAC-SHA256 using the initiator password
 * (or a shared secret configured in your Daraja app). Set MPESA_CALLBACK_SECRET in .env
 * to the value you configured in the Daraja portal.
 *
 * If MPESA_CALLBACK_SECRET is not set (e.g. dev/sandbox) the check is skipped with a warning.
 */
export const verifyMpesaSignature = (req, res, next) => {
  const secret = process.env.MPESA_CALLBACK_SECRET;

  // Skip verification in dev/sandbox if secret is not configured
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      logger.error("MPESA_CALLBACK_SECRET not set in production — blocking unauthenticated callback");
      return res.status(403).json({ ResultCode: 1, ResultDesc: "Forbidden" });
    }
    logger.warn("MPESA_CALLBACK_SECRET not set — skipping M-Pesa signature verification (dev mode)");
    return next();
  }

  const signature = req.headers["x-callback-signature"] ?? req.headers["x-safaricom-signature"];

  if (!signature) {
    logger.warn({ msg: "M-Pesa callback received with no signature header", ip: req.ip });
    return res.status(403).json({ ResultCode: 1, ResultDesc: "Forbidden: missing signature" });
  }

  const rawBody = req.rawBody ?? JSON.stringify(req.body);
  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");
  const expectedBase64 = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("base64");

  const matches = (provided, expected) => {
    const providedBuffer = Buffer.from(String(provided), "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");
    return providedBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(providedBuffer, expectedBuffer);
  };

  if (!matches(signature, expectedHex) && !matches(signature, expectedBase64)) {
    logger.warn({ msg: "M-Pesa callback signature mismatch", ip: req.ip });
    return res.status(403).json({ ResultCode: 1, ResultDesc: "Forbidden: invalid signature" });
  }

  next();
};
