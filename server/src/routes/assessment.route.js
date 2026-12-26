import express from "express";
import { createAssessment, getAssessments, getAssessmentSummaries, updateAssessment, deleteAssessment, bulkCreateAssessments, getAssessmentMarkbook, saveAssessmentMatrix } from "../controllers/assesment.controller.js";
import { downloadMarksTemplate, importMarks } from "../controllers/marksImport.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { paginate } from "../middleware/paginate.js";
import { uploadMarks } from "../middleware/upload.middleware.js";

const router = express.Router();

router.post("/bulk", protect, authorize("ADMIN", "TEACHER"), validate(schemas.bulkCreateAssessments), bulkCreateAssessments);
router.post("/matrix", protect, authorize("ADMIN", "TEACHER"), validate(schemas.saveAssessmentMatrix), saveAssessmentMatrix);
router.get("/markbook", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.assessmentMarkbookQuery), getAssessmentMarkbook);
router.get("/summary", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.assessmentSummaryQuery), paginate({ defaultLimit: 25, maxLimit: 100 }), getAssessmentSummaries);
router.get("/import/template", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.assessmentMarkbookQuery), downloadMarksTemplate);
router.post("/import", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.assessmentMarkbookQuery), uploadMarks.single("file"), importMarks);
router.post("/",     protect, authorize("ADMIN", "TEACHER"), validate(schemas.createAssessment),      createAssessment);
router.get("/",      protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.assessmentsQuery), paginate({ defaultLimit: 100 }), getAssessments);
router.put("/:id",   protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateAssessment), validateParams(schemas.idParams), updateAssessment);
router.delete("/:id",protect, authorize("ADMIN"),             validateParams(schemas.idParams), deleteAssessment);

export default router;
