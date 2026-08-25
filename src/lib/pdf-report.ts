import { formatDate } from "@/lib/format";

export interface ReportProject {
  project_name: string;
  region?: string | null;
  county: string | null;
  stage?: string | null;
  description?: string | null;
  visit_date?: string | null;
  estimated_time_hours?: number | string | null;
}

export interface ReportTeamMember {
  member_name: string;
  department: string | null;
}

export interface VisitReportRequest {
  id: string;
  requester_name: string;
  vehicle_name: string;
  vehicle_choice?: string | null;
  start_date: string;
  end_date: string;
  total_km: number | string;
  fuel_litres: number | string;
  fuel_type?: string | null;
  fuel_cost: number | string;
  hire_vehicle_cost?: number | string;
  accommodation_days: number | string;
  accommodation_cost: number | string;
  breakfast_servings?: number | string | null;
  breakfast_cost: number | string;
  lunch_servings?: number | string | null;
  lunch_cost: number | string;
  total_cost: number | string;
  status: string;
  created_at: string;
  published_at?: string | null;
  approval_comment?: string | null;
  projects: ReportProject[];
  team: ReportTeamMember[];
}

type PdfLine = {
  text: string;
  size?: number;
  bold?: boolean;
  gap?: number;
};

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN_X = 48;
const TOP_Y = 790;
const BOTTOM_Y = 60;

function money(value: number | string | null | undefined) {
  return `KES ${Math.round(Number(value ?? 0)).toLocaleString("en-KE")}`;
}

