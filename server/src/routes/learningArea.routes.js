import express from "express";
import {
  getLearningAreas,
  syncCatalog,
  createLearningArea,
  updateLearningArea,
  deleteLearningArea,
  createStrand,
  deleteStrand,
  createSubStrand,
  deleteSubStrand,
} from "../controllers/learningArea.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, getLearningAreas);
router.post("/catalog/sync", protect, authorize("ADMIN"), syncCatalog);

router.post("/", protect, authorize("ADMIN"), validate(schemas.createLearningArea), createLearningArea);
router.put(
  "/:id",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.idParams),
  validate(schemas.updateLearningArea),
  updateLearningArea
);
router.delete("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteLearningArea);

router.post(
  "/:id/strands",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.idParams),
  validate(schemas.createStrand),
  createStrand
);
router.delete(
  "/strands/:strandId",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.strandIdParams),
  deleteStrand
);
router.post(
  "/strands/:strandId/sub-strands",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.strandIdParams),
  validate(schemas.createSubStrand),
  createSubStrand
);
router.delete(
  "/sub-strands/:subStrandId",
  protect,
  authorize("ADMIN"),
  validateParams(schemas.subStrandIdParams),
  deleteSubStrand
);

export default router;
