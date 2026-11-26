import { CURATED_SCHOOL_PHOTOS, GRAPHIC_DESIGN_STYLES, type GraphicDesignCategoryId, type GraphicDesignStyleId } from "./templates";
import type { CanvasDocument, CanvasElement, CanvasTextElement, SchoolCanvasTemplateInput } from "./types";

export type BrandPalette = {
  primary: string;
  secondary: string;
  primaryDark: string;
  primaryDeep: string;
  primaryTint: string;
  primarySoft: string;
  secondaryTint: string;
  secondarySoft: string;
  onPrimary: string;
  onSecondary: string;
  onLight: string;
  mutedLight: string;
};

export type ExtractedTemplateCopy = {
  schoolName: string;
  initials: string;
  kicker: string;
  headline: string;
  subcopy: string;
  cta: string;
  hasExplicitCta: boolean;
  metaLine: string;
  ageGroups: string;
  contactBarText: string;
  websiteDisplay: string;
  pillars: string[];
  facilityItems: string[];
  stepItems: string[];
};

export type PosterBuildContext = {
  width: number;
  height: number;
  style: GraphicDesignStyleId;
  palette: BrandPalette;
  copy: ExtractedTemplateCopy;
  primaryFont: string;
  displaySerif: string;
  input: SchoolCanvasTemplateInput;
  makeLogoOrMonogram: (
    box: { x: number; y: number; size: number },
    badgeStyle: { fill: string; stroke?: string; strokeWidth?: number; circle?: boolean; ink: string; fontFamily: string },
  ) => CanvasElement[];
};

const DISPLAY_BOLD_SANS = 'Montserrat, "Plus Jakarta Sans", Arial, sans-serif';
const EDITORIAL_BODY = '"Plus Jakarta Sans", Poppins, Arial, sans-serif';

const clampNum = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), Math.max(minimum, maximum));

function estimateWrappedLines(text: string, boxWidth: number, fontSize: number, charWidthFactor = 0.56): number {
  const safeWidth = Math.max(boxWidth, fontSize * 2);
  const avgCharW = Math.max(1, fontSize * charWidthFactor);
  const paragraphs = text.split(/\r?\n/);
  let lines = 0;
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines += 1;
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLen = 0;
    for (const word of words) {
      const wordPx = word.length * avgCharW;
      const spacePx = currentLen > 0 ? avgCharW * 0.65 : 0;
      if (currentLen > 0 && currentLen + spacePx + wordPx > safeWidth) {
        lines += 1;
        currentLen = wordPx;
      } else {
        currentLen += spacePx + wordPx;
      }
    }
    lines += 1;
  }
  return Math.max(1, lines);
}

function boxHeightForText(
  text: string,
  boxWidth: number,
  fontSize: number,
  lineHeight = 1.25,
  bufferPx = 6,
  charWidthFactor = 0.56,
): number {
  const lines = estimateWrappedLines(text, boxWidth, fontSize, charWidthFactor);
  return Math.ceil(lines * fontSize * lineHeight + bufferPx);
}

function fitHeadlineSize(
  text: string,
  boxWidth: number,
  maxLines: number,
  preferredSize: number,
  minSize: number,
  charWidthFactor = 0.57,
): number {
  let size = Math.round(preferredSize);
  while (size > minSize) {
    if (estimateWrappedLines(text, boxWidth, size, charWidthFactor) <= maxLines) {
      return size;
    }
    size = Math.max(minSize, Math.round(size * 0.9));
  }
  return Math.round(minSize);
}

function fitCopyToHeight(
  text: string,
  boxWidth: number,
  fontSize: number,
  lineHeight: number,
  maxHeight: number,
): { fontSize: number; height: number } {
  let current = Math.round(fontSize);
  const floor = Math.max(12, Math.round(fontSize * 0.7));
  while (current > floor) {
    const needed = boxHeightForText(text, boxWidth, current, lineHeight, 4);
    if (needed <= maxHeight) {
      return { fontSize: current, height: needed };
    }
    current = Math.max(floor, Math.round(current * 0.92));
  }
  return {
    fontSize: floor,
    height: Math.min(maxHeight, boxHeightForText(text, boxWidth, floor, lineHeight, 4)),
  };
}

function pillText(
  id: string,
  text: string,
  pillRect: { x: number; y: number; width: number; height: number },
  options: {
    color: string;
    fontFamily: string;
    fontSize: number;
    fontWeight?: number;
    textTransform?: "none" | "uppercase";
    letterSpacing?: number;
    textAlign?: "left" | "center" | "right";
    padX?: number;
  },
): CanvasTextElement {
  const padX = options.padX ?? Math.max(12, Math.round(pillRect.height * 0.28));
  const innerW = Math.max(24, pillRect.width - padX * 2);
  const fittedSize = fitHeadlineSize(text, innerW, 1, options.fontSize, Math.max(12, Math.round(options.fontSize * 0.72)), 0.58);
  const lineH = 1.15;
  const textH = Math.ceil(fittedSize * lineH + 4);
  const offsetY = Math.max(0, Math.round((pillRect.height - textH) / 2));
  return {
    id,
    type: "text",
    text,
    x: Math.round(pillRect.x + padX),
    y: Math.round(pillRect.y + offsetY),
    width: innerW,
    height: Math.min(pillRect.height, textH),
    color: options.color,
    fontFamily: options.fontFamily,
    fontSize: fittedSize,
    fontWeight: options.fontWeight ?? 800,
    textAlign: options.textAlign ?? "center",
    lineHeight: lineH,
    letterSpacing: options.letterSpacing,
    textTransform: options.textTransform,
    locked: false,
    hidden: false,
  };
}

function resolveOccasionCopy(
  category: Exclude<GraphicDesignCategoryId, "all">,
  base: ExtractedTemplateCopy,
): ExtractedTemplateCopy & { badgeTag: string; occasionHighlightTitle: string; occasionBullets: string[] } {
  const defaultCtaByCategory: Record<Exclude<GraphicDesignCategoryId, "all">, string> = {
    admissions: "Apply For Admission",
    prospectus: "Book A Campus Tour",
    features: "Schedule A Visit",
    events: "Reserve Your Spot",
    fun_day: "Join The Fun",
    hiring: "Apply With CV",
    announcements: "Read Full Notice",
  };

  const defaultKickerByCategory: Record<Exclude<GraphicDesignCategoryId, "all">, string> = {
    admissions: "Admissions Open",
    prospectus: "Campus & Prospectus",
    features: "Why Families Choose Us",
    events: "Student Life & Events",
    fun_day: "Fun Day & Activities",
    hiring: "We're Hiring Educators",
    announcements: "Official School Notice",
  };

  const bulletsByCategory: Record<Exclude<GraphicDesignCategoryId, "all">, string[]> = {
    admissions: base.pillars,
    prospectus: base.facilityItems.slice(0, 3),
    features: base.stepItems.slice(0, 4),
    events: [
      base.facilityItems[0] || "Student Showcases",
      base.facilityItems[1] || "Campus Activities",
      base.facilityItems[2] || "Parent Welcome",
    ],
    fun_day: [
      "Team Games & Relays",
      "STEAM & Maker Booths",
      "Arts, Music & Food Stalls",
      "Family Fun Zone",
    ],
    hiring: [
      "Passionate Classroom Educators",
      "Supportive Faculty Culture",
      "Modern Teaching Studios",
      "Competitive Staff Benefits",
    ],
    announcements: [
      "Confirmed Academic Schedule",
      "Parent & Guardian Action",
      "Campus Office Support",
    ],
  };

  const titleByCategory: Record<Exclude<GraphicDesignCategoryId, "all">, string> = {
    admissions: "Learning Pillars",
    prospectus: "Campus Facilities",
    features: "School Advantages",
    events: "Event Highlights",
    fun_day: "Activity Line-Up",
    hiring: "Why Teach With Us",
    announcements: "Key Information",
  };

  const kickerIsGenericAdmissions = /admissions open/i.test(base.kicker);
  return {
    ...base,
    kicker: category === "admissions" || !kickerIsGenericAdmissions ? base.kicker : defaultKickerByCategory[category],
    cta: base.hasExplicitCta ? base.cta : defaultCtaByCategory[category],
    badgeTag: defaultKickerByCategory[category],
    occasionHighlightTitle: titleByCategory[category],
    occasionBullets: bulletsByCategory[category],
  };
}

function getStyleCategory(style: GraphicDesignStyleId): Exclude<GraphicDesignCategoryId, "all"> {
  const found = GRAPHIC_DESIGN_STYLES.find((item) => item.id === style);
  return (found?.category ?? "prospectus") as Exclude<GraphicDesignCategoryId, "all">;
}

