import logger from "../utils/logger.js";

export default function errorHandler(err, req, res, _next) {
  const status = err.status ?? (err.name === "MulterError" ? 400 : 500);
  logger.error({ message: err.message, stack: err.stack, url: req.url, status });

  const isClientError = status >= 400 && status < 500;
  const message = isClientError
    ? (err.code === "LIMIT_FILE_SIZE"
      ? "Uploaded file exceeds the allowed size limit."
      : (err.message ?? "Bad request"))
    : process.env.NODE_ENV === "production"
      ? "Internal server error"
      : (err.message ?? "Internal server error");

  res.status(status).json({ success: false, message });
}
