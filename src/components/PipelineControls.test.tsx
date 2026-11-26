import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PipelineControls } from "./PipelineControls";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe("PipelineControls", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("offers to run the next pending stage", () => {
    render(<PipelineControls projectId={crypto.randomUUID()} projectStatus="in_progress" nextStage="research" nextStageStatus="pending" />);
    expect(screen.getByRole("button", { name: /run pipeline/i })).toBeEnabled();
    expect(screen.getByText(/research/i)).toBeInTheDocument();
  });

  it("shows an approval action at the human gate", () => {
    render(<PipelineControls projectId={crypto.randomUUID()} projectStatus="awaiting_approval" nextStage="user_approval" nextStageStatus="awaiting_approval" />);
    expect(screen.getByRole("button", { name: /approve storyboard/i })).toBeEnabled();
  });

  it("shows a download link only after delivery", () => {
    const projectId = crypto.randomUUID();
    render(<PipelineControls projectId={projectId} projectStatus="completed" nextStage={null} nextStageStatus={null} outputReady />);
    expect(screen.getByRole("link", { name: /download final reel/i })).toHaveAttribute("href", `/api/reel-director/${projectId}/download`);
    expect(screen.getByRole("link", { name: /download final reel/i })).toHaveAttribute("download");
    expect(screen.getByRole("button", { name: /rebuild through quality pipeline/i })).toBeEnabled();
  });

  it("sends a server request when retrying a failed pipeline", async () => {
    const projectId = crypto.randomUUID();
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: { status: "awaiting_approval", nextStage: "user_approval", nextStageStatus: "awaiting_approval" },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetcher);

    render(<PipelineControls projectId={projectId} projectStatus="failed" nextStage="research" nextStageStatus="failed" />);
    fireEvent.click(screen.getByRole("button", { name: /retry pipeline/i }));

    await waitFor(() => expect(fetcher).toHaveBeenCalledWith(`/api/reel-director/${projectId}/run`, expect.objectContaining({ method: "POST" })));
  });
});
