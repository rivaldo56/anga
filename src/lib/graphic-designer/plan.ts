import { z } from "zod";
import type { GraphicDesignEvent } from "./provider";

const providerNodeSchema = z.object({
  id: z.string().trim().min(1).max(120),
  tool: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(240).optional(),
  depends: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  est_credits: z.number().nonnegative().max(100_000).default(0),
}).strict();

const providerPlanSchema = z.object({
  title: z.string().trim().min(1).max(240),
  total_credits: z.number().nonnegative().max(100_000),
  nodes: z.array(providerNodeSchema).min(1).max(30),
  notes: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
}).strict().superRefine((plan, context) => {
  const ids = new Set(plan.nodes.map((node) => node.id));
  if (ids.size !== plan.nodes.length || plan.nodes.some((node) => node.depends.some((dependency) => !ids.has(dependency)))) {
    context.addIssue({ code: "custom", message: "Plan dependencies are invalid" });
    return;
  }
  const remaining = new Map(plan.nodes.map((node) => [node.id, new Set(node.depends)]));
  while (remaining.size) {
    const ready = [...remaining].filter(([, dependencies]) => dependencies.size === 0).map(([id]) => id);
    if (!ready.length) {
      context.addIssue({ code: "custom", message: "Plan dependencies contain a cycle" });
      return;
    }
    ready.forEach((id) => remaining.delete(id));
    remaining.forEach((dependencies) => ready.forEach((id) => dependencies.delete(id)));
  }
});

export type GraphicDesignPlan = {
  title: string;
  totalCredits: number;
  nodes: Array<{ id: string; tool: string; label?: string; dependsOn: string[]; estimatedCredits: number }>;
  notes: string[];
};

export function extractDesignPlan(events: GraphicDesignEvent[]): GraphicDesignPlan {
  const event = events.findLast((item) => item.type === "plan_propose");
  const parsed = providerPlanSchema.safeParse(event?.payload);
  if (!parsed.success) throw new Error("The graphic design provider returned an invalid plan");
  return {
    title: parsed.data.title,
    totalCredits: parsed.data.total_credits,
    nodes: parsed.data.nodes.map((node) => ({
      id: node.id,
      tool: node.tool,
      label: node.label,
      dependsOn: node.depends,
      estimatedCredits: node.est_credits,
    })),
    notes: parsed.data.notes,
  };
}
