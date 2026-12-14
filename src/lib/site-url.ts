/**
 * The address Google should index. autocleaningkit.com (no www) 308-redirects here.
 *
 * robots.txt, the sitemap and canonical links used to take BETTER_AUTH_URL, which on
 * production is https://autocleaningkit.vercel.app, so the sitemap listed vercel.app
 * URLs. NEXT_PUBLIC_SITE_URL can still override it, but a *.vercel.app value is ignored
 * on the production deployment. Previews keep their own address.
 */
const PRODUCTION_URL = "https://www.autocleaningkit.com";

function resolveSiteUrl() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || process.env.BETTER_AUTH_URL || "").trim().replace(/\/+$/, "");
  if (process.env.VERCEL_ENV === "production") {
    let host = "";
    try {
      host = raw ? new URL(raw).host : "";
    } catch {
      host = "";
    }
    if (!host || host.endsWith(".vercel.app") || host === "autocleaningkit.com") return PRODUCTION_URL;
  }
  return raw || PRODUCTION_URL;
}

export const SITE_URL = resolveSiteUrl();
