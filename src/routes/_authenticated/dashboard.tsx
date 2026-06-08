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
  return (
    <Card className="shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs text-muted-foreground font-medium">{label}</div>
            <div className="text-xl font-bold mt-1">{value}</div>
          </div>
          <div
            className={`h-10 w-10 rounded-lg flex items-center justify-center ${accent ?? "bg-primary/10 text-primary"}`}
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
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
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

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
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

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Recent requests</CardTitle>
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
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border hover:bg-muted/50 transition"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">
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
