"use strict";
// Part of Pickaxe Pit. All js/ files share one global scope, loaded in the order index.html lists them. See CLAUDE.md.
// ---------- v62: play-time stats, optional anonymous analytics, the first-time tutorial, settings ----------
// Play-time stats are always kept on this device (Settings shows them). Nothing is sent anywhere unless ANALYTICS_KEY is
// set to an Aptabase app key. Then a few anonymous events go out: no name, no device or ad ID, no save data. Each launch
// gets a random session id that is never stored, so two sessions can't be linked. Players can switch it off in Settings.
const ANALYTICS_KEY = ''; // Aptabase app key, like 'A-EU-1234567890' or 'A-US-1234567890'. Empty: nothing is ever sent.
const PRIVACY_URL = 'https://github.com/dexterdarcangelo-commits/pickaxe-pit/blob/main/PRIVACY.md';
const STATS_KEY = 'pickaxe-pit-stats', OUTBOX_KEY = 'pickaxe-pit-outbox';
const GAME_VER = (document.getElementById('ver') || {}).textContent || '';
const ANA_URL = (() => { const m = /^A-(EU|US)-\w+$/.exec(ANALYTICS_KEY); return m ? `https://${m[1].toLowerCase()}.aptabase.com/api/v0/event` : ''; })();
const isNative = () => { try { return !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()); } catch (e) { return false; } };
const PLATFORM = isNative() ? (Capacitor.getPlatform ? Capacitor.getPlatform() : 'app') : (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches ? 'pwa' : 'web');
// counted as test data (kept apart in the dashboard): a local copy, or anyone with the dev panel open
const isDebug = () => { if (location.protocol === 'file:') return true; if (!isNative() && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return true; try { return localStorage.getItem('pickaxe-pit-dev') === '1'; } catch (e) { return false; } };
// local calendar day number, so "came back the next day" follows the player's own midnight
const dayNo = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const psNew = (() => { try { return !localStorage.getItem(STATS_KEY); } catch (e) { return false; } })();
const ps = (() => { try { const s = JSON.parse(localStorage.getItem(STATS_KEY) || 'null'); if (s && typeof s === 'object' && Number.isFinite(s.first)) return s; } catch (e) { } return null; })()
  || { first: Date.now(), days: [], sessions: 0, total: 0, longest: 0, recent: [], maxDepth: 1, optOut: false };
for (const k of ['days', 'recent']) if (!Array.isArray(ps[k])) ps[k] = [];
for (const k of ['sessions', 'total', 'longest']) if (!Number.isFinite(ps[k])) ps[k] = 0;
function psSave() { if (wiping) return; try { localStorage.setItem(STATS_KEY, JSON.stringify(ps)); } catch (e) { } }
let outbox = (() => { try { const o = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); return Array.isArray(o) ? o.slice(-100) : []; } catch (e) { return []; } })();
function obSave() { if (wiping) return; try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox)); } catch (e) { } }
const sess = { id: '', start: 0, on: false };
function track(name, props) {
  if (!ANA_URL || ps.optOut) return;
  outbox.push({ n: name, p: Object.assign({ platform: PLATFORM }, props || {}), t: new Date().toISOString(), s: sess.id || 'x', d: isDebug() });
  if (outbox.length > 100) outbox.splice(0, outbox.length - 100); // offline for a long time: keep the newest
  obSave(); flush();
}
const evBody = ev => JSON.stringify({ timestamp: ev.t, sessionId: ev.s, eventName: ev.n,
  systemProps: { locale: navigator.language || '', isDebug: !!ev.d, appVersion: GAME_VER, sdkVersion: 'pickaxe-pit@1' }, props: ev.p });
let flushing = false;
async function flush() { // one at a time, and an event leaves the outbox only once the server took it (or refused it outright)
  if (flushing || !ANA_URL || ps.optOut || !outbox.length || navigator.onLine === false) return;
  flushing = true;
  try {
    for (let k = 0; k < 25 && outbox.length; k++) {
      const r = await fetch(ANA_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'App-Key': ANALYTICS_KEY }, body: evBody(outbox[0]), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
      if (r.status === 429 || r.status >= 500) break; // try again later
      outbox.shift(); obSave();
    }
  } catch (e) { } finally { flushing = false; }
}
function flushNow() { // the app is going away: send what's queued in one go, without waiting for answers
  if (!ANA_URL || ps.optOut || !outbox.length || navigator.onLine === false) return;
  const send = outbox.splice(flushing ? 1 : 0, 10); obSave(); // the first one may already be on its way
  for (const ev of send) try { fetch(ANA_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'App-Key': ANALYTICS_KEY }, body: evBody(ev), credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(() => { }); } catch (e) { }
}
const bucket = (v, edges, names) => { for (let k = 0; k < edges.length; k++) if (v < edges[k]) return names[k]; return names[names.length - 1]; };
// a session is one stretch of play with the game on screen; it ends when the game is hidden (home button, screen off)
function sessBegin() {
  if (sess.on) return;
  if (ps.open && Number.isFinite(ps.open.start) && Number.isFinite(ps.open.last)) sessClose((ps.open.last - ps.open.start) / 1000, ps.open.n); // the app was killed without saying so
  sess.id = String(Math.floor(Date.now() / 1000)) + String(Math.floor(Math.random() * 1e8)).padStart(8, '0');
  sess.start = Date.now(); sess.on = true; ps.sessions++;
  ps.open = { start: sess.start, last: sess.start, n: ps.sessions };
  const d = Math.max(0, dayNo(Date.now()) - dayNo(ps.first));
  if (!ps.days.includes(d)) { ps.days.push(d); if (ps.days.length > 400) ps.days.shift();
    // "day N since first play": day 1 / day first_open is next-day return, day 7 / first_open is week return
    track('day_active', { day: d <= 14 ? String(d) : bucket(d, [31, 61], ['15-30', '31-60', '61+']) }); }
  psSave(); flush();
}
function sessClose(sec, n) {
  sec = Math.min(sec, 4 * 3600); // a phone left on with the screen awake doesn't count for more than 4 hours
  ps.open = null;
  if (!(sec >= 2)) return;
  ps.total += sec; ps.longest = Math.max(ps.longest, sec); ps.recent.push(Math.round(sec)); if (ps.recent.length > 20) ps.recent.shift();
  track('session', { seconds: Math.round(sec), length: bucket(sec, [60, 180, 600, 1800], ['<1 min', '1-3 min', '3-10 min', '10-30 min', '30+ min']),
    session: bucket(n || ps.sessions, [2, 3, 4, 6, 11], ['1st', '2nd', '3rd', '4-5', '6-10', '11+']), depth: String(depth) });
}
function sessEnd() {
  if (!sess.on) return;
  sess.on = false; sessClose((Date.now() - sess.start) / 1000, ps.sessions); psSave(); flushNow();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sessEnd(); else sessBegin(); });
