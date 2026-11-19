# Design System — Resolvia Operations App

**Status:** Source of truth for all UI work. Combines the owner's mobile reference with the **Jensen Huang Precision SaaS Grid**, **Supabase Studio Dark Architecture**, and **Anti-AI Vibecoding Standards**.
**Primary Brand Anchor:** `#1D3B2A` (Forest Green anchor on light) / `#2B7A44` (Vibrant Emerald Forest on dark)
**Strict Production Guidelines:** Zero decorative OS emojis, strict 4-layer tonal architecture, data-driven monospace alignment, accessible WCAG 2.1 AA contrast.

---

## 1. Core Design Philosophy

Taskmaster is the internal operations platform for Resolvia founders Rohit Bag and Adarsh Singh Chauhan. Its visual language evokes **stability, calculation, and precision** (The Jensen Huang SaaS Grid), combined with **minimalist utilitarian elegance** (The Steve Jobs Clean System).

### The Four Golden Invariants
1. **Strict 4-Layer Architecture**: Every pixel sits on an explicit elevation layer. Never pick arbitrary hex colors or create floating ungrounded elements.
2. **Zero Decorative Emojis**: Never use native OS emojis (🚀, 💡, 🔥, ⚡, 📦) as interface icons. Use crisp 16px–20px SVG vector icons (`lucide-react`) with 1.5px to 2px consistent strokes.
3. **Data-Driven Typographic Alignment**: Numbers, percentages, and currencies (`₹`) are set in monospace (`font-mono tabular-nums`) and right-aligned or baseline-aligned by place value.
4. **Contained Grids & Progressive Disclosure**: No full-bleed screen vomit. Content is contained within bounded cards (`max-w-[1200px]`). Primary triggers remain visible; contextual actions appear on hover or focused sheets.

---

## 2. The 4-Layer Color Architecture

All interfaces adhere to a strict 4-layer tonal stack in both Light and Dark modes:

```
┌────────────────────────────────────────────────────────────┐
│ Layer 3: Functional Accents & Semantics                    │
│   • Brand Primary CTA (#1D3B2A light / #2B7A44 dark)       │
│   • Brand Soft Accent (#E2F0DF light / rgba(43,122,68,0.18))│
│   • Status Semantics: Success #27693D, Warning #C08A2D,    │
│     Danger #C23232, Info #2E8F87                           │
├────────────────────────────────────────────────────────────┤
│ Layer 2: Nested Containers, Form Inputs, Recessed Wells    │
│   • Light: surface-muted #EFF2EA / #F0F3EC, border #E2E6DD │
│   • Dark:  surface-200 #18261C / surface-300 #1E3023       │
│   • Inner borders: rgba(255, 255, 255, 0.08)               │
├────────────────────────────────────────────────────────────┤
│ Layer 1: Elevated Surfaces & Cards                         │
│   • Light: bg-card #FFFFFF, border #E5E8E0, shadow-card    │
│   • Dark:  bg-card #131E16, border rgba(255,255,255,0.09) │
├────────────────────────────────────────────────────────────┤
│ Layer 0: Root Canvas / Background                          │
│   • Light: bg-background #F5F6F0 (warm off-white)          │
│   • Dark:  bg-background #0B120D (deep studio charcoal-grn)│
└────────────────────────────────────────────────────────────┘
```

### 2.1 Color Token Reference (Light & Dark)

