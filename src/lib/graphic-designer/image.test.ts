import { describe, expect, it } from "vitest";
import { imageDimensions, validateGraphicAssetUrl } from "./image";

describe("graphic asset validation", () => {
  it("reads dimensions from a PNG header", () => {
    const bytes = new Uint8Array(24);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    new DataView(bytes.buffer).setUint32(16, 1080);
    new DataView(bytes.buffer).setUint32(20, 1350);
    expect(imageDimensions(bytes, "image/png")).toEqual({ width: 1080, height: 1350 });
  });

  it("rejects unknown image bytes and unapproved remote hosts", () => {
    expect(() => imageDimensions(new Uint8Array(32), "image/png")).toThrow(/image/i);
    expect(() => validateGraphicAssetUrl("http://cdn.muapi.ai/file.png", ["cdn.muapi.ai"])).toThrow(/url/i);
    expect(() => validateGraphicAssetUrl("https://attacker.example/file.png", ["cdn.muapi.ai"])).toThrow(/url/i);
    expect(validateGraphicAssetUrl("https://cdn.muapi.ai/file.png", ["cdn.muapi.ai"]).hostname).toBe("cdn.muapi.ai");
  });
});
