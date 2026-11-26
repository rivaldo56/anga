import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StageProgress } from "./StageProgress";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

describe("StageProgress", () => {
  it("shows an accessible loader and honest countdown while work is running", () => {
    render(<StageProgress stage="research" status="running" startedAt="2026-11-21T09:00:00.000Z" estimatedSeconds={120} nowMs={Date.parse("2026-11-21T09:00:30.000Z")} />);
    expect(screen.getByRole("progressbar", { name: /research progress/i })).toBeInTheDocument();
    expect(screen.getByText(/about 1m 30s remaining/i)).toBeInTheDocument();
    expect(screen.getByText(/estimate, not a guarantee/i)).toBeInTheDocument();
  });

  it("does not pretend a pending stage is processing", () => {
    render(<StageProgress stage="research" status="pending" startedAt={null} estimatedSeconds={120} nowMs={Date.now()} />);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByText(/not started/i)).toBeInTheDocument();
  });

  it("stays informative instead of showing a negative countdown", () => {
    render(<StageProgress stage="research" status="running" startedAt="2026-11-21T09:00:00.000Z" estimatedSeconds={60} nowMs={Date.parse("2026-11-21T09:02:00.000Z")} />);
    expect(screen.getByText(/taking longer than estimated/i)).toBeInTheDocument();
  });

  it("explains why a stage was skipped", () => {
    render(<StageProgress stage="gpu_preflight" status="skipped" startedAt={null} estimatedSeconds={30} skipReason="cpu_template_route_does_not_require_gpu" />);
    expect(screen.getByText(/cpu template route; colab gpu was not required/i)).toBeInTheDocument();
  });
});
