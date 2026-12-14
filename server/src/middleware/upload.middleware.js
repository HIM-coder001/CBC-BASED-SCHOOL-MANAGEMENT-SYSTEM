import multer from "multer";
import path from "path";
import { existsSync, mkdirSync } from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";

const invalidFileType = () => Object.assign(new Error("File type not allowed."), { status: 400 });

const uploadDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
if (!existsSync(uploadDir)) mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${crypto.randomBytes(12).toString("hex")}`;
    cb(null, unique + path.extname(file.originalname));
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(pdf|doc|docx|jpg|jpeg|png|xlsx|xls)$/i;
    const allowedMime = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ];
    if (allowed.test(file.originalname) && allowedMime.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(invalidFileType());
    }
  },
});

export const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/\.xlsx$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(invalidFileType());
    }
  },
});

export const uploadMarks = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const isXlsx = /\.xlsx$/i.test(file.originalname);
    const isCsv = /\.csv$/i.test(file.originalname);
    if (isXlsx || isCsv) {
      cb(null, true);
    } else {
      cb(invalidFileType());
    }
  },
});
