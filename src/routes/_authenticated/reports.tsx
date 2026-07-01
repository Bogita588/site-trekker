import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { formatKES } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { downloadMonthlyVisitReport, type VisitReportRequest } from "@/lib/pdf-report";
import {
  BadgeCheck,
  BarChart3,
  CalendarRange,
  Car,
  FileDown,
  MapPinned,
  ReceiptText,
  RotateCcw,
  SlidersHorizontal,
  Users,
  XCircle,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports" }] }),
  component: Reports,
});

type ReportProject = {
  project_name: string;
  county: string | null;
  description: string | null;
  visit_date: string | null;
  estimated_time_hours: number | null;
};

type ReportTeamMember = {
  member_name: string;
  department: string | null;
};

type ReportRow = {
  id: string;
  requester_name: string;
  vehicle_name: string;
  vehicle_choice: string | null;
  start_date: string;
  end_date: string;
  status: string;
  created_at: string;
  published_at: string | null;
  approval_comment: string | null;
  fuel_litres: number;
  fuel_type: string | null;
  fuel_cost: number;
  hire_vehicle_cost: number;
  accommodation_days: number;
  accommodation_cost: number;
  breakfast_servings: number | null;
  breakfast_cost: number;
  lunch_servings: number | null;
  lunch_cost: number;
  total_cost: number;
  total_km: number;
  site_visit_projects: ReportProject[] | null;
  site_visit_team_members: ReportTeamMember[] | null;
};

function defaultMonth() {
  return new Date().toISOString().slice(0, 7);
}

function toVisitReportRequest(row: ReportRow): VisitReportRequest {
  return {
    id: row.id,
    requester_name: row.requester_name,
    vehicle_name: row.vehicle_name,
    vehicle_choice: row.vehicle_choice,
    start_date: row.start_date,
    end_date: row.end_date,
    total_km: row.total_km,
    fuel_litres: row.fuel_litres,
    fuel_type: row.fuel_type,
    fuel_cost: row.fuel_cost,
    hire_vehicle_cost: row.hire_vehicle_cost,
    accommodation_days: row.accommodation_days,
    accommodation_cost: row.accommodation_cost,
    breakfast_servings: row.breakfast_servings,
    breakfast_cost: row.breakfast_cost,
    lunch_servings: row.lunch_servings,
    lunch_cost: row.lunch_cost,
    total_cost: row.total_cost,
    status: row.status,
    created_at: row.created_at,
    published_at: row.published_at,
    approval_comment: row.approval_comment,
    projects: row.site_visit_projects ?? [],
    team: row.site_visit_team_members ?? [],
  };
}