| Layer | Token | Light Value | Dark Value | Usage / Intent |
| :--- | :--- | :--- | :--- | :--- |
| **Layer 0** | `--background` | `#F5F6F0` | `#0B120D` | Page background, root viewport |
| **Layer 1** | `--card`, `--surface` | `#FFFFFF` | `#131E16` | Elevated cards, topbar, modal dialogs, bottom sheets |
| **Layer 2** | `--secondary` | `#EFF2EA` | `#18261C` | Nested data cards, table zebra, input well base |
| **Layer 2** | `--muted` | `#E6EBE1` | `#1E3023` | Deep inputs, search wells, slider tracks, inactive tab tracks |
| **Border** | `--border` | `#E2E6DD` | `rgba(255,255,255,0.09)` | Card borders, table headers, standard dividers |
| **Border Soft** | `--border-subtle` | `#ECEFE7` | `rgba(255,255,255,0.05)` | Inner table cell borders, nested list separators |
| **Layer 3** | `--primary` | `#1D3B2A` | `#2B7A44` | **Brand Anchor**: Primary CTA buttons, active nav pill, focus anchor |
| **Layer 3** | `--primary-hover` | `#244934` | `#338A4D` | Hover state for primary buttons |
| **Layer 3** | `--accent` | `#E2F0DF` | `rgba(43,122,68,0.18)` | Active chips, selected card highlight, low priority pill |
| **Layer 3** | `--accent-foreground`| `#1F5535`| `#78BD7E` | Text inside accent pills/chips |
| **Text** | `--foreground` | `#17241B` | `#EDF3EA` | Primary headings, prominent values, active titles |
| **Text** | `--muted-foreground` | `#55645A` | `#A7B5A8` | Subtitles, field labels, metadata, captions |
| **Text** | `--faint` | `#647166` | `#7F8D80` | Micro-timestamps, unit markers, inactive counts |
| **Semantic** | Success | `#1F5535` / `#E2F0DF` | `#34D399` / `rgba(52,211,153,0.16)` | Completed tasks, positive cash-in, active status |
| **Semantic** | Warning | `#8A5E14` / `#FBF0D7` | `#FBBF24` / `rgba(251,191,36,0.16)` | Pending actions, pipeline status, P2 priority |
| **Semantic** | Danger | `#B82E2E` / `#FAE3E3` | `#F87171` / `rgba(248,113,113,0.16)` | P0/P1 urgent, expense cash-out, failed state |
| **Semantic** | Info | `#1E6D66` / `#DDF0EE` | `#38BDF8` / `rgba(56,189,248,0.16)` | Planning status, resource links, info badges |

### 2.5 Status ↔ color mapping (single source for badges everywhere)

| DB status (text + CHECK) | Pill style |
|---|---|
| clients `active` / projects `active` / goals `active` | green-100 bg · green-800 text |
| clients `prospect` | amber-100 · amber-600 (chip label "Pipeline" — owner-confirmed 2026-11-16; reads status `prospect`) |
| clients `paused` / projects `on_hold` / goals `paused` | surface-muted bg · text-secondary |
| clients `completed` / projects `completed` / goals `completed` | green-100 · green-700 |
| clients `lost` / projects `cancelled` / goals `cancelled` | red-100 · red-600 |
| projects `planning` | teal-100 · teal-600 |
| clients `prospect` etc. render via one `StatusBadge` component fed by `schemas/enums.ts` (generated from DB CHECKs — never hand-typed in pages) |

### 2.6 Priority pills (DB has 4 levels; reference showed 3 — **mapping decision**)

| DB priority | Pill |
|---|---|
| `low` | green-100 bg · green-700 text ("Low") |
| `medium` | amber-100 bg · amber-600 text ("Medium") |
| `high` | red-100 bg · red-600 text ("High") |
| `urgent` | **filled** red-600 bg · white text ("Urgent") — distinct from High; red-600 on white meets contrast only at pill size/weight; verify |

Future AI prioritization (BUILD-BRIEF §5, P0–P4) maps onto these labels in the prioritization phase; the visual pill set does not change.

### 2.7 Money colors

- Positive/income: `green-600` (16px+ bold) with explicit `+ ₹12,200`.
- Negative/expense: `red-600` with explicit `− ₹15,000`.
- The +/− sign is always present — color is reinforcement, never the only cue.
- Indian formatting: full amounts use lakh grouping (`₹25,00,000`), tiles/dense stats use compact (`₹41.6K`). One `Money` component owns both (en-IN locale, `Intl.NumberFormat`); amounts arrive as strings from Postgres `numeric` — never parsed as float.

