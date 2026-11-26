import { motionPresetForNarration } from "./director";
import type { VisualStyle } from "./manifest";

export type SceneInput = { topic: string; narration?: string; visualStyle?: VisualStyle; sceneNumber: number; headline: string; detail: string; width: number; height: number; variant: number };
export type MotionSceneLayers = { background: string; subject: string; accent: string };

const shell = (input: SceneInput, content: string) => `<svg xmlns="http://www.w3.org/2000/svg" data-visual-style="${input.visualStyle ?? "illustrated"}" width="${input.width}" height="${input.height}" viewBox="0 0 ${input.width} ${input.height}">${content}</svg>`;

const STYLE_PROFILES: Record<VisualStyle, { palette: string[][]; label: string; decoration: string; subjectFilter: string; accent: string }> = {
  cinematic: {
    palette: [["#050913", "#12395b"], ["#130b20", "#54213f"], ["#061b19", "#15564a"]], label: "CINEMATIC",
    decoration: `<defs><radialGradient id="vignette"><stop offset="45%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".62"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#vignette)"/><rect width="100%" height="2.8%" fill="#000" opacity=".72"/><rect y="97.2%" width="100%" height="2.8%" fill="#000" opacity=".72"/>`,
    subjectFilter: `<defs><filter id="subject-style"><feDropShadow dx="0" dy="32" stdDeviation="26" flood-color="#000" flood-opacity=".55"/></filter></defs>`, accent: "#ffbf69",
  },
  whiteboard: {
    palette: [["#fffdf7", "#f2efe6"], ["#fffdf7", "#e9f5f3"], ["#fffdf7", "#f5ece8"]], label: "WHITEBOARD",
    decoration: `<defs><pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M48 0H0V48" fill="none" stroke="#18323a" stroke-opacity=".07" stroke-width="2"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/><path d="M80 210 Q310 185 540 213 T1000 205" fill="none" stroke="#ee675c" stroke-width="13" stroke-linecap="round"/>`,
    subjectFilter: `<defs><filter id="subject-style"><feColorMatrix values=".35 .35 .35 0 0 .35 .35 .35 0 0 .35 .35 .35 0 0 0 0 0 1 0"/></filter></defs>`, accent: "#18323a",
  },
  minimal: {
    palette: [["#f4f7f6", "#dfe9e6"], ["#f8f4ee", "#ebe0d1"], ["#f4f1f8", "#e5dff0"]], label: "MINIMAL",
    decoration: `<circle cx="930" cy="180" r="170" fill="#0f766e" opacity=".09"/><rect x="72" y="210" width="120" height="12" rx="6" fill="#0f766e"/>`,
    subjectFilter: `<defs><filter id="subject-style"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#18323a" flood-opacity=".18"/></filter></defs>`, accent: "#0f766e",
  },
  illustrated: {
    palette: [["#061f2c", "#0d675c"], ["#0b3156", "#116b82"], ["#32174b", "#9b3c68"]], label: "ILLUSTRATED",
    decoration: `<circle cx="930" cy="210" r="290" fill="#fff" opacity=".055"/><circle cx="110" cy="1550" r="330" fill="#4fc3f7" opacity=".04"/>`,
    subjectFilter: `<defs><filter id="subject-style"><feDropShadow dx="0" dy="20" stdDeviation="14" flood-color="#041617" flood-opacity=".3"/></filter></defs>`, accent: "#ffd15c",
  },
};

