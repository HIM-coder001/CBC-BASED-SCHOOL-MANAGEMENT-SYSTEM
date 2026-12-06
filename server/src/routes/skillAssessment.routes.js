import express from "express";
import {
  createSkillAssessment,
  getByCompetency,
  updateSkillAssessment,
  deleteSkillAssessment,
} from "../controllers/skillAssessment.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/", protect, authorize("ADMIN", "TEACHER"), validate(schemas.createSkillAssessment), createSkillAssessment);
router.get("/competency/:competencyId", protect, authorize("ADMIN", "TEACHER", "STUDENT", "PARENT"), validateParams(schemas.competencyIdParams), getByCompetency);
router.put("/:id", protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateSkillAssessment), validateParams(schemas.idParams), updateSkillAssessment);
router.delete("/:id", protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), deleteSkillAssessment);

export default router;
