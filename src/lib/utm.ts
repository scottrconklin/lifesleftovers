/**
 * Where people come from (SPEC "Measure where users come from: tag every link with UTM codes").
 * The first tagged visit is kept in a cookie and saved on the account when someone signs up, so
 * the admin can see which groups and posts bring members. Nothing personal goes in it.
 */

export const UTM_COOKIE = "ll_utm";
export const UTM_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export type FirstTouch = {
  source: string;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  /** The page they landed on (path only). */
  landing: string;
};

const clean = (v: string | null) => {
  const t = v?.trim().toLowerCase().slice(0, 60) ?? "";
  return /^[a-z0-9._~ -]+$/.test(t) ? t : null;
};

/** The UTM tags on a URL, or null when it has no utm_source. */
export function utmFrom(url: URL): FirstTouch | null {
  const source = clean(url.searchParams.get("utm_source"));
  if (!source) return null;
  return {
    source,
    medium: clean(url.searchParams.get("utm_medium")),
    campaign: clean(url.searchParams.get("utm_campaign")),
    content: clean(url.searchParams.get("utm_content")),
    landing: url.pathname.slice(0, 120),
  };
}

export function serializeFirstTouch(touch: FirstTouch): string {
  return JSON.stringify(touch);
}

export function parseFirstTouch(value: string | undefined): FirstTouch | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value) as Partial<FirstTouch>;
    const source = typeof v.source === "string" ? clean(v.source) : null;
    if (!source) return null;
    const opt = (x: unknown) => (typeof x === "string" ? clean(x) : null);
    return {
      source,
      medium: opt(v.medium),
      campaign: opt(v.campaign),
      content: opt(v.content),
      landing: typeof v.landing === "string" ? v.landing.slice(0, 120) : "/",
    };
  } catch {
    return null;
  }
}

/** A share link tagged for where it's being shared ("copy", "native", "facebook"…). */
export function taggedShareUrl(shortUrl: string, medium: string): string {
  const url = new URL(shortUrl);
  url.searchParams.set("utm_source", "share");
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", "listing");
  return url.toString();
}
