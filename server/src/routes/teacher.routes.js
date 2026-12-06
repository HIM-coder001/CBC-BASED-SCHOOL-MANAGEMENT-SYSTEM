import express from "express";
import {
  createTeacher, getTeachers, getTeacherById,
  updateTeacher, deleteTeacher,
} from "../controllers/teacher.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { paginate } from "../middleware/paginate.js";

const router = express.Router();

router.post("/",   protect, authorize("ADMIN"), validate(schemas.createTeacher), createTeacher);
router.get("/",    protect, validateQuery(schemas.teacherQuery), paginate(), getTeachers);
router.get("/:id", protect, validateParams(schemas.idParams), getTeacherById);
router.put("/:id", protect, authorize("ADMIN"), validate(schemas.updateTeacher), validateParams(schemas.idParams), updateTeacher);
router.delete("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteTeacher);

export default router;
