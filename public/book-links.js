import { defaults, photoSrc } from "./book-config.js";
import { $, assetURL, dialog, esc, run, scopedURL, toast, visitorURL } from "./book-ui.js";

const HEX_RE = /^#([0-9a-f]{6})$/i;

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

function sanitizeCloth(c) {
  return HEX_RE.test(String(c || "").trim()) ? String(c).trim() : "#692736";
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
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - halfWidth, cy);
  ctx.lineTo(cx - 28, cy);
  ctx.moveTo(cx + 28, cy);
  ctx.lineTo(cx + halfWidth, cy);
  ctx.stroke();
  drawStar(ctx, cx, cy, 15, 5.5, color);
  drawStar(ctx, cx - halfWidth - 10, cy, 5, 2, color);
  drawStar(ctx, cx + halfWidth + 10, cy, 5, 2, color);
  ctx.restore();
}

function drawCornerAccents(ctx, x, y, w, h, len, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  const corners = [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x, y + h, 1, -1],
    [x + w, y + h, -1, -1]
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * len, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * len);
    ctx.stroke();
    drawStar(ctx, cx + sx * 16, cy + sy * 16, 6, 2.5, color);
  }
  ctx.restore();
}

function wrapText(ctx, text, maxWidth, maxLines = 3) {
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
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  return kept;
}

function drawFittedText(ctx, text, cx, y, { maxWidth, size, minSize = 28, maxLines = 2, weight = "700", family, color, lineHeight = 1.38 }) {
  let fs = size;
  let lines = [];
  while (fs >= minSize) {
    ctx.font = `${weight} ${fs}px ${family}`;
    lines = wrapText(ctx, text, maxWidth, maxLines);
    const widest = Math.max(0, ...lines.map(l => ctx.measureText(l).width));
    if (widest <= maxWidth || fs === minSize) break;
    fs -= 4;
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

function shortVisitorDisplay(visitorHref) {
  try {
    const u = new URL(visitorHref);
    const raw = u.host + u.pathname + u.search;
    return decodeURIComponent(raw).replace(/\/$/, "");
  } catch {
    return String(visitorHref || "").replace(/^https?:\/\//i, "");
  }
}

async function ensureCardFonts() {
  try {
    const loaders = [
      document.fonts?.load?.('700 64px "Grad Amiri"', "دفتر تخرجي"),
      document.fonts?.load?.('700 48px "Grad Messiri"', "امسح الكود"),
      document.fonts?.ready
    ].filter(Boolean);
    await Promise.race([
      Promise.allSettled(loaders),
      new Promise(r => setTimeout(r, 1200))
    ]);
  } catch {}
}

function loadImageURL(src, crossOrigin = null) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("تعذّر تحميل الصورة."));
    img.src = src;
  });
}

async function loadQrImage(slug) {
  const qrHref = scopedURL("qr", slug).href;
  const res = await fetch(qrHref, { cache: "no-store" });
  if (!res.ok) throw new Error("تعذّر تجهيز رمز QR. تأكّد من الاتصال وجرّب مرة ثانية.");
  let svg = await res.text();
  if (!/xmlns=/.test(svg)) svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (!/\bwidth=/.test(svg)) svg = svg.replace("<svg", '<svg width="700" height="700"');
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    return await loadImageURL(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadCoverThumb(photo) {
  if (!photo || typeof photo !== "string") return null;
  const resolved = assetURL(photoSrc(photo, 640));
  if (!resolved) return null;
  let sameOrigin = (resolved.startsWith("/") && !resolved.startsWith("//")) || resolved.startsWith("data:") || resolved.startsWith("blob:");
  if (!sameOrigin) {
    try { sameOrigin = new URL(resolved, location.href).origin === location.origin; } catch { sameOrigin = false; }
  }
  try {
    return await loadImageURL(resolved, sameOrigin ? null : "anonymous");
  } catch {
    if (!sameOrigin) return null;
    try { return await loadImageURL(assetURL(defaults.photo)); } catch { return null; }
  }
}

function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("تعذّر تجهيز الصورة."));
      }, "image/png");
    } catch {
      reject(new Error("تعذّر تصدير الصورة من المتصفح."));
    }
  });
}

