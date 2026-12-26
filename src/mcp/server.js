import {
  APP_META,
  PRESETS,
  DEFAULT_VOICE_CARD,
  validateRecipe,
  proofPoster,
  proposeNextMove,
  renderPosterSvg,
  encodeSharePayload,
} from "../core/stanza.js";

export function buildTools() {
  return [
    { name: "stanza_info", description: "Return Stanza metadata, endpoints, and proof capabilities.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    { name: "stanza_list_presets", description: "List starter visual-poetry poster presets.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    { name: "stanza_validate_recipe", description: "Validate a .stanza.json poster recipe.", inputSchema: { type: "object", required: ["recipe"], properties: { recipe: { type: "object" } }, additionalProperties: false } },
    { name: "stanza_propose_move", description: "Run the look-decide-act companion to propose the next line or fix as a dry-run ghost preview.", inputSchema: { type: "object", required: ["poster"], properties: { poster: { type: "object" }, voiceCard: { type: "object" }, mode: { type: "string", enum: ["plan_first", "act_first"] } }, additionalProperties: false } },
    { name: "stanza_proof_layout", description: "Check safe_area, no_overlap, contrast_bound, and reading_order invariants on a poster.", inputSchema: { type: "object", required: ["poster"], properties: { poster: { type: "object" } }, additionalProperties: false } },
    { name: "stanza_outline_svg", description: "Render a portable SVG poster without a browser.", inputSchema: { type: "object", required: ["poster"], properties: { poster: { type: "object" } }, additionalProperties: false } },
    { name: "stanza_create_draft", description: "Encode a public remixable draft share URL (private voiceCard stripped, actor_kind=agent).", inputSchema: { type: "object", required: ["recipe"], properties: { recipe: { type: "object" } }, additionalProperties: false } },
    { name: "stanza_export_spec", description: "Export a starter .stanza.json bundle.", inputSchema: { type: "object", properties: { presetId: { type: "string" } }, additionalProperties: false } },
  ];
}

export async function handleMcpRpc(body, { baseUrl = "https://stanza.maxinfeld-artshow.workers.dev" } = {}) {
  const id = body?.id ?? null;
  const method = body?.method;
  const params = body?.params || {};
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const err = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

  if (method === "initialize") {
    return ok({ protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "stanza", version: APP_META.schemaVersion } });
  }
  if (method === "notifications/initialized") return ok({});
  if (method === "tools/list") return ok({ tools: buildTools() });
  if (method === "tools/call") {
    const args = params.arguments || {};
    const wrap = (payload) => ok({
      content: [{ type: "text", text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2) }],
      structuredContent: typeof payload === "string" ? { svg: payload } : payload,
    });
    if (params.name === "stanza_info") return wrap({ ...APP_META, mcpUrl: `${baseUrl}/mcp`, llmsUrl: `${baseUrl}/llms.txt`, actorKind: "agent" });
    if (params.name === "stanza_list_presets") return wrap({ presets: PRESETS });
    if (params.name === "stanza_validate_recipe") return wrap(validateRecipe(args.recipe));
    if (params.name === "stanza_propose_move") return wrap(proposeNextMove(args.poster, args.voiceCard || DEFAULT_VOICE_CARD, args.mode || "plan_first"));
    if (params.name === "stanza_proof_layout") return wrap(proofPoster(args.poster));
    if (params.name === "stanza_outline_svg") {
      const check = validateRecipe(args.poster);
      if (!check.valid) return err(-32602, check.errors.join("; "));
      return wrap(renderPosterSvg(args.poster));
    }
    if (params.name === "stanza_create_draft") {
      const check = validateRecipe(args.recipe);
      if (!check.valid) return err(-32602, check.errors.join("; "));
      const token = encodeSharePayload(args.recipe);
      return wrap({ actorKind: "agent", draftToken: token, shareUrl: `${baseUrl}/s/starter?d=${token}`, ogUrl: `${baseUrl}/og/starter.png?d=${token}` });
    }
    if (params.name === "stanza_export_spec") {
      const preset = PRESETS.find((p) => p.id === args.presetId) || PRESETS[0];
      return wrap({ schemaVersion: APP_META.schemaVersion, actorKind: "agent", poster: preset });
    }
    return err(-32601, `Unknown tool: ${params.name}`);
  }
  return err(-32601, `Unsupported method: ${method}`);
}
