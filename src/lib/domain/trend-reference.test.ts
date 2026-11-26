import { describe, expect, it } from "vitest";
import { canonicalizeSourceUrl, detectPlatform, parseTrendReferenceForm, trendReferenceInputSchema } from "./trend-reference";

describe("canonicalizeSourceUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=x",
    "https://youtu.be/dQw4w9WgXcQ?t=12",
    "https://youtube.com/shorts/dQw4w9WgXcQ",
  ])("normalizes YouTube variants", (url) => {
    expect(canonicalizeSourceUrl(url)).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("removes fragments and tracking parameters from web URLs", () => {
    expect(canonicalizeSourceUrl("https://example.com/lesson/?utm_campaign=a&topic=rain#part"))
      .toBe("https://example.com/lesson?topic=rain");
  });
});

describe("trendReferenceInputSchema", () => {
  const valid = { schoolId: crypto.randomUUID(), sourceUrl: "https://youtu.be/dQw4w9WgXcQ", title: "Why rain forms", category: "Science", ageGroup: "8-12", contentFormat: "Animation", subject: "Geography" };

  it("accepts explicit manual metadata without inventing metrics", () => {
    const value = trendReferenceInputSchema.parse(valid);
    expect(value.publicationDate).toBeNull();
    expect(value.engagementMetrics).toEqual({});
    expect(value.durationSeconds).toBeNull();
  });

  it("rejects unsafe URLs", () => {
    expect(() => trendReferenceInputSchema.parse({ ...valid, sourceUrl: "javascript:alert(1)" })).toThrow(/URL/i);
  });

  it("detects supported platforms conservatively", () => {
    expect(detectPlatform(valid.sourceUrl)).toBe("youtube");
    expect(detectPlatform("https://www.tiktok.com/@school/video/1")).toBe("tiktok");
    expect(detectPlatform("https://instagram.com/p/example")).toBe("instagram");
    expect(detectPlatform("https://m.facebook.com/watch/1")).toBe("facebook");
    expect(detectPlatform("https://school.example.org/post")).toBe("web");
  });

  it("parses optional duration and only supplied engagement metrics", () => {
    const form = new FormData();
    Object.entries({ schoolId: valid.schoolId, sourceUrl: valid.sourceUrl, title: valid.title, category: valid.category, durationSeconds: "45", views: "1200", likes: "", comments: "18" })
      .forEach(([key, value]) => form.set(key, value));
    const parsed = parseTrendReferenceForm(form);
    expect(parsed.durationSeconds).toBe(45);
    expect(parsed.engagementMetrics).toEqual({ views: 1200, comments: 18 });
  });
});
