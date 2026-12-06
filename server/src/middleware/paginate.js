import { sendValidationError } from "./validate.js";

/**
 * Pagination middleware.
 *
 * Parses ?page=1&limit=50 from query params, validates them,
 * and attaches { skip, take, page, limit } to req.pagination.
 *
 * Usage in a route:
 *   router.get("/", protect, paginate(), getStudents)
 *
 * Usage in a controller:
 *   const { skip, take, page, limit } = req.pagination
 *
 * Optional: override the default limit per route:
 *   paginate({ defaultLimit: 100, maxLimit: 500 })
 */
export const paginate = ({ defaultLimit = 50, maxLimit = 200 } = {}) => {
  return (req, _res, next) => {
    const parsePositiveInteger = (value, field, fallback) => {
      if (value === undefined) return fallback;
      if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
        return { field: `query.${field}`, message: "Must be a positive whole number" };
      }
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed)) {
        return { field: `query.${field}`, message: "Must be a safe whole number" };
      }
      return parsed;
    };

    const parsedPage = parsePositiveInteger(req.query.page, "page", 1);
    const parsedLimit = parsePositiveInteger(req.query.limit, "limit", defaultLimit);
    const errors = [parsedPage, parsedLimit].filter((value) => typeof value === "object");
    if (errors.length) {
      sendValidationError(_res, errors);
      return;
    }

    const page = parsedPage;
    const limit = Math.min(maxLimit, parsedLimit);
    if (page > Math.floor(Number.MAX_SAFE_INTEGER / limit)) {
      sendValidationError(_res, [{ field: "query.page", message: "Page is too large" }]);
      return;
    }
    const skip  = (page - 1) * limit;

    req.pagination = { page, limit, skip, take: limit };
    next();
  };
};

/**
 * Helper to build a standard paginated response body.
 *
 * Usage:
 *   return success(res, paginatedResponse(data, total, req.pagination), "msg")
 */
export const paginatedResponse = (data, total, { page, limit }) => ({
  data,
  pagination: {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasNext: page * limit < total,
    hasPrev: page > 1,
  },
});
