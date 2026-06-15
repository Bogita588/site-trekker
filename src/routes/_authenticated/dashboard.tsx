import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { formatKES, formatDate } from "@/lib/format";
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

  return (
    <Card className="min-h-[104px] overflow-hidden">
      <CardContent className="p-4">
        <div className="flex h-full items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {label}
            </div>
            <div className="mt-2 break-words text-2xl font-bold leading-tight text-foreground">
              {displayValue}
            </div>
          </div>
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${accent ?? "bg-primary/10 text-primary"}`}
          >
            <Icon className="h-5 w-5" />
          </div>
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

  const requests = data ?? [];
  const total = requests.length;
  const pending = requests.filter((r) => r.status === "pending").length;
  const approved = requests.filter((r) => r.status === "approved").length;
  const rejected = requests.filter((r) => r.status === "rejected").length;
  const totalKm = requests.reduce((a, r) => a + Number(r.total_km), 0);
  const fuelCost = requests.reduce((a, r) => a + Number(r.fuel_cost), 0);
  const accom = requests.reduce((a, r) => a + Number(r.accommodation_cost), 0);
  const meals = requests.reduce((a, r) => a + Number(r.breakfast_cost) + Number(r.lunch_cost), 0);
  const grand = requests.reduce((a, r) => a + Number(r.total_cost), 0);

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

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
        <StatCard icon={RouteIcon} label="Total KM" value={totalKm.toLocaleString()} />
        <StatCard icon={Fuel} label="Fuel cost" value={formatKES(fuelCost)} />
        <StatCard icon={Bed} label="Accommodation" value={formatKES(accom)} />
        <StatCard icon={UtensilsCrossed} label="Meals" value={formatKES(meals)} />
        <StatCard
          icon={Wallet}
          label="Total expenditure"
          value={formatKES(grand)}
          accent="bg-primary text-primary-foreground"
        />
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
