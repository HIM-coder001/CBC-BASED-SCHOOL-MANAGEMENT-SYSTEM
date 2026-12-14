export const buildParentWhere = ({ schoolId, search, linked }) => ({
  user: { schoolId },
  ...(search
    ? {
        OR: [
          { fullName: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
        ],
      }
    : {}),
  ...(linked === "linked"
    ? { students: { some: { schoolId } } }
    : linked === "unlinked"
      ? { students: { none: { schoolId } } }
      : {}),
});

export const buildUserWhere = ({ schoolId, search, role }) => ({
  schoolId,
  ...(search
    ? {
        OR: [
          { fullName: { contains: search } },
          { email: { contains: search } },
        ],
      }
    : {}),
  ...(role ? { role } : {}),
});
