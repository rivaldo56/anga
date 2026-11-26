import type { GraphicDesignStyleId } from "./templates";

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
  fontWeight?: number;
  fontStyle?: "normal" | "italic";
  textAlign?: "left" | "center" | "right";
  lineHeight?: number;
  letterSpacing?: number;
  textTransform?: "none" | "uppercase";
  shadow?: boolean;
  locked: boolean;
  hidden: boolean;
};

export type CanvasShapeElement = {
  id: string;
  type: "shape";
  shapeKind: "rect" | "rounded_rect" | "circle" | "pill" | "line" | "wave" | "arch" | "step";
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  gradientStops?: string[];
  stroke?: string;
  strokeWidth?: number;
  radius?: number;
  opacity?: number;
  rotation?: number;
  locked: boolean;
  hidden: boolean;
};

export type CanvasImageScrim = {
  direction: "top" | "bottom";
  color: string;
  opacity?: number;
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
  radius?: number;
  objectFit?: "contain" | "cover";
  clipShape?: "none" | "circle" | "rounded" | "arch" | "wave";
  opacity?: number;
  scrim?: CanvasImageScrim;
  locked: boolean;
  hidden: boolean;
};

export type CanvasElement = CanvasTextElement | CanvasShapeElement | CanvasImageElement;

export type CanvasGradient = {
  angle?: number;
  from: string;
  to: string;
};

export type CanvasDocument = {
  width: number;
  height: number;
  background: string;
  backgroundGradient?: CanvasGradient;
  templateStyle?: GraphicDesignStyleId;
  elements: CanvasElement[];
};

export type SchoolCanvasTemplateInput = {
  width: number;
  height: number;
  schoolName: string;
  title: string;
  copyText: string;
  brief?: string | null;
  curriculum?: string | null;
  ageGroups?: string | null;
  facilities?: string | null;
  extracurriculars?: string | null;
  location?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  websiteUrl?: string | null;
  uniqueSellingPoints?: string | null;
  admissionsInformation?: string | null;
  primaryColour?: string | null;
  secondaryColour?: string | null;
  typography?: string | null;
  logoUrl?: string | null;
  photoUrl?: string | null;
  templateStyle?: GraphicDesignStyleId;
};
