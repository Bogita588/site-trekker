import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  FilePlus,
  ListChecks,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Inbox,
  Users as UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PlengLogo } from "@/components/PlengLogo";

function isActiveRoute(pathname: string, to: string) {
  return pathname === to || (to !== "/dashboard" && pathname.startsWith(to));
}

function NavItem({
  to,
  icon: Icon,
  label,
  active,
  onClick,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold transition-all",
        active
          ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
          : "text-foreground/70 hover:bg-primary/5 hover:text-primary",
      )}
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </Link>
  );
}

function MobileNavItem({
  to,
  icon: Icon,
  label,
  active,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      className={cn(
        "flex min-w-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-md px-2 py-2 text-[11px] font-semibold transition-all",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon className="h-5 w-5" />
      <span className="leading-none">{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, user, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/login", replace: true });
  };

  const navItems = [
    { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
    { to: "/requests/new", icon: FilePlus, label: "New" },
    { to: "/requests", icon: ListChecks, label: "Requests" },
    ...(isAdmin ? [{ to: "/all-requests", icon: Inbox, label: "Approvals" }] : []),
    { to: "/reports", icon: BarChart3, label: "Reports" },
    ...(isAdmin ? [{ to: "/users", icon: UsersIcon, label: "Users" }] : []),
    ...(isAdmin ? [{ to: "/settings", icon: Settings, label: "Settings" }] : []),
  ];

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {navItems.map((item) => (
        <NavItem
          key={item.to}
          {...item}
          active={isActiveRoute(pathname, item.to)}
          onClick={close}
        />
      ))}
    </nav>
  );

  return (
    <div className="min-h-svh">
      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b bg-card/95 px-4 shadow-sm backdrop-blur">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border bg-background shadow-sm">
            <PlengLogo />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">Pleng Limited</div>
            <div className="text-[11px] leading-tight text-muted-foreground">Site Visit System</div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
            <LogOut className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setOpen((v) => !v)}
            aria-label="Open menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 top-16 z-30 bg-background/98 backdrop-blur-sm lg:hidden">
          {nav}
          <div className="px-3 pt-3 border-t mt-2">
            <div className="px-3 py-2 text-xs text-muted-foreground">
              {profile?.full_name || user?.email}
            </div>
            <Button variant="ghost" className="w-full justify-start" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
          </div>
        </div>
      )}

      <div className="lg:flex">
        {/* Desktop sidebar */}
        <aside className="hidden border-r bg-card/95 shadow-sm lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
          <div className="flex items-center gap-2 px-4 h-16 border-b">
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border bg-background shadow-sm">
              <PlengLogo />
            </div>
            <div>
              <div className="font-semibold leading-tight">Pleng Limited</div>
              <div className="text-[11px] text-muted-foreground">Site Visit System</div>
            </div>
          </div>
          {nav}
          <div className="mt-auto p-3 border-t">
            <div className="px-3 py-2">
              <div className="text-sm font-medium truncate">
                {profile?.full_name || user?.email}
              </div>
              <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
            </div>
            <Button variant="ghost" className="w-full justify-start" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
          </div>
        </aside>

        <main className="min-h-svh flex-1 pb-28 lg:pb-8 lg:pl-64">
          <div className="mx-auto max-w-6xl p-3 sm:p-5 lg:p-8">{children}</div>
        </main>
      </div>

      <nav
        className="fixed inset-x-3 bottom-3 z-40 rounded-md border bg-card/95 p-1.5 pb-[calc(env(safe-area-inset-bottom)+0.375rem)] shadow-xl shadow-slate-950/10 backdrop-blur lg:hidden"
        aria-label="Primary navigation"
      >
        <div className="flex gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <MobileNavItem key={item.to} {...item} active={isActiveRoute(pathname, item.to)} />
          ))}
        </div>
      </nav>
    </div>
  );
}
