import assert from "node:assert/strict";
import test from "node:test";
import { PRESETS, proofPoster, autoFixPoster, proposeNextMove, stripPrivateFields, encodeSharePayload, decodeSharePayload, renderPosterSvg } from "../../src/core/stanza.js";
import { handleMcpRpc } from "../../src/mcp/server.js";
import { handleRequest } from "../../src/worker/index.js";

test("starter presets pass all 4 proof invariants", () => {
  for (const p of PRESETS) {
    const res = proofPoster(p);
    assert.equal(res.passed, true, JSON.stringify(res));
  }
});

test("proof flags overlap and contrast violations and autoFix repairs them", () => {
  const broken = {
    ...PRESETS[0],
    bg: "#ffffff",
    fg: "#f0f0f0",
    lines: [
      { id: "a", text: "Line one", x: 60, y: 120, size: 28 },
      { id: "b", text: "Line two", x: 60, y: 122, size: 28 },
    ],
  };
  const bad = proofPoster(broken);
  assert.equal(bad.passed, false);
  assert.equal(bad.rules.no_overlap, false);
  assert.equal(bad.rules.contrast_bound, false);
  const fixed = proofPoster(autoFixPoster(broken));
  assert.equal(fixed.passed, true, JSON.stringify(fixed));
});

test("voiceCard is stripped from shared payloads", () => {
  const withVoice = { ...PRESETS[0], voiceCard: { tone: "secret" } };
  assert.equal("voiceCard" in stripPrivateFields(withVoice), false);
  const round = decodeSharePayload(encodeSharePayload(withVoice));
  assert.equal("voiceCard" in round, false);
});

test("companion proposes non-avoided dry-run move and SVG exports cleanly", () => {
  const move = proposeNextMove(PRESETS[0], { tone: "plain", maxWordsPerLine: 6, avoidPhrases: ["Rain beads"] }, "plan_first");
  assert.equal(move.dryRun, true);
  assert.ok(!move.proposedLine.text.includes("Rain beads"));
  assert.match(renderPosterSvg(PRESETS[0]), /<svg/);
});

test("MCP tools and Worker OG 1200x630 PNG pass", async () => {
  const list = await handleMcpRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  assert.ok(list.result.tools.some((t) => t.name === "stanza_proof_layout"));
  const og = await handleRequest(new Request("https://stanza.test/og/starter.png"));
  assert.equal(og.status, 200);
  const buf = Buffer.from(await og.arrayBuffer());
  assert.equal(buf[0], 0x89);
  assert.equal(buf.readUInt32BE(16), 1200);
  assert.equal(buf.readUInt32BE(20), 630);
});
