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
    events: base.facilityItems.slice(0, 3),
    fun_day: base.stepItems.slice(0, 4),
    hiring: base.pillars.slice(0, 3),
    announcements: base.pillars.slice(0, 3),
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

// Coordinates are fractions of the artboard; type is fitted to its actual box.
// This keeps the same art direction usable in square, story, print and banner sizes.
export function buildSchoolPosterDocument(ctx: PosterBuildContext): CanvasDocument {
  const { width, height, style, palette: p, primaryFont, displaySerif, input, makeLogoOrMonogram } = ctx;
  const copy = resolveOccasionCopy(getStyleCategory(style), ctx.copy);
  const unit = Math.min(width, height);
  const elements: CanvasElement[] = [];
  const white = '#ffffff';
  const paper = '#faf7ef';
  const ink = p.primaryDeep;
  let background = paper;
  let serial = 0;
  const box = (x: number, y: number, w: number, h: number) => ({ x: Math.round(x * width), y: Math.round(y * height), width: Math.round(w * width), height: Math.round(h * height) });
  const shape = (id: string, x: number, y: number, w: number, h: number, fill: string, kind: 'rect' | 'circle' | 'arch' | 'line' = 'rect', extra = {}) => {
    elements.push({ id, type: 'shape', shapeKind: kind, ...box(x, y, w, h), fill, locked: false, hidden: false, ...extra });
  };
  const text = (id: string, value: string, x: number, y: number, w: number, h: number, size = .03, color = ink, font = primaryFont, weight = 500, align: 'left' | 'center' | 'right' = 'left', extra: Partial<CanvasTextElement> = {}) => {
    const bounds = box(x, y, w, h);
    const lineHeight = extra.lineHeight ?? 1.12;
    let fontSize = Math.min(480, unit * size);
    // Account for word wrapping and long unbroken school names without dropping copy.
    const fits = (candidate: number) => {
      const capacity = bounds.width / (candidate * .58);
      let lines = 0;
      for (const paragraph of value.split('\n')) {
        let used = 0;
        lines++;
        for (const word of paragraph.split(/\s+/)) {
          if (used && used + word.length + 1 > capacity) { lines++; used = 0; }
          lines += Math.max(0, Math.ceil(word.length / capacity) - 1);
          used = (used ? used + 1 : 0) + word.length;
        }
      }
      return lines * candidate * lineHeight + 3 <= bounds.height;
    };
    while (fontSize > 6 && !fits(fontSize)) fontSize *= .94;
    elements.push({ id, type: 'text', text: value, ...bounds, fontSize: Math.round(fontSize * 10) / 10, color, fontFamily: font, fontWeight: weight, textAlign: align, lineHeight, locked: false, hidden: false, ...extra });
  };
  const photo = (index: number, x: number, y: number, w: number, h: number, clip: 'none' | 'arch' | 'circle' = 'none', scrim = false) => {
    const sample = CURATED_SCHOOL_PHOTOS[index];
    elements.push({ id: `photo-${serial++}`, type: 'image', src: input.photoUrl || sample.src, alt: input.photoUrl ? `${copy.schoolName} school photograph` : sample.label, ...box(x, y, w, h), objectFit: index === 4 && !input.photoUrl && width > height ? 'contain' : 'cover', clipShape: clip, ...(scrim ? { scrim: { direction: 'bottom' as const, color: ink, opacity: .86 } } : {}), locked: false, hidden: false });
  };
  const brand = (color = ink, x = .065, y = .045, centered = false, right = .9) => {
    const size = unit * .058;
    const logoX = centered ? width * .5 - size / 2 : width * x;
    elements.push(...makeLogoOrMonogram({ x: Math.round(logoX), y: Math.round(y * height), size: Math.round(size) }, { fill: white, ink, fontFamily: displaySerif }));
    text('school-name', copy.schoolName, centered ? .15 : x + size / width + .015, centered ? y + size / height + .015 : y, centered ? .7 : right - x - size / width - .015, .055, .023, color, primaryFont, 700, centered ? 'center' : 'left');
  };
  const kicker = (x = .065, y = .175, color = p.primary, w = .87, align: 'left' | 'center' | 'right' = 'left') => text('kicker', copy.kicker.toUpperCase(), x, y, w, .045, .019, color, primaryFont, 800, align, { letterSpacing: unit * .0015 });
  const title = (x: number, y: number, w: number, h: number, size = .095, color = ink, serif = false, align: 'left' | 'center' | 'right' = 'left') => text('headline', copy.headline, x, y, w, h, size, color, serif ? displaySerif : primaryFont, serif ? 600 : 900, align, { lineHeight: 1.02, letterSpacing: -unit * .002 });
  const body = (x: number, y: number, w: number, h: number, color = ink) => text('subcopy', copy.subcopy, x, y, w, h, .027, color, primaryFont, 400, 'left', { lineHeight: 1.35 });
  const rule = (x: number, y: number, w: number, color = p.secondary) => shape(`rule-${serial++}`, x, y, w, .002, color);
  const facts = (x: number, y: number, w: number, h: number, count = 3, color = ink, numbers = true) => {
    const items = copy.occasionBullets.slice(0, count);
    items.forEach((value, i) => {
      const rowH = h / count;
      rule(x, y + i * rowH, w, color);
      if (numbers) text(`number-${i}`, `0${i + 1}`, x, y + i * rowH + .012, w * .14, rowH - .015, .023, color, displaySerif, 500);
      text(`pillar-${i + 1}`, value, x + (numbers ? w * .18 : 0), y + i * rowH + .012, w * (numbers ? .82 : 1), rowH - .018, .024, color, primaryFont, 600);
    });
  };
  const action = (x = .065, y = .845, w = .87, color = ink, fill?: string) => {
    if (fill) shape('cta-background', x, y, w, .058, fill);
    else rule(x, y, w, color);
    text('cta-text', `${copy.cta}  →`, x + (fill ? .018 : 0), y + .013, w - (fill ? .036 : 0), .034, .024, color, primaryFont, 800);
  };
  const footer = (color = ink) => {
    rule(.065, .935, .87, color);
    text('contact-bar', copy.contactBarText, .065, .95, .87, .035, .016, color, primaryFont, 500);
  };

  switch (style) {
    case 'bold_admissions':
      background = p.primaryDeep;
      photo(4, .49, .29, .51, .64, 'arch', true);
      shape('headline-band', .045, .15, .91, .105, p.secondary);
      brand(white); kicker(.065, .178, p.onSecondary);
      title(.065, .29, .405, .32, .13, white);
      body(.065, .65, .37, .12, white); action(.065, .82, .4, p.onSecondary, p.secondary); footer(white);
      break;
    case 'community_frame':
      photo(2, 0, 0, 1, .935, 'none', true);
      shape('editorial-window', .12, .18, .76, .43, paper);
      brand(white); kicker(.17, .215, p.primary, .66, 'center');
      title(.17, .275, .66, .19, .092, ink, false, 'center');
      body(.19, .49, .62, .09); action(.22, .83, .56, p.onSecondary, p.secondary); footer();
      break;
    case 'aurora_spotlight':
      background = p.primaryDeep;
      shape('orbit-large', .3, .12, .65, .53, p.primary, 'circle');
      shape('orbit-small', .65, .08, .21, .17, p.secondary, 'circle');
      brand(white); kicker(.065, .27, p.secondaryTint);
      title(.065, .34, .84, .3, .125, white);
      body(.065, .68, .66, .1, white); action(.065, .845, .87, white); footer(white);
      break;
    case 'admissions_split_arch':
      shape('split-field', .54, 0, .46, .935, p.primary);
      photo(4, .57, .19, .37, .65, 'arch'); brand(); kicker(.065, .18, p.primary, .43);
      title(.065, .27, .43, .31, .105); body(.065, .62, .4, .14); action(.065, .83, .42); footer();
      break;
    case 'admissions_open_house':
      brand(ink, .065, .035, true); rule(.3, .16, .4);
      title(.13, .2, .74, .19, .075, ink, true, 'center');
      photo(0, .065, .43, .52, .35); kicker(.62, .44, p.primary, .31);
      body(.62, .52, .31, .22); action(.065, .84, .87); footer();
      break;
    case 'campus_prospectus':
      photo(0, 0, 0, 1, .48); shape('masthead-paper', .045, .035, .56, .12, paper); brand(ink, .065, .045, false, .58);
      shape('prospectus-title-panel', .055, .39, .89, .2, paper);
      kicker(.08, .415); title(.08, .47, .82, .11, .078, ink, true);
      body(.065, .62, .4, .16); facts(.55, .62, .385, .18); action(); footer();
      break;
    case 'editorial_magazine':
      shape('editorial-spine', .72, 0, .28, .935, p.primary);
      brand(); kicker(.065, .19, p.primary, .6);
      text('edition-mark', 'Aa', .73, .19, .25, .45, .24, p.onPrimary, displaySerif, 500);
      title(.065, .28, .61, .31, .105, ink, true); rule(.065, .63, .22);
      body(.065, .67, .59, .12); action(.065, .845, .59); footer();
      break;
    case 'heritage_crest':
      shape('outer-rule', .035, .025, .93, .89, 'transparent', 'rect', { stroke: p.primary, strokeWidth: unit * .002 });
      shape('inner-rule', .046, .034, .908, .872, 'transparent', 'rect', { stroke: p.secondary, strokeWidth: unit * .001 });
      brand(ink, .065, .075, true); kicker(.16, .23, p.primary, .68, 'center');
      title(.14, .32, .72, .23, .085, ink, true, 'center'); rule(.4, .59, .2);
      body(.2, .63, .6, .13); action(.22, .81, .56); footer();
      break;
    case 'prospectus_duotone':
      background = p.primaryDeep; photo(0, .36, 0, .64, .58);
      shape('folio-number', .065, .19, .34, .31, p.secondary);
      text('folio-type', '01', .085, .22, .29, .23, .18, p.onSecondary, displaySerif, 600);
      brand(white); kicker(.065, .62, p.secondaryTint); title(.065, .68, .87, .115, .078, white);
      body(.065, .805, .56, .09, white); action(.66, .83, .275, white); footer(white);
      break;
    case 'prospectus_pillars_grid':
      brand(); kicker(); title(.065, .245, .87, .19, .095);
      copy.facilityItems.slice(0, 3).forEach((item, i) => {
        const x = .065 + i * .3;
        shape(`pillar-field-${i}`, x, .49 + i * .025, .27, .25 - i * .025, i === 1 ? p.primary : p.primaryTint);
        text(`index-${i}`, `0${i + 1}`, x + .02, .515 + i * .025, .23, .06, .07, i === 1 ? p.onPrimary : p.primary, displaySerif);
        text(`pillar-${i}`, item, x + .02, .635, .23, .09, .024, i === 1 ? p.onPrimary : ink);
      });
      body(.065, .77, .87, .055); action(); footer(); break;
    case 'why_choose_us':
      background = p.primaryDeep; brand(white); kicker(.065, .16, p.secondaryTint);
      title(.065, .23, .87, .19, .1, white); photo(4, .065, .47, .31, .34, 'arch');
      copy.stepItems.slice(0, 4).forEach((item, i) => {
        const x = .41 + i * .133, y = .69 - i * .077;
        shape(`step-${i}`, x, y, .115, .014, p.secondary);
        text(`step-label-${i}`, item, x, y + .03, .115, .12, .019, white, primaryFont, 600);
      }); action(.065, .855, .87, white); footer(white); break;
    case 'bauhaus_grid':
      shape('bauhaus-block', .67, .13, .265, .25, p.primary);
      shape('bauhaus-circle', .67, .13, .265, .25, p.secondary, 'circle');
      shape('bauhaus-base', .065, .56, .27, .25, p.primary, 'arch');
      brand(); kicker(.065, .18, p.primary, .55); title(.065, .26, .57, .25, .095);
      facts(.4, .56, .535, .25); body(.065, .835, .6, .065); action(.72, .845, .215); footer(); break;
    case 'features_checklist':
      photo(4, .53, 0, .47, .935); shape('list-panel', 0, 0, .53, .935, paper);
      brand(ink, .065, .045, false, .49); kicker(.065, .18, p.primary, .405); title(.065, .25, .405, .22, .08);
      facts(.065, .5, .405, .26, 4); body(.065, .775, .405, .06); action(.065, .855, .405); footer(); break;
    case 'features_spotlight_quote':
      background = p.primaryDeep; brand(white);
      text('quotation', '“', .055, .145, .3, .16, .22, p.secondary, displaySerif);
      title(.12, .32, .76, .28, .095, white, true); rule(.12, .65, .12);
      body(.12, .7, .72, .1, white); action(.12, .85, .76, white); footer(white); break;
    case 'features_stem_mosaic':
      brand(); title(.065, .17, .87, .16, .085);
      photo(1, .065, .38, .57, .4); photo(0, .66, .38, .275, .19);
      shape('lab-note', .66, .59, .275, .19, p.secondary);
      text('lab-note-text', copy.occasionBullets[0] || copy.kicker, .68, .61, .235, .15, .035, p.onSecondary, primaryFont, 800);
      body(.065, .805, .58, .095); action(.69, .84, .245); footer(); break;
    case 'student_celebration':
      background = p.primaryDeep; photo(3, 0, 0, 1, .935, 'none', true);
      brand(white); kicker(.065, .59, white); title(.065, .65, .87, .14, .1, white);
      body(.065, .805, .62, .09, white); action(.73, .84, .205, white); footer(white); break;
    case 'kinetic_poster':
      background = p.secondary; shape('kinetic-slash', .85, .12, .08, .65, p.primary, 'rect', { rotation: 18 });
      brand(p.onSecondary); kicker(.065, .19, p.onSecondary, .6); title(.065, .27, .6, .35, .14, p.onSecondary);
      shape('kinetic-stripe', .065, .665, .6, .013, p.onSecondary); body(.065, .72, .6, .095, p.onSecondary);
      action(.065, .845, .87, p.onPrimary, p.primary); footer(p.onSecondary); break;
    case 'warm_storybook':
      shape('storybook-sun', .71, .15, .2, .19, p.secondary, 'circle');
      shape('storybook-arch', .065, .49, .3, .31, p.primarySoft, 'arch');
      brand(); kicker(.065, .18, p.primary, .6); title(.065, .26, .65, .21, .09, ink, true);
      text('storybook-letter', copy.initials, .09, .59, .25, .15, .13, p.primary, displaySerif);
      body(.43, .53, .49, .13); facts(.43, .7, .49, .12, 2); action(); footer(); break;
    case 'events_gala_evening':
      background = ink; shape('gala-frame', .09, .18, .82, .63, 'transparent', 'arch', { stroke: p.secondary, strokeWidth: unit * .002 });
      brand(white, .065, .045, true); kicker(.18, .31, p.secondaryTint, .64, 'center');
      title(.18, .39, .64, .22, .085, white, true, 'center'); body(.23, .65, .54, .1, white);
      action(.24, .845, .52, p.secondaryTint); footer(white); break;
    case 'events_cultural_day':
      background = p.primary; photo(3, .4, .43, .54, .36, 'circle');
      shape('culture-line', .065, .7, .28, .035, p.secondary);
      brand(p.onPrimary); kicker(.065, .18, p.onPrimary); title(.065, .25, .87, .16, .11, p.onPrimary);
      body(.065, .49, .29, .17, p.onPrimary); action(.065, .845, .87, p.onSecondary, p.secondary); footer(p.onPrimary); break;
    case 'fun_day_fiesta':
      background = p.secondaryTint; photo(3, .42, .42, .515, .39, 'arch');
      shape('fiesta-disc', .76, .13, .16, .13, p.secondary, 'circle'); brand(); kicker();
      title(.065, .25, .87, .17, .115); facts(.065, .47, .3, .23); body(.065, .73, .3, .08);
      action(.065, .845, .87, p.onPrimary, p.primary); footer(); break;
    case 'sports_field_day':
      background = p.primaryDeep; photo(3, .48, .12, .52, .815, 'none', true);
      for (let i = 0; i < 3; i++) shape(`track-${i}`, .065 + i * .035, .52, .014, .27, p.secondary);
      brand(white); kicker(.065, .19, p.secondaryTint); title(.065, .27, .39, .23, .125, white);
      body(.21, .56, .245, .16, white); action(.065, .845, .87, white); footer(white); break;
    case 'stem_robotics_fair':
      background = p.primaryDeep; photo(1, .065, .37, .87, .36);
      brand(white); kicker(.065, .16, p.secondaryTint); title(.065, .22, .87, .12, .09, white);
      shape('lab-label', .61, .67, .325, .095, p.secondary);
      text('lab-label-text', copy.occasionBullets[0] || copy.kicker, .63, .687, .285, .06, .025, p.onSecondary, primaryFont, 800);
      body(.065, .77, .51, .12, white); action(.63, .84, .305, white); footer(white); break;
    case 'arts_crafts_camp':
      shape('art-square', .68, .16, .25, .2, p.secondary, 'rect', { rotation: 7 });
      shape('art-disc', .065, .61, .25, .19, p.primarySoft, 'circle'); brand(); kicker(.065, .18, p.primary, .54);
      title(.065, .28, .81, .26, .115); body(.38, .59, .55, .1); facts(.38, .72, .55, .1, 2, ink, false);
      action(); footer(); break;
    case 'weekend_club_carnival':
      background = p.primary; brand(p.onPrimary); kicker(.065, .18, p.secondaryTint, .87, 'center');
      shape('carnival-arch', .1, .25, .8, .56, p.secondary, 'arch');
      title(.18, .35, .64, .23, .11, p.onSecondary, false, 'center'); body(.22, .62, .56, .12, p.onSecondary);
      action(.16, .845, .68, p.onPrimary); footer(p.onPrimary); break;
    case 'hiring_we_want_you':
      photo(1, .47, 0, .53, .935); shape('recruitment-panel', 0, 0, .47, .935, p.primaryDeep);
      brand(white, .065, .045, false, .44); kicker(.065, .18, p.secondaryTint, .35); title(.065, .27, .36, .29, .11, white);
      body(.065, .61, .34, .16, white); action(.065, .845, .34, white); footer(); break;
    case 'hiring_faculty_call':
      brand(); rule(.065, .15, .87, ink); kicker(.065, .185); title(.065, .26, .87, .22, .1);
      text('faculty-margin', '+', .065, .53, .18, .19, .19, p.primary, primaryFont, 400);
      body(.3, .53, .635, .1); facts(.3, .68, .635, .14, 2); action(); footer(); break;
    case 'hiring_leadership_brief':
      background = p.primaryDeep; shape('leadership-rule', .065, .2, .009, .59, p.secondary);
      brand(white); kicker(.12, .2, p.secondaryTint, .8); title(.12, .285, .78, .26, .095, white, true);
      body(.12, .6, .72, .1, white); facts(.12, .745, .72, .08, 1, white); action(.12, .855, .78, white); footer(white); break;
    case 'hiring_campus_careers':
      photo(0, .065, .17, .43, .63, 'arch'); brand(); kicker(.55, .2, p.primary, .385);
      title(.55, .29, .385, .25, .08, ink, true); body(.55, .6, .385, .14); action(); footer(); break;
    case 'hiring_apply_today_card':
      background = p.primary; brand(p.onPrimary);
      shape('role-label', .065, .19, .52, .055, p.secondary); kicker(.08, .2, p.onSecondary, .49);
      title(.065, .3, .87, .29, .13, p.onPrimary); body(.065, .65, .74, .11, p.onPrimary);
      action(.065, .83, .87, p.onSecondary, p.secondary); footer(p.onPrimary); break;
    case 'announcement_official_notice':
      brand(ink, .065, .05, true); rule(.065, .185, .87, ink); kicker(.065, .225);
      title(.065, .3, .87, .19, .083, ink, true); body(.065, .54, .87, .16);
      facts(.065, .74, .87, .08, 1, ink, false); action(); footer(); break;
    case 'announcement_term_dates':
      shape('calendar-sidebar', 0, .16, .31, .775, p.primaryDeep); brand();
      text('calendar-label', copy.kicker.toUpperCase(), .055, .25, .2, .27, .048, white, primaryFont, 800);
      rule(.055, .6, .2); text('calendar-meta', copy.metaLine, .055, .65, .2, .13, .024, white);
      title(.37, .2, .565, .23, .08); body(.37, .48, .565, .12); facts(.37, .65, .565, .16, 2);
      action(.37, .855, .565); footer(); break;
    case 'announcement_urgent_banner':
      background = p.primaryDeep; shape('alert-header', 0, 0, 1, .16, p.secondary); brand(p.onSecondary);
      text('alert-mark', '!', .065, .22, .19, .25, .18, p.secondary, primaryFont, 900);
      kicker(.3, .23, p.secondaryTint, .635); title(.3, .31, .635, .23, .095, white);
      rule(.065, .6, .87, white); body(.065, .65, .87, .14, white); action(.065, .845, .87, p.onSecondary, p.secondary); footer(white); break;
    case 'announcement_achievement':
      background = p.primaryDeep; photo(3, .21, .17, .58, .43, 'arch'); brand(white);
      shape('achievement-medallion', .72, .48, .16, .13, p.secondary, 'circle');
      text('achievement-mark', '★', .745, .502, .11, .09, .07, p.onSecondary, primaryFont, 600, 'center');
      kicker(.065, .635, p.secondaryTint, .87, 'center'); title(.065, .7, .87, .1, .08, white, true, 'center');
      body(.065, .825, .58, .075, white); action(.69, .845, .245, white); footer(white); break;
    case 'announcement_newsletter':
      brand(); kicker(.065, .15); title(.065, .21, .87, .13, .08, ink, true);
      rule(.065, .365, .87, ink); photo(0, .065, .395, .51, .39);
      text('newsletter-heading', copy.occasionHighlightTitle.toUpperCase(), .63, .4, .305, .06, .019, p.primary, primaryFont, 800);
      body(.63, .49, .305, .14); facts(.63, .675, .305, .11, 2, ink, false); action(); footer(); break;
  }
  return { width, height, background, templateStyle: style, elements };
}

export function clampVal(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}
