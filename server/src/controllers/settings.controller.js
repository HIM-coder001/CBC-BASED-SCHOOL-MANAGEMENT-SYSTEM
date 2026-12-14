import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { schoolIdOf } from "../utils/tenant.js";

// Get school settings (creates default if none exist)
export const getSettings = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    let settings = await prisma.schoolSettings.findFirst({ where: { schoolId } });
    if (!settings) {
      const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { name: true } });
      settings = await prisma.schoolSettings.create({
        data: { schoolId, schoolName: school?.name ?? "SchoolHub CBC Academy" },
      });
    }
    return success(res, settings, "Settings fetched");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};

// Update school settings (upsert)
export const updateSettings = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const {
      schoolName, address, phone, email, motto, county, logoUrl,
      smsEnabled, smsAbsenceAlerts, smsFeeReminders, smsReportCardAlerts, emailEnabled,
    } = req.body;
    if (!schoolName) return error(res, "School name is required", 400);

    let settings = await prisma.schoolSettings.findFirst({ where: { schoolId } });
    const data = {
      schoolName, address, phone, email, motto, county, logoUrl,
      ...(smsEnabled !== undefined && { smsEnabled }),
      ...(smsAbsenceAlerts !== undefined && { smsAbsenceAlerts }),
      ...(smsFeeReminders !== undefined && { smsFeeReminders }),
      ...(smsReportCardAlerts !== undefined && { smsReportCardAlerts }),
      ...(emailEnabled !== undefined && { emailEnabled }),
    };
    if (settings) {
      settings = await prisma.schoolSettings.update({ where: { id: settings.id }, data });
    } else {
      settings = await prisma.schoolSettings.create({ data: { schoolId, ...data } });
    }
    return success(res, settings, "Settings updated");
  } catch (err) {
    return error(res, err.message, err.status || 500);
  }
};
