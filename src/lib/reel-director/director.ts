export type MotionPreset = "hook_pop" | "heat_pulse" | "rise" | "condense" | "gather" | "collide" | "fall" | "cycle";

export function motionPresetForNarration(narration: string): MotionPreset {
  const text = narration.toLowerCase();
  if (/\b(freeze|stop|wait|look|imagine)\b|\?/.test(text)) return "hook_pop";
  if (/\b(cold|condens\w*|particles?|microscopic)\b/.test(text)) return "condense";
  if (/\b(collid\w*|stick|grow|wobble|heavier)\b/.test(text)) return "collide";
  if (/\b(vapou?r|escape|upward|rise|rising)\b/.test(text)) return "rise";
  if (/\b(sun|heat|warm)\b|launch button/.test(text)) return "heat_pulse";
  if (/\b(crowd|cloud|swarm|floating)\b/.test(text)) return "gather";
  if (/world traveller|\b(reset|repeat|cycle)\b/.test(text)) return "cycle";
  if (/balance breaks|too heavy|\b(gravity|plunge|fall|rain|splash)\b/.test(text)) return "fall";
  return "cycle";
}

const DIRECTIONS: Record<MotionPreset, { action: string; camera: string; transition: string }> = {
  hook_pop: { action: "A single expressive drop snaps into frame, overshoots, then locks eye contact.", camera: "Fast push-in, then an immediate hold on the hero drop.", transition: "Impact cut on the hook word." },
  heat_pulse: { action: "Sun rays pulse across water while heat ripples radiate from the surface.", camera: "Low glide across the water, ending on the rising energy.", transition: "Warm light wipe motivates the next shot." },
  rise: { action: "Individual water particles lift in accelerating streams; arrows and vapour trails move upward.", camera: "Camera tilts upward with the particles and adds shallow parallax.", transition: "Vertical match move into the sky." },
  condense: { action: "Vapour tightens around visible particles and pops into many tiny droplets.", camera: "Macro push-in as particles gather, followed by a quick rack-focus reveal.", transition: "Particle snap transition." },
  gather: { action: "Hundreds of droplets converge from opposite sides into a growing cloud mass.", camera: "Slow orbit around the cloud to show depth and accumulation.", transition: "Shape match through the cloud silhouette." },
  collide: { action: "Droplets rush together, collide with elastic impact, merge, and visibly gain weight.", camera: "Rhythmic punch-ins timed to each collision.", transition: "Impact flash on the largest collision." },
  fall: { action: "The heavy drop breaks free, accelerates downward, and pulls a rain trail behind it.", camera: "Whip-pan downward, then track the hero drop toward the ground.", transition: "Speed-ramp into the splash." },
  cycle: { action: "Water flows through ground and rivers while a clear loop path reconnects ocean, sky, and land.", camera: "Smooth pull-back reveals the complete circular journey.", transition: "Looping path resolves into a clean end-card hold." },
};

type DirectionContext = { topic?: string; visualStyle?: "cinematic" | "whiteboard" | "minimal" | "illustrated" };

function isWaterTopic(value: string) {
  return /\b(rain|water|cloud|vapou?r|precipitation|evaporation|condensation)\b/i.test(value);
}

function genericDirection(narration: string, topic: string, preset: MotionPreset) {
  const subject = narration.replace(/\s+/g, " ").trim().slice(0, 280);
  const actions: Record<MotionPreset, string> = {
    hook_pop: `Reveal the central idea from ${topic} with one immediate, high-contrast visual transformation.`,
    heat_pulse: `Use motivated light and expanding emphasis to explain this beat from ${topic}.`,
    rise: `Move the key subject upward through clearly labelled spatial stages that express the narration.`,
    condense: `Bring separate visual elements together into the specific relationship described by the narration.`,
    gather: `Assemble multiple relevant elements into one clear system without decorative filler.`,
    collide: `Show the narrated interaction as a cause-and-effect visual change with a readable point of impact.`,
    fall: `Track the key subject downward while showing the consequence named in the narration.`,
    cycle: `Transform one topic-specific diagram into the next state and end on the exact narrated idea.`,
  };
  return `${actions[preset]} Narrated beat: ${subject}`;
}

export function directShot(narration: string, sceneNumber: number, sceneCount: number, context: DirectionContext = {}) {
  const motionPreset = motionPresetForNarration(narration);
  const direction = DIRECTIONS[motionPreset];
  const waterSpecific = isWaterTopic(`${context.topic ?? ""} ${narration}`);
  const action = waterSpecific ? direction.action : genericDirection(narration, context.topic ?? "the requested topic", motionPreset);
  const continuity = waterSpecific
    ? "Continuity: retain the same hero-drop design, teal/sky-blue palette, light direction, and screen direction established in shot 1."
    : `Continuity: retain the approved ${context.visualStyle ?? "illustrated"} visual system, subject identity, palette, typography, light direction, and screen direction established in shot 1.`;
  const negative = "Avoid static-photo movement, generic floating, repeated camera motion, unreadable text, warped shapes, sudden palette changes, and motion unrelated to the narration.";
  return {
    motionPreset,
    beat: sceneNumber === 1 ? "hook" : sceneNumber === sceneCount ? "payoff" : motionPreset,
    visualDescription: action,
    cameraMovement: direction.camera,
    transition: direction.transition,
    imagePrompt: `Layered editorial motion-graphics keyframe about ${context.topic ?? "the requested topic"}. ${action} ${continuity} Caption-safe lower third, strong silhouette, clear depth separation. ${negative}`,
    videoPrompt: `Animate the narrated idea literally: ${action} Camera: ${direction.camera} ${continuity} Transition: ${direction.transition} No static hold; every movement must explain the spoken beat. ${negative}`,
  };
}
