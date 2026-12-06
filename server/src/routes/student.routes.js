import express from "express";
import {
  createStudent, getStudents, getStudentById,
  updateStudent, deleteStudent, deleteStudents, getMyStudentRecord,
} from "../controllers/student.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { paginate } from "../middleware/paginate.js";

const router = express.Router();

router.get("/me", protect, authorize("STUDENT"), getMyStudentRecord);

router.post("/",   protect, authorize("ADMIN"),                        validate(schemas.createStudent), createStudent);
router.get("/",    protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.studentsQuery), paginate(), getStudents);
router.get("/:id", protect, authorize("ADMIN", "TEACHER", "PARENT"), validateParams(schemas.idParams), getStudentById);
router.put("/:id", protect, authorize("ADMIN"), validate(schemas.updateStudent), validateParams(schemas.idParams), updateStudent);
router.delete("/bulk-delete", protect, authorize("ADMIN"), validate(schemas.bulkDeleteStudents), deleteStudents);
router.delete("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteStudent);

export default router;
