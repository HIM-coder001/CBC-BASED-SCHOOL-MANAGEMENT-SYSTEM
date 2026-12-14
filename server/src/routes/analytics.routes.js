import express from "express";
import { getDashboardStats, getAdminDashboardSummary, getFeePeriods, getClassPerformance, getAuditLogs } from "../controllers/analytics.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/dashboard", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.analyticsQuery), getDashboardStats);
router.get("/fee-periods", protect, authorize("ADMIN", "TEACHER"), getFeePeriods);
router.get("/summary", protect, authorize("ADMIN"), validateQuery(schemas.analyticsQuery), getAdminDashboardSummary);
router.get("/class-performance", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.analyticsQuery), getClassPerformance);
router.get("/audit", protect, authorize("ADMIN"), getAuditLogs);

export default router;
