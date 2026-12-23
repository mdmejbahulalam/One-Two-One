# Design system

Direction (§8.1): dark navy + purple glassmorphism, "Bloomberg terminal meets modern
SaaS": dense, clear, data-first. Frosted panels, 1px hairlines, glow only for focus and
the primary action. The client portal uses the same tokens but is calmer: more space,
larger type (16px base, 1.6 line height), no glow, one primary action per screen.

Sources: `src/styles/tokens.css` (CSS variables) and the `@theme inline` block in
`src/styles/globals.css` (Tailwind utilities such as `bg-canvas`, `text-fg-secondary`,
`border-border-control`, `text-accent-text`).

## Colour tokens

| Token                                  | Value                    | Source      | Use                                                    |
| -------------------------------------- | ------------------------ | ----------- | ------------------------------------------------------ |
| `--bg-base`                            | `#070b1a`                | custom navy | app background                                         |
| `--bg-raised`                          | `#0c1228`                | custom      | sidebar, top bar                                       |
| `--bg-panel`                           | `rgb(17 24 52 / .62)`    | custom      | glass panel with `backdrop-filter`                     |
| `--bg-panel-solid`                     | `#111834`                | custom      | panel fallback (reduced transparency / no blur)        |
| `--bg-hover`                           | `rgb(124 102 217 / .08)` | violet      | row / item hover                                       |
| `--bg-selected`                        | `rgb(124 102 217 / .16)` | violet      | selected row / nav item                                |
| `--border-subtle`                      | `rgb(186 167 255 / .10)` | violet11    | hairlines between regions (decorative)                 |
| `--border-strong`                      | `rgb(186 167 255 / .22)` | violet11    | panel edges (decorative)                               |
| `--border-control`                     | `#696e77`                | slate9      | **added**: inputs, checkboxes, switches (≥ 3:1)        |
| `--text-primary`                       | `#edeef0`                | slate12     | body text                                              |
| `--text-secondary`                     | `#b0b4ba`                | slate11     | labels, secondary text                                 |
| `--text-muted`                         | `#8b909a`                | —           | hints, timestamps; ≥ 14px only                         |
| `--accent`                             | `#6e56cf`                | violet9     | primary button fill (white text)                       |
| `--accent-hover`                       | `#6550b9`                | violet8     | primary hover — **changed** from `#7d66d9` (see below) |
| `--accent-text`                        | `#baa7ff`                | violet11    | links in nav, active item                              |
| `--accent-soft`                        | `#291f43`                | violet3     | selected chips                                         |
| `--link`                               | `#b1a9ff`                | iris11      | inline links                                           |
| `--focus-ring`                         | `#baa7ff`                | violet11    | 2px outline, 2px offset                                |
| `--success` / `--success-bg`           | `#1fd8a4` / `#0f2e22`    | jade        | status                                                 |
| `--warning` / `--warning-bg`           | `#ffca16` / `#302008`    | amber       | status                                                 |
| `--danger` / `--danger-bg`             | `#ff977d` / `#391714`    | tomato      | status, destructive buttons                            |
| `--danger-solid` / `--on-danger-solid` | `#e54d2e` / `#070b1a`    | tomato9     | fills, icons; dark text only — **added** pair          |
| `--info` / `--info-bg`                 | `#75c7f0` / `#112840`    | sky         | status                                                 |

Changes made by the contrast gate (also in [ASSUMPTIONS.md](ASSUMPTIONS.md)):

- **`--accent-hover`** was violet10 `#7d66d9`; white text on it is 4.40:1 (< 4.5). It is now
  violet8 `#6550b9` (6.17:1). Hover darkens instead of lightening; the glow still marks
  the primary action.
- **`--danger-solid`** with white text is 3.87:1. Destructive buttons use `--danger-bg` fill,
  `--danger` text and border (7.63:1). If a solid danger fill carries text, it uses
  `--on-danger-solid` (5.07:1).
- **`--border-control`** is new. Both spec borders are decorative (1.16–1.49:1), so inputs
  and other controls need a boundary of at least 3:1 (WCAG 1.4.11).

## Status mapping

Badges always show **text + colour + icon**, never colour alone.

