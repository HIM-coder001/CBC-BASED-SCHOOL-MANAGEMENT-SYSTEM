import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import bcrypt from "bcryptjs";
import { buildUserWhere } from "../utils/directoryQuery.js";

const ASSIGNABLE_ROLES = ["ADMIN", "TEACHER", "STUDENT", "PARENT"];

export const createUser = async (req, res) => {
  try {
    let schoolId = req.user.schoolId;
    const { fullName, email, password, role } = req.body;
    if (role === "PLATFORM_ADMIN" && req.user.role !== "PLATFORM_ADMIN") {
      return error(res, "Cannot assign platform administrator role", 403);
    }
    if (!ASSIGNABLE_ROLES.includes(role) && role !== "PLATFORM_ADMIN") {
      return error(res, "Invalid role", 400);
    }
    if (req.user.role === "PLATFORM_ADMIN" && req.body.schoolId) {
      schoolId = Number(req.body.schoolId);
      const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { id: true } });
      if (!school) return error(res, "School not found", 404);
    }
    if (!Number.isSafeInteger(schoolId) || schoolId < 1) {
      return error(res, "Your account must be assigned to a school.", 403);
    }
    if (typeof password !== "string" || password.trim().length < 10) {
      return error(res, "Password must be at least 10 characters", 400);
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return error(res, "Email already exists", 400);

    const hashedPassword = await bcrypt.hash(password.trim(), 12);
    const user = await prisma.user.create({
      data: { fullName, email, password: hashedPassword, role, schoolId },
      select: { id: true, fullName: true, email: true, role: true, schoolId: true, createdAt: true },
    });
    return success(res, user, "User created successfully");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Email already exists", 400);
    return error(res, err.message);
  }
};

export const getUsers = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const { search, role } = query;
    const { skip, take, page, limit } = req.pagination;
    const schoolId = req.user.schoolId;
    const where = buildUserWhere({ schoolId, search, role });

    const [users, total, roleGroups] = await Promise.all([
      prisma.user.findMany({
        where,
        select: { id: true, fullName: true, email: true, role: true, createdAt: true, updatedAt: true },
        skip,
        take,
        orderBy: [{ role: "asc" }, { fullName: "asc" }],
      }),
      prisma.user.count({ where }),
      prisma.user.groupBy({
        by: ["role"],
        where: { schoolId },
        _count: { _all: true },
      }),
    ]);

    const roleCounts = {};
    for (const entry of roleGroups) {
      roleCounts[entry.role] = typeof entry._count === "number"
        ? entry._count
        : entry._count?._all ?? 0;
    }

    return success(res, { users, total, page, limit, roleCounts }, "Users fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getUserById = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: Number(req.params.id) },
      select: { id: true, fullName: true, email: true, role: true, schoolId: true, createdAt: true, updatedAt: true },
    });
    if (!user || user.schoolId !== req.user.schoolId) return error(res, "User not found", 404);
    return success(res, user, "User fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.user.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "User not found", 404);
    if (existing.role === "PLATFORM_ADMIN" && req.user.role !== "PLATFORM_ADMIN") {
      return error(res, "Cannot modify a platform administrator", 403);
    }

    const { fullName, email, role, password } = req.body;
    if (role === "PLATFORM_ADMIN" && req.user.role !== "PLATFORM_ADMIN") {
      return error(res, "Cannot assign platform administrator role", 403);
    }
    if (role && !ASSIGNABLE_ROLES.includes(role) && role !== "PLATFORM_ADMIN") {
      return error(res, "Invalid role", 400);
    }
    if (Number(id) === Number(req.user.id) && role && role !== existing.role) {
      return error(res, "You cannot change your own role", 400);
    }
    const updateData = {};
    if (fullName) updateData.fullName = fullName;
    if (email)    updateData.email    = email;
    if (role)     updateData.role     = role;
    if (password) {
      if (typeof password !== "string" || password.trim().length < 10) {
        return error(res, "Password must be at least 10 characters", 400);
      }
      updateData.password = await bcrypt.hash(password.trim(), 12);
    }
    if (Object.keys(updateData).length === 0) return error(res, "No fields to update", 400);

    const updated = await prisma.user.update({
      where: { id: Number(id) },
      data: updateData,
      select: { id: true, fullName: true, email: true, role: true, updatedAt: true },
    });
    return success(res, updated, "User updated successfully");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Email already exists", 400);
    if (err.code === "P2025") return error(res, "User not found", 404);
    return error(res, err.message);
  }
};

export const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const existing = await prisma.user.findUnique({ where: { id: Number(id) } });
    if (!existing || existing.schoolId !== req.user.schoolId) return error(res, "User not found", 404);
    if (Number(id) === Number(req.user.id)) return error(res, "You cannot delete your own account", 400);
    if (existing.role === "PLATFORM_ADMIN" && req.user.role !== "PLATFORM_ADMIN") {
      return error(res, "Cannot delete a platform administrator", 403);
    }

    await prisma.user.delete({ where: { id: Number(id) } });
    return success(res, null, "User deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "User not found", 404);
    if (err.code === "P2003") return error(res, "User is linked to other records and cannot be deleted", 400);
    return error(res, err.message);
  }
};
