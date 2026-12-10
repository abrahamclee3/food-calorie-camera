import { AnalyzeNutritionBody, AnalyzeNutritionResponse } from "@workspace/api-zod";
import { ai } from "@workspace/integrations-gemini-ai";
import { Router, type IRouter } from "express";

const router: IRouter = Router();
const requestWindowMs = 60_000;
const maxAnalysesPerWindow = 8;
const maxImageBytes = 5_000_000;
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
  const imageBytes = Math.floor((imageBase64.length * 3) / 4);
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
                "The calorie value should be inside the low/high range. Food item calories should approximately add up to the total.",
              ].join(" "),
            },
            { inlineData: { mimeType, data: imageBase64 } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });

    if (!result.text) {
      throw new Error("Gemini returned an empty analysis.");
    }

    const response = AnalyzeNutritionResponse.parse(JSON.parse(result.text));
    if (
      response.calorieRange.low > response.calories ||
      response.calories > response.calorieRange.high
    ) {
      throw new Error("Gemini returned an inconsistent calorie range.");
    }
    res.json(response);
  } catch (error) {
    req.log.error({ err: error }, "Food photo analysis failed");
    res.status(502).json({
      error: "We couldn't estimate this meal. Try another clear photo.",
    });
  }
});

export default router;
