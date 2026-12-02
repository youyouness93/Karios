import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarRange,
  ChevronDown,
  ClipboardList,
  Factory,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Monitor,
  Search,
  Settings,
  Siren,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMachines } from "@/hooks/use-machines";
import { currentOrg, orgTz } from "@/lib/current-org";
import { workOrderCounts } from "@/lib/work-orders.functions";
import { KariosWordmark } from "@/components/brand/KariosLogo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

import { tx, appLocale } from "@/lib/i18n";
export function todayParam() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: orgTz(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return parts; // YYYY-MM-DD
}

type NavItem = {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  params?: Record<string, string>;
  search?: Record<string, string>;
  external?: boolean;
  match?: (p: string, search: string) => boolean;
  badge?: "down" | "wo";
};

function navGroups(): { title: string; items: NavItem[] }[] {
  return [
    {
      title: tx("Supervision"),
      items: [
        { label: tx("Cockpit"), to: "/app", icon: LayoutDashboard, match: (p) => p === "/app" || p.startsWith("/board/") },
        { label: tx("Breakdowns"), to: "/breakdowns", icon: Siren, badge: "down" },
        { label: tx("Plant display"), to: "/kiosk", icon: Monitor, external: true },
      ],
    },
    {
      title: tx("Maintenance"),
      items: [
        { label: tx("Equipment"), to: "/equipment", icon: Factory, match: (p) => p.startsWith("/equipment") || p.startsWith("/machine/") },
        { label: tx("Work orders"), to: "/work-orders", icon: ClipboardList, badge: "wo" },
        { label: tx("Preventive (PM)"), to: "/pm", icon: CalendarCheck },
        { label: tx("Stations"), to: "/settings", search: { tab: "stations" }, icon: MapPin, match: (p, s) => p === "/settings" && s.includes("stations") },
      ],
    },
    {
      title: tx("Team"),
      items: [
        { label: tx("Technicians"), to: "/technicians", icon: Users, match: (p) => p === "/technicians" || (p.startsWith("/technicians/") && !p.startsWith("/technicians/planning")) },
        { label: tx("Shift planning"), to: "/technicians/planning", icon: CalendarRange },
        { label: tx("Technician KPIs"), to: "/admin/technicians-dashboard", icon: Activity },
      ],
    },
    {
      title: tx("Analysis"),
      items: [
        { label: tx("Daily report"), to: "/report/$date", params: { date: todayParam() }, icon: FileText, match: (p) => p.startsWith("/report") },
        { label: tx("Executive view"), to: "/executive", icon: Briefcase },
      ],
    },
    {
      title: tx("Administration"),
      items: [{ label: tx("Settings"), to: "/settings", icon: Settings, match: (p, s) => p === "/settings" && !s.includes("stations") }],
    },
  ];
}

function useClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useRouterState({ select: (s) => s.location });
  const pathname = location.pathname;
  const searchStr = JSON.stringify(location.search ?? {});
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { data: machines } = useMachines();
  const countsFn = useServerFn(workOrderCounts);
  const { data: woCounts } = useQuery({ queryKey: ["wo-counts"], queryFn: () => countsFn(), refetchInterval: 60_000 });
  const downCount = (machines ?? []).filter((m) => m.status === "down" || m.status === "under_repair").length;
  const org = currentOrg();
  const now = useClock();

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const badgeFor = (b?: "down" | "wo") =>
    b === "down" ? (downCount > 0 ? downCount : null) : b === "wo" ? (woCounts?.open ? woCounts.open : null) : null;

  const nav = (
    <nav className="py-2.5">
      {navGroups().map((g) => (
        <div key={g.title} className="pb-1 pt-2">
          <h6 className="px-[18px] py-1.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-muted-foreground">{g.title}</h6>
          {g.items.map((it) => {
            const active = it.match ? it.match(pathname, searchStr) : pathname === it.to || pathname.startsWith(it.to + "/");
            const badge = badgeFor(it.badge);
            const cls = cn(
              "flex items-center gap-2.5 border-l-[3px] px-[15px] py-[7px] text-[13px] transition-colors [&_svg]:size-4",
              active
                ? "border-primary bg-accent font-semibold text-accent-foreground"
                : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground",
            );
            const inner = (
              <>
                <it.icon />
                <span className="truncate">{it.label}</span>
                {badge != null && (
                  <span className={cn("num ml-auto rounded-full px-1.5 text-[11px] font-semibold text-white", it.badge === "down" ? "bg-status-down" : "bg-primary")}>
                    {badge}
                  </span>
                )}
              </>
            );
            return it.external ? (
              <a key={it.label} href={`${it.to}${org ? `?org=${org.slug}` : ""}`} target="_blank" rel="noreferrer" className={cls}>
                {inner}
              </a>
            ) : (
              <Link key={it.label} to={it.to as never} params={it.params as never} search={it.search as never} className={cls}>
                {inner}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 flex h-12 items-center gap-3 bg-bar pr-3 text-bar-foreground sm:pr-4">
        <div className="flex h-12 shrink-0 items-center gap-2.5 bg-[hsl(211_31%_12%)] pl-3 pr-4 lg:w-[232px] lg:pl-4">
          <button className="text-bar-muted lg:hidden" onClick={() => setMobileOpen(true)} aria-label={tx("Open menu")}>
            <Menu className="size-5" />
          </button>
          <Link to="/app" className="flex items-center gap-2.5" aria-label={tx("Karios home")}>
            <KariosWordmark tone="light" size={26} />
          </Link>
        </div>
        <button
          onClick={() => setSearchOpen(true)}
          className="hidden h-[30px] min-w-0 flex-1 items-center gap-2 rounded-sm border border-bar-line bg-bar-2 px-2.5 text-left text-[13px] text-bar-muted md:flex md:max-w-[420px]"
        >
          <Search className="size-4" />
          <span className="truncate">{tx("Search machines, technicians, pages…")}</span>
          <kbd className="num ml-auto rounded-sm border border-bar-line px-1.5 text-[10px]">{tx("Ctrl K")}</kbd>
        </button>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <button onClick={() => setSearchOpen(true)} className="grid size-8 place-items-center text-bar-muted md:hidden" aria-label={tx("Search")}>
            <Search className="size-4" />
          </button>
          {org && (
            <div className="hidden items-center gap-2 rounded-sm border border-bar-line px-2.5 py-1 text-[13px] sm:flex">
              <span className="size-[7px] rounded-full bg-[#3ddc84]" />
              <span className="max-w-[180px] truncate">{org.name}</span>
            </div>
          )}
          {now && (
            <span className="num hidden text-xs text-bar-muted xl:inline">
              {now.toLocaleString(appLocale(), { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: orgTz() })}
            </span>
          )}
          <Link to="/breakdowns" className="relative grid size-8 place-items-center rounded-sm text-bar-muted hover:text-white" aria-label={tx("Open breakdowns")}>
            <Bell className="size-4" />
            {downCount > 0 && (
              <span className="num absolute right-0.5 top-0.5 rounded-full bg-status-down px-1 text-[9px] font-bold text-white">{downCount}</span>
            )}
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-1.5 rounded-sm px-1 py-1 outline-none">
              <span className="grid size-7 place-items-center rounded-full bg-primary text-[11px] font-semibold text-white">{tx("AD")}</span>
              <ChevronDown className="hidden size-3.5 text-bar-muted sm:block" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="text-xs">
                {tx("Administrator")}
                {org && <div className="font-normal text-muted-foreground">{org.name}</div>}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings className="size-4" />{" "}{tx("Settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={async () => {
                  await supabase.auth.signOut();
                  window.location.replace("/auth");
                }}
              >
                <LogOut className="size-4" />{" "}{tx("Sign out")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
        <aside className="sticky top-12 hidden h-[calc(100vh-48px)] overflow-y-auto border-r border-border bg-card lg:block">{nav}</aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMobileOpen(false)}>
            <div className="absolute inset-0 bg-black/40" />
            <aside className="absolute inset-y-0 left-0 w-[260px] overflow-y-auto bg-card shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex h-12 items-center gap-2 border-b border-border px-4">
                <KariosWordmark size={22} />
                <button className="ml-auto text-muted-foreground" onClick={() => setMobileOpen(false)} aria-label={tx("Close menu")}>
                  <X className="size-5" />
                </button>
              </div>
              {nav}
            </aside>
          </div>
        )}
        <main className="app-main min-w-0 pb-8">{children}</main>
      </div>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}

function GlobalSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const { data: machines } = useMachines();
  const go = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={tx("Search machines and pages…")} />
      <CommandList>
        <CommandEmpty>{tx("No results.")}</CommandEmpty>
        <CommandGroup heading={tx("Pages")}>
          {navGroups()
            .flatMap((g) => g.items)
            .filter((i) => !i.external)
            .map((i) => (
              <CommandItem key={i.label} value={`page ${i.label}`} onSelect={() => go(() => navigate({ to: i.to as never, params: i.params as never, search: i.search as never }))}>
                <i.icon className="size-4" /> {i.label}
              </CommandItem>
            ))}
        </CommandGroup>
        <CommandGroup heading={tx("Machines")}>
          {(machines ?? []).map((m) => (
            <CommandItem key={m.id} value={`machine ${m.name}`} onSelect={() => go(() => navigate({ to: "/machine/$id", params: { id: m.id } as never }))}>
              <Factory className="size-4" /> {m.name}
              <span className="ml-auto text-xs capitalize text-muted-foreground">{m.status.replace("_", " ")}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading={tx("Actions")}>
          <CommandItem value="action new work order" onSelect={() => go(() => navigate({ to: "/work-orders", search: { new: "1" } as never }))}>
            <ClipboardList className="size-4" />{" "}{tx("New work order")}
          </CommandItem>
          <CommandItem value="action plan pm" onSelect={() => go(() => navigate({ to: "/pm", search: { new: "1" } as never }))}>
            <CalendarCheck className="size-4" />{" "}{tx("Plan a preventive maintenance")}
          </CommandItem>
          <CommandItem value="action analysis" onSelect={() => go(() => navigate({ to: "/admin/technicians-dashboard" }))}>
            <BarChart3 className="size-4" />{" "}{tx("Technician KPIs")}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
