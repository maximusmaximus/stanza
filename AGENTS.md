# AGENTS.md — Stanza

Visual-poetry & typographic-poster studio built from [`maximusmaximus/atelier`](https://github.com/maximusmaximus/atelier).

## Commands
- `npm run check` — hygiene, unit tests, Vite build, 200 KB gzip bundle budget.
- `npm run mcp:stdio` — zero-dep offline stdio MCP server.
- `npm run smoke -- <worker-url> <pages-url>` — live smoke checks.

## Guardrails
- Private `voiceCard` MUST be stripped in `src/core/stanza.js:stripPrivateFields` before share encoding.
- Keep all 4 proof invariants intact (`src/core/stanza.js:proofPoster`). Never skip or weaken tests.
