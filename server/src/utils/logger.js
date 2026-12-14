import { createLogger, format, transports } from "winston";
import { existsSync, mkdirSync } from "fs";

const isProd = process.env.NODE_ENV === "production";

const devFormat = format.combine(
  format.colorize(),
  format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  format.printf(({ timestamp, level, message, ...meta }) => {
    const msg = message ?? JSON.stringify(meta);
    const extra = message && Object.keys(meta).length
      ? " " + JSON.stringify(meta)
      : "";
    return `${timestamp} ${level}: ${msg}${extra}`;
  })
);

const prodFormat = format.combine(
  format.timestamp(),
  format.errors({ stack: true }),
  format.json()
);

const loggerTransports = [
  new transports.Console({
    format: isProd ? prodFormat : devFormat,
  }),
];

if (!isProd) {
  if (!existsSync("logs")) mkdirSync("logs");
  loggerTransports.push(
    new transports.File({ filename: "logs/error.log", level: "error" }),
    new transports.File({ filename: "logs/combined.log" }),
  );
}

const logger = createLogger({
  level: process.env.LOG_LEVEL || "info",
  format: prodFormat,
  transports: loggerTransports,
});

export default logger;
