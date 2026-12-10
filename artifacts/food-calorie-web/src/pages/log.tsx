import { Link } from "wouter";
import { useMeals, groupByDay, kcal } from "@/lib/meals";
import { MealCard } from "@/components/meal-card";
import { CatSticker } from "@/components/cat-sticker";

export default function Log() {
  const { meals, removeMeal } = useMeals();
  const days = groupByDay(meals);
  return (
    <div className="space-y-8 pt-4">
      <section className="rise flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">Kept on this device</p>
          <h1 className="mt-1 font-serif text-5xl font-light tracking-tight">The journal</h1>
          <p className="mt-2 text-sm text-muted-foreground">{meals.length} {meals.length === 1 ? "plate" : "plates"} across {days.length} {days.length === 1 ? "day" : "days"}.</p>
        </div>
        {days.length > 0 && <CatSticker variant="sleeping" className="h-20 w-20 shrink-0 -mb-1" />}
      </section>
      {days.length === 0 ? (
        <div className="ruled rise rounded-[2rem] border border-dashed border-border px-6 py-14 text-center" data-testid="empty-log">
          <CatSticker variant="sleeping" className="mx-auto h-28 w-28" />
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
          <div className="space-y-3">{d.items.map(m => <MealCard key={m.id} meal={m} onDelete={removeMeal} />)}</div>
        </section>
      ))}
      <div className="flex flex-col items-center gap-2 pt-2">
        {days.length > 0 && <CatSticker variant="eating" className="h-14 w-14 opacity-90" />}
        <p className="text-center text-[11px] text-muted-foreground">All figures are approximate estimates, not medical or nutrition advice.</p>
      </div>
    </div>
  );
}
