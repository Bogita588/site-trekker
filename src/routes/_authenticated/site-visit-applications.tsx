import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ClipboardCheck,
  GitMerge,
  MapPin,
  Save,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/StatusBadge";
import { useAuth } from "@/hooks/useAuth";
import { formatDate, formatKES } from "@/lib/format";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/site-visit-applications")({
  head: () => ({ meta: [{ title: "Site Visit Planning" }] }),
  component: SiteVisitApplications,
});

type PlanningStatus = "unplanned" | "combine" | "scheduled" | "deferred" | "conflict" | "completed";
type TransportChoice = "company" | "hire" | "online";

type SiteVisitProject = Pick<
  Tables<"site_visit_projects">,
  "county" | "description" | "id" | "project_name" | "region" | "stage" | "visit_date"
>;

type TeamMember = Pick<
  Tables<"site_visit_team_members">,
  "department" | "external_person_id" | "id" | "member_name" | "member_user_id"
>;

type ApplicationRow = Tables<"site_visit_requests"> & {
  site_visit_projects: SiteVisitProject[];
  site_visit_team_members: TeamMember[];
};

type PlanningEdit = {
  hire_vehicle_cost: number | "";
  planned_visit_date: string;
  planning_group_key: string;
  planning_notes: string;
  planning_status: PlanningStatus;
  vehicle_choice: TransportChoice;
};

type OptimizationGroup = {
  county: string;
  counties: string[];
  id: string;
  memberOverlaps: string[];
  rows: ApplicationRow[];
  totalCost: number;
  weekStart: string;
};

type GroupMember = {
  applicationCount: number;
  department: string | null;
  key: string;
  name: string;
};

