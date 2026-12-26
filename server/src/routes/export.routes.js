import express from "express";
import {
  exportGradesToJSONController,
  exportGradesToCSVController,
  exportGradesToExcelController,
  exportReportCardToPDFController,
  exportClassReportCardsZipController,
  exportCompetencyReportController,
  exportAllReportCardsController,
} from "../controllers/export.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

// Export grades to JSON
router.get(
  "/grades/json",
  protect,
  authorize("ADMIN", "TEACHER", "PARENT"),
  validateQuery(schemas.exportQuery),
  exportGradesToJSONController
);

// Export grades to CSV
router.get(
  "/grades/csv",
  protect,
  authorize("ADMIN", "TEACHER", "PARENT"),
  validateQuery(schemas.exportQuery),
  exportGradesToCSVController
);

// Export grades to Excel
router.get(
  "/grades/excel",
  protect,
  authorize("ADMIN", "TEACHER", "PARENT"),
  validateQuery(schemas.exportQuery),
  exportGradesToExcelController
);

// Export report card to PDF
router.get(
  "/report-card/:reportCardId/pdf",
  protect,
  validateParams(schemas.reportCardIdParams),
  exportReportCardToPDFController
);

// Export competency report to Excel
router.get(
  "/competency-report/excel",
  protect,
  authorize("ADMIN", "TEACHER", "PARENT"),
  validateQuery(schemas.exportQuery),
  exportCompetencyReportController
);

// Export all report cards for a class as a ZIP of PDFs
router.get(
  "/report-cards/class/zip",
  protect,
  authorize("ADMIN", "TEACHER"),
  validateQuery(schemas.reportCardBulkQuery),
  exportClassReportCardsZipController
);

// Export all report cards to Excel
router.get(
  "/report-cards/excel",
  protect,
  authorize("ADMIN", "TEACHER"),
  validateQuery(schemas.exportQuery),
  exportAllReportCardsController
);

export default router;
