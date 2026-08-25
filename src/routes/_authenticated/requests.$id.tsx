import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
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
import { notifyAdminsOfPublishedRequest } from "@/lib/api/whatsapp.functions";
import {
  applicationWindowDetail as getApplicationWindowDetail,
  isApplicationWindowOpen,
} from "@/lib/application-window";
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
  Trash2,
  CalendarDays,
  Car,
  MapPin,
  ReceiptText,
  Share2,
  UsersRound,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/requests/$id")({
  head: () => ({ meta: [{ title: "Request Details" }] }),
  component: RequestDetails,
});

type SiteVisitRequestUpdate = TablesUpdate<"site_visit_requests">;

function mealServingsFromCost(
  servings: number | string | null | undefined,
  cost: number | string | null | undefined,
  rate: number | string | null | undefined,
) {
  const explicitServings = Number(servings ?? 0);
  if (Number.isFinite(explicitServings) && explicitServings > 0) return explicitServings;

  const rateNumber = Number(rate ?? 0);
  if (rateNumber <= 0) return 0;

  const calculated = Number(cost ?? 0) / rateNumber;
  return Number.isFinite(calculated) ? calculated : 0;
}

function RequestDetails() {
  const { id } = Route.useParams();
  const { user, isAdmin } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const notifyAdmins = useServerFn(notifyAdminsOfPublishedRequest);
  const [comment, setComment] = useState("");
  const [confirm, setConfirm] = useState<"approve" | "reject" | null>(null);
  const [acting, setActing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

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
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (isLoading || !data?.req || typeof window === "undefined") return;
    const canOpenEdit =
      isAdmin ||
      (data.req.requester_id === user?.id &&
        (data.req.status === "draft" || data.req.status === "rejected"));
    if (!canOpenEdit) return;
    if (new URLSearchParams(window.location.search).get("edit") === "1") {
      setEditing(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("edit");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [data?.req, isAdmin, isLoading, user?.id]);

  if (isLoading) {
    return (
      <div className="rounded-md border bg-card p-5 text-sm text-muted-foreground shadow-sm">
        Loading request details…
      </div>
    );
  }
  if (!data?.req) {
    return (
      <div className="rounded-md border bg-card p-5 text-sm text-muted-foreground shadow-sm">
        Request not found.
      </div>
    );
  }
  const r = data.req;
  const isOwner = r.requester_id === user?.id;
  const canEdit = isAdmin || (isOwner && (r.status === "draft" || r.status === "rejected"));
  const canPublish = isOwner && r.status === "draft";
  const applicationsOpen = isApplicationWindowOpen(settings);
  const applicationWindowDetail = getApplicationWindowDetail(settings, applicationsOpen);
  const canShare = r.status !== "draft";
  const fuelType = r.fuel_type === "petrol" ? "petrol" : "diesel";
  const isOnlineRideBooking = r.vehicle_choice === "online";
  const transportBookingCost = Number(r.hire_vehicle_cost);
  const selectedFuelRate = Number(r.fuel_rate);
  const primaryCounty = data.projects.find((project) => project.county)?.county ?? "No county";
  const breakfastServings = mealServingsFromCost(
    r.breakfast_servings,
    r.breakfast_cost,
    r.breakfast_rate,
  );
  const lunchServings = mealServingsFromCost(r.lunch_servings, r.lunch_cost, r.lunch_rate);

  const formInitialData: RequestFormInitialData = {
    requesterName: r.requester_name,
    requesterUserId: r.requester_id,
    vehicleId: r.vehicle_id,
    vehicleName: r.vehicle_name,
    vehicleChoice:
      r.vehicle_choice === "online" ? "online" : r.vehicle_choice === "hire" ? "hire" : "company",
    hireVehicleCost: Number(r.hire_vehicle_cost),
    startDate: r.start_date,
    endDate: r.end_date,
    projects: data.projects.map((p) => ({
      project_name: p.project_name,
      description: p.description ?? "",
      region: p.region ?? "",
      county: p.county ?? "",
      stage: p.stage ?? "",
      visit_date: p.visit_date ?? "",
      estimated_time_hours: Number(p.estimated_time_hours ?? 0) || "",
    })),
    totalKm: Number(r.total_km),
    members: data.team.map((m) => ({
      memberUserId: m.member_user_id,
      externalPersonId: m.external_person_id,
      member_name: m.member_name,
      department: m.department ?? "",
    })),
    fuelType,
    fuelRate: selectedFuelRate,
    ...(fuelType === "petrol"
      ? { petrolRate: selectedFuelRate }
      : { dieselRate: selectedFuelRate }),
    fuelConsumption: Number(r.fuel_litres) > 0 ? Number(r.total_km) / Number(r.fuel_litres) : 10,
    accommodationRate: Number(r.accommodation_rate),
    breakfastRate: Number(r.breakfast_rate),
    lunchRate: Number(r.lunch_rate),
    breakfastServings,
    lunchServings,
    overnightDays: Number(r.accommodation_days),
  };

  const reportRequest: VisitReportRequest = {
    id: r.id,
    requester_name: r.requester_name,
    vehicle_name: r.vehicle_name,
    vehicle_choice: r.vehicle_choice,
    start_date: r.start_date,
    end_date: r.end_date,
    total_km: r.total_km,
    fuel_litres: r.fuel_litres,
    fuel_type: fuelType,
    fuel_cost: r.fuel_cost,
    hire_vehicle_cost: r.hire_vehicle_cost,
    accommodation_days: r.accommodation_days,
    accommodation_cost: r.accommodation_cost,
    breakfast_servings: breakfastServings,
    breakfast_cost: r.breakfast_cost,
    lunch_servings: lunchServings,
    lunch_cost: r.lunch_cost,
    total_cost: r.total_cost,
    status: r.status,
    created_at: r.created_at,
    published_at: r.published_at,
    approval_comment: r.approval_comment,
    projects: data.projects.map((p) => ({
      project_name: p.project_name,
      region: p.region,
      county: p.county,
      stage: p.stage,
      description: p.description,
      visit_date: p.visit_date,
      estimated_time_hours: p.estimated_time_hours,
    })),
    team: data.team.map((m) => ({ member_name: m.member_name, department: m.department })),
  };

  const approvalUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/requests/${r.id}`;
  const msg = buildMessage(
    {
      id: r.id,
      requester_name: r.requester_name,
      vehicle_name: r.vehicle_name,
      vehicle_choice: r.vehicle_choice,
      start_date: r.start_date,
      end_date: r.end_date,
      total_km: Number(r.total_km),
      fuel_litres: Number(r.fuel_litres),
      fuel_type: fuelType,
      fuel_cost: Number(r.fuel_cost),
      hire_vehicle_cost: Number(r.hire_vehicle_cost),
      accommodation_cost: Number(r.accommodation_cost),
      breakfast_servings: breakfastServings,
      breakfast_cost: Number(r.breakfast_cost),
      lunch_servings: lunchServings,
      lunch_cost: Number(r.lunch_cost),
      total_cost: Number(r.total_cost),
      projects: data.projects.map((p) => ({
        project_name: p.project_name,
        region: p.region,
        county: p.county,
        stage: p.stage,
        estimated_time_hours: p.estimated_time_hours,
      })),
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
    toast.success(confirm === "approve" ? "Request approved" : "Request sent back for review");
    qc.invalidateQueries({ queryKey: ["request", id] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
    qc.invalidateQueries({ queryKey: ["member-availability"] });
  };

  const handlePublish = async () => {
    if (!applicationsOpen) {
      toast.error(applicationWindowDetail);
      return;
    }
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
    if (error) {
      setPublishing(false);
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["request", id] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
    qc.invalidateQueries({ queryKey: ["member-availability"] });

    try {
      const result = await notifyAdmins({ data: { request_id: r.id } });
      if (result.sent === result.recipients && result.sent > 0) {
        toast.success(
          `Request published and sent to ${result.sent} admin${result.sent === 1 ? "" : "s"} on WhatsApp`,
        );
      } else if (result.sent > 0) {
        toast.warning(
          `Request published. WhatsApp sent to ${result.sent} of ${result.recipients} admins.`,
        );
      } else if (result.recipients === 0) {
        toast.warning("Request published. No admin WhatsApp numbers are configured.");
      } else {
        toast.warning("Request published, but WhatsApp delivery failed for all admins.");
      }
    } catch (notificationError) {
      const message =
        notificationError instanceof Error ? notificationError.message : "WhatsApp send failed";
      toast.warning(`Request published, but WhatsApp was not sent: ${message}`);
    } finally {
      setPublishing(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    const { error } = await supabase.from("site_visit_requests").delete().eq("id", r.id);
    setDeleting(false);
    setDeleteOpen(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Request deleted");
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["my-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["reports"] });
    qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
    qc.invalidateQueries({ queryKey: ["member-availability"] });
    navigate({ to: isAdmin ? "/all-requests" : "/requests", replace: true });
  };

  const canAct = isAdmin && r.status === "pending";

  if (editing && canEdit) {
    return (
      <div className="space-y-5">
        <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to request
        </Button>
        <RequestForm
          mode="edit"
          requestId={r.id}
          initialData={formInitialData}
          preserveStatusOnEdit={isAdmin}
          onSaved={() => {
            setEditing(false);
            qc.invalidateQueries({ queryKey: ["request", id] });
            qc.invalidateQueries({ queryKey: ["my-requests"] });
            qc.invalidateQueries({ queryKey: ["all-requests"] });
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            qc.invalidateQueries({ queryKey: ["reports"] });
            qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
            qc.invalidateQueries({ queryKey: ["member-availability"] });
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Button
        variant="outline"
        size="sm"
        onClick={() => navigate({ to: isAdmin ? "/all-requests" : "/requests" })}
      >
        <ArrowLeft className="h-4 w-4 mr-1" />
        Back
      </Button>

      <div className="overflow-hidden rounded-md border bg-card shadow-sm shadow-slate-950/5">
        <div className="border-l-4 border-primary p-4 sm:p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Site visit request
              </p>
              <h1 className="mt-1 truncate text-2xl font-bold tracking-tight sm:text-3xl">
                Request #{r.id.slice(0, 8)}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Submitted {formatDate(r.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => downloadVisitReport(reportRequest)}
                    className="flex-1 sm:flex-none"
                  >
                    <FileDown className="h-4 w-4 mr-2" />
                    Download PDF
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteOpen(true)}
                    className="flex-1 sm:flex-none"
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Delete
                  </Button>
                </>
              )}
              {canEdit && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(true)}
                  className="flex-1 sm:flex-none"
                >
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit request
                </Button>
              )}
              <StatusBadge status={r.status} />
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryTile label="County" value={primaryCounty} />
            <SummaryTile
              label="Team"
              value={`${data.team.length} member${data.team.length === 1 ? "" : "s"}`}
            />
            <SummaryTile
              label="Visit period"
              value={`${formatDate(r.start_date)} - ${formatDate(r.end_date)}`}
            />
            <SummaryTile label="Total budget" value={formatKES(r.total_cost)} emphasis />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
          <CardHeader className="border-b bg-card">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
                <CalendarDays className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Basics</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Requester" value={r.requester_name} />
            <Row label="Vehicle" value={r.vehicle_name} icon={Car} />
            <Row label="Start date" value={formatDate(r.start_date)} />
            <Row label="End date" value={formatDate(r.end_date)} />
            <Row label="Total KM" value={`${Number(r.total_km).toLocaleString()} KM`} />
            <Row label="Overnight days" value={String(r.accommodation_days)} />
          </CardContent>
        </Card>

        <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
          <CardHeader className="border-b bg-card">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-md border border-accent/20 bg-accent/15 text-accent">
                <ReceiptText className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Cost breakdown</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {isOnlineRideBooking ? (
              <>
                <Row label="Fuel" value="Excluded" />
                <Row label="Online ride fare" value={formatKES(transportBookingCost)} />
              </>
            ) : (
              <Row
                label={`Fuel (${fuelType}, ${Number(r.fuel_litres).toFixed(1)} L · ${r.total_km} KM)`}
                value={formatKES(r.fuel_cost)}
              />
            )}
            {!isOnlineRideBooking && transportBookingCost > 0 && (
              <Row label="Car hire" value={formatKES(transportBookingCost)} />
            )}
            <Row label="Accommodation" value={formatKES(r.accommodation_cost)} />
            <Row
              label={`Breakfast (${breakfastServings} serving${breakfastServings === 1 ? "" : "s"})`}
              value={formatKES(r.breakfast_cost)}
            />
            <Row
              label={`Lunch (${lunchServings} serving${lunchServings === 1 ? "" : "s"})`}
              value={formatKES(r.lunch_cost)}
            />
            <Separator className="my-2" />
            <div className="flex items-center justify-between rounded-md bg-primary/10 px-3 py-2 font-bold">
              <span>Grand total</span>
              <span className="text-primary">{formatKES(r.total_cost)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
              <MapPin className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">Projects ({data.projects.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {data.projects.map((p) => (
            <div key={p.id} className="rounded-md border bg-background p-3 shadow-sm">
              <div className="font-medium">{p.project_name}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {[p.region, p.county, p.stage].filter(Boolean).join(" / ") || "—"} ·{" "}
                {p.visit_date ? formatDate(p.visit_date) : "—"}
                {Number(p.estimated_time_hours ?? 0) > 0
                  ? ` · ${Number(p.estimated_time_hours)} hr`
                  : ""}
              </div>
              {p.description && <div className="text-sm mt-2">{p.description}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-accent/20 bg-accent/15 text-accent">
              <UsersRound className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">Team ({data.team.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {data.team.map((m) => (
            <div key={m.id} className="rounded-md border bg-background p-3 shadow-sm">
              <div className="font-medium">{m.member_name}</div>
              {m.department && <div className="text-xs text-muted-foreground">{m.department}</div>}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
              <Share2 className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">Share</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {canPublish && (
            <div className="space-y-2">
              <Button
                type="button"
                onClick={handlePublish}
                disabled={publishing || !applicationsOpen}
                className="w-full sm:w-auto"
              >
                <Send className="h-4 w-4 mr-2" />
                {publishing ? "Publishing..." : "Publish to admins"}
              </Button>
              {!applicationsOpen && (
                <div className="rounded-md border border-warning/35 bg-warning/10 p-3 text-sm text-muted-foreground">
                  {applicationWindowDetail}
                </div>
              )}
            </div>
          )}
          {canShare ? (
            <div className="grid gap-2 sm:flex sm:flex-wrap">
              <Button asChild variant="outline" className="justify-center">
                <a href={whatsappLink(msg)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4 mr-2" />
                  Share on WhatsApp
                </a>
              </Button>
              <Button asChild variant="outline" className="justify-center">
                <a href={mailtoLink(msg)}>
                  <Mail className="h-4 w-4 mr-2" />
                  Email
                </a>
              </Button>
            </div>
          ) : (
            <div className="rounded-md border border-dashed bg-muted/20 p-3 text-sm text-muted-foreground">
              Publish this request to admin portals before sharing it by WhatsApp or email.
            </div>
          )}
        </CardContent>
      </Card>

      {r.approval_comment && (
        <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
          <CardHeader className="border-b bg-card">
            <CardTitle className="text-base">Approval comment</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">{r.approval_comment}</CardContent>
        </Card>
      )}

      {canAct && (
        <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
          <CardHeader className="border-b bg-card">
            <CardTitle className="text-base">Approval</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              placeholder="Optional comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
            />
            <div className="grid gap-2 sm:flex">
              <Button
                onClick={() => setConfirm("approve")}
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Approve
              </Button>
              <Button onClick={() => setConfirm("reject")} variant="destructive">
                <XCircle className="h-4 w-4 mr-2" />
                Send back for review
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "approve" ? "Approve" : "Send back for review"} this request?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "approve"
                ? "This will approve the request."
                : "This will return the request to the requester for edits."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleAction} disabled={acting}>
              {confirm === "approve" ? "Approve" : "Send back for review"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this request?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the request, its project details, and its team members.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SummaryTile({
  emphasis,
  label,
  value,
}: {
  emphasis?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-md border bg-background px-3 py-2 shadow-sm">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div
        className={`mt-1 truncate text-sm font-semibold ${emphasis ? "text-primary" : "text-foreground"}`}
      >
        {value}
      </div>
    </div>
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
    <div className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/35">
      <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" />}
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 font-medium text-right">{value}</span>
    </div>
  );
}