const PLANNING_STATUSES: PlanningStatus[] = [
  "unplanned",
  "combine",
  "scheduled",
  "deferred",
  "conflict",
  "completed",
];
const CAR_HIRE_NAME = "Car hire";
const ONLINE_RIDE_NAME = "Online ride booking";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function SiteVisitApplications() {
  const { isAdmin, loading, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [edits, setEdits] = useState<Record<string, PlanningEdit>>({});
  const [applyingGroupId, setApplyingGroupId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [isAdmin, loading, navigate]);

  const { data: applications = [], isLoading } = useQuery({
    queryKey: ["site-visit-applications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_visit_requests")
        .select(
          `
          *,
          site_visit_projects(id,project_name,description,region,county,stage,visit_date),
          site_visit_team_members(id,member_name,member_user_id,external_person_id,department)
        `,
        )
        .neq("status", "draft")
        .order("start_date", { ascending: true })
        .order("total_cost", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ApplicationRow[];
    },
    enabled: isAdmin,
  });

  useEffect(() => {
    if (!applications.length) return;
    setEdits((current) => {
      const next = { ...current };
      for (const row of applications) {
        if (next[row.id]) continue;
        next[row.id] = editFromRow(row);
      }
      return next;
    });
  }, [applications]);

  const sortedApplications = useMemo(() => sortApplications(applications), [applications]);
  const optimizationGroups = useMemo(() => buildOptimizationGroups(applications), [applications]);
  const groupsByRowId = useMemo(() => {
    const map = new Map<string, OptimizationGroup[]>();
    for (const group of optimizationGroups) {
      for (const row of group.rows) {
        map.set(row.id, [...(map.get(row.id) ?? []), group]);
      }
    }
    return map;
  }, [optimizationGroups]);
  const overlapRowCount = useMemo(
    () =>
      sortedApplications.filter(
        (row) => groupsByRowId.has(row.id) || rowOverlaps(row, applications).length > 0,
      ).length,
    [applications, groupsByRowId, sortedApplications],
  );

  const updateEdit = (id: string, patch: Partial<PlanningEdit>) => {
    setEdits((current) => ({
      ...current,
      [id]: {
        ...(current[id] ?? editFromRow(applications.find((row) => row.id === id))),
        ...patch,
      },
    }));
  };

  const applyGroup = async (group: OptimizationGroup) => {
    const defaultNote = planningNoteForGroup(group);
    const rowIds = group.rows.map((row) => row.id);
    setApplyingGroupId(group.id);
    const { error } = await supabase
      .from("site_visit_requests")
      .update({
        optimized_at: new Date().toISOString(),
        optimized_by: user?.id ?? null,
        planned_visit_date: group.weekStart,
        planning_group_key: group.id,
        planning_notes: defaultNote,
        planning_status: "combine",
      })
      .in("id", rowIds);
    setApplyingGroupId(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    setEdits((current) => {
      const next = { ...current };
      for (const row of group.rows) {
        const currentEdit = next[row.id] ?? editFromRow(row);
        next[row.id] = {
          ...currentEdit,
          planned_visit_date: currentEdit.planned_visit_date || group.weekStart,
          planning_group_key: group.id,
          planning_notes: currentEdit.planning_notes.trim()
            ? currentEdit.planning_notes
            : defaultNote,
          planning_status: "combine",
        };
      }
      return next;
    });

    toast.success(`Applied suggestion to ${group.rows.length} applications`);
    qc.invalidateQueries({ queryKey: ["site-visit-applications"] });
    qc.invalidateQueries({ queryKey: ["site-visit-plan-review"] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    navigate({ to: "/site-visit-plan-review" });
  };

  const savePlanning = async (row: ApplicationRow) => {
    const edit = edits[row.id] ?? editFromRow(row);
    const transportResult = transportUpdateFromEdit(row, edit);
    if ("error" in transportResult) {
      toast.error(transportResult.error);
      return;
    }

    setSavingId(row.id);
    const { error } = await supabase
      .from("site_visit_requests")
      .update({
        ...transportResult.update,
        optimized_at: new Date().toISOString(),
        optimized_by: user?.id ?? null,
        planned_visit_date: edit.planned_visit_date || null,
        planning_group_key: edit.planning_group_key.trim() || null,
        planning_notes: edit.planning_notes.trim() || null,
        planning_status: edit.planning_status,
      })
      .eq("id", row.id);
    setSavingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Planning row saved");
    qc.invalidateQueries({ queryKey: ["site-visit-applications"] });
    qc.invalidateQueries({ queryKey: ["site-visit-plan-review"] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["request", row.id] });
  };

  if (loading || isLoading) {
    return <div className="text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="max-w-full min-w-0 space-y-6 overflow-x-hidden">
      <div className="overflow-hidden rounded-md border bg-card shadow-sm shadow-slate-950/5">
        <div className="border-l-4 border-primary p-4 sm:p-5">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Planning workspace
              </p>
              <h1 className="mt-1 break-words text-2xl font-bold tracking-tight sm:text-3xl">
                Site Visit Applications
              </h1>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
                Admin planning for county grouping, calendar conflicts, cost, and member overlaps
              </p>
            </div>
            <Button asChild variant="outline" className="w-full shrink-0 sm:w-auto">
              <Link to="/site-visit-plan-review">
                <ClipboardCheck className="mr-2 h-4 w-4" />
                <span className="truncate">Review applied combinations</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={CalendarDays} label="Applications" value={String(applications.length)} />
        <Metric
          icon={MapPin}
          label="Counties"
          value={String(uniqueCount(applications, primaryCounty))}
        />
        <Metric icon={GitMerge} label="Combine Groups" value={String(optimizationGroups.length)} />
        <Metric icon={UsersRound} label="Clashes" value={String(overlapRowCount)} />
      </div>

      <Card className="min-w-0 overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <GitMerge className="h-4 w-4" />
            Optimization Groups
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Suggestions are sorted by latest planning week first, then county and budget.
          </p>
        </CardHeader>
        <CardContent className="p-4">
          {optimizationGroups.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              No same-county, same-week combinations need combining yet.
            </div>
          ) : (
            <div className="grid min-w-0 gap-3 lg:grid-cols-2">
              {optimizationGroups.map((group) => (
                <OptimizationGroupCard
                  key={group.id}
                  group={group}
                  applying={applyingGroupId === group.id}
                  onUse={applyGroup}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card pb-4">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <CardTitle className="text-base">Applications</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Sort, review, and update planning details for submitted site visit applications.
              </p>
            </div>
            <Badge variant="secondary">{sortedApplications.length} submitted</Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {sortedApplications.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No submitted applications yet.
            </div>
          ) : (
            <>
              <div className="grid gap-3 p-3 2xl:hidden">
                {sortedApplications.map((row) => {
                  const edit = edits[row.id] ?? editFromRow(row);
                  const groups = groupsByRowId.get(row.id) ?? [];
                  const overlaps = rowOverlaps(row, applications);

                  return (
                    <ApplicationPlanningCard
                      key={row.id}
                      row={row}
                      edit={edit}
                      groups={groups}
                      overlaps={overlaps}
                      saving={savingId === row.id}
                      onUpdate={(patch) => updateEdit(row.id, patch)}
                      onSave={() => void savePlanning(row)}
                    />
                  );
                })}
              </div>
              <div className="hidden max-w-full overflow-x-auto 2xl:block">
                <table className="w-full min-w-[1120px] text-sm">
                  <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="w-[160px] p-3">Calendar</th>
                      <th className="w-[220px] p-3">Location</th>
                      <th className="w-[230px] p-3">Application</th>
                      <th className="w-[180px] p-3">Members</th>
                      <th className="w-[130px] p-3">Cost</th>
                      <th className="w-[280px] p-3">Admin Plan</th>
                      <th className="w-[92px] p-3 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedApplications.map((row) => {
                      const edit = edits[row.id] ?? editFromRow(row);
                      const groups = groupsByRowId.get(row.id) ?? [];
                      const overlaps = rowOverlaps(row, applications);

                      return (
                        <tr
                          key={row.id}
                          className="border-b align-top transition hover:bg-primary/5"
                        >
                          <td className="p-3">
                            <div className="font-medium">{formatDate(primaryVisitDate(row))}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {formatDate(row.start_date)} to {formatDate(row.end_date)}
                            </div>
                            <Input
                              type="date"
                              className="mt-3 h-9"
                              value={edit.planned_visit_date}
                              onChange={(event) =>
                                updateEdit(row.id, { planned_visit_date: event.target.value })
                              }
                            />
                          </td>
                          <td className="p-3">
                            <div className="font-medium">{primaryCounty(row)}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {projectSummary(row)}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {locationTags(row).map((tag) => (
                                <Badge key={tag} variant="outline" className="text-[11px]">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {groups.length > 0 && (
                                <Badge variant="outline" className="border-accent/40 text-accent">
                                  Same county/week
                                </Badge>
                              )}
                              {overlaps.length > 0 && (
                                <Badge variant="outline" className="border-warning/40 text-warning">
                                  Member overlap
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="font-medium">{row.requester_name}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {row.vehicle_name}
                            </div>
                            <div className="mt-2">
                              <StatusBadge status={row.status} />
                            </div>
                            <Button asChild variant="link" size="sm" className="mt-2 h-auto p-0">
                              <Link to="/requests/$id" params={{ id: row.id }}>
                                Open request
                              </Link>
                            </Button>
                          </td>
                          <td className="p-3">
                            <div className="space-y-1">
                              {row.site_visit_team_members.length === 0 ? (
                                <span className="text-xs text-muted-foreground">No members</span>
                              ) : (
                                row.site_visit_team_members.map((member) => (
                                  <div key={member.id} className="text-xs">
                                    <div className="font-medium">{member.member_name}</div>
                                    {member.department && (
                                      <div className="text-muted-foreground">
                                        {member.department}
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}
                            </div>
                            {overlaps.length > 0 && (
                              <div className="mt-2 text-xs text-muted-foreground">
                                Also in: {overlaps.join(", ")}
                              </div>
                            )}
                          </td>
                          <td className="p-3">
                            <div className="font-semibold">{formatKES(row.total_cost)}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {row.total_km} km
                            </div>
                            <div className="mt-3 grid gap-2">
                              <TransportChoiceSelect
                                value={edit.vehicle_choice}
                                currentHasCompanyVehicle={Boolean(row.vehicle_id)}
                                onChange={(vehicle_choice) =>
                                  updateEdit(row.id, {
                                    hire_vehicle_cost:
                                      vehicle_choice === "company" ? 0 : edit.hire_vehicle_cost,
                                    vehicle_choice,
                                  })
                                }
                              />
                              {(edit.vehicle_choice === "hire" ||
                                edit.vehicle_choice === "online") && (
                                <Input
                                  type="number"
                                  min={0}
                                  value={edit.hire_vehicle_cost}
                                  placeholder={
                                    edit.vehicle_choice === "online"
                                      ? "Online fare"
                                      : "Car hire price"
                                  }
                                  onChange={(event) =>
                                    updateEdit(row.id, {
                                      hire_vehicle_cost:
                                        event.target.value === "" ? "" : Number(event.target.value),
                                    })
                                  }
                                />
                              )}
                            </div>
                          </td>
                          <td className="p-3">
                            <div className="grid gap-2">
                              <Select
                                value={edit.planning_status}
                                onValueChange={(value) =>
                                  updateEdit(row.id, { planning_status: value as PlanningStatus })
                                }
                              >
                                <SelectTrigger className="h-9">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {PLANNING_STATUSES.map((status) => (
                                    <SelectItem key={status} value={status}>
                                      {planningStatusLabel(status)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <Input
                                placeholder="Group key"
                                value={edit.planning_group_key}
                                onChange={(event) =>
                                  updateEdit(row.id, { planning_group_key: event.target.value })
                                }
                              />
                              <Textarea
                                placeholder="Planning notes"
                                className="min-h-16"
                                value={edit.planning_notes}
                                onChange={(event) =>
                                  updateEdit(row.id, { planning_notes: event.target.value })
                                }
                              />
                            </div>
                          </td>
                          <td className="p-3 text-right">
                            <Button
                              type="button"
                              size="sm"
                              disabled={savingId === row.id}
                              onClick={() => void savePlanning(row)}
                            >
                              <Save className="h-4 w-4" />
                              {savingId === row.id ? "Saving" : "Save"}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Card className="min-w-0 overflow-hidden shadow-sm shadow-slate-950/5">
      <CardContent className="flex min-w-0 items-center gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="break-words text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          <div className="text-2xl font-bold">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function OptimizationGroupCard({
  applying,
  group,
  onUse,
}: {
  applying: boolean;
  group: OptimizationGroup;
  onUse: (group: OptimizationGroup) => void | Promise<void>;
}) {
  const members = groupMembers(group);
  const reasons = optimizationReasons(group);

  return (
    <div className="rounded-md border bg-card p-4 shadow-sm shadow-slate-950/5 transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="break-words text-base font-semibold">{groupTitle(group)}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            Week of {formatDate(group.weekStart)} • {group.rows.length} applications
          </div>
          {group.counties.length > 0 && (
            <div className="mt-1 text-xs text-muted-foreground">
              County: {group.counties.join(", ")}
            </div>
          )}
        </div>
        <div className="shrink-0 sm:text-right">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={applying}
            className="w-full sm:w-auto"
            onClick={() => void onUse(group)}
          >
            {applying ? "Applying..." : "Apply & review"}
          </Button>
          <div className="mt-1 text-[11px] leading-snug text-muted-foreground sm:max-w-36">
            Saves the suggestion, then opens the review table.
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <Badge variant="outline">County/week</Badge>
        <Badge variant="secondary">{formatKES(group.totalCost)}</Badge>
        <Badge variant="outline" title={group.id}>
          <span className="max-w-[220px] truncate">Group {group.id}</span>
        </Badge>
        {group.memberOverlaps.length > 0 && (
          <Badge variant="outline" className="border-warning/40 text-warning">
            Member overlap
          </Badge>
        )}
      </div>

      <div className="mt-3 rounded-md border border-primary/20 bg-primary/5 p-3 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wide text-primary">
          Automated suggestion
        </div>
        <p className="mt-1 text-sm font-medium">{automatedSuggestion(group)}</p>
        <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
          {reasons.map((reason) => (
            <div key={reason}>- {reason}</div>
          ))}
        </div>
      </div>

      <div className="mt-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Compare applications
        </div>
        <div className="mt-2 space-y-2">
          {group.rows.map((row) => (
            <div key={row.id} className="rounded-md border bg-background p-3 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium">{row.requester_name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {projectSummary(row)} • {requestLocationSummary(row)}
                  </div>
                </div>
                <div className="text-right text-xs">
                  <div className="font-semibold">{Math.round(totalKm(row))} km</div>
                  <div className="text-muted-foreground">{formatKES(row.total_cost)}</div>
                </div>
              </div>
              <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Visit: </span>
                  <span className="font-medium">{formatDate(primaryVisitDate(row))}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Members: </span>
                  <span className="font-medium">{requestMembersSummary(row)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 rounded-md border bg-background p-3 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Combined members
        </div>
        {members.length === 0 ? (
          <div className="mt-2 text-xs text-muted-foreground">No members listed.</div>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {members.map((member) => (
              <Badge
                key={member.key}
                variant="outline"
                className={
                  member.applicationCount > 1 ? "border-warning/40 text-warning" : undefined
                }
              >
                {member.name}
                {member.department ? ` · ${member.department}` : ""}
                {member.applicationCount > 1 ? ` · ${member.applicationCount} applications` : ""}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ApplicationPlanningCard({
  edit,
  groups,
  onSave,
  onUpdate,
  overlaps,
  row,
  saving,
}: {
  edit: PlanningEdit;
  groups: OptimizationGroup[];
  onSave: () => void;
  onUpdate: (patch: Partial<PlanningEdit>) => void;
  overlaps: string[];
  row: ApplicationRow;
  saving: boolean;
}) {
  return (
    <div className="rounded-md border bg-card p-4 shadow-sm shadow-slate-950/5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="break-words text-base font-semibold">{row.requester_name}</div>
            <StatusBadge status={row.status} />
          </div>
          <div className="mt-1 text-sm text-muted-foreground">{projectSummary(row)}</div>
          <Button asChild variant="link" size="sm" className="mt-2 h-auto p-0">
            <Link to="/requests/$id" params={{ id: row.id }}>
              Open request
            </Link>
          </Button>
        </div>
        <div className="shrink-0 sm:text-right">
          <div className="text-base font-semibold">{formatKES(row.total_cost)}</div>
          <div className="text-xs text-muted-foreground">{row.total_km} km</div>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <CompactDetail
          label="Calendar"
          value={formatDate(primaryVisitDate(row))}
          detail={`${formatDate(row.start_date)} to ${formatDate(row.end_date)}`}
        />
        <CompactDetail
          label="County"
          value={primaryCounty(row)}
          detail={requestLocationSummary(row)}
        />
        <CompactDetail label="Vehicle" value={row.vehicle_name} />
        <CompactDetail label="Members" value={requestMembersSummary(row)} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">Transport</div>
          <TransportChoiceSelect
            value={edit.vehicle_choice}
            currentHasCompanyVehicle={Boolean(row.vehicle_id)}
            onChange={(vehicle_choice) =>
              onUpdate({
                hire_vehicle_cost: vehicle_choice === "company" ? 0 : edit.hire_vehicle_cost,
                vehicle_choice,
              })
            }
          />
        </div>
        {(edit.vehicle_choice === "hire" || edit.vehicle_choice === "online") && (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">
              {edit.vehicle_choice === "online"
                ? "Online ride price (KES)"
                : "Car hire price (KES)"}
            </div>
            <Input
              type="number"
              min={0}
              value={edit.hire_vehicle_cost}
              onChange={(event) =>
                onUpdate({
                  hire_vehicle_cost: event.target.value === "" ? "" : Number(event.target.value),
                })
              }
            />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {locationTags(row).map((tag) => (
          <Badge key={tag} variant="outline" className="text-[11px]">
            {tag}
          </Badge>
        ))}
        {groups.length > 0 && (
          <Badge variant="outline" className="border-accent/40 text-accent">
            Same county/week
          </Badge>
        )}
        {overlaps.length > 0 && (
          <Badge variant="outline" className="border-warning/40 text-warning">
            Member overlap
          </Badge>
        )}
      </div>

      {overlaps.length > 0 && (
        <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
          <span className="font-semibold">Overlaps: </span>
          {overlaps.join(", ")}
        </div>
      )}

      <div className="mt-4 grid gap-3 lg:grid-cols-[220px_1fr]">
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Planned date</div>
            <Input
              type="date"
              value={edit.planned_visit_date}
              onChange={(event) => onUpdate({ planned_visit_date: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Status</div>
            <PlanningStatusSelect
              value={edit.planning_status}
              onChange={(planning_status) => onUpdate({ planning_status })}
            />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Group key</div>
            <Input
              value={edit.planning_group_key}
              onChange={(event) => onUpdate({ planning_group_key: event.target.value })}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-muted-foreground">Planning notes</div>
          <Textarea
            className="min-h-36"
            value={edit.planning_notes}
            onChange={(event) => onUpdate({ planning_notes: event.target.value })}
          />
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <Button type="button" disabled={saving} onClick={onSave} className="w-full sm:w-auto">
          <Save className="h-4 w-4" />
          {saving ? "Saving" : "Save planning"}
        </Button>
      </div>
    </div>
  );
}

function CompactDetail({
  detail,
  label,
  value,
}: {
  detail?: string;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-md border bg-background p-3 shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 truncate font-medium">{value}</div>
      {detail && <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{detail}</div>}
    </div>
  );
}

function TransportChoiceSelect({
  currentHasCompanyVehicle,
  onChange,
  value,
}: {
  currentHasCompanyVehicle: boolean;
  onChange: (value: TransportChoice) => void;
  value: TransportChoice;
}) {
  return (
    <Select value={value} onValueChange={(nextValue) => onChange(nextValue as TransportChoice)}>
      <SelectTrigger className="h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="company" disabled={!currentHasCompanyVehicle}>
          Current company vehicle
        </SelectItem>
        <SelectItem value="hire">{CAR_HIRE_NAME}</SelectItem>
        <SelectItem value="online">{ONLINE_RIDE_NAME}</SelectItem>
      </SelectContent>
    </Select>
  );
}

function PlanningStatusSelect({
  onChange,
  value,
}: {
  onChange: (value: PlanningStatus) => void;
  value: PlanningStatus;
}) {
  return (
    <Select value={value} onValueChange={(nextValue) => onChange(nextValue as PlanningStatus)}>
      <SelectTrigger className="h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PLANNING_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {planningStatusLabel(status)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function editFromRow(row: ApplicationRow | undefined): PlanningEdit {
  return {
    hire_vehicle_cost: Number(row?.hire_vehicle_cost ?? 0),
    planned_visit_date: row?.planned_visit_date ?? "",
    planning_group_key: row?.planning_group_key ?? "",
    planning_notes: row?.planning_notes ?? "",
    planning_status: asPlanningStatus(row?.planning_status),
    vehicle_choice: asTransportChoice(row?.vehicle_choice),
  };
}

function asTransportChoice(value: string | null | undefined): TransportChoice {
  if (value === "hire" || value === "online") return value;
  return "company";
}

function transportUpdateFromEdit(
  row: ApplicationRow,
  edit: PlanningEdit,
): { update: TablesUpdate<"site_visit_requests"> } | { error: string } {
  if (!transportHasChanged(row, edit)) {
    return { update: {} };
  }

  const bookingCost = numericFieldValue(edit.hire_vehicle_cost);
  const currentFuelCost = Number(row.fuel_cost ?? 0);
  const currentFuelLitres = Number(row.fuel_litres ?? 0);
  const currentHireCost = Number(row.hire_vehicle_cost ?? 0);
  const currentTotalCost = Number(row.total_cost ?? 0);
  const nonTransportCost = Math.max(0, currentTotalCost - currentFuelCost - currentHireCost);

  if (edit.vehicle_choice === "online") {
    if (bookingCost <= 0) {
      return { error: "Online ride booking price is required" };
    }

    return {
      update: {
        fuel_cost: 0,
        fuel_litres: 0,
        hire_vehicle_cost: bookingCost,
        total_cost: nonTransportCost + bookingCost,
        vehicle_choice: "online",
        vehicle_id: null,
        vehicle_name: ONLINE_RIDE_NAME,
      },
    };
  }

  if (edit.vehicle_choice === "hire") {
    if (bookingCost <= 0) {
      return { error: "Car hire price is required" };
    }

    const fuelCost = row.vehicle_choice === "online" ? 0 : currentFuelCost;
    const fuelLitres = row.vehicle_choice === "online" ? 0 : currentFuelLitres;

    return {
      update: {
        fuel_cost: fuelCost,
        fuel_litres: fuelLitres,
        hire_vehicle_cost: bookingCost,
        total_cost: nonTransportCost + fuelCost + bookingCost,
        vehicle_choice: "hire",
        vehicle_id: null,
        vehicle_name: CAR_HIRE_NAME,
      },
    };
  }

  if (!row.vehicle_id) {
    return { error: "Open the request to select an available company vehicle." };
  }

  const fuelCost = row.vehicle_choice === "online" ? 0 : currentFuelCost;
  const fuelLitres = row.vehicle_choice === "online" ? 0 : currentFuelLitres;

  return {
    update: {
      fuel_cost: fuelCost,
      fuel_litres: fuelLitres,
      hire_vehicle_cost: 0,
      total_cost: nonTransportCost + fuelCost,
      vehicle_choice: "company",
      vehicle_id: row.vehicle_id,
      vehicle_name: row.vehicle_name,
    },
  };
}

function transportHasChanged(row: ApplicationRow, edit: PlanningEdit) {
  const currentChoice = asTransportChoice(row.vehicle_choice);
  if (currentChoice !== edit.vehicle_choice) return true;

  if (edit.vehicle_choice === "hire" || edit.vehicle_choice === "online") {
    return numericFieldValue(edit.hire_vehicle_cost) !== Number(row.hire_vehicle_cost ?? 0);
  }

  return false;
}

function numericFieldValue(value: number | "") {
  if (value === "") return 0;
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
}

function asPlanningStatus(value: string | null | undefined): PlanningStatus {
  return PLANNING_STATUSES.includes(value as PlanningStatus)
    ? (value as PlanningStatus)
    : "unplanned";
}

function planningStatusLabel(status: PlanningStatus) {
  switch (status) {
    case "combine":
      return "Combine";
    case "scheduled":
      return "Scheduled";
    case "deferred":
      return "Deferred";
    case "conflict":
      return "Conflict";
    case "completed":
      return "Completed";
    case "unplanned":
    default:
      return "Unplanned";
  }
}

function sortApplications(rows: ApplicationRow[]) {
  return [...rows].sort((a, b) => {
    const weekCompare = weekStartKey(primaryVisitDate(b)).localeCompare(
      weekStartKey(primaryVisitDate(a)),
    );
    if (weekCompare) return weekCompare;
    const countyCompare = primaryCounty(a).localeCompare(primaryCounty(b));
    if (countyCompare) return countyCompare;
    const dateCompare = primaryVisitDate(a).localeCompare(primaryVisitDate(b));
    if (dateCompare) return dateCompare;
    return Number(b.total_cost ?? 0) - Number(a.total_cost ?? 0);
  });
}

function buildOptimizationGroups(rows: ApplicationRow[]): OptimizationGroup[] {
  const groups = buildCountyWeekGroups(rows);
  const seen = new Set<string>();

  return groups
    .filter((group) => {
      const signature = group.rows
        .map((row) => row.id)
        .sort()
        .join("|");
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    })
    .sort((a, b) => {
      const weekCompare = b.weekStart.localeCompare(a.weekStart);
      if (weekCompare) return weekCompare;
      const countyCompare = a.county.localeCompare(b.county);
      if (countyCompare) return countyCompare;
      const costCompare = b.totalCost - a.totalCost;
      if (costCompare) return costCompare;
      return a.id.localeCompare(b.id);
    });
}

function buildCountyWeekGroups(rows: ApplicationRow[]): OptimizationGroup[] {
  const grouped = new Map<string, ApplicationRow[]>();
  for (const row of rows) {
    const county = primaryCounty(row);
    const weekStart = weekStartKey(primaryVisitDate(row));
    const key = `county-week-${slug(county)}-${weekStart}`;
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }

  return Array.from(grouped.entries())
    .map(([id, groupRows]) => {
      const county = primaryCounty(groupRows[0]);
      return makeOptimizationGroup({
        county,
        id,
        rows: groupRows,
        weekStart: weekStartKey(primaryVisitDate(groupRows[0])),
      });
    })
    .filter((group) => group.rows.length > 1);
}

function makeOptimizationGroup({
  county,
  id,
  rows,
  weekStart,
}: {
  county: string;
  id: string;
  rows: ApplicationRow[];
  weekStart: string;
}): OptimizationGroup {
  const sortedRows = sortApplications(rows);
  return {
    county,
    counties: uniqueValues(sortedRows.map((row) => primaryCounty(row))),
    id,
    memberOverlaps: memberOverlaps(sortedRows),
    rows: sortedRows,
    totalCost: sortedRows.reduce((sum, row) => sum + Number(row.total_cost ?? 0), 0),
    weekStart,
  };
}

function primaryVisitDate(row: ApplicationRow) {
  return (
    row.planned_visit_date ||
    row.site_visit_projects.find((project) => project.visit_date)?.visit_date ||
    row.travel_date ||
    row.start_date
  );
}

function primaryCounty(row: ApplicationRow) {
  return firstValue(row.site_visit_projects.map((project) => project.county)) ?? "County not set";
}

function totalKm(row: ApplicationRow) {
  return Number(row.total_km ?? 0);
}

function groupTitle(group: OptimizationGroup) {
  return group.county;
}

function automatedSuggestion(group: OptimizationGroup) {
  const memberCount = groupMembers(group).length;
  const requestWord = group.rows.length === 1 ? "application" : "applications";
  const memberWord = memberCount === 1 ? "member" : "members";

  return `Combine these ${group.rows.length} ${requestWord} into one planned visit for ${memberCount} ${memberWord} because they are in the same county during the same week.`;
}

function planningNoteForGroup(group: OptimizationGroup) {
  return [`Automated suggestion: ${automatedSuggestion(group)}`, ...optimizationReasons(group)]
    .join("\n")
    .trim();
}

function optimizationReasons(group: OptimizationGroup) {
  const reasons = [
    `Same vicinity: all applications share ${group.county}.`,
    `Same planning week: ${formatDate(group.weekStart)}.`,
    `Combined estimated budget currently totals ${formatKES(group.totalCost)}.`,
  ];
  const regions = groupRegions(group);
  const stages = groupStages(group);

  if (regions.length > 0) {
    reasons.push(`Regions involved: ${regions.join(", ")}.`);
  }
  if (stages.length > 0) {
    reasons.push(`Project stages involved: ${stages.join(", ")}.`);
  }
  if (group.memberOverlaps.length > 0) {
    reasons.push(`Member overlap detected: ${group.memberOverlaps.join(", ")}.`);
  }

  return reasons;
}

function groupMembers(group: OptimizationGroup): GroupMember[] {
  const members = new Map<string, GroupMember>();
  const memberApplications = new Map<string, Set<string>>();

  for (const row of group.rows) {
    for (const member of row.site_visit_team_members) {
      const key = memberKey(member);
      if (!members.has(key)) {
        members.set(key, {
          applicationCount: 0,
          department: member.department,
          key,
          name: member.member_name,
        });
      }
      const applications = memberApplications.get(key) ?? new Set<string>();
      applications.add(row.id);
      memberApplications.set(key, applications);
    }
  }

  return Array.from(members.values())
    .map((member) => ({
      ...member,
      applicationCount: memberApplications.get(member.key)?.size ?? 0,
    }))
    .sort((a, b) => {
      const countCompare = b.applicationCount - a.applicationCount;
      if (countCompare) return countCompare;
      return a.name.localeCompare(b.name);
    });
}

function groupRegions(group: OptimizationGroup) {
  return uniqueValues(
    group.rows.flatMap((row) => row.site_visit_projects.map((project) => project.region)),
  );
}

function groupStages(group: OptimizationGroup) {
  return uniqueValues(
    group.rows.flatMap((row) => row.site_visit_projects.map((project) => project.stage)),
  );
}

function requestLocationSummary(row: ApplicationRow) {
  const parts = [
    ...uniqueValues(row.site_visit_projects.map((project) => project.region)),
    ...uniqueValues(row.site_visit_projects.map((project) => project.county)),
    ...uniqueValues(row.site_visit_projects.map((project) => project.stage)),
  ];
  return parts.length > 0 ? parts.join(" / ") : "No location";
}

function requestMembersSummary(row: ApplicationRow) {
  if (row.site_visit_team_members.length === 0) return "No members";
  const names = row.site_visit_team_members.map((member) => member.member_name);
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 3).join(", ")} + ${names.length - 3} more`;
}

function projectSummary(row: ApplicationRow) {
  const names = row.site_visit_projects.map((project) => project.project_name).filter(Boolean);
  if (names.length === 0) return "No projects";
  if (names.length === 1) return names[0];
  return `${names[0]} + ${names.length - 1} more`;
}

function locationTags(row: ApplicationRow) {
  return [
    ...uniqueValues(row.site_visit_projects.map((project) => project.region)),
    ...uniqueValues(row.site_visit_projects.map((project) => project.stage)),
  ].slice(0, 6);
}

function uniqueCount(rows: ApplicationRow[], selector: (row: ApplicationRow) => string) {
  return new Set(rows.map(selector).filter(Boolean)).size;
}

function firstValue(values: Array<string | null | undefined>) {
  return values.find((value) => Boolean(value?.trim()))?.trim();
}

function uniqueValues(values: Array<string | null | undefined>) {
  return Array.from(new Set(values.map((value) => value?.trim()).filter(Boolean))) as string[];
}

function weekStartKey(value: string) {
  const date = parseDate(value);
  const day = (date.getDay() + 6) % 7;
  date.setTime(date.getTime() - day * MS_PER_DAY);
  return date.toISOString().slice(0, 10);
}

function parseDate(value: string) {
  return new Date(value.includes("T") ? value : `${value}T00:00:00`);
}

function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function memberKey(member: TeamMember) {
  return (
    (member.member_user_id ? `user:${member.member_user_id}` : null) ||
    (member.external_person_id ? `external:${member.external_person_id}` : null) ||
    member.member_name.trim().toLowerCase()
  );
}

function memberOverlaps(rows: ApplicationRow[]) {
  const counts = new Map<string, { count: number; name: string }>();
  for (const row of rows) {
    const rowMembers = new Map<string, string>();
    for (const member of row.site_visit_team_members) {
      rowMembers.set(memberKey(member), member.member_name);
    }
    for (const [key, name] of rowMembers) {
      const current = counts.get(key);
      counts.set(key, { count: (current?.count ?? 0) + 1, name: current?.name ?? name });
    }
  }
  return Array.from(counts.values())
    .filter((item) => item.count > 1)
    .map((item) => item.name);
}

function rowOverlaps(row: ApplicationRow, rows: ApplicationRow[]) {
  const keys = new Set(row.site_visit_team_members.map(memberKey));
  if (keys.size === 0) return [];
  const week = weekStartKey(primaryVisitDate(row));

  return rows
    .filter((other) => {
      if (other.id === row.id) return false;
      if (weekStartKey(primaryVisitDate(other)) !== week) return false;
      return other.site_visit_team_members.some((member) => keys.has(memberKey(member)));
    })
    .map((other) => other.requester_name);
}
