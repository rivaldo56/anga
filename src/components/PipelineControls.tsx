"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProductionStage } from "@/lib/reel-director/manifest";

type ProjectStatus = "in_progress" | "awaiting_approval" | "completed" | "failed" | "cancelled";
type StageStatus = "pending" | "running" | "completed" | "failed" | "awaiting_approval" | "skipped";
type Props = { projectId: string; projectStatus: ProjectStatus; nextStage: ProductionStage | null; nextStageStatus: StageStatus | null; outputReady?: boolean };
type PipelineResponse = { success: boolean; data?: { status: ProjectStatus; nextStage: ProductionStage | null; nextStageStatus: StageStatus | null }; error?: string };

export function PipelineControls({ projectId, projectStatus, nextStage, nextStageStatus, outputReady = false }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function request(endpoint: "run" | "approve" | "regenerate") {
    const response = await fetch(`/api/reel-director/${projectId}/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" } });
    const payload = await response.json() as PipelineResponse;
    if (!response.ok || !payload.success || !payload.data) throw new Error(payload.error || "The pipeline could not continue");
    return payload.data;
  }

  async function runPipeline(action: "run" | "approve" | "regenerate" = "run") {
    setBusy(true);
    setMessage(action === "approve" ? "Recording approval…" : action === "regenerate" ? "Rebuilding research, visuals, voice and timing through quality control…" : `Starting ${nextStage?.replaceAll("_", " ") ?? "pipeline"}…`);
    const refreshTimer = window.setInterval(() => router.refresh(), 2_000);
    try {
      // Always ask the server to execute the first step. Reusing failed props here
      // made the Retry button look active while issuing no request at all.
      let state = await request(action);
      router.refresh();
      while (state.status === "in_progress" && state.nextStage && state.nextStageStatus !== "awaiting_approval") {
        setMessage(`Running ${state.nextStage.replaceAll("_", " ")}…`);
        state = await request("run");
        router.refresh();
        if (state.status === "failed") throw new Error(`The ${state.nextStage?.replaceAll("_", " ") ?? "current"} stage stopped safely. You can retry.`);
      }
      setMessage(state.status === "completed" ? "Production complete. Your Reel is ready." : state.status === "awaiting_approval" ? "Storyboard ready for your approval." : "Pipeline checkpoint saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The pipeline could not continue");
    } finally {
      window.clearInterval(refreshTimer);
      setBusy(false);
      router.refresh();
    }
  }

  if (projectStatus === "completed" && outputReady) {
    return <section className="card pipeline-controls" aria-live="polite"><h2>Choose the next action</h2><p>Your Reel is ready for review. Download only if it meets the standard; otherwise rebuild it from research through creative QC.</p><div className="action-row"><a className="button" href={`/api/reel-director/${projectId}/download`} download>Download final Reel</a><button className="button button-secondary" disabled={busy} onClick={() => void runPipeline("regenerate")}>{busy ? "Rebuilding…" : "Rebuild through quality pipeline"}</button></div>{message ? <p role="status">{message}</p> : null}</section>;
  }
  const approval = projectStatus === "awaiting_approval" || nextStageStatus === "awaiting_approval";
  return <section className="card pipeline-controls" aria-live="polite">
    <div><h2>{approval ? "Approval required" : projectStatus === "failed" ? "Pipeline stopped safely" : "Run production"}</h2>
      <p className="muted">{approval ? "Review the storyboard before compute and rendering continue." : nextStage ? `Next: ${nextStage.replaceAll("_", " ")}` : "No pending stage."}</p></div>
    {approval
      ? <div className="action-row"><button className="button" disabled={busy} onClick={() => void runPipeline("approve")}>{busy ? "Working…" : "Approve storyboard & continue"}</button><button className="button button-secondary" disabled={busy} onClick={() => void runPipeline("regenerate")}>{busy ? "Revising…" : "Revise creative direction"}</button></div>
      : nextStage && projectStatus !== "cancelled" ? <button className="button" disabled={busy || nextStageStatus === "running"} onClick={() => void runPipeline("run")}>{busy ? "Pipeline running…" : projectStatus === "failed" ? "Retry pipeline" : "Run pipeline"}</button> : null}
    {message ? <p role="status" className={message.includes("stopped") || message.includes("could not") ? "alert" : "success"}>{message}</p> : null}
  </section>;
}
