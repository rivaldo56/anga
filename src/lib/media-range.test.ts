import { describe, expect, it } from "vitest";
import { resolveByteRange } from "./media-range";

describe("media byte ranges", () => {
  it("resolves a normal browser range", () => {
    expect(resolveByteRange("bytes=100-299", 1_000)).toEqual({ start: 100, end: 299, length: 200 });
  });

  it("supports open-ended and suffix ranges", () => {
    expect(resolveByteRange("bytes=900-", 1_000)).toEqual({ start: 900, end: 999, length: 100 });
    expect(resolveByteRange("bytes=-100", 1_000)).toEqual({ start: 900, end: 999, length: 100 });
  });

  it("rejects malformed, multiple, and unsatisfiable ranges", () => {
    expect(resolveByteRange("items=0-10", 1_000)).toBeNull();
    expect(resolveByteRange("bytes=0-10,20-30", 1_000)).toBeNull();
    expect(resolveByteRange("bytes=1000-1100", 1_000)).toBeNull();
  });
});
