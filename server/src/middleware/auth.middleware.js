import jwt from "jsonwebtoken";
import prisma from "../../prisma/client.js";
import { ACCESS_COOKIE, parseCookies, jwtVerifyOptions } from "../utils/session.js";
import { checkSubscriptionAccess } from "./subscription.middleware.js";

export const protect = async (req, res, next) => {
  try {
    const cookies = parseCookies(req);
    const authHeader = req.headers.authorization;
    const bearer = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const token = bearer || cookies[ACCESS_COOKIE];

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No token provided",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET, jwtVerifyOptions);
    const user = await prisma.user.findUnique({
      where: { id: Number(decoded.id) },
      select: { id: true, role: true, schoolId: true, fullName: true, email: true },
    });
    if (!user || user.role !== decoded.role || user.schoolId !== decoded.schoolId) {
      throw new Error("Invalid session");
    }

    req.user = { id: user.id, role: user.role, schoolId: user.schoolId, fullName: user.fullName, email: user.email };

    const denial = await checkSubscriptionAccess(req.user, req);
    if (denial) {
      return res.status(denial.status).json({
        success: false,
        code: denial.code,
        message: denial.message,
        ...(denial.feature ? { feature: denial.feature } : {}),
      });
    }

    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid token",
    });
  }
};