function rainSubject(sceneNumber: number, narration = "") {
  const motif = motionPresetForNarration(narration);
  const semanticScene = { hook_pop: 1, heat_pulse: 2, rise: 2, condense: 3, gather: 3, collide: 4, fall: 5, cycle: 6 }[motif];
  const scene = narration ? semanticScene : ((sceneNumber - 1) % 6) + 1;
  if (scene === 1) return `<g id="raindrop-hook"><path d="M540 270 C420 470 330 590 330 760a210 210 0 0 0 420 0c0-170-90-290-210-490z" fill="#4fc3f7"/><circle cx="480" cy="735" r="24" fill="#fff"/><circle cx="600" cy="735" r="24" fill="#fff"/><path d="M465 830 Q540 895 620 830" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M400 650 Q455 590 520 610" fill="none" stroke="#b9edff" stroke-width="24" stroke-linecap="round"/></g>`;
  if (scene === 2) return `<g id="raindrop-evaporation"><circle cx="790" cy="370" r="155" fill="#ffd15c"/><path d="M80 1100 Q540 930 1000 1100 V1460 H80z" fill="#168fbd"/><g fill="none" stroke="#8ce4ff" stroke-width="25" stroke-linecap="round"><path d="M300 1050 C250 900 350 820 300 670"/><path d="M530 990 C480 820 590 730 535 555"/><path d="M745 1040 C690 870 790 780 745 620"/></g><g fill="#8ce4ff"><path d="M260 700l40-80 40 80z"/><path d="M495 585l40-80 40 80z"/><path d="M705 650l40-80 40 80z"/></g></g>`;
  if (scene === 3) return `<g id="raindrop-cloud"><g fill="#eefaff"><circle cx="380" cy="690" r="155"/><circle cx="560" cy="600" r="210"/><circle cx="760" cy="705" r="165"/><rect x="260" y="680" width="630" height="205" rx="102"/></g><g fill="#74d6f7"><circle cx="390" cy="675" r="28"/><circle cx="510" cy="620" r="21"/><circle cx="625" cy="705" r="32"/><circle cx="735" cy="650" r="25"/></g><g stroke="#a8f0df" stroke-width="18" stroke-linecap="round"><path d="M340 1010h400"/><path d="M420 1080h235"/></g></g>`;
  if (scene === 4) return `<g id="raindrop-collision"><g fill="#5dcdf5" stroke="#d8f7ff" stroke-width="12"><circle cx="330" cy="660" r="70"/><circle cx="540" cy="570" r="100"/><circle cx="755" cy="680" r="80"/><circle cx="540" cy="880" r="150"/></g><g fill="none" stroke="#ffd15c" stroke-width="24" stroke-linecap="round"><path d="M380 670L470 610"/><path d="M690 680L610 620"/><path d="M535 700v-55"/></g><path d="M540 1080 C470 1190 430 1260 430 1345a110 110 0 0 0 220 0c0-85-40-155-110-265z" fill="#168fbd"/></g>`;
  if (scene === 5) return `<g id="raindrop-fall"><g fill="#edf9ff"><circle cx="420" cy="380" r="125"/><circle cx="570" cy="330" r="165"/><circle cx="740" cy="410" r="125"/><rect x="310" y="395" width="540" height="145" rx="72"/></g><g fill="#55c7f2"><path d="M330 610c-55 85-80 130-80 185a80 80 0 0 0 160 0c0-55-25-100-80-185z"/><path d="M550 650c-75 115-110 180-110 250a110 110 0 0 0 220 0c0-70-35-135-110-250z"/><path d="M780 610c-55 85-80 130-80 185a80 80 0 0 0 160 0c0-55-25-100-80-185z"/></g><path d="M100 1400 Q540 1190 980 1400V1600H100z" fill="#159b69"/></g>`;
  return `<g id="raindrop-cycle"><circle cx="245" cy="470" r="125" fill="#ffd15c"/><path d="M80 1320 Q540 1110 1000 1320V1570H80z" fill="#168fbd"/><g fill="#eefaff"><circle cx="500" cy="590" r="120"/><circle cx="650" cy="550" r="160"/><circle cx="790" cy="625" r="115"/><rect x="390" y="610" width="520" height="150" rx="75"/></g><path d="M810 890 C770 1020 670 1080 570 1120" fill="none" stroke="#57caf2" stroke-width="30" stroke-linecap="round"/><path d="M570 1120l75-10-40 65z" fill="#57caf2"/><path d="M345 1120 C300 960 350 820 430 750" fill="none" stroke="#8ce7d3" stroke-width="28" stroke-dasharray="32 24"/></g>`;
}

