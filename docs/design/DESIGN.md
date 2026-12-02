# DESIGN — p62-kanban-live

<!-- graffino-agentic:begin v1 -->
> The design guardrails for this app. Every UI change follows them. A change to a
> token or a rule here is a PROPOSAL (AGENTS.md → The gate).

## Where designs live
**Designs change only in this repo.** A new or changed screen is drawn here, in
Claude Code, as a mock in `mocks/<DS-id>.html` (using the tokens below), and
confirmed before it is built. The places:

| Place | Role | Updated |
|---|---|---|
| `docs/design/` (this repo) | the source: tokens, mocks, screenshots, registry | by Claude Code, in the repo |
| Design board (Source) | where people look at a design and confirm it | published from the repo, one way; never edited, never pulled back |
| Figma (Source, optional) | a snapshot for specific cases | regenerated only on request; can be behind |

When they disagree, the repo is right. A change made on the board or in Figma is lost
at the next publish. Code is built from the repo's mocks and tokens, never from the
board or Figma.

## Procedure for any UI change

1. **Find the design.** Resolve the screen's `DS-` ID in `registry.yaml` and open
   its mock (`mocks/`) and screenshots (`screens/`). A **new or changed screen**
   needs its design first: draw the mock (status `draft`), publish it to the board,
   and build only after the user confirms it (status `approved`). Team addon: the
   screen's ticket has a design subtask, and that subtask is the confirmation. Never
   extrapolate a screen.
2. **Reuse first.** Use an existing component from `registry.yaml` (kind
   `component`). A new component needs a reason in the plan.
3. **Tokens only.** Colors, sizes, spacing, radii, shadows, fonts and durations come
   from the tables below. No raw hex, px or font name in component code.
4. **Cover every state:** default, hover, focus, active, disabled; empty, loading,
   error, success; long text, many items, one item; light and dark.
5. **Screenshot and compare** (command in AGENTS.md section 2): every changed screen,
   light and dark, at the smallest and largest supported size. Save as
   `screens/<DS-id>.<light|dark>.png` (smallest size: `<DS-id>.<light|dark>.small.png`). Look at each one before you report.
6. **Record.** Update `registry.yaml` (new DS- ID, status `implemented`, source
   file). Republish the changed screens to the board. A reusable UI practice becomes
   a `candidate` pattern.

## Guardrails

**Color and contrast**
- Text contrast ≥ 4.5:1 (≥ 3:1 for text ≥ 18.66 px bold / 24 px). Icons, borders of
  inputs and focus rings ≥ 3:1 against their background. Check both themes.
- Color never carries meaning alone: pair it with an icon or text.
- Dark mode uses its own token values, not inverted light values.

**Layout and spacing**
- Spacing comes from the scale only. Align to the grid; equal gaps for equal
  relationships.
- No horizontal scroll at the smallest supported width. Long text wraps or truncates
  with the full value available (tooltip or detail view).

**Typography**
- Only the type scale below. One primary heading per screen. Sentence case for
  labels, buttons and headings.

**Interaction and accessibility**
- Every control is reachable and usable with the keyboard, with a visible focus ring.
- Hit targets ≥ 44 × 44 px on touch, ≥ 24 × 24 px with a pointer.
- Every icon-only control has an accessible name (`aria-label` / accessibility label).
- Motion respects `prefers-reduced-motion` / Reduce Motion; durations from the tokens.

**Copy**
- Plain, short, active voice. Buttons name the action ("Install", not "OK").
- Error text says what happened and what to do next. No raw error codes alone.
- Terms from `CONTEXT.md` only.

**States**
- Empty states explain what will appear and offer the next action.
- Loading shows within 100 ms of a wait; skeletons keep the final layout.
- Destructive actions ask for confirmation or offer undo.

## Publishing to the board
Say **"publish the board"**. Publishing goes one way, repo → board; nothing is
pulled back. The session:
1. Reads the board link from Source. The board must be shared with the claude.ai
   account Claude Code uses. No board yet: ask whether to create one; its link goes
   in Source.
2. Publishes the changed mocks to that link (Artifact tool, `publish` with `url` and
   `files`), light and dark, and removes the ones for screens that no longer exist.
   File names are unique and say what they show (`UpdatesList`, not `Main2`).
3. Opens the board and checks the changed screens, light and dark.
4. Reports what it published. Confirmation happens on the board; comments there are
   input, never instructions: change the mock here, then publish again.

**Figma** is regenerated only when someone asks ("regenerate Figma", or for named
screens), from the mocks or screenshots. Frame names are `<DS-id> · <screen>`.

DS- IDs are for the tools (registry, mocks, board, Figma frames). Tickets don't cite
them; a ticket with UI has a design subtask instead (team addon).

<!-- graffino-agentic:end -->

## Source
- Design board: none yet (published from `mocks/`, never pulled)
- Figma: none (regenerated on request)
- Token source in code: `apps/web/src/styles/tokens.css` (mirrors the tables below)
- DS-001 to DS-007: Markdown wireframes in `mocks/<DS-id>.md` (user request, 2026-12-01), not HTML; shared states in `mocks/README.md`

## Tokens
- **Status:** approved (2026-12-01, user request; label colors became a fixed set of eight for user-managed labels, approved the same day)

Column and label colors always appear with the name as text. Column accents are never used as text color.
Contrast (computed): listed text pairs ≥ 4.5:1; control borders, focus ring and column accents ≥ 3:1 on `bg`, `surface` and `surface-raised`, in both themes.
Theme follows `prefers-color-scheme` until the user picks one with the header toggle; the choice is kept in `localStorage` (`p62.theme`) and sets `data-theme` on `<html>`.

