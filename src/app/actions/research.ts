"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { canonicalizeSourceUrl, detectPlatform, parseTrendReferenceForm } from "@/lib/domain/trend-reference";
import { analysisOutputSchema, calculateOpportunityScore } from "@/lib/domain/trend-analysis";
import { conceptGenerationRequestSchema } from "@/lib/domain/content-concept";
import { createContentIntelligenceProvider, ProviderConfigurationError, type ReferenceContext } from "@/lib/ai/content-intelligence";

function safeMessage(error: unknown): string {
  if (error instanceof ProviderConfigurationError) return error.message;
  if (error instanceof ZodError) return error.issues[0]?.message ?? "The supplied information is invalid";
  return "The request could not be completed";
}

export async function createTrendReference(formData: FormData) {
  try {
    const input = parseTrendReferenceForm(formData);
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");
    const { data, error } = await supabase.rpc("create_trend_reference", { reference_input: {
      school_id: input.schoolId, source_url: input.sourceUrl, canonical_url: canonicalizeSourceUrl(input.sourceUrl), platform: detectPlatform(input.sourceUrl),
      title: input.title, creator_name: input.creatorName, description: input.description, thumbnail_url: input.thumbnailUrl || null,
      publication_date: input.publicationDate, category: input.category, age_group: input.ageGroup, content_format: input.contentFormat,
      duration_seconds: input.durationSeconds, subject: input.subject, topic: input.topic, engagement_metrics: input.engagementMetrics,
    } });
    if (error) {
      console.error("Reference creation failed", { code: error.code, details: error.details });
      const message = error.code === "23505" ? "This reference is already saved for that school" : error.code === "42501" ? "You are not authorised to add research for that school" : "The reference could not be saved";
      redirect(`/research/new?error=${encodeURIComponent(message)}`);
    }
    revalidatePath("/research"); redirect(`/research/${data}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    redirect(`/research/new?error=${encodeURIComponent(safeMessage(error))}`);
  }
}

function toReferenceContext(reference: Record<string, unknown>): ReferenceContext {
  return {
    title: String(reference.title), description: String(reference.description ?? ""), platform: String(reference.platform), category: String(reference.category),
    ageGroup: String(reference.age_group ?? ""), contentFormat: String(reference.content_format ?? ""), subject: String(reference.subject ?? ""), topic: String(reference.topic ?? ""),
    publicationDate: reference.publication_date ? String(reference.publication_date) : null,
    durationSeconds: reference.duration_seconds ? Number(reference.duration_seconds) : null,
    engagementMetrics: (reference.engagement_metrics ?? {}) as Record<string, number>,
  };
}

export async function analyzeTrendReference(referenceId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: reference } = await supabase.from("trend_references").select("*").eq("id", referenceId).single();
  if (!reference) redirect("/research?error=Reference+not+found");
  let provider;
  let admin;
  try {
    provider = createContentIntelligenceProvider();
    admin = createSupabaseAdminClient();
  } catch (error) {
    redirect(`/research/${referenceId}?error=${encodeURIComponent(safeMessage(error))}`);
  }
  const { data: analysisId, error: startError } = await supabase.rpc("start_trend_analysis", { target_reference_id: referenceId });
  if (startError || !analysisId) redirect(`/research/${referenceId}?error=Analysis+could+not+start`);
  try {
    const context = toReferenceContext(reference);
    const generated = await provider.analyzeReference(context);
    const report = analysisOutputSchema.parse({ ...generated, observedEvidence: {
      title: context.title, description: context.description || null, publicationDate: context.publicationDate,
      durationSeconds: context.durationSeconds, engagementSignals: context.engagementMetrics,
    } });
    calculateOpportunityScore(report.scores);
    const { error } = await admin.rpc("complete_trend_analysis", { target_analysis_id: analysisId, report, provider_name: provider.name, model_name: provider.model, actor_user_id: user.id });
    if (error) throw error;
    revalidatePath(`/research/${referenceId}`); redirect(`/research/${referenceId}`);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Analysis generation failed", { error: error instanceof Error ? error.message : "unknown" });
    await admin.rpc("fail_trend_analysis", { target_analysis_id: analysisId, safe_error_code: error instanceof ProviderConfigurationError ? "provider_not_configured" : "generation_failed", actor_user_id: user.id });
    redirect(`/research/${referenceId}?error=${encodeURIComponent(safeMessage(error))}`);
  }
}

export async function generateConcepts(analysisId: string, formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  let request;
  try {
    request = conceptGenerationRequestSchema.parse({ analysisId, schoolId: formData.get("schoolId"), targetAudience: formData.get("targetAudience"), category: formData.get("category"), educationalObjective: formData.get("educationalObjective"), platform: formData.get("platform"), contentFormat: formData.get("contentFormat") });
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    redirect(`/research?error=${encodeURIComponent(safeMessage(error))}`);
  }
  const [{ data: analysis }, { data: school }] = await Promise.all([
    supabase.from("trend_analyses").select("*, trend_references(*)").eq("id", analysisId).eq("status", "completed").single(),
    supabase.from("schools").select("name,description,brand_profile,contact_information,education_profile").eq("id", request.schoolId).single(),
  ]);
  if (!analysis || !school || analysis.school_id !== request.schoolId) redirect(`/research?error=The+analysis+and+school+do+not+match`);
  try {
    const provider = createContentIntelligenceProvider();
    const admin = createSupabaseAdminClient();
    const reference = toReferenceContext(analysis.trend_references as Record<string, unknown>);
    const report = analysisOutputSchema.parse({ observedEvidence: analysis.observed_evidence, interpretation: analysis.ai_interpretation, risks: analysis.risks, scores: analysis.score_breakdown });
    const output = await provider.generateConcepts(reference, report, { name: school.name, description: school.description, brandProfile: school.brand_profile as Record<string, unknown>, contactInformation: school.contact_information as Record<string, unknown>, educationProfile: school.education_profile as Record<string, unknown> }, request);
    const { error } = await admin.rpc("save_three_concepts", { target_analysis_id: analysisId, concepts: output.concepts, actor_user_id: user.id });
    if (error) throw error;
    revalidatePath("/studio"); redirect("/studio");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Concept generation failed", { error: error instanceof Error ? error.message : "unknown" });
    redirect(`/research/${analysis.trend_reference_id}?error=${encodeURIComponent(safeMessage(error))}`);
  }
}