function moonPhaseSubject(sceneNumber: number, narration = "") {
  const lower = narration.toLowerCase();
  const phase = lower.includes("new moon") ? 0
    : lower.includes("waxing crescent") ? 1
    : lower.includes("first quarter") ? 2
    : lower.includes("waxing gibbous") ? 3
    : lower.includes("full moon") ? 4
    : lower.includes("waning gibbous") ? 5
    : lower.includes("last quarter") ? 6
    : lower.includes("waning crescent") ? 7
    : (sceneNumber - 1) % 8;
  const offsets = [0, -75, -155, -250, -440, 250, 155, 75];
  const darkOpacity = phase === 4 ? 0 : phase === 0 ? 0.96 : 0.88;
  const moonX = 650;
  const moonY = 680;
  return `<g id="moon-phase-diagram-${phase}">
    <defs><clipPath id="moon-disc"><circle cx="${moonX}" cy="${moonY}" r="225"/></clipPath><radialGradient id="earth"><stop stop-color="#45b9e8"/><stop offset="1" stop-color="#1559a1"/></radialGradient></defs>
    <circle cx="120" cy="420" r="175" fill="#ffd15c"/><g stroke="#ffd15c" stroke-width="18" stroke-linecap="round" opacity=".75"><path d="M120 170v-80M120 750v-80M-20 420h-70M330 420h90"/></g>
    <path d="M290 420H460" stroke="#ffd15c" stroke-width="20" stroke-dasharray="28 22" opacity=".65"/>
    <circle cx="${moonX}" cy="${moonY}" r="225" fill="#f5f1da" stroke="#fff" stroke-width="12"/>
    <circle cx="${moonX + offsets[phase]}" cy="${moonY}" r="225" fill="#07151f" opacity="${darkOpacity}" clip-path="url(#moon-disc)"/>
    <g fill="#aaa58f" opacity=".38"><circle cx="590" cy="610" r="30"/><circle cx="720" cy="760" r="42"/><circle cx="680" cy="560" r="22"/></g>
    <path d="M610 1030 C760 1120 840 1280 790 1440" fill="none" stroke="#7ee1d2" stroke-width="22" stroke-dasharray="30 22" opacity=".65"/>
    <circle id="earth" cx="540" cy="1460" r="170" fill="url(#earth)"/><path d="M430 1390q90-85 170-20t95 0q35 80-40 135t-175 10q-80-45-50-125z" fill="#57bd73" opacity=".9"/>
    <circle cx="650" cy="680" r="300" fill="none" stroke="#7ee1d2" stroke-width="9" stroke-dasharray="18 26" opacity=".28"/>
  </g>`;
}