function releaseCanvas(canvas) {
  try {
    canvas.width = 1;
    canvas.height = 1;
  } catch {}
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

async function shareOrDownload(blob, filename, title, text) {
  let file = null;
  try { file = new File([blob], filename, { type: "image/png" }); } catch {}
  if (file && typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function") {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title, text });
        return "shared";
      }
    } catch (err) {
      if (err && err.name === "AbortError") return "cancelled";
    }
  }
  downloadBlob(blob, filename);
  return "downloaded";
}

function safeSlugName(slug) {
  return String(slug || "book").replace(/[^\w\u0621-\u064a-]+/g, "-").slice(0, 40) || "book";
}

async function renderTableCardPng(slug, settings) {
  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const rawCloth = sanitizeCloth(cfg.cloth);
  const cloth = luma(rawCloth) > 165 ? mixHex(rawCloth, "#2d141b", 0.55) : rawCloth;
  const gold = "#c5a059";
  const deepGold = "#8f6b2e";
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const shortLink = shortVisitorDisplay(visitorURL(slug));

  const [, qrImg] = await Promise.all([ensureCardFonts(), loadQrImage(slug)]);

  const W = 1240, H = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  try {
    const ctx = canvas.getContext("2d");

    // Warm parchment backdrop with subtle radial warmth
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.36, 120, W * 0.5, H * 0.5, H * 0.72);
    bg.addColorStop(0, "#fffdf6");
    bg.addColorStop(0.6, "#fbf5e8");
    bg.addColorStop(1, "#f2e5cc");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Double maroon & gold frame
    ctx.strokeStyle = cloth;
    ctx.lineWidth = 4.5;
    roundRectPath(ctx, 50, 50, W - 100, H - 100, 18);
    ctx.stroke();

    ctx.strokeStyle = gold;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 70, 70, W - 140, H - 140, 12);
    ctx.stroke();

    drawCornerAccents(ctx, 88, 88, W - 176, H - 176, 36, gold);

    // Top decorative star flourish
    drawFlourish(ctx, W / 2, 165, 190, gold);

    // Book title & optional graduate name
    const titleFamily = '"Grad Amiri","Grad Messiri",Tahoma,serif';
    const subFamily = '"Grad Messiri","Grad Amiri",Tahoma,sans-serif';

    const titleY = gradName ? 286 : 318;
    drawFittedText(ctx, title, W / 2, titleY, {
      maxWidth: W - 260,
      size: 84,
      minSize: 48,
      maxLines: 2,
      weight: "700",
      family: titleFamily,
      color: cloth,
      lineHeight: 1.32
    });

    if (gradName) {
      drawFittedText(ctx, gradName, W / 2, 412, {
        maxWidth: W - 280,
        size: 56,
        minSize: 34,
        maxLines: 1,
        weight: "700",
        family: subFamily,
        color: deepGold,
        lineHeight: 1.3
      });
      drawFlourish(ctx, W / 2, 488, 120, mixHex(gold, "#fbf5e8", 0.2));
    } else {
      drawFlourish(ctx, W / 2, 444, 120, mixHex(gold, "#fbf5e8", 0.2));
    }

    // Center framed QR card
    const boxSize = 680;
    const boxX = (W - boxSize) / 2;
    const boxY = gradName ? 556 : 526;

    ctx.save();
    ctx.shadowColor = "rgba(56, 36, 28, 0.14)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#ffffff";
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 28);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = gold;
    ctx.lineWidth = 3.5;
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 28);
    ctx.stroke();

    ctx.strokeStyle = cloth + "38";
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, boxX + 14, boxY + 14, boxSize - 28, boxSize - 28, 20);
    ctx.stroke();

    const qrPad = 48;
    ctx.drawImage(qrImg, boxX + qrPad, boxY + qrPad, boxSize - qrPad * 2, boxSize - qrPad * 2);

    // Call to action
    const ctaY = boxY + boxSize + 112;
    drawFittedText(ctx, "امسح الكود واترك ذكراك", W / 2, ctaY, {
      maxWidth: W - 220,
      size: 56,
      minSize: 36,
      maxLines: 2,
      weight: "700",
      family: subFamily,
      color: cloth,
      lineHeight: 1.35
    });

    drawFittedText(ctx, "كلمة من القلب، توقيع بخط إيدك، وذكرى تبقى للعمر", W / 2, ctaY + 86, {
      maxWidth: W - 240,
      size: 34,
      minSize: 24,
      maxLines: 2,
      weight: "400",
      family: titleFamily,
      color: "#6b5446",
      lineHeight: 1.4
    });

    // Clean short link pill
    const pillW = Math.min(W - 220, 840);
    const pillH = 68;
    const pillX = (W - pillW) / 2;
    const pillY = H - 208;
    ctx.fillStyle = "#f2e4c9";
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 34);
    ctx.fill();
    ctx.strokeStyle = gold + "aa";
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#4d332d";
    let linkFs = 28;
    while (linkFs > 18) {
      ctx.font = `600 ${linkFs}px Tahoma, Arial, sans-serif`;
      if (ctx.measureText(shortLink).width <= pillW - 56) break;
      linkFs -= 2;
    }
    ctx.fillText(shortLink, W / 2, pillY + pillH / 2 + 1, pillW - 44);
    ctx.restore();

    return await canvasToPngBlob(canvas);
  } finally {
    releaseCanvas(canvas);
  }
}

