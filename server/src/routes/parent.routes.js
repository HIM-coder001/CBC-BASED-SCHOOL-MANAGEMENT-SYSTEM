import express from "express";
import {
  createParent, getAllParents, getParentDetails, getParentByUserId,
  getChildrenGrades, getChildrenReportCards, getChildrenAttendance,
  getChildrenAssignments, sendMessageToTeacher, getMessages,
  markMessageAsRead, updateParent, deleteParent, linkParentStudents,
} from "../controllers/parent.controller.js";
import { protect }   from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
import { paginate } from "../middleware/paginate.js";

const router = express.Router();

router.post("/",  protect, authorize("ADMIN"),             validate(schemas.createParent), createParent);
router.get("/",   protect, authorize("ADMIN"),             validateQuery(schemas.parentsQuery), paginate(), getAllParents);
router.get("/me", protect, authorize("PARENT"),             getParentByUserId);

router.put("/:id/students",         protect, authorize("ADMIN"), validate(schemas.linkParentStudents), validateParams(schemas.idParams), linkParentStudents);
router.get("/:id",                  protect, authorize("PARENT", "ADMIN"), validateParams(schemas.idParams), getParentDetails);
router.get("/:parentId/grades",     protect, authorize("PARENT", "ADMIN"), validateParams(schemas.parentIdParams), validateQuery(schemas.parentQuery), getChildrenGrades);
router.get("/:parentId/report-cards",protect, authorize("PARENT", "ADMIN"), validateParams(schemas.parentIdParams), validateQuery(schemas.parentQuery), getChildrenReportCards);
router.get("/:parentId/attendance", protect, authorize("PARENT", "ADMIN"), validateParams(schemas.parentIdParams), validateQuery(schemas.parentQuery), getChildrenAttendance);
router.get("/:parentId/assignments",protect, authorize("PARENT", "ADMIN"), validateParams(schemas.parentIdParams), validateQuery(schemas.parentQuery), getChildrenAssignments);
router.get("/:parentId/messages",   protect, authorize("PARENT", "ADMIN"), validateParams(schemas.parentIdParams), validateQuery(schemas.parentQuery), getMessages);

router.post("/:parentId/messages",  protect, authorize("PARENT"), validate(schemas.sendParentMessage), validateParams(schemas.parentIdParams), sendMessageToTeacher);
router.put("/messages/:id/read",    protect, authorize("PARENT", "ADMIN", "TEACHER"), validateParams(schemas.idParams), markMessageAsRead);
router.put("/:id",                  protect, authorize("PARENT", "ADMIN"), validate(schemas.updateParent), validateParams(schemas.idParams), updateParent);
router.delete("/:id",               protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteParent);

export default router;
