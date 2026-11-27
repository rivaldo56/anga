import { z } from "zod";
import { buildSchoolPosterDocument, type BrandPalette, type ExtractedTemplateCopy } from "./poster-layouts";
import { GRAPHIC_DESIGN_STYLES, type GraphicDesignStyleId } from "./templates";
import type {
  CanvasDocument,
  CanvasElement,
  CanvasGradient,
  CanvasImageElement,
  CanvasImageScrim,
  CanvasShapeElement,
  CanvasTextElement,
  SchoolCanvasTemplateInput,
} from "./types";

export type {
  CanvasDocument,
  CanvasElement,
  CanvasGradient,
  CanvasImageElement,
  CanvasImageScrim,
  CanvasShapeElement,
  CanvasTextElement,
  SchoolCanvasTemplateInput,
};

const hexColourSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
const imageSrcSchema = z.union([
  z.url({ protocol: /^https?$/ }),
  z.string().regex(/^\/(?!.*(?:^|\/)\.\.?(?:\/|$))[a-zA-Z0-9._/-]+(?:\?v=[a-zA-Z0-9._-]+)?$/),
]);

const baseElementSchema = z.object({
  id: z.string().trim().min(1).max(100),
  x: z.number().finite().nonnegative(),
  y: z.number().finite().nonnegative(),
  width: z.number().finite().positive().max(8192),
  height: z.number().finite().positive().max(8192),
  locked: z.boolean(),
  hidden: z.boolean(),
});

const STYLE_IDS = GRAPHIC_DESIGN_STYLES.map((style) => style.id) as [
  GraphicDesignStyleId,
  ...GraphicDesignStyleId[],
];

export const canvasDocumentSchema = z.object({
  width: z.number().int().min(320).max(4096),
  height: z.number().int().min(320).max(4096),
  background: hexColourSchema,
  backgroundGradient: z.object({
    angle: z.number().finite().min(0).max(360).optional(),
    from: hexColourSchema,
    to: hexColourSchema,
  }).strict().optional(),
  templateStyle: z.enum(STYLE_IDS).optional(),
  elements: z.array(z.discriminatedUnion("type", [
    baseElementSchema.extend({
      type: z.literal("text"),
      text: z.string().max(2_000),
      color: hexColourSchema,
      fontFamily: z.string().min(1).max(120),
      fontSize: z.number().positive().max(500),
      fontWeight: z.number().int().min(100).max(900).optional(),
      fontStyle: z.enum(["normal", "italic"]).optional(),
      textAlign: z.enum(["left", "center", "right"]).optional(),
      lineHeight: z.number().finite().min(0.8).max(2.5).optional(),
      letterSpacing: z.number().finite().min(-5).max(40).optional(),
      textTransform: z.enum(["none", "uppercase"]).optional(),
      shadow: z.boolean().optional(),
    }),
    baseElementSchema.extend({
      type: z.literal("shape"),
      shapeKind: z.enum(["rect", "rounded_rect", "circle", "pill", "line", "wave", "arch", "step"]),
      fill: z.union([hexColourSchema, z.literal("transparent")]),
      gradientStops: z.array(hexColourSchema).min(2).max(5).optional(),
      stroke: hexColourSchema.optional(),
      strokeWidth: z.number().finite().min(0).max(64).optional(),
      radius: z.number().finite().min(0).max(2048).optional(),
      opacity: z.number().finite().min(0).max(1).optional(),
      rotation: z.number().finite().min(-360).max(360).optional(),
    }),
    baseElementSchema.extend({
      type: z.enum(["image", "logo"]),
      src: imageSrcSchema,
      alt: z.string().min(1).max(240),
      radius: z.number().finite().min(0).max(2048).optional(),
      objectFit: z.enum(["contain", "cover"]).optional(),
      clipShape: z.enum(["none", "circle", "rounded", "arch", "wave"]).optional(),
      opacity: z.number().finite().min(0).max(1).optional(),
      scrim: z.object({
        direction: z.enum(["top", "bottom"]),
        color: hexColourSchema,
        opacity: z.number().finite().min(0).max(1).optional(),
      }).strict().optional(),
    }),
  ])).max(50),
}).strict();

