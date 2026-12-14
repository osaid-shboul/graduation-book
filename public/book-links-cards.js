import { darkScenes, defaults, designImages, fonts, normalizeCoverDesign, photoSrc, sceneImages } from "./book-config.js";
import { assetURL, scopedURL, visitorURL } from "./book-ui.js";

export const CARD_STYLES = [
  { id: "photo-blend", label: "صورة وQR" },
  { id: "book-showcase", label: "الدفتر كامل" },
  { id: "scene-card", label: "خلفية الدفتر" },
  { id: "minimal-print", label: "بسيط للطباعة" }
];

const STYLE_IDS = new Set(CARD_STYLES.map(s => s.id));
const HEX_RE = /^#([0-9a-f]{6})$/i;
const RTL_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

const FORMAT_DIMS = {
  a5: { w: 1240, h: 1754 },
  story: { w: 1080, h: 1920 }
};

const FONT_PRIMARY = {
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

const FONT_FALLBACK_GENERIC = {
  naskh: "serif",
  modern: "sans-serif",
  classic: "serif",
  free: "serif",
  kufi: "sans-serif",
  bold: "sans-serif",
  playful: "sans-serif",
  royal: "serif",
  nastaliq: "serif",
  vibes: "serif"
};

// Calligraphic Arabic fonts (Gulzar, Ruqaa, Vibes) need slightly gentler size and airier line-height.
const FONT_METRICS = {
  naskh: { scale: 1.0, lineHeight: 1.36, yNudge: 0 },
  modern: { scale: 0.94, lineHeight: 1.34, yNudge: 0 },
  classic: { scale: 0.96, lineHeight: 1.34, yNudge: 0 },
  free: { scale: 0.94, lineHeight: 1.62, yNudge: -0.02 },
  kufi: { scale: 0.9, lineHeight: 1.38, yNudge: 0 },
  bold: { scale: 0.96, lineHeight: 1.28, yNudge: 0.02 },
  playful: { scale: 0.93, lineHeight: 1.4, yNudge: 0 },
  royal: { scale: 0.95, lineHeight: 1.34, yNudge: 0 },
  nastaliq: { scale: 0.85, lineHeight: 1.82, yNudge: -0.05 },
  vibes: { scale: 0.95, lineHeight: 1.58, yNudge: -0.02 }
};

const FOILS = {
  gold: { f1: "#7c5616", f2: "#e7c675", f3: "#fff1be", f4: "#b98932", line: "#c8a252", deep: "#7c5616", soft: "#ead28e" },
  silver: { f1: "#626770", f2: "#d6dae0", f3: "#ffffff", f4: "#9499a3", line: "#a8aeb8", deep: "#525864", soft: "#dde1e6" },
  rose: { f1: "#7e4439", f2: "#eab9a6", f3: "#ffe8dc", f4: "#b97561", line: "#c68e7b", deep: "#7e4439", soft: "#efc7b6" },
  ivory: { f1: "#b5a486", f2: "#f4ead6", f3: "#fffdf7", f4: "#d8c8ab", line: "#cfc0a2", deep: "#7e6e53", soft: "#f2e6cf" }
};

function makeBurnishedFoil(foilKey, cloth) {
  if (foilKey === "silver") return { f1: "#3f454f", f2: "#838a96", f3: "#adb4bf", f4: "#535a66" };
  if (foilKey === "rose") return { f1: "#71362d", f2: "#b97563", f3: "#da9c8b", f4: "#87463a" };
  if (foilKey === "ivory") {
    const dark = mixHex(cloth, "#160c0e", 0.24);
    const mid = mixHex(cloth, "#362226", 0.42);
    return { f1: dark, f2: mid, f3: mixHex(cloth, "#52393d", 0.52), f4: dark };
  }
  return { f1: "#6c4912", f2: "#c2943b", f3: "#e4be6b", f4: "#875e1b" };
}

const MESHES = {
  "#f4ece0": ["#fffaf1", "#efd9c4", "#d8c3a5"],
  "#efdcd9": ["#fff4f0", "#e6c3c4", "#c9a2a8"],
  "#dfe5d6": ["#f8faef", "#cbd8c0", "#a9b99d"],
  "#dce5ea": ["#f6fbfc", "#c4d5e0", "#a2b4c6"],
  "#e6e0ec": ["#fbf8fd", "#d7cce4", "#b6abc9"],
  "#ecdcc0": ["#fff7e6", "#e4c99f", "#c7a67b"],
  "#2b2a2e": ["#4a4650", "#35303a", "#151417"],
  "#172440": ["#2f4570", "#1d2c4f", "#0b1225"],
  "#3a1620": ["#6a2f3c", "#4a1d29", "#1d0a10"]
};

const CTA_COPY = "امسح الكود واترك ذكراك";

function resolveFontKey(key, fallback) {
  return key && Object.prototype.hasOwnProperty.call(fonts, key) && FONT_PRIMARY[key] ? key : fallback;
}

function fontFamilyOf(key) {
  const k = resolveFontKey(key, "naskh");
  return `"${FONT_PRIMARY[k]}","Geeza Pro","Noto Naskh Arabic","Segoe UI",Tahoma,${FONT_FALLBACK_GENERIC[k]}`;
}

function sanitizeHex(hex, fallback) {
  const s = String(hex || "").trim();
  return HEX_RE.test(s) ? s.toLowerCase() : fallback;
}

function parseHex(hex, fallback = "#692736") {
  const m = HEX_RE.exec(String(hex || "").trim()) || HEX_RE.exec(fallback);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, alpha) {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function luma(hex) {
  const [r, g, b] = parseHex(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function mixHex(a, b, t) {
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  const ch = (x, y) => Math.max(0, Math.min(255, Math.round(x + (y - x) * t))).toString(16).padStart(2, "0");
  return "#" + ch(r1, r2) + ch(g1, g2) + ch(b1, b2);
}

function makeFoilGradient(ctx, x1, y1, x2, y2, foil) {
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, foil.f1);
  g.addColorStop(0.22, foil.f2);
  g.addColorStop(0.36, foil.f3);
  g.addColorStop(0.52, foil.f4 || foil.f2);
  g.addColorStop(0.68, foil.f2);
  g.addColorStop(0.78, foil.f3);
  g.addColorStop(1, foil.f1);
  return g;
}

function buildTheme(cfg) {
  const cloth = sanitizeHex(cfg.cloth, defaults.cloth);
  const background = sanitizeHex(cfg.background, defaults.background);
  const clothLuma = luma(cloth);
  const inkCloth = clothLuma > 152 ? mixHex(cloth, "#221016", 0.58) : clothLuma > 118 ? mixHex(cloth, "#221016", 0.28) : cloth;
  const deepCloth = mixHex(inkCloth, "#0d0609", 0.46);
  const foil = FOILS[cfg.foil] || FOILS.gold;
  const scene = cfg.scene || "plain";
  const isDarkScene = darkScenes.has(scene) || (scene === "plain" && luma(background) < 132);
  return {
    cloth,
    inkCloth,
    deepCloth,
    background,
    foil,
    scene,
    isDarkScene,
    coverFontKey: resolveFontKey(cfg.coverFont, "naskh"),
    nameFontKey: resolveFontKey(cfg.nameFont, "nastaliq")
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function roundRectCornersPath(ctx, x, y, w, h, radii) {
  const maxR = Math.min(w / 2, h / 2);
  const [tl, tr, br, bl] = radii.map(v => Math.max(0, Math.min(v, maxR)));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  if (tr) ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  if (br) ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  if (bl) ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  if (tl) ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

function archPath(ctx, x, y, w, h, bottomR = 4) {
  const rx = w / 2;
  const ry = Math.min(w * 0.48, h * 0.46);
  const br = Math.min(bottomR, w / 4, h / 4);
  ctx.beginPath();
  ctx.moveTo(x, y + ry);
  ctx.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, 0, false);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + br, y + h);
  ctx.arcTo(x, y + h, x, y + h - br, br);
  ctx.closePath();
}

// Graduation cap emblem matching covers.css vector mask (viewBox 0 0 64 48)
function drawGradCap(ctx, cx, cy, width, fillStyle, shadowColor = null) {
  const s = width / 64;
  const h = 48 * s;
  ctx.save();
  ctx.translate(cx - width / 2, cy - h / 2);
  ctx.scale(s, s);
  if (shadowColor) {
    ctx.shadowColor = shadowColor;
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(32, 3);
  ctx.lineTo(1, 17);
  ctx.lineTo(32, 30.6);
  ctx.lineTo(58, 19);
  ctx.lineTo(58, 32.5);
  ctx.lineTo(61.4, 32.5);
  ctx.lineTo(61.4, 17.2);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(13, 25.5);
  ctx.lineTo(13, 36);
  ctx.bezierCurveTo(13, 41.2, 21.5, 45.5, 32, 45.5);
  ctx.bezierCurveTo(42.5, 45.5, 51, 41.2, 51, 36);
  ctx.lineTo(51, 25.5);
  ctx.lineTo(32, 34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawImageCover(ctx, img, dx, dy, dw, dh, xAlign = 0.5, yAlign = 0.5) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = Math.max(0, Math.min(iw - sw, (iw - sw) * xAlign));
  const sy = Math.max(0, Math.min(ih - sh, (ih - sh) * yAlign));
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

function wrapText(ctx, text, maxWidth, maxLines = 2) {
  const paragraphs = String(text || "").trim().split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = cur + " " + words[i];
      if (ctx.measureText(next).width <= maxWidth) cur = next;
      else {
        lines.push(cur);
        cur = words[i];
      }
    }
    lines.push(cur);
  }
  if (!lines.length) return [];
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  return kept;
}

function measureFittedText(ctx, text, { maxWidth, size, minSize = 22, maxLines = 2, weight = "700", fontKey = "naskh", lineHeight }) {
  const clean = String(text || "").trim();
  if (!clean) return { lines: [], fontSize: size, step: 0, totalHeight: 0, family: fontFamilyOf(fontKey), yNudge: 0 };
  const metrics = FONT_METRICS[fontKey] || FONT_METRICS.naskh;
  const family = fontFamilyOf(fontKey);
  const lh = lineHeight || metrics.lineHeight;
  let fs = Math.round(size * metrics.scale);
  const floor = Math.max(12, Math.round(minSize * metrics.scale));
  let lines = [];
  ctx.save();
  while (fs >= floor) {
    ctx.font = `${weight} ${fs}px ${family}`;
    lines = wrapText(ctx, clean, maxWidth, maxLines);
    const widest = Math.max(0, ...lines.map(l => ctx.measureText(l).width));
    if (widest <= maxWidth || fs === floor) break;
    fs = Math.max(floor, fs - 3);
  }
  ctx.restore();
  const step = fs * lh;
  return { lines, fontSize: fs, step, totalHeight: lines.length * step, family, yNudge: fs * metrics.yNudge };
}

function drawFittedText(ctx, text, cx, centerY, opts) {
  const m = measureFittedText(ctx, text, opts);
  if (!m.lines.length) return m;
  const clean = String(text || "").trim();
  ctx.save();
  ctx.font = `${opts.weight || "700"} ${m.fontSize}px ${m.family}`;
  ctx.direction = RTL_RE.test(clean) ? "rtl" : "ltr";
  ctx.textAlign = opts.align || "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = opts.color;
  if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur || 8;
    ctx.shadowOffsetY = opts.shadowOffsetY || 2;
  }
  const startY = centerY - ((m.lines.length - 1) * m.step) / 2 + m.yNudge;
  m.lines.forEach((line, i) => ctx.fillText(line, cx, startY + i * m.step, opts.maxWidth));
  ctx.restore();
  return m;
}

function drawShortUrl(ctx, shortLink, cx, y, { maxWidth, size = 22, minSize = 15, color }) {
  if (!shortLink) return;
  ctx.save();
  ctx.direction = "ltr";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  let fs = size;
  while (fs > minSize) {
    ctx.font = `600 ${fs}px "Segoe UI",Tahoma,Arial,sans-serif`;
    if (ctx.measureText(shortLink).width <= maxWidth) break;
    fs -= 1.5;
  }
  ctx.font = `600 ${fs}px "Segoe UI",Tahoma,Arial,sans-serif`;
  ctx.fillText(shortLink, cx, y, maxWidth);
  ctx.restore();
}

function shortVisitorDisplay(visitorHref) {
  try {
    const u = new URL(visitorHref);
    const raw = u.host + u.pathname + u.search;
    return decodeURIComponent(raw).replace(/\/$/, "");
  } catch {
    return String(visitorHref || "").replace(/^https?:\/\//i, "");
  }
}

function releaseCanvas(canvas) {
  try {
    canvas.width = 1;
    canvas.height = 1;
  } catch {
    // Best-effort canvas VRAM release.
  }
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("تعذّر تجهيز صورة البطاقة."));
      }, "image/png");
    } catch {
      reject(new Error("تعذّر تصدير صورة البطاقة من المتصفح."));
    }
  });
}

