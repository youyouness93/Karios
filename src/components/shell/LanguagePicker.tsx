// Personal interface language (stored on the auth user as user_metadata.lang).
// "Company default" follows the language chosen by the administrator in Settings.
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession, useMyRole } from "@/hooks/use-auth";
import { applyAppLang, tx } from "@/lib/i18n";
import { effectiveLang } from "@/lib/i18n/sync";

/** Language names are always written in their own language. */
export const LANGUAGE_NAMES = { en: "English", fr: "Français" } as const;

export function MyLanguagePicker({ className = "" }: { className?: string }) {
  const session = useSession();
  const { data: role } = useMyRole(session ?? null);
  const current = session?.user.user_metadata?.lang;
  const [value, setValue] = useState<string>(current === "fr" || current === "en" ? current : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const orgLang = role?.organization?.language ?? "en";

  async function choose(next: string) {
    setValue(next);
    setBusy(true);
    setErr(null);
    const { error } = await supabase.auth.updateUser({ data: { lang: next || null } });
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    applyAppLang(effectiveLang(next || null, orgLang));
  }

  return (
    <label className={`flex flex-col gap-1 ${className}`}>
      <span className="text-sm font-semibold">{tx("My language")}</span>
      <select
        value={value}
        disabled={busy || !session}
        onChange={(e) => void choose(e.target.value)}
        className="bg-secondary border border-border rounded-md px-3 py-2"
      >
        <option value="">{tx("Company default ({0})", [LANGUAGE_NAMES[orgLang]])}</option>
        <option value="en">{LANGUAGE_NAMES.en}</option>
        <option value="fr">{LANGUAGE_NAMES.fr}</option>
      </select>
      <span className="text-xs text-muted-foreground">{tx("Only changes the interface for your account.")}</span>
      {err && <span className="text-xs text-destructive">{err}</span>}
    </label>
  );
}
