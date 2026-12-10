import { Type } from "@google/genai";
import { GenerateRecipeBody, GenerateRecipeResponse } from "@workspace/api-zod";
import { ai } from "@workspace/integrations-gemini-ai";
import { Router, type IRouter } from "express";

const router: IRouter = Router();
const requestWindowMs = 60_000;
const maxGenerationsPerWindow = 12;
const requestsByIp = new Map<string, number[]>();

function allowGeneration(ip: string, now: number): boolean {
  const recent = (requestsByIp.get(ip) ?? []).filter(
    (timestamp) => now - timestamp < requestWindowMs,
  );
  if (recent.length >= maxGenerationsPerWindow) {
    requestsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  requestsByIp.set(ip, recent);
  return true;
}

const recipeResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    prepMinutes: { type: Type.INTEGER },
    cookMinutes: { type: Type.INTEGER },
    totalMinutes: { type: Type.INTEGER },
    servings: { type: Type.INTEGER },
    estimatedCaloriesPerServing: { type: Type.INTEGER },
    methodsUsed: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          item: { type: Type.STRING },
          amount: { type: Type.STRING },
          pantryStaple: { type: Type.BOOLEAN },
        },
        required: ["item", "amount", "pantryStaple"],
      },
    },
    steps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepNumber: { type: Type.INTEGER },
          instruction: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER },
        },
        required: ["stepNumber", "instruction"],
      },
    },
    tip: { type: Type.STRING },
  },
  required: [
    "title",
    "summary",
    "prepMinutes",
    "cookMinutes",
    "totalMinutes",
    "servings",
    "estimatedCaloriesPerServing",
    "methodsUsed",
    "ingredients",
    "steps",
    "tip",
  ],
};

function clampInt(value: unknown, min: number, max: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, Math.round(num)));
}

router.post("/recipes/generate", async (req, res) => {
  const now = Date.now();
  if (!allowGeneration(req.ip ?? "unknown", now)) {
    res.status(429).json({ error: "Too many recipe requests. Please try again in a moment." });
    return;
  }

  const parsed = GenerateRecipeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Add at least one ingredient, one cooking method, and a time limit between 5 and 180 minutes.",
    });
    return;
  }

  const ingredients = parsed.data.ingredients.map((s) => s.trim()).filter(Boolean);
  const cookingMethods = parsed.data.cookingMethods.map((s) => s.trim()).filter(Boolean);
  const maxMinutes = parsed.data.maxMinutes;
  const requestedServings = parsed.data.servings ?? 2;

  if (ingredients.length === 0 || cookingMethods.length === 0) {
    res.status(400).json({
      error: "Add at least one ingredient and one cooking method.",
    });
    return;
  }

  try {
    const prompt = [
      "You are a practical home cook writing a simple, reliable, delicious recipe.",
      `Available ingredients: ${ingredients.join(", ")}.`,
      `Available cooking methods/equipment: ${cookingMethods.join(", ")}.`,
      `Maximum total time (prep + cook): ${maxMinutes} minutes.`,
      `Target servings: ${requestedServings}.`,
      "Rules:",
      "- Build one cohesive dish centered on the user's available ingredients.",
      "- Only add basic pantry staples (salt, black pepper, cooking oil, butter, water) if needed, and mark those with pantryStaple: true. Mark the user's listed ingredients with pantryStaple: false. Do not introduce major unlisted ingredients.",
      "- Strictly use ONLY the cooking methods listed above. Never require an appliance the user does not have.",
      `- Keep the total time realistic and strictly at or under ${maxMinutes} minutes, with prepMinutes + cookMinutes = totalMinutes.`,
      "- Write 4 to 8 short, crystal-clear steps (1-2 sentences each) with concrete visual or timing cues so anyone can follow along easily while cooking.",
      "- Give clear measured amounts for every ingredient (e.g. '2 tbsp', '1 cup', '2 cloves').",
      "- Include a realistic approximate estimatedCaloriesPerServing integer and one practical kitchen tip (like an easy swap or serving idea).",
      "- Return valid JSON matching the schema.",
    ].join("\n");

    const result = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: recipeResponseSchema,
        temperature: 0.4,
      },
    });

    if (!result.text) {
      throw new Error("Gemini returned an empty recipe.");
    }

    const rawText = result.text
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    const raw = JSON.parse(rawText) as Record<string, unknown>;

    const rawPrep = clampInt(raw.prepMinutes ?? 5, 0, maxMinutes);
    const rawCook = clampInt(raw.cookMinutes ?? Math.max(0, maxMinutes - rawPrep), 0, maxMinutes);
    const totalMinutes = Math.max(1, Math.min(maxMinutes, rawPrep + rawCook || clampInt(raw.totalMinutes ?? maxMinutes, 1, maxMinutes)));
    const prepMinutes = Math.min(rawPrep, totalMinutes);
    const cookMinutes = Math.max(0, totalMinutes - prepMinutes);

    const methodsUsed = Array.isArray(raw.methodsUsed)
      ? raw.methodsUsed
          .filter((m): m is string => typeof m === "string" && m.trim().length > 0)
          .map((m) => m.trim())
      : [];

    const normalizedIngredients = Array.isArray(raw.ingredients)
      ? raw.ingredients
          .map((entry) => {
            const obj = (entry ?? {}) as Record<string, unknown>;
            const item = typeof obj.item === "string" ? obj.item.trim() : "";
            const amount = typeof obj.amount === "string" && obj.amount.trim() ? obj.amount.trim() : "to taste";
            return {
              item,
              amount,
              pantryStaple: Boolean(obj.pantryStaple),
            };
          })
          .filter((i) => i.item.length > 0)
      : [];

    const normalizedSteps = Array.isArray(raw.steps)
      ? raw.steps
          .map((entry, index) => {
            const obj = (entry ?? {}) as Record<string, unknown>;
            const instruction = typeof obj.instruction === "string" ? obj.instruction.trim() : "";
            const duration =
              typeof obj.durationMinutes === "number" && Number.isFinite(obj.durationMinutes) && obj.durationMinutes > 0
                ? clampInt(obj.durationMinutes, 0, maxMinutes)
                : undefined;
            return {
              stepNumber: index + 1,
              instruction,
              ...(duration !== undefined ? { durationMinutes: duration } : {}),
            };
          })
          .filter((s) => s.instruction.length > 0)
      : [];

    if (normalizedIngredients.length === 0 || normalizedSteps.length === 0) {
      throw new Error("Generated recipe was missing ingredients or steps.");
    }

    const normalized = {
      title: typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : "Simple Kitchen Dish",
      summary:
        typeof raw.summary === "string" && raw.summary.trim()
          ? raw.summary.trim()
          : "A straightforward dish built from the ingredients you have on hand.",
      prepMinutes,
      cookMinutes,
      totalMinutes,
      servings: clampInt(raw.servings ?? requestedServings, 1, 8),
      estimatedCaloriesPerServing: clampInt(raw.estimatedCaloriesPerServing ?? 400, 0, 5000),
      methodsUsed: methodsUsed.length > 0 ? methodsUsed : [cookingMethods[0]],
      ingredients: normalizedIngredients,
      steps: normalizedSteps,
      tip:
        typeof raw.tip === "string" && raw.tip.trim()
          ? raw.tip.trim()
          : "Taste and adjust seasoning right before serving.",
    };

    const response = GenerateRecipeResponse.parse(normalized);
    res.json(response);
  } catch (error) {
    req.log.error({ err: error }, "Recipe generation failed");
    res.status(502).json({
      error: "We couldn't put a recipe together just now. Try again in a moment.",
    });
  }
});

export default router;
