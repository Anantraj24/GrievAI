# GrievAI Design Plan (Phase 2)

## 1. Concept

GrievAI is an institutional university grievance registry and service-level resolution desk where students file formal complaints, department authorities investigate and reply under fixed deadlines, and ombudsmen monitor systemic issues. The interface should feel like a calm, legible, daylight registrar's desk: cool mineral-slate surfaces, deep oxford ink, crisp hairline rules, and zero cyber-neon glow or promotional AI theatre. Its single memorable move is the **Case Docket Spine**: every complaint renders as a structured institutional record featuring a 3px left-edge SLA urgency rule, plain-spoken advisory triage metadata beside the student's verbatim report, and an unambiguous chronological action log.

---

## 2. Design Tokens

### Color Palette (Cool Mineral-Slate Registrar — WCAG AA+)
- **Canvas (`--bg-canvas`)**: `#F4F6F9` — cool mineral-slate page field.
- **Surface (`--bg-surface`)**: `#FCFDFE` — crisp elevated paper surface (never `#FFFFFF`).
- **Subtle Well (`--bg-subtle`)**: `#EBF0F6` — table headers, recessed inputs, inactive tab tracks.
- **Border (`--border-default` / `--border-strong`)**: `#D4DCE6` / `#94A3B8` — structural hairline dividers and focus/hover boundaries.
- **Primary Ink (`--text-primary`)**: `#131B29` — deep oxford ink (never `#000000`, contrast > 14:1 on surface).
- **Muted Ink (`--text-muted`)**: `#4E5D73` — secondary labels and metadata (contrast ~6.3:1 on surface, > 5.5:1 on canvas).
- **Role Accents** (restrained — used only on primary CTAs, active nav indicators, and portal identity marks):
  - **Student Portal Primary (`--accent-student`)**: `#1B439B` (hover `#15357A`, tint `#E9EFFC`) — institutional cobalt.
  - **Authority Desk Primary (`--accent-authority`)**: `#0F5E59` (hover `#0B4743`, tint `#E6F4F2`) — registrar teal.
  - **Admin / Ombudsman Primary (`--accent-admin`)**: `#9A4D06` (hover `#7C3D04`, tint `#FEF3E6`) — seal ochre.
- **Semantic Status** (high-contrast text on soft tinted fields with 1px boundaries):
  - Success / Resolved: `#166534` on `#ECFDF3` (border `#BBF7D0`)
  - Warning / Under Review / SLA Risk: `#92400E` on `#FFFBEB` (border `#FDE68A`)
  - Danger / Critical / Escalated: `#991B1B` on `#FEF2F2` (border `#FECACA`)
  - Info / Submitted / In Progress: `#1E40AF` on `#EFF6FF` (border `#BFDBFE`)

### Typography
- **UI & Editorial Sans**: `'IBM Plex Sans'`, system fallback (`400`, `500`, `600`, `700`) — loaded via Google Fonts with `display=swap`. Replaces the uncoordinated `Inter` / `Geist` / `JetBrains Mono` trio.
- **Identifier Mono**: `'IBM Plex Mono'` (`400`, `500`) — strictly scoped to docket codes (`GRV-*`, `TRK-*`), IP addresses, and `tabular-nums` alignment. Never used for field labels, headings, or eyebrows.
- **Scale & Measure**:
  - `h1`: `clamp(1.5rem, 1.25rem + 0.9vw, 1.875rem)` (`24px–30px`), weight `600`, line-height `1.2`, tracking `-0.02em`.
  - `h2`: `1.125rem` (`18px`), weight `600`, line-height `1.3`.
  - `h3`: `0.9375rem` (`15px`), weight `600`, line-height `1.35`.
  - Body prose: `0.9375rem` (`15px`), line-height `1.55`, measure `<= 68ch`.
  - Compact UI / table cells: `0.875rem` (`14px`), metadata `0.75rem` (`12px`) in sentence case.

### Spacing, Radius & Elevation
- **Spacing**: `4px` base unit. Inner panel padding `20px–24px`; element gaps `12px–16px`; section gaps `28px–32px`.
- **Radius Hierarchy** (intentional per role, replacing uniform `rounded-2xl`):
  - Badges & tags: `4px` (`rounded`)
  - Inputs, selects, buttons: `6px` (`rounded-md`)
  - Panels, tables, modals, drawers: `8px` (`rounded-lg`)
  - Avatars: `9999px` (`rounded-full`)
- **Elevation**: Flat `1px` borders and surface-tone shifts (`#F4F6F9` -> `#FCFDFE` -> `#EBF0F6`). Shadows only on popovers, modals, and toasts (`0 10px 25px -5px rgba(19, 27, 41, 0.10)`).

### Motion
- `160ms–200ms cubic-bezier(0.2, 0, 0, 1)` on interactive state changes (hover, drawer open, modal appear).
- No `animate-pulse` dots, no scroll reveal cascades, no celebratory confetti on grievance submission.
- Global `@media (prefers-reduced-motion: reduce)` rule disables animations and transitions.

---

## 3. Layout Concepts & Wireframes

