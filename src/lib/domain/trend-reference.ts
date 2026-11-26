import { z } from "zod";

const httpUrl = z.url().refine((value) => /^https?:\/\//i.test(value), "Use an HTTP or HTTPS URL");
const optionalText = (max: number) => z.string().trim().max(max).default("");

export const trendReferenceInputSchema = z.object({
  schoolId: z.uuid(),
  sourceUrl: httpUrl,
  title: z.string().trim().min(2).max(240),
  creatorName: optionalText(160),
  description: optionalText(2000),
  thumbnailUrl: z.union([z.literal(""), httpUrl]).default(""),
  publicationDate: z.iso.date().nullable().default(null),
  durationSeconds: z.number().int().positive().nullable().default(null),
  category: z.string().trim().min(2).max(100),
  ageGroup: optionalText(80),
  contentFormat: optionalText(100),
  subject: optionalText(100),
  topic: optionalText(160),
  engagementMetrics: z.record(z.string(), z.number().nonnegative()).default({}),
});

export type TrendReferenceInput = z.infer<typeof trendReferenceInputSchema>;
export type SourcePlatform = "youtube" | "tiktok" | "instagram" | "facebook" | "web";

export function detectPlatform(value: string): SourcePlatform {
  const hostname = new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  if (hostname === "youtube.com" || hostname === "youtu.be" || hostname === "m.youtube.com") return "youtube";
  if (hostname === "tiktok.com" || hostname.endsWith(".tiktok.com")) return "tiktok";
  if (hostname === "instagram.com" || hostname.endsWith(".instagram.com")) return "instagram";
  if (hostname === "facebook.com" || hostname.endsWith(".facebook.com")) return "facebook";
  return "web";
}

function youtubeVideoId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] ?? null;
  if (host === "youtube.com" || host === "m.youtube.com") {
    if (url.pathname === "/watch") return url.searchParams.get("v");
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "shorts" || parts[0] === "embed") return parts[1] ?? null;
  }
  return null;
}

export function canonicalizeSourceUrl(value: string): string {
  const url = new URL(value);
  const videoId = youtubeVideoId(url);
  if (videoId) return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const trackingKeys = [...url.searchParams.keys()].filter((key) => key.startsWith("utm_") || key === "fbclid" || key === "gclid");
  trackingKeys.forEach((key) => url.searchParams.delete(key));
  url.hash = "";
  url.pathname = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
  return url.toString().replace(/\?$/, "");
}

export function parseTrendReferenceForm(formData: FormData): TrendReferenceInput {
  const raw = Object.fromEntries(formData.entries());
  const engagementMetrics = Object.fromEntries(["views", "likes", "comments", "shares"].flatMap((name) => {
    const value = String(raw[name] ?? "").trim();
    return value ? [[name, Number(value)]] : [];
  }));
  return trendReferenceInputSchema.parse({
    ...raw,
    publicationDate: raw.publicationDate || null,
    durationSeconds: raw.durationSeconds ? Number(raw.durationSeconds) : null,
    engagementMetrics,
  });
}
