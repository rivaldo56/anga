import { describe, expect, it } from "vitest";
import { canCreateSchool, canUpdateSchool, canViewSchool } from "./schools";

describe("school authorization", () => {
  it("limits school creation to operators", () => {
    expect(canCreateSchool("operator")).toBe(true);
    expect(canCreateSchool("school_admin")).toBe(false);
  });

  it("allows only members to view a school", () => {
    expect(canViewSchool("viewer")).toBe(true);
    expect(canViewSchool(null)).toBe(false);
  });

  it("prevents viewers from updating a school", () => {
    expect(canUpdateSchool("school_admin")).toBe(true);
    expect(canUpdateSchool("viewer")).toBe(false);
  });
});
