import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  isMissingMemberAvailabilitySchemaError,
  isMissingVehicleSchemaError,
} from "@/lib/supabase-errors";
import {
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Eye,
  MapPinned,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { formatKES, formatDate, daysBetween } from "@/lib/format";
import {
  applicationWindowDetail as getApplicationWindowDetail,
  dateOnly,
  isApplicationWindowOpen,
} from "@/lib/application-window";

export interface ProjectInput {
  project_name: string;
  description: string;
  region: string;
  county: string;
  stage: string;
  visit_date: string;
  estimated_time_hours: number | "";
}

export interface MemberInput {
  memberUserId?: string | null;
  externalPersonId?: string | null;
  isRequester?: boolean;
  member_name: string;
  department: string;
}

export interface RequestFormInitialData {
  requesterName: string;
  requesterUserId?: string | null;
  vehicleId?: string | null;
  vehicleName: string;
  vehicleChoice?: VehicleChoice;
  hireVehicleCost?: number;
  startDate: string;
  endDate: string;
  projects: ProjectInput[];
  totalKm: number;
  members: MemberInput[];
  fuelType?: FuelType;
  fuelRate: number;
  petrolRate?: number;
  dieselRate?: number;
  fuelConsumption: number;
  accommodationRate: number;
  breakfastRate: number;
  lunchRate: number;
  breakfastServings?: number;
  lunchServings?: number;
  overnightDays: number;
}

interface RequestFormProps {
  mode: "create" | "edit";
  requestId?: string;
  initialData?: RequestFormInitialData;
  onSaved?: (id: string) => void;
  preserveStatusOnEdit?: boolean;
}

const STEPS = ["Basics", "Projects", "Team", "Costs", "Review"];
const STEP_ICONS = [ClipboardList, MapPinned, UsersRound, WalletCards, Eye];
const HIRE_VEHICLE_SELECT_VALUE = "__hire_vehicle__";
const ONLINE_RIDE_SELECT_VALUE = "__online_ride_booking__";
const CAR_HIRE_NAME = "Car hire";
const ONLINE_RIDE_NAME = "Online ride booking";
const REQUESTER_DEPARTMENT = "Requester";
const CAR_HIRE_NAMES = new Set(["car hire", "hire vehicle"]);
const ONLINE_RIDE_NAMES = new Set([
  "online ride booking",
  "online car booking",
  "uber/bolt",
  "uber",
  "bolt",
]);

type VehicleChoice = "company" | "hire" | "online";
type FuelType = "diesel" | "petrol";
type VehicleAvailabilityStatus = "available" | "on_hold" | "taken";
type VehicleAvailabilityRow =
  Database["public"]["Functions"]["vehicle_availability"]["Returns"][number];
type MemberAvailabilityStatus = "available" | "on_hold" | "taken";
type MemberAvailabilityRow =
  Database["public"]["Functions"]["member_availability"]["Returns"][number];
type SiteVisitRequestInsert = TablesInsert<"site_visit_requests">;
type SiteVisitRequestUpdate = TablesUpdate<"site_visit_requests">;
type SiteVisitRequestCommonPayload = SiteVisitRequestUpdate &
  Pick<
    SiteVisitRequestInsert,
    "requester_name" | "vehicle_name" | "travel_date" | "start_date" | "end_date"
  >;
type VehicleAvailabilityResult = {
  rows: VehicleAvailabilityRow[];
  schemaReady: boolean;
};
type MemberAvailabilityResult = {
  rows: MemberAvailabilityRow[];
  schemaReady: boolean;
};

const EMPTY_PROJECT: ProjectInput = {
  project_name: "",
  description: "",
  region: "",
  county: "",
  stage: "",
  visit_date: "",
  estimated_time_hours: "",
};

const EMPTY_MEMBER: MemberInput = {
  memberUserId: null,
  externalPersonId: null,
  isRequester: false,
  member_name: "",
  department: "",
};

interface PersistedRequestFormData {
  step: number;
  requesterName: string;
  vehicleId: string | null;
  vehicleName: string;
  vehicleChoice: VehicleChoice;
  hireVehicleCost: number | "";
  startDate: string;
  endDate: string;
  projects: ProjectInput[];
  totalKm: number | "";
  members: MemberInput[];
  fuelType: FuelType;
  petrolRate: number;
  dieselRate: number;
  fuelConsumption: number;
  accommodationRate: number;
  breakfastRate: number;
  lunchRate: number;
  breakfastServings: number | "";
  lunchServings: number | "";
  overnightDays: number | "";
}

const REQUEST_FORM_DRAFT_VERSION = 6;

function isBrowser() {
  return typeof window !== "undefined";
}

function isCarHireName(name: string) {
  return CAR_HIRE_NAMES.has(name.trim().toLowerCase());
}

function isOnlineRideName(name: string) {
  return ONLINE_RIDE_NAMES.has(name.trim().toLowerCase());
}

function vehicleAvailabilityStatus(vehicle: VehicleAvailabilityRow): VehicleAvailabilityStatus {
  if (!vehicle.is_taken) return "available";
  return vehicle.taken_status === "pending" ? "on_hold" : "taken";
}

function vehicleAvailabilityStatusLabel(status: VehicleAvailabilityStatus) {
  if (status === "taken") return "Taken";
  if (status === "on_hold") return "On hold";
  return "Available";
}

function vehicleAvailabilityBadgeClass(status: VehicleAvailabilityStatus) {
  if (status === "taken") return "bg-destructive/10 text-destructive";
  if (status === "on_hold") return "bg-warning/15 text-warning";
  return "bg-accent/15 text-accent";
}

function vehicleOverlapStatusLabel(status: string | null) {
  if (status === "approved") return "Approved request";
  if (status === "pending") return "Pending request";
  return null;
}

function vehicleOverlapPeriod(vehicle: VehicleAvailabilityRow) {
  if (!vehicle.taken_start_date || !vehicle.taken_end_date) {
    return "Reserved for overlapping dates";
  }

  return `${formatDate(vehicle.taken_start_date)} to ${formatDate(vehicle.taken_end_date)}`;
}

function vehicleAvailabilityDetail(vehicle: VehicleAvailabilityRow) {
  const details = [vehicleOverlapPeriod(vehicle)];
  const status = vehicleOverlapStatusLabel(vehicle.taken_status);

  if (status) details.push(status);

  return details.join(" · ");
}

function memberAvailabilityStatus(member: MemberAvailabilityRow): MemberAvailabilityStatus {
  if (!member.is_taken) return "available";
  return member.taken_status === "pending" ? "on_hold" : "taken";
}

function memberAvailabilityStatusLabel(status: MemberAvailabilityStatus) {
  if (status === "taken") return "Taken";
  if (status === "on_hold") return "On hold";
  return "Available";
}

function memberAvailabilityBadgeClass(status: MemberAvailabilityStatus) {
  if (status === "taken") return "bg-destructive/10 text-destructive";
  if (status === "on_hold") return "bg-warning/15 text-warning";
  return "bg-accent/15 text-accent";
}

function memberOverlapPeriod(member: MemberAvailabilityRow) {
  if (!member.taken_start_date || !member.taken_end_date) {
    return "Assigned for overlapping dates";
  }

  return `${formatDate(member.taken_start_date)} to ${formatDate(member.taken_end_date)}`;
}

function memberAvailabilityDetail(member: MemberAvailabilityRow) {
  const details = [memberOverlapPeriod(member)];
  const status = vehicleOverlapStatusLabel(member.taken_status);

  if (status) details.push(status);

  return details.join(" · ");
}

function memberAvailabilityKey(member: MemberAvailabilityRow) {
  if (member.member_key) return member.member_key;
  if (member.member_user_id) return `user:${member.member_user_id}`;
  if (member.external_person_id) return `external:${member.external_person_id}`;
  return member.member_name.trim().toLowerCase();
}

function memberInputKey(member: MemberInput) {
  if (member.memberUserId) return `user:${member.memberUserId}`;
  if (member.externalPersonId) return `external:${member.externalPersonId}`;
  return null;
}

function requesterMemberInput(requesterName: string, requesterUserId: string | null): MemberInput {
  return {
    memberUserId: requesterUserId,
    externalPersonId: null,
    isRequester: true,
    member_name: requesterName.trim(),
    department: REQUESTER_DEPARTMENT,
  };
}

function isEmptyMember(member: MemberInput) {
  return !memberInputKey(member) && !member.member_name.trim() && !member.department.trim();
}

function isRequesterMember(
  member: MemberInput,
  requesterName: string,
  requesterUserId: string | null,
) {
  if (member.isRequester) return true;
  if (requesterUserId && member.memberUserId === requesterUserId) return true;
  return (
    !memberInputKey(member) &&
    Boolean(requesterName.trim()) &&
    member.member_name.trim().toLowerCase() === requesterName.trim().toLowerCase()
  );
}

function syncRequesterMember(
  currentMembers: MemberInput[],
  requesterName: string,
  requesterUserId: string | null,
) {
  const trimmedRequesterName = requesterName.trim();
  if (!trimmedRequesterName) return currentMembers;

  const requesterMember = requesterMemberInput(trimmedRequesterName, requesterUserId);
  let requesterInserted = false;
  let changed = false;
  const nextMembers: MemberInput[] = [];

  for (const member of currentMembers) {
    const requesterCandidate = isRequesterMember(member, trimmedRequesterName, requesterUserId);
    const singleEmptyRow = currentMembers.length === 1 && isEmptyMember(member);

    if (requesterCandidate || singleEmptyRow) {
      if (!requesterInserted) {
        nextMembers.push(requesterMember);
        requesterInserted = true;
      }
      changed = true;
      continue;
    }

    nextMembers.push(member);
  }

  if (!requesterInserted) {
    nextMembers.unshift(requesterMember);
    changed = true;
  }

  if (!changed && nextMembers.length === currentMembers.length) {
    return currentMembers;
  }

  return nextMembers;
}

function memberRoleLabel(role: string | null | undefined) {
  if (role === "driver") return "Driver";
  if (role === "member") return "Manual member";
  return "Registered user";
}

function defaultMemberDepartment(member: MemberAvailabilityRow) {
  return member.member_department?.trim() || (member.member_role === "driver" ? "Driver" : "");
}

export function RequestForm({
  mode,
  requestId,
  initialData,
  onSaved,
  preserveStatusOnEdit = false,
}: RequestFormProps) {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const requesterUserId = initialData?.requesterUserId ?? user?.id ?? null;
  const inferredInitialVehicleChoice: VehicleChoice =
    initialData?.vehicleChoice ??
    (initialData?.vehicleName && isOnlineRideName(initialData.vehicleName)
      ? "online"
      : initialData?.vehicleName && isCarHireName(initialData.vehicleName)
        ? "hire"
        : "company");

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const today = dateOnly(new Date());
  const applicationsOpen = isApplicationWindowOpen(settings, today);
  const applicationWindowDetail = getApplicationWindowDetail(settings, applicationsOpen);

  const [step, setStep] = useState(0);
  const [requesterName, setRequesterName] = useState(initialData?.requesterName ?? "");
  const [vehicleId, setVehicleId] = useState<string | null>(initialData?.vehicleId ?? null);
  const [vehicleName, setVehicleName] = useState(initialData?.vehicleName ?? "");
  const [vehicleChoice, setVehicleChoice] = useState<VehicleChoice>(inferredInitialVehicleChoice);
  const [hireVehicleCost, setHireVehicleCost] = useState<number | "">(
    initialData?.hireVehicleCost ?? "",
  );
  const [startDate, setStartDate] = useState(initialData?.startDate ?? "");
  const [endDate, setEndDate] = useState(initialData?.endDate ?? "");
  const [projects, setProjects] = useState<ProjectInput[]>(
    initialData?.projects.length ? initialData.projects : [{ ...EMPTY_PROJECT }],
  );
  const [totalKm, setTotalKm] = useState<number | "">(initialData?.totalKm ?? "");
  const [members, setMembers] = useState<MemberInput[]>(
    initialData?.members.length ? initialData.members : [{ ...EMPTY_MEMBER }],
  );

  const [fuelType, setFuelType] = useState<FuelType>(initialData?.fuelType ?? "diesel");
  const [petrolRate, setPetrolRate] = useState(
    initialData?.petrolRate ?? initialData?.fuelRate ?? 233,
  );
  const [dieselRate, setDieselRate] = useState(
    initialData?.dieselRate ?? initialData?.fuelRate ?? 233,
  );
  const [accommodationRate, setAccommodationRate] = useState(
    initialData?.accommodationRate ?? 5000,
  );
  const [breakfastRate, setBreakfastRate] = useState(initialData?.breakfastRate ?? 500);
  const [lunchRate, setLunchRate] = useState(initialData?.lunchRate ?? 1000);
  const [breakfastServings, setBreakfastServings] = useState<number | "">(
    initialData?.breakfastServings ?? "",
  );
  const [lunchServings, setLunchServings] = useState<number | "">(initialData?.lunchServings ?? "");
  const [overnightDays, setOvernightDays] = useState<number | "">(
    initialData ? initialData.overnightDays : "",
  );
  const [fuelConsumption, setFuelConsumption] = useState(initialData?.fuelConsumption ?? 10);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [persistenceReady, setPersistenceReady] = useState(false);
  const [restoredDraft, setRestoredDraft] = useState(false);

  const persistenceKey = useMemo(() => {
    const scope = mode === "edit" && requestId ? `edit:${requestId}` : "create";
    return `site-trekker:request-form:${REQUEST_FORM_DRAFT_VERSION}:${user?.id ?? "anonymous"}:${scope}`;
  }, [mode, requestId, user?.id]);

  useEffect(() => {
    setPersistenceReady(false);
    setRestoredDraft(false);

    if (!isBrowser()) {
      return;
    }

    const stored = window.localStorage.getItem(persistenceKey);
    if (!stored) {
      setPersistenceReady(true);
      return;
    }

    try {
      const draft = JSON.parse(stored) as Partial<PersistedRequestFormData>;
      setStep(Math.min(Math.max(Number(draft.step) || 0, 0), STEPS.length - 1));
      setRequesterName(draft.requesterName ?? initialData?.requesterName ?? "");
      setVehicleId(draft.vehicleId ?? initialData?.vehicleId ?? null);
      setVehicleName(draft.vehicleName ?? initialData?.vehicleName ?? "");
      setVehicleChoice(
        draft.vehicleChoice ?? initialData?.vehicleChoice ?? inferredInitialVehicleChoice,
      );
      setHireVehicleCost(draft.hireVehicleCost ?? initialData?.hireVehicleCost ?? "");
      setStartDate(draft.startDate ?? initialData?.startDate ?? "");
      setEndDate(draft.endDate ?? initialData?.endDate ?? "");
      setProjects(
        Array.isArray(draft.projects) && draft.projects.length
          ? draft.projects
          : [{ ...EMPTY_PROJECT }],
      );
      setTotalKm(draft.totalKm ?? initialData?.totalKm ?? "");
      setMembers(
        Array.isArray(draft.members) && draft.members.length
          ? draft.members
          : [{ ...EMPTY_MEMBER }],
      );
      setFuelType(draft.fuelType ?? initialData?.fuelType ?? "diesel");
      setPetrolRate(draft.petrolRate ?? initialData?.petrolRate ?? initialData?.fuelRate ?? 233);
      setDieselRate(draft.dieselRate ?? initialData?.dieselRate ?? initialData?.fuelRate ?? 233);
      setAccommodationRate(draft.accommodationRate ?? initialData?.accommodationRate ?? 5000);
      setBreakfastRate(draft.breakfastRate ?? initialData?.breakfastRate ?? 500);
      setLunchRate(draft.lunchRate ?? initialData?.lunchRate ?? 1000);
      setBreakfastServings(draft.breakfastServings ?? initialData?.breakfastServings ?? "");
      setLunchServings(draft.lunchServings ?? initialData?.lunchServings ?? "");
      setOvernightDays(draft.overnightDays ?? initialData?.overnightDays ?? "");
      setFuelConsumption(draft.fuelConsumption ?? initialData?.fuelConsumption ?? 10);
      setRestoredDraft(true);
    } catch {
      window.localStorage.removeItem(persistenceKey);
    } finally {
      setPersistenceReady(true);
    }
  }, [inferredInitialVehicleChoice, initialData, persistenceKey]);

  useEffect(() => {
    if (mode === "create" && profile?.full_name && !requesterName) {
      setRequesterName(profile.full_name);
    }
  }, [mode, profile, requesterName]);

  useEffect(() => {
    setMembers((currentMembers) =>
      syncRequesterMember(currentMembers, requesterName, requesterUserId),
    );
  }, [requesterName, requesterUserId]);

  useEffect(() => {
    if (!settings || restoredDraft) return;

    if (!initialData) {
      setPetrolRate(Number(settings.petrol_rate ?? settings.fuel_rate));
      setDieselRate(Number(settings.diesel_rate ?? settings.fuel_rate));
      setAccommodationRate(Number(settings.accommodation_rate));
      setBreakfastRate(Number(settings.breakfast_rate));
      setLunchRate(Number(settings.lunch_rate));
      setFuelConsumption(Number(settings.fuel_consumption_km_per_litre) || 10);
      return;
    }

    if (initialData.petrolRate === undefined) {
      setPetrolRate(Number(settings.petrol_rate ?? settings.fuel_rate));
    }
    if (initialData.dieselRate === undefined) {
      setDieselRate(Number(settings.diesel_rate ?? settings.fuel_rate));
    }
  }, [initialData, restoredDraft, settings]);

  useEffect(() => {
    if (!isBrowser() || !persistenceReady) {
      return;
    }

    const draft: PersistedRequestFormData = {
      step,
      requesterName,
      vehicleId,
      vehicleName,
      vehicleChoice,
      hireVehicleCost,
      startDate,
      endDate,
      projects,
      totalKm,
      members,
      fuelType,
      petrolRate,
      dieselRate,
      fuelConsumption,
      accommodationRate,
      breakfastRate,
      lunchRate,
      breakfastServings,
      lunchServings,
      overnightDays,
    };

    window.localStorage.setItem(persistenceKey, JSON.stringify(draft));
  }, [
    accommodationRate,
    breakfastRate,
    breakfastServings,
    dieselRate,
    endDate,
    fuelConsumption,
    fuelType,
    hireVehicleCost,
    lunchRate,
    lunchServings,
    members,
    overnightDays,
    persistenceKey,
    petrolRate,
    persistenceReady,
    projects,
    requesterName,
    startDate,
    step,
    totalKm,
    vehicleChoice,
    vehicleId,
    vehicleName,
  ]);

  const dateRangeIsValid = useMemo(() => {
    if (!startDate || !endDate) return false;
    return new Date(startDate) <= new Date(endDate);
  }, [endDate, startDate]);

  const { data: vehicleAvailability, isLoading: vehiclesLoading } = useQuery({
    queryKey: ["vehicle-availability", startDate, endDate, mode === "edit" ? requestId : null],
    queryFn: async (): Promise<VehicleAvailabilityResult> => {
      const { data, error } = await supabase.rpc("vehicle_availability", {
        _start_date: startDate,
        _end_date: endDate,
        _exclude_request_id: mode === "edit" ? (requestId ?? null) : null,
      });
      if (isMissingVehicleSchemaError(error)) {
        return { rows: [], schemaReady: false };
      }
      if (error) throw error;
      return { rows: data ?? [], schemaReady: true };
    },
    enabled: dateRangeIsValid,
  });

  const vehicleOptions = useMemo(
    () => vehicleAvailability?.rows ?? [],
    [vehicleAvailability?.rows],
  );
  const vehicleSchemaReady = vehicleAvailability?.schemaReady ?? true;
  const vehiclesReady = dateRangeIsValid && !vehiclesLoading;
  const unavailableVehicleOptions = vehicleOptions.filter((vehicle) => vehicle.is_taken);
  const selectedVehicle = vehicleOptions.find((vehicle) => vehicle.vehicle_id === vehicleId);
  const selectedCompanyVehicleIsUnavailable =
    vehicleChoice === "company" && Boolean(selectedVehicle?.is_taken);
  const allCompanyVehiclesUnavailable =
    vehiclesReady &&
    vehicleOptions.length > 0 &&
    vehicleOptions.every((vehicle) => vehicle.is_taken);
  const noCompanyVehicles = vehiclesReady && vehicleOptions.length === 0;
  const hireVehicleCostNumber = Number(hireVehicleCost);
  const hireVehicleCostValue =
    hireVehicleCost === "" || !Number.isFinite(hireVehicleCostNumber) ? 0 : hireVehicleCostNumber;

  const { data: memberAvailability, isLoading: membersLoading } = useQuery({
    queryKey: ["member-availability", startDate, endDate, mode === "edit" ? requestId : null],
    queryFn: async (): Promise<MemberAvailabilityResult> => {
      const { data, error } = await supabase.rpc("member_availability", {
        _start_date: startDate,
        _end_date: endDate,
        _exclude_request_id: mode === "edit" ? (requestId ?? null) : null,
      });
      if (isMissingMemberAvailabilitySchemaError(error)) {
        return { rows: [], schemaReady: false };
      }
      if (error) throw error;
      return { rows: data ?? [], schemaReady: true };
    },
    enabled: dateRangeIsValid,
  });

  const memberOptions = useMemo(() => memberAvailability?.rows ?? [], [memberAvailability?.rows]);
  const memberSchemaReady = memberAvailability?.schemaReady ?? true;
  const membersReady = dateRangeIsValid && !membersLoading;
  const unavailableMemberOptions = memberOptions.filter((member) => member.is_taken);
  const selectedMemberKeys = members
    .map(memberInputKey)
    .filter((memberKey): memberKey is string => Boolean(memberKey));
  const duplicateSelectedMemberKeys = selectedMemberKeys.filter(
    (memberKey, index) => selectedMemberKeys.indexOf(memberKey) !== index,
  );
  const manualMemberNames = members
    .filter((member) => !memberInputKey(member))
    .map((member) => member.member_name.trim().toLowerCase())
    .filter(Boolean);
  const duplicateManualMemberNames = manualMemberNames.filter(
    (memberName, index) => manualMemberNames.indexOf(memberName) !== index,
  );
  const selectedUnavailableMember = members.find((member) => {
    const selectedKey = memberInputKey(member);
    if (!selectedKey) return false;
    return memberOptions.find((option) => memberAvailabilityKey(option) === selectedKey)?.is_taken;
  });

  useEffect(() => {
    if (!vehiclesReady) return;

    if (!vehicleSchemaReady && vehicleChoice === "company") {
      setVehicleChoice("online");
      setVehicleId(null);
      setVehicleName(ONLINE_RIDE_NAME);
      setHireVehicleCost("");
      return;
    }

    if (vehicleChoice !== "company") {
      return;
    }

    if (!vehicleId && vehicleName.trim()) {
      const matchedVehicle = vehicleOptions.find(
        (vehicle) => vehicle.vehicle_name.toLowerCase() === vehicleName.trim().toLowerCase(),
      );
      if (matchedVehicle) {
        setVehicleId(matchedVehicle.vehicle_id);
        setVehicleName(matchedVehicle.vehicle_name);
      }
      return;
    }

    if (selectedVehicle && vehicleName !== selectedVehicle.vehicle_name) {
      setVehicleName(selectedVehicle.vehicle_name);
    }
  }, [
    selectedVehicle,
    vehicleSchemaReady,
    vehicleChoice,
    vehicleId,
    vehicleName,
    vehicleOptions,
    vehiclesReady,
  ]);

  useEffect(() => {
    if (!membersReady || !memberSchemaReady || memberOptions.length === 0) return;

    setMembers((currentMembers) => {
      let changed = false;
      const nextMembers = currentMembers.map((member) => {
        const matchedMember = member.memberUserId
          ? memberOptions.find((option) => option.member_user_id === member.memberUserId)
          : member.externalPersonId
            ? memberOptions.find((option) => option.external_person_id === member.externalPersonId)
            : memberOptions.find(
                (option) =>
                  option.member_name.toLowerCase() === member.member_name.trim().toLowerCase() ||
                  (option.member_email ?? "").toLowerCase() ===
                    member.member_name.trim().toLowerCase(),
              );

        if (!matchedMember) return member;

        if (
          member.memberUserId === matchedMember.member_user_id &&
          member.externalPersonId === matchedMember.external_person_id &&
          member.member_name === matchedMember.member_name
        ) {
          return member;
        }

        changed = true;
        return {
          ...member,
          memberUserId: matchedMember.member_user_id,
          externalPersonId: matchedMember.external_person_id,
          member_name: matchedMember.member_name,
          department: member.department || defaultMemberDepartment(matchedMember),
        };
      });

      return changed ? nextMembers : currentMembers;
    });
  }, [memberOptions, memberSchemaReady, membersReady]);

  const totalKmValue = Number(totalKm);
  const totalKmNumber = Number.isFinite(totalKmValue) ? totalKmValue : 0;
  const onlineRideBooking = vehicleChoice === "online";
  const selectedFuelRate = fuelType === "petrol" ? petrolRate : dieselRate;
  const fuelLitres = useMemo(
    () => (fuelConsumption > 0 ? totalKmNumber / fuelConsumption : 0),
    [totalKmNumber, fuelConsumption],
  );
  const fuelCost = useMemo(() => fuelLitres * selectedFuelRate, [fuelLitres, selectedFuelRate]);
  const requestFuelLitres = onlineRideBooking ? 0 : fuelLitres;
  const requestFuelCost = onlineRideBooking ? 0 : fuelCost;
  const requestHireVehicleCost =
    vehicleChoice === "hire" || onlineRideBooking ? hireVehicleCostValue : 0;
  const visitDays = useMemo(
    () => Math.max(1, daysBetween(startDate, endDate)),
    [startDate, endDate],
  );
  const autoOvernightDays = useMemo(() => Math.max(0, visitDays - 1), [visitDays]);
  const effectiveOvernightDays = overnightDays === "" ? autoOvernightDays : Number(overnightDays);
  const teamSize = members.filter((m) => m.member_name.trim()).length || 0;
  const breakfastServingsNumber = Number(breakfastServings);
  const lunchServingsNumber = Number(lunchServings);
  const breakfastServingsValue =
    breakfastServings === "" || !Number.isFinite(breakfastServingsNumber)
      ? 0
      : breakfastServingsNumber;
  const lunchServingsValue =
    lunchServings === "" || !Number.isFinite(lunchServingsNumber) ? 0 : lunchServingsNumber;
  const accomCost = effectiveOvernightDays * teamSize * accommodationRate;
  const breakfastCost = breakfastServingsValue * breakfastRate;
  const lunchCost = lunchServingsValue * lunchRate;
  const grandTotal =
    requestFuelCost + accomCost + breakfastCost + lunchCost + requestHireVehicleCost;

  const validateStep = (s: number): string | null => {
    if (s === 0) {
      if (!requesterName.trim()) return "Requester name is required";
      if (!startDate || !endDate) return "Start and end dates are required";
      if (new Date(startDate) > new Date(endDate)) return "Start date cannot be after end date";
      if (!vehiclesReady) return "Vehicle availability is still loading";
      if (vehicleChoice === "hire" || onlineRideBooking) {
        if (hireVehicleCostValue <= 0) {
          return onlineRideBooking
            ? "Online ride booking price is required"
            : "Car hire price is required";
        }
      } else if (vehicleChoice === "company") {
        if (!vehicleId) return "Select an available vehicle";
        if (selectedCompanyVehicleIsUnavailable) {
          return "Selected vehicle is already taken or on hold for this period";
        }
      }
    }
    if (s === 1) {
      const valid = projects.filter((p) => p.project_name.trim());
      if (valid.length === 0) return "Add at least one project";
      if (valid.some((p) => !p.region.trim() || !p.county.trim() || !p.stage.trim())) {
        return "Region, county, and stage are required for each project";
      }
      if (!onlineRideBooking && totalKmNumber <= 0) {
        return "Enter the total kilometres for all site visits";
      }
      if (
        projects.some(
          (p) =>
            p.estimated_time_hours !== "" &&
            (!Number.isFinite(Number(p.estimated_time_hours)) ||
              Number(p.estimated_time_hours) < 0),
        )
      ) {
        return "Estimated time cannot be negative";
      }
    }
    if (s === 2) {
      if (!dateRangeIsValid) return "Select valid start and end dates before adding team members";
      if (!membersReady) return "Member availability is still loading";
      if (members.filter((m) => m.member_name.trim()).length === 0) {
        return "Add at least one team member";
      }
      if (duplicateSelectedMemberKeys.length > 0) {
        return "The same team member cannot be selected twice";
      }
      if (duplicateManualMemberNames.length > 0) {
        return "The same manually entered member cannot be added twice";
      }
      if (selectedUnavailableMember) {
        return `${selectedUnavailableMember.member_name} is already taken or on hold for this period`;
      }
    }
    if (s === 3) {
      if (
        petrolRate < 0 ||
        dieselRate < 0 ||
        accommodationRate < 0 ||
        breakfastRate < 0 ||
        lunchRate < 0 ||
        hireVehicleCostValue < 0 ||
        breakfastServingsValue < 0 ||
        lunchServingsValue < 0
      ) {
        return "Rates and meal counts cannot be negative";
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

  const handleVehicleSelect = (value: string) => {
    if (value === HIRE_VEHICLE_SELECT_VALUE) {
      setVehicleChoice("hire");
      setVehicleId(null);
      setVehicleName(CAR_HIRE_NAME);
      return;
    }

    if (value === ONLINE_RIDE_SELECT_VALUE) {
      setVehicleChoice("online");
      setVehicleId(null);
      setVehicleName(ONLINE_RIDE_NAME);
      setHireVehicleCost("");
      return;
    }

    const vehicle = vehicleOptions.find((option) => option.vehicle_id === value);
    if (!vehicle || vehicle.is_taken) return;
    setVehicleChoice("company");
    setVehicleId(vehicle.vehicle_id);
    setVehicleName(vehicle.vehicle_name);
    setHireVehicleCost("");
  };

  const handleMemberSelect = (index: number, value: string) => {
    const selectedMember = memberOptions.find((option) => memberAvailabilityKey(option) === value);
    if (!selectedMember || selectedMember.is_taken) return;

    setMembers(
      members.map((member, memberIndex) =>
        memberIndex === index
          ? {
              ...member,
              memberUserId: selectedMember.member_user_id,
              externalPersonId: selectedMember.external_person_id,
              member_name: selectedMember.member_name,
              department: member.department || defaultMemberDepartment(selectedMember),
            }
          : member,
      ),
    );
  };

  const vehicleSelectValue =
    vehicleChoice === "hire"
      ? HIRE_VEHICLE_SELECT_VALUE
      : vehicleChoice === "online"
        ? ONLINE_RIDE_SELECT_VALUE
        : (vehicleId ?? "");
  const vehicleSelectPlaceholder = !dateRangeIsValid
    ? "Select dates first"
    : vehiclesLoading
      ? "Checking availability..."
      : "Select vehicle";
  const memberSelectPlaceholder = !dateRangeIsValid
    ? "Select dates first"
    : membersLoading
      ? "Checking availability..."
      : "Select member";

  const save = async () => {
    setSubmitting(true);
    const validProjects = projects.filter((p) => p.project_name.trim());
    const validMembers = members.filter((m) => m.member_name.trim());
    const savedVehicleName =
      vehicleChoice === "hire"
        ? CAR_HIRE_NAME
        : vehicleChoice === "online"
          ? ONLINE_RIDE_NAME
          : vehicleName.trim();
    const commonRequestPayload: SiteVisitRequestCommonPayload = {
      requester_name: requesterName.trim(),
      vehicle_name: savedVehicleName,
      travel_date: startDate,
      start_date: startDate,
      end_date: endDate,
      total_km: totalKmNumber,
      fuel_litres: requestFuelLitres,
      fuel_rate: selectedFuelRate,
      fuel_cost: requestFuelCost,
      fuel_type: fuelType,
      accommodation_days: effectiveOvernightDays,
      accommodation_rate: accommodationRate,
      accommodation_cost: accomCost,
      breakfast_rate: breakfastRate,
      breakfast_servings: breakfastServingsValue,
      breakfast_cost: breakfastCost,
      lunch_rate: lunchRate,
      lunch_servings: lunchServingsValue,
      lunch_cost: lunchCost,
      total_cost: grandTotal,
    };

    if (vehicleSchemaReady) {
      commonRequestPayload.vehicle_id = vehicleChoice === "company" ? vehicleId : null;
      commonRequestPayload.vehicle_choice = vehicleChoice;
      commonRequestPayload.hire_vehicle_cost = requestHireVehicleCost;
    }

    const draftStatePayload = {
      status: "draft",
      approval_comment: null,
      approved_by: null,
      approved_at: null,
      rejected_at: null,
      published_at: null,
    };
    const insertPayload: SiteVisitRequestInsert = {
      ...commonRequestPayload,
      ...draftStatePayload,
      requester_id: user!.id,
    };
    const updatePayload: SiteVisitRequestUpdate = preserveStatusOnEdit
      ? commonRequestPayload
      : {
          ...commonRequestPayload,
          ...draftStatePayload,
        };

    const requestResult =
      mode === "edit" && requestId
        ? await supabase
            .from("site_visit_requests")
            .update(updatePayload)
            .eq("id", requestId)
            .select()
            .single()
        : await supabase.from("site_visit_requests").insert(insertPayload).select().single();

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
          region: p.region.trim() || null,
          county: p.county.trim() || null,
          stage: p.stage.trim() || null,
          visit_date: p.visit_date || null,
          estimated_time_hours: p.estimated_time_hours === "" ? 0 : Number(p.estimated_time_hours),
        })),
      ),
      supabase.from("site_visit_team_members").insert(
        validMembers.map((m) => ({
          request_id: savedRequestId,
          member_user_id: m.memberUserId ?? null,
          external_person_id: m.externalPersonId ?? null,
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

    toast.success(
      mode === "edit"
        ? preserveStatusOnEdit
          ? "Request updated"
          : "Request updated as draft"
        : "Draft request saved",
    );
    if (isBrowser()) {
      window.localStorage.removeItem(persistenceKey);
    }
    if (onSaved) onSaved(savedRequestId);
    else navigate({ to: "/requests/$id", params: { id: savedRequestId } });
  };

  const CurrentStepIcon = STEP_ICONS[step] ?? ClipboardList;

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-md border bg-card shadow-sm shadow-slate-950/5">
        <div className="border-l-4 border-primary p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                {mode === "edit" ? "Request review update" : "Draft request"}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                {mode === "edit" ? "Edit Site Visit Request" : "New Site Visit Request"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Step {step + 1} of {STEPS.length}: {STEPS[step]}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs sm:min-w-64">
              <div className="rounded-md border bg-background px-3 py-2">
                <div className="text-muted-foreground">Visit period</div>
                <div className="mt-1 font-semibold">
                  {startDate && endDate
                    ? `${visitDays} day${visitDays === 1 ? "" : "s"}`
                    : "Not set"}
                </div>
              </div>
              <div className="rounded-md border bg-background px-3 py-2">
                <div className="text-muted-foreground">Estimated total</div>
                <div className="mt-1 font-semibold text-primary">{formatKES(grandTotal)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`relative overflow-hidden rounded-md border bg-card p-4 text-sm shadow-sm shadow-slate-950/5 ${
          applicationsOpen
            ? "border-accent/35 text-foreground"
            : "border-warning/35 text-foreground"
        }`}
      >
        <div
          className={`absolute inset-y-0 left-0 w-1 ${applicationsOpen ? "bg-accent" : "bg-warning"}`}
        />
        <div className="pl-2">
          <div className="font-semibold">
            {applicationsOpen ? "Application window open" : "Application window closed"}
          </div>
          <div className="mt-0.5 text-foreground/70">{applicationWindowDetail}</div>
        </div>
      </div>

      <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
        <CardHeader className="border-b bg-card">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-primary/15 bg-primary/10 text-primary">
              <CurrentStepIcon className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">{STEPS[step]}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Complete each section before moving on.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {STEPS.map((name, index) => {
              const StepIcon = STEP_ICONS[index] ?? ClipboardList;
              const done = index < step;
              const active = index === step;
              return (
                <div
                  key={name}
                  className={`flex min-h-12 min-w-0 items-center justify-center rounded-md border px-2 py-2 text-center text-xs font-semibold shadow-sm transition-colors sm:flex-col sm:gap-1 ${
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow-primary/20"
                      : done
                        ? "border-accent/40 bg-accent/10 text-accent"
                        : "border-border bg-background text-muted-foreground"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
                  ) : (
                    <StepIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                  )}
                  <span className="hidden sm:block">{name}</span>
                </div>
              );
            })}
          </div>
          <Progress value={((step + 1) / STEPS.length) * 100} className="h-2.5 bg-muted" />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="space-y-5">
          {step === 0 && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Requester name</Label>
                  <Input value={requesterName} onChange={(e) => setRequesterName(e.target.value)} />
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
                <div className="space-y-2 sm:col-span-2">
                  <Label>Vehicle</Label>
                  <Select
                    value={vehicleSelectValue}
                    onValueChange={handleVehicleSelect}
                    disabled={!dateRangeIsValid || vehiclesLoading}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={vehicleSelectPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicleOptions.map((vehicle) => {
                        const availabilityStatus = vehicleAvailabilityStatus(vehicle);

                        return (
                          <SelectItem
                            key={vehicle.vehicle_id}
                            value={vehicle.vehicle_id}
                            disabled={vehicle.is_taken}
                          >
                            <span className="flex w-full items-center justify-between gap-3">
                              <span className="min-w-0 flex-1">
                                <span className="block truncate">{vehicle.vehicle_name}</span>
                                {vehicle.is_taken && (
                                  <span className="block truncate text-[11px] text-muted-foreground">
                                    {vehicleAvailabilityDetail(vehicle)}
                                  </span>
                                )}
                              </span>
                              <span
                                className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${vehicleAvailabilityBadgeClass(availabilityStatus)}`}
                              >
                                {vehicleAvailabilityStatusLabel(availabilityStatus)}
                              </span>
                            </span>
                          </SelectItem>
                        );
                      })}
                      {vehicleOptions.length > 0 && <SelectSeparator />}
                      <SelectItem value={HIRE_VEHICLE_SELECT_VALUE}>{CAR_HIRE_NAME}</SelectItem>
                      <SelectItem value={ONLINE_RIDE_SELECT_VALUE}>{ONLINE_RIDE_NAME}</SelectItem>
                    </SelectContent>
                  </Select>
                  {dateRangeIsValid && vehiclesReady && (
                    <p className="text-xs text-muted-foreground">
                      {!vehicleSchemaReady
                        ? "Company vehicle list is not ready. Use car hire or online ride booking."
                        : noCompanyVehicles
                          ? "No company vehicles are available. Use car hire or online ride booking."
                          : allCompanyVehiclesUnavailable
                            ? "All company vehicles are taken or on hold for this period."
                            : "Choose a company vehicle, car hire, or online ride booking."}
                    </p>
                  )}
                  {vehiclesReady && unavailableVehicleOptions.length > 0 && (
                    <div className="space-y-1 rounded-md border border-dashed bg-muted/20 p-3 text-xs">
                      <div className="font-semibold text-foreground">Unavailable vehicle dates</div>
                      {unavailableVehicleOptions.map((vehicle) => (
                        <div
                          key={vehicle.vehicle_id}
                          className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                        >
                          <span className="font-medium">{vehicle.vehicle_name}</span>
                          <span className="text-muted-foreground sm:text-right">
                            {vehicleAvailabilityStatusLabel(vehicleAvailabilityStatus(vehicle))}:{" "}
                            {vehicleAvailabilityDetail(vehicle)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {selectedCompanyVehicleIsUnavailable && (
                    <p className="text-xs font-medium text-destructive">
                      Selected vehicle is already taken or on hold for this period.
                    </p>
                  )}
                </div>
                {(vehicleChoice === "hire" || onlineRideBooking) && (
                  <div className="space-y-2 sm:col-span-2">
                    <Label>
                      {onlineRideBooking
                        ? "Online ride booking price (KES)"
                        : "Car hire price (KES)"}
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      value={hireVehicleCost}
                      onChange={(e) =>
                        setHireVehicleCost(e.target.value === "" ? "" : Number(e.target.value))
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              {projects.map((p, i) => (
                <div key={i} className="space-y-3 rounded-md border bg-card p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">Project {i + 1}</div>
                      <p className="text-xs text-muted-foreground">
                        Site location and visit detail
                      </p>
                    </div>
                    {projects.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setProjects(projects.filter((_, idx) => idx !== i))}
                        aria-label={`Remove project ${i + 1}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1.5 md:col-span-3">
                      <Label>Project name</Label>
                      <Input
                        value={p.project_name}
                        onChange={(e) => updateProject(i, { project_name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Region</Label>
                      <Input
                        value={p.region}
                        onChange={(e) => updateProject(i, { region: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>County</Label>
                      <Input
                        value={p.county}
                        onChange={(e) => updateProject(i, { county: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Stage</Label>
                      <Input
                        value={p.stage}
                        onChange={(e) => updateProject(i, { stage: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Visit date</Label>
                      <Input
                        type="date"
                        value={p.visit_date}
                        onChange={(e) => updateProject(i, { visit_date: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5 md:col-span-2">
                      <Label>Estimated time on site (hours)</Label>
                      <Input
                        type="number"
                        min={0}
                        step="0.5"
                        value={p.estimated_time_hours}
                        onChange={(e) =>
                          updateProject(i, {
                            estimated_time_hours:
                              e.target.value === "" ? "" : Number(e.target.value),
                          })
                        }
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
                </div>
              ))}
              <div className="rounded-md border bg-card p-4 shadow-sm">
                <div className="space-y-2">
                  <Label>
                    {onlineRideBooking
                      ? "Total kilometres for all site visits (optional)"
                      : "Total kilometres for all site visits"}
                  </Label>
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
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4 mr-2" /> Add project
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-md border border-accent/30 bg-accent/10 p-3 text-sm">
                <div className="font-semibold">Requester is automatically included</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Update the requester name in Basics. Add only the other members, drivers, or
                  guests here.
                </div>
              </div>
              {members.map((m, i) => {
                const lockedRequester = Boolean(m.isRequester);

                return (
                  <div
                    key={memberInputKey(m) ?? `member-${i}`}
                    className={
                      lockedRequester
                        ? "space-y-3 rounded-md border border-accent/35 bg-accent/10 p-4 shadow-sm"
                        : "space-y-3 rounded-md border bg-card p-4 shadow-sm"
                    }
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="text-sm font-semibold">
                            {lockedRequester ? "Requester" : `Member ${i + 1}`}
                          </div>
                          {lockedRequester && (
                            <span className="rounded-md bg-accent/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-accent">
                              Automatic
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {lockedRequester
                            ? "Included in the visit team and cost calculations."
                            : "Person joining the site visit"}
                        </p>
                      </div>
                      {members.length > 1 && !lockedRequester && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setMembers(members.filter((_, idx) => idx !== i))}
                          aria-label={`Remove member ${i + 1}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>
                          {lockedRequester ? "Member source" : "Member or driver (optional)"}
                        </Label>
                        {lockedRequester ? (
                          <div className="rounded-md border bg-background px-3 py-2 text-sm">
                            <div className="font-medium">{m.member_name || "Requester"}</div>
                            <div className="text-xs text-muted-foreground">
                              Added from the request owner
                            </div>
                          </div>
                        ) : (
                          <Select
                            value={memberInputKey(m) ?? undefined}
                            onValueChange={(value) => handleMemberSelect(i, value)}
                            disabled={!dateRangeIsValid || membersLoading || !memberSchemaReady}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder={memberSelectPlaceholder} />
                            </SelectTrigger>
                            <SelectContent>
                              {memberOptions.map((member) => {
                                const availabilityStatus = memberAvailabilityStatus(member);
                                const optionKey = memberAvailabilityKey(member);
                                const alreadySelected =
                                  selectedMemberKeys.includes(optionKey) &&
                                  memberInputKey(m) !== optionKey;
                                const availableDetail = [
                                  memberRoleLabel(member.member_role),
                                  member.member_department,
                                  member.member_email,
                                ]
                                  .filter(Boolean)
                                  .join(" · ");

                                return (
                                  <SelectItem
                                    key={optionKey}
                                    value={optionKey}
                                    disabled={member.is_taken || alreadySelected}
                                  >
                                    <span className="flex w-full items-center justify-between gap-3">
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate">{member.member_name}</span>
                                        <span className="block truncate text-[11px] text-muted-foreground">
                                          {member.is_taken
                                            ? memberAvailabilityDetail(member)
                                            : alreadySelected
                                              ? "Already selected on this request"
                                              : availableDetail}
                                        </span>
                                      </span>
                                      <span
                                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                                          alreadySelected
                                            ? "bg-muted text-muted-foreground"
                                            : memberAvailabilityBadgeClass(availabilityStatus)
                                        }`}
                                      >
                                        {alreadySelected
                                          ? "Selected"
                                          : memberAvailabilityStatusLabel(availabilityStatus)}
                                      </span>
                                    </span>
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <Label>Member name</Label>
                        <Input
                          value={m.member_name}
                          onChange={(e) =>
                            updateMember(i, {
                              memberUserId: null,
                              externalPersonId: null,
                              isRequester: false,
                              member_name: e.target.value,
                            })
                          }
                          readOnly={lockedRequester}
                          placeholder="Type a one-off name if not in the list"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label>Department (optional)</Label>
                        <Input
                          value={m.department}
                          onChange={(e) => updateMember(i, { department: e.target.value })}
                          readOnly={lockedRequester}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {dateRangeIsValid && membersReady && (
                <p className="text-xs text-muted-foreground">
                  {!memberSchemaReady
                    ? "Member calendar is not ready, but you can still type member names manually."
                    : memberOptions.length === 0
                      ? "No registered users or saved drivers are available. Type a one-off name manually."
                      : "Choose registered users or saved drivers, or type one-off names manually."}
                </p>
              )}
              {membersReady && unavailableMemberOptions.length > 0 && (
                <div className="space-y-1 rounded-md border border-dashed bg-muted/20 p-3 text-xs">
                  <div className="font-semibold text-foreground">Unavailable member dates</div>
                  {unavailableMemberOptions.map((member) => (
                    <div
                      key={memberAvailabilityKey(member)}
                      className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <span className="font-medium">{member.member_name}</span>
                      <span className="text-muted-foreground sm:text-right">
                        {memberAvailabilityStatusLabel(memberAvailabilityStatus(member))}:{" "}
                        {memberAvailabilityDetail(member)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {selectedUnavailableMember && (
                <p className="text-xs font-medium text-destructive">
                  {selectedUnavailableMember.member_name} is already taken or on hold for this
                  period.
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setMembers([...members, { ...EMPTY_MEMBER }])}
                className="w-full sm:w-auto"
              >
                <Plus className="h-4 w-4 mr-2" /> Add member
              </Button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid gap-4 rounded-md border bg-card p-4 shadow-sm md:grid-cols-2">
                {!onlineRideBooking && (
                  <>
                    <div className="space-y-1.5">
                      <Label>Fuel type</Label>
                      <Select
                        value={fuelType}
                        onValueChange={(value) => setFuelType(value as FuelType)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="diesel">Diesel</SelectItem>
                          <SelectItem value="petrol">Petrol</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <RateField
                      label="Diesel rate (KES per litre)"
                      value={dieselRate}
                      onChange={setDieselRate}
                    />
                    <RateField
                      label="Petrol rate (KES per litre)"
                      value={petrolRate}
                      onChange={setPetrolRate}
                    />
                    <RateField
                      label="Fuel consumption (KM per litre)"
                      value={fuelConsumption}
                      onChange={setFuelConsumption}
                    />
                  </>
                )}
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
                  label="Breakfast rate (per serving)"
                  value={breakfastRate}
                  onChange={setBreakfastRate}
                />
                <div className="space-y-1.5">
                  <Label>Breakfast servings</Label>
                  <Input
                    type="number"
                    min={0}
                    value={breakfastServings}
                    onChange={(e) =>
                      setBreakfastServings(e.target.value === "" ? "" : Number(e.target.value))
                    }
                  />
                </div>
                <RateField
                  label="Lunch rate (per serving)"
                  value={lunchRate}
                  onChange={setLunchRate}
                />
                <div className="space-y-1.5">
                  <Label>Lunch servings</Label>
                  <Input
                    type="number"
                    min={0}
                    value={lunchServings}
                    onChange={(e) =>
                      setLunchServings(e.target.value === "" ? "" : Number(e.target.value))
                    }
                  />
                </div>
              </div>
              <Separator />
              <CostSummary
                {...{
                  fuelType,
                  fuelLitres: requestFuelLitres,
                  fuelRate: selectedFuelRate,
                  fuelCost: requestFuelCost,
                  fuelExcluded: onlineRideBooking,
                  onlineRideBooking,
                  hireVehicleCost: requestHireVehicleCost,
                  accomCost,
                  breakfastServings: breakfastServingsValue,
                  breakfastCost,
                  lunchServings: lunchServingsValue,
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
                {(vehicleChoice === "hire" || onlineRideBooking) && (
                  <Row
                    label={onlineRideBooking ? "Online ride fare" : "Car hire price"}
                    value={formatKES(requestHireVehicleCost)}
                  />
                )}
                <Row
                  label="Dates"
                  value={`${startDate} to ${endDate} (${visitDays} day${visitDays === 1 ? "" : "s"})`}
                />
                <Row
                  label="Total KM"
                  value={
                    onlineRideBooking && totalKmNumber <= 0
                      ? "Not entered"
                      : `${totalKmNumber.toLocaleString()} KM`
                  }
                />
              </ReviewSection>
              <ReviewSection title={`Projects (${projects.filter((p) => p.project_name).length})`}>
                {projects
                  .filter((p) => p.project_name)
                  .map((p, i) => (
                    <div key={i} className="rounded-md bg-background px-3 py-2 text-sm">
                      <span className="font-medium">{p.project_name}</span>
                      <span className="text-muted-foreground">
                        {" "}
                        ·{" "}
                        {[p.region, p.county, p.stage].filter(Boolean).join(" / ") || "No location"}
                      </span>
                      {p.estimated_time_hours !== "" && Number(p.estimated_time_hours) > 0 && (
                        <span className="text-muted-foreground">
                          {" "}
                          · {Number(p.estimated_time_hours)} hr
                        </span>
                      )}
                    </div>
                  ))}
              </ReviewSection>
              <ReviewSection title={`Team (${members.filter((m) => m.member_name).length})`}>
                {members
                  .filter((m) => m.member_name)
                  .map((m, i) => (
                    <div key={i} className="rounded-md bg-background px-3 py-2 text-sm">
                      <span className="font-medium">{m.member_name}</span>
                      {m.department && (
                        <span className="text-muted-foreground"> · {m.department}</span>
                      )}
                    </div>
                  ))}
              </ReviewSection>
              <CostSummary
                {...{
                  fuelType,
                  fuelLitres: requestFuelLitres,
                  fuelRate: selectedFuelRate,
                  fuelCost: requestFuelCost,
                  fuelExcluded: onlineRideBooking,
                  onlineRideBooking,
                  hireVehicleCost: requestHireVehicleCost,
                  accomCost,
                  breakfastServings: breakfastServingsValue,
                  breakfastCost,
                  lunchServings: lunchServingsValue,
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

      <div className="sticky bottom-[4.5rem] -mx-3 flex gap-2 border-t bg-card/95 p-3 shadow-lg backdrop-blur sm:mx-0 sm:rounded-md sm:border lg:bottom-4">
        <Button
          variant="outline"
          onClick={prev}
          disabled={step === 0}
          className="flex-1 sm:flex-none"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={next} className="flex-1 sm:flex-none">
            Next <ChevronRight className="h-4 w-4 ml-1" />
          </Button>
        ) : (
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="flex-1 sm:flex-none"
          >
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
    <div className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted/35">
      <span className="min-w-0 truncate text-muted-foreground">{label}</span>
      <span className="shrink-0 font-semibold text-right">{value}</span>
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border bg-card p-3 shadow-sm">
      <div className="mb-2 text-sm font-semibold">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function CostSummary({
  fuelType,
  fuelLitres,
  fuelRate,
  fuelCost,
  fuelExcluded,
  onlineRideBooking,
  hireVehicleCost,
  accomCost,
  breakfastServings,
  breakfastCost,
  lunchServings,
  lunchCost,
  grandTotal,
  visitDays,
  overnightDays,
  teamSize,
  totalKm,
}: {
  fuelType: FuelType;
  fuelLitres: number;
  fuelRate: number;
  fuelCost: number;
  fuelExcluded: boolean;
  onlineRideBooking: boolean;
  hireVehicleCost: number;
  accomCost: number;
  breakfastServings: number;
  breakfastCost: number;
  lunchServings: number;
  lunchCost: number;
  grandTotal: number;
  visitDays: number;
  overnightDays: number;
  teamSize: number;
  totalKm: number;
}) {
  return (
    <div className="space-y-2 rounded-md border bg-card p-4 shadow-sm shadow-slate-950/5">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="font-semibold">Cost breakdown</div>
        <div className="rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          {formatKES(grandTotal)}
        </div>
      </div>
      {fuelExcluded ? (
        <Row label="Fuel" value="Excluded" />
      ) : (
        <Row
          label={`Fuel (${fuelType}, ${fuelLitres.toFixed(1)} L x ${formatKES(fuelRate)})`}
          value={formatKES(fuelCost)}
        />
      )}
      {onlineRideBooking && <Row label="Online ride fare" value={formatKES(hireVehicleCost)} />}
      {!onlineRideBooking && hireVehicleCost > 0 && (
        <Row label="Car hire" value={formatKES(hireVehicleCost)} />
      )}
      <Row
        label={`Accommodation (${overnightDays} overnight x ${teamSize})`}
        value={formatKES(accomCost)}
      />
      <Row
        label={`Breakfast (${breakfastServings} serving${breakfastServings === 1 ? "" : "s"})`}
        value={formatKES(breakfastCost)}
      />
      <Row
        label={`Lunch (${lunchServings} serving${lunchServings === 1 ? "" : "s"})`}
        value={formatKES(lunchCost)}
      />
      <Separator className="my-2" />
      <div className="flex items-center justify-between rounded-md bg-primary px-3 py-2 text-base font-bold text-primary-foreground shadow-sm shadow-primary/20">
        <span>Grand total</span>
        <span>{formatKES(grandTotal)}</span>
      </div>
    </div>
  );
}
