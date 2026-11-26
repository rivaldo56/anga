"use client";

import { useState } from "react";

type Props = {
  projectId: string;
  assetId: string;
  approveAction: (formData: FormData) => void | Promise<void>;
};

export function GraphicAssetReview({ projectId, assetId, approveAction }: Props) {
  const [instructions, setInstructions] = useState("");
  const [message, setMessage] = useState("");

  const revise = async (kind: "refine" | "regenerate") => {
    setMessage("Starting revision…");
    const response = await fetch(`/api/graphic-designer/${projectId}/${kind}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceAssetId: assetId, ...(kind === "refine" ? { instructions } : {}) }),
    });
    const result = await response.json() as { error?: string };
    setMessage(response.ok ? "Revision queued. Refresh this page to follow it." : result.error ?? "Revision could not start.");
  };

  return <div className="form">
    <label>Refinement instructions<input value={instructions} minLength={3} maxLength={2000} onChange={(event) => setInstructions(event.target.value)} placeholder="Make the headline larger" /></label>
    <div className="action-row">
      <button className="button secondary" type="button" disabled={instructions.trim().length < 3} onClick={() => void revise("refine")}>Refine</button>
      <button className="button secondary" type="button" onClick={() => void revise("regenerate")}>New variation</button>
      <form action={approveAction}><input type="hidden" name="projectId" value={projectId} /><input type="hidden" name="assetId" value={assetId} /><button className="button" type="submit">Approve</button></form>
      <a className="button secondary" href={`/api/graphic-designer/assets/${assetId}/download`}>Download</a>
    </div>
    {message ? <p role="status" className="field-help">{message}</p> : null}
  </div>;
}
