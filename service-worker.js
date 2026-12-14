
const CACHE_NAME = "dailytrack-pwa-v5";

const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./auth.js",
  "./push-notifications.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon.svg"
];

// Install and cache the app shell
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

// Activate and remove outdated app caches
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(cacheNames =>
      Promise.all(
        cacheNames
          .filter(name =>
            name.startsWith("dailytrack-pwa-") &&
            name !== CACHE_NAME
          )
          .map(name => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

// Handle app requests safely
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Never cache authentication or API requests
  if (
    url.pathname.includes("/auth/") ||
    url.pathname.includes("/rest/") ||
    url.pathname.includes("/functions/")
  ) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();

          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
          });
        }

        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);

        if (cached) return cached;

        if (request.mode === "navigate") {
          return caches.match("./index.html");
        }

        return new Response("You are offline.", {
          status: 503,
          headers: {
            "Content-Type": "text/plain"
          }
        });
      })
  );
});

// Receive push notifications
self.addEventListener("push", event => {
  event.waitUntil((async () => {
    let data = {};

    if (event.data) {
      const raw = event.data.text();

      try {
        data = JSON.parse(raw);
      } catch (error) {
        data = {
          title: "DailyTrack",
          body: raw
        };
      }
    }

    if (!data || typeof data !== "object") {
      data = {};
    }

    const title = data.title || "DailyTrack Reminder";

    const options = {
      body: data.body || "You have an upcoming routine.",
      icon: "./icons/icon-192.png",
      badge: "./icons/icon-192.png",

      // Request normal audible notifications
      silent: false,

      // Request vibration on supported devices
      vibrate: [200, 100, 200],

      // Allow a repeated reminder to alert again
      tag: data.tag || `dailytrack-${Date.now()}`,
      renotify: true,

      data: {
        url: data.url || "./"
      }
    };

    await self.registration.showNotification(title, options);
  })());
});

// Open DailyTrack when a notification is tapped
self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil((async () => {
    const target = new URL(
      event.notification.data?.url || "./",
      self.registration.scope
    );

    const scope = new URL(self.registration.scope);

    // Only allow navigation within DailyTrack
    if (
      target.origin !== scope.origin ||
      !target.pathname.startsWith(scope.pathname)
    ) {
      return;
    }

    const windows = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true
    });

    for (const client of windows) {
      const clientUrl = new URL(client.url);

      if (
        clientUrl.origin === scope.origin &&
        clientUrl.pathname.startsWith(scope.pathname)
      ) {
        await client.navigate(target.href);
        return client.focus();
      }
    }

    return self.clients.openWindow(target.href);
  })());
});
