import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  BadgeCheck,
  Banknote,
  CalendarClock,
  Car,
  KeyRound,
  Plus,
  Power,
  Save,
  ShieldCheck,
} from "lucide-react";
import { isMissingVehicleSchemaError } from "@/lib/supabase-errors";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [isAdmin, loading, navigate]);

  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: adminCodeConfigured } = useQuery({
    queryKey: ["admin-registration-code-configured"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_registration_code_configured");
      if (error) throw error;
      return data;
    },
    enabled: isAdmin,
  });
  const { data: vehicleSettings } = useQuery({
    queryKey: ["vehicles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicles")
        .select("id,name,is_active,display_order")
        .order("display_order", { ascending: true })
        .order("name", { ascending: true });
      if (isMissingVehicleSchemaError(error)) {
        return { rows: [], schemaReady: false };
      }
      if (error) throw error;
      return { rows: data ?? [], schemaReady: true };
    },
    enabled: isAdmin,
  });
  const vehicles = vehicleSettings?.rows ?? [];
  const vehicleSchemaReady = vehicleSettings?.schemaReady ?? true;

  const [petrolRate, setPetrolRate] = useState(233);
  const [dieselRate, setDieselRate] = useState(233);
  const [fuelConsumption, setFuelConsumption] = useState(10);
  const [accommodation, setAccommodation] = useState(5000);
  const [breakfast, setBreakfast] = useState(500);
  const [lunch, setLunch] = useState(1000);
  const [applicationsOpen, setApplicationsOpen] = useState(true);
  const [applicationOpensOn, setApplicationOpensOn] = useState("");
  const [applicationClosesOn, setApplicationClosesOn] = useState("");
  const [applicationTargetMonth, setApplicationTargetMonth] = useState("");
  const [adminRegistrationCode, setAdminRegistrationCode] = useState("");
  const [newVehicleName, setNewVehicleName] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingApplicationWindow, setSavingApplicationWindow] = useState(false);
  const [savingAdminCode, setSavingAdminCode] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [updatingVehicleId, setUpdatingVehicleId] = useState<string | null>(null);

  useEffect(() => {
    if (data) {
      setPetrolRate(Number(data.petrol_rate ?? data.fuel_rate));
      setDieselRate(Number(data.diesel_rate ?? data.fuel_rate));
      setFuelConsumption(Number(data.fuel_consumption_km_per_litre));
      setAccommodation(Number(data.accommodation_rate));
      setBreakfast(Number(data.breakfast_rate));
      setLunch(Number(data.lunch_rate));
      setApplicationsOpen(Boolean(data.site_visit_applications_open));
      setApplicationOpensOn(data.site_visit_application_opens_on ?? "");
      setApplicationClosesOn(data.site_visit_application_closes_on ?? "");
      setApplicationTargetMonth(data.site_visit_application_target_month?.slice(0, 7) ?? "");
    }
  }, [data]);

  const save = async () => {
    if (
      [petrolRate, dieselRate, fuelConsumption, accommodation, breakfast, lunch].some((v) => v < 0)
    ) {
      toast.error("Rates cannot be negative");
      return;
    }
    if (!data) return;
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .update({
        fuel_rate: dieselRate,
        petrol_rate: petrolRate,
        diesel_rate: dieselRate,
        fuel_consumption_km_per_litre: fuelConsumption,
        accommodation_rate: accommodation,
        breakfast_rate: breakfast,
        lunch_rate: lunch,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Settings updated");
      qc.invalidateQueries({ queryKey: ["settings"] });
    }
  };

  const saveAdminRegistrationCode = async () => {
    const code = adminRegistrationCode.trim();
    if (code.length < 8) {
      toast.error("Admin code must be at least 8 characters");
      return;
    }
    setSavingAdminCode(true);
    const { error } = await supabase.rpc("set_admin_registration_code", { _code: code });
    setSavingAdminCode(false);
    if (error) toast.error(error.message);
    else {
      setAdminRegistrationCode("");
      toast.success("Admin registration code updated");
      qc.invalidateQueries({ queryKey: ["admin-registration-code-configured"] });
    }
  };

  const saveApplicationWindow = async () => {
    if (!data) return;
    if (applicationOpensOn && applicationClosesOn && applicationOpensOn > applicationClosesOn) {
      toast.error("Opening date cannot be after closing date");
      return;
    }
    setSavingApplicationWindow(true);
    const { error } = await supabase
      .from("settings")
      .update({
        site_visit_applications_open: applicationsOpen,
        site_visit_application_opens_on: applicationOpensOn || null,
        site_visit_application_closes_on: applicationClosesOn || null,
        site_visit_application_target_month: applicationTargetMonth
          ? `${applicationTargetMonth}-01`
          : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    setSavingApplicationWindow(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Application window updated");
      qc.invalidateQueries({ queryKey: ["settings"] });
    }
  };

  const addVehicle = async () => {
    if (!vehicleSchemaReady) {
      toast.error("Vehicle table is not ready. Apply the latest database migration.");
      return;
    }
    const name = newVehicleName.trim();
    if (!name) {
      toast.error("Vehicle name is required");
      return;
    }
    setSavingVehicle(true);
    const { error } = await supabase.from("vehicles").insert({
      name,
      display_order: vehicles.length + 1,
    });
    setSavingVehicle(false);
    if (error) toast.error(error.message);
    else {
      setNewVehicleName("");
      toast.success("Vehicle added");
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
    }
  };

  const toggleVehicle = async (vehicle: { id: string; is_active: boolean }) => {
    if (!vehicleSchemaReady) {
      toast.error("Vehicle table is not ready. Apply the latest database migration.");
      return;
    }
    setUpdatingVehicleId(vehicle.id);
    const { error } = await supabase
      .from("vehicles")
      .update({ is_active: !vehicle.is_active, updated_at: new Date().toISOString() })
      .eq("id", vehicle.id);
    setUpdatingVehicleId(null);
    if (error) toast.error(error.message);
    else {
      toast.success(vehicle.is_active ? "Vehicle deactivated" : "Vehicle activated");
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
    }
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div className="border-b pb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Admin workspace
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Default rates and registration controls used across Pleng Limited site visits.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Banknote className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Cost rates</CardTitle>
                <CardDescription>Values in Kenya Shillings (KES). Admins only.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Diesel rate (per litre)" value={dieselRate} onChange={setDieselRate} />
              <Field label="Petrol rate (per litre)" value={petrolRate} onChange={setPetrolRate} />
              <Field
                label="Fuel consumption (KM per litre)"
                value={fuelConsumption}
                onChange={setFuelConsumption}
              />
              <Field
                label="Accommodation rate (per person/day)"
                value={accommodation}
                onChange={setAccommodation}
              />
              <Field
                label="Breakfast rate (per serving)"
                value={breakfast}
                onChange={setBreakfast}
              />
              <Field label="Lunch rate (per serving)" value={lunch} onChange={setLunch} />
            </div>
            <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Saving…" : "Save settings"}
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Admin registration</CardTitle>
                <CardDescription>
                  Controls who can create admin accounts after the first admin exists.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2 text-sm">
              <span className="flex items-center gap-2 font-medium">
                <BadgeCheck className="h-4 w-4 text-primary" />
                Code status
              </span>
              <span className="rounded-md bg-background px-2 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {adminCodeConfigured ? "Set" : "Not set"}
              </span>
            </div>
            <div className="space-y-1.5">
              <Label>New admin code</Label>
              <Input
                type="password"
                minLength={8}
                value={adminRegistrationCode}
                onChange={(e) => setAdminRegistrationCode(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button
              onClick={saveAdminRegistrationCode}
              disabled={savingAdminCode}
              className="w-full sm:w-auto"
            >
              <KeyRound className="mr-2 h-4 w-4" />
              {savingAdminCode ? "Saving…" : "Save admin code"}
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-warning/15 text-warning">
                <CalendarClock className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Site visit application window</CardTitle>
                <CardDescription>
                  Controls when members can publish site visit applications.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 rounded-md border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label className="text-sm font-semibold">Applications open</Label>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  Closed windows block non-admin publishing.
                </div>
              </div>
              <Switch checked={applicationsOpen} onCheckedChange={setApplicationsOpen} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Opens on</Label>
                <Input
                  type="date"
                  value={applicationOpensOn}
                  onChange={(event) => setApplicationOpensOn(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Closes on</Label>
                <Input
                  type="date"
                  value={applicationClosesOn}
                  onChange={(event) => setApplicationClosesOn(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Target visit month</Label>
                <Input
                  type="month"
                  value={applicationTargetMonth}
                  onChange={(event) => setApplicationTargetMonth(event.target.value)}
                />
              </div>
            </div>
            <Button
              type="button"
              onClick={saveApplicationWindow}
              disabled={savingApplicationWindow}
              className="w-full sm:w-auto"
            >
              <Save className="mr-2 h-4 w-4" />
              {savingApplicationWindow ? "Saving..." : "Save application window"}
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader className="border-b bg-muted/20">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Car className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Vehicles</CardTitle>
                <CardDescription>Company vehicles shown on site visit requests.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="space-y-1.5">
                <Label>Vehicle name</Label>
                <Input
                  value={newVehicleName}
                  onChange={(e) => setNewVehicleName(e.target.value)}
                  placeholder="e.g. KCA 123A - Toyota Hilux"
                  disabled={!vehicleSchemaReady}
                />
              </div>
              <Button
                type="button"
                onClick={addVehicle}
                disabled={savingVehicle || !vehicleSchemaReady}
                className="self-end"
              >
                <Plus className="mr-2 h-4 w-4" />
                {savingVehicle ? "Adding..." : "Add vehicle"}
              </Button>
            </div>

            <div className="divide-y rounded-md border">
              {!vehicleSchemaReady ? (
                <div className="p-4 text-sm text-muted-foreground">
                  Vehicle table is not ready. Apply the latest database migration.
                </div>
              ) : vehicles.length === 0 ? (
                <div className="p-4 text-sm text-muted-foreground">No vehicles added yet.</div>
              ) : (
                vehicles.map((vehicle) => (
                  <div
                    key={vehicle.id}
                    className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold">{vehicle.name}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {vehicle.is_active ? "Available for request selection" : "Hidden"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant={vehicle.is_active ? "outline" : "secondary"}
                      size="sm"
                      onClick={() => toggleVehicle(vehicle)}
                      disabled={updatingVehicleId === vehicle.id}
                    >
                      <Power className="mr-2 h-4 w-4" />
                      {vehicle.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({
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
