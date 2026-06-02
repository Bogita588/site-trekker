import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, FilePlus, ListChecks, BarChart3, Settings, LogOut, Menu, X, MapPin, Inbox } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

function NavItem({ to, icon: Icon, label, onClick }: { to: string; icon: typeof MapPin; label: string; onClick?: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = pathname === to || (to !== "/dashboard" && pathname.startsWith(to));
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
        active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/70 hover:bg-muted hover:text-foreground"
      )}
    >
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { profile, user, isApprover, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  const handleSignOut = async () => {
    await signOut();
    navigate({ to: "/login", replace: true });
  };

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" onClick={close} />
      <NavItem to="/requests/new" icon={FilePlus} label="New Request" onClick={close} />
      <NavItem to="/requests" icon={ListChecks} label="My Requests" onClick={close} />
      {isApprover && <NavItem to="/all-requests" icon={Inbox} label="All Requests" onClick={close} />}
      <NavItem to="/reports" icon={BarChart3} label="Reports" onClick={close} />
      {isAdmin && <NavItem to="/settings" icon={Settings} label="Settings" onClick={close} />}
    </nav>
  );

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between gap-2 border-b bg-background/95 backdrop-blur px-4 h-14">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
            <MapPin className="h-4 w-4" />
          </div>
          <span className="font-semibold text-sm">Site Visits</span>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setOpen((v) => !v)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </header>

      {open && (
        <div className="lg:hidden fixed inset-0 z-30 top-14 bg-background">
          {nav}
          <div className="px-3 pt-3 border-t mt-2">
            <div className="px-3 py-2 text-xs text-muted-foreground">{profile?.full_name || user?.email}</div>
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
            <div className="h-9 w-9 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold leading-tight">Site Visits</div>
              <div className="text-[11px] text-muted-foreground">Requisition System</div>
            </div>
          </div>
          {nav}
          <div className="mt-auto p-3 border-t">
            <div className="px-3 py-2">
              <div className="text-sm font-medium truncate">{profile?.full_name || user?.email}</div>
              <div className="text-xs text-muted-foreground truncate">{user?.email}</div>
            </div>
            <Button variant="ghost" className="w-full justify-start" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
          </div>
        </aside>

        <main className="lg:pl-64 flex-1 min-h-screen pb-20 lg:pb-8">
          <div className="mx-auto max-w-6xl p-4 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  );
}