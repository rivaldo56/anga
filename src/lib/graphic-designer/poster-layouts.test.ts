import { describe, expect, it } from "vitest";
import { canvasDocumentSchema, createSchoolCanvasDocument } from "./canvas";
import { GRAPHIC_DESIGN_STYLES, GRAPHIC_DESIGN_TEMPLATES } from "./templates";

const school = {
  schoolName: "Riverbank International Academy",
  title: "A brighter future starts here",
  copyText: "Discover learning that inspires every child.\nBook your visit",
  logoUrl: "https://example.com/school-logo.png",
  photoUrl: "https://example.com/school-photo.jpg",
  primaryColour: "#54318c",
  secondaryColour: "#ffc740",
  contactPhone: "+254 700 123 456",
};

describe("poster collection design contracts", () => {
  for (const format of GRAPHIC_DESIGN_TEMPLATES) {
    it(`${format.id}: preserves school assets, editable content, and valid frames across all styles`, () => {
      for (const style of GRAPHIC_DESIGN_STYLES) {
        const document = createSchoolCanvasDocument({ ...school, ...format, templateStyle: style.id });
        expect(canvasDocumentSchema.safeParse(document).success, style.id).toBe(true);
        expect(new Set(document.elements.map(({ id }) => id)).size, style.id).toBe(document.elements.length);
        expect(document.elements.some((element) => element.type === "logo" && element.src === school.logoUrl), style.id).toBe(true);
        expect(document.elements.some((element) => element.type === "text" && element.text.includes(school.schoolName)), style.id).toBe(true);
        if (style.usesPhoto) {
          expect(document.elements.some((element) => element.type === "image" && element.src === school.photoUrl), style.id).toBe(true);
        }
        for (const element of document.elements) {
          expect(element.x + element.width, `${style.id}/${element.id} right edge`).toBeLessThanOrEqual(format.width);
          expect(element.y + element.height, `${style.id}/${element.id} bottom edge`).toBeLessThanOrEqual(format.height);
          if (element.type === "text" && element.text.trim()) {
            expect(element.height, `${style.id}/${element.id} needs room for a line`).toBeGreaterThanOrEqual(element.fontSize);
          }
        }
      }
    });

    it(`${format.id}: gives every style a distinct composition beyond recolouring`, () => {
      const signatures = new Map<string, string>();
      for (const style of GRAPHIC_DESIGN_STYLES) {
        const document = createSchoolCanvasDocument({ ...school, ...format, templateStyle: style.id });
        const geometry = document.elements
          .filter((element) => element.type === "image" || (element.type === "text" && !["school-name", "school-monogram", "contact-bar"].includes(element.id)))
          .map(({ type, x, y, width, height }) => [type, x, y, width, height]);
        const signature = JSON.stringify(geometry);
        expect(signatures.get(signature), `${style.id} duplicates ${signatures.get(signature)}`).toBeUndefined();
        signatures.set(signature, style.id);
      }
    });
  }
});

describe("readable split-layout headers", () => {
  it.each([
    ['campus_prospectus', .58], ['features_checklist', .49], ['hiring_we_want_you', .44],
  ] as const)("keeps %s school names inside their protected panel", (style, right) => {
    for (const format of GRAPHIC_DESIGN_TEMPLATES) {
      const document = createSchoolCanvasDocument({ ...school, ...format, templateStyle: style });
      const name = document.elements.find(({ id }) => id === 'school-name')!;
      expect(name.x + name.width).toBeLessThanOrEqual(format.width * right + 1);
    }
  });
});
