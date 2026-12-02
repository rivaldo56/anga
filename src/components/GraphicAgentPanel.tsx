"use client";

import Image from "next/image";
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  ImagePlus,
  Loader2,
  RotateCcw,
  Send,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import type { PersistedAgentMessage } from "@/lib/graphic-designer/agent-memory";
import type { CanvasDocument } from "@/lib/graphic-designer/canvas";
import type {
  AgentProgressEvent,
  AgentThoughtCategory,
  AgentThoughtStep,
  RunAgentTurnResult,
} from "@/lib/graphic-designer/gemini-agent";

export type AgentPanelPhoto = {
  id: string;
  src: string;
  alt: string;
  source: "uploaded" | "curated";
};

export type AgentPanelApplyResult = {
  document: CanvasDocument;
  documentChanged?: boolean;
  generatedAssets: Array<{ id: string; src: string; alt: string; type?: "image" | "logo" }>;
  appliedTools: string[];
  reply: string;
};

type ChatMessage = PersistedAgentMessage;

type ClarificationSubmitMeta = {
  selectedClarificationMessageId: string;
  selectedChips: Record<string, string[]>;
};

type GraphicAgentPanelProps = {
  projectId?: string;
  initialMessages?: PersistedAgentMessage[];
  agentEndpoint: string;
  document: CanvasDocument;
  photos: AgentPanelPhoto[];
  selectedPhotoSrc?: string;
  uploadingPhoto?: boolean;
  canUploadPhoto?: boolean;
  variant?: "dock" | "panel";
  defaultExpanded?: boolean;
  autostartPrompt?: string;
  onAutostartConsumed?: () => void;
  onUploadPhotoFile?: (file: File) => Promise<{ id: string; src: string; alt: string } | null>;
  onCaptureCanvasPreview?: () => Promise<string | undefined>;
  onApplyAgentResult: (result: AgentPanelApplyResult) => void;
};

const STARTER_PROMPTS = [
  {
    label: "Assess brief & design",
    prompt:
      "Assess my brief against our School DNA, check if any poster details are missing, and compose the right layout or ask quick clarifying questions first.",
  },
  {
    label: "Build around uploaded photo",
    prompt:
      "Inspect my selected school photo and compose a clean, high-contrast poster layout around it while keeping the school logo and contact footer balanced.",
  },
  {
    label: "Polish spacing & contrast",
    prompt:
      "Visually review the current poster layout and refine element spacing, font hierarchy, alignment, and colour contrast so everything reads crisply.",
  },
  {
    label: "Generate custom visual",
    prompt:
      "Check if all poster facts are complete, then generate a bespoke editorial school visual tailored to our brief and brand colours.",
  },
] as const;

const CATEGORY_LABELS: Record<AgentThoughtCategory, string> = {
  brand: "Brand & Voice",
  completeness: "Details Check",
  imagery: "Imagery",
  composition: "Layout",
};

function formatStepNumber(num: number): string {
  return String(num).padStart(2, "0");
}

