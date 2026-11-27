import type { NextRequest } from "next/server";
import { redirectToPath } from "@/server/auth/redirect";
import { listingForShortCode } from "@/server/listings/share-links";

/**
 * `/a/7K3Q9`: a listing's short share link. Redirects to the item page, keeping any UTM tags
 * (the proxy has already saved the first tagged visit). Unknown or ended-and-gone codes go to
 * the wall instead of an error.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/a/[code]">) {
  const { code } = await ctx.params;
  const listingId = await listingForShortCode(code);
  const query = request.nextUrl.search;
  return redirectToPath(listingId ? `/listings/${listingId}${query}` : `/browse${query}`);
}
