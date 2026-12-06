import express from "express";
import { getSessions, createSession, recordResult, getSessionAnalysis } from "../controllers/exam.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/sessions", protect, authorize("ADMIN", "TEACHER"), getSessions);
router.post("/sessions", protect, authorize("ADMIN"), validate(schemas.createExamSession), createSession);
router.post("/results", protect, authorize("ADMIN", "TEACHER"), validate(schemas.recordExamResult), recordResult);
router.get("/sessions/:id/analysis", protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), getSessionAnalysis);

export default router;
