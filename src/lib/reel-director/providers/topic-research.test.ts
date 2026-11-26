import { describe, expect, it, vi } from "vitest";
import { MediaWikiResearchProvider, ResearchUnavailableError } from "./topic-research";

describe("MediaWikiResearchProvider", () => {
  it("returns a cited plain-text research result", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [{ title: "Rain" }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [{ title: "Rain", extract: "Rain is water droplets that fall from clouds." }] } }), { status: 200 }));

    const result = await new MediaWikiResearchProvider(fetcher).research("How rain forms");

    expect(result.sources[0]).toMatchObject({ title: "Rain", url: "https://en.wikipedia.org/wiki/Rain" });
    expect(result.summary).toContain("water droplets");
    expect(result.confidence).toBe("single_source");
  });

  it("fails honestly when no source is available", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ query: { search: [] } }), { status: 200 }));
    await expect(new MediaWikiResearchProvider(fetcher).research("unknown topic")).rejects.toBeInstanceOf(ResearchUnavailableError);
  });

  it("rejects an attractive but irrelevant first result and selects the exact educational topic", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [{ title: "Heavy Rain" }, { title: "Rain" }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [
        { title: "Heavy Rain", extract: "Heavy Rain is an action adventure video game about a serial killer." },
        { title: "Rain", extract: "Rain forms when atmospheric water vapour condenses into droplets in clouds and falls under gravity." },
      ] } }), { status: 200 }));
    const result = await new MediaWikiResearchProvider(fetcher).research("Explain how rain forms for children");
    expect(result.sources[0].title).toBe("Rain");
    expect(result.summary).toContain("water vapour");
  });

  it("retries a transient provider failure before failing the Research stage", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response("temporarily unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [{ title: "Rain" }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [{ title: "Rain", extract: "Rain forms when water vapour condenses into cloud droplets." }] } }), { status: 200 }));

    const result = await new MediaWikiResearchProvider(fetcher, 15_000, 3, 0).research("How rain forms");

    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.sources[0].title).toBe("Rain");
  });

  it("searches the educational subject instead of question filler words", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [{ title: "Lunar phase" }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [{ title: "Lunar phase", extract: "A lunar phase is the apparent shape of the Moon as sunlight and viewing geometry change." }] } }), { status: 200 }));

    await new MediaWikiResearchProvider(fetcher).research("Explain why we have phases of the moon");

    const requested = new URL(String(fetcher.mock.calls[0][0]));
    expect(requested.searchParams.get("srsearch")).toBe("lunar phase Moon sunlight Earth");
  });

  it("refuses to build a script from an unrelated source", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { search: [{ title: "Fermi paradox" }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [{ title: "Fermi paradox", extract: "A question about extraterrestrial civilizations and the lack of evidence for aliens." }] } }), { status: 200 }));

    await expect(new MediaWikiResearchProvider(fetcher).research("Explain why we have phases of the moon"))
      .rejects.toThrow(/relevant source/i);
  });
});
