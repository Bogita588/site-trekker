import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { formatKES, formatDate } from "@/lib/format";
import { applicationWindowDetail, isApplicationWindowOpen } from "@/lib/application-window";
import { useAuth } from "@/hooks/useAuth";
import {
  FileText,
  Clock,
  CheckCircle2,
  XCircle,
  Route as RouteIcon,
  Fuel,
  Bed,
  UtensilsCrossed,
  Wallet,
  FilePlus,
  ReceiptText,
  Users,
  CalendarClock,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard | Pleng Limited" }] }),
  component: Dashboard,
});

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: typeof FileText;
  label: string;
  value: string | number;
  accent?: string;
}) {
  const displayValue = typeof value === "string" ? value.replace(/\s+/g, " ") : value;
  const iconColorClass =
    accent
      ?.split(/\s+/)
      .find(
        (className) => className.startsWith("text-") && className !== "text-primary-foreground",
      ) ?? "text-primary";

  return (
    <Card className="min-h-[104px] overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="whitespace-nowrap text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          <Icon className={`h-5 w-5 shrink-0 ${iconColorClass}`} />
        </div>
        <div className="mt-4 whitespace-nowrap text-[21px] font-bold leading-tight text-foreground">
          {displayValue}
        </div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const { isAdmin, user } = useAuth();

  const { data } = useQuery({
    queryKey: ["dashboard", isAdmin, user?.id],
    queryFn: async () => {
      let query = supabase
        .from("site_visit_requests")
        .select(
          "id,requester_id,requester_name,vehicle_name,start_date,end_date,total_km,fuel_cost,accommodation_cost,breakfast_cost,lunch_cost,total_cost,status,created_at",
        )
        .order("created_at", { ascending: false });
      if (isAdmin) query = query.neq("status", "draft");
      else query = query.eq("requester_id", user!.id);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const requests = data ?? [];
  const applicationsOpen = isApplicationWindowOpen(settings);
  const approvedRequests = requests.filter((r) => r.status === "approved");
  const rejectedRequests = requests.filter((r) => r.status === "rejected");
  const pendingRequests = requests.filter((r) => r.status === "pending");
  const total = requests.length;
  const pending = pendingRequests.length;
  const approved = approvedRequests.length;
  const rejected = rejectedRequests.length;
  const approvedKm = approvedRequests.reduce((a, r) => a + Number(r.total_km), 0);
  const approvedFuelCost = approvedRequests.reduce((a, r) => a + Number(r.fuel_cost), 0);
  const approvedAccom = approvedRequests.reduce((a, r) => a + Number(r.accommodation_cost), 0);
  const approvedMeals = approvedRequests.reduce(
    (a, r) => a + Number(r.breakfast_cost) + Number(r.lunch_cost),
    0,
  );
  const approvedGrand = approvedRequests.reduce((a, r) => a + Number(r.total_cost), 0);
  const rejectedGrand = rejectedRequests.reduce((a, r) => a + Number(r.total_cost), 0);
  const pendingGrand = pendingRequests.reduce((a, r) => a + Number(r.total_cost), 0);
  const requesterMetrics = Object.entries(
    approvedRequests.reduce<Record<string, { requests: number; km: number; spend: number }>>(
      (acc, request) => {
        const requester = request.requester_name || "Unknown";
        if (!acc[requester]) acc[requester] = { requests: 0, km: 0, spend: 0 };
        acc[requester].requests += 1;
        acc[requester].km += Number(request.total_km);
        acc[requester].spend += Number(request.total_cost);
        return acc;
      },
      {},
    ),
  )
    .sort((a, b) => b[1].spend - a[1].spend || b[1].requests - a[1].requests)
    .slice(0, 5);

  const recent = requests.slice(0, 5);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-4">
        <div>
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-primary">
            Pleng Limited
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Overview of {isAdmin ? "all" : "your"} site visit requests
          </p>
        </div>
        <Button asChild className="w-full sm:w-auto">
          <Link to="/requests/new">
            <FilePlus className="h-4 w-4 mr-2" /> New Request
          </Link>
        </Button>
      </div>

      <div
        className={`flex items-start gap-3 rounded-md border px-4 py-3 text-sm ${
          applicationsOpen
            ? "border-accent/35 bg-accent/10 text-foreground"
            : "border-warning/35 bg-warning/10 text-foreground"
        }`}
      >
        <CalendarClock
          className={`mt-0.5 h-4 w-4 shrink-0 ${applicationsOpen ? "text-accent" : "text-warning"}`}
        />
        <div>
          <div className="font-semibold">
            {applicationsOpen
              ? "Site visit applications are open"
              : "Site visit applications are closed"}
          </div>
          <div className="mt-0.5 text-foreground/70">
            {applicationWindowDetail(settings, applicationsOpen)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard icon={FileText} label="Total" value={total} />
        <StatCard
          icon={Clock}
          label="Pending"
          value={pending}
          accent="bg-warning/15 text-warning"
        />
        <StatCard
          icon={CheckCircle2}
          label="Approved"
          value={approved}
          accent="bg-accent/15 text-accent"
        />
        <StatCard
          icon={XCircle}
          label="Rejected"
          value={rejected}
          accent="bg-destructive/10 text-destructive"
        />
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Approved metrics</h2>
          <p className="text-sm text-muted-foreground">
            Spend and kilometres from approved requests only.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
          <StatCard icon={RouteIcon} label="Approved KM" value={approvedKm.toLocaleString()} />
          <StatCard icon={Fuel} label="Fuel" value={formatKES(approvedFuelCost)} />
          <StatCard icon={Bed} label="Accomm." value={formatKES(approvedAccom)} />
          <StatCard icon={UtensilsCrossed} label="Meals" value={formatKES(approvedMeals)} />
          <StatCard
            icon={Wallet}
            label="Approved spend"
            value={formatKES(approvedGrand)}
            accent="bg-primary text-primary-foreground"
          />
        </div>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Users className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Approved requester spend</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {requesterMetrics.length === 0 ? (
              <div className="rounded-md border border-dashed bg-muted/20 py-8 text-center text-sm text-muted-foreground">
                No approved requester spend yet.
              </div>
            ) : (
              <div className="space-y-2">
                {requesterMetrics.map(([requester, metric]) => (
                  <div
                    key={requester}
                    className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{requester}</div>
                      <div className="text-xs text-muted-foreground">
                        {metric.requests} approved request{metric.requests === 1 ? "" : "s"} ·{" "}
                        {metric.km.toLocaleString()} KM
                      </div>
                    </div>
                    <div className="shrink-0 font-semibold">{formatKES(metric.spend)}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <StatCard
            icon={ReceiptText}
            label="Pending est."
            value={formatKES(pendingGrand)}
            accent="bg-warning/15 text-warning"
          />
          <StatCard
            icon={XCircle}
            label="Rejected est."
            value={formatKES(rejectedGrand)}
            accent="bg-destructive/10 text-destructive"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base sm:text-lg">Recent requests</CardTitle>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/requests">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">No requests yet.</div>
          ) : (
            <div className="space-y-2">
              {recent.map((r) => (
                <Link
                  key={r.id}
                  to="/requests/$id"
                  params={{ id: r.id }}
                  className="flex items-center justify-between gap-3 rounded-md border bg-background/70 p-3 transition hover:border-primary/25 hover:bg-primary/5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">
                      {r.requester_name} — {r.vehicle_name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(r.start_date)} to {formatDate(r.end_date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-sm font-semibold">{formatKES(r.total_cost)}</div>
                    <StatusBadge status={r.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
