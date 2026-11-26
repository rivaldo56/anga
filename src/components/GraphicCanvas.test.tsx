import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CanvasDocument } from "@/lib/graphic-designer/canvas";
import { GraphicCanvas } from "./GraphicCanvas";

const document: CanvasDocument = {
  width: 1080,
  height: 1080,
  background: "#ffffff",
  elements: [{ id: "title", type: "text", text: "Admissions open", x: 40, y: 50, width: 500, height: 100, color: "#123456", fontFamily: "Arial", fontSize: 48, locked: false, hidden: false }],
};

describe("GraphicCanvas", () => {
  afterEach(cleanup);

  it("supports keyboard edits, undo and document change persistence", async () => {
    const onDocumentChange = vi.fn();
    render(<GraphicCanvas projectId="project-1" initialDocument={document} onDocumentChange={onDocumentChange} />);

    fireEvent.keyDown(screen.getByRole("application"), { key: "ArrowRight" });
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ elements: [expect.objectContaining({ x: 41 })] }));

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByLabelText("Width")).toHaveValue(500);
  });

  it("adds brand assets and exposes lock, hide and layer controls", () => {
    render(<GraphicCanvas projectId="project-2" initialDocument={document} assets={[{ id: "logo-asset", src: "https://example.com/logo.png", alt: "School logo", type: "logo" }]} />);

    fireEvent.click(screen.getByRole("button", { name: "Add School logo" }));
    expect(screen.getByRole("button", { name: "School logo" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lock" }));
    expect(screen.getByRole("button", { name: "School logo, locked" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bring to front" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Hide" })).toBeEnabled();
  });

  it("exports at the selected document size", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(), fillRect: vi.fn(), fillText: vi.fn(), drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => callback(new Blob(["png"], { type: "image/png" })));
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:design"), revokeObjectURL: vi.fn() });
    render(<GraphicCanvas projectId="project-3" initialDocument={{ ...document, elements: [document.elements[0]] }} />);

    fireEvent.click(screen.getByRole("button", { name: "Export PNG" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Exported 1080 × 1080 PNG."));
    expect(click).toHaveBeenCalledOnce();

    vi.unstubAllGlobals();
  });
});
