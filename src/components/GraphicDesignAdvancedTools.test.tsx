import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GraphicDesignAdvancedTools } from "./GraphicDesignAdvancedTools";
import { graphicDesignCapabilities } from "@/lib/graphic-designer/capabilities";

describe("GraphicDesignAdvancedTools", () => {
  afterEach(cleanup);

  it("shows unavailable operations without allowing approval", () => {
    render(<GraphicDesignAdvancedTools capabilities={graphicDesignCapabilities()} action={vi.fn()} />);

    expect(screen.getAllByText(/provider is not configured/i)).toHaveLength(4);
    expect(screen.getAllByRole("button", { name: /unavailable/i })).toHaveLength(4);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("shows estimates and requires explicit approval for configured operations", () => {
    const action = vi.fn();
    render(<GraphicDesignAdvancedTools
      capabilities={graphicDesignCapabilities({ motion: { available: true, estimatedCredits: 12, estimatedCostUsd: 0.48 } })}
      action={action}
    />);

    expect(screen.getByText(/12 provider credits/i)).toBeInTheDocument();
    expect(screen.getByText(/estimated usd 0.48/i)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /approve the estimated provider usage/i })).toBeRequired();
    expect(screen.getByRole("button", { name: /approve and start motion/i })).toBeEnabled();
  });

  it("submits an explicit cancel intent without approval", () => {
    const action = vi.fn();
    render(<GraphicDesignAdvancedTools
      capabilities={graphicDesignCapabilities({ upscaling: { available: true } })}
      action={action}
    />);

    fireEvent.click(screen.getByRole("button", { name: /cancel upscaling/i }));
    expect(action).toHaveBeenCalledOnce();
    const formData = action.mock.calls[0]?.[0] as FormData;
    expect(formData.get("capabilityId")).toBe("upscaling");
    expect(formData.get("intent")).toBe("cancel");
  });
});