### Auth Entry (`/login`, `/register`)
Asymmetric split desk: concise institutional overview & demo account access on the left (`5 cols`), focused form panel on the right (`7 cols`); stacks cleanly with native scrolling on mobile (`min-h-screen`, no `overflow-hidden` trap).
```
+-----------------------+-----------------------------------+
| GrievAI Seal          | Sign in to GrievAI                |
| What the portal does  | [Email                          ] |
| 3 role descriptions   | [Password                   (show)] |
| Quick demo sign-in:   | [Sign in]                         |
| [Student][Auth][Admin]| Need an account? Register here    |
+-----------------------+-----------------------------------+
```

### Unified Portal Shell (`PortalShell`)
Replaces all 3 incompatible layouts with one consistent navigation system parameterized by role accent (`student` / `authority` / `admin`):
```
+-----------------+---------------------------------------------+
| GrievAI Crest   | Portal breadcrumb / mobile menu / alerts    |
| Portal Name     +---------------------------------------------+
|                 | Page H1 + primary action                    |
| Nav Links       |                                             |
| (with labels &  | [Asymmetric Workspace Content]              |
|  aria-current)  |                                             |
|                 |                                             |
| Primary CTA     |                                             |
| User + Sign out |                                             |
+-----------------+---------------------------------------------+
```

### Dashboards (Student, Authority, Admin)
Vary layout rhythm across adjacent sections:
1. Top header: `<h1>` + plain 1-line summary on left; primary action button on right.
2. **Summary Ledger Bar** (4 metrics in one grouped horizontal ledger strip with hairline vertical dividers and `tabular-nums`, avoiding 4 identical rounded cards) paired on Student Dashboard with a compact `4-col` intake prompt block.
3. **Asymmetric Main Split (`8 cols` + `4 cols`)**: Primary docket table on the left; contextual feed (live updates / SLA index / quick desk links) on the right.

### Case Dossier & Workspaces (`/student/grievance/:id`, `/authority/workspace/:id/*`)
- Header strip with 3px left SLA urgency spine, case ID (`IBM Plex Mono`), status/priority badges, and role action buttons.
- Underline tab bar (`Overview`, `Messages`, `Audit Timeline`, `Evidence`, and `Draft Reply` for authority).
- In `Overview`: verbatim student complaint alongside structured **Advisory Triage Sheet** (no magic sparkles, no fake latency timings).

---

## 4. Component Inventory (`src/components/ui/` + `src/components/common/`)

Built once and reused everywhere:
- `PortalShell`: Unified desktop rail + mobile drawer (Escape, focus restore, backdrop click, `aria-current="page"`, skip link).
- `Button` (variants: `primary`, `secondary`, `ghost`, `danger`; sizes `sm`, `md`; built-in `loading` spinner + `disabled`).
- `Field`, `Input`, `Textarea`, `Select`, `Checkbox`: Visible sentence-case labels wired with `htmlFor`/`id`, clear focus-visible ring (`2px solid`), inline error message with `aria-describedby`.
- `Panel` & `SectionHeader`: Consistent bordered ledger surfaces without heavy shadows.
- `StatusBadge` & `PriorityBadge`: Clean `4px`-radius indicators with explicit text labels (never color-only, never pulsing).
- `Avatar`: Deterministic initials badge (`lucide-react` fallback or initials on muted slate), zero hotlinked external URLs.
- `Modal` & `Drawer`: Accessible `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, Escape key, focus management.
- `EmptyState`, `LoadingSkeleton`, `ErrorBanner` (with retry callback), `ToastProvider` (accessible `aria-live` region).
- `AIInsightCard`, `AIDraftEditor`, `CommentThread`, `Timeline`, `EvidenceGallery` (authenticated blob preview/download support).

---

## 5. Voice & Copy Standards

- **Tone adjectives**: Calm, Clear, Accountable.
- **Words we use**: Case, Department, Deadline, Record, Review.
- **Words we avoid**: Autonomous, Neural, Leverage, Streamline, Prototype.
- **Conventions**: Sentence case everywhere (labels, headings, buttons, table headers); consistent action verbs (`File a grievance` -> `Grievance filed` -> `Track case`; `Sign in`, `Sign out`, `Save changes`, `Mark in progress`, `Resolve case`); zero emojis, zero appended `→` arrows, zero middle-dot meta chrome (`•`), zero fabricated telemetry or percentages.

---

## 6. Self-Review Against AI Tells (`references/ai-tells.md`)

- **What would the default look like?** Dark `#0b0e14` background, purple-to-blue gradient buttons, glowing dots, `Inter` + `JetBrains Mono` ALL-CAPS eyebrows, 4 identical rounded stat cards per page, confetti on complaint filing, fake `184ms` / `98.4%` numbers.
- **What changed and why?**
  1. Switched to a daylight cool mineral-slate institutional ledger (`#F4F6F9` / `#FCFDFE` / `#131B29`) with role-specific muted accents (Cobalt `#1B439B`, Teal `#0F5E59`, Ochre `#9A4D06`).
  2. Replaced `Inter`/`Geist`/`JetBrains Mono` + Material font ligatures with `IBM Plex Sans` + `IBM Plex Mono` (IDs only) + crisp `lucide-react` SVGs.
  3. Replaced 3 conflicting layouts with one `PortalShell` and grouped KPI metrics into hairline-divided ledger strips rather than uniform SaaS card grids.
  4. Removed all fabricated stats (`184ms`, `98.4%`, `+14%`), confetti, pulsing dots, and external Unsplash/Dicebear avatars; wired every page to live APIs with clean async loading/error/empty states.
