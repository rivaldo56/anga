import { describe, expect, it, vi } from "vitest";
import {
  applyCanvasCommand,
  createCanvasHistory,
  exportCanvasDocument,
  type CanvasDocument,
} from "./canvas";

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
});
