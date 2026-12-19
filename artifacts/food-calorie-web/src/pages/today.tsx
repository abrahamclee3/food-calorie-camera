import { useRef, useState } from "react";
import { format } from "date-fns";
import { Link } from "wouter";
import { Camera, Check, ImagePlus, PenLine, RotateCcw, Sparkles, X, ArrowRight } from "lucide-react";
import { useAnalyzeNutrition, useAnalyzeNutritionText } from "@workspace/api-client-react";
import type { MealAnalysis } from "@workspace/api-client-react";
import { useMeals, groupByDay, kcal } from "@/lib/meals";
import { prepareImage } from "@/lib/image";
import type { ImgMime } from "@/lib/image";
import { ConfidenceBadge, FoodList } from "@/components/meal-parts";
import { MealCard } from "@/components/meal-card";
import { CatSticker } from "@/components/cat-sticker";
import { useToast } from "@/hooks/use-toast";

type Prepared = { imageBase64: string; mimeType: ImgMime; previewUrl: string };

export default function Today() {
  const { meals, addMeal, removeMeal, updateMeal } = useMeals();
  const { toast } = useToast();
  const analyze = useAnalyzeNutrition();
  const analyzeText = useAnalyzeNutritionText();
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<Prepared | null>(null);
  const [writing, setWriting] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [manualKcal, setManualKcal] = useState("");
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [result, setResult] = useState<MealAnalysis | null>(null);
  const [adjustedKcal, setAdjustedKcal] = useState("");
  const [error, setError] = useState<string | null>(null);

  const todayGroup = groupByDay(meals).find(g => g.label === "Today");
  const todays = todayGroup?.items ?? [];
  const total = todayGroup?.total ?? 0;
  const isPending = analyze.isPending || analyzeText.isPending;

  async function run(p: Prepared) {
    setError(null); setResult(null); setAdjustedKcal(""); setSubmittedText(null);
    try {
      const r = await analyze.mutateAsync({ data: { imageBase64: p.imageBase64, mimeType: p.mimeType } });
      setResult(r);
      setAdjustedKcal(String(r.calories));
    } catch (e) {
      const msg = (e as { message?: string })?.message;
      setError(msg && msg.length < 160 ? msg : "We couldn't read that plate just now.");
    }
  }
  async function runText(description: string) {
    setError(null); setResult(null); setAdjustedKcal(""); setImg(null); setSubmittedText(description); setWriting(false);
    try {
      const r = await analyzeText.mutateAsync({ data: { description } });
      setResult(r);
      setAdjustedKcal(String(r.calories));
    } catch (e) {
      const msg = (e as { message?: string })?.message;
      setError(msg && msg.length < 160 ? msg : "We couldn't estimate that meal just now.");
    }
  }
  function submitManual() {
    const desc = noteText.trim();
    if (!desc) return;
    const rawCal = manualKcal.trim();
    if (rawCal) {
      const parsed = Math.round(Number(rawCal));
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 5000) {
        setError("Enter a calorie number between 0 and 5,000, or leave it blank to estimate.");
        return;
      }
      const entry: MealAnalysis = {
        mealName: desc.length > 64 ? desc.slice(0, 61) + "..." : desc,
        calories: parsed,
        calorieRange: { low: parsed, high: parsed },
        confidence: "high",
        portion: "Written entry",
        foods: [{ name: desc, calories: parsed }],
        note: "Logged manually.",
      };
      addMeal(entry);
      toast({ title: "Written in today's page", description: entry.mealName + " - " + kcal(entry.calories) + " kcal" });
      reset();
      return;
    }
    runText(desc);
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setWriting(false);
    try { const p = await prepareImage(f); setImg(p); run(p); }
    catch (err) { setImg(null); setError((err as Error).message || "Couldn't open that photo."); }
  }
  function reset() {
    setImg(null); setWriting(false); setNoteText(""); setManualKcal("");
    setSubmittedText(null); setResult(null); setAdjustedKcal(""); setError(null);
    analyze.reset(); analyzeText.reset();
  }
  function clampKcal(n: number) {
    return Math.min(5000, Math.max(0, Math.round(n)));
  }
  const effectiveKcal = result
    ? adjustedKcal.trim() !== "" && Number.isFinite(Number(adjustedKcal))
      ? clampKcal(Number(adjustedKcal))
      : result.calories
    : 0;
  const isCalorieAdjusted = Boolean(result && effectiveKcal !== result.calories);

  function nudgeCalories(delta: number) {
    if (!result) return;
    setAdjustedKcal(String(clampKcal(effectiveKcal + delta)));
  }
  function save() {
    if (!result) return;
    const entry: MealAnalysis = isCalorieAdjusted
      ? {
          ...result,
          calories: effectiveKcal,
          note: result.note
            ? `${result.note} (Adjusted from ${kcal(result.calories)} kcal estimate.)`
            : `Adjusted from ${kcal(result.calories)} kcal estimate.`,
        }
      : result;
    addMeal(entry);
    toast({ title: "Written in today's page", description: entry.mealName + " - " + kcal(entry.calories) + " kcal" });
    reset();
  }

  const parsedManualKcal = manualKcal.trim() ? Number(manualKcal.trim()) : NaN;
  const hasDirectKcal = manualKcal.trim() !== "" && Number.isFinite(parsedManualKcal) && parsedManualKcal >= 0;
  const showReview = Boolean(img || submittedText || result || error);

  return (
    <div className="space-y-8 pt-4">
      <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} data-testid="input-camera" />
      <input ref={libRef} type="file" accept="image/*" className="hidden" onChange={onFile} data-testid="input-library" />

      <section className="rise">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">{format(new Date(), "EEEE, MMMM d")}</p>
        <div className="mt-2 flex items-end gap-3">
          <span className="font-serif text-[5.5rem] leading-[0.85] font-light tracking-tighter tabular-nums" data-testid="text-today-total">{kcal(total)}</span>
          <span className="pb-2 text-sm text-muted-foreground">kcal so far<br /><span className="text-foreground">{todays.length} {todays.length === 1 ? "plate" : "plates"} noted</span></span>
          <CatSticker variant="eating" className="ml-auto h-20 w-20 shrink-0 -mb-1" />
        </div>
        <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
          {todays.slice().reverse().map((m, i) => (
            <div key={m.id} style={{ flexGrow: Math.max(m.calories, 1) }} className={i % 2 ? "bg-accent" : "bg-primary"} />
          ))}
        </div>
      </section>

      {!showReview && !writing && (
        <section className="rise grid grid-cols-5 gap-3" style={{ animationDelay: ".08s" }}>
          <button data-testid="button-take-photo" onClick={() => camRef.current?.click()}
            className="group col-span-3 flex aspect-square flex-col justify-between rounded-[2rem] bg-primary p-5 text-left text-primary-foreground plate-shadow transition-transform duration-200 active:scale-[0.97]">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-primary-foreground/40 transition-transform duration-500 group-hover:rotate-12"><Camera className="h-6 w-6" /></span>
            <span><span className="block font-serif text-2xl leading-tight">Take a photo</span><span className="text-xs opacity-80">of the whole plate, from above</span></span>
          </button>
          <button data-testid="button-choose-library" onClick={() => libRef.current?.click()}
            className="col-span-2 flex flex-col justify-between rounded-[2rem] border border-card-border bg-secondary p-5 text-left text-secondary-foreground transition-transform duration-200 active:scale-[0.97]">
            <ImagePlus className="h-6 w-6" />
            <span className="font-serif text-xl leading-tight">Choose from library</span>
          </button>
          <button data-testid="button-write-meal" onClick={() => { setError(null); setWriting(true); }}
            className="col-span-5 flex items-center justify-between gap-3 rounded-2xl border border-card-border bg-card px-5 py-4 text-left plate-shadow transition-transform duration-200 active:scale-[0.98]">
            <span className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground"><PenLine className="h-4 w-4" /></span>
              <span>
                <span className="block font-serif text-lg leading-tight">Write down a meal</span>
                <span className="text-xs text-muted-foreground">type what you ate to estimate or log calories</span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
          <p className="col-span-5 text-xs leading-relaxed text-muted-foreground">
            Estimates are approximate, not medical or nutrition advice. Photos are analyzed, then let go - only the numbers are kept, on this device.
          </p>
        </section>
      )}

      {writing && !showReview && (
        <section className="rise rounded-[2rem] border border-card-border bg-card p-5 plate-shadow space-y-4" data-testid="panel-write-meal">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Manual entry</p>
              <h2 className="mt-0.5 font-serif text-2xl leading-tight">Write down what you ate</h2>
            </div>
            <button data-testid="button-close-write" onClick={reset} aria-label="Close" className="rounded-full bg-muted p-2"><X className="h-4 w-4" /></button>
          </div>
          <div className="ruled rounded-2xl border border-card-border bg-background/60 p-3">
            <textarea
              data-testid="input-manual-meal"
              rows={3}
              maxLength={500}
              value={noteText}
              onChange={e => setNoteText(e.target.value)}
              placeholder="2 scrambled eggs, buttered sourdough toast, and an iced oat latte"
              autoFocus
              className="w-full resize-none bg-transparent font-serif text-lg italic leading-relaxed outline-none placeholder:text-muted-foreground/60"
            />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-card-border bg-background/40 px-4 py-2.5">
            <label htmlFor="manual-kcal" className="text-xs text-muted-foreground">Know the exact calories? <span className="font-mono text-[10px] uppercase">(optional)</span></label>
            <div className="flex items-center gap-1.5">
              <input
                id="manual-kcal"
                data-testid="input-manual-calories"
                type="number"
                inputMode="numeric"
                min={0}
                max={5000}
                value={manualKcal}
                onChange={e => setManualKcal(e.target.value)}
                placeholder="Auto"
                className="w-20 rounded-xl border border-border bg-card px-2.5 py-1.5 text-right font-mono text-sm tabular-nums outline-none focus:border-primary"
              />
              <span className="font-mono text-[11px] text-muted-foreground">kcal</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              data-testid="button-submit-manual"
              onClick={submitManual}
              disabled={!noteText.trim()}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-primary py-3.5 text-sm font-semibold text-primary-foreground plate-shadow transition-all active:scale-[0.97] disabled:opacity-40"
            >
              {hasDirectKcal ? <><Check className="h-4 w-4" />Save to today</> : <><Sparkles className="h-4 w-4" />Estimate calories</>}
            </button>
            <button data-testid="button-cancel-write" onClick={reset} className="rounded-full border border-border px-5 text-sm">Cancel</button>
          </div>
        </section>
      )}

      {showReview && (
        <section className="rise overflow-hidden rounded-[2rem] border border-card-border bg-card plate-shadow" data-testid="panel-review">
          {img && (
            <div className="relative aspect-[4/3] bg-muted">
              <img src={img.previewUrl} alt="Your meal" className="h-full w-full object-cover" data-testid="img-preview" />
              {isPending && (
                <div className="absolute inset-0 overflow-hidden bg-foreground/20">
                  <div className="scanline h-[10%] w-full bg-gradient-to-b from-transparent via-[hsl(44_70%_96%/0.55)] to-transparent" />
                </div>
              )}
              <button data-testid="button-discard" onClick={reset} aria-label="Discard" className="absolute right-3 top-3 rounded-full bg-card/90 p-2 backdrop-blur"><X className="h-4 w-4" /></button>
            </div>
          )}
          {!img && submittedText && (
            <div className="flex items-start justify-between gap-3 border-b border-dashed border-border bg-muted/40 px-5 py-4">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Your note</p>
                <p className="mt-1 font-serif text-base italic leading-snug" data-testid="text-submitted-note">"{submittedText}"</p>
              </div>
              <button data-testid="button-discard" onClick={reset} aria-label="Discard" className="shrink-0 rounded-full bg-card/90 p-2"><X className="h-4 w-4" /></button>
            </div>
          )}
          <div className="p-5">
            {isPending && (
              <div className="space-y-3" data-testid="status-analyzing">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 font-serif text-lg italic"><span className="breathe h-2 w-2 rounded-full bg-primary" />{submittedText ? "Estimating from your note..." : "Looking closely at your plate..."}</p>
                  <CatSticker variant="peeking" className="h-12 w-12 shrink-0" />
                </div>
                <div className="shimmer h-14 w-40 rounded-xl" />
                <div className="shimmer h-3 w-full rounded" /><div className="shimmer h-3 w-4/5 rounded" /><div className="shimmer h-3 w-3/5 rounded" />
              </div>
            )}
            {error && !isPending && (
              <div className="space-y-4" data-testid="status-error">
                <p className="font-serif text-xl">The page smudged.</p>
                <p className="text-sm text-muted-foreground">{error}</p>
                <div className="flex gap-2">
                  {img && <button data-testid="button-retry" onClick={() => run(img)} className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground active:scale-95 transition-transform"><RotateCcw className="h-4 w-4" />Try again</button>}
                  {!img && submittedText && <button data-testid="button-retry" onClick={() => runText(submittedText)} className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground active:scale-95 transition-transform"><RotateCcw className="h-4 w-4" />Try again</button>}
                  <button data-testid="button-new-photo" onClick={() => { if (submittedText) { setError(null); setSubmittedText(null); setWriting(true); } else { reset(); } }} className="rounded-full border border-border px-5 py-2.5 text-sm">{submittedText ? "Edit note" : "Pick another photo"}</button>
                </div>
              </div>
            )}
            {result && !isPending && (
              <div className="space-y-5 rise" data-testid="panel-result">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-2xl leading-tight" data-testid="text-meal-name">{result.mealName}</h2>
                    <ConfidenceBadge level={result.confidence} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground" data-testid="text-portion">{result.portion}</p>
                </div>
                <div className="space-y-3 rounded-2xl bg-muted/60 p-4">
                  <div className="flex items-end gap-3">
                    <div className="flex items-baseline gap-1.5">
                      <label htmlFor="adjust-kcal" className="sr-only">Exact calories</label>
                      <input
                        id="adjust-kcal"
                        data-testid="input-adjust-calories"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={5000}
                        value={adjustedKcal}
                        onChange={e => setAdjustedKcal(e.target.value)}
                        onBlur={() => setAdjustedKcal(String(effectiveKcal))}
                        aria-label="Adjust exact calories"
                        className="w-32 border-b-2 border-dashed border-foreground/30 bg-transparent font-serif text-5xl font-light leading-none tabular-nums outline-none transition-colors focus:border-primary"
                      />
                      <span className="font-mono text-xs text-muted-foreground">kcal</span>
                    </div>
                    <div className="ml-auto text-right font-mono text-[11px] text-muted-foreground" data-testid="text-range">
                      {isCalorieAdjusted ? (
                        <>adjusted from<br /><span className="text-sm text-foreground">{kcal(result.calories)} kcal</span></>
                      ) : (
                        <>likely between<br /><span className="text-sm text-foreground">{kcal(result.calorieRange.low)} - {kcal(result.calorieRange.high)}</span></>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[-50, -25, 25, 50].map(delta => (
                      <button
                        key={delta}
                        type="button"
                        data-testid={`button-nudge-${delta > 0 ? "plus" : "minus"}-${Math.abs(delta)}`}
                        onClick={() => nudgeCalories(delta)}
                        className="rounded-full border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-foreground transition-transform active:scale-95"
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </button>
                    ))}
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                      {isCalorieAdjusted ? (
                        <button
                          type="button"
                          data-testid="button-reset-calories"
                          onClick={() => setAdjustedKcal(String(result.calories))}
                          className="text-primary underline underline-offset-2"
                        >
                          Reset estimate
                        </button>
                      ) : (
                        "tap number to edit"
                      )}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">{submittedText ? "In this meal" : "On the plate"}</p>
                  <FoodList foods={result.foods} total={effectiveKcal} />
                </div>
                {result.note && <p className="border-l-2 border-accent pl-3 font-serif text-sm italic text-muted-foreground" data-testid="text-note">{result.note}</p>}
                <div className="flex gap-2">
                  <button data-testid="button-save-meal" onClick={save} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-foreground py-3.5 text-sm font-semibold text-background active:scale-[0.97] transition-transform"><Check className="h-4 w-4" />Save to today</button>
                  <button data-testid="button-retake" onClick={() => { if (submittedText) { setResult(null); setSubmittedText(null); setWriting(true); } else { reset(); } }} className="rounded-full border border-border px-5 text-sm">{submittedText ? "Edit" : "Retake"}</button>
                </div>
                <p className="text-[11px] text-muted-foreground">An approximate estimate, not medical or nutrition advice.{img ? " Your photo is not saved." : ""}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="rise" style={{ animationDelay: ".16s" }}>
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-serif text-xl">Today's page</h3>
          <Link href="/log" data-testid="link-full-log" className="flex items-center gap-1 text-xs font-medium text-primary">Whole journal<ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>
        {todays.length === 0 ? (
          <div className="ruled rounded-2xl border border-dashed border-border px-6 py-8 text-center" data-testid="empty-today">
            <CatSticker variant="nap" className="mx-auto mb-2 h-24 w-24" />
            <p className="font-serif text-lg italic">A blank page, still warm.</p>
            <p className="mt-1 text-sm text-muted-foreground">Your first plate of the day will be written here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {todays.slice(0, 5).map(m => (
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
        )}
      </section>
    </div>
  );
}
