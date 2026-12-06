import express from "express";
import { exportStudents, exportTeachers, updateNemisUpi } from "../controllers/nemis.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/export/students", protect, authorize("ADMIN"), exportStudents);
router.get("/export/teachers", protect, authorize("ADMIN"), exportTeachers);
router.put("/upi", protect, authorize("ADMIN"), validate(schemas.updateNemisUpi), updateNemisUpi);

export default router;
