import { useEffect, useState } from "react";
import { Check, Clock, Minus, Plus, RotateCcw, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { useGenerateRecipe } from "@workspace/api-client-react";
import { useMeals, kcal } from "@/lib/meals";
import { readDraft, readStored, writeDraft, writeStored } from "@/lib/recipes";
import type { StoredRecipe } from "@/lib/recipes";
import { CatSticker } from "@/components/cat-sticker";
import { useToast } from "@/hooks/use-toast";

const METHODS = ["Stovetop", "Oven", "Air Fryer", "Microwave", "No-Cook", "Grill", "Instant Pot", "Slow Cooker", "Rice Cooker"];
const PRESETS = [10, 20, 30, 45, 60, 90];
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const fmtMin = (m: number) => m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) + " min" : ""}` : `${m} min`;

export default function Cook() {
  const gen = useGenerateRecipe();
  const { addMeal } = useMeals();
  const { toast } = useToast();
  const init = readDraft();
  const [items, setItems] = useState<string[]>(init?.ingredients ?? []);
  const [text, setText] = useState("");
  const [methods, setMethods] = useState<string[]>(init?.methods ?? ["Stovetop"]);
  const [minutes, setMinutes] = useState(clamp(init?.minutes ?? 30, 5, 180));
  const [servings, setServings] = useState(clamp(init?.servings ?? 2, 1, 8));
  const [stored, setStored] = useState<StoredRecipe | null>(() => readStored());
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { writeDraft({ ingredients: items, methods, minutes, servings }); }, [items, methods, minutes, servings]);
  useEffect(() => { writeStored(stored); }, [stored]);

  function addFrom(raw: string) {
    const parts = raw.split(/[,\n]/).map(s => s.trim().slice(0, 80)).filter(Boolean);
    if (!parts.length) return;
    setItems(prev => {
      const seen = new Set(prev.map(p => p.toLowerCase()));
      const next = [...prev];
      for (const p of parts) if (!seen.has(p.toLowerCase()) && next.length < 30) { seen.add(p.toLowerCase()); next.push(p); }
      return next;
    });
    setText(""); setHint(null);
  }
  function toggleMethod(m: string) {
    setMethods(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m]); setHint(null);
  }

  async function generate() {
    const pending = text.trim();
    let ing = items;
    if (pending) { addFrom(pending); ing = [...items, ...pending.split(/[,\n]/).map(s => s.trim()).filter(Boolean)].slice(0, 30); }
    if (!ing.length) return setHint("Write down at least one thing from your fridge or pantry.");
    if (!methods.length) return setHint("Pick at least one way you can cook today.");
    setError(null); setHint(null);
    try {
      const recipe = await gen.mutateAsync({ data: { ingredients: ing, cookingMethods: methods, maxMinutes: minutes, servings } });
      setStored({ recipe, done: [], draft: { ingredients: ing, methods, minutes, servings }, savedAt: new Date().toISOString() });
      setEditing(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      const msg = (e as { message?: string })?.message;
      setError(msg && msg.length < 160 ? msg : "The recipe card didn't come through this time.");
    }
  }

  function toggleStep(n: number) {
    setStored(s => s ? { ...s, done: s.done.includes(n) ? s.done.filter(x => x !== n) : [...s.done, n] } : s);
  }
  function logServing() {
    if (!stored) return;
    const r = stored.recipe;
    const c = Math.round(r.estimatedCaloriesPerServing);
    const mains = r.ingredients.filter(i => !i.pantryStaple);
    const share = mains.length ? Math.round(c / mains.length) : c;
    addMeal({
      mealName: r.title, calories: c,
      calorieRange: { low: Math.round(c * 0.85), high: Math.round(c * 1.15) },
      confidence: "medium", portion: "1 serving (recipe)",
      foods: (mains.length ? mains : [{ item: r.title }]).slice(0, 8).map(i => ({ name: i.item, calories: share })),
      note: r.summary,
    });
    toast({ title: "Written in today's page", description: r.title + " - " + kcal(c) + " kcal" });
  }

  const showForm = !stored || editing;
  const r = stored?.recipe;
  const doneCount = stored ? stored.done.length : 0;

  return (
    <div className="space-y-8 pt-4">
      <section className="rise flex items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">From the fridge</p>
          <h1 className="mt-2 font-serif text-5xl font-light leading-[0.95] tracking-tight">What's for<br /><em className="text-primary">supper?</em></h1>
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">Tell the notebook what you have and how long you've got. It will write you something simple.</p>
        </div>
        <CatSticker variant="chef" className="h-24 w-24 shrink-0 -mr-1" />
      </section>

      {gen.isPending && (
        <section className="rise rounded-[2rem] border border-card-border bg-card p-5 plate-shadow space-y-3" data-testid="status-generating">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-serif text-lg italic"><span className="breathe h-2 w-2 rounded-full bg-primary" />Thumbing through the cookbook...</p>
            <CatSticker variant="chef" className="h-12 w-12 shrink-0" />
          </div>
          <div className="shimmer h-8 w-3/4 rounded-xl" />
          <div className="shimmer h-3 w-full rounded" /><div className="shimmer h-3 w-4/5 rounded" />
          <div className="grid grid-cols-3 gap-2 pt-2"><div className="shimmer h-14 rounded-xl" /><div className="shimmer h-14 rounded-xl" /><div className="shimmer h-14 rounded-xl" /></div>
        </section>
      )}

      {error && !gen.isPending && (
        <section className="rise space-y-4 rounded-[2rem] border border-card-border bg-card p-5 plate-shadow" data-testid="status-error">
          <p className="font-serif text-xl">The page smudged.</p>
          <p className="text-sm text-muted-foreground">{error}</p>
          <div className="flex gap-2">
            <button data-testid="button-retry" onClick={generate} className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground active:scale-95 transition-transform"><RotateCcw className="h-4 w-4" />Try again</button>
            <button data-testid="button-dismiss-error" onClick={() => setError(null)} className="rounded-full border border-border px-5 py-2.5 text-sm">Dismiss</button>
          </div>
        </section>
      )}

      {r && !editing && !gen.isPending && (
        <article className="rise overflow-hidden rounded-[2rem] border border-card-border bg-card plate-shadow" data-testid="panel-recipe">
          <div className="p-5 pb-4">
            <div className="flex flex-wrap gap-1.5">
              {r.methodsUsed.map(m => <span key={m} className="rounded-full bg-secondary px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-secondary-foreground">{m}</span>)}
            </div>
            <h2 className="mt-3 font-serif text-3xl leading-tight" data-testid="text-recipe-title">{r.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground" data-testid="text-recipe-summary">{r.summary}</p>
          </div>
          <div className="grid grid-cols-4 border-y border-card-border bg-muted/50 text-center">
            {[["prep", fmtMin(r.prepMinutes)], ["cook", fmtMin(r.cookMinutes)], ["total", fmtMin(r.totalMinutes)], ["serves", String(r.servings)]].map(([k, v]) => (
              <div key={k} className="border-r border-card-border py-3 last:border-r-0">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">{k}</p>
                <p className="mt-0.5 font-serif text-base tabular-nums" data-testid={`text-recipe-${k}`}>{v}</p>
              </div>
            ))}
          </div>
          <div className="flex items-end gap-3 px-5 pt-5">
            <span className="font-serif text-5xl font-light leading-none tabular-nums" data-testid="text-recipe-calories">{kcal(r.estimatedCaloriesPerServing)}</span>
            <span className="pb-1 font-mono text-xs text-muted-foreground">kcal per serving, approx.</span>
          </div>

          <div className="p-5">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">You'll need</p>
            <ul className="divide-y divide-dashed divide-border">
              {r.ingredients.map((i, idx) => (
                <li key={idx} className="flex items-baseline gap-3 py-2 text-sm" data-testid={`row-ingredient-${idx}`}>
                  <span className={"h-1.5 w-1.5 shrink-0 translate-y-[-2px] rounded-full " + (i.pantryStaple ? "border border-muted-foreground" : "bg-primary")} />
                  <span className={i.pantryStaple ? "text-muted-foreground" : "font-medium"}>{i.item}</span>
                  <span className="ml-auto text-right font-mono text-xs text-muted-foreground">{i.amount}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex gap-4 font-mono text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-primary" />from your fridge</span>
              <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full border border-muted-foreground" />pantry staple</span>
            </p>
          </div>

          <div className="px-5 pb-5">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Method</p>
              <p className="font-mono text-[10px] text-muted-foreground" data-testid="text-steps-progress">{doneCount} of {r.steps.length} done</p>
            </div>
            <ol className="space-y-2">
              {r.steps.map((s, idx) => {
                const n = s.stepNumber || idx + 1;
                const done = stored!.done.includes(n);
                return (
                  <li key={idx}>
                    <button data-testid={`button-step-${n}`} onClick={() => toggleStep(n)}
                      className={"flex w-full gap-3 rounded-2xl border p-3.5 text-left transition-all duration-300 " + (done ? "border-transparent bg-muted/60 opacity-60" : "border-card-border bg-background/60")}>
                      <span className={"flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-serif text-sm transition-colors " + (done ? "bg-accent text-accent-foreground" : "border border-foreground/30")}>
                        {done ? <Check className="h-4 w-4" /> : n}
                      </span>
                      <span className="flex-1">
                        <span className={"block text-[15px] leading-relaxed " + (done ? "line-through decoration-muted-foreground/50" : "")}>{s.instruction}</span>
                        {typeof s.durationMinutes === "number" && s.durationMinutes > 0 && (
                          <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground"><Clock className="h-3 w-3" />{fmtMin(s.durationMinutes)}</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          {r.tip && (
            <div className="mx-5 mb-5 flex items-center gap-3 rounded-2xl bg-secondary/60 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-secondary-foreground">Kitchen tip</p>
                <p className="mt-1 font-serif text-sm italic leading-relaxed" data-testid="text-recipe-tip">{r.tip}</p>
              </div>
              <CatSticker variant="peeking" className="h-14 w-14 shrink-0" />
            </div>
          )}

          <div className="space-y-2 border-t border-card-border p-5">
            <button data-testid="button-log-serving" onClick={logServing} className="flex w-full items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-sm font-semibold text-background active:scale-[0.97] transition-transform"><Check className="h-4 w-4" />Log one serving to today</button>
            <div className="flex gap-2">
              <button data-testid="button-regenerate" onClick={generate} className="flex flex-1 items-center justify-center gap-2 rounded-full border border-border py-3 text-sm active:scale-[0.97] transition-transform"><RotateCcw className="h-4 w-4" />Another idea</button>
              <button data-testid="button-tweak" onClick={() => { setEditing(true); setItems(stored!.draft.ingredients); setMethods(stored!.draft.methods); setMinutes(stored!.draft.minutes); setServings(stored!.draft.servings); }} className="flex flex-1 items-center justify-center gap-2 rounded-full border border-border py-3 text-sm active:scale-[0.97] transition-transform"><SlidersHorizontal className="h-4 w-4" />Tweak</button>
            </div>
            <button data-testid="button-clear-recipe" onClick={() => { setStored(null); setEditing(false); }} className="w-full pt-1 text-xs text-muted-foreground underline-offset-4 hover:underline">Close this recipe and start fresh</button>
            <p className="text-[11px] text-muted-foreground">Calories are an approximate estimate, not medical or nutrition advice.</p>
          </div>
        </article>
      )}

      {showForm && !gen.isPending && (
        <section className="rise space-y-7" style={{ animationDelay: ".08s" }}>
          <div>
            <label htmlFor="ing" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">01 / On hand</label>
            <div className="ruled rounded-2xl border border-card-border bg-card p-3 plate-shadow">
              <div className="flex flex-wrap gap-1.5">
                {items.map(it => (
                  <span key={it} className="rise flex items-center gap-1 rounded-full bg-background py-1 pl-3 pr-1 text-sm" data-testid={`chip-ingredient-${it}`}>
                    {it}
                    <button aria-label={"Remove " + it} data-testid={`button-remove-${it}`} onClick={() => setItems(p => p.filter(x => x !== it))} className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input id="ing" data-testid="input-ingredient" value={text} onChange={e => setText(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" || (e.key === "," && !text.includes(","))) { e.preventDefault(); addFrom(text); } if (e.key === "Backspace" && !text && items.length) setItems(p => p.slice(0, -1)); }}
                  placeholder={items.length ? "Add more..." : "eggs, spinach, half an onion"}
                  className="min-w-0 flex-1 bg-transparent px-2 py-2 font-serif text-lg italic outline-none placeholder:text-muted-foreground/60" />
                <button data-testid="button-add-ingredient" onClick={() => addFrom(text)} disabled={!text.trim()} aria-label="Add ingredient" className="rounded-full bg-primary p-2.5 text-primary-foreground transition-opacity disabled:opacity-30"><Plus className="h-4 w-4" /></button>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Separate with commas or press Enter. Salt, oil and the usual staples are assumed.</p>
          </div>

          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">02 / How you can cook</p>
            <div className="flex flex-wrap gap-2">
              {METHODS.map(m => {
                const on = methods.includes(m);
                return <button key={m} data-testid={`button-method-${m.toLowerCase().replace(/\s+/g, "-")}`} onClick={() => toggleMethod(m)} aria-pressed={on}
                  className={"rounded-full border px-4 py-2 text-sm transition-all duration-200 active:scale-95 " + (on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground")}>{m}</button>;
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">03 / Time you have</p>
              <span className="font-serif text-2xl tabular-nums" data-testid="text-minutes">{fmtMin(minutes)}</span>
            </div>
            <input type="range" min={5} max={180} step={5} value={minutes} onChange={e => setMinutes(Number(e.target.value))} data-testid="input-minutes" className="w-full accent-[hsl(var(--primary))]" />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESETS.map(p => <button key={p} data-testid={`button-preset-${p}`} onClick={() => setMinutes(p)}
                className={"rounded-full px-3 py-1 font-mono text-xs transition-colors " + (minutes === p ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{p}m</button>)}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-card-border bg-card px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">04 / Servings</p>
            <div className="flex items-center gap-3">
              <button data-testid="button-servings-minus" onClick={() => setServings(s => clamp(s - 1, 1, 8))} disabled={servings <= 1} aria-label="Fewer servings" className="rounded-full border border-border p-2 disabled:opacity-30"><Minus className="h-3.5 w-3.5" /></button>
              <span className="w-6 text-center font-serif text-2xl tabular-nums" data-testid="text-servings">{servings}</span>
              <button data-testid="button-servings-plus" onClick={() => setServings(s => clamp(s + 1, 1, 8))} disabled={servings >= 8} aria-label="More servings" className="rounded-full border border-border p-2 disabled:opacity-30"><Plus className="h-3.5 w-3.5" /></button>
            </div>
          </div>

          {hint && <p className="border-l-2 border-primary pl-3 font-serif text-sm italic" data-testid="text-validation">{hint}</p>}

          <div className="flex gap-2">
            <button data-testid="button-generate" onClick={generate} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary py-4 text-sm font-semibold text-primary-foreground plate-shadow active:scale-[0.97] transition-transform"><Sparkles className="h-4 w-4" />Write me a recipe</button>
            {editing && <button data-testid="button-cancel-tweak" onClick={() => setEditing(false)} className="rounded-full border border-border px-5 text-sm">Back</button>}
          </div>

          {!stored && items.length === 0 && (
            <div className="ruled rounded-2xl border border-dashed border-border px-6 py-8 text-center" data-testid="empty-cook">
              <CatSticker variant="eating" className="mx-auto h-20 w-20" />
              <p className="mt-2 font-serif text-lg italic">Half a lemon counts.</p>
              <p className="mt-1 text-sm text-muted-foreground">Even three odd things can become dinner.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