---

## 3. Typography

**Family:** `Inter` (owner-confirmed 2026-11-16; ships native `tabular-nums`). Fallbacks: `system-ui → Segoe UI → Roboto → sans-serif`.
Self-hosted via `@fontsource/inter` at build time — **no CDN font loading** (reliability rule).

| Role | Size / line | Weight | Notes |
|---|---|---|---|
| Display (greeting, hero money) | 28 / 34 | 800 | greeting may include emoji (👋) as in reference |
| H1 — page title | 24 / 30 | 700 | "Tasks", "Clients", "Finance" |
| Hero money (₹41,600) | 32–36 / 1.15 | 800 | white on green-900; `tabular-nums` |
| H2 — section header | 17 / 24 | 700 | "Today", count suffix in text-muted 500 |
| Stat tile number | 18 / 24 | 700 | tabular-nums |
| Body | 14–15 / 22 | 500 | task titles 600 |
| Secondary | 13 / 18 | 400 | task meta lines |
| Caption / pill | 11–12 / 16 | 600 | badges, chip labels, "View All" |
| Tab label | 10–11 | 500 | if labels used in More sheet |

Rules: sentence case everywhere (reference uses sentence case); headings never truncate mid-word (ellipsis after 2 lines max); `tabular-nums` on all numeric columns/tiles.

---

## 4. Spacing scale (4px base)

| Token | px | Typical use |
|---|---|---|
| `space-1` | 4 | icon↔label nudge |
| `space-2` | 8 | chip gaps, icon-tile padding |
| `space-3` | 12 | grid gaps, card internal rows, list item vertical padding |
| `space-4` | 16 | card padding (mobile), list gaps |
| `space-5` | 20 | screen padding (mobile), section start |
| `space-6` | 24 | section gap (mobile), card padding (desktop) |
| `space-8` | 32 | section gap (desktop) |
| `space-10` | 40 | page top spacing under headers (desktop) |

Screen padding: 20px mobile, 24–32px desktop. Card gap 12 (mobile lists) / 16–20 (desktop grids). Touch targets ≥ 44×44 always.

---

## 5. Border radius system

| Token | px | Use |
|---|---|---|
| `radius-xs` | 8 | checkboxes inner, tiny tags |
| `radius-sm` | 12 | inputs, icon tiles, logo tiles (14 ≈ 12–14 range) |
| `radius-md` | 16 | standard cards, nav active squircle, sheets' inner cards |
| `radius-lg` | 24 | hero cards (income, focus banner), modals, bottom sheets top corners |
| `radius-full` | 999px | pills/chips/badges, FAB, avatars, topbar icon buttons, progress bars |

Cards, chips, and buttons share one consistent rounding language — no mixed sharp/round on one surface.

---

## 6. Shadows & surface treatments

Borderless-first: cards separate from `bg` by contrast + very soft shadow; hairlines only where density demands (desktop tables).

| Token | Value | Use |
|---|---|---|
| `shadow-card` | `0 1px 2px rgba(23,42,30,0.05), 0 2px 8px rgba(23,42,30,0.04)` | all standard cards |
| `shadow-float` | `0 4px 10px rgba(23,42,30,0.08), 0 8px 24px rgba(23,42,30,0.10)` | FAB, topbar icon buttons, dragged elements |
| `shadow-brand` | `0 4px 14px rgba(29,59,42,0.35)` | active bottom-nav pill |
| hero surfaces | solid `green-900` or gradients (sage banner, chart fade) — no border, optional 1px white/10% inner ring | focus banner, income card |

Hover (desktop): `shadow-card → shadow-float` + `translateY(-1px)`, 150 ms. No borders appear on hover.

---

## 7. Core components

