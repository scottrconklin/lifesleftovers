/* Life's Leftovers service worker: web push only (SPEC "Notifications"). */

self.addEventListener("push", (event) => {
  let message = { title: "Life's Leftovers", body: "", url: "/" };
  try {
    message = { ...message, ...event.data.json() };
  } catch {
    // A push with no JSON still shows something sensible.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.body,
      icon: "/icon.svg",
      badge: "/icon.svg",
      data: { url: message.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url === url);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
