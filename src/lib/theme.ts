export type ColorSchemePreference = "system" | "light" | "dark";

const STORAGE_KEY = "color-scheme";

export function readStoredColorScheme(): ColorSchemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark") return val;
  } catch {
    // ignore storage access errors
  }
  return "system";
}

export function getResolvedColorScheme(pref: ColorSchemePreference): "light" | "dark" {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

export const COLOR_SCHEME_EVENT = "vl-color-scheme-change";

export function applyColorScheme(pref: ColorSchemePreference) {
  if (typeof document === "undefined") return;
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = pref === "system" ? "light dark" : pref;
  metas.forEach((meta) => {
    meta.content = content;
  });
  try {
    if (pref === "system") {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, pref);
    }
  } catch {
    // Theme still applies to current page even if persistence is blocked
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(COLOR_SCHEME_EVENT, { detail: pref }));
  }
}

export function toggleColorSchemeOpposite(): ColorSchemePreference {
  const currentPref = readStoredColorScheme();
  const currentRendered = getResolvedColorScheme(currentPref);
  const target: "light" | "dark" = currentRendered === "dark" ? "light" : "dark";
  const systemIsDark =
    typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const systemScheme: "light" | "dark" = systemIsDark ? "dark" : "light";

  // Follow modern-web-guidance: if target matches current system, undo override (remove stored value)
  const nextPref: ColorSchemePreference = target === systemScheme ? "system" : target;
  applyColorScheme(nextPref);
  return nextPref;
}
