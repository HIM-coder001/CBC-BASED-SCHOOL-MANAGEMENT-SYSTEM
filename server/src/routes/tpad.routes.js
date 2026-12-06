import express from "express";
import { getSubmissions, upsertSubmission, reviewSubmission } from "../controllers/tpad.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.tpadQuery), getSubmissions);
router.post("/", protect, authorize("ADMIN", "TEACHER"), validate(schemas.upsertTpadSubmission), upsertSubmission);
router.put("/:id/review", protect, authorize("ADMIN"), validate(schemas.reviewTpadSubmission), validateParams(schemas.idParams), reviewSubmission);

export default router;
