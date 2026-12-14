import express from "express";
import { getSchools, createSchool, getNotificationLogs } from "../controllers/school.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize, authorizePlatform } from "../middleware/role.middleware.js";
import { validate, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, authorize("ADMIN"), getSchools);
router.post("/", protect, authorizePlatform, validate(schemas.createSchool), createSchool);
router.get("/notifications", protect, authorize("ADMIN"), getNotificationLogs);

export default router;
