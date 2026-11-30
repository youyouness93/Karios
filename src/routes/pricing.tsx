import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { SitePage, Eyebrow } from "@/components/site/SiteLayout";
import { BANDS, BASE_FEE, MONTHLY_BILLING_UPLIFT, QUOTE_ABOVE, monthlyPrice, monthlyPriceMonthToMonth, usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const TITLE = "Pricing — Karios";
const DESC = `A base fee of $${BASE_FEE} per site, then a per-machine price that goes down as you grow. Unlimited users. 30-day pilot.`;

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:image", content: "https://karios.ca/og.png" },
    ],
    links: [{ rel: "canonical", href: "https://karios.ca/pricing" }],
  }),
  component: Pricing,
});

const INCLUDED = [
  "Unlimited operators, technicians, supervisors and viewers",
  "Shop-floor stations, machine terminals and wall display",
  "Smart dispatch, automatic escalation and push notifications",
  "Work orders, checklists and recurring preventive maintenance",
  "MTTA, MTTR, MTBF, availability and technician dashboards",
  "Daily PDF report, CSV and Google Sheets export",
  "Onboarding: machine and team setup with you",
  "Updates and support included",
];

function Pricing() {
  const [machines, setMachines] = useState(50);
  const [annual, setAnnual] = useState(true);
  const over = machines > QUOTE_ABOVE;
  const perMonth = annual ? monthlyPrice(machines) : monthlyPriceMonthToMonth(machines);
  const breakdown = BANDS.map((b) => {
    const count = Math.max(0, Math.min(machines, b.to) - b.from + 1);
    return { ...b, count, total: count * b.price };
  }).filter((b) => b.count > 0);

  return (
    <SitePage>
      <section className="bg-[#f6f8fa]">
        <div className="mx-auto max-w-6xl px-5 pb-20 pt-16">
          <Eyebrow>Pricing</Eyebrow>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">Priced per machine. Unlimited users.</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            One base fee per site, then each machine is priced by band, and the price per machine drops as you grow. Adding a
            machine never makes your bill jump.
          </p>

          <div className="mt-12 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
            <div className="rounded-xl border border-border bg-white p-7">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label htmlFor="machines" className="text-lg font-semibold">How many machines?</label>
                <div className="inline-flex rounded-md bg-secondary p-1 text-sm font-medium">
                  {[true, false].map((a) => (
                    <button
                      key={String(a)}
                      onClick={() => setAnnual(a)}
                      className={cn("rounded px-3 py-1.5 transition", annual === a ? "bg-white shadow-sm" : "text-muted-foreground")}
                    >
                      {a ? "Billed annually" : "Month to month"}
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
                  aria-label="Number of machines"
                />
              </div>

              {over ? (
                <div className="mt-8 rounded-lg bg-accent p-6">
                  <div className="text-2xl font-semibold">Let's build a quote together</div>
                  <p className="mt-2 text-muted-foreground">
                    Above {QUOTE_ABOVE} machines, or for several sites, we prepare a tailored quote with volume pricing.
                  </p>
                  <Link to="/demo" className="mt-5 inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 font-semibold text-white">
                    Request a quote <ArrowRight className="size-4" />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="mt-8 flex flex-wrap items-end gap-x-3">
                    <span className="num text-5xl font-semibold tracking-tight">{usd(perMonth)}</span>
                    <span className="pb-2 text-muted-foreground">per month{annual ? ", billed annually" : ""}</span>
                  </div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {usd(perMonth * 12)} per year · about {usd(perMonth / machines, 2)} per machine per month
                  </div>
                  <table className="mt-7 w-full text-sm">
                    <tbody className="divide-y divide-border">
                      <tr>
                        <td className="py-2.5">Base fee, per site</td>
                        <td className="num py-2.5 text-right text-muted-foreground" />
                        <td className="num py-2.5 text-right font-medium">{usd(BASE_FEE)}</td>
                      </tr>
                      {breakdown.map((b) => (
                        <tr key={b.label}>
                          <td className="py-2.5">{b.label}</td>
                          <td className="num py-2.5 text-right text-muted-foreground">
                            {b.count} × {usd(b.price)}
                          </td>
                          <td className="num py-2.5 text-right font-medium">{usd(b.total)}</td>
                        </tr>
                      ))}
                      {!annual && (
                        <tr>
                          <td className="py-2.5">Month-to-month billing</td>
                          <td className="num py-2.5 text-right text-muted-foreground">+{MONTHLY_BILLING_UPLIFT * 100}%</td>
                          <td className="num py-2.5 text-right font-medium">{usd(perMonth - monthlyPrice(machines))}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </div>

            <div className="rounded-xl bg-bar p-7 text-white">
              <h2 className="text-lg font-semibold">Every plan includes</h2>
              <ul className="mt-5 space-y-3">
                {INCLUDED.map((i) => (
                  <li key={i} className="flex gap-3 text-[15px] text-white/85">
                    <Check className="mt-0.5 size-4 shrink-0 text-[#3ddc84]" />
                    {i}
                  </li>
                ))}
              </ul>
              <Link to="/demo" className="mt-8 flex h-11 items-center justify-center gap-2 rounded-md bg-primary font-semibold">
                Start with a 30-day pilot <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <h2 className="text-2xl font-semibold tracking-tight">Price per machine, by band</h2>
          <p className="mt-2 text-muted-foreground">Each machine pays the rate of its own band, plus {usd(BASE_FEE)} per site per month.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BANDS.map((b) => (
              <div key={b.label} className="rounded-xl border border-border p-6">
                <div className="text-sm text-muted-foreground">{b.label}</div>
                <div className="num mt-2 text-3xl font-semibold">{usd(b.price)}</div>
                <div className="text-xs text-muted-foreground">per machine per month</div>
              </div>
            ))}
          </div>
          <div className="mt-10 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="py-2 font-semibold">Machines</th>
                  <th className="py-2 text-right font-semibold">Per month, annual</th>
                  <th className="py-2 text-right font-semibold">Per month, monthly</th>
                  <th className="py-2 text-right font-semibold">Per year</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[10, 20, 30, 50, 75, 100, 150, 200].map((n) => (
                  <tr key={n}>
                    <td className="num py-2.5 font-medium">{n}</td>
                    <td className="num py-2.5 text-right">{usd(monthlyPrice(n))}</td>
                    <td className="num py-2.5 text-right text-muted-foreground">{usd(monthlyPriceMonthToMonth(n))}</td>
                    <td className="num py-2.5 text-right">{usd(monthlyPrice(n) * 12)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Prices in US dollars, before applicable taxes.</p>
        </div>
      </section>

      <section className="bg-[#f6f8fa]">
        <div className="mx-auto max-w-3xl px-5 py-20">
          <h2 className="text-2xl font-semibold tracking-tight">Pricing questions</h2>
          <div className="mt-8 divide-y divide-border rounded-xl border border-border bg-white">
            {[
              ["What counts as a machine?", "Any piece of equipment that can break down and is tracked in Karios: a press, a line, a robot cell, a crane. Stations, phones and wall displays are not counted."],
              ["How does the 30-day pilot work?", "We set Karios up on one line or area, measure your current time-to-acknowledge, then compare after 30 days. If you sign, the pilot is deducted from your first invoice."],
              ["Can we change the number of machines later?", "Yes. Add machines at any time; the band rates apply automatically and the change is prorated."],
              ["Do you charge per user?", "No. Every operator, technician, supervisor and director can use Karios at no extra cost."],
              ["What about several plants?", `Each site has its own base fee and machines. For multi-site groups or more than ${QUOTE_ABOVE} machines, we prepare a tailored quote.`],
            ].map(([q, a]) => (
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
    </SitePage>
  );
}
