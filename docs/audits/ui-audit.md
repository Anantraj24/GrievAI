# GrievAI Frontend UI & Wiring Audit (Phase 1)

Date: 2026-11-28  
Branch: `humanize-ui`  
Scope audited: `frontend/src/**`, `frontend/index.html`, `frontend/tailwind.config.js`, `frontend/e2e/**`, and API contracts in `backend/app/api/**`.

---

## 1. Baseline Verification Snapshot (Pre-Edit)

| Check | Command | Result | Notes |
|---|---|---|---|
| Linter | `npm run lint` (`oxlint`) | Exit 0, **41 warnings**, 0 errors | Unused imports/vars (`NotificationService`, `AuditService`, `navigate`, `GrievanceStatus`, `resolved`, `unreadCount`, `PriorityBadge`) and `react/set-state-in-effect` + `react-hooks/exhaustive-deps` across 18 files. |
| Typecheck | `npm run typecheck` (`tsc -b`) | Exit 0 | Clean compilation. |
| Unit tests | `npm test` (`vitest run`) | Exit 0 (1 file, 5 tests passed) | `src/__tests__/storage.test.ts`. |
| Production build | `npm run build` | Exit 0 | Single JS chunk `dist/assets/index-AQ2Ra5gM.js` = **1,001.31 kB** (triggers >500 kB chunk warning). |
| Link audit | `node check-links.mjs frontend/dist` | Exit 0 | Only scans built HTML shell (`index.html`); SPA routes require code/runtime audit. |

---

## 2. Inventory

- **Routing (`src/App.tsx:98-345`)**: 29 routes (2 public auth, 8 student, 10 authority, 11 admin, plus `/unauthorized` and `*` 404).
- **Layouts**: 3 separate, structurally mismatched shells (`src/components/Layout.tsx`, `src/components/AuthorityLayout.tsx`, `src/components/AdminLayout.tsx`).
- **Shared components**: `AIInsightCard.tsx`, `Badge.tsx`, `DemoRoleSwitcher.tsx`, `EmptyState.tsx`, `EvidenceGallery.tsx`, `LoadingSkeleton.tsx`, `Modal.tsx`, `AIDraftEditor.tsx`, `CommentThread.tsx`, `Timeline.tsx`.
- **Services & Contexts**: `api/api.ts`, `context/AuthContext.tsx`, `context/ToastContext.tsx`, `services/grievanceService.ts`, `services/adminService.ts`, `services/notificationService.ts`, `services/auditService.ts`, `services/aiEngine.ts`, `services/storage.ts`, `services/mockData.ts`.
- **Styles & Assets**: `index.html`, `src/index.css`, `tailwind.config.js`, dead template `src/App.css`, unused `src/assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`, Stitch-style `public/favicon.svg`.
- **Dependencies (`package.json`)**: `lucide-react` (`^1.33.0`) installed but unused; `canvas-confetti` used on `SubmissionSuccess.tsx`; `recharts` used on `AuthorityAnalytics.tsx` and `AdminAnalytics.tsx`; Material Symbols Outlined loaded from Google Fonts CDN in `index.html:7`.

---

## 3. Functional, Wiring & Accessibility Bugs Found

1. **API base URL double-prefix bug (`src/api/api.ts:4-6`, `.env.production:2`, `.env.example:3`, `.github/workflows/ci.yml:75`)**:  
   `api.ts` appends `/api/v1` unconditionally to `import.meta.env.VITE_API_URL`, while `.env.production` sets `VITE_API_URL=/api/v1` and `.env.example` sets `https://grievai-api.onrender.com/api/v1`, producing `/api/v1/api/v1` in production builds.
2. **Stale mock data & student leak on empty/live fetches (`StudentDashboard.tsx:18-24`, `MyGrievances.tsx:21-27`, `grievanceService.ts:302-306`)**:  
   - Pages check `if (liveList && liveList.length > 0)` instead of trusting a valid empty `[]` from the backend, leaving `INITIAL_GRIEVANCES` displayed to newly registered students.  
   - `GrievanceService.getByStudent` hardcodes `|| g.studentEmail.toLowerCase().includes('student1') || g.studentEmail.toLowerCase().includes('anant')`, leaking cached/mock grievances across users.
