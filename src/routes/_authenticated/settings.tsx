import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { BadgeCheck, Banknote, KeyRound, Save, ShieldCheck } from "lucide-react";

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

  const [fuelRate, setFuelRate] = useState(233);
  const [fuelConsumption, setFuelConsumption] = useState(10);
  const [accommodation, setAccommodation] = useState(5000);
  const [breakfast, setBreakfast] = useState(500);
  const [lunch, setLunch] = useState(1000);
  const [adminRegistrationCode, setAdminRegistrationCode] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingAdminCode, setSavingAdminCode] = useState(false);

  useEffect(() => {
    if (data) {
      setFuelRate(Number(data.fuel_rate));
      setFuelConsumption(Number(data.fuel_consumption_km_per_litre));
      setAccommodation(Number(data.accommodation_rate));
      setBreakfast(Number(data.breakfast_rate));
      setLunch(Number(data.lunch_rate));
    }
  }, [data]);

  const save = async () => {
    if ([fuelRate, fuelConsumption, accommodation, breakfast, lunch].some((v) => v < 0)) {
      toast.error("Rates cannot be negative");
      return;
    }
    if (!data) return;
    setSaving(true);
    const { error } = await supabase
      .from("settings")
      .update({
        fuel_rate: fuelRate,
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
              <Field label="Fuel rate (per litre)" value={fuelRate} onChange={setFuelRate} />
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
                label="Breakfast rate (per person/day)"
                value={breakfast}
                onChange={setBreakfast}
              />
              <Field label="Lunch rate (per person/day)" value={lunch} onChange={setLunch} />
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
