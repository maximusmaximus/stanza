# Stanza

> Visual-poetry and typographic-poster studio with a look-decide-act companion, private Voice Card, and live layout proof engine.

Built from [`maximusmaximus/atelier`](https://github.com/maximusmaximus/atelier) brief [`research/2026-12-20-stanza.md`](https://github.com/maximusmaximus/atelier/blob/main/research/2026-12-20-stanza.md).

- **Live App (Cloudflare):** https://stanza.maxinfeld-artshow.workers.dev
- **GitHub Pages Demo:** https://maximusmaximus.github.io/stanza/
- **MCP Endpoint:** https://stanza.maxinfeld-artshow.workers.dev/mcp
- **Agent Handbook:** https://stanza.maxinfeld-artshow.workers.dev/llms.txt

## Inspired by

Ideas only. No code is copied from these repositories.

| Repository | License | Idea taken |
| --- | --- | --- |
| [TianyuCodings/NanoSkydive](https://github.com/TianyuCodings/NanoSkydive) | MIT License | Look, decide, act companion loop with dry-run ghost previews and pointer highlights. |
| [deonmenezes/hinge-skillAll](https://github.com/deonmenezes/hinge-skillAll) | No license found (ideas rebuilt from public description only) | Private Voice Card preferences (tone, line length, avoided phrases) leaving final choice to the person. |
| [builtin-pb/Lachesis](https://github.com/builtin-pb/Lachesis) | Apache-2.0 | Proof-style layout check verifying safe area, overlap, contrast bound, and reading order invariants. |

## For Humans

Open the [Live App](https://stanza.maxinfeld-artshow.workers.dev) or the [GitHub Pages Demo](https://maximusmaximus.github.io/stanza/):
- Edit your private **Voice Card** (stays strictly in browser storage, never shared).
- Click **Propose Move** to preview a ghost suggestion, then **Accept** or **Decline**.
- Review all four invariants in the **Proof Panel** and click **Auto-Fix Flagged Rules** anytime.
- Export SVG, PNG, or `.stanza.json`, or copy a remixable share URL.

### Local development & verification

```sh
npm install
npm run check
npm run dev
```

## For AI Agents (MCP & CLI)

### Antigravity / Gemini CLI / Cursor / Claude Desktop

```json
{
  "mcpServers": {
    "stanza": { "httpUrl": "https://stanza.maxinfeld-artshow.workers.dev/mcp" }
  }
}
```

### Offline stdio MCP & smoke check

```sh
node scripts/mcp-stdio.mjs
node scripts/smoke.mjs https://stanza.maxinfeld-artshow.workers.dev https://maximusmaximus.github.io/stanza/
```

### Tailored MCP Tools

- `stanza_propose_move` — dry-run ghost proposal in the user's voice.
- `stanza_proof_layout` — check `safe_area`, `no_overlap`, `contrast_bound`, and `reading_order`.
- `stanza_outline_svg` — export clean vector SVG without a browser.
- Plus `stanza_info`, `stanza_list_presets`, `stanza_validate_recipe`, `stanza_create_draft`, `stanza_export_spec`.

## License

MIT — see [LICENSE](LICENSE).
