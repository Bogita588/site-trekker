export const SITE_TREKKER_APP_BASE_URL = "https://site-trekker.vercel.app";

export function normalizeAppBaseUrl(url: string) {
  const trimmed = url.trim().replace(/\/+$/, "");

  if (!trimmed) return SITE_TREKKER_APP_BASE_URL;

  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function getPublicAppBaseUrl() {
  return normalizeAppBaseUrl(
    import.meta.env.VITE_APP_BASE_URL ||
      import.meta.env.VITE_SITE_URL ||
      SITE_TREKKER_APP_BASE_URL,
  );
}

export function getAppRedirectUrl(path = "/dashboard", baseUrl = getPublicAppBaseUrl()) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  return `${baseUrl}${normalizedPath}`;
}
