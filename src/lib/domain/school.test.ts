import { describe, expect, it } from "vitest";
import { parseSchoolForm, schoolInputSchema, slugifySchoolName } from "./school";

const validSchool = {
  name: " Greenfield Academy ", slug: "greenfield-academy", primaryColour: "#147D64", secondaryColour: "#F4B942",
  communicationTone: "Warm and aspirational", targetParentDemographic: "Parents in Nairobi",
};

describe("schoolInputSchema", () => {
  it("accepts and trims a valid school brand", () => {
    expect(schoolInputSchema.parse(validSchool).name).toBe("Greenfield Academy");
  });

  it("rejects matching brand colours", () => {
    expect(() => schoolInputSchema.parse({ ...validSchool, secondaryColour: "#147d64" })).toThrow(/different/i);
  });

  it("rejects malformed URLs and slugs", () => {
    expect(() => schoolInputSchema.parse({ ...validSchool, slug: "Bad Slug", websiteUrl: "example" })).toThrow();
  });

  it("rejects non-web URL protocols", () => {
    expect(() => schoolInputSchema.parse({ ...validSchool, logoUrl: "javascript:alert(1)" })).toThrow(/http/i);
  });
});

describe("slugifySchoolName", () => {
  it("creates a stable URL-safe slug", () => expect(slugifySchoolName("  Mwangaza Girls’ School  ")).toBe("mwangaza-girls-school"));
});

describe("parseSchoolForm", () => {
  it("validates browser form data at the server boundary", () => {
    const form = new FormData();
    Object.entries(validSchool).forEach(([key, value]) => form.set(key, value));
    expect(parseSchoolForm(form).slug).toBe("greenfield-academy");
  });
});
