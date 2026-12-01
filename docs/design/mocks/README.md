# Mock conventions (DS-001 to DS-007)

Wireframes show layout and behaviour, not final spacing. Tokens: [DESIGN.md](../DESIGN.md). Terms: [CONTEXT.md](../../../CONTEXT.md).

## Shared states
| State | Treatment |
|---|---|
| Loading | Skeleton in the final layout within 100 ms; `--color-surface` |
| Error | Icon + what happened + "Try again"; `--color-danger`. Typed input is kept |
| Offline | Banner "Offline. Unsaved card edits stay on this device.", `--color-warning` + icon |
| Reconnecting | Banner "Reconnecting…", `--color-info` + icon; missed events replay (D-006); cached edits get a version check (D-008) |
| Reconnected | "Back online", `--color-success` + icon |
| Controls | Hover and active: `--duration-fast`. Focus: `--color-focus`, `--size-focus`. Disabled: with a visible or announced reason |

The app needs a connection to open; it does not load offline (Q-017). Drafts are stored per user and survive reload and sign-out.

While offline, only card field editing is available. Other changes are disabled: offline support for them is not defined (Q-008 covers card edits only).

## Themes
Light and dark use the same layout and token names; only token values change. Dialogs and panels: `--color-surface-raised`, `--shadow-overlay`. Text: `--color-text`, `--color-text-muted`.

## Guest
Controls a Guest cannot use are not shown. The server still checks every request (D-003).

## Access
Everything works by keyboard. Dialogs trap focus, close with Esc without discarding edits, and return focus. Banners and live updates are announced politely. Targets use `--size-target` on touch.
