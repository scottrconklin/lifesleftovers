"use server";

import { redirect } from "next/navigation";
import { getSql } from "@/db/client";
import { recordAdminAction } from "@/server/admin/audit";
import { requireAdmin } from "@/server/auth/session";
import { draftForSeller } from "@/server/listings/repo";

export type AdminFormState = { ok: boolean; message: string } | null;

/** Start a draft owned by the seller (by email), then fill it in through the sell flow. */
export async function startListingForAction(
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const admin = await requireAdmin("/admin/list-for");
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const [seller] = await getSql()<{ id: string; suspended: boolean }[]>`
    select u.id, u.suspended_at is not null as suspended
    from public.users u join auth.users a on a.id = u.id
    where lower(a.email) = ${email}`;
  if (!seller) {
    return { ok: false, message: "No member with that email. Ask them to sign in once first." };
  }
  if (seller.suspended) return { ok: false, message: "That account is suspended." };
  const listingId = await draftForSeller(seller.id, admin.id);
  await recordAdminAction({
    adminId: admin.id,
    action: "list-for",
    targetType: "listing",
    targetId: listingId,
  });
  redirect(`/sell/${listingId}`);
}
