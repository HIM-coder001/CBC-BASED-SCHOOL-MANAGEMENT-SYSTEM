import prisma from "../../prisma/client.js";
import bcrypt from "bcryptjs";
import { success, error } from "../utils/response.js";
import { sendEmail } from "../utils/email.js";
import { isPlatformAdmin, schoolIdOf } from "../utils/tenant.js";
import { buildTrialSubscription } from "../utils/subscription.js";
import {
  RESET_CODE_TTL_MS,
  RESET_CODE_RESEND_COOLDOWN_MS,
  RESET_CODE_MAX_ATTEMPTS,
  generateResetCode,
  hashResetCode,
  resetCodeMatches,
} from "../utils/passwordReset.js";
import {
  issueSession,
  publicUser,
  rotateRefreshToken,
  revokeRefreshToken,
  clearAuthCookies,
  parseCookies,
  REFRESH_COOKIE,
} from "../utils/session.js";

const publicRegistrationEnabled = () => {
  const flag = process.env.ALLOW_PUBLIC_SCHOOL_REGISTRATION;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
};

export const registerSchool = async (req, res) => {
  try {
    if (!publicRegistrationEnabled()) {
      return error(res, "Public school registration is disabled. Contact the platform administrator.", 403);
    }

    const {
      schoolName,
      subdomain,
      county,
      schoolPhone,
      schoolEmail,
      fullName,
      email,
      password,
      planCode,
    } = req.body;

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) return error(res, "An account already exists with this email", 409);

    const existingSchool = await prisma.school.findUnique({ where: { subdomain } });
    if (existingSchool) return error(res, "This school subdomain is already in use", 409);

    const hashedPassword = await bcrypt.hash(password, 12);

    const result = await prisma.$transaction(async (tx) => {
      const school = await tx.school.create({
        data: {
          name: schoolName,
          subdomain,
          county,
          phone: schoolPhone,
          email: schoolEmail,
        },
      });

      await tx.schoolSettings.create({
        data: {
          schoolId: school.id,
          schoolName,
          phone: schoolPhone,
          email: schoolEmail,
          county,
        },
      });

      await tx.schoolSubscription.create({
        data: { schoolId: school.id, ...buildTrialSubscription(new Date(), planCode) },
      });

      const user = await tx.user.create({
        data: {
          fullName,
          email,
          password: hashedPassword,
          role: "ADMIN",
          schoolId: school.id,
        },
      });

      return { school, user };
    });

    if (!process.env.JWT_SECRET) return error(res, "Server configuration error", 500);

    const token = await issueSession(req, res, result.user);
    return success(
      res,
      { token, user: publicUser(result.user), school: result.school },
      "School registered successfully"
    );
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "The subdomain or email is already in use", 409);
    }
    return error(res, err.message);
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return error(res, "Email and password are required", 400);
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return error(res, "Invalid credentials", 401);
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return error(res, "Invalid credentials", 401);
    }

    if (!process.env.JWT_SECRET) {
      return error(res, "Server configuration error", 500);
    }

    const token = await issueSession(req, res, user);
    return success(
      res,
      {
        token,
        user: publicUser(user),
      },
      "Login successful"
    );
  } catch (err) {
    return error(res, err.message);
  }
};

export const refreshSession = async (req, res) => {
  try {
    const cookies = parseCookies(req);
    const plain = cookies[REFRESH_COOKIE];
    if (!plain) return error(res, "Refresh token required", 401);

    const rotated = await rotateRefreshToken(req, res, plain);
    if (!rotated) {
      clearAuthCookies(res);
      return error(res, "Invalid session", 401);
    }
    return success(res, { token: rotated.access, user: publicUser(rotated.user) }, "Session refreshed");
  } catch (err) {
    return error(res, err.message);
  }
};

export const logout = async (req, res) => {
  try {
    const cookies = parseCookies(req);
    await revokeRefreshToken(cookies[REFRESH_COOKIE]);
    clearAuthCookies(res);
    return success(res, null, "Logged out");
  } catch (err) {
    clearAuthCookies(res);
    return error(res, err.message);
  }
};

export const me = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        schoolId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!user) return error(res, "User not found", 404);
    return success(res, user, "Session valid");
  } catch (err) {
    return error(res, err.message);
  }
};

