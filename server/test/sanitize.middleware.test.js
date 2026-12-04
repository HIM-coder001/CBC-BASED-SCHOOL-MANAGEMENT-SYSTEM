import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeBody } from "../src/middleware/sanitize.middleware.js";

test("sanitizeBody strips HTML and trims nested values", () => {
  const req = {
    body: {
      title: "  <b>Hello</b>  ",
      nested: [" <b>Safe</b> ", 42],
    },
  };

  sanitizeBody(req, {}, () => {});

  assert.equal(req.body.title, "Hello");
  assert.deepEqual(req.body.nested, ["Safe", 42]);
});
