import { classifyActor } from "../core/actor.js";
import { createCanvasBuffer, fillRect, fillCircle, hexToRgb, encodePng } from "../core/png.js";
import { APP_META, PRESETS, proofPoster, decodeSharePayload, validateRecipe, stripPrivateFields, createPairingCode, isPairingActive } from "../core/stanza.js";
import { buildTools, handleMcpRpc } from "../mcp/server.js";
import { verifyGoogleIdToken, recordUsage } from "./auth.js";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, x-atelier-actor, x-agent-client, authorization",
};
const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export class PairingRoom {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const url = new URL(request.url);
    if (request.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const meta = (await this.state.storage.get("session")) || createPairingCode();
      if (!isPairingActive(meta)) return new Response("Pairing session expired", { status: 410 });
      await this.state.storage.put("session", meta);
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname.endsWith("/end") && request.method === "POST") {
      const meta = (await this.state.storage.get("session")) || {};
      meta.ended = true;
      await this.state.storage.put("session", meta);
      for (const ws of this.state.getWebSockets()) { try { ws.close(1000, "ended"); } catch {} }
      return new Response(JSON.stringify({ ok: true, ended: true }), { headers: { "content-type": "application/json" } });
    }
    return new Response(JSON.stringify({ active: isPairingActive(await this.state.storage.get("session")) }), { headers: { "content-type": "application/json" } });
  }
  async webSocketMessage(ws, message) {
    for (const peer of this.state.getWebSockets()) { if (peer !== ws) { try { peer.send(message); } catch {} } }
  }
  async webSocketClose() {}
}

export async function renderStanzaOgPng(poster) {
  const proof = proofPoster(poster);
  const bg = hexToRgb(poster.bg, [18, 26, 40]);
  const fg = hexToRgb(poster.fg, [244, 239, 230]);
  const accent = hexToRgb(poster.accent, [232, 132, 90]);
  const buf = createCanvasBuffer(1200, 630, [Math.max(8, bg[0] - 8), Math.max(8, bg[1] - 8), Math.max(8, bg[2] - 8)]);
  // Left poster mockup reflecting real line positions & lengths
  fillRect(buf, 60, 45, 440, 540, bg, 1);
  fillRect(buf, 88, 73, 384, 484, accent, 0.25);
  fillRect(buf, 92, 77, 376, 476, bg, 1);
  (poster.lines || []).slice(0, 6).forEach((l, idx) => {
    const w = Math.min(320, Math.max(80, String(l.text || "").length * 10));
    fillRect(buf, 114, 128 + idx * 62, w, 18, fg, idx === 0 ? 0.95 : 0.72);
  });
  fillCircle(buf, 430, 515, 16, accent, 1);
  // Right info card
  fillRect(buf, 560, 45, 580, 540, [Math.min(255, bg[0] + 18), Math.min(255, bg[1] + 18), Math.min(255, bg[2] + 22)], 1);
  // Title bars + Proof badge
  fillRect(buf, 610, 130, 360, 26, fg, 0.95);
  fillRect(buf, 610, 184, 280, 14, fg, 0.55);
  fillRect(buf, 610, 224, 240, 14, fg, 0.45);
  fillRect(buf, 610, 300, 190, 46, proof.passed ? [34, 197, 94] : [249, 115, 22], 0.92);
  // Stanza 4-line mark bottom-right
  [120, 96, 72, 48].forEach((w, i) => fillRect(buf, 950, 460 + i * 20, w, 6, accent, 0.95));
  fillCircle(buf, 1014, 523, 4, fg, 1);
  return encodePng(buf);
}

function llmsTxt(baseUrl, env) {
  return [
    `# Stanza`,
    "",
    `Visual-poetry and typographic-poster studio built from https://github.com/maximusmaximus/atelier (${APP_META.brief}).`,
    "",
    `- **Live App:** ${baseUrl}`,
    `- **GitHub Pages Demo:** ${env.PAGES_URL || "https://maximusmaximus.github.io/stanza/"}`,
    `- **MCP Endpoint:** ${baseUrl}/mcp (Streamable HTTP, JSON-RPC 2.0)`,
    `- **Discovery:** ${baseUrl}/.well-known/mcp.json`,
    `- **OG Image:** ${baseUrl}/og/<id>.png (1200x630 PNG)`,
    "",
    "## MCP Tools",
    "",
    ...buildTools().map((t) => `- \`${t.name}\`: ${t.description}`),
    "",
  ].join("\n");
}

