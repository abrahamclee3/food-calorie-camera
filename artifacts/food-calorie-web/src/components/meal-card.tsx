import { useState } from "react";
import { format } from "date-fns";
import { Check, ChevronDown, Pencil, Trash2 } from "lucide-react";
import type { MealEntry } from "@/lib/meals";
import { kcal } from "@/lib/meals";
import { ConfidenceBadge, FoodList } from "./meal-parts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type MealEditPatch = Partial<
  Pick<MealEntry, "mealName" | "calories" | "portion" | "note" | "createdAt">
>;

function toLocalDateTimeValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

export function MealCard({
  meal,
  onDelete,
  onEdit,
  defaultOpen = false,
}: {
  meal: MealEntry;
  onDelete?: (id: string) => void;
  onEdit?: (id: string, patch: MealEditPatch) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(meal.mealName);
  const [calories, setCalories] = useState(String(meal.calories));
  const [portion, setPortion] = useState(meal.portion);
  const [note, setNote] = useState(meal.note);
  const [when, setWhen] = useState(() => toLocalDateTimeValue(meal.createdAt));

  function startEdit() {
    setName(meal.mealName);
    setCalories(String(meal.calories));
    setPortion(meal.portion);
    setNote(meal.note);
    setWhen(toLocalDateTimeValue(meal.createdAt));
    setEditing(true);
  }

  function nudge(delta: number) {
    const base = Number.isFinite(Number(calories)) ? Number(calories) : meal.calories;
    const next = Math.min(5000, Math.max(0, Math.round(base + delta)));
    setCalories(String(next));
  }

  function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!onEdit) return;
    const parsedCal = calories.trim() !== "" && Number.isFinite(Number(calories))
      ? Math.min(5000, Math.max(0, Math.round(Number(calories))))
      : meal.calories;
    const parsedDate = when ? new Date(when) : null;
    const createdAt = parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toISOString()
      : meal.createdAt;
    onEdit(meal.id, {
      mealName: name.trim() || meal.mealName,
      calories: parsedCal,
      portion: portion.trim() || meal.portion,
      note: note.trim(),
      createdAt,
    });
    setEditing(false);
  }

  return (
    <article data-testid={"card-meal-" + meal.id} className="rounded-2xl border border-card-border bg-card plate-shadow overflow-hidden">
      <button
        data-testid={"button-expand-" + meal.id}
        onClick={() => {
          setOpen(o => {
            if (o) setEditing(false);
            return !o;
          });
        }}
        className="flex w-full items-center gap-4 p-4 text-left"
      >
        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full border-2 border-dashed border-border font-mono text-[10px] text-muted-foreground">
          {format(new Date(meal.createdAt), "h:mm")}<span className="text-[8px] uppercase">{format(new Date(meal.createdAt), "a")}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-serif text-lg leading-tight">{meal.mealName}</p>
          <p className="truncate text-xs text-muted-foreground">{meal.portion}</p>
        </div>
        <div className="text-right">
          <p className="font-serif text-xl tabular-nums" data-testid={"text-calories-" + meal.id}>{kcal(meal.calories)}</p>
          <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">kcal</p>
        </div>
        <ChevronDown className={"h-4 w-4 text-muted-foreground transition-transform duration-300 " + (open ? "rotate-180" : "")} />
      </button>
      <div className={"grid transition-[grid-template-rows] duration-300 ease-out " + (open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="overflow-hidden">
          <div className="space-y-4 border-t border-dashed border-border px-4 pb-4 pt-4">
            {editing ? (
              <form onSubmit={saveEdit} className="space-y-3" data-testid={"form-edit-" + meal.id}>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Meal name</label>
                  <input
                    data-testid="input-edit-meal-name"
                    type="text"
                    maxLength={120}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background/70 px-3 py-2 font-serif text-base outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Calories (kcal)</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      data-testid="input-edit-calories"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={5000}
                      value={calories}
                      onChange={e => setCalories(e.target.value)}
                      className="w-28 rounded-xl border border-border bg-background/70 px-3 py-2 font-mono text-base tabular-nums outline-none focus:border-primary"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[-50, -25, 25, 50].map(delta => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => nudge(delta)}
                          className="rounded-full border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-foreground active:scale-95 transition-transform"
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Date & time</label>
                  <input
                    data-testid="input-edit-time"
                    type="datetime-local"
                    value={when}
                    onChange={e => setWhen(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background/70 px-3 py-2 font-mono text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Portion</label>
                  <input
                    data-testid="input-edit-portion"
                    type="text"
                    maxLength={120}
                    value={portion}
                    onChange={e => setPortion(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background/70 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Note</label>
                  <textarea
                    data-testid="input-edit-note"
                    rows={2}
                    maxLength={400}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="Optional note..."
                    className="w-full resize-none rounded-xl border border-border bg-background/70 px-3 py-2 text-sm outline-none focus:border-primary"
                  />
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    data-testid="button-save-edit"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground py-2.5 text-xs font-semibold text-background active:scale-[0.97] transition-transform"
                  >
                    <Check className="h-3.5 w-3.5" />Save changes
                  </button>
                  <button
                    type="button"
                    data-testid="button-cancel-edit"
                    onClick={() => setEditing(false)}
                    className="rounded-full border border-border px-4 py-2.5 text-xs"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <ConfidenceBadge level={meal.confidence} />
                  <span className="font-mono text-[11px] text-muted-foreground">likely {kcal(meal.calorieRange.low)}-{kcal(meal.calorieRange.high)} kcal</span>
                </div>
                <FoodList foods={meal.foods} total={meal.calories} testPrefix={"food-" + meal.id} />
                {meal.note && <p className="font-serif text-sm italic text-muted-foreground">{meal.note}</p>}
                {(onEdit || onDelete) && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    {onEdit && (
                      <button
                        type="button"
                        data-testid={"button-edit-" + meal.id}
                        onClick={startEdit}
                        className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:underline"
                      >
                        <Pencil className="h-3.5 w-3.5" />Edit entry
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        data-testid={"button-delete-" + meal.id}
                        onClick={() => setConfirm(true)}
                        className="flex items-center gap-1.5 text-xs font-medium text-destructive hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />Remove from journal
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent className="rounded-2xl bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif font-normal">Tear out this page?</AlertDialogTitle>
            <AlertDialogDescription>{meal.mealName} ({kcal(meal.calories)} kcal) will be removed from this device.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-delete" className="rounded-full">Keep it</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-delete" className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => onDelete?.(meal.id)}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
