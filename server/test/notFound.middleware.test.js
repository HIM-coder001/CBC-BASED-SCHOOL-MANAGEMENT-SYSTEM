import test from "node:test";
import assert from "node:assert/strict";
import notFoundHandler from "../src/middleware/notFound.middleware.js";

test("notFoundHandler forwards a descriptive 404 error", () => {
  let forwardedError;

  notFoundHandler(
    { method: "GET", originalUrl: "/api/v1/unknown" },
    {},
    (error) => { forwardedError = error; }
  );

  assert.equal(forwardedError.status, 404);
  assert.equal(forwardedError.message, "Route GET /api/v1/unknown not found");
});