function isSameOriginUrl(url) {
  if (!url) return false;
  if ((url.startsWith("/") && !url.startsWith("//")) || url.startsWith("data:") || url.startsWith("blob:")) return true;
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

function loadImageURL(src, crossOrigin = null) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });
}

function drawPlainMeshBackdrop(ctx, W, H, background) {
  const c = sanitizeHex(background, defaults.background);
  const [glow, tint, shade] = MESHES[c] || [
    mixHex(c, "#ffffff", 0.45),
    mixHex(c, "#c49a8a", 0.15),
    mixHex(c, "#2e2433", 0.28)
  ];
  ctx.fillStyle = c;
  ctx.fillRect(0, 0, W, H);

  const g1 = ctx.createRadialGradient(W * 0.82, H * 0.12, 0, W * 0.82, H * 0.12, Math.max(W, H) * 0.92);
  g1.addColorStop(0, glow);
  g1.addColorStop(0.62, rgba(glow, 0));
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, W, H);

  const g2 = ctx.createRadialGradient(W * 0.08, H * 0.95, 0, W * 0.08, H * 0.95, Math.max(W, H) * 0.78);
  g2.addColorStop(0, tint);
  g2.addColorStop(0.65, rgba(tint, 0));
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, W, H);

  const g3 = ctx.createRadialGradient(W, H, 0, W, H, Math.max(W, H) * 0.65);
  g3.addColorStop(0, shade);
  g3.addColorStop(0.72, rgba(shade, 0));
  ctx.fillStyle = g3;
  ctx.fillRect(0, 0, W, H);
}

function sceneAlignment(scene, isStory) {
  if (
    scene === "jordanFlag" || scene === "palestineFlag" || scene === "twoFlags" ||
    scene === "ammanJasmine" || scene === "tatreezHeirloom" || scene === "petraRose" ||
    scene === "gradCapDesk" || scene === "damaskRose" || scene === "emeraldGold" ||
    scene === "darkAcademia" || scene === "neroOud" ||
    scene === "whiteCoat" || scene === "archBlueprint" || scene === "itTech" ||
    scene === "lawScales" || scene === "businessExec" || scene === "pharmacyLab" ||
    scene === "artsLetters" || scene === "mediaDesign"
  ) {
    return isStory ? [0.06, 0.0] : [0.0, 0.0];
  }
  if (scene === "tatreezBand" || scene === "gradNight") return [0.5, 0.0];
  if (scene === "jordan" || scene === "palestine" || scene === "jordanCoffee" || scene === "palestineOlive") {
    return [0.22, 0.14];
  }
  return [0.5, 0.5];
}

function drawBlurredImageCover(ctx, img, W, H, xAlign, yAlign, blurPx) {
  let nativeFilterSupported = false;
  if ("filter" in ctx) {
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    nativeFilterSupported = ctx.filter !== "none" && ctx.filter !== "";
    if (nativeFilterSupported) {
      const pad = Math.ceil(blurPx * 4);
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      drawImageCover(ctx, img, -pad, -pad, W + pad * 2, H + pad * 2, xAlign, yAlign);
    }
    ctx.restore();
  }
  if (nativeFilterSupported) return;

  // Cross-browser smooth soft-focus fallback (e.g. older iOS Safari without CanvasRenderingContext2D.filter).
  const tiny = document.createElement("canvas");
  tiny.width = Math.max(32, Math.round(W / 14));
  tiny.height = Math.max(32, Math.round(H / 14));
  try {
    const tctx = tiny.getContext("2d");
    drawImageCover(tctx, img, 0, 0, tiny.width, tiny.height, xAlign, yAlign);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(tiny, -18, -18, W + 36, H + 36);
    ctx.restore();
  } finally {
    releaseCanvas(tiny);
  }
}

function drawSceneBackdrop(ctx, W, H, theme, sceneImg, { isStory = false, softFocus = false, preview = false } = {}) {
  if (sceneImg && theme.scene !== "plain") {
    const [xa, ya] = sceneAlignment(theme.scene, isStory);
    if (softFocus) {
      drawBlurredImageCover(ctx, sceneImg, W, H, xa, ya, preview ? 3 : 6);
    } else {
      drawImageCover(ctx, sceneImg, 0, 0, W, H, xa, ya);
    }
    return;
  }
  drawPlainMeshBackdrop(ctx, W, H, theme.background);
}