function legalHtml(kind) {
  const isPrivacy = kind === "privacy";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${isPrivacy ? "Privacy" : "Terms"} — Stanza</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:72ch;margin:2rem auto;padding:0 1rem;background:#101521;color:#eef2ff}a{color:#8cb4ff}</style></head><body><main><h1>${isPrivacy ? "Privacy & Cookies" : "Terms of Use"} — Stanza</h1>${isPrivacy ? `<p>Drafts, imported photos, and your private <strong>Voice Card</strong> stay strictly in your browser (IndexedDB / localStorage). The Voice Card is <strong>never</strong> included in public share links.</p><p>Optional Google Login stores only Google subject ID, display name, email, and avatar URL for cloud sync. Essential session cookies only after sign-in; zero ad or tracking cookies.</p><p>Camera, motion, and microphone inputs are opt-in and processed locally. Explicit agent signals (<code>/mcp</code>, <code>X-Atelier-Actor: agent</code>, <code>Accept: text/markdown</code>) tag aggregate <code>actor_kind</code> counters; human browsers are never fingerprinted.</p><p>Anonymous Web Vitals and error counts respect Do Not Track and Global Privacy Control.</p>` : `<p>You own the poems and posters you create in Stanza. Shared links are public and remixable without exposing your private Voice Card. MIT license.</p>`}<p><a href="/">Back to Stanza</a></p></main></body></html>`;
}

