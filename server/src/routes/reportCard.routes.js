import express from "express";
import { getReportCards, generateReportCard, deleteReportCard } from "../controllers/reportCard.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/generate", protect, authorize("ADMIN", "TEACHER"), validate(schemas.generateReportCard), generateReportCard);
router.get("/",          protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.reportCardsQuery), getReportCards);
router.delete("/:reportCardId", protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.reportCardIdParams), deleteReportCard);

export default router;
