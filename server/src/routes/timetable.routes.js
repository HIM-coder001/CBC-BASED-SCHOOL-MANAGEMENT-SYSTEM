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
import { validate, validateParams, validateQuery, schemas } from "../middleware/validate.js";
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
router.post("/subjects", protect, authorize("ADMIN"), validate(schemas.createTimetableSubject), createSubject);
router.get("/settings", protect, authorize("ADMIN"), validateQuery(schemas.timetableSettingsQuery), getTimetableSettings);
router.put("/settings", protect, authorize("ADMIN"), validate(schemas.saveTimetableSettings), saveTimetableSettings);
router.put("/settings/:settingsId/requirements", protect, authorize("ADMIN"), validate(schemas.saveTimetableRequirements), validateParams(schemas.settingsIdParams), saveRequirements);
router.put("/settings/:settingsId/availability", protect, authorize("ADMIN"), validate(schemas.saveTeacherAvailability), validateParams(schemas.settingsIdParams), saveTeacherAvailability);
router.put("/settings/:settingsId/teacher-rules", protect, authorize("ADMIN"), validate(schemas.saveTeacherRules), validateParams(schemas.settingsIdParams), saveTeacherRules);
router.put("/teachers/:teacherId/subjects", protect, authorize("ADMIN"), validate(schemas.saveTeacherSubjects), validateParams(schemas.teacherIdParams), saveTeacherSubjects);
router.get("/teachers/:teacherId/subjects", protect, authorize("ADMIN"), validateParams(schemas.teacherIdParams), getTeacherSubjects);
router.get("/rooms", protect, authorize("ADMIN"), getRooms);
router.post("/rooms", protect, authorize("ADMIN"), validate(schemas.createRoom), createRoom);
router.post("/generate", protect, authorize("ADMIN"), validate(schemas.createGenerationJob), createGenerationJob);
router.get("/jobs/:jobId", protect, authorize("ADMIN"), validateParams(schemas.jobIdParams), getGenerationJob);
router.get("/versions/compare", protect, authorize("ADMIN"), validateQuery(schemas.compareTimetableVersions), compareTimetableVersions);
router.get("/versions", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.timetableVersionsQuery), getTimetableVersions);
router.get("/versions/:versionId/export.csv", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateParams(schemas.versionIdParams), validateQuery(schemas.timetableExportQuery), exportTimetableVersion);
router.get("/versions/:versionId", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateParams(schemas.versionIdParams), validateQuery(schemas.timetableVersionQuery), getTimetableVersion);
router.put("/versions/:versionId/publish", protect, authorize("ADMIN"), validateParams(schemas.versionIdParams), publishTimetableVersion);
router.put("/versions/:versionId/unpublish", protect, authorize("ADMIN"), validateParams(schemas.versionIdParams), unpublishTimetableVersion);
router.put("/versions/:versionId/archive", protect, authorize("ADMIN"), validateParams(schemas.versionIdParams), archiveTimetableVersion);
router.put("/versions/:versionId/entries/:entryId", protect, authorize("ADMIN"), validate(schemas.updateTimetableEntry), validateParams(schemas.entryIdParams), updateTimetableEntry);
router.get("/templates", protect, authorize("ADMIN"), getTimetableTemplates);
router.post("/templates", protect, authorize("ADMIN"), validate(schemas.createTimetableTemplate), createTimetableTemplate);
router.post("/templates/:templateId/apply", protect, authorize("ADMIN"), validate(schemas.applyTimetableTemplate), validateParams(schemas.templateIdParams), applyTimetableTemplate);
router.delete("/templates/:templateId", protect, authorize("ADMIN"), validateParams(schemas.templateIdParams), deleteTimetableTemplate);
router.get("/substitutions", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.substitutionsQuery), getSubstitutions);
router.post("/substitutions", protect, authorize("ADMIN"), validate(schemas.createSubstitution), createSubstitution);
router.put("/substitutions/:substitutionId/cancel", protect, authorize("ADMIN"), validateParams(schemas.substitutionIdParams), cancelSubstitution);
router.get("/", protect, authorize("ADMIN", "TEACHER", "STUDENT"), validateQuery(schemas.timetableQuery), getTimetable);
router.post("/", protect, authorize("ADMIN"), validate(schemas.createTimetableSlot), createSlot);
router.delete("/:id", protect, authorize("ADMIN"), validateParams(schemas.idParams), deleteSlot);

export default router;
