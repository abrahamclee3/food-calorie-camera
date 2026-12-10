import type { MealAnalysis } from "@workspace/api-client-react";
import { kcal } from "@/lib/meals";

const CONF = {
  high: { label: "Clear view", cls: "bg-secondary text-secondary-foreground", dots: 3 },
  medium: { label: "Fair guess", cls: "bg-[hsl(40_70%_84%)] text-[hsl(30_50%_28%)]", dots: 2 },
  low: { label: "Rough guess", cls: "bg-[hsl(9_70%_90%)] text-[hsl(9_60%_34%)]", dots: 1 },
} as const;

export function ConfidenceBadge({ level }: { level: MealAnalysis["confidence"] }) {
  const c = CONF[level] ?? CONF.medium;
  return (
    <span data-testid="badge-confidence" className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider " + c.cls}>
      <span className="flex gap-0.5">{[0,1,2].map(i => <span key={i} className={"h-1.5 w-1.5 rounded-full bg-current " + (i < c.dots ? "" : "opacity-25")} />)}</span>
      {c.label}
    </span>
  );
}

export function FoodList({ foods, total, testPrefix = "food" }: { foods: MealAnalysis["foods"]; total: number; testPrefix?: string }) {
  if (!foods.length) return <p className="text-sm text-muted-foreground italic">No individual items could be picked out.</p>;
  return (
    <ul className="space-y-2.5">
      {foods.map((f, i) => {
        const pct = total > 0 ? Math.min(100, (f.calories / total) * 100) : 0;
        return (
          <li key={i} data-testid={testPrefix + "-" + i}>
            <div className="flex items-baseline gap-2 text-sm">
              <span className="truncate">{f.name}</span>
              <span className="flex-1 border-b border-dotted border-border translate-y-[-3px]" />
              <span className="font-mono text-xs tabular-nums">{kcal(f.calories)}</span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-muted overflow-hidden"><div className="h-full rounded-full bg-accent/70 origin-left transition-transform duration-700" style={{ width: pct + "%" }} /></div>
          </li>
        );
      })}
    </ul>
  );
}