// Pure-white opaque QR island with generous unobstructed quiet zone (scannability is non-negotiable).
function drawQrIsland(ctx, qrImg, cx, topY, islandSize, { radius, pad, borderColor = null, shadow = null } = {}) {
  const x = Math.round(cx - islandSize / 2);
  const y = Math.round(topY);
  const r = radius ?? Math.round(islandSize * 0.056);
  const p = pad ?? Math.round(islandSize * 0.045);

  ctx.save();
  if (shadow) {
    ctx.shadowColor = shadow.color;
    ctx.shadowBlur = shadow.blur;
    ctx.shadowOffsetX = shadow.x || 0;
    ctx.shadowOffsetY = shadow.y || 0;
  }
  ctx.fillStyle = "#ffffff";
  roundRectPath(ctx, x, y, islandSize, islandSize, r);
  ctx.fill();
  ctx.restore();

  // Draw QR strictly inside opaque pure-white region with zero tinting or overlays.
  const qrDraw = islandSize - p * 2;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(qrImg, x + p, y + p, qrDraw, qrDraw);
  ctx.restore();

  if (borderColor) {
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, x + 0.8, y + 0.8, islandSize - 1.6, islandSize - 1.6, r);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPortraitMedallion(ctx, photoImg, cx, cy, radius, theme, { outerHaloColor = null, haloWidth = 0 } = {}) {
  if (outerHaloColor && haloWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius + haloWidth, 0, Math.PI * 2);
    ctx.fillStyle = outerHaloColor;
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.shadowColor = "rgba(24, 12, 14, 0.24)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
  ctx.fillStyle = makeFoilGradient(ctx, cx - radius, cy - radius, cx + radius, cy + radius, theme.foil);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#fffdf8";
  ctx.fill();
  ctx.restore();

  const innerR = radius - 3;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.clip();
  drawImageCover(ctx, photoImg, cx - innerR, cy - innerR, innerR * 2, innerR * 2, 0.5, 0.22);
  ctx.restore();
}

function drawFoilDivider(ctx, cx, y, width, foil) {
  ctx.save();
  const g = ctx.createLinearGradient(cx - width / 2, y, cx + width / 2, y);
  g.addColorStop(0, rgba(foil.line, 0));
  g.addColorStop(0.25, foil.f3);
  g.addColorStop(0.5, foil.f2);
  g.addColorStop(0.75, foil.f3);
  g.addColorStop(1, rgba(foil.line, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - width / 2, y - 1.25, width, 2.5);
  ctx.restore();
}

function drawBookCoverPhoto(ctx, photoImg, x, y, w, h, { arch = false, radius = 2, yAlign = 0.26, fallbackCloth = "#4a1e29" } = {}) {
  ctx.save();
  if (arch) archPath(ctx, x, y, w, h, radius);
  else roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  if (photoImg) {
    drawImageCover(ctx, photoImg, x, y, w, h, 0.5, yAlign);
  } else {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, mixHex(fallbackCloth, "#ffffff", 0.18));
    g.addColorStop(1, mixHex(fallbackCloth, "#0d0609", 0.35));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function drawTiledTexture(ctx, img, x, y, w, h, tileW, blendMode, alpha) {
  if (!img) return;
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const tw = Math.max(48, Math.round(tileW));
  const th = Math.max(48, Math.round((tw * ih) / iw));
  ctx.save();
  if ("filter" in ctx) ctx.filter = "none";
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = blendMode;
  ctx.globalAlpha = alpha;
  for (let ty = y; ty < y + h; ty += th) {
    for (let tx = x; tx < x + w; tx += tw) {
      ctx.drawImage(img, tx, ty, tw, th);
    }
  }
  ctx.restore();
}

function drawClothBase(ctx, x, y, w, h, cloth, textureImg, mode = "linen") {
  ctx.fillStyle = cloth;
  ctx.fillRect(x, y, w, h);
  if (mode === "leather") {
    drawTiledTexture(ctx, textureImg, x, y, w, h, w * 0.82, "overlay", 0.56);
    const sheen = ctx.createRadialGradient(x + w * 0.24, y + h * 0.16, 0, x + w * 0.24, y + h * 0.16, Math.max(w, h) * 0.85);
    sheen.addColorStop(0, "rgba(255, 250, 242, 0.22)");
    sheen.addColorStop(0.36, "rgba(255, 250, 242, 0.05)");
    sheen.addColorStop(0.7, "rgba(0, 0, 0, 0)");
    sheen.addColorStop(1, "rgba(6, 2, 5, 0.34)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
  } else if (mode === "velvet") {
    drawTiledTexture(ctx, textureImg, x, y, w, h, w * 0.48, "soft-light", 0.45);
    const v1 = ctx.createRadialGradient(x + w * 0.2, y + h * 0.14, 0, x + w * 0.2, y + h * 0.14, Math.max(w, h) * 0.78);
    v1.addColorStop(0, "rgba(255, 250, 242, 0.25)");
    v1.addColorStop(0.4, "rgba(255, 248, 236, 0.05)");
    v1.addColorStop(1, "rgba(6, 2, 5, 0.34)");
    ctx.fillStyle = v1;
    ctx.fillRect(x, y, w, h);
  } else {
    drawTiledTexture(ctx, textureImg, x, y, w, h, w * 0.62, "soft-light", 0.7);
    const sheen = ctx.createLinearGradient(x, y, x + w * 0.9, y + h * 0.85);
    sheen.addColorStop(0, "rgba(255, 252, 245, 0.14)");
    sheen.addColorStop(0.38, "rgba(255, 255, 255, 0)");
    sheen.addColorStop(1, "rgba(12, 5, 8, 0.22)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
  }
}

function drawDebossedCameoWell(ctx, photoImg, px, py, pw, ph, { radius = 5, cloth, foilColor = null, arch = false, matColor = null }) {
  const pathFn = (rx, ry, rw, rh, rad) => (arch ? archPath(ctx, rx, ry, rw, rh, rad) : roundRectPath(ctx, rx, ry, rw, rh, rad));
  // Subtle bottom-right catch-light lip + compressed board collar
  ctx.save();
  ctx.fillStyle = "rgba(255, 250, 240, 0.22)";
  pathFn(px + 2, py + 2.5, pw + 2, ph + 2, radius + 1);
  ctx.fill();
  ctx.fillStyle = matColor || mixHex(cloth, "#060204", 0.44);
  pathFn(px - 4.5, py - 4.5, pw + 9, ph + 9, radius + 3);
  ctx.fill();
  if (foilColor) {
    ctx.strokeStyle = foilColor;
    ctx.lineWidth = Math.max(1.4, pw * 0.008);
    pathFn(px - 6, py - 6, pw + 12, ph + 12, radius + 4);
    ctx.stroke();
  }
  ctx.restore();

  drawBookCoverPhoto(ctx, photoImg, px, py, pw, ph, { arch, radius, yAlign: 0.24, fallbackCloth: cloth });

  // Inner carved wall cast shadows inside the aperture
  ctx.save();
  pathFn(px, py, pw, ph, radius);
  ctx.clip();
  const topSh = ctx.createLinearGradient(0, py, 0, py + Math.max(9, ph * 0.06));
  topSh.addColorStop(0, "rgba(6, 2, 5, 0.72)");
  topSh.addColorStop(1, "rgba(6, 2, 5, 0)");
  ctx.fillStyle = topSh;
  ctx.fillRect(px, py, pw, Math.max(10, ph * 0.065));
  const leftSh = ctx.createLinearGradient(px, 0, px + Math.max(8, pw * 0.055), 0);
  leftSh.addColorStop(0, "rgba(6, 2, 5, 0.62)");
  leftSh.addColorStop(1, "rgba(6, 2, 5, 0)");
  ctx.fillStyle = leftSh;
  ctx.fillRect(px, py, Math.max(9, pw * 0.06), ph);
  ctx.strokeStyle = "rgba(8, 4, 6, 0.45)";
  ctx.lineWidth = 1.2;
  pathFn(px + 0.5, py + 0.5, pw - 1, ph - 1, radius);
  ctx.stroke();
  ctx.restore();
}

function drawTippedInPlate(ctx, photoImg, px, py, pw, ph, { pad = 4.5, borderColor = "#f7f1e5", fallbackCloth = "#692736" }) {
  ctx.save();
  ctx.shadowColor = "rgba(18, 10, 8, 0.34)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = borderColor;
  roundRectPath(ctx, px - pad, py - pad, pw + pad * 2, ph + pad * 2, 2);
  ctx.fill();
  ctx.restore();

  drawBookCoverPhoto(ctx, photoImg, px, py, pw, ph, { radius: 1, yAlign: 0.24, fallbackCloth });

  ctx.save();
  const sheen = ctx.createLinearGradient(px, py, px + pw * 0.55, py + ph * 0.55);
  sheen.addColorStop(0, "rgba(255, 255, 252, 0.14)");
  sheen.addColorStop(0.45, "rgba(255, 255, 252, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(px, py, pw, ph);
  ctx.restore();
}

function drawQuarterSpine(ctx, bx, by, bw, bh, splitFrac, { color, textureImg, textureMode = "leather", foilLine }) {
  const sx = bx + bw * splitFrac;
  const sw = bw * (1 - splitFrac);
  // Soft step shadow cast onto left board
  const stepG = ctx.createLinearGradient(sx - 6, 0, sx, 0);
  stepG.addColorStop(0, "rgba(10, 4, 8, 0)");
  stepG.addColorStop(1, "rgba(10, 4, 8, 0.28)");
  ctx.fillStyle = stepG;
  ctx.fillRect(sx - 6, by, 6, bh);

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, by, sw, bh);
  ctx.clip();
  if (textureMode === "weave" && textureImg) {
    ctx.fillStyle = color;
    ctx.fillRect(sx, by, sw, bh);
    drawImageCover(ctx, textureImg, sx, by, sw, bh, 0.5, 0.5);
    const shade = ctx.createLinearGradient(sx, by, sx + sw, by + bh);
    shade.addColorStop(0, "rgba(255, 250, 242, 0.14)");
    shade.addColorStop(0.5, "rgba(0, 0, 0, 0)");
    shade.addColorStop(1, "rgba(10, 4, 8, 0.34)");
    ctx.fillStyle = shade;
    ctx.fillRect(sx, by, sw, bh);
  } else {
    drawClothBase(ctx, sx, by, sw, bh, color, textureImg, textureMode);
  }
  ctx.restore();

  // Skived seam crease + metallic foil fillet rule
  ctx.fillStyle = "rgba(8, 3, 6, 0.52)";
  ctx.fillRect(sx - 1, by, 1.4, bh);
  ctx.fillStyle = "rgba(255, 250, 240, 0.24)";
  ctx.fillRect(sx + 0.5, by, 1, bh);
  if (foilLine) {
    ctx.fillStyle = foilLine;
    ctx.fillRect(sx + Math.max(3, bw * 0.015), by, Math.max(1.5, bw * 0.0042), bh);
  }
}

// Realistic 3D RTL Arabic hardcover book mirroring covers.css + binding.css.
function drawMiniHardbook(ctx, bx, by, bw, bh, cfg, theme, photoImg, designAssets) {
  const design = normalizeCoverDesign(cfg.design);
  const baseImg = designAssets?.baseImg || null;
  const trimImg = designAssets?.trimImg || null;
  const depthX = Math.round(bw * 0.044);
  const depthY = Math.round(depthX * 0.92);
  const backCloth = mixHex(theme.cloth, "#090406", 0.26);
  const caption = (cfg.coverCaption || "").trim();
  const displayCaption = caption || (design === "linenFoil" ? (cfg.coverTitle || defaults.coverTitle).trim() : "");
  const gradName = (cfg.graduateName || "").trim();
  const namePlace = cfg.namePlace || "coverBottom";
  const nameOnCover = Boolean(gradName && (namePlace === "coverTop" || namePlace === "coverBottom"));

  // 1. Soft floor & contact shadow beneath the upright volume
  ctx.save();
  ctx.shadowColor = "rgba(18, 9, 12, 0.34)";
  ctx.shadowBlur = 42;
  ctx.shadowOffsetX = -10;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = backCloth;
  roundRectCornersPath(ctx, bx - depthX * 0.72, by + depthY * 0.26, bw + depthX * 0.72, bh + depthY * 0.84, [5, 16, 16, 6]);
  ctx.fill();
  ctx.restore();

  // 2. Bookmark ribbon peeking gracefully below the bottom page edge
  const ribX = bx + bw * 0.26;
  const ribW = Math.max(12, Math.round(bw * 0.044));
  const ribTop = by + bh + depthY * 0.4;
  const ribLen = Math.round(bh * 0.072);
  ctx.save();
  ctx.shadowColor = "rgba(18, 8, 12, 0.3)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  const ribGrad = ctx.createLinearGradient(ribX, ribTop, ribX + ribW, ribTop);
  ribGrad.addColorStop(0, mixHex(theme.cloth, "#000000", 0.34));
  ribGrad.addColorStop(0.38, mixHex(theme.cloth, "#ffffff", 0.16));
  ribGrad.addColorStop(0.75, theme.cloth);
  ribGrad.addColorStop(1, mixHex(theme.cloth, "#000000", 0.38));
  ctx.fillStyle = ribGrad;
  ctx.beginPath();
  ctx.moveTo(ribX, ribTop);
  ctx.lineTo(ribX + ribW, ribTop);
  ctx.lineTo(ribX + ribW * 0.96, ribTop + ribLen);
  ctx.lineTo(ribX + ribW * 0.48, ribTop + ribLen * 0.78);
  ctx.lineTo(ribX, ribTop + ribLen);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. Back cover board projecting slightly on left & bottom
  ctx.save();
  ctx.fillStyle = backCloth;
  roundRectCornersPath(ctx, bx - depthX * 0.72, by + depthY * 0.22, bw + depthX * 0.72, bh + depthY * 0.86, [5, 16, 16, 6]);
  ctx.fill();
  ctx.restore();

  // 4. Cream page block: left fore-edge + bottom tail edge
  const pageLeftX = bx - depthX * 0.42;
  const pageLeftW = depthX * 0.48;
  ctx.save();
  ctx.fillStyle = "#f2e5cb";
  roundRectCornersPath(ctx, pageLeftX, by + depthY * 0.28, pageLeftW + 4, bh + depthY * 0.56, [3, 0, 0, 4]);
  ctx.fill();
  ctx.strokeStyle = "rgba(155, 134, 102, 0.48)";
  ctx.lineWidth = 1;
  for (let px = pageLeftX + 2.5; px < bx; px += 3.2) {
    ctx.beginPath();
    ctx.moveTo(px, by + depthY * 0.3);
    ctx.lineTo(px, by + bh + depthY * 0.8);
    ctx.stroke();
  }
  ctx.restore();

  const tailY = by + bh - 2;
  const tailH = Math.max(8, depthY * 0.78);
  ctx.save();
  ctx.fillStyle = "#f3e7ce";
  roundRectCornersPath(ctx, pageLeftX, tailY, bw + depthX * 0.42 - bw * 0.055, tailH, [0, 0, 4, 4]);
  ctx.fill();
  ctx.strokeStyle = "rgba(150, 128, 96, 0.46)";
  ctx.lineWidth = 1;
  for (let py = tailY + 3; py < tailY + tailH - 1.5; py += 3.2) {
    ctx.beginPath();
    ctx.moveTo(pageLeftX + 2, py);
    ctx.lineTo(bx + bw * 0.94, py);
    ctx.stroke();
  }
  // Subtle overhang shadow cast by front board onto pages
  const pageShadow = ctx.createLinearGradient(0, tailY, 0, tailY + tailH);
  pageShadow.addColorStop(0, "rgba(48, 30, 18, 0.3)");
  pageShadow.addColorStop(0.5, "rgba(48, 30, 18, 0.06)");
  pageShadow.addColorStop(1, "rgba(48, 30, 18, 0.14)");
  ctx.fillStyle = pageShadow;
  ctx.fillRect(pageLeftX, tailY, bw + depthX * 0.42 - bw * 0.055, tailH);
  ctx.restore();

  // 5. Rounded cloth spine tail wrapping the bottom-right corner (RTL Arabic spine)
  const spineW = bw * 0.095;
  ctx.save();
  const spineTailG = ctx.createLinearGradient(bx + bw - spineW, 0, bx + bw, 0);
  spineTailG.addColorStop(0, mixHex(theme.cloth, "#000000", 0.32));
  spineTailG.addColorStop(0.36, theme.cloth);
  spineTailG.addColorStop(0.7, mixHex(theme.cloth, "#ffffff", 0.14));
  spineTailG.addColorStop(1, mixHex(theme.cloth, "#000000", 0.24));
  ctx.fillStyle = spineTailG;
  roundRectCornersPath(ctx, bx + bw - spineW, by + bh - 4, spineW, depthY + 5, [0, 0, 14, 6]);
  ctx.fill();
  ctx.restore();

  // 6. Front hardcover face
  ctx.save();
  roundRectCornersPath(ctx, bx, by, bw, bh, [4, 15, 13, 4]);
  ctx.clip();

  const foilTextFill = makeFoilGradient(ctx, bx + bw * 0.1, by + bh * 0.46, bx + bw * 0.9, by + bh * 0.54, theme.foil);
  const coverSizeRatio = Math.max(5.5, Math.min(11, Number(cfg.coverSize) || 8)) / 100;
  const nameSizeRatio = Math.max(4.5, Math.min(9, Number(cfg.nameSize) || 6)) / 100;
  const capFs = Math.round(bw * coverSizeRatio * 1.04);
  const nmFs = Math.round(bw * nameSizeRatio * 1.08);
  const textShadow = "rgba(0, 0, 0, 0.62)";

  if (design === "full" || design === "fullFrame") {
    ctx.fillStyle = "#140f12";
    ctx.fillRect(bx, by, bw, bh);
    drawBookCoverPhoto(ctx, photoImg, bx, by, bw, bh, { radius: 0, yAlign: 0.26, fallbackCloth: theme.cloth });

    // Bottom & top scrim matching covers.css
    const botScrim = ctx.createLinearGradient(0, by + bh * 0.45, 0, by + bh);
    const scrimBase = design === "full" ? mixHex(theme.cloth, "#09050a", 0.45) : "#0b070a";
    botScrim.addColorStop(0, rgba(scrimBase, 0));
    botScrim.addColorStop(0.52, rgba(scrimBase, 0.45));
    botScrim.addColorStop(1, rgba(scrimBase, 0.86));
    ctx.fillStyle = botScrim;
    ctx.fillRect(bx, by, bw, bh);

    if (nameOnCover && namePlace === "coverTop") {
      const topScrim = ctx.createLinearGradient(0, by, 0, by + bh * 0.3);
      topScrim.addColorStop(0, rgba(scrimBase, 0.78));
      topScrim.addColorStop(1, rgba(scrimBase, 0));
      ctx.fillStyle = topScrim;
      ctx.fillRect(bx, by, bw, bh * 0.32);
    }

    if (design === "fullFrame") {
      ctx.save();
      ctx.strokeStyle = theme.foil.f3;
      ctx.lineWidth = Math.max(1.5, bw * 0.0042);
      roundRectPath(ctx, bx + bw * 0.045, by + bh * 0.045, bw * 0.89, bh * 0.91, 2);
      ctx.stroke();
      ctx.strokeStyle = rgba(theme.foil.f2, 0.72);
      ctx.lineWidth = Math.max(1, bw * 0.0024);
      roundRectPath(ctx, bx + bw * 0.06, by + bh * 0.06, bw * 0.86, bh * 0.88, 1);
      ctx.stroke();
      ctx.restore();
    }

    if (displayCaption) {
      const capY = nameOnCover && namePlace === "coverBottom" ? by + bh * 0.78 : by + bh * 0.83;
      drawFittedText(ctx, displayCaption, bx + bw * 0.49, capY, {
        maxWidth: bw * 0.78,
        size: capFs,
        minSize: 16,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 10
      });
      drawFoilDivider(ctx, bx + bw * 0.49, capY + capFs * 0.82, bw * 0.28, theme.foil);
    }
    if (nameOnCover) {
      const ny = namePlace === "coverTop" ? by + bh * (design === "fullFrame" ? 0.12 : 0.09) : by + bh * (design === "fullFrame" ? 0.89 : 0.91);
      drawFittedText(ctx, gradName, bx + bw * 0.49, ny, {
        maxWidth: bw * 0.78,
        size: nmFs,
        minSize: 15,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: "rgba(0,0,0,0.8)",
        shadowBlur: 10
      });
    }
  } else if (design === "linenFoil") {
    drawClothBase(ctx, bx, by, bw, bh, theme.cloth, baseImg, "linen");
    // Blind-debossed sunken central panel + single hairline metallic border
    const panX = bx + bw * 0.095;
    const panY = by + bh * 0.085;
    const panW = bw * 0.75;
    const panH = bh * 0.83;
    ctx.fillStyle = "rgba(8, 3, 6, 0.12)";
    roundRectPath(ctx, panX, panY, panW, panH, 5);
    ctx.fill();
    ctx.strokeStyle = rgba(theme.foil.f2, 0.72);
    ctx.lineWidth = Math.max(1.2, bw * 0.003);
    roundRectPath(ctx, panX, panY, panW, panH, 5);
    ctx.stroke();

    const cx = bx + bw * 0.47;
    const emblemY = nameOnCover && namePlace === "coverTop" ? by + bh * 0.35 : by + bh * 0.28;
    drawGradCap(ctx, cx, emblemY, bw * 0.14, foilTextFill, "rgba(10,4,6,0.5)");

    if (displayCaption) {
      const capY = nameOnCover && namePlace === "coverTop" ? by + bh * 0.58 : by + bh * 0.5;
      drawFittedText(ctx, displayCaption, cx, capY, {
        maxWidth: bw * 0.66,
        size: capFs,
        minSize: 16,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
    if (nameOnCover) {
      const ny = namePlace === "coverTop" ? by + bh * 0.18 : displayCaption ? by + bh * 0.74 : by + bh * 0.54;
      drawFittedText(ctx, gradName, cx, ny, {
        maxWidth: bw * 0.66,
        size: nmFs,
        minSize: 15,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
  } else if (design === "leather") {
    drawClothBase(ctx, bx, by, bw, bh, theme.cloth, baseImg, "leather");
    // Blind-tooled frame + inner subtle metallic fillet (NO dashed border)
    ctx.strokeStyle = mixHex(theme.cloth, "#050204", 0.48);
    ctx.lineWidth = Math.max(1.4, bw * 0.0032);
    roundRectPath(ctx, bx + bw * 0.052, by + bh * 0.046, bw * 0.834, bh * 0.908, 6);
    ctx.stroke();
    ctx.strokeStyle = rgba(theme.foil.f2, 0.48);
    ctx.lineWidth = Math.max(1, bw * 0.002);
    roundRectPath(ctx, bx + bw * 0.064, by + bh * 0.058, bw * 0.81, bh * 0.884, 5);
    ctx.stroke();

    const cx = bx + bw * 0.47;
    if (!(nameOnCover && namePlace === "coverTop")) {
      drawGradCap(ctx, cx, by + bh * 0.105, bw * 0.1, foilTextFill, "rgba(10,4,6,0.5)");
    }
    const px = bx + bw * 0.195;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.2 : 0.175);
    const pw = bw * 0.56;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.46 : 0.59);
    drawDebossedCameoWell(ctx, photoImg, px, py, pw, ph, {
      radius: 6,
      cloth: theme.cloth,
      foilColor: rgba(theme.foil.f2, 0.78)
    });

    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverTop" ? 0.82 : 0.75), {
        maxWidth: bw * 0.74,
        size: capFs,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.1 : by + bh * 0.88, {
        maxWidth: bw * 0.74,
        size: nmFs,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
  } else if (design === "quarterBound") {
    drawClothBase(ctx, bx, by, bw, bh, "#e8decb", baseImg, "linen");
    const burnished = makeBurnishedFoil(cfg.foil, theme.cloth);
    const burnishedFill = makeFoilGradient(ctx, bx + bw * 0.08, by + bh * 0.72, bx + bw * 0.7, by + bh * 0.86, burnished);
    drawQuarterSpine(ctx, bx, by, bw, bh, 0.74, {
      color: theme.cloth,
      textureImg: trimImg,
      textureMode: "leather",
      foilLine: theme.foil.f2
    });
    const px = bx + bw * 0.115;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.195 : 0.14);
    const pw = bw * 0.55;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.5 : 0.65);
    drawTippedInPlate(ctx, photoImg, px, py, pw, ph, { pad: 4.5, borderColor: "#f7f1e5", fallbackCloth: theme.cloth });

    const cx = bx + bw * 0.39;
    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverTop" ? 0.83 : 0.76), {
        maxWidth: bw * 0.62,
        size: capFs * 0.94,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: burnishedFill
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.095 : by + bh * 0.88, {
        maxWidth: bw * 0.62,
        size: nmFs * 0.94,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: burnishedFill
      });
    }
  } else if (design === "printBoard") {
    // Exposed 15.5% colored linen spine + warm matte ivory partial dust jacket
    drawClothBase(ctx, bx, by, bw, bh, "#f5efe3", baseImg, "linen");
    const burnished = makeBurnishedFoil(cfg.foil, theme.cloth);
    const burnishedFill = makeFoilGradient(ctx, bx + bw * 0.08, by + bh * 0.75, bx + bw * 0.78, by + bh * 0.9, burnished);
    drawQuarterSpine(ctx, bx, by, bw, bh, 0.845, {
      color: theme.cloth,
      textureImg: trimImg,
      textureMode: "linen",
      foilLine: null
    });
    const px = bx + bw * 0.055;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.16 : 0.055);
    const pw = bw * 0.74;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.62 : 0.84);
    drawBookCoverPhoto(ctx, photoImg, px, py, pw, ph, { radius: 2, yAlign: 0.25, fallbackCloth: theme.cloth });

    const rx = bx + bw * 0.79;
    if (displayCaption) {
      const capY = nameOnCover && namePlace === "coverBottom" ? by + bh * 0.8 : by + bh * 0.85;
      ctx.fillStyle = burnished.f2;
      ctx.fillRect(rx - bw * 0.22, capY - capFs * 0.9, bw * 0.22, Math.max(1.5, bw * 0.003));
      drawFittedText(ctx, displayCaption, rx, capY, {
        maxWidth: bw * 0.72,
        size: capFs * 0.94,
        minSize: 15,
        maxLines: 1,
        align: "right",
        fontKey: theme.coverFontKey,
        color: burnishedFill
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, rx, namePlace === "coverTop" ? by + bh * 0.09 : by + bh * 0.91, {
        maxWidth: bw * 0.72,
        size: nmFs * 0.94,
        minSize: 14,
        maxLines: 1,
        align: "right",
        fontKey: theme.nameFontKey,
        color: burnishedFill
      });
    }
  } else if (design === "velvet") {
    drawClothBase(ctx, bx, by, bw, bh, theme.cloth, baseImg, "velvet");
    const px = bx + bw * 0.175;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.205 : 0.15);
    const pw = bw * 0.6;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.49 : 0.64);
    drawDebossedCameoWell(ctx, photoImg, px, py, pw, ph, {
      radius: 5,
      arch: true,
      cloth: theme.cloth,
      matColor: "#f3ead8",
      foilColor: rgba(theme.foil.f2, 0.82)
    });

    const cx = bx + bw * 0.475;
    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverBottom" ? 0.77 : 0.82), {
        maxWidth: bw * 0.76,
        size: capFs,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.09 : by + bh * 0.89, {
        maxWidth: bw * 0.76,
        size: nmFs,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
  } else if (design === "jordanBand" || design === "palestineBand") {
    drawClothBase(ctx, bx, by, bw, bh, theme.cloth, baseImg, "linen");
    drawQuarterSpine(ctx, bx, by, bw, bh, 0.765, {
      color: design === "jordanBand" ? "#8a2232" : "#242628",
      textureImg: trimImg,
      textureMode: "weave",
      foilLine: theme.foil.f2
    });
    const px = bx + bw * 0.105;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.19 : 0.135);
    const pw = bw * 0.575;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.51 : 0.66);
    drawTippedInPlate(ctx, photoImg, px, py, pw, ph, { pad: 4.5, borderColor: "#f6efe2", fallbackCloth: theme.cloth });

    const cx = bx + bw * 0.39;
    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverTop" ? 0.83 : 0.77), {
        maxWidth: bw * 0.64,
        size: capFs * 0.94,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.09 : by + bh * 0.89, {
        maxWidth: bw * 0.64,
        size: nmFs * 0.94,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
  } else if (design === "tatreez") {
    ctx.fillStyle = "#ded0b7";
    ctx.fillRect(bx, by, bw, bh);
    if (baseImg) drawImageCover(ctx, baseImg, bx, by, bw, bh, 0.5, 1.0);
    const burnished = makeBurnishedFoil(cfg.foil, theme.cloth);
    const burnishedFill = makeFoilGradient(ctx, bx + bw * 0.08, by + bh * 0.6, bx + bw * 0.76, by + bh * 0.76, burnished);
    drawQuarterSpine(ctx, bx, by, bw, bh, 0.85, {
      color: theme.cloth,
      textureImg: trimImg,
      textureMode: "linen",
      foilLine: theme.foil.f2
    });
    const px = bx + bw * 0.125;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.16 : 0.095);
    const pw = bw * 0.615;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.45 : 0.6);
    drawTippedInPlate(ctx, photoImg, px, py, pw, ph, { pad: 5, borderColor: "#fbf4e6", fallbackCloth: "#7d1626" });

    const cx = bx + bw * 0.43;
    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverBottom" ? 0.63 : 0.66), {
        maxWidth: bw * 0.72,
        size: capFs * 0.92,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: burnishedFill
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.08 : by + bh * 0.73, {
        maxWidth: bw * 0.72,
        size: nmFs * 0.92,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: burnishedFill
      });
    }
  } else {
    // linenMount — recessed cameo well on fine woven buckram + blind-debossed outer ring
    drawClothBase(ctx, bx, by, bw, bh, theme.cloth, baseImg, "linen");
    const px = bx + bw * 0.16;
    const py = by + bh * (nameOnCover && namePlace === "coverTop" ? 0.205 : 0.14);
    const pw = bw * 0.63;
    const ph = bh * (displayCaption || (nameOnCover && namePlace === "coverBottom") ? 0.5 : 0.65);

    ctx.strokeStyle = mixHex(theme.cloth, "#060204", 0.45);
    ctx.lineWidth = Math.max(1.2, bw * 0.0028);
    roundRectPath(ctx, px - 10, py - 10, pw + 20, ph + 20, 6);
    ctx.stroke();

    drawDebossedCameoWell(ctx, photoImg, px, py, pw, ph, { radius: 4, cloth: theme.cloth });

    const cx = bx + bw * 0.475;
    if (displayCaption) {
      drawFittedText(ctx, displayCaption, cx, by + bh * (nameOnCover && namePlace === "coverTop" ? 0.83 : 0.76), {
        maxWidth: bw * 0.76,
        size: capFs * 0.96,
        minSize: 15,
        maxLines: 2,
        fontKey: theme.coverFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
    if (nameOnCover) {
      drawFittedText(ctx, gradName, cx, namePlace === "coverTop" ? by + bh * 0.095 : by + bh * 0.88, {
        maxWidth: bw * 0.76,
        size: nmFs * 0.95,
        minSize: 14,
        maxLines: 1,
        fontKey: theme.nameFontKey,
        color: foilTextFill,
        shadowColor: textShadow,
        shadowBlur: 2,
        shadowOffsetY: 1.5
      });
    }
  }

  // 7. Realistic RTL right-edge French groove (11% width) & directional 4-edge board bevel
  const grooveW = bw * 0.11;
  const grooveG = ctx.createLinearGradient(bx + bw - grooveW, 0, bx + bw, 0);
  grooveG.addColorStop(0, "rgba(16, 8, 12, 0)");
  grooveG.addColorStop(0.2, "rgba(12, 5, 10, 0.44)");
  grooveG.addColorStop(0.28, "rgba(12, 5, 10, 0.34)");
  grooveG.addColorStop(0.36, "rgba(255, 250, 242, 0.3)");
  grooveG.addColorStop(0.5, "rgba(255, 250, 242, 0.08)");
  grooveG.addColorStop(0.7, "rgba(16, 8, 12, 0.04)");
  grooveG.addColorStop(1, "rgba(10, 4, 8, 0.38)");
  ctx.fillStyle = grooveG;
  ctx.fillRect(bx + bw - grooveW, by, grooveW, bh);

  // Directional top/left highlight + bottom/right bevel shadow
  ctx.strokeStyle = "rgba(255, 252, 244, 0.3)";
  ctx.lineWidth = 1.4;
  roundRectCornersPath(ctx, bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5, [4, 15, 13, 4]);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// Style 1: photo-blend («صورة وQR»)
// ============================================================================
function renderPhotoBlend(ctx, W, H, isStory, cfg, theme, { qrImg, photoImg, shortLink, showUrl }) {
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();

  // 1. Full-bleed portrait or luxury cloth backdrop
  if (photoImg) {
    drawImageCover(ctx, photoImg, 0, 0, W, H, 0.5, 0.22);

    // Subtle top depth whisper
    const topWash = ctx.createLinearGradient(0, 0, 0, H * 0.16);
    topWash.addColorStop(0, "rgba(10, 6, 8, 0.2)");
    topWash.addColorStop(1, "rgba(10, 6, 8, 0)");
    ctx.fillStyle = topWash;
    ctx.fillRect(0, 0, W, H * 0.16);

    // Smooth editorial bottom gradient scrim into deep cloth tone
    const scrim = ctx.createLinearGradient(0, H * 0.36, 0, H);
    scrim.addColorStop(0, rgba(theme.deepCloth, 0));
    scrim.addColorStop(0.32, rgba(theme.deepCloth, 0.42));
    scrim.addColorStop(0.68, rgba(theme.deepCloth, 0.8));
    scrim.addColorStop(1, rgba(theme.deepCloth, 0.9));
    ctx.fillStyle = scrim;
    ctx.fillRect(0, H * 0.36, W, H * 0.64);
  } else {
    // Deep luxury cloth radial backdrop when photo is unavailable
    const rad = ctx.createRadialGradient(W * 0.5, H * 0.28, 40, W * 0.5, H * 0.45, Math.max(W, H) * 0.76);
    rad.addColorStop(0, mixHex(theme.inkCloth, "#ffffff", 0.16));
    rad.addColorStop(0.5, theme.inkCloth);
    rad.addColorStop(1, theme.deepCloth);
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);

    // Subtle foil graduation crest in upper space
    const crestFill = makeFoilGradient(ctx, W * 0.38, H * 0.18, W * 0.62, H * 0.32, theme.foil);
    drawGradCap(ctx, W / 2, isStory ? H * 0.26 : H * 0.24, isStory ? 186 : 204, crestFill, "rgba(0,0,0,0.32)");
    drawFoilDivider(ctx, W / 2, isStory ? H * 0.34 : H * 0.33, 200, theme.foil);
  }

  // 2. Single ultra-fine foil inner hairline around the plaque
  const inset = isStory ? 30 : 34;
  ctx.save();
  ctx.strokeStyle = rgba(theme.foil.soft, 0.56);
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, inset, inset, W - inset * 2, H - inset * 2, 22);
  ctx.stroke();
  ctx.restore();

  // 3. Lower floating warm-ivory glass card
  const cardX = isStory ? 84 : 108;
  const cardW = W - cardX * 2;
  const cardH = isStory ? 856 : 830;
  const cardY = isStory ? H - cardH - 122 : H - cardH - 82;

  ctx.save();
  ctx.shadowColor = "rgba(14, 7, 10, 0.36)";
  ctx.shadowBlur = 52;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = "rgba(255, 253, 248, 0.96)";
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = rgba(theme.foil.line, 0.78);
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, cardX + 0.9, cardY + 0.9, cardW - 1.8, cardH - 1.8, 34);
  ctx.stroke();
  ctx.restore();

  // Top metallic accent mark
  drawFoilDivider(ctx, W / 2, cardY + 32, 86, theme.foil);

  // Typography header inside glass card (measured symmetrically for tall Arabic fonts)
  const titleSize = isStory ? 48 : 52;
  const titleM = measureFittedText(ctx, title, {
    maxWidth: cardW - 92,
    size: titleSize,
    minSize: 30,
    maxLines: 1,
    fontKey: theme.coverFontKey
  });
  const titleCenterY = cardY + (gradName ? 46 : 56) + titleM.totalHeight / 2;
  drawFittedText(ctx, title, W / 2, titleCenterY, {
    maxWidth: cardW - 92,
    size: titleSize,
    minSize: 30,
    maxLines: 1,
    fontKey: theme.coverFontKey,
    color: theme.inkCloth
  });

  let headerEnd = titleCenterY + titleM.totalHeight / 2;
  if (gradName) {
    const nameSize = isStory ? 36 : 38;
    const nameM = measureFittedText(ctx, gradName, {
      maxWidth: cardW - 104,
      size: nameSize,
      minSize: 24,
      maxLines: 1,
      fontKey: theme.nameFontKey
    });
    const nameCenterY = headerEnd + 8 + nameM.totalHeight / 2;
    drawFittedText(ctx, gradName, W / 2, nameCenterY, {
      maxWidth: cardW - 104,
      size: nameSize,
      minSize: 24,
      maxLines: 1,
      fontKey: theme.nameFontKey,
      color: theme.foil.deep
    });
    headerEnd = nameCenterY + nameM.totalHeight / 2;
  }

  // Bottom CTA + optional URL
  const cardBottom = cardY + cardH;
  const urlY = cardBottom - 44;
  const ctaY = showUrl ? cardBottom - 98 : cardBottom - 68;
  const footerTop = ctaY - 34;

  // Dynamically center QR island in the exact available space
  const idealQr = isStory ? (gradName ? 454 : 476) : (gradName ? 492 : 520);
  const availH = Math.max(380, footerTop - headerEnd - 24);
  const islandSize = Math.min(idealQr, Math.floor(availH));
  const qrY = headerEnd + (footerTop - headerEnd - islandSize) / 2;

  drawQrIsland(ctx, qrImg, W / 2, qrY, islandSize, {
    borderColor: rgba(theme.foil.line, 0.34),
    shadow: { color: "rgba(38, 22, 18, 0.08)", blur: 18, y: 6 }
  });

  drawFittedText(ctx, CTA_COPY, W / 2, ctaY, {
    maxWidth: cardW - 84,
    size: isStory ? 34 : 36,
    minSize: 24,
    maxLines: 1,
    fontKey: "classic",
    color: theme.inkCloth
  });

  if (showUrl) {
    drawShortUrl(ctx, shortLink, W / 2, urlY, {
      maxWidth: cardW - 96,
      size: isStory ? 21 : 22,
      color: rgba(theme.inkCloth, 0.62)
    });
  }
}

