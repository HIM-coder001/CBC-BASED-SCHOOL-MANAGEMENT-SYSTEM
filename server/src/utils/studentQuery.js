export const buildStudentWhere = ({ schoolId, search, grade }) => ({
  schoolId,
  ...(search && {
    OR: [
      { fullName: { contains: search } },
      { admissionNo: { contains: search } },
    ],
  }),
  ...(grade === "unassigned"
    ? { classId: null }
    : grade
      ? { class: { is: { schoolId, grade } } }
      : {}),
});
