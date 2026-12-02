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
    try {
      window.localStorage.clear();
    } catch {}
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

  it("uploads custom photos via the API endpoint and renders inline errors on failure", async () => {
    const onDocumentChange = vi.fn();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Upload a PNG, JPEG, or WebP photo under 5 MB" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "uploaded-api-1",
            src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000099",
            alt: "Library courtyard",
          }),
          {
            status: 201,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="project-6"
        initialDocument={document}
        uploadPhotoEndpoint="/api/graphic-designer/project-6/photos"
        onDocumentChange={onDocumentChange}
      />,
    );

    const fileInput = screen.getByLabelText("Upload custom school photo");
    fireEvent.change(fileInput, {
      target: { files: [new File(["fake-image"], "courtyard.png", { type: "image/png" })] },
    });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Upload a PNG, JPEG, or WebP photo under 5 MB"),
    );

    fireEvent.change(fileInput, {
      target: { files: [new File(["fake-image"], "courtyard.png", { type: "image/png" })] },
    });

    await waitFor(() =>
      expect(onDocumentChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          elements: expect.arrayContaining([
            expect.objectContaining({
              type: "image",
              src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000099",
            }),
          ]),
        }),
      ),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/graphic-designer/project-6/photos",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("applies Gemini designer agent updates to canvas with instant Undo and registers generated assets", async () => {
    const onDocumentChange = vi.fn();
    const agentDoc: CanvasDocument = {
      ...document,
      background: "#0d4a3a",
      elements: [
        {
          id: "title",
          type: "text",
          text: "Science & Robotics Day",
          x: 40,
          y: 50,
          width: 500,
          height: 100,
          color: "#ffffff",
          fontFamily: "Poppins",
          fontSize: 52,
          locked: false,
          hidden: false,
        },
        {
          id: "ai-img-1",
          type: "image",
          src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000077",
          alt: "Custom robotics illustration",
          x: 60,
          y: 220,
          width: 520,
          height: 400,
          objectFit: "cover",
          clipShape: "rounded",
          locked: false,
          hidden: false,
        },
      ],
    };

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          reply: "Restyled the poster in school green and placed your custom robotics visual.",
          document: agentDoc,
          generatedAssets: [
            {
              id: "ref-00000000-0000-4000-8000-000000000077",
              src: "/api/graphic-designer/photos/00000000-0000-4000-8000-000000000077",
              alt: "Custom robotics illustration",
              type: "image",
            },
          ],
          appliedTools: ["Updated canvas background", 'Generated "Custom robotics illustration"'],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="project-7"
        initialDocument={document}
        agentEndpoint="/api/graphic-designer/project-7/agent"
        onDocumentChange={onDocumentChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Attach photo Science & Discovery Lab" }));
    const promptBox = screen.getByLabelText("Prompt for Gemini Designer Agent");
    fireEvent.change(promptBox, { target: { value: "Make this poster punchier in deep green" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(onDocumentChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          background: "#0d4a3a",
          elements: expect.arrayContaining([
            expect.objectContaining({ id: "title", text: "Science & Robotics Day" }),
          ]),
        }),
      ),
    );

    expect(screen.getByText("Restyled the poster in school green and placed your custom robotics visual.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use photo Custom robotics illustration" })).toBeInTheDocument();
    expect(promptBox).toHaveValue("");

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(requestInit.body)) as { attachedPhotoSources: string[]; prompt: string };
    expect(parsedBody.prompt).toBe("Make this poster punchier in deep green");
    expect(parsedBody.attachedPhotoSources).toContain("/templates/classroom-lab.jpg");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onDocumentChange).toHaveBeenLastCalledWith(expect.objectContaining({ background: "#ffffff" }));
  });

  it("shows an inline alert and preserves the prompt when the agent request fails", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "Gemini request limit reached. Wait a moment and try again." }),
        { status: 429, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="project-8"
        initialDocument={document}
        agentEndpoint="/api/graphic-designer/project-8/agent"
      />,
    );

    const promptBox = screen.getByLabelText("Prompt for Gemini Designer Agent");
    fireEvent.change(promptBox, { target: { value: "Polish contrast" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Gemini request limit reached. Wait a moment and try again."),
    );
    expect(promptBox).toHaveValue("Polish contrast");
  });

  it("opens full-screen studio with collapsible bottom chat, streams expandable thought bubbles, and submits interactive quick-fill chips", async () => {
    const onDocumentChange = vi.fn();
    const updatedDoc: CanvasDocument = {
      ...document,
      background: "#0d4a3a",
      elements: [
        {
          id: "title",
          type: "text",
          text: "Grade 5 Museum Trip · Fri 14 Nov",
          x: 40,
          y: 50,
          width: 500,
          height: 100,
          color: "#ffffff",
          fontFamily: "Poppins",
          fontSize: 48,
          locked: false,
          hidden: false,
        },
      ],
    };

    const ndjsonLines = [
      JSON.stringify({
        type: "thought",
        step: {
          id: "thought-1",
          stepNumber: 1,
          category: "brand",
          title: "Checking Anga School DNA",
          detail: "Using school green #0d4a3a and warm parent voice.",
        },
      }),
      JSON.stringify({
        type: "thought",
        step: {
          id: "thought-2",
          stepNumber: 2,
          category: "completeness",
          title: "Checking trip details",
          detail: "Trip date and participation fee are not in the brief yet.",
        },
      }),
      JSON.stringify({
        type: "result",
        payload: {
          reply: "Before I design your trip poster, confirm the trip date and fee below.",
          document,
          documentChanged: false,
          generatedAssets: [],
          appliedTools: [],
          thoughtSteps: [
            {
              id: "thought-1",
              stepNumber: 1,
              category: "brand",
              title: "Checking Anga School DNA",
              detail: "Using school green #0d4a3a and warm parent voice.",
            },
            {
              id: "thought-2",
              stepNumber: 2,
              category: "completeness",
              title: "Checking trip details",
              detail: "Trip date and participation fee are not in the brief yet.",
            },
          ],
          clarifyingPrompt: {
            summary: "Before I design your trip poster, confirm the trip date and fee below.",
            groups: [
              {
                id: "trip-date",
                label: "Trip date",
                required: true,
                options: ["Fri 14 Nov 2027", "Sat 22 Nov 2027"],
              },
              {
                id: "trip-fee",
                label: "Trip fee",
                required: true,
                options: ["KES 2,500", "Free for students"],
              },
            ],
          },
        },
      }),
    ].join("\n") + "\n";

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(ndjsonLines));
        controller.close();
      },
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(stream, {
          status: 200,
          headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reply: "Updated your Grade 5 Museum Trip poster with the confirmed date and fee.",
            document: updatedDoc,
            documentChanged: true,
            generatedAssets: [],
            appliedTools: ["Composed Museum Trip layout"],
            thoughtSteps: [
              {
                id: "thought-3",
                stepNumber: 1,
                category: "composition",
                title: "Placing confirmed trip copy",
                detail: "Highlighted Fri 14 Nov 2027 and KES 2,500 on dark school green.",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="studio-1"
        initialDocument={document}
        agentEndpoint="/api/graphic-designer/studio-1/agent"
        studioShell={true}
        autostartAgent={true}
        studioMeta={{
          title: "National Museum Trip",
          schoolName: "Anga Academy",
          deliverableLabel: "instagram square",
          status: "review",
          brief: "Create a Grade 5 museum trip poster",
        }}
        onDocumentChange={onDocumentChange}
      />,
    );

    // Studio slide-over drawer opens and closes cleanly
    fireEvent.click(screen.getByRole("button", { name: "Brief & DNA" }));
    expect(screen.getByText("Create a Grade 5 museum trip poster")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close drawer" }));
    expect(screen.queryByText("Create a Grade 5 museum trip poster")).not.toBeInTheDocument();

    // Autostart triggers assessment & renders thought bubbles + quick-fill chips
    await waitFor(() =>
      expect(screen.getByText("Before I design your trip poster, confirm the trip date and fee below.")).toBeInTheDocument(),
    );
    expect(onDocumentChange).not.toHaveBeenCalled();

    const firstThoughtTrigger = screen.getByRole("button", { name: /Checking Anga School DNA/i });
    expect(firstThoughtTrigger).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(firstThoughtTrigger);
    expect(firstThoughtTrigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Using school green #0d4a3a and warm parent voice.")).toBeInTheDocument();

    // Select quick-fill chips and apply them
    fireEvent.click(screen.getByRole("button", { name: "Fri 14 Nov 2027" }));
    fireEvent.click(screen.getByRole("button", { name: "KES 2,500" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply selected details" }));

    await waitFor(() =>
      expect(onDocumentChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          background: "#0d4a3a",
          elements: expect.arrayContaining([
            expect.objectContaining({ text: "Grade 5 Museum Trip · Fri 14 Nov" }),
          ]),
        }),
      ),
    );

    const [, followUpInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const followUpBody = JSON.parse(String(followUpInit.body)) as { prompt: string };
    expect(followUpBody.prompt).toContain("Fri 14 Nov 2027");
    expect(followUpBody.prompt).toContain("KES 2,500");

    // Minimize and re-open bottom floating agent dock
    fireEvent.click(screen.getByRole("button", { name: "Minimize agent chat" }));
    expect(screen.getByRole("button", { name: "Open agent chat" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open agent chat" }));
    expect(screen.getByLabelText("Prompt for Gemini Designer Agent")).toBeInTheDocument();
  });

  it("restores persisted agent conversation across reload without re-triggering autostart and retries failed requests", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: "Gemini is temporarily busy due to high demand. Wait a moment and click Retry." }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            reply: "Updated your Chemistry Hiring poster using past Faculty hiring details.",
            document: {
              ...document,
              background: "#0d4a3a",
            },
            documentChanged: true,
            generatedAssets: [],
            appliedTools: ["Composed Hiring layout"],
            thoughtSteps: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="studio-persisted-1"
        initialDocument={document}
        initialAgentMessages={[
          {
            id: "u-prev",
            role: "user",
            text: "Create a Chemistry teacher hiring poster",
          },
          {
            id: "a-prev",
            role: "assistant",
            text: "I pulled your past teacher hiring requirements—confirm the contract type below.",
            thoughtSteps: [
              {
                id: "t-prev",
                stepNumber: 1,
                category: "brand",
                title: "Loaded past Faculty hiring memory",
                detail: "Found TSC registration requirement from your Mathematics Teacher poster.",
              },
            ],
          },
        ]}
        agentEndpoint="/api/graphic-designer/studio-persisted-1/agent"
        studioShell={true}
        autostartAgent={true}
        studioMeta={{
          title: "Chemistry Teacher Hiring",
          schoolName: "Anga Academy",
          deliverableLabel: "instagram square",
          status: "review",
          brief: "Recruit a Chemistry teacher",
        }}
      />,
    );

    // Persisted messages render immediately and autostart does NOT fire over existing conversation
    expect(
      screen.getByText("I pulled your past teacher hiring requirements—confirm the contract type below."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Loaded past Faculty hiring memory/i })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // Send new prompt that fails once with 503, then click Retry
    const promptBox = screen.getByLabelText("Prompt for Gemini Designer Agent");
    fireEvent.change(promptBox, { target: { value: "Full-time, TSC registered" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Wait a moment and click Retry."),
    );
    const retryBtn = screen.getByRole("button", { name: "Retry" });
    fireEvent.click(retryBtn);

    await waitFor(() =>
      expect(
        screen.getByText("Updated your Chemistry Hiring poster using past Faculty hiring details."),
      ).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("lets the user stop a stalled live agent turn immediately and retry cleanly", async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <GraphicCanvas
        projectId="studio-stop-1"
        initialDocument={document}
        agentEndpoint="/api/graphic-designer/studio-stop-1/agent"
        studioShell={true}
      />,
    );

    const promptBox = screen.getByLabelText("Prompt for Gemini Designer Agent");
    fireEvent.change(promptBox, { target: { value: "Assess my trip brief" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    const stopBtn = await screen.findByRole("button", { name: "Stop" });
    fireEvent.click(stopBtn);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Stopped waiting for the agent."),
    );
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
  });
});