3. **Sync-only pages bypassing async backend APIs**:  
   - `RateExperience.tsx:33`, `InformationRequest.tsx:29`, `EscalationWorkspace.tsx:23`, `DuplicateReview.tsx:24`: only call synchronous `GrievanceService.getById` / `getAll` without calling `getByIdAsync` / `getAllAsync` / `getRelatedAsync`, breaking direct deep-link loads (`qa-student.spec.ts:68` even had to visit `/student/grievances` first to populate cache).  
   - `AdminUsers.tsx`, `AdminDepartments.tsx`, `AdminCategories.tsx`, `AdminSLA.tsx`, `InstitutionalIssues.tsx`, `InstitutionalIssueDetail.tsx`, `AdminDashboard.tsx`, `AuthorityAnalytics.tsx`, `StudentNotifications.tsx`, `AuthorityNotifications.tsx` never call existing async endpoints (`getUsersAsync`, `getDepartmentsAsync`, `getCategoriesAsync`, `getInstitutionalIssuesAsync`, `NotificationService.getAllAsync`, `api.get('/analytics/dashboard')`, `AIDraftEditor` `/response-draft`).
4. **Silent `boolean` failure masks (`Workspace.tsx:66-75`, `ResolutionWorkspace.tsx:55-70`)**:  
   `updateStatusAsync` and `resolveAsync` swallow errors and return `false`, so `try { await ... } catch { ... }` never triggers fallback or informs the user when the backend rejects a transition.
5. **`AdminSLA.tsx:16-27` state lost on reload**:  
   `handleToggleAutoEscalate` mutates local React state only without calling `AdminService.saveSLAPolicies` or `updateSLARuleAsync`.
6. **`AdminLayout.tsx` missing link to `/admin/settings` and unused `unreadCount` (`AdminLayout.tsx:11-27`)**:  
   `/admin/settings` (`AdminSettings`) has no link in the Admin sidebar or mobile menu.
7. **Broken demo authority account in `Login.tsx:10` & `DemoRoleSwitcher.tsx:16`**:  
   Quick-login uses `authority@example.com`, while `backend/grievai_dev.db` has `ramesh.sharma@institution.edu` (and `e2e/helpers.ts:13` also uses `ramesh.sharma@institution.edu`).
8. **Double-mounted `DemoRoleSwitcher`**:  
   Mounted globally in `App.tsx:96` AND mounted inside `Layout.tsx:252`, `AuthorityLayout.tsx:189`, and `AdminLayout.tsx:170`. Also overlaps the bottom of `Login.tsx` on short screens and breaks `h-screen overflow-hidden` scrollability (`Login.tsx:107`, `AuthorityLayout.tsx:30`).
9. **Authenticated evidence URLs (`EvidenceGallery.tsx:32`, `grievanceService.ts:83`)**:  
   Evidence download requires `Authorization: Bearer` (`backend/app/api/evidence.py:127`), so plain `<img src={att.url}>` fails against the real backend without fetching via Axios blob. Also `SubmitGrievance.tsx:53` assigns an external Unsplash photo URL to non-image uploads!
10. **Broken hardcoded link in `SystemInsights.tsx:130`**:  
    Every anomaly pattern links to `/admin/issues/ISS-2024-001` regardless of actual issue IDs.