async function renderStoryInvitePng(slug, settings) {
  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const cloth = sanitizeCloth(cfg.cloth);
  const gold = "#dfc07d";
  const softGold = "#f4dca2";
  const title = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();
  const gradName = (cfg.graduateName || "").trim();
  const shortLink = shortVisitorDisplay(visitorURL(slug));

  const [, qrImg, thumbImg] = await Promise.all([
    ensureCardFonts(),
    loadQrImage(slug),
    loadCoverThumb(cfg.photo)
  ]);

  const W = 1080, H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  try {
    const ctx = canvas.getContext("2d");

    // Rich celebratory gradient derived from cloth color
    const richCloth = luma(cloth) > 160 ? mixHex(cloth, "#261018", 0.52) : cloth;
    const topColor = mixHex(richCloth, "#ffffff", 0.12);
    const midColor = mixHex(richCloth, "#12070b", 0.20);
    const botColor = mixHex(richCloth, "#090306", 0.54);
    const grad = ctx.createLinearGradient(0, 0, W * 0.25, H);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.45, midColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Soft golden celebratory aura behind centerpiece
    const glow = ctx.createRadialGradient(W / 2, H * 0.36, 40, W / 2, H * 0.44, 620);
    glow.addColorStop(0, "rgba(235, 198, 120, 0.20)");
    glow.addColorStop(0.55, "rgba(235, 198, 120, 0.06)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle double gold border
    ctx.strokeStyle = "rgba(223, 192, 125, 0.32)";
    ctx.lineWidth = 2;
    roundRectPath(ctx, 34, 34, W - 68, H - 68, 34);
    ctx.stroke();

    ctx.strokeStyle = "rgba(223, 192, 125, 0.72)";
    ctx.lineWidth = 3;
    roundRectPath(ctx, 52, 52, W - 104, H - 104, 24);
    ctx.stroke();

    drawCornerAccents(ctx, 72, 72, W - 144, H - 144, 34, gold);

    // Subtle decorative gold sparkles in upper corners
    for (const [sx, sy, r] of [[180, 190, 9], [900, 210, 10], [150, 1690, 8], [920, 1660, 9]]) {
      drawStar(ctx, sx, sy, r, r * 0.35, "rgba(244, 220, 162, 0.55)");
    }

    const titleFamily = '"Grad Amiri","Grad Messiri",Tahoma,serif';
    const subFamily = '"Grad Messiri","Grad Amiri",Tahoma,sans-serif';

    // Top eyebrow & flourish
    drawFittedText(ctx, "دعوة لترك ذكرى", W / 2, 148, {
      maxWidth: W - 220,
      size: 36,
      minSize: 26,
      maxLines: 1,
      weight: "700",
      family: subFamily,
      color: softGold
    });
    drawFlourish(ctx, W / 2, 200, 130, gold);

    // Optional rounded cover photo thumbnail
    let cursorY = 250;
    if (thumbImg) {
      const r = 122;
      const cx = W / 2;
      const cy = 356;

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      const iw = thumbImg.naturalWidth || thumbImg.width || 1;
      const ih = thumbImg.naturalHeight || thumbImg.height || 1;
      const scale = Math.max((r * 2) / iw, (r * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(thumbImg, cx - dw / 2, cy - dh * 0.42, dw, dh);
      ctx.restore();

      ctx.strokeStyle = "rgba(255, 248, 232, 0.6)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      cursorY = cy + r + 76;
    } else {
      cursorY = 340;
    }

    // Book title & graduate name
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    const titleH = drawFittedText(ctx, title, W / 2, cursorY, {
      maxWidth: W - 180,
      size: 74,
      minSize: 44,
      maxLines: 2,
      weight: "700",
      family: titleFamily,
      color: "#fff8ea",
      lineHeight: 1.3
    });
    ctx.restore();

    let qrTop = cursorY + titleH / 2 + 54;
    if (gradName) {
      drawFittedText(ctx, gradName, W / 2, cursorY + titleH / 2 + 46, {
        maxWidth: W - 200,
        size: 50,
        minSize: 32,
        maxLines: 1,
        weight: "700",
        family: subFamily,
        color: softGold
      });
      qrTop = cursorY + titleH / 2 + 122;
    }

    // Crisp white-backed scannable QR card in center
    const boxSize = 560;
    const boxX = (W - boxSize) / 2;
    const boxY = Math.max(qrTop, thumbImg ? 730 : 620);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.34)";
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = "#ffffff";
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 32);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = gold;
    ctx.lineWidth = 4;
    roundRectPath(ctx, boxX, boxY, boxSize, boxSize, 32);
    ctx.stroke();

    const qrPad = 38;
    ctx.drawImage(qrImg, boxX + qrPad, boxY + qrPad, boxSize - qrPad * 2, boxSize - qrPad * 2);

    // Call to action
    const ctaY = boxY + boxSize + 120;
    drawFittedText(ctx, "امسح الكود أو افتح الرابط واترك ذكراك في دفتر تخرّجي", W / 2, ctaY, {
      maxWidth: W - 170,
      size: 46,
      minSize: 32,
      maxLines: 3,
      weight: "700",
      family: subFamily,
      color: "#fff8ea",
      lineHeight: 1.48
    });

    // Short link pill
    const pillW = Math.min(W - 160, 780);
    const pillH = 66;
    const pillX = (W - pillW) / 2;
    const pillY = H - 238;
    ctx.fillStyle = "rgba(255, 248, 234, 0.14)";
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 33);
    ctx.fill();
    ctx.strokeStyle = "rgba(223, 192, 125, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8ea";
    let linkFs = 26;
    while (linkFs > 17) {
      ctx.font = `600 ${linkFs}px Tahoma, Arial, sans-serif`;
      if (ctx.measureText(shortLink).width <= pillW - 48) break;
      linkFs -= 2;
    }
    ctx.fillText(shortLink, W / 2, pillY + pillH / 2 + 1, pillW - 36);
    ctx.restore();

    // Subtle bottom brand flourish
    drawFlourish(ctx, W / 2, H - 118, 120, "rgba(223, 192, 125, 0.68)");

    return await canvasToPngBlob(canvas);
  } finally {
    releaseCanvas(canvas);
  }
}

