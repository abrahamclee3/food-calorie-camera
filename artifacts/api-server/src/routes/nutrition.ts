import { Type } from "@google/genai";
import {
  AnalyzeNutritionBody,
  AnalyzeNutritionResponse,
  AnalyzeNutritionTextBody,
  AnalyzeNutritionTextResponse,
} from "@workspace/api-zod";
import { ai } from "@workspace/integrations-gemini-ai";
import { Router, type IRouter } from "express";

const router: IRouter = Router();
const requestWindowMs = 60_000;
const maxAnalysesPerWindow = 12;
const maxImageBytes = 10_000_000;
const requestsByIp = new Map<string, number[]>();

function allowAnalysis(ip: string, now: number): boolean {
  const recent = (requestsByIp.get(ip) ?? []).filter(
    (timestamp) => now - timestamp < requestWindowMs,
  );
  if (recent.length >= maxAnalysesPerWindow) {
    requestsByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  requestsByIp.set(ip, recent);
  return true;
}

const nutritionResponseSchema = {
  type: Type.OBJECT,
  properties: {
    mealName: { type: Type.STRING },
    calories: { type: Type.INTEGER },
    calorieRange: {
      type: Type.OBJECT,
      properties: {
        low: { type: Type.INTEGER },
        high: { type: Type.INTEGER },
      },
      required: ["low", "high"],
    },
    confidence: {
      type: Type.STRING,
      enum: ["low", "medium", "high"],
    },
    portion: { type: Type.STRING },
    foods: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          calories: { type: Type.INTEGER },
        },
        required: ["name", "calories"],
      },
    },
    note: { type: Type.STRING },
  },
  required: [
    "mealName",
    "calories",
    "calorieRange",
    "confidence",
    "portion",
    "foods",
    "note",
  ],
};

function clampInt(value: unknown, min: number, max: number): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeMealAnalysis(rawTextInput: string, fallbackNote: string) {
  const rawText = rawTextInput
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  const raw = JSON.parse(rawText) as Record<string, unknown>;

  const calories = clampInt(raw.calories, 0, 5000);
  const rawRange = (raw.calorieRange ?? {}) as Record<string, unknown>;
  const low = Math.min(calories, clampInt(rawRange.low ?? calories, 0, 5000));
  const high = Math.max(calories, clampInt(rawRange.high ?? calories, 0, 5000));

  const foods = Array.isArray(raw.foods)
    ? raw.foods.map((item) => {
        const entry = (item ?? {}) as Record<string, unknown>;
        return {
          name: typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : "Meal item",
          calories: clampInt(entry.calories, 0, 5000),
        };
      })
    : [];

  return {
    mealName: typeof raw.mealName === "string" && raw.mealName.trim() ? raw.mealName.trim() : "Meal estimate",
    calories,
    calorieRange: { low, high },
    confidence:
      raw.confidence === "low" || raw.confidence === "medium" || raw.confidence === "high"
        ? raw.confidence
        : ("low" as const),
    portion: typeof raw.portion === "string" && raw.portion.trim() ? raw.portion.trim() : "Single serving",
    foods,
    note: typeof raw.note === "string" && raw.note.trim() ? raw.note.trim() : fallbackNote,
  };
}

router.post("/nutrition/analyze", async (req, res) => {
  const now = Date.now();
  if (!allowAnalysis(req.ip ?? "unknown", now)) {
    res.status(429).json({ error: "Too many meal analyses. Please try again shortly." });
    return;
  }

  const request = AnalyzeNutritionBody.safeParse(req.body);
  if (!request.success) {
    res.status(400).json({ error: "Choose a valid food photo and try again." });
    return;
  }

  const { imageBase64, mimeType } = request.data;
  const cleanedBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
  const imageBytes = Math.floor((cleanedBase64.length * 3) / 4);
  if (imageBytes > maxImageBytes) {
    res.status(413).json({ error: "This photo is too large. Choose a smaller image." });
    return;
  }

  try {
    const result = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: [
                "Estimate the calories in the visible food in this single meal photo.",
                "Return JSON with mealName, calories, calorieRange { low, high }, confidence (low, medium, or high), portion, foods (each with name and calories), and note.",
                "Use a realistic range, not false precision. Account only for visible food and state uncertainty about hidden oils, sauces, or ingredients.",
                "Do not give medical, diet, or weight-loss advice. If the image is unclear, say so and use low confidence.",
                "The calorie value must be inside the low/high range. Food item calories should approximately add up to the total.",
              ].join(" "),
            },
            { inlineData: { mimeType, data: cleanedBase64 } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: nutritionResponseSchema,
        temperature: 0.2,
      },
    });

    if (!result.text) {
      throw new Error("Gemini returned an empty analysis.");
    }

    const normalized = normalizeMealAnalysis(
      result.text,
      "Approximate estimate based on visible food only.",
    );

    const response = AnalyzeNutritionResponse.parse(normalized);
    res.json(response);
  } catch (error) {
    req.log.error({ err: error }, "Food photo analysis failed");
    res.status(502).json({
      error: "We couldn't estimate this meal. Try another clear photo.",
    });
  }
});

router.post("/nutrition/analyze-text", async (req, res) => {
  const now = Date.now();
  if (!allowAnalysis(req.ip ?? "unknown", now)) {
    res.status(429).json({ error: "Too many meal analyses. Please try again shortly." });
    return;
  }

  const request = AnalyzeNutritionTextBody.safeParse(req.body);
  if (!request.success || !request.data.description.trim()) {
    res.status(400).json({ error: "Write a short description of what you ate and try again." });
    return;
  }

  const description = request.data.description.trim();

  try {
    const result = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: [
                `Estimate the calories in this meal described by the user: "${description}".`,
                "Return JSON with mealName, calories, calorieRange { low, high }, confidence (low, medium, or high), portion, foods (each with name and calories), and note.",
                "Use a realistic range, not false precision. Account for typical portions when quantities aren't stated, and note assumptions about oils, sauces, or portion sizes.",
                "Do not give medical, diet, or weight-loss advice. If the description is vague, say so and use low confidence.",
                "The calorie value must be inside the low/high range. Food item calories should approximately add up to the total.",
              ].join(" "),
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: nutritionResponseSchema,
        temperature: 0.2,
      },
    });

    if (!result.text) {
      throw new Error("Gemini returned an empty text analysis.");
    }

    const normalized = normalizeMealAnalysis(
      result.text,
      "Approximate estimate based on your written description.",
    );

    const response = AnalyzeNutritionTextResponse.parse(normalized);
    res.json(response);
  } catch (error) {
    req.log.error({ err: error }, "Written meal analysis failed");
    res.status(502).json({
      error: "We couldn't estimate that meal just now. Try again or enter calories directly.",
    });
  }
});

export default router;
