// Light / dark, like Beacon (crowd-ops-mobile): follows the system until the user picks one.
import { useCallback, useEffect, useState } from "react";

export type Scheme = "light" | "dark";
const KEY = "nibiru.theme";
const DARK = "(prefers-color-scheme: dark)";

function saved(): Scheme | null {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" ? v : null;
}

/** `force`: a page that always has one look (the WebView map in the phone app). */
export function useTheme(force?: Scheme) {
  const [picked, setPicked] = useState<Scheme | null>(() => force ?? saved());
  const [system, setSystem] = useState<Scheme>(() => (window.matchMedia(DARK).matches ? "dark" : "light"));
  useEffect(() => {
    const m = window.matchMedia(DARK);
    const on = () => setSystem(m.matches ? "dark" : "light");
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (picked) document.documentElement.dataset.theme = picked;
    else delete document.documentElement.dataset.theme;
  }, [picked]);
  const scheme = picked ?? system;
  const toggle = useCallback(() => {
    const next = scheme === "dark" ? "light" : "dark";
    localStorage.setItem(KEY, next);
    setPicked(next);
  }, [scheme]);
  return { scheme, toggle };
}
