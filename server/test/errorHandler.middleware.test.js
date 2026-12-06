import test from "node:test";
import assert from "node:assert/strict";
import errorHandler from "../src/middleware/errorHandler.middleware.js";

test("returns a client error for rejected or oversized file uploads", () => {
  for (const err of [
    Object.assign(new Error("File type not allowed."), { status: 400 }),
    Object.assign(new Error("File too large"), { name: "MulterError", code: "LIMIT_FILE_SIZE" }),
  ]) {
    let status;
    let body;
    const res = {
      status(value) {
        status = value;
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    };

    errorHandler(err, { url: "/api/import/students" }, res, () => {});

    assert.equal(status, 400);
    assert.equal(body.success, false);
    assert.match(body.message, /file/i);
  }
});
