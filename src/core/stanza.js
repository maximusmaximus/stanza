// Pure domain engine for Stanza: visual-poetry poster, private Voice Card,
// look/decide/act companion, WCAG proof engine, SVG exporter, and share encoding.

import { hexToRgb } from "./png.js";

export const APP_META = {
  project: "stanza",
  title: "Stanza",
  specRepo: "maximusmaximus/atelier",
  brief: "research/2026-12-20-stanza.md",
  schemaVersion: "1.0.0",
};

export const SIZES = {
  square: { width: 600, height: 600, label: "Square (1:1)" },
  portrait: { width: 600, height: 750, label: "Portrait (4:5)" },
  story: { width: 540, height: 960, label: "Story (9:16)" },
};

export const DEFAULT_VOICE_CARD = {
  tone: "sparse, concrete, observational",
  maxWordsPerLine: 7,
  avoidPhrases: ["timeless", "whispering winds", "echoes of eternity"],
  sampleLines: ["Salt dries pale along the rail", "Two cups cool beside the lamp"],
};

export const PRESETS = [
  {
    id: "starter",
    title: "Harbor Dusk",
    size: "portrait",
    bg: "#121a28",
    accent: "#e8845a",
    fg: "#f4efe6",
    margin: 56,
    fontScale: 1,
    lines: [
      { id: "l1", text: "Sodium lamps stitch the wet pier.", x: 64, y: 120, size: 24, align: "left" },
      { id: "l2", text: "A gull folds into the tide.", x: 64, y: 215, size: 24, align: "left" },
      { id: "l3", text: "We leave the engine warm.", x: 64, y: 310, size: 22, align: "left" },
    ],
    log: [{ kind: "seed", note: "Started from Harbor Dusk preset" }],
  },
  {
    id: "paper",
    title: "Morning Desk",
    size: "square",
    bg: "#f5efe3",
    accent: "#c4492f",
    fg: "#1d222c",
    margin: 52,
    fontScale: 1,
    lines: [
      { id: "l1", text: "Paper holds the window square.", x: 64, y: 130, size: 24, align: "left" },
      { id: "l2", text: "Blue ink cools before noon.", x: 64, y: 225, size: 22, align: "left" },
    ],
    log: [{ kind: "seed", note: "Started from Morning Desk preset" }],
  },
];

function relLuminance([r, g, b]) {
  const f = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(hexA, hexB) {
  const la = relLuminance(hexToRgb(hexA));
  const lb = relLuminance(hexToRgb(hexB));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function lineBox(line, scale = 1) {
  const size = Math.round((line.size || 28) * scale);
  const w = Math.max(40, Math.round(String(line.text || "").length * size * 0.56));
  const h = Math.round(size * 1.28);
  return { x: line.x, y: line.y - size, w, h, size };
}

export function proofPoster(poster) {
  const dim = SIZES[poster.size] || SIZES.portrait;
  const margin = Number(poster.margin ?? 48);
  const scale = Number(poster.fontScale ?? 1);
  const lines = Array.isArray(poster.lines) ? poster.lines : [];
  const ratio = contrastRatio(poster.bg || "#121a28", poster.fg || "#f4efe6");
  const issues = [];

  // 1. Safe area
  let safeOk = true;
  for (const l of lines) {
    const b = lineBox(l, scale);
    if (b.x < margin || b.y < margin || b.x + b.w > dim.width - margin || b.y + b.h > dim.height - margin) {
      safeOk = false;
      issues.push({ rule: "safe_area", lineId: l.id, detail: `Line "${l.text.slice(0, 24)}" crosses ${margin}px safe area.` });
    }
  }
  // 2. Overlap
  let overlapOk = true;
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lineBox(lines[i], scale);
      const b = lineBox(lines[j], scale);
      const hit = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      if (hit) {
        overlapOk = false;
        issues.push({ rule: "no_overlap", lineId: lines[j].id, detail: `"${lines[i].text.slice(0, 14)}" overlaps "${lines[j].text.slice(0, 14)}".` });
      }
    }
  }
  // 3. Contrast bound (WCAG 2.2: >= 4.5:1 normal, >= 3.0:1 large)
  const minSize = lines.length ? Math.min(...lines.map((l) => (l.size || 28) * scale)) : 28;
  const required = minSize >= 24 ? 3.0 : 4.5;
  const contrastOk = ratio >= required;
  if (!contrastOk) {
    issues.push({ rule: "contrast_bound", detail: `Contrast ${ratio.toFixed(2)}:1 is below ${required}:1.` });
  }
  // 4. Reading order (monotonic y)
  let orderOk = true;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].y < lines[i - 1].y) {
      orderOk = false;
      issues.push({ rule: "reading_order", lineId: lines[i].id, detail: `Line ${i + 1} sits above line ${i}.` });
    }
  }
  return {
    passed: safeOk && overlapOk && contrastOk && orderOk,
    contrastRatio: Number(ratio.toFixed(2)),
    rules: {
      safe_area: safeOk,
      no_overlap: overlapOk,
      contrast_bound: contrastOk,
      reading_order: orderOk,
    },
    issues,
  };
}

