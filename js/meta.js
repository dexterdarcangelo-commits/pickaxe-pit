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
    const cur = sp.find(q => !spDone(q)), have = cur.P.filter(P => save.bones[P.id]).length;
    return { id: 'wing-' + E.name + '-' + cur.id, text: `Rebuild the ${E.name} wing: ${done} of ${sp.length} skeletons`,
      sub: have ? `This skeleton: ${have} of ${cur.P.length} pieces` : 'Its next skeleton is somewhere in these walls', k: have / cur.P.length };
  }
  const nx = ERAS.find(N => N.from > depth && !SPECIES.filter(q => N.ids.includes(q.id)).every(spDone));
  if (nx) return { id: 'dig-' + nx.name, text: `${E.name} wing reopened! Dig down to depth ${nx.from} for ${nx.name} rock` };
  const left = ERAS.find(N => !SPECIES.filter(q => N.ids.includes(q.id)).every(spDone));
  if (left) return { id: 'back-' + left.name, text: `Go back up to depth ${left.from}: the ${left.name} wing still has gaps` };
  return { id: 'end', text: 'Every wing is open. Dig for better bones and rarer gems' };
}
const goal = { cur: null, t: 0, hideT: 0, pending: false };
// v63 (dev preview, not in the game yet): an idea for grandpa's map. A side view of the dig: the town and museum on
// top, the eras as tilted bands of rock, your route down as a dotted line with a stop for every depth. Each band shows
// its wing's skeletons; the bands you haven't reached are still torn away (map pieces would turn up in the walls).
function mapIdeaDraw() {
  const cv = document.getElementById('mapCv'), w = Math.floor(innerWidth / 2), h = Math.floor(innerHeight / 2);
  cv.width = w; cv.height = h; const c = cv.getContext('2d'), R = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  const deep = Math.max(depth, (typeof ps !== 'undefined' && ps.maxDepth) || 1), maxD = 13;
  R(0, 0, w, h, '#120c08');
  // parchment with torn edges
  const m = 6, px0 = m, py0 = m, pw = w - 2 * m, ph = h - 2 * m;
  for (let y = py0; y < py0 + ph; y++) { const e0 = Math.floor(hash(y, 3) * 3), e1 = Math.floor(hash(y, 4) * 3); R(px0 + e0, y, pw - e0 - e1, 1, (y + Math.floor(hash(y, 9) * 2)) % 7 ? '#d8c296' : '#cdb586'); }
  for (let k = 0; k < 900; k++) { const x = px0 + hash(k, 11) * pw, y = py0 + hash(k, 12) * ph; R(x, y, 1, 1, hash(k, 13) > 0.5 ? '#c4a978' : '#e4d2aa'); }
  // the route: from the town (top left) down to the deepest rock (bottom right)
  const A = { x: px0 + pw * 0.13, y: py0 + ph * 0.24 }, B = { x: px0 + pw * 0.93, y: py0 + ph * 0.9 }, ux = B.x - A.x, uy = B.y - A.y, L2 = ux * ux + uy * uy;
  const tOf = (x, y) => ((x - A.x) * ux + (y - A.y) * uy) / L2, dOf = t => 1 + t * (maxD - 1 + 0.99);
  // bands of rock, one per era, tilted across the route; inked edges; torn away beyond where you've been
  const inks = ['#b89a68', '#a88a5c', '#c2a674', '#b3956a', '#a48660', '#bc9e6c', '#ae9062', '#a08260', '#b69866'];
  const top = () => py0 + ph * 0.2;
  const lbl = (t, x, y, col) => { const wd = c.measureText(t).width; R(x - 2, y - 1, wd + 4, 10, '#e4d2aa'); R(x - 2, y + 9, wd + 4, 1, '#a88a5c'); c.fillStyle = col; c.fillText(t, x, y); };
  for (let y = Math.floor(top()); y < py0 + ph - 2; y++) for (let x = px0 + 3; x < px0 + pw - 3; x += 1) {
    const t = tOf(x, y), d = dOf(Math.max(0, Math.min(1, t))); let e = 0; for (let k = 0; k < ERAS.length; k++) if (d >= ERAS[k].from) e = k;
    const hidden = d > deep + 1.5;
    if (hidden) { if ((x + y) % 4 === 0 && hash(x, y) > 0.4) R(x, y, 1, 1, '#9c8460'); continue; }
    const edge = Math.abs(d - ERAS[e].from) < 0.04 && e > 0;
    if (edge) { R(x, y, 1, 1, '#5a4024'); continue; }
    if ((x * 3 + y * 5 + e) % 9 === 0) R(x, y, 1, 1, '#8a6c44'); else if ((x + y) % 2 === 0) R(x, y, 1, 1, inks[e]);
  }
  // the torn edge where the map is still missing
  { const tEdge = (deep + 1.5 - 1) / (maxD - 1 + 0.99); for (let k = 0; k < 160; k++) { const s = k / 160, nx = -uy, ny = ux, nl = Math.hypot(nx, ny), x = A.x + ux * tEdge + nx / nl * (s - 0.5) * pw * 1.6, y = A.y + uy * tEdge + ny / nl * (s - 0.5) * pw * 1.6 + (hash(k, 21) - 0.5) * 4; if (x > px0 && x < px0 + pw && y > top() && y < py0 + ph) { R(x, y, 2, 2, '#5a4024'); R(x + 2, y + 1, 2, 2, '#efe0bc'); } } }
  // the ground and the town: a little museum with a wing per era
  R(px0 + 3, top() - 1, pw - 6, 2, '#5a4024');
  const mx = A.x - 40, my = top() - 1; R(mx, my - 16, 46, 16, '#7a5a34'); R(mx - 2, my - 20, 50, 4, '#5a4024'); for (let k = 0; k < 5; k++) R(mx + 3 + k * 9, my - 14, 3, 13, '#efe0bc');
  c.fillStyle = '#5a4024'; c.beginPath(); c.moveTo(mx - 4, my - 20); c.lineTo(mx + 23, my - 30); c.lineTo(mx + 50, my - 20); c.fill();
  c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.textBaseline = 'top'; 
  c.font = '700 12px "Pixelify Sans", system-ui, sans-serif'; c.fillText("Grandpa's dig map", px0 + pw * 0.42, py0 + 8);
  c.font = '8px "Pixelify Sans", system-ui, sans-serif'; c.fillStyle = '#5a4024'; c.fillText('(an idea for the story, not in the game yet)', px0 + pw * 0.42, py0 + 22);
  // era names and their wings along the top of each band
  for (let k = 0; k < ERAS.length; k++) {
    const E = ERAS[k], d0 = E.from, d1 = k + 1 < ERAS.length ? ERAS[k + 1].from : maxD + 1, t = ((d0 + d1) / 2 - 1) / (maxD - 1 + 0.99), x = A.x + ux * t, y = A.y + uy * t;
    const sp = SPECIES.filter(q => E.ids.includes(q.id)), dn = sp.filter(spDone).length, known = d0 <= deep + 1;
    c.fillStyle = known ? '#3a2812' : '#8a7050'; c.font = '8px "Pixelify Sans", system-ui, sans-serif';
    const lx = x + 10, ly = y - 26;
    lbl(known ? E.name : '? ? ?', lx, ly, known ? '#3a2812' : '#8a7050');
    R(lx - 2, ly + 10, Math.min(sp.length, 11) * 6 + 3, 7, '#e4d2aa'); for (let j = 0; j < Math.min(sp.length, 11); j++) R(lx + j * 6, ly + 11, 4, 4, !known ? '#a89070' : j < dn ? '#3a2812' : '#c8b088');
  }
  // the dotted route and a stop for every depth: reached stops inked, the one you're at circled
  for (let k = 0; k <= 200; k++) { const t = k / 200, d = dOf(t); if (d > deep + 1.5) break; if (k % 4 < 2) R(A.x + ux * t - 1, A.y + uy * t - 1, 2, 2, '#9a2a1a'); }
  for (let d = 1; d <= maxD; d++) {
    const t = (d - 1 + 0.5) / (maxD - 1 + 0.99), x = A.x + ux * t, y = A.y + uy * t; if (d > deep + 1) break;
    R(x - 3, y - 3, 7, 7, '#3a2812'); R(x - 2, y - 2, 5, 5, d <= deep ? '#9a2a1a' : '#efe0bc');
    if (d === depth) { c.strokeStyle = '#9a2a1a'; c.lineWidth = 1; c.beginPath(); c.arc(x + 0.5, y + 0.5, 7 + Math.sin(tNow * 4), 0, 6.283); c.stroke(); lbl('you', x + 10, y - 4, '#9a2a1a'); }
  }
  c.fillStyle = '#5a4024'; c.font = '8px "Pixelify Sans", system-ui, sans-serif';
  lbl('Squares are skeletons (dark = done). Map pieces found in the walls fill in the deeper eras.', px0 + 10, py0 + ph - 14, '#5a4024');
}
{ let raf = 0; const loop = () => { if (document.getElementById('mapv').hidden) return; mapIdeaDraw(); raf = setTimeout(loop, 120); };
  document.getElementById('devMap').addEventListener('click', () => { setgClose(); document.getElementById('mapv').hidden = false; loop(); });
  document.getElementById('mapX').addEventListener('click', () => { document.getElementById('mapv').hidden = true; clearTimeout(raf); }); }
function goalBusy() { return tut.on || !document.getElementById('intro').hidden || setg.open || tree.open || mu.open || so.open || gd.open || fg.open || wb.open || !!depthSlide || !W; }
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
