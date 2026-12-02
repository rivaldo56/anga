import { describe, expect, it } from "vitest";
import { detectImageMediaType, imageDimensions, validateGraphicAssetUrl } from "./image";

describe("graphic asset validation", () => {
  it("reads dimensions from a PNG header", () => {
    const bytes = new Uint8Array(24);
    bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
    new DataView(bytes.buffer).setUint32(16, 1080);
    new DataView(bytes.buffer).setUint32(20, 1350);
    expect(detectImageMediaType(bytes)).toBe("image/png");
    expect(imageDimensions(bytes, "image/png")).toEqual({ width: 1080, height: 1350 });
  });

  it("reads dimensions from JPEG headers with fill bytes and standalone markers", () => {
    const bytes = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // fill byte + APP0 (length 4)
      0xff, 0xd0, // RST0 standalone marker
      0xff, 0xc2, 0x00, 0x0b, 0x08, // SOF2 (progressive)
      0x04, 0x38, // height = 1080
      0x07, 0x80, // width = 1920
      0x03, 0x01, 0x11, 0x00,
    ]);
    expect(detectImageMediaType(bytes)).toBe("image/jpeg");
    expect(imageDimensions(bytes, "image/jpeg")).toEqual({ width: 1920, height: 1080 });
  });

  it("rejects unknown image bytes and unapproved remote hosts", () => {
    expect(detectImageMediaType(new Uint8Array(32))).toBeNull();
    expect(() => imageDimensions(new Uint8Array(32), "image/png")).toThrow(/image/i);
    expect(() => validateGraphicAssetUrl("http://cdn.muapi.ai/file.png", ["cdn.muapi.ai"])).toThrow(/url/i);
    expect(() => validateGraphicAssetUrl("https://attacker.example/file.png", ["cdn.muapi.ai"])).toThrow(/url/i);
    expect(validateGraphicAssetUrl("https://cdn.muapi.ai/file.png", ["cdn.muapi.ai"]).hostname).toBe("cdn.muapi.ai");
  });
});
