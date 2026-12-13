// Shared adaptive-performance and weak-network helper (zero idle loops, Safari-safe).
const reducedQuery = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const isIOS = typeof navigator !== "undefined" && (/iP(?:hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export function isSlowNetwork() {
  const c = typeof navigator !== "undefined" ? navigator.connection : null;
  if (!c) return false;
  if (c.saveData === true) return true;
  if (c.effectiveType === "slow-2g" || c.effectiveType === "2g") return true;
  if (c.effectiveType === "3g" && typeof c.downlink === "number" && c.downlink > 0 && c.downlink < 1.5) return true;
  return false;
}

export function isReducedMotion() {
  return !!reducedQuery?.matches;
}

let forcedLow = false;
try { forcedLow = sessionStorage.getItem("grad-perf") === "low"; } catch {}

export function isLowPerf() {
  if (forcedLow || isReducedMotion()) return true;
  if (typeof navigator !== "undefined") {
    if (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2) return true;
    if (!isIOS && typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2) return true;
  }
  return false;
}

export function markLowPerf() {
  if (forcedLow) return;
  forcedLow = true;
  try { sessionStorage.setItem("grad-perf", "low"); } catch {}
  if (typeof document !== "undefined") document.documentElement.dataset.perf = "low";
}

export function applyPerfFlags() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (isLowPerf()) root.dataset.perf = "low";
  else delete root.dataset.perf;
  if (isSlowNetwork()) root.dataset.net = "slow";
  else delete root.dataset.net;
}

export function createFrameMonitor(onLow) {
  let prev = 0, slowFrames = 0;
  return {
    reset() { prev = 0; slowFrames = 0; },
    tick(now) {
      if (prev && now - prev > 45 && ++slowFrames >= 3) {
        markLowPerf();
        onLow?.();
      }
      prev = now;
    }
  };
}

if (typeof document !== "undefined") {
  applyPerfFlags();
  reducedQuery?.addEventListener?.("change", applyPerfFlags);
  navigator.connection?.addEventListener?.("change", applyPerfFlags);
}