// ============================================================================
// Style 2: book-showcase («الدفتر كامل»)
// ============================================================================
function renderBookShowcase(ctx, W, H, isStory, cfg, theme, { qrImg, photoImg, sceneImg, designImg, shortLink, showUrl, preview }) {
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const namePlace = cfg.namePlace || "coverBottom";
  const nameShownOnCover = Boolean(gradName && (namePlace === "coverTop" || namePlace === "coverBottom"));
  const showNameOnCard = Boolean(gradName && !nameShownOnCover);

  // 1. Softly toned book scene backdrop with atmospheric vignette
  drawSceneBackdrop(ctx, W, H, theme, sceneImg, { isStory, softFocus: false, preview });

  if (theme.isDarkScene) {
    const aura = ctx.createRadialGradient(W * 0.5, H * 0.24, 40, W * 0.5, H * 0.34, Math.max(W, H) * 0.72);
    aura.addColorStop(0, "rgba(255, 244, 218, 0.14)");
    aura.addColorStop(0.55, "rgba(10, 14, 28, 0.14)");
    aura.addColorStop(1, "rgba(6, 10, 20, 0.44)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = "rgba(252, 246, 236, 0.22)";
    ctx.fillRect(0, 0, W, H);
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.34, Math.min(W, H) * 0.22, W * 0.5, H * 0.5, Math.max(W, H) * 0.76);
    vig.addColorStop(0, "rgba(255, 250, 240, 0.12)");
    vig.addColorStop(1, "rgba(42, 24, 18, 0.18)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Top ~44%: Realistic 3D hardcover graduation book
  const bookW = isStory ? 426 : 422;
  const bookH = Math.round(bookW / 0.74);
  const bookX = Math.round((W - bookW) / 2 + 8);
  const bookY = isStory ? 132 : 90;
  drawMiniHardbook(ctx, bookX, bookY, bookW, bookH, cfg, theme, photoImg, designImg);

  // 3. Bottom ~50%: Sleek floating warm-ivory QR plaque card
  const cardX = isStory ? 84 : 108;
  const cardW = W - cardX * 2;
  const cardY = isStory ? 832 : 776;
  const cardH = isStory ? H - cardY - 124 : H - cardY - 86;

  ctx.save();
  ctx.shadowColor = theme.isDarkScene ? "rgba(4, 6, 14, 0.48)" : "rgba(38, 22, 16, 0.22)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "rgba(255, 253, 248, 0.96)";
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = rgba(theme.foil.line, 0.75);
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, cardX + 0.9, cardY + 0.9, cardW - 1.8, cardH - 1.8, 34);
  ctx.stroke();
  ctx.restore();

  drawFoilDivider(ctx, W / 2, cardY + 32, 86, theme.foil);

  const titleSize = isStory ? 50 : 54;
  const titleM = measureFittedText(ctx, title, {
    maxWidth: cardW - 92,
    size: titleSize,
    minSize: 30,
    maxLines: 1,
    fontKey: theme.coverFontKey
  });
  const titleCenterY = cardY + (showNameOnCard ? 46 : 56) + titleM.totalHeight / 2;
  drawFittedText(ctx, title, W / 2, titleCenterY, {
    maxWidth: cardW - 92,
    size: titleSize,
    minSize: 30,
    maxLines: 1,
    fontKey: theme.coverFontKey,
    color: theme.inkCloth
  });

  let headerEnd = titleCenterY + titleM.totalHeight / 2;
  if (showNameOnCard) {
    const nameSize = isStory ? 38 : 40;
    const nameM = measureFittedText(ctx, gradName, {
      maxWidth: cardW - 104,
      size: nameSize,
      minSize: 24,
      maxLines: 1,
      fontKey: theme.nameFontKey
    });
    const nameCenterY = headerEnd + 8 + nameM.totalHeight / 2;
    drawFittedText(ctx, gradName, W / 2, nameCenterY, {
      maxWidth: cardW - 104,
      size: nameSize,
      minSize: 24,
      maxLines: 1,
      fontKey: theme.nameFontKey,
      color: theme.foil.deep
    });
    headerEnd = nameCenterY + nameM.totalHeight / 2;
  }

  const cardBottom = cardY + cardH;
  const urlY = cardBottom - 46;
  const ctaY = showUrl ? cardBottom - 102 : cardBottom - 72;
  const footerTop = ctaY - 36;

  const idealQr = isStory ? (showNameOnCard ? 466 : 480) : (showNameOnCard ? 504 : 532);
  const availH = Math.max(390, footerTop - headerEnd - 26);
  const islandSize = Math.min(idealQr, Math.floor(availH));
  const qrY = headerEnd + (footerTop - headerEnd - islandSize) / 2;

  drawQrIsland(ctx, qrImg, W / 2, qrY, islandSize, {
    borderColor: rgba(theme.foil.line, 0.34),
    shadow: { color: "rgba(38, 22, 18, 0.08)", blur: 18, y: 6 }
  });

  drawFittedText(ctx, CTA_COPY, W / 2, ctaY, {
    maxWidth: cardW - 84,
    size: isStory ? 36 : 38,
    minSize: 24,
    maxLines: 1,
    fontKey: "classic",
    color: theme.inkCloth
  });

  if (showUrl) {
    drawShortUrl(ctx, shortLink, W / 2, urlY, {
      maxWidth: cardW - 96,
      size: isStory ? 22 : 22,
      color: rgba(theme.inkCloth, 0.62)
    });
  }
}

// ============================================================================
// Style 3: scene-card («خلفية الدفتر»)
// ============================================================================
function renderSceneCard(ctx, W, H, isStory, cfg, theme, { qrImg, photoImg, sceneImg, shortLink, showUrl, preview }) {
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const showMedallion = Boolean(photoImg && cfg.design !== "linenFoil");

  // 1. Soft-focus book scene mat with calm luxury veil
  drawSceneBackdrop(ctx, W, H, theme, sceneImg, { isStory, softFocus: true, preview });

  if (theme.isDarkScene) {
    ctx.fillStyle = "rgba(10, 14, 24, 0.34)";
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = "rgba(250, 243, 233, 0.36)";
    ctx.fillRect(0, 0, W, H);
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.28, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vig.addColorStop(0, "rgba(255, 252, 246, 0)");
    vig.addColorStop(1, "rgba(44, 26, 18, 0.16)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Generous centered floating matte-ivory card
  const cardX = isStory ? 92 : 114;
  const cardW = W - cardX * 2;
  const cardY = isStory ? 176 : 138;
  const cardH = isStory ? H - cardY - 196 : H - cardY - 138;

  ctx.save();
  ctx.shadowColor = theme.isDarkScene ? "rgba(4, 6, 14, 0.44)" : "rgba(38, 22, 16, 0.2)";
  ctx.shadowBlur = 58;
  ctx.shadowOffsetY = 22;
  ctx.fillStyle = "rgba(255, 253, 248, 0.95)";
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 38);
  ctx.fill();
  ctx.restore();

  // Single delicate 1.6px foil hairline
  ctx.save();
  ctx.strokeStyle = rgba(theme.foil.line, 0.78);
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, cardX + 0.8, cardY + 0.8, cardW - 1.6, cardH - 1.6, 38);
  ctx.stroke();
  ctx.restore();

  // 3. Optional circular portrait medallion (skipped cleanly on linenFoil or when photo unavailable)
  let cursorY;
  if (showMedallion) {
    const medR = isStory ? 110 : 114;
    const medY = cardY + (isStory ? 174 : 168);
    drawPortraitMedallion(ctx, photoImg, W / 2, medY, medR, theme);
    cursorY = medY + medR + (isStory ? 54 : 48);
  } else {
    const crestFill = makeFoilGradient(ctx, W / 2 - 48, cardY + 86, W / 2 + 48, cardY + 148, theme.foil);
    drawGradCap(ctx, W / 2, cardY + (isStory ? 132 : 122), 78, crestFill);
    drawFoilDivider(ctx, W / 2, cardY + (isStory ? 186 : 174), 120, theme.foil);
    cursorY = cardY + (isStory ? 256 : 238);
  }

  // 4. Book title + optional graduate name
  const titleMeasure = measureFittedText(ctx, title, {
    maxWidth: cardW - 110,
    size: isStory ? 60 : 64,
    minSize: 34,
    maxLines: 2,
    fontKey: theme.coverFontKey
  });
  const titleCenterY = cursorY + titleMeasure.totalHeight / 2;
  drawFittedText(ctx, title, W / 2, titleCenterY, {
    maxWidth: cardW - 110,
    size: isStory ? 60 : 64,
    minSize: 34,
    maxLines: 2,
    fontKey: theme.coverFontKey,
    color: theme.inkCloth
  });

  let headerEnd = titleCenterY + titleMeasure.totalHeight / 2;
  if (gradName) {
    const nameMeasure = measureFittedText(ctx, gradName, {
      maxWidth: cardW - 120,
      size: isStory ? 44 : 46,
      minSize: 28,
      maxLines: 1,
      fontKey: theme.nameFontKey
    });
    const nameCenterY = headerEnd + 24 + nameMeasure.totalHeight / 2;
    drawFittedText(ctx, gradName, W / 2, nameCenterY, {
      maxWidth: cardW - 120,
      size: isStory ? 44 : 46,
      minSize: 28,
      maxLines: 1,
      fontKey: theme.nameFontKey,
      color: theme.foil.deep
    });
    headerEnd = nameCenterY + nameMeasure.totalHeight / 2;
  }

  // 5. Spacious pure-white QR island centered between header and bottom CTA/URL
  const cardBottom = cardY + cardH;
  const urlY = cardBottom - (isStory ? 72 : 68);
  const ctaY = showUrl ? cardBottom - (isStory ? 142 : 134) : cardBottom - (isStory ? 104 : 98);
  const footerTop = ctaY - 40;

  const idealQr = isStory ? 470 : 522;
  const availH = Math.max(400, footerTop - headerEnd - 44);
  const islandSize = Math.min(idealQr, Math.floor(availH));
  const qrY = headerEnd + (footerTop - headerEnd - islandSize) / 2;

  drawQrIsland(ctx, qrImg, W / 2, qrY, islandSize, {
    borderColor: rgba(theme.foil.line, 0.38),
    shadow: { color: "rgba(38, 22, 18, 0.08)", blur: 20, y: 6 }
  });

  drawFittedText(ctx, CTA_COPY, W / 2, ctaY, {
    maxWidth: cardW - 96,
    size: isStory ? 38 : 40,
    minSize: 26,
    maxLines: 1,
    fontKey: "classic",
    color: theme.inkCloth
  });

  if (showUrl) {
    drawShortUrl(ctx, shortLink, W / 2, urlY, {
      maxWidth: cardW - 110,
      size: isStory ? 22 : 23,
      color: rgba(theme.inkCloth, 0.6)
    });
  }
}

// ============================================================================
// Style 4: minimal-print («بسيط للطباعة»)
// ============================================================================
function renderMinimalPrint(ctx, W, H, isStory, cfg, theme, { qrImg, photoImg, sceneImg, shortLink, showUrl }) {
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const showMedallion = Boolean(photoImg && cfg.design !== "linenFoil");

  // 1. Open bright warm-alabaster surface (~85%+ unprinted light background)
  ctx.fillStyle = "#fcfaf5";
  ctx.fillRect(0, 0, W, H);

  // 2. Tasteful 12% top accent band filled with owner's scene texture (or cloth tone if plain)
  const bandH = Math.round(H * 0.12);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, bandH);
  ctx.clip();
  if (sceneImg && theme.scene !== "plain") {
    const [xa, ya] = sceneAlignment(theme.scene, isStory);
    drawImageCover(ctx, sceneImg, 0, 0, W, Math.max(bandH * 2.4, W * 0.42), xa, ya);
    // Gentle tone veil for refined print consistency
    ctx.fillStyle = theme.isDarkScene ? "rgba(10, 14, 24, 0.14)" : "rgba(252, 248, 240, 0.12)";
    ctx.fillRect(0, 0, W, bandH);
  } else {
    const bandG = ctx.createLinearGradient(0, 0, W, bandH);
    bandG.addColorStop(0, mixHex(theme.inkCloth, "#ffffff", 0.14));
    bandG.addColorStop(0.5, theme.inkCloth);
    bandG.addColorStop(1, mixHex(theme.inkCloth, "#0d0609", 0.16));
    ctx.fillStyle = bandG;
    ctx.fillRect(0, 0, W, bandH);
  }
  ctx.restore();

  // Delicate 2px metallic foil line edging the top band
  ctx.fillStyle = makeFoilGradient(ctx, 0, bandH, W, bandH, theme.foil);
  ctx.fillRect(0, bandH - 1, W, 2.5);

  // 3. Crisp circular portrait medallion centered across the band's lower edge
  let cursorY;
  if (showMedallion) {
    const medR = isStory ? 106 : 112;
    drawPortraitMedallion(ctx, photoImg, W / 2, bandH, medR, theme, {
      outerHaloColor: "#fcfaf5",
      haloWidth: 9
    });
    cursorY = bandH + medR + (isStory ? 68 : 60);
  } else {
    const crestR = isStory ? 54 : 58;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, bandH, crestR + 7, 0, Math.PI * 2);
    ctx.fillStyle = "#fcfaf5";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W / 2, bandH, crestR, 0, Math.PI * 2);
    ctx.fillStyle = "#fcfaf5";
    ctx.fill();
    ctx.strokeStyle = makeFoilGradient(ctx, W / 2 - crestR, bandH - crestR, W / 2 + crestR, bandH + crestR, theme.foil);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    const capFill = makeFoilGradient(ctx, W / 2 - 36, bandH - 26, W / 2 + 36, bandH + 26, theme.foil);
    drawGradCap(ctx, W / 2, bandH + 2, crestR * 1.12, capFill);
    cursorY = bandH + crestR + (isStory ? 84 : 74);
  }

  // Safe print horizontal margin (>= 7%)
  const safeX = Math.round(W * 0.085);
  const contentW = W - safeX * 2;

  // 4. Clean typography (Title + Graduate Name)
  const titleMeasure = measureFittedText(ctx, title, {
    maxWidth: contentW,
    size: isStory ? 62 : 68,
    minSize: 36,
    maxLines: 2,
    fontKey: theme.coverFontKey
  });
  const titleCenterY = cursorY + titleMeasure.totalHeight / 2;
  drawFittedText(ctx, title, W / 2, titleCenterY, {
    maxWidth: contentW,
    size: isStory ? 62 : 68,
    minSize: 36,
    maxLines: 2,
    fontKey: theme.coverFontKey,
    color: theme.inkCloth
  });

  let headerEnd = titleCenterY + titleMeasure.totalHeight / 2;
  if (gradName) {
    const nameMeasure = measureFittedText(ctx, gradName, {
      maxWidth: contentW - 24,
      size: isStory ? 44 : 48,
      minSize: 28,
      maxLines: 1,
      fontKey: theme.nameFontKey
    });
    const nameCenterY = headerEnd + 26 + nameMeasure.totalHeight / 2;
    drawFittedText(ctx, gradName, W / 2, nameCenterY, {
      maxWidth: contentW - 24,
      size: isStory ? 44 : 48,
      minSize: 28,
      maxLines: 1,
      fontKey: theme.nameFontKey,
      color: theme.foil.deep
    });
    headerEnd = nameCenterY + nameMeasure.totalHeight / 2;
  }

  // Minimal hairline accent below typography
  drawFoilDivider(ctx, W / 2, headerEnd + 36, 108, theme.foil);
  headerEnd += 52;

  // 5. Large pure-white high-contrast QR island + clean CTA & subtle URL within >= 7% print margins
  const safeBottom = Math.round(H * (isStory ? 0.095 : 0.082));
  const urlY = H - safeBottom;
  const ctaY = showUrl ? urlY - (isStory ? 84 : 76) : urlY - (isStory ? 34 : 28);
  const footerTop = ctaY - 46;

  const idealQr = isStory ? 476 : 536;
  const availH = Math.max(410, footerTop - headerEnd - 54);
  const islandSize = Math.min(idealQr, Math.floor(availH));
  const qrY = headerEnd + (footerTop - headerEnd - islandSize) / 2;

  drawQrIsland(ctx, qrImg, W / 2, qrY, islandSize, {
    borderColor: mixHex(theme.foil.line, "#e4d8c5", 0.42),
    shadow: { color: "rgba(42, 28, 22, 0.055)", blur: 18, y: 5 }
  });

  drawFittedText(ctx, CTA_COPY, W / 2, ctaY, {
    maxWidth: contentW,
    size: isStory ? 40 : 42,
    minSize: 28,
    maxLines: 1,
    fontKey: "classic",
    color: theme.inkCloth
  });

  if (showUrl) {
    drawShortUrl(ctx, shortLink, W / 2, urlY, {
      maxWidth: contentW,
      size: isStory ? 23 : 23,
      color: rgba(theme.inkCloth, 0.56)
    });
  }
}

