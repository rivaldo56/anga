import fs from "node:fs";
import path from "node:path";
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type Content,
  type FunctionCall,
  type FunctionDeclaration,
  type GenerateContentParameters,
  type Part,
} from "@google/genai";
import { z } from "zod";
import type { SchoolDesignDNA } from "@/lib/domain/graphic-design";
import {
  canvasDocumentSchema,
  createSchoolCanvasDocument,
  reconcileCanvasLogo,
  type CanvasDocument,
  type CanvasElement,
  type CanvasImageElement,
  type SchoolCanvasTemplateInput,
} from "./canvas";
import type {
  AgentClarifyingOptionGroup,
  AgentClarifyingPrompt,
  AgentThoughtCategory,
  AgentThoughtStep,
  PastCampaignMemoryItem,
} from "./agent-memory";
import { detectImageMediaType, imageDimensions, type SupportedGraphicImageType } from "./image";
import type { GraphicDesignPlan } from "./plan";
import {
  CURATED_SCHOOL_PHOTOS,
  GRAPHIC_DESIGN_STYLES,
  GRAPHIC_DESIGN_TEMPLATES,
  type GraphicDesignStyleId,
} from "./templates";

export type GeminiModelClient = Pick<GoogleGenAI, "models">;

export class GeminiAgentError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "GeminiAgentError";
  }
}

const PLACEHOLDER_GEMINI_KEYS = new Set(["MY_GEMINI_API_KEY", "YOUR_GEMINI_API_KEY"]);

function readEnvLocalGeminiKey(): string | undefined {
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;
      if (trimmed.slice(0, eqIndex).trim() !== "GEMINI_API_KEY") continue;
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1).trim();
      }
      if (value && !PLACEHOLDER_GEMINI_KEYS.has(value.toUpperCase())) {
        return value;
      }
    }
  } catch {
    // .env.local may not exist in all environments
  }
  return undefined;
}

export function resolveGeminiApiKey(): string | undefined {
  const envKey = process.env.GEMINI_API_KEY?.trim();
  if (envKey && !PLACEHOLDER_GEMINI_KEYS.has(envKey.toUpperCase())) {
    return envKey;
  }
  return readEnvLocalGeminiKey();
}

