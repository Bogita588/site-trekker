import { formatDate } from "./format";

export interface ApplicationWindowSettings {
  site_visit_application_closes_on: string | null;
  site_visit_application_opens_on: string | null;
  site_visit_application_target_month: string | null;
  site_visit_applications_open: boolean;
}

export function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function isApplicationWindowOpen(
  settings: ApplicationWindowSettings | null | undefined,
  today = dateOnly(new Date()),
) {
  if (!settings) return true;
  return (
    settings.site_visit_applications_open &&
    (!settings.site_visit_application_opens_on ||
      today >= settings.site_visit_application_opens_on) &&
    (!settings.site_visit_application_closes_on ||
      today <= settings.site_visit_application_closes_on)
  );
}

export function applicationTargetMonthLabel(
  settings:
    | Pick<ApplicationWindowSettings, "site_visit_application_target_month">
    | null
    | undefined,
) {
  const value = settings?.site_visit_application_target_month;
  if (!value) return "the selected month";

  return new Date(`${value.slice(0, 7)}-01T00:00:00`).toLocaleDateString("en-KE", {
    month: "long",
    year: "numeric",
  });
}

export function applicationWindowDetail(
  settings: ApplicationWindowSettings | null | undefined,
  open = isApplicationWindowOpen(settings),
) {
  if (open) {
    return `Applications are open for ${applicationTargetMonthLabel(settings)}.`;
  }

  return `Applications are closed${
    settings?.site_visit_application_opens_on
      ? ` until ${formatDate(settings.site_visit_application_opens_on)}`
      : ""
  }.`;
}