export async function handleRequest(request, env = {}) {
  const url = new URL(request.url);
  const baseUrl = `${url.protocol}//${url.host}`;
  const actor = classifyActor(request, url);
  const headers = { ...CORS, "x-atelier-detected-actor": actor };

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (url.pathname === "/healthz") return new Response(JSON.stringify({ ok: true, app: "stanza", actor, bindings: { db: Boolean(env.DB), r2: Boolean(env.MEDIA), kv: Boolean(env.KV), do: Boolean(env.PAIRING_ROOM) } }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
  if (url.pathname === "/api/v1/auth/verify" && request.method === "POST") {
    const body = await request.json().catch(() => ({}));
    const out = await verifyGoogleIdToken(body.idToken, env.GOOGLE_CLIENT_ID);
    return new Response(JSON.stringify(out), { status: out.ok ? 200 : (out.configured ? 401 : 501), headers: { ...headers, "content-type": "application/json" } });
  }
  if (url.pathname === "/api/v1/stats") {
    let rows = [];
    if (env.DB) {
      try { const res = await env.DB.prepare("SELECT day, actor_kind, event, count FROM usage_counters ORDER BY day DESC LIMIT 50").all(); rows = res.results || []; } catch {}
    }
    return new Response(JSON.stringify({ app: "stanza", dbConfigured: Boolean(env.DB), rows }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
  }
  if (url.pathname === "/privacy") return new Response(legalHtml("privacy"), { status: 200, headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
  if (url.pathname === "/terms") return new Response(legalHtml("terms"), { status: 200, headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
  if (url.pathname === "/llms.txt") return new Response(llmsTxt(baseUrl, env), { status: 200, headers: { ...headers, "content-type": "text/markdown; charset=utf-8" } });
  if (url.pathname === "/.well-known/mcp.json") {
    return new Response(JSON.stringify({ name: "stanza", version: APP_META.schemaVersion, transport: "streamable-http", endpoint: `${baseUrl}/mcp`, tools: buildTools().map((t) => ({ name: t.name, description: t.description })) }, null, 2), { status: 200, headers: { ...headers, "content-type": "application/json" } });
  }
  if (url.pathname === "/mcp") {
    if (request.method === "GET") return new Response(JSON.stringify({ endpoint: `${baseUrl}/mcp`, tools: buildTools().map((t) => t.name) }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers });
    await recordUsage(env, actor, "mcp_call");
    try {
      const result = await handleMcpRpc(await request.json(), { baseUrl });
      return new Response(JSON.stringify(result), { status: 200, headers: { ...headers, "content-type": "application/json" } });
    } catch (e) {
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: String(e.message || e) } }), { status: 400, headers: { ...headers, "content-type": "application/json" } });
    }
  }
  if (url.pathname === "/api/v1/pairing" && request.method === "POST") {
    const s = createPairingCode();
    return new Response(JSON.stringify({ ...s, wsPath: `/ws/pair/${s.code}` }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
  }
  if (url.pathname.startsWith("/ws/pair/") && env.PAIRING_ROOM) {
    const code = url.pathname.slice("/ws/pair/".length).toUpperCase();
    return env.PAIRING_ROOM.get(env.PAIRING_ROOM.idFromName(code)).fetch(request);
  }
  let poster = PRESETS[0];
  const encoded = url.searchParams.get("d");
  if (encoded) {
    try {
      const parsed = stripPrivateFields(decodeSharePayload(encoded));
      if (validateRecipe(parsed).valid) poster = parsed;
    } catch {}
  }
  if (url.pathname.startsWith("/og/") && url.pathname.endsWith(".png")) {
    const png = await renderStanzaOgPng(poster);
    return new Response(png, { status: 200, headers: { ...headers, "content-type": "image/png", "cache-control": "public, max-age=300" } });
  }
  if (url.pathname.startsWith("/s/")) {
    const id = url.pathname.slice(3).replace(/\/$/, "") || "starter";
    const proof = proofPoster(poster);
    const accept = (request.headers.get("accept") || "").toLowerCase();
    if (accept.includes("application/json") && !accept.includes("text/html")) {
      return new Response(JSON.stringify({ id, actor, poster: stripPrivateFields(poster), proof, ogImage: `${baseUrl}/og/${id}.png` }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
    }
    if (accept.includes("text/markdown")) {
      const lines = (poster.lines || []).map((l) => `> ${l.text}`).join("\n");
      return new Response(`# ${poster.title}\n\n${lines}\n\n- Proof passed: ${proof.passed} (contrast ${proof.contrastRatio}:1)\n- OG: ${baseUrl}/og/${id}.png\n- MCP: ${baseUrl}/mcp\n`, { status: 200, headers: { ...headers, "content-type": "text/markdown; charset=utf-8" } });
    }
    const qs = encoded ? `?d=${encodeURIComponent(encoded)}` : "";
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>${esc(poster.title)} — Stanza</title><meta property="og:title" content="${esc(poster.title)} — Stanza"/><meta property="og:description" content="${esc((poster.lines?.[0]?.text) || "Visual-poetry poster in Stanza")}"/><meta property="og:image" content="${esc(`${baseUrl}/og/${id}.png${qs}`)}"/><meta property="og:url" content="${esc(`${baseUrl}/s/${id}${qs}`)}"/><meta name="twitter:card" content="summary_large_image"/><link rel="mcp" href="/mcp"/><link rel="alternate" type="text/markdown" href="/llms.txt"/><style>body{font:16px/1.6 system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;background:#0f1420;color:#eef2ff}img{width:100%;height:auto;border-radius:12px}a.btn{display:inline-block;padding:.75rem 1.2rem;background:#e8845a;color:#111;font-weight:700;text-decoration:none;border-radius:8px;min-height:44px;box-sizing:border-box}</style></head><body><main><h1>${esc(poster.title)}</h1><img src="${esc(`${baseUrl}/og/${id}.png${qs}`)}" width="1200" height="630" alt="${esc(poster.title)}"/><p>Proof: <strong>${proof.passed ? "Passed" : "Needs review"}</strong> (${proof.contrastRatio}:1 contrast)</p><p><a class="btn" href="/${qs}">Remix in Stanza</a></p><p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/llms.txt">llms.txt</a></p></main></body></html>`, { status: 200, headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
  }
  if (url.pathname === "/") {
    const accept = (request.headers.get("accept") || "").toLowerCase();
    if (accept.includes("text/markdown")) return new Response(llmsTxt(baseUrl, env), { status: 200, headers: { ...headers, "content-type": "text/markdown; charset=utf-8" } });
    if (accept.includes("application/json") && !accept.includes("text/html")) return new Response(JSON.stringify({ ...APP_META, actor, mcpUrl: `${baseUrl}/mcp`, presets: PRESETS }), { status: 200, headers: { ...headers, "content-type": "application/json" } });
  }
  if (env.ASSETS) return env.ASSETS.fetch(request);
  return new Response("Not Found", { status: 404, headers });
}

export default { fetch(request, env) { return handleRequest(request, env); } };