| Domain        | Value → token                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------- |
| Client        | Lead → info, Onboarding → accent, Active → success, Paused → warning, Ended → muted                      |
| Invoice       | Draft → muted, Sent → info, Partial → warning, Paid → success, Overdue → danger                          |
| Task priority | Low → muted, Medium → info, High → warning, Urgent → danger                                              |
| Approval      | Pending → warning, Approved → success, Rejected → danger                                                 |
| Proposal      | Draft → muted, Sent/Viewed → info, Accepted → success, Declined → danger, Expired → muted                |
| Task status   | To do → muted, In progress → info, In review → accent, Blocked → danger, Done → success                  |
| Deliverable   | Draft → muted, Waiting for QC → warning, QC passed → success, Shared → info, Changes requested → warning |
| Project       | Planned → muted, Active → success, On hold → warning, Completed → info, Cancelled → muted                |

## Contrast results

Computed with the WCAG 2.x relative-luminance formula (same as the WebAIM checker).
Translucent surfaces are composited over the surface they sit on before measuring.
Thresholds: body text ≥ 4.5:1, large text and UI parts ≥ 3:1. Every pair used for text
passes.

**Text tokens on every surface (body text threshold 4.5:1)**

| Text token         | `bg-base`    | `bg-raised`  | `bg-panel-solid` | `bg-panel (glass over base)` | `bg-hover (over panel-solid)` | `bg-selected (over panel-solid)` |
| ------------------ | ------------ | ------------ | ---------------- | ---------------------------- | ----------------------------- | -------------------------------- |
| `--text-primary`   | 16.88:1 pass | 15.97:1 pass | 15.02:1 pass     | 15.82:1 pass                 | 13.85:1 pass                  | 12.65:1 pass                     |
| `--text-secondary` | 9.41:1 pass  | 8.90:1 pass  | 8.37:1 pass      | 8.82:1 pass                  | 7.72:1 pass                   | 7.05:1 pass                      |
| `--text-muted`     | 6.11:1 pass  | 5.79:1 pass  | 5.44:1 pass      | 5.73:1 pass                  | 5.02:1 pass                   | 4.58:1 pass                      |
| `--accent-text`    | 9.39:1 pass  | 8.88:1 pass  | 8.35:1 pass      | 8.80:1 pass                  | 7.70:1 pass                   | 7.03:1 pass                      |
| `--link`           | 9.32:1 pass  | 8.82:1 pass  | 8.30:1 pass      | 8.73:1 pass                  | 7.65:1 pass                   | 6.98:1 pass                      |
| `--success`        | 10.65:1 pass | 10.08:1 pass | 9.48:1 pass      | 9.98:1 pass                  | 8.74:1 pass                   | 7.98:1 pass                      |
| `--warning`        | 12.79:1 pass | 12.10:1 pass | 11.39:1 pass     | 11.99:1 pass                 | 10.50:1 pass                  | 9.59:1 pass                      |
| `--danger`         | 9.31:1 pass  | 8.81:1 pass  | 8.28:1 pass      | 8.72:1 pass                  | 7.64:1 pass                   | 6.97:1 pass                      |
| `--info`           | 10.43:1 pass | 9.87:1 pass  | 9.29:1 pass      | 9.78:1 pass                  | 8.56:1 pass                   | 7.82:1 pass                      |

**Paired surfaces**

| Foreground            | Background       | Ratio   | Body ≥4.5         | Large/UI ≥3 |
| --------------------- | ---------------- | ------- | ----------------- | ----------- |
| `white`               | `--accent`       | 5.39:1  | pass              | pass        |
| `white`               | `--accent-hover` | 6.17:1  | pass              | pass        |
| `on-danger-solid`     | `--danger-solid` | 5.07:1  | pass              | pass        |
| `white` (not allowed) | `--danger-solid` | 3.87:1  | fail → never used | pass        |
| `accent-text`         | `--accent-soft`  | 7.34:1  | pass              | pass        |
| `text-primary`        | `--accent-soft`  | 13.19:1 | pass              | pass        |
| `success`             | `--success-bg`   | 7.96:1  | pass              | pass        |
| `warning`             | `--warning-bg`   | 10.26:1 | pass              | pass        |
| `danger`              | `--danger-bg`    | 7.63:1  | pass              | pass        |
| `info`                | `--info-bg`      | 7.98:1  | pass              | pass        |
| `text-muted`          | `--accent-soft`  | 4.78:1  | pass              | pass        |

