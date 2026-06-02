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

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => { if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true }); }, [isAdmin, loading, navigate]);

  const { data } = useQuery({
    queryKey: ["settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("settings").select("*").limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [fuelRate, setFuelRate] = useState(233);
  const [fuelConsumption, setFuelConsumption] = useState(10);
  const [accommodation, setAccommodation] = useState(5000);
  const [breakfast, setBreakfast] = useState(500);
  const [lunch, setLunch] = useState(1000);
  const [saving, setSaving] = useState(false);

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
      toast.error("Rates cannot be negative"); return;
    }
    if (!data) return;
    setSaving(true);
    const { error } = await supabase.from("settings").update({
      fuel_rate: fuelRate,
      fuel_consumption_km_per_litre: fuelConsumption,
      accommodation_rate: accommodation,
      breakfast_rate: breakfast,
      lunch_rate: lunch,
      updated_at: new Date().toISOString(),
    }).eq("id", data.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else { toast.success("Settings updated"); qc.invalidateQueries({ queryKey: ["settings"] }); }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Default rates used when creating new requests</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Cost rates</CardTitle>
          <CardDescription>Values in Kenya Shillings (KES). Admins only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Fuel rate (per litre)" value={fuelRate} onChange={setFuelRate} />
          <Field label="Fuel consumption (KM per litre)" value={fuelConsumption} onChange={setFuelConsumption} />
          <Field label="Accommodation rate (per person/day)" value={accommodation} onChange={setAccommodation} />
          <Field label="Breakfast rate (per person/day)" value={breakfast} onChange={setBreakfast} />
          <Field label="Lunch rate (per person/day)" value={lunch} onChange={setLunch} />
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" min={0} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}