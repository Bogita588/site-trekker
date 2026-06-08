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
        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-foreground/70 hover:bg-muted hover:text-foreground",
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
        "flex min-w-[64px] flex-1 flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-medium transition-colors",
        active
          ? "bg-primary/10 text-primary"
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
    <div className="min-h-svh bg-muted/30">
      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between gap-2 border-b bg-background/95 backdrop-blur px-4 h-14">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 overflow-hidden rounded-lg bg-background flex items-center justify-center">
            <PlengLogo />
          </div>
          <span className="font-semibold text-sm">Pleng Limited</span>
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
        <div className="lg:hidden fixed inset-0 z-30 top-14 bg-background">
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
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r bg-background">
          <div className="flex items-center gap-2 px-4 h-16 border-b">
            <div className="h-10 w-10 overflow-hidden rounded-lg bg-background flex items-center justify-center">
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

        <main className="lg:pl-64 flex-1 min-h-svh pb-28 lg:pb-8">
          <div className="mx-auto max-w-6xl p-4 lg:p-8">{children}</div>
        </main>
      </div>

      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur"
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
