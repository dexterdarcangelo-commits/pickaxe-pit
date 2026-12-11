// Pickaxe Pit service worker: lets the game open with no internet once it has loaded once.
// Network first, so a new version shows up as soon as you are online; the cached copy is the fallback.
const CACHE = 'pickaxe-pit-v3';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'js/core.js', 'js/world-extras.js', 'js/pick-tools.js', 'js/rocks.js', 'js/sound.js', 'js/fossils.js', 'js/fossil-skeletons.js', 'js/fossil-plaques.js', 'js/fossil-wall.js', 'js/fractures.js', 'js/pouch.js', 'js/input.js', 'js/workshop.js', 'js/museum.js', 'js/sorting.js', 'js/geodes.js', 'js/geode-shell.js', 'js/simulation.js', 'js/power-tools.js', 'js/render.js', 'js/shop-draw.js', 'js/hazards.js', 'js/loop.js', 'js/meta.js', 'js/minecart.js', 'js/test-hooks.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })
      .then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
