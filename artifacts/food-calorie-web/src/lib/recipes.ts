import type { GeneratedRecipe } from "@workspace/api-client-react";

const KEY = "food-calorie-camera:recipe:v1";

export type RecipeDraft = { ingredients: string[]; methods: string[]; minutes: number; servings: number };
export type StoredRecipe = { recipe: GeneratedRecipe; done: number[]; draft: RecipeDraft; savedAt: string };

function isRecipe(v: unknown): v is GeneratedRecipe {
  if (!v || typeof v !== "object") return false;
  const r = v as Record<string, unknown>;
  return typeof r.title === "string" && typeof r.summary === "string" &&
    typeof r.totalMinutes === "number" && typeof r.servings === "number" &&
    typeof r.estimatedCaloriesPerServing === "number" &&
    Array.isArray(r.ingredients) && Array.isArray(r.steps) && Array.isArray(r.methodsUsed) &&
    (r.ingredients as unknown[]).every(i => !!i && typeof (i as { item?: unknown }).item === "string") &&
    (r.steps as unknown[]).every(s => !!s && typeof (s as { instruction?: unknown }).instruction === "string");
}
function isDraft(v: unknown): v is RecipeDraft {
  if (!v || typeof v !== "object") return false;
  const d = v as Record<string, unknown>;
  return Array.isArray(d.ingredients) && d.ingredients.every(x => typeof x === "string") &&
    Array.isArray(d.methods) && d.methods.every(x => typeof x === "string") &&
    typeof d.minutes === "number" && typeof d.servings === "number";
}

export function readStored(): StoredRecipe | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || !isRecipe(v.recipe) || !isDraft(v.draft)) return null;
    const done = Array.isArray(v.done) ? v.done.filter((n): n is number => typeof n === "number") : [];
    return { recipe: v.recipe, draft: v.draft, done, savedAt: typeof v.savedAt === "string" ? v.savedAt : new Date().toISOString() };
  } catch { return null; }
}
export function writeStored(s: StoredRecipe | null) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage full or blocked */ }
}
export function readDraft(): RecipeDraft | null {
  try { const raw = localStorage.getItem(KEY + ":draft"); const v = raw ? JSON.parse(raw) : null; return isDraft(v) ? v : null; } catch { return null; }
}
export function writeDraft(d: RecipeDraft) {
  try { localStorage.setItem(KEY + ":draft", JSON.stringify(d)); } catch { /* ignore */ }
}
