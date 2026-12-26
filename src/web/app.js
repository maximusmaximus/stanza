import {
  PRESETS,
  SIZES,
  DEFAULT_VOICE_CARD,
  proofPoster,
  autoFixPoster,
  proposeNextMove,
  renderPosterSvg,
  encodeSharePayload,
  decodeSharePayload,
  validateRecipe,
  stripPrivateFields,
} from "../core/stanza.js";

const loader = document.getElementById("boot-loader");
const canvas = document.getElementById("poster-canvas");
const ctx = canvas.getContext("2d");
const proofList = document.getElementById("proof-list");
const proposalText = document.getElementById("proposal-text");
const acceptBtn = document.getElementById("accept-btn");
const declineBtn = document.getElementById("decline-btn");
const statusEl = document.getElementById("status");
const pagesBanner = document.getElementById("pages-banner");

if (location.hostname.endsWith(".github.io")) pagesBanner.hidden = false;

let poster = structuredClone(PRESETS[0]);
let voiceCard = structuredClone(DEFAULT_VOICE_CARD);
let showGuides = false;
let pendingProposal = null;

// Restore local draft or remix payload from URL ?d=
const params = new URLSearchParams(location.search);
if (params.get("d")) {
  try {
    const remixed = decodeSharePayload(params.get("d"));
    if (validateRecipe(remixed).valid) {
      poster = remixed;
      statusEl.textContent = "Remixed shared poster into your local draft.";
    }
  } catch {}
} else {
  try {
    const saved = JSON.parse(localStorage.getItem("stanza_draft") || "null");
    if (saved?.poster && validateRecipe(saved.poster).valid) poster = saved.poster;
    if (saved?.voiceCard) voiceCard = saved.voiceCard;
  } catch {}
}

function saveLocal() {
  try {
    localStorage.setItem("stanza_draft", JSON.stringify({ poster, voiceCard }));
  } catch {}
}

function renderProof() {
  const proof = proofPoster(poster);
  proofList.innerHTML = Object.entries(proof.rules)
    .map(([rule, ok]) => `<li><span>${rule.replaceAll("_", " ")}</span><span class="${ok ? "ok" : "fail"}">${ok ? "Pass" : "Flag"}</span></li>`)
    .join("");
}

function draw() {
  const dim = SIZES[poster.size] || SIZES.portrait;
  canvas.width = dim.width;
  canvas.height = dim.height;
  ctx.fillStyle = poster.bg;
  ctx.fillRect(0, 0, dim.width, dim.height);
  const m = Number(poster.margin || 52);
  ctx.strokeStyle = poster.accent || "#e8845a";
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.strokeRect(m - 12, m - 12, dim.width - (m - 12) * 2, dim.height - (m - 12) * 2);
  ctx.globalAlpha = 1;
  if (showGuides) {
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "#60a5fa";
    ctx.strokeRect(m, m, dim.width - m * 2, dim.height - m * 2);
    ctx.setLineDash([]);
  }
  ctx.fillStyle = poster.fg;
  for (const l of poster.lines || []) {
    ctx.font = `${l.size || 26}px Georgia, serif`;
    ctx.fillText(l.text, l.x, l.y);
  }
  // Ghost preview from look-decide-act companion
  if (pendingProposal?.proposedLine) {
    const g = pendingProposal.proposedLine;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = poster.accent;
    ctx.strokeRect(g.x - 4, g.y - g.size, Math.min(dim.width - g.x - 16, g.text.length * g.size * 0.56), g.size * 1.25);
    ctx.font = `italic ${g.size}px Georgia, serif`;
    ctx.fillStyle = poster.accent;
    ctx.fillText(g.text, g.x, g.y);
    ctx.restore();
  }
  ctx.fillStyle = poster.accent || "#e8845a";
  ctx.beginPath();
  ctx.arc(dim.width - m - 24, dim.height - m - 24, 14, 0, Math.PI * 2);
  ctx.fill();
  renderProof();
}

document.getElementById("tone-input").value = voiceCard.tone;
document.getElementById("avoid-input").value = (voiceCard.avoidPhrases || []).join(", ");
document.getElementById("size-select").value = poster.size;