function Reports() {
  const { isAdmin, user } = useAuth();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [county, setCounty] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [requester, setRequester] = useState("");
  const [reportMonth, setReportMonth] = useState(defaultMonth);

  const { data } = useQuery({
    queryKey: ["reports", isAdmin, user?.id],
    queryFn: async () => {
      let q = supabase
        .from("site_visit_requests")
        .select("*, site_visit_projects(*), site_visit_team_members(*)")
        .order("created_at", { ascending: false });
      if (isAdmin) q = q.neq("status", "draft");
      else q = q.eq("requester_id", user!.id);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const allRows = useMemo(() => (data ?? []) as ReportRow[], [data]);

  const rows = useMemo(() => {
    let r = allRows;
    if (from) r = r.filter((x) => x.start_date >= from);
    if (to) r = r.filter((x) => x.start_date <= to);
    if (status !== "all") r = r.filter((x) => x.status === status);
    if (vehicle) r = r.filter((x) => x.vehicle_name.toLowerCase().includes(vehicle.toLowerCase()));
    if (requester)
      r = r.filter((x) => x.requester_name.toLowerCase().includes(requester.toLowerCase()));
    if (county)
      r = r.filter((x) =>
        (x.site_visit_projects ?? []).some((p) =>
          (p.county ?? "").toLowerCase().includes(county.toLowerCase()),
        ),
      );
    return r;
  }, [allRows, from, to, status, vehicle, requester, county]);

  const approvedRows = useMemo(() => rows.filter((r) => r.status === "approved"), [rows]);
  const pendingRows = useMemo(() => rows.filter((r) => r.status === "pending"), [rows]);
  const rejectedRows = useMemo(() => rows.filter((r) => r.status === "rejected"), [rows]);

  const byCounty = useMemo(() => {
    const map: Record<string, number> = {};
    approvedRows.forEach((r) =>
      (r.site_visit_projects ?? []).forEach((p) => {
        const k = p.county || "Unknown";
        map[k] = (map[k] || 0) + 1;
      }),
    );
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [approvedRows]);

  const byMonth = useMemo(() => {
    const map: Record<string, number> = {};
    approvedRows.forEach((r) => {
      const key = r.start_date.slice(0, 7);
      map[key] = (map[key] || 0) + Number(r.total_cost);
    });
    return Object.entries(map).sort();
  }, [approvedRows]);

  const byVehicle = useMemo(() => {
    const map: Record<string, { trips: number; km: number }> = {};
    approvedRows.forEach((r) => {
      const k = r.vehicle_name;
      if (!map[k]) map[k] = { trips: 0, km: 0 };
      map[k].trips += 1;
      map[k].km += Number(r.total_km);
    });
    return Object.entries(map).sort((a, b) => b[1].km - a[1].km);
  }, [approvedRows]);

  const byRequester = useMemo(() => {
    const map: Record<string, { visits: number; spend: number; km: number }> = {};
    approvedRows.forEach((r) => {
      const k = r.requester_name || "Unknown";
      if (!map[k]) map[k] = { visits: 0, spend: 0, km: 0 };
      map[k].visits += 1;
      map[k].spend += Number(r.total_cost);
      map[k].km += Number(r.total_km);
    });
    return Object.entries(map)
      .sort((a, b) => b[1].spend - a[1].spend || b[1].visits - a[1].visits)
      .slice(0, 10);
  }, [approvedRows]);

  const byMember = useMemo(() => {
    const map: Record<string, number> = {};
    approvedRows.forEach((r) =>
      (r.site_visit_team_members ?? []).forEach((m) => {
        map[m.member_name] = (map[m.member_name] || 0) + 1;
      }),
    );
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [approvedRows]);

  const approved = approvedRows.length;
  const pending = pendingRows.length;
  const rejected = rejectedRows.length;
  const approvedSpend = approvedRows.reduce((sum, r) => sum + Number(r.total_cost), 0);
  const pendingEstimate = pendingRows.reduce((sum, r) => sum + Number(r.total_cost), 0);
  const rejectedEstimate = rejectedRows.reduce((sum, r) => sum + Number(r.total_cost), 0);
  const monthlyRows = allRows.filter(
    (r) => r.status !== "draft" && r.start_date.startsWith(reportMonth),
  );
  const monthlyApprovedRows = monthlyRows.filter((r) => r.status === "approved");

  const reset = () => {
    setFrom("");
    setTo("");
    setStatus("all");
    setCounty("");
    setVehicle("");
    setRequester("");
  };

  return (
    <div className="space-y-5">
      <div className="border-b pb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Pleng Limited</p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Reports</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Filter, analyse, and export site visit activity.
        </p>
      </div>

      {isAdmin && (
        <Card className="overflow-hidden">
          <CardContent className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-end sm:p-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <FileDown className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold leading-tight">Monthly PDF report</div>
                  <p className="text-sm text-muted-foreground">
                    {monthlyApprovedRows.length} approved visit
                    {monthlyApprovedRows.length === 1 ? "" : "s"} in selected month.
                  </p>
                </div>
              </div>
              <Input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="sm:max-w-56"
              />
            </div>
            <Button
              type="button"
              className="w-full sm:w-auto"
              onClick={() =>
                downloadMonthlyVisitReport(reportMonth, monthlyRows.map(toVisitReportRequest))
              }
              disabled={!reportMonth || monthlyApprovedRows.length === 0}
            >
              <FileDown className="mr-2 h-4 w-4" />
              Download monthly PDF
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/15 text-accent">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">Report filters</CardTitle>
              <p className="text-sm text-muted-foreground">
                Narrow the report data by date, status, and people.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 md:grid-cols-3 lg:grid-cols-6">
          <div className="space-y-1.5">
            <Label>Visit from</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Visit to</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>County</Label>
            <Input value={county} onChange={(e) => setCounty(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Vehicle</Label>
            <Input value={vehicle} onChange={(e) => setVehicle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Requester</Label>
            <Input value={requester} onChange={(e) => setRequester(e.target.value)} />
          </div>
          <div className="col-span-2 md:col-span-3 lg:col-span-6">
            <Button variant="outline" size="sm" onClick={reset} className="w-full sm:w-auto">
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset filters
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <ReportCard title="Approved visits by county" icon={MapPinned}>
          {byCounty.length === 0 ? (
            <Empty />
          ) : (
            byCounty.map(([k, v]) => (
              <Row key={k} label={k} value={`${v} visit${v === 1 ? "" : "s"}`} />
            ))
          )}
        </ReportCard>

        <ReportCard title="Approved monthly spend" icon={BarChart3}>
          {byMonth.length === 0 ? (
            <Empty />
          ) : (
            byMonth.map(([k, v]) => <Row key={k} label={k} value={formatKES(v)} />)
          )}
        </ReportCard>

        <ReportCard title="Approved vehicle usage" icon={Car}>
          {byVehicle.length === 0 ? (
            <Empty />
          ) : (
            byVehicle.map(([k, v]) => (
              <Row key={k} label={k} value={`${v.trips} trips · ${v.km.toLocaleString()} KM`} />
            ))
          )}
        </ReportCard>

        <ReportCard title="Approved requester spend" icon={Users}>
          {byRequester.length === 0 ? (
            <Empty />
          ) : (
            byRequester.map(([k, v]) => (
              <Row
                key={k}
                label={`${k} · ${v.visits} visit${v.visits === 1 ? "" : "s"}`}
                value={formatKES(v.spend)}
              />
            ))
          )}
        </ReportCard>

        <ReportCard title="Approved team participation" icon={Users}>
          {byMember.length === 0 ? (
            <Empty />
          ) : (
            byMember.map(([k, v]) => (
              <Row key={k} label={k} value={`${v} visit${v === 1 ? "" : "s"}`} />
            ))
          )}
        </ReportCard>

        <ReportCard title="Status cost separation" icon={CalendarRange}>
          <Row
            label={`Approved (${approved})`}
            value={formatKES(approvedSpend)}
            icon={BadgeCheck}
          />
          <Row
            label={`Pending (${pending})`}
            value={formatKES(pendingEstimate)}
            icon={ReceiptText}
          />
          <Row
            label={`Rejected (${rejected})`}
            value={formatKES(rejectedEstimate)}
            icon={XCircle}
          />
          <Row label="Total filtered" value={String(rows.length)} icon={ReceiptText} />
        </ReportCard>

        <ReportCard title="Request values by status" icon={ReceiptText}>
          {rows.length === 0 ? (
            <Empty />
          ) : (
            rows.slice(0, 8).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate font-medium">
                  {r.requester_name} · {r.vehicle_name}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-semibold">{formatKES(r.total_cost)}</span>
                  <StatusBadge status={r.status} />
                </span>
              </div>
            ))
          )}
        </ReportCard>
      </div>
    </div>
  );
}

function ReportCard({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/20">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          <CardTitle className="text-base">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">{children}</CardContent>
    </Card>
  );
}
function Row({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted/40">
      <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 font-semibold text-right">{value}</span>
    </div>
  );
}
function Empty() {
  return (
    <div className="rounded-md border border-dashed bg-muted/20 py-8 text-center text-sm text-muted-foreground">
      No data
    </div>
  );
}
