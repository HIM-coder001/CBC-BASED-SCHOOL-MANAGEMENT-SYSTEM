import express from "express";
import cors from "cors";
import helmet from "helmet";

import studentRoutes      from "./routes/student.routes.js";
import classRoutes        from "./routes/class.routes.js";
import teacherRoutes      from "./routes/teacher.routes.js";
import userRoutes         from "./routes/user.routes.js";
import authRoutes         from "./routes/auth.routes.js";
import assessmentRoutes   from "./routes/assessment.route.js";
import reportCardRoutes   from "./routes/reportCard.routes.js";
import attendanceRoutes   from "./routes/attendance.routes.js";
import assignmentRoutes   from "./routes/assignment.routes.js";
import parentRoutes       from "./routes/parent.routes.js";
import competencyRoutes   from "./routes/competency.routes.js";
import learnerProfileRoutes from "./routes/learnerProfile.routes.js";
import exportRoutes       from "./routes/export.routes.js";
import learningAreaRoutes from "./routes/learningArea.routes.js";
import feeRoutes          from "./routes/fee.routes.js";
import messageRoutes      from "./routes/message.routes.js";
import settingsRoutes       from "./routes/settings.routes.js";
import skillAssessmentRoutes from "./routes/skillAssessment.routes.js";
import importRoutes         from "./routes/import.routes.js";
import analyticsRoutes      from "./routes/analytics.routes.js";
import academicRoutes       from "./routes/academic.routes.js";
import timetableRoutes      from "./routes/timetable.routes.js";
import transportRoutes      from "./routes/transport.routes.js";
import disciplineRoutes     from "./routes/discipline.routes.js";
import libraryRoutes        from "./routes/library.routes.js";
import tpadRoutes           from "./routes/tpad.routes.js";
import examRoutes           from "./routes/exam.routes.js";
import nemisRoutes          from "./routes/nemis.routes.js";
import schoolRoutes         from "./routes/school.routes.js";
import billingRoutes        from "./routes/billing.routes.js";
import logger               from "./utils/logger.js";
import prisma               from "../prisma/client.js";
import { apiLimiter, loginLimiter, passwordResetRequestLimiter, passwordResetVerifyLimiter } from "./middleware/rateLimit.middleware.js";
import errorHandler         from "./middleware/errorHandler.middleware.js";
import notFoundHandler      from "./middleware/notFound.middleware.js";

const app = express();

const isProduction = process.env.NODE_ENV === "production" || process.env.RENDER === "true";

if (process.env.TRUST_PROXY === "1" || isProduction) {
  app.set("trust proxy", 1);
}

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: isProduction ? undefined : false,
}));

// CORS — restrict to allowed origins
const parseOrigins = (...values) =>
  values
    .flatMap((value) => String(value || "").split(","))
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

const allowedOrigins = new Set([
  ...parseOrigins(process.env.ALLOWED_ORIGINS, process.env.CLIENT_URL),
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://edulink-tan.vercel.app",
]);

app.use(cors({
  origin: (origin, cb) => {
    const normalized = origin?.trim().replace(/\/+$/, "");
    if (!normalized || allowedOrigins.has(normalized)) return cb(null, true);
    cb(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
}));

// Body parsing
app.use(express.json({
  limit: "1mb",
  verify: (req, _res, buf) => {
    if (req.originalUrl.includes("/mpesa/callback") || req.originalUrl.includes("/mpesa/paybill")) {
      req.rawBody = buf.toString("utf8");
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Request logging
app.use((req, _res, next) => {
  logger.info(`${req.method} ${req.url}`, { ip: req.ip });
  next();
});

app.use("/api/auth/login",    loginLimiter);
app.use("/api/v1/auth/login", loginLimiter);
app.use("/api/auth/register-school", loginLimiter);
app.use("/api/v1/auth/register-school", loginLimiter);
app.use("/api/auth/forgot-password", passwordResetRequestLimiter);
app.use("/api/v1/auth/forgot-password", passwordResetRequestLimiter);
app.use("/api/auth/reset-password", passwordResetVerifyLimiter);
app.use("/api/v1/auth/reset-password", passwordResetVerifyLimiter);
app.use("/api",    apiLimiter);

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString(), uptime: process.uptime() });
});

app.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", timestamp: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: "not_ready" });
  }
});

// Routes — mounted under /api/v1  (legacy /api prefix still works via alias below)
const v1 = express.Router();

v1.use("/students",         studentRoutes);
v1.use("/classes",          classRoutes);
v1.use("/teachers",         teacherRoutes);
v1.use("/users",            userRoutes);
v1.use("/auth",             authRoutes);
v1.use("/assessments",      assessmentRoutes);
v1.use("/report-cards",     reportCardRoutes);
v1.use("/attendance",       attendanceRoutes);
v1.use("/assignments",      assignmentRoutes);
v1.use("/parents",          parentRoutes);
v1.use("/competencies",     competencyRoutes);
v1.use("/learner-profiles", learnerProfileRoutes);
v1.use("/export",           exportRoutes);
v1.use("/learning-areas",   learningAreaRoutes);
v1.use("/fees",             feeRoutes);
v1.use("/messages",         messageRoutes);
v1.use("/settings",         settingsRoutes);
v1.use("/skill-assessments",skillAssessmentRoutes);
v1.use("/import",           importRoutes);
v1.use("/analytics",        analyticsRoutes);
v1.use("/academic",         academicRoutes);
v1.use("/timetable",        timetableRoutes);
v1.use("/transport",        transportRoutes);
v1.use("/discipline",       disciplineRoutes);
v1.use("/library",          libraryRoutes);
v1.use("/tpad",             tpadRoutes);
v1.use("/exams",            examRoutes);
v1.use("/nemis",            nemisRoutes);
v1.use("/schools",          schoolRoutes);
v1.use("/billing",          billingRoutes);

app.use("/api/v1", v1);
app.use("/api",    v1); // backward-compatible alias

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