async function printTableCardBlob(blob, title) {
  const url = URL.createObjectURL(blob);
  const safeTitle = esc(title || "بطاقة طاولة للحفلة");
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${safeTitle}</title><style>@page{size:A5;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;width:100%;height:100%;background:#fbf5e8;display:grid;place-items:center}img{display:block;width:148mm;height:210mm;max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img id="card" src="${url}" alt="بطاقة طاولة للحفلة"></body></html>`;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none";
  document.body.append(iframe);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    iframe.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  try {
    const doc = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!doc || !win) throw new Error("iframe unavailable");
    doc.open();
    doc.write(html);
    doc.close();

    const img = doc.getElementById("card");
    await new Promise(resolve => {
      if (img?.complete) return resolve();
      img?.addEventListener("load", resolve, { once: true });
      img?.addEventListener("error", resolve, { once: true });
      setTimeout(resolve, 2500);
    });
    if (img?.decode) await img.decode().catch(() => {});

    win.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(cleanup, 60000);
    win.focus();
    win.print();
  } catch {
    cleanup();
    const popupUrl = URL.createObjectURL(blob);
    const popup = window.open("", "_blank", "width=740,height=980");
    if (!popup) {
      URL.revokeObjectURL(popupUrl);
      downloadBlob(blob, "table-card-a5.png");
      toast("المتصفح منع نافذة الطباعة — نزّلنا البطاقة كصورة جاهزة للطباعة.");
      return;
    }
    popup.document.open();
    popup.document.write(html.replace(url, popupUrl));
    popup.document.close();
    const firePrint = () => {
      try { popup.focus(); popup.print(); } catch {}
      setTimeout(() => URL.revokeObjectURL(popupUrl), 60000);
    };
    const pImg = popup.document.getElementById("card");
    if (pImg?.complete) setTimeout(firePrint, 80);
    else if (pImg) {
      pImg.addEventListener("load", () => setTimeout(firePrint, 80), { once: true });
      pImg.addEventListener("error", firePrint, { once: true });
    } else {
      setTimeout(firePrint, 250);
    }
  }
}

