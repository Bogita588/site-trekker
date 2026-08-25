import { formatKES, formatDate } from "./format";

export interface ShareRequest {
  id: string;
  requester_name: string;
  vehicle_name: string;
  vehicle_choice?: string | null;
  start_date: string;
  end_date: string;
  total_km: number;
  fuel_litres: number;
  fuel_type?: string | null;
  fuel_cost: number;
  hire_vehicle_cost?: number;
  accommodation_cost: number;
  breakfast_servings?: number | null;
  breakfast_cost: number;
  lunch_servings?: number | null;
  lunch_cost: number;
  total_cost: number;
  projects: {
    project_name: string;
    region?: string | null;
    county: string | null;
    stage?: string | null;
    estimated_time_hours?: number | string | null;
  }[];
  team: { member_name: string; department: string | null }[];
}

function mealLabel(label: string, servings: number | null | undefined) {
  if (servings === null || servings === undefined) return label;
  return `${label} (${servings} serving${servings === 1 ? "" : "s"})`;
}

export function buildMessage(r: ShareRequest, approvalUrl: string): string {
  const lines: string[] = [];
  const transportBookingCost = Number(r.hire_vehicle_cost ?? 0);
  lines.push("*Pleng Limited Site Visit Request*");
  lines.push(`Requester: ${r.requester_name}`);
  lines.push(`Vehicle: ${r.vehicle_name}`);
  lines.push(`Visit period: ${formatDate(r.start_date)} to ${formatDate(r.end_date)}`);
  lines.push("");
  lines.push("*Projects:*");
  r.projects.forEach((p) => {
    const estimatedTime = Number(p.estimated_time_hours ?? 0);
    const location = [p.region, p.county, p.stage].filter(Boolean).join(" / ") || "—";
    lines.push(
      `• ${p.project_name} (${location})${estimatedTime > 0 ? ` — ${estimatedTime} hr` : ""}`,
    );
  });
  lines.push("");
  lines.push("*Team:*");
  r.team.forEach((m) =>
    lines.push(`• ${m.member_name}${m.department ? ` — ${m.department}` : ""}`),
  );
  lines.push("");
  lines.push(`Total KM: ${r.total_km}`);
  if (r.vehicle_choice === "online") {
    lines.push("Fuel: Excluded");
    lines.push(`Online ride fare: ${formatKES(transportBookingCost)}`);
  } else {
    lines.push(
      `Fuel (${r.fuel_type ?? "diesel"}): ${r.fuel_litres.toFixed(1)} L — ${formatKES(r.fuel_cost)}`,
    );
  }
  if (r.vehicle_choice !== "online" && transportBookingCost > 0) {
    lines.push(`Car hire: ${formatKES(transportBookingCost)}`);
  }
  lines.push(`Accommodation: ${formatKES(r.accommodation_cost)}`);
  lines.push(`${mealLabel("Breakfast", r.breakfast_servings)}: ${formatKES(r.breakfast_cost)}`);
  lines.push(`${mealLabel("Lunch", r.lunch_servings)}: ${formatKES(r.lunch_cost)}`);
  lines.push(`*Grand Total: ${formatKES(r.total_cost)}*`);
  lines.push("");
  lines.push(`View request: ${approvalUrl}`);
  return lines.join("\n");
}

export function whatsappLink(msg: string, phone?: string): string {
  const base = phone ? `https://wa.me/${phone.replace(/[^0-9]/g, "")}` : "https://wa.me/";
  return `${base}?text=${encodeURIComponent(msg)}`;
}

export function mailtoLink(msg: string, subject = "Site Visit Request Approval"): string {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}`;
}