11. **Accessibility & form semantics gaps**:  
    - Most forms (`Register.tsx`, `SubmitGrievance.tsx`, `ResolutionWorkspace.tsx`, `EscalationWorkspace.tsx`, `InformationRequest.tsx`, `StudentProfile.tsx`, `AdminUsers.tsx`, `AdminDepartments.tsx`, `AdminAuditLogs.tsx`, `AuthorityNotifications.tsx`) lack `htmlFor`/`id` label associations.  
    - `Modal.tsx` lacks `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus restoration, and close button `aria-label`.  
    - Custom dropdowns (`Layout.tsx:208`, `AuthorityLayout.tsx:90`) and slide-over drawer (`MyGrievances.tsx:220`) lack Escape handling, outside-click dismissal, `aria-expanded`, and dialog semantics.  
    - Missing skip-to-content links, `aria-current="page"`, and per-page `document.title`.  
    - `StudentDashboard.tsx` has no `<h1>` in main content (`<h2>` used while sidebar logo uses `<h1>`).

---

## 4. AI-Tells Scan (`references/ai-tells.md`)

- **Color (§1)**: Tinted near-black `#0b0e14`/`#10131a`/`#171717` mixed with raw Tailwind `blue-600`, `purple-600`, `amber-600` (`tailwind.config.js` Material 3 tokens largely unused); purple-to-blue gradients (`Workspace.tsx:187`, `AIInsightCard.tsx:41`, `DuplicateReview.tsx:95`); glowing dot grid (`Login.tsx:109`) and blurred aurora blob (`StudentDashboard.tsx:138`); colored glow shadows on buttons/cards.
- **Typography (§2)**: Uncoordinated `Inter` + `Geist` + `JetBrains Mono` stack; ALL-CAPS tracked-out monospace labels (`text-[10px] font-mono uppercase tracking-wider`) on almost every field label, card header, and section eyebrow; low-contrast `10px`/`11px` `text-gray-500` labels on dark backgrounds.
- **Layout & Structure (§3)**: Three disjointed portal shells (256px sidebar vs 80px icon-only rail vs detached floating card sidebar); uniform SaaS-card kit (`rounded-2xl bg-[#10131a] border-[#2D3139] p-5/p-6 shadow-xl`) on every block; no `tabular-nums` alignment on numeric columns.
- **Components & Decoration (§4)**: Same `rounded-xl`/`rounded-2xl` everywhere; glassmorphism (`backdrop-blur-*`) on bars/modals/toasts; decorative pulsing dots (`animate-pulse`) on `DemoRoleSwitcher`, `AdminLayout`, `AuthorityDashboard`, `AdminDashboard`, `StudentDashboard`, `SubmitGrievance`, `PriorityBadge`; middle-dot meta strings (`•`) and appended `→` arrows (`Open Queue Matrix →`, `Inspect Cluster →`, `Manage →`).
- **Motion (§5)**: `canvas-confetti` party celebration on `SubmissionSuccess.tsx:18` after filing an institutional grievance; pervasive `animate-pulse` dots and `hover:scale-110/125`; no `prefers-reduced-motion` handling in `src/index.css`.
- **Imagery & Icons (§6)**: Hotlinked Unsplash photos and Dicebear bot avatars across `mockData.ts`, `AuthContext.tsx:52`, `grievanceService.ts:499,569`, `adminService.ts:247`, `SubmitGrievance.tsx:53`; emoji in UI (`⚡` in `Login.tsx:128`, `⚠️` in `grievanceService.ts:570`); Google Font ligature icons causing FOUT and screen-reader leaks instead of installed `lucide-react` vector icons.
- **Copy & Content (§7)**: AI buzzwords and theatrical phrasing (`"Autonomous Triaging & Tonal Analysis"`, `"Neural analyzer"`, `"Neural Pattern & Anomaly Engine"`, `"GrievAI Intelligence Engine v2.4"`); **fabricated metrics** presented as live telemetry (`184ms`, `24ms`, `98.4%`, `98.2%`, `94.8% CSAT`, `+14% vs previous semester`, `From 48 student ratings`, `34.2% Duplicate Prevention Rate`); inconsistent action verbs (`Start Grievance Form` / `File New Grievance` / `New Case` / `Submit New Case` / `Submit Grievance Docket`); `"PROTOTYPE ROLE:"` bar hardcoding names that don't match backend accounts.
- **Code Smells (§8)**: Dead Vite starter `src/App.css`, unused `src/assets/*` & `public/icons.svg`, 41 Oxlint warnings, 1,001 kB unsplit JS bundle.
