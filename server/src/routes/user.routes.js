import express from "express";
import { createUser, getUsers, getUserById, updateUser, deleteUser } from "../controllers/user.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { paginate } from "../middleware/paginate.js";

const router = express.Router();

router.post("/",   protect, authorize("ADMIN"), validate(schemas.createUser), createUser);
router.get("/",    protect, authorize("ADMIN"), validateQuery(schemas.userQuery), paginate(), getUsers);
router.get("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), getUserById);
router.put("/:id", protect, authorize("ADMIN"), validate(schemas.updateUser), validateParams(schemas.idParams), updateUser);
router.delete("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteUser);

export default router;
