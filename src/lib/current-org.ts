// Client-side knowledge of the organization the app is running for.
//
// * Signed-in users: set from getMyRole() by the AuthGate (setCurrentOrg).
// * Devices without a session (kiosk, station): set from what they unlocked.
// * The "company code" (organization slug) is remembered on the device so the
//   login page can list that company's machines, stations and technicians.

export type CurrentOrg = { id: string | null; name: string; slug: string; timezone: string; language?: "en" | "fr" };

const DEFAULT_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
let current: CurrentOrg | null = null;

export function setCurrentOrg(org: CurrentOrg | null) {
  current = org;
  if (org?.slug) rememberCompanyCode(org.slug);
}

export function currentOrg(): CurrentOrg | null {
  return current;
}

/** Time zone used to display and group dates (the organization's plant time). */
export function orgTz(): string {
  return current?.timezone || DEFAULT_TZ;
}

const CODE_KEY = "karios_company_code";

export function rememberCompanyCode(slug: string) {
  try {
    localStorage.setItem(CODE_KEY, slug.trim().toLowerCase());
  } catch {
    /* ignore */
  }
}

export function forgetCompanyCode() {
  try {
    localStorage.removeItem(CODE_KEY);
  } catch {
    /* ignore */
  }
}

/** Company code from the URL (?org=...) first, then the one remembered on this device. */
export function getCompanyCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("org");
    if (fromUrl) return fromUrl.trim().toLowerCase();
    return localStorage.getItem(CODE_KEY);
  } catch {
    return null;
  }
}

/** Turns a company name into a suggested code: "Acme Steel Inc." -> "acme-steel-inc". */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}
