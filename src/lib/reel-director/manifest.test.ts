import { describe, expect, it } from "vitest";
import { createProductionManifest, productionManifestSchema } from "./manifest";

describe("AI Reel Director manifest", () => {
  it("creates a complete, resumable production manifest", () => {
    const manifest = createProductionManifest({
      ownerId: crypto.randomUUID(), title: "How rain forms", topic: "The water cycle",
      targetAudience: "Kenyan primary school parents", targetDuration: 45,
      targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "approval",
      computeBudgetGpuMinutes: 30,
    });

    expect(productionManifestSchema.parse(manifest)).toEqual(manifest);
    expect(manifest.productionStages.request.status).toBe("completed");
    expect(manifest.productionStages.research.status).toBe("pending");
    expect(manifest.shots).toEqual([]);
    expect(manifest.schemaVersion).toBe(2);
    expect(manifest.visualStyle).toBe("illustrated");
    expect(manifest.productionBrief).toBeNull();
    expect(manifest.computeBudget).toMatchObject({ maxGpuMinutes: 30, maxTextTokens: 100_000, maxCostUsd: 25 });
    expect(manifest.resourceUsage).toMatchObject({ gpuMinutes: 0, textTokens: 0, costUsd: 0 });
  });

  it("captures the selected school DNA and concept as an immutable production snapshot", () => {
    const schoolId = crypto.randomUUID();
    const conceptId = crypto.randomUUID();
    const dnaRevisionId = crypto.randomUUID();
    const capturedAt = new Date().toISOString();
    const manifest = createProductionManifest({
      ownerId: crypto.randomUUID(), title: "Science open day", topic: "Learning through experiments",
      targetAudience: "Families with children aged 8 to 12", targetDuration: 30,
      targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "approval",
      computeBudgetGpuMinutes: 20,
      productionBrief: {
        capturedAt,
        school: {
          schoolId, dnaRevisionId, dnaVersion: 3, name: "Anga Academy", slug: "anga-academy",
          description: "A practical learning community", logoUrl: "https://example.com/logo.png",
          brandProfile: { primaryColour: "#123456", communicationTone: "Warm and precise" },
          educationProfile: { curriculum: "CBC", ageGroups: "8-12" }, approvedClaims: ["CBC aligned"],
          forbiddenClaims: ["Guaranteed results"], brandAssetIds: [crypto.randomUUID()],
          consentConstraints: ["No identifiable learners without recorded consent"],
        },
        concept: {
          conceptId, trendAnalysisId: crypto.randomUUID(), title: "Try it yourself",
          description: "A short experiment-led tour", concept: { creativeHook: "Can a paper bridge hold a book?" },
        },
      },
    });

    expect(manifest.productionBrief?.school).toMatchObject({ schoolId, dnaRevisionId, dnaVersion: 3 });
    expect(manifest.productionBrief?.concept).toMatchObject({ conceptId, title: "Try it yourself" });
  });

  it("migrates stored v1 manifests without losing resumable state", () => {
    const current = createProductionManifest({
      ownerId: crypto.randomUUID(), title: "Legacy reel", topic: "School history", targetAudience: "Alumni",
      targetDuration: 30, targetPlatform: "facebook", aspectRatio: "9:16", productionMode: "approval", computeBudgetGpuMinutes: 12,
    });
    const withoutV2Fields = { ...current } as Record<string, unknown>;
    delete withoutV2Fields.productionBrief;
    delete withoutV2Fields.resourceUsage;
    delete withoutV2Fields.approvalRecords;
    const legacy = {
      ...withoutV2Fields,
      schemaVersion: 1,
      computeBudget: { maxGpuMinutes: 12, maxShotRetries: 3 },
    };

    const migrated = productionManifestSchema.parse(legacy);
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.productionBrief).toBeNull();
    expect(migrated.productionStages.research.status).toBe("pending");
    expect(migrated.computeBudget).toMatchObject({ maxGpuMinutes: 12, maxShotRetries: 3, maxCostUsd: 25 });
    expect(migrated.resourceUsage.providerUsage).toEqual([]);
  });

  it("rejects a partial production snapshot that could mix school context", () => {
    expect(() => createProductionManifest({
      ownerId: crypto.randomUUID(), title: "Unsafe brief", topic: "Admissions", targetAudience: "Parents",
      targetDuration: 30, targetPlatform: "instagram", aspectRatio: "9:16", productionMode: "approval", computeBudgetGpuMinutes: 10,
      productionBrief: { capturedAt: new Date().toISOString(), school: { schoolId: crypto.randomUUID() } } as never,
    })).toThrow();
  });
});
