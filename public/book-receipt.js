// Reads a CliQ receipt on the guest's own phone (Tesseract.js, Arabic + English).
// Preprocesses the image on an offscreen canvas (scale, white border, Rec. 709 luma,
// dark-mode inversion, gentle percentile stretch) while keeping VRAM bounded on mobile.
// Only the amount, the reference, the date and name-like lines leave the browser:
// account numbers and IBANs on the receipt are never sent.
import {parseReceipt} from "./cliq-parse.js";
import {isSlowNetwork} from "./perf.js";

const TARGET_LONG_SIDE = 1600;
const UPSCALE_THRESHOLD = 900;
const MAX_UPSCALE = 1.8;
const MAX_PIXELS = 3000000;
const BORDER = 18;
const DARK_MEAN_THRESHOLD = 120;
const BORDERLINE_LO = 118;
const BORDERLINE_HI = 150;
const RECOGNIZE_TIMEOUT_MS = 35000;
const IDLE_TEARDOWN_MS = 45000;

let loading = null;
let workerPromise = null;
let currentLogger = null;
let idleTimer = null;
let activeJobs = 0;

function loadTesseract() {
  if (typeof window !== "undefined" && window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/vendor/ocr/tesseract.min.js";
    s.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else { loading = null; reject(new Error("ocr-load")); }
    };
    s.onerror = () => { loading = null; reject(new Error("ocr-load")); };
    document.head.append(s);
  });
  return loading;
}

function clearIdleTimer() {
  if (idleTimer !== null) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdleTeardown() {
  clearIdleTimer();
  if (activeJobs > 0 || !workerPromise) return;
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (activeJobs === 0) releaseReceiptWorker();
  }, IDLE_TEARDOWN_MS);
}

export function releaseReceiptWorker() {
  clearIdleTimer();
  const p = workerPromise;
  workerPromise = null;
  currentLogger = null;
  if (p) {
    p.then(w => w?.terminate?.()).catch(() => {});
  }
}

function releaseCanvas(canvas) {
  if (!canvas) return;
  try {
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 1;
    canvas.height = 1;
  } catch {}
}

function abortableDelay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error("interrupted")); return; }
    const onAbort = () => { clearTimeout(t); reject(new Error("interrupted")); };
    const t = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal?.addEventListener("abort", onAbort, {once: true});
  });
}

function withGuard(promise, ms, signal, onInterrupt) {
  let timer = null;
  let settled = false;
  let onAbort = null;
  const guard = new Promise((_, reject) => {
    const fail = reason => {
      if (settled) return;
      settled = true;
      onInterrupt?.(reason);
      reject(new Error(reason));
    };
    if (signal?.aborted) { fail("interrupted"); return; }
    onAbort = () => fail("interrupted");
    signal?.addEventListener("abort", onAbort, {once: true});
    timer = setTimeout(() => fail("timeout"), ms);
  });
  return Promise.race([
    promise.finally(() => { settled = true; }),
    guard
  ]).finally(() => {
    if (timer !== null) clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  });
}

async function decodeImage(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return {source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close?.()};
    } catch {}
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode"));
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      close: () => URL.revokeObjectURL(url)
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

function fitDimensions(w0, h0) {
  const longest = Math.max(w0, h0);
  let scale = 1;
  if (longest > TARGET_LONG_SIDE) scale = TARGET_LONG_SIDE / longest;
  else if (longest < UPSCALE_THRESHOLD && longest > 0) scale = Math.min(MAX_UPSCALE, TARGET_LONG_SIDE / longest);
  let w = Math.max(1, Math.round(w0 * scale));
  let h = Math.max(1, Math.round(h0 * scale));
  const totalWithBorder = (w + BORDER * 2) * (h + BORDER * 2);
  if (totalWithBorder > MAX_PIXELS) {
    const shrink = Math.sqrt(MAX_PIXELS / totalWithBorder);
    w = Math.max(1, Math.floor(w * shrink));
    h = Math.max(1, Math.floor(h * shrink));
  }
  return {w, h};
}

