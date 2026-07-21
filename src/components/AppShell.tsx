import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  Bell,
  CheckCheck,
  ClipboardCheck,
  Users as UsersIcon,
  GitMerge,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PlengLogo } from "@/components/PlengLogo";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";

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

function NotificationMenu() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: notifications = [] } = useQuery({
    queryKey: ["notifications", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id,title,body,related_request_id,read_at,created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(user?.id),
  });

  const unreadCount = notifications.filter((notification) => !notification.read_at).length;

  const markRead = async (id: string) => {
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    if (!error) qc.invalidateQueries({ queryKey: ["notifications", user?.id] });
  };

  const markAllRead = async () => {
    if (!user?.id || unreadCount === 0) return;
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
    if (!error) qc.invalidateQueries({ queryKey: ["notifications", user.id] });
  };

  const openNotification = async (notification: (typeof notifications)[number]) => {
    if (!notification.read_at) await markRead(notification.id);
    if (notification.related_request_id) {
      navigate({ to: "/requests/$id", params: { id: notification.related_request_id } });
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))]">
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <DropdownMenuLabel className="px-0 py-0">Notifications</DropdownMenuLabel>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={markAllRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck className="h-4 w-4" />
            Read
          </Button>
        </div>
        <DropdownMenuSeparator />
        {notifications.length === 0 ? (
          <div className="px-2 py-6 text-center text-sm text-muted-foreground">
            No notifications yet.
          </div>
        ) : (
          notifications.map((notification) => (
            <DropdownMenuItem
              key={notification.id}
              className="flex cursor-pointer items-start gap-3 py-2"
              onSelect={(event) => {
                event.preventDefault();
                void openNotification(notification);
              }}
            >
              <span
                className={cn(
                  "mt-1 h-2 w-2 shrink-0 rounded-full",
                  notification.read_at ? "bg-muted" : "bg-primary",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{notification.title}</span>
                <span className="mt-0.5 block whitespace-normal text-xs text-muted-foreground">
                  {notification.body}
                </span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {formatDate(notification.created_at)}
                </span>
              </span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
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
    ...(isAdmin ? [{ to: "/site-visit-applications", icon: GitMerge, label: "Planning" }] : []),
    ...(isAdmin
      ? [{ to: "/site-visit-plan-review", icon: ClipboardCheck, label: "Optimized" }]
      : []),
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
          <NotificationMenu />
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
            <div className="flex items-start gap-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {profile?.full_name || user?.email}
                </div>
                <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
              </div>
              <NotificationMenu />
            </div>
            <Button variant="ghost" className="w-full justify-start" onClick={handleSignOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
          </div>
        </aside>

        <main className="min-h-svh min-w-0 flex-1 overflow-x-hidden pb-28 lg:pb-8 lg:pl-64">
          <div className="mx-auto w-full max-w-6xl min-w-0 p-3 sm:p-5 lg:p-8">{children}</div>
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
