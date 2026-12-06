import express from "express";
import {
  getRoutes, createRoute, createDriver, createVehicle, assignStudentRoute, getDrivers, getVehicles,
} from "../controllers/transport.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/routes", protect, authorize("ADMIN", "TEACHER"), getRoutes);
router.post("/routes", protect, authorize("ADMIN"), validate(schemas.createTransportRoute), createRoute);
router.get("/drivers", protect, authorize("ADMIN"), getDrivers);
router.post("/drivers", protect, authorize("ADMIN"), validate(schemas.createDriver), createDriver);
router.get("/vehicles", protect, authorize("ADMIN"), getVehicles);
router.post("/vehicles", protect, authorize("ADMIN"), validate(schemas.createVehicle), createVehicle);
router.post("/assign", protect, authorize("ADMIN"), validate(schemas.assignStudentRoute), assignStudentRoute);

export default router;
