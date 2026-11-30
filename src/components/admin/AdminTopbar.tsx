import { Link, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Users, CalendarDays, Settings, LogOut, ChevronDown, BarChart3, Home, Monitor, Menu, Wrench, Activity, Crown, CalendarClock } from "lucide-react";
import { categoriesOf } from "@/lib/andon";
import { useMachines } from "@/hooks/use-machines";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { currentOrg } from "@/lib/current-org";

function todayParam() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const GROUPS = [
  {
    label: "Team",
    icon: Users,
    match: (p: string) => p.startsWith("/technicians") || p.startsWith("/admin/technicians-dashboard"),
    items: [
      { to: "/technicians", label: "Technicians", icon: Users },
      { to: "/technicians/planning", label: "Planning", icon: CalendarDays },
      { to: "/admin/technicians-dashboard", label: "Tech KPIs", icon: Activity },
    ],
  },
  {
    label: "Ops",
    icon: Wrench,
    match: (p: string) => p.startsWith("/maintainx") || p === "/pm" || p.startsWith("/kiosk"),
    items: [
      { to: "/maintainx", label: "MaintainX", icon: Wrench },
      { to: "/pm", label: "PM", icon: CalendarClock },
      { to: "/kiosk", label: "Kiosk", icon: Monitor, external: true },
    ],
  },
  {
    label: "Reports",
    icon: BarChart3,
    match: (p: string) => p.startsWith("/report") || p.startsWith("/executive"),
    items: [
      { to: "/report/$date", label: "Daily report", icon: BarChart3 },
      { to: "/executive", label: "Executive portal", icon: Crown },
    ],
  },
] as const;

export function AdminTopbar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isActive = (p: string) => pathname === p || (p !== "/" && pathname.startsWith(p));
  const { data: machines } = useMachines();
  const categories = categoriesOf(machines);

  const linkCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-accent hover:text-foreground"
    }`;

  async function signOut() {
    await supabase.auth.signOut();
    window.location.replace("/auth");
  }

  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:px-6">
        {/* Mobile menu */}
        <DropdownMenu>
          <DropdownMenuTrigger className="md:hidden inline-flex items-center justify-center rounded-md border border-border p-2 hover:bg-accent shrink-0" aria-label="Open menu">
            <Menu className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[220px]">
            <DropdownMenuItem asChild>
              <Link to="/"><Home className="h-4 w-4 mr-2" /> Home</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Maintenance boards</DropdownMenuLabel>
            {categories.map((c) => (
              <DropdownMenuItem key={c.key} asChild>
                <Link to="/board/$category" params={{ category: c.key }}>{c.boardTitle}</Link>
              </DropdownMenuItem>
            ))}
            {GROUPS.map((g) => (
              <div key={g.label}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{g.label}</DropdownMenuLabel>
                {g.items.map((item) =>
                  "external" in item && item.external ? (
                    <DropdownMenuItem key={item.label} asChild>
                      <a href={item.to} target="_blank" rel="noreferrer"><item.icon className="h-4 w-4 mr-2" /> {item.label}</a>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem key={item.label} asChild>
                      <Link to={item.to} {...("params" in item && item.to === "/report/$date" ? { params: { date: todayParam() } } : {})}>
                        <item.icon className="h-4 w-4 mr-2" /> {item.label}
                      </Link>
                    </DropdownMenuItem>
                  )
                )}
              </div>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/settings"><Settings className="h-4 w-4 mr-2" /> Settings</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Link to="/" className="flex min-w-0 items-center gap-2 mr-2">
          <img
            src={"/karios-logo.svg"}
            alt="Karios"
            className="h-9 w-9 shrink-0 rounded-md object-contain"
          />
          <div className="leading-tight min-w-0">
            <div className="truncate text-xs sm:text-sm font-black uppercase tracking-widest">{currentOrg()?.name ?? "Karios"}</div>
            <div className="hidden sm:block text-[10px] text-muted-foreground -mt-0.5">Cockpit</div>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 ml-2">
          <Link to="/" className={linkCls(pathname === "/")}>
            <Home className="h-4 w-4" /> Home
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger className={linkCls(pathname.startsWith("/board"))}>
              <LayoutDashboard className="h-4 w-4" /> Boards <ChevronDown className="h-3 w-3 opacity-60" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-[200px]">
              <DropdownMenuLabel>Maintenance boards</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {categories.map((c) => (
                <DropdownMenuItem key={c.key} asChild>
                  <Link to="/board/$category" params={{ category: c.key }}>{c.boardTitle}</Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {GROUPS.map((g) => (
            <DropdownMenu key={g.label}>
              <DropdownMenuTrigger className={linkCls(g.match(pathname))}>
                <g.icon className="h-4 w-4" /> {g.label} <ChevronDown className="h-3 w-3 opacity-60" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-[190px]">
                {g.items.map((item) =>
                  "external" in item && item.external ? (
                    <DropdownMenuItem key={item.label} asChild>
                      <a href={item.to} target="_blank" rel="noreferrer"><item.icon className="h-4 w-4 mr-2" /> {item.label}</a>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem key={item.label} asChild>
                      <Link to={item.to} {...("params" in item && item.to === "/report/$date" ? { params: { date: todayParam() } } : {})}>
                        <item.icon className="h-4 w-4 mr-2" /> {item.label}
                      </Link>
                    </DropdownMenuItem>
                  )
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> live
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger className="inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-accent">
              <div className="grid h-6 w-6 place-items-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold">AD</div>
              <span className="hidden sm:inline">Admin</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[160px]">
              <DropdownMenuItem asChild><Link to="/settings">Settings</Link></DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive">
                <LogOut className="h-4 w-4 mr-2" /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
