import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductionReview } from "./ProductionReview";

describe("ProductionReview", () => {
  const reviews = {
    script: { summary: "Narration and timing", sections: [{ heading: "Narration", body: "Rain begins when water vapour condenses." }] },
    storyboard: { summary: "Three planned scenes", sections: [{ heading: "Scene 1 · 5s", body: "Clouds gather above the school." }] },
  };

  it("shows the actual script and storyboard at the approval gate", () => {
    render(<ProductionReview projectId="8b70ad85-e33c-46bf-a4d5-f4414734c58e" mode="approval" reviews={reviews} />);
    expect(screen.getByRole("heading", { name: /review before approval/i })).toBeInTheDocument();
    expect(screen.getByText(/rain begins when water vapour/i)).toBeInTheDocument();
    expect(screen.getByText(/clouds gather above/i)).toBeInTheDocument();
  });

  it("embeds the final Reel before download", () => {
    const projectId = "8b70ad85-e33c-46bf-a4d5-f4414734c58e";
    render(<ProductionReview projectId={projectId} mode="final" reviews={reviews} />);
    const video = screen.getByLabelText(/final reel preview/i);
    expect(video).toHaveAttribute("src", `/api/reel-director/${projectId}/preview?asset=final&v=current`);
    expect(video).toHaveAttribute("playsinline");
  });
});
