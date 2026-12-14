import express from "express";
import {
  createAssignment, getAssignments, getStudentAssignments,
  submitAssignment, gradeAssignment, updateAssignment,
  deleteAssignment, getAssignmentStats, downloadAssignmentSubmission,
} from "../controllers/assignment.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { upload } from "../middleware/upload.middleware.js";

const router = express.Router();

router.post("/",                              protect, authorize("ADMIN", "TEACHER"), validate(schemas.createAssignment), createAssignment);
router.get("/",                               protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.assignmentsQuery), getAssignments);
router.get("/student/:studentId",             protect, validateParams(schemas.studentIdParams), getStudentAssignments);
router.get("/:assignmentId/submissions/:studentId/file", protect,
  authorize("ADMIN", "TEACHER", "STUDENT", "PARENT"),
  validateParams(schemas.studentAssignmentParams),
  downloadAssignmentSubmission);
router.get("/:assignmentId/stats",            protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.assignmentIdParams), getAssignmentStats);
router.put("/:assignmentId/submit/:studentId",protect, authorize("STUDENT", "PARENT"), upload.single("file"), validate(schemas.submitAssignment), validateParams(schemas.studentAssignmentParams), submitAssignment);
router.put("/:assignmentId/grade/:studentId", protect, authorize("ADMIN", "TEACHER"), validate(schemas.gradeAssignment), validateParams(schemas.studentAssignmentParams), gradeAssignment);
router.put("/:id",                            protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateAssignment), validateParams(schemas.idParams), updateAssignment);
router.delete("/:id",                         protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), deleteAssignment);

export default router;
