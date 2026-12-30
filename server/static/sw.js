// Cache only public UI assets. Keep tokens, messages and API responses out.
const version = "myear-public-v20";
const paths = [
  "/",
  "/my-ear.svg",
  "/app.js",
  "/guide.js",
  "/mitra.css",
  "/camera.js",
  "/wellness.js",
  "/practice.js",
  "/sessions.js",
  "/subtitles.js",
  "/signs.js",
  "/translate.js",
  "/isl.js",
  "/words.json",
  "/visit.js",
  "/motion.js",
  "/style.css",
  "/hindi.json",
  "/friends.webp",
  "/clinic.webp",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(version).then((c) => c.addAll(paths))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith("myear-public-") && n !== version)
            .map((n) => caches.delete(n)),
        ),
      ),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !paths.includes(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(url.pathname)),
  );
});
