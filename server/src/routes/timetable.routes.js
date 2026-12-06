import express from "express";
import {
  getSubjects,
  createSubject,
  getTimetable,
  createSlot,
  deleteSlot,
  getTimetableSettings,
  saveTimetableSettings,
  saveRequirements,
  saveTeacherSubjects,
  getTeacherSubjects,
  saveTeacherAvailability,
  saveTeacherRules,
  createRoom,
  getRooms,
  createGenerationJob,
  getGenerationJob,
} from "../controllers/timetable.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import {
  getTimetableVersions,
  getTimetableVersion,
  publishTimetableVersion,
  archiveTimetableVersion,
  unpublishTimetableVersion,
  updateTimetableEntry,
  compareTimetableVersions,
  exportTimetableVersion,
  getTimetableTemplates,
  createTimetableTemplate,
  applyTimetableTemplate,
  deleteTimetableTemplate,
  createSubstitution,
  getSubstitutions,
  cancelSubstitution,
} from "../controllers/timetableWorkflow.controller.js";

const router = express.Router();

router.get("/subjects", protect, getSubjects);
router.post("/subjects", protect, authorize("ADMIN"), createSubject);
router.get("/settings", protect, authorize("ADMIN"), getTimetableSettings);
router.put("/settings", protect, authorize("ADMIN"), saveTimetableSettings);
router.put("/settings/:settingsId/requirements", protect, authorize("ADMIN"), saveRequirements);
router.put("/settings/:settingsId/availability", protect, authorize("ADMIN"), saveTeacherAvailability);
router.put("/settings/:settingsId/teacher-rules", protect, authorize("ADMIN"), saveTeacherRules);
router.put("/teachers/:teacherId/subjects", protect, authorize("ADMIN"), saveTeacherSubjects);
router.get("/teachers/:teacherId/subjects", protect, authorize("ADMIN"), getTeacherSubjects);
router.get("/rooms", protect, authorize("ADMIN"), getRooms);
router.post("/rooms", protect, authorize("ADMIN"), createRoom);
router.post("/generate", protect, authorize("ADMIN"), createGenerationJob);
router.get("/jobs/:jobId", protect, authorize("ADMIN"), getGenerationJob);
router.get("/versions/compare", protect, authorize("ADMIN"), compareTimetableVersions);
router.get("/versions", protect, authorize("ADMIN", "TEACHER", "STUDENT"), getTimetableVersions);
router.get("/versions/:versionId/export.csv", protect, authorize("ADMIN", "TEACHER", "STUDENT"), exportTimetableVersion);
router.get("/versions/:versionId", protect, authorize("ADMIN", "TEACHER", "STUDENT"), getTimetableVersion);
router.put("/versions/:versionId/publish", protect, authorize("ADMIN"), publishTimetableVersion);
router.put("/versions/:versionId/unpublish", protect, authorize("ADMIN"), unpublishTimetableVersion);
router.put("/versions/:versionId/archive", protect, authorize("ADMIN"), archiveTimetableVersion);
router.put("/versions/:versionId/entries/:entryId", protect, authorize("ADMIN"), updateTimetableEntry);
router.get("/templates", protect, authorize("ADMIN"), getTimetableTemplates);
router.post("/templates", protect, authorize("ADMIN"), createTimetableTemplate);
router.post("/templates/:templateId/apply", protect, authorize("ADMIN"), applyTimetableTemplate);
router.delete("/templates/:templateId", protect, authorize("ADMIN"), deleteTimetableTemplate);
router.get("/substitutions", protect, authorize("ADMIN", "TEACHER", "STUDENT"), getSubstitutions);
router.post("/substitutions", protect, authorize("ADMIN"), createSubstitution);
router.put("/substitutions/:substitutionId/cancel", protect, authorize("ADMIN"), cancelSubstitution);
router.get("/", protect, authorize("ADMIN", "TEACHER", "STUDENT"), getTimetable);
router.post("/", protect, authorize("ADMIN"), createSlot);
router.delete("/:id", protect, authorize("ADMIN"), deleteSlot);

export default router;
