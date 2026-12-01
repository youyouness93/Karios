import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Factory, LineChart } from "lucide-react";
import { SitePage, Eyebrow } from "@/components/site/SiteLayout";
import { submitDemoRequest } from "@/lib/demo-requests.functions";

const TITLE = "Book a demo — Karios";
const DESC = "See Karios on your own use case in 30 minutes and plan a 30-day pilot on one production line.";

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:image", content: "https://karios.ca/og.png" },
    ],
    links: [{ rel: "canonical", href: "https://karios.ca/demo" }],
  }),
  component: Demo,
});

const input = "h-11 w-full rounded-md border border-border bg-white px-3 text-[15px] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

function Demo() {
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
        },
      });
      setState("done");
    } catch {
      setError("Please check the fields and try again.");
      setState("idle");
    }
  }

  return (
    <SitePage>
      <section className="bg-[#f6f8fa]">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-[1fr_1.1fr] lg:py-24">
          <div>
            <Eyebrow>Book a demo</Eyebrow>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">See Karios on your own plant.</h1>
            <p className="mt-5 text-lg text-muted-foreground">
              In 30 minutes we walk through a breakdown from the machine to the technician's phone, show the dashboards, and
              look at what a pilot would look like for you.
            </p>
            <ul className="mt-10 space-y-6">
              {[
                [Clock, "30-minute live demo", "Online, at a time that suits your team."],
                [Factory, "Pilot on one line", "Set up in days, measured over 30 days against your current response time."],
                [LineChart, "Your business case", "Your own downtime cost and the expected savings, in numbers."],
              ].map(([Icon, t, d]) => {
                const I = Icon as typeof Clock;
                return (
                  <li key={t as string} className="flex gap-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                      <I className="size-5" />
                    </span>
                    <div>
                      <div className="font-semibold">{t as string}</div>
                      <div className="text-[15px] text-muted-foreground">{d as string}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-10 text-[15px] text-muted-foreground">
              Prefer email? Write to{" "}
              <a href="mailto:contact@karios.ca" className="font-semibold text-primary hover:underline">contact@karios.ca</a>.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-white p-7 shadow-sm sm:p-9">
            {state === "done" ? (
              <div className="py-10 text-center">
                <CheckCircle2 className="mx-auto size-12 text-status-running" />
                <h2 className="mt-5 text-2xl font-semibold">Thank you, request received.</h2>
                <p className="mt-3 text-muted-foreground">We will get back to you by email within one business day to schedule the demo. You can also write to us at{" "}
                  <a href="mailto:contact@karios.ca" className="text-primary underline">contact@karios.ca</a>.</p>
                <Link to="/" className="mt-8 inline-block font-semibold text-primary hover:underline">
                  Back to the home page
                </Link>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Full name" required>
                    <input name="name" required minLength={2} maxLength={120} autoComplete="name" className={input} />
                  </Field>
                  <Field label="Work email" required>
                    <input name="email" type="email" required maxLength={200} autoComplete="email" className={input} />
                  </Field>
                  <Field label="Company" required>
                    <input name="company" required minLength={2} maxLength={160} autoComplete="organization" className={input} />
                  </Field>
                  <Field label="Your role">
                    <input name="role" maxLength={120} placeholder="Maintenance manager…" className={input} />
                  </Field>
                  <Field label="Number of machines">
                    <input name="machines" type="number" min={1} max={100000} className={input} />
                  </Field>
                  <Field label="Country">
                    <input name="country" maxLength={80} autoComplete="country-name" className={input} />
                  </Field>
                </div>
                <Field label="What would you like to improve?">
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
                  {state === "sending" ? "Sending…" : "Request my demo"}
                </button>
                <p className="text-xs text-muted-foreground">
                  We only use these details to contact you about Karios. See our{" "}
                  <a href="/legal/privacy" className="underline">privacy policy</a>.
                </p>
              </form>
            )}
          </div>
        </div>
      </section>
    </SitePage>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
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