addEventListener('pagehide', sessEnd);
addEventListener('online', () => flush());
setInterval(() => { if (sess.on && ps.open) { ps.open.last = Date.now(); psSave(); } }, 15000);
if (psNew) psSave();
if (document.visibilityState !== 'hidden') sessBegin();
if (psNew) { track('first_open', { kind: save.sells || save.coins || (save.depth || 1) > 1 ? 'update' : 'new' }); flush(); }

const fmtDur = sec => { sec = Math.round(sec); if (sec < 60) return `${sec} s`; const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
function statsText() {
  const live = sess.on ? (Date.now() - sess.start) / 1000 : 0, n = ps.sessions, tot = ps.total + live, days = ps.days.length;
  const first = new Date(ps.first).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const back = k => ps.days.some(d => d >= k) ? (ps.days.includes(k) ? 'yes' : 'later') : (Math.max(0, dayNo(Date.now()) - dayNo(ps.first)) > k ? 'no' : 'not yet');
  return `Days played: ${days} (since ${first}) · Sessions: ${n} · Total: ${fmtDur(tot)}<br>Average session: ${fmtDur(n ? tot / n : 0)} · Longest: ${fmtDur(Math.max(ps.longest, live))} · This one: ${fmtDur(live)}<br>`
    + `Came back the next day: ${back(1)} · on day 7: ${back(7)}`
    + (ANA_URL ? `<br><span style="opacity:.7">Anonymous stats: ${ps.optOut ? 'off' : 'on'}${outbox.length ? `, ${outbox.length} waiting to send` : ''}${isDebug() ? ' (marked as test data)' : ''}</span>` : '');
}

// ---------- the first-time tutorial ----------
// Six short steps that walk through one trip: break rock, bag it, carry the pouch to the shop, set it on the counter,
// sell, open Upgrades. One line of text at the top, a pixel arrow at the thing to touch, and Skip at any time.
// Shown once (save.tut); players who already have progress never see it. Replay from Settings.
const TUT = [
  { id: 'swing', text: 'Drag <b>anywhere</b> to swing at the rock wall. Break some rock loose.', done: () => broken - tut.b0 >= 4 },
  { id: 'grab', text: 'Touch loose rocks to grab them, then drop them in your <b>pouch</b>.', done: () => bag.count >= 3, prog: () => ` (${Math.min(3, bag.count)}/3)` },
  { id: 'carry', text: 'Drag the pouch to the <b>left edge</b> to carry it to the shop.', done: () => camTarget < 0 && bag.cen.x < 0 },
  { id: 'counter', text: 'Set the pouch down on the <b>counter</b>.', done: () => { const q = shop.quote; return !!(q && (q.total || q.gem || q.ruby)); } },
  { id: 'sell', text: 'Tap the <b>sign</b> to sell. Gold pays the most.', done: () => (save.sells || 0) > tut.s0 },
  { id: 'upgrade', text: 'Spend your coins in <b>Upgrades</b>. Better tools dig faster.', done: () => tree.open },
];
const tut = { on: false, i: 0, b0: 0, s0: 0, txt: '', fin: 0, finT: 0, face: 0, faceT: 0 };
const tutEl = document.getElementById('tut'), tutT = document.getElementById('tutT'), tutN = document.getElementById('tutN'), tutSkipEl = document.getElementById('tutSkip');
function tutText() {
  const S = TUT[tut.i], away = tut.i >= 2 && tut.i <= 4 && bag.cen.x >= 0 && (tut.i > 2 || camTarget < 0); // the pouch got left behind in the mine
  if (away) return camTarget < 0 ? 'Your pouch is still in the mine. Go back and drag it to the <b>left edge</b>.' : 'Drag the pouch to the <b>left edge</b> to carry it to the shop.';
  return S.text + (S.prog ? S.prog() : '');
}
function tutShow(pop) {
  const t = tutText(); if (t === tut.txt && !pop) return; tut.txt = t;
  tutT.innerHTML = t; tutN.textContent = `${tut.i + 1}/${TUT.length}`; tutSkipEl.hidden = false; tutEl.hidden = false;
  if (pop) { tutEl.classList.remove('pop'); void tutEl.offsetWidth; tutEl.classList.add('pop'); }
  storeBtn.classList.toggle('tutGlow', TUT[tut.i].id === 'upgrade');
  navEl.classList.toggle('tutGlow', tut.i >= 2 && tut.i <= 4 && camTarget < 0 && bag.cen.x >= 0);
}
function tutStart() {
  tut.on = true; tut.i = 0; tut.b0 = broken; tut.s0 = save.sells || 0; tut.fin = 0; tut.txt = '';
  hintEl.style.display = 'none'; camTarget = 0; tutShow(true); track('tutorial', { step: 'start', result: 'start' });
}
function tutEnd(how) {
  tut.on = false; storeBtn.classList.remove('tutGlow'); navEl.classList.remove('tutGlow');
  save.tut = how; persist();
  if (how === 'done') { tut.fin = 1; } else tutEl.hidden = true;
}
function tutStep(dt) {
  if (depth > (ps.maxDepth || 1)) { ps.maxDepth = depth; psSave(); track('depth', { depth: String(depth) }); }
  if (tut.fin) { // the last word, once the upgrades screen is closed again
    if (tut.fin === 1 && !tree.open) { tut.fin = 2; tut.finT = 6; tutT.innerHTML = 'That’s a trip! Deeper walls hide <b>gems</b>, <b>geodes</b> and <b>fossils</b>.'; tutN.textContent = ''; tutSkipEl.hidden = true; tutEl.hidden = false; tutEl.classList.remove('pop'); void tutEl.offsetWidth; tutEl.classList.add('pop'); }
    if (tut.fin === 2 && (tut.finT -= dt) <= 0) { tut.fin = 0; tutEl.hidden = true; }
    return;
  }
  if (!tut.on) return;
  const S = TUT[tut.i];
  if (S.done()) {
    track('tutorial', { step: S.id, result: 'done' });
    sfx('tink', 1, 0.05); buzz(15);
    if (++tut.i >= TUT.length) { tutEnd('done'); return; }
    tutShow(true);
  } else tutShow(false);
}
function pxDown(x, y, col, ol) { // a pixel arrow pointing down, tip at (x, y)
  const P = 2, cells = [];
  for (let j = 0; j < 6; j++) for (let i = -j; i <= j; i++) cells.push([i, -j]);
  for (let j = 6; j < 11; j++) for (let i = -1; i <= 1; i++) cells.push([i, -j]);
  x = Math.round(x / 2) * 2; y = Math.round(y / 2) * 2;
  ctx.fillStyle = ol; for (const [i, j] of cells) ctx.fillRect(x + i * P - P, y + j * P - P, P * 3, P * 3);
  for (const [i, j] of cells) { ctx.fillStyle = i < 0 ? '#fffbe6' : col; ctx.fillRect(x + i * P, y + j * P, P, P); }
}
function tutDraw() {
  if (!tut.on || depthSlide) return;
  const id = TUT[tut.i].id, p = 0.5 + 0.5 * Math.sin(tNow * 5), bob = Math.round(p * 3) * 2, col = p > 0.5 ? '#ffe08a' : '#f3b54a', ol = '#5a3208';
  const label = (t, x, y, al) => { ctx.font = '700 14px "Pixelify Sans", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = al; ctx.fillStyle = '#ffd37a'; pxText(ctx, t, x, y); ctx.textAlign = 'left'; };
  const inShop = bag.cen.x < 0;
  if (tut.i >= 2 && tut.i <= 4 && !inShop) { // carry the pouch over
    if (camTarget === 0) { if (!bagFull()) { const x = camX + 14 - bob, y = Math.round(Math.min(bag.cen.y - 50, H * 0.6) / 2) * 2; pxArrow(x, y, -1, col, ol); label('Shop', x + 38, y + 1, 'left'); } }
    return;
  }
  if (id === 'swing') {
    if ((tut.faceT -= 1 / 60) <= 0) { tut.faceT = 0.5; const y = H * 0.45; let x = 0; while (x < W && !solidPx(x, y)) x += 4; tut.face = x; }
    if (tut.face > 60 && tut.face < W) { const x = tut.face - 10 + bob, y = Math.round(H * 0.45 / 2) * 2; pxArrow(x, y, 1, col, ol); label('Rock wall', x - 38, y + 1, 'right'); }
  } else if (id === 'grab' && bag.bbox) pxDown(bag.mouth.x, bag.bbox.y0 - 14 - bob, col, ol);
  else if (id === 'counter' && camTarget < 0) pxDown((shop.benchX0 + shop.benchX1) / 2 * CS + 70, shop.benchRow * CS - 8 - bob, col, ol);
  else if (id === 'sell' && camTarget < 0 && shop.bubble) { const b = shop.bubble; pxDown((b.x0 + b.x1) / 2, b.y0 - 6 - bob, col, ol); }
}
tutSkipEl.addEventListener('click', () => { track('tutorial', { step: TUT[tut.i] ? TUT[tut.i].id : 'end', result: 'skip' }); tutEnd('skip'); hintEl.style.display = ''; sfx('click', 1, 0.05); });
{ // first start: a short welcome card, then the steps
  const intro = document.getElementById('intro');
  document.getElementById('introPriv').innerHTML = ANA_URL
    ? `No accounts, no ads. Anonymous play-time numbers help make the game better; switch them off any time in Settings (the sign in the shop). <a href="${PRIVACY_URL}" target="_blank" rel="noopener noreferrer">Privacy</a>`
    : `No accounts, no ads, and nothing about you is collected. <a href="${PRIVACY_URL}" target="_blank" rel="noopener noreferrer">Privacy</a>`;
  const close = () => { intro.hidden = true; };
  document.getElementById('introGo').addEventListener('click', () => { audioInit(); sfx('click', 1, 0.05); close(); tutStart(); });
  document.getElementById('introSkip').addEventListener('click', () => { sfx('click', 1, 0.05); close(); hintEl.style.display = ''; save.tut = 'skip'; persist(); track('tutorial', { step: 'intro', result: 'skip' }); });
  if (!save.tut) {
    // anyone who already has progress knows how it works
    if ((save.sells || 0) > 0 || save.coins > 0 || (save.depth || 1) > 1 || save.owned.length > 1) { save.tut = 'old'; persist(); }
    else setTimeout(() => { if (!save.tut && !tut.on) { intro.hidden = false; hintEl.style.display = 'none'; document.getElementById('introGo').focus(); } }, 400);
  }
}

// ---------- settings: a wooden sign hanging in the shop opens them ----------
const setg = { open: false };
function drawSetSign() {
  const w = 96, h = 30, x0 = Math.round((-SW + 24) / 2) * 2, y0 = Math.round(Math.max(56, H * 0.17) / 2) * 2, R = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
  const sw = Math.round(Math.sin(tNow * 1.3) * 1); // a slow sway, one pixel
  for (let y = 0; y < y0 - 2; y += 6) { R(x0 + 12 + sw, y, 2, 4, '#5c4a38'); R(x0 + w - 14 + sw, y, 2, 4, '#5c4a38'); } // chains
  const X = x0 + sw;
  R(X - 2, y0 - 2, w + 4, h + 4, '#170d07'); R(X, y0, w, h, '#6d4325'); R(X, y0, w, 2, '#9a6a3e'); R(X, y0 + h - 2, w, 2, '#4a2b14');
  R(X, y0 + 10, w, 2, '#5f3a1f'); R(X, y0 + 20, w, 2, '#5f3a1f'); // planks
  R(X + 4, y0 + 4, 2, 2, '#c8a060'); R(X + w - 6, y0 + 4, 2, 2, '#c8a060'); R(X + 4, y0 + h - 6, 2, 2, '#c8a060'); R(X + w - 6, y0 + h - 6, 2, 2, '#c8a060'); // nails
  // a pixel gear
  const gx = X + 17, gy = y0 + h / 2, a0 = tNow * 0.8;
  ctx.fillStyle = '#d8cbb0'; for (let k = 0; k < 8; k++) { const a = a0 + k * Math.PI / 4; ctx.fillRect(Math.round((gx + Math.cos(a) * 8 - 2) / 2) * 2, Math.round((gy + Math.sin(a) * 8 - 2) / 2) * 2, 4, 4); }
  ctx.beginPath(); ctx.arc(gx, gy, 6.5, 0, Math.PI * 2); ctx.fill(); R(gx - 2, gy - 2, 4, 4, '#4a2b14');
  ctx.font = '700 11px "Pixelify Sans", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffe2a0'; pxText(ctx, 'SETTINGS', X + 30, y0 + h / 2 + 1, '#2a1606', 2);
  ctx.textBaseline = 'alphabetic';
  shop.setBox = { x0: x0 - 8, x1: x0 + w + 8, y0: 0, y1: y0 + h + 10 };
}
function setgUi() {
  const $ = id => document.getElementById(id); if (!$('setg')) return;
  const on = (el, v, a = 'On', b = 'Off') => { el.textContent = v ? a : b; el.classList.toggle('on', !!v); };
  on($('sSnd'), sfxOn); on($('sVib'), save.vib !== false);
  $('sGfx').textContent = gfx.mode === 'auto' ? `Auto (${GFX_NAME[gfx.lv]})` : gfx.mode;
  $('sGfxInfo').textContent = (gfx.mode === 'auto' ? 'Picks for your phone. Now: ' : '') + ['Light rays, glow, floating dust, sharpest', 'Fewer rays and particles', 'No rays or glow, fastest'][gfx.lv];
  $('sAnaRow').hidden = !ANA_URL; on($('sAna'), !ps.optOut);
  $('sStats').innerHTML = statsText();
  $('sPriv').innerHTML = (ANA_URL
    ? 'No accounts, no ads, no personal data. With the switch on, the game sends anonymous numbers: how long each play lasts, which day since you started, tutorial steps and the deepest depth, plus the game version, platform and language. No name, no device ID, no location. Your save never leaves this device. '
    : 'No accounts, no ads, and the game sends nothing anywhere. Your save stays on this device. ') + `<a href="${PRIVACY_URL}" target="_blank" rel="noopener noreferrer">Full privacy note</a>`;
  $('sVer').textContent = `Pickaxe Pit ${GAME_VER}`;
}
let setgTick = 0;
function setgOpen() { setg.open = true; document.getElementById('setg').hidden = false; setgUi(); sfx('click', 1, 0.05); document.getElementById('sOk').focus(); clearInterval(setgTick); setgTick = setInterval(() => { if (setg.open) document.getElementById('sStats').innerHTML = statsText(); }, 1000); }
function setgClose() { setg.open = false; document.getElementById('setg').hidden = true; clearInterval(setgTick); const w = document.getElementById('sWipe'); w.classList.remove('armed'); w.textContent = 'Delete'; }
// wipe the save (and the local play stats) and start over. The privacy choice is kept.
function wipeAll() {
  wiping = true;
  try { for (const k of [SAVE_KEY, SAVE_BAK, STATS_KEY, OUTBOX_KEY]) localStorage.removeItem(k); if (ps.optOut) localStorage.setItem(STATS_KEY, JSON.stringify({ first: Date.now(), days: [], sessions: 0, total: 0, longest: 0, recent: [], maxDepth: 1, optOut: true })); } catch (e) { }
  location.reload();
}
{
  const $ = id => document.getElementById(id);
  $('setg').addEventListener('click', e => { if (e.target.id === 'setg') setgClose(); });
  $('sOk').addEventListener('click', () => { sfx('click', 1, 0.05); setgClose(); });
  $('sSnd').addEventListener('click', () => { window.toggleSound(); setgUi(); });
  $('sVib').addEventListener('click', () => { save.vib = save.vib === false; persist(); buzz(25); sfx('click', 1, 0.05); setgUi(); });
  $('sGfx').addEventListener('click', () => { gfxCycle(); sfx('click', 1, 0.05); setgUi(); });
  $('sAna').addEventListener('click', () => { if (!ps.optOut) track('analytics', { choice: 'off' }); /* sent straight away: track flushes */ ps.optOut = !ps.optOut; if (ps.optOut) { outbox = []; obSave(); } psSave(); sfx('click', 1, 0.05); setgUi(); });
  $('sTut').addEventListener('click', () => { setgClose(); save.tut = null; persist(); hintEl.style.display = 'none'; tutStart(); });
  let armT = 0; const wb2 = $('sWipe');
  wb2.addEventListener('click', () => {
    if (wb2.classList.contains('armed')) { wipeAll(); return; }
    wb2.classList.add('armed'); wb2.textContent = 'Tap again'; sfx('clang', 0.3, 0.1); clearTimeout(armT);
    armT = setTimeout(() => { wb2.classList.remove('armed'); wb2.textContent = 'Delete'; }, 3000);
  });
}

// ---------- v63: the story goal ----------
// A storm wrecked the town museum. The curator asks you to dig its skeletons back up. The rock gets older the deeper you
// dig, one era at a time, and each era's wing of the museum reopens once all its skeletons are whole.
// One short line says what to do next. It drops in once, when it changes, then tucks into the coin plate at the
// bottom (a little flag shows it's there); tap the plate to see it again. Nothing else stays on screen.
function goalNow() {
  const bought = save.owned.length > 1 || Object.keys(save.lv).some(k => save.lv[k] > 0);
  if (!(save.sells > 0)) return { id: 'sell', text: 'Fill your pouch and sell it at the stall' };
  if (!bought) return { id: 'buy', text: 'Buy your first upgrade in the shop' };
  if (!PIECES.some(P => save.bones[P.id])) return { id: 'bone', story: true, text: 'Find a buried bone. Pale rock gives it away' };
  const E = eraOfDepth(depth), sp = eraSpecies(depth), done = sp.filter(spDone).length;
  if (done < sp.length) {
    const cur = siteOpen(depth) ? siteSpecies(depth) : sp.find(q => !spDone(q)), have = cur.P.filter(P => save.bones[P.id]).length, cd = siteDepth(cur);
    return { id: 'wing-' + E.name + '-' + cur.id, text: `Rebuild the ${E.name} wing: ${done} of ${sp.length} skeletons`,
      sub: !siteOpen(depth) ? (cd > depth ? `Its next bone is in ${placeName(cd)}: dig on down` : `Its next bone is back in ${placeName(cd)}: ride there from the map in the shop`) : have ? `This skeleton: ${have} of ${cur.P.length} pieces` : 'Its next skeleton is somewhere in these walls', k: have / cur.P.length };
  }
  const nx = ERAS.find(N => N.from > depth && !SPECIES.filter(q => N.ids.includes(q.id)).every(spDone));
  if (nx) return { id: 'dig-' + nx.name, text: `${E.name} wing reopened! Ride the mine cart on to the ${nx.name}` };
  const left = ERAS.find(N => !SPECIES.filter(q => N.ids.includes(q.id)).every(spDone));
  if (left) { const d = SITES.findIndex(g => g.some(P => !save.bones[P.id])) + 1; return { id: 'back-' + left.name, text: `Ride back to ${placeName(d)}: the ${left.name} wing still has gaps`, sub: 'The map in the shop shows which depths still hold bones' }; }
  return { id: 'end', text: 'Every wing is open. Dig for better bones and rarer gems' };
}
const goal = { cur: null, t: 0, hideT: 0, pending: false };
// ---------- v64: the curator's dig map (and the lift) ----------
// A side view of the dig on old parchment: the town and the museum at the top, then your route down through the rock,
// one stop per depth, switching back and forth in three rows. Each depth is the dig site of one skeleton, and the
// bands behind the stops are its era's rock. Depths you've reached are inked in; a little bone by a stop means that
// depth still holds bones. Below the deepest you've been the map is still torn away. Tap a depth you've reached and
// take the lift there (the lift is in the shop, so the map opens from there).
const mapS = { open: false, sel: 0, page: 0, stops: [], raf: 0, cv: null };
save.deep = Math.max(save.deep || 1, save.depth || 1, (typeof ps !== 'undefined' && ps.maxDepth) || 1);
const mapDeep = () => Math.max(save.deep || 1, depth);
// v64: about 230 depths now, so the map is a book of pages, 36 depths (three rows) to a page
const MAP_ROW = 12, MAP_PAGE = 36, MAP_PAGES = () => Math.ceil(Math.max(SITE_N, mapDeep() + 1) / MAP_PAGE);
const ERA_INK = ['#c9b48a', '#b9a07a', '#c7a774', '#b49a72', '#a98f68', '#bfa070', '#b0916a', '#a68866', '#b89a6c'];
function mapBone(R, x, y, col) { R(x, y + 1, 7, 1, col); R(x, y, 2, 3, col); R(x + 5, y, 2, 3, col); } // a tiny bone, 7 x 3
function mapDraw() {
  const cv = mapS.cv || (mapS.cv = document.getElementById('mapCv')), w = Math.floor(innerWidth / 2), h = Math.floor(innerHeight / 2);
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'), R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  const deep = mapDeep(), N = MAP_PAGE, rowsN = 3, P0 = mapS.page * MAP_PAGE, D1 = P0 + 1, D9 = P0 + N;
  R(0, 0, w, h, '#120c08');
  const m = 6, px0 = m, py0 = m, pw = w - 2 * m, ph = h - 2 * m - 26; // room at the bottom for the info line
  for (let y = py0; y < py0 + ph; y++) { const e0 = Math.floor(hash(y, 3) * 3), e1 = Math.floor(hash(y, 4) * 3); R(px0 + e0, y, pw - e0 - e1, 1, (y + Math.floor(hash(y, 9) * 2)) % 7 ? '#d8c296' : '#cdb586'); }
  for (let k = 0; k < 700; k++) R(px0 + hash(k, 11) * pw, py0 + hash(k, 12) * ph, 1, 1, hash(k, 13) > 0.5 ? '#c4a978' : '#e4d2aa');
  // where each stop goes: three rows that switch back, under the town
  const top = py0 + Math.max(40, ph * 0.26), rowH = (py0 + ph - 6 - top) / rowsN, xL = px0 + pw * 0.08, xR = px0 + pw * 0.95, dx = (xR - xL) / (MAP_ROW - 1);
  const pos = d => { const r = Math.floor((d - D1) / MAP_ROW), k = (d - D1) % MAP_ROW; return { x: r % 2 === 0 ? xL + k * dx : xR - k * dx, y: top + rowH * (r + 0.55), r }; };
  mapS.stops = [];
  // the rock: one block of era colour behind each stop; torn away below where you've been
  for (let d = D1; d <= D9; d++) {
    const p = pos(d), E = eraOfDepth(d), e = ERAS.indexOf(E), x0 = p.x - dx / 2, y0 = top + rowH * p.r + 2, hid = d > deep + 1;
    for (let y = Math.floor(y0); y < y0 + rowH - 4; y++) for (let x = Math.floor(x0); x < x0 + dx; x++) {
      if (hid) { if ((x + y) % 4 === 0 && hash(x, y) > 0.5) R(x, y, 1, 1, '#a89070'); continue; }
      if ((x * 3 + y * 5 + e) % 11 === 0) R(x, y, 1, 1, '#8a6c44'); else if ((x + y) % 2 === 0) R(x, y, 1, 1, ERA_INK[e % ERA_INK.length]);
    }
    if (d > D1 && eraOfDepth(d - 1) !== E && !hid && pos(d - 1).r === p.r) { const ex = p.r % 2 === 0 ? x0 : x0 + dx; for (let y = y0; y < y0 + rowH - 4; y += 2) R(ex, y, 1, 1, '#5a4024'); } // an inked line where the era changes
  }
  // the torn edge
  if (deep + 2 >= D1 && deep + 2 <= D9) { const p = pos(deep + 2), ex = p.r % 2 === 0 ? p.x - dx / 2 : p.x + dx / 2, y0 = top + rowH * p.r;
    for (let y = y0; y < y0 + rowH; y += 2) { const j = (hash(y, 21) - 0.5) * 6; R(ex + j, y, 2, 2, '#5a4024'); R(ex + j + (p.r % 2 ? -2 : 2), y + 1, 2, 2, '#efe0bc'); }
    for (let r = p.r + 1; r < rowsN; r++) { const y = top + rowH * r; for (let x = xL - dx / 2; x < xR + dx / 2; x += 2) R(x, y + (hash(x, r) - 0.5) * 4, 2, 2, '#9c8460'); } }
  // the ground, and the town with its museum (on the first page; later pages say where they carry on from)
  R(px0 + 3, top - 2, pw - 6, 2, '#5a4024');
  const mx = px0 + 14, my = top - 2; if (P0) { c.textBaseline = 'top'; c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#5a4024'; c.fillText(`from ${placeName(P0)} \u2193`, mx, my - 14); } else { R(mx, my - 16, 46, 16, '#7a5a34'); R(mx - 2, my - 20, 50, 4, '#5a4024'); for (let k = 0; k < 5; k++) R(mx + 3 + k * 9, my - 14, 3, 13, '#efe0bc');
  c.fillStyle = '#5a4024'; c.beginPath(); c.moveTo(mx - 4, my - 20); c.lineTo(mx + 23, my - 30); c.lineTo(mx + 50, my - 20); c.fill(); }
  c.textBaseline = 'top'; c.font = '700 12px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#3a2812'; c.fillText("The curator's dig map", px0 + pw * 0.36, py0 + 8); c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.fillText(`page ${mapS.page + 1} of ${MAP_PAGES()}`, px0 + pw * 0.36, py0 + 24);
  const lbl = (t, x, y, col) => { c.font = '8px "Pixelify Sans", system-ui, sans-serif'; const wd = c.measureText(t).width; R(x - 2, y - 1, wd + 4, 10, '#e4d2aa'); R(x - 2, y + 9, wd + 4, 1, '#a88a5c'); c.fillStyle = col; c.fillText(t, x, y); };
  // era names over the first stop of each era (and again where an era runs on into the next row)
  for (let d = D1; d <= D9; d++) { const p = pos(d), E = eraOfDepth(d); if (d > D1 && eraOfDepth(d - 1) === E && pos(d - 1).r === p.r) continue;
    const hid = d > deep + 1; if (hid && (d > deep + 1 + MAP_ROW || ERAS.indexOf(E) > ERAS.indexOf(eraOfDepth(deep)) + 1)) continue; // only the next unknown era is hinted
    const t = hid ? '? ? ?' : E.name; c.font = '8px "Pixelify Sans", system-ui, sans-serif'; const tw = c.measureText(t).width;
    lbl(t, p.r % 2 === 0 ? p.x - dx * 0.45 : Math.min(p.x + dx * 0.45, xR + dx * 0.45) - tw, top + rowH * p.r + 3, hid ? '#8a7050' : '#3a2812'); }
  // the dotted route, from the museum down through every stop you've reached
  const dot = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(L / 3)); for (let k = 0; k <= n; k++) if (k % 2 === 0) R(a.x + (b.x - a.x) * k / n - 1, a.y + (b.y - a.y) * k / n - 1, 2, 2, '#9a2a1a'); };
  { let prev = { x: mx + 23, y: my }; for (let d = D1; d <= Math.min(D9, deep + 1); d++) { const p = pos(d); if (d > D1 && pos(d - 1).r !== p.r) { const q = { x: prev.x + (p.r % 2 ? 1 : -1) * dx * 0.35, y: (prev.y + p.y) / 2 }; dot(prev, q); dot(q, p); } else dot(prev, p); prev = p; } }
  // the stops
  for (let d = D1; d <= D9; d++) {
    const p = pos(d), x = Math.round(p.x), y = Math.round(p.y), sp = siteSpecies(d), reached = d <= deep, next = d === deep + 1;
    mapS.stops.push({ d, x, y, r: dx / 2 });
    if (!reached && !next) { R(x - 2, y - 2, 5, 5, '#b8a07a'); continue; }
    const done = sp && !siteOpen(d); // every bone at this depth found
    R(x - 5, y - 5, 11, 11, '#3a2812'); R(x - 4, y - 4, 9, 9, !reached ? '#efe0bc' : done ? '#5a4024' : sp ? '#9a2a1a' : '#8a7a68');
    if (reached && done && siteFull(d)) { R(x - 5, y - 5, 11, 11, '#e8b830'); R(x - 4, y - 4, 9, 9, '#a87010'); } // gold: Complete, every bone at 100%
    if (reached && done) { R(x - 3, y, 2, 2, '#efe0bc'); R(x - 1, y + 2, 2, 2, '#efe0bc'); R(x + 1, y - 2, 2, 4, '#efe0bc'); R(x + 3, y - 4, 1, 2, '#efe0bc'); } // a tick: nothing left to find here
    if (reached && sp && !done) { const have = sp.P.filter(P => save.bones[P.id]).length; R(x - 5, y + 7, 11, 2, '#c8b088'); R(x - 5, y + 7, Math.round(11 * have / sp.P.length), 2, '#3a2812'); }
    if (reached && siteOpen(d)) mapBone(R, x - 3, y - 1, Math.sin(tNow * 3 + d) > 0 ? '#fff6dc' : '#e8c8a0'); // a bone: this depth still holds bones
    c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = reached ? '#3a2812' : '#8a7050'; c.textAlign = 'center'; c.fillText(String(layerOf(d)), x, y + 10 + (reached && sp && !done ? 2 : 0)); c.textAlign = 'left';
    if (d === depth) { c.strokeStyle = '#9a2a1a'; c.lineWidth = 1; c.beginPath(); c.arc(x + 0.5, y + 0.5, 8 + Math.sin(tNow * 4), 0, 6.283); c.stroke(); }
    if (d === mapS.sel) { c.strokeStyle = '#1e5a8a'; c.lineWidth = 2; c.strokeRect(x - 8, y - 8, 17, 17); }
  }
  c.textBaseline = 'alphabetic';
}
function mapInfo() {
  const d = mapS.sel, el = document.getElementById('mapTxt'), go = document.getElementById('mapGo'), deep = mapDeep();
  if (!d) { el.innerHTML = 'Tap a layer. A <b>bone</b> on a stop means that layer still holds bones.'; go.hidden = true; return; }
  const g = sitePieces(d), sp = g.length ? g[0].sp : null, E = eraOfDepth(d), here = g.filter(P => save.bones[P.id]).length, have = sp ? sp.P.filter(P => save.bones[P.id]).length : 0;
  const what = !sp ? 'No bones here' : `${g.length > 1 ? g.length + ' bones' : 'A bone'} here, ${here} found${here ? `, kept ${Math.round(siteWorn(d) * 100)}%` : ''}${spDone(sp) ? ` (${sp.name}, complete)` : ` (mystery skeleton: ${have} of ${sp.P.length} pieces)`}${siteFull(d) ? ' &middot; <b>Complete</b>: every bone here is at 100%' : ''}`;
  el.innerHTML = `<b>${d > deep + 1 && !cartCan(d) ? 'Not reached yet' : placeName(d)}</b> &middot; ${d > deep ? (cartCan(d) ? 'the cart can take you there' : 'dig down to reach it') : what}`;
  // v65: a depth whose bones are all found can be redone: its same bones come back, to dig better copies
  const redo = d <= deep && sp && !siteOpen(d) && !siteFull(d) && save.redo !== d; // Complete layers have nothing left to redo
  go.hidden = (d > deep && !cartCan(d)) || (d === depth && !redo); go.dataset.redo = redo ? '1' : '';
  go.textContent = redo ? (d === depth ? 'Redo this layer' : `Redo ${placeName(d)}`) : `Ride to ${placeName(d)}`;
}
function mapLoop() { if (!mapS.open) return; mapDraw(); mapS.raf = setTimeout(mapLoop, 100); }
// the cart (from a finished era) can also take you to the first layer of the next era
const cartCan = d => mapS.cart && nextEra(depth) && d === nextEra(depth).from;
function mapOpen(fromCart) { if (!W) return; mapS.open = true; mapS.cart = !!fromCart; mapS.sel = fromCart && nextEra(depth) ? nextEra(depth).from : depth; mapS.page = Math.floor((mapS.sel - 1) / MAP_PAGE); document.getElementById('mapv').hidden = false; mapInfo(); mapLoop(); sfx('click', 1, 0.05); }
function mapClose(riding) { if (mapS.cart && !riding) cartUnload(); mapS.cart = false; mapS.open = false; document.getElementById('mapv').hidden = true; clearTimeout(mapS.raf); }
// v65: the way between depths is a short ride in a mine cart (rideTo in minecart.js); redo brings the bones back
function liftTo(d, redo) {
  if (!W || depthSlide || ride.on || d < 1 || (d > mapDeep() && !cartCan(d)) || (d === depth && !redo)) return false;
  mapClose(true); track('lift', { d, redo: redo ? 1 : 0 });
  if (redo) { save.redo = d; persist(); }
  rideTo(d, redo);
  return true;
}
{ const cv = document.getElementById('mapCv');
  cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
    let best = null, bd = 1e9; for (const s of mapS.stops) { const dd = Math.hypot(s.x - x, s.y - y); if (dd < bd) { bd = dd; best = s; } }
    if (best && bd < Math.max(12, best.r)) { mapS.sel = best.d; mapInfo(); sfx('tick', 1, 0.02); } });
  document.getElementById('mapX').addEventListener('click', () => { mapClose(); sfx('click', 1, 0.05); });
  document.getElementById('mapGo').addEventListener('click', e => liftTo(mapS.sel, !!e.currentTarget.dataset.redo));
  const turn = k => { const n = clamp(mapS.page + k, 0, MAP_PAGES() - 1); if (n === mapS.page) return; mapS.page = n; sfx('tick', 1, 0.02); };
  document.getElementById('mapPrev').addEventListener('click', () => turn(-1)); document.getElementById('mapNext').addEventListener('click', () => turn(1));
  document.getElementById('mapBtn').addEventListener('click', () => mapOpen());
  document.getElementById('devMap').addEventListener('click', () => { setgClose(); mapOpen(); }); }
