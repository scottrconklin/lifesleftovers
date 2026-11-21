"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { newMessagesAction, sendMessageAction, type ChatMessageDto } from "@/app/orders/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { clockTime } from "@/lib/countdown";
import { isOrderMessagePing } from "@/lib/realtime";
import { formatShortDate, localDate } from "@/lib/time";
import { realtimeClient } from "@/lib/client/use-live-auction";

/** Merge new messages in, oldest first, without duplicates. */
function merge(current: ChatMessageDto[], incoming: ChatMessageDto[]): ChatMessageDto[] {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id),
  );
}

/**
 * The conversation. New messages arrive live (a text-free ping, then a server fetch that checks
 * who's asking), with a slow poll as a backup. Times are in the metro's zone.
 */
export function ChatThread({
  orderId,
  otherName,
  open,
  initial,
  maxLength,
  pollSeconds,
  timeZone,
}: {
  orderId: string;
  otherName: string;
  open: boolean;
  initial: ChatMessageDto[];
  maxLength: number;
  pollSeconds: number;
  timeZone: string;
}) {
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, startSending] = useTransition();
  const latest = useRef<string | null>(initial.at(-1)?.createdAt ?? null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    latest.current = messages.at(-1)?.createdAt ?? null;
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const fetchNew = useCallback(async () => {
    try {
      const incoming = await newMessagesAction(orderId, latest.current);
      setMessages((current) => merge(current, incoming));
    } catch {
      // Offline for a moment: the next ping or poll catches up.
    }
  }, [orderId]);

  useEffect(() => {
    const supabase = realtimeClient();
    const channel = supabase
      ?.channel(`order:${orderId}`)
      .on("broadcast", { event: "message" }, ({ payload }) => {
        if (isOrderMessagePing(payload) && payload.orderId === orderId) void fetchNew();
      })
      .subscribe();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void fetchNew();
    }, pollSeconds * 1000);
    return () => {
      window.clearInterval(timer);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [orderId, pollSeconds, fetchNew]);

  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body) return;
    startSending(async () => {
      const result = await sendMessageAction(orderId, body);
      if (result.ok) {
        setDraft("");
        setError(null);
        setMessages((current) => merge(current, [result.message]));
      } else {
        setError(result.error);
      }
    });
  }

  // A date line above the first message of each day.
  const days = messages.map((m) => localDate(new Date(m.createdAt), timeZone));
  return (
    <div className="flex flex-1 flex-col gap-3">
      <ol
        aria-label={`Messages with ${otherName}`}
        aria-live="polite"
        className="flex flex-col gap-2 rounded-xl bg-white p-3"
      >
        {messages.length === 0 ? (
          <li className="py-6 text-center text-sm text-brand-ink-muted">
            No messages yet. Say hi and sort out the pickup.
          </li>
        ) : null}
        {messages.map((m, i) => {
          const at = new Date(m.createdAt);
          const day = days[i]!;
          const showDay = i === 0 || day !== days[i - 1];
          return (
            <li key={m.id} className="flex flex-col">
              {showDay ? (
                <span className="my-1 self-center text-xs font-bold text-brand-ink-muted">
                  {formatShortDate(day)}
                </span>
              ) : null}
              <div
                className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] whitespace-pre-wrap ${
                  m.mine
                    ? "self-end bg-brand-navy text-white"
                    : "self-start bg-brand-sand text-brand-navy"
                }`}
                data-testid={m.mine ? "message-mine" : "message-theirs"}
              >
                <span className="sr-only">{m.mine ? "You: " : `${otherName}: `}</span>
                {m.body}
              </div>
              <span
                className={`mt-0.5 text-[11px] text-brand-ink-muted ${m.mine ? "self-end" : "self-start"}`}
              >
                {clockTime(at, timeZone)}
              </span>
            </li>
          );
        })}
        <div ref={bottom} />
      </ol>

      {open ? (
        <form onSubmit={send} className="flex flex-col gap-2">
          <Label htmlFor="message" className="sr-only">
            Message {otherName}
          </Label>
          <textarea
            id="message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={2}
            maxLength={maxLength}
            placeholder={`Message ${otherName}`}
            className="w-full resize-none rounded-[10px] border-[1.5px] border-brand-line-strong bg-white px-3 py-2.5 text-[15px] text-brand-navy outline-none focus-visible:border-brand-navy focus-visible:ring-3 focus-visible:ring-brand-navy/20"
          />
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          <Button type="submit" disabled={sending || !draft.trim()} className="self-end">
            {sending ? "Sending…" : "Send"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-brand-ink-muted">This chat is closed. You can still read it.</p>
      )}
    </div>
  );
}
