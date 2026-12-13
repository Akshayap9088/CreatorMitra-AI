const CACHE_NAME = "creatormitra-shell-v14";
const APP_SHELL = ["/", "/manifest.webmanifest", "/make-reel.webmanifest", "/icons/icon.svg"];
const isAsset = (url) => url.origin === self.location.origin &&
  url.pathname.startsWith("/assets/") && /\.(js|css|woff2?|wasm)$/.test(url.pathname);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    const index = await (await cache.match("/")).text();
    const assets = [...new Set([...index.matchAll(/(?:href|src)="([^"<>]+)"/g)]
      .map((match) => new URL(match[1], self.location.origin)).filter(isAsset).map((url) => url.href))];
    await cache.addAll(assets);
    // Cache the speech engine on setup so the first recording can be made offline.
    const scripts = await Promise.all(assets.filter((asset) => new URL(asset).pathname.endsWith(".js"))
      .map(async (asset) => (await cache.match(asset)).text()));
    const speechAssets = scripts.flatMap((source) =>
      [...source.matchAll(/\/assets\/(?:speech\.worker-[\w-]+\.js|espeak-ng-[\w-]+\.wasm)/g)].map(([path]) => path));
    await cache.addAll([...new Set(speechAssets)]);
    const styles = assets.filter((asset) => new URL(asset).pathname.endsWith(".css"));
    const fonts = (await Promise.all(styles.map(async (asset) => {
      const css = await (await cache.match(asset, { ignoreVary: true })).text();
      return [...css.matchAll(/url\(["']?([^)"']+\.woff2?)["']?\)/g)]
        .map((match) => new URL(match[1], asset)).filter(isAsset).map((url) => url.href);
    }))).flat();
    await cache.addAll([...new Set(fonts)]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("creatormitra-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await (await caches.open(CACHE_NAME)).match("/", { ignoreVary: true });
        if (!cached) throw new Error("Offline app shell was not found in cache.");
        return cached;
      }),
    );
    return;
  }

  if (APP_SHELL.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
      (await cache.match(url.pathname)) ?? fetch(request)));
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached =
          (await cache.match(request, { ignoreSearch: true, ignoreVary: true })) ??
          (await cache.match(url.pathname, { ignoreSearch: true, ignoreVary: true }));
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok) {
            await cache.put(request, response.clone());
          }
          return response;
        } catch (error) {
          const fallback =
            (await cache.match(url.pathname, { ignoreSearch: true, ignoreVary: true })) ?? cached;
          if (fallback) return fallback;
          throw error;
        }
      }),
    );
  }
});
