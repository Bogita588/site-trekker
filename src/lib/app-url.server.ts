import process from "node:process";
import { normalizeAppBaseUrl, SITE_TREKKER_APP_BASE_URL } from "@/lib/app-url";

export function getServerAppBaseUrl() {
  const configuredUrl =
    process.env.APP_BASE_URL ||
    process.env.SITE_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL;
  const fallbackUrl = import.meta.env.VITE_APP_BASE_URL || import.meta.env.VITE_SITE_URL;
  return normalizeAppBaseUrl(configuredUrl || fallbackUrl || SITE_TREKKER_APP_BASE_URL);
}
