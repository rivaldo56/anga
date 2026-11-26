export type CanvasTextElement = {
  id: string;
  type: "text";
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  fontFamily: string;
  fontSize: number;
  locked: boolean;
  hidden: boolean;
};

export type CanvasImageElement = {
  id: string;
  type: "image" | "logo";
  src: string;
  alt: string;
  x: number;
  y: number;
  width: number;
  height: number;
  locked: boolean;
  hidden: boolean;
};

export type CanvasElement = CanvasTextElement | CanvasImageElement;

export type CanvasDocument = {
  width: number;
  height: number;
  background: string;
  elements: CanvasElement[];
};

const baseElementSchema = z.object({
  id: z.string().trim().min(1).max(100), x: z.number().finite().nonnegative(), y: z.number().finite().nonnegative(),
  width: z.number().finite().positive().max(8192), height: z.number().finite().positive().max(8192),
  locked: z.boolean(), hidden: z.boolean(),
});

export const canvasDocumentSchema = z.object({
  width: z.number().int().min(320).max(4096),
  height: z.number().int().min(320).max(4096),
  background: z.string().regex(/^#[0-9a-f]{6}$/i),
  elements: z.array(z.discriminatedUnion("type", [
    baseElementSchema.extend({ type: z.literal("text"), text: z.string().max(2_000), color: z.string().regex(/^#[0-9a-f]{6}$/i), fontFamily: z.string().min(1).max(120), fontSize: z.number().positive().max(500) }),
    baseElementSchema.extend({ type: z.enum(["image", "logo"]), src: z.url(), alt: z.string().min(1).max(240) }),
  ])).max(50),
}).strict();

export function createSchoolCanvasDocument(input: {
  width: number;
  height: number;
  schoolName: string;
  title: string;
  copyText: string;
  primaryColour?: string | null;
  secondaryColour?: string | null;
  typography?: string | null;
  logoUrl?: string | null;
}): CanvasDocument {
  const width = Math.min(input.width, 4096);
  const height = Math.min(input.height, 4096);
  const elements: CanvasElement[] = [
    { id: "school-name", type: "text", text: input.schoolName, x: width * 0.07, y: height * 0.08, width: width * 0.78, height: height * 0.1, color: input.secondaryColour ?? "#ffffff", fontFamily: input.typography ?? "Arial", fontSize: Math.max(28, width * 0.045), locked: false, hidden: false },
    { id: "headline", type: "text", text: input.copyText || input.title, x: width * 0.07, y: height * 0.34, width: width * 0.86, height: height * 0.3, color: "#ffffff", fontFamily: input.typography ?? "Arial", fontSize: Math.max(42, width * 0.075), locked: false, hidden: false },
  ];
  if (input.logoUrl) elements.push({ id: "school-logo", type: "logo", src: input.logoUrl, alt: `${input.schoolName} logo`, x: width * 0.78, y: height * 0.06, width: width * 0.15, height: width * 0.15, locked: false, hidden: false });
  return { width, height, background: input.primaryColour ?? "#1d4ed8", elements };
}

export type CanvasHistory = {
  past: CanvasDocument[];
  present: CanvasDocument;
  future: CanvasDocument[];
};

export type CanvasCommand =
  | { type: "add"; element: CanvasElement }
  | { type: "move"; id: string; dx: number; dy: number }
  | { type: "resize"; id: string; width: number; height: number }
  | { type: "layer"; id: string; direction: "front" | "back" | "forward" | "backward" }
  | { type: "toggleLock"; id: string }
  | { type: "toggleHidden"; id: string }
  | { type: "remove"; id: string }
  | { type: "updateText"; id: string; text: string }
  | { type: "undo" }
  | { type: "redo" };

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), Math.max(minimum, maximum));

function placeInside(document: CanvasDocument, element: CanvasElement): CanvasElement {
  const width = clamp(element.width, 1, document.width);
  const height = clamp(element.height, 1, document.height);
  return {
    ...element,
    width,
    height,
    x: clamp(element.x, 0, document.width - width),
    y: clamp(element.y, 0, document.height - height),
  };
}

export function createCanvasHistory(document: CanvasDocument): CanvasHistory {
  return { past: [], present: document, future: [] };
}

function commit(history: CanvasHistory, present: CanvasDocument): CanvasHistory {
  return { past: [...history.past, history.present], present, future: [] };
}

export function applyCanvasCommand(history: CanvasHistory, command: CanvasCommand): CanvasHistory {
  if (command.type === "undo") {
    const present = history.past.at(-1);
    return present
      ? { past: history.past.slice(0, -1), present, future: [history.present, ...history.future] }
      : history;
  }
  if (command.type === "redo") {
    const [present, ...future] = history.future;
    return present ? { past: [...history.past, history.present], present, future } : history;
  }

  if (command.type === "add") {
    if (history.present.elements.some(({ id }) => id === command.element.id)) return history;
    return commit(history, {
      ...history.present,
      elements: [...history.present.elements, placeInside(history.present, command.element)],
    });
  }

  const index = history.present.elements.findIndex(({ id }) => id === command.id);
  if (index < 0) return history;
  const current = history.present.elements[index];
  if ((command.type === "move" || command.type === "resize" || command.type === "remove" || command.type === "updateText") && current.locked) return history;

  if (command.type === "layer") {
    const target = command.direction === "front"
      ? history.present.elements.length - 1
      : command.direction === "back"
        ? 0
        : clamp(index + (command.direction === "forward" ? 1 : -1), 0, history.present.elements.length - 1);
    if (target === index) return history;
    const elements = [...history.present.elements];
    const [element] = elements.splice(index, 1);
    elements.splice(target, 0, element);
    return commit(history, { ...history.present, elements });
  }

  const next = command.type === "move"
    ? placeInside(history.present, { ...current, x: current.x + command.dx, y: current.y + command.dy })
    : command.type === "resize"
      ? placeInside(history.present, { ...current, width: command.width, height: command.height })
      : command.type === "toggleLock"
        ? { ...current, locked: !current.locked }
        : command.type === "toggleHidden"
          ? { ...current, hidden: !current.hidden }
          : command.type === "updateText" && current.type === "text"
            ? { ...current, text: command.text }
            : null;

  if (command.type === "remove") {
    return commit(history, { ...history.present, elements: history.present.elements.filter(({ id }) => id !== command.id) });
  }
  if (!next) return history;
  const elements = history.present.elements.map((element, elementIndex) => elementIndex === index ? next : element) as CanvasElement[];
  return commit(history, { ...history.present, elements });
}

export async function exportCanvasDocument(
  canvas: HTMLCanvasElement,
  document: CanvasDocument,
  loadImage: (src: string) => Promise<HTMLImageElement>,
): Promise<void> {
  canvas.width = document.width;
  canvas.height = document.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas export is unavailable in this browser.");

  context.clearRect(0, 0, document.width, document.height);
  context.fillStyle = document.background;
  context.fillRect(0, 0, document.width, document.height);

  for (const element of document.elements) {
    if (element.hidden) continue;
    if (element.type === "text") {
      context.fillStyle = element.color;
      context.font = `${element.fontSize}px ${element.fontFamily}`;
      context.textBaseline = "top";
      context.fillText(element.text, element.x, element.y, element.width);
      continue;
    }
    const image = await loadImage(element.src);
    context.drawImage(image, element.x, element.y, element.width, element.height);
  }
}
import { z } from "zod";
