import { describe, expect, it } from "vitest";
import { evaluateAdminAccess } from "./admin";

describe("evaluateAdminAccess", () => {
  it("grants global operator access", () => {
    expect(evaluateAdminAccess("operator", [])).toEqual({
      isAdmin: true,
      isGlobalOperator: true,
      adminSchoolIds: [],
    });
  });

  it("grants school-scoped admin access when viewer has school_admin membership", () => {
    expect(
      evaluateAdminAccess("viewer", [
        { school_id: "school-1", role: "school_admin" },
        { school_id: "school-2", role: "viewer" },
      ]),
    ).toEqual({
      isAdmin: true,
      isGlobalOperator: false,
      adminSchoolIds: ["school-1"],
    });
  });

  it("denies admin access to plain viewers", () => {
    expect(evaluateAdminAccess("viewer", [{ school_id: "school-1", role: "viewer" }])).toEqual({
      isAdmin: false,
      isGlobalOperator: false,
      adminSchoolIds: [],
    });
  });
});