const FONT_STACKS: Record<string, string> = {
  Inter: '"Plus Jakarta Sans", "Avenir Next", Arial, sans-serif',
  Poppins: 'Poppins, "Plus Jakarta Sans", "Trebuchet MS", Arial, sans-serif',
  Montserrat: 'Montserrat, "Plus Jakarta Sans", "Trebuchet MS", sans-serif',
  "Nunito Sans": '"Plus Jakarta Sans", "Nunito Sans", Verdana, sans-serif',
  Merriweather: 'Merriweather, "Playfair Display", Georgia, serif',
  "Playfair Display": '"Playfair Display", Georgia, "Times New Roman", serif',
  "Source Sans 3": '"Plus Jakarta Sans", "Source Sans 3", Tahoma, Arial, sans-serif',
  "Atkinson Hyperlegible": '"Plus Jakarta Sans", "Atkinson Hyperlegible", Verdana, Arial, sans-serif',
};

export function resolveFontStack(fontFamily?: string | null): string {
  if (!fontFamily) return FONT_STACKS.Poppins;
  return FONT_STACKS[fontFamily] ?? fontFamily;
}

function normalizeHex(hex: string | null | undefined, fallback: string): string {
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (n: number) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const [r1, g1, b1] = hexToRgb(normalizeHex(hexA, "#0f4c3a"));
  const [r2, g2, b2] = hexToRgb(normalizeHex(hexB, "#ffffff"));
  const t = Math.min(1, Math.max(0, weightB));
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastInk(backgroundHex: string): string {
  return relativeLuminance(normalizeHex(backgroundHex, "#ffffff")) > 0.38 ? "#0f172a" : "#ffffff";
}

export function buildBrandPalette(primaryColour?: string | null, secondaryColour?: string | null): BrandPalette {
  const primary = normalizeHex(primaryColour, "#0d4a3a");
  const secondary = normalizeHex(secondaryColour, "#e8a838");
  return {
    primary,
    secondary,
    primaryDark: mixHex(primary, "#070b14", 0.52),
    primaryDeep: mixHex(primary, "#05080f", 0.72),
    primaryTint: mixHex(primary, "#faf9f5", 0.91),
    primarySoft: mixHex(primary, "#ffffff", 0.78),
    secondaryTint: mixHex(secondary, "#fffcf5", 0.85),
    secondarySoft: mixHex(secondary, "#ffffff", 0.65),
    onPrimary: contrastInk(primary),
    onSecondary: contrastInk(secondary),
    onLight: "#0f172a",
    mutedLight: mixHex(primary, "#475569", 0.55),
  };
}

function clampSentence(text: string | null | undefined, maxChars: number): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars - 1);
  const lastBreak = Math.max(slice.lastIndexOf("."), slice.lastIndexOf(","), slice.lastIndexOf(" "));
  return `${(lastBreak > maxChars * 0.45 ? slice.slice(0, lastBreak) : slice).trim()}…`;
}

function schoolInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "AA";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function extractHighlights(raw: string | null | undefined, fallbacks: string[], count: number, maxLen = 26): string[] {
  const parsed = (raw ?? "")
    .split(/[;,\n•·]+/)
    .map((item) => item.replace(/^(and|with|a|the)\s+/i, "").trim())
    .filter((item) => item.length >= 3)
    .map((item) => clampSentence(item, maxLen));

  const merged = [...parsed];
  for (const fallback of fallbacks) {
    if (merged.length >= count) break;
    if (!merged.some((item) => item.toLowerCase() === fallback.toLowerCase())) {
      merged.push(fallback);
    }
  }
  return merged.slice(0, count);
}

