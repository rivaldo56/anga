import type { CanvasElement } from "./canvas";

export type AgentThoughtCategory = "brand" | "completeness" | "imagery" | "composition";

export type AgentThoughtStep = {
  id: string;
  stepNumber: number;
  category: AgentThoughtCategory;
  title: string;
  detail: string;
};

export type AgentClarifyingOptionGroup = {
  id: string;
  label: string;
  required?: boolean;
  allowMultiple?: boolean;
  placeholder?: string;
  options: string[];
};

export type AgentClarifyingPrompt = {
  summary: string;
  groups: AgentClarifyingOptionGroup[];
};

export type PersistedAgentMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  appliedTools?: string[];
  thoughtSteps?: AgentThoughtStep[];
  clarifyingPrompt?: AgentClarifyingPrompt;
  selectedChips?: Record<string, string[]>;
  createdAt?: string;
};

export type PastCampaignMemoryItem = {
  projectId: string;
  title: string;
  deliverable: string;
  updatedAt: string;
  templateStyle?: string | null;
  brief: string;
  copyText?: string;
  canvasHighlights: string[];
  learnedDetails: string[];
  photoSources: string[];
};

type RawProjectRow = {
  id: string;
  title: string;
  deliverable: string;
  brief: string;
  copy_text?: string | null;
  canvas_state?: unknown;
  design_plan?: unknown;
  updated_at?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function readAgentConversationFromPlan(designPlan: unknown): PersistedAgentMessage[] {
  if (!isRecord(designPlan)) return [];
  const raw = designPlan.agentConversation;
  if (!Array.isArray(raw)) return [];
  const valid: PersistedAgentMessage[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const id = typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : null;
    const role = entry.role === "user" || entry.role === "assistant" ? entry.role : null;
    const text = typeof entry.text === "string" && entry.text.trim() ? entry.text.trim() : null;
    if (!id || !role || !text) continue;

    const thoughtSteps: AgentThoughtStep[] | undefined = Array.isArray(entry.thoughtSteps)
      ? entry.thoughtSteps
          .filter((item): item is Record<string, unknown> => isRecord(item))
          .map((item, idx) => ({
            id: typeof item.id === "string" && item.id ? item.id : `thought-${idx + 1}`,
            stepNumber: typeof item.stepNumber === "number" ? item.stepNumber : idx + 1,
            category:
              item.category === "completeness" ||
              item.category === "imagery" ||
              item.category === "composition"
                ? item.category
                : "brand",
            title: typeof item.title === "string" ? item.title : "Design thinking",
            detail: typeof item.detail === "string" ? item.detail : "",
          }))
      : undefined;

    const clarifyingPrompt: AgentClarifyingPrompt | undefined =
      isRecord(entry.clarifyingPrompt) && Array.isArray(entry.clarifyingPrompt.groups)
        ? {
            summary:
              typeof entry.clarifyingPrompt.summary === "string"
                ? entry.clarifyingPrompt.summary
                : "",
            groups: entry.clarifyingPrompt.groups
              .filter((g): g is Record<string, unknown> => isRecord(g) && Array.isArray(g.options))
              .map((g, idx) => ({
                id: typeof g.id === "string" && g.id ? g.id : `group-${idx + 1}`,
                label: typeof g.label === "string" && g.label ? g.label : `Detail ${idx + 1}`,
                required: Boolean(g.required),
                allowMultiple: Boolean(g.allowMultiple),
                placeholder: typeof g.placeholder === "string" ? g.placeholder : undefined,
                options: (g.options as unknown[]).filter((opt): opt is string => typeof opt === "string"),
              }))
              .filter((g) => g.options.length > 0),
          }
        : undefined;

    const appliedTools = Array.isArray(entry.appliedTools)
      ? entry.appliedTools.filter((t): t is string => typeof t === "string")
      : undefined;

    const selectedChips = isRecord(entry.selectedChips)
      ? Object.fromEntries(
          Object.entries(entry.selectedChips)
            .filter(([, v]) => Array.isArray(v))
            .map(([k, v]) => [k, (v as unknown[]).filter((s): s is string => typeof s === "string")]),
        )
      : undefined;

    valid.push({
      id,
      role,
      text,
      ...(appliedTools?.length ? { appliedTools } : {}),
      ...(thoughtSteps?.length ? { thoughtSteps } : {}),
      ...(clarifyingPrompt?.groups.length ? { clarifyingPrompt } : {}),
      ...(selectedChips && Object.keys(selectedChips).length ? { selectedChips } : {}),
      ...(typeof entry.createdAt === "string" ? { createdAt: entry.createdAt } : {}),
    });
  }
  return valid;
}

export function extractLearnedFactsFromPrompt(prompt: string): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return [];
  const prefixMatch = trimmed.match(/^Here are the campaign details to complete the poster:\s*([\s\S]+)$/i);
  const body = prefixMatch ? prefixMatch[1] : trimmed;
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 6 && line.length <= 220);

  if (prefixMatch) {
    return lines.slice(0, 8);
  }
  // Keep concise structured lines ("Key: value") from longer prompts
  return lines.filter((line) => /^[A-Za-z0-9 /&()-]{2,40}:\s+\S+/.test(line)).slice(0, 6);
}

