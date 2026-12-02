"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createProductionManifest, createProjectInputSchema, productionManifestSchema } from "@/lib/reel-director/manifest";
import { ManifestProjectStore } from "@/lib/reel-director/project-store";
import { ArtifactStore } from "@/lib/reel-director/artifact-store";
import { createLocalStageHandlers } from "@/lib/reel-director/local-stages";
import { ReelPipeline } from "@/lib/reel-director/pipeline";
import { approveStage } from "@/lib/reel-director/state-machine";
import { createOpenCreativeProvider } from "@/lib/reel-director/providers/open-creative";
import { createOpenWeightSemanticJudge } from "@/lib/reel-director/semantic-quality";
import { OpenMediaWorker } from "@/lib/reel-director/workers/open-media";
import { OpenVisualQualityJudge } from "@/lib/reel-director/visual-quality";

export async function createReelProject(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  try {
    const input = createProjectInputSchema.parse({
      ownerId: user.id, title: formData.get("title"), topic: formData.get("topic"), targetAudience: formData.get("targetAudience"),
      targetDuration: Number(formData.get("targetDuration")), targetPlatform: formData.get("targetPlatform"), aspectRatio: formData.get("aspectRatio"),
      visualStyle: formData.get("visualStyle"), productionMode: formData.get("productionMode"), computeBudgetGpuMinutes: Number(formData.get("computeBudgetGpuMinutes")),
    });
    const manifest = createProductionManifest(input);
    await new ManifestProjectStore().save(manifest);
    redirect(`/reel-director/${manifest.projectId}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Reel project creation failed", { error: error instanceof Error ? error.message : "unknown" });
    redirect("/reel-director?error=The+project+could+not+be+created");
  }
}

const projectIdSchema = z.uuid();

async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return user;
}

async function runUntilGate(ownerId: string, projectId: string) {
  const projects = new ManifestProjectStore();
  const baseUrl = process.env.CONTENT_AI_BASE_URL;
  const model = process.env.CONTENT_AI_MODEL;
  const creativeProvider = baseUrl && model ? createOpenCreativeProvider({
    kind: "openai-compatible", baseUrl, model, apiKey: process.env.CONTENT_AI_API_KEY,
  }) : undefined;
  const semanticJudge = baseUrl && model ? createOpenWeightSemanticJudge({
    baseUrl, model, apiKey: process.env.CONTENT_AI_API_KEY,
  }) : undefined;
  const mediaWorker = process.env.OPEN_MEDIA_WORKER_URL ? new OpenMediaWorker({ baseUrl: process.env.OPEN_MEDIA_WORKER_URL, token: process.env.OPEN_MEDIA_WORKER_TOKEN }) : undefined;
  const visualJudge = process.env.OPEN_MEDIA_WORKER_URL ? new OpenVisualQualityJudge({ baseUrl: process.env.OPEN_MEDIA_WORKER_URL, token: process.env.OPEN_MEDIA_WORKER_TOKEN }) : undefined;
  const pipeline = new ReelPipeline(projects, new ArtifactStore(), createLocalStageHandlers({ creativeProvider, semanticJudge, mediaWorker, visualJudge }));
  let current = await projects.get(ownerId, projectId);
  if (!current) return;
  for (let index = 0; index < 20 && !["completed", "awaiting_approval", "cancelled"].includes(current.status); index += 1) current = await pipeline.runNext(ownerId, projectId);
}

export async function runReelPipeline(formData: FormData) {
  const user = await requireUser();
  const parsedProjectId = projectIdSchema.safeParse(formData.get("projectId"));
  if (!parsedProjectId.success) redirect("/reel-director?error=Invalid+project+reference");
  const projectId = parsedProjectId.data;
  try {
    await runUntilGate(user.id, projectId);
    revalidatePath(`/reel-director/${projectId}`);
    redirect(`/reel-director/${projectId}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Reel pipeline run failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    redirect(`/reel-director/${projectId}?error=${encodeURIComponent(error instanceof Error ? error.message : "The pipeline could not advance")}`);
  }
}

export async function approveAndRunReelPipeline(formData: FormData) {
  const user = await requireUser();
  const parsedProjectId = projectIdSchema.safeParse(formData.get("projectId"));
  if (!parsedProjectId.success) redirect("/reel-director?error=Invalid+project+reference");
  const projectId = parsedProjectId.data;
  try {
    const projects = new ManifestProjectStore();
    await projects.withLock(user.id, projectId, async () => {
      const current = await projects.get(user.id, projectId);
      if (!current) throw new Error("Project not found");
      const approved = approveStage(current, "user_approval");
      const storyboardChecksums = approved.assets
        .filter((asset) => asset.type === "storyboard")
        .map((asset) => asset.checksum)
        .filter((checksum): checksum is string => Boolean(checksum));
      await projects.save(productionManifestSchema.parse({
        ...approved,
        approvalRecords: [...approved.approvalRecords, {
          id: crypto.randomUUID(), stage: "user_approval", decision: "approved",
          actorId: user.id, decidedAt: new Date().toISOString(),
          note: "Storyboard approved in Reel Director", artifactChecksums: storyboardChecksums,
        }],
      }));
    });
    await runUntilGate(user.id, projectId);
    revalidatePath(`/reel-director/${projectId}`);
    redirect(`/reel-director/${projectId}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Reel approval failed", { projectId, error: error instanceof Error ? error.message : "unknown" });
    redirect(`/reel-director/${projectId}?error=${encodeURIComponent(error instanceof Error ? error.message : "The storyboard could not be approved")}`);
  }
}
