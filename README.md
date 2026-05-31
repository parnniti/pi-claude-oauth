# claude-oauth

Claude Pro/Max OAuth extension for [Pi](https://pi.dev) — a thin fork of
`pi-anthropic-oauth` that restores two thinking features the upstream extension
drops:

- **Adaptive thinking** — `thinking: { type: "adaptive" }` with
  `output_config.effort`, where Claude decides when and how much to reason.
  Enabled via `compat.forceAdaptiveThinking` on the model.
- **`xhigh` thinking level** — the 6th level in the Pi thinking menu (above
  `high`), unlocked via `thinkingLevelMap: { xhigh: "xhigh" }`.

## Why a fork

The upstream extension carries its own copy of the Anthropic streaming logic
that predates pi-ai's adaptive-thinking support, and its model registration
`.map()` drops `thinkingLevelMap` and `compat`. Result: the thinking menu stops
at `high` and requests use the legacy `thinking: { type: "enabled",
budget_tokens }` shape.

This fork instead:

1. Preserves `thinkingLevelMap` + `compat` when copying models out of the pi-ai
   registry (`src/index.ts`).
2. Delegates streaming to pi-ai's native `streamSimpleAnthropic`, which already
   detects the OAuth token (`sk-ant-oat`), injects the Claude Code identity and
   beta headers, and implements both adaptive and budget-based thinking.

OAuth login / refresh / PKCE flow (`src/auth.ts`) is kept verbatim from
upstream — that is the extension's only unique value.

## Install

```sh
pi extension add ./packages/claude-oauth   # or your install path
pi   # then: /login anthropic  → Claude Pro/Max
```

Pick the `claude-opus-4-8` model, open the thinking menu, and `xhigh` is now
selectable.

## Layout

| File            | Role                                                        |
| --------------- | ----------------------------------------------------------- |
| `src/index.ts`  | Provider registration, model field preservation, delegation |
| `src/auth.ts`   | OAuth PKCE login + token refresh (verbatim from upstream)    |

## License

MIT. OAuth flow derived from `pi-anthropic-oauth` (MIT, © 2026 Leo Henon).
