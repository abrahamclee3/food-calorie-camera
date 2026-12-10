---
name: Vite React Query dedupe in mixed-React monorepo
description: Dedupe @tanstack/react-query in Vite configs when Expo (React 19.3) and web (React 19.1) coexist in this workspace
---

Any Vite web artifact in this monorepo that imports hooks from `@workspace/api-client-react` must include `'@tanstack/react-query'` in `resolve.dedupe` (alongside `'react'` and `'react-dom'`).

**Why:** Expo uses React 19.3 while web artifacts use React 19.1, so pnpm installs two peer-resolved copies of `@tanstack/react-query`. Without deduping it in Vite, production builds bundle two separate `QueryClientContext` instances, causing `No QueryClient set` crashes on load even though dev mode works.

**How to apply:** Whenever creating or editing a Vite web artifact's `vite.config.ts` here, set `resolve.dedupe: ['react', 'react-dom', '@tanstack/react-query']` and verify with a production build.
