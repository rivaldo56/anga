import { describe, expect, it, vi } from "vitest";
import {
  applyCanvasCommand,
  canvasDocumentSchema,
  createCanvasHistory,
  createSchoolCanvasDocument,
  exportCanvasDocument,
  reconcileCanvasLogo,
  type CanvasDocument,
} from "./canvas";
import { GRAPHIC_DESIGN_STYLES, GRAPHIC_DESIGN_TEMPLATES } from "./templates";

const document: CanvasDocument = {
  width: 1080,
  height: 1080,
  background: "#ffffff",
  elements: [
    { id: "title", type: "text", text: "Admissions open", x: 40, y: 50, width: 500, height: 100, color: "#123456", fontFamily: "Arial", fontSize: 48, locked: false, hidden: false },
    { id: "photo", type: "image", src: "https://example.com/photo.png", alt: "Pupils", x: 20, y: 200, width: 800, height: 600, locked: false, hidden: false },
  ],
};

describe("canvas history", () => {
  it("moves, resizes and layers elements immutably, then undoes and redoes", () => {
    const initial = createCanvasHistory(document);
    const moved = applyCanvasCommand(initial, { type: "move", id: "title", dx: 20, dy: 30 });
    const resized = applyCanvasCommand(moved, { type: "resize", id: "title", width: 420, height: 90 });
    const layered = applyCanvasCommand(resized, { type: "layer", id: "title", direction: "front" });
    const undone = applyCanvasCommand(layered, { type: "undo" });
    const redone = applyCanvasCommand(undone, { type: "redo" });

    expect(initial.present.elements[0]).toMatchObject({ x: 40, y: 50, width: 500 });
    expect(resized.present.elements[0]).toMatchObject({ x: 60, y: 80, width: 420, height: 90 });
    expect(layered.present.elements.at(-1)?.id).toBe("title");
    expect(undone.present.elements[0]?.id).toBe("title");
    expect(redone.present.elements.at(-1)?.id).toBe("title");
  });

  it("does not move locked elements and can hide or unlock them", () => {
    const locked = applyCanvasCommand(createCanvasHistory(document), { type: "toggleLock", id: "title" });
    const moved = applyCanvasCommand(locked, { type: "move", id: "title", dx: 100, dy: 100 });
    const hidden = applyCanvasCommand(moved, { type: "toggleHidden", id: "title" });

    expect(moved).toBe(locked);
    expect(hidden.present.elements[0]).toMatchObject({ x: 40, y: 50, locked: true, hidden: true });
  });

  it("adds a school logo without mutating the source document and clamps it to the canvas", () => {
    const next = applyCanvasCommand(createCanvasHistory(document), {
      type: "add",
      element: { id: "logo", type: "logo", src: "https://example.com/logo.png", alt: "School logo", x: 1000, y: 1000, width: 200, height: 200, locked: false, hidden: false },
    });

    expect(document.elements).toHaveLength(2);
    expect(next.present.elements.at(-1)).toMatchObject({ id: "logo", x: 880, y: 880 });
  });

  it("updates text styles and supports switching documents with undo", () => {
    const styled = applyCanvasCommand(createCanvasHistory(document), {
      type: "updateStyle",
      id: "title",
      color: "#0d4a3a",
      textAlign: "center",
      fontSize: 64,
    });
    expect(styled.present.elements[0]).toMatchObject({ color: "#0d4a3a", textAlign: "center", fontSize: 64 });

    const replacement = createSchoolCanvasDocument({
      width: 1080,
      height: 1080,
      schoolName: "Anga Academy",
      title: "Admissions 2027",
      copyText: "Applications are now open",
      templateStyle: "aurora_spotlight",
    });
    const switched = applyCanvasCommand(styled, { type: "applyDocument", document: replacement });
    expect(switched.present.templateStyle).toBe("aurora_spotlight");
    expect(applyCanvasCommand(switched, { type: "undo" }).present.elements[0]).toMatchObject({ color: "#0d4a3a" });
  });
});

