import { useState } from "react";
import { format } from "date-fns";
import { ChevronDown, Trash2 } from "lucide-react";
import type { MealEntry } from "@/lib/meals";
import { kcal } from "@/lib/meals";
import { ConfidenceBadge, FoodList } from "./meal-parts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export function MealCard({ meal, onDelete, defaultOpen = false }: { meal: MealEntry; onDelete?: (id: string) => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [confirm, setConfirm] = useState(false);
  return (
    <article data-testid={"card-meal-" + meal.id} className="rounded-2xl border border-card-border bg-card plate-shadow overflow-hidden">
      <button data-testid={"button-expand-" + meal.id} onClick={() => setOpen(o => !o)} className="flex w-full items-center gap-4 p-4 text-left">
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
            <div className="flex flex-wrap items-center gap-2">
              <ConfidenceBadge level={meal.confidence} />
              <span className="font-mono text-[11px] text-muted-foreground">likely {kcal(meal.calorieRange.low)}-{kcal(meal.calorieRange.high)} kcal</span>
            </div>
            <FoodList foods={meal.foods} total={meal.calories} testPrefix={"food-" + meal.id} />
            {meal.note && <p className="font-serif text-sm italic text-muted-foreground">{meal.note}</p>}
            {onDelete && (
              <button data-testid={"button-delete-" + meal.id} onClick={() => setConfirm(true)} className="flex items-center gap-1.5 text-xs font-medium text-destructive hover:underline">
                <Trash2 className="h-3.5 w-3.5" />Remove from journal
              </button>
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
