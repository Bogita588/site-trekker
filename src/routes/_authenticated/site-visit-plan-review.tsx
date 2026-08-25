import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ClipboardCheck,
  GitMerge,
  Save,
  UsersRound,
  WalletCards,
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
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/site-visit-plan-review")({
  head: () => ({ meta: [{ title: "Combined Site Visit Review" }] }),
  component: SiteVisitPlanReview,
});

type PlanningStatus = "unplanned" | "combine" | "scheduled" | "deferred" | "conflict" | "completed";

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

type GroupMember = {
  applicationCount: number;
  department: string | null;
  key: string;
  name: string;
};

type AppliedPlanningGroup = {
  counties: string[];
  id: string;
  memberOverlaps: string[];
  members: GroupMember[];
  plannedVisitDate: string;
  planningNotes: string;
  planningStatus: PlanningStatus;
  regions: string[];
  rows: ApplicationRow[];
  stages: string[];
  totalCost: number;
  totalKm: number;
  weekStart: string;
};

type GroupEdit = {
  planned_visit_date: string;
  planning_notes: string;
  planning_status: PlanningStatus;
};

const PLANNING_STATUSES: PlanningStatus[] = [
  "combine",
  "scheduled",
  "deferred",
  "conflict",
  "completed",
  "unplanned",
];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function SiteVisitPlanReview() {
  const { isAdmin, loading, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [edits, setEdits] = useState<Record<string, GroupEdit>>({});
  const [savingGroupId, setSavingGroupId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [isAdmin, loading, navigate]);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["site-visit-plan-review"],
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
        .not("planning_group_key", "is", null)
        .order("planned_visit_date", { ascending: false, nullsFirst: false })
        .order("start_date", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ApplicationRow[];
    },
    enabled: isAdmin,
  });

  const groups = useMemo(() => buildAppliedGroups(rows), [rows]);

  useEffect(() => {
    if (!groups.length) return;
    setEdits((current) => {
      const next = { ...current };
      for (const group of groups) {
        if (next[group.id]) continue;
        next[group.id] = editFromGroup(group);
      }
      return next;
    });
  }, [groups]);

  const updateEdit = (groupId: string, patch: Partial<GroupEdit>) => {
    setEdits((current) => ({
      ...current,
      [groupId]: {
        ...(current[groupId] ?? editFromGroup(groups.find((group) => group.id === groupId))),
        ...patch,
      },
    }));
  };

  const saveGroup = async (group: AppliedPlanningGroup) => {
    const edit = edits[group.id] ?? editFromGroup(group);
    setSavingGroupId(group.id);
    const { error } = await supabase
      .from("site_visit_requests")
      .update({
        optimized_at: new Date().toISOString(),
        optimized_by: user?.id ?? null,
        planned_visit_date: edit.planned_visit_date || null,
        planning_group_key: group.id,
        planning_notes: edit.planning_notes.trim() || null,
        planning_status: edit.planning_status,
      })
      .in(
        "id",
        group.rows.map((row) => row.id),
      );
    setSavingGroupId(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Combined visit group saved");
    qc.invalidateQueries({ queryKey: ["site-visit-plan-review"] });
    qc.invalidateQueries({ queryKey: ["site-visit-applications"] });
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    for (const row of group.rows) {
      qc.invalidateQueries({ queryKey: ["request", row.id] });
    }
  };

  if (loading || isLoading) {
    return <div className="text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-md border bg-card shadow-sm shadow-slate-950/5">
        <div className="border-l-4 border-primary p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Applied planning
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                Combined Site Visit Review
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Applied planning suggestions are reviewed here before requesters are informed.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link to="/site-visit-applications">
                <GitMerge className="mr-2 h-4 w-4" />
                Back to Planning
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <Metric icon={GitMerge} label="Combined Groups" value={String(groups.length)} />
        <Metric icon={CalendarDays} label="Applications" value={String(rows.length)} />
        <Metric icon={UsersRound} label="Members" value={String(uniqueMembers(groups).length)} />
        <Metric
          icon={WalletCards}
          label="Estimated Budget"
          value={formatKES(groups.reduce((sum, group) => sum + group.totalCost, 0))}
        />
      </div>

      <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card">
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardCheck className="h-4 w-4" />
            Applied Combination Table
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {groups.length === 0 ? (
            <div className="space-y-3 p-8 text-center text-sm text-muted-foreground">
              <p>No combined visit suggestions have been applied yet.</p>
              <Button asChild variant="outline">
                <Link to="/site-visit-applications">Open Planning</Link>
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1280px] text-sm">
                <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="w-[230px] p-3">Combined Visit</th>
                    <th className="w-[330px] p-3">Applications Included</th>
                    <th className="w-[220px] p-3">Members</th>
                    <th className="w-[160px] p-3">Budget</th>
                    <th className="w-[320px] p-3">Admin Review</th>
                    <th className="w-[130px] p-3">Notice</th>
                    <th className="w-[96px] p-3 text-right">Save</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((group) => {
                    const edit = edits[group.id] ?? editFromGroup(group);
                    return (
                      <tr
                        key={group.id}
                        className="border-b align-top transition hover:bg-primary/5"
                      >
                        <td className="p-3">
                          <div className="font-semibold">{group.counties.join(", ")}</div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            Week of {formatDate(group.weekStart)}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge variant="outline">Group {group.id}</Badge>
                            {group.memberOverlaps.length > 0 && (
                              <Badge variant="outline" className="border-warning/40 text-warning">
                                Member overlap
                              </Badge>
                            )}
                          </div>
                          <div className="mt-3 space-y-1.5">
                            <div className="text-xs font-medium text-muted-foreground">
                              Planned date
                            </div>
                            <Input
                              type="date"
                              value={edit.planned_visit_date}
                              onChange={(event) =>
                                updateEdit(group.id, {
                                  planned_visit_date: event.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="mt-3 text-xs text-muted-foreground">
                            {locationSummary(group)}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="space-y-2">
                            {group.rows.map((row) => (
                              <div
                                key={row.id}
                                className="rounded-md border bg-background p-3 shadow-sm"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-medium">{row.requester_name}</div>
                                    <div className="mt-0.5 text-xs text-muted-foreground">
                                      {projectSummary(row)} • {requestLocationSummary(row)}
                                    </div>
                                  </div>
                                  <StatusBadge status={row.status} />
                                </div>
                                <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                                  <div>{formatDate(primaryVisitDate(row))}</div>
                                  <div>{formatKES(row.total_cost)}</div>
                                </div>
                                <Button
                                  asChild
                                  variant="link"
                                  size="sm"
                                  className="mt-2 h-auto p-0"
                                >
                                  <Link to="/requests/$id" params={{ id: row.id }}>
                                    Open request
                                  </Link>
                                </Button>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="p-3">
                          {group.members.length === 0 ? (
                            <span className="text-xs text-muted-foreground">No members listed</span>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {group.members.map((member) => (
                                <Badge
                                  key={member.key}
                                  variant="outline"
                                  className={
                                    member.applicationCount > 1
                                      ? "border-warning/40 text-warning"
                                      : undefined
                                  }
                                >
                                  {member.name}
                                  {member.department ? ` · ${member.department}` : ""}
                                  {member.applicationCount > 1
                                    ? ` · ${member.applicationCount} applications`
                                    : ""}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="font-semibold">{formatKES(group.totalCost)}</div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            {Math.round(group.totalKm)} km across {group.rows.length} applications
                          </div>
                          <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                            {group.rows.map((row) => (
                              <div key={row.id} className="flex justify-between gap-3">
                                <span className="min-w-0 truncate">{row.requester_name}</span>
                                <span className="shrink-0">{formatKES(row.total_cost)}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="grid gap-2">
                            <Select
                              value={edit.planning_status}
                              onValueChange={(value) =>
                                updateEdit(group.id, {
                                  planning_status: value as PlanningStatus,
                                })
                              }
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {PLANNING_STATUSES.map((status) => (
                                  <SelectItem key={status} value={status}>
                                    {status}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Textarea
                              className="min-h-32"
                              value={edit.planning_notes}
                              onChange={(event) =>
                                updateEdit(group.id, {
                                  planning_notes: event.target.value,
                                })
                              }
                            />
                          </div>
                        </td>
                        <td className="p-3">
                          <Badge variant="outline" className="border-warning/40 text-warning">
                            Not sent
                          </Badge>
                          <div className="mt-2 text-xs text-muted-foreground">
                            Review only. Requester communication is not sent from this table.
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingGroupId === group.id}
                            onClick={() => void saveGroup(group)}
                          >
                            <Save className="h-4 w-4" />
                            {savingGroupId === group.id ? "Saving" : "Save"}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </div>
          <div className="text-2xl font-bold">{value}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function buildAppliedGroups(rows: ApplicationRow[]): AppliedPlanningGroup[] {
  const grouped = new Map<string, ApplicationRow[]>();
  for (const row of rows) {
    const key = row.planning_group_key?.trim();
    if (!key) continue;
    grouped.set(key, [...(grouped.get(key) ?? []), row]);
  }

  return Array.from(grouped.entries())
    .map(([id, groupRows]) => {
      const sortedRows = sortGroupRows(groupRows);
      const members = groupMembers(sortedRows);
      return {
        counties: uniqueValues(
          sortedRows.flatMap((row) => row.site_visit_projects.map((p) => p.county)),
        ),
        id,
        memberOverlaps: memberOverlaps(sortedRows),
        members,
        plannedVisitDate:
          firstValue(sortedRows.map((row) => row.planned_visit_date)) ??
          weekStartKey(primaryVisitDate(sortedRows[0])),
        planningNotes: firstValue(sortedRows.map((row) => row.planning_notes)) ?? "",
        planningStatus: asPlanningStatus(firstValue(sortedRows.map((row) => row.planning_status))),
        regions: uniqueValues(
          sortedRows.flatMap((row) => row.site_visit_projects.map((p) => p.region)),
        ),
        rows: sortedRows,
        stages: uniqueValues(
          sortedRows.flatMap((row) => row.site_visit_projects.map((p) => p.stage)),
        ),
        totalCost: sortedRows.reduce((sum, row) => sum + Number(row.total_cost ?? 0), 0),
        totalKm: sortedRows.reduce((sum, row) => sum + Number(row.total_km ?? 0), 0),
        weekStart: weekStartKey(primaryVisitDate(sortedRows[0])),
      };
    })
    .sort((a, b) => {
      const dateCompare = b.plannedVisitDate.localeCompare(a.plannedVisitDate);
      if (dateCompare) return dateCompare;
      const weekCompare = b.weekStart.localeCompare(a.weekStart);
      if (weekCompare) return weekCompare;
      const countyCompare = a.counties.join(", ").localeCompare(b.counties.join(", "));
      if (countyCompare) return countyCompare;
      return b.totalCost - a.totalCost;
    });
}

function editFromGroup(group: AppliedPlanningGroup | undefined): GroupEdit {
  return {
    planned_visit_date: group?.plannedVisitDate ?? "",
    planning_notes: group?.planningNotes ?? "",
    planning_status: group?.planningStatus ?? "combine",
  };
}

function asPlanningStatus(value: string | null | undefined): PlanningStatus {
  return PLANNING_STATUSES.includes(value as PlanningStatus)
    ? (value as PlanningStatus)
    : "combine";
}

function sortGroupRows(rows: ApplicationRow[]) {
  return [...rows].sort((a, b) => {
    const dateCompare = primaryVisitDate(a).localeCompare(primaryVisitDate(b));
    if (dateCompare) return dateCompare;
    return Number(b.total_cost ?? 0) - Number(a.total_cost ?? 0);
  });
}

function primaryVisitDate(row: ApplicationRow) {
  return (
    row.planned_visit_date ||
    row.site_visit_projects.find((project) => project.visit_date)?.visit_date ||
    row.travel_date ||
    row.start_date
  );
}

function projectSummary(row: ApplicationRow) {
  const names = row.site_visit_projects.map((project) => project.project_name).filter(Boolean);
  if (names.length === 0) return "No projects";
  if (names.length === 1) return names[0];
  return `${names[0]} + ${names.length - 1} more`;
}

function requestLocationSummary(row: ApplicationRow) {
  const parts = [
    ...uniqueValues(row.site_visit_projects.map((project) => project.region)),
    ...uniqueValues(row.site_visit_projects.map((project) => project.county)),
    ...uniqueValues(row.site_visit_projects.map((project) => project.stage)),
  ];
  return parts.length > 0 ? parts.join(" / ") : "No location";
}

function locationSummary(group: AppliedPlanningGroup) {
  const parts = [
    group.regions.length ? `Regions: ${group.regions.join(", ")}` : "",
    group.stages.length ? `Stages: ${group.stages.join(", ")}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "No extra location detail";
}

function groupMembers(rows: ApplicationRow[]): GroupMember[] {
  const members = new Map<string, GroupMember>();
  const memberApplications = new Map<string, Set<string>>();

  for (const row of rows) {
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

function uniqueMembers(groups: AppliedPlanningGroup[]) {
  const members = new Map<string, GroupMember>();
  for (const group of groups) {
    for (const member of group.members) {
      members.set(member.key, member);
    }
  }
  return Array.from(members.values());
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
