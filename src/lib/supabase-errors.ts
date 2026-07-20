type SupabaseErrorLike = {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
};

export function isMissingVehicleSchemaError(error: SupabaseErrorLike | null | undefined) {
  if (!error) return false;

  const code = error.code ?? "";
  const text = [error.message, error.details, error.hint].filter(Boolean).join(" ").toLowerCase();

  return (
    ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"].includes(code) ||
    (text.includes("schema cache") &&
      (text.includes("vehicles") ||
        text.includes("vehicle_availability") ||
        text.includes("vehicle_id") ||
        text.includes("vehicle_choice") ||
        text.includes("hire_vehicle_cost"))) ||
    text.includes('relation "public.vehicles" does not exist') ||
    text.includes("could not find the table 'public.vehicles'") ||
    text.includes("could not find the function public.vehicle_availability")
  );
}

export function isMissingMemberAvailabilitySchemaError(
  error: SupabaseErrorLike | null | undefined,
) {
  if (!error) return false;

  const code = error.code ?? "";
  const text = [error.message, error.details, error.hint].filter(Boolean).join(" ").toLowerCase();

  return (
    ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"].includes(code) ||
    (text.includes("schema cache") &&
      (text.includes("member_availability") ||
        text.includes("member_user_id") ||
        text.includes("external_person_id") ||
        text.includes("site_visit_people") ||
        text.includes("notifications"))) ||
    text.includes("could not find the function public.member_availability") ||
    text.includes("could not find the table 'public.site_visit_people'") ||
    text.includes("could not find the table 'public.notifications'")
  );
}
