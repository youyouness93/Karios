import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Clock, Factory, LineChart } from "lucide-react";
import { SitePage, Eyebrow } from "@/components/site/SiteLayout";
import { siteHead, useLang, type Lang } from "@/components/site/i18n";
import { submitDemoRequest } from "@/lib/demo-requests.functions";

export function demoHead(lang: Lang) {
  return siteHead({
    lang,
    path: lang === "fr" ? "/fr/demo" : "/demo",
    title: lang === "fr" ? "Demander une démo — Karios" : "Book a demo — Karios",
    description:
      lang === "fr"
        ? "Voyez Karios sur votre propre cas en 30 minutes et planifiez un pilote de 30 jours sur une ligne de production."
        : "See Karios on your own use case in 30 minutes and plan a 30-day pilot on one production line.",
  });
}

const input = "h-11 w-full rounded-md border border-border bg-white px-3 text-[15px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

export function Demo({ lang }: { lang: Lang }) {
  return (
    <SitePage lang={lang}>
      <DemoBody />
    </SitePage>
  );
}

function DemoBody() {
  const { t, href, lang } = useLang();
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    setState("sending");
    setError(null);
    try {
      await submitDemoRequest({
        data: {
          name: get("name"),
          company: get("company"),
          email: get("email"),
          role: get("role"),
          machines: get("machines") ? Number(get("machines")) : undefined,
          country: get("country"),
          message: get("message"),
          website: get("website"),
          language: lang,
        },
      });
      setState("done");
    } catch {
      setError(t("Please check the fields and try again.", "Vérifiez les champs et réessayez."));
      setState("idle");
    }
  }

  const perks: [typeof Clock, string, string][] = [
    [Clock, t("30-minute live demo", "Démo en direct de 30 minutes"), t("Online, at a time that suits your team.", "En ligne, au moment qui convient à votre équipe.")],
    [
      Factory,
      t("Pilot on one line", "Pilote sur une ligne"),
      t("Set up in days, measured over 30 days against your current response time.", "Installé en quelques jours, mesuré sur 30 jours par rapport à votre temps de réaction actuel."),
    ],
    [
      LineChart,
      t("Your business case", "Votre analyse de rentabilité"),
      t("Your own downtime cost and the expected savings, in numbers.", "Votre propre coût d'arrêt et les économies attendues, chiffrés."),
    ],
  ];

  return (
    <section className="bg-[#f6f8fa]">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[1fr_1.1fr] lg:py-24">
        <div>
          <Eyebrow>{t("Book a demo", "Demander une démo")}</Eyebrow>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("See Karios on your own plant.", "Voyez Karios dans votre propre usine.")}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            {t(
              "In 30 minutes we walk through a breakdown from the machine to the technician's phone, show the dashboards, and look at what a pilot would look like for you.",
              "En 30 minutes, nous suivons une panne de la machine jusqu'au téléphone du technicien, présentons les tableaux de bord et regardons à quoi ressemblerait un pilote chez vous.",
            )}
          </p>
          <ul className="mt-10 space-y-6">
            {perks.map(([Icon, title, d]) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                  <Icon className="size-5" />
                </span>
                <div>
                  <div className="font-semibold">{title}</div>
                  <div className="text-[15px] text-muted-foreground">{d}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-10 text-[15px] text-muted-foreground">
            {t("Prefer email? Write to ", "Vous préférez le courriel ? Écrivez à ")}
            <a href="mailto:contact@karios.ca" className="font-semibold text-primary hover:underline">contact@karios.ca</a>.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-white p-7 shadow-sm sm:p-9">
          {state === "done" ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-12 text-status-running" />
              <h2 className="mt-5 text-2xl font-semibold">{t("Thank you, request received.", "Merci, demande reçue.")}</h2>
              <p className="mt-3 text-muted-foreground">
                {t(
                  "We will get back to you by email within one business day to schedule the demo. You can also write to us at ",
                  "Nous vous répondrons par courriel d'ici un jour ouvrable pour planifier la démo. Vous pouvez aussi nous écrire à ",
                )}
                <a href="mailto:contact@karios.ca" className="text-primary underline">contact@karios.ca</a>.
              </p>
              <Link to={href("/") as never} className="mt-8 inline-block font-semibold text-primary hover:underline">
                {t("Back to the home page", "Retour à l'accueil")}
              </Link>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("Full name", "Nom complet")} required>
                  <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={input} />
                </Field>
                <Field label={t("Work email", "Courriel professionnel")} required>
                  <input name="email" type="email" required maxLength={200} autoComplete="email" className={input} />
                </Field>
                <Field label={t("Company", "Entreprise")} required>
                  <input name="company" required minLength={2} maxLength={160} autoComplete="organization" className={input} />
                </Field>
                <Field label={t("Your role", "Votre poste")}>
                  <input name="role" maxLength={120} placeholder={t("Maintenance manager…", "Responsable maintenance…")} className={input} />
                </Field>
                <Field label={t("Number of machines", "Nombre de machines")}>
                  <input name="machines" type="number" min={1} max={100000} className={input} />
                </Field>
                <Field label={t("Country", "Pays")}>
                  <input name="country" maxLength={80} autoComplete="country-name" className={input} />
                </Field>
              </div>
              <Field label={t("What would you like to improve?", "Que souhaitez-vous améliorer ?")}>
                <textarea name="message" rows={4} maxLength={2000} className={input + " h-auto py-2.5"} />
              </Field>
              <div className="hidden" aria-hidden>
                <label>
                  Website <input name="website" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              {error && <p className="text-sm text-status-down">{error}</p>}
              <button
                type="submit"
                disabled={state === "sending"}
                className="flex h-12 w-full items-center justify-center rounded-md bg-primary font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
              >
                {state === "sending" ? t("Sending…", "Envoi…") : t("Request my demo", "Demander ma démo")}
              </button>
              <p className="text-xs text-muted-foreground">
                {t("We only use these details to contact you about Karios. See our ", "Nous utilisons ces informations uniquement pour vous contacter au sujet de Karios. Consultez notre ")}
                <Link to={href("/legal/privacy") as never} className="underline">
                  {t("privacy policy", "politique de confidentialité")}
                </Link>
                .
              </p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">
        {label}
        {required && <span className="text-status-down"> *</span>}
      </span>
      {children}
    </label>
  );
}
