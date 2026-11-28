# GrievAI Frontend Humanize UI Report (Phase 7)

Date: 2026-11-28  
Branch: `humanize-ui`  
Deliverables: [`docs/ui-audit.md`](./ui-audit.md), [`docs/design-plan.md`](./design-plan.md), [`docs/link-audit.md`](./link-audit.md), `frontend/**`

---

## 1. Visual Direction & Structural Transformation

- **Before**: Three uncoordinated dark-mode layouts (`Layout`, `AuthorityLayout`, `AdminLayout`), `#0b0e14`/`#10131a` near-black surfaces with purple/blue gradients and blurred dot/aurora backdrops, ALL-CAPS tracked-out `JetBrains Mono` labels, `animate-pulse` status dots, `canvas-confetti` celebration on complaint submission, Google Material Symbols font ligatures, hotlinked Unsplash/Dicebear assets, fabricated KPI figures (`184ms`, `98.4%`, `94.8% CSAT`, `+14%`), and a single `1,001.31 kB` production bundle.
- **After ("Cool Mineral-Slate Registrar")**:
  - **Tokens & Palette (`tailwind.config.js`, `src/index.css`)**: Elevated daylight ledger surfaces (`#F4F6F9` canvas, `#FCFDFE` surface, `#EBF0F6` subtle well), deep oxford ink (`#131B29`) and muted slate (`#4E5D73`), and restrained portal accents (Student Cobalt `#1B439B`, Authority Teal `#0F5E59`, Admin Ochre `#9A4D06`).
  - **Typography & Icons (`index.html`, `src/index.css`)**: Paired `IBM Plex Sans` with `IBM Plex Mono` restricted to docket IDs and `tabular-nums` alignment; replaced all Google Font ligature icons with crisp inline `lucide-react` SVGs.
  - **Unified Layout & Primitives (`src/components/PortalShell.tsx`, `src/components/ui/*`, `src/components/common/*`)**: Consolidated all three portals under one responsive shell with accessible skip link (`Skip to main content`), mobile drawer (`Escape` + focus move + backdrop dismiss), account menu, single `DemoRoleSwitcher` instance (positioned bottom-right clear of the sidebar sign-out control), and shared `Button`, `FormField`, `Avatar`, `SummaryStrip`, `Modal`, `ErrorBoundary`, and `ToastProvider`.
  - **Authenticity & Restraint**: Removed `canvas-confetti`, pulsing dots, trailing link arrow icons (`<ArrowRight />`), duplicate dashboard CTAs, fabricated telemetry/CSAT claims, and fake confidence fallbacks (displaying `Rule-based triage` when ML confidence is absent).

---

## 2. Wiring, Functional & Accessibility Bugs Fixed