function formatContactItems(input: SchoolCanvasTemplateInput): string[] {
  const items: string[] = [];
  if (input.contactPhone?.trim()) items.push(input.contactPhone.trim());
  if (input.contactEmail?.trim()) items.push(input.contactEmail.trim());
  if (input.websiteUrl?.trim()) {
    items.push(input.websiteUrl.trim().replace(/^https?:\/\//i, "").replace(/\/$/, ""));
  }
  if (input.location?.trim() && items.length < 3) items.push(input.location.trim());
  return items;
}

function extractTemplateCopy(input: SchoolCanvasTemplateInput): ExtractedTemplateCopy {
  const lines = (input.copyText ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const headline = clampSentence(lines[0] || input.title || input.schoolName, 54);
  const rawCta = lines.length > 1 && lines[lines.length - 1].length <= 34 ? lines[lines.length - 1] : "";
  const middleCopy = lines.length > 2
    ? lines.slice(1, -1).join(" ")
    : lines.length === 2 && !rawCta
      ? lines[1]
      : "";

  const subcopy = clampSentence(
    middleCopy
      || input.brief
      || input.uniqueSellingPoints
      || input.admissionsInformation
      || input.curriculum
      || `Empowering learners at ${input.schoolName} with strong foundations and curiosity.`,
    102,
  );

  const curriculumShort = clampSentence(input.curriculum, 32);
  const locationShort = clampSentence(input.location, 28);
  const ageGroupsShort = clampSentence(input.ageGroups, 30);
  const kicker = clampSentence(
    lines[0] && input.title && lines[0].toLowerCase() !== input.title.toLowerCase()
      ? input.title
      : curriculumShort || "Admissions Open",
    32,
  );

  const cta = clampSentence(rawCta || "Enroll Now", 22);
  const metaLine = [locationShort, curriculumShort].filter(Boolean).join("  ·  ") || input.schoolName;
  const contactItems = formatContactItems(input);
  const contactBarText = contactItems.length
    ? contactItems.join("   |   ")
    : `${input.schoolName}  ·  ${curriculumShort || "Visit Campus"}`;

  const pillars = extractHighlights(
    input.uniqueSellingPoints || input.brief,
    ["Inquiry-Led Academics", "Safe & Caring Campus", "STEAM & Discovery Labs"],
    3,
    26,
  );

  const facilityItems = extractHighlights(
    input.facilities,
    ["Smart Classrooms", "Science Lab", "Digital Studio", "Library", "Sports Grounds", "Creative Arts"],
    5,
    22,
  );

  const stepItems = extractHighlights(
    `${input.uniqueSellingPoints ?? ""};${input.facilities ?? ""};${input.extracurriculars ?? ""}`,
    ["Focused Curriculum", "Hands-On Learning", "Dedicated Educators", "Modern Labs", "Holistic Growth"],
    5,
    24,
  );

  return {
    schoolName: clampSentence(input.schoolName, 40),
    initials: schoolInitials(input.schoolName),
    kicker,
    headline,
    subcopy,
    cta,
    hasExplicitCta: Boolean(rawCta),
    metaLine: clampSentence(metaLine, 50),
    ageGroups: ageGroupsShort || curriculumShort || "K–12 Learning Community",
    contactBarText: clampSentence(contactBarText, 82),
    websiteDisplay: clampSentence(
      input.websiteUrl?.trim().replace(/^https?:\/\//i, "").replace(/\/$/, "")
        || input.location?.trim()
        || input.schoolName,
      44,
    ),
    pillars,
    facilityItems,
    stepItems,
  };
}

function makeLogoOrMonogram(
  input: SchoolCanvasTemplateInput,
  box: { x: number; y: number; size: number },
  badgeStyle: { fill: string; stroke?: string; strokeWidth?: number; circle?: boolean; ink: string; fontFamily: string },
  initials: string,
): CanvasElement[] {
  const radius = badgeStyle.circle ? Math.round(box.size / 2) : Math.round(box.size * 0.22);
  const elements: CanvasElement[] = [
    {
      id: "logo-badge",
      type: "shape",
      shapeKind: badgeStyle.circle ? "circle" : "rounded_rect",
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: Math.round(box.size),
      height: Math.round(box.size),
      fill: badgeStyle.fill,
      stroke: badgeStyle.stroke,
      strokeWidth: badgeStyle.strokeWidth ?? 0,
      radius,
      locked: false,
      hidden: false,
    },
  ];

  if (input.logoUrl) {
    const pad = Math.round(box.size * 0.14);
    elements.push({
      id: "school-logo",
      type: "logo",
      src: input.logoUrl,
      alt: `${input.schoolName} logo`,
      x: Math.round(box.x + pad),
      y: Math.round(box.y + pad),
      width: Math.round(box.size - pad * 2),
      height: Math.round(box.size - pad * 2),
      radius: badgeStyle.circle ? Math.round((box.size - pad * 2) / 2) : Math.round(radius * 0.6),
      objectFit: "contain",
      locked: false,
      hidden: false,
    });
  } else {
    elements.push({
      id: "school-monogram",
      type: "text",
      text: initials,
      x: Math.round(box.x),
      y: Math.round(box.y + box.size * 0.29),
      width: Math.round(box.size),
      height: Math.round(box.size * 0.48),
      color: badgeStyle.ink,
      fontFamily: badgeStyle.fontFamily,
      fontSize: Math.round(box.size * 0.38),
      fontWeight: 800,
      textAlign: "center",
      lineHeight: 1.05,
      locked: false,
      hidden: false,
    });
  }

  return elements;
}

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), Math.max(minimum, maximum));

function placeInside(document: Pick<CanvasDocument, "width" | "height">, element: CanvasElement): CanvasElement {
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

function finalizeDocument(doc: CanvasDocument): CanvasDocument {
  return {
    ...doc,
    elements: doc.elements.map((el) => placeInside(doc, el)),
  };
}

export function createSchoolCanvasDocument(input: SchoolCanvasTemplateInput): CanvasDocument {
  const width = Math.min(Math.max(Math.round(input.width), 320), 4096);
  const height = Math.min(Math.max(Math.round(input.height), 320), 4096);
  const style: GraphicDesignStyleId = input.templateStyle ?? "campus_prospectus";
  const palette = buildBrandPalette(input.primaryColour, input.secondaryColour);
  const copy = extractTemplateCopy(input);
  const primaryFont = input.typography ?? "Poppins";
  const displaySerif = '"Playfair Display", Georgia, serif';

  const doc = buildSchoolPosterDocument({
    width,
    height,
    style,
    palette,
    copy,
    primaryFont,
    displaySerif,
    input,
    makeLogoOrMonogram: (box, badgeStyle) => makeLogoOrMonogram(input, box, badgeStyle, copy.initials),
  });

  return finalizeDocument(doc);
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
  | {
      type: "updateStyle";
      id: string;
      color?: string;
      fill?: string;
      stroke?: string;
      fontSize?: number;
      fontWeight?: number;
      fontStyle?: "normal" | "italic";
      textAlign?: "left" | "center" | "right";
      shadow?: boolean;
      opacity?: number;
    }
  | {
      type: "updateImage";
      id: string;
      src?: string;
      alt?: string;
      clipShape?: "none" | "circle" | "rounded" | "arch" | "wave";
      objectFit?: "contain" | "cover";
      opacity?: number;
    }
  | { type: "setBackground"; background: string; backgroundGradient?: CanvasGradient }
  | { type: "applyDocument"; document: CanvasDocument }
  | { type: "undo" }
  | { type: "redo" };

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
  if (command.type === "applyDocument") {
    return commit(history, command.document);
  }
  if (command.type === "setBackground") {
    return commit(history, {
      ...history.present,
      background: command.background,
      backgroundGradient: command.backgroundGradient,
    });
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
  if ((command.type === "move" || command.type === "resize" || command.type === "remove" || command.type === "updateText" || command.type === "updateStyle" || command.type === "updateImage") && current.locked) return history;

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
            : command.type === "updateStyle" && current.type === "text"
              ? {
                  ...current,
                  color: command.color ?? current.color,
                  fontSize: command.fontSize ?? current.fontSize,
                  fontWeight: command.fontWeight ?? current.fontWeight,
                  fontStyle: command.fontStyle ?? current.fontStyle,
                  textAlign: command.textAlign ?? current.textAlign,
                  shadow: command.shadow ?? current.shadow,
                }
              : command.type === "updateStyle" && current.type === "shape"
                ? {
                    ...current,
                    fill: command.fill ?? current.fill,
                    stroke: command.stroke ?? current.stroke,
                    opacity: command.opacity ?? current.opacity,
                    gradientStops: command.fill ? undefined : current.gradientStops,
                  }
                : command.type === "updateImage" && (current.type === "image" || current.type === "logo")
                  ? {
                      ...current,
                      src: command.src ?? current.src,
                      alt: command.alt ?? current.alt,
                      clipShape: command.clipShape ?? current.clipShape,
                      objectFit: command.objectFit ?? current.objectFit,
                      opacity: command.opacity ?? current.opacity,
                    }
                  : null;

  if (command.type === "remove") {
    return commit(history, { ...history.present, elements: history.present.elements.filter(({ id }) => id !== command.id) });
  }
  if (!next) return history;
  const elements = history.present.elements.map((element, elementIndex) => elementIndex === index ? next : element) as CanvasElement[];
  return commit(history, { ...history.present, elements });
}

export function reconcileCanvasLogo(
  document: CanvasDocument,
  logoUrl: string | null | undefined,
  schoolName: string,
): CanvasDocument {
  if (!logoUrl) return document;

  const hasLogo = document.elements.some((element) => element.type === "logo");
  if (hasLogo) {
    return {
      ...document,
      elements: document.elements.map((element) =>
        element.type === "logo" ? { ...element, src: logoUrl, hidden: false } : element,
      ),
    };
  }

  const monogramIndex = document.elements.findIndex((element) => element.id === "school-monogram");
  if (monogramIndex === -1) return document;

  const badge = document.elements.find((element) => element.id === "logo-badge");
  const monogram = document.elements[monogramIndex];
  const box = badge
    ? {
        x: badge.x,
        y: badge.y,
        width: badge.width,
        height: badge.height,
        pad: Math.round(Math.min(badge.width, badge.height) * 0.14),
        isCircle: badge.type === "shape" && badge.shapeKind === "circle",
      }
    : {
        x: monogram.x,
        y: monogram.y,
        width: monogram.width,
        height: monogram.height,
        pad: 0,
        isCircle: false,
      };

  const logoElement: CanvasImageElement = {
    id: "school-logo",
    type: "logo",
    src: logoUrl,
    alt: `${schoolName} logo`,
    x: Math.round(box.x + box.pad),
    y: Math.round(box.y + box.pad),
    width: Math.max(12, Math.round(box.width - box.pad * 2)),
    height: Math.max(12, Math.round(box.height - box.pad * 2)),
    radius: box.isCircle ? Math.round((box.width - box.pad * 2) / 2) : Math.round(Math.min(box.width, box.height) * 0.12),
    objectFit: "contain",
    locked: monogram.locked,
    hidden: false,
  };

  return {
    ...document,
    elements: document.elements.map((element, idx) => (idx === monogramIndex ? logoElement : element)),
  };
}

function traceRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(Math.max(0, radius), width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function traceWaveSweep(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x + width, y);
  context.bezierCurveTo(
    x + width * 0.96,
    y + height * 0.36,
    x + width * 0.68,
    y + height * 0.56,
    x + width * 0.72,
    y + height,
  );
  context.lineTo(x, y + height);
  context.closePath();
}

function traceArch(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const topRadius = Math.min(width / 2, height * 0.45);
  context.beginPath();
  context.moveTo(x, y + height);
  context.lineTo(x, y + topRadius);
  context.quadraticCurveTo(x, y, x + width / 2, y);
  context.quadraticCurveTo(x + width, y, x + width, y + topRadius);
  context.lineTo(x + width, y + height);
  context.closePath();
}

function wrapTextLines(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    const words = paragraph.split(/\s+/);
    let currentLine = words[0] ?? "";
    for (let index = 1; index < words.length; index += 1) {
      const candidate = `${currentLine} ${words[index]}`;
      if (context.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = words[index];
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

export async function exportCanvasDocument(
  canvas: HTMLCanvasElement,
  document: CanvasDocument,
  loadImage: (src: string) => Promise<HTMLImageElement>,
): Promise<void> {
  const fonts = globalThis.document?.fonts;
  if (fonts?.load) {
    const requests = document.elements.filter((element): element is CanvasTextElement => element.type === "text" && !element.hidden)
      .map((element) => `${element.fontStyle === "italic" ? "italic " : ""}${element.fontWeight ?? 400} ${element.fontSize}px ${resolveFontStack(element.fontFamily)}`);
    await Promise.all([...new Set(requests)].map((font) => fonts.load(font)));
  }
  canvas.width = document.width;
  canvas.height = document.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas export is unavailable in this browser.");

  context.clearRect(0, 0, document.width, document.height);
  if (document.backgroundGradient && typeof context.createLinearGradient === "function") {
    const rad = ((document.backgroundGradient.angle ?? 135) * Math.PI) / 180;
    const cx = document.width / 2;
    const cy = document.height / 2;
    const half = Math.hypot(document.width, document.height) / 2;
    const gradient = context.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half,
    );
    gradient.addColorStop(0, document.backgroundGradient.from);
    gradient.addColorStop(1, document.backgroundGradient.to);
    context.fillStyle = gradient;
  } else {
    context.fillStyle = document.background;
  }
  context.fillRect(0, 0, document.width, document.height);

  for (const element of document.elements) {
    if (element.hidden) continue;

    if (element.type === "shape") {
      context.save?.();
      if (element.rotation && typeof context.rotate === "function") {
        const cx = element.x + element.width / 2;
        const cy = element.y + element.height / 2;
        context.translate(cx, cy);
        context.rotate(element.rotation * Math.PI / 180);
        context.translate(-cx, -cy);
      }
      if (element.opacity !== undefined) context.globalAlpha = element.opacity;
      if (element.gradientStops && element.gradientStops.length >= 2 && typeof context.createLinearGradient === "function") {
        const gradient = context.createLinearGradient(element.x, element.y, element.x + element.width, element.y);
        element.gradientStops.forEach((stop, index) => {
          gradient.addColorStop(index / (element.gradientStops!.length - 1), stop);
        });
        context.fillStyle = gradient;
      } else {
        context.fillStyle = element.fill;
      }

      if (element.shapeKind === "rect" || element.shapeKind === "line") {
        context.fillRect(element.x, element.y, element.width, element.height);
        if (element.stroke && element.strokeWidth) {
          context.strokeStyle = element.stroke;
          context.lineWidth = element.strokeWidth;
          context.strokeRect?.(element.x, element.y, element.width, element.height);
        }
      } else if (element.shapeKind === "step") {
        if (typeof context.shadowColor === "string") {
          context.shadowColor = "rgba(0,0,0,0.28)";
          context.shadowBlur = Math.max(8, element.height * 0.45);
          context.shadowOffsetY = Math.max(4, element.height * 0.25);
        }
        if (typeof context.beginPath === "function" && typeof context.quadraticCurveTo === "function") {
          traceRoundedRect(context, element.x, element.y, element.width, element.height, 4);
          context.fill();
        } else {
          context.fillRect(element.x, element.y, element.width, element.height);
        }
      } else if (element.shapeKind === "wave" && typeof context.beginPath === "function" && typeof context.bezierCurveTo === "function") {
        traceWaveSweep(context, element.x, element.y, element.width, element.height);
        context.fill();
      } else if (element.shapeKind === "arch" && typeof context.beginPath === "function" && typeof context.quadraticCurveTo === "function") {
        traceArch(context, element.x, element.y, element.width, element.height);
        context.fill();
        if (element.stroke && element.strokeWidth) {
          context.strokeStyle = element.stroke;
          context.lineWidth = element.strokeWidth;
          context.stroke();
        }
      } else if (element.shapeKind === "circle" && typeof context.beginPath === "function" && typeof context.arc === "function") {
        const radius = Math.min(element.width, element.height) / 2;
        context.beginPath();
        context.arc(element.x + element.width / 2, element.y + element.height / 2, radius, 0, Math.PI * 2);
        context.closePath?.();
        context.fill();
        if (element.stroke && element.strokeWidth) {
          context.strokeStyle = element.stroke;
          context.lineWidth = element.strokeWidth;
          context.stroke();
        }
      } else if (typeof context.beginPath === "function" && typeof context.quadraticCurveTo === "function") {
        const radius = element.shapeKind === "pill" ? Math.min(element.width, element.height) / 2 : (element.radius ?? 16);
        traceRoundedRect(context, element.x, element.y, element.width, element.height, radius);
        context.fill();
        if (element.stroke && element.strokeWidth) {
          context.strokeStyle = element.stroke;
          context.lineWidth = element.strokeWidth;
          context.stroke();
        }
      } else {
        context.fillRect(element.x, element.y, element.width, element.height);
      }
      context.restore?.();
      continue;
    }

    if (element.type === "text") {
      const displayText = element.textTransform === "uppercase" ? element.text.toUpperCase() : element.text;
      const fontStack = resolveFontStack(element.fontFamily);
      const stylePrefix = element.fontStyle === "italic" ? "italic " : "";
      const weightPrefix = element.fontWeight ? `${element.fontWeight} ` : "";
      context.save?.();
      if (element.shadow && typeof context.shadowColor === "string") {
        context.shadowColor = "rgba(8, 12, 24, 0.36)";
        context.shadowBlur = Math.max(8, element.fontSize * 0.2);
        context.shadowOffsetY = Math.max(2, element.fontSize * 0.06);
      }
      context.fillStyle = element.color;
      context.font = `${stylePrefix}${weightPrefix}${element.fontSize}px ${fontStack}`;
      context.textBaseline = "top";
      if ("letterSpacing" in context) context.letterSpacing = `${element.letterSpacing ?? 0}px`;

      if (typeof context.measureText !== "function") {
        context.fillText(displayText, element.x, element.y, element.width);
        context.restore?.();
        continue;
      }

      const align = element.textAlign ?? "left";
      context.textAlign = align;
      const drawX = align === "center"
        ? element.x + element.width / 2
        : align === "right"
          ? element.x + element.width
          : element.x;
      const lineHeight = element.fontSize * (element.lineHeight ?? 1.2);
      const lines = wrapTextLines(context, displayText, element.width);

      lines.forEach((line, lineIndex) => {
        const lineY = element.y + lineIndex * lineHeight;
        if (lineY + element.fontSize > element.y + element.height) return;
        const measured = context.measureText(line).width;
        if (measured > element.width) {
          context.fillText(line, drawX, lineY, element.width);
        } else {
          context.fillText(line, drawX, lineY);
        }
      });
      context.restore?.();
      continue;
    }

    const image = await loadImage(element.src);
    context.save?.();
    if (element.opacity !== undefined) context.globalAlpha = element.opacity;

    if (typeof context.beginPath === "function" && typeof context.clip === "function") {
      // Cover crops must stay inside their frame even without a decorative mask.
      if (typeof context.rect === "function") {
        context.beginPath();
        context.rect(element.x, element.y, element.width, element.height);
        context.clip();
      }
      if (element.clipShape === "circle" && typeof context.arc === "function") {
        const r = Math.min(element.width, element.height) / 2;
        context.beginPath();
        context.arc(element.x + element.width / 2, element.y + element.height / 2, r, 0, Math.PI * 2);
        context.closePath?.();
        context.clip();
      } else if (element.clipShape === "arch" && typeof context.quadraticCurveTo === "function") {
        traceArch(context, element.x, element.y, element.width, element.height);
        context.clip();
      } else if (element.clipShape === "wave" && typeof context.bezierCurveTo === "function") {
        traceWaveSweep(context, element.x, element.y, element.width, element.height);
        context.clip();
      } else if ((element.clipShape === "rounded" || element.radius) && typeof context.quadraticCurveTo === "function") {
        traceRoundedRect(context, element.x, element.y, element.width, element.height, element.radius ?? 24);
        context.clip();
      }
    }

    const naturalW = image.naturalWidth || image.width || 0;
    const naturalH = image.naturalHeight || image.height || 0;
    if (naturalW > 0 && naturalH > 0) {
      const scale = element.objectFit === "cover"
        ? Math.max(element.width / naturalW, element.height / naturalH)
        : Math.min(element.width / naturalW, element.height / naturalH);
      const drawW = naturalW * scale;
      const drawH = naturalH * scale;
      context.drawImage(image, element.x + (element.width - drawW) / 2, element.y + (element.height - drawH) / 2, drawW, drawH);
    } else {
      context.drawImage(image, element.x, element.y, element.width, element.height);
    }

    if (element.scrim && typeof context.createLinearGradient === "function") {
      const [sr, sg, sb] = hexToRgb(element.scrim.color);
      const alpha = element.scrim.opacity ?? 0.72;
      const scrimGrad = element.scrim.direction === "top"
        ? context.createLinearGradient(element.x, element.y, element.x, element.y + element.height * 0.68)
        : context.createLinearGradient(element.x, element.y + element.height, element.x, element.y + element.height * 0.35);
      scrimGrad.addColorStop(0, `rgba(${sr},${sg},${sb},${alpha})`);
      scrimGrad.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
      context.fillStyle = scrimGrad;
      context.fillRect(element.x, element.y, element.width, element.height);
    }

    context.restore?.();
  }
}
