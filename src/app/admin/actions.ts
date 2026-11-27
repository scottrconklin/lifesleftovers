"use server";

import { refresh } from "next/cache";
import { approveListing, removeListing } from "@/server/admin/listings";
import { suspendMember, unsuspendMember } from "@/server/admin/members";
import {
  adminRefund,
  dismissProblem,
  pickWeirdOfTheWeek,
  resolveNoShow,
} from "@/server/admin/queue";
import { requireAdmin } from "@/server/auth/session";

/** Admin actions. Each re-checks that the caller is an admin, then records what it did. */

const field = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

export async function approveListingAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  await approveListing(field(formData, "listingId"), admin.id);
  refresh();
}

export async function removeListingAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  await removeListing(
    field(formData, "listingId"),
    admin.id,
    field(formData, "reason") || "Removed by an admin",
  );
  refresh();
}

export async function pickWeirdAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  await pickWeirdOfTheWeek(field(formData, "listingId"), admin.id);
  refresh();
}

export async function refundOrderAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  await adminRefund(field(formData, "orderId"), admin.id);
  refresh();
}

export async function dismissProblemAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  await dismissProblem(field(formData, "orderId"), admin.id);
  refresh();
}

export async function resolveNoShowAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin");
  const verdict = field(formData, "verdict") === "remove" ? "remove" : "keep";
  await resolveNoShow(field(formData, "noShowId"), admin.id, verdict);
  refresh();
}

export async function suspendMemberAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/members");
  await suspendMember(
    field(formData, "userId"),
    admin.id,
    field(formData, "reason") || "Suspended by an admin",
  );
  refresh();
}

export async function unsuspendMemberAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/members");
  await unsuspendMember(field(formData, "userId"), admin.id);
  refresh();
}
