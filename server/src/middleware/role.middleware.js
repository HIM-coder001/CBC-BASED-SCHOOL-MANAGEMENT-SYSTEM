export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }
    if (req.user.role === "PLATFORM_ADMIN") {
      return next();
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }
    next();
  };
};

export const authorizePlatform = (req, res, next) => {
  if (req.user?.role !== "PLATFORM_ADMIN") {
    return res.status(403).json({ success: false, message: "Access denied" });
  }
  next();
};