function ensureLinksStyle() {
  if (document.getElementById("grad-links-style")) return;
  const st = document.createElement("style");
  st.id = "grad-links-style";
  st.textContent =
    ".links-cards{margin-top:18px;padding:14px 16px;border-radius:14px;background:#faf2e5;border:1px solid #dfd0ba;display:grid;gap:10px}" +
    ".links-cards h3{margin:0;font:700 1rem/1.4 Tahoma,Arial,sans-serif;color:var(--accent)}" +
    ".links-cards-hint{margin:-4px 0 2px;font-size:.83rem;line-height:1.55;color:#6e594d}" +
    ".links-cards-grid{display:grid;gap:8px}" +
    ".links-cards-pair{display:grid;grid-template-columns:1fr auto;gap:8px}" +
    ".links-cards button{min-height:44px;width:100%;justify-content:center;font-weight:700}" +
    "@media(max-width:480px){.links-cards-pair{grid-template-columns:1fr}}";
  document.head.append(st);
}

const ICON_CARD = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><rect x="8" y="8" width="8" height="8" rx="1"/><path d="M9 19h6"/></svg>';
const ICON_PRINT = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>';
const ICON_STORY = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M10 18h4"/></svg>';

export function showLinks(slug, ownerKey, settings = null) {
  ensureLinksStyle();
  const cfg = { ...defaults, ...(settings && typeof settings === "object" ? settings : {}) };
  const visitor = visitorURL(slug), qr = scopedURL("qr", slug);
  let form = "";
  if (ownerKey) {
    const owner = new URL("/owner.html", location.origin);
    owner.searchParams.set("book", slug);
    owner.hash = ownerKey;
    form = '<label>رابط صاحب الدفتر الخاص<input data-url="owner" dir="ltr" readonly value="' + esc(owner.href) + '"></label><button class="soft" data-copy="owner">انسخ رابط صاحب الدفتر</button>';
  }
  const cardsSection =
    '<section class="links-cards" aria-label="بطاقات جاهزة للطباعة والمشاركة">' +
      '<h3>بطاقات جاهزة للطباعة والمشاركة</h3>' +
      '<p class="links-cards-hint">جاهزة للطباعة على طاولات الحفلة أو للمشاركة على ستوري واتساب وإنستغرام.</p>' +
      '<div class="links-cards-grid">' +
        '<div class="links-cards-pair">' +
          '<button type="button" class="primary" id="dl-table-card">' + ICON_CARD + '<span>بطاقة طاولة للحفلة (A5)</span></button>' +
          '<button type="button" class="soft" id="print-table-card">' + ICON_PRINT + '<span>اطبع بطاقة الطاولة</span></button>' +
        '</div>' +
        '<button type="button" class="soft" id="dl-story-invite">' + ICON_STORY + '<span>دعوة ستوري (9:16)</span></button>' +
      '</div>' +
    '</section>';

  dialog("روابط الدفتر",
    form +
    '<label>رابط الزوّار<input data-url="visitor" dir="ltr" readonly value="' + esc(visitor) + '"></label>' +
    '<button class="soft" data-copy="visitor">انسخ رابط الزوّار</button>' +
    '<figure class="qr-figure"><img width="156" height="156" src="' + esc(qr.href) + '" alt="رمز QR للزوّار"><figcaption><a download="graduation-qr.svg" href="' + esc(qr.href) + '">نزّل رمز الزوّار للطباعة</a></figcaption></figure>' +
    cardsSection
  );

  $("#panel-body").querySelectorAll("[data-copy]").forEach(b => b.onclick = run(async () => {
    const input = $("#panel-body").querySelector('[data-url="' + b.dataset.copy + '"]');
    try { await navigator.clipboard.writeText(input.value); toast("تم نسخ الرابط."); }
    catch { input.select(); toast("الرابط محدّد وجاهز للنسخ."); }
  }));

  const slugTag = safeSlugName(slug);
  const bookTitle = (cfg.coverTitle || defaults.coverTitle || "دفتر تخرّجي").trim();

  $("#dl-table-card").onclick = run(async () => {
    toast("عم نجهّز بطاقة الطاولة…");
    const blob = await renderTableCardPng(slug, cfg);
    const outcome = await shareOrDownload(blob, `table-card-${slugTag}.png`, bookTitle, "بطاقة طاولة للحفلة — " + bookTitle);
    if (outcome === "downloaded") toast("نزّلت بطاقة الطاولة (A5) جاهزة للطباعة.");
    else if (outcome === "shared") toast("تمت مشاركة بطاقة الطاولة.");
  });

  $("#print-table-card").onclick = run(async () => {
    toast("عم نجهّز البطاقة للطباعة…");
    const blob = await renderTableCardPng(slug, cfg);
    await printTableCardBlob(blob, bookTitle + " — بطاقة طاولة");
  });

  $("#dl-story-invite").onclick = run(async () => {
    toast("عم نجهّز دعوة الستوري…");
    const blob = await renderStoryInvitePng(slug, cfg);
    const outcome = await shareOrDownload(blob, `story-invite-${slugTag}.png`, bookTitle, "اترك ذكراك في " + bookTitle);
    if (outcome === "downloaded") toast("نزّلت دعوة الستوري (9:16) جاهزة للنشر.");
    else if (outcome === "shared") toast("تمت مشاركة دعوة الستوري.");
  });
}