function ThoughtBubbleList({
  steps,
  live = false,
  elapsedSeconds = 0,
  onStop,
}: {
  steps: AgentThoughtStep[];
  live?: boolean;
  elapsedSeconds?: number;
  onStop?: () => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  if (steps.length === 0) return null;

  const toggleStep = (id: string) => {
    setExpandedIds((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <div className="gd-thought-chain" aria-label="Agent thought bubbles">
      <div className={`gd-thought-chain-header${live ? " gd-thought-chain-header-live" : ""}`}>
        <span className="gd-thought-chain-header-main">
          <Brain size={13} aria-hidden="true" />
          <span>
            {live
              ? `Thinking through your brief…${elapsedSeconds >= 3 ? ` (${elapsedSeconds}s)` : ""}`
              : `Thought process (${steps.length} steps)`}
          </span>
        </span>
        {live && onStop ? (
          <button type="button" className="gd-agent-stop-btn" onClick={onStop}>
            <X size={12} aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : null}
      </div>
      <div className="gd-thought-list">
        {steps.map((step, index) => {
          const isLastLive = live && index === steps.length - 1;
          const isOpen = expandedIds[step.id] ?? isLastLive;
          return (
            <div
              key={step.id}
              className={`gd-thought-bubble${isOpen ? " gd-thought-bubble-open" : ""}`}
            >
              <button
                type="button"
                className="gd-thought-trigger"
                aria-expanded={isOpen}
                onClick={() => toggleStep(step.id)}
              >
                <span className="gd-thought-num">{formatStepNumber(step.stepNumber)}</span>
                <span className="gd-thought-cat">{CATEGORY_LABELS[step.category]}</span>
                <span className="gd-thought-sep" aria-hidden="true">·</span>
                <span className="gd-thought-title">{step.title}</span>
                <span className="gd-thought-chevron" aria-hidden="true">
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </span>
              </button>
              {isOpen ? <p className="gd-thought-detail">{step.detail}</p> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildChipSelectionMap(list: PersistedAgentMessage[]): Record<string, Record<string, string[]>> {
  const map: Record<string, Record<string, string[]>> = {};
  for (const msg of list) {
    if (msg.selectedChips && Object.keys(msg.selectedChips).length > 0) {
      map[msg.id] = msg.selectedChips;
    }
  }
  return map;
}

function readLocalCachedMessages(projectId?: string): PersistedAgentMessage[] {
  if (!projectId || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`anga_agent_chat_${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PersistedAgentMessage =>
        Boolean(
          item &&
            typeof item === "object" &&
            typeof (item as { id?: unknown }).id === "string" &&
            ((item as { role?: unknown }).role === "user" || (item as { role?: unknown }).role === "assistant") &&
            typeof (item as { text?: unknown }).text === "string",
        ),
    );
  } catch {
    return [];
  }
}

export function GraphicAgentPanel({
  projectId,
  initialMessages = [],
  agentEndpoint,
  document,
  photos,
  selectedPhotoSrc,
  uploadingPhoto = false,
  canUploadPhoto = false,
  variant = "dock",
  defaultExpanded = true,
  autostartPrompt,
  onAutostartConsumed,
  onUploadPhotoFile,
  onCaptureCanvasPreview,
  onApplyAgentResult,
}: GraphicAgentPanelProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [messages, setMessages] = useState<ChatMessage[]>(() => initialMessages);
  const [promptInput, setPromptInput] = useState("");
  const [attachedSources, setAttachedSources] = useState<string[]>(() =>
    selectedPhotoSrc ? [selectedPhotoSrc] : [],
  );
  const [inspectCanvas, setInspectCanvas] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingSeconds, setLoadingSeconds] = useState(0);
  const [liveThoughts, setLiveThoughts] = useState<AgentThoughtStep[]>([]);
  const [liveToolLabel, setLiveToolLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [lastFailedRequest, setLastFailedRequest] = useState<{
    prompt: string;
    meta?: ClarificationSubmitMeta;
  } | null>(null);
  const [chipSelections, setChipSelections] = useState<Record<string, Record<string, string[]>>>(() =>
    buildChipSelectionMap(initialMessages),
  );

  const threadRef = useRef<HTMLDivElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const abortReasonRef = useRef<"manual" | "timeout" | null>(null);
  const latestStateRef = useRef({
    messages,
    document,
    attachedSources,
    selectedPhotoSrc,
    inspectCanvas,
    loading,
  });
  useEffect(() => {
    latestStateRef.current = {
      messages,
      document,
      attachedSources,
      selectedPhotoSrc,
      inspectCanvas,
      loading,
    };
  }, [messages, document, attachedSources, selectedPhotoSrc, inspectCanvas, loading]);

  useEffect(() => {
    if (!loading) {
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setLoadingSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [loading]);

  const stopCurrentTurn = () => {
    abortReasonRef.current = "manual";
    activeAbortRef.current?.abort();
  };

  const hasAutoStartedRef = useRef(false);
  const hydratedProjectRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!projectId || hydratedProjectRef.current === projectId) return;
    hydratedProjectRef.current = projectId;
    const cached = readLocalCachedMessages(projectId);
    if (cached.length <= initialMessages.length) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setMessages(cached);
      setChipSelections((current) => ({ ...buildChipSelectionMap(cached), ...current }));
    });
    return () => {
      cancelled = true;
    };
    // Only run once per projectId hydration after SSR mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (!projectId || typeof window === "undefined") return;
    if (messages.length === 0) return;
    try {
      window.localStorage.setItem(`anga_agent_chat_${projectId}`, JSON.stringify(messages.slice(-24)));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [messages, projectId]);

  const toggleAttachment = (src: string) => {
    setAttachedSources((current) => {
      if (current.includes(src)) {
        return current.filter((item) => item !== src);
      }
      if (current.length >= 4) {
        return [...current.slice(1), src];
      }
      return [...current, src];
    });
  };

  const handleInlinePhotoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !onUploadPhotoFile) return;

    setErrorMessage("");
    const uploaded = await onUploadPhotoFile(file);
    if (uploaded) {
      setAttachedSources((current) => {
        const deduped = [uploaded.src, ...current.filter((item) => item !== uploaded.src)];
        return deduped.slice(0, 4);
      });
    }
  };

  const toggleClarifyChip = (
    messageId: string,
    groupId: string,
    option: string,
    allowMultiple?: boolean,
  ) => {
    setChipSelections((current) => {
      const msgMap = current[messageId] ?? {};
      const existing = msgMap[groupId] ?? [];
      let nextGroup: string[];
      if (allowMultiple) {
        nextGroup = existing.includes(option)
          ? existing.filter((item) => item !== option)
          : [...existing, option];
      } else {
        nextGroup = existing.includes(option) ? [] : [option];
      }
      return {
        ...current,
        [messageId]: {
          ...msgMap,
          [groupId]: nextGroup,
        },
      };
    });
  };

  const sendPrompt = async (rawPrompt: string, clarificationMeta?: ClarificationSubmitMeta) => {
    const trimmed = rawPrompt.trim();
    const snap = latestStateRef.current;
    if (!trimmed || snap.loading) return;

    setIsExpanded(true);
    setErrorMessage("");
    setLastFailedRequest(null);
    setLoadingSeconds(0);
    setLoading(true);
    setLiveThoughts([]);
    setLiveToolLabel("Inspecting School DNA & past campaigns…");

    const controller = new AbortController();
    activeAbortRef.current = controller;
    abortReasonRef.current = null;
    let stallTimeoutId: number | undefined;

    const resetStallTimer = () => {
      if (stallTimeoutId !== undefined) window.clearTimeout(stallTimeoutId);
      stallTimeoutId = window.setTimeout(() => {
        abortReasonRef.current = "timeout";
        controller.abort();
      }, 35_000);
    };

    const totalTimeoutId = window.setTimeout(() => {
      abortReasonRef.current = "timeout";
      controller.abort();
    }, 65_000);
    resetStallTimer();

    const userMsg: ChatMessage = {
      id: `user-${crypto.randomUUID()}`,
      role: "user",
      text: trimmed,
    };

    const historyPayload = snap.messages.slice(-10).map((msg) => ({
      role: msg.role,
      text: msg.text,
    }));

    const effectiveAttachments =
      snap.attachedSources.length > 0
        ? snap.attachedSources
        : snap.selectedPhotoSrc
          ? [snap.selectedPhotoSrc]
          : [];

    setMessages((current) => [...current, userMsg]);

    try {
      const canvasSnapshotBase64 =
        snap.inspectCanvas && onCaptureCanvasPreview ? await onCaptureCanvasPreview() : undefined;

      if (controller.signal.aborted) {
        throw new Error("Request stopped before sending.");
      }

      const response = await fetch(agentEndpoint, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson, application/json",
        },
        body: JSON.stringify({
          prompt: trimmed,
          history: historyPayload,
          document: snap.document,
          attachedPhotoSources: effectiveAttachments,
          stream: true,
          ...(clarificationMeta ?? {}),
          ...(canvasSnapshotBase64 ? { canvasSnapshotBase64 } : {}),
        }),
      });

      resetStallTimer();

      const contentType = response.headers.get("content-type") ?? "";
      let payload: Partial<RunAgentTurnResult> & { error?: string } | null = null;

      if (contentType.includes("application/x-ndjson") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const processLine = (line: string) => {
          const clean = line.trim();
          if (!clean) return;
          const event = JSON.parse(clean) as AgentProgressEvent;
          if (event.type === "thought") {
            setLiveThoughts((prev) => [...prev, event.step]);
          } else if (event.type === "tool") {
            setLiveToolLabel(event.label);
          } else if (event.type === "result") {
            payload = event.payload;
          } else if (event.type === "error") {
            throw new Error(event.error || "The designer agent could not update the poster.");
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          resetStallTimer();
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            processLine(line);
          }
        }
        if (buffer.trim()) {
          processLine(buffer);
        }
      } else {
        payload = (await response.json().catch(() => null)) as
          | (Partial<RunAgentTurnResult> & { error?: string })
          | null;
      }

      if (!response.ok || !payload?.document) {
        throw new Error(payload?.error || "The designer agent could not update the poster.");
      }

      const replyText = payload.reply?.trim() || "Updated the poster composition.";
      const appliedTools = Array.isArray(payload.appliedTools) ? payload.appliedTools : [];
      const generatedAssets = Array.isArray(payload.generatedAssets) ? payload.generatedAssets : [];
      const thoughtSteps = Array.isArray(payload.thoughtSteps) ? payload.thoughtSteps : [];
      const clarifyingPrompt = payload.clarifyingPrompt;

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${crypto.randomUUID()}`,
          role: "assistant",
          text: replyText,
          appliedTools,
          thoughtSteps,
          ...(clarifyingPrompt ? { clarifyingPrompt } : {}),
        },
      ]);
      setPromptInput("");
      setLastFailedRequest(null);

      if (payload.documentChanged !== false || generatedAssets.length > 0 || appliedTools.length > 0) {
        onApplyAgentResult({
          document: payload.document,
          documentChanged: payload.documentChanged,
          generatedAssets,
          appliedTools,
          reply: replyText,
        });
      }
    } catch (error) {
      setMessages((current) => current.filter((item) => item.id !== userMsg.id));
      setLastFailedRequest({ prompt: trimmed, meta: clarificationMeta });
      if (abortReasonRef.current === "manual") {
        setErrorMessage("Stopped waiting for the agent. Click Retry whenever you're ready.");
      } else if (abortReasonRef.current === "timeout") {
        setErrorMessage("The agent took too long to respond and was reset. Click Retry to try again.");
      } else {
        setErrorMessage(
          error instanceof Error ? error.message : "The designer agent could not update the poster.",
        );
      }
    } finally {
      if (totalTimeoutId !== undefined) window.clearTimeout(totalTimeoutId);
      if (stallTimeoutId !== undefined) window.clearTimeout(stallTimeoutId);
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setLoading(false);
      setLoadingSeconds(0);
      setLiveThoughts([]);
      setLiveToolLabel("");
    }
  };

  useEffect(() => {
    if (!autostartPrompt || hasAutoStartedRef.current) return;
    if (initialMessages.length > 0 || readLocalCachedMessages(projectId).length > 0) {
      hasAutoStartedRef.current = true;
      onAutostartConsumed?.();
      return;
    }
    hasAutoStartedRef.current = true;
    onAutostartConsumed?.();
    void sendPrompt(autostartPrompt);
    // Intentionally triggers once on initial mount when studio opens from submission without prior conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autostartPrompt]);

  useEffect(() => {
    if (!isExpanded || !threadRef.current) return;
    threadRef.current.scrollTop = threadRef.current.scrollHeight;
  }, [messages, liveThoughts, loading, isExpanded]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendPrompt(promptInput);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendPrompt(promptInput);
    }
  };

  const submitClarifyingChips = (msg: ChatMessage) => {
    if (!msg.clarifyingPrompt) return;
    const selections = chipSelections[msg.id] ?? {};
    const parts: string[] = [];
    for (const group of msg.clarifyingPrompt.groups) {
      const picked = selections[group.id] ?? [];
      if (picked.length > 0) {
        parts.push(`${group.label}: ${picked.join(", ")}`);
      }
    }
    const extraNote = promptInput.trim();
    if (extraNote) {
      parts.push(`Additional notes: ${extraNote}`);
    }
    if (parts.length === 0) return;

    setMessages((current) =>
      current.map((item) =>
        item.id === msg.id ? { ...item, selectedChips: selections } : item,
      ),
    );
    void sendPrompt(
      `Here are the campaign details to complete the poster:\n${parts.join("\n")}`,
      {
        selectedClarificationMessageId: msg.id,
        selectedChips: selections,
      },
    );
  };

  const latestAssistantMsg = [...messages].reverse().find((m) => m.role === "assistant");

  if (!isExpanded) {
    return (
      <aside className={`gd-agent-dock gd-agent-dock-collapsed gd-agent-${variant}`} aria-labelledby="gd-agent-heading">
        <div className="gd-agent-dock-bar">
          <div className="gd-agent-dock-summary">
            <span className="gd-agent-icon-mark" aria-hidden="true">
              <Wand2 size={15} />
            </span>
            <div>
              <h3 id="gd-agent-heading">Gemini Designer Agent</h3>
              <p className="gd-agent-dock-preview">
                {loading
                  ? liveToolLabel || "Thinking through your design…"
                  : latestAssistantMsg?.text
                    ? latestAssistantMsg.text
                    : "Ask the designer agent to assess details, generate artwork, or restyle layers"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="button gd-agent-expand-btn"
            aria-expanded={false}
            onClick={() => setIsExpanded(true)}
          >
            <ChevronUp size={15} aria-hidden="true" />
            <span>Open agent chat</span>
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`gd-agent-dock gd-agent-dock-expanded gd-agent-${variant}`} aria-labelledby="gd-agent-heading">
      <header className="gd-agent-header">
        <div className="gd-agent-header-title">
          <span className="gd-agent-icon-mark" aria-hidden="true">
            <Wand2 size={15} />
          </span>
          <div>
            <p className="eyebrow">Gemini Designer Agent</p>
            <h3 id="gd-agent-heading">Reflective creative studio</h3>
          </div>
        </div>
        <div className="gd-agent-header-actions">
          <div className="gd-agent-starters" role="group" aria-label="Quick design actions">
            {STARTER_PROMPTS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="gd-agent-starter-btn"
                disabled={loading}
                onClick={() => void sendPrompt(item.prompt)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="gd-agent-collapse-btn"
            aria-expanded={true}
            aria-label="Minimize agent chat"
            onClick={() => setIsExpanded(false)}
          >
            <ChevronDown size={15} aria-hidden="true" />
            <span>Minimize</span>
          </button>
        </div>
      </header>

      <div ref={threadRef} className="gd-agent-thread" aria-live="polite" aria-label="Designer agent conversation">
        {messages.length === 0 && !loading ? (
          <div className="gd-agent-empty">
            <p>
              I help you create polished school visuals with minimal work—carrying forward your live School DNA, verified contacts, and details or styles from past campaigns so you never have to repeat yourself.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isLastMessage = idx === messages.length - 1;
            const selectedMap = chipSelections[msg.id] ?? {};
            const hasChipSelection = Object.values(selectedMap).some((list) => list.length > 0);
            return (
              <article
                key={msg.id}
                className={`gd-agent-msg gd-agent-msg-${msg.role}`}
              >
                {msg.role === "assistant" && msg.thoughtSteps && msg.thoughtSteps.length > 0 ? (
                  <ThoughtBubbleList steps={msg.thoughtSteps} />
                ) : null}
                <p className="gd-agent-msg-text">{msg.text}</p>
                {msg.role === "assistant" && msg.clarifyingPrompt && msg.clarifyingPrompt.groups.length > 0 ? (
                  <div className="gd-clarify-box" role="group" aria-label="Suggested missing poster details">
                    {msg.clarifyingPrompt.groups.map((group) => {
                      const picked = selectedMap[group.id] ?? [];
                      return (
                        <div key={group.id} className="gd-clarify-group">
                          <div className="gd-clarify-label">
                            <span>{group.label}</span>
                            {group.required ? <span className="gd-clarify-req">Key detail</span> : null}
                          </div>
                          <div className="gd-clarify-chips">
                            {group.options.map((option) => {
                              const active = picked.includes(option);
                              return (
                                <button
                                  key={option}
                                  type="button"
                                  disabled={loading}
                                  aria-pressed={active}
                                  className={`gd-clarify-chip${active ? " gd-clarify-chip-active" : ""}`}
                                  onClick={() =>
                                    toggleClarifyChip(msg.id, group.id, option, group.allowMultiple)
                                  }
                                >
                                  {option}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {isLastMessage ? (
                      <div className="gd-clarify-actions">
                        <button
                          type="button"
                          className="button gd-clarify-submit-btn"
                          disabled={loading || (!hasChipSelection && !promptInput.trim())}
                          onClick={() => submitClarifyingChips(msg)}
                        >
                          Apply selected details
                        </button>
                        <button
                          type="button"
                          className="button button-secondary gd-clarify-default-btn"
                          disabled={loading}
                          onClick={() =>
                            void sendPrompt(
                              "Use smart creative defaults aligned with our school's brand DNA and compose the full poster layout now.",
                            )
                          }
                        >
                          Use creative defaults
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                {msg.role === "assistant" && msg.appliedTools && msg.appliedTools.length > 0 ? (
                  <p className="gd-agent-msg-meta">{msg.appliedTools.join(" · ")}</p>
                ) : null}
              </article>
            );
          })
        )}

        {loading ? (
          <article className="gd-agent-msg gd-agent-msg-assistant gd-agent-msg-live">
            {liveThoughts.length > 0 ? (
              <ThoughtBubbleList
                steps={liveThoughts}
                live
                elapsedSeconds={loadingSeconds}
                onStop={stopCurrentTurn}
              />
            ) : (
              <div className="gd-thought-chain-header gd-thought-chain-header-live">
                <span className="gd-thought-chain-header-main">
                  <Loader2 size={13} className="gd-spin" aria-hidden="true" />
                  <span>
                    {liveToolLabel || "Assessing School DNA & poster requirements…"}
                    {loadingSeconds >= 3 ? ` (${loadingSeconds}s)` : ""}
                  </span>
                </span>
                <button type="button" className="gd-agent-stop-btn" onClick={stopCurrentTurn}>
                  <X size={12} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              </div>
            )}
            {liveThoughts.length > 0 && liveToolLabel ? (
              <p className="gd-agent-msg-meta">
                <Loader2 size={12} className="gd-spin" aria-hidden="true" /> {liveToolLabel}
              </p>
            ) : null}
          </article>
        ) : null}
      </div>

      {errorMessage ? (
        <div className="gd-agent-error" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span style={{ flex: 1 }}>{errorMessage}</span>
          {lastFailedRequest ? (
            <button
              type="button"
              className="button button-secondary gd-agent-retry-btn"
              disabled={loading}
              onClick={() => void sendPrompt(lastFailedRequest.prompt, lastFailedRequest.meta)}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="gd-agent-bottom-controls">
        <section className="gd-agent-attachments" aria-label="Reference photos for the agent">
          <div className="gd-agent-attachments-top">
            <span>Photos ({attachedSources.length}/4)</span>
            {canUploadPhoto && onUploadPhotoFile ? (
              <label className="gd-agent-upload-btn">
                <ImagePlus size={14} aria-hidden="true" />
                <span>{uploadingPhoto ? "Uploading…" : "Upload photo"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  disabled={uploadingPhoto || loading}
                  aria-label="Upload photo for designer agent"
                  onChange={(event) => void handleInlinePhotoUpload(event)}
                />
              </label>
            ) : null}
          </div>
          <div className="gd-agent-photo-strip">
            {photos.slice(0, 6).map((photo) => {
              const attached = attachedSources.includes(photo.src);
              return (
                <button
                  key={`agent-photo-${photo.id}`}
                  type="button"
                  aria-pressed={attached}
                  aria-label={`Attach photo ${photo.alt}`}
                  className={`gd-agent-photo-chip${attached ? " gd-agent-photo-chip-active" : ""}`}
                  onClick={() => toggleAttachment(photo.src)}
                >
                  <span className="gd-agent-photo-thumb">
                    <Image
                      src={photo.src}
                      alt={photo.alt}
                      fill
                      sizes="56px"
                      unoptimized
                      referrerPolicy="no-referrer"
                      style={{ objectFit: "cover" }}
                    />
                    {attached ? (
                      <span className="gd-agent-photo-check" aria-hidden="true">
                        <Check size={10} />
                      </span>
                    ) : null}
                  </span>
                  <span className="gd-agent-photo-label">{photo.alt}</span>
                </button>
              );
            })}
          </div>
        </section>

        <form className="gd-agent-composer" onSubmit={handleSubmit}>
          <div className="gd-agent-composer-top">
            <label className="gd-agent-inspect-toggle">
              <input
                type="checkbox"
                checked={inspectCanvas}
                onChange={(event) => setInspectCanvas(event.target.checked)}
              />
              <Eye size={14} aria-hidden="true" />
              <span>Inspect current poster</span>
            </label>
          </div>
          <div className="gd-agent-input-row">
            <textarea
              rows={2}
              value={promptInput}
              disabled={loading}
              aria-label="Prompt for Gemini Designer Agent"
              placeholder="Reply with missing trip/hiring details, attach a photo, or describe changes…"
              onChange={(event) => setPromptInput(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              type="submit"
              className="button gd-agent-send-btn"
              disabled={loading || !promptInput.trim()}
            >
              {loading ? (
                <>
                  <Loader2 size={15} className="gd-spin" aria-hidden="true" />
                  <span>Thinking…</span>
                </>
              ) : (
                <>
                  <Send size={15} aria-hidden="true" />
                  <span>Apply</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