// Decodes blob once into Rec. 709 grayscale buffer + mean luminance, then immediately releases decode canvas.
async function extractLuma(blob) {
  const decoded = await decodeImage(blob);
  const canvas = document.createElement("canvas");
  try {
    const {w, h} = fitDimensions(decoded.width, decoded.height);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", {willReadFrequently: true});
    if (!ctx) throw new Error("canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.source, 0, 0, w, h);
    const {data} = ctx.getImageData(0, 0, w, h);
    const n = w * h;
    const gray = new Uint8Array(n);
    let sum = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      // Rec. 709 luma
      const y = Math.round(0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]);
      gray[i] = y;
      sum += y;
    }
    return {gray, w, h, meanY: n ? sum / n : 255};
  } finally {
    releaseCanvas(canvas);
    decoded.close?.();
  }
}

// Builds a single preprocessed canvas with 18px white border, optional dark-mode inversion,
// and gentle percentile linear contrast stretch (preserving Arabic nuqat/dots).
function buildPreprocessedCanvas(gray, w, h, {invert = false, loPct = 0.02, hiPct = 0.98, gamma = 1} = {}) {
  const n = w * h;
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = invert ? 255 - gray[i] : gray[i];
    hist[v]++;
  }
  const loTarget = Math.floor(n * loPct);
  const hiTarget = Math.ceil(n * hiPct);
  let acc = 0, lo = 0, hi = 255;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= loTarget) { lo = b; break; }
  }
  acc = 0;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= hiTarget) { hi = b; break; }
  }
  const lut = new Uint8Array(256);
  const stretch = hi > lo + 8;
  const span = Math.max(1, hi - lo);
  for (let b = 0; b < 256; b++) {
    let v = stretch ? ((b - lo) * 255) / span : b;
    if (v < 0) v = 0;
    else if (v > 255) v = 255;
    if (gamma !== 1) v = Math.pow(v / 255, gamma) * 255;
    lut[b] = Math.max(0, Math.min(255, Math.round(v)));
  }

  const canvas = document.createElement("canvas");
  canvas.width = w + BORDER * 2;
  canvas.height = h + BORDER * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    releaseCanvas(canvas);
    throw new Error("canvas");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const imgData = ctx.createImageData(w, h);
  const out = imgData.data;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const y = lut[invert ? 255 - gray[i] : gray[i]];
    out[p] = y;
    out[p + 1] = y;
    out[p + 2] = y;
    out[p + 3] = 255;
  }
  ctx.putImageData(imgData, BORDER, BORDER);
  return canvas;
}

function stageLabel(status, pass) {
  if (status === "recognizing text") {
    return pass === 2 ? "جاري إعادة قراءة الوصل بدقة أعلى…" : "جاري قراءة الوصل…";
  }
  if (/loading|initializing|traineddata|core|worker/i.test(status || "")) {
    return "جاري تحميل قارئ الوصل…";
  }
  return "";
}

async function getWorker(signal, initTimeoutMs) {
  if (workerPromise) return withGuard(workerPromise, initTimeoutMs, signal);

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) return null;
    let created = null;
    try {
      const T = await withGuard(loadTesseract(), initTimeoutMs, signal);
      if (signal?.aborted) return null;
      // Everything is served from this site (vendor/ocr), so it works without third-party CDNs.
      created = T.createWorker(["ara", "eng"], 1, {
        workerPath: "/vendor/ocr/worker.min.js",
        corePath: "/vendor/ocr/",
        langPath: "/vendor/ocr/lang",
        workerBlobURL: false,
        logger: m => currentLogger?.(m)
      }).then(async w => {
        try { await w.setParameters({preserve_interword_spaces: "1"}); } catch {}
        return w;
      });
      workerPromise = created;
      const w = await withGuard(created, initTimeoutMs, signal, () => {
        if (workerPromise === created) workerPromise = null;
        created.then(inst => inst?.terminate?.()).catch(() => {});
      });
      if (signal?.aborted) return null;
      return w;
    } catch (e) {
      if (workerPromise === created) workerPromise = null;
      created?.then(inst => inst?.terminate?.()).catch(() => {});
      loading = null;
      lastErr = e;
      if (signal?.aborted || e?.message === "interrupted") return null;
      if (attempt === 0) {
        await abortableDelay(1200, signal).catch(() => {});
        if (signal?.aborted) return null;
      }
    }
  }
  throw lastErr || new Error("ocr-init");
}

