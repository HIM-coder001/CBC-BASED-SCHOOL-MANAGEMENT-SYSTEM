import express from "express";
import {
  createLearnerProfile, getLearnerProfiles,
  updateLearnerProfile, deleteLearnerProfile,
} from "../controllers/learnerProfile.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";

const router = express.Router();

router.post("/",  protect, authorize("ADMIN", "TEACHER"), validate(schemas.createLearnerProfile), createLearnerProfile);
router.get("/",   protect, validateQuery(schemas.learnerProfilesQuery), getLearnerProfiles);
router.put("/:id",protect, authorize("ADMIN", "TEACHER"), validate(schemas.updateLearnerProfile), validateParams(schemas.idParams), updateLearnerProfile);
router.delete("/:id", protect, authorize("ADMIN", "TEACHER"), validateParams(schemas.idParams), deleteLearnerProfile);

export default router;
