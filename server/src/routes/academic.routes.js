import express from "express";
import { getAcademicYears, createAcademicYear, deleteAcademicYear, createTerm, lockTerm } from "../controllers/academic.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/years", protect, authorize("ADMIN", "TEACHER"), getAcademicYears);
router.post("/years", protect, authorize("ADMIN"), validate(schemas.createAcademicYear), createAcademicYear);
router.delete("/years/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteAcademicYear);
router.post("/terms", protect, authorize("ADMIN"), validate(schemas.createTerm), createTerm);
router.put("/terms/:id/lock", protect, authorize("ADMIN"), validateParams(schemas.idParams), lockTerm);

export default router;
