import { formatKES, formatDate } from "./format";

export interface ShareRequest {
  id: string;
  requester_name: string;
  vehicle_name: string;
  start_date: string;
  end_date: string;
  total_km: number;
  fuel_litres: number;
  fuel_cost: number;
  hire_vehicle_cost?: number;
  accommodation_cost: number;
  breakfast_cost: number;
  lunch_cost: number;
  total_cost: number;
  projects: { project_name: string; county: string | null }[];
  team: { member_name: string; department: string | null }[];
}

export function buildMessage(r: ShareRequest, approvalUrl: string): string {
  const lines: string[] = [];
  lines.push("*Pleng Limited Site Visit Request*");
  lines.push(`Requester: ${r.requester_name}`);
  lines.push(`Vehicle: ${r.vehicle_name}`);
  lines.push(`Visit period: ${formatDate(r.start_date)} to ${formatDate(r.end_date)}`);
  lines.push("");
  lines.push("*Projects:*");
  r.projects.forEach((p) => lines.push(`• ${p.project_name} (${p.county ?? "—"})`));
  lines.push("");
  lines.push("*Team:*");
  r.team.forEach((m) =>
    lines.push(`• ${m.member_name}${m.department ? ` — ${m.department}` : ""}`),
  );
  lines.push("");
  lines.push(`Total KM: ${r.total_km}`);
  lines.push(`Fuel: ${r.fuel_litres.toFixed(1)} L — ${formatKES(r.fuel_cost)}`);
  if (Number(r.hire_vehicle_cost ?? 0) > 0) {
    lines.push(`Hire vehicle: ${formatKES(Number(r.hire_vehicle_cost))}`);
  }
  lines.push(`Accommodation: ${formatKES(r.accommodation_cost)}`);
  lines.push(`Breakfast: ${formatKES(r.breakfast_cost)}`);
  lines.push(`Lunch: ${formatKES(r.lunch_cost)}`);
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
