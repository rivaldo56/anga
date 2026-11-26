"use client";

import Image from "next/image";
import { buildBrandPalette } from "@/lib/graphic-designer/canvas";
import type { GraphicDesignStyleId } from "@/lib/graphic-designer/templates";

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(15, 23, 42, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const PHOTO_BY_STYLE: Partial<Record<GraphicDesignStyleId, { src: string; left?: boolean; dark?: boolean; circle?: boolean }>> = {
  admissions_split_arch: { src: "/templates/learner-portrait.jpg", left: false, dark: false },
  admissions_open_house: { src: "/templates/campus-hero.jpg", left: true, dark: false },
  features_checklist: { src: "/templates/students-circle.jpg", left: false, dark: false },
  features_stem_mosaic: { src: "/templates/classroom-lab.jpg", left: true, dark: true },
  events_cultural_day: { src: "/templates/student-celebration.jpg", left: false, dark: true, circle: true },
  fun_day_fiesta: { src: "/templates/student-celebration.jpg", left: true, dark: false, circle: true },
  sports_field_day: { src: "/templates/students-circle.jpg", left: false, dark: true },
  stem_robotics_fair: { src: "/templates/classroom-lab.jpg", left: true, dark: false },
  hiring_we_want_you: { src: "/templates/campus-hero.jpg", left: false, dark: false },
  hiring_campus_careers: { src: "/templates/students-circle.jpg", left: true, dark: false },
  announcement_achievement: { src: "/templates/student-celebration.jpg", left: false, dark: true, circle: true },
  announcement_newsletter: { src: "/templates/campus-hero.jpg", left: true, dark: false },
};

const VECTOR_BY_STYLE: Partial<Record<GraphicDesignStyleId, { bg: string; header: string; card: string; accent: string; dark?: boolean }>> = {
  prospectus_pillars_grid: { bg: "#f4f7f5", header: "#0d4a3a", card: "#ffffff", accent: "#e8a838" },
  features_spotlight_quote: { bg: "#0d4a3a", header: "#07261e", card: "#ffffff", accent: "#e8a838" },
  events_gala_evening: { bg: "#0d1321", header: "#101b33", card: "#162036", accent: "#e8a838", dark: true },
  arts_crafts_camp: { bg: "#fffaf0", header: "#0d4a3a", card: "#ffffff", accent: "#e8a838" },
  weekend_club_carnival: { bg: "#fdf3dc", header: "#093026", card: "#ffffff", accent: "#0d4a3a" },
  hiring_faculty_call: { bg: "#f8fafc", header: "#0f172a", card: "#ffffff", accent: "#0d4a3a" },
  hiring_leadership_brief: { bg: "#0f172a", header: "#08101f", card: "#17233a", accent: "#e8a838", dark: true },
  hiring_apply_today_card: { bg: "#0d4a3a", header: "#093026", card: "#ffffff", accent: "#e8a838" },
  announcement_official_notice: { bg: "#faf8f2", header: "#093026", card: "#ffffff", accent: "#093026" },
  announcement_term_dates: { bg: "#f4f7f5", header: "#0d4a3a", card: "#ffffff", accent: "#0d4a3a" },
  announcement_urgent_banner: { bg: "#071a14", header: "#e8a838", card: "#ffffff", accent: "#e8a838" },
};

export function GraphicStyleThumbnail({
  styleId,
  primary,
  secondary,
}: {
  styleId: GraphicDesignStyleId;
  primary: string;
  secondary: string;
}) {
  const p = buildBrandPalette(primary, secondary);

  if (styleId === "campus_prospectus") {
    return (
      <div className="gd-thumb" style={{ background: "#ffffff" }}>
        <span style={{ position: "absolute", top: 0, right: 0, width: "62%", height: "48%", overflow: "hidden" }}>
          <Image src="/templates/campus-hero.jpg" alt="" fill sizes="120px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: 0, left: 0, width: "54%", height: "54%", background: "#ffffff", borderBottomRightRadius: "75% 90%" }} />
        <div style={{ position: "absolute", top: "12%", left: "10%", width: "18%", height: "22%", borderRadius: "50%", background: p.primaryTint, border: `1.5px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", top: "53%", left: "10%", width: "62%", height: "9%", borderRadius: 2, background: p.primaryDark }} />
        <div style={{ position: "absolute", bottom: "16%", left: "10%", right: "10%", height: "13%", borderRadius: 4, background: p.primaryTint }} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "11%", background: "#111c2d" }} />
      </div>
    );
  }
  if (styleId === "why_choose_us") {
    return (
      <div className="gd-thumb" style={{ background: `linear-gradient(155deg, ${p.primary}, ${p.primaryDeep})` }}>
        <span style={{ position: "absolute", top: "24%", bottom: "16%", left: "8%", width: "30%", borderRadius: "50% 50% 4px 4px", overflow: "hidden" }}>
          <Image src="/templates/learner-portrait.jpg" alt="" fill sizes="100px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: "24%", right: "8%", width: "50%", height: "11%", borderRadius: 2, background: p.secondary }} />
        <div style={{ position: "absolute", top: "42%", right: "12%", width: "46%", height: "9%", borderRadius: 3, background: p.primaryDark, border: `1px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", top: "56%", right: "10%", width: "44%", height: "9%", borderRadius: 3, background: p.primaryDark, border: `1px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", top: "70%", right: "8%", width: "42%", height: "9%", borderRadius: 3, background: p.primaryDark, border: `1px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", bottom: "4%", left: "8%", right: "8%", height: "9%", borderRadius: 99, background: p.secondary }} />
      </div>
    );
  }
  if (styleId === "bold_admissions") {
    return (
      <div className="gd-thumb" style={{ background: `linear-gradient(180deg, ${p.primaryTint}, #ffffff)` }}>
        <div style={{ position: "absolute", top: "9%", right: "10%", width: "34%", height: "9%", borderRadius: 99, background: p.secondary }} />
        <span style={{ position: "absolute", top: "22%", left: "30%", width: "40%", height: "38%", borderRadius: "50% 50% 0 0", overflow: "hidden" }}>
          <Image src="/templates/learner-portrait.jpg" alt="" fill sizes="100px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: "64%", left: "16%", right: "16%", height: "10%", borderRadius: 2, background: p.primaryDark }} />
        <div style={{ position: "absolute", bottom: "9%", left: "12%", right: "12%", height: "8%", borderRadius: 2, background: p.primarySoft }} />
      </div>
    );
  }
  if (styleId === "community_frame") {
    return (
      <div className="gd-thumb" style={{ background: "#dbeafe" }}>
        <span style={{ position: "absolute", inset: "0 0 12% 0", overflow: "hidden" }}>
          <Image src="/templates/students-circle.jpg" alt="" fill sizes="120px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: 0, left: "24%", right: "24%", height: "16%", background: "#ffffff", borderBottomLeftRadius: 6, borderBottomRightRadius: 6 }} />
        <div style={{ position: "absolute", top: "28%", left: "14%", right: "14%", bottom: "22%", borderRadius: 7, background: "rgba(255,255,255,0.92)" }} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "12%", background: `linear-gradient(90deg, ${p.primaryDark}, ${p.primary}, ${p.secondary})` }} />
      </div>
    );
  }
  if (styleId === "student_celebration") {
    return (
      <div className="gd-thumb" style={{ background: p.primaryDark }}>
        <Image src="/templates/student-celebration.jpg" alt="" fill sizes="120px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        <div style={{ position: "absolute", inset: 0, background: `linear-gradient(180deg, ${hexToRgba(p.primaryDeep, 0.8)} 0%, transparent 65%)` }} />
        <div style={{ position: "absolute", top: "18%", left: "24%", right: "24%", height: "7%", borderRadius: 99, background: p.secondarySoft }} />
        <div style={{ position: "absolute", top: "30%", left: "16%", right: "16%", height: "14%", borderRadius: 3, background: "#ffffff" }} />
      </div>
    );
  }
  if (styleId === "editorial_magazine") {
    return (
      <div className="gd-thumb" style={{ background: p.primaryTint }}>
        <div style={{ position: "absolute", inset: "0 0 0 60%", background: p.primaryDark }} />
        <div style={{ position: "absolute", top: 0, bottom: 0, left: "58%", width: "2.5%", background: p.secondary }} />
        <div style={{ position: "absolute", top: "24%", left: "10%", width: "38%", height: "12%", borderRadius: 2, background: p.primaryDark }} />
        <div style={{ position: "absolute", top: "44%", left: "10%", width: "42%", height: "10%", borderRadius: 2, background: p.onLight, opacity: 0.25 }} />
        <div style={{ position: "absolute", bottom: "14%", left: "66%", width: "26%", height: "13%", borderRadius: 99, background: p.secondary }} />
      </div>
    );
  }
  if (styleId === "bauhaus_grid") {
    return (
      <div className="gd-thumb" style={{ background: "#f8fafc" }}>
        <div style={{ position: "absolute", top: "10%", left: "8%", width: "84%", height: "48%", borderRadius: 6, background: p.primary, overflow: "hidden" }}>
          <div style={{ position: "absolute", right: "-8%", bottom: "-24%", width: "44%", height: "90%", borderRadius: "50%", background: p.secondary }} />
        </div>
        <div style={{ position: "absolute", bottom: "10%", left: "8%", width: "50%", height: "28%", borderRadius: 5, background: p.primaryTint, border: `1px solid ${p.primarySoft}` }} />
        <div style={{ position: "absolute", bottom: "10%", right: "8%", width: "30%", height: "28%", borderRadius: 5, background: p.primaryDark }} />
      </div>
    );
  }
  if (styleId === "aurora_spotlight") {
    return (
      <div className="gd-thumb" style={{ background: `linear-gradient(135deg, ${p.primary}, ${p.primaryDeep})` }}>
        <div style={{ position: "absolute", top: "-18%", right: "-10%", width: "55%", height: "75%", borderRadius: "50%", background: p.secondary, opacity: 0.22 }} />
        <div style={{ position: "absolute", inset: "24% 10% 14%", borderRadius: 7, background: "#ffffff", border: `1.5px solid ${p.secondary}` }}>
          <div style={{ margin: "14% auto 0", width: "28%", height: 3, borderRadius: 99, background: p.secondary }} />
          <div style={{ margin: "10% auto 0", width: "68%", height: 5, borderRadius: 2, background: p.onLight, opacity: 0.75 }} />
          <div style={{ margin: "14% auto 0", width: "44%", height: 8, borderRadius: 99, background: p.primary }} />
        </div>
      </div>
    );
  }
  if (styleId === "heritage_crest") {
    return (
      <div className="gd-thumb" style={{ background: `linear-gradient(165deg, ${p.primaryDark}, ${p.primaryDeep})` }}>
        <div style={{ position: "absolute", inset: "8%", borderRadius: 4, border: `1.5px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", top: "16%", left: "50%", transform: "translateX(-50%)", width: "18%", height: "24%", borderRadius: "50%", background: "#ffffff", border: `1.5px solid ${p.secondary}` }} />
        <div style={{ position: "absolute", top: "48%", left: "26%", width: "48%", height: "12%", borderRadius: 99, background: p.secondary }} />
        <div style={{ position: "absolute", top: "68%", left: "22%", width: "56%", height: 4, borderRadius: 2, background: "#ffffff", opacity: 0.85 }} />
      </div>
    );
  }
  if (styleId === "kinetic_poster") {
    return (
      <div className="gd-thumb" style={{ background: p.secondaryTint }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "16%", background: p.primaryDark }} />
        <div style={{ position: "absolute", top: "26%", left: "13%", right: "9%", bottom: "9%", borderRadius: 6, background: p.primaryDark }} />
        <div style={{ position: "absolute", top: "22%", left: "9%", right: "13%", bottom: "13%", borderRadius: 6, background: "#ffffff", border: `1.5px solid ${p.primaryDark}` }}>
          <div style={{ position: "absolute", top: "14%", left: "12%", width: "36%", height: "14%", borderRadius: 99, background: p.secondary }} />
          <div style={{ position: "absolute", top: "42%", left: "12%", width: "68%", height: "16%", borderRadius: 2, background: p.primaryDark }} />
          <div style={{ position: "absolute", bottom: "14%", left: "12%", width: "38%", height: "16%", borderRadius: 99, background: p.primary }} />
        </div>
      </div>
    );
  }
  if (styleId === "warm_storybook") {
    return (
      <div className="gd-thumb" style={{ background: "#fffcf5" }}>
        <div style={{ position: "absolute", top: "-10%", right: "-8%", width: "42%", height: "54%", borderRadius: "50%", background: p.secondaryTint }} />
        <div style={{ position: "absolute", bottom: "-10%", left: "-8%", width: "40%", height: "52%", borderRadius: "50%", background: p.primarySoft }} />
        <div style={{ position: "absolute", inset: "11%", borderRadius: 7, background: "#ffffff", border: `1.5px solid ${p.primarySoft}` }}>
          <div style={{ position: "absolute", top: "14%", left: "12%", width: "16%", height: "22%", borderRadius: "50%", background: p.primaryTint, border: `1.5px solid ${p.secondary}` }} />
          <div style={{ position: "absolute", top: "46%", left: "12%", width: "68%", height: 5, borderRadius: 2, background: p.primaryDark }} />
          <div style={{ position: "absolute", bottom: "12%", left: "10%", right: "10%", height: "20%", borderRadius: 4, background: p.primaryTint }} />
        </div>
      </div>
    );
  }
  if (styleId === "prospectus_duotone") {
    return (
      <div className="gd-thumb" style={{ background: "#ffffff" }}>
        <span style={{ position: "absolute", top: 0, left: 0, right: 0, height: "42%", overflow: "hidden" }}>
          <Image src="/templates/campus-hero.jpg" alt="" fill sizes="120px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: "49%", left: "10%", right: "16%", height: "10%", borderRadius: 2, background: p.primaryDark }} />
        <div style={{ position: "absolute", bottom: "15%", left: "10%", width: "24%", height: "14%", borderRadius: 3, background: p.primaryTint }} />
        <div style={{ position: "absolute", bottom: "15%", left: "38%", width: "24%", height: "14%", borderRadius: 3, background: p.primaryTint }} />
        <div style={{ position: "absolute", bottom: "15%", right: "10%", width: "24%", height: "14%", borderRadius: 3, background: p.primaryDark }} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "9%", background: "#111c2d" }} />
      </div>
    );
  }

  const photoCfg = PHOTO_BY_STYLE[styleId];
  if (photoCfg) {
    const bg = photoCfg.dark ? p.primaryDeep : "#ffffff";
    const bar = photoCfg.dark ? p.secondary : p.primaryDark;
    return (
      <div className="gd-thumb" style={{ background: bg }}>
        <span
          style={{
            position: "absolute",
            top: "14%",
            left: photoCfg.left ? "9%" : "53%",
            width: "38%",
            height: "42%",
            borderRadius: photoCfg.circle ? "50%" : 5,
            overflow: "hidden",
          }}
        >
          <Image src={photoCfg.src} alt="" fill sizes="100px" unoptimized referrerPolicy="no-referrer" style={{ objectFit: "cover" }} />
        </span>
        <div style={{ position: "absolute", top: "18%", left: photoCfg.left ? "52%" : "9%", width: "36%", height: "10%", borderRadius: 99, background: p.secondary }} />
        <div style={{ position: "absolute", top: "34%", left: photoCfg.left ? "52%" : "9%", width: "38%", height: "12%", borderRadius: 2, background: bar }} />
        <div style={{ position: "absolute", bottom: "16%", left: "9%", right: "9%", height: "14%", borderRadius: 4, background: photoCfg.dark ? p.primaryDark : p.primaryTint }} />
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "10%", background: p.primaryDeep }} />
      </div>
    );
  }

  const vec = VECTOR_BY_STYLE[styleId] ?? { bg: p.primaryTint, header: p.primaryDark, card: "#ffffff", accent: p.secondary };
  const resolvedHeader = vec.header === "#0d4a3a" ? p.primary : vec.header === "#093026" ? p.primaryDark : vec.header === "#e8a838" ? p.secondary : vec.header;
  const resolvedAccent = vec.accent === "#0d4a3a" ? p.primary : vec.accent === "#e8a838" ? p.secondary : vec.accent;

  return (
    <div className="gd-thumb" style={{ background: vec.bg === "#0d4a3a" ? p.primary : vec.bg }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "16%", background: resolvedHeader }} />
      <div style={{ position: "absolute", inset: "22% 9% 14%", borderRadius: 6, background: vec.card, border: `1.5px solid ${resolvedAccent}` }}>
        <div style={{ position: "absolute", top: "14%", left: "10%", width: "38%", height: "12%", borderRadius: 99, background: resolvedAccent }} />
        <div style={{ position: "absolute", top: "36%", left: "10%", width: "74%", height: "14%", borderRadius: 2, background: vec.dark ? "#ffffff" : p.primaryDark }} />
        <div style={{ position: "absolute", bottom: "16%", left: "10%", width: "40%", height: "14%", borderRadius: 99, background: resolvedAccent }} />
      </div>
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "9%", background: p.primaryDeep }} />
    </div>
  );
}