function goalBusy() { return !document.getElementById('toolTip').hidden || mapS.open || ride.on || tut.on || !document.getElementById('intro').hidden || setg.open || tree.open || mu.open || so.open || gd.open || wb.open || !!depthSlide || !W; }
function goalShow(g, auto) {
  const el = document.getElementById('goal'); g = g || goalNow(); goal.cur = g;
  document.getElementById('goalK').textContent = g.story && auto ? 'The museum needs you' : 'Next goal';
  document.getElementById('goalT').textContent = g.text;
  document.getElementById('goalS').textContent = g.story && auto ? 'A storm wrecked the town museum. The curator needs its skeletons dug back up.' : (g.sub || '');
  const bar = document.getElementById('goalBar'); bar.hidden = g.k === undefined; if (g.k !== undefined) bar.firstChild.style.width = Math.round(g.k * 100) + '%';
  el.classList.remove('out', 'in'); el.style.transform = ''; el.hidden = false; void el.offsetWidth; el.classList.add('in');
  hintEl.style.visibility = 'hidden';
  clearTimeout(goal.hideT); goal.hideT = setTimeout(goalHide, g.story && auto ? 7000 : auto ? 4500 : 3500);
  if (auto) sfx('tink', 1, 0.2);
}
function goalHide() {
  const el = document.getElementById('goal'); if (el.hidden) return;
  // it flies down into the coin plate, so you know where it went
  const a = el.getBoundingClientRect(), b = document.getElementById('goalFlag').getBoundingClientRect();
  el.classList.remove('in'); el.classList.add('out');
  el.style.transform = `translate(calc(-50% + ${(b.left + b.width / 2) - (a.left + a.width / 2)}px), ${(b.top + b.height / 2) - (a.top + a.height / 2)}px) scale(.15)`;
  setTimeout(() => { el.hidden = true; el.classList.remove('out'); el.style.transform = ''; hintEl.style.visibility = ''; const f = document.getElementById('goalFlag'); f.classList.remove('ping'); void f.offsetWidth; f.classList.add('ping'); }, 460);
}
// once a second: has the goal changed since you last saw it? (saved, so each goal drops in once, ever)
setInterval(() => {
  if (!W || typeof save === 'undefined') return;
  const g = goalNow(); if (g.id === save.goalSeen) { goal.cur = g; return; }
  if (goalBusy() || camTarget < 0 && g.id !== 'buy') return; // wait for a quiet moment in the mine (the shop for "buy")
  const first = !save.goalSeen; save.goalSeen = g.id; persist(); goalShow(first && g.id !== 'sell' && g.id !== 'buy' ? Object.assign({ story: true }, g) : g, true); track('goal', { id: g.id.split('-')[0] });
}, 1000);
// a tap on the coin plate brings the goal back. The plate lets touches through (you can start a drag anywhere, even
// there), so a short, still tap on it is spotted here instead of with a click on the plate.
{ let tp = null; const onPlate = e => { const r = document.getElementById('coins').getBoundingClientRect(); return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6; };
  addEventListener('pointerdown', e => { tp = e.target === cvs && onPlate(e) ? { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId } : null; }, true);
  addEventListener('pointerup', e => { if (!tp || e.pointerId !== tp.id) return; const q = tp; tp = null;
    if (performance.now() - q.t > 350 || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 10 || !onPlate(e)) return;
    const el = document.getElementById('goal'); if (!el.hidden && !el.classList.contains('out')) goalHide(); else goalShow(null, false); sfx('click', 1, 0.05); }, true); }
