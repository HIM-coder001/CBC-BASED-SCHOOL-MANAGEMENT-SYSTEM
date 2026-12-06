import express from "express";
import {
  createCompetency, getStudentCompetencies, updateCompetency,
  deleteCompetency, getCompetencyReport,
} from "../controllers/competency.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/",                  protect, authorize("ADMIN", "TEACHER"), validate(schemas.createCompetency), createCompetency);
router.get("/student/:studentId", protect, validateParams(schemas.studentIdParams), validateQuery(schemas.competencyQuery), getStudentCompetencies);
router.get("/report",             protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.competencyQuery), getCompetencyReport);
router.put("/:id",                protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateCompetency), validateParams(schemas.idParams), updateCompetency);
router.delete("/:id",             protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), deleteCompetency);

export default router;
