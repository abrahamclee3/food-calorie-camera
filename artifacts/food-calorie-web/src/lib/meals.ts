import { useCallback, useEffect, useState } from "react";
import type { MealAnalysis } from "@workspace/api-client-react";
import { format, isToday, isYesterday } from "date-fns";

export type MealEntry = MealAnalysis & { id: string; createdAt: string };
const KEY = "food-calorie-camera:meals:v1";
const EVT = "fcc-meals-changed";

export function isValidMeal(value: unknown): value is MealEntry {
  if (!value || typeof value !== "object") return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    typeof m.createdAt === "string" &&
    !Number.isNaN(new Date(m.createdAt).getTime()) &&
    typeof m.mealName === "string" &&
    typeof m.calories === "number" &&
    m.calorieRange != null &&
    typeof m.calorieRange === "object" &&
    Array.isArray(m.foods)
  );
}

export function readMeals(): MealEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter(isValidMeal) : [];
  } catch { return []; }
}
function write(m: MealEntry[]) {
  localStorage.setItem(KEY, JSON.stringify(m));
  window.dispatchEvent(new Event(EVT));
}

export function mergeMeals(incoming: MealEntry[]): { added: number; skipped: number } {
  const existing = readMeals();
  const seen = new Set(existing.map((m) => m.id));
  const fresh: MealEntry[] = [];
  let skipped = 0;
  for (const item of incoming) {
    if (seen.has(item.id)) {
      skipped += 1;
    } else {
      seen.add(item.id);
      fresh.push(item);
    }
  }
  if (fresh.length > 0) {
    const merged = [...fresh, ...existing].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    write(merged);
  }
  return { added: fresh.length, skipped };
}

export function useMeals() {
  const [meals, setMeals] = useState<MealEntry[]>(() => readMeals());
  useEffect(() => {
    const sync = () => setMeals(readMeals());
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const addMeal = useCallback((a: MealAnalysis) => {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
    const entry: MealEntry = { ...a, id, createdAt: new Date().toISOString() };
    write([entry, ...readMeals()]);
    return entry;
  }, []);
  const removeMeal = useCallback((id: string) => write(readMeals().filter((m) => m.id !== id)), []);
  const updateMeal = useCallback(
    (
      id: string,
      patch: Partial<Pick<MealEntry, "mealName" | "calories" | "portion" | "note" | "createdAt">>,
    ) => {
      const next = readMeals().map((m) => {
        if (m.id !== id) return m;
        const calories =
          typeof patch.calories === "number" && Number.isFinite(patch.calories)
            ? Math.min(5000, Math.max(0, Math.round(patch.calories)))
            : m.calories;
        const createdAt =
          typeof patch.createdAt === "string" && !Number.isNaN(new Date(patch.createdAt).getTime())
            ? new Date(patch.createdAt).toISOString()
            : m.createdAt;
        return {
          ...m,
          mealName:
            typeof patch.mealName === "string" && patch.mealName.trim()
              ? patch.mealName.trim()
              : m.mealName,
          calories,
          portion: typeof patch.portion === "string" ? patch.portion.trim() || m.portion : m.portion,
          note: typeof patch.note === "string" ? patch.note.trim() : m.note,
          createdAt,
        };
      });
      write(next);
    },
    [],
  );
  const sorted = [...meals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { meals: sorted, addMeal, removeMeal, updateMeal };
}

export function dayKey(iso: string) { return format(new Date(iso), "yyyy-MM-dd"); }
export function dayLabel(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "EEEE, MMMM d");
}
export function groupByDay(meals: MealEntry[]) {
  const map = new Map<string, MealEntry[]>();
  for (const m of meals) { const k = dayKey(m.createdAt); map.set(k, [...(map.get(k) ?? []), m]); }
  return [...map.entries()].map(([key, items]) => ({ key, label: dayLabel(items[0].createdAt), items, total: items.reduce((s, m) => s + m.calories, 0) }));
}
export const kcal = (n: number) => Math.round(n).toLocaleString();