export function autoFixPoster(poster) {
  const copy = structuredClone(poster);
  const dim = SIZES[copy.size] || SIZES.portrait;
  const margin = Number(copy.margin ?? 52);
  const ratio = contrastRatio(copy.bg || "#121a28", copy.fg || "#f4efe6");
  if (ratio < 4.5) {
    copy.fg = relLuminance(hexToRgb(copy.bg || "#121a28")) > 0.45 ? "#141821" : "#f7f4ed";
  }
  copy.lines = (copy.lines || []).map((l, idx) => {
    const size = Math.min(34, Math.max(20, l.size || 26));
    const maxChars = Math.max(12, Math.floor((dim.width - margin * 2) / (size * 0.56)));
    return {
      ...l,
      x: margin + 8,
      y: margin + 64 + idx * 82,
      size: l.text.length > maxChars ? Math.max(18, Math.floor((dim.width - margin * 2) / (Math.max(1, l.text.length) * 0.58))) : size,
    };
  });
  return copy;
}

const CONCRETE_SUGGESTIONS = [
  "Rain beads on the iron rail.",
  "A kettle ticks through quiet air.",
  "Salt collects inside the seam.",
  "Cedar light leans past the sill.",
];

export function proposeNextMove(poster, voiceCard = DEFAULT_VOICE_CARD, mode = "plan_first") {
  const proof = proofPoster(poster);
  if (!proof.passed) {
    const first = proof.issues[0];
    return {
      mode,
      action: "fix_rule",
      dryRun: true,
      pointAt: first.lineId || null,
      rationale: `Proof flagged ${first.rule}: ${first.detail}`,
      previewPoster: autoFixPoster(poster),
    };
  }
  const avoid = (voiceCard?.avoidPhrases || []).map((p) => p.toLowerCase());
  const used = new Set((poster.lines || []).map((l) => l.text));
  const candidate =
    CONCRETE_SUGGESTIONS.find((s) => !used.has(s) && !avoid.some((a) => s.toLowerCase().includes(a))) ||
    "The shadow turns a quiet inch.";
  const maxWords = Number(voiceCard?.maxWordsPerLine || 7);
  const clipped = candidate.split(/\s+/).slice(0, maxWords).join(" ");
  const nextY = (poster.lines?.length ? poster.lines[poster.lines.length - 1].y : 120) + 84;
  const line = { id: `l${(poster.lines?.length || 0) + 1}`, text: clipped, x: (poster.margin || 52) + 8, y: nextY, size: 26, align: "left" };
  const preview = structuredClone(poster);
  preview.lines = [...(preview.lines || []), line];
  return {
    mode,
    action: mode === "act_first" ? "add_line" : "point_and_add_line",
    dryRun: true,
    pointAt: line.id,
    rationale: `One concrete detail in your voice (${voiceCard?.tone || "plain"}): "${clipped}"`,
    proposedLine: line,
    previewPoster: preview,
  };
}

export function validateRecipe(recipe) {
  const errors = [];
  if (!recipe || typeof recipe !== "object") return { valid: false, errors: ["Recipe must be an object"] };
  if (!recipe.title || typeof recipe.title !== "string" || recipe.title.length > 80) errors.push("title required (<=80 chars)");
  if (!/^#[0-9a-f]{6}$/i.test(String(recipe.bg || ""))) errors.push("bg must be #RRGGBB");
  if (!/^#[0-9a-f]{6}$/i.test(String(recipe.fg || ""))) errors.push("fg must be #RRGGBB");
  if (!Array.isArray(recipe.lines) || recipe.lines.length === 0) errors.push("lines must be a non-empty array");
  return { valid: errors.length === 0, errors };
}

export function stripPrivateFields(recipe) {
  const copy = structuredClone(recipe);
  delete copy.voiceCard; // Never expose private Voice Card in public shares!
  return copy;
}

export function renderPosterSvg(poster) {
  const dim = SIZES[poster.size] || SIZES.portrait;
  const esc = (s) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const margin = Number(poster.margin ?? 52);
  const lines = (poster.lines || []).map((l) =>
    `<text x="${l.x}" y="${l.y}" fill="${esc(poster.fg)}" font-family="Georgia, serif" font-size="${l.size || 26}">${esc(l.text)}</text>`
  ).join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim.width} ${dim.height}" width="${dim.width}" height="${dim.height}">
  <rect width="100%" height="100%" fill="${esc(poster.bg)}" />
  <rect x="${margin - 12}" y="${margin - 12}" width="${dim.width - (margin - 12) * 2}" height="${dim.height - (margin - 12) * 2}" fill="none" stroke="${esc(poster.accent || "#e8845a")}" stroke-opacity="0.45" stroke-width="2" />
  <circle cx="${dim.width - margin - 24}" cy="${dim.height - margin - 24}" r="14" fill="${esc(poster.accent || "#e8845a")}" />
  ${lines}
</svg>`;
}

export function encodeSharePayload(recipe) {
  const clean = stripPrivateFields(recipe);
  const bytes = new TextEncoder().encode(JSON.stringify(clean));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function decodeSharePayload(token) {
  const b64 = String(token || "").replaceAll("-", "+").replaceAll("_", "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return stripPrivateFields(JSON.parse(new TextDecoder().decode(bytes)));
}

export function createPairingCode(nowMs = Date.now(), ttlMs = 15 * 60 * 1000) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  return { code: Array.from(arr, (b) => alphabet[b % alphabet.length]).join(""), createdAt: nowMs, expiresAt: nowMs + ttlMs };
}

export function isPairingActive(session, nowMs = Date.now()) {
  return Boolean(session && !session.ended && typeof session.expiresAt === "number" && nowMs < session.expiresAt);
}
