# GrievAI Link, Route & Runtime Audit (`docs/link-audit.md`)

Date: 2026-11-28  
Branch: `humanize-ui`

---

## 1. Static Build Scan (`scripts/check-links.mjs`)

Command executed after final production build (`npm run build` -> `vite build` in `1.59s`):

```text
node check-links.mjs frontend/dist
Scanned 1 HTML file(s) in e:\GrievAI\frontend\dist
No internal link/asset problems found.

3 external URL(s) to verify separately:
  https://fonts.googleapis.com   (index.html:12)
  https://fonts.gstatic.com   (index.html:13)
  https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap   (index.html:14)
```

---

## 2. Application Route Inventory (`frontend/src/App.tsx`)

All 29 defined routes plus fallback handlers (`/unauthorized` and `*` 404) are mounted in `frontend/src/App.tsx` with `React.lazy` route splitting, `Suspense`, `ErrorBoundary`, and role-based `ProtectedRoute` guards:

### Public & Error Routes
- `/login` -> `Login` (eager)
- `/register` -> `Register` (eager)
- `/` -> `RootRedirect` (redirects by authenticated role or `/login`)
- `/unauthorized` -> `Unauthorized` (plain link back to `/`)
- `*` -> `NotFound` (`404` page with link to `/`)

### Student Portal Routes (`allowedRoles={['student', 'admin']}` except shared detail)
- `/student/dashboard` -> `StudentDashboard`
- `/student/submit` -> `SubmitGrievance`
- `/student/success` -> `SubmissionSuccess`
- `/student/grievances` -> `MyGrievances`
- `/student/grievance/:id` -> `GrievanceDetails` (`['student', 'authority', 'admin']`)
- `/student/rate/:id` -> `RateExperience`
- `/student/notifications` -> `StudentNotifications`
- `/student/profile` -> `StudentProfile`

### Authority Desk Routes (`allowedRoles={['authority', 'admin']}`)
- `/authority/dashboard` -> `AuthorityDashboard`
- `/authority/queue` -> `GrievanceQueue`
- `/authority/workspace/:id` -> `Workspace`
- `/authority/workspace/:id/resolve` -> `ResolutionWorkspace`
- `/authority/workspace/:id/escalate` -> `EscalationWorkspace`
- `/authority/workspace/:id/duplicate` -> `DuplicateReview`
- `/authority/request-info` -> `InformationRequest`
- `/authority/analytics` -> `AuthorityAnalytics`
- `/authority/notifications` -> `AuthorityNotifications`
- `/authority/settings` -> `AuthoritySettings`

### Ombudsman Admin Routes (`allowedRoles={['admin']}`)
- `/admin/dashboard` -> `AdminDashboard`
- `/admin/analytics` -> `AdminAnalytics`
- `/admin/insights` -> `SystemInsights`
- `/admin/issues` -> `InstitutionalIssues`
- `/admin/issues/:id` -> `InstitutionalIssueDetail`
- `/admin/users` -> `AdminUsers`
- `/admin/departments` -> `AdminDepartments`
- `/admin/categories` -> `AdminCategories`
- `/admin/sla` -> `AdminSLA`
- `/admin/audit-logs` -> `AdminAuditLogs`
- `/admin/settings` -> `AdminSettings` (navigation link added to `AdminLayout.tsx`)

---

## 3. Navigation & Link Bugs Resolved

1. **Missing `/admin/settings` nav link (`src/components/AdminLayout.tsx`)**: Added `System Settings` -> `/admin/settings` to `PortalShell` sidebar navigation.
2. **Hardcoded anomaly detail link (`src/pages/SystemInsights.tsx`)**: Replaced hardcoded `/admin/issues/ISS-2024-001` target with dynamic `/admin/issues/${issue.id}`.
3. **Production API base URL double prefix (`src/api/api.ts`)**: Added `resolveApiBaseUrl` (with Vitest coverage in `src/__tests__/api.test.ts`) to handle bare hosts, `/api/v1`, and full `/api/v1` URLs without emitting `/api/v1/api/v1`.
4. **Protected evidence download links (`src/components/common/EvidenceGallery.tsx`)**: Switched attachment preview/download links from unauthenticated `<img src={url}>` / `<a href>` to authenticated Axios `blob` downloads with cleanup.
5. **Cross-role redirect race in `DemoRoleSwitcher` (`src/components/common/DemoRoleSwitcher.tsx`)**: Switching roles while on a role-restricted route (such as `/admin/issues` -> `Authority`) now updates session credentials and navigates directly via `window.location.assign(target.targetRoute)` instead of racing `ProtectedRoute`'s `/unauthorized` redirect.

---

## 4. Runtime Crawl Verification (`frontend/e2e/qa-ui-quality.spec.ts`)

Verified live against Vite dev server + FastAPI backend in Chromium across both `1440x900` (desktop) and `360x800` (mobile):
- Zero console errors and zero uncaught `pageerror` exceptions across all public, student, authority, and admin routes.
- Zero broken `<img>` elements (`naturalWidth === 0`).
- Zero horizontal overflow (`scrollWidth <= clientWidth + 2`) on mobile and desktop across all tested pages.
- Deep-link reload (`/student/grievance/:id`), unknown route (`/definitely-does-not-exist-404` -> `NotFound`), and cross-role restriction (`/admin/users` as student -> `/unauthorized`) verified working.
