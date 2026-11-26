import { z } from "zod";

const sourceSchema = z.object({ title: z.string().min(1), url: z.url(), extract: z.string().min(1) }).strict();
export const topicResearchSchema = z.object({
  topic: z.string().min(2), summary: z.string().min(1), sources: z.array(sourceSchema).min(1),
  verifiedClaims: z.array(z.string()), potentialAngles: z.array(z.string()).min(1), recommendedAngle: z.string().min(1),
  confidence: z.literal("single_source"), limitations: z.array(z.string()).min(1), researchedAt: z.iso.datetime(),
}).strict();
export type TopicResearch = z.infer<typeof topicResearchSchema>;

const searchResponseSchema = z.object({ query: z.object({ search: z.array(z.object({ title: z.string() }).passthrough()) }).passthrough() }).passthrough();
const extractResponseSchema = z.object({ query: z.object({ pages: z.array(z.object({ title: z.string(), extract: z.string().optional() }).passthrough()) }).passthrough() }).passthrough();

const STOP_WORDS = new Set(["a", "an", "and", "be", "come", "do", "does", "for", "have", "how", "in", "of", "the", "to", "we", "why", "with", "explain", "children", "child", "graphics", "video", "reel"]);
function keywords(value: string) { return value.toLowerCase().match(/[a-z0-9]+/g)?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) ?? []; }
function relevance(topic: string, title: string, extract: string) {
  const wanted = keywords(topic);
  const titleWords = keywords(title);
  const haystack = new Set(keywords(`${title} ${extract}`));
  const overlap = wanted.filter((word) => haystack.has(word)).length;
  const exactTitle = wanted.length === 1 && titleWords.length === 1 && wanted[0] === titleWords[0] ? 20 : 0;
  const noisePenalty = titleWords.filter((word) => !wanted.includes(word)).length * 2;
  return overlap * 5 + exactTitle - noisePenalty;
}
function researchQuery(topic: string) {
  if (/\bmoon\b.*\bphases?\b|\bphases?\b.*\bmoon\b/i.test(topic)) return "lunar phase Moon sunlight Earth";
  const terms = keywords(topic).map((term) => term === "forms" || term === "forming" ? "formation" : term);
  return terms.length ? terms.join(" ") : topic;
}

export class ResearchUnavailableError extends Error {}

function isTransientStatus(status: number) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function wikiUrl(parameters: Record<string, string>) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  Object.entries({ action: "query", format: "json", formatversion: "2", origin: "*", ...parameters }).forEach(([key, value]) => url.searchParams.set(key, value));
  return url;
}

function sourceUrl(title: string) {
  return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;
}

export class MediaWikiResearchProvider {
  constructor(
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 15_000,
    private readonly maxAttempts = 3,
    private readonly retryDelayMs = 250,
  ) {}

  private async getOnce(url: URL) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(url, { signal: controller.signal, headers: { "User-Agent": process.env.RESEARCH_USER_AGENT || "Anga-SchoolMedia-AI/0.1 educational-research" } });
      if (!response.ok) {
        const error = new ResearchUnavailableError(`Research provider returned ${response.status}`);
        Object.assign(error, { transient: isTransientStatus(response.status) });
        throw error;
      }
      return await response.json() as unknown;
    } catch (error) {
      if (error instanceof ResearchUnavailableError) throw error;
      const unavailable = new ResearchUnavailableError(`Research provider is unavailable: ${error instanceof Error ? error.message : "unknown error"}`);
      Object.assign(unavailable, { transient: error instanceof TypeError || (error instanceof Error && error.name === "AbortError") });
      throw unavailable;
    } finally { clearTimeout(timeout); }
  }

  private async get(url: URL) {
    let finalError: ResearchUnavailableError | null = null;
    for (let attempt = 1; attempt <= Math.max(1, this.maxAttempts); attempt += 1) {
      try {
        return await this.getOnce(url);
      } catch (error) {
        finalError = error instanceof ResearchUnavailableError ? error : new ResearchUnavailableError("Research provider is unavailable");
        const transient = (finalError as ResearchUnavailableError & { transient?: boolean }).transient === true;
        if (!transient || attempt >= this.maxAttempts) throw finalError;
        if (this.retryDelayMs > 0) await wait(this.retryDelayMs * attempt);
      }
    }
    throw finalError ?? new ResearchUnavailableError("Research provider is unavailable");
  }

  async research(rawTopic: string): Promise<TopicResearch> {
    const topic = z.string().trim().min(2).max(1000).parse(rawTopic);
    const search = searchResponseSchema.parse(await this.get(wikiUrl({ list: "search", srsearch: researchQuery(topic), srlimit: "5", srnamespace: "0" })));
    const titles = search.query.search.map((result) => result.title).slice(0, 5);
    if (!titles.length) throw new ResearchUnavailableError("No reliable source was found for this topic");
    const extracted = extractResponseSchema.parse(await this.get(wikiUrl({ prop: "extracts", exintro: "1", explaintext: "1", exsentences: "8", titles: titles.join("|") })));
    const selected = extracted.query.pages
      .map((page) => ({ title: page.title, extract: page.extract?.trim() ?? "", score: relevance(topic, page.title, page.extract ?? "") }))
      .filter((page) => page.extract)
      .sort((a, b) => b.score - a.score)[0];
    if (!selected || selected.score <= 0) throw new ResearchUnavailableError("No relevant source was found for this topic");
    const title = selected?.title;
    const extract = selected?.extract;
    if (!extract) throw new ResearchUnavailableError("The source did not provide a usable summary");
    const summary = extract.slice(0, 1200);
    return topicResearchSchema.parse({
      topic, summary, sources: [{ title, url: sourceUrl(title), extract: summary }], verifiedClaims: [],
      potentialAngles: [`Explain ${topic} with a simple visual sequence`, `Turn ${topic} into a curiosity-led question`, `Connect ${topic} to an everyday observation`],
      recommendedAngle: `Explain ${topic} with a simple visual sequence`, confidence: "single_source",
      limitations: ["Single-source desk research; educational claims require human fact-checking before publication."], researchedAt: new Date().toISOString(),
    });
  }
}
