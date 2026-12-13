// Shared adaptive-performance and weak-network helper (zero idle loops, Safari-safe).
// Never disables core book animations on normal devices; only trims heavy GPU shaders/blurs
// and adapts 3D mesh density when truly needed.
const reducedQuery = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
const isIOS = typeof navigator !== "undefined" && (/iP(?:hone|ad|od)/.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

// Clear any stale flag left in sessionStorage from older builds.
try { sessionStorage.removeItem("grad-perf"); } catch {}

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

let runtimeLight = false;

export function isLowPerf() {
  if (runtimeLight) return true;
  if (typeof navigator !== "undefined") {
    if (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2) return true;
    if (!isIOS && typeof navigator.hardwareConcurrency === "number" && navigator.hardwareConcurrency <= 2) return true;
  }
  return false;
}

export function markLowPerf() {
  if (runtimeLight) return;
  runtimeLight = true;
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

// Measures ONLY continuous requestAnimationFrame loops (ignores first 2 warm-up frames
// and pauses > 200ms). Requires 6 consecutive slow frames (> 55ms) before lightening mesh density.
export function createFrameMonitor(onLow) {
  let prev = 0, frames = 0, slowStreak = 0;
  return {
    reset() { prev = 0; frames = 0; slowStreak = 0; },
    tick(now) {
      frames++;
      if (prev && frames > 3) {
        const dt = now - prev;
        if (dt > 55 && dt < 200) {
          if (++slowStreak >= 6) {
            markLowPerf();
            onLow?.();
          }
        } else {
          slowStreak = 0;
        }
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
