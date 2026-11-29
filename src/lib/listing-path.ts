import { normalizeShortCode, SHORT_CODE_LENGTH } from "./short-code";

/**
 * Friendly item addresses: `/listings/7K3Q9-kitchenaid-stand-mixer-white`. The short code makes
 * the address unique; the words are only for people (two "Toaster" listings never clash), so a
 * renamed listing's old address still works. Old `/listings/<uuid>` links keep working too.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A title as lowercase words joined by hyphens, plain letters only, at most 60 characters. */
export function titleSlug(title: string | null | undefined): string {
  const slug = (title ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= 60) return slug;
  const cut = slug.slice(0, 61);
  return (cut.includes("-") ? cut.slice(0, cut.lastIndexOf("-")) : cut.slice(0, 60)).replace(
    /-+$/,
    "",
  );
}

/** The item page's address: friendly when the listing has a short code. */
export function listingPath(l: { id: string; shortCode: string | null; title: string | null }) {
  if (!l.shortCode) return `/listings/${l.id}`;
  const slug = titleSlug(l.title);
  return `/listings/${l.shortCode}${slug ? `-${slug}` : ""}`;
}

/** What the `[id]` part of an item address names: a listing id, a short code, or nothing. */
export function parseListingParam(
  param: string,
): { kind: "id"; id: string } | { kind: "code"; code: string } | null {
  const value = decodeURIComponent(param);
  if (UUID.test(value)) return { kind: "id", id: value.toLowerCase() };
  const code = normalizeShortCode(value.slice(0, SHORT_CODE_LENGTH));
  const rest = value.slice(SHORT_CODE_LENGTH);
  if (!code || (rest !== "" && !rest.startsWith("-"))) return null;
  return { kind: "code", code };
}