export function buildSchoolPosterDocument(ctx: PosterBuildContext): CanvasDocument {
  const { width, height, style, palette, primaryFont, displaySerif, input, makeLogoOrMonogram } = ctx;
  const category = getStyleCategory(style);
  const copy = resolveOccasionCopy(category, ctx.copy);

  const ratio = width / height;
  const isLandscape = ratio > 1.25;
  const isTall = ratio < 0.72;
  const unit = Math.min(width, height);
  const margin = Math.round(unit * (isLandscape ? 0.08 : 0.085));
  const gutter = Math.round(unit * (isLandscape ? 0.032 : 0.036));
  const footerH = Math.round(height * (isLandscape ? 0.125 : 0.088));

  const campusPhoto = input.photoUrl || CURATED_SCHOOL_PHOTOS[0].src;
  const labPhoto = input.photoUrl || CURATED_SCHOOL_PHOTOS[1].src;
  const circlePhoto = input.photoUrl || CURATED_SCHOOL_PHOTOS[2].src;
  const celebrationPhoto = input.photoUrl || CURATED_SCHOOL_PHOTOS[3].src;
  const portraitPhoto = input.photoUrl || CURATED_SCHOOL_PHOTOS[4].src;

  const makeFooter = (fill: string, textColor: string, text = copy.contactBarText): CanvasElement[] => {
    const fy = height - footerH;
    const textSize = Math.round(unit * (isLandscape ? 0.025 : 0.021));
    const textH = boxHeightForText(text, width - margin * 2, textSize, 1.2, 4);
    return [
      { id: "footer-bar", type: "shape", shapeKind: "rect", x: 0, y: fy, width, height: footerH, fill, locked: false, hidden: false },
      {
        id: "contact-bar",
        type: "text",
        text,
        x: margin,
        y: Math.round(fy + Math.max(4, (footerH - textH) / 2)),
        width: width - margin * 2,
        height: Math.min(footerH - 8, textH),
        color: textColor,
        fontFamily: EDITORIAL_BODY,
        fontSize: textSize,
        fontWeight: 600,
        textAlign: "center",
        lineHeight: 1.2,
        locked: false,
        hidden: false,
      },
    ];
  };

  // =========================================================================
  // 1. CAMPUS PROSPECTUS (Redesigned: airy whitespace, zero crammed cards)
  // =========================================================================
  if (style === "campus_prospectus") {
    if (isLandscape) {
      const splitX = Math.round(width * 0.56);
      const logoSize = Math.round(height * 0.155);
      const colX = margin;
      const colW = splitX - margin * 1.4;
      const kickerSize = Math.round(height * 0.026);
      const kickerH = boxHeightForText(copy.kicker, colW, kickerSize, 1.2, 4);
      const hlSize = fitHeadlineSize(copy.headline, colW, 2, height * 0.068, height * 0.045);
      const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.12, 6);
      const headlineY = Math.round(margin * 0.8 + logoSize + gutter * 0.9);
      const subY = headlineY + hlH + Math.round(gutter * 0.45);
      const facilitySummary = copy.facilityItems.slice(0, 3).join("  ·  ");
      const subText = `${copy.subcopy} (${facilitySummary})`;
      const ctaH = Math.round(height * 0.092);
      const ctaY = height - footerH - margin * 0.5 - ctaH;
      const subMaxH = Math.max(32, ctaY - subY - Math.round(gutter * 0.4));
      const fittedSub = fitCopyToHeight(subText, colW, Math.round(height * 0.026), 1.32, subMaxH);

      return {
        width,
        height,
        background: "#ffffff",
        templateStyle: style,
        elements: [
          { id: "campus-photo", type: "image", src: campusPhoto, alt: `${copy.schoolName} campus`, x: Math.round(width * 0.44), y: 0, width: Math.round(width * 0.56), height: height - footerH, objectFit: "cover", clipShape: "none", locked: false, hidden: false },
          { id: "prospectus-wave", type: "shape", shapeKind: "wave", x: 0, y: 0, width: Math.round(width * 0.66), height: height - footerH, fill: "#ffffff", locked: false, hidden: false },
          ...makeLogoOrMonogram({ x: colX, y: Math.round(margin * 0.75), size: logoSize }, { fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: displaySerif }),
          { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(colX + logoSize + 14), y: Math.round(margin * 0.75), width: colW - logoSize - 14, height: Math.round(height * 0.04), color: palette.primaryDark, fontFamily: displaySerif, fontSize: Math.round(height * 0.034), fontWeight: 700, lineHeight: 1.15, locked: false, hidden: false },
          { id: "kicker", type: "text", text: copy.kicker, x: Math.round(colX + logoSize + 14), y: Math.round(margin * 0.75 + height * 0.045), width: colW - logoSize - 14, height: kickerH, color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: kickerSize, fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.8, locked: false, hidden: false },
          { id: "headline", type: "text", text: copy.headline, x: colX, y: headlineY, width: colW, height: hlH, color: palette.primaryDark, fontFamily: primaryFont, fontSize: hlSize, fontWeight: 800, lineHeight: 1.12, locked: false, hidden: false },
          { id: "subcopy", type: "text", text: subText, x: colX, y: subY, width: colW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.32, locked: false, hidden: false },
          { id: "cta-pill", type: "shape", shapeKind: "pill", x: colX, y: ctaY, width: Math.round(width * 0.24), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
          pillText("cta-text", copy.cta, { x: colX, y: ctaY, width: Math.round(width * 0.24), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(height * 0.026) }),
          ...makeFooter("#111c2d", "#ffffff"),
        ],
      };
    }

    // Portrait / Square / Story / A4: Spacious editorial header + clean photo sweep + 2-col features + calm footer
    const photoH = Math.round(height * (isTall ? 0.34 : 0.36));
    const logoSize = Math.round(unit * 0.11);
    const leftW = Math.round(width * 0.38);
    const topContentY = Math.round(photoH + gutter * 0.85);
    const kickerSize = Math.round(unit * 0.021);
    const kickerH = boxHeightForText(copy.kicker, width - margin * 2, kickerSize, 1.2, 4);
    const hlSize = fitHeadlineSize(copy.headline, width - margin * 2, 2, unit * 0.056, unit * 0.04);
    const hlY = topContentY + kickerH + Math.round(gutter * 0.35);
    const hlH = boxHeightForText(copy.headline, width - margin * 2, hlSize, 1.12, 8);
    const subY = hlY + hlH + Math.round(gutter * 0.45);

    const ctaH = Math.round(unit * 0.068);
    const ctaY = height - footerH - margin * 0.65 - ctaH;
    const stripH = Math.round(unit * 0.135);
    const stripY = ctaY - gutter * 0.9 - stripH;
    const subMaxH = Math.max(40, stripY - subY - gutter * 0.7);
    const fittedSub = fitCopyToHeight(copy.subcopy, width - margin * 2, Math.round(unit * 0.025), 1.42, subMaxH);

    const cardGap = Math.round(unit * 0.028);
    const colW = Math.round((width - margin * 2 - cardGap * 2) / 3);
    const chipItems = copy.facilityItems.slice(0, 3);

    return {
      width,
      height,
      background: "#ffffff",
      templateStyle: style,
      elements: [
        { id: "campus-photo", type: "image", src: campusPhoto, alt: `${copy.schoolName} campus`, x: Math.round(width * 0.34), y: 0, width: Math.round(width * 0.66), height: photoH, objectFit: "cover", clipShape: "rounded", radius: Math.round(unit * 0.03), locked: false, hidden: false },
        { id: "top-wave", type: "shape", shapeKind: "wave", x: 0, y: 0, width: Math.round(width * 0.58), height: photoH, fill: "#ffffff", locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 3, circle: true, ink: palette.primaryDark, fontFamily: displaySerif }),
        { id: "school-name", type: "text", text: copy.schoolName, x: margin, y: Math.round(margin + logoSize + gutter * 0.35), width: leftW, height: Math.round(unit * 0.05), color: palette.primaryDark, fontFamily: displaySerif, fontSize: Math.round(unit * 0.032), fontWeight: 700, lineHeight: 1.15, locked: false, hidden: false },
        { id: "age-tag", type: "text", text: copy.ageGroups, x: margin, y: Math.round(margin + logoSize + gutter * 0.35 + unit * 0.052), width: leftW, height: Math.round(unit * 0.045), color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 600, letterSpacing: 0.8, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: margin, y: topContentY, width: width - margin * 2, height: kickerH, color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: kickerSize, fontWeight: 800, textTransform: "uppercase", letterSpacing: 2.2, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: width - margin * 2, height: hlH, color: palette.primaryDark, fontFamily: primaryFont, fontSize: hlSize, fontWeight: 800, lineHeight: 1.12, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: width - margin * 2, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.42, locked: false, hidden: false },
        { id: "feature-card-1", type: "shape", shapeKind: "rounded_rect", x: margin, y: stripY, width: colW, height: stripH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.022), locked: false, hidden: false },
        { id: "feature-card-2", type: "shape", shapeKind: "rounded_rect", x: margin + colW + cardGap, y: stripY, width: colW, height: stripH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.022), locked: false, hidden: false },
        { id: "feature-card-3", type: "shape", shapeKind: "rounded_rect", x: margin + (colW + cardGap) * 2, y: stripY, width: colW, height: stripH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.022), locked: false, hidden: false },
        pillText("pillar-1", chipItems[0] || copy.pillars[0], { x: margin, y: stripY, width: colW, height: stripH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700 }),
        pillText("pillar-2", chipItems[1] || copy.pillars[1], { x: margin + colW + cardGap, y: stripY, width: colW, height: stripH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700 }),
        pillText("pillar-3", chipItems[2] || copy.pillars[2], { x: margin + (colW + cardGap) * 2, y: stripY, width: colW, height: stripH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700 }),
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: margin, y: ctaY, width: Math.round(width * 0.44), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: margin, y: ctaY, width: Math.round(width * 0.44), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.024) }),
        { id: "meta-line", type: "text", text: copy.websiteDisplay, x: Math.round(margin + width * 0.46), y: Math.round(ctaY + ctaH * 0.3), width: Math.round(width - margin * 2 - width * 0.46), height: Math.round(ctaH * 0.6), color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700, textAlign: "right", locked: false, hidden: false },
        ...makeFooter("#111c2d", "#ffffff"),
      ],
    };
  }

  // =========================================================================
  // 2. WHY CHOOSE US STEPS (Zero photo-step collision, clean 2-column rhythm)
  // =========================================================================
  if (style === "why_choose_us") {
    const logoSize = Math.round(unit * 0.1);
    const pillFooterH = Math.round(unit * 0.072);
    const footerPillY = height - margin * 0.75 - pillFooterH;
    const photoX = margin;
    const photoW = Math.round(width * (isLandscape ? 0.25 : 0.32));
    const rightX = Math.round(photoX + photoW + gutter * 1.15);
    const rightW = width - rightX - margin;
    const headerBottom = Math.round(margin + logoSize + gutter * 0.9);
    const photoY = headerBottom;
    const photoH = Math.max(120, footerPillY - photoY - gutter);

    const hlSize = fitHeadlineSize(copy.headline, rightW, 2, unit * (isLandscape ? 0.068 : 0.06), unit * 0.038);
    const hlH = boxHeightForText(copy.headline, rightW, hlSize, 1.1, 8);
    const stepsStartY = headerBottom + hlH + gutter;
    const stepLabels = copy.stepItems.slice(0, 4);
    const stepCount = 4;
    const availStepsH = Math.max(160, footerPillY - stepsStartY - gutter);
    const rowH = Math.floor((availStepsH - gutter * 0.45 * (stepCount - 1)) / stepCount);

    const elements: CanvasElement[] = [
      ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
      { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 16), y: Math.round(margin + logoSize * 0.12), width: width - margin * 2 - logoSize - 16, height: Math.round(logoSize * 0.42), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.026), fontWeight: 800, locked: false, hidden: false },
      { id: "kicker", type: "text", text: copy.badgeTag, x: Math.round(margin + logoSize + 16), y: Math.round(margin + logoSize * 0.58), width: width - margin * 2 - logoSize - 16, height: Math.round(logoSize * 0.36), color: palette.secondarySoft, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.018), fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.6, locked: false, hidden: false },
      { id: "learner-photo", type: "image", src: portraitPhoto, alt: `${copy.schoolName} student`, x: photoX, y: photoY, width: photoW, height: photoH, objectFit: "cover", clipShape: "arch", locked: false, hidden: false },
      { id: "headline", type: "text", text: copy.headline, x: rightX, y: headerBottom, width: rightW, height: hlH, color: palette.secondary, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 800, lineHeight: 1.1, shadow: true, locked: false, hidden: false },
    ];

    for (let i = 0; i < stepCount; i += 1) {
      const sy = stepsStartY + i * (rowH + Math.round(gutter * 0.45));
      const indent = Math.round(i * (rightW * 0.04));
      const barW = rightW - indent;
      elements.push(
        { id: `step-card-${i + 1}`, type: "shape", shapeKind: "rounded_rect", x: rightX + indent, y: sy, width: barW, height: rowH, fill: palette.primaryDark, stroke: palette.secondary, strokeWidth: 2, radius: Math.round(unit * 0.018), locked: false, hidden: false },
        pillText(`step-label-${i + 1}`, `0${i + 1}  ·  ${stepLabels[i] ?? `Strength ${i + 1}`}`, { x: rightX + indent, y: sy, width: barW, height: rowH }, { color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.023), fontWeight: 700, textAlign: "left", padX: Math.round(unit * 0.024) }),
      );
    }

    elements.push(
      { id: "footer-pill", type: "shape", shapeKind: "pill", x: margin, y: footerPillY, width: width - margin * 2, height: pillFooterH, fill: palette.secondary, locked: false, hidden: false },
      pillText("contact-bar", copy.contactBarText, { x: margin, y: footerPillY, width: width - margin * 2, height: pillFooterH }, { color: palette.onSecondary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 800 }),
    );

    return {
      width,
      height,
      background: palette.primaryDark,
      backgroundGradient: { angle: 165, from: palette.primary, to: palette.primaryDeep },
      templateStyle: style,
      elements,
    };
  }

  // =========================================================================
  // 3. BOLD TYPE ADMISSIONS (Clean editorial split — NO illegible blocked text)
  // =========================================================================
  if (style === "bold_admissions") {
    const logoSize = Math.round(unit * 0.095);
    const badgeW = Math.round(width * (isLandscape ? 0.28 : 0.38));
    const badgeH = Math.round(unit * 0.056);

    if (isLandscape) {
      const photoW = Math.round(width * 0.31);
      const photoX = width - margin - photoW;
      const colW = photoX - margin - gutter * 1.2;
      const headerBottom = Math.round(margin + logoSize + gutter * 0.7);
      const hlSize = fitHeadlineSize(copy.headline, colW, 2, height * 0.1, height * 0.065);
      const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.06, 8);
      const subY = headerBottom + hlH + Math.round(gutter * 0.4);
      const footerY = height - margin - Math.round(height * 0.06);
      const fittedSub = fitCopyToHeight(copy.subcopy, colW, Math.round(height * 0.032), 1.32, footerY - subY - gutter * 0.6);

      return {
        width,
        height,
        background: "#f8f7fc",
        backgroundGradient: { angle: 180, from: palette.primaryTint, to: "#ffffff" },
        templateStyle: style,
        elements: [
          ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
          { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 14), y: Math.round(margin + logoSize * 0.24), width: Math.max(120, photoX - badgeW - gutter - (margin + logoSize + 14) - 16), height: Math.round(logoSize * 0.6), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(height * 0.038), fontWeight: 800, locked: false, hidden: false },
          { id: "kicker-tag", type: "shape", shapeKind: "pill", x: photoX - badgeW - gutter, y: Math.round(margin + (logoSize - badgeH) / 2), width: badgeW, height: badgeH, fill: palette.secondary, locked: false, hidden: false },
          pillText("kicker", copy.kicker, { x: photoX - badgeW - gutter, y: Math.round(margin + (logoSize - badgeH) / 2), width: badgeW, height: badgeH }, { color: palette.onSecondary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.025), textTransform: "uppercase", letterSpacing: 1.4 }),
          { id: "headline", type: "text", text: copy.headline, x: margin, y: headerBottom, width: colW, height: hlH, color: palette.primary, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 900, lineHeight: 1.06, locked: false, hidden: false },
          { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: colW, height: fittedSub.height, color: palette.primaryDark, fontFamily: displaySerif, fontStyle: "italic", fontSize: fittedSub.fontSize, fontWeight: 600, lineHeight: 1.32, locked: false, hidden: false },
          { id: "learner-photo", type: "image", src: portraitPhoto, alt: `${copy.schoolName} student`, x: photoX, y: margin, width: photoW, height: height - margin * 2, objectFit: "cover", clipShape: "arch", locked: false, hidden: false },
          { id: "contact-bar", type: "text", text: copy.contactBarText, x: margin, y: footerY, width: colW, height: Math.round(height * 0.06), color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.024), fontWeight: 700, locked: false, hidden: false },
        ],
      };
    }

    const headerBottom = Math.round(margin + logoSize + gutter);
    const photoW = Math.round(width * 0.48);
    const photoH = Math.round(height * (isTall ? 0.34 : 0.36));
    const photoX = Math.round((width - photoW) / 2);
    const hlY = headerBottom + photoH + gutter;
    const hlSize = fitHeadlineSize(copy.headline, width - margin * 2, 2, unit * 0.064, unit * 0.042);
    const hlH = boxHeightForText(copy.headline, width - margin * 2, hlSize, 1.08, 8);
    const subY = hlY + hlH + Math.round(gutter * 0.45);
    const contactH = Math.round(unit * 0.045);
    const contactY = height - margin * 0.72 - contactH;
    const pillarH = Math.round(unit * 0.072);
    const pillarY = contactY - gutter * 0.75 - pillarH;
    const ruleY = pillarY - Math.round(gutter * 0.55);
    const fittedSub = fitCopyToHeight(copy.subcopy, width - margin * 2, Math.round(unit * 0.027), 1.35, Math.max(36, ruleY - subY - gutter * 0.5));
    const pillarW = Math.round((width - margin * 2) / 3);

    return {
      width,
      height,
      background: "#ffffff",
      backgroundGradient: { angle: 180, from: palette.primaryTint, to: "#ffffff" },
      templateStyle: style,
      elements: [
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 16), y: Math.round(margin + logoSize * 0.15), width: width - margin * 2 - logoSize - 16, height: Math.round(logoSize * 0.42), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(unit * 0.028), fontWeight: 800, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: Math.round(margin + logoSize + 16), y: Math.round(margin + logoSize * 0.6), width: width - margin * 2 - logoSize - 16, height: Math.round(logoSize * 0.35), color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.6, locked: false, hidden: false },
        { id: "arch-halo", type: "shape", shapeKind: "arch", x: photoX - 10, y: headerBottom - 10, width: photoW + 20, height: photoH + 20, fill: palette.primarySoft, opacity: 0.45, locked: false, hidden: false },
        { id: "learner-photo", type: "image", src: portraitPhoto, alt: `${copy.schoolName} smiling learner`, x: photoX, y: headerBottom, width: photoW, height: photoH, objectFit: "cover", clipShape: "arch", locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: width - margin * 2, height: hlH, color: palette.primaryDark, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 900, textAlign: "center", lineHeight: 1.08, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: Math.round(margin * 1.25), y: subY, width: width - margin * 2.5, height: fittedSub.height, color: palette.primary, fontFamily: displaySerif, fontStyle: "italic", fontSize: fittedSub.fontSize, fontWeight: 600, textAlign: "center", lineHeight: 1.35, locked: false, hidden: false },
        { id: "script-underline", type: "shape", shapeKind: "line", x: margin, y: ruleY, width: width - margin * 2, height: 2, fill: palette.primarySoft, locked: false, hidden: false },
        { id: "divider-1", type: "shape", shapeKind: "line", x: margin + pillarW, y: pillarY + 6, width: 2, height: pillarH - 12, fill: palette.primarySoft, locked: false, hidden: false },
        { id: "divider-2", type: "shape", shapeKind: "line", x: margin + pillarW * 2, y: pillarY + 6, width: 2, height: pillarH - 12, fill: palette.primarySoft, locked: false, hidden: false },
        pillText("pillar-1", copy.pillars[0], { x: margin, y: pillarY, width: pillarW, height: pillarH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), fontWeight: 800, textTransform: "uppercase" }),
        pillText("pillar-2", copy.pillars[1], { x: margin + pillarW, y: pillarY, width: pillarW, height: pillarH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), fontWeight: 800, textTransform: "uppercase" }),
        pillText("pillar-3", copy.pillars[2], { x: margin + pillarW * 2, y: pillarY, width: pillarW, height: pillarH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), fontWeight: 800, textTransform: "uppercase" }),
        { id: "contact-bar", type: "text", text: copy.contactBarText, x: margin, y: contactY, width: width - margin * 2, height: contactH, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 700, textAlign: "center", locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 4. COMMUNITY CIRCLE (Clean radial focus scrim & clear typography spacing)
  // =========================================================================
  if (style === "community_frame") {
    const tabW = Math.round(width * (isLandscape ? 0.42 : 0.56));
    const tabH = Math.round(unit * (isLandscape ? 0.14 : 0.115));
    const logoSize = Math.round(tabH * 0.68);
    const cardW = Math.round(width * (isLandscape ? 0.66 : 0.78));
    const cardX = Math.round((width - cardW) / 2);
    const hlSize = fitHeadlineSize(copy.headline, cardW - margin, 2, unit * 0.062, unit * 0.042);
    const hlH = boxHeightForText(copy.headline, cardW - margin, hlSize, 1.1, 8);
    const subSize = Math.round(unit * 0.025);
    const subH = boxHeightForText(copy.subcopy, cardW - margin * 1.2, subSize, 1.36, 6);
    const ctaH = Math.round(unit * 0.066);
    const innerPad = Math.round(unit * 0.038);
    const cardH = innerPad * 2 + hlH + subH + ctaH + Math.round(gutter * 1.3);
    const cardY = Math.round(tabH + ((height - footerH - tabH) - cardH) / 2);
    const ctaW = Math.round(width * (isLandscape ? 0.28 : 0.42));

    return {
      width,
      height,
      background: "#ffffff",
      templateStyle: style,
      elements: [
        { id: "circle-students-photo", type: "image", src: circlePhoto, alt: `${copy.schoolName} students looking upward`, x: 0, y: 0, width, height: height - footerH, objectFit: "cover", clipShape: "none", locked: false, hidden: false },
        { id: "sky-glow", type: "shape", shapeKind: "rounded_rect", x: cardX, y: cardY, width: cardW, height: cardH, fill: "#ffffff", opacity: 0.92, radius: Math.round(unit * 0.036), stroke: palette.primarySoft, strokeWidth: 2, locked: false, hidden: false },
        { id: "crest-tab", type: "shape", shapeKind: "rounded_rect", x: Math.round(width / 2 - tabW / 2), y: 0, width: tabW, height: tabH, fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.024), locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: Math.round(width / 2 - tabW / 2 + 16), y: Math.round((tabH - logoSize) / 2), size: logoSize }, { fill: palette.primaryTint, stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(width / 2 - tabW / 2 + logoSize + 28), y: Math.round(tabH * 0.2), width: tabW - logoSize - 42, height: Math.round(tabH * 0.42), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(unit * 0.026), fontWeight: 800, lineHeight: 1.15, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.ageGroups, x: Math.round(width / 2 - tabW / 2 + logoSize + 28), y: Math.round(tabH * 0.62), width: tabW - logoSize - 42, height: Math.round(tabH * 0.28), color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.017), fontWeight: 700, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: Math.round(cardX + margin * 0.5), y: cardY + innerPad, width: cardW - margin, height: hlH, color: palette.primaryDark, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, textAlign: "center", lineHeight: 1.1, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: Math.round(cardX + margin * 0.6), y: cardY + innerPad + hlH + Math.round(gutter * 0.55), width: cardW - margin * 1.2, height: subH, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: subSize, fontWeight: 500, textAlign: "center", lineHeight: 1.36, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - ctaW / 2), y: cardY + innerPad + hlH + subH + Math.round(gutter * 1.1), width: ctaW, height: ctaH, fill: palette.primaryDark, locked: false, hidden: false },
        pillText("cta-text", `${copy.cta} ›`, { x: Math.round(width / 2 - ctaW / 2), y: cardY + innerPad + hlH + subH + Math.round(gutter * 1.1), width: ctaW, height: ctaH }, { color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.023) }),
        { id: "footer-bar", type: "shape", shapeKind: "rect", x: 0, y: height - footerH, width, height: footerH, fill: palette.primaryDark, gradientStops: [palette.primaryDark, palette.primary, palette.secondary], locked: false, hidden: false },
        { id: "contact-bar", type: "text", text: copy.contactBarText, x: margin, y: Math.round(height - footerH + (footerH - unit * 0.03) / 2), width: width - margin * 2, height: Math.round(unit * 0.035), color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700, textAlign: "center", shadow: true, locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 5. STUDENT CELEBRATION (Guaranteed non-overlapping vertical sky tracks)
  // =========================================================================
  if (style === "student_celebration") {
    const logoSize = Math.round(unit * 0.09);
    const topEnd = Math.round(margin + logoSize + gutter * 0.9);
    const kickerSize = Math.round(unit * (isLandscape ? 0.048 : 0.046));
    const kickerH = boxHeightForText(copy.kicker, width - margin * 2, kickerSize, 1.15, 6);
    const hlSize = fitHeadlineSize(copy.headline, width - margin * 2, 2, unit * 0.08, unit * 0.05);
    const hlY = topEnd + kickerH + Math.round(gutter * 0.4);
    const hlH = boxHeightForText(copy.headline, width - margin * 2, hlSize, 1.06, 8);
    const pillW = Math.round(width * (isLandscape ? 0.34 : 0.44));
    const pillH = Math.round(unit * 0.064);
    const pillY = hlY + hlH + Math.round(gutter * 0.65);
    const subY = pillY + pillH + Math.round(gutter * 0.55);
    const bottomH = Math.round(unit * 0.082);
    const subMaxH = Math.max(32, height - bottomH - subY - gutter * 0.5);
    const fittedSub = fitCopyToHeight(copy.subcopy, width - margin * 2.4, Math.round(unit * 0.025), 1.35, subMaxH);

    return {
      width,
      height,
      background: palette.primaryDeep,
      templateStyle: style,
      elements: [
        { id: "celebration-photo", type: "image", src: celebrationPhoto, alt: `${copy.schoolName} student celebration`, x: 0, y: 0, width, height, objectFit: "cover", scrim: { direction: "top", color: palette.primaryDeep, opacity: 0.84 }, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 14), y: Math.round(margin + logoSize * 0.25), width: width - margin * 2 - logoSize - 14, height: Math.round(logoSize * 0.6), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.03), fontWeight: 800, shadow: true, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: margin, y: topEnd, width: width - margin * 2, height: kickerH, color: palette.secondarySoft, fontFamily: displaySerif, fontStyle: "italic", fontSize: kickerSize, fontWeight: 700, textAlign: "center", shadow: true, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: width - margin * 2, height: hlH, color: "#ffffff", fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 900, textAlign: "center", lineHeight: 1.06, shadow: true, locked: false, hidden: false },
        { id: "date-pill", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - pillW / 2), y: pillY, width: pillW, height: pillH, fill: palette.primaryDeep, opacity: 0.68, stroke: "#ffffff", strokeWidth: 2, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: Math.round(width / 2 - pillW / 2), y: pillY, width: pillW, height: pillH }, { color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.023) }),
        { id: "subcopy", type: "text", text: copy.subcopy, x: Math.round(margin * 1.2), y: subY, width: width - margin * 2.4, height: fittedSub.height, color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, textAlign: "center", lineHeight: 1.35, shadow: true, locked: false, hidden: false },
        { id: "bottom-scrim", type: "shape", shapeKind: "rect", x: 0, y: height - bottomH, width, height: bottomH, fill: palette.primaryDeep, opacity: 0.72, locked: false, hidden: false },
        { id: "contact-bar", type: "text", text: copy.websiteDisplay, x: margin, y: Math.round(height - bottomH + (bottomH - unit * 0.03) / 2), width: width - margin * 2, height: Math.round(unit * 0.036), color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.022), fontWeight: 600, textAlign: "center", letterSpacing: 2.2, locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 6. EDITORIAL MAGAZINE
  // =========================================================================
  if (style === "editorial_magazine") {
    if (isLandscape) {
      const splitX = Math.round(width * 0.58);
      const colW = splitX - margin * 2;
      const logoSize = Math.round(height * 0.19);
      const kickerH = boxHeightForText(copy.kicker, colW, Math.round(height * 0.03), 1.2, 4);
      const hlSize = fitHeadlineSize(copy.headline, colW, 3, height * 0.08, height * 0.052);
      const hlY = Math.round(margin + height * 0.04 + kickerH + gutter * 0.6);
      const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.12, 8);
      const subY = hlY + hlH + Math.round(gutter * 0.6);
      const fittedSub = fitCopyToHeight(copy.subcopy, colW, Math.round(height * 0.034), 1.38, height - margin - subY);
      const rightW = width - splitX - margin * 2;
      const ctaH = Math.round(height * 0.11);
      const ctaY = height - margin - ctaH;

      return {
        width,
        height,
        background: palette.primaryTint,
        templateStyle: style,
        elements: [
          { id: "editorial-panel", type: "shape", shapeKind: "rect", x: splitX, y: 0, width: width - splitX, height, fill: palette.primaryDark, locked: false, hidden: false },
          { id: "editorial-accent", type: "shape", shapeKind: "rect", x: splitX - Math.round(width * 0.008), y: 0, width: Math.round(width * 0.008), height, fill: palette.secondary, locked: false, hidden: false },
          { id: "kicker-rule", type: "shape", shapeKind: "pill", x: margin, y: margin, width: Math.round(width * 0.065), height: Math.max(4, Math.round(height * 0.01)), fill: palette.primary, locked: false, hidden: false },
          { id: "kicker", type: "text", text: copy.kicker, x: margin, y: Math.round(margin + height * 0.032), width: colW, height: kickerH, color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.03), fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", locked: false, hidden: false },
          { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: colW, height: hlH, color: palette.onLight, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, lineHeight: 1.12, locked: false, hidden: false },
          { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: colW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.38, locked: false, hidden: false },
          ...makeLogoOrMonogram({ x: splitX + margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 3, ink: palette.primaryDark, fontFamily: primaryFont }),
          { id: "school-name", type: "text", text: copy.schoolName, x: splitX + margin, y: Math.round(margin + logoSize + gutter * 0.6), width: rightW, height: Math.round(height * 0.14), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(height * 0.05), fontWeight: 800, lineHeight: 1.15, locked: false, hidden: false },
          { id: "meta-line", type: "text", text: copy.contactBarText, x: splitX + margin, y: Math.round(height * 0.56), width: rightW, height: Math.round(height * 0.14), color: palette.secondaryTint, fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.028), fontWeight: 500, lineHeight: 1.35, locked: false, hidden: false },
          { id: "cta-pill", type: "shape", shapeKind: "pill", x: splitX + margin, y: ctaY, width: rightW, height: ctaH, fill: palette.secondary, locked: false, hidden: false },
          pillText("cta-text", copy.cta, { x: splitX + margin, y: ctaY, width: rightW, height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(height * 0.03) }),
        ],
      };
    }

    const panelY = Math.round(height * (isTall ? 0.68 : 0.65));
    const logoSize = Math.round(unit * 0.125);
    const ruleY = Math.round(margin + logoSize + gutter * 0.9);
    const hlY = ruleY + Math.round(gutter * 0.9);
    const colW = width - margin * 2;
    const hlSize = fitHeadlineSize(copy.headline, colW, 3, unit * 0.072, unit * 0.048);
    const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.12, 8);
    const subY = hlY + hlH + Math.round(gutter * 0.7);
    const fittedSub = fitCopyToHeight(copy.subcopy, colW, Math.round(unit * 0.031), 1.44, panelY - margin * 0.6 - subY);
    const panelH = height - panelY;
    const ctaH = Math.round(unit * 0.078);
    const ctaY = Math.round(height - margin - ctaH);

    return {
      width,
      height,
      background: palette.primaryTint,
      templateStyle: style,
      elements: [
        { id: "top-stripe", type: "shape", shapeKind: "rect", x: 0, y: 0, width, height: Math.round(height * 0.012), fill: palette.primary, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 3, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + unit * 0.035), y: Math.round(margin + logoSize * 0.15), width: colW - logoSize - unit * 0.04, height: Math.round(unit * 0.045), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(unit * 0.03), fontWeight: 800, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: Math.round(margin + logoSize + unit * 0.035), y: Math.round(margin + logoSize * 0.62), width: colW - logoSize - unit * 0.04, height: Math.round(unit * 0.038), color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", locked: false, hidden: false },
        { id: "headline-rule", type: "shape", shapeKind: "line", x: margin, y: ruleY, width: colW, height: 2, fill: palette.primarySoft, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: colW, height: hlH, color: palette.onLight, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, lineHeight: 1.12, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: colW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.44, locked: false, hidden: false },
        { id: "editorial-panel", type: "shape", shapeKind: "rect", x: 0, y: panelY, width, height: panelH, fill: palette.primaryDark, locked: false, hidden: false },
        { id: "editorial-accent", type: "shape", shapeKind: "rect", x: 0, y: panelY, width, height: Math.round(height * 0.01), fill: palette.secondary, locked: false, hidden: false },
        { id: "panel-decor", type: "shape", shapeKind: "circle", x: Math.round(width - unit * 0.28 - margin * 0.5), y: Math.round(panelY + panelH * 0.14), width: Math.round(unit * 0.24), height: Math.round(unit * 0.24), fill: palette.primary, opacity: 0.35, locked: false, hidden: false },
        { id: "meta-line", type: "text", text: copy.contactBarText, x: margin, y: Math.round(panelY + margin * 0.55), width: colW, height: Math.round(ctaY - panelY - margin * 0.8), color: palette.secondaryTint, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.025), fontWeight: 600, lineHeight: 1.38, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: margin, y: ctaY, width: Math.round(width * 0.48), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: margin, y: ctaY, width: Math.round(width * 0.48), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.027) }),
      ],
    };
  }

  // =========================================================================
  // 7. BAUHAUS GEOMETRIC
  // =========================================================================
  if (style === "bauhaus_grid") {
    const gap = Math.round(unit * 0.032);
    const radius = Math.round(unit * 0.036);
    if (isLandscape) {
      const cardW = Math.round(width * 0.54);
      const logoSize = Math.round(height * 0.18);
      const sideX = margin + cardW + gap;
      const sideW = width - sideX - margin;
      const innerPad = Math.round(unit * 0.05);
      const pillH = Math.round(height * 0.088);
      const hlY = margin + innerPad + pillH + gutter;
      const hlSize = fitHeadlineSize(copy.headline, cardW - innerPad * 2, 3, height * 0.075, height * 0.05);
      const hlH = boxHeightForText(copy.headline, cardW - innerPad * 2, hlSize, 1.12, 8);
      const ctaH = Math.round(height * 0.105);
      const ctaY = height - margin - innerPad - ctaH;
      const subY = margin + innerPad + logoSize + gutter * 0.8;
      const fittedSub = fitCopyToHeight(copy.subcopy, sideW - innerPad * 2, Math.round(height * 0.03), 1.38, ctaY - subY - gutter);

      return {
        width,
        height,
        background: "#f8fafc",
        templateStyle: style,
        elements: [
          { id: "hero-tile", type: "shape", shapeKind: "rounded_rect", x: margin, y: margin, width: cardW, height: height - margin * 2, fill: palette.primary, radius, locked: false, hidden: false },
          { id: "hero-orb", type: "shape", shapeKind: "circle", x: Math.round(margin + cardW - height * 0.28), y: Math.round(height - margin - height * 0.28), width: Math.round(height * 0.26), height: Math.round(height * 0.26), fill: palette.secondary, opacity: 0.9, locked: false, hidden: false },
          { id: "kicker-pill", type: "shape", shapeKind: "pill", x: margin + innerPad, y: margin + innerPad, width: Math.round(cardW * 0.56), height: pillH, fill: palette.primaryDark, locked: false, hidden: false },
          pillText("kicker", copy.kicker, { x: margin + innerPad, y: margin + innerPad, width: Math.round(cardW * 0.56), height: pillH }, { color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.025), textTransform: "uppercase", letterSpacing: 1.5 }),
          { id: "headline", type: "text", text: copy.headline, x: margin + innerPad, y: hlY, width: cardW - innerPad * 2, height: hlH, color: palette.onPrimary, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 800, lineHeight: 1.12, locked: false, hidden: false },
          { id: "side-tile", type: "shape", shapeKind: "rounded_rect", x: sideX, y: margin, width: sideW, height: height - margin * 2, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius, locked: false, hidden: false },
          ...makeLogoOrMonogram({ x: sideX + innerPad, y: margin + innerPad, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
          { id: "school-name", type: "text", text: copy.schoolName, x: sideX + innerPad + logoSize + 14, y: Math.round(margin + innerPad + logoSize * 0.25), width: sideW - innerPad * 2 - logoSize - 14, height: Math.round(logoSize * 0.65), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(height * 0.036), fontWeight: 800, locked: false, hidden: false },
          { id: "subcopy", type: "text", text: copy.subcopy, x: sideX + innerPad, y: subY, width: sideW - innerPad * 2, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.38, locked: false, hidden: false },
          { id: "cta-pill", type: "shape", shapeKind: "pill", x: sideX + innerPad, y: ctaY, width: sideW - innerPad * 2, height: ctaH, fill: palette.secondary, locked: false, hidden: false },
          pillText("cta-text", copy.cta, { x: sideX + innerPad, y: ctaY, width: sideW - innerPad * 2, height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(height * 0.028) }),
        ],
      };
    }

    const heroH = Math.round(height * (isTall ? 0.52 : 0.54));
    const innerPad = Math.round(unit * 0.055);
    const logoSize = Math.round(unit * 0.115);
    const hlY = Math.round(margin + innerPad + Math.max(logoSize, unit * 0.14) + gutter * 0.6);
    const hlSize = fitHeadlineSize(copy.headline, width - (margin + innerPad) * 2, 3, unit * 0.068, unit * 0.046);
    const hlH = boxHeightForText(copy.headline, width - (margin + innerPad) * 2, hlSize, 1.12, 8);
    const lowerY = margin + heroH + gap;
    const lowerH = height - lowerY - margin;
    const leftW = Math.round((width - margin * 2 - gap) * 0.58);
    const rightX = margin + leftW + gap;
    const rightW = width - rightX - margin;
    const ctaH = Math.round(unit * 0.076);
    const ctaY = lowerY + lowerH - Math.round(innerPad * 0.75) - ctaH;
    const kickerH = boxHeightForText(copy.kicker, leftW - innerPad * 1.4, Math.round(unit * 0.021), 1.2, 4);
    const subY = lowerY + Math.round(innerPad * 0.75) + kickerH + Math.round(gutter * 0.5);
    const fittedSub = fitCopyToHeight(copy.subcopy, leftW - innerPad * 1.4, Math.round(unit * 0.027), 1.4, lowerY + lowerH - subY - Math.round(innerPad * 0.6));

    return {
      width,
      height,
      background: "#f8fafc",
      templateStyle: style,
      elements: [
        { id: "hero-tile", type: "shape", shapeKind: "rounded_rect", x: margin, y: margin, width: width - margin * 2, height: heroH, fill: palette.primary, radius, locked: false, hidden: false },
        { id: "geo-arc", type: "shape", shapeKind: "circle", x: Math.round(width - margin - unit * 0.3), y: Math.round(margin + heroH - unit * 0.3), width: Math.round(unit * 0.3), height: Math.round(unit * 0.3), fill: palette.secondary, opacity: 0.9, locked: false, hidden: false },
        { id: "geo-ring", type: "shape", shapeKind: "circle", x: Math.round(width - margin - unit * 0.22), y: Math.round(margin + unit * 0.04), width: Math.round(unit * 0.18), height: Math.round(unit * 0.18), fill: palette.primaryDark, opacity: 0.35, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin + innerPad, y: margin + innerPad, size: logoSize }, { fill: "#ffffff", circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: margin + innerPad + logoSize + 18, y: Math.round(margin + innerPad + logoSize * 0.24), width: width - (margin + innerPad) * 2 - logoSize - 18, height: Math.round(logoSize * 0.65), color: palette.onPrimary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.034), fontWeight: 800, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin + innerPad, y: hlY, width: width - (margin + innerPad) * 2, height: hlH, color: palette.onPrimary, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 800, lineHeight: 1.12, locked: false, hidden: false },
        { id: "lower-left-tile", type: "shape", shapeKind: "rounded_rect", x: margin, y: lowerY, width: leftW, height: lowerH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius, locked: false, hidden: false },
        { id: "lower-right-tile", type: "shape", shapeKind: "rounded_rect", x: rightX, y: lowerY, width: rightW, height: lowerH, fill: palette.primaryDark, radius, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: Math.round(margin + innerPad * 0.7), y: Math.round(lowerY + innerPad * 0.75), width: leftW - Math.round(innerPad * 1.4), height: kickerH, color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 800, textTransform: "uppercase", letterSpacing: 1.6, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: Math.round(margin + innerPad * 0.7), y: subY, width: leftW - Math.round(innerPad * 1.4), height: fittedSub.height, color: palette.onLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.4, locked: false, hidden: false },
        { id: "meta-line", type: "text", text: copy.contactBarText, x: Math.round(rightX + innerPad * 0.6), y: Math.round(lowerY + innerPad * 0.75), width: rightW - Math.round(innerPad * 1.2), height: Math.max(40, ctaY - lowerY - innerPad * 1.1), color: palette.secondaryTint, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 600, lineHeight: 1.38, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: Math.round(rightX + innerPad * 0.6), y: ctaY, width: rightW - Math.round(innerPad * 1.2), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: Math.round(rightX + innerPad * 0.6), y: ctaY, width: rightW - Math.round(innerPad * 1.2), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.023) }),
      ],
    };
  }

  // =========================================================================
  // 8. AURORA SPOTLIGHT
  // =========================================================================
  if (style === "aurora_spotlight") {
    const logoSize = Math.round(unit * (isLandscape ? 0.13 : 0.105));
    const cardX = margin;
    const cardW = width - margin * 2;
    const cardY = Math.round(margin + logoSize + gutter * 0.9);
    const metaH = Math.round(unit * 0.05);
    const metaY = height - margin * 0.65 - metaH;
    const cardH = Math.max(240, metaY - cardY - gutter * 0.8);
    const innerPad = Math.round(unit * (isLandscape ? 0.055 : 0.065));
    const textW = cardW - innerPad * 2;

    const accentY = cardY + Math.round(cardH * 0.11);
    const kickerY = accentY + Math.round(gutter * 0.75);
    const kickerH = boxHeightForText(copy.kicker, textW, Math.round(unit * 0.023), 1.2, 4);
    const hlY = kickerY + kickerH + Math.round(gutter * 0.5);
    const hlSize = fitHeadlineSize(copy.headline, textW, 2, unit * (isLandscape ? 0.064 : 0.062), unit * 0.042);
    const hlH = boxHeightForText(copy.headline, textW, hlSize, 1.12, 8);
    const ctaH = Math.round(unit * 0.078);
    const ctaW = Math.round(width * (isLandscape ? 0.32 : 0.48));
    const ctaY = cardY + cardH - innerPad * 0.85 - ctaH;
    const subY = hlY + hlH + Math.round(gutter * 0.5);
    const fittedSub = fitCopyToHeight(copy.subcopy, textW - margin * 0.4, Math.round(unit * 0.028), 1.4, Math.max(30, ctaY - subY - gutter * 0.75));

    return {
      width,
      height,
      background: palette.primaryDark,
      backgroundGradient: { angle: 135, from: palette.primary, to: palette.primaryDeep },
      templateStyle: style,
      elements: [
        { id: "aurora-orb-1", type: "shape", shapeKind: "circle", x: Math.round(width - unit * 0.55), y: 0, width: Math.round(unit * 0.55), height: Math.round(unit * 0.55), fill: palette.secondary, opacity: 0.16, locked: false, hidden: false },
        { id: "aurora-orb-2", type: "shape", shapeKind: "circle", x: 0, y: Math.round(height - unit * 0.48), width: Math.round(unit * 0.48), height: Math.round(unit * 0.48), fill: "#ffffff", opacity: 0.08, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: cardX, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 3, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(cardX + logoSize + unit * 0.03), y: Math.round(margin + logoSize * 0.25), width: cardW - logoSize - unit * 0.04, height: Math.round(logoSize * 0.65), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.034), fontWeight: 800, locked: false, hidden: false },
        { id: "spotlight-card", type: "shape", shapeKind: "rounded_rect", x: cardX, y: cardY, width: cardW, height: cardH, fill: "#ffffff", stroke: palette.secondary, strokeWidth: 3, radius: Math.round(unit * 0.04), locked: false, hidden: false },
        { id: "card-accent-bar", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - unit * 0.09), y: accentY, width: Math.round(unit * 0.18), height: Math.max(6, Math.round(unit * 0.012)), fill: palette.secondary, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: cardX + innerPad, y: kickerY, width: textW, height: kickerH, color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.023), fontWeight: 800, textAlign: "center", textTransform: "uppercase", letterSpacing: 2, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: cardX + innerPad, y: hlY, width: textW, height: hlH, color: palette.onLight, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, textAlign: "center", lineHeight: 1.12, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: Math.round(cardX + innerPad + margin * 0.2), y: subY, width: textW - margin * 0.4, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, textAlign: "center", lineHeight: 1.4, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - ctaW / 2), y: ctaY, width: ctaW, height: ctaH, fill: palette.primary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: Math.round(width / 2 - ctaW / 2), y: ctaY, width: ctaW, height: ctaH }, { color: palette.onPrimary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.027) }),
        { id: "meta-line", type: "text", text: copy.contactBarText, x: cardX, y: metaY, width: cardW, height: metaH, color: palette.secondaryTint, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.022), fontWeight: 600, textAlign: "center", locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 9. HERITAGE CREST
  // =========================================================================
  if (style === "heritage_crest") {
    const outerInset = Math.round(unit * 0.052);
    const innerInset = Math.round(unit * 0.072);
    const textX = innerInset + Math.round(unit * 0.06);
    const textW = width - textX * 2;
    const crestSize = Math.round(unit * (isLandscape ? 0.145 : 0.135));
    const crestX = Math.round(width / 2 - crestSize / 2);
    const crestY = Math.round(innerInset + gutter * 1.1);
    const nameY = crestY + crestSize + Math.round(gutter * 0.65);
    const nameH = boxHeightForText(copy.schoolName, textW, Math.round(unit * 0.028), 1.2, 4);
    const ribbonW = Math.round(width * (isLandscape ? 0.36 : 0.5));
    const ribbonH = Math.round(unit * 0.06);
    const ribbonY = nameY + nameH + Math.round(gutter * 0.65);
    const hlY = ribbonY + ribbonH + Math.round(gutter * 0.8);
    const hlSize = fitHeadlineSize(copy.headline, textW, 2, unit * 0.064, unit * 0.042);
    const hlH = boxHeightForText(copy.headline, textW, hlSize, 1.14, 8);
    const metaH = Math.round(unit * 0.048);
    const metaY = height - innerInset - gutter * 0.8 - metaH;
    const subY = hlY + hlH + Math.round(gutter * 0.85);
    const fittedSub = fitCopyToHeight(copy.subcopy, textW, Math.round(unit * 0.027), 1.38, Math.max(30, metaY - subY - gutter * 0.7));

    return {
      width,
      height,
      background: palette.primaryDeep,
      backgroundGradient: { angle: 165, from: palette.primaryDark, to: palette.primaryDeep },
      templateStyle: style,
      elements: [
        { id: "outer-frame", type: "shape", shapeKind: "rounded_rect", x: outerInset, y: outerInset, width: width - outerInset * 2, height: height - outerInset * 2, fill: palette.primaryDeep, stroke: palette.secondary, strokeWidth: 3, radius: Math.round(unit * 0.02), opacity: 0.75, locked: false, hidden: false },
        { id: "inner-frame", type: "shape", shapeKind: "rounded_rect", x: innerInset, y: innerInset, width: width - innerInset * 2, height: height - innerInset * 2, fill: palette.primaryDark, stroke: palette.primarySoft, strokeWidth: 1, radius: Math.round(unit * 0.012), opacity: 0.45, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: crestX, y: crestY, size: crestSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 3, circle: true, ink: palette.primaryDark, fontFamily: displaySerif }),
        { id: "school-name", type: "text", text: copy.schoolName, x: textX, y: nameY, width: textW, height: nameH, color: palette.secondarySoft, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.028), fontWeight: 700, textAlign: "center", textTransform: "uppercase", letterSpacing: 2.4, locked: false, hidden: false },
        { id: "ribbon-pill", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - ribbonW / 2), y: ribbonY, width: ribbonW, height: ribbonH, fill: palette.secondary, locked: false, hidden: false },
        pillText("kicker", copy.kicker, { x: Math.round(width / 2 - ribbonW / 2), y: ribbonY, width: ribbonW, height: ribbonH }, { color: palette.onSecondary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), textTransform: "uppercase", letterSpacing: 1.6 }),
        { id: "headline", type: "text", text: copy.headline, x: textX, y: hlY, width: textW, height: hlH, color: "#ffffff", fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, textAlign: "center", lineHeight: 1.14, locked: false, hidden: false },
        { id: "ornament-rule", type: "shape", shapeKind: "pill", x: Math.round(width / 2 - unit * 0.1), y: Math.round(hlY + hlH + gutter * 0.38), width: Math.round(unit * 0.2), height: 4, fill: palette.secondary, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: textX, y: subY, width: textW, height: fittedSub.height, color: palette.secondaryTint, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, textAlign: "center", lineHeight: 1.38, locked: false, hidden: false },
        { id: "meta-line", type: "text", text: `${copy.cta}  ·  ${copy.contactBarText}`, x: textX, y: metaY, width: textW, height: metaH, color: "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700, textAlign: "center", locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 10. KINETIC POSTER
  // =========================================================================
  if (style === "kinetic_poster") {
    const headerH = Math.round(height * (isLandscape ? 0.165 : 0.12));
    const logoSize = Math.round(headerH * 0.66);
    const offset = Math.round(unit * 0.02);
    const cardX = margin;
    const cardY = Math.round(headerH + margin * 0.65);
    const cardW = Math.round(width - margin * 2 - offset);
    const cardH = Math.round(height - cardY - margin * 0.9 - offset);
    const innerPad = Math.round(unit * 0.055);
    const innerW = cardW - innerPad * 2;
    const pillH = Math.round(unit * 0.06);
    const pillY = cardY + innerPad;
    const hlY = pillY + pillH + Math.round(gutter * 0.85);
    const hlSize = fitHeadlineSize(copy.headline, innerW, 3, unit * 0.068, unit * 0.044);
    const hlH = boxHeightForText(copy.headline, innerW, hlSize, 1.08, 8);
    const ctaH = Math.round(unit * 0.078);
    const ctaY = cardY + cardH - innerPad - ctaH;
    const subY = hlY + hlH + Math.round(gutter * 0.6);
    const fittedSub = fitCopyToHeight(copy.subcopy, innerW, Math.round(unit * 0.029), 1.4, Math.max(30, ctaY - subY - gutter * 0.7));

    return {
      width,
      height,
      background: palette.secondaryTint,
      templateStyle: style,
      elements: [
        { id: "top-band", type: "shape", shapeKind: "rect", x: 0, y: 0, width, height: headerH, fill: palette.primaryDark, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin, y: Math.round((headerH - logoSize) / 2), size: logoSize }, { fill: "#ffffff", circle: false, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + unit * 0.03), y: Math.round(headerH * 0.28), width: width - margin * 2 - logoSize - 24, height: Math.round(headerH * 0.55), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.033), fontWeight: 800, locked: false, hidden: false },
        { id: "poster-shadow", type: "shape", shapeKind: "rounded_rect", x: cardX + offset, y: cardY + offset, width: cardW, height: cardH, fill: palette.primaryDark, radius: Math.round(unit * 0.032), locked: false, hidden: false },
        { id: "poster-card", type: "shape", shapeKind: "rounded_rect", x: cardX, y: cardY, width: cardW, height: cardH, fill: "#ffffff", stroke: palette.primaryDark, strokeWidth: 3, radius: Math.round(unit * 0.032), locked: false, hidden: false },
        { id: "kicker-pill", type: "shape", shapeKind: "pill", x: cardX + innerPad, y: pillY, width: Math.round(cardW * 0.46), height: pillH, fill: palette.secondary, locked: false, hidden: false },
        pillText("kicker", copy.kicker, { x: cardX + innerPad, y: pillY, width: Math.round(cardW * 0.46), height: pillH }, { color: palette.onSecondary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), textTransform: "uppercase", letterSpacing: 1.4 }),
        { id: "accent-dot", type: "shape", shapeKind: "circle", x: Math.round(cardX + cardW - innerPad - pillH), y: pillY, width: pillH, height: pillH, fill: palette.primary, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: cardX + innerPad, y: hlY, width: innerW, height: hlH, color: palette.primaryDark, fontFamily: DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: 900, lineHeight: 1.08, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: cardX + innerPad, y: subY, width: innerW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.4, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: cardX + innerPad, y: ctaY, width: Math.round(cardW * 0.44), height: ctaH, fill: palette.primary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: cardX + innerPad, y: ctaY, width: Math.round(cardW * 0.44), height: ctaH }, { color: palette.onPrimary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.025) }),
        { id: "meta-line", type: "text", text: copy.websiteDisplay, x: Math.round(cardX + cardW * 0.52), y: Math.round(ctaY + ctaH * 0.3), width: Math.round(cardW * 0.48 - innerPad), height: Math.round(ctaH * 0.65), color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 700, textAlign: "right", locked: false, hidden: false },
      ],
    };
  }

  // =========================================================================
  // 11. WARM STORYBOOK
  // =========================================================================
  if (style === "warm_storybook") {
    const innerPad = Math.round(unit * 0.06);
    const cardW = width - margin * 2;
    const cardH = height - margin * 2;
    const logoSize = Math.round(unit * (isLandscape ? 0.14 : 0.12));
    const textW = cardW - innerPad * 2;
    const hlY = margin + innerPad + logoSize + gutter;
    const hlSize = fitHeadlineSize(copy.headline, textW, 3, unit * 0.064, unit * 0.044);
    const hlH = boxHeightForText(copy.headline, textW, hlSize, 1.15, 8);
    const stripH = Math.round(unit * 0.115);
    const stripY = margin + cardH - innerPad * 0.75 - stripH;
    const subY = hlY + hlH + Math.round(gutter * 0.6);
    const fittedSub = fitCopyToHeight(copy.subcopy, textW, Math.round(unit * 0.029), 1.42, Math.max(30, stripY - subY - gutter * 0.8));
    const ctaW = Math.round(cardW * 0.34);
    const ctaH = Math.round(stripH * 0.7);
    const ctaY = Math.round(stripY + (stripH - ctaH) / 2);

    return {
      width,
      height,
      background: "#fffcf5",
      templateStyle: style,
      elements: [
        { id: "blob-top-right", type: "shape", shapeKind: "circle", x: Math.round(width - unit * 0.42), y: 0, width: Math.round(unit * 0.42), height: Math.round(unit * 0.42), fill: palette.secondaryTint, opacity: 0.95, locked: false, hidden: false },
        { id: "blob-bottom-left", type: "shape", shapeKind: "circle", x: 0, y: Math.round(height - unit * 0.4), width: Math.round(unit * 0.4), height: Math.round(unit * 0.4), fill: palette.primarySoft, opacity: 0.75, locked: false, hidden: false },
        { id: "story-card", type: "shape", shapeKind: "rounded_rect", x: margin, y: margin, width: cardW, height: cardH, fill: "#ffffff", stroke: palette.primarySoft, strokeWidth: 3, radius: Math.round(unit * 0.042), locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin + innerPad, y: margin + innerPad, size: logoSize }, { fill: palette.primaryTint, stroke: palette.secondary, strokeWidth: 3, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + innerPad + logoSize + 18), y: Math.round(margin + innerPad + logoSize * 0.12), width: textW - logoSize - 18, height: Math.round(logoSize * 0.42), color: palette.primaryDark, fontFamily: primaryFont, fontSize: Math.round(unit * 0.026), fontWeight: 800, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.kicker, x: Math.round(margin + innerPad + logoSize + 18), y: Math.round(margin + innerPad + logoSize * 0.58), width: textW - logoSize - 18, height: Math.round(logoSize * 0.36), color: palette.primary, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.018), fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.6, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin + innerPad, y: hlY, width: textW, height: hlH, color: palette.primaryDark, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, lineHeight: 1.15, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: margin + innerPad, y: subY, width: textW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.42, locked: false, hidden: false },
        { id: "footer-strip", type: "shape", shapeKind: "rounded_rect", x: Math.round(margin + innerPad * 0.7), y: stripY, width: cardW - Math.round(innerPad * 1.4), height: stripH, fill: palette.primaryTint, radius: Math.round(unit * 0.024), locked: false, hidden: false },
        { id: "meta-line", type: "text", text: copy.contactBarText, x: Math.round(margin + innerPad * 1.1), y: Math.round(stripY + stripH * 0.28), width: Math.round(cardW - ctaW - innerPad * 2.5), height: Math.round(stripH * 0.52), color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 600, locked: false, hidden: false },
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: Math.round(margin + cardW - innerPad - ctaW), y: ctaY, width: ctaW, height: ctaH, fill: palette.secondary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: Math.round(margin + cardW - innerPad - ctaW), y: ctaY, width: ctaW, height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.023) }),
      ],
    };
  }

  // =========================================================================
  // ARCHETYPE A — SPLIT PHOTO SHOWCASE
  // Used by: admissions_split_arch, admissions_open_house, features_checklist,
  //          features_stem_mosaic, fun_day_fiesta, sports_field_day,
  //          hiring_we_want_you, hiring_campus_careers, announcement_newsletter
  // Each renders tailored palette, clipShape, badge & bullets cleanly!
  // =========================================================================
  const photoStyles: Record<
    string,
    {
      photo: string;
      photoAlt: string;
      clip: "arch" | "rounded" | "circle";
      bg: string;
      darkMode: boolean;
      photoLeft: boolean;
      accentBar: boolean;
    }
  > = {
    admissions_split_arch: { photo: portraitPhoto, photoAlt: "Admissions student portrait", clip: "arch", bg: "#ffffff", darkMode: false, photoLeft: false, accentBar: true },
    admissions_open_house: { photo: campusPhoto, photoAlt: "School open house campus", clip: "rounded", bg: "#fffdf7", darkMode: false, photoLeft: true, accentBar: false },
    features_checklist: { photo: circlePhoto, photoAlt: "Collaborative students", clip: "rounded", bg: palette.primaryTint, darkMode: false, photoLeft: false, accentBar: true },
    features_stem_mosaic: { photo: labPhoto, photoAlt: "STEM discovery laboratory", clip: "rounded", bg: palette.primaryDeep, darkMode: true, photoLeft: true, accentBar: true },
    events_cultural_day: { photo: celebrationPhoto, photoAlt: "Cultural showcase", clip: "circle", bg: palette.primaryDark, darkMode: true, photoLeft: false, accentBar: true },
    fun_day_fiesta: { photo: celebrationPhoto, photoAlt: "School fun day activities", clip: "circle", bg: "#fffcf4", darkMode: false, photoLeft: true, accentBar: true },
    sports_field_day: { photo: circlePhoto, photoAlt: "Field day athletics", clip: "rounded", bg: palette.primaryDark, darkMode: true, photoLeft: false, accentBar: true },
    stem_robotics_fair: { photo: labPhoto, photoAlt: "STEM & robotics fair", clip: "arch", bg: "#f8fafc", darkMode: false, photoLeft: true, accentBar: true },
    hiring_we_want_you: { photo: campusPhoto, photoAlt: "Educator campus workplace", clip: "rounded", bg: "#ffffff", darkMode: false, photoLeft: false, accentBar: true },
    hiring_campus_careers: { photo: circlePhoto, photoAlt: "Faculty community", clip: "arch", bg: palette.primaryTint, darkMode: false, photoLeft: true, accentBar: false },
    announcement_achievement: { photo: celebrationPhoto, photoAlt: "Student milestone celebration", clip: "circle", bg: palette.primaryDeep, darkMode: true, photoLeft: false, accentBar: true },
    announcement_newsletter: { photo: campusPhoto, photoAlt: "Campus monthly digest", clip: "rounded", bg: "#faf9f5", darkMode: false, photoLeft: true, accentBar: true },
  };

  if (style in photoStyles) {
    const cfg = photoStyles[style];
    const ink = cfg.darkMode ? "#ffffff" : palette.primaryDark;
    const subInk = cfg.darkMode ? palette.secondaryTint : palette.mutedLight;
    const kickerFill = cfg.darkMode ? palette.secondary : palette.primary;
    const kickerText = cfg.darkMode ? palette.onSecondary : palette.onPrimary;
    const logoSize = Math.round(unit * 0.095);
    const bodyTop = Math.round(margin + logoSize + gutter * 0.9);
    const bodyBottom = height - footerH - margin * 0.7;

    if (isLandscape) {
      const photoW = Math.round(width * 0.36);
      const photoH = bodyBottom - margin;
      const photoX = cfg.photoLeft ? margin : width - margin - photoW;
      const colX = cfg.photoLeft ? margin + photoW + gutter * 1.3 : margin;
      const colW = width - margin * 2 - photoW - gutter * 1.3;
      const pillH = Math.round(height * 0.082);
      const hlY = bodyTop + pillH + Math.round(gutter * 0.65);
      const hlSize = fitHeadlineSize(copy.headline, colW, 2, height * 0.072, height * 0.048);
      const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.1, 6);
      const ctaH = Math.round(height * 0.095);
      const ctaY = bodyBottom - ctaH;
      const subY = hlY + hlH + Math.round(gutter * 0.5);
      const bulletPreview = `${copy.subcopy}\n• ${copy.occasionBullets.slice(0, 2).join("   •   ")}`;
      const fittedSub = fitCopyToHeight(bulletPreview, colW, Math.round(height * 0.028), 1.36, Math.max(30, ctaY - subY - gutter * 0.6));

      return {
        width,
        height,
        background: cfg.bg,
        templateStyle: style,
        elements: [
          ...(cfg.accentBar ? [{ id: "top-accent", type: "shape" as const, shapeKind: "rect" as const, x: 0, y: 0, width, height: Math.max(6, Math.round(height * 0.014)), fill: palette.secondary, locked: false, hidden: false }] : []),
          { id: "hero-photo", type: "image", src: cfg.photo, alt: cfg.photoAlt, x: photoX, y: margin, width: photoW, height: photoH, objectFit: "cover", clipShape: cfg.clip === "circle" ? "rounded" : cfg.clip, radius: Math.round(unit * 0.032), locked: false, hidden: false },
          ...makeLogoOrMonogram({ x: colX, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
          { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(colX + logoSize + 14), y: Math.round(margin + logoSize * 0.25), width: colW - logoSize - 14, height: Math.round(logoSize * 0.65), color: ink, fontFamily: primaryFont, fontSize: Math.round(height * 0.038), fontWeight: 800, locked: false, hidden: false },
          { id: "kicker-pill", type: "shape", shapeKind: "pill", x: colX, y: bodyTop, width: Math.round(colW * 0.56), height: pillH, fill: kickerFill, locked: false, hidden: false },
          pillText("kicker", copy.badgeTag, { x: colX, y: bodyTop, width: Math.round(colW * 0.56), height: pillH }, { color: kickerText, fontFamily: EDITORIAL_BODY, fontSize: Math.round(height * 0.023), textTransform: "uppercase", letterSpacing: 1.5 }),
          { id: "headline", type: "text", text: copy.headline, x: colX, y: hlY, width: colW, height: hlH, color: ink, fontFamily: displaySerif, fontSize: hlSize, fontWeight: 700, lineHeight: 1.1, locked: false, hidden: false },
          { id: "subcopy", type: "text", text: bulletPreview, x: colX, y: subY, width: colW, height: fittedSub.height, color: subInk, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.36, locked: false, hidden: false },
          { id: "cta-pill", type: "shape", shapeKind: "pill", x: colX, y: ctaY, width: Math.round(colW * 0.48), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
          pillText("cta-text", copy.cta, { x: colX, y: ctaY, width: Math.round(colW * 0.48), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(height * 0.026) }),
          ...makeFooter(cfg.darkMode ? palette.primaryDeep : palette.primaryDark, "#ffffff"),
        ],
      };
    }

    // Square / Portrait / Story / A4: Spacious upper photo + crisp white/dark editorial half + spaced highlights + CTA
    const photoH = Math.round(height * (isTall ? 0.31 : 0.33));
    const photoW = cfg.clip === "circle" ? Math.min(photoH, Math.round(width * 0.44)) : Math.round(width * 0.44);
    const photoX = cfg.photoLeft ? margin : width - margin - photoW;
    const introX = cfg.photoLeft ? margin + photoW + gutter : margin;
    const introW = width - margin * 2 - photoW - gutter;

    const pillH = Math.round(unit * 0.052);
    const introHlSize = fitHeadlineSize(copy.headline, introW, 3, unit * 0.05, unit * 0.036);
    const introHlH = boxHeightForText(copy.headline, introW, introHlSize, 1.12, 8);
    const subY = bodyTop + Math.max(photoH, pillH + gutter * 0.6 + introHlH) + Math.round(gutter * 0.5);
    const maxSubH = Math.round(unit * 0.12);
    const fittedSub = fitCopyToHeight(copy.subcopy, width - margin * 2, Math.round(unit * 0.026), 1.38, maxSubH);
    
    const ctaH = Math.round(unit * 0.072);
    const ctaY = height - footerH - margin * 0.6 - ctaH;
    const bulletCount = 3;
    const bulletsTop = subY + fittedSub.height + Math.round(gutter * 0.5);
    const availBulletH = Math.max(90, ctaY - bulletsTop - Math.round(gutter * 0.6));
    const bulletBoxH = Math.min(Math.round(unit * 0.062), Math.max(34, Math.floor((availBulletH - Math.round(gutter * 0.3 * (bulletCount - 1))) / bulletCount)));
    const bulletGap = Math.max(4, Math.round(bulletBoxH * 0.22));

    const bulletElements: CanvasElement[] = [];
    for (let i = 0; i < bulletCount; i += 1) {
      const by = bulletsTop + i * (bulletBoxH + bulletGap);
      const label = copy.occasionBullets[i] ?? copy.pillars[i] ?? copy.facilityItems[i] ?? "";
      bulletElements.push(
        { id: `highlight-card-${i + 1}`, type: "shape", shapeKind: "rounded_rect", x: margin, y: by, width: width - margin * 2, height: bulletBoxH, fill: cfg.darkMode ? palette.primaryDark : palette.primaryTint, stroke: cfg.darkMode ? palette.secondary : palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.016), locked: false, hidden: false },
        pillText(`highlight-text-${i + 1}`, `0${i + 1}   ${label}`, { x: margin, y: by, width: width - margin * 2, height: bulletBoxH }, { color: cfg.darkMode ? "#ffffff" : palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.max(12, Math.round(bulletBoxH * 0.42)), fontWeight: 700, textAlign: "left", padX: Math.round(unit * 0.024) }),
      );
    }

    return {
      width,
      height,
      background: cfg.bg,
      templateStyle: style,
      elements: [
        ...(cfg.accentBar ? [{ id: "top-accent", type: "shape" as const, shapeKind: "rect" as const, x: 0, y: 0, width, height: Math.max(6, Math.round(height * 0.01)), fill: palette.secondary, locked: false, hidden: false }] : []),
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 14), y: Math.round(margin + logoSize * 0.25), width: width - margin * 2 - logoSize - 14, height: Math.round(logoSize * 0.65), color: ink, fontFamily: primaryFont, fontSize: Math.round(unit * 0.031), fontWeight: 800, locked: false, hidden: false },
        { id: "hero-photo", type: "image", src: cfg.photo, alt: cfg.photoAlt, x: photoX, y: bodyTop, width: photoW, height: photoH, objectFit: "cover", clipShape: cfg.clip, radius: Math.round(unit * 0.03), locked: false, hidden: false },
        { id: "kicker-pill", type: "shape", shapeKind: "pill", x: introX, y: bodyTop, width: Math.min(introW, Math.round(width * 0.42)), height: pillH, fill: kickerFill, locked: false, hidden: false },
        pillText("kicker", copy.badgeTag, { x: introX, y: bodyTop, width: Math.min(introW, Math.round(width * 0.42)), height: pillH }, { color: kickerText, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), textTransform: "uppercase", letterSpacing: 1.4 }),
        { id: "headline", type: "text", text: copy.headline, x: introX, y: bodyTop + pillH + Math.round(gutter * 0.55), width: introW, height: introHlH, color: ink, fontFamily: displaySerif, fontSize: introHlSize, fontWeight: 700, lineHeight: 1.12, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: width - margin * 2, height: fittedSub.height, color: subInk, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.42, locked: false, hidden: false },
        ...bulletElements,
        { id: "cta-pill", type: "shape", shapeKind: "pill", x: margin, y: ctaY, width: Math.round(width * 0.46), height: ctaH, fill: palette.secondary, locked: false, hidden: false },
        pillText("cta-text", copy.cta, { x: margin, y: ctaY, width: Math.round(width * 0.46), height: ctaH }, { color: palette.onSecondary, fontFamily: primaryFont, fontSize: Math.round(unit * 0.025) }),
        ...makeFooter(cfg.darkMode ? palette.primaryDeep : palette.primaryDark, "#ffffff"),
      ],
    };
  }

  // =========================================================================
  // ARCHETYPE B — CURATED EDITORIAL TYPOGRAPHIC CARDS (Vector-First Precision)
  // Covers remaining 12 vector/typo styles across Prospectus, Features, Events,
  // Fun Day, Hiring, and Announcements with unmistakable personality!
  // =========================================================================
  const vectorStyles: Record<
    string,
    {
      bg: string;
      cardBg: string;
      ink: string;
      subInk: string;
      accent: string;
      accentText: string;
      headerFill: string;
      useSerifHeadline: boolean;
      framedBorder: boolean;
    }
  > = {
    prospectus_duotone: { bg: "#ffffff", cardBg: palette.primaryTint, ink: palette.primaryDark, subInk: palette.mutedLight, accent: palette.primary, accentText: palette.onPrimary, headerFill: palette.primaryDark, useSerifHeadline: false, framedBorder: false },
    prospectus_pillars_grid: { bg: palette.primaryTint, cardBg: "#ffffff", ink: palette.onLight, subInk: palette.mutedLight, accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primary, useSerifHeadline: true, framedBorder: true },
    features_spotlight_quote: { bg: palette.primaryDark, cardBg: "#ffffff", ink: palette.onLight, subInk: palette.mutedLight, accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primaryDeep, useSerifHeadline: true, framedBorder: false },
    events_gala_evening: { bg: "#0d1321", cardBg: "#162036", ink: "#ffffff", subInk: palette.secondaryTint, accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primaryDeep, useSerifHeadline: true, framedBorder: true },
    arts_crafts_camp: { bg: "#fffaf0", cardBg: "#ffffff", ink: palette.primaryDark, subInk: palette.mutedLight, accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primary, useSerifHeadline: false, framedBorder: true },
    weekend_club_carnival: { bg: palette.secondaryTint, cardBg: "#ffffff", ink: palette.primaryDark, subInk: palette.mutedLight, accent: palette.primary, accentText: palette.onPrimary, headerFill: palette.primaryDark, useSerifHeadline: false, framedBorder: false },
    hiring_faculty_call: { bg: "#f8fafc", cardBg: "#ffffff", ink: "#0f172a", subInk: "#475569", accent: palette.primary, accentText: palette.onPrimary, headerFill: palette.primaryDark, useSerifHeadline: false, framedBorder: true },
    hiring_leadership_brief: { bg: "#0f172a", cardBg: "#17233a", ink: "#ffffff", subInk: "#cbd5e1", accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primaryDeep, useSerifHeadline: true, framedBorder: true },
    hiring_apply_today_card: { bg: palette.primary, cardBg: "#ffffff", ink: "#0f172a", subInk: "#475569", accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.primaryDark, useSerifHeadline: false, framedBorder: false },
    announcement_official_notice: { bg: "#faf8f2", cardBg: "#ffffff", ink: palette.primaryDark, subInk: palette.mutedLight, accent: palette.primaryDark, accentText: "#ffffff", headerFill: palette.primaryDark, useSerifHeadline: true, framedBorder: true },
    announcement_term_dates: { bg: "#f4f7f5", cardBg: "#ffffff", ink: palette.primaryDark, subInk: palette.mutedLight, accent: palette.primary, accentText: palette.onPrimary, headerFill: palette.primary, useSerifHeadline: false, framedBorder: true },
    announcement_urgent_banner: { bg: palette.primaryDeep, cardBg: "#ffffff", ink: "#0f172a", subInk: "#475569", accent: palette.secondary, accentText: palette.onSecondary, headerFill: palette.secondary, useSerifHeadline: false, framedBorder: false },
  };

  // Special case: `prospectus_duotone` actually wants a top photo bar since `usesPhoto: true` in templates.ts
  if (style === "prospectus_duotone") {
    const logoSize = Math.round(unit * 0.095);
    const photoH = Math.round(height * (isLandscape ? 0.38 : 0.34));
    const colW = width - margin * 2;
    const hlY = photoH + Math.round(gutter * 0.9);
    const hlSize = fitHeadlineSize(copy.headline, colW, 2, unit * (isLandscape ? 0.056 : 0.058), unit * 0.038);
    const hlH = boxHeightForText(copy.headline, colW, hlSize, 1.12, 8);
    const gridH = Math.round(unit * (isLandscape ? 0.14 : 0.17));
    const gridY = height - footerH - margin * 0.65 - gridH;
    const subY = hlY + hlH + Math.round(gutter * 0.45);
    const fittedSub = fitCopyToHeight(copy.subcopy, colW, Math.round(unit * 0.026), 1.38, Math.max(28, gridY - subY - gutter * 0.6));
    const colGap = Math.round(unit * 0.025);
    const boxW = Math.round((colW - colGap * 2) / 3);
    const items = copy.facilityItems.slice(0, 3);

    return {
      width,
      height,
      background: "#ffffff",
      templateStyle: style,
      elements: [
        { id: "hero-photo", type: "image", src: campusPhoto, alt: `${copy.schoolName} campus view`, x: 0, y: 0, width, height: photoH, objectFit: "cover", scrim: { direction: "top", color: palette.primaryDeep, opacity: 0.72 }, locked: false, hidden: false },
        ...makeLogoOrMonogram({ x: margin, y: margin, size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
        { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 14), y: Math.round(margin + logoSize * 0.25), width: colW - logoSize - 14, height: Math.round(logoSize * 0.65), color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.031), fontWeight: 800, shadow: true, locked: false, hidden: false },
        { id: "kicker", type: "text", text: copy.badgeTag, x: margin, y: Math.round(photoH - unit * 0.055), width: colW, height: Math.round(unit * 0.04), color: palette.secondarySoft, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.021), fontWeight: 800, textTransform: "uppercase", letterSpacing: 2, shadow: true, locked: false, hidden: false },
        { id: "headline", type: "text", text: copy.headline, x: margin, y: hlY, width: colW, height: hlH, color: palette.primaryDark, fontFamily: primaryFont, fontSize: hlSize, fontWeight: 800, lineHeight: 1.12, locked: false, hidden: false },
        { id: "subcopy", type: "text", text: copy.subcopy, x: margin, y: subY, width: colW, height: fittedSub.height, color: palette.mutedLight, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.38, locked: false, hidden: false },
        { id: "folio-box-1", type: "shape", shapeKind: "rounded_rect", x: margin, y: gridY, width: boxW, height: gridH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.02), locked: false, hidden: false },
        { id: "folio-box-2", type: "shape", shapeKind: "rounded_rect", x: margin + boxW + colGap, y: gridY, width: boxW, height: gridH, fill: palette.primaryTint, stroke: palette.primarySoft, strokeWidth: 2, radius: Math.round(unit * 0.02), locked: false, hidden: false },
        { id: "folio-box-3", type: "shape", shapeKind: "rounded_rect", x: margin + (boxW + colGap) * 2, y: gridY, width: boxW, height: gridH, fill: palette.primaryDark, radius: Math.round(unit * 0.02), locked: false, hidden: false },
        pillText("pillar-1", `01 · ${items[0] || copy.pillars[0]}`, { x: margin, y: gridY, width: boxW, height: gridH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 700 }),
        pillText("pillar-2", `02 · ${items[1] || copy.pillars[1]}`, { x: margin + boxW + colGap, y: gridY, width: boxW, height: gridH }, { color: palette.primaryDark, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 700 }),
        pillText("cta-text", copy.cta, { x: margin + (boxW + colGap) * 2, y: gridY, width: boxW, height: gridH }, { color: "#ffffff", fontFamily: primaryFont, fontSize: Math.round(unit * 0.022), fontWeight: 800 }),
        ...makeFooter("#111c2d", "#ffffff"),
      ],
    };
  }

  const v = vectorStyles[style] ?? vectorStyles.announcement_official_notice;
  const headerH = Math.round(height * (isLandscape ? 0.16 : 0.11));
  const cardX = margin;
  const cardY = Math.round(headerH + margin * 0.55);
  const cardW = width - margin * 2;
  const cardH = Math.max(240, height - footerH - cardY - margin * 0.55);
  const innerPad = Math.round(unit * (isLandscape ? 0.05 : 0.06));
  const innerW = cardW - innerPad * 2;
  const logoSize = Math.round(headerH * 0.66);

  const kickerH = Math.round(unit * 0.05);
  const kickerW = Math.min(innerW, Math.round(width * (isLandscape ? 0.34 : 0.46)));
  const kickerY = cardY + innerPad;
  const hlY = kickerY + kickerH + Math.round(gutter * 0.7);
  const hlSize = fitHeadlineSize(copy.headline, innerW, isLandscape ? 2 : 3, unit * (isLandscape ? 0.058 : 0.064), unit * 0.04);
  const hlH = boxHeightForText(copy.headline, innerW, hlSize, 1.12, 8);

  const ctaH = Math.round(unit * (isLandscape ? 0.075 : 0.068));
  const ctaY = cardY + cardH - innerPad - ctaH;
  const chipCount = isLandscape ? 2 : 3;
  const chipGap = Math.round(unit * 0.022);
  const chipH = Math.round(unit * (isLandscape ? 0.078 : 0.072));
  const chipY = ctaY - gutter * 0.75 - chipH;
  const chipW = Math.round((innerW - chipGap * (chipCount - 1)) / chipCount);
  const subY = hlY + hlH + Math.round(gutter * 0.5);
  const fittedSub = fitCopyToHeight(copy.subcopy, innerW, Math.round(unit * (isLandscape ? 0.026 : 0.028)), 1.4, Math.max(24, chipY - subY - gutter * 0.65));

  const chipElements: CanvasElement[] = [];
  for (let i = 0; i < chipCount; i += 1) {
    const cx = cardX + innerPad + i * (chipW + chipGap);
    const chipLabel = copy.occasionBullets[i] ?? copy.pillars[i] ?? copy.facilityItems[i] ?? copy.schoolName;
    chipElements.push(
      { id: `item-card-${i + 1}`, type: "shape", shapeKind: "rounded_rect", x: cx, y: chipY, width: chipW, height: chipH, fill: v.cardBg === "#ffffff" ? palette.primaryTint : palette.primaryDark, stroke: palette.primarySoft, strokeWidth: 1, radius: Math.round(unit * 0.016), locked: false, hidden: false },
      pillText(`item-text-${i + 1}`, chipLabel, { x: cx, y: chipY, width: chipW, height: chipH }, { color: v.cardBg === "#ffffff" ? palette.primaryDark : "#ffffff", fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), fontWeight: 700 }),
    );
  }

  return {
    width,
    height,
    background: v.bg,
    templateStyle: style,
    elements: [
      { id: "top-band", type: "shape", shapeKind: "rect", x: 0, y: 0, width, height: headerH, fill: v.headerFill, locked: false, hidden: false },
      ...makeLogoOrMonogram({ x: margin, y: Math.round((headerH - logoSize) / 2), size: logoSize }, { fill: "#ffffff", stroke: palette.secondary, strokeWidth: 2, circle: true, ink: palette.primaryDark, fontFamily: primaryFont }),
      { id: "school-name", type: "text", text: copy.schoolName, x: Math.round(margin + logoSize + 16), y: Math.round(headerH * 0.28), width: width - margin * 2 - logoSize - 16, height: Math.round(headerH * 0.54), color: contrastCheck(v.headerFill, palette), fontFamily: primaryFont, fontSize: Math.round(unit * 0.032), fontWeight: 800, locked: false, hidden: false },
      { id: "main-card", type: "shape", shapeKind: "rounded_rect", x: cardX, y: cardY, width: cardW, height: cardH, fill: v.cardBg, stroke: v.framedBorder ? palette.secondary : palette.primarySoft, strokeWidth: v.framedBorder ? 3 : 2, radius: Math.round(unit * 0.034), locked: false, hidden: false },
      { id: "kicker-pill", type: "shape", shapeKind: "pill", x: cardX + innerPad, y: kickerY, width: kickerW, height: kickerH, fill: v.accent, locked: false, hidden: false },
      pillText("kicker", copy.badgeTag, { x: cardX + innerPad, y: kickerY, width: kickerW, height: kickerH }, { color: v.accentText, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.019), textTransform: "uppercase", letterSpacing: 1.5 }),
      { id: "headline", type: "text", text: copy.headline, x: cardX + innerPad, y: hlY, width: innerW, height: hlH, color: v.ink, fontFamily: v.useSerifHeadline ? displaySerif : DISPLAY_BOLD_SANS, fontSize: hlSize, fontWeight: v.useSerifHeadline ? 700 : 900, lineHeight: 1.12, locked: false, hidden: false },
      { id: "subcopy", type: "text", text: copy.subcopy, x: cardX + innerPad, y: subY, width: innerW, height: fittedSub.height, color: v.subInk, fontFamily: EDITORIAL_BODY, fontSize: fittedSub.fontSize, fontWeight: 500, lineHeight: 1.4, locked: false, hidden: false },
      ...chipElements,
      { id: "cta-pill", type: "shape", shapeKind: "pill", x: cardX + innerPad, y: ctaY, width: Math.round(innerW * 0.48), height: ctaH, fill: v.accent, locked: false, hidden: false },
      pillText("cta-text", copy.cta, { x: cardX + innerPad, y: ctaY, width: Math.round(innerW * 0.48), height: ctaH }, { color: v.accentText, fontFamily: primaryFont, fontSize: Math.round(unit * 0.023) }),
      { id: "meta-line", type: "text", text: copy.websiteDisplay, x: Math.round(cardX + innerPad + innerW * 0.52), y: Math.round(ctaY + ctaH * 0.28), width: Math.round(innerW * 0.48), height: Math.round(ctaH * 0.6), color: v.ink, fontFamily: EDITORIAL_BODY, fontSize: Math.round(unit * 0.02), fontWeight: 700, textAlign: "right", locked: false, hidden: false },
      ...makeFooter(palette.primaryDeep, "#ffffff"),
    ],
  };
}

function contrastCheck(headerFill: string, palette: BrandPalette): string {
  return headerFill === palette.secondary ? palette.onSecondary : "#ffffff";
}

export function clampVal(v: number, min: number, max: number): number {
  return clampNum(v, min, max);
}
