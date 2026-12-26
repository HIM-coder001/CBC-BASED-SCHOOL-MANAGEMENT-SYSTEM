import crypto from "crypto";
import jwt from "jsonwebtoken";
import prisma from "../../prisma/client.js";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";
const ACCESS_MS = 15 * 60 * 1000;
const REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

const jwtOptions = {
  expiresIn: "15m",
  issuer: "schoolhub-api",
  audience: "schoolhub-client",
};

export const parseCookies = (req) => {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
};

const serializeCookie = (name, value, options = {}) => {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (options.maxAge != null) parts.push(`Max-Age=${Math.floor(options.maxAge / 1000)}`);
  if (options.path) parts.push(`Path=${options.path}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite) parts.push(`SameSite=${options.sameSite}`);
  return parts.join("; ");
};

const isSecureDeployment = () =>
  process.env.NODE_ENV === "production"
  || process.env.RENDER === "true"
  || Boolean(process.env.RENDER_SERVICE_ID)
  || process.env.VERCEL === "1"
  || process.env.COOKIE_SECURE === "true";

const normalizeSameSite = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "none") return "None";
  if (normalized === "strict") return "Strict";
  if (normalized === "lax") return "Lax";
  return "";
};

const baseCookieOptions = () => {
  const secure = isSecureDeployment();
  // Cross-site SPA/API deployments (e.g. Vercel + Render) require SameSite=None.
  const sameSite = normalizeSameSite(process.env.COOKIE_SAME_SITE) || (secure ? "None" : "Lax");
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
  };
};

export const appendCookie = (res, name, value, extra = {}) => {
  const serialized = serializeCookie(name, value, { ...baseCookieOptions(), ...extra });
  const prev = res.getHeader("Set-Cookie");
  if (!prev) res.setHeader("Set-Cookie", serialized);
  else if (Array.isArray(prev)) res.setHeader("Set-Cookie", [...prev, serialized]);
  else res.setHeader("Set-Cookie", [prev, serialized]);
};

export const clearAuthCookies = (res) => {
  appendCookie(res, ACCESS_COOKIE, "", { maxAge: 0 });
  appendCookie(res, REFRESH_COOKIE, "", { maxAge: 0 });
};

export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export const signAccessToken = (user) =>
  jwt.sign(
    { id: user.id, role: user.role, schoolId: user.schoolId },
    process.env.JWT_SECRET,
    jwtOptions
  );

export const SAFE_USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  schoolId: true,
};

export const publicUser = (user) => {
  const {
    password,
    passwordResetToken,
    passwordResetExpires,
    passwordResetAttempts,
    passwordResetLastSentAt,
    ...safe
  } = user;
  return safe;
};

export const issueSession = async (req, res, user) => {
  const access = signAccessToken(user);
  const refreshPlain = crypto.randomBytes(48).toString("hex");
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshPlain),
      expiresAt: new Date(Date.now() + REFRESH_MS),
      userAgent: String(req.headers["user-agent"] ?? "").slice(0, 191) || null,
      ip: req.ip ? String(req.ip).slice(0, 191) : null,
    },
  });
  appendCookie(res, ACCESS_COOKIE, access, { maxAge: ACCESS_MS });
  appendCookie(res, REFRESH_COOKIE, refreshPlain, { maxAge: REFRESH_MS });
  return access;
};

export const rotateRefreshToken = async (req, res, plainToken) => {
  const tokenHash = hashToken(plainToken);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!existing) return null;

  // Atomically consume the token; only one request presenting a live token wins.
  const consumed = await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  });
  if (consumed.count === 0) {
    // A revoked/expired token was presented again — treat as reuse and revoke
    // every active session for this user.
    await prisma.refreshToken.updateMany({
      where: { userId: existing.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return null;
  }

  const access = await issueSession(req, res, existing.user);
  return { user: existing.user, access };
};

export const revokeRefreshToken = async (plainToken) => {
  if (!plainToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(plainToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
};

export const jwtVerifyOptions = {
  issuer: "schoolhub-api",
  audience: "schoolhub-client",
};
