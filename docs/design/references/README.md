# Design References — inventory

This folder holds the visual sources the design system and page specs are derived from.
**Primary reference:** the owner's four-screen mobile image (provided in chat, 2026-11-15) showing
Dashboard · Tasks · Clients · Finance. It is the visual source of truth for `DESIGN-SYSTEM.md` and
`docs/design/pages/*`.

## ⚠ Status of the primary reference file

The image was visible in the working conversation but **the file itself was not received on disk**
(it is not in the upload staging area or the repo). All descriptions below were documented from the
image while it was visible. To make the reference permanent for future sessions:

> **Owner action:** save the four-screen image as
> `docs/design/references/reference-four-screens.png`
> (any name of that shape works; update the inventory row below).

Until then, the text descriptions below are the durable record.

## Inventory

| File / source | Covers | Status |
|---|---|---|
| *(pending)* `reference-four-screens.png` | Dashboard · Tasks · Clients · Finance, mobile light mode | **Not archived yet — owner to save** |
| Text descriptions in this file (§ Reference breakdown) | Same four screens, described screen-by-screen | Written 2026-11-15 from the visible image |
| `docs/design/DESIGN-SYSTEM.md` | Tokenized interpretation (colors, type, spacing, components) | Derived from the above |

## Reference breakdown (as seen in the image)

The image shows **four mobile screens side-by-side**, light mode, warm off-white background,
deep forest-green brand surfaces, rounded cards, and a floating bottom tab bar. Numbers, names, and
amounts shown are **illustrative sample data** (e.g., "BlockEdge", "₹41,600") — real data always comes
from the database.

### Screen 1 — Dashboard (Home tab active)
- Header: circular white hamburger button (left); greeting **"Good Evening, Rohit 👋"** (large, bold) with
  a one-line subtitle **"All your work, in one place."** beneath; bell icon and avatar (right).
- **"Today's Focus"** hero banner: sage-green gradient with a decorative illustration (sun/mountains),
  white text, small pill/label, circular light action button at right.
- **2×2 stat tiles**: small tinted icon square + bold number + muted label (e.g., Tasks, Projects,
  Clients — the Clients tile uses a teal tint; at least one tile amber-tinted).
- **"Today"** section header (with count) and a **"View All"** link; task rows beneath:
  circular checkbox, bold task title, meta line with a small calendar icon + date (e.g., "Nov 13"),
  and a **priority pill** on the right (red tint / amber tint / green tint observed).
- **Lime-green FAB** (floating `+` button) above the bottom bar, bottom-right.
- **Bottom tab bar**: floating white bar with 5 slots — **Home** (active: dark-green squircle pill with
  white glyph), Tasks, Clients, Finance, **More** (grid icon).

### Screen 2 — Tasks
- Header: title **"Tasks"** + one-line subtitle; circular icon actions right (search / add).
- **Filter chip row**: horizontal chips, one active with a light-green tint (e.g., "All (2)"),
  others neutral; optional count inline in the chip label.
- Task rows in white cards: checkbox circle, bold title, meta lines (e.g., a client attribution
  **"Client: BlockEdge"** — note: the DB has no task↔client link yet, see `pages/tasks.md` §8),
  date meta with calendar icon ("Nov 13"), **priority pill** on the right.

### Screen 3 — Clients
- Header: title **"Clients"** + one-line subtitle; circular icon actions right (search / add).
- Filter chips (All / Active / Pipeline / Paused … same language as Tasks).
- **Client cards**: dark-green rounded-square **monogram tile** (initials, no logo image),
  client name (bold), **status badge** (e.g., "Active" green tint, "Paused" neutral tint),
  a contact meta line, and a **row of small circular action buttons** (call, email, more).
- Cards are tall-ish with generous padding — the most "relaxed" layout of the four screens.

### Screen 4 — Finance
- Header: title **"Finance"** + one-line subtitle; month selector control.
- **Income hero card**: deep forest-green, rounded ~24px, white text — muted label
  ("Total Income"), large **₹41,600**-style figure, a soft area-chart graphic in the card body,
  and a small month pill.
- Stat tiles adjacent (expense-style tile with red-tinted icon; "Remaining"-style tile).
- **"Recent Transactions"** list: rows with tinted icon squares (green tile for income `+ ₹12,200`,
  red tile for expense `− ₹15,000`), bold label, muted date caption, signed colored amount on the right.
- **Money Goal card**: title + progress bar with a right-aligned fraction/label (pattern consistent
  with the progress pattern in `DESIGN-SYSTEM.md` §7).
- Bottom tab bar with **Finance** active (same active-pill treatment).

## Conventions for this folder

- One file per reference; name by what it shows (`reference-*.png`, `competitive-*.png`, …).
- Keep this README's inventory updated whenever a reference is added.
- When a reference contradicts `DESIGN-SYSTEM.md`, the newer reference wins — update the design
  system and note the change in its header status line. Do not delete older references (history).
