import { describe, expect, it, vi } from "vitest";
import { exportCanvasDocument, type CanvasDocument, type CanvasElement } from "./canvas";

function exportFixture(elements: CanvasElement[]) {
  const tracking: string[] = [];
  const context = {
    clearRect: vi.fn(), fillRect: vi.fn(), drawImage: vi.fn(),
    fillText: vi.fn<(text: string, x: number, y: number, maxWidth?: number) => void>(() => { tracking.push(context.letterSpacing); }),
    save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(),
    translate: vi.fn(), rotate: vi.fn(),
    measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
    letterSpacing: "0px", font: "", fillStyle: "", textBaseline: "", textAlign: "",
  };
  const canvas = { getContext: () => context } as unknown as HTMLCanvasElement;
  const document: CanvasDocument = { width: 1080, height: 1350, background: "#ffffff", elements };
  const render = () => exportCanvasDocument(canvas, document, async () => ({ naturalWidth: 1600, naturalHeight: 900 }) as HTMLImageElement);
  return { context, tracking, render };
}

const base = { id: "element", x: 20, y: 30, width: 200, height: 100, hidden: false, locked: false };

describe("poster export fidelity", () => {
  it("clips ordinary cover photos to their rectangular frame", async () => {
    const { context, render } = exportFixture([{ ...base, type: "image", src: "/photo.jpg", alt: "Campus", objectFit: "cover", clipShape: "none" }]);
    await render();
    expect(context.rect).toHaveBeenCalledWith(20, 30, 200, 100);
    expect(context.clip).toHaveBeenCalled();
    expect(context.clip.mock.invocationCallOrder[0]).toBeLessThan(context.drawImage.mock.invocationCallOrder[0]);
  });

  it("rotates decorative shapes about their centre", async () => {
    const { context, render } = exportFixture([{ ...base, type: "shape", shapeKind: "rect", fill: "#ffc740", rotation: 15 }]);
    await render();
    expect(context.translate).toHaveBeenCalledWith(120, 80);
    expect(context.rotate).toHaveBeenCalledWith(15 * Math.PI / 180);
    expect(context.save).toHaveBeenCalled();
    expect(context.restore).toHaveBeenCalled();
  });

  it("preserves tracking and does not paint a line that extends below its frame", async () => {
    const { context, tracking, render } = exportFixture([{ ...base, type: "text", text: "FIRST\nSECOND\nTHIRD", color: "#123456", fontFamily: "Arial", fontSize: 20, lineHeight: 1.2, height: 30, letterSpacing: 3 }]);
    await render();
    expect(context.fillText).toHaveBeenCalledTimes(1);
    expect(context.fillText.mock.calls[0][0]).toBe("FIRST");
    expect(tracking).toEqual(["3px"]);
  });
  it("waits for the requested typeface before measuring and painting", async () => {
    const load = vi.fn(async () => []);
    vi.stubGlobal("document", { fonts: { load } });
    try {
      const { context, render } = exportFixture([{ ...base, type: "text", text: "Welcome", color: "#123456", fontFamily: "Poppins", fontSize: 20, fontWeight: 900 }]);
      await render();
      expect(load).toHaveBeenCalledWith(expect.stringContaining('900 20px Poppins'));
      expect(load.mock.invocationCallOrder[0]).toBeLessThan(context.fillText.mock.invocationCallOrder[0]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

});
