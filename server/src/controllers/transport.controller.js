import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { schoolIdOf } from "../utils/tenant.js";

export const getRoutes = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const routes = await prisma.route.findMany({
      where: { schoolId },
      include: { vehicle: { include: { driver: true } }, students: { include: { student: true } } },
    });
    return success(res, routes, "Routes fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createRoute = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { name, zone, fee, vehicleId } = req.body;
    if (!name) return error(res, "name required", 400);
    if (vehicleId) {
      const vehicle = await prisma.vehicle.findFirst({ where: { id: Number(vehicleId), schoolId } });
      if (!vehicle) return error(res, "Vehicle not found", 404);
    }
    const route = await prisma.route.create({
      data: {
        schoolId,
        name,
        zone,
        fee: Number(fee ?? 0),
        vehicleId: vehicleId ? Number(vehicleId) : null,
      },
    });
    return success(res, route, "Route created");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createDriver = async (req, res) => {
  try {
    const { fullName, phone, licenseNo } = req.body;
    const driver = await prisma.driver.create({
      data: { schoolId: schoolIdOf(req), fullName, phone, licenseNo },
    });
    return success(res, driver, "Driver created");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const createVehicle = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { plateNumber, capacity, driverId } = req.body;
    if (driverId) {
      const driver = await prisma.driver.findFirst({ where: { id: Number(driverId), schoolId } });
      if (!driver) return error(res, "Driver not found", 404);
    }
    const vehicle = await prisma.vehicle.create({
      data: {
        schoolId,
        plateNumber,
        capacity: capacity ? Number(capacity) : null,
        driverId: driverId ? Number(driverId) : null,
      },
    });
    return success(res, vehicle, "Vehicle created");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Plate number exists", 400);
    return error(res, err.message, err.status ?? 500);
  }
};

export const assignStudentRoute = async (req, res) => {
  try {
    const schoolId = schoolIdOf(req);
    const { studentId, routeId, pickupPoint } = req.body;
    const student = await prisma.student.findFirst({ where: { id: Number(studentId), schoolId } });
    if (!student) return error(res, "Student not found", 404);
    const route = await prisma.route.findFirst({ where: { id: Number(routeId), schoolId } });
    if (!route) return error(res, "Route not found", 404);

    const assignment = await prisma.studentRoute.upsert({
      where: { studentId: student.id },
      update: { routeId: route.id, pickupPoint },
      create: { studentId: student.id, routeId: route.id, pickupPoint },
      include: { route: true, student: true },
    });
    return success(res, assignment, "Student assigned to route");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getDrivers = async (req, res) => {
  try {
    const drivers = await prisma.driver.findMany({
      where: { schoolId: schoolIdOf(req) },
      include: { vehicles: true },
    });
    return success(res, drivers, "Drivers fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};

export const getVehicles = async (req, res) => {
  try {
    const vehicles = await prisma.vehicle.findMany({
      where: { schoolId: schoolIdOf(req) },
      include: { driver: true },
    });
    return success(res, vehicles, "Vehicles fetched");
  } catch (err) {
    return error(res, err.message, err.status ?? 500);
  }
};
