"use server";

import { refresh } from "next/cache";
import { dismissFlag, FLAG_SIGNALS, type FlagSignal } from "@/server/admin/flags";
import { requireAdmin } from "@/server/auth/session";

export async function dismissFlagAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin("/admin/flags");
  const signal = String(formData.get("signal") ?? "");
  if (!(signal in FLAG_SIGNALS)) return;
  await dismissFlag(String(formData.get("userId") ?? ""), signal as FlagSignal, admin.id);
  refresh();
}