### Buttons
| Variant | Anatomy |
|---|---|
| Primary | pill, `green-900` bg, white 600 text, h-48 (mobile) / h-44 (desktop), press scale 0.97 |
| Secondary | pill, `surface` bg, hairline border, `text-primary` |
| Tinted | pill, `green-100` bg, `green-800` text (e.g. "View All" actions) |
| Icon (topbar) | circle 40–44, `surface` bg + `shadow-float`, dark glyph (menu, search, filter, +, calendar, bell) |
| Icon (in-card) | circle 36–40, `surface-muted` bg, dark glyph (client card action row) |
| FAB | circle 56, `lime-300` bg, `green-900` + glyph, `shadow-float`; one per screen max, bottom-right above nav |
| Destructive | red-600 bg, white text (confirm-guarded; Finance module deletes are reversals, not deletes) |
| Disabled | `text-disabled` on `surface-muted`, no shadow |

### Inputs
h-48–52, `radius-sm` (12), `surface` bg, `border-hairline` border; label 13/600 above; focus: 2px `green-400` ring + border `green-500`; error: red-600 border + 12px red helper text; search field renders as pill; filter icon buttons open inline chip rows (as in reference).

### Cards
| Variant | Anatomy |
|---|---|
| Standard | white, `radius-md`, `shadow-card`, padding 16 (mobile) / 20 (desktop) |
| Stat tile | icon tile (36, tinted, radius-sm) + bold number + muted label |
| List row | white, `radius-md`, 12 gap between rows; optional leading circle control, trailing pill(s) |
| Hero | `green-900` or sage gradient, `radius-lg`, white text, decorative layer (illustration/chart), small pill/dropdown control top-left |
| Banner | sage gradient + illustration (mountains/sun motif); text white; trailing circular light button |

### Badges & chips
- Status pill: 11/600, tinted bg + colored text, radius-full, padding 2×10.
- Priority pill: same anatomy, per §2.6 mapping.
- Filter chip: h-36, radius-full, inactive `surface-muted`/`text-secondary`, active `green-100`/`green-800` 600; counts render as `All (2)` inline text, not separate badges.

### Feedback patterns
- Progress bar: h-6–8 pill, tinted track, gradient fill animating width 400 ms; label pattern "8 / 12 videos" right-aligned caption; % in green-600 600.
- Amount rows: leading tinted icon tile + label (600) + date (muted, below) + trailing signed amount.
- Toasts: bottom-center above nav, `surface` card, 4s; success tick green-500, error red-600.

---

## 8. Iconography

