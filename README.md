# Calorie Camera (Food Calorie Camera)

A warm, kitchen-notebook Progressive Web App (PWA) for estimating meal calories from a photo or written note, keeping a private on-device daily food journal, and turning whatever ingredients you have on hand into a simple step-by-step recipe.

- **Live app:** https://food-calorie-lens.replit.app/
- **Privacy first:** Photos are compressed in the browser, analyzed once, and immediately discarded. Your meal journal and active recipe stay strictly on your device in browser storage—no account required.
- **Note:** Calorie figures are approximate estimates, not medical or nutrition advice.

---

## How to Use the App

### Installing on Your Phone (PWA)

- **iPhone (Safari):** Open https://food-calorie-lens.replit.app/, tap the **Share** button, and choose **Add to Home Screen**.
- **Android (Chrome):** Open the URL and tap **Install app** or **Add to Home screen** from the browser menu.

### 1. Today (`/`)

Track what you eat throughout the day with a running daily calorie total and plate breakdown bar:

- **Take a photo / Choose from library:** Snap a plate from above or upload an existing photo. The app estimates the meal name, total calories, a realistic low–high range, confidence level, portion size, and per-item breakdown.
- **Write down a meal:** Tap **Write down a meal** to type what you ate (for example, *"2 scrambled eggs, buttered sourdough toast, and an iced oat latte"*). Leave the calorie box blank to estimate with AI, or enter a known calorie count directly to log immediately.
- **Adjust exact calories before saving:** In the review card, tap the big calorie number to type any exact figure (`0–5,000` kcal) or use the **-50 / -25 / +25 / +50** quick buttons. Tap **Reset estimate** anytime to restore the original estimate, then tap **Save to today**.

### 2. Cook (`/cook`)

Turn what's in your fridge into a realistic, beginner-friendly dish:

- **Ingredients on hand:** Add items one at a time or paste a comma-separated list (up to 30 items). Basic staples like salt, pepper, oil, and water are assumed.
- **Cooking methods:** Toggle any combination of available equipment (`Stovetop`, `Oven`, `Air Fryer`, `Microwave`, `No-Cook`, `Grill`, `Instant Pot`, `Slow Cooker`, `Rice Cooker`).
- **Time & servings:** Set your maximum total time (`5–180` minutes, with quick presets) and servings (`1–8`).
- **Cook along & log:** Tap each numbered step to check it off as you cook. Your active recipe and progress stay saved if you switch tabs, and you can tap **Log one serving to today** to add it straight to your daily total.

### 3. Journal (`/log`)

Review, edit, and back up your meal history grouped by day:

- **Edit any saved entry:** Expand any meal card (on Today or Journal) and tap **Edit entry** to change the meal name, exact calories, date & time (automatically re-sorting and moving days if changed), portion, or note.
- **Remove an entry:** Expand a card and tap **Remove from journal** (with confirmation).
- **Backup & Restore:** Tap **Export backup** to save your entire journal and active recipe as a dated `.json` file (opens the native Share Sheet / **Save to Files** on iPhone, or downloads directly on desktop). Tap **Import backup** to restore and merge a backup file without duplicating or overwriting newer entries—handy if you ever delete and re-add the Home Screen icon.

---

## System Architecture

The project is a **pnpm monorepo** built around a contract-first OpenAPI workflow, a stateless Express 5 API server powered by Gemini, and a standalone React + Vite PWA.

```text
+-------------------------------------------------------------------+
|  Browser / Installed PWA (artifacts/food-calorie-web)             |
|  React 19 · Vite · Tailwind CSS v4 · wouter · TanStack Query      |
|                                                                   |
|  - Client-side canvas resize & JPEG compression (src/lib/image)   |
|  - On-device localStorage persistence (meals, active recipe)      |
|  - JSON Export / Import backup & Service Worker (public/sw.js)    |
+---------------------------------+---------------------------------+
                                  |
                       HTTPS JSON | /api/*
                                  v
+-------------------------------------------------------------------+
|  API Server (artifacts/api-server)                                |
|  Node.js 24 · Express 5 · TypeScript · Zod validation             |
|                                                                   |
|  - GET  /api/healthz                                              |
|  - POST /api/nutrition/analyze       (food photo -> MealAnalysis) |
|  - POST /api/nutrition/analyze-text  (meal note  -> MealAnalysis) |
|  - POST /api/recipes/generate        (fridge     -> Recipe)       |
|  - Per-IP sliding-window rate limiting (12 req/min per route)     |
|  - Defensive integer clamping & response normalization            |
+---------------------------------+---------------------------------+
                                  |
          Structured JSON Schema  | @google/genai
                                  v
+-------------------------------------------------------------------+
|  Gemini AI Integration (lib/integrations-gemini-ai)               |
|  Model: gemini-4-hydrogen via Replit AI Integrations              |
+-------------------------------------------------------------------+
```

### Repository Layout

| Path | Role |
| --- | --- |
| `artifacts/food-calorie-web` | Main React 19 + Vite PWA served at `/`, including `Today`, `Cook`, `Journal`, custom SVG cat illustrations (`public/cats/`), `manifest.webmanifest`, `icon.png`, and `sw.js`. |
| `artifacts/api-server` | Express 5 backend mounted at `/api` with nutrition analysis and recipe generation routes. |
| `lib/api-spec` | Single source of truth OpenAPI 3.1 contract (`openapi.yaml`) and Orval codegen configuration. |
| `lib/api-client-react` | Generated typed fetch client and React Query hooks (`useAnalyzeNutrition`, `useAnalyzeNutritionText`, `useGenerateRecipe`). |
| `lib/api-zod` | Generated Zod v4 request and response validation schemas used by the API server. |
| `lib/integrations-gemini-ai` | Shared Gemini SDK client configured via `AI_INTEGRATIONS_GEMINI_API_KEY` and `AI_INTEGRATIONS_GEMINI_BASE_URL`. |

### Key Design Decisions

- **Contract-first API:** All API endpoints and schemas are defined in `lib/api-spec/openapi.yaml`. Running `pnpm --filter @workspace/api-spec run codegen` regenerates both backend Zod validators (`@workspace/api-zod`) and frontend React Query hooks (`@workspace/api-client-react`) in lockstep.
- **Structured & defensive AI output:** Every Gemini call enforces `responseMimeType: "application/json"` with an explicit `responseSchema`. The API server then clamps numeric fields, normalizes ranges/arrays, and parses against the Zod response schema before returning JSON to the client.
- **Client-side image prep:** Food photos are resized and JPEG-compressed on an HTML canvas before upload, keeping payloads small and fast on mobile connections while never persisting photos on disk or in a database.
- **On-device storage with validation:** Meals (`food-calorie-camera:meals:v1`) and active recipes (`food-calorie-camera:recipe:v1`) are stored in `localStorage` and validated on read so corrupted entries never break rendering.
- **Monorepo React Query deduplication:** `artifacts/food-calorie-web/vite.config.ts` explicitly dedupes `react`, `react-dom`, and `@tanstack/react-query` so production bundles share a single `QueryClientContext` across workspace packages.

---

## Development

```bash
# Typecheck all packages and artifacts
pnpm run typecheck

# Regenerate Zod schemas and React Query hooks after editing lib/api-spec/openapi.yaml
pnpm --filter @workspace/api-spec run codegen

# Run the API server locally
pnpm --filter @workspace/api-server run dev

# Run the web PWA locally
pnpm --filter @workspace/food-calorie-web run dev
```
