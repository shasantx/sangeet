const CACHE_PREFIX = "sangeet-v2-";
const CACHE_NAME = `${CACHE_PREFIX}shell-4`;

const SHELL_URLS = [
  "/offline.html",
  "/manifest.json",
  "/icons/sangeet-icon.svg",
  "/icons/sangeet-maskable.svg",
  "/icons/sangeet-icon-192.png",
  "/brand/sangeet-logo.png"
];

const PRECACHE_ROUTES = ["/offline", "/home", "/library"];

function isCacheableResponse(response) {
  if (!response) return false;
  if (!response.ok || response.status !== 200) return false;
  if (response.type === "opaque" || response.type === "error") return false;
  const cc = (response.headers.get("cache-control") || "").toLowerCase();
  if (cc.includes("no-store") || cc.includes("private")) return false;
  return true;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all([
          Promise.allSettled(SHELL_URLS.map((u) => cache.add(u))),
          Promise.allSettled(
            PRECACHE_ROUTES.map(async (route) => {
              try {
                const res = await fetch(route, { credentials: "same-origin" });
                if (res.ok && res.status === 200) {
                  await cache.put(route, res.clone());
                }
              } catch {
                // Best-effort precache
              }
            })
          )
        ])
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authentication or download binary streams
  if (
    url.pathname.startsWith("/api/auth/") ||
    url.pathname.startsWith("/api/download/")
  ) {
    return;
  }

  // 1. Immutable Next.js static bundles, fonts, and brand icons: Cache-first
  //    Essential so the Next.js app hydrates & runs 100% offline.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/brand/") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const network = await fetch(request);
          if (network && network.ok && network.status === 200) {
            cache.put(request, network.clone()).catch(() => {});
          }
          return network;
        } catch {
          return new Response("", { status: 504 });
        }
      })
    );
    return;
  }

  // 2. Read-only music API requests: Network-first with cached fallback for home
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((network) => {
          if (
            url.pathname === "/api/music/home" &&
            isCacheableResponse(network)
          ) {
            const clone = network.clone();
            caches
              .open(CACHE_NAME)
              .then((c) => c.put(request, clone))
              .catch(() => {});
          }
          return network;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response(
            JSON.stringify({
              offline: true,
              tracks: [],
              shelves: [],
              error: "Offline mode — connect to internet for online music."
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" }
            }
          );
        })
    );
    return;
  }

  // 3. Page navigations: Network-first, cache on success, serve cached app offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((network) => {
          if (
            network &&
            network.ok &&
            network.status === 200 &&
            !url.pathname.startsWith("/auth")
          ) {
            const clone1 = network.clone();
            const clone2 = network.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => {
                cache.put(request, clone1).catch(() => {});
                if (url.pathname !== "/") {
                  cache.put(url.pathname, clone2).catch(() => {});
                }
              })
              .catch(() => {});
          }
          return network;
        })
        .catch(async () => {
          const pagesCache = await caches.open(CACHE_NAME);
          if (!url.pathname.startsWith("/auth")) {
            if (url.pathname === "/" || url.pathname === "/home") {
              const offlineApp = await pagesCache.match("/offline");
              if (offlineApp) return offlineApp;
            }
            const exact = await pagesCache.match(request);
            if (exact) return exact;
            const byPath = await pagesCache.match(url.pathname);
            if (byPath) return byPath;
            const offlineApp = await pagesCache.match("/offline");
            if (offlineApp) return offlineApp;
            const homeApp = await pagesCache.match("/home");
            if (homeApp) return homeApp;
          }
          return (
            (await caches.match("/offline.html")) ||
            new Response("Offline", { status: 503 })
          );
        })
    );
    return;
  }

  // 4. Next.js RSC client-side navigation & other same-origin GETs: Network-first with cache fallback
  const isRsc =
    request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRsc) {
    event.respondWith(
      fetch(request)
        .then((network) => {
          if (network && network.ok && network.status === 200) {
            const clone = network.clone();
            caches
              .open(CACHE_NAME)
              .then((c) => c.put(request, clone))
              .catch(() => {});
          }
          return network;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return new Response("", { status: 503 });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (isCacheableResponse(cached)) return cached;
      return fetch(request).catch(() => new Response("", { status: 504 }));
    })
  );
});
