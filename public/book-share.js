import * as bookConfig from "./book-config.js";
import { $, assetURL, dialog, esc, run, toast } from "./book-ui.js";
import { stickerArt } from "./book-stickers.js";

const { defaults, numberAR, moneyParts, currencyLabels } = bookConfig;

const FALLBACK_REACTIONS = {
  heart: { symbol: "♥", label: "حب وشكر" },
  crown: { symbol: "♛", label: "فخر واعتزاز" },
  star:  { symbol: "✦", label: "ذكرى مميّزة" },
  dua:   { symbol: "✿", label: "دعوة من القلب" }
};

const FONT_FAMILIES = {
  naskh:    '"Grad Amiri","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif',
  modern:   '"Grad Cairo","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif',
  classic:  '"Grad Messiri","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif',
  free:     '"Grad Ruqaa","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif',
  kufi:     '"Grad Kufi","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif',
  bold:     '"Grad Lalezar","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif',
  playful:  '"Grad Marhey","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,sans-serif',
  royal:    '"Grad Rakkas","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif',
  nastaliq: '"Grad Gulzar","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif',
  vibes:    '"Grad Vibes","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,serif'
};

const FONT_LOAD_NAMES = {
  naskh: "Grad Amiri",
  modern: "Grad Cairo",
  classic: "Grad Messiri",
  free: "Grad Ruqaa",
  kufi: "Grad Kufi",
  bold: "Grad Lalezar",
  playful: "Grad Marhey",
  royal: "Grad Rakkas",
  nastaliq: "Grad Gulzar",
  vibes: "Grad Vibes"
};

const HEX_RE = /^#([0-9a-f]{6})$/i;
let activePreviewUrl = null;

