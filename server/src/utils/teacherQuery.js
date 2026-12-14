export const buildTeacherWhere = ({ schoolId, search, classId, subject, canViewPii = true }) => {
  const searchFields = canViewPii
    ? [
        { fullName: { contains: search } },
        { tscNo: { contains: search } },
        { subject: { contains: search } },
      ]
    : [
        { fullName: { contains: search } },
        { subject: { contains: search } },
      ];

  return {
    schoolId,
    ...(search ? { OR: searchFields } : {}),
    ...(classId === "unassigned"
      ? { classId: null }
      : classId
        ? { classId: Number(classId) }
        : {}),
    ...(subject ? { subject: String(subject).trim() } : {}),
  };
};
