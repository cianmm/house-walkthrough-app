// Keeps a copy of the page on the phone, so that it opens at once and without a signal.
// With a signal the page itself is always asked for afresh, so an update shows the next time it is opened. Its script and pictures are fetched only when they have changed.
// Each version is kept whole, under the number in the page (app.js?v=...). An older one goes only once the newer one is complete.
const FILES = v => ['app.js?v=' + v, 'pine.jpg', 'manifest.webmanifest', 'icon-180.png'], FONTS = 'house-fonts', version = html => (html.match(/app\.js\?v=(\w+)/) || [])[1], fresh = u => fetch(u, { cache: 'no-cache' });
const whole = async () => { const l = (await caches.keys()).filter(k => /^house-v/.test(k)); for (const k of l.reverse()) { const c = await caches.open(k); if (await c.match('./')) return c; } };
async function keep(page) { // page: a fresh copy of index.html
  const v = version(await page.clone().text()); if (!v) return; const name = 'house-v' + v, c = await caches.open(name); if (await c.match('./')) return;
  await Promise.all(FILES(v).map(async f => { if (await c.match(f)) return; const r = await fresh(f); if (!r.ok) throw Error(f); await c.put(f, r); })); await c.put('./', page); // the page goes in last: that marks it complete
  for (const k of await caches.keys()) if (/^house-v/.test(k) && k !== name) await caches.delete(k);
}
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, Error('slow')))]);
async function open(e) {
  const asked = fresh('./').then(r => { if (!r.ok) throw Error(r.status); return r; }), kept = asked.then(r => keep(r.clone())).catch(() => { }); e.waitUntil(kept); const old = await whole();
  try { return await (old ? within(asked, 2500) : asked); } catch (x) { if (old) return old.match('./'); throw x; }
}
async function file(e) { const u = new URL(e.request.url), c = await whole(), hit = c && await c.match(e.request, { ignoreVary: true }) || u.search && await caches.match(e.request, { ignoreVary: true }); return hit || fetch(e.request); }
async function font(e) { const c = await caches.open(FONTS), hit = await c.match(e.request, { ignoreVary: true }); if (hit) return hit; const r = await fetch(e.request); if (r.ok || r.type === 'opaque') e.waitUntil(c.put(e.request, r.clone())); return r; }
addEventListener('install', e => { skipWaiting(); e.waitUntil(fresh('./').then(keep)); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return; const u = new URL(e.request.url);
  if (/^fonts\.g(oogleapis|static)\.com$/.test(u.hostname)) e.respondWith(font(e)); else if (u.origin === location.origin && u.href.startsWith(registration.scope)) e.respondWith(e.request.mode === 'navigate' ? open(e) : file(e));
});