document.getElementById("preset-select").addEventListener("change", (e) => {
  const chosen = PRESETS.find((p) => p.id === e.target.value);
  if (chosen) { poster = structuredClone(chosen); pendingProposal = null; saveLocal(); draw(); }
});
document.getElementById("size-select").addEventListener("change", (e) => {
  poster.size = e.target.value; saveLocal(); draw();
});
document.getElementById("guide-btn").addEventListener("click", () => { showGuides = !showGuides; draw(); });
document.getElementById("tone-input").addEventListener("input", (e) => { voiceCard.tone = e.target.value; saveLocal(); });
document.getElementById("avoid-input").addEventListener("input", (e) => {
  voiceCard.avoidPhrases = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); saveLocal();
});
document.getElementById("add-line-btn").addEventListener("click", () => {
  const inp = document.getElementById("line-input");
  const text = inp.value.trim();
  if (!text) return;
  const y = (poster.lines?.length ? poster.lines[poster.lines.length - 1].y : 120) + 80;
  poster.lines.push({ id: `l${poster.lines.length + 1}`, text, x: (poster.margin || 52) + 8, y, size: 24, align: "left" });
  poster.log.push({ kind: "manual", text });
  inp.value = "";
  saveLocal(); draw();
});
document.getElementById("propose-btn").addEventListener("click", () => {
  const mode = document.getElementById("mode-select").value;
  pendingProposal = proposeNextMove(poster, voiceCard, mode);
  proposalText.textContent = pendingProposal.rationale;
  acceptBtn.disabled = false;
  declineBtn.disabled = false;
  draw();
});
acceptBtn.addEventListener("click", () => {
  if (!pendingProposal) return;
  poster = pendingProposal.previewPoster;
  poster.log = [...(poster.log || []), { kind: "accept", rationale: pendingProposal.rationale }];
  pendingProposal = null;
  acceptBtn.disabled = true; declineBtn.disabled = true;
  proposalText.textContent = "Accepted move into your poster.";
  saveLocal(); draw();
});
declineBtn.addEventListener("click", () => {
  pendingProposal = null;
  acceptBtn.disabled = true; declineBtn.disabled = true;
  proposalText.textContent = "Declined — poster unchanged.";
  draw();
});
document.getElementById("fix-btn").addEventListener("click", () => {
  poster = autoFixPoster(poster);
  statusEl.textContent = "Auto-fixed all flagged layout rules.";
  saveLocal(); draw();
});
document.getElementById("svg-btn").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([renderPosterSvg(poster)], { type: "image/svg+xml" }));
  a.download = `${poster.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "stanza"}.svg`;
  a.click();
});
document.getElementById("png-btn").addEventListener("click", () => {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "stanza-poster.png";
    a.click();
  }, "image/png");
});
document.getElementById("json-btn").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(stripPrivateFields(poster), null, 2)], { type: "application/json" }));
  a.download = "poster.stanza.json";
  a.click();
});
document.getElementById("share-btn").addEventListener("click", async () => {
  const origin = location.hostname.endsWith(".github.io") ? "https://stanza.maxinfeld-artshow.workers.dev" : location.origin;
  const shareUrl = `${origin}/s/starter?d=${encodeSharePayload(poster)}`;
  try { await navigator.clipboard.writeText(shareUrl); } catch {}
  statusEl.textContent = `Share link (Voice Card stripped): ${shareUrl}`;
});
document.getElementById("pair-btn").addEventListener("click", async () => {
  if (location.hostname.endsWith(".github.io")) {
    statusEl.textContent = "Phone pairing requires the full Cloudflare deployment.";
    return;
  }
  const res = await fetch("/api/v1/pairing", { method: "POST" });
  const data = await res.json();
  statusEl.textContent = `Pairing code: ${data.code} (expires in 15m)`;
});

document.querySelectorAll(".info-btn").forEach((btn) => {
  const panel = document.getElementById(btn.getAttribute("aria-controls"));
  btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    panel.hidden = open;
  });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll(".info-btn").forEach((b) => {
      b.setAttribute("aria-expanded", "false");
      document.getElementById(b.getAttribute("aria-controls")).hidden = true;
    });
  }
});

draw();
setTimeout(() => loader.classList.add("hidden"), 250);
