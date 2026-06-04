import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { formatKES } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({ meta: [{ title: "Reports" }] }),
  component: Reports,
});

function Reports() {
  const { isApprover, user } = useAuth();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [county, setCounty] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [requester, setRequester] = useState("");

  const { data } = useQuery({
    queryKey: ["reports", isApprover, user?.id],
    queryFn: async () => {
      let q = supabase.from("site_visit_requests").select("*, site_visit_projects(*), site_visit_team_members(*)").order("created_at", { ascending: false });
      if (!isApprover) q = q.eq("requester_id", user!.id);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = useMemo(() => {
    let r = (data ?? []) as any[];
    if (from) r = r.filter((x) => (x.travel_date ?? x.start_date) >= from);
    if (to) r = r.filter((x) => (x.travel_date ?? x.start_date) <= to);
    if (status !== "all") r = r.filter((x) => x.status === status);
    if (vehicle) r = r.filter((x) => x.vehicle_name.toLowerCase().includes(vehicle.toLowerCase()));
    if (requester) r = r.filter((x) => x.requester_name.toLowerCase().includes(requester.toLowerCase()));
    if (county) r = r.filter((x) => (x.site_visit_projects ?? []).some((p: any) => (p.county ?? "").toLowerCase().includes(county.toLowerCase())));
    return r;
  }, [data, from, to, status, vehicle, requester, county]);

  const byCounty = useMemo(() => {
    const map: Record<string, number> = {};
    rows.forEach((r) => (r.site_visit_projects ?? []).forEach((p: any) => {
      const k = p.county || "Unknown"; map[k] = (map[k] || 0) + 1;
    }));
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const byMonth = useMemo(() => {
    const map: Record<string, number> = {};
    rows.forEach((r) => {
      const key = ((r.travel_date ?? r.start_date) as string).slice(0, 7);
      map[key] = (map[key] || 0) + Number(r.total_cost);
    });
    return Object.entries(map).sort();
  }, [rows]);

  const byVehicle = useMemo(() => {
    const map: Record<string, { trips: number; km: number }> = {};
    rows.forEach((r) => {
      const k = r.vehicle_name;
      if (!map[k]) map[k] = { trips: 0, km: 0 };
      map[k].trips += 1; map[k].km += Number(r.total_km);
    });
    return Object.entries(map).sort((a, b) => b[1].km - a[1].km);
  }, [rows]);

  const byMember = useMemo(() => {
    const map: Record<string, number> = {};
    rows.forEach((r) => (r.site_visit_team_members ?? []).forEach((m: any) => {
      map[m.member_name] = (map[m.member_name] || 0) + 1;
    }));
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [rows]);

  const approved = rows.filter((r) => r.status === "approved").length;
  const rejected = rows.filter((r) => r.status === "rejected").length;

  const reset = () => { setFrom(""); setTo(""); setStatus("all"); setCounty(""); setVehicle(""); setRequester(""); };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">Filter and analyse site visit activity</p>
      </div>

      <Card><CardContent className="p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="space-y-1.5"><Label>Travel from</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Travel to</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Status</Label>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label>County</Label><Input value={county} onChange={(e) => setCounty(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Vehicle</Label><Input value={vehicle} onChange={(e) => setVehicle(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Requester</Label><Input value={requester} onChange={(e) => setRequester(e.target.value)} /></div>
        <div className="col-span-2 md:col-span-3 lg:col-span-6"><Button variant="outline" size="sm" onClick={reset}>Reset filters</Button></div>
      </CardContent></Card>

      <div className="grid gap-4 md:grid-cols-2">
        <ReportCard title="Site visits by county">
          {byCounty.length === 0 ? <Empty /> : byCounty.map(([k, v]) => <Row key={k} label={k} value={`${v} visit${v === 1 ? "" : "s"}`} />)}
        </ReportCard>

        <ReportCard title="Monthly expenditure">
          {byMonth.length === 0 ? <Empty /> : byMonth.map(([k, v]) => <Row key={k} label={k} value={formatKES(v)} />)}
        </ReportCard>

        <ReportCard title="Vehicle usage">
          {byVehicle.length === 0 ? <Empty /> : byVehicle.map(([k, v]) => <Row key={k} label={k} value={`${v.trips} trips · ${v.km.toLocaleString()} KM`} />)}
        </ReportCard>

        <ReportCard title="Team participation (top 10)">
          {byMember.length === 0 ? <Empty /> : byMember.map(([k, v]) => <Row key={k} label={k} value={`${v} visit${v === 1 ? "" : "s"}`} />)}
        </ReportCard>

        <ReportCard title="Approved vs rejected">
          <Row label="Approved" value={String(approved)} />
          <Row label="Rejected" value={String(rejected)} />
          <Row label="Total filtered" value={String(rows.length)} />
        </ReportCard>

        <ReportCard title="Cost per request">
          {rows.length === 0 ? <Empty /> : rows.slice(0, 8).map((r) => (
            <div key={r.id} className="flex justify-between items-center text-sm py-1">
              <span className="truncate mr-2">{r.requester_name} · {r.vehicle_name}</span>
              <span className="flex items-center gap-2"><span className="font-semibold">{formatKES(r.total_cost)}</span><StatusBadge status={r.status} /></span>
            </div>
          ))}
        </ReportCard>
      </div>
    </div>
  );
}

function ReportCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <Card><CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader><CardContent className="space-y-1">{children}</CardContent></Card>;
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-sm py-1"><span className="text-muted-foreground truncate mr-2">{label}</span><span className="font-medium text-right">{value}</span></div>;
}
function Empty() { return <div className="text-sm text-muted-foreground py-4 text-center">No data</div>; }
