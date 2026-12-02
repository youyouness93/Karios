import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { SitePage, Eyebrow } from "@/components/site/SiteLayout";
import { siteHead, useLang, type Lang } from "@/components/site/i18n";
import { BANDS, BASE_FEE, MONTHLY_BILLING_UPLIFT, QUOTE_ABOVE, monthlyPrice, monthlyPriceMonthToMonth } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function pricingHead(lang: Lang) {
  return siteHead({
    lang,
    path: lang === "fr" ? "/fr/tarifs" : "/pricing",
    title: lang === "fr" ? "Tarifs — Karios" : "Pricing — Karios",
    description:
      lang === "fr"
        ? `Un forfait de base de ${BASE_FEE} $ par site, puis un prix par machine qui baisse à mesure que vous grandissez. Utilisateurs illimités. Pilote de 30 jours.`
        : `A base fee of $${BASE_FEE} per site, then a per-machine price that goes down as you grow. Unlimited users. 30-day pilot.`,
  });
}

export function Pricing({ lang }: { lang: Lang }) {
  return (
    <SitePage lang={lang}>
      <PricingBody />
    </SitePage>
  );
}

function PricingBody() {
  const { t, href, money, lang } = useLang();
  const [machines, setMachines] = useState(50);
  const [annual, setAnnual] = useState(true);
  const over = machines > QUOTE_ABOVE;
  const perMonth = annual ? monthlyPrice(machines) : monthlyPriceMonthToMonth(machines);
  const bandLabel = (from: number, to: number) =>
    to === Infinity ? t(`Machine ${from} and up`, `Machine ${from} et plus`) : t(`Machines ${from} – ${to}`, `Machines ${from} à ${to}`);
  const breakdown = BANDS.map((b) => {
    const count = Math.max(0, Math.min(machines, b.to) - b.from + 1);
    return { ...b, count, total: count * b.price };
  }).filter((b) => b.count > 0);

  const included = [
    t("Unlimited operators, technicians, supervisors and viewers", "Opérateurs, techniciens, superviseurs et lecteurs illimités"),
    t("Shop-floor stations, machine terminals and wall display", "Postes de plancher, terminaux machine et écran mural"),
    t("Smart dispatch, automatic escalation and push notifications", "Répartition intelligente, escalade automatique et notifications"),
    t("Work orders, checklists and recurring preventive maintenance", "Bons de travail, listes de vérification et maintenance préventive récurrente"),
    t("MTTA, MTTR, MTBF, availability and technician dashboards", "Tableaux de bord MTTA, MTTR, MTBF, disponibilité et techniciens"),
    t("Daily PDF report, CSV and Google Sheets export", "Rapport PDF quotidien, export CSV et Google Sheets"),
    t("Onboarding: machine and team setup with you", "Mise en route : configuration des machines et de l'équipe avec vous"),
    t("Updates and support included", "Mises à jour et soutien inclus"),
  ];

  const faq: [string, string][] = [
    [
      t("What counts as a machine?", "Qu'est-ce qui compte comme une machine ?"),
      t(
        "Any piece of equipment that can break down and is tracked in Karios: a press, a line, a robot cell, a crane. Stations, phones and wall displays are not counted.",
        "Tout équipement qui peut tomber en panne et qui est suivi dans Karios : une presse, une ligne, une cellule robotisée, un pont roulant. Les postes, téléphones et écrans muraux ne comptent pas.",
      ),
    ],
    [
      t("How does the 30-day pilot work?", "Comment fonctionne le pilote de 30 jours ?"),
      t(
        "We set Karios up on one line or area, measure your current time-to-acknowledge, then compare after 30 days. If you sign, the pilot is deducted from your first invoice.",
        "Nous installons Karios sur une ligne ou une zone, mesurons votre délai de prise en charge actuel, puis comparons après 30 jours. Si vous signez, le pilote est déduit de votre première facture.",
      ),
    ],
    [
      t("Can we change the number of machines later?", "Peut-on changer le nombre de machines plus tard ?"),
      t(
        "Yes. Add machines at any time; the band rates apply automatically and the change is prorated.",
        "Oui. Ajoutez des machines en tout temps ; les tarifs par tranche s'appliquent automatiquement et le changement est calculé au prorata.",
      ),
    ],
    [
      t("Do you charge per user?", "Facturez-vous par utilisateur ?"),
      t(
        "No. Every operator, technician, supervisor and director can use Karios at no extra cost.",
        "Non. Tous les opérateurs, techniciens, superviseurs et directeurs utilisent Karios sans frais supplémentaires.",
      ),
    ],
    [
      t("What about several plants?", "Et pour plusieurs usines ?"),
      t(
        `Each site has its own base fee and machines. For multi-site groups or more than ${QUOTE_ABOVE} machines, we prepare a tailored quote.`,
        `Chaque site a son forfait de base et ses machines. Pour les groupes multisites ou au-delà de ${QUOTE_ABOVE} machines, nous préparons une soumission sur mesure.`,
      ),
    ],
  ];

  return (
    <>
      <section className="bg-[#f6f8fa]">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16">
          <Eyebrow>{t("Pricing", "Tarifs")}</Eyebrow>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("Priced per machine. Unlimited users.", "Prix par machine. Utilisateurs illimités.")}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            {t(
              "One base fee per site, then each machine is priced by band, and the price per machine drops as you grow. Adding a machine never makes your bill jump.",
              "Un forfait de base par site, puis chaque machine est tarifée par tranche, et le prix par machine baisse à mesure que vous grandissez. Ajouter une machine ne fait jamais bondir votre facture.",
            )}
          </p>

          <div className="mt-12 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
            <div className="rounded-xl border border-border bg-white p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label htmlFor="machines" className="text-lg font-semibold">
                  {t("How many machines?", "Combien de machines ?")}
                </label>
                <div className="inline-flex rounded-md bg-secondary p-1 text-sm font-medium">
                  {[true, false].map((a) => (
                    <button
                      key={String(a)}
                      onClick={() => setAnnual(a)}
                      className={cn("rounded px-3 py-1.5 transition", annual === a ? "bg-white shadow-sm" : "text-muted-foreground")}
                    >
                      {a ? t("Billed annually", "Facturé annuellement") : t("Month to month", "Au mois")}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-6 flex items-center gap-5">
                <input
                  id="machines"
                  type="range"
                  min={1}
                  max={250}
                  value={machines}
                  onChange={(e) => setMachines(Number(e.target.value))}
                  className="w-full accent-[#0b6e8a]"
                />
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={machines}
                  onChange={(e) => setMachines(Math.max(1, Number(e.target.value) || 1))}
                  className="num h-11 w-24 rounded-md border border-border px-3 text-right text-lg font-semibold"
                  aria-label={t("Number of machines", "Nombre de machines")}
                />
              </div>

              {over ? (
                <div className="mt-8 rounded-lg bg-accent p-6">
                  <div className="text-2xl font-semibold">{t("Let's build a quote together", "Préparons une soumission ensemble")}</div>
                  <p className="mt-2 text-muted-foreground">
                    {t(
                      `Above ${QUOTE_ABOVE} machines, or for several sites, we prepare a tailored quote with volume pricing.`,
                      `Au-delà de ${QUOTE_ABOVE} machines, ou pour plusieurs sites, nous préparons une soumission sur mesure avec un tarif de volume.`,
                    )}
                  </p>
                  <Link to={href("/demo") as never} className="mt-5 inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 font-semibold text-white">
                    {t("Request a quote", "Demander une soumission")} <ArrowRight className="size-4" />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="mt-8 flex flex-wrap items-end gap-x-3">
                    <span className="num text-5xl font-semibold tracking-tight">{money(perMonth)}</span>
                    <span className="pb-2 text-muted-foreground">
                      {t("per month", "par mois")}
                      {annual ? t(", billed annually", ", facturé annuellement") : ""}
                    </span>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {money(perMonth * 12)} {t("per year", "par an")} · {t("about", "environ")} {money(perMonth / machines, 2)}{" "}
                    {t("per machine per month", "par machine par mois")}
                  </div>
                  <table className="mt-7 w-full text-sm">
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="py-2.5">{t("Base fee, per site", "Forfait de base, par site")}</td>
                        <td className="num py-2.5 text-right text-muted-foreground" />
                        <td className="num py-2.5 text-right font-medium">{money(BASE_FEE)}</td>
                      </tr>
                      {breakdown.map((b) => (
                        <tr key={b.from}>
                          <td className="py-2.5">{bandLabel(b.from, b.to)}</td>
                          <td className="num py-2.5 text-right text-muted-foreground">
                            {b.count} × {money(b.price)}
                          </td>
                          <td className="num py-2.5 text-right font-medium">{money(b.total)}</td>
                        </tr>
                      ))}
                      {!annual && (
                        <tr>
                          <td className="py-2.5">{t("Month-to-month billing", "Facturation au mois")}</td>
                          <td className="num py-2.5 text-right text-muted-foreground">
                            +{MONTHLY_BILLING_UPLIFT * 100}
                            {lang === "fr" ? " %" : "%"}
                          </td>
                          <td className="num py-2.5 text-right font-medium">{money(perMonth - monthlyPrice(machines))}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            <div className="rounded-xl bg-bar p-7 text-white">
              <h2 className="text-lg font-semibold">{t("Every plan includes", "Chaque forfait comprend")}</h2>
              <ul className="mt-5 space-y-3">
                {included.map((i) => (
                  <li key={i} className="flex gap-3 text-[15px] text-white/85">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#3ddc84]" />
                    {i}
                  </li>
                ))}
              </ul>
              <Link to={href("/demo") as never} className="mt-8 flex h-11 items-center justify-center gap-2 rounded-md bg-primary font-semibold">
                {t("Start with a 30-day pilot", "Commencer par un pilote de 30 jours")} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-2xl font-semibold tracking-tight">{t("Price per machine, by band", "Prix par machine, par tranche")}</h2>
          <p className="mt-2 text-muted-foreground">
            {t(
              `Each machine pays the rate of its own band, plus ${money(BASE_FEE)} per site per month.`,
              `Chaque machine paie le tarif de sa propre tranche, plus ${money(BASE_FEE)} par site par mois.`,
            )}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BANDS.map((b) => (
              <div key={b.from} className="rounded-xl border border-border p-6">
                <div className="text-sm text-muted-foreground">{bandLabel(b.from, b.to)}</div>
                <div className="num mt-2 text-3xl font-semibold">{money(b.price)}</div>
                <div className="text-xs text-muted-foreground">{t("per machine per month", "par machine par mois")}</div>
              </div>
            ))}
          </div>
          <div className="mt-10 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-2 font-semibold">Machines</th>
                  <th className="py-2 text-right font-semibold">{t("Per month, annual", "Par mois, annuel")}</th>
                  <th className="py-2 text-right font-semibold">{t("Per month, monthly", "Par mois, au mois")}</th>
                  <th className="py-2 text-right font-semibold">{t("Per year", "Par an")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[10, 20, 30, 50, 75, 100, 150, 200].map((n) => (
                  <tr key={n}>
                    <td className="num py-2.5 font-medium">{n}</td>
                    <td className="num py-2.5 text-right">{money(monthlyPrice(n))}</td>
                    <td className="num py-2.5 text-right text-muted-foreground">{money(monthlyPriceMonthToMonth(n))}</td>
                    <td className="num py-2.5 text-right">{money(monthlyPrice(n) * 12)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            {t("Prices in US dollars, before applicable taxes.", "Prix en dollars américains, taxes applicables en sus.")}
          </p>
        </div>
      </section>

      <section className="bg-[#f6f8fa]">
        <div className="mx-auto max-w-3xl px-5 py-20">
          <h2 className="text-2xl font-semibold tracking-tight">{t("Pricing questions", "Questions sur les tarifs")}</h2>
          <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-white">
            {faq.map(([q, a]) => (
              <details key={q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {q}
                  <span className="text-xl text-muted-foreground transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
