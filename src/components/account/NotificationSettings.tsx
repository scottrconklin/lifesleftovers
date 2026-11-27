import { saveNotificationSettings } from "@/app/account/notifications-actions";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notifications";

/**
 * Which notifications go where. Nudges (outbid, ending soon, pickup reminders) can be turned off
 * on either channel; receipts always email, with push optional (Decisions log, Nov 27).
 */
export function NotificationSettings({
  choices,
}: {
  choices: Partial<Record<NotificationKind, { email: boolean; push: boolean }>>;
}) {
  const kinds = Object.keys(NOTIFICATION_KINDS) as NotificationKind[];
  return (
    <form action={saveNotificationSettings} className="flex flex-col gap-3">
      <table className="w-full text-left text-[15px] text-brand-navy">
        <thead>
          <tr className="text-sm text-brand-ink-muted">
            <th scope="col" className="py-1 font-semibold">
              Tell me about
            </th>
            <th scope="col" className="w-16 py-1 text-center font-semibold">
              Email
            </th>
            <th scope="col" className="w-16 py-1 text-center font-semibold">
              Push
            </th>
          </tr>
        </thead>
        <tbody>
          {kinds.map((kind) => {
            const meta = NOTIFICATION_KINDS[kind];
            const choice = choices[kind] ?? { email: true, push: true };
            return (
              <tr key={kind} className="border-t border-brand-line">
                <th scope="row" className="py-2 pr-2 font-normal">
                  {meta.label}
                </th>
                <td className="text-center">
                  {meta.receipt ? (
                    <span className="text-xs text-brand-ink-muted">Always</span>
                  ) : (
                    <input
                      type="checkbox"
                      name={`${kind}:email`}
                      defaultChecked={choice.email}
                      aria-label={`${meta.label} by email`}
                      className="size-5 accent-brand-navy"
                    />
                  )}
                </td>
                <td className="text-center">
                  <input
                    type="checkbox"
                    name={`${kind}:push`}
                    defaultChecked={choice.push}
                    aria-label={`${meta.label} by push`}
                    className="size-5 accent-brand-navy"
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <SubmitButton pendingLabel="Saving…" variant="outline" className="self-start bg-white">
        Save notification settings
      </SubmitButton>
    </form>
  );
}
