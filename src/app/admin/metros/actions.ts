"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  areaFormSchema,
  deleteArea,
  metroFormSchema,
  saveArea,
  saveMetro,
} from "@/server/admin/metros";
import { requireAdmin } from "@/server/auth/session";

export type AdminFormState = { ok: boolean; message: string } | null;

const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Check the form.";

/** Create (no metroId) or update a metro. A new one opens its page. */
export async function saveMetroAction(
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const admin = await requireAdmin("/admin/metros");
  const metroId = String(formData.get("metroId") ?? "") || null;
  const parsed = metroFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error.issues) };
  const result = await saveMetro(metroId, parsed.data, admin.id);
  if (!result.ok) return { ok: false, message: result.message };
  if (!metroId) redirect(`/admin/metros/${result.id}`);
  refresh();
  return { ok: true, message: "Saved. Zip codes are mapped again." };
}

export async function saveAreaAction(
  _prev: AdminFormState,
  formData: FormData,
): Promise<AdminFormState> {
  const admin = await requireAdmin("/admin/metros");
  const metroId = String(formData.get("metroId") ?? "");
  const areaId = String(formData.get("areaId") ?? "") || null;
  const parsed = areaFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error.issues) };
  const result = await saveArea(metroId, areaId, parsed.data, admin.id);
  if (!result.ok) return { ok: false, message: result.message };
  refresh();
  return { ok: true, message: areaId ? "Area saved." : "Area added." };
}

export async function deleteAreaAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/metros");
  await deleteArea(
    String(formData.get("metroId") ?? ""),
    String(formData.get("areaId") ?? ""),
    admin.id,
  );
  refresh();
}
