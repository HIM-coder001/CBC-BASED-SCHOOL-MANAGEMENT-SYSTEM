export const buildStudentWhere = ({ schoolId, search, grade, classId }) => ({
  schoolId,
  ...(search && {
    OR: [
      { fullName: { contains: search } },
      { admissionNo: { contains: search } },
    ],
  }),
  ...(classId
    ? { classId: Number(classId) }
    : grade === "unassigned"
      ? { classId: null }
      : grade
        ? { class: { is: { schoolId, grade } } }
        : {}),
});
