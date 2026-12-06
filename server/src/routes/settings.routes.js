import express from "express";
import { getSettings, updateSettings } from "../controllers/settings.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, schemas } from "../middleware/validate.js";

const router = express.Router();

router.get("/",  protect, getSettings);
router.put("/",  protect, authorize("ADMIN"), validate(schemas.updateSettings), updateSettings);

export default router;
