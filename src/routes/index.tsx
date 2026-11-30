import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  ClipboardList,
  Clock,
  Download,
  Factory,
  Footprints,
  HardHat,
  Monitor,
  Phone,
  PhoneMissed,
  ShieldCheck,
  Siren,
  Timer,
  UserSearch,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { SitePage, Eyebrow } from "@/components/site/SiteLayout";
import { ChecklistMock, CockpitMock, HeatmapMock, PhoneMock, StationMock, WorkOrdersMock } from "@/components/site/mocks";
import { compactUsd, monthlyPrice, usd } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const TITLE = "Karios — Breakdowns answered in minutes, not hours";
const DESC =
  "Karios sends every machine breakdown straight to the available technician, escalates automatically and tracks MTTA, MTTR and availability. Cut response time by more than 50%.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://karios.ca/" },
      { property: "og:image", content: "https://karios.ca/og.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://karios.ca/og.png" },
    ],
    links: [{ rel: "canonical", href: "https://karios.ca/" }],
  }),
  component: Landing,
});

function Landing() {
  return (
    <SitePage darkHeader>
      <Hero />
      <ProofStrip />
      <Problem />
      <HowItWorks />
      <RoiCalculator />
      <Roles />
      <Platform />
      <PricingTeaser />
      <Faq />
      <FinalCta />
    </SitePage>
  );
}

// ---------------------------------------------------------------- hero

function Hero() {
  return (
    <section className="relative overflow-hidden bg-bar text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1fr_1.15fr] lg:pt-24">
        <div>
          <Eyebrow light>Breakdown response for manufacturing</Eyebrow>
          <h1 className="mt-5 text-[40px] font-semibold leading-[1.08] tracking-tight sm:text-[52px]">
            Breakdowns answered in minutes, not hours.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-bar-foreground/80">
            When a machine stops, Karios sends the alert straight to the technician who is actually free, escalates on its
            own, and turns every repair into data. No phone tag. No radio chase.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/demo" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 text-[15px] font-semibold text-white shadow-lg transition hover:brightness-110">
              Book a demo <ArrowRight className="size-4" />
            </Link>
            <Link to="/pricing" className="inline-flex h-12 items-center rounded-md border border-white/25 px-6 text-[15px] font-semibold text-white transition hover:bg-white/10">
              See pricing
            </Link>
          </div>
          <p className="mt-6 text-sm text-bar-muted">
            Our commitment: <span className="font-semibold text-white">time-to-acknowledge cut by more than 50%</span>, measured in a
            30-day pilot.
          </p>
        </div>
        <div className="relative">
          <CockpitMock />
          <PhoneMock className="absolute -bottom-10 -left-6 hidden w-[200px] rotate-[-4deg] sm:block lg:-left-14" />
        </div>
      </div>
    </section>
  );
}