function parseHex(hex, fallback = "#692736") {
  const m = HEX_RE.exec(String(hex || "").trim()) || HEX_RE.exec(fallback);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luma(hex) {
  const [r, g, b] = parseHex(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function mixHex(a, b, t) {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const ch = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return "#" + ch(r1, r2) + ch(g1, g2) + ch(b1, b2);
}

function sanitizeHex(val, fallback) {
  return HEX_RE.test(String(val || "").trim()) ? String(val).trim() : fallback;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlourish(ctx, cx, cy, halfWidth, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, cy);
  ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy);
  ctx.lineTo(cx + halfWidth, cy);
  ctx.stroke();
  drawStar(ctx, cx, cy, 11, 4, color);
  ctx.restore();
}

function wrapParagraphs(ctx, text, maxWidth) {
  const paragraphs = String(text ?? "").split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const candidate = current ? current + " " + word : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break a single token wider than maxWidth
        let chunk = "";
        for (const ch of word) {
          if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

function drawCenteredText(ctx, text, cx, y, { maxWidth, size, minSize = 24, maxLines = 2, weight = "700", family, color, lineHeight = 1.35 }) {
  let fs = size;
  let lines = [];
  while (fs >= minSize) {
    ctx.font = `${weight} ${fs}px ${family}`;
    lines = wrapParagraphs(ctx, text, maxWidth).filter(Boolean);
    if (lines.length <= maxLines) break;
    fs -= 3;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  }
  ctx.save();
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  const step = fs * lineHeight;
  const startY = y - ((lines.length - 1) * step) / 2;
  lines.forEach((line, i) => ctx.fillText(line, cx, startY + i * step, maxWidth));
  ctx.restore();
  return lines.length * step;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });
}

async function loadSvgAsImage(svgMarkup, size = 256) {
  let svg = svgMarkup;
  if (!/xmlns=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/\bwidth=/.test(svg)) svg = svg.replace("<svg", `<svg width="${size}" height="${size}"`);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadStickerImage(key) {
  const markup = stickerArt(key);
  if (!markup) return null;
  if (markup.startsWith("<img")) {
    const srcMatch = markup.match(/\bsrc="([^"]+)"/);
    if (!srcMatch) return null;
    try {
      const img = await loadImage(srcMatch[1]);
      return { img, isRose: key === "rose3d" };
    } catch {
      return null;
    }
  }
  if (markup.startsWith("<svg")) {
    try {
      const img = await loadSvgAsImage(markup, 256);
      return { img, isRose: false };
    } catch {
      return null;
    }
  }
  return null;
}

async function loadCurrencyImage(value, cache) {
  const key = String(value);
  if (cache.has(key)) return cache.get(key);
  const isNote = Number(key) >= 1000;
  const primary = assetURL("/assets/currency/" + key + ".webp" + (isNote ? "?v=circulated" : ""));
  const fallback = assetURL("/assets/currency/" + key + ".webp");
  let img = null;
  try {
    img = await loadImage(primary);
  } catch {
    if (fallback !== primary) {
      try { img = await loadImage(fallback); } catch {}
    }
  }
  cache.set(key, img);
  return img;
}

async function loadOptionalTape() {
  try { return await loadImage(assetURL("/assets/materials/mounting-tape.webp")); }
  catch { return null; }
}

async function ensureStoryFonts(items, cfg) {
  const names = new Set(["Grad Amiri", "Grad Messiri"]);
  if (FONT_LOAD_NAMES[cfg.coverFont]) names.add(FONT_LOAD_NAMES[cfg.coverFont]);
  if (FONT_LOAD_NAMES[cfg.nameFont]) names.add(FONT_LOAD_NAMES[cfg.nameFont]);
  for (const item of items) {
    if (item.type === "text" && FONT_LOAD_NAMES[item.font]) names.add(FONT_LOAD_NAMES[item.font]);
  }
  try {
    const loaders = [
      ...[...names].map(n => document.fonts?.load?.(`400 48px "${n}"`, "ألف مبروك التخرج")),
      ...[...names].map(n => document.fonts?.load?.(`700 48px "${n}"`, "ألف مبروك التخرج")),
      document.fonts?.ready
    ].filter(Boolean);
    await Promise.race([
      Promise.allSettled(loaders),
      new Promise(r => setTimeout(r, 1500))
    ]);
  } catch {}
}

function resolveItems(page, cfg) {
  const raw = Array.isArray(page.items) ? page.items : [];
  const approvedGift = page.gift?.status === "approved" && Number.isSafeInteger(page.gift?.fils) && page.gift.fils > 0;
  const list = raw.filter(i => {
    if (!i || typeof i !== "object") return false;
    if (i.type === "souvenir" && cfg.giftsEnabled !== false) return false;
    if (i.type === "gift" && !approvedGift) return false;
    return true;
  });
  if (approvedGift && !list.some(i => i.type === "gift")) {
    list.push({ id: "gift-auto", type: "gift", x: 73, y: 73, size: 1, angle: 0 });
  }
  return list;
}

function drawTextItem(ctx, item, paperW, cqw) {
  const fontKey = Object.hasOwn(FONT_FAMILIES, item.font) ? item.font : "naskh";
  const family = FONT_FAMILIES[fontKey];
  const color = sanitizeHex(item.color, "#4b2630");
  const fs = 6 * cqw;
  const lineH = fontKey === "nastaliq" ? 2.05 : (fontKey === "free" || fontKey === "vibes") ? 1.62 : 1.42;
  const maxWidth = 0.75 * paperW;

  ctx.save();
  ctx.font = `400 ${fs}px ${family}`;
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;

  const lines = wrapParagraphs(ctx, item.value, maxWidth);
  const step = fs * lineH;
  const startY = -((lines.length - 1) * step) / 2;
  lines.forEach((line, idx) => {
    if (line) ctx.fillText(line, 0, startY + idx * step);
  });
  ctx.restore();
}

function drawInkItem(ctx, item, paperW) {
  if (!Array.isArray(item.lines) || !item.lines.length) return;
  const inkW = 0.42 * paperW;
  const inkH = inkW * (180 / 400);
  const sx = inkW / 400;
  const sy = inkH / 180;

  ctx.save();
  ctx.translate(-inkW / 2, -inkH / 2);
  ctx.strokeStyle = "#27234b";
  ctx.lineWidth = 3.2 * sx;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const line of item.lines) {
    if (!Array.isArray(line) || !line.length) continue;
    ctx.beginPath();
    line.forEach(([x, y], i) => {
      const px = x * sx, py = y * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (line.length === 1) ctx.lineTo(line[0][0] * sx + 0.2, line[0][1] * sy);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStickerItem(ctx, loaded, cqw) {
  if (!loaded?.img) return;
  const { img, isRose } = loaded;
  const nw = img.naturalWidth || img.width || 64;
  const nh = img.naturalHeight || img.height || 64;
  let dw, dh;
  if (isRose) {
    dh = 35 * cqw;
    dw = dh * (nw / nh);
    const maxW = 28 * cqw;
    if (dw > maxW) {
      dw = maxW;
      dh = dw * (nh / nw);
    }
  } else {
    dw = 14 * cqw;
    dh = 14 * cqw;
  }

  ctx.save();
  ctx.shadowColor = isRose ? "rgba(73, 48, 35, 0.28)" : "rgba(91, 62, 55, 0.24)";
  ctx.shadowBlur = isRose ? 6 : 4;
  ctx.shadowOffsetX = 1.5;
  ctx.shadowOffsetY = 3;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawTapeStrip(ctx, tapeImg, x, y, w, angleDeg) {
  if (!tapeImg) return;
  const h = w * 0.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.globalAlpha = 0.88;
  ctx.shadowColor = "rgba(73, 53, 27, 0.28)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 2;
  ctx.drawImage(tapeImg, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawSingleCurrency(ctx, value, img, tapeImg, cqw) {
  if (!img) return;
  const isNote = Number(value) >= 1000;
  const nw = img.naturalWidth || img.width || 200;
  const nh = img.naturalHeight || img.height || 100;
  const dw = (isNote ? 23 : 10.5) * cqw;
  const dh = dw * (nh / nw);

  ctx.save();
  ctx.shadowColor = "rgba(69, 37, 16, 0.38)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1.5;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  drawTapeStrip(ctx, tapeImg, -dw * 0.42, -dh * 0.42, (isNote ? 10 : 8.5) * cqw, isNote ? -28 : -34);
}

function drawMoneyStack(ctx, fils, currencyCache, tapeImg, cqw, showTag) {
  const parts = moneyParts(fils);
  const notePieces = parts
    .filter(p => p.value >= 1000)
    .flatMap(({ value, count }) => Array(Math.min(count, 3)).fill(String(value)));
  const coinPieces = parts
    .filter(p => p.value < 1000)
    .flatMap(({ value, count }) => Array(Math.min(count, 3)).fill(String(value)));

  let maxNoteW = 0, maxNoteH = 0, maxCoinH = 0;

  const drawPile = (pieces, isNote, offsetX, offsetY) => {
    const n = pieces.length;
    if (!n) return;
    const spread = isNote ? 0.38 : 1.05;
    pieces.forEach((val, i) => {
      const img = currencyCache.get(val);
      if (!img) return;
      const nw = img.naturalWidth || img.width || 200;
      const nh = img.naturalHeight || img.height || 100;
      const dw = (isNote ? 23 : 10.5) * cqw;
      const dh = dw * (nh / nw);
      if (isNote) {
        maxNoteW = Math.max(maxNoteW, dw);
        maxNoteH = Math.max(maxNoteH, dh);
      } else {
        maxCoinH = Math.max(maxCoinH, dh);
      }
      const pos = n === 1 ? 0 : i / (n - 1) - 0.5;
      const shiftX = pos * spread * dw;
      const riseY = -Math.abs(pos) * 0.12 * dh;
      const tilt = (pos * 16 * Math.PI) / 180;

      ctx.save();
      ctx.translate(offsetX + shiftX, offsetY + riseY);
      ctx.rotate(tilt);
      ctx.shadowColor = "rgba(69, 37, 16, 0.38)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = 1.5;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    });
  };

  if (notePieces.length) drawPile(notePieces, true, 0, 0);
  if (coinPieces.length) {
    const ox = notePieces.length ? maxNoteW * 0.22 : 0;
    const oy = notePieces.length ? maxNoteH * 0.32 : 0;
    drawPile(coinPieces, false, ox, oy);
  }

  if (notePieces.length) {
    drawTapeStrip(ctx, tapeImg, -maxNoteW * 0.45, -maxNoteH * 0.44, 9.5 * cqw, -28);
    drawTapeStrip(ctx, tapeImg, maxNoteW * 0.45, maxNoteH * 0.42, 7.8 * cqw, -28);
  } else if (coinPieces.length) {
    drawTapeStrip(ctx, tapeImg, -4 * cqw, -maxCoinH * 0.42, 8.5 * cqw, -34);
  }

  if (showTag) {
    const label = numberAR(fils / 1000) + " د.أ";
    const baseBottom = Math.max(maxNoteH / 2, maxCoinH / 2) + (notePieces.length && coinPieces.length ? maxNoteH * 0.25 : 0);
    const tagY = baseBottom + 3.2 * cqw;
    ctx.save();
    ctx.direction = "rtl";
    ctx.font = `700 ${3.1 * cqw}px Tahoma, Arial, sans-serif`;
    const tw = ctx.measureText(label).width;
    const padX = 2.2 * cqw;
    const pillW = tw + padX * 2;
    const pillH = 4.6 * cqw;
    ctx.fillStyle = "rgba(255, 250, 240, 0.94)";
    roundRectPath(ctx, -pillW / 2, tagY - pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = "#d7c3a3";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#5a372a";
    ctx.fillText(label, 0, tagY + 1);
    ctx.restore();
  }
}

function drawWaxSeal(ctx, reaction, paperX, paperY, paperW, cloth) {
  const map = bookConfig.reactions || FALLBACK_REACTIONS;
  const meta = reaction?.icon && map[reaction.icon];
  if (!meta) return;

  const r = 42;
  const cx = paperX + paperW - 86;
  const cy = paperY + 86;
  const sealBase = luma(cloth) > 155 ? "#7a2234" : mixHex(cloth, "#8f1d32", 0.45);
  const sealLight = mixHex(sealBase, "#d45368", 0.3);
  const sealDark = mixHex(sealBase, "#24060d", 0.45);

  ctx.save();
  // Soft shadow under wax seal
  ctx.shadowColor = "rgba(56, 20, 28, 0.34)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  // Slightly organic wax rim
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const wobble = r + (i % 2 === 0 ? 2.5 : -1.2);
    const x = cx + Math.cos(a) * wobble;
    const y = cy + Math.sin(a) * wobble;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx - 12, cy - 12, 4, cx, cy, r + 4);
  grad.addColorStop(0, sealLight);
  grad.addColorStop(0.6, sealBase);
  grad.addColorStop(1, sealDark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Embossed inner gold ring
  ctx.save();
  ctx.strokeStyle = "rgba(241, 213, 148, 0.85)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, 0, Math.PI * 2);
  ctx.stroke();

  // Reaction symbol
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f9e3ad";
  ctx.font = '700 38px "Segoe UI Symbol","Apple Symbols",Georgia,serif';
  ctx.fillText(meta.symbol, cx, cy + 2);
  ctx.restore();

  // Optional reply note pill next to the seal
  const note = typeof reaction.note === "string" ? reaction.note.trim() : "";
  if (note) {
    ctx.save();
    ctx.direction = "rtl";
    ctx.font = '600 24px "Grad Amiri","Grad Messiri",Tahoma,serif';
    const maxNoteW = paperW - 230;
    const lines = wrapParagraphs(ctx, note, maxNoteW - 36).slice(0, 2);
    const widest = Math.min(maxNoteW - 36, Math.max(...lines.map(l => ctx.measureText(l).width)));
    const boxW = widest + 40;
    const lineStep = 34;
    const boxH = Math.max(50, lines.length * lineStep + 18);
    const boxX = cx - r - 18 - boxW;
    const boxY = cy - boxH / 2;

    ctx.shadowColor = "rgba(69, 44, 30, 0.14)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = "rgba(255, 250, 238, 0.96)";
    roundRectPath(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#d5b272";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "#562531";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const textX = boxX + boxW - 20;
    const startY = boxY + boxH / 2 - ((lines.length - 1) * lineStep) / 2;
    lines.forEach((line, idx) => ctx.fillText(line, textX, startY + idx * lineStep, maxNoteW - 36));
    ctx.restore();
  }
}

async function renderPageStoryBlob({ page, settings, pageNumber }) {
  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const cloth = sanitizeHex(cfg.cloth, "#692736");
  const gold = "#dfc07d";
  const softGold = "#f4dca2";
  const items = resolveItems(page, cfg);

  // Preload fonts, stickers, currency images, and mounting tape in parallel
  const stickerMap = new Map();
  const currencyCache = new Map();
  const stickerTasks = [];
  const currencyVals = new Set();

  for (const item of items) {
    if (item.type === "sticker" && !stickerMap.has(item.value)) {
      stickerMap.set(item.value, null);
      stickerTasks.push(loadStickerImage(item.value).then(res => stickerMap.set(item.value, res)));
    }
    if (item.type === "gift" && page.gift?.status === "approved" && page.gift.fils > 0) {
      for (const { value } of moneyParts(page.gift.fils)) currencyVals.add(String(value));
    }
    if (item.type === "souvenir") {
      if (item.value === "amount" && Number.isSafeInteger(item.fils) && item.fils > 0) {
        for (const { value } of moneyParts(item.fils)) currencyVals.add(String(value));
      } else if (Object.hasOwn(currencyLabels, item.value)) {
        currencyVals.add(String(item.value));
      }
    }
  }

  const hasMoney = currencyVals.size > 0;
  const [, tapeImg] = await Promise.all([
    ensureStoryFonts(items, cfg),
    hasMoney ? loadOptionalTape() : Promise.resolve(null),
    ...stickerTasks,
    ...[...currencyVals].map(v => loadCurrencyImage(v, currencyCache))
  ]);

  const W = 1080, H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  try {
    const ctx = canvas.getContext("2d");

    // Rich darkened cloth-colored backdrop gradient
    const baseDark = luma(cloth) > 155 ? mixHex(cloth, "#261018", 0.55) : cloth;
    const topCol = mixHex(baseDark, "#ffffff", 0.08);
    const midCol = mixHex(baseDark, "#14070c", 0.26);
    const botCol = mixHex(baseDark, "#080305", 0.58);
    const bg = ctx.createLinearGradient(0, 0, W * 0.2, H);
    bg.addColorStop(0, topCol);
    bg.addColorStop(0.5, midCol);
    bg.addColorStop(1, botCol);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle warm golden aura behind paper
    const glow = ctx.createRadialGradient(W / 2, H * 0.48, 80, W / 2, H * 0.48, 660);
    glow.addColorStop(0, "rgba(235, 198, 120, 0.16)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle outer gold hairline border
    ctx.strokeStyle = "rgba(223, 192, 125, 0.36)";
    ctx.lineWidth = 2;
    roundRectPath(ctx, 34, 34, W - 68, H - 68, 30);
    ctx.stroke();

    // Top branding (book title + graduate name)
    const coverTitle = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
    const gradName = (cfg.graduateName || "").trim();
    const coverFamily = FONT_FAMILIES[cfg.coverFont] || FONT_FAMILIES.naskh;
    const nameFamily = FONT_FAMILIES[cfg.nameFont] || FONT_FAMILIES.classic;

    drawFlourish(ctx, W / 2, 114, 140, "rgba(223, 192, 125, 0.72)");
    drawCenteredText(ctx, coverTitle, W / 2, gradName ? 186 : 206, {
      maxWidth: W - 180,
      size: 54,
      minSize: 34,
      maxLines: 1,
      weight: "700",
      family: coverFamily,
      color: "#fff8ea"
    });
    if (gradName) {
      drawCenteredText(ctx, gradName, W / 2, 256, {
        maxWidth: W - 200,
        size: 38,
        minSize: 24,
        maxLines: 1,
        weight: "600",
        family: nameFamily,
        color: softGold
      });
    }

    // Centered warm cream paper sheet (aspect-ratio ~0.84)
    const paperW = 940;
    const paperH = Math.round(paperW / 0.84); // 1119px
    const paperX = Math.round((W - paperW) / 2);
    const paperY = 338;
    const cqw = paperW / 100;

    // Paper drop shadow + subtle stacked-sheet rim
    ctx.save();
    ctx.shadowColor = "rgba(10, 4, 7, 0.42)";
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = "#e8dac0";
    roundRectPath(ctx, paperX + 6, paperY + 8, paperW, paperH, 16);
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, paperX, paperY, paperW, paperH, 14);
    const paperGrad = ctx.createLinearGradient(paperX, paperY, paperX + paperW, paperY + paperH);
    paperGrad.addColorStop(0, "#fffbf0");
    paperGrad.addColorStop(0.55, "#fff8e7");
    paperGrad.addColorStop(1, "#f6ebd4");
    ctx.fillStyle = paperGrad;
    ctx.fill();

    // Subtle right spine shadow matching .paper.leaf
    const spine = ctx.createLinearGradient(paperX + paperW, 0, paperX + paperW - 76, 0);
    spine.addColorStop(0, "rgba(146, 117, 77, 0.22)");
    spine.addColorStop(1, "rgba(146, 117, 77, 0)");
    ctx.fillStyle = spine;
    ctx.fill();

    // Clip everything inside the paper bounds
    ctx.clip();

    // Inner hairline gold frame (inset 5%)
    const insetX = paperW * 0.05;
    const insetY = paperH * 0.05;
    ctx.strokeStyle = "rgba(167, 133, 81, 0.30)";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(paperX + insetX, paperY + insetY, paperW - insetX * 2, paperH - insetY * 2);

    // Draw all placed items in page order
    if (!items.length) {
      drawCenteredText(ctx, "صفحة ذكرى", paperX + paperW / 2, paperY + paperH / 2, {
        maxWidth: paperW - 140,
        size: 42,
        minSize: 30,
        maxLines: 1,
        weight: "400",
        family: FONT_FAMILIES.naskh,
        color: "#886f59"
      });
    } else {
      for (const item of items) {
        const px = paperX + ((Number(item.x) || 50) / 100) * paperW;
        const py = paperY + ((Number(item.y) || 50) / 100) * paperH;
        const angle = ((Number(item.angle) || 0) * Math.PI) / 180;
        const scale = Math.max(0.5, Math.min(2.5, Number(item.size) || 1));

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.scale(scale, scale);

        if (item.type === "text") {
          drawTextItem(ctx, item, paperW, cqw);
        } else if (item.type === "ink") {
          drawInkItem(ctx, item, paperW);
        } else if (item.type === "sticker") {
          drawStickerItem(ctx, stickerMap.get(item.value), cqw);
        } else if (item.type === "gift" && page.gift?.status === "approved" && page.gift.fils > 0) {
          drawMoneyStack(ctx, page.gift.fils, currencyCache, tapeImg, cqw, false);
        } else if (item.type === "souvenir") {
          if (item.value === "amount" && Number.isSafeInteger(item.fils) && item.fils > 0) {
            drawMoneyStack(ctx, item.fils, currencyCache, tapeImg, cqw, true);
          } else if (Object.hasOwn(currencyLabels, item.value)) {
            drawSingleCurrency(ctx, item.value, currencyCache.get(String(item.value)), tapeImg, cqw);
          }
        }
        ctx.restore();
      }
    }

    // Graduate's wax seal reaction in top corner of paper
    if (page.reaction?.icon) {
      drawWaxSeal(ctx, page.reaction, paperX, paperY, paperW, cloth);
    }

    // Author name & Arabic page number at bottom of paper
    const numText = typeof pageNumber === "number" && Number.isFinite(pageNumber)
      ? numberAR(pageNumber)
      : typeof pageNumber === "string" && /^\d+$/.test(pageNumber.trim())
        ? numberAR(Number(pageNumber.trim()))
        : typeof pageNumber === "string" ? pageNumber.trim() : "";
    const pageTag = [(page.name || "").trim(), numText].filter(Boolean).join("  —  ");
    if (pageTag) {
      drawCenteredText(ctx, pageTag, paperX + paperW / 2, paperY + paperH - 34, {
        maxWidth: paperW - 120,
        size: 26,
        minSize: 18,
        maxLines: 1,
        weight: "600",
        family: '"Grad Amiri",Tahoma,serif',
        color: "#8e7359"
      });
    }

    ctx.restore(); // end paper clip

    // Crisp gold paper border rim
    ctx.strokeStyle = "rgba(214, 185, 130, 0.55)";
    ctx.lineWidth = 2;
    roundRectPath(ctx, paperX, paperY, paperW, paperH, 14);
    ctx.stroke();

    // Bottom footer strip
    const footTop = paperY + paperH + 92;
    drawFlourish(ctx, W / 2, footTop, 130, "rgba(223, 192, 125, 0.72)");
    drawCenteredText(ctx, "دفتر تخرّجي", W / 2, footTop + 68, {
      maxWidth: W - 200,
      size: 42,
      minSize: 30,
      maxLines: 1,
      weight: "700",
      family: FONT_FAMILIES.classic,
      color: softGold
    });

    const footerNote = gradName
      ? `ذكرى محفوظة في دفتر ${gradName}`
      : "ذكرى محفوظة من القلب";
    drawCenteredText(ctx, footerNote, W / 2, footTop + 128, {
      maxWidth: W - 200,
      size: 28,
      minSize: 20,
      maxLines: 1,
      weight: "400",
      family: FONT_FAMILIES.naskh,
      color: "rgba(255, 248, 234, 0.80)"
    });

    return await new Promise((resolve, reject) => {
      try {
        canvas.toBlob(blob => {
          if (blob) resolve(blob);
          else reject(new Error("تعذّر تجهيز صورة الستوري."));
        }, "image/png");
      } catch {
        reject(new Error("تعذّر تصدير صورة الستوري."));
      }
    });
  } finally {
    try { canvas.width = 1; canvas.height = 1; } catch {}
  }
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function ensureShareStyle() {
  if (document.getElementById("grad-share-style")) return;
  const st = document.createElement("style");
  st.id = "grad-share-style";
  st.textContent =
    ".story-share-wrap{display:grid;gap:14px;justify-items:center;text-align:center}" +
    ".story-preview-frame{padding:8px;border-radius:16px;background:#f4ead8;border:1px solid #dcc9ad;box-shadow:0 8px 24px #3c1f241f}" +
    ".story-preview-img{display:block;width:auto;max-width:100%;max-height:52svh;aspect-ratio:9/16;border-radius:10px;object-fit:contain}" +
    ".story-share-hint{margin:0;font-size:.84rem;color:#6e594d;line-height:1.5}" +
    ".story-share-actions{width:100%;display:flex;gap:10px;flex-wrap:wrap;justify-content:center}" +
    ".story-share-actions button{flex:1 1 180px;min-height:46px;font-weight:700}";
  document.head.append(st);
}

function revokePreview() {
  if (!activePreviewUrl) return;
  URL.revokeObjectURL(activePreviewUrl);
  activePreviewUrl = null;
}

export async function sharePageStory({ page, settings, pageNumber } = {}) {
  if (!page) {
    toast("ما في صفحة جاهزة للمشاركة.");
    return;
  }
  ensureShareStyle();
  toast("عم نجهّز صورة الستوري…");

  const blob = await renderPageStoryBlob({ page, settings, pageNumber });
  revokePreview();
  const previewUrl = URL.createObjectURL(blob);
  activePreviewUrl = previewUrl;

  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const bookTitle = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const authorPart = (page.name || "").trim();
  const shareText = authorPart ? `صفحة ${authorPart} في ${bookTitle}` : `ذكرى من ${bookTitle}`;
  const safeNum = String(pageNumber ?? "")
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[^\d]/g, "");
  const filename = `graduation-story-${safeNum || "page"}.png`;

  dialog("شارك الصفحة كستوري",
    '<div class="story-share-wrap">' +
      '<div class="story-preview-frame"><img class="story-preview-img" src="' + esc(previewUrl) + '" alt="معاينة الصفحة كستوري 9:16"></div>' +
      '<p class="story-share-hint">جاهزة للنشر مباشرة على ستوري إنستغرام أو واتساب بجودة عالية (9:16).</p>' +
      '<div class="story-share-actions">' +
        '<button type="button" class="primary" id="story-share-btn">مشاركة كستوري</button>' +
        '<button type="button" class="soft" id="story-download-btn">تنزيل الصورة (PNG)</button>' +
      '</div>' +
    '</div>'
  );

  const panel = $("#panel");
  if (panel) {
    panel.addEventListener("close", () => {
      if (activePreviewUrl === previewUrl) revokePreview();
    }, { once: true });
  }

  $("#story-share-btn").onclick = run(async () => {
    let file = null;
    try { file = new File([blob], filename, { type: "image/png" }); } catch {}
    if (file && typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function") {
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: bookTitle, text: shareText });
          toast("تمت مشاركة الستوري.");
          return;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    downloadBlob(blob, filename);
    toast("نزّلت صورة الستوري جاهزة للنشر.");
  });

  $("#story-download-btn").onclick = () => {
    downloadBlob(blob, filename);
    toast("نزّلت صورة الستوري (PNG).");
  };
}
