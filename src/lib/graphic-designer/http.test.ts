import { describe, expect, it } from "vitest";
import { canManageGraphicDesign, graphicAssetResponse, revisionInputSchema, revisionPayload } from "./http";

const assetId = "9d914b64-5a9e-4f6e-a114-63f31280206e";

describe("graphic designer HTTP boundaries", () => {
  it("allows only school managers to revise designs", () => {
    expect(canManageGraphicDesign("operator")).toBe(true);
    expect(canManageGraphicDesign("school_admin")).toBe(true);
    expect(canManageGraphicDesign("viewer")).toBe(false);
    expect(canManageGraphicDesign(null)).toBe(false);
  });

  it("validates revision input and keeps parent/version lineage", () => {
    expect(revisionInputSchema.safeParse({ sourceAssetId: assetId, instructions: "Make the heading larger" }).success).toBe(true);
    expect(revisionInputSchema.safeParse({ sourceAssetId: assetId, instructions: "x" }).success).toBe(false);
    expect(revisionPayload({ sourceAssetId: assetId, sourceVersion: 3, instructions: "Try blue" })).toEqual({
      parent_asset_id: assetId,
      version: 4,
      instructions: "Try blue",
    });
  });

  it("serves an authorised byte range as a private attachment", async () => {
    const response = graphicAssetResponse(
      new Request("https://anga.test/download", { headers: { range: "bytes=2-4" } }),
      new Uint8Array([0, 1, 2, 3, 4, 5]),
      "image/png",
      "School Poster.png",
    );
    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 2-4/6");
    expect(response.headers.get("content-disposition")).toContain("School-Poster.png");
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([2, 3, 4]);
  });

  it("rejects invalid or multiple ranges", () => {
    const response = graphicAssetResponse(
      new Request("https://anga.test/download", { headers: { range: "bytes=0-1,4-5" } }),
      new Uint8Array([0, 1, 2, 3, 4, 5]),
      "image/webp",
      "design.webp",
    );
    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe("bytes */6");
  });
});