**Non-text UI parts (≥3:1, WCAG 1.4.11)**

| Part                                   | Against                          | Ratio  | Result                                                                                      |
| -------------------------------------- | -------------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| focus ring `#baa7ff`                   | `--bg-base`                      | 9.39:1 | pass                                                                                        |
| focus ring `#baa7ff`                   | `--bg-panel-solid`               | 8.35:1 | pass                                                                                        |
| focus ring `#baa7ff`                   | `--accent` (primary button fill) | 2.58:1 | n/a: `outline-offset: 2px` draws the ring on the page surface (≥ 8.35:1), never on the fill |
| primary button fill `--accent`         | `--bg-base`                      | 3.63:1 | pass                                                                                        |
| primary button fill `--accent`         | `--bg-panel-solid`               | 3.23:1 | pass                                                                                        |
| danger-solid fill                      | `--bg-base`                      | 5.07:1 | pass                                                                                        |
| `--border-control`                     | `--bg-base`                      | 3.82:1 | pass                                                                                        |
| `--border-control`                     | `--bg-raised`                    | 3.62:1 | pass                                                                                        |
| `--border-control`                     | `--bg-panel-solid`               | 3.40:1 | pass                                                                                        |
| `--border-strong` (composited #2e2d4c) | `--bg-base`                      | 1.49:1 | decorative only                                                                             |
| `--border-subtle` (composited #191b31) | `--bg-base`                      | 1.16:1 | decorative only                                                                             |

Notes:

- `--text-muted` passes 4.5:1 on every surface (lowest: 4.58:1 on `--bg-selected`), but it
  is still limited to ≥ 14px and non-essential text, as the spec asks.
- Status colours are measured both on surfaces and on their own `-bg` tint because badges
  use the tinted background.

## Glass

`.glass` in `globals.css`: `--bg-panel` + `backdrop-filter: blur(14px) saturate(140%)` +
`1px --border-subtle`, panels only (never tables or long text). It falls back to
`--bg-panel-solid` under `prefers-reduced-transparency: reduce` and when
`backdrop-filter` is unsupported. The body may have one subtle violet radial gradient at
the top-left; nothing animates.

## Typography

- **Geist** (UI and body) and **Geist Mono** (numbers, IDs, money, code), self-hosted as
  variable WOFF2 (weights 400–600) in `public/fonts`, loaded with `next/font/local`
  (`src/app/fonts.ts`). Both OFL; licence texts are next to the fonts.
- Scale (agency, dense): 12 / 13 (table default) / 14 (body) / 16 / 20 / 24 / 32, exposed as
  `text-xs` (12) · `text-sm` (13) · `text-base` (14) · `text-md` (16) · `text-lg` (20) · `text-xl` (24) ·
  `text-2xl` (32). Portal: 16px base, 1.6 line height.
- `.num`: `font-variant-numeric: tabular-nums`, Geist Mono, right-aligned in tables; use
  for money, metrics and dates.
- Satoshi (marketing display) is deferred; see ASSUMPTIONS.

## Radius, motion, focus

- Radius: `--radius-sm` 6px, `--radius-md` 10px, `--radius-lg` 14px.
- Motion: 120–200ms `--ease-out` (`cubic-bezier(.25,0,.3,1)`, Open-Props ease-out-3) on
  hover/open. `prefers-reduced-motion: reduce` turns off transitions and animations.
- Focus: `:focus-visible` gives a 2px `--focus-ring` outline with 2px offset, which is never
  removed. A skip link to `#main` is the first focusable element.

## Icons

Lucide (`lucide-react`, ISC): 16px in tables and sidebar, 20px in buttons, stroke 1.75.
Icon-only buttons need `aria-label` and a tooltip.

## Components

All in `src/components/ui`, built on Radix primitives and the tokens above. Every data view
ships loading skeletons, an error state with retry, an empty state with the first
action, and a success toast after mutations. A live gallery is at `/app/[ws]/_dev/ui`
(development only).

| Component                          | File                                                        | Notes                                                                                                                                                                               |
| ---------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button                             | `button.tsx`                                                | primary / secondary / ghost / danger / link; `loading` sets `aria-busy`; `asChild` for links.                                                                                       |
| Input, Textarea, Label             | `input.tsx`                                                 | Control border uses `--border-control` (≥ 3:1); `aria-invalid` turns it danger.                                                                                                     |
| Field                              | `field.tsx`                                                 | Label + hint + inline error, wired with `id`, `aria-describedby`, `aria-invalid`.                                                                                                   |
| Select, Combobox                   | `select.tsx`, `combobox.tsx`                                | Radix Select; Combobox is Popover + cmdk with search; both submit via `name`.                                                                                                       |
| DatePicker                         | `date-picker.tsx`                                           | Native date input (keyboard + accessible calendar), dark colour scheme.                                                                                                             |
| Checkbox, Switch                   | `checkbox.tsx`                                              | Radix; indeterminate checkbox for select-all.                                                                                                                                       |
| Dialog, Sheet                      | `dialog.tsx`                                                | Focus trapped, Esc closes, title required; Sheet slides from the side for forms.                                                                                                    |
| DropdownMenu, Tabs, Tooltip, Toast | `dropdown-menu.tsx`, `tabs.tsx`, `tooltip.tsx`, `toast.tsx` | Radix / sonner. Tooltips never carry the only label.                                                                                                                                |
| Badge, StatusBadge                 | `badge.tsx`                                                 | StatusBadge maps statuses to tones and always shows the text (colour is never the only signal).                                                                                     |
| Avatar, Skeleton                   | `avatar.tsx`, `skeleton.tsx`                                | Initials avatar (decorative); skeleton is `aria-hidden`.                                                                                                                            |
| DataTable                          | `data-table.tsx`                                            | TanStack Table v9: sort (`aria-sort`), filter, column visibility (saved per browser with `storageKey`), row selection with bulk actions, toolbar slot, sticky header, virtual rows. |
| StatTile, Money, RelativeTime      | `stat-tile.tsx`, `money.tsx`, `relative-time.tsx`           | Tabular numerals; RelativeTime shows the exact workspace-time on hover.                                                                                                             |
| EmptyState, ErrorState             | `states.tsx`                                                | ErrorState is `role=alert`.                                                                                                                                                         |
| ConfirmDialog                      | `confirm-dialog.tsx`                                        | Optional type-to-confirm text for destructive actions (ownership transfer, deletion).                                                                                               |
| FileDropzone, ProgressBar          | `file-dropzone.tsx`, `progress-bar.tsx`                     | Dropzone is a real file input (keyboard reachable); size/type hints are client-side only.                                                                                           |
| Timeline, KanbanBoard              | `timeline.tsx`, `kanban-board.tsx`                          | dnd-kit with keyboard sensor (Space to lift, arrows to move).                                                                                                                       |
| CommandPalette                     | `command-palette.tsx`                                       | ⌘K / Ctrl+K; lists only pages that exist.                                                                                                                                           |

Agency shell (`src/components/shell`): sidebar 240 px, collapsible to a 56 px icon rail
(remembered per browser), a sheet on small screens; top bar with the ⌘K search and the
account menu. Sidebar entries come from `nav.ts` and only list modules that exist.
`PageTabs` (`src/components/shell/page-tabs.tsx`) is the link-based tab bar used by Settings,
the client hub and Onboarding (`aria-current="page"` on the active tab). Reordering in the
form and checklist builders uses Move up / Move down buttons with a polite live region.
The Kanban board also moves a focused card to the next or previous column with Alt + → / ←
(announced in a live region) and its scroll area is a focusable, labelled region.
Sales components (`src/components/sales`): `ProposalDocument` (shared by editor preview,
portal and contract), `ItemsEditor` (fee lines with live totals), `ContractView` (snapshot +
signature evidence) and `SignForm` (typed name + consent checkbox).
Scope components (`src/components/scope`): `DecisionForm` (Approve plus Request changes or
Reject; the on-behalf mode adds a required "How did the client decide?" field),
`ChangeRequestCard` (fee and timeline impact with explicit signs, "No fee change" for zero),
`ChangeRequestDialog`, `WithdrawButton`, and `MessageList` / `MessageComposer`. Internal
messages are marked in words ("Internal — client can't see this") with a lock icon and a
warning tint, and the composer's internal mode relabels the field, so colour is never the
only signal. The portal header shows the agency's initial on its brand colour, with black or
white text chosen for contrast.
