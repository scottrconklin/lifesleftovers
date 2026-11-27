"use client";

import { BellRing } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { removePushSubscription, savePushSubscription } from "@/app/account/notifications-actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { Button } from "@/components/ui/button";

type State = "unsupported" | "loading" | "off" | "on" | "blocked";

function urlBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Push on this device: registers the service worker, asks permission, and saves the
 * subscription. iPhones need the site added to the home screen first (Apple's rule).
 */
export function PushToggle({ vapidPublicKey }: { vapidPublicKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    // What this browser can do, and whether this device is already subscribed.
    async function detect(): Promise<State> {
      const supported =
        vapidPublicKey &&
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window;
      if (!supported) return "unsupported";
      if (Notification.permission === "denied") return "blocked";
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        return (await reg.pushManager.getSubscription()) ? "on" : "off";
      } catch {
        return "unsupported";
      }
    }
    void detect().then(setState);
  }, [vapidPublicKey]);

  function turnOn() {
    setError(null);
    start(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "blocked" : "off");
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw.js");
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToBytes(vapidPublicKey!),
        });
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        if (await savePushSubscription(json)) setState("on");
        else setError("That didn't work. Try again.");
      } catch {
        setError("Your browser didn't allow notifications here.");
      }
    });
  }

  function turnOff() {
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    });
  }

  if (state === "loading") return null;
  if (state === "unsupported") {
    return (
      <p className="text-sm text-brand-ink-muted">
        This browser can&apos;t show notifications. On an iPhone, add Life&apos;s Leftovers to your
        home screen (Share, then Add to Home Screen) and open it from there.
      </p>
    );
  }
  if (state === "blocked") {
    return (
      <p className="text-sm text-brand-ink-muted">
        Notifications are blocked for this site in your browser settings.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {state === "on" ? (
        <Button
          type="button"
          variant="outline"
          className="self-start bg-white"
          onClick={turnOff}
          disabled={pending}
        >
          Turn off notifications on this device
        </Button>
      ) : (
        <Button type="button" className="self-start" onClick={turnOn} disabled={pending}>
          <BellRing aria-hidden="true" />
          Turn on notifications on this device
        </Button>
      )}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
    </div>
  );
}
