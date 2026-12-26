import { FLIGHT, WINDS, WATCH, GAME_URL } from './config.js';
import { makeCourse, newFlight, stepFlight, distanceToTarget, rankOf, guideAt } from './sim.js';
import { createScene } from './scene.js';
import * as sound from './audio.js';
import { LANGS, t, setLang, getLang, detectLang, meters } from './i18n.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem('kikyu.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('kikyu.' + k, v); } catch {} },
};
const pc = matchMedia('(hover: hover) and (pointer: fine)').matches;
const mobile = !pc;
document.documentElement.classList.toggle('pc', pc);

// ---- 文言
let ready = false, result = null;
function paintText() {
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = t(e.dataset.t); });
  document.querySelectorAll('[data-label]').forEach((e) => e.setAttribute('aria-label', t(e.dataset.label)));
  document.title = [t('name'), t('sub')].filter(Boolean).join(': ');
  $('start').textContent = t(ready ? 'start' : 'loading');
  $('lang').value = getLang();
  $('table').innerHTML = [['bull', 1], ['gold', 5], ['silver', 15], ['ok', 30]]
    .map(([k, d]) => `<li class="${k}"><b>${t(k)}</b><span>≤ ${meters(d, 0)}</span></li>`).join('');
  paintResult();
}
function paintResult() {
  if (!result) return;
  $('rank').textContent = t(result.rank);
  $('distance').textContent = meters(result.d);
  $('result').className = `sheet ${result.rank}`;
}
$('lang').innerHTML = LANGS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('');
$('lang').onchange = (e) => { setLang(e.target.value); store.set('lang', getLang()); paintText(); };
setLang(detectLang());
paintText();

// ---- 状態
let mode = 'title'; // title → watch → fly → land
let windNo = 0, course = makeCourse(0), flight = newFlight(course);
let clock = 0, carry = 0, watchLeft = 0, teach = false, landTime = 0;
let novice = false; // まだ一度も成功していない人
let held = false, prev = { x: 0, y: 0, z: 0 };
const view = createScene($('view'), mobile);

const show = (id, on) => { $(id).hidden = !on; };
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;
  show('title', m === 'title');
  show('hud', m === 'watch' || m === 'fly');
  show('result', false);
}

// 大きな1行と、必要なら小さな補足
function say(big, small) {
  const text = [big && t(big), small && t(small)].filter(Boolean).join('\n');
  if ($('hint').textContent !== text) { $('hint').textContent = text; $('hint').classList.toggle('two', !!small); }
}

function begin(index = windNo) {
  windNo = index;
  course = makeCourse(index);
  flight = newFlight(course);
  prev = { x: 0, y: 0, z: 0 };
  clock = carry = 0;
  held = false;
  novice = !store.get('landed');
  result = null;
  teach = !store.get('taught');
  watchLeft = teach ? WATCH.first : WATCH.normal;
  setMode('watch');
  $('windNo').textContent = t('wind', { n: index + 1 });
  say('goal', 'watch');
  view.cut();
  document.activeElement?.blur?.();
}

function finish() {
  const d = distanceToTarget(flight);
  // 表示と判定が食い違わないよう、表示と同じ桁にしてから判定する
  const shown = Math.round(d * 10) / 10;
  result = { d: shown, rank: rankOf(shown) };
  mode = 'land';
  document.body.dataset.mode = 'land';
  landTime = 0;
  held = false;
  sound.setBurner(false);
  sound.land();
  if (result.rank !== 'miss') { setTimeout(sound.chime, 350); store.set('landed', '1'); }
  show('hud', false);
  paintResult();
}

// ---- 毎フレーム
let last = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // タイトルと結果は動きが少ないので、スマホでは半分の回数で描く
  const idle = mode === 'title' || (mode === 'land' && landTime > 2.5);
  if (mobile && idle && now - last < 30) return;
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(raw, 0.1);

  if (mode === 'watch' || mode === 'fly') {
    // 描くのが追いつかない端末だけ、細かさを下げる
    if (raw < 0.25) { seen++; if (raw > 0.024) slow++; }
    if (seen >= 60) { if (slow > 25) view.lighter(); seen = slow = 0; }
  }

  if (mode === 'watch') {
    clock += dt;
    watchLeft -= dt;
    if (watchLeft <= 0) {
      if (teach) store.set('taught', '1');
      teach = false;
      setMode('fly');
      say('hold');
      held = pressing.size > 0;
    }
  } else if (mode === 'fly') {
    carry += dt;
    while (carry >= FLIGHT.step && !flight.landed) {
      carry -= FLIGHT.step;
      prev = { x: flight.x, y: flight.y, z: flight.z };
      stepFlight(flight, held);
      clock += FLIGHT.step;
    }
    sound.setBurner(held);
    // 一度うまく降りるまでは、次にすることを言葉で出す
    const left = distanceToTarget(flight);
    if (flight.top < 8) say('hold');
    else if (novice) say(left < 75 ? 'drop' : 'steer');
    else say();
    if (flight.landed) finish();
  } else {
    clock += dt;
    if (mode === 'land') {
      landTime += dt;
      if (landTime > 1.3 && $('result').hidden) { show('result', true); $('again').focus({ preventScroll: true }); }
    }
  }

  const k = mode === 'fly' ? carry / FLIGHT.step : 1;
  let p = {
    x: prev.x + (flight.x - prev.x) * k,
    y: prev.y + (flight.y - prev.y) * k,
    z: prev.z + (flight.z - prev.z) * k,
  };
  if (mode === 'title') p = { x: 0, y: 34 + Math.sin(clock * 0.5) * 1.5, z: 0 };
  const guides = Array.from({ length: 5 }, (_, i) => guideAt(course, i, clock));
  const heat = mode === 'fly' && flight.heat[flight.tick % flight.heat.length];
  view.draw({
    p, target: course.target, guides, mode, time: now / 1000, dt,
    burning: mode === 'title' ? (clock % 7) < 1.1 : held && mode === 'fly',
    heat, cheer: mode === 'land' && result?.rank === 'bull' && landTime < 8,
  });
  tips(guides);
  mark();
}

