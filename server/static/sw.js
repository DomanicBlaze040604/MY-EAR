// Cache only public UI assets. Keep tokens, messages and API responses out.
const version = "myear-public-v28";
const paths = [
  "/",
  "/my-ear.svg",
  "/app.webmanifest",
  "/app.js",
  "/progress.js",
  "/social-plus.js",
  "/editor.js",
  "/social.js",
  "/guide.js",
  "/mitra.css",
  "/camera.js",
  "/wellness.js",
  "/practice.js",
  "/sessions.js",
  "/subtitles.js",
  "/signs.js",
  "/translate.js",
  "/live.js",
  "/sequence.js",
  "/conversation.js",
  "/sentences.json",
  "/isl.js",
  "/words.json",
  "/visit.js",
  "/motion.js",
  "/style.css",
  "/hindi.json",
  "/friends.webp",
  "/clinic.webp",
];
// Pin only public models and the MediaPipe runtime actually used by this device.
// Bump the cache key alongside changes to the files pinned in prepare.py.
const visionVersion = "myear-vision-0.10.21-1";
const visionAssets = new Set([
  "/fingers.json",
  ...["pose.task", "gesture.task", "vision_bundle.mjs", "vision_wasm_internal.js",
    "vision_wasm_internal.wasm", "vision_wasm_nosimd_internal.js",
    "vision_wasm_nosimd_internal.wasm"].map(file => "/vendor/dist/" + file)
]);
async function visionResponse(request, event) {
  const cache = await caches.open(visionVersion);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.status === 200 && response.type === "basic" && !response.redirected)
    event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
  return response;
}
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
      ).then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === "GET" && url.origin === self.location.origin &&
      !url.search && !event.request.headers.has("Range") && visionAssets.has(url.pathname)) {
    event.respondWith(visionResponse(event.request, event).catch(() => fetch(event.request)));
    return;
  }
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
self.addEventListener("push",event=>{
  event.waitUntil(self.registration.showNotification("MY-EAR",{
    body:"You have new activity. Open Social to check your messages, groups and updates.",
    tag:"myear-social",icon:"/my-ear.png"
  }));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/#social"));
});