function genericSubject(input: SceneInput, style: VisualStyle) {
  const colors = ["#ffd15c", "#55c7f2", "#fa7868"];
  const colour = colors[(input.sceneNumber - 1 + input.variant) % colors.length];
  if (style === "whiteboard") return `<g id="whiteboard-diagram-${input.sceneNumber}" fill="none" stroke="#18323a" stroke-linecap="round" stroke-linejoin="round"><rect x="210" y="430" width="660" height="590" rx="48" stroke-width="18"/><circle cx="390" cy="650" r="105" stroke-width="20"/><path d="M505 650h190m-55-55 55 55-55 55M315 870q225-150 450 0" stroke-width="22" stroke-dasharray="34 20"/></g>`;
  if (style === "minimal") return `<g id="minimal-symbol-${input.sceneNumber}"><rect x="255" y="430" width="570" height="570" rx="110" fill="${colour}"/><circle cx="540" cy="715" r="155" fill="#fff" opacity=".88"/><path d="M430 725h220M540 615v220" stroke="#18323a" stroke-width="34" stroke-linecap="round"/></g>`;
  if (style === "cinematic") return `<g id="cinematic-frame-${input.sceneNumber}"><path d="M170 420h740v650H170z" fill="#07111f" stroke="${colour}" stroke-width="16"/><path d="M225 920L430 680l145 155 125-120 155 205z" fill="${colour}" opacity=".78"/><circle cx="700" cy="610" r="90" fill="#fff" opacity=".78"/><path d="M220 480h220M650 1010h210" stroke="#fff" stroke-width="8" opacity=".5"/></g>`;
  return `<g id="illustrated-story-${input.sceneNumber}"><circle cx="540" cy="690" r="290" fill="${colour}"/><path d="M315 820q225-310 450 0v190H315z" fill="#0d675c"/><circle cx="540" cy="590" r="125" fill="#ffe0bd"/><path d="M415 565q125-190 250 0" fill="#18323a"/><circle cx="495" cy="600" r="14" fill="#18323a"/><circle cx="585" cy="600" r="14" fill="#18323a"/><path d="M495 665q45 38 90 0" fill="none" stroke="#18323a" stroke-width="16" stroke-linecap="round"/></g>`;
}

export function createMotionSceneLayers(input: SceneInput): MotionSceneLayers {
  const visualStyle = input.visualStyle ?? "illustrated";
  const profile = STYLE_PROFILES[visualStyle];
  const rain = /rain|cloud|water cycle|precipitation/i.test(input.topic);
  const moonPhases = /moon/i.test(input.topic) && /phase/i.test(input.topic);
  const palette = profile.palette[(input.sceneNumber - 1 + input.variant) % profile.palette.length];
  const progress = Math.max(0.08, Math.min(1, input.sceneNumber / 12));
  const foreground = visualStyle === "whiteboard" || visualStyle === "minimal" ? "#18323a" : "#a8f0df";
  const styledInput = { ...input, visualStyle };
  const background = shell(styledInput, `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${palette[0]}"/><stop offset="1" stop-color="${palette[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/>${profile.decoration}<rect x="72" y="1780" width="936" height="9" rx="5" fill="${foreground}" opacity=".16"/><rect x="72" y="1780" width="${Math.round(936 * progress)}" height="9" rx="5" fill="${profile.accent}"/>`);
  const subjectArt = rain ? rainSubject(input.sceneNumber, input.narration) : moonPhases ? moonPhaseSubject(input.sceneNumber, input.narration) : genericSubject(input, visualStyle);
  const subject = shell(styledInput, `${profile.subjectFilter}<g filter="url(#subject-style)">${subjectArt}</g>`);
  const accent = shell(styledInput, `<g id="motion-accent-${visualStyle}" fill="none" stroke-linecap="round"><circle cx="165" cy="345" r="34" fill="${profile.accent}" opacity=".22" stroke="none"/><circle cx="900" cy="1035" r="55" fill="${profile.accent}" opacity=".28" stroke="none"/><path d="M90 520h155" stroke="${profile.accent}" stroke-width="17" opacity=".45"/><path d="M835 1260h150" stroke="${foreground}" stroke-width="15" opacity=".25"/><path d="M850 290l35 35m0-35l-35 35" stroke="${profile.accent}" stroke-width="16"/><circle cx="220" cy="1150" r="16" fill="${profile.accent}" stroke="none"/></g>`);
  return { background, subject, accent };
}

export function createSceneSvg(input: SceneInput) {
  const layers = createMotionSceneLayers(input);
  return layers.background.replace("</svg>", `${layers.subject.replace(/^.*?<svg[^>]*>|<\/svg>$/gs, "")}${layers.accent.replace(/^.*?<svg[^>]*>|<\/svg>$/gs, "")}</svg>`);
}