document.getElementById('goal').addEventListener('click', () => goalHide());
document.getElementById('goal').addEventListener('pointerdown', e => e.stopPropagation());

// test hooks

// ---------- v67: dynamite is bought at the stall, a stick at a time, up to what the belt carries ----------
function dynBtnShow() {
  const el = document.getElementById('dynBtn'), n = save.dynamite || 0, mx = dynMax();
  el.textContent = n >= mx ? `Dynamite ${n}/${mx} · belt full` : `Buy dynamite ${n}/${mx} · ${DYN_PRICE}`;
  el.disabled = n >= mx || save.coins < DYN_PRICE;
}
document.getElementById('dynBtn').addEventListener('click', () => {
  audioInit();
  if ((save.dynamite || 0) >= dynMax() || save.coins < DYN_PRICE) { sfx('clang', 0.15, 0.2); dynBtnShow(); return; }
  save.coins -= DYN_PRICE; save.dynamite = (save.dynamite || 0) + 1; persist(); updateHud(); buzz(15); sfx('buy', 1, 0.05); dynBtnShow();
});

// ---------- v67: how each tool works, the first time you hold it ----------
// The tools have rules you can't see by looking (the pick charges by spinning, glows with heat, its flat side cracks
// dark rock...). The first time a tool is in your hand, in a quiet moment, a card says how it works.
const TOOL_TIPS = {
  fist: ['Fists', ['Quick jabs into plain grey stone knock chips loose.', 'Fists can\'t break gold or dark rock: save up for the chisel in Upgrades.']],
  chisel: ['Chisel', ['It points itself at the wall. Ram it in: the harder the ram, the more breaks off.', 'Chiselled gold drops its nugget more often than smashed gold, and the chisel works round bones without breaking them.', 'Twist a second finger round the first to turn it.']],
  shovel: ['Shovel', ['Slide the blade under loose rocks to scoop them up.', 'Hold it over the pouch opening and they slide in.']],
  pick: ['Pickaxe', ['Swing it hard into the wall.', 'Spin it a full turn to charge it, then strike for a big blast.', 'Hits heat it up. While it glows, its flat side cracks dark rock.', 'Some strikes start a crack: hit the crack again to split off a big piece.']],
  drill: ['Drill', ['Push it into rock and it bores straight in, dark rock too.', 'It heats up, fastest in dark rock. Ease off before the red line and let it cool.', 'Twist a second finger to turn it.']],
  vacuum: ['Vacuum', ['Hold the nozzle near loose rocks and they go up the hose into the pouch.', 'Dip it in water to suck the pit dry.', 'While you own it, loose gold and gems near the pouch roll in by themselves.']]
};
function toolTipShow(k) {
  const T = TOOL_TIPS[k]; if (!T) return;
  save.toolTips = save.toolTips || {}; save.toolTips[k] = 1; persist();
  document.getElementById('ttT').textContent = T[0];
  const ul = document.createElement('ul'); for (const line of T[1]) { const li = document.createElement('li'); li.textContent = line; ul.appendChild(li); }
  const b = document.getElementById('ttB'); b.innerHTML = ''; b.appendChild(ul);
  document.getElementById('toolTip').hidden = false; pickPtr = null; pick.held = false; document.getElementById('ttOk').focus();
}
document.getElementById('ttOk').addEventListener('click', () => { audioInit(); sfx('click', 1, 0.05); document.getElementById('toolTip').hidden = true; });
setInterval(() => {
  if (!W || typeof save === 'undefined' || !save.tut || goalBusy() || camTarget < 0 || dyn.mode) return;
  const k = pick.tool; if (TOOL_TIPS[k] && !(save.toolTips || {})[k]) toolTipShow(k);
}, 800);
// v67: money paid back for upgrades that were merged away (the sieve, the magnet, the canary and dowsing rod)
if (save.refund67) setTimeout(() => { const r = save.refund67; delete save.refund67; persist();
  popups.push({ x: camX + W / 2, y: H * 0.3, text: `Upgrades changed: ${r.c} coins${r.e ? `, ${r.e} emerald${r.e > 1 ? 's' : ''}` : ''}${r.r ? `, ${r.r} rub${r.r > 1 ? 'ies' : 'y'}` : ''} paid back`, t: 0, big: true, life: 5 }); }, 2500);
