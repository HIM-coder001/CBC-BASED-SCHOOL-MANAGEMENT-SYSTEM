import express from "express";
import {
  getDisciplineRecords, createDisciplineRecord, getEvents, createEvent, deleteDisciplineRecord,
} from "../controllers/discipline.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/records", protect, authorize("ADMIN", "TEACHER"), validateQuery(schemas.disciplineQuery), getDisciplineRecords);
router.post("/records", protect, authorize("ADMIN", "TEACHER"), validate(schemas.createDisciplineRecord), createDisciplineRecord);
router.delete("/records/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteDisciplineRecord);
router.get("/events", protect, getEvents);
router.post("/events", protect, authorize("ADMIN"), validate(schemas.createSchoolEvent), createEvent);

export default router;
