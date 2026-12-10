import { format } from "date-fns";
import { isValidMeal, mergeMeals, readMeals, type MealEntry } from "./meals";
import { readStored, writeStored, type StoredRecipe } from "./recipes";

interface BackupPayload {
  version: 1;
  exportedAt: string;
  meals: MealEntry[];
  recipe?: StoredRecipe | null;
}

export async function exportJournalBackup(): Promise<{
  mode: "shared" | "downloaded" | "cancelled";
  mealCount: number;
  filename: string;
}> {
  const meals = readMeals();
  const recipe = readStored();
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    meals,
    recipe,
  };
  const json = JSON.stringify(payload, null, 2);
  const filename = `calorie-camera-backup-${format(new Date(), "yyyy-MM-dd")}.json`;
  const blob = new Blob([json], { type: "application/json" });

  // Prefer native Share Sheet on mobile PWAs (iOS Safari lets you tap "Save to Files")
  if (typeof File !== "undefined" && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], filename, { type: "application/json" });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "Calorie Camera Backup" });
        return { mode: "shared", mealCount: meals.length, filename };
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return { mode: "cancelled", mealCount: meals.length, filename };
      }
      // Fall through to standard file download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { mode: "downloaded", mealCount: meals.length, filename };
}

export async function importJournalBackup(file: File): Promise<{
  added: number;
  skipped: number;
  restoredRecipe: boolean;
}> {
  const text = await file.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON. Choose a Calorie Camera backup file.");
  }

  // Support either { version, meals, recipe } or a bare array of MealEntry
  let rawMeals: unknown[] | null = null;
  let rawRecipe: unknown = null;
  if (Array.isArray(parsed)) {
    rawMeals = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.meals)) {
      rawMeals = obj.meals;
    }
    rawRecipe = obj.recipe ?? null;
  }

  if (!rawMeals) {
    throw new Error("No journal entries found in that file.");
  }

  const validMeals = rawMeals.filter(isValidMeal);
  if (rawMeals.length > 0 && validMeals.length === 0) {
    throw new Error("That file doesn't look like a Calorie Camera backup.");
  }

  const { added, skipped } = mergeMeals(validMeals);

  let restoredRecipe = false;
  if (rawRecipe && typeof rawRecipe === "object" && !readStored()) {
    const rec = rawRecipe as Record<string, unknown>;
    if (rec.recipe && rec.draft) {
      writeStored(rawRecipe as StoredRecipe);
      restoredRecipe = true;
    }
  }

  return { added, skipped, restoredRecipe };
}
