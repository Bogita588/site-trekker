import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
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
import { toast } from "sonner";
import { Plus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { formatKES, daysBetween } from "@/lib/format";

export interface ProjectInput {
  project_name: string;
  description: string;
  county: string;
  visit_date: string;
}

export interface MemberInput {
  member_name: string;
  department: string;
}

export interface RequestFormInitialData {
  requesterName: string;
  vehicleName: string;
  startDate: string;
  endDate: string;
  projects: ProjectInput[];
  totalKm: number;
  members: MemberInput[];
  fuelRate: number;
  fuelConsumption: number;
  accommodationRate: number;
  breakfastRate: number;
  lunchRate: number;
  overnightDays: number;
}

interface RequestFormProps {
  mode: "create" | "edit";
  requestId?: string;
  initialData?: RequestFormInitialData;
  onSaved?: (id: string) => void;
}

const STEPS = ["Basics", "Projects", "Team", "Costs", "Review"];

const EMPTY_PROJECT: ProjectInput = {
  project_name: "",
  description: "",
  county: "",
  visit_date: "",
};

const EMPTY_MEMBER: MemberInput = { member_name: "", department: "" };

export function RequestForm({ mode, requestId, initialData, onSaved }: RequestFormProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [step, setStep] = useState(0);
  const [requesterName, setRequesterName] = useState(initialData?.requesterName ?? "");
  const [vehicleName, setVehicleName] = useState(initialData?.vehicleName ?? "");
  const [startDate, setStartDate] = useState(initialData?.startDate ?? "");
  const [endDate, setEndDate] = useState(initialData?.endDate ?? "");
  const [projects, setProjects] = useState<ProjectInput[]>(
    initialData?.projects.length ? initialData.projects : [{ ...EMPTY_PROJECT }],
  );
  const [totalKm, setTotalKm] = useState<number | "">(initialData?.totalKm ?? "");
  const [members, setMembers] = useState<MemberInput[]>(
    initialData?.members.length ? initialData.members : [{ ...EMPTY_MEMBER }],
  );

  const [fuelRate, setFuelRate] = useState(initialData?.fuelRate ?? 233);
  const [accommodationRate, setAccommodationRate] = useState(
    initialData?.accommodationRate ?? 5000,
  );
  const [breakfastRate, setBreakfastRate] = useState(initialData?.breakfastRate ?? 500);
  const [lunchRate, setLunchRate] = useState(initialData?.lunchRate ?? 1000);
  const [overnightDays, setOvernightDays] = useState<number | "">(
    initialData ? initialData.overnightDays : "",
  );
  const [fuelConsumption, setFuelConsumption] = useState(initialData?.fuelConsumption ?? 10);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (mode === "create" && profile?.full_name && !requesterName) {
      setRequesterName(profile.full_name);
    }
  }, [mode, profile, requesterName]);

  useEffect(() => {
    if (!initialData && settings) {
      setFuelRate(Number(settings.fuel_rate));
      setAccommodationRate(Number(settings.accommodation_rate));
      setBreakfastRate(Number(settings.breakfast_rate));
      setLunchRate(Number(settings.lunch_rate));
      setFuelConsumption(Number(settings.fuel_consumption_km_per_litre) || 10);
    }
  }, [initialData, settings]);

  const totalKmValue = Number(totalKm);
  const totalKmNumber = Number.isFinite(totalKmValue) ? totalKmValue : 0;
  const fuelLitres = useMemo(
    () => (fuelConsumption > 0 ? totalKmNumber / fuelConsumption : 0),
    [totalKmNumber, fuelConsumption],
  );
  const fuelCost = useMemo(() => fuelLitres * fuelRate, [fuelLitres, fuelRate]);
  const visitDays = useMemo(
    () => Math.max(1, daysBetween(startDate, endDate)),
    [startDate, endDate],
  );
  const autoOvernightDays = useMemo(() => Math.max(0, visitDays - 1), [visitDays]);
  const effectiveOvernightDays = overnightDays === "" ? autoOvernightDays : Number(overnightDays);
  const teamSize = members.filter((m) => m.member_name.trim()).length || 0;
  const accomCost = effectiveOvernightDays * teamSize * accommodationRate;
  const breakfastCost = effectiveOvernightDays * teamSize * breakfastRate;
  const lunchCost = visitDays * teamSize * lunchRate;
  const grandTotal = fuelCost + accomCost + breakfastCost + lunchCost;

  const validateStep = (s: number): string | null => {
    if (s === 0) {
      if (!requesterName.trim()) return "Requester name is required";
      if (!vehicleName.trim()) return "Vehicle name is required";
      if (!startDate || !endDate) return "Start and end dates are required";
      if (new Date(startDate) > new Date(endDate)) return "Start date cannot be after end date";
    }
    if (s === 1) {
      const valid = projects.filter((p) => p.project_name.trim());
      if (valid.length === 0) return "Add at least one project";
      if (totalKmNumber <= 0) return "Enter the total kilometres for all site visits";
    }
    if (s === 2) {
      if (members.filter((m) => m.member_name.trim()).length === 0) {
        return "Add at least one team member";
      }
    }
    if (s === 3) {
      if (fuelRate < 0 || accommodationRate < 0 || breakfastRate < 0 || lunchRate < 0) {
        return "Rates cannot be negative";
      }
    }
    return null;
  };

  const next = () => {
    const err = validateStep(step);
    if (err) {
      toast.error(err);
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const prev = () => setStep((s) => Math.max(s - 1, 0));

  const save = async () => {
    setSubmitting(true);
    const validProjects = projects.filter((p) => p.project_name.trim());
    const validMembers = members.filter((m) => m.member_name.trim());
    const requestPayload = {
      requester_id: user!.id,
      requester_name: requesterName.trim(),
      vehicle_name: vehicleName.trim(),
      travel_date: startDate,
      start_date: startDate,
      end_date: endDate,
      total_km: totalKmNumber,
      fuel_litres: fuelLitres,
      fuel_rate: fuelRate,
      fuel_cost: fuelCost,
      accommodation_days: effectiveOvernightDays,
      accommodation_rate: accommodationRate,
      accommodation_cost: accomCost,
      breakfast_rate: breakfastRate,
      breakfast_cost: breakfastCost,
      lunch_rate: lunchRate,
      lunch_cost: lunchCost,
      total_cost: grandTotal,
      status: "draft",
      approval_comment: null,
      approved_by: null,
      approved_at: null,
      rejected_at: null,
      published_at: null,
    };

    const requestResult =
      mode === "edit" && requestId
        ? await supabase
            .from("site_visit_requests")
            .update(requestPayload)
            .eq("id", requestId)
            .select()
            .single()
        : await supabase.from("site_visit_requests").insert(requestPayload).select().single();

    if (requestResult.error || !requestResult.data) {
      setSubmitting(false);
      toast.error(requestResult.error?.message || "Failed to save request");
      return;
    }

    const savedRequestId = requestResult.data.id;

    if (mode === "edit") {
      const [{ error: deleteProjectsError }, { error: deleteTeamError }] = await Promise.all([
        supabase.from("site_visit_projects").delete().eq("request_id", savedRequestId),
        supabase.from("site_visit_team_members").delete().eq("request_id", savedRequestId),
      ]);
      if (deleteProjectsError || deleteTeamError) {
        setSubmitting(false);
        toast.error("Saved request but could not replace old project details.");
        return;
      }
    }

    const [{ error: projectsError }, { error: membersError }] = await Promise.all([
      supabase.from("site_visit_projects").insert(
        validProjects.map((p) => ({
          request_id: savedRequestId,
          project_name: p.project_name.trim(),
          description: p.description.trim() || null,
          county: p.county.trim() || null,
          visit_date: p.visit_date || null,
        })),
      ),
      supabase.from("site_visit_team_members").insert(
        validMembers.map((m) => ({
          request_id: savedRequestId,
          member_name: m.member_name.trim(),
          department: m.department.trim() || null,
        })),
      ),
    ]);

    setSubmitting(false);
    if (projectsError || membersError) {
      toast.error("Saved request but some details failed.");
      return;
    }

    toast.success(mode === "edit" ? "Request updated as draft" : "Draft request saved");
    if (onSaved) onSaved(savedRequestId);
    else navigate({ to: "/requests/$id", params: { id: savedRequestId } });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {mode === "edit" ? "Edit Site Visit Request" : "New Site Visit Request"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Step {step + 1} of {STEPS.length} - {STEPS[step]}
        </p>
      </div>
      <Progress value={((step + 1) / STEPS.length) * 100} />

      <Card>
        <CardContent className="p-5 space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Requester name</Label>
                  <Input value={requesterName} onChange={(e) => setRequesterName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Vehicle</Label>
                  <Input
                    value={vehicleName}
                    onChange={(e) => setVehicleName(e.target.value)}
                    placeholder="e.g. KCA 123A - Toyota Hilux"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Start date</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>End date</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              {projects.map((p, i) => (
                <Card key={i} className="bg-muted/30">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-sm">Project {i + 1}</div>
                      {projects.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setProjects(projects.filter((_, idx) => idx !== i))}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Project name</Label>
                        <Input
                          value={p.project_name}
                          onChange={(e) => updateProject(i, { project_name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>County</Label>
                        <Input
                          value={p.county}
                          onChange={(e) => updateProject(i, { county: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 md:col-span-2">
                        <Label>Visit date</Label>
                        <Input
                          type="date"
                          value={p.visit_date}
                          onChange={(e) => updateProject(i, { visit_date: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5 md:col-span-2">
                        <Label>Description</Label>
                        <Textarea
                          rows={2}
                          value={p.description}
                          onChange={(e) => updateProject(i, { description: e.target.value })}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="rounded-lg border bg-background p-4">
                <div className="space-y-2">
                  <Label>Total kilometres for all site visits</Label>
                  <Input
                    type="number"
                    min={0}
                    value={totalKm}
                    onChange={(e) =>
                      setTotalKm(e.target.value === "" ? "" : Number(e.target.value))
                    }
                    placeholder="Enter total KM once"
                  />
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProjects([...projects, { ...EMPTY_PROJECT }])}
              >
                <Plus className="h-4 w-4 mr-2" /> Add project
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {members.map((m, i) => (
                <Card key={i} className="bg-muted/30">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-sm">Member {i + 1}</div>
                      {members.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setMembers(members.filter((_, idx) => idx !== i))}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Name</Label>
                        <Input
                          value={m.member_name}
                          onChange={(e) => updateMember(i, { member_name: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Department (optional)</Label>
                        <Input
                          value={m.department}
                          onChange={(e) => updateMember(i, { department: e.target.value })}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() => setMembers([...members, { ...EMPTY_MEMBER }])}
              >
                <Plus className="h-4 w-4 mr-2" /> Add member
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <RateField
                  label="Fuel rate (KES per litre)"
                  value={fuelRate}
                  onChange={setFuelRate}
                />
                <RateField
                  label="Fuel consumption (KM per litre)"
                  value={fuelConsumption}
                  onChange={setFuelConsumption}
                />
                <RateField
                  label="Accommodation rate (per person/day)"
                  value={accommodationRate}
                  onChange={setAccommodationRate}
                />
                <div className="space-y-1.5">
                  <Label>Visit days</Label>
                  <Input type="number" min={1} value={visitDays} readOnly />
                </div>
                <div className="space-y-1.5">
                  <Label>Overnight days (auto: {autoOvernightDays})</Label>
                  <Input
                    type="number"
                    min={0}
                    value={overnightDays}
                    placeholder={String(autoOvernightDays)}
                    onChange={(e) =>
                      setOvernightDays(e.target.value === "" ? "" : Number(e.target.value))
                    }
                  />
                </div>
                <RateField
                  label="Breakfast rate (per person/day)"
                  value={breakfastRate}
                  onChange={setBreakfastRate}
                />
                <RateField
                  label="Lunch rate (per person/day)"
                  value={lunchRate}
                  onChange={setLunchRate}
                />
              </div>
              <Separator />
              <CostSummary
                {...{
                  fuelLitres,
                  fuelCost,
                  accomCost,
                  breakfastCost,
                  lunchCost,
                  grandTotal,
                  visitDays,
                  overnightDays: effectiveOvernightDays,
                  teamSize,
                  totalKm: totalKmNumber,
                }}
              />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <ReviewSection title="Basics">
                <Row label="Requester" value={requesterName} />
                <Row label="Vehicle" value={vehicleName} />
                <Row
                  label="Dates"
                  value={`${startDate} to ${endDate} (${visitDays} day${visitDays === 1 ? "" : "s"})`}
                />
                <Row label="Total KM" value={`${totalKmNumber.toLocaleString()} KM`} />
              </ReviewSection>
              <ReviewSection title={`Projects (${projects.filter((p) => p.project_name).length})`}>
                {projects
                  .filter((p) => p.project_name)
                  .map((p, i) => (
                    <div key={i} className="text-sm">
                      {p.project_name} - {p.county || "No county"}
                    </div>
                  ))}
              </ReviewSection>
              <ReviewSection title={`Team (${members.filter((m) => m.member_name).length})`}>
                {members
                  .filter((m) => m.member_name)
                  .map((m, i) => (
                    <div key={i} className="text-sm">
                      {m.member_name}
                      {m.department ? ` - ${m.department}` : ""}
                    </div>
                  ))}
              </ReviewSection>
              <CostSummary
                {...{
                  fuelLitres,
                  fuelCost,
                  accomCost,
                  breakfastCost,
                  lunchCost,
                  grandTotal,
                  visitDays,
                  overnightDays: effectiveOvernightDays,
                  teamSize,
                  totalKm: totalKmNumber,
                }}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-16 lg:bottom-0 -mx-4 lg:mx-0 bg-background/95 backdrop-blur border-t lg:border lg:rounded-xl p-3 flex gap-2 justify-between">
        <Button variant="outline" onClick={prev} disabled={step === 0}>
          <ChevronLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={next}>
            Next <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        ) : (
          <Button onClick={() => setConfirmOpen(true)} disabled={submitting}>
            {mode === "edit" ? "Save changes" : "Save draft"}
          </Button>
        )}
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mode === "edit" ? "Save these changes?" : "Save this request as a draft?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              The total cost is <strong>{formatKES(grandTotal)}</strong>. Publish the request after
              saving to place it on the admin approval portal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={save} disabled={submitting}>
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );

  function updateProject(i: number, patch: Partial<ProjectInput>) {
    setProjects(projects.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  }

  function updateMember(i: number, patch: Partial<MemberInput>) {
    setMembers(members.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));
  }
}

function RateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-3 bg-muted/30">
      <div className="font-semibold text-sm mb-2">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function CostSummary({
  fuelLitres,
  fuelCost,
  accomCost,
  breakfastCost,
  lunchCost,
  grandTotal,
  visitDays,
  overnightDays,
  teamSize,
  totalKm,
}: {
  fuelLitres: number;
  fuelCost: number;
  accomCost: number;
  breakfastCost: number;
  lunchCost: number;
  grandTotal: number;
  visitDays: number;
  overnightDays: number;
  teamSize: number;
  totalKm: number;
}) {
  return (
    <div className="rounded-lg border bg-background p-4 space-y-2">
      <div className="font-semibold mb-2">Cost breakdown</div>
      <Row
        label={`Fuel (${fuelLitres.toFixed(1)} L - ${totalKm} KM)`}
        value={formatKES(fuelCost)}
      />
      <Row
        label={`Accommodation (${overnightDays} overnight x ${teamSize})`}
        value={formatKES(accomCost)}
      />
      <Row
        label={`Breakfast (${overnightDays} morning x ${teamSize})`}
        value={formatKES(breakfastCost)}
      />
      <Row label={`Lunch (${visitDays}d x ${teamSize})`} value={formatKES(lunchCost)} />
      <Separator className="my-2" />
      <div className="flex justify-between font-bold text-base">
        <span>Grand total</span>
        <span className="text-primary">{formatKES(grandTotal)}</span>
      </div>
    </div>
  );
}
