// App interface translations (English source text → French).
//
// tx("English text") returns the text in the current interface language. Placeholders
// {0}, {1}… are filled from the second argument: tx("Saved {0} items", [n]).
//
// The language is read once when the page loads (from this device's last known
// language), so module-level constants are translated too. When the effective
// language changes (company setting, personal choice, first visit), the app saves it
// and reloads the page: see useAppLanguageSync() in src/lib/i18n/sync.ts.
import { FR } from "./fr";

export type AppLang = "en" | "fr";
export const APP_LANG_KEY = "karios_app_lang";

function initialLang(): AppLang {
  if (typeof window === "undefined") return "en";
  try {
    return localStorage.getItem(APP_LANG_KEY) === "fr" ? "fr" : "en";
  } catch {
    return "en";
  }
}

const lang: AppLang = initialLang();

export function appLang(): AppLang {
  return lang;
}

/** Locale for dates and numbers in the app. */
export function appLocale(): string {
  return lang === "fr" ? "fr-CA" : "en-US";
}

export function tx(text: string, vars?: readonly unknown[]): string {
  let out = lang === "fr" ? (FR[text] ?? text) : text;
  if (vars) out = out.replace(/\{(\d+)\}/g, (m, i) => (vars[Number(i)] == null ? "" : String(vars[Number(i)])));
  return out;
}

/** Saves the language for this device and reloads if it differs from the one in use. */
export function applyAppLang(next: AppLang) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(APP_LANG_KEY, next);
  } catch {
    return; // storage blocked: stay in the current language rather than reload in a loop
  }
  if (next === lang) return;
  // Safety net: never reload in a loop if two settings disagree.
  const RELOADS_KEY = "karios_lang_reloads";
  try {
    const now = Date.now();
    const recent = (JSON.parse(sessionStorage.getItem(RELOADS_KEY) ?? "[]") as number[]).filter((t) => now - t < 30_000);
    if (recent.length >= 2) return;
    sessionStorage.setItem(RELOADS_KEY, JSON.stringify([...recent, now]));
  } catch {
    return;
  }
  window.location.reload();
}