export function buildPastCampaignMemory(rows: RawProjectRow[]): PastCampaignMemoryItem[] {
  return rows.map((row) => {
    const canvas = isRecord(row.canvas_state) ? row.canvas_state : null;
    const rawElements = Array.isArray(canvas?.elements) ? (canvas.elements as CanvasElement[]) : [];
    const canvasHighlights = Array.from(
      new Set(
        rawElements
          .filter((el) => el && el.type === "text" && !el.hidden && typeof el.text === "string" && el.text.trim().length > 0)
          .map((el) => (el as { text: string }).text.trim().replace(/\s+/g, " ").slice(0, 180)),
      ),
    ).slice(0, 6);

    const photoSources = Array.from(
      new Set(
        rawElements
          .filter((el) => el && el.type === "image" && !el.hidden && typeof el.src === "string" && el.src.startsWith("/api/graphic-designer/photos/"))
          .map((el) => (el as { src: string }).src),
      ),
    ).slice(0, 3);

    const conversation = readAgentConversationFromPlan(row.design_plan);
    const planFacts =
      isRecord(row.design_plan) && Array.isArray(row.design_plan.agentMemory)
        ? (row.design_plan.agentMemory as unknown[]).filter((f): f is string => typeof f === "string" && f.trim().length > 0)
        : [];
    const convoFacts = conversation
      .filter((msg) => msg.role === "user")
      .flatMap((msg) => extractLearnedFactsFromPrompt(msg.text));

    const learnedDetails = Array.from(new Set([...planFacts, ...convoFacts])).slice(0, 10);

    return {
      projectId: row.id,
      title: row.title,
      deliverable: row.deliverable.replaceAll("_", " "),
      updatedAt: row.updated_at ?? "",
      templateStyle: typeof canvas?.templateStyle === "string" ? canvas.templateStyle : null,
      brief: row.brief.slice(0, 400),
      ...(row.copy_text?.trim() ? { copyText: row.copy_text.trim().slice(0, 300) } : {}),
      canvasHighlights,
      learnedDetails,
      photoSources,
    };
  });
}

export function mergeDesignPlanWithConversation(
  existingPlan: unknown,
  messages: PersistedAgentMessage[],
  newFacts: string[] = [],
): Record<string, unknown> {
  const base: Record<string, unknown> = isRecord(existingPlan)
    ? { ...existingPlan }
    : {
        title: "Studio session",
        totalCredits: 0,
        nodes: [],
        notes: [],
      };

  const existingMemory = Array.isArray(base.agentMemory)
    ? (base.agentMemory as unknown[]).filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    : [];
  const mergedMemory = Array.from(new Set([...existingMemory, ...newFacts])).slice(-16);

  let trimmedMessages: PersistedAgentMessage[] = messages.slice(-24).map((msg) => ({
    ...msg,
    text: msg.text.slice(0, 1800),
    thoughtSteps: msg.thoughtSteps?.slice(0, 4).map((step) => ({
      ...step,
      title: step.title.slice(0, 90),
      detail: step.detail.slice(0, 350),
    })),
  }));

  const buildCandidate = () => ({
    ...base,
    agentConversation: trimmedMessages,
    ...(mergedMemory.length ? { agentMemory: mergedMemory } : {}),
  });

  // Stay comfortably under graphic_design_projects.design_plan 32768-byte check constraint
  let candidate = buildCandidate();
  while (Buffer.byteLength(JSON.stringify(candidate), "utf8") > 26000 && trimmedMessages.length > 2) {
    trimmedMessages = trimmedMessages.slice(1);
    candidate = buildCandidate();
  }
  if (Buffer.byteLength(JSON.stringify(candidate), "utf8") > 26000) {
    trimmedMessages = trimmedMessages.map((msg, idx) =>
      idx < trimmedMessages.length - 2
        ? { id: msg.id, role: msg.role, text: msg.text.slice(0, 600) }
        : msg,
    );
    candidate = buildCandidate();
  }

  return candidate;
}