describe("creative school templates", () => {
  it("generates schema-valid, non-overlapping, spacious compositions for every style and format", () => {
    const rectsOverlap = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

    for (const style of GRAPHIC_DESIGN_STYLES) {
      for (const format of GRAPHIC_DESIGN_TEMPLATES) {
        const generated = createSchoolCanvasDocument({
          width: format.width,
          height: format.height,
          schoolName: "Anga Academy",
          title: "2027 Admissions Open",
          copyText: "Curiosity that lasts a lifetime\nBook a campus tour",
          brief: "Warm admissions announcement for families exploring inquiry-led STEAM and CBC learning.",
          curriculum: "Kenya CBC & STEAM",
          location: "Nairobi, Kenya",
          primaryColour: "#0d3b2e",
          secondaryColour: "#f2b544",
          typography: "Poppins",
          logoUrl: "https://example.com/logo.png",
          templateStyle: style.id,
        });

        const parsed = canvasDocumentSchema.parse(generated);
        expect(Buffer.byteLength(JSON.stringify(parsed), "utf8")).toBeLessThanOrEqual(131_072);
        expect(parsed.elements.some((el) => el.type === "shape")).toBe(true);
        expect(parsed.elements.some((el) => el.type === "text")).toBe(true);
        expect(parsed.elements.some((el) => el.type === "logo")).toBe(true);
        for (const el of parsed.elements) {
          expect(el.x).toBeGreaterThanOrEqual(0);
          expect(el.y).toBeGreaterThanOrEqual(0);
          expect(el.x + el.width).toBeLessThanOrEqual(parsed.width);
          expect(el.y + el.height).toBeLessThanOrEqual(parsed.height);
        }

        const textBlocks = parsed.elements.filter((el) => el.type === "text" && !el.hidden);
        for (let i = 0; i < textBlocks.length; i += 1) {
          for (let j = i + 1; j < textBlocks.length; j += 1) {
            expect(
              rectsOverlap(textBlocks[i], textBlocks[j]),
              `Text overlap between ${textBlocks[i].id} and ${textBlocks[j].id} in ${style.id} (${format.id})`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it("renders a monogram crest badge when no logo URL is provided", () => {
    const generated = createSchoolCanvasDocument({
      width: 1080,
      height: 1080,
      schoolName: "Anga Academy",
      title: "Open Day",
      copyText: "Join us this Saturday",
      templateStyle: "heritage_crest",
    });
    const parsed = canvasDocumentSchema.parse(generated);
    expect(parsed.elements.some((el) => el.id === "school-monogram" && el.type === "text" && el.text === "AA")).toBe(true);
  });

  it("reconciles saved posters by upgrading monograms and refreshing expired logo URLs", () => {
    const monogramDoc = createSchoolCanvasDocument({
      width: 1080,
      height: 1350,
      schoolName: "Anga Academy",
      title: "Open Day",
      copyText: "Join us",
      templateStyle: "campus_prospectus",
    });
    const schoolLogoUrl = "/api/schools/5f3f0037-259a-46b8-821e-a1a3499156cf/logo";
    const upgraded = canvasDocumentSchema.parse(reconcileCanvasLogo(monogramDoc, schoolLogoUrl, "Anga Academy"));
    expect(upgraded.elements.some((el) => el.type === "logo" && el.src === schoolLogoUrl)).toBe(true);
    expect(upgraded.elements.some((el) => el.id === "school-monogram")).toBe(false);

    const staleLogoDoc = createSchoolCanvasDocument({
      width: 1080,
      height: 1080,
      schoolName: "Anga Academy",
      title: "Open Day",
      copyText: "Join us",
      logoUrl: "https://expired.supabase.co/storage/v1/object/sign/school-assets/old.png",
      templateStyle: "community_frame",
    });
    const refreshed = canvasDocumentSchema.parse(reconcileCanvasLogo(staleLogoDoc, schoolLogoUrl, "Anga Academy"));
    expect(refreshed.elements.find((el) => el.type === "logo")).toMatchObject({ src: schoolLogoUrl });
  });

  it("auto-fills phone, email, website, facilities, and curated photos across inspired poster styles", () => {
    const doc = createSchoolCanvasDocument({
      width: 1080,
      height: 1350,
      schoolName: "Anga Academy",
      title: "Admissions Open 2027",
      copyText: "Where young minds flourish",
      contactPhone: "+254 700 123 456",
      contactEmail: "admissions@angaacademy.ac.ke",
      websiteUrl: "https://angaacademy.ac.ke",
      location: "Karen, Nairobi",
      facilities: "Robotics Lab, Library, STEM Studio",
      templateStyle: "campus_prospectus",
    });
    const parsed = canvasDocumentSchema.parse(doc);
    const texts = parsed.elements.filter((el) => el.type === "text").map((el) => el.text).join("\n");
    expect(texts).toContain("+254 700 123 456");
    expect(texts).toContain("angaacademy.ac.ke");
    expect(texts).toContain("Robotics Lab");
    expect(parsed.elements.some((el) => el.type === "image" && el.src === "/templates/campus-hero.jpg")).toBe(true);
  });

  it("supports updateImage command with clipShape and undo", () => {
    const history = createCanvasHistory(document);
    const updated = applyCanvasCommand(history, {
      type: "updateImage",
      id: "photo",
      src: "/templates/classroom-lab.jpg",
      alt: "Science lab",
      clipShape: "arch",
    });
    expect(updated.present.elements[1]).toMatchObject({
      src: "/templates/classroom-lab.jpg",
      alt: "Science lab",
      clipShape: "arch",
    });
    expect(applyCanvasCommand(updated, { type: "undo" }).present.elements[1]).toMatchObject({
      src: "https://example.com/photo.png",
    });
  });
});

describe("canvas export", () => {
  it("uses the preset dimensions and omits hidden elements", async () => {
    const drawImage = vi.fn();
    const fillText = vi.fn();
    const context = { clearRect: vi.fn(), fillRect: vi.fn(), drawImage, fillText, set fillStyle(_: string) {}, set font(_: string) {}, set textBaseline(_: string) {} } as unknown as CanvasRenderingContext2D;
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;
    const hidden: CanvasDocument = { ...document, elements: document.elements.map((element) => element.id === "photo" ? { ...element, hidden: true } : element) };

    await exportCanvasDocument(canvas, hidden, async () => ({}) as HTMLImageElement);

    expect(canvas).toMatchObject({ width: 1080, height: 1080 });
    expect(fillText).toHaveBeenCalledWith("Admissions open", 40, 50, 500);
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("wraps long lines and draws waves, scrims, clipped photos, and gradients when full 2D context APIs are present", async () => {
    const fillText = vi.fn();
    const fill = vi.fn();
    const clip = vi.fn();
    const bezierCurveTo = vi.fn();
    const addColorStop = vi.fn();
    const context = {
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      fillText,
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      bezierCurveTo,
      clip,
      arc: vi.fn(),
      fill,
      stroke: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop })),
      measureText: vi.fn((text: string) => ({ width: text.length * 24 })),
      fillStyle: "",
      strokeStyle: "",
      shadowColor: "",
      shadowBlur: 0,
      shadowOffsetY: 0,
      lineWidth: 1,
      globalAlpha: 1,
      font: "",
      textAlign: "left",
      textBaseline: "top",
    } as unknown as CanvasRenderingContext2D;
    const canvas = { width: 0, height: 0, getContext: () => context } as unknown as HTMLCanvasElement;

    const doc = createSchoolCanvasDocument({
      width: 1080,
      height: 1350,
      schoolName: "Anga Academy",
      title: "Curiosity that builds confident young thinkers",
      copyText: "Curiosity that builds confident young thinkers",
      templateStyle: "campus_prospectus",
    });

    await exportCanvasDocument(canvas, { ...doc, elements: [...doc.elements,
      { id: "wave-fixture", type: "shape", shapeKind: "wave", x: 0, y: 0, width: 100, height: 100, fill: "#123456", hidden: false, locked: false },
    ] }, async () => ({ naturalWidth: 1200, naturalHeight: 900 }) as HTMLImageElement);

    expect(bezierCurveTo).toHaveBeenCalled();
    expect(clip).toHaveBeenCalled();
    expect(fill).toHaveBeenCalled();
    expect(fillText.mock.calls.length).toBeGreaterThan(3);

    const celebrationDoc = createSchoolCanvasDocument({
      width: 1080,
      height: 1080,
      schoolName: "Anga Academy",
      title: "Happy Students Day",
      copyText: "Celebrating curious learners",
      templateStyle: "student_celebration",
    });
    await exportCanvasDocument(canvas, celebrationDoc, async () => ({ naturalWidth: 1080, naturalHeight: 1080 }) as HTMLImageElement);
    expect(addColorStop).toHaveBeenCalled();
  });
});
