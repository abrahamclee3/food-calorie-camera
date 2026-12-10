import { useCallback, useEffect, useState } from "react";
import type { MealAnalysis } from "@workspace/api-client-react";
import { format, isToday, isYesterday } from "date-fns";

export type MealEntry = MealAnalysis & { id: string; createdAt: string };
const KEY = "food-calorie-camera:meals:v1";
const EVT = "fcc-meals-changed";

function isValidMeal(value: unknown): value is MealEntry {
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

function read(): MealEntry[] {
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

export function useMeals() {
  const [meals, setMeals] = useState<MealEntry[]>(() => read());
  useEffect(() => {
    const sync = () => setMeals(read());
    window.addEventListener(EVT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVT, sync); window.removeEventListener("storage", sync); };
  }, []);
  const addMeal = useCallback((a: MealAnalysis) => {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
    const entry: MealEntry = { ...a, id, createdAt: new Date().toISOString() };
    write([entry, ...read()]);
    return entry;
  }, []);
  const removeMeal = useCallback((id: string) => write(read().filter((m) => m.id !== id)), []);
  const sorted = [...meals].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { meals: sorted, addMeal, removeMeal };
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
