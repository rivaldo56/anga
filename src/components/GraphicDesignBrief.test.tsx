import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GraphicDesignBrief } from "./GraphicDesignBrief";

describe("GraphicDesignBrief", () => {
  afterEach(cleanup);

  it("collects a school-scoped brief without offering paid generation", () => {
    render(<GraphicDesignBrief schools={[{ id: crypto.randomUUID(), name: "Greenfield Academy" }]} action={vi.fn()} />);

    expect(screen.getByRole("combobox", { name: /school/i })).toHaveTextContent("Greenfield Academy");
    expect(screen.getByRole("textbox", { name: /project title/i })).toHaveAttribute("maxLength", "120");
    expect(screen.getByRole("textbox", { name: /^design brief/i })).toHaveAttribute("maxLength", "4000");
    expect(screen.getByRole("combobox", { name: /creation mode/i })).toHaveValue("builtin");
    expect(screen.getByRole("option", { name: /built-in template · free/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save design draft/i })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /generate/i })).not.toBeInTheDocument();
  });

  it("explains that a school is required when none are available", () => {
    render(<GraphicDesignBrief schools={[]} action={vi.fn()} />);

    expect(screen.getByRole("alert")).toHaveTextContent(/create a school/i);
    expect(screen.getByRole("button", { name: /save design draft/i })).toBeDisabled();
  });
});
