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
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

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
    const createObjectURL = vi.fn(() => "blob:design");
    const revokeObjectURL = vi.fn();
    const OriginalURL = globalThis.URL;
    class StubURL extends OriginalURL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    }
    vi.stubGlobal("URL", StubURL);
    render(<GraphicCanvas projectId="project-3" initialDocument={{ ...document, elements: [document.elements[0]] }} />);

    fireEvent.click(screen.getByRole("button", { name: "Export PNG" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Exported 1080 × 1080 PNG."));
    expect(click).toHaveBeenCalledOnce();
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:design");
  });

  it("switches between creative templates and supports undo", () => {
    const onDocumentChange = vi.fn();
    render(
      <GraphicCanvas
        projectId="project-4"
        initialDocument={document}
        templateContext={{
          schoolName: "Anga Academy",
          title: "Open Day 2027",
          copyText: "Applications open",
          primaryColour: "#0d3b2e",
          secondaryColour: "#f2b544",
        }}
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Kinetic Poster/i }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ templateStyle: "kinetic_poster" }));

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ background: "#ffffff" }));
  }, 30_000);

  it("filters templates by category, swaps curated campus photos, and uploads custom photos", async () => {
    const onDocumentChange = vi.fn();
    const uploadPhotoAction = vi.fn(async () => ({
      id: "uploaded-1",
      src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000001",
      alt: "New assembly hall",
    }));

    render(
      <GraphicCanvas
        projectId="project-5"
        initialDocument={document}
        templateContext={{
          schoolName: "Anga Academy",
          title: "Open Day 2027",
          copyText: "Applications open",
          contactPhone: "+254 700 123 456",
          websiteUrl: "https://angaacademy.ac.ke",
        }}
        uploadPhotoAction={uploadPhotoAction}
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Admissions" }));
    expect(screen.getByRole("button", { name: /Bold Type Admissions/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Kinetic Poster/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Bold Type Admissions/i }));
    fireEvent.click(screen.getByRole("button", { name: "Use photo Science & Discovery Lab" }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        elements: expect.arrayContaining([
          expect.objectContaining({ type: "image", src: "/templates/classroom-lab.jpg" }),
        ]),
      }),
    );

    const fileInput = screen.getByLabelText("Upload custom school photo");
    const file = new File(["fake-image"], "assembly.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => expect(uploadPhotoAction).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(onDocumentChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          elements: expect.arrayContaining([
            expect.objectContaining({
              type: "image",
              src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000001",
            }),
          ]),
        }),
      ),
    );

    fireEvent.click(screen.getByRole("tab", { name: "Fun Day & Activities" }));
    expect(screen.getByRole("button", { name: /Annual Fun Day Fiesta/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Annual Fun Day Fiesta/i }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ templateStyle: "fun_day_fiesta" }));

    fireEvent.click(screen.getByRole("tab", { name: "Hiring & Careers" }));
    expect(screen.getByRole("button", { name: /We're Hiring Educators/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /We're Hiring Educators/i }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ templateStyle: "hiring_we_want_you" }));

    fireEvent.click(screen.getByRole("tab", { name: "Announcements" }));
    expect(screen.getByRole("button", { name: /Official School Notice/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Official School Notice/i }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ templateStyle: "announcement_official_notice" }));
  }, 30_000);
});