function mergeReceipts(a, b) {
  if (!a) return b;
  if (!b) return a;
  const names = [...(a.names || [])];
  for (const n of b.names || []) {
    if (!names.includes(n)) names.push(n);
  }
  return {
    fils: a.fils ?? b.fils ?? null,
    ref: a.ref || b.ref || "",
    date: a.date || b.date || "",
    names: names.slice(0, 8)
  };
}

async function recognizeCanvas(worker, canvas, signal) {
  const {data} = await withGuard(worker.recognize(canvas), RECOGNIZE_TIMEOUT_MS, signal, () => {
    // An interrupted or timed-out recognize leaves the worker busy; tear it down cleanly.
    releaseReceiptWorker();
  });
  return parseReceipt(data?.text || "");
}

export async function readReceipt(blob, onProgress = () => {}, signal) {
  if (signal?.aborted) return null;
  clearIdleTimer();
  activeJobs++;
  let pass = 1;
  const report = m => {
    if (signal?.aborted || !m) return;
    const label = stageLabel(m.status, pass);
    if (!label) return;
    const pct = Math.max(0, Math.min(100, Math.round((m.progress || 0) * 100)));
    onProgress(pct, label);
  };
  currentLogger = report;

  try {
    onProgress(0, "جاري تجهيز صورة الوصل…");
    const initTimeoutMs = isSlowNetwork() ? 90000 : 75000;
    // Start luma extraction and worker initialization together so neither waits idly.
    const [luma, worker] = await Promise.all([
      extractLuma(blob).catch(() => null),
      getWorker(signal, initTimeoutMs)
    ]);
    if (signal?.aborted || !worker) return null;

    if (!luma) {
      // Fallback if canvas preprocessing was unavailable
      const fallback = await recognizeCanvas(worker, blob, signal);
      return signal?.aborted ? null : fallback;
    }

    const pass1Invert = luma.meanY < DARK_MEAN_THRESHOLD;
    let r1;
    let canvas1 = null;
    try {
      canvas1 = buildPreprocessedCanvas(luma.gray, luma.w, luma.h, {
        invert: pass1Invert, loPct: 0.02, hiPct: 0.98
      });
      r1 = await recognizeCanvas(worker, canvas1, signal);
    } finally {
      releaseCanvas(canvas1);
    }
    if (signal?.aborted) return null;

    // Conditional bounded 2nd pass ONLY when Pass 1 missed amount, reference, or name.
    const incomplete = !r1.fils || !r1.ref || !r1.names?.length;
    if (incomplete && !signal?.aborted) {
      pass = 2;
      onProgress(0, "جاري إعادة قراءة الوصل بدقة أعلى…");
      const borderline = luma.meanY >= BORDERLINE_LO && luma.meanY <= BORDERLINE_HI;
      const opts = borderline
        ? {invert: !pass1Invert, loPct: 0.02, hiPct: 0.98}
        : {invert: pass1Invert, loPct: 0.06, hiPct: 0.94, gamma: 1.15};
      let canvas2 = null;
      try {
        canvas2 = buildPreprocessedCanvas(luma.gray, luma.w, luma.h, opts);
        const r2 = await recognizeCanvas(worker, canvas2, signal);
        if (!signal?.aborted) return mergeReceipts(r1, r2);
      } catch (e) {
        if (signal?.aborted || e?.message === "interrupted") return null;
        // Keep Pass 1 partial findings if Pass 2 failed or timed out.
        return r1;
      } finally {
        releaseCanvas(canvas2);
      }
    }

    return signal?.aborted ? null : r1;
  } finally {
    if (currentLogger === report) currentLogger = null;
    activeJobs = Math.max(0, activeJobs - 1);
    scheduleIdleTeardown();
  }
}

export function receiptQuery(found) {
  if (!found) return {};
  const q = {};
  if (found.ref && !/^JO\d\d/i.test(String(found.ref))) q.ref = String(found.ref);
  if (found.fils) q.fils = String(found.fils);
  if (found.date) q.date = String(found.date);
  if (Array.isArray(found.names) && found.names.length) {
    const safeNames = found.names.filter(n => typeof n === "string" && !/\bJO\d{2}/i.test(n) && !/\d{6,}/.test(n));
    if (safeNames.length) q.names = JSON.stringify(safeNames);
  }
  return q;
}
