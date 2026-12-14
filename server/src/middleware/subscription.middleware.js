import { FEATURE_LABELS, featureForPath } from "../config/plans.js";
import { getSchoolSubscriptionSummary, isFeatureEnabled } from "../utils/subscription.js";

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const normalizePath = (originalUrl = "") => {
  const withoutQuery = originalUrl.split("?")[0];
  return withoutQuery.replace(/^\/api(?:\/v1)?(?=\/|$)/, "") || "/";
};

export const checkSubscriptionAccess = async (user, req) => {
  if (!user || user.role === "PLATFORM_ADMIN") return null;

  const path = normalizePath(req.originalUrl);
  if (path === "/billing" || path.startsWith("/billing/")) return null;
  if (path === "/auth/logout" || path === "/auth/me" || path === "/auth/refresh") return null;

  const summary = await getSchoolSubscriptionSummary(user.schoolId);

  if (summary.status === "LOCKED") {
    return {
      status: 402,
      code: "SUBSCRIPTION_LOCKED",
      message: "Your school's subscription has expired and access is locked. Renew your subscription to restore access.",
    };
  }

  if (summary.status === "GRACE" && !READ_ONLY_METHODS.has(req.method)) {
    return {
      status: 402,
      code: "SUBSCRIPTION_READ_ONLY",
      message: "Your school's subscription has ended and is in read-only mode. Renew your subscription to make changes.",
    };
  }

  const feature = featureForPath(path);
  if (feature && !isFeatureEnabled(summary, feature)) {
    return {
      status: 403,
      code: "FEATURE_NOT_IN_PLAN",
      feature,
      message: `${FEATURE_LABELS[feature] ?? "This feature"} is not included in your ${summary.plan.name} plan. Upgrade your school's plan to unlock it.`,
    };
  }

  return null;
};
