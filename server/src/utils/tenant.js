export const isPlatformAdmin = (userOrReq) => {
  const role = userOrReq?.role ?? userOrReq?.user?.role;
  return role === "PLATFORM_ADMIN";
};

export const schoolIdOf = (req) => {
  const schoolId = Number(req.user?.schoolId);
  if (!Number.isSafeInteger(schoolId) || schoolId < 1) {
    const err = new Error("Your account must be assigned to a school.");
    err.status = 403;
    throw err;
  }
  return schoolId;
};

export const assertSameSchool = (recordSchoolId, req, notFoundMessage = "Not found") => {
  if (isPlatformAdmin(req)) return;
  if (Number(recordSchoolId) !== schoolIdOf(req)) {
    const err = new Error(notFoundMessage);
    err.status = 404;
    throw err;
  }
};
