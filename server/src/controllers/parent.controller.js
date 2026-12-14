import prisma from "../../prisma/client.js";
import { success, error } from "../utils/response.js";
import { SAFE_USER_SELECT } from "../utils/session.js";
import { buildParentWhere } from "../utils/directoryQuery.js";

const findAuthorizedParent = async (parentId, req) => {
  const parent = await prisma.parent.findUnique({
    where: { id: Number(parentId) },
    include: { user: { select: SAFE_USER_SELECT }, students: { where: { schoolId: req.user.schoolId } } },
  });

  if (!parent || parent.user?.schoolId !== req.user.schoolId) return null;
  if (req.user.role === "ADMIN") return parent;
  if (req.user.role === "PARENT" && parent.userId === Number(req.user.id)) return parent;
  return null;
};

// GET ALL PARENTS (paginated admin directory and dropdown source)
export const getAllParents = async (req, res) => {
  try {
    const query = req.validated?.query ?? req.query;
    const { search, linked } = query;
    const { skip, take, page, limit } = req.pagination;
    const schoolId = req.user.schoolId;
    const where = buildParentWhere({ schoolId, search, linked });

    const [parents, total] = await Promise.all([
      prisma.parent.findMany({
        where,
        include: {
          user: { select: SAFE_USER_SELECT },
          students: {
            where: { schoolId },
            include: { class: true },
          },
        },
        orderBy: { fullName: "asc" },
        skip,
        take,
      }),
      prisma.parent.count({ where }),
    ]);
    return success(res, { parents, total, page, limit }, "Parents fetched successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// CREATE PARENT
export const createParent = async (req, res) => {
  try {
    const { fullName, email, phone, occupation, userId } = req.body;
    if (!userId) return error(res, "userId is required", 400);

    const user = await prisma.user.findUnique({ where: { id: Number(userId) } });
    if (
      !user ||
      user.role !== "PARENT" ||
      user.schoolId !== req.user.schoolId
    ) {
      return error(res, "A valid parent user in this school is required", 400);
    }

    const existing = await prisma.parent.findUnique({ where: { userId: Number(userId) } });
    if (existing) return error(res, "This user already has a parent record", 400);

    const parent = await prisma.parent.create({
      data: {
        fullName,
        email,
        phone,
        occupation,
        userId: Number(userId),
      },
      include: {
        students: {
          where: { schoolId: req.user.schoolId },
          include: {
            class: true,
          },
        },
        user: { select: SAFE_USER_SELECT },
      },
    });

    return success(res, parent, "Parent created successfully");
  } catch (err) {
    if (err.code === "P2002") {
      return error(res, "Email or phone already exists", 400);
    }
    return error(res, err.message);
  }
};

// GET PARENT DETAILS
export const getParentDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const authorizedParent = await findAuthorizedParent(id, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const parent = await prisma.parent.findUnique({
      where: { id: Number(id) },
      include: {
        students: { where: { schoolId: req.user.schoolId }, include: { class: true, user: { select: SAFE_USER_SELECT } } },
        user: { select: SAFE_USER_SELECT },
      },
    });

    if (!parent || parent.user?.schoolId !== req.user.schoolId) {
      return error(res, "Parent not found", 404);
    }

    return success(res, parent, "Parent details retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET CHILDREN GRADES
export const getChildrenGrades = async (req, res) => {
  try {
    const { parentId } = req.params;
    const authorizedParent = await findAuthorizedParent(parentId, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const parent = await prisma.parent.findUnique({
      where: { id: Number(parentId) },
      include: {
        students: {
          where: { schoolId: req.user.schoolId },
          include: {
            reportCards: {
              orderBy: { createdAt: "desc" },
              take: 5,
            },
            assessments: {
              orderBy: { createdAt: "desc" },
              take: 10,
              include: { learningArea: true },
            },
          },
        },
      },
    });

    if (!parent) {
      return error(res, "Parent not found", 404);
    }

    return success(res, parent.students, "Children grades retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

export const getChildrenReportCards = async (req, res) => {
  try {
    const { parentId } = req.params;
    const authorizedParent = await findAuthorizedParent(parentId, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const parent = await prisma.parent.findUnique({
      where: { id: Number(parentId) },
      include: {
        students: {
          where: { schoolId: req.user.schoolId },
          include: {
            reportCards: { orderBy: [{ year: "desc" }, { term: "desc" }] },
          },
        },
      },
    });
    if (!parent) return error(res, "Parent not found", 404);
    return success(res, parent.students, "Report cards fetched");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET CHILDREN ATTENDANCE
export const getChildrenAttendance = async (req, res) => {
  try {
    const { parentId } = req.params;
    const { term, year } = req.query;
    const authorizedParent = await findAuthorizedParent(parentId, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const parent = await prisma.parent.findUnique({
      where: { id: Number(parentId) },
      include: {
        students: { where: { schoolId: req.user.schoolId } },
      },
    });

    if (!parent) {
      return error(res, "Parent not found", 404);
    }

    const studentIds = parent.students.map((s) => s.id);

    let whereClause = { studentId: { in: studentIds } };

    if (term) whereClause.term = term;
    if (year) whereClause.year = Number(year);

    const attendance = await prisma.attendance.findMany({
      where: whereClause,
      include: {
        student: {
          include: {
            class: true,
          },
        },
      },
      orderBy: { date: "desc" },
    });

    const summary = {};
    parent.students.forEach((student) => {
      const studentAttendance = attendance.filter(
        (a) => a.studentId === student.id
      );
      summary[student.id] = {
        studentId: student.id,
        studentName: student.fullName,
        admissionNo: student.admissionNo,
        total: studentAttendance.length,
        present: studentAttendance.filter((a) => a.status === "PRESENT").length,
        absent: studentAttendance.filter((a) => a.status === "ABSENT").length,
        late: studentAttendance.filter((a) => a.status === "LATE").length,
        excused: studentAttendance.filter((a) => a.status === "EXCUSED").length,
        percentage:
          studentAttendance.length > 0
            ? (
                (studentAttendance.filter((a) => a.status === "PRESENT").length /
                  studentAttendance.length) *
                100
              ).toFixed(2)
            : 0,
      };
    });

    return success(res, summary, "Children attendance retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET CHILDREN ASSIGNMENTS
export const getChildrenAssignments = async (req, res) => {
  try {
    const { parentId } = req.params;
    const { status } = req.query;
    const authorizedParent = await findAuthorizedParent(parentId, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const parent = await prisma.parent.findUnique({
      where: { id: Number(parentId) },
      include: {
        students: { where: { schoolId: req.user.schoolId } },
      },
    });

    if (!parent) {
      return error(res, "Parent not found", 404);
    }

    const studentIds = parent.students.map((s) => s.id);

    let whereClause = { studentId: { in: studentIds } };

    if (status === "submitted") whereClause.submitted = true;
    if (status === "pending") whereClause.submitted = false;

    const assignments = await prisma.studentAssignment.findMany({
      where: whereClause,
      include: {
        student: {
          include: {
            class: true,
          },
        },
        assignment: {
          include: {
            teacher: {
              include: {
                user: { select: SAFE_USER_SELECT },
              },
            },
            class: true,
          },
        },
      },
      orderBy: { assignment: { dueDate: "asc" } },
    });

    return success(res, assignments, "Children assignments retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// SEND MESSAGE TO TEACHER
export const sendMessageToTeacher = async (req, res) => {
  try {
    const { parentId } = req.params;
    const { teacherId, subject, content } = req.body;

    if (!teacherId || !subject || !content) {
      return error(res, "teacherId, subject, and content are required", 400);
    }

    const parent = await findAuthorizedParent(parentId, req);
    if (!parent) return error(res, "Parent not found", 404);

    // teacherId is Teacher.id — we need the teacher's User.id for the message
    const teacher = await prisma.teacher.findUnique({
      where: { id: Number(teacherId) },
    });
    if (!teacher || teacher.schoolId !== req.user.schoolId) {
      return error(res, "Teacher not found", 404);
    }

    const message = await prisma.message.create({
      data: {
        subject,
        content,
        senderId: parent.userId,
        recipientId: teacher.userId,   // ← User.id, not Teacher.id
        messageType: "INQUIRY",
      },
      include: { sender: { select: SAFE_USER_SELECT }, recipient: { select: SAFE_USER_SELECT } },
    });

    return success(res, message, "Message sent successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET MESSAGES
export const getMessages = async (req, res) => {
  try {
    const { parentId } = req.params;
    const parent = await findAuthorizedParent(parentId, req);
    if (!parent) {
      return error(res, "Parent not found", 404);
    }

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          { senderId: parent.userId },
          { recipientId: parent.userId },
        ],
      },
      include: {
        sender: { select: SAFE_USER_SELECT },
        recipient: { select: SAFE_USER_SELECT },
      },
      orderBy: { createdAt: "desc" },
    });

    return success(res, messages, "Messages retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// MARK MESSAGE AS READ
export const markMessageAsRead = async (req, res) => {
  try {
    const { id } = req.params;

    const message = await prisma.message.findUnique({
      where: { id: Number(id) },
      include: { sender: { select: SAFE_USER_SELECT }, recipient: { select: SAFE_USER_SELECT } },
    });
    if (
      !message ||
      (req.user.role !== "ADMIN" &&
        message.senderId !== Number(req.user.id) &&
        message.recipientId !== Number(req.user.id))
    ) {
      return error(res, "Message not found", 404);
    }
    if (req.user.role === "ADMIN") {
      if (
        message.sender?.schoolId !== req.user.schoolId ||
        message.recipient?.schoolId !== req.user.schoolId
      ) {
        return error(res, "Message not found", 404);
      }
    }

    const updated = await prisma.message.update({
      where: { id: message.id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
      include: {
        sender: { select: SAFE_USER_SELECT },
        recipient: { select: SAFE_USER_SELECT },
      },
    });

    return success(res, updated, "Message marked as read");
  } catch (err) {
    return error(res, err.message);
  }
};

// UPDATE PARENT
export const updateParent = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, email, phone, occupation } = req.body;
    const authorizedParent = await findAuthorizedParent(id, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const userChanges = {};
    if (fullName && fullName !== authorizedParent.user?.fullName) userChanges.fullName = fullName;
    if (email && email !== authorizedParent.user?.email) userChanges.email = email;

    const operations = [];
    if (Object.keys(userChanges).length > 0) {
      operations.push(prisma.user.update({
        where: { id: authorizedParent.userId },
        data: userChanges,
      }));
    }
    operations.push(prisma.parent.update({
      where: { id: Number(id) },
      data: {
        ...(fullName && { fullName }),
        ...(email && { email }),
        ...(phone && { phone }),
        ...(occupation !== undefined ? { occupation: occupation || null } : {}),
      },
      include: {
        students: { where: { schoolId: req.user.schoolId } },
        user: { select: SAFE_USER_SELECT },
      },
    }));

    const results = await prisma.$transaction(operations);
    const updated = results[results.length - 1];

    return success(res, updated, "Parent updated successfully");
  } catch (err) {
    if (err.code === "P2002") return error(res, "Email already exists", 400);
    if (err.code === "P2025") return error(res, "Parent not found", 404);
    return error(res, err.message);
  }
};

// LINK / UNLINK STUDENTS FOR A PARENT
export const linkParentStudents = async (req, res) => {
  try {
    const parentId = Number(req.params.id);
    const authorizedParent = await findAuthorizedParent(parentId, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    const schoolId = req.user.schoolId;
    const studentIds = [...new Set((req.body.studentIds ?? []).map(Number))];

    if (studentIds.length > 0) {
      const students = await prisma.student.findMany({
        where: { id: { in: studentIds }, schoolId },
        select: { id: true, parentId: true },
      });
      if (students.length !== studentIds.length) {
        return error(res, "One or more selected students were not found in this school", 400);
      }
      const conflict = students.find(student => student.parentId && student.parentId !== parentId);
      if (conflict) {
        return error(res, "One or more selected students are already linked to another parent", 409);
      }
    }

    const operations = [
      prisma.student.updateMany({
        where: { schoolId, parentId },
        data: { parentId: null },
      }),
    ];
    if (studentIds.length > 0) {
      operations.push(prisma.student.updateMany({
        where: { schoolId, id: { in: studentIds } },
        data: { parentId },
      }));
    }

    await prisma.$transaction(operations);
    return success(res, null, "Student links updated successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// GET PARENT BY USER ID (for logged-in parent)
export const getParentByUserId = async (req, res) => {
  try {
    const userId = req.user.id;
    const parent = await prisma.parent.findUnique({
      where: { userId: Number(userId) },
      include: {
        students: { where: { schoolId: req.user.schoolId }, include: { class: true, user: { select: SAFE_USER_SELECT } } },
        user: { select: SAFE_USER_SELECT },
      },
    });
    if (!parent || parent.user?.schoolId !== req.user.schoolId) {
      return error(res, "Parent record not found", 404);
    }
    return success(res, parent, "Parent details retrieved successfully");
  } catch (err) {
    return error(res, err.message);
  }
};

// DELETE PARENT
export const deleteParent = async (req, res) => {
  try {
    const { id } = req.params;
    const authorizedParent = await findAuthorizedParent(id, req);
    if (!authorizedParent) return error(res, "Parent not found", 404);

    await prisma.$transaction([
      prisma.student.updateMany({ where: { parentId: Number(id), schoolId: req.user.schoolId }, data: { parentId: null } }),
      prisma.parent.delete({ where: { id: Number(id) } }),
    ]);

    return success(res, null, "Parent deleted successfully");
  } catch (err) {
    if (err.code === "P2025") return error(res, "Parent not found", 404);
    if (err.code === "P2003") return error(res, "Parent is linked to other records and cannot be deleted", 400);
    return error(res, err.message);
  }
};