// ============================================================================
// Public Cached Renderer Factory
// ============================================================================
export function createCardRenderer(slug, settings) {
  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const theme = buildTheme(cfg);
  const shortLink = shortVisitorDisplay(visitorURL(slug));

  let disposed = false;
  let fontsPromise = null;
  let qrPromise = null;
  let photoPromise = null;
  const imageCache = new Map();
  const liveUrls = new Set();

  function ensureFonts() {
    if (fontsPromise) return fontsPromise;
    fontsPromise = (async () => {
      try {
        if (!document.fonts) return;
        const primarySet = new Set([
          FONT_PRIMARY[theme.coverFontKey],
          FONT_PRIMARY[theme.nameFontKey],
          "Grad Amiri",
          "Grad Messiri"
        ]);
        const loaders = [...primarySet].map(fam => document.fonts.load(`700 64px "${fam}"`, "دفتر تخرجي امسح الكود"));
        loaders.push(document.fonts.ready);
        await Promise.race([
          Promise.allSettled(loaders),
          new Promise(r => setTimeout(r, 1200))
        ]);
      } catch {
        // Proceed with fallback system fonts if font loading is unavailable.
      }
    })();
    return fontsPromise;
  }

  function getQrImage() {
    if (qrPromise) return qrPromise;
    qrPromise = (async () => {
      const qrHref = scopedURL("qr", slug).href;
      const res = await fetch(qrHref, { cache: "no-store" });
      if (!res.ok) throw new Error("تعذّر تجهيز رمز QR. تأكّد من الاتصال وجرّب مرة ثانية.");
      let svg = await res.text();
      if (!/xmlns=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
      if (!/\bwidth\s*=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg width="1024"');
      if (!/\bheight\s*=/i.test(svg)) svg = svg.replace(/<svg\b/i, '<svg height="1024"');
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      liveUrls.add(url);
      try {
        return await loadImageURL(url);
      } finally {
        URL.revokeObjectURL(url);
        liveUrls.delete(url);
      }
    })().catch(err => {
      qrPromise = null;
      throw err;
    });
    return qrPromise;
  }

  function loadMaterialImage(filename) {
    if (!filename) return Promise.resolve(null);
    const resolved = assetURL("/assets/materials/" + filename);
    if (imageCache.has(resolved)) return imageCache.get(resolved);
    const p = loadImageURL(resolved, isSameOriginUrl(resolved) ? null : "anonymous").catch(() => null);
    imageCache.set(resolved, p);
    return p;
  }

  function getPhotoImage() {
    if (photoPromise) return photoPromise;
    photoPromise = (async () => {
      const raw = cfg.photo;
      if (!raw || typeof raw !== "string") return null;
      const resolved = assetURL(photoSrc(raw, 960));
      if (!resolved) return null;
      const sameOrigin = isSameOriginUrl(resolved);
      try {
        return await loadImageURL(resolved, sameOrigin ? null : "anonymous");
      } catch {
        if (!sameOrigin) return null;
        try {
          const fallbackUrl = assetURL(defaults.photo);
          if (fallbackUrl && fallbackUrl !== resolved) {
            return await loadImageURL(fallbackUrl);
          }
        } catch {
          // Graceful fallback to null when cover photo cannot be loaded.
        }
        return null;
      }
    })();
    return photoPromise;
  }

  function getSceneImage(format) {
    if (theme.scene === "plain") return Promise.resolve(null);
    const variants = sceneImages[theme.scene];
    if (!variants || !variants.length) return Promise.resolve(null);
    const filename = format === "story" && variants[1] ? variants[1] : variants[0];
    return loadMaterialImage(filename);
  }

  async function getDesignAssets() {
    const design = normalizeCoverDesign(cfg.design);
    if (design === "quarterBound") {
      const [baseImg, trimImg] = await Promise.all([loadMaterialImage("cloth-linen.webp"), loadMaterialImage("leather-grain.webp")]);
      return { baseImg, trimImg };
    }
    if (design === "jordanBand" || design === "palestineBand") {
      const weave = designImages[design]?.[0] || "jordan-weave.webp";
      const [baseImg, trimImg] = await Promise.all([loadMaterialImage("cloth-linen.webp"), loadMaterialImage(weave)]);
      return { baseImg, trimImg };
    }
    if (design === "tatreez") {
      const [baseImg, trimImg] = await Promise.all([loadMaterialImage("tatreez-linen.webp"), loadMaterialImage("cloth-linen.webp")]);
      return { baseImg, trimImg };
    }
    if (design === "printBoard") {
      const [baseImg, trimImg] = await Promise.all([loadMaterialImage("paper-fibre.webp"), loadMaterialImage("cloth-linen.webp")]);
      return { baseImg, trimImg };
    }
    if (design === "velvet") return { baseImg: await loadMaterialImage("paper-fibre.webp"), trimImg: null };
    if (design === "leather") return { baseImg: await loadMaterialImage("leather-grain.webp"), trimImg: null };
    if (design === "linenMount" || design === "linenFoil") return { baseImg: await loadMaterialImage("cloth-linen.webp"), trimImg: null };
    return { baseImg: null, trimImg: null };
  }

  async function render({ format = "a5", style = "photo-blend", showUrl = true, preview = false } = {}) {
    if (disposed) throw new Error("Renderer has been disposed.");
    const fmt = format === "story" ? "story" : "a5";
    const st = STYLE_IDS.has(style) ? style : "photo-blend";
    const isStory = fmt === "story";
    const { w: W, h: H } = FORMAT_DIMS[fmt];
    const scale = preview ? 0.5 : 1;

    const needsScene = st === "book-showcase" || st === "scene-card" || st === "minimal-print";
    const needsDesign = st === "book-showcase";
    const needsPhoto = st === "photo-blend" || normalizeCoverDesign(cfg.design) !== "linenFoil";

    const [, qrImg, photoImg, sceneImg, designImg] = await Promise.all([
      ensureFonts(),
      getQrImage(),
      needsPhoto ? getPhotoImage() : Promise.resolve(null),
      needsScene ? getSceneImage(fmt) : Promise.resolve(null),
      needsDesign ? getDesignAssets() : Promise.resolve(null)
    ]);

    if (disposed) throw new Error("Renderer has been disposed.");

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("تعذّر تهيئة لوحة الرسم.");
      if (scale !== 1) ctx.scale(scale, scale);

      const assets = { qrImg, photoImg, sceneImg, designImg, shortLink, showUrl: Boolean(showUrl), preview: Boolean(preview) };

      if (st === "photo-blend") {
        renderPhotoBlend(ctx, W, H, isStory, cfg, theme, assets);
      } else if (st === "book-showcase") {
        renderBookShowcase(ctx, W, H, isStory, cfg, theme, assets);
      } else if (st === "scene-card") {
        renderSceneCard(ctx, W, H, isStory, cfg, theme, assets);
      } else {
        renderMinimalPrint(ctx, W, H, isStory, cfg, theme, assets);
      }

      return await canvasToPngBlob(canvas);
    } finally {
      releaseCanvas(canvas);
    }
  }

  function dispose() {
    disposed = true;
    for (const url of liveUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors during teardown.
      }
    }
    liveUrls.clear();
    imageCache.clear();
    fontsPromise = null;
    qrPromise = null;
    photoPromise = null;
  }

  return { render, dispose };
}