export const requestPasswordReset = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return error(res, "Email required", 400);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return success(res, null, "If that email is registered, a reset code was sent");

    if (!process.env.JWT_SECRET) return error(res, "Server configuration error", 500);

    const now = Date.now();
    if (
      user.passwordResetLastSentAt &&
      now - user.passwordResetLastSentAt.getTime() < RESET_CODE_RESEND_COOLDOWN_MS
    ) {
      return success(res, null, "If that email is registered, a reset code was sent");
    }

    const code = generateResetCode();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: hashResetCode(code),
        passwordResetExpires: new Date(now + RESET_CODE_TTL_MS),
        passwordResetAttempts: 0,
        passwordResetLastSentAt: new Date(now),
      },
    });

    const ttlMinutes = Math.round(RESET_CODE_TTL_MS / 60000);
    const delivery = await sendEmail(
      email,
      "Your EDU LINK password reset code",
      `<div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6;color:#0f172a">
        <p>We received a request to reset your EDU LINK password.</p>
        <p>Enter this 6-digit code on the password reset page:</p>
        <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:16px 0;color:#1d4ed8">${code}</p>
        <p>This code expires in ${ttlMinutes} minutes. If you did not request this, you can ignore this email.</p>
      </div>`,
      "password_reset",
      user.schoolId
    );
    if (!delivery.ok) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetToken: null,
          passwordResetExpires: null,
          passwordResetAttempts: 0,
          passwordResetLastSentAt: null,
        },
      });
      return error(res, "Could not send the password reset email right now. Please try again later or contact your school administrator.", 502);
    }

    return success(res, null, "If that email is registered, a reset code was sent");
  } catch (err) {
    return error(res, err.message);
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { email, code, password } = req.body;
    if (!email || !code || !password) return error(res, "email, code and password required", 400);

    const nextPassword = typeof password === "string" ? password.trim() : "";
    if (!nextPassword) return error(res, "Password is required", 400);
    if (nextPassword.length < 10) return error(res, "Password must be at least 10 characters", 400);

    const nextCode = typeof code === "string" ? code.trim() : "";
    if (!/^\d{6}$/.test(nextCode)) return error(res, "Invalid or expired reset code", 400);
    if (!process.env.JWT_SECRET) return error(res, "Server configuration error", 500);

    const user = await prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      !user.passwordResetToken ||
      !user.passwordResetExpires ||
      user.passwordResetExpires.getTime() <= Date.now()
    ) {
      return error(res, "Invalid or expired reset code", 400);
    }

    if (!resetCodeMatches(nextCode, user.passwordResetToken)) {
      const attempts = (user.passwordResetAttempts ?? 0) + 1;
      if (attempts >= RESET_CODE_MAX_ATTEMPTS) {
        await prisma.user.update({
          where: { id: user.id },
          data: {
            passwordResetToken: null,
            passwordResetExpires: null,
            passwordResetAttempts: 0,
          },
        });
        return error(res, "Too many incorrect attempts. Please request a new code.", 429);
      }
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetAttempts: attempts },
      });
      return error(res, "Invalid or expired reset code", 400);
    }

    const hashed = await bcrypt.hash(nextPassword, 12);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: {
          password: hashed,
          passwordResetToken: null,
          passwordResetExpires: null,
          passwordResetAttempts: 0,
          passwordResetLastSentAt: null,
        },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return success(res, null, "Password reset successful");
  } catch (err) {
    return error(res, err.message);
  }
};

export const adminResetPassword = async (req, res) => {
  try {
    const { userId, password } = req.body;
    if (!userId) return error(res, "userId required", 400);

    const newPassword = typeof password === "string" ? password.trim() : "";
    if (!newPassword) return error(res, "Password is required", 400);
    if (newPassword.length < 10) return error(res, "Password must be at least 10 characters", 400);

    const target = await prisma.user.findUnique({ where: { id: Number(userId) } });
    if (!target) return error(res, "User not found", 404);
    if (!isPlatformAdmin(req) && target.schoolId !== schoolIdOf(req)) {
      return error(res, "User not found", 404);
    }
    if (target.role === "PLATFORM_ADMIN" && !isPlatformAdmin(req)) {
      return error(res, "User not found", 404);
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.$transaction([
      prisma.user.update({
        where: { id: target.id },
        data: {
          password: hashed,
          passwordResetToken: null,
          passwordResetExpires: null,
          passwordResetAttempts: 0,
          passwordResetLastSentAt: null,
        },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    return success(res, null, "Password reset successfully");
  } catch (err) {
    if (err.status) return error(res, err.message, err.status);
    if (err.code === "P2025") return error(res, "User not found", 404);
    return error(res, err.message);
  }
};
