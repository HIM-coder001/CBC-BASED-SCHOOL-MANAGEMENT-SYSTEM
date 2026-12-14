import dotenv from "dotenv";
dotenv.config();

const REQUIRED_ENV = ["JWT_SECRET", "DATABASE_URL"];
if (process.env.NODE_ENV === "production" && process.env.MPESA_CONSUMER_KEY) {
  REQUIRED_ENV.push("MPESA_CALLBACK_SECRET", "MPESA_CALLBACK_URL", "MPESA_SHORTCODE", "MPESA_PASSKEY");
}
const missing = REQUIRED_ENV.filter(k => !process.env[k]);
if (missing.length > 0) {
  console.error(`[FATAL] Missing env vars: ${missing.join(", ")}`);
  process.exit(1);
}
if (process.env.NODE_ENV === "production" && String(process.env.JWT_SECRET).length < 32) {
  console.error("[FATAL] JWT_SECRET must be at least 32 characters in production");
  process.exit(1);
}

import app from "./app.js";
import logger from "./utils/logger.js";
import { startFeeReminderJob } from "./utils/feeReminder.js";
import prisma from "../prisma/client.js";

const PORT = process.env.PORT || 5000;

app.get("/", (_req, res) => {
  res.json({ message: "SchoolHub CBC Management API", version: "1.0.0" });
});

const server = app.listen(PORT, "0.0.0.0", () => {
  logger.info(
    `Server running on port ${PORT} [${process.env.NODE_ENV ?? "development"}]`
  );

  startFeeReminderJob();
});

const shutdown = async (signal) => {
  logger.info(`${signal} — shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => logger.error({ msg: "Unhandled rejection", reason }));
process.on("uncaughtException",  (err)    => { logger.error({ msg: "Uncaught exception", err }); process.exit(1); });
