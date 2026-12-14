import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { isPlatformAdmin, schoolIdOf } from "../utils/tenant.js";
import { buildTrialSubscription } from "../utils/subscription.js";

export const getSchools = async (req, res) => {
  try {
    if (isPlatformAdmin(req)) {
      const schools = await prisma.school.findMany({ where: { isActive: true } });
      return success(res, schools, "Schools fetched");
    }
    const school = await prisma.school.findUnique({ where: { id: schoolIdOf(req) } });
    return success(res, school ? [school] : [], "Schools fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createSchool = async (req, res) => {
  try {
    if (!isPlatformAdmin(req)) {
      return error(res, "Only the platform administrator can create schools", 403);
    }
    const { name, subdomain, county, phone, email } = req.body;
    if (!name) return error(res, "name required", 400);
    const school = await prisma.$transaction(async (tx) => {
      const created = await tx.school.create({
        data: { name, subdomain, county, phone, email },
      });
      await tx.schoolSettings.create({
        data: { schoolId: created.id, schoolName: name, county },
      });
      await tx.schoolSubscription.create({
        data: { schoolId: created.id, ...buildTrialSubscription() },
      });
      return created;
    });
    return success(res, school, "School created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Subdomain already exists", 400);
    return error(res, err.message);
  }
};

export const getNotificationLogs = async (req, res) => {
  try {
    const where = isPlatformAdmin(req) ? {} : { schoolId: schoolIdOf(req) };
    const logs = await prisma.notificationLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return success(res, logs, "Notification logs fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};