1. **API Base URL Normalization (`src/api/api.ts`, `src/__tests__/api.test.ts`)**: `resolveApiBaseUrl` prevents `/api/v1/api/v1` duplication across bare origins, `/api/v1` prefixes, and full `/api/v1` URLs.
2. **State Machine Transition Stepper (`src/services/grievanceService.ts`)**: `updateStatusAsync` maps UI statuses cleanly (`UNDER_REVIEW` -> `PENDING_REVIEW`, `INFORMATION_REQUESTED` -> `NEEDS_INFORMATION`, `DUPLICATE_CLOSED` -> `CLOSED`) and steps across allowed intermediate backend transitions (e.g., `SUBMITTED` -> `ASSIGNED` -> `IN_PROGRESS` -> `RESOLVED`), using known status when provided by workspace screens to avoid redundant roundtrips.
3. **Authority Queue & Demo Account Alignment (`src/pages/Login.tsx`, `src/components/common/DemoRoleSwitcher.tsx`, `src/services/grievanceService.ts`)**: Aligned authority quick-login to `ramesh.sharma@institution.edu` and requested `page_size: 100` on `/grievances` so active queues are not truncated at 20 rows.
4. **Live Backend Hydration & Empty-State Honesty**: Wired async endpoints (`getByIdAsync`, `getAllAsync`, `getRelatedAsync`, `NotificationService.getAllAsync`, `AdminService.*Async`, `/analytics/dashboard`, `/response-draft`) across detail, resolution, escalation, info-request, duplicate-review, notification, analytics, and admin screens without falling back to stale `INITIAL_GRIEVANCES` when live empty arrays are returned.
5. **Protected Evidence Blobs (`src/components/common/EvidenceGallery.tsx`)**: Added authenticated `api.get(..., { responseType: 'blob' })` fetching with `URL.createObjectURL` cleanup instead of unauthenticated image requests.
6. **Prevented Student 403 Noise (`src/pages/SubmitGrievance.tsx`)**: Skipped calling `/admin/categories` for non-admin sessions, eliminating 403 console/network errors on the intake form.
7. **Analytics Filtering & Honors `< 1h` Durations (`src/pages/AdminAnalytics.tsx`)**: Wired the `30d | Quarter | Annual` toggle to filter chart and summary datasets and formatted sub-hour averages as `< 1h`.
8. **Floating Control Overlap & Router Race (`src/components/common/DemoRoleSwitcher.tsx`, `src/context/AuthContext.tsx`, `src/components/PortalShell.tsx`)**: Relocated `DemoRoleSwitcher` from `bottom-4 left-4` (where it intercepted clicks on the sidebar `Sign out` button) to `bottom-4 right-4`, avoided duplicating email in the sidebar footer, and resolved the `/unauthorized` redirect race during cross-role demo switching.
9. **Dead Code Removal**: Deleted unused `src/App.css`, `src/assets/hero.png`, `src/assets/react.svg`, `src/assets/vite.svg`, and `public/icons.svg`, uninstalled unused `canvas-confetti` + `@types/canvas-confetti`, and added `React.lazy` code-splitting in `src/App.tsx`.

---

## 3. Final Verification Results (Observed After Last Code Edit)

| Check | Command | Outcome | Notes |
|---|---|---|---|
| Linter | `npm run lint` (`oxlint`) | **Passed** (0 warnings, 0 errors) | Down from 41 warnings at baseline across 79 files. |
| Typecheck | `npm run typecheck` (`tsc -b`) | **Passed** (Exit 0) | Clean TypeScript build. |
| Unit Tests | `npm test` (`vitest run`) | **Passed** (2 files, 8/8 tests) | `storage.test.ts` (5) + `api.test.ts` (3). |
| Production Build | `npm run build` (`tsc -b && vite build`) | **Passed** (1.59s) | Initial entry chunk `318.02 kB` (`101.99 kB` gzip); `BarChart` chunk `359.23 kB` lazy-loaded only on analytics routes. Zero `>500 kB` chunk warnings. |
| Static Asset/Link Check | `node check-links.mjs frontend/dist` | **Passed** | `Scanned 1 HTML file(s) ... No internal link/asset problems found.` |
| E2E, Responsive & Axe Audit | `npx playwright test --workers=4` | **Passed** (`54 passed (1.8m)`) | Covers `qa-auth`, `qa-student`, `qa-authority`, `qa-admin`, `qa-api`, `qa-regressions`, `smoke`, and `qa-ui-quality` (desktop `1440x900` + mobile `360x800`, 0 console/page errors, 0 serious/critical Axe-core WCAG 2 A/AA violations). |

**Local QA backend setup note**: Local Playwright E2E runs used `uvicorn app.main:app` against `backend/grievai_qa.db` with `CORS_ORIGINS` including `http://127.0.0.1:5173` (because `playwright.config.ts` serves Vite on `127.0.0.1:5173` while `backend/.env` omitted `127.0.0.1:5173`) and `OLLAMA_BASE_URL=http://127.0.0.1:9` / `OLLAMA_TIMEOUT_SECONDS=0.1` for deterministic offline AI fallback.
