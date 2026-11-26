"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { ProductionStage } from "@/lib/reel-director/manifest";

type StageStatus = "pending" | "running" | "completed" | "failed" | "awaiting_approval" | "skipped";

function formatDuration(totalSeconds: number) {
  const seconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes ? `${minutes}m ${remainder}s` : `${remainder}s`;
}

const SKIP_MESSAGES: Record<string, string> = {
  cpu_template_route_does_not_require_gpu: "CPU template route; Colab GPU was not required",
  shot_qc_passed_no_regeneration_needed: "Shot quality passed; regeneration was not needed",
};

export function StageProgress({ stage, status, startedAt, estimatedSeconds, skipReason, nowMs }: {
  stage: ProductionStage; status: StageStatus; startedAt: string | null; estimatedSeconds: number | null; skipReason?: string | null; nowMs?: number;
}) {
  const router = useRouter();
  const [now, setNow] = useState(() => nowMs ?? (startedAt ? Date.parse(startedAt) : 0));
  useEffect(() => {
    if (status !== "running" || nowMs !== undefined) return;
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    const refresh = window.setInterval(() => router.refresh(), 5000);
    return () => { window.clearInterval(clock); window.clearInterval(refresh); };
  }, [nowMs, router, status]);

  if (status === "pending") return <span className="stage-note">Not started</span>;
  if (status === "awaiting_approval") return <span className="stage-note">Waiting for your approval</span>;
  if (status === "failed") return <span className="stage-note stage-note-error">Stopped safely · retry available</span>;
  if (status === "completed") return <span className="stage-note">Finished</span>;
  if (status === "skipped") return <span className="stage-note">{skipReason ? (SKIP_MESSAGES[skipReason] ?? skipReason.replaceAll("_", " ")) : "Skipped by production mode"}</span>;

  const estimate = estimatedSeconds ?? 60;
  const elapsedSeconds = startedAt ? Math.max(0, (now - Date.parse(startedAt)) / 1000) : 0;
  const remainingSeconds = estimate - elapsedSeconds;
  const progress = Math.min(99, Math.max(2, Math.round((elapsedSeconds / estimate) * 100)));
  return <div className="stage-progress-wrap">
    <div className="stage-progress-copy"><span className="spinner" aria-hidden="true" />
      <span>{remainingSeconds > 0 ? `About ${formatDuration(remainingSeconds)} remaining` : "Taking longer than estimated · still working"}</span>
    </div>
    <div className="stage-progress" role="progressbar" aria-label={`${stage.replaceAll("_", " ")} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
      <span style={{ width: `${progress}%` }} />
    </div>
    <small>Estimate, not a guarantee. This page checks for updates automatically.</small>
  </div>;
}