function text(value: string) {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function fitLine(value: string, max = 95) {
  if (value.length <= max) return [value];
  const words = value.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function downloadPdf(filename: string, lines: PdfLine[]) {
  const pages: PdfLine[][] = [];
  let current: PdfLine[] = [];
  let y = TOP_Y;

  for (const line of lines) {
    const size = line.size ?? 10;
    const needed = size + (line.gap ?? 7);
    if (y - needed < BOTTOM_Y && current.length > 0) {
      pages.push(current);
      current = [];
      y = TOP_Y;
    }
    current.push(line);
    y -= needed;
  }
  if (current.length > 0) pages.push(current);

  const objects: string[] = [];
  const pageObjectIds: number[] = [];
  const contentObjectIds: number[] = [];

  objects.push("<< /Type /Catalog /Pages 2 0 R >>");
  objects.push("<< /Type /Pages /Kids [] /Count 0 >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");

  for (const page of pages) {
    const pageObjectId = objects.length + 1;
    const contentObjectId = pageObjectId + 1;
    pageObjectIds.push(pageObjectId);
    contentObjectIds.push(contentObjectId);
    objects.push("");
    objects.push("");
  }

  pages.forEach((page, index) => {
    let content = "";
    let cursorY = TOP_Y;
    for (const line of page) {
      const size = line.size ?? 10;
      const font = line.bold ? "F2" : "F1";
      for (const wrapped of fitLine(line.text, size >= 16 ? 62 : 95)) {
        content += `BT /${font} ${size} Tf 1 0 0 1 ${MARGIN_X} ${cursorY} Tm (${text(wrapped)}) Tj ET\n`;
        cursorY -= size + 4;
      }
      cursorY -= line.gap ?? 4;
    }

    const contentId = contentObjectIds[index];
    const pageId = pageObjectIds[index];
    objects[pageId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId - 1] = `<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });

  objects[1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjectIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function visitLines(request: VisitReportRequest, title: string): PdfLine[] {
  const isOnlineRideBooking = request.vehicle_choice === "online";
  const transportBookingCost = Number(request.hire_vehicle_cost ?? 0);
  const lines: PdfLine[] = [
    { text: "Pleng Limited", size: 20, bold: true, gap: 5 },
    { text: "Site Visit Business Report", size: 14, bold: true, gap: 8 },
    { text: title, size: 14, bold: true, gap: 14 },
    { text: `Generated: ${formatDate(new Date())}`, size: 9, gap: 12 },
    { text: "Visit Summary", size: 13, bold: true, gap: 6 },
    { text: `Request ID: ${request.id}` },
    { text: `Requester: ${request.requester_name}` },
    { text: `Vehicle: ${request.vehicle_name}` },
    { text: `Visit period: ${formatDate(request.start_date)} to ${formatDate(request.end_date)}` },
    { text: `Status: ${request.status}` },
    {
      text: `Published: ${request.published_at ? formatDate(request.published_at) : "Not published"}`,
    },
    { text: "", gap: 8 },
    { text: "Projects", size: 13, bold: true, gap: 6 },
  ];

  request.projects.forEach((project, index) => {
    lines.push({
      text: `${index + 1}. ${project.project_name} (${[project.region, project.county, project.stage].filter(Boolean).join(" / ") || "No location"})`,
      bold: true,
    });
    if (project.visit_date) lines.push({ text: `Visit date: ${formatDate(project.visit_date)}` });
    if (Number(project.estimated_time_hours ?? 0) > 0) {
      lines.push({ text: `Estimated time on site: ${Number(project.estimated_time_hours)} hr` });
    }
    if (project.description) lines.push({ text: `Description: ${project.description}` });
  });

  lines.push({ text: "", gap: 8 }, { text: "Team", size: 13, bold: true, gap: 6 });
  request.team.forEach((member, index) => {
    lines.push({
      text: `${index + 1}. ${member.member_name}${member.department ? ` - ${member.department}` : ""}`,
    });
  });

  lines.push(
    { text: "", gap: 8 },
    { text: "Cost Summary", size: 13, bold: true, gap: 6 },
    { text: `Total kilometres: ${Number(request.total_km).toLocaleString("en-KE")} KM` },
    ...(isOnlineRideBooking
      ? [{ text: "Fuel: Excluded" }, { text: `Online ride fare: ${money(transportBookingCost)}` }]
      : [
          {
            text: `Fuel (${request.fuel_type ?? "diesel"}): ${Number(request.fuel_litres).toFixed(
              1,
            )} L - ${money(request.fuel_cost)}`,
          },
        ]),
    ...(!isOnlineRideBooking && transportBookingCost > 0
      ? [{ text: `Car hire: ${money(transportBookingCost)}` }]
      : []),
    {
      text: `Accommodation: ${request.accommodation_days} overnight(s) - ${money(request.accommodation_cost)}`,
    },
    {
      text: `Breakfast (${Number(request.breakfast_servings ?? 0)} serving(s)): ${money(
        request.breakfast_cost,
      )}`,
    },
    {
      text: `Lunch (${Number(request.lunch_servings ?? 0)} serving(s)): ${money(
        request.lunch_cost,
      )}`,
    },
    { text: `Grand total: ${money(request.total_cost)}`, size: 12, bold: true, gap: 10 },
  );

  if (request.approval_comment) {
    lines.push(
      { text: "Admin Comment", size: 13, bold: true, gap: 6 },
      { text: request.approval_comment },
    );
  }

  return lines;
}

export function downloadVisitReport(request: VisitReportRequest) {
  downloadPdf(
    `site-visit-${request.id.slice(0, 8)}.pdf`,
    visitLines(request, "Individual Visit Report"),
  );
}

export function downloadMonthlyVisitReport(month: string, requests: VisitReportRequest[]) {
  const approvedRequests = requests.filter((request) => request.status === "approved");
  const pendingRequests = requests.filter((request) => request.status === "pending");
  const rejectedRequests = requests.filter((request) => request.status === "rejected");
  const totalCost = approvedRequests.reduce((sum, request) => sum + Number(request.total_cost), 0);
  const totalKm = approvedRequests.reduce((sum, request) => sum + Number(request.total_km), 0);
  const pendingEstimate = pendingRequests.reduce(
    (sum, request) => sum + Number(request.total_cost),
    0,
  );
  const rejectedEstimate = rejectedRequests.reduce(
    (sum, request) => sum + Number(request.total_cost),
    0,
  );
  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString("en-KE", {
    year: "numeric",
    month: "long",
  });

  const lines: PdfLine[] = [
    { text: "Pleng Limited", size: 20, bold: true, gap: 5 },
    { text: "Site Visit Business Report", size: 14, bold: true, gap: 8 },
    { text: `Monthly Visit Report - ${monthLabel}`, size: 14, bold: true, gap: 14 },
    { text: `Generated: ${formatDate(new Date())}`, size: 9, gap: 12 },
    { text: "Executive Summary", size: 13, bold: true, gap: 6 },
    { text: `Approved visits: ${approvedRequests.length}` },
    { text: `Pending requests: ${pendingRequests.length}` },
    { text: `Rejected requests: ${rejectedRequests.length}` },
    { text: `Approved kilometres: ${totalKm.toLocaleString("en-KE")} KM` },
    { text: `Approved expenditure: ${money(totalCost)}`, size: 12, bold: true },
    { text: `Pending estimate: ${money(pendingEstimate)}` },
    { text: `Rejected estimate: ${money(rejectedEstimate)}`, gap: 10 },
    { text: "Approved Visit Register", size: 13, bold: true, gap: 6 },
  ];

  approvedRequests.forEach((request, index) => {
    lines.push({
      text: `${index + 1}. ${request.requester_name} - ${formatDate(request.start_date)} to ${formatDate(request.end_date)} - ${request.status} - ${money(request.total_cost)}`,
      bold: true,
    });
    lines.push({
      text: `Vehicle: ${request.vehicle_name}; KM: ${Number(request.total_km).toLocaleString("en-KE")}`,
    });
    if (request.projects.length > 0) {
      lines.push({
        text: `Projects: ${request.projects.map((project) => project.project_name).join(", ")}`,
      });
    }
  });

  downloadPdf(`site-visits-${month}.pdf`, lines);
}