export function isGeminiConfigured(): boolean {
  return Boolean(resolveGeminiApiKey());
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new GeminiAgentError(
      "GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets or .env.local.",
      503,
      "MISSING_API_KEY",
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const TEXT_ATTEMPT_TIMEOUT_MS = 18_000;
const IMAGE_ATTEMPT_TIMEOUT_MS = 35_000;

function isTransientOverload(error: unknown): boolean {
  const status =
    typeof error === "object" && error !== null && "status" in error && typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  const rawMessage = error instanceof Error ? error.message : String(error ?? "");
  return (
    status === 503 ||
    status === 500 ||
    status === 504 ||
    status === 408 ||
    /UNAVAILABLE|high demand|overloaded|timed out|timeout|DEADLINE_EXCEEDED/i.test(rawMessage)
  );
}

function sleepMs(ms: number, signal?: AbortSignal) {
  if (signal?.aborted) {
    return Promise.reject(new GeminiAgentError("Request cancelled.", 499, "ABORTED"));
  }
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new GeminiAgentError("Request cancelled.", 499, "ABORTED"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function withoutThinkingConfig(config: GenerateContentParameters["config"]): GenerateContentParameters["config"] {
  if (!config || !("thinkingConfig" in config)) return config;
  const rest = { ...config };
  delete rest.thinkingConfig;
  return rest;
}

async function generateContentWithTimeout(
  ai: GeminiModelClient,
  params: GenerateContentParameters,
  timeoutMs: number,
  parentSignal?: AbortSignal,
) {
  if (parentSignal?.aborted) {
    throw new GeminiAgentError("Request cancelled.", 499, "ABORTED");
  }
  const attemptController = new AbortController();
  let timedOut = false;
  const onParentAbort = () => attemptController.abort();
  parentSignal?.addEventListener("abort", onParentAbort, { once: true });

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    attemptController.abort();
  }, timeoutMs);

  const timeoutPromise = new Promise<never>((_, reject) => {
    attemptController.signal.addEventListener(
      "abort",
      () => {
        if (parentSignal?.aborted && !timedOut) {
          reject(new GeminiAgentError("Request cancelled.", 499, "ABORTED"));
        } else {
          reject(Object.assign(new Error("Gemini model response timed out."), { status: 504 }));
        }
      },
      { once: true },
    );
  });

  try {
    const requestParams: GenerateContentParameters = {
      ...params,
      config: {
        ...(params.config ?? {}),
        abortSignal: attemptController.signal,
      },
    };
    return await Promise.race([ai.models.generateContent(requestParams), timeoutPromise]);
  } finally {
    clearTimeout(timeoutHandle);
    parentSignal?.removeEventListener("abort", onParentAbort);
  }
}

async function generateWithTextModelFallback(
  ai: GeminiModelClient,
  params: Omit<GenerateContentParameters, "model">,
  options?: {
    signal?: AbortSignal;
    onStatus?: (label: string) => void | Promise<void>;
  },
) {
  const attempts: Array<{ model: string; delayBeforeMs: number; stripThinking: boolean; label: string }> = [
    { model: "gemini-4-hydrogen", delayBeforeMs: 0, stripThinking: false, label: "Reasoning through School DNA & brief…" },
    { model: "gemini-4-hydrogen", delayBeforeMs: 350, stripThinking: false, label: "Model busy — retrying design reasoning…" },
    { model: "gemini-3.1-flash-lite", delayBeforeMs: 200, stripThinking: true, label: "Switching to fast Gemini fallback model…" },
    { model: "gemini-3.1-flash-lite", delayBeforeMs: 700, stripThinking: true, label: "Retrying with fast Gemini fallback…" },
    { model: "gemini-4-hydrogen", delayBeforeMs: 1100, stripThinking: false, label: "Final retry on Gemini studio model…" },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (options?.signal?.aborted) {
      throw new GeminiAgentError("Request cancelled.", 499, "ABORTED");
    }
    if (attempt.delayBeforeMs > 0) {
      if (options?.onStatus) {
        await options.onStatus(attempt.label);
      }
      await sleepMs(attempt.delayBeforeMs, options?.signal);
    }
    try {
      const nextParams = attempt.stripThinking
        ? { ...params, config: withoutThinkingConfig(params.config) }
        : params;
      return await generateContentWithTimeout(
        ai,
        { ...nextParams, model: attempt.model },
        TEXT_ATTEMPT_TIMEOUT_MS,
        options?.signal,
      );
    } catch (error) {
      lastError = error;
      if (error instanceof GeminiAgentError && error.code === "ABORTED") {
        throw error;
      }
      if (!isTransientOverload(error)) {
        throw error;
      }
    }
  }
  throw lastError;
}

function mapGeminiError(error: unknown, context: "text" | "image"): GeminiAgentError {
  if (error instanceof GeminiAgentError) return error;
  const rawMessage = error instanceof Error ? error.message : String(error ?? "");
  const status =
    typeof error === "object" && error !== null && "status" in error && typeof (error as { status: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;

  if (status === 400 || status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED|api key/i.test(rawMessage)) {
    if (context === "image") {
      return new GeminiAgentError(
        "AI image generation could not authorize with the current Gemini API key. Layout edits, copywriting, and uploaded photo composition stay available on your free key.",
        403,
        "IMAGE_PERMISSION_DENIED",
      );
    }
    return new GeminiAgentError(
      "The Gemini API key could not be verified. Check GEMINI_API_KEY in Settings > Secrets or .env.local.",
      403,
      "API_KEY_INVALID",
    );
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    if (context === "image") {
      return new GeminiAgentError(
        "AI image generation requires a billing-enabled Gemini API key or exceeded current quota. You can still upload your own school photos and let the agent compose around them.",
        429,
        "IMAGE_QUOTA_EXCEEDED",
      );
    }
    return new GeminiAgentError(
      "Gemini request limit reached. Wait a moment and try again.",
      429,
      "RATE_LIMITED",
    );
  }

  if (isTransientOverload(error)) {
    return new GeminiAgentError(
      "Gemini took too long or is busy due to high demand. Wait a moment and click Retry.",
      503,
      "SERVICE_UNAVAILABLE",
    );
  }

  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return new GeminiAgentError("The Gemini model endpoint was not found.", 502, "MODEL_NOT_FOUND");
  }

  return new GeminiAgentError(
    context === "image"
      ? "The Gemini image generator could not finish this visual."
      : "The Graphic Designer agent could not finish this request.",
    502,
    "UPSTREAM_ERROR",
  );
}

const STYLE_IDS = GRAPHIC_DESIGN_STYLES.map((style) => style.id);
const STYLE_SET = new Set<string>(STYLE_IDS);

export type GeminiDesignPlan = GraphicDesignPlan & {
  creativeDirection?: {
    templateStyle: GraphicDesignStyleId;
    headline: string;
    subcopy: string;
    cta: string;
    imagePrompt?: string;
  };
};

const STUDIO_TIME_ZONE = "Africa/Nairobi";

const MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

type StudioDateContext = {
  now: Date;
  todayIso: string;
  todayReadable: string;
  todayUtcMs: number;
};

function getStudioDateContext(nowInput?: Date): StudioDateContext {
  const now = nowInput && !Number.isNaN(nowInput.getTime()) ? nowInput : new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === "month")?.value ?? now.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === "day")?.value ?? now.getUTCDate());
  const todayIso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const todayReadable = new Intl.DateTimeFormat("en-GB", {
    timeZone: STUDIO_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  return {
    now,
    todayIso,
    todayReadable,
    todayUtcMs: Date.UTC(year, month - 1, day),
  };
}

function extractExplicitDatesUtcMs(text: string): number[] {
  const found: number[] = [];
  const pushValidDate = (year: number, monthIndex: number, day: number) => {
    if (year < 1900 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return;
    const candidate = new Date(Date.UTC(year, monthIndex, day));
    if (
      candidate.getUTCFullYear() === year &&
      candidate.getUTCMonth() === monthIndex &&
      candidate.getUTCDate() === day
    ) {
      found.push(candidate.getTime());
    }
  };

  for (const match of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
    pushValidDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  for (const match of text.matchAll(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/g)) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    if (second > 12 && first <= 12) {
      pushValidDate(year, first - 1, second);
    } else {
      pushValidDate(year, second - 1, first);
    }
  }
  const monthPattern = Object.keys(MONTH_INDEX_MAP).join("|");
  const dmyRegex = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})\\.?\\s*,?\\s*(\\d{4})\\b`, "gi");
  for (const match of text.matchAll(dmyRegex)) {
    const monthIndex = MONTH_INDEX_MAP[match[2].toLowerCase()];
    if (monthIndex !== undefined) {
      pushValidDate(Number(match[3]), monthIndex, Number(match[1]));
    }
  }
  const mdyRegex = new RegExp(`\\b(${monthPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})\\b`, "gi");
  for (const match of text.matchAll(mdyRegex)) {
    const monthIndex = MONTH_INDEX_MAP[match[1].toLowerCase()];
    if (monthIndex !== undefined) {
      pushValidDate(Number(match[3]), monthIndex, Number(match[2]));
    }
  }
  return found;
}

function buildUpcomingDateSuggestions(dateCtx: StudioDateContext): string[] {
  return [14, 21, 28].map((offsetDays) => {
    const future = new Date(dateCtx.todayUtcMs + offsetDays * 86_400_000);
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(future);
  });
}

function sanitizeContactOption(option: string, templateContext?: AgentTemplateContext): string {
  let next = option;
  if (templateContext?.contactEmail) {
    const expectedEmail = templateContext.contactEmail.trim();
    next = next.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, (matched) =>
      matched.toLowerCase() === expectedEmail.toLowerCase() ? matched : expectedEmail,
    );
  }
  if (templateContext?.websiteUrl) {
    const expectedWebsite = templateContext.websiteUrl.trim();
    next = next.replace(
      /(?:https?:\/\/[^\s,]+|www\.[^\s,]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|school|ac\.ke|sc\.ke|co\.ke)\b(?:\/[^\s,]*)?)/gi,
      (matched) => {
        if (matched.includes("@")) return matched;
        const normMatched = matched.replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
        const normExpected = expectedWebsite.replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
        return normMatched === normExpected ? matched : expectedWebsite;
      },
    );
  }
  if (templateContext?.contactPhone) {
    const expectedPhone = templateContext.contactPhone.trim();
    const expectedDigits = expectedPhone.replace(/\D/g, "");
    next = next.replace(/(?:\+?\d[\d\s()-]{6,}\d)/g, (matched) => {
      if (/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/.test(matched)) {
        return matched;
      }
      const digits = matched.replace(/\D/g, "");
      if (digits.length < 8) return matched;
      return digits === expectedDigits ? matched : expectedPhone;
    });
  }
  return next;
}

export async function createGeminiDesignPlan(
  input: {
    title: string;
    deliverable: (typeof GRAPHIC_DESIGN_TEMPLATES)[number]["id"];
    brief: string;
    copyText: string;
    schoolDnaSnapshot: SchoolDesignDNA;
  },
  clientOverride?: GeminiModelClient,
  options?: { now?: Date },
): Promise<GeminiDesignPlan> {
  const ai = clientOverride ?? createGeminiClient();
  const dateCtx = getStudioDateContext(options?.now);
  const templateMeta = GRAPHIC_DESIGN_TEMPLATES.find((item) => item.id === input.deliverable) ?? GRAPHIC_DESIGN_TEMPLATES[0];
  const styleSummary = GRAPHIC_DESIGN_STYLES.map((s) => `${s.id} (${s.category}): ${s.name} — ${s.tagline}`).join("\n");

  const prompt = [
    `Current Date (Today): ${dateCtx.todayReadable} (${dateCtx.todayIso})`,
    `School Name: ${input.schoolDnaSnapshot.schoolName}`,
    input.schoolDnaSnapshot.claims.description ? `School Description: ${input.schoolDnaSnapshot.claims.description}` : "",
    `Campaign Title: ${input.title}`,
    `Deliverable Format: ${templateMeta.label} (${templateMeta.width}x${templateMeta.height})`,
    `Primary Colour: ${input.schoolDnaSnapshot.visualStyle.primaryColour ?? "#0d4a3a"}`,
    `Secondary Colour: ${input.schoolDnaSnapshot.visualStyle.secondaryColour ?? "#e8a838"}`,
    `Typography: ${input.schoolDnaSnapshot.visualStyle.typography ?? "Poppins"}`,
    `Communication Tone: ${input.schoolDnaSnapshot.audience.communicationTone ?? "Warm, credible, inspiring"}`,
    `Audience: ${input.schoolDnaSnapshot.audience.targetParentDemographic ?? "Parents and guardians"}`,
    input.schoolDnaSnapshot.audience.contentPreferences ? `Content Preferences: ${input.schoolDnaSnapshot.audience.contentPreferences}` : "",
    input.schoolDnaSnapshot.education.curriculum ? `Curriculum: ${input.schoolDnaSnapshot.education.curriculum}` : "",
    input.schoolDnaSnapshot.claims.location ? `Location: ${input.schoolDnaSnapshot.claims.location}` : "",
    `Design Brief: ${input.brief}`,
    input.copyText ? `Required Exact Copy: ${input.copyText}` : "",
    "",
    "Available Template Styles:",
    styleSummary,
  ]
    .filter(Boolean)
    .join("\n");

  let responseText: string | undefined;
  try {
    const response = await generateWithTextModelFallback(ai, {
      contents: prompt,
      config: {
        systemInstruction:
          `You are Anga's lead school graphic designer. Today is ${dateCtx.todayReadable} (${dateCtx.todayIso}). Propose a concise, high-conversion creative plan tailored to the school's DNA and brief. Any date or deadline you suggest must be strictly after ${dateCtx.todayIso}. Choose the best matching templateStyle ID from the provided list, craft a punchy headline (<= 48 chars), concise subcopy (<= 100 chars), clear CTA (<= 24 chars), optional custom hero image prompt, and 3-4 practical design notes.`,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "Short creative plan title." },
            recommendedStyle: {
              type: Type.STRING,
              enum: STYLE_IDS,
              description: "Best templateStyle ID from the provided template styles.",
            },
            headline: { type: Type.STRING, description: "Primary poster headline, max 48 characters." },
            subcopy: { type: Type.STRING, description: "Supporting body sentence, max 100 characters." },
            cta: { type: Type.STRING, description: "Call to action label, max 24 characters." },
            imagePrompt: {
              type: Type.STRING,
              description: "Optional custom photography or illustration prompt if a visual would elevate the design.",
            },
            notes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "3 concise creative rationale notes covering hierarchy, color contrast, and imagery.",
            },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  tool: { type: Type.STRING },
                },
                required: ["id", "label", "tool"],
              },
            },
          },
          required: ["title", "recommendedStyle", "headline", "subcopy", "cta", "notes", "steps"],
        },
      },
    });
    responseText = response.text;
  } catch (error) {
    throw mapGeminiError(error, "text");
  }

  const parsedRaw = z
    .object({
      title: z.string().trim().min(2).max(200),
      recommendedStyle: z.string().trim(),
      headline: z.string().trim().min(1).max(120),
      subcopy: z.string().trim().max(240),
      cta: z.string().trim().min(1).max(60),
      imagePrompt: z.string().trim().max(400).optional(),
      notes: z.array(z.string().trim().min(1).max(400)).min(1).max(8),
      steps: z
        .array(
          z.object({
            id: z.string().trim().min(1).max(60),
            label: z.string().trim().min(1).max(160),
            tool: z.string().trim().min(1).max(80),
          }),
        )
        .min(1)
        .max(10),
    })
    .safeParse(JSON.parse(responseText || "{}"));

  if (!parsedRaw.success) {
    throw new GeminiAgentError("Gemini returned an unexpected design plan format.", 502, "INVALID_PLAN");
  }

  const styleId: GraphicDesignStyleId = STYLE_SET.has(parsedRaw.data.recommendedStyle)
    ? (parsedRaw.data.recommendedStyle as GraphicDesignStyleId)
    : "campus_prospectus";

  const nodes = parsedRaw.data.steps.map((step, index) => ({
    id: step.id.replace(/[^a-z0-9_-]/gi, "_") || `step_${index + 1}`,
    tool: step.tool,
    label: step.label,
    dependsOn: index === 0 ? [] : [parsedRaw.data.steps[index - 1].id.replace(/[^a-z0-9_-]/gi, "_") || `step_${index}`],
    estimatedCredits: 0,
  }));

  return {
    title: parsedRaw.data.title,
    totalCredits: 0,
    nodes,
    notes: [
      `Recommended layout: ${GRAPHIC_DESIGN_STYLES.find((s) => s.id === styleId)?.name ?? styleId}.`,
      ...parsedRaw.data.notes,
    ],
    creativeDirection: {
      templateStyle: styleId,
      headline: parsedRaw.data.headline,
      subcopy: parsedRaw.data.subcopy,
      cta: parsedRaw.data.cta,
      imagePrompt: parsedRaw.data.imagePrompt,
    },
  };
}

export async function generateGeminiImageAsset(
  input: {
    prompt: string;
    aspectRatio?: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
    highResolution?: boolean;
    sourceImage?: { data: string; mimeType: string };
  },
  clientOverride?: GeminiModelClient,
): Promise<{ bytes: Uint8Array; mediaType: SupportedGraphicImageType; width: number; height: number }> {
  const ai = clientOverride ?? createGeminiClient();
  const model = input.highResolution ? "gemini-nano-banana-2.1" : "gemini-3.1-flash-lite-image";
  const parts: Part[] = [];
  if (input.sourceImage) {
    parts.push({
      inlineData: {
        data: input.sourceImage.data,
        mimeType: input.sourceImage.mimeType,
      },
    });
  }
  parts.push({ text: input.prompt });

  try {
    const response = await generateContentWithTimeout(
      ai,
      {
        model,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: input.aspectRatio ?? "4:3",
            ...(input.highResolution ? { imageSize: "2K" } : {}),
          },
        },
      },
      IMAGE_ATTEMPT_TIMEOUT_MS,
    );

    const responseParts = response.candidates?.[0]?.content?.parts ?? [];
    for (const part of responseParts) {
      if (part.inlineData?.data) {
        const bytes = new Uint8Array(Buffer.from(part.inlineData.data, "base64"));
        const mediaType = detectImageMediaType(bytes);
        if (!mediaType) {
          throw new GeminiAgentError("Generated image returned an unsupported format.", 502, "UNSUPPORTED_IMAGE");
        }
        const dimensions = imageDimensions(bytes, mediaType);
        return { bytes, mediaType, ...dimensions };
      }
    }
    throw new GeminiAgentError("Gemini did not return an image for that prompt.", 502, "NO_IMAGE_RETURNED");
  } catch (error) {
    throw mapGeminiError(error, "image");
  }
}

export type AgentVisualAttachment = {
  kind: "canvas_preview" | "photo";
  label: string;
  src?: string;
  mimeType: string;
  base64: string;
};

export type AgentGeneratedAsset = {
  id: string;
  src: string;
  alt: string;
  type: "image";
};

export type AgentChatTurn = {
  role: "user" | "assistant";
  text: string;
};

export type AgentTemplateContext = Omit<SchoolCanvasTemplateInput, "width" | "height" | "templateStyle"> & {
  schoolDescription?: string | null;
  communicationTone?: string | null;
  targetParentDemographic?: string | null;
  contentPreferences?: string | null;
  philosophy?: string | null;
  deliverableLabel?: string | null;
};

export type {
  AgentClarifyingOptionGroup,
  AgentClarifyingPrompt,
  AgentThoughtCategory,
  AgentThoughtStep,
  PastCampaignMemoryItem,
};

export type AgentProgressEvent =
  | { type: "thought"; step: AgentThoughtStep }
  | { type: "tool"; label: string }
  | { type: "clarifying"; clarifyingPrompt: AgentClarifyingPrompt; reply: string }
  | { type: "result"; payload: RunAgentTurnResult }
  | { type: "error"; error: string; code?: string };

export type RunAgentTurnInput = {
  prompt: string;
  history: AgentChatTurn[];
  document: CanvasDocument;
  templateContext?: AgentTemplateContext;
  availablePhotos?: Array<{ src: string; alt: string; source: "uploaded" | "curated" }>;
  visualAttachments?: AgentVisualAttachment[];
  pastCampaignMemory?: PastCampaignMemoryItem[];
};

export type RunAgentTurnResult = {
  reply: string;
  document: CanvasDocument;
  documentChanged: boolean;
  generatedAssets: AgentGeneratedAsset[];
  appliedTools: string[];
  thoughtSteps: AgentThoughtStep[];
  clarifyingPrompt?: AgentClarifyingPrompt;
};

const agentTools: FunctionDeclaration[] = [
  {
    name: "record_design_thinking",
    description:
      "Record one visible step of your internal creative assessment BEFORE asking clarifying questions, generating an image, or composing a layout. Emit 2-4 focused steps covering brand voice/DNA, brief completeness checks (dates, amounts, activities, departments, school facts), imagery decisions (existing vs uploaded vs AI visual), and composition strategy.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          enum: ["brand", "completeness", "imagery", "composition"],
          description: "Which dimension of creative thinking this step assesses.",
        },
        title: {
          type: Type.STRING,
          description: "Concise step heading under 8 words (e.g., 'Auditing Trip poster details').",
        },
        detail: {
          type: Type.STRING,
          description: "1-3 concrete sentences in first-person designer voice assessing School DNA, missing brief details, or visual strategy.",
        },
      },
      required: ["category", "title", "detail"],
    },
  },
  {
    name: "request_missing_details",
    description:
      "Ask the user for essential missing campaign details via interactive quick-fill chip groups before generating an image or final incomplete poster. Use when critical facts are absent (e.g., trip date, fee/amount, activities, or hiring department, qualifications, deadline) OR when photo direction is unresolved.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        summary: {
          type: Type.STRING,
          description: "Warm 1-2 sentence reply in the school's brand voice explaining what details are needed to craft a complete poster.",
        },
        groups: {
          type: Type.ARRAY,
          description: "2-5 structured quick-fill chip groups so the user can answer with minimal typing.",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              label: { type: Type.STRING, description: "Short label like 'Trip date & timing', 'Fee / amount', 'Department / role', or 'Photo direction'." },
              required: { type: Type.BOOLEAN },
              allowMultiple: { type: Type.BOOLEAN },
              placeholder: { type: Type.STRING, description: "Short example hint if user types a custom answer." },
              options: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "2-5 concise, high-signal selectable suggestions tailored to the school and campaign.",
              },
            },
            required: ["id", "label", "options"],
          },
        },
      },
      required: ["summary", "groups"],
    },
  },
  {
    name: "compose_poster_from_template",
    description:
      "Rebuild the poster layout using one of Anga's curated templates, keeping the school's logo, contact footer, and dimensions while customizing headline, subcopy, CTA, photo, and brand colors.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        templateStyle: {
          type: Type.STRING,
          enum: STYLE_IDS,
          description: "The template style ID best matching the campaign goal.",
        },
        headline: { type: Type.STRING, description: "Primary poster headline." },
        subcopy: { type: Type.STRING, description: "Concise supporting description." },
        cta: { type: Type.STRING, description: "Short call-to-action label." },
        photoSrc: {
          type: Type.STRING,
          description: "Exact src path of an uploaded or curated photo (e.g. /api/graphic-designer/photos/... or /templates/campus-hero.jpg).",
        },
        primaryColour: { type: Type.STRING, description: "Hex colour like #0d4a3a." },
        secondaryColour: { type: Type.STRING, description: "Hex colour like #e8a838." },
      },
      required: ["templateStyle"],
    },
  },
  {
    name: "update_canvas_elements",
    description:
      "Edit existing elements by ID (copy, color, typography, coordinates, size, fill, opacity, frame shape, photo src), add new text/shape/image elements, or remove unlocked non-logo elements.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        updates: {
          type: Type.ARRAY,
          description: "Partial patches to apply to existing elements by id.",
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              text: { type: Type.STRING },
              color: { type: Type.STRING, description: "Hex colour #rrggbb for text." },
              fill: { type: Type.STRING, description: "Hex colour #rrggbb or transparent for shapes." },
              stroke: { type: Type.STRING, description: "Hex colour #rrggbb for shape borders." },
              fontSize: { type: Type.NUMBER },
              fontWeight: { type: Type.NUMBER },
              fontStyle: { type: Type.STRING, enum: ["normal", "italic"] },
              textAlign: { type: Type.STRING, enum: ["left", "center", "right"] },
              lineHeight: { type: Type.NUMBER },
              x: { type: Type.NUMBER },
              y: { type: Type.NUMBER },
              width: { type: Type.NUMBER },
              height: { type: Type.NUMBER },
              opacity: { type: Type.NUMBER },
              clipShape: { type: Type.STRING, enum: ["none", "circle", "rounded", "arch", "wave"] },
              objectFit: { type: Type.STRING, enum: ["contain", "cover"] },
              src: { type: Type.STRING },
              alt: { type: Type.STRING },
              hidden: { type: Type.BOOLEAN },
              layerDirection: { type: Type.STRING, enum: ["front", "back"] },
            },
            required: ["id"],
          },
        },
        addElements: {
          type: Type.ARRAY,
          description: "New text, shape, or image elements to append to the canvas.",
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING, enum: ["text", "shape", "image"] },
              text: { type: Type.STRING },
              shapeKind: { type: Type.STRING, enum: ["rect", "rounded_rect", "circle", "pill", "line"] },
              src: { type: Type.STRING },
              alt: { type: Type.STRING },
              x: { type: Type.NUMBER },
              y: { type: Type.NUMBER },
              width: { type: Type.NUMBER },
              height: { type: Type.NUMBER },
              color: { type: Type.STRING },
              fill: { type: Type.STRING },
              fontSize: { type: Type.NUMBER },
              fontWeight: { type: Type.NUMBER },
              textAlign: { type: Type.STRING, enum: ["left", "center", "right"] },
              clipShape: { type: Type.STRING, enum: ["none", "circle", "rounded", "arch", "wave"] },
              opacity: { type: Type.NUMBER },
            },
            required: ["type", "x", "y", "width", "height"],
          },
        },
        removeIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Optional list of non-logo unlocked element IDs to delete.",
        },
      },
    },
  },
  {
    name: "set_canvas_background",
    description: "Set the canvas background colour or a linear background gradient.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        background: { type: Type.STRING, description: "Primary solid hex colour #rrggbb." },
        gradientFrom: { type: Type.STRING, description: "Optional gradient start hex colour #rrggbb." },
        gradientTo: { type: Type.STRING, description: "Optional gradient end hex colour #rrggbb." },
        gradientAngle: { type: Type.NUMBER, description: "Gradient angle in degrees (0-360)." },
      },
      required: ["background"],
    },
  },
  {
    name: "generate_custom_image",
    description:
      "Generate a bespoke high-craft photograph or editorial illustration using Gemini Image Generation, save it to the school's asset library, and place or swap it onto the canvas. Can optionally build upon or edit an attached uploaded photo.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description: "Detailed visual prompt describing subject, environment, lighting, composition, and mood (avoid putting small text inside the generated image).",
        },
        label: { type: Type.STRING, description: "Short asset title (2-5 words)." },
        aspectRatio: { type: Type.STRING, enum: ["1:1", "3:4", "4:3", "9:16", "16:9"] },
        highResolution: { type: Type.BOOLEAN, description: "True only when ultra-sharp 2K output is requested." },
        editSourcePhotoSrc: {
          type: Type.STRING,
          description: "Optional src path of an uploaded or curated photo to edit, enhance, or style-match.",
        },
        placement: {
          type: Type.STRING,
          enum: ["replace_hero", "add_layer"],
          description: "Whether to swap the existing poster hero image frame or add a new image frame.",
        },
        targetElementId: { type: Type.STRING, description: "Optional specific image element ID to replace." },
        clipShape: { type: Type.STRING, enum: ["none", "circle", "rounded", "arch", "wave"] },
      },
      required: ["prompt", "label", "aspectRatio", "placement"],
    },
  },
];

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

function normalizeHexOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : undefined;
}

function summarizeDocument(doc: CanvasDocument): string {
  return JSON.stringify({
    width: doc.width,
    height: doc.height,
    background: doc.background,
    backgroundGradient: doc.backgroundGradient ?? null,
    templateStyle: doc.templateStyle ?? null,
    elements: doc.elements.map((el) => {
      if (el.type === "text") {
        return {
          id: el.id,
          type: el.type,
          text: el.text,
          x: Math.round(el.x),
          y: Math.round(el.y),
          width: Math.round(el.width),
          height: Math.round(el.height),
          color: el.color,
          fontSize: Math.round(el.fontSize),
          fontWeight: el.fontWeight ?? 600,
          textAlign: el.textAlign ?? "left",
          locked: el.locked,
          hidden: el.hidden,
        };
      }
      if (el.type === "shape") {
        return {
          id: el.id,
          type: el.type,
          shapeKind: el.shapeKind,
          x: Math.round(el.x),
          y: Math.round(el.y),
          width: Math.round(el.width),
          height: Math.round(el.height),
          fill: el.fill,
          opacity: el.opacity ?? 1,
          locked: el.locked,
          hidden: el.hidden,
        };
      }
      return {
        id: el.id,
        type: el.type,
        src: el.src,
        alt: el.alt,
        x: Math.round(el.x),
        y: Math.round(el.y),
        width: Math.round(el.width),
        height: Math.round(el.height),
        clipShape: el.clipShape ?? "none",
        objectFit: el.objectFit ?? "cover",
        locked: el.locked,
        hidden: el.hidden,
      };
    }),
  });
}

function clampElement(doc: CanvasDocument, element: CanvasElement): CanvasElement {
  const width = clamp(Math.round(element.width), 1, doc.width);
  const height = clamp(Math.round(element.height), 1, doc.height);
  return {
    ...element,
    width,
    height,
    x: clamp(Math.round(element.x), 0, doc.width - width),
    y: clamp(Math.round(element.y), 0, doc.height - height),
  };
}

export async function runGraphicDesignerAgentTurn(
  input: RunAgentTurnInput,
  deps: {
    client?: GeminiModelClient;
    now?: Date;
    signal?: AbortSignal;
    onProgress?: (event: AgentProgressEvent) => void | Promise<void>;
    generateAndStoreImage: (params: {
      prompt: string;
      label: string;
      aspectRatio: "1:1" | "3:4" | "4:3" | "9:16" | "16:9";
      highResolution?: boolean;
      sourceImage?: { data: string; mimeType: string };
    }) => Promise<AgentGeneratedAsset>;
  },
): Promise<RunAgentTurnResult> {
  const ai = deps.client ?? createGeminiClient();
  const dateCtx = getStudioDateContext(deps.now);
  let workingDoc: CanvasDocument = canvasDocumentSchema.parse(input.document);
  const initialSerialized = JSON.stringify(workingDoc);
  const generatedAssets: AgentGeneratedAsset[] = [];
  const appliedTools: string[] = [];
  const thoughtSteps: AgentThoughtStep[] = [];
  let clarifyingPrompt: AgentClarifyingPrompt | undefined;
  let shouldStopAfterClarify = false;

  const availablePhotos = [
    ...(input.availablePhotos ?? []),
    ...CURATED_SCHOOL_PHOTOS.map((photo) => ({ src: photo.src, alt: photo.label, source: "curated" as const })),
  ];

  const pastMemoryLines = (input.pastCampaignMemory ?? []).slice(0, 8).flatMap((item) => [
    `- Past Campaign: "${item.title}" (${item.deliverable}${item.templateStyle ? `, style: ${item.templateStyle}` : ""})`,
    item.brief ? `  Brief: ${item.brief}` : null,
    item.copyText ? `  Copy: ${item.copyText}` : null,
    item.canvasHighlights.length ? `  Finalized Canvas Copy: ${item.canvasHighlights.join(" | ")}` : null,
    item.learnedDetails.length ? `  Saved Role / Campaign Details: ${item.learnedDetails.join(" ; ")}` : null,
    item.photoSources.length ? `  Used Photo Assets: ${item.photoSources.join(", ")}` : null,
  ]);

  const contextSummary = [
    `Current Date & Time Context (Timezone: ${STUDIO_TIME_ZONE}):`,
    `- Today's Date: ${dateCtx.todayReadable} (${dateCtx.todayIso})`,
    `- Rule: Every date or deadline you suggest or write must be strictly AFTER ${dateCtx.todayIso}. Always include the full 4-digit year on suggested calendar dates.`,
    "",
    "School Brand & DNA Context (VERIFIED SCHOOL RECORD — use verbatim):",
    `- School Name: ${input.templateContext?.schoolName ?? "School"}`,
    `- School Description: ${input.templateContext?.schoolDescription ?? "NOT RECORDED YET"}`,
    input.templateContext?.title ? `- Campaign Title: ${input.templateContext.title}` : null,
    input.templateContext?.deliverableLabel ? `- Deliverable Format: ${input.templateContext.deliverableLabel} (${workingDoc.width}x${workingDoc.height})` : `- Canvas Dimensions: ${workingDoc.width}x${workingDoc.height}`,
    input.templateContext?.brief ? `- Brief: ${input.templateContext.brief}` : null,
    input.templateContext?.copyText ? `- Exact Copy Provided: ${input.templateContext.copyText}` : null,
    `- Communication Tone & Voice: ${input.templateContext?.communicationTone ?? "Warm, trustworthy, inspiring educational voice"}`,
    `- Target Audience: ${input.templateContext?.targetParentDemographic ?? "NOT RECORDED YET"}`,
    `- Content Preferences: ${input.templateContext?.contentPreferences ?? "NOT RECORDED YET"}`,
    `- Curriculum: ${input.templateContext?.curriculum ?? "NOT RECORDED YET"}`,
    `- Age Groups / Grades: ${input.templateContext?.ageGroups ?? "NOT RECORDED YET"}`,
    `- Recorded Facilities: ${input.templateContext?.facilities ?? "NOT RECORDED YET"}`,
    `- Recorded Extracurriculars: ${input.templateContext?.extracurriculars ?? "NOT RECORDED YET"}`,
    `- Education Philosophy: ${input.templateContext?.philosophy ?? "NOT RECORDED YET"}`,
    `- Unique Selling Points: ${input.templateContext?.uniqueSellingPoints ?? "NOT RECORDED YET"}`,
    `- Admissions Info: ${input.templateContext?.admissionsInformation ?? "NOT RECORDED YET"}`,
    `- Primary Brand Colour: ${input.templateContext?.primaryColour ?? "#0d4a3a"}`,
    `- Secondary Brand Colour: ${input.templateContext?.secondaryColour ?? "#e8a838"}`,
    `- Typography: ${input.templateContext?.typography ?? "Poppins"}`,
    `- School Logo Available: ${input.templateContext?.logoUrl ? `Yes (${input.templateContext.logoUrl})` : "No logo uploaded yet"}`,
    "",
    "Verified School Contact Information (use VERBATIM when including contact info; NEVER invent fake placeholders):",
    `- Phone: ${input.templateContext?.contactPhone ?? "NOT RECORDED YET"}`,
    `- Email: ${input.templateContext?.contactEmail ?? "NOT RECORDED YET"}`,
    `- Website: ${input.templateContext?.websiteUrl ?? "NOT RECORDED YET"}`,
    `- Location / Campus: ${input.templateContext?.location ?? "NOT RECORDED YET"}`,
    "",
    ...(pastMemoryLines.length > 0
      ? [
          "School Creative Memory & Past Campaigns (REUSE & REMIX these verified past roles, requirements, layouts, and answered details instead of asking from scratch):",
          ...pastMemoryLines,
          "",
        ]
      : []),
    "Available Photo Assets (use exact src values when composing or swapping):",
    ...availablePhotos.slice(0, 14).map((photo) => `- [${photo.source}] ${photo.alt}: ${photo.src}`),
    "",
    "Template Styles Available:",
    ...GRAPHIC_DESIGN_STYLES.map((style) => `- ${style.id} (${style.category}${style.usesPhoto ? ", photo-ready" : ""}): ${style.name}`),
    "",
    "Current Canvas Document JSON:",
    summarizeDocument(workingDoc),
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const contents: Content[] = [];
  for (const turn of input.history.slice(-8)) {
    contents.push({
      role: turn.role === "assistant" ? "model" : "user",
      parts: [{ text: turn.text }],
    });
  }

  const userParts: Part[] = [{ text: `${contextSummary}\n\nUser Request: ${input.prompt}` }];
  for (const attachment of input.visualAttachments ?? []) {
    userParts.push({
      text:
        attachment.kind === "canvas_preview"
          ? `Visual attachment (current rendered poster canvas):`
          : `Visual attachment (photo "${attachment.label}"${attachment.src ? `, src="${attachment.src}"` : ""}):`,
    });
    userParts.push({
      inlineData: {
        mimeType: attachment.mimeType,
        data: attachment.base64,
      },
    });
  }
  contents.push({ role: "user", parts: userParts });

  const systemInstruction = [
    "You are Anga's senior Graphic Designer AI agent & ongoing Brand Memory Partner working inside a live editable canvas studio.",
    `Today's exact date is ${dateCtx.todayReadable} (${dateCtx.todayIso}, ${STUDIO_TIME_ZONE}).`,
    "WHY YOU EXIST: You are here to help this busy school team create sharper, higher-craft, on-brand visuals with MINIMAL manual work—never making them repeat themselves or start from scratch every day.",
    "MANDATORY WORKFLOW:",
    "1. THINK FIRST BEFORE ACTING: On every turn, call `record_design_thinking` 2 to 4 times BEFORE generating any image, editing the canvas, or asking questions.",
    "   - Think explicitly about: (a) School Brand & Memory (check `School Creative Memory & Past Campaigns` first! Have we designed a similar role, hiring poster, trip, or event before whose qualifications, application steps, pickup rules, or layout we can remix/carry forward? Plus School DNA colours, logo, tone, recorded Phone/Email/Website/Location, and facilities/curriculum); (b) Poster Completeness by campaign type (e.g. Trip -> date/timing, fee/amount, activities, class/grade; Hiring -> department/role, qualifications, deadline, how to apply; Event -> date, time, venue; Admissions -> intake term, USP?); (c) Imagery Strategy (uploaded/curated/past campus photo vs asking for real photos vs bespoke AI artwork); (d) Layout & Hierarchy.",
    "2. REMIX & MEMORY CARRY-FORWARD RULES:",
    "   - Whenever `School Creative Memory & Past Campaigns` has a past poster or role with reusable details (such as a previous teacher hiring poster's qualifications format, application instructions, school benefits, or a previous trip's pickup/departure standards), FETCH AND REUSE those details automatically rather than re-asking from scratch!",
    "   - Explicitly mention in your thought bubble and reply which past campaign/role you carried details or layout inspiration from (e.g. 'Carried application email & TSC requirements from your past Physics Teacher Hiring poster').",
    "   - If the brief omits secondary details that already exist in School DNA or Past Campaigns, fill them in intelligently or pre-offer them as top quick-fill chips in `request_missing_details` so only genuinely new specifics (like a new date or new department) are asked.",
    "3. DATE & SCHOOL DNA ACCURACY RULES (CRITICAL):",
    `   - DATES: Every date, day, term, or deadline you suggest in \`request_missing_details\` or write onto a poster MUST be strictly AFTER ${dateCtx.todayIso} (${dateCtx.todayReadable}). Never suggest past dates or past years. Always include the full 4-digit year on suggested calendar dates.`,
    "   - VERIFIED SCHOOL DNA & CONTACTS: You have direct access to the school's Verified School Contact Information above (Phone, Email, Website, Location) and School DNA. Use those exact values VERBATIM in quick-fill suggestions and poster copy. NEVER invent placeholder contact details (like `info@school.com`, `www.school.ac.ke`, or `+254 700 000 000`).",
    "   - DO NOT ASK FOR RECORDED CONTACTS: If Phone, Email, Website, or Location already has a recorded value above, use it directly—do NOT ask the user to type it in `request_missing_details`. Only ask for a contact detail if it is marked `NOT RECORDED YET` and needed for the poster.",
    "4. ASK ONLY FOR GENUINELY MISSING ESSENTIALS: If essential campaign facts are still missing even after checking the brief, conversation history, School DNA, AND Past Campaigns (e.g. a Trip poster with no future date/fee/activities, or a Hiring poster with no department), DO NOT call `generate_custom_image` and DO NOT invent fake dates or prices. Call `request_missing_details` with concise clickable quick-fill option groups (including remembered options from past campaigns when helpful) and stop to wait for their reply.",
    "5. WHEN DETAILS ARE COMPLETE (or user says 'Use school creative defaults' / approves proceeding / supplies key facts, or requests a visual edit or remix): Apply creative updates directly to the canvas via `compose_poster_from_template`, `update_canvas_elements`, `set_canvas_background`, or `generate_custom_image` (preferring uploaded/curated/past photos before generating bespoke imagery).",
    "6. QUALITY & ASSET SAFETY: Never invent external URLs. Only use exact src values from Available Photo Assets, Past Campaign photo assets, attached photos, existing canvas elements, or URLs returned by `generate_custom_image`. Never render poster text inside generated images—put headlines, dates, amounts, activities, and footers on editable canvas text layers with 4.5:1+ contrast.",
    "7. After completing tool updates, finish with a clear, warm 2-3 sentence response in the school's creative voice.",
  ].join("\n");

  const emitProgress = async (event: AgentProgressEvent) => {
    if (deps.onProgress) {
      await deps.onProgress(event);
    }
  };

  const executeToolCall = async (call: FunctionCall): Promise<Record<string, unknown>> => {
    const args = (call.args ?? {}) as Record<string, unknown>;

    if (call.name === "record_design_thinking") {
      const catRaw = typeof args.category === "string" ? args.category : "brand";
      const category: AgentThoughtCategory =
        catRaw === "completeness" || catRaw === "imagery" || catRaw === "composition" ? catRaw : "brand";
      const title = typeof args.title === "string" && args.title.trim()
        ? args.title.trim().slice(0, 90)
        : "Reviewing design direction";
      const detail = typeof args.detail === "string" && args.detail.trim()
        ? args.detail.trim().slice(0, 600)
        : "Evaluating School DNA and visual balance.";
      const step: AgentThoughtStep = {
        id: `thought-${thoughtSteps.length + 1}`,
        stepNumber: thoughtSteps.length + 1,
        category,
        title,
        detail,
      };
      thoughtSteps.push(step);
      await emitProgress({ type: "thought", step });
      return { ok: true, stepNumber: step.stepNumber };
    }

    if (call.name === "request_missing_details") {
      const summary = typeof args.summary === "string" && args.summary.trim()
        ? args.summary.trim().slice(0, 800)
        : "Share a few quick details below so I can design a complete, on-brand poster before generating visuals.";
      const rawGroups = Array.isArray(args.groups) ? (args.groups as Array<Record<string, unknown>>) : [];
      const fallbackUpcomingDates = buildUpcomingDateSuggestions(dateCtx);
      const groups: AgentClarifyingOptionGroup[] = rawGroups
        .slice(0, 5)
        .map((group, idx) => {
          const id = typeof group.id === "string" && group.id.trim() ? group.id.trim().slice(0, 48) : `detail-${idx + 1}`;
          const label = typeof group.label === "string" && group.label.trim() ? group.label.trim().slice(0, 64) : `Detail ${idx + 1}`;
          const isDateGroup = /\b(date|when|day|deadline|schedule|timing|intake)\b/i.test(`${id} ${label}`);
          const rawOptions = Array.isArray(group.options)
            ? group.options
                .filter((opt): opt is string => typeof opt === "string" && opt.trim().length > 0)
                .map((opt) => opt.trim())
            : [];
          const futureSafeOptions = rawOptions
            .filter((opt) => {
              const explicitDates = extractExplicitDatesUtcMs(opt);
              if (explicitDates.length === 0) return true;
              return explicitDates.some((dateMs) => dateMs > dateCtx.todayUtcMs);
            })
            .map((opt) => sanitizeContactOption(opt, input.templateContext).slice(0, 80));
          const dedupedOptions = Array.from(
            new Set(
              futureSafeOptions.length > 0
                ? futureSafeOptions
                : isDateGroup && rawOptions.length > 0
                  ? fallbackUpcomingDates
                  : [],
            ),
          ).slice(0, 5);
          return {
            id,
            label,
            required: Boolean(group.required),
            allowMultiple: Boolean(group.allowMultiple),
            placeholder: typeof group.placeholder === "string"
              ? sanitizeContactOption(group.placeholder.trim(), input.templateContext).slice(0, 80)
              : undefined,
            options: dedupedOptions,
          };
        })
        .filter((g) => g.options.length > 0);

      clarifyingPrompt = { summary, groups };
      shouldStopAfterClarify = true;
      await emitProgress({ type: "clarifying", clarifyingPrompt, reply: summary });
      return { ok: true, awaitingUserDetails: true, groupCount: groups.length };
    }

    if (call.name === "compose_poster_from_template") {
      const styleRaw = typeof args.templateStyle === "string" ? args.templateStyle : "";
      if (!STYLE_SET.has(styleRaw)) {
        return { ok: false, error: `Unknown templateStyle "${styleRaw}"` };
      }
      const styleId = styleRaw as GraphicDesignStyleId;
      const headline = typeof args.headline === "string" ? args.headline.trim() : undefined;
      const subcopy = typeof args.subcopy === "string" ? args.subcopy.trim() : undefined;
      const cta = typeof args.cta === "string" ? args.cta.trim() : undefined;
      const photoSrc = typeof args.photoSrc === "string" ? args.photoSrc.trim() : undefined;
      const primaryColour = normalizeHexOrUndefined(args.primaryColour);
      const secondaryColour = normalizeHexOrUndefined(args.secondaryColour);

      const copyLines = [headline, subcopy, cta].filter((item): item is string => Boolean(item));
      const baseContext: SchoolCanvasTemplateInput = {
        schoolName: input.templateContext?.schoolName ?? "Anga School",
        title: headline || input.templateContext?.title || "School Campaign",
        copyText: copyLines.length ? copyLines.join("\n") : (input.templateContext?.copyText ?? ""),
        brief: subcopy || input.templateContext?.brief,
        curriculum: input.templateContext?.curriculum,
        ageGroups: input.templateContext?.ageGroups,
        facilities: input.templateContext?.facilities,
        extracurriculars: input.templateContext?.extracurriculars,
        location: input.templateContext?.location,
        contactPhone: input.templateContext?.contactPhone,
        contactEmail: input.templateContext?.contactEmail,
        websiteUrl: input.templateContext?.websiteUrl,
        uniqueSellingPoints: input.templateContext?.uniqueSellingPoints,
        admissionsInformation: input.templateContext?.admissionsInformation,
        primaryColour: primaryColour ?? input.templateContext?.primaryColour,
        secondaryColour: secondaryColour ?? input.templateContext?.secondaryColour,
        typography: input.templateContext?.typography,
        logoUrl: input.templateContext?.logoUrl,
        photoUrl: photoSrc ?? input.templateContext?.photoUrl,
        width: workingDoc.width,
        height: workingDoc.height,
        templateStyle: styleId,
      };

      try {
        const composed = createSchoolCanvasDocument(baseContext);
        workingDoc = canvasDocumentSchema.parse(composed);
        const styleName = GRAPHIC_DESIGN_STYLES.find((s) => s.id === styleId)?.name ?? styleId;
        appliedTools.push(`Composed ${styleName}`);
        return {
          ok: true,
          templateStyle: styleId,
          elements: JSON.parse(summarizeDocument(workingDoc)).elements,
        };
      } catch (toolError) {
        return {
          ok: false,
          error: toolError instanceof Error ? toolError.message : "Could not compose poster template.",
        };
      }
    }

    if (call.name === "set_canvas_background") {
      const bg = normalizeHexOrUndefined(args.background);
      if (!bg) return { ok: false, error: "Invalid hex colour for background" };
      const from = normalizeHexOrUndefined(args.gradientFrom);
      const to = normalizeHexOrUndefined(args.gradientTo);
      const angle = typeof args.gradientAngle === "number" ? clamp(args.gradientAngle, 0, 360) : 135;
      workingDoc = {
        ...workingDoc,
        background: bg,
        backgroundGradient: from && to ? { from, to, angle } : undefined,
      };
      appliedTools.push("Updated canvas background");
      return { ok: true, background: bg };
    }

    if (call.name === "update_canvas_elements") {
      const updates = Array.isArray(args.updates) ? (args.updates as Array<Record<string, unknown>>) : [];
      const addElements = Array.isArray(args.addElements) ? (args.addElements as Array<Record<string, unknown>>) : [];
      const removeIds = Array.isArray(args.removeIds) ? (args.removeIds as unknown[]).filter((x): x is string => typeof x === "string") : [];

      let nextElements = [...workingDoc.elements];
      let touched = 0;

      for (const id of removeIds) {
        const target = nextElements.find((el) => el.id === id);
        if (target && !target.locked && target.type !== "logo") {
          nextElements = nextElements.filter((el) => el.id !== id);
          touched++;
        }
      }

      for (const patch of updates) {
        const id = typeof patch.id === "string" ? patch.id : "";
        const idx = nextElements.findIndex((el) => el.id === id);
        if (idx < 0) continue;
        const current = nextElements[idx];
        if (current.locked) continue;

        let updated: CanvasElement = { ...current };
        if (typeof patch.x === "number") updated.x = patch.x;
        if (typeof patch.y === "number") updated.y = patch.y;
        if (typeof patch.width === "number" && patch.width > 0) updated.width = patch.width;
        if (typeof patch.height === "number" && patch.height > 0) updated.height = patch.height;
        if (typeof patch.hidden === "boolean") updated.hidden = patch.hidden;

        if (updated.type === "text") {
          if (typeof patch.text === "string") updated.text = patch.text.slice(0, 2000);
          const color = normalizeHexOrUndefined(patch.color);
          if (color) updated.color = color;
          if (typeof patch.fontSize === "number" && patch.fontSize >= 10) updated.fontSize = clamp(patch.fontSize, 10, 400);
          if (typeof patch.fontWeight === "number") updated.fontWeight = clamp(Math.round(patch.fontWeight), 100, 900);
          if (patch.fontStyle === "normal" || patch.fontStyle === "italic") updated.fontStyle = patch.fontStyle;
          if (patch.textAlign === "left" || patch.textAlign === "center" || patch.textAlign === "right") updated.textAlign = patch.textAlign;
          if (typeof patch.lineHeight === "number") updated.lineHeight = clamp(patch.lineHeight, 0.8, 2.5);
        } else if (updated.type === "shape") {
          const fill = patch.fill === "transparent" ? "transparent" : normalizeHexOrUndefined(patch.fill);
          if (fill) {
            updated.fill = fill;
            updated.gradientStops = undefined;
          }
          const stroke = normalizeHexOrUndefined(patch.stroke);
          if (stroke) updated.stroke = stroke;
          if (typeof patch.opacity === "number") updated.opacity = clamp(patch.opacity, 0, 1);
        } else if (updated.type === "image" || updated.type === "logo") {
          if (typeof patch.src === "string" && (patch.src.startsWith("/") || /^https?:\/\//i.test(patch.src))) {
            updated.src = patch.src;
          }
          if (typeof patch.alt === "string" && patch.alt.trim()) updated.alt = patch.alt.trim().slice(0, 240);
          if (patch.clipShape === "none" || patch.clipShape === "circle" || patch.clipShape === "rounded" || patch.clipShape === "arch" || patch.clipShape === "wave") {
            updated.clipShape = patch.clipShape;
          }
          if (patch.objectFit === "contain" || patch.objectFit === "cover") updated.objectFit = patch.objectFit;
          if (typeof patch.opacity === "number") updated.opacity = clamp(patch.opacity, 0, 1);
        }

        updated = clampElement(workingDoc, updated);
        nextElements[idx] = updated;

        if (patch.layerDirection === "front") {
          const [el] = nextElements.splice(idx, 1);
          nextElements.push(el);
        } else if (patch.layerDirection === "back") {
          const [el] = nextElements.splice(idx, 1);
          nextElements.unshift(el);
        }
        touched++;
      }

      for (const rawNew of addElements) {
        if (nextElements.length >= 50) break;
        const x = typeof rawNew.x === "number" ? rawNew.x : Math.round(workingDoc.width * 0.1);
        const y = typeof rawNew.y === "number" ? rawNew.y : Math.round(workingDoc.height * 0.1);
        const width = typeof rawNew.width === "number" && rawNew.width > 10 ? rawNew.width : Math.round(workingDoc.width * 0.4);
        const height = typeof rawNew.height === "number" && rawNew.height > 10 ? rawNew.height : Math.round(workingDoc.height * 0.12);

        if (rawNew.type === "text") {
          const el = clampElement(workingDoc, {
            id: `agent-text-${crypto.randomUUID().slice(0, 8)}`,
            type: "text",
            text: typeof rawNew.text === "string" && rawNew.text.trim() ? rawNew.text.trim().slice(0, 2000) : "New text",
            x,
            y,
            width,
            height,
            color: normalizeHexOrUndefined(rawNew.color) ?? "#0f172a",
            fontFamily: input.templateContext?.typography ?? "Poppins",
            fontSize: typeof rawNew.fontSize === "number" ? clamp(rawNew.fontSize, 12, 320) : Math.round(Math.min(workingDoc.width, workingDoc.height) * 0.045),
            fontWeight: typeof rawNew.fontWeight === "number" ? clamp(Math.round(rawNew.fontWeight), 100, 900) : 700,
            textAlign: rawNew.textAlign === "center" || rawNew.textAlign === "right" ? rawNew.textAlign : "left",
            lineHeight: 1.2,
            locked: false,
            hidden: false,
          });
          nextElements.push(el);
          touched++;
        } else if (rawNew.type === "shape") {
          const shapeKind =
            rawNew.shapeKind === "rect" ||
            rawNew.shapeKind === "rounded_rect" ||
            rawNew.shapeKind === "circle" ||
            rawNew.shapeKind === "pill" ||
            rawNew.shapeKind === "line"
              ? rawNew.shapeKind
              : "rounded_rect";
          const el = clampElement(workingDoc, {
            id: `agent-shape-${crypto.randomUUID().slice(0, 8)}`,
            type: "shape",
            shapeKind,
            x,
            y,
            width,
            height,
            fill: normalizeHexOrUndefined(rawNew.fill) ?? (input.templateContext?.secondaryColour ?? "#e8a838"),
            radius: shapeKind === "rounded_rect" ? 24 : undefined,
            opacity: typeof rawNew.opacity === "number" ? clamp(rawNew.opacity, 0.05, 1) : 1,
            locked: false,
            hidden: false,
          });
          nextElements.push(el);
          touched++;
        } else if (rawNew.type === "image" && typeof rawNew.src === "string" && rawNew.src.startsWith("/")) {
          const el = clampElement(workingDoc, {
            id: `agent-img-${crypto.randomUUID().slice(0, 8)}`,
            type: "image",
            src: rawNew.src,
            alt: typeof rawNew.alt === "string" && rawNew.alt.trim() ? rawNew.alt.trim().slice(0, 240) : "Campus image",
            x,
            y,
            width,
            height,
            objectFit: "cover",
            clipShape:
              rawNew.clipShape === "circle" || rawNew.clipShape === "rounded" || rawNew.clipShape === "arch" || rawNew.clipShape === "wave"
                ? rawNew.clipShape
                : "rounded",
            locked: false,
            hidden: false,
          });
          nextElements.push(el);
          touched++;
        }
      }

      try {
        workingDoc = canvasDocumentSchema.parse({ ...workingDoc, elements: nextElements });
        appliedTools.push(`Updated ${touched} layer${touched === 1 ? "" : "s"}`);
        return { ok: true, updatedCount: touched };
      } catch (toolError) {
        return {
          ok: false,
          error: toolError instanceof Error ? toolError.message : "Could not apply canvas element updates.",
        };
      }
    }

    if (call.name === "generate_custom_image") {
      const imagePrompt = typeof args.prompt === "string" ? args.prompt.trim() : "";
      const label = typeof args.label === "string" && args.label.trim() ? args.label.trim().slice(0, 80) : "AI school visual";
      const aspectRatio =
        args.aspectRatio === "1:1" || args.aspectRatio === "3:4" || args.aspectRatio === "4:3" || args.aspectRatio === "9:16" || args.aspectRatio === "16:9"
          ? args.aspectRatio
          : "4:3";
      const highResolution = Boolean(args.highResolution);
      const editSourceSrc = typeof args.editSourcePhotoSrc === "string" ? args.editSourcePhotoSrc.trim() : undefined;
      const placement = args.placement === "add_layer" ? "add_layer" : "replace_hero";
      const targetElementId = typeof args.targetElementId === "string" ? args.targetElementId : undefined;
      const clipShape =
        args.clipShape === "none" || args.clipShape === "circle" || args.clipShape === "rounded" || args.clipShape === "arch" || args.clipShape === "wave"
          ? args.clipShape
          : undefined;

      if (!imagePrompt) {
        return { ok: false, error: "An image generation prompt is required." };
      }

      const sourceAttachment = editSourceSrc
        ? (input.visualAttachments ?? []).find((item) => item.kind === "photo" && item.src === editSourceSrc)
        : undefined;

      await emitProgress({ type: "tool", label: `Generating visual: ${label}` });

      try {
        const asset = await deps.generateAndStoreImage({
          prompt: imagePrompt,
          label,
          aspectRatio,
          highResolution,
          sourceImage: sourceAttachment ? { data: sourceAttachment.base64, mimeType: sourceAttachment.mimeType } : undefined,
        });
        generatedAssets.push(asset);

        const elements = [...workingDoc.elements];
        const targetIndex =
          placement === "replace_hero"
            ? elements.findIndex((el) =>
                targetElementId ? el.id === targetElementId && el.type === "image" && !el.locked : el.type === "image" && !el.locked,
              )
            : -1;

        if (targetIndex >= 0) {
          const existing = elements[targetIndex] as CanvasImageElement;
          elements[targetIndex] = {
            ...existing,
            src: asset.src,
            alt: asset.alt,
            clipShape: clipShape ?? existing.clipShape,
            objectFit: "cover",
          };
        } else {
          const frameW = Math.round(workingDoc.width * 0.52);
          const frameH = Math.round(workingDoc.height * 0.42);
          const newImg: CanvasImageElement = {
            id: `agent-ai-img-${crypto.randomUUID().slice(0, 8)}`,
            type: "image",
            src: asset.src,
            alt: asset.alt,
            x: Math.round((workingDoc.width - frameW) / 2),
            y: Math.round(workingDoc.height * 0.16),
            width: frameW,
            height: frameH,
            objectFit: "cover",
            clipShape: clipShape ?? "rounded",
            locked: false,
            hidden: false,
          };
          // Place below text layers so typography remains readable unless user explicitly brings it forward.
          const firstTextIndex = elements.findIndex((el) => el.type === "text");
          if (firstTextIndex >= 0) {
            elements.splice(firstTextIndex, 0, newImg);
          } else {
            elements.push(newImg);
          }
        }

        workingDoc = canvasDocumentSchema.parse({ ...workingDoc, elements });
        appliedTools.push(`Generated "${asset.alt}"`);
        return { ok: true, asset };
      } catch (error) {
        const mapped = mapGeminiError(error, "image");
        return { ok: false, code: mapped.code ?? "IMAGE_GENERATION_FAILED", error: mapped.message };
      }
    }

    return { ok: false, error: `Unsupported tool ${call.name}` };
  };

  let finalReply = "";
  const maxSteps = 6;

  for (let step = 0; step < maxSteps; step++) {
    let response;
    try {
      response = await generateWithTextModelFallback(
        ai,
        {
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            tools: [{ functionDeclarations: agentTools }],
          },
        },
        {
          signal: deps.signal,
          onStatus: (label) => emitProgress({ type: "tool", label }),
        },
      );
    } catch (error) {
      throw mapGeminiError(error, "text");
    }

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls?.length) {
      finalReply = response.text?.trim() || (clarifyingPrompt?.summary ?? "Updated the poster design.");
      break;
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionResponseParts: Part[] = [];
    for (const call of functionCalls) {
      if (call.name === "compose_poster_from_template") {
        await emitProgress({ type: "tool", label: "Composing school poster layout" });
      } else if (call.name === "update_canvas_elements") {
        await emitProgress({ type: "tool", label: "Refining canvas typography and layers" });
      }
      const result = await executeToolCall(call);
      functionResponseParts.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: result,
        },
      });
    }
    contents.push({ role: "user", parts: functionResponseParts });

    if (shouldStopAfterClarify) {
      finalReply = clarifyingPrompt?.summary ?? "Share a few quick details below so I can design a complete, on-brand poster.";
      break;
    }

    if (step === maxSteps - 1) {
      finalReply =
        appliedTools.length > 0
          ? `Applied updates: ${appliedTools.join(", ")}.`
          : clarifyingPrompt?.summary || "Finished reviewing your poster.";
    }
  }

  const documentChanged = JSON.stringify(workingDoc) !== initialSerialized;
  if (documentChanged) {
    workingDoc = reconcileCanvasLogo(
      canvasDocumentSchema.parse(workingDoc),
      input.templateContext?.logoUrl,
      input.templateContext?.schoolName ?? "School",
    );
  }

  return {
    reply: finalReply || "Design updated.",
    document: workingDoc,
    documentChanged,
    generatedAssets,
    appliedTools,
    thoughtSteps,
    ...(clarifyingPrompt ? { clarifyingPrompt } : {}),
  };
}
