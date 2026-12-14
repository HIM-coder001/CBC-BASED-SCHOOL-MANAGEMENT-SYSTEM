import express from "express";
import {
  createAttendance, bulkCreateAttendance, getStudentAttendance, getClassAttendance,
  updateAttendance, deleteAttendance, getAttendanceReport,
} from "../controllers/attendance.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/",                    protect, authorize("ADMIN", "TEACHER"), validate(schemas.createAttendance), createAttendance);
router.post("/bulk",                protect, authorize("ADMIN", "TEACHER"), validate(schemas.bulkAttendance), bulkCreateAttendance);
router.get("/student/:studentId",   protect, validateParams(schemas.studentIdParams), validateQuery(schemas.attendanceQuery), getStudentAttendance);
router.get("/class/:classId",       protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.classIdParams), validateQuery(schemas.attendanceQuery), getClassAttendance);
router.get("/report",               protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.attendanceQuery), getAttendanceReport);
router.put("/:id",                  protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateAttendance), validateParams(schemas.idParams), updateAttendance);
router.delete("/:id",               protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), deleteAttendance);

export default router;
