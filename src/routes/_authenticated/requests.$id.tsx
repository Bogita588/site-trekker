import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/StatusBadge";
import { RequestForm, type RequestFormInitialData } from "@/components/RequestForm";
import { formatKES, formatDate } from "@/lib/format";
import { buildMessage, whatsappLink, mailtoLink } from "@/lib/share";
import { downloadVisitReport, type VisitReportRequest } from "@/lib/pdf-report";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  MessageCircle,
  Mail,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Send,
  Pencil,
  FileDown,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/requests/$id")({
  head: () => ({ meta: [{ title: "Request Details" }] }),
  component: RequestDetails,
});

type SiteVisitRequestUpdate = TablesUpdate<"site_visit_requests">;

function RequestDetails() {
  const { id } = Route.useParams();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [comment, setComment] = useState("");
  const [confirm, setConfirm] = useState<"approve" | "reject" | null>(null);
  const [acting, setActing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [editing, setEditing] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["request", id],
    queryFn: async () => {
      const [{ data: req }, { data: projects }, { data: team }] = await Promise.all([
        supabase.from("site_visit_requests").select("*").eq("id", id).maybeSingle(),
        supabase.from("site_visit_projects").select("*").eq("request_id", id),
        supabase.from("site_visit_team_members").select("*").eq("request_id", id),
      ]);
      return { req, projects: projects ?? [], team: team ?? [] };
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  if (!data?.req) return <div className="text-sm text-muted-foreground">Request not found.</div>;
  const r = data.req;
  const isOwner = r.requester_id === user?.id;
  const canEdit = isOwner && (r.status === "draft" || r.status === "rejected");
  const canPublish = isOwner && r.status === "draft";
  const canShare = r.status !== "draft";

  const formInitialData: RequestFormInitialData = {
    requesterName: r.requester_name,
    vehicleName: r.vehicle_name,
    startDate: r.start_date,
    endDate: r.end_date,
    projects: data.projects.map((p) => ({
      project_name: p.project_name,
      description: p.description ?? "",
      county: p.county ?? "",
      visit_date: p.visit_date ?? "",
    })),
    totalKm: Number(r.total_km),
    members: data.team.map((m) => ({
      member_name: m.member_name,
      department: m.department ?? "",
    })),
    fuelRate: Number(r.fuel_rate),
    fuelConsumption: Number(r.fuel_litres) > 0 ? Number(r.total_km) / Number(r.fuel_litres) : 10,
    accommodationRate: Number(r.accommodation_rate),
    breakfastRate: Number(r.breakfast_rate),
    lunchRate: Number(r.lunch_rate),
    overnightDays: Number(r.accommodation_days),
  };

  const reportRequest: VisitReportRequest = {
    id: r.id,
    requester_name: r.requester_name,
    vehicle_name: r.vehicle_name,
    start_date: r.start_date,
    end_date: r.end_date,
    total_km: r.total_km,
    fuel_litres: r.fuel_litres,
    fuel_cost: r.fuel_cost,
    accommodation_days: r.accommodation_days,
    accommodation_cost: r.accommodation_cost,
    breakfast_cost: r.breakfast_cost,
    lunch_cost: r.lunch_cost,
    total_cost: r.total_cost,
    status: r.status,
    created_at: r.created_at,
    published_at: r.published_at,
    approval_comment: r.approval_comment,
    projects: data.projects.map((p) => ({
      project_name: p.project_name,
      county: p.county,
      description: p.description,
      visit_date: p.visit_date,
    })),
    team: data.team.map((m) => ({ member_name: m.member_name, department: m.department })),
  };

  const approvalUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/requests/${r.id}`;
  const msg = buildMessage(
    {
      id: r.id,
      requester_name: r.requester_name,
      vehicle_name: r.vehicle_name,
      start_date: r.start_date,
      end_date: r.end_date,
      total_km: Number(r.total_km),
      fuel_litres: Number(r.fuel_litres),
      fuel_cost: Number(r.fuel_cost),
      accommodation_cost: Number(r.accommodation_cost),
      breakfast_cost: Number(r.breakfast_cost),
      lunch_cost: Number(r.lunch_cost),
      total_cost: Number(r.total_cost),
      projects: data.projects.map((p) => ({ project_name: p.project_name, county: p.county })),
      team: data.team.map((m) => ({ member_name: m.member_name, department: m.department })),
    },
    approvalUrl,
  );

  const handleAction = async () => {
    if (!confirm) return;
    setActing(true);
    const update: SiteVisitRequestUpdate = { approval_comment: comment || null };
    if (confirm === "approve") {
      update.status = "approved";
      update.approved_by = user!.id;
      update.approved_at = new Date().toISOString();
    } else {
      update.status = "rejected";
      update.rejected_at = new Date().toISOString();
    }
    const { error } = await supabase.from("site_visit_requests").update(update).eq("id", r.id);
    setActing(false);
    setConfirm(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(confirm === "approve" ? "Request approved" : "Request rejected");
    qc.invalidateQueries({ queryKey: ["request", id] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const handlePublish = async () => {
    setPublishing(true);
    const update: SiteVisitRequestUpdate = {
      status: "pending",
      published_at: new Date().toISOString(),
      approval_comment: null,
      approved_by: null,
      approved_at: null,
      rejected_at: null,
    };
    const { error } = await supabase.from("site_visit_requests").update(update).eq("id", r.id);
    setPublishing(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Request published to admin portals");
    qc.invalidateQueries({ queryKey: ["request", id] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const canAct = isAdmin && r.status === "pending";

  if (editing && canEdit) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to request
        </Button>
        <RequestForm
          mode="edit"
          requestId={r.id}
          initialData={formInitialData}
          onSaved={() => {
            setEditing(false);
            qc.invalidateQueries({ queryKey: ["request", id] });
            qc.invalidateQueries({ queryKey: ["my-requests"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/requests" })}>
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back
      </Button>

      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Request #{r.id.slice(0, 8)}</h1>
          <p className="text-sm text-muted-foreground">Submitted {formatDate(r.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadVisitReport(reportRequest)}
            >
              <FileDown className="h-4 w-4 mr-2" />
              Download PDF
            </Button>
          )}
          {canEdit && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4 mr-2" />
              Edit request
            </Button>
          )}
          <StatusBadge status={r.status} />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Basics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Requester" value={r.requester_name} />
            <Row label="Vehicle" value={r.vehicle_name} />
            <Row label="Start date" value={formatDate(r.start_date)} />
            <Row label="End date" value={formatDate(r.end_date)} />
            <Row label="Total KM" value={`${Number(r.total_km).toLocaleString()} KM`} />
            <Row label="Overnight days" value={String(r.accommodation_days)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cost breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row
              label={`Fuel (${Number(r.fuel_litres).toFixed(1)} L · ${r.total_km} KM)`}
              value={formatKES(r.fuel_cost)}
            />
            <Row label="Accommodation" value={formatKES(r.accommodation_cost)} />
            <Row label="Breakfast" value={formatKES(r.breakfast_cost)} />
            <Row label="Lunch" value={formatKES(r.lunch_cost)} />
            <Separator className="my-2" />
            <div className="flex justify-between font-bold">
              <span>Grand total</span>
              <span className="text-primary">{formatKES(r.total_cost)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Projects ({data.projects.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.projects.map((p) => (
            <div key={p.id} className="p-3 rounded-lg border bg-muted/30">
              <div className="font-medium">{p.project_name}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {p.county || "—"} · {p.visit_date ? formatDate(p.visit_date) : "—"}
              </div>
              {p.description && <div className="text-sm mt-2">{p.description}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Team ({data.team.length})</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {data.team.map((m) => (
            <div key={m.id} className="p-3 rounded-lg border bg-muted/30">
              <div className="font-medium">{m.member_name}</div>
              {m.department && <div className="text-xs text-muted-foreground">{m.department}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Share</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {canPublish && (
            <Button type="button" onClick={handlePublish} disabled={publishing}>
              <Send className="h-4 w-4 mr-2" />
              {publishing ? "Publishing..." : "Publish to admins"}
            </Button>
          )}
          {canShare ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <a href={whatsappLink(msg)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4 mr-2" />
                  Share on WhatsApp
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={mailtoLink(msg)}>
                  <Mail className="h-4 w-4 mr-2" />
                  Email
                </a>
              </Button>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              Publish this request to admin portals before sharing it by WhatsApp or email.
            </div>
          )}
        </CardContent>
      </Card>

      {r.approval_comment && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Approval comment</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{r.approval_comment}</CardContent>
        </Card>
      )}

      {canAct && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Approval</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              placeholder="Optional comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
            <div className="flex gap-2">
              <Button
                onClick={() => setConfirm("approve")}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Approve
              </Button>
              <Button onClick={() => setConfirm("reject")} variant="destructive">
                <XCircle className="h-4 w-4 mr-2" />
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "approve" ? "Approve" : "Reject"} this request?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will change the request status and notify the requester.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleAction} disabled={acting}>
              {confirm === "approve" ? "Approve" : "Reject"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}
