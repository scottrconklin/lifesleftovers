import "server-only";
import type postgres from "postgres";
import { getSql } from "@/db/client";

/** Record an admin action (ids and a short note only; never personal details). */
export async function recordAdminAction(
  input: {
    adminId: string;
    action: string;
    targetType: string;
    targetId: string;
    note?: string | null;
  },
  tx?: postgres.TransactionSql,
): Promise<void> {
  const sql = tx ?? getSql();
  await sql`
    insert into public.admin_actions (admin_id, action, target_type, target_id, note)
    values (${input.adminId}, ${input.action}, ${input.targetType}, ${input.targetId},
      ${input.note?.trim().slice(0, 500) || null})`;
}

export type AdminActionRow = {
  action: string;
  note: string | null;
  createdAt: Date;
  adminName: string | null;
};

export async function actionsFor(targetType: string, targetId: string): Promise<AdminActionRow[]> {
  const rows = await getSql()<
    { action: string; note: string | null; created_at: Date; admin_name: string | null }[]
  >`
    select a.action, a.note, a.created_at, u.display_name as admin_name
    from public.admin_actions a left join public.users u on u.id = a.admin_id
    where a.target_type = ${targetType} and a.target_id = ${targetId}
    order by a.created_at desc limit 50`;
  return rows.map((r) => ({
    action: r.action,
    note: r.note,
    createdAt: r.created_at,
    adminName: r.admin_name,
  }));
}
