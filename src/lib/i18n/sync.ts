// Keeps the interface language of this device in line with the company setting
// (organizations.language) and the user's personal choice (auth user_metadata.lang).
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getPublicOrganization } from "@/lib/auth.functions";
import { applyAppLang, type AppLang } from "@/lib/i18n";

const asLang = (v: unknown): AppLang | null => (v === "fr" || v === "en" ? v : null);

/** The language a signed-in user sees: their own choice, else the company's. */
export function effectiveLang(userLang: unknown, orgLang: unknown): AppLang {
  return asLang(userLang) ?? asLang(orgLang) ?? "en";
}

/** Signed-in screens: applies the user's / company's language once both are known. */
export function useSignedInLanguage(userLang: unknown, orgLang: unknown, ready: boolean) {
  useEffect(() => {
    if (ready) applyAppLang(effectiveLang(userLang, orgLang));
  }, [userLang, orgLang, ready]);
}

/** Devices without a session (station, kiosk, login page): the company's language. */
export function useCompanyLanguage(orgSlug: string | null | undefined) {
  const lookup = useServerFn(getPublicOrganization);
  useEffect(() => {
    const slug = orgSlug?.trim().toLowerCase();
    if (!slug || slug.length < 2) return;
    let alive = true;
    lookup({ data: { orgSlug: slug } })
      .then((org) => {
        if (alive && org) applyAppLang(effectiveLang(null, org.language));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [orgSlug, lookup]);
}
