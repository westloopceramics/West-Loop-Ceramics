import { requestIP } from "../platform/auth";
import { siteUrl } from "../platform/settings";

// Browser details that Meta's Conversions API uses to match a server event to a
// person and to deduplicate it against the same event from the browser pixel.
export type MetaClient = { ip?: string; ua?: string; fbp?: string; fbc?: string };

const cookieValue = /^fb\.[0-9]\.[0-9]{10,16}\.[A-Za-z0-9_.-]{1,255}$/;
const fbclidValue = /^[A-Za-z0-9_.-]{1,255}$/;

function cookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return "";
      }
    }
  }
  return "";
}

export function metaClient(request: Request, fbclid = ""): MetaClient {
  const ip = requestIP(request),
    ua = (request.headers.get("user-agent") || "").slice(0, 512),
    fbp = cookie(request, "_fbp"),
    fbc = cookie(request, "_fbc");
  return {
    ...(ip && ip !== "local" ? { ip } : {}),
    ...(ua ? { ua } : {}),
    ...(cookieValue.test(fbp) ? { fbp } : {}),
    ...(cookieValue.test(fbc)
      ? { fbc }
      : fbclidValue.test(fbclid)
        ? { fbc: "fb.1." + Date.now() + "." + fbclid }
        : {}),
  };
}

// The page the visitor was on, kept to this site's own address.
export function metaPageUrl(request: Request, path = "") {
  const base = siteUrl();
  if (path.startsWith("/") && !path.startsWith("//")) return base + path;
  try {
    const referer = new URL(request.headers.get("referer") || "");
    if (referer.origin === new URL(base).origin)
      return referer.origin + referer.pathname;
  } catch {}
  return base;
}

// A stored value read back from the database, kept only if it has the expected shape.
export function storedMetaClient(value: unknown): MetaClient | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>,
    out: MetaClient = {};
  for (const key of ["ip", "ua", "fbp", "fbc"] as const)
    if (typeof v[key] === "string" && v[key]) out[key] = v[key] as string;
  return Object.keys(out).length ? out : undefined;
}