// 白い×印の真上に、残りの距離を書いた札を出す。画面の外なら端に寄せる
function mark() {
  const on = mode === 'watch' || mode === 'fly', d = distanceToTarget(flight);
  const { x, z } = course.target, at = on && view.project(x, 3, z);
  show('mark', !!(on && at.front && (d > 14 || flight.y > 25)));
  if ($('mark').hidden) return;
  const text = t('toTarget', { d: meters(d, 0) });
  if ($('mark').textContent !== text) $('mark').textContent = text;
  const half = $('mark').offsetWidth / 2 + 8;
  $('mark').style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, at.x))}px, ${Math.min(innerHeight - 120, Math.max(130, at.y - 10))}px) translate(-50%, -100%)`;
}

// 最初の1回だけ、低い気球と高い気球を順に指して流れを教える
function tips(guides) {
  const on = mode === 'watch' && teach;
  const i = watchLeft > WATCH.first / 2 ? 0 : 2;
  const g = guides[i], at = on && view.project(g.x, g.y + 20, g.z);
  show('tip', !!(on && at.ok));
  if (!on || !at.ok) return;
  const w = i === 0 ? course.low : course.high;
  $('tip').textContent = t(w.x > 0 ? 'flowR' : 'flowL');
  const half = $('tip').offsetWidth / 2 + 8;
  $('tip').style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, at.x))}px, ${Math.max(150, at.y)}px) translate(-50%, -100%)`;
}

// ---- 操作：押している間だけ焚く
const pressing = new Set();
function press(id, on) {
  on ? pressing.add(id) : pressing.delete(id);
  held = mode === 'fly' && pressing.size > 0;
}
$('view').addEventListener('pointerdown', (e) => {
  if (e.button) return;
  sound.unlock();
  try { $('view').setPointerCapture(e.pointerId); } catch {}
  press(e.pointerId, true);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(ev, (e) => press(e.pointerId, false));
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && (mode === 'watch' || mode === 'fly')) { e.preventDefault(); sound.unlock(); press('key', true); }
  if (e.code === 'KeyR' && mode !== 'title' && !e.repeat) begin();
  if (e.code === 'Escape') show('how', false);
});
addEventListener('keyup', (e) => {
  if (e.code !== 'Space') return;
  // 着陸の瞬間まで押していたキーを離しても、結果のボタンが押されないように
  if (pressing.has('key')) e.preventDefault();
  press('key', false);
});
const release = () => { pressing.clear(); held = false; sound.setBurner(false); };
addEventListener('blur', release);
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('resize', view.resize);
document.addEventListener('visibilitychange', () => { release(); sound.sleep(document.hidden); });

const click = (id, fn) => { $(id).onclick = () => { sound.unlock(); fn(); }; };
click('start', () => ready && begin(0));
click('howOpen', () => show('how', true));
click('howClose', () => show('how', false));
click('again', () => begin());
click('retry', () => begin());
click('next', () => begin((windNo + 1) % WINDS.length));
click('home', () => { flight = newFlight(course); result = null; setMode('title'); view.cut(); });
const paintMute = () => { $('mute').classList.toggle('off', sound.isMuted()); $('mute').setAttribute('aria-pressed', String(!sound.isMuted())); };
click('mute', () => { sound.toggleMute(); paintMute(); });
paintMute();

click('share', async () => {
  const text = `${t(result.rank === 'miss' ? 'postMiss' : 'post', { d: meters(result.d) })} #techgym`.replace(/[\u2066\u2069]/g, '');
  if (navigator.share) {
    try { await navigator.share({ text, url: GAME_URL }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${GAME_URL}`); } catch { prompt('', `${text} ${GAME_URL}`); return; }
  $('share').textContent = t('copied');
  setTimeout(() => { $('share').textContent = t('share'); }, 1800);
});

// ---- 音の用意が済むまで「はじめる」を押せない
setMode('title');
requestAnimationFrame((n) => { last = n; frame(n); });
sound.prepare().catch(() => {}).then(() => {
  ready = true;
  $('start').disabled = false;
  $('start').textContent = t('start');
});

// 動作確認用
window.__kikyu = { view, get flight() { return flight; }, get mode() { return mode; }, press };