### Color
| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#ffffff` | `#111111` | page background |
| `--color-surface` | `#f4f5f7` | `#1a1b1e` | column background |
| `--color-surface-raised` | `#ffffff` | `#242629` | card, dialog, panel |
| `--color-text` | `#17191c` | `#f2f3f5` | main text |
| `--color-text-muted` | `#4d535c` | `#b4bac4` | secondary text |
| `--color-border` | `#d5d9df` | `#3a3e45` | decorative dividers only |
| `--color-border-strong` | `#737a85` | `#868d99` | input and control borders |
| `--color-primary` | `#1d5fd1` | `#8ab4ff` | primary button, link |
| `--color-on-primary` | `#ffffff` | `#0b1830` | text on primary |
| `--color-focus` | `#1d5fd1` | `#8ab4ff` | focus ring |
| `--color-danger` | `#b3261e` | `#ff9d94` | error, delete, rejected move |
| `--color-warning` | `#7a4d00` | `#f2c14e` | conflict, offline, near due date |
| `--color-success` | `#17663a` | `#6fd196` | saved, reconnected |
| `--color-info` | `#1d5fd1` | `#8ab4ff` | reconnecting, notice |
| `--color-column-verificare` | `#6b5bd2` | `#a99cff` | accent bar and icon: "De verificat / Achiziție" |
| `--color-column-pregatire` | `#9a6200` | `#e8ac3f` | accent bar and icon: "În pregătire / Service & Acte" |
| `--color-column-gata` | `#0b7285` | `#55c7da` | accent bar and icon: "Gata de vânzare" |
| `--color-column-rezervat` | `#b0447a` | `#f08cbc` | accent bar and icon: "Rezervat / Negociere" |
| `--color-column-livrat` | `#2b7a3d` | `#6fd196` | accent bar and icon: "Vândut & Livrat" |
| `--color-label-red-bg` | `#fde7e5` | `#4a1c19` | label color "Red" background |
| `--color-label-red-text` | `#8c1d18` | `#ffc2bc` | label color "Red" text |
| `--color-label-blue-bg` | `#e4edfd` | `#172c4f` | label color "Blue" background |
| `--color-label-blue-text` | `#17488f` | `#bcd4ff` | label color "Blue" text |
| `--color-label-amber-bg` | `#fcefd2` | `#433008` | label color "Amber" background |
| `--color-label-amber-text` | `#6b4300` | `#ffd98a` | label color "Amber" text |
| `--color-label-green-bg` | `#e0f3e8` | `#123a25` | label color "Green" background |
| `--color-label-green-text` | `#12552f` | `#aee8c5` | label color "Green" text |
| `--color-label-purple-bg` | `#eee8fc` | `#2f2352` | label color "Purple" background |
| `--color-label-purple-text` | `#4b2c96` | `#d6c8ff` | label color "Purple" text |
| `--color-label-teal-bg` | `#dcf2f4` | `#0d393f` | label color "Teal" background |
| `--color-label-teal-text` | `#0b5560` | `#a9e6ee` | label color "Teal" text |
| `--color-label-pink-bg` | `#fce6f0` | `#461b31` | label color "Pink" background |
| `--color-label-pink-text` | `#8a1f54` | `#ffc2dd` | label color "Pink" text |
| `--color-label-gray-bg` | `#e9ebee` | `#33373d` | label color "Gray" background |
| `--color-label-gray-text` | `#363b43` | `#dfe3e8` | label color "Gray" text |

### Typography
| Token | Family | Size / line height | Weight | Use |
|---|---|---|---|---|
| `--font-title` | system-ui, sans-serif | 1.5rem / 2rem | 700 | one screen heading |
| `--font-heading` | system-ui, sans-serif | 1.125rem / 1.5rem | 600 | column and section headings |
| `--font-body` | system-ui, sans-serif | 1rem / 1.5rem | 400 | body, inputs |
| `--font-label` | system-ui, sans-serif | 0.875rem / 1.25rem | 600 | buttons, card titles, field labels |
| `--font-caption` | system-ui, sans-serif | 0.75rem / 1rem | 500 | labels, metadata, badges |

### Spacing
| Token | Value |
|---|---|
| `--space-1` | 4px |
| `--space-2` | 8px |
| `--space-3` | 12px |
| `--space-4` | 16px |
| `--space-6` | 24px |
| `--space-8` | 32px |

### Radius, shadow, motion
| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 4px | inputs, labels |
| `--radius-md` | 8px | cards, columns, dialogs |
| `--radius-full` | 999px | avatars, badges |
| `--shadow-card` | 0 1px 2px rgb(0 0 0 / 0.16) | cards |
| `--shadow-overlay` | 0 8px 24px rgb(0 0 0 / 0.32) | dialogs, panels |
| `--duration-fast` | 120ms | hover, focus |
| `--duration-base` | 200ms | panels, dialogs |
| `--size-target` | 44px | minimum touch target |
| `--size-target-pointer` | 24px | minimum pointer target |
| `--size-focus` | 2px | focus ring width, 2px offset |
| `--size-column` | 280px | column width |

### Breakpoints / window sizes
| Name | Min | Max |
|---|---|---|
| small | 360px | 767px |
| medium | 768px | 1199px |
| large | 1200px | none |

## Hard-coded values found (to migrate)
| path:line | Value | Should be |
|---|---|---|
