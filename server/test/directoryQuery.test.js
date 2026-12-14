import test from "node:test";
import assert from "node:assert/strict";
import { buildParentWhere, buildUserWhere } from "../src/utils/directoryQuery.js";

test("builds a school-scoped parent filter with search", () => {
  assert.deepEqual(buildParentWhere({ schoolId: 3, search: "Grace" }), {
    user: { schoolId: 3 },
    OR: [
      { fullName: { contains: "Grace" } },
      { email: { contains: "Grace" } },
      { phone: { contains: "Grace" } },
    ],
  });
});

test("supports linked and unlinked parent filters scoped to the school", () => {
  assert.deepEqual(buildParentWhere({ schoolId: 3, linked: "linked" }), {
    user: { schoolId: 3 },
    students: { some: { schoolId: 3 } },
  });
  assert.deepEqual(buildParentWhere({ schoolId: 3, linked: "unlinked" }), {
    user: { schoolId: 3 },
    students: { none: { schoolId: 3 } },
  });
});

test("ignores unknown parent link filters", () => {
  assert.deepEqual(buildParentWhere({ schoolId: 3, linked: "other" }), {
    user: { schoolId: 3 },
  });
});

test("builds a school-scoped user filter with search and role", () => {
  assert.deepEqual(buildUserWhere({ schoolId: 2, search: "Ann", role: "TEACHER" }), {
    schoolId: 2,
    OR: [
      { fullName: { contains: "Ann" } },
      { email: { contains: "Ann" } },
    ],
    role: "TEACHER",
  });
  assert.deepEqual(buildUserWhere({ schoolId: 2 }), { schoolId: 2 });
});
