import test from "node:test";
import assert from "node:assert/strict";
import {
  RESET_CODE_TTL_MS,
  RESET_CODE_RESEND_COOLDOWN_MS,
  RESET_CODE_MAX_ATTEMPTS,
  generateResetCode,
  hashResetCode,
  resetCodeMatches,
} from "../src/utils/passwordReset.js";
import { publicUser } from "../src/utils/session.js";
import { schemas } from "../src/middleware/validate.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-reset-secret";

test("reset codes are always six digits", () => {
  for (let i = 0; i < 50; i += 1) {
    assert.match(generateResetCode(), /^\d{6}$/);
  }
});

test("reset codes are stored as deterministic hashes and matched safely", () => {
  const code = "123456";
  const hash = hashResetCode(code);
  assert.equal(hash, hashResetCode(code));
  assert.notEqual(hash, hashResetCode("654321"));
  assert.equal(resetCodeMatches(code, hash), true);
  assert.equal(resetCodeMatches("000000", hash), false);
  assert.equal(resetCodeMatches(code, null), false);
});

test("reset policy limits code lifetime, resend cooldown, and attempts", () => {
  assert.equal(RESET_CODE_TTL_MS, 15 * 60 * 1000);
  assert.equal(RESET_CODE_RESEND_COOLDOWN_MS, 60 * 1000);
  assert.equal(RESET_CODE_MAX_ATTEMPTS, 5);
});

test("reset validation requires email, six-digit code, and strong password", () => {
  assert.equal(
    schemas.resetPassword.safeParse({ email: "a@b.com", code: "123456", password: "longenough1" }).success,
    true
  );
  assert.equal(
    schemas.resetPassword.safeParse({ email: "a@b.com", code: "12345", password: "longenough1" }).success,
    false
  );
  assert.equal(
    schemas.resetPassword.safeParse({ email: "a@b.com", code: "abcdef", password: "longenough1" }).success,
    false
  );
  assert.equal(
    schemas.resetPassword.safeParse({ email: "a@b.com", code: "123456", password: "short" }).success,
    false
  );
});

test("publicUser strips password reset internals", () => {
  const safe = publicUser({
    id: 1,
    fullName: "A",
    email: "a@b.com",
    role: "ADMIN",
    schoolId: 1,
    password: "x",
    passwordResetToken: "hash",
    passwordResetExpires: new Date(),
    passwordResetAttempts: 2,
    passwordResetLastSentAt: new Date(),
  });
  for (const key of [
    "password",
    "passwordResetToken",
    "passwordResetExpires",
    "passwordResetAttempts",
    "passwordResetLastSentAt",
  ]) {
    assert.equal(key in safe, false);
  }
});
