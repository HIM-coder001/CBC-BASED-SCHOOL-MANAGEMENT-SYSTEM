import express from "express";
import {
  login,
  registerSchool,
  requestPasswordReset,
  resetPassword,
  adminResetPassword,
  refreshSession,
  logout,
  me,
} from "../controllers/auth.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/login",               validate(schemas.login),               login);
router.post("/register-school",     validate(schemas.registerSchool),      registerSchool);
router.post("/forgot-password",     validate(schemas.forgotPassword),      requestPasswordReset);
router.post("/reset-password",      validate(schemas.resetPassword),       resetPassword);
router.post("/refresh",             refreshSession);
router.post("/logout",              logout);
router.get("/me",                   protect,                               me);
router.post("/admin-reset-password",protect, authorize("ADMIN"),           validate(schemas.adminResetPassword), adminResetPassword);

export default router;
