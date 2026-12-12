// A short vibration. The browser refuses it before the first touch, so ask only after one; where it cannot vibrate
// (iOS Safari, desktop) nothing happens.
const PATTERNS = { tap: 10, select: 6, send: 20, success: [14, 50, 14], error: [30, 60, 30] };
export function buzz(kind: keyof typeof PATTERNS = "tap") {
  try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(PATTERNS[kind]); } catch { /* not allowed in this frame */ }
}
