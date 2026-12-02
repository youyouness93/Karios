import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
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
import { useLang, siteHead, type Lang } from "@/components/site/i18n";
import { monthlyPrice } from "@/lib/pricing";
import { cn } from "@/lib/utils";

export function landingHead(lang: Lang) {
  return siteHead({
    lang,
    path: lang === "fr" ? "/fr" : "/",
    title:
      lang === "fr"
        ? "Karios — Les pannes prises en charge en minutes, pas en heures"
        : "Karios — Breakdowns answered in minutes, not hours",
    description:
      lang === "fr"
        ? "Karios envoie chaque panne directement au technicien disponible, escalade automatiquement et mesure MTTA, MTTR et disponibilité. Réduisez le temps de réaction de plus de 50 %."
        : "Karios sends every machine breakdown straight to the available technician, escalates automatically and tracks MTTA, MTTR and availability. Cut response time by more than 50%.",
  });
}

function CtaLink({ to, children, variant = "primary", className }: { to: string; children: ReactNode; variant?: "primary" | "outline"; className?: string }) {
  return (
    <Link
      to={to as never}
      className={cn(
        "inline-flex h-12 items-center gap-2 rounded-md px-6 text-[15px] font-semibold transition",
        variant === "primary" ? "bg-primary text-white shadow-lg hover:brightness-110" : "border border-white/25 text-white hover:bg-white/10",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function Landing({ lang }: { lang: Lang }) {
  return (
    <SitePage darkHeader lang={lang}>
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
  const { t, href } = useLang();
  return (
    <section className="relative overflow-hidden bg-bar text-white">
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-16 lg:grid-cols-[1fr_1.15fr] lg:pt-24">
        <div>
          <Eyebrow light>{t("Breakdown response for manufacturing", "Réponse aux pannes pour l'industrie")}</Eyebrow>
          <h1 className="mt-5 text-[40px] font-semibold leading-[1.08] tracking-tight sm:text-[52px]">
            {t("Breakdowns answered in minutes, not hours.", "Les pannes prises en charge en minutes, pas en heures.")}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-bar-foreground/80">
            {t(
              "When a machine stops, Karios sends the alert straight to the technician who is actually free, escalates on its own, and turns every repair into data. No phone tag. No radio chase.",
              "Quand une machine s'arrête, Karios envoie l'alerte directement au technicien vraiment disponible, escalade tout seul et transforme chaque réparation en données. Fini le téléphone arabe et les appels radio.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <CtaLink to={href("/demo")}>
              {t("Book a demo", "Demander une démo")} <ArrowRight className="size-4" />
            </CtaLink>
            <CtaLink to={href("/pricing")} variant="outline">
              {t("See pricing", "Voir les tarifs")}
            </CtaLink>
          </div>
          <p className="mt-6 text-sm text-bar-muted">
            {t("Our commitment: ", "Notre engagement : ")}
            <span className="font-semibold text-white">
              {t("time-to-acknowledge cut by more than 50%", "un temps de prise en charge réduit de plus de 50 %")}
            </span>
            {t(", measured in a 30-day pilot.", ", mesuré lors d'un pilote de 30 jours.")}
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
  const { t } = useLang();
  const stats: [string, string][] = [
    [t("1,281", "1 281"), t("breakdowns handled in four months", "pannes traitées en quatre mois")],
    [t("11.6 min", "11,6 min"), t("median time to acknowledge", "délai médian de prise en charge")],
    [t("–33%", "–33 %"), t("response time, first four months", "de temps de réaction en quatre mois")],
    ["50", t("machines on one platform", "machines sur une seule plateforme")],
  ];
  return (
    <section className="border-b border-border bg-white">
      <div className="mx-auto max-w-6xl px-5 py-12">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t("In production every day at a metal processing plant", "En production tous les jours dans une usine de transformation métallique")}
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
  const { t } = useLang();
  const steps: [typeof HardHat, string, number][] = [
    [HardHat, t("Operator leaves the machine to find the supervisor", "L'opérateur quitte sa machine pour trouver le superviseur"), 10],
    [Phone, t("Busy supervisor calls the maintenance lead", "Le superviseur, occupé, appelle le chef de la maintenance"), 10],
    [PhoneMissed, t("Lead is on another job, calls back later", "Le chef est sur un autre dossier et rappelle plus tard"), 20],
    [UserSearch, t("Lead phones technicians to find who is free", "Le chef appelle les techniciens pour trouver qui est libre"), 20],
    [Footprints, t("Technician walks to the machine", "Le technicien se rend à la machine"), 20],
  ];
  return (
    <section id="product" className="scroll-mt-16 bg-[#f6f8fa]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>{t("The problem", "Le problème")}</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("In most plants, a breakdown still travels by phone and radio.", "Dans la plupart des usines, une panne circule encore par téléphone et par radio.")}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          {t(
            "Every hand-off waits for someone who is busy elsewhere. The machine stays down while the message looks for the right person.",
            "Chaque relais attend quelqu'un d'occupé ailleurs. La machine reste à l'arrêt pendant que le message cherche la bonne personne.",
          )}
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
          <div className="bg-status-down" style={{ width: "75%" }} />
          <div className="bg-[#c4ccd4]" style={{ width: "25%" }} />
        </div>
        <div className="mt-4 flex flex-wrap justify-between gap-3 text-[15px]">
          <span>
            <b className="text-status-down">60 minutes</b>{" "}
            {t("before the right technician even knows.", "avant que le bon technicien soit seulement au courant.")}
          </span>
          <span className="text-muted-foreground">
            <b className="text-foreground">80 minutes</b> {t("before a wrench touches the machine.", "avant qu'un outil touche la machine.")}
          </span>
        </div>
        <div className="mt-14 grid items-center gap-8 rounded-xl bg-bar p-8 text-white sm:p-10 lg:grid-cols-[1fr_auto]">
          <div>
            <h3 className="text-2xl font-semibold">
              {t("With Karios, the hour of phone tag becomes about ten minutes.", "Avec Karios, l'heure de téléphone arabe devient une dizaine de minutes.")}
            </h3>
            <p className="mt-3 max-w-2xl text-bar-foreground/80">
              {t(
                "The alert goes from the machine to the available technician's phone in seconds. Nobody has to find anybody.",
                "L'alerte passe de la machine au téléphone du technicien disponible en quelques secondes. Plus personne n'a à chercher personne.",
              )}
            </p>
          </div>
          <div className="text-center lg:text-right">
            <div className="num text-5xl font-semibold text-[#3ddc84]">–50 min</div>
            <div className="text-sm text-bar-muted">{t("of waiting, on every breakdown", "d'attente, sur chaque panne")}</div>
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
  visual: ReactNode;
  flip?: boolean;
}) {
  const { t } = useLang();
  return (
    <div className="grid items-center gap-10 py-12 lg:grid-cols-2 lg:gap-16">
      <div className={cn(flip && "lg:order-2")}>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-accent text-primary">
            <Icon className="size-5" />
          </span>
          <span className="num text-sm font-semibold text-muted-foreground">
            {t("STEP", "ÉTAPE")} {String(n).padStart(2, "0")}
          </span>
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
  const { t } = useLang();
  return (
    <section id="how-it-works" className="scroll-mt-16 bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="max-w-3xl">
          <Eyebrow>{t("How Karios works", "Comment fonctionne Karios")}</Eyebrow>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("One loop, from the breakdown to its prevention.", "Une seule boucle, de la panne à sa prévention.")}
          </h2>
        </div>
        <div className="mt-6 divide-y divide-border">
          <Step
            n={1}
            icon={Siren}
            title={t("Operators declare in two taps, at the machine", "L'opérateur déclare en deux touches, à la machine")}
            text={t(
              "A tablet on the line or a terminal on the machine. The operator taps the symptom and the area, and the downtime clock starts at that second.",
              "Une tablette sur la ligne ou un terminal sur la machine. L'opérateur touche le symptôme et la zone, et le chrono d'arrêt démarre à la seconde.",
            )}
            points={[
              t("No login on the shop floor: stations unlock once with a PIN", "Aucune connexion sur le plancher : les postes se déverrouillent une fois avec un NIP"),
              t("Large buttons, readable from a distance, usable with gloves", "Gros boutons, lisibles de loin, utilisables avec des gants"),
              t("Symptoms classified automatically (electrical, mechanical, hydraulic…)", "Symptômes classés automatiquement (électrique, mécanique, hydraulique…)"),
            ]}
            visual={<StationMock className="w-full max-w-[360px]" />}
          />
          <Step
            n={2}
            flip
            icon={Bell}
            title={t("The right technician is notified in seconds", "Le bon technicien est averti en quelques secondes")}
            text={t(
              "Karios knows who is on shift, on a break, already on a repair, and who has the right skills. It picks the best available technician and sends the alert to their phone.",
              "Karios sait qui est en poste, en pause, déjà sur une réparation, et qui a les bonnes compétences. Il choisit le meilleur technicien disponible et lui envoie l'alerte sur son téléphone.",
            )}
            points={[
              t("Electrical faults go to electricians first", "Les pannes électriques vont d'abord aux électriciens"),
              t("Preferred technicians per machine", "Techniciens attitrés par machine"),
              t("Fair rotation across the team, shift after shift", "Rotation équitable dans l'équipe, quart après quart"),
            ]}
            visual={<PhoneMock />}
          />
          <Step
            n={3}
            icon={Timer}
            title={t("Escalation is automatic, so nothing waits", "L'escalade est automatique, rien n'attend")}
            text={t(
              "No answer within ten minutes? Every available technician and the supervisors are alerted. A breakdown can no longer fall through the cracks because someone forgot to call back.",
              "Pas de réponse en dix minutes ? Tous les techniciens disponibles et les superviseurs sont alertés. Une panne ne peut plus tomber entre deux chaises parce que quelqu'un a oublié de rappeler.",
            )}
            points={[
              t("Live countdown on every open breakdown", "Compte à rebours en direct sur chaque panne ouverte"),
              t("Supervisors assign or reassign in one click", "Les superviseurs assignent ou réassignent en un clic"),
              t("False alarms cancelled with a reason, kept out of the statistics", "Fausses alertes annulées avec un motif, exclues des statistiques"),
            ]}
            visual={<EscalationVisual />}
          />
          <Step
            n={4}
            flip
            icon={Monitor}
            title={t("Everyone sees the plant status live", "Tout le monde voit l'état de l'usine en direct")}
            text={t(
              "A cockpit for supervisors and a wall display for the floor. The longer a machine is down, the bigger its tile: nobody can ignore it.",
              "Un poste de pilotage pour les superviseurs et un écran mural pour le plancher. Plus une machine est arrêtée longtemps, plus sa tuile grossit : impossible de l'ignorer.",
            )}
            points={[
              t("Live equipment status, by line or category", "État des équipements en direct, par ligne ou par catégorie"),
              t("Who is on shift, who is busy, who is free", "Qui est en poste, qui est occupé, qui est libre"),
              t("Works on any TV with a browser", "Fonctionne sur n'importe quelle télé avec un navigateur"),
            ]}
            visual={<HeatmapMock className="w-full max-w-[460px]" />}
          />
          <Step
            n={5}
            icon={ClipboardList}
            title={t("Repairs, work orders and preventive maintenance in one place", "Réparations, bons de travail et maintenance préventive au même endroit")}
            text={t(
              "Every repair closes with its cause, area and checklist. Follow-up jobs, inspections and recurring preventive plans are managed in Karios: no separate maintenance software.",
              "Chaque réparation se ferme avec sa cause, sa zone et sa liste de vérification. Suivis, inspections et plans préventifs récurrents se gèrent dans Karios : pas besoin d'un autre logiciel de maintenance.",
            )}
            points={[
              t("Work orders with priority, due date, assignee and checklist", "Bons de travail avec priorité, échéance, responsable et liste de vérification"),
              t("Preventive plans that repeat and schedule themselves", "Plans préventifs qui se répètent et se planifient tout seuls"),
              t("Planned maintenance never counted as downtime", "La maintenance planifiée n'est jamais comptée comme un arrêt"),
            ]}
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
            title={t("The numbers management asks for, with no spreadsheet", "Les chiffres que la direction demande, sans tableur")}
            text={t(
              "Time to acknowledge, time to repair, time between failures, availability and each technician's response rate, live. A daily report and a read-only executive view.",
              "Délai de prise en charge, temps de réparation, temps entre pannes, disponibilité et taux de réponse de chaque technicien, en direct. Un rapport quotidien et une vue direction en lecture seule.",
            )}
            points={[
              t("MTTA, MTTR, MTBF and availability per machine, line and plant", "MTTA, MTTR, MTBF et disponibilité par machine, ligne et usine"),
              t("Daily PDF report for the morning meeting", "Rapport PDF quotidien pour la réunion du matin"),
              t("Export to CSV or Google Sheets at any time", "Export CSV ou Google Sheets en tout temps"),
            ]}
            visual={<KpiVisual />}
          />
        </div>
      </div>
    </section>
  );
}

function EscalationVisual() {
  const { t } = useLang();
  const marks: [string, string, string, string][] = [
    ["0 min", t("Machine down", "Machine en panne"), t("Best available technician notified", "Meilleur technicien disponible averti"), "bg-status-down"],
    ["≤ 10 min", t("Technician takes it", "Le technicien la prend"), t("Everyone sees who is on it", "Tout le monde voit qui s'en occupe"), "bg-status-running"],
    ["10 min", t("No answer yet?", "Toujours pas de réponse ?"), t("All available technicians and supervisors alerted", "Tous les techniciens disponibles et les superviseurs alertés"), "bg-status-repair"],
  ];
  return (
    <div className="w-full max-w-[460px] rounded-xl border border-border bg-white p-6 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.25)]">
      <div className="relative">
        <div className="absolute left-[7px] top-2 h-[calc(100%-16px)] w-0.5 bg-border" />
        {marks.map(([tm, h, d, c]) => (
          <div key={tm} className="relative flex gap-4 pb-6 last:pb-0">
            <span className={cn("relative z-10 mt-1 size-4 shrink-0 rounded-full ring-4 ring-white", c)} />
            <div>
              <div className="num text-sm font-semibold text-muted-foreground">{tm}</div>
              <div className="font-semibold">{h}</div>
              <div className="text-sm text-muted-foreground">{d}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2 rounded-md bg-status-repair-soft px-3 py-2 text-sm text-status-repair">
        <Timer className="size-4" /> {t("Escalation to the whole team in", "Escalade à toute l'équipe dans")}{" "}
        <span className="num font-semibold">01:48</span>
      </div>
    </div>
  );
}

function KpiVisual() {
  const { t, lang } = useLang();
  const months: [string, number][] = [
    [t("Jul", "juil."), 17.2],
    [t("Aug", "août"), 15.3],
    [t("Sep", "sept."), 22.5],
    [t("Oct", "oct."), 14.8],
    [t("Nov", "nov."), 11.6],
  ];
  const dec = (v: number) => (lang === "fr" ? String(v).replace(".", ",") : String(v));
  return (
    <div className="w-full max-w-[460px] rounded-xl border border-border bg-white p-6 shadow-[0_30px_60px_-20px_rgba(28,39,51,0.25)]">
      <div className="grid grid-cols-3 gap-3">
        {[
          [t("Availability", "Disponibilité"), t("97.4%", "97,4 %")],
          ["MTTA", t("11.6 min", "11,6 min")],
          ["MTBF", t("54.6 h", "54,6 h")],
        ].map(([l, v]) => (
          <div key={l} className="rounded-md bg-secondary px-3 py-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{l}</div>
            <div className="num text-lg font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <div className="mt-5 text-sm font-semibold">{t("Median time to acknowledge (min)", "Délai médian de prise en charge (min)")}</div>
      <div className="mt-3 flex h-36 items-end gap-3">
        {months.map(([m, v]) => (
          <div key={m} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="num text-xs font-semibold">{dec(v)}</span>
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
  display,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  display: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-white/85">{label}</span>
        <span className="num text-lg font-semibold text-white">{display}</span>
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
  const { t, money, compact, num } = useLang();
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
        <Eyebrow light>{t("Business case", "Rentabilité")}</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("What is an hour of waiting worth in your plant?", "Combien vaut une heure d'attente dans votre usine ?")}
        </h2>
        <p className="mt-4 max-w-2xl text-lg text-bar-foreground/75">
          {t(
            "Move the sliders to your own figures. The example below is a typical plant: $1,000 per downtime hour, ten hours of downtime a day across all machines.",
            "Ajustez les curseurs à vos propres chiffres. L'exemple ci-dessous est une usine type : 1 000 $ par heure d'arrêt, dix heures d'arrêt par jour, toutes machines confondues.",
          )}
        </p>
        <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-7 rounded-xl border border-white/10 bg-white/5 p-7">
            <NumberField label={t("Cost of one hour of downtime", "Coût d'une heure d'arrêt")} display={money(cost)} value={cost} onChange={setCost} min={100} max={10000} step={100} />
            <NumberField label={t("Downtime per day, all machines", "Arrêts par jour, toutes machines")} display={`${hours} h`} value={hours} onChange={setHours} min={1} max={50} step={1} />
            <NumberField label={t("Production days per year", "Jours de production par an")} display={num(days)} value={days} onChange={setDays} min={100} max={365} step={5} />
            <NumberField label={t("Reduction with Karios", "Réduction avec Karios")} display={t(`${reduction}%`, `${reduction} %`)} value={reduction} onChange={setReduction} min={10} max={70} step={5} />
            <NumberField label={t("Number of machines", "Nombre de machines")} display={num(machines)} value={machines} onChange={setMachines} min={1} max={200} step={1} />
          </div>
          <div className="flex flex-col justify-center">
            <div className="text-sm text-bar-muted">{t("Downtime cost today", "Coût des arrêts aujourd'hui")}</div>
            <div className="num text-2xl font-semibold text-white/90">
              {compact(r.downtime)} {t("/ year", "/ an")}
            </div>
            <div className="mt-8 text-sm text-bar-muted">{t("Recovered with Karios", "Récupéré avec Karios")}</div>
            <div className="num text-6xl font-semibold tracking-tight text-[#3ddc84] sm:text-7xl">{compact(r.savings)}</div>
            <div className="text-bar-muted">{t("per year", "par an")}</div>
            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <div className="num text-xl font-semibold">{money(r.karios)}</div>
                <div className="text-xs text-bar-muted">{t("Karios per year", "Karios par an")}</div>
              </div>
              <div>
                <div className="num text-xl font-semibold">{Math.round(r.roi)}×</div>
                <div className="text-xs text-bar-muted">{t("return on cost", "retour sur le coût")}</div>
              </div>
              <div>
                <div className="num text-xl font-semibold">
                  {r.paybackDays < 1 ? "< 1" : Math.ceil(r.paybackDays)} {t("days", "jours")}
                </div>
                <div className="text-xs text-bar-muted">{t("to pay back", "pour rentabiliser")}</div>
              </div>
            </div>
            <p className="mt-6 text-xs text-bar-muted">
              {t(
                "Estimate for illustration. In a pilot, we measure your current response time first and report the actual change.",
                "Estimation à titre indicatif. Lors d'un pilote, nous mesurons d'abord votre temps de réaction actuel, puis l'écart réel obtenu.",
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- roles, platform

function Roles() {
  const { t } = useLang();
  const roles: [typeof HardHat, string, string][] = [
    [HardHat, t("Operators", "Opérateurs"), t("Report a breakdown without leaving the line. See that help is on the way.", "Signalent une panne sans quitter la ligne, et voient que l'aide arrive.")],
    [Wrench, t("Technicians", "Techniciens"), t("Get the right alerts on their phone, with the machine, symptom and history. Close jobs with a checklist.", "Reçoivent les bonnes alertes sur leur téléphone, avec la machine, le symptôme et l'historique. Ferment les travaux avec une liste de vérification.")],
    [Users, t("Maintenance managers", "Responsables maintenance"), t("Live view of breakdowns, technicians and backlog. Plan preventive work. Stop chasing people.", "Vue en direct des pannes, des techniciens et du carnet de travaux. Planifient le préventif. Arrêtent de courir après tout le monde.")],
    [Building2, t("Plant directors", "Directeurs d'usine"), t("Availability, MTTA, MTTR and trends in a read-only view and a daily report.", "Disponibilité, MTTA, MTTR et tendances dans une vue en lecture seule et un rapport quotidien.")],
  ];
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>{t("Built for every role", "Pensé pour chaque rôle")}</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("Simple on the shop floor. Complete in the office.", "Simple sur le plancher. Complet au bureau.")}
        </h2>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map(([Icon, title, d]) => (
            <div key={title} className="rounded-xl border border-border p-6">
              <span className="grid size-11 place-items-center rounded-full bg-accent text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Platform() {
  const { t } = useLang();
  const items: [typeof Monitor, string, string][] = [
    [Monitor, t("Any device, nothing to install", "Tout appareil, rien à installer"), t("Runs in the browser on tablets, phones, PCs and wall TVs. No hardware to buy.", "Fonctionne dans le navigateur, sur tablettes, téléphones, PC et télés murales. Aucun matériel à acheter.")],
    [ShieldCheck, t("Secure by design", "Sécurisé dès la conception"), t("Encrypted connections, PIN-locked shop-floor devices, permissions by role.", "Connexions chiffrées, appareils du plancher verrouillés par NIP, droits selon le rôle.")],
    [Building2, t("Multi-site ready", "Prêt pour le multisite"), t("Each plant is isolated with its own machines, teams, settings and time zone.", "Chaque usine est isolée, avec ses machines, ses équipes, ses réglages et son fuseau horaire.")],
    [Factory, t("Fits your plant", "S'adapte à votre usine"), t("Your machine categories, areas, shifts, breaks and preventive plans.", "Vos catégories de machines, zones, quarts, pauses et plans préventifs.")],
    [Zap, t("Live in days", "En service en quelques jours"), t("Set up your machines and team in an afternoon. Pilot line in week two.", "Machines et équipe configurées en un après-midi. Ligne pilote dès la deuxième semaine.")],
    [Download, t("Your data stays yours", "Vos données vous appartiennent"), t("Export everything to CSV or Google Sheets, whenever you want.", "Exportez tout en CSV ou dans Google Sheets, quand vous voulez.")],
  ];
  return (
    <section className="bg-[#f6f8fa]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <Eyebrow>{t("Platform", "Plateforme")}</Eyebrow>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("Ready for the shop floor, and for your IT team.", "Prêt pour le plancher, et pour votre service informatique.")}
        </h2>
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(([Icon, title, d]) => (
            <div key={title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-primary shadow-sm">
                <Icon className="size-5" />
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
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
  const { t, href, money } = useLang();
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="grid items-center gap-10 rounded-2xl border border-border p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Eyebrow>{t("Pricing", "Tarifs")}</Eyebrow>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight">{t("Priced per machine. Unlimited users.", "Prix par machine. Utilisateurs illimités.")}</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              {t(
                "A base fee per site, then a per-machine price that goes down as you grow. Operators, technicians, supervisors and directors are all included.",
                "Un forfait de base par site, puis un prix par machine qui baisse à mesure que vous grandissez. Opérateurs, techniciens, superviseurs et directeurs sont tous inclus.",
              )}
            </p>
            <Link to={href("/pricing") as never} className="mt-6 inline-flex items-center gap-2 font-semibold text-primary hover:underline">
              {t("See full pricing and calculator", "Voir les tarifs et le calculateur")} <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[20, 50].map((n) => (
              <div key={n} className="rounded-xl bg-[#f6f8fa] p-6 text-center">
                <div className="text-sm text-muted-foreground">{n} machines</div>
                <div className="num mt-2 text-3xl font-semibold">{money(monthlyPrice(n))}</div>
                <div className="text-xs text-muted-foreground">{t("per month, billed annually", "par mois, facturé annuellement")}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- FAQ, CTA

function Faq() {
  const { t } = useLang();
  const faq: [string, string][] = [
    [
      t("Do we need to install hardware or wiring?", "Faut-il installer du matériel ou du câblage ?"),
      t(
        "No. Karios runs in a web browser. Any tablet near the line, the technicians' phones and a TV for the wall display are enough.",
        "Non. Karios fonctionne dans un navigateur web. Une tablette près de la ligne, les téléphones des techniciens et une télé pour l'écran mural suffisent.",
      ),
    ],
    [
      t("How long does it take to get started?", "Combien de temps pour démarrer ?"),
      t(
        "Machines, stations and technicians can be set up in an afternoon. We usually start with one pilot line in the second week and the whole plant by the end of the first month.",
        "Machines, postes et techniciens se configurent en un après-midi. On démarre généralement une ligne pilote la deuxième semaine, et toute l'usine avant la fin du premier mois.",
      ),
    ],
    [
      t("What happens if the chosen technician doesn't respond?", "Que se passe-t-il si le technicien choisi ne répond pas ?"),
      t(
        "After ten minutes without an acknowledgment, Karios alerts every available technician and the supervisors automatically. The countdown is visible to everyone.",
        "Après dix minutes sans prise en charge, Karios alerte automatiquement tous les techniciens disponibles et les superviseurs. Le compte à rebours est visible par tous.",
      ),
    ],
    [
      t("Does it replace our maintenance software (CMMS)?", "Est-ce que ça remplace notre logiciel de maintenance (GMAO) ?"),
      t(
        "For most plants, yes: Karios includes work orders, checklists and recurring preventive maintenance. If you keep another tool, you can export your data to CSV or Google Sheets.",
        "Pour la plupart des usines, oui : Karios inclut les bons de travail, les listes de vérification et la maintenance préventive récurrente. Si vous gardez un autre outil, vous pouvez exporter vos données en CSV ou dans Google Sheets.",
      ),
    ],
    [
      t("Do technicians need to install an app?", "Les techniciens doivent-ils installer une application ?"),
      t(
        "No app store needed. Technicians open Karios on their phone and add it to their home screen; notifications work like any other app.",
        "Pas besoin de magasin d'applications. Les techniciens ouvrent Karios sur leur téléphone et l'ajoutent à l'écran d'accueil ; les notifications fonctionnent comme pour toute autre appli.",
      ),
    ],
    [
      t("How is our data protected?", "Comment nos données sont-elles protégées ?"),
      t(
        "Each company's data is isolated from every other customer, connections are encrypted, shop-floor devices are locked with PINs and access depends on each person's role.",
        "Les données de chaque entreprise sont isolées de celles des autres clients, les connexions sont chiffrées, les appareils du plancher sont verrouillés par NIP et l'accès dépend du rôle de chacun.",
      ),
    ],
    [
      t("Is Karios available in French?", "Karios est-il offert en français ?"),
      t(
        "Yes. The website is available in English and French, and the application is being translated so each user can work in their own language.",
        "Oui. Le site est offert en français et en anglais, et l'application est en cours de traduction pour que chacun travaille dans sa langue.",
      ),
    ],
    [
      t("How do you prove the 50% reduction?", "Comment prouvez-vous la réduction de 50 % ?"),
      t(
        "We record your current time-to-acknowledge before the pilot, then measure it with Karios over 30 days. You see the before and after in the reports.",
        "Nous mesurons votre délai de prise en charge actuel avant le pilote, puis avec Karios pendant 30 jours. Vous voyez l'avant et l'après dans les rapports.",
      ),
    ],
  ];
  return (
    <section className="bg-[#f6f8fa]">
      <div className="mx-auto max-w-3xl px-5 py-24">
        <Eyebrow>FAQ</Eyebrow>
        <h2 className="mt-4 text-3xl font-semibold tracking-tight">{t("Questions plants ask us", "Les questions que les usines nous posent")}</h2>
        <div className="mt-10 divide-y divide-border rounded-xl border border-border bg-white">
          {faq.map(([q, a]) => (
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
  const { t, href } = useLang();
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <div className="relative overflow-hidden rounded-2xl bg-bar px-8 py-14 text-white sm:px-14">
          <div className="absolute right-10 top-1/2 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
            <span className="h-14 w-20 rounded-lg bg-[#E13B2D]" />
            <span className="h-14 w-20 rounded-lg bg-[#F5A623]" />
            <span className="h-14 w-20 rounded-lg bg-[#2BB673]" />
          </div>
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("Half the waiting. Same team, same machines.", "Deux fois moins d'attente. Même équipe, mêmes machines.")}
          </h2>
          <p className="mt-4 max-w-xl text-lg text-bar-foreground/75">
            {t(
              "Start with a 30-day pilot on one production line, measured against your current response time.",
              "Commencez par un pilote de 30 jours sur une ligne de production, mesuré par rapport à votre temps de réaction actuel.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <CtaLink to={href("/demo")}>
              {t("Book a demo", "Demander une démo")} <ArrowRight className="size-4" />
            </CtaLink>
            <CtaLink to={href("/pricing")} variant="outline">
              {t("See pricing", "Voir les tarifs")}
            </CtaLink>
          </div>
          <div className="mt-10 flex flex-wrap gap-6 text-sm text-bar-muted">
            <span className="flex items-center gap-2">
              <Clock className="size-4" /> {t("Live in days", "En service en quelques jours")}
            </span>
            <span className="flex items-center gap-2">
              <Users className="size-4" /> {t("Unlimited users", "Utilisateurs illimités")}
            </span>
            <span className="flex items-center gap-2">
              <CalendarCheck className="size-4" /> {t("30-day pilot", "Pilote de 30 jours")}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