- Library: **lucide-react only** (matches the reference's rounded 2px outline style; single source, tree-shakeable).
- Sizes: 20 (in-component), 24 (nav), 16 (inline meta like calendar-date).
- Stroke: 2, round caps/joins; color follows context (glyph = semantic color on tinted tiles; `text-secondary` on neutral tiles).
- Tinted icon tile: 36–40, `radius-sm`, bg = semantic tint (§2.3), glyph = semantic solid — used in stat tiles and transaction rows exactly as the reference does.
- Client "logos": dark `green-900` rounded-square (44–48, radius-sm) with white 700 monogram — placeholder until real logos exist (uploads to `attachments` bucket later).
- Never mix icon families; never use filled icons where the reference uses outline (except the active nav squircle, which is a filled container).

---

## 9. Navigation patterns

### Mobile (< 768px) — from the reference
- **Bottom tab bar**: 5 slots — Home, Tasks, Clients, Finance, **More (grid)**. White bar, hairline top, safe-area padding; active slot = `green-900` squircle pill (`radius-md`, ~56×36) with white glyph + `shadow-brand`; inactive = dark gray-green outline glyph.
- **More** opens a bottom sheet: grid (3–4 per row) of the remaining modules with icon tiles + 11px labels, grouped Overview / Work / Business / Communication / System (same groups as the desktop sidebar). **Shipped v1**: the sheet carries a footer row with the theme toggle + sign out.
- **FAB** floats above the bar on Dashboard + Tasks (quick capture), right-aligned, 16px margin. **Shipped v1**: the FAB and the sidebar's "Quick add" both navigate to `/tasks?quick-add=1` — the QuickAddSheet itself ships with the Tasks module.
- **Header variant A (Dashboard)**: circular icon button (menu) left; bell (with unread dot) + avatar right. **Shipped v1**: variant A is page-owned on mobile — the page header renders the greeting/subtitle, and its menu button opens the shell's More sheet (no separate module drawer). At ≥ md the shell topbar owns title/bell/avatar and pages keep a plain greeting heading.
- **Header variant B (module pages)**: H1 title + one-line subtitle left; 1–2 circular icon actions right (search, filter/add/calendar).
- Back = system gesture + in-page back arrow on detail screens.

### Desktop (≥ 1024px) — **confirmed 2026-11-16** (the reference is silent on desktop)
- **Left sidebar** (260px, `surface` bg, hairline right): grouped sections **Overview · Work · Business · Communication · System** (owner-confirmed); active item = `green-900` pill with white text (same language as mobile active pill); FAB replaced by a persistent "Quick add" primary button at the sidebar foot.
- **Topbar**: contextual page title area, global search (⌘K), bell, avatar. **Shipped v1**: title + unread bell + account avatar live; search renders as a disabled affordance until ⌘K ships. The sidebar foot carries the persistent "Quick add" primary button plus the theme toggle (light/dark — both themes ship from day one, §11).
- **Content**: max-width 1200 centered; data views upgrade to tables/kanban (per page specs).

### Mapping of 18 modules → nav slots **(confirmed 2026-11-16)**
- Fixed slots: Dashboard (Home), Tasks, Clients, Finance.
- More sheet: Projects, Editors, Workflows, Shared Inbox, Resources, Voice Notes, Client Sharing, Vault, Money Goals, Team, Notifications, Availability, Knowledge, AI Assistant, Settings.

---

## 10. Responsive rules

| Breakpoint | Layout changes |
|---|---|
| `< md` (768) | Bottom tab bar + FAB; single column; list/row patterns from reference; chips scroll horizontally |
| `md–lg` (768–1024) | Sidebar appears (tablet/laptop); content max 720; stat grids 2→4 col |
| `≥ lg` (1024) | Full sidebar + topbar; two-pane layouts per page specs (main + side rail) |
| `≥ xl` (1280) | Content max 1200; denser tables; optional third column on Dashboard |

Universal: touch targets ≥44px; tables never scroll horizontally on mobile (become cards); text never below 12px; safe-area insets respected (`env(safe-area-inset-bottom)`) — the brief allows a future native wrap of this web app.

---

## 11. Light & dark mode principles

- **Both themes ship from day one (owner decision 2026-11-16).** Light is the primary, reference-verified mode; every screen is built and verified in light **and** dark together — dark is never a deferred polish pass.
- Dark palette (day-one ready): `bg #0F1A13`, `surface #16241B`, `surface-muted #1C2B20`, `border rgba(255,255,255,0.08)`, text `#EDF3EA` / `#A7B5A8`; brand surfaces stay deep green (`green-900` unchanged), accents shift to `green-300/400`, semantic tints recomputed for AA on dark. Never pure black.
- Implementation: class-based (`darkMode: ['class']`, already configured), toggle in Settings; OS preference respected on first run.
- Charts/illustrations get dark variants (brighter strokes, reduced fill opacity); tinted tiles swap to translucent color-mix backgrounds.

---

## 12. Interaction & animation guidelines

| Interaction | Spec |
|---|---|
| Durations | press/feedback 100–150 ms; hover/focus 150 ms; enter/sheet 250 ms; progress fill 400 ms |
| Easing | `cubic-bezier(0.2, 0, 0, 1)` (fast-in, gentle-out) |
| Press | scale 0.97 on buttons/cards/FAB; chips/badges do not scale |
| Chips | active bg cross-fades 150 ms; no layout shift (fixed heights) |
| Bottom sheet | slide-up 250 ms + scrim fade; drag-to-dismiss |
| Page transitions | 200 ms fade + 4px rise; no horizontal slides between tabs |
| Skeletons | shimmer 1.2 s loop on card/row/tile shapes while loading (never spinners for lists) |
| Lists | items render without stagger on refetch (only on first mount, ≤ 30 ms/item, max 150 ms) |
| Progress | width animates on mount/update; % text updates without animation |
| Tab switch | instant content swap + 150 ms indicator move; state preserved per tab |
| **Reduced motion** | `prefers-reduced-motion: reduce` → remove transforms/shimmer/progress animation; keep opacity fades ≤ 100 ms |

Nothing decorative: every animation communicates state change (PRODUCT-SPEC §7: no unnecessary animations).

---

## 13. Accessibility requirements (WCAG 2.1 AA targets)

- **Contrast**: body text ≥ 4.5:1, large/bold text ≥ 3:1. Key pairs to verify at build: white on `green-900` ≈ 10+:1 ✓; `text-secondary` on `bg` ≈ 5:1 ✓; `green-600` on white ≈ 3.9:1 → large/bold or icons only, small success text uses `green-700`; pill pairs verified with tooling during token implementation.
- **Not color alone**: priority pills carry labels; money carries +/−; status pills carry text (all visible in the reference ✓).
- **Targets**: ≥ 44×44px (existing house rule; reference's generous paddings already comply).
- **Focus**: visible 2px `green-400` ring offset 2 on all interactive elements; logical tab order; bottom bar/More sheet fully keyboard-operable; sheets trap focus and close on Esc.
- **Semantics**: real `<nav>/<main>/<h1..h3>/<ul>` structure; icon-only buttons get `aria-label`; dynamic money/list changes announce via `aria-live="polite"`; forms label every input and announce errors.
- **Motion**: reduced-motion support as §12.
- **Screen reader money pattern**: read as "plus 12,200 rupees, client payment, today" — sign first.

---

## 14. Token → implementation mapping (for the build phase)

- CSS custom properties + Tailwind theme extension in `tailwind.config.ts` / `src/index.css` (shadcn variable pattern already scaffolded with neutral placeholders — they get replaced by these tokens, not merged).
- Component classes in `src/components/ui/*` adopt these tokens via shadcn variants; the reference's circular icon buttons, chips, pills, FAB, and nav become reusable components in `src/components/common/`.
- `schemas/enums.ts` (generated from DB CHECKs) feeds `StatusBadge`/priority mappings — the single source for §2.5/§2.6.
- The neutral scaffold look remains in place until the token implementation pass; nothing in the reference is "already built".

---

## 15. Decisions log (owner-confirmed 2026-11-16)

All open decisions from v1.0 are resolved:

| Decision | Outcome |
|---|---|
| Typeface | **Inter** (self-hosted) — replaces the proposed Plus Jakarta Sans |
| Mobile nav slots | Home · Tasks · Clients · Finance · More, per the reference — confirmed |
| Dark mode | **Both themes from day one** — every screen ships light + dark |
| Finance "Remaining" | Owner defines it as **profit coming to pockets (revenue − expenses)**; implemented as income received − expenses paid (cash basis), tile labeled **"Profit (received − paid)"** — never merged with the cash balance |
| Expense canonical source | **`payment_records` ledger** is canonical for flow aggregates; `company_expenses` stays the categorized log (categories, receipts) — never double-counted |
| Account balances | **Atomic auto-update** — one SQL transaction inserts the record and applies the balance delta; reversals reverse it |
| Overdue strip | **Yes** — visible strip on Dashboard and Tasks |
| Client logos | **Monograms only** in v1 |
| Desktop sidebar groups | **Overview · Work · Business · Communication · System** — confirmed |
| AI prioritization | **Phase 3** per BUILD-BRIEF §5 (rule-based priority first) |
| Tasks board | **Kanban board included in v1** (desktop) |
| "Pipeline" chip | Keep the label "Pipeline", reading DB status `prospect` |