function ProofStrip() {
  const stats = [
    ["1,281", "breakdowns handled in four months"],
    ["11.6 min", "median time to acknowledge"],
    ["–33%", "response time, first four months"],
    ["50", "machines on one platform"],
  ];
  return (
    <section className="border-b border-border bg-white">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          In production every day at a metal processing plant
        </p>
        <div className="mt-8 grid grid-cols-2 gap-8 lg:grid-cols-4">
          {stats.map(([v, l]) => (
            <div key={l} className="text-center">
              <div className="num text-4xl font-semibold tracking-tight text-foreground">{v}</div>
              <div className="mt-1.5 text-sm text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- problem

function Problem() {
  const steps: [typeof HardHat, string, number][] = [
    [HardHat, "Operator leaves the machine to find the supervisor", 10],
    [Phone, "Busy supervisor calls the maintenance lead", 10],
    [PhoneMissed, "Lead is on another job, calls back later", 20],
    [UserSearch, "Lead phones technicians to find who is free", 20],
    [Footprints, "Technician walks to the machine", 20],
  ];
  return (
    <section id="product" className="scroll-mt-16 bg-[#f6f8fa]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>The problem</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          In most plants, a breakdown still travels by phone and radio.
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Every hand-off waits for someone who is busy elsewhere. The machine stays down while the message looks for the
          right person.
        </p>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map(([Icon, text, min], i) => {
            const travel = i === steps.length - 1;
            return (
              <div key={text} className="rounded-lg border border-border bg-white p-5">
                <div className="flex items-center gap-3">
                  <span className={cn("grid size-10 place-items-center rounded-full", travel ? "bg-secondary text-muted-foreground" : "bg-status-down-soft text-status-down")}>
                    <Icon className="size-5" />
                  </span>
                  <span className={cn("num text-2xl font-semibold", travel ? "text-muted-foreground" : "text-status-down")}>{min} min</span>
                </div>
                <p className="mt-4 text-[15px] leading-snug">{text}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-8 flex h-3 overflow-hidden rounded-full">
          <div className="bg-status-down" style={{ width: `${(60 / 80) * 100}%` }} />
          <div className="bg-[#c4ccd4]" style={{ width: `${(20 / 80) * 100}%` }} />
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-3 text-[15px]">
          <span>
            <b className="text-status-down">60 minutes</b> before the right technician even knows.
          </span>
          <span className="text-muted-foreground">
            <b className="text-foreground">80 minutes</b> before a wrench touches the machine.
          </span>
        </div>
        <div className="mt-14 grid items-center gap-8 rounded-xl bg-bar p-8 text-white sm:p-10 lg:grid-cols-[1fr_auto]">
          <div>
            <h3 className="text-2xl font-semibold">With Karios, the hour of phone tag becomes about ten minutes.</h3>
            <p className="mt-3 max-w-2xl text-bar-foreground/80">
              The alert goes from the machine to the available technician's phone in seconds. Nobody has to find anybody.
            </p>
          </div>
          <div className="text-center lg:text-right">
            <div className="num text-5xl font-semibold text-[#3ddc84]">–50 min</div>
            <div className="text-sm text-bar-muted">of waiting, on every breakdown</div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- how it works

function Step({
  n,
  icon: Icon,
  title,
  text,
  points,
  visual,
  flip,
}: {
  n: number;
  icon: typeof Siren;
  title: string;
  text: string;
  points: string[];
  visual: React.ReactNode;
  flip?: boolean;
}) {
  return (
    <div className="grid items-center gap-10 py-12 lg:grid-cols-2 lg:gap-16">
      <div className={cn(flip && "lg:order-2")}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-accent text-primary">
            <Icon className="size-5" />
          </span>
          <span className="num text-sm font-semibold text-muted-foreground">STEP {String(n).padStart(2, "0")}</span>
        </div>
        <h3 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h3>
        <p className="mt-3 text-lg text-muted-foreground">{text}</p>
        <ul className="mt-5 space-y-2.5">
          {points.map((p) => (
            <li key={p} className="flex gap-2.5 text-[15px]">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div className={cn("flex justify-center", flip && "lg:order-1")}>{visual}</div>
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-16 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="max-w-3xl">
          <Eyebrow>How Karios works</Eyebrow>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">One loop, from the breakdown to its prevention.</h2>
        </div>
        <div className="mt-6 divide-y divide-border">
          <Step
            n={1}
            icon={Siren}
            title="Operators declare in two taps, at the machine"
            text="A tablet on the line or a terminal on the machine. The operator taps the symptom and the area, and the downtime clock starts at that second."
            points={["No login on the shop floor: stations unlock once with a PIN", "Large buttons, readable from a distance, usable with gloves", "Symptoms classified automatically (electrical, mechanical, hydraulic…)"]}
            visual={<StationMock className="w-full max-w-[360px]" />}
          />
          <Step
            n={2}
            flip
            icon={Bell}
            title="The right technician is notified in seconds"
            text="Karios knows who is on shift, on a break, already on a repair, and who has the right skills. It picks the best available technician and sends the alert to their phone."
            points={["Electrical faults go to electricians first", "Preferred technicians per machine", "Fair rotation across the team, shift after shift"]}
            visual={<PhoneMock />}
          />
          <Step
            n={3}
            icon={Timer}
            title="Escalation is automatic, so nothing waits"
            text="No answer within ten minutes? Every available technician and the supervisors are alerted. A breakdown can no longer fall through the cracks because someone forgot to call back."
            points={["Live countdown on every open breakdown", "Supervisors assign or reassign in one click", "False alarms cancelled with a reason, kept out of the statistics"]}
            visual={<EscalationVisual />}
          />
          <Step
            n={4}
            flip
            icon={Monitor}
            title="Everyone sees the plant status live"
            text="A cockpit for supervisors and a wall display for the floor. The longer a machine is down, the bigger its tile: nobody can ignore it."
            points={["Live equipment status, by line or category", "Who is on shift, who is busy, who is free", "Works on any TV with a browser"]}
            visual={<HeatmapMock className="w-full max-w-[460px]" />}
          />
          <Step
            n={5}
            icon={ClipboardList}
            title="Repairs, work orders and preventive maintenance in one place"
            text="Every repair closes with its cause, area and checklist. Follow-up jobs, inspections and recurring preventive plans are managed in Karios: no separate maintenance software."
            points={["Work orders with priority, due date, assignee and checklist", "Preventive plans that repeat and schedule themselves", "Planned maintenance never counted as downtime"]}
            visual={
              <div className="relative w-full max-w-[480px] pb-10">
                <WorkOrdersMock />
                <ChecklistMock className="absolute -bottom-2 right-0 w-[230px] sm:-right-6" />
              </div>
            }
          />
          <Step
            n={6}
            flip
            icon={BarChart3}
            title="The numbers management asks for, with no spreadsheet"
            text="Time to acknowledge, time to repair, time between failures, availability and each technician's response rate, live. A daily report and a read-only executive view."
            points={["MTTA, MTTR, MTBF and availability per machine, line and plant", "Daily PDF report for the morning meeting", "Export to CSV or Google Sheets at any time"]}
            visual={<KpiVisual />}
          />
        </div>
      </div>
    </section>
  );
}

function EscalationVisual() {
  const marks: [string, string, string, string][] = [
    ["0 min", "Machine down", "Best available technician notified", "bg-status-down"],
    ["≤ 10 min", "Technician takes it", "Everyone sees who is on it", "bg-status-running"],
    ["10 min", "No answer yet?", "All available technicians and supervisors alerted", "bg-status-repair"],
  ];
  return (
    <div className="w-full max-w-[460px] rounded-xl border border-border bg-white p-6 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.25)]">
      <div className="relative">
        <div className="absolute left-[7px] top-2 h-[calc(100%-16px)] w-0.5 bg-border" />
        {marks.map(([t, h, d, c]) => (
          <div key={t} className="relative flex gap-4 pb-6 last:pb-0">
            <span className={cn("relative z-10 mt-1 size-4 shrink-0 rounded-full ring-4 ring-white", c)} />
            <div>
              <div className="num text-sm font-semibold text-muted-foreground">{t}</div>
              <div className="font-semibold">{h}</div>
              <div className="text-sm text-muted-foreground">{d}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-md bg-status-repair-soft px-3 py-2 text-sm text-status-repair">
        <Timer className="size-4" /> Escalation to the whole team in <span className="num font-semibold">01:48</span>
      </div>
    </div>
  );
}

function KpiVisual() {
  const months: [string, number][] = [
    ["Jul", 17.2],
    ["Aug", 15.3],
    ["Sep", 22.5],
    ["Oct", 14.8],
    ["Nov", 11.6],
  ];
  return (
    <div className="w-full max-w-[460px] rounded-xl border border-border bg-white p-6 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.25)]">
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Availability", "97.4%"],
          ["MTTA", "11.6 min"],
          ["MTBF", "54.6 h"],
        ].map(([l, v]) => (
          <div key={l} className="rounded-md bg-secondary px-3 py-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{l}</div>
            <div className="num text-lg font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-5 text-sm font-semibold">Median time to acknowledge (min)</div>
      <div className="mt-3 flex h-36 items-end gap-3">
        {months.map(([m, v]) => (
          <div key={m} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="num text-xs font-semibold">{v}</span>
            <div className="w-full rounded-t-sm bg-primary" style={{ height: `${(v / 25) * 100}%` }} />
            <span className="text-xs text-muted-foreground">{m}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- ROI

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  prefix,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-white/85">{label}</span>
        <span className="num text-lg font-semibold text-white">
          {prefix}
          {value.toLocaleString("en-US")}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#3ddc84]"
        aria-label={label}
      />
    </label>
  );
}

function RoiCalculator() {
  const [cost, setCost] = useState(1000);
  const [hours, setHours] = useState(10);
  const [days, setDays] = useState(230);
  const [reduction, setReduction] = useState(50);
  const [machines, setMachines] = useState(50);
  const r = useMemo(() => {
    const downtime = cost * hours * days;
    const savings = (downtime * reduction) / 100;
    const karios = monthlyPrice(machines) * 12;
    return { downtime, savings, karios, roi: savings / karios, paybackDays: karios / (savings / 365) };
  }, [cost, hours, days, reduction, machines]);

  return (
    <section id="roi" className="scroll-mt-16 bg-bar text-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow light>Business case</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">What is an hour of waiting worth in your plant?</h2>
        <p className="mt-4 max-w-2xl text-lg text-bar-foreground/75">
          Move the sliders to your own figures. The example below is a typical plant: $1,000 per downtime hour, ten hours of
          downtime a day across all machines.
        </p>
        <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-7 rounded-xl border border-white/10 bg-white/5 p-7">
            <NumberField label="Cost of one hour of downtime" value={cost} onChange={setCost} min={100} max={10000} step={100} prefix="$" />
            <NumberField label="Downtime per day, all machines" value={hours} onChange={setHours} min={1} max={50} step={1} suffix=" h" />
            <NumberField label="Production days per year" value={days} onChange={setDays} min={100} max={365} step={5} />
            <NumberField label="Reduction with Karios" value={reduction} onChange={setReduction} min={10} max={70} step={5} suffix="%" />
            <NumberField label="Number of machines" value={machines} onChange={setMachines} min={1} max={200} step={1} />
          </div>
          <div className="flex flex-col justify-center">
            <div className="text-sm text-bar-muted">Downtime cost today</div>
            <div className="num text-2xl font-semibold text-white/90">{compactUsd(r.downtime)} / year</div>
            <div className="mt-8 text-sm text-bar-muted">Recovered with Karios</div>
            <div className="num text-6xl font-semibold tracking-tight text-[#3ddc84] sm:text-7xl">{compactUsd(r.savings)}</div>
            <div className="text-bar-muted">per year</div>
            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <div className="num text-xl font-semibold">{usd(r.karios)}</div>
                <div className="text-xs text-bar-muted">Karios per year</div>
              </div>
              <div>
                <div className="num text-xl font-semibold">{Math.round(r.roi)}×</div>
                <div className="text-xs text-bar-muted">return on cost</div>
              </div>
              <div>
                <div className="num text-xl font-semibold">{r.paybackDays < 1 ? "< 1" : Math.ceil(r.paybackDays)} days</div>
                <div className="text-xs text-bar-muted">to pay back</div>
              </div>
            </div>
            <p className="mt-6 text-xs text-bar-muted">
              Estimate for illustration. In a pilot, we measure your current response time first and report the actual change.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- roles, platform

function Roles() {
  const roles: [typeof HardHat, string, string][] = [
    [HardHat, "Operators", "Report a breakdown without leaving the line. See that help is on the way."],
    [Wrench, "Technicians", "Get the right alerts on their phone, with the machine, symptom and history. Close jobs with a checklist."],
    [Users, "Maintenance managers", "Live view of breakdowns, technicians and backlog. Plan preventive work. Stop chasing people."],
    [Building2, "Plant directors", "Availability, MTTA, MTTR and trends in a read-only view and a daily report."],
  ];
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>Built for every role</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Simple on the shop floor. Complete in the office.</h2>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map(([Icon, t, d]) => (
            <div key={t} className="rounded-xl border border-border p-6">
              <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Platform() {
  const items: [typeof Monitor, string, string][] = [
    [Monitor, "Any device, nothing to install", "Runs in the browser on tablets, phones, PCs and wall TVs. No hardware to buy."],
    [ShieldCheck, "Secure by design", "Encrypted connections, PIN-locked shop-floor devices, permissions by role."],
    [Building2, "Multi-site ready", "Each plant is isolated with its own machines, teams, settings and time zone."],
    [Factory, "Fits your plant", "Your machine categories, areas, shifts, breaks and preventive plans."],
    [Zap, "Live in days", "Set up your machines and team in an afternoon. Pilot line in week two."],
    [Download, "Your data stays yours", "Export everything to CSV or Google Sheets, whenever you want."],
  ];
  return (
    <section className="bg-[#f6f8fa]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>Platform</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Ready for the shop floor, and for your IT team.</h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(([Icon, t, d]) => (
            <div key={t} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm">
                <Icon className="size-5" />
              </span>
              <div>
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingTeaser() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid items-center gap-10 rounded-2xl border border-border p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Eyebrow>Pricing</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight">Priced per machine. Unlimited users.</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              A base fee per site, then a per-machine price that goes down as you grow. Operators, technicians, supervisors
              and directors are all included.
            </p>
            <Link to="/pricing" className="mt-6 inline-flex items-center gap-2 font-semibold text-primary hover:underline">
              See full pricing and calculator <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              [20, "machines"],
              [50, "machines"],
            ].map(([n]) => (
              <div key={n} className="rounded-xl bg-[#f6f8fa] p-6 text-center">
                <div className="text-sm text-muted-foreground">{n} machines</div>
                <div className="num mt-2 text-3xl font-semibold">{usd(monthlyPrice(Number(n)))}</div>
                <div className="text-xs text-muted-foreground">per month, billed annually</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- FAQ, CTA

const FAQ: [string, string][] = [
  ["Do we need to install hardware or wiring?", "No. Karios runs in a web browser. Any tablet near the line, the technicians' phones and a TV for the wall display are enough."],
  ["How long does it take to get started?", "Machines, stations and technicians can be set up in an afternoon. We usually start with one pilot line in the second week and the whole plant by the end of the first month."],
  ["What happens if the chosen technician doesn't respond?", "After ten minutes without an acknowledgment, Karios alerts every available technician and the supervisors automatically. The countdown is visible to everyone."],
  ["Does it replace our maintenance software (CMMS)?", "For most plants, yes: Karios includes work orders, checklists and recurring preventive maintenance. If you keep another tool, you can export your data to CSV or Google Sheets."],
  ["Do technicians need to install an app?", "No app store needed. Technicians open Karios on their phone and add it to their home screen; notifications work like any other app."],
  ["How is our data protected?", "Each company's data is isolated from every other customer, connections are encrypted, shop-floor devices are locked with PINs and access depends on each person's role."],
  ["How do you prove the 50% reduction?", "We record your current time-to-acknowledge before the pilot, then measure it with Karios over 30 days. You see the before and after in the reports."],
];

function Faq() {
  return (
    <section className="bg-[#f6f8fa]">
      <div className="mx-auto max-w-3xl px-5 py-24">
        <Eyebrow>FAQ</Eyebrow>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight">Questions plants ask us</h2>
        <div className="mt-10 divide-y divide-border rounded-xl border border-border bg-white">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group px-6 py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold">
                {q}
                <span className="text-xl text-muted-foreground transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="relative overflow-hidden rounded-2xl bg-bar px-8 py-14 text-white sm:px-14">
          <div className="absolute right-10 top-1/2 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
            <span className="h-14 w-20 rounded-lg bg-[#E13B2D]" />
            <span className="h-14 w-20 rounded-lg bg-[#F5A623]" />
            <span className="h-14 w-20 rounded-lg bg-[#2BB673]" />
          </div>
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Half the waiting. Same team, same machines.</h2>
          <p className="mt-4 max-w-xl text-lg text-bar-foreground/75">
            Start with a 30-day pilot on one production line, measured against your current response time.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/demo" className="inline-flex h-12 items-center gap-2 rounded-md bg-primary px-6 font-semibold text-white transition hover:brightness-110">
              Book a demo <ArrowRight className="size-4" />
            </Link>
            <Link to="/pricing" className="inline-flex h-12 items-center rounded-md border border-white/25 px-6 font-semibold transition hover:bg-white/10">
              See pricing
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap gap-6 text-sm text-bar-muted">
            <span className="flex items-center gap-2"><Clock className="size-4" /> Live in days</span>
            <span className="flex items-center gap-2"><Users className="size-4" /> Unlimited users</span>
            <span className="flex items-center gap-2"><CalendarCheck className="size-4" /> 30-day pilot</span>
          </div>
        </div>
      </div>
    </section>
  );
}
