import { useRef } from "react";
import { Link } from "wouter";
import { Download, Upload } from "lucide-react";
import { useMeals, groupByDay, kcal } from "@/lib/meals";
import { exportJournalBackup, importJournalBackup } from "@/lib/backup";
import { MealCard } from "@/components/meal-card";
import { CatSticker } from "@/components/cat-sticker";
import { useToast } from "@/hooks/use-toast";

export default function Log() {
  const { meals, removeMeal, updateMeal } = useMeals();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const days = groupByDay(meals);

  async function onExport() {
    try {
      const res = await exportJournalBackup();
      if (res.mode === "cancelled") return;
      toast({
        title: res.mode === "shared" ? "Backup ready" : "Backup saved",
        description: `${res.mealCount} ${res.mealCount === 1 ? "plate" : "plates"} exported to ${res.filename}`,
      });
    } catch {
      toast({ title: "Couldn't export backup", description: "Please try again.", variant: "destructive" });
    }
  }

  async function onImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { added, skipped, restoredRecipe } = await importJournalBackup(file);
      const parts: string[] = [];
      if (added > 0) parts.push(`Added ${added} ${added === 1 ? "plate" : "plates"}`);
      if (skipped > 0) parts.push(`${skipped} already saved`);
      if (restoredRecipe) parts.push("restored saved recipe");
      toast({
        title: added > 0 || restoredRecipe ? "Journal restored" : "Already up to date",
        description: parts.length ? parts.join(" · ") : "No new entries in that backup.",
      });
    } catch (err) {
      toast({
        title: "Couldn't read backup",
        description: (err as Error).message || "Choose a Calorie Camera backup file.",
        variant: "destructive",
      });
    }
  }

  return (
    <div className="space-y-8 pt-4">
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onImportFile} data-testid="input-import-backup" />
      <section className="rise">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Kept on this device</p>
            <h1 className="mt-1 font-serif text-5xl font-light tracking-tight">The journal</h1>
            <p className="mt-2 text-sm text-muted-foreground">{meals.length} {meals.length === 1 ? "plate" : "plates"} across {days.length} {days.length === 1 ? "day" : "days"}.</p>
          </div>
          {days.length > 0 && <CatSticker variant="nap" className="h-20 w-20 shrink-0 -mb-1" />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="button-export-backup"
            onClick={onExport}
            className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition-transform active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />Export backup
          </button>
          <button
            type="button"
            data-testid="button-import-backup"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-card px-3.5 py-2 text-xs font-medium text-foreground transition-transform active:scale-95"
          >
            <Upload className="h-3.5 w-3.5" />Import backup
          </button>
        </div>
      </section>
      {days.length === 0 ? (
        <div className="ruled rise rounded-[2rem] border border-dashed border-border px-6 py-14 text-center" data-testid="empty-log">
          <CatSticker variant="nap" className="mx-auto h-28 w-28" />
          <p className="mt-4 font-serif text-2xl italic">Nothing written yet.</p>
          <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">Photograph a plate and save it - each day gathers here with its own total.</p>
          <Link href="/" data-testid="link-start" className="mt-6 inline-block rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground">Snap a meal</Link>
        </div>
      ) : days.map((d, i) => (
        <section key={d.key} className="rise" style={{ animationDelay: i * 0.06 + "s" }} data-testid={"section-day-" + d.key}>
          <div className="sticky top-0 z-10 -mx-5 mb-3 flex items-baseline justify-between bg-background/90 px-5 py-2 backdrop-blur">
            <h2 className="font-serif text-xl">{d.label}</h2>
            <p className="font-mono text-xs"><span className="text-base text-primary tabular-nums" data-testid={"text-day-total-" + d.key}>{kcal(d.total)}</span> kcal</p>
          </div>
          <div className="space-y-3">
            {d.items.map(m => (
              <MealCard
                key={m.id}
                meal={m}
                onDelete={removeMeal}
                onEdit={(id, patch) => {
                  updateMeal(id, patch);
                  toast({ title: "Entry updated", description: `${patch.mealName ?? m.mealName} - ${kcal(patch.calories ?? m.calories)} kcal` });
                }}
              />
            ))}
          </div>
        </section>
      ))}
      <p className="text-center text-[11px] text-muted-foreground">All figures are approximate estimates, not medical or nutrition advice.</p>
    </div>
  );
}
