import { FLIGHT, FLIGHTS, WATCH, SHIFT_NOTICE, RANKS, REWIND, GAME_URL } from './config.js';
import { dailyFlight, dateKey } from './daily.js';
import { courseFrom, makeCourse, newFlight, stepFlight, distanceToTarget, rankOf, guideAt, windAt, canDrop, dropBag, replay } from './sim.js';
import { createScene } from './scene.js';
import { drawTrack } from './track.js';
import { drawRadar } from './radar.js';
import * as ads from './ads.js';
import './build-info.js';
import * as sound from './audio.js';
import { LANGS, t, setLang, getLang, detectLang, meters, speed } from './i18n.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem('kikyu.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('kikyu.' + k, v); } catch {} },
};
let best = {}; // 回ごとの一番良い結果（RANKS の何番目か）
let bestBag = {};
if (!store.get('v')) { // 6回だった頃の記録を、今の並びへ移す（夕暮れは5・6回目から9・10回目へ）
  for (const k of ['best', 'bag']) { try { const o = JSON.parse(store.get(k)); if (o) store.set(k, JSON.stringify({ 0: o[0], 1: o[1], 2: o[2], 3: o[3], 8: o[4], 9: o[5] })); } catch {} }
  store.set('v', '2');
}
try { best = JSON.parse(store.get('best')) || {}; bestBag = JSON.parse(store.get('bag')) || {}; } catch {}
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
  $('privacy').href = `https://techgym.jp/privacy-policy${getLang() === 'ja' ? '' : '-en'}/`;
  $('table').innerHTML = [['bull', 1], ['gold', 5], ['silver', 15], ['ok', 30]]
    .map(([k, d]) => `<li class="${k}"><b>${t(k)}</b><span>≤ ${meters(d, 0)}</span></li>`).join('');
  paintResult();
}
function paintResult() {
  if (!result) return;
  $('rank').textContent = t(result.rank);
  $('distance').textContent = meters(result.d);
  drawTrack($('track'), { trail: flight.trail, course, bag: flight.bag });
  picture = null;
  const big = $('trackBig');
  big.width = 1080; big.height = 1350;
  drawTrack(big, { trail: flight.trail, course, bag: flight.bag }, [`${t(result.rank)}  ${meters(result.d)}`, `${t('name')}${day ? ` ${t('daily')} ${shortDate(day)}` : ''}  #techgym`]);
  // 押した瞬間にシェアできるよう、絵は先に用意しておく
  const mine = result;
  big.toBlob((b) => { if (b && result === mine) picture = new File([b], 'balloon.jpg', { type: 'image/jpeg' }); }, 'image/jpeg', 0.88);
  $('note').textContent = [result.bounced && t('bounced'), result.redo && t('redo')].filter(Boolean).join(' · ');
  $('bagLine').innerHTML = `<span>${t('bag')}</span>` + (result.bag ? `<b>${meters(result.bag.d)}</b><em class="${result.bag.rank}">${t(result.bag.rank)}</em>` : `<span>${t('bagNone')}</span>`);
  for (const id of ['again', 'next', 'log']) show(id, !day);
  show('dayLine', !!day);
  $('share').classList.toggle('main', !!day);
  $('dayLine').textContent = day ? [`${t('daily')} ${shortDate(day)}`, result.streak > 1 && t('streak', { n: result.streak }), t('tomorrow')].filter(Boolean).join(' · ') : '';
  // 10回分の成績。丸の色が着陸、下の点が砂袋。押すとその回を飛べる
  $('log').innerHTML = FLIGHTS.map((_, i) => `<button class="${RANKS[best[i]]?.id || ''}" ${i === windNo ? 'aria-current="true"' : ''} aria-label="${t('flight', { n: i + 1, m: FLIGHTS.length })}">${i + 1}<i class="${RANKS[bestBag[i]]?.id || ''}"></i></button>`).join('');
  [...$('log').children].forEach((b, i) => { b.onclick = () => { sound.unlock(); afterAd(() => begin(i)); }; });
  $('result').className = `sheet ${result.rank}`;
  $('result').scrollTop = 0;
}
$('lang').innerHTML = LANGS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('');
$('lang').onchange = (e) => { setLang(e.target.value); store.set('lang', getLang()); paintText(); };
setLang(detectLang());
paintText();

// ---- 状態
let mode = 'title'; // title → watch → fly → land
let windNo = 0, course = makeCourse(0), flight = newFlight(course);
let clock = 0, carry = 0, watchLeft = 0, teach = false, landTime = 0;
let day = '';
let picture = null; // シェアする航跡の絵
let bounced = 0, bagSeen = 0; // bagSeen: 砂袋が落ちた時刻
let novice = false; // まだ一度も成功していない人
let log = [], bagAt = -1; // 1きざみごとの操作の記録。巻き戻しに使う
let offer = false, redo = false, oldBag; // 巻き戻しの案内を出すか、もう使ったか
let paused = false, freeze = 0; // freeze: 再開の直前に止めておく秒数
let held = false, prev = { x: 0, y: 0, z: 0 };
const view = createScene($('view'), mobile);

const show = (id, on) => { $(id).hidden = !on; };
function setMode(m) {
  mode = m;
  document.body.dataset.mode = m;
  show('title', m === 'title');
  show('hud', m === 'watch' || m === 'fly');
  show('result', false);
  show('photo', false);
  show('pause', false);
  show('rewind', false);
  paused = false;
}

// 大きな1行と、必要なら小さな補足
function say(big, small, raw) {
  const text = [raw, big && t(big), small && t(small)].filter(Boolean).join('\n');
  if ($('hint').textContent !== text) { $('hint').textContent = text; $('hint').classList.toggle('two', !!small); }
}

const TIPS = { river: 'tipRiver', dusk: 'tipDusk', valley: 'tipValley', desert: 'tipDesert' };
const shortDate = (key) => `${Number(key.slice(5, 7))}/${Number(key.slice(8))}`;

// ---- 今日の風。全員同じ風を、1日に1回だけ
const daily = () => { try { return JSON.parse(store.get('daily')) || {}; } catch { return {}; } };
function openDaily() {
  const key = dateKey(), old = daily();
  if (old.date !== key) { afterAd(() => { begin(0, key); resumeDaily(); }); return; }
  // もう飛んだ日は、その結果をもう一度見せる
  begin(0, key);
  Object.assign(flight, old.flight, { landed: true });
  flight.trail = old.trail.map(([x, y, z]) => ({ x, y, z }));
  prev = { x: flight.x, y: 0, z: flight.z };
  result = old.result;
  mode = 'land';
  document.body.dataset.mode = 'land';
  landTime = 1;
  show('hud', false);
  paintResult();
}
// 飛んでいる途中の操作を残しておき、ページを開き直しても最初からではなく続きから飛ぶ。
// runs は「焚いていない・焚いている」を交互に数えたきざみの数
function saveDaily() {
  if (!day || redo || mode !== 'fly') return;
  const runs = [0];
  let on = false;
  for (const h of log) { if (h !== on) { on = h; runs.push(0); } runs[runs.length - 1]++; }
  store.set('dailyNow', JSON.stringify({ date: day, runs, bagAt }));
}
function resumeDaily() {
  let now = null;
  try { now = JSON.parse(store.get('dailyNow')); } catch {}
  if (now?.date !== day || !Array.isArray(now.runs)) return;
  const saved = now.runs.flatMap((n, i) => Array(n).fill(i % 2 === 1));
  if (!saved.length) return;
  bagAt = now.bagAt;
  flyFrom(saved, saved.length);
}
function keepDaily() {
  store.set('dailyNow', '');
  const old = daily(), y = new Date(`${day}T12:00:00`);
  y.setDate(y.getDate() - 1);
  const { x, z, bag, wet, bounces } = flight, r = (v) => Math.round(v * 10) / 10;
  if (old.date === day) result.streak = old.streak; // 巻き戻して降り直したとき
  else result.streak = old.date === dateKey(y) ? (old.streak || 1) + 1 : 1;
  store.set('daily', JSON.stringify({ date: day, streak: result.streak, result, flight: { x, y: 0, z, bag, wet, bounces }, trail: flight.trail.map((q) => [r(q.x), r(q.y), r(q.z)]) }));
}

// today は「今日の風」の日付。ふつうの飛行では空
function begin(index = windNo, today = '') {
  windNo = index;
  day = today;
  course = today ? courseFrom(dailyFlight(today).spec) : makeCourse(index);
  view.setStage(course.stage, course.look);
  sound.setStage(course.stage, course.look);
  picture = null;
  bounced = 0;
  bagSeen = 0;
  flight = newFlight(course);
  log = [];
  bagAt = -1;
  offer = redo = false;
  freeze = 0;
  prev = { x: 0, y: 0, z: 0 };
  carry = 0;
  held = false;
  novice = !store.get('landed');
  result = null;
  teach = !store.get('taught');
  watchLeft = teach ? WATCH.first : WATCH.normal;
  clock = -watchLeft; // 0 で飛び立つ
  setMode('watch');
  $('windNo').textContent = day ? `${t('daily')} ${shortDate(day)}` : t('flight', { n: index + 1, m: FLIGHTS.length });
  say('goal', TIPS[course.stage] || 'watch');
  view.cut();
  document.activeElement?.blur?.();
}

function bagScore() {
  const b = flight.bag;
  if (!b) return null;
  const d = Math.round(distanceToTarget(flight, b) * 10) / 10;
  return { d, rank: rankOf(d, b.wet) };
}
function drop() {
  if (mode !== 'fly' || paused || freeze > 0 || !dropBag(flight)) return;
  bagAt = log.length;
  sound.unlock();
  show('drop', false);
}

function finish() {
  const d = distanceToTarget(flight);
  // 表示と判定が食い違わないよう、表示と同じ桁にしてから判定する
  const shown = Math.round(d * 10) / 10;
  result = { d: shown, rank: rankOf(shown, flight.wet), bounced: flight.bounces > 0 && !flight.wet, bag: bagScore(), redo };
  offer = !redo && (result.rank === 'miss' || result.rank === 'river') && ads.rewardReady();
  oldBag = bestBag[windNo];
  const good = RANKS.findIndex((r) => r.id === result.rank);
  if (!day && good >= 0 && !(best[windNo] <= good)) { best[windNo] = good; store.set('best', JSON.stringify(best)); }
  mode = 'land';
  document.body.dataset.mode = 'land';
  landTime = 0;
  held = false;
  const bagGood = RANKS.findIndex((r) => r.id === result.bag?.rank);
  if (!day && bagGood >= 0 && !(bestBag[windNo] <= bagGood)) { bestBag[windNo] = bagGood; store.set('bag', JSON.stringify(bestBag)); }
  sound.setBurner(false);
  flight.wet ? sound.splash() : sound.land();
  if (day) keepDaily();
  if (good >= 0 || bagGood >= 0) setTimeout(sound.chime, 350);
  if (good >= 0) store.set('landed', '1');
  show('hud', false);
  sound.setAir(0, 0);
  paintResult();
}

// ---- 広告を見て、着陸の少し前へ戻る（アプリのみ。1回の飛行に1度だけ）
async function rewind() {
  if (busy || !offer) return;
  busy = true;
  const seen = await ads.showRewarded();
  busy = false;
  offer = false;
  show('rewind', false);
  if (!seen) return; // 最後まで見なければ、そのまま結果へ
  if (!day) { bestBag[windNo] = oldBag; store.set('bag', JSON.stringify(bestBag)); } // さっきの成績は取り消す
  redo = true;
  flyFrom(log, Math.max(0, log.length - Math.round(REWIND.back / FLIGHT.step)));
}
// 記録した操作で until きざみ目まで飛ばし直し、そこから続ける
function flyFrom(moves, until) {
  if (bagAt >= until) bagAt = -1;
  flight = replay(course, moves, until, bagAt);
  log = moves.slice(0, until);
  result = null;
  picture = null;
  clock = until * FLIGHT.step;
  carry = 0;
  bounced = flight.bounces;
  bagSeen = flight.bag?.down ? -9 : 0;
  prev = { x: flight.x, y: flight.y, z: flight.z };
  setMode('fly');
  say('steer');
  freeze = 1.5;
  view.cut();
}

// ---- 一時停止（アプリのみ。戻るボタンか、別のアプリへ移ったとき）
function pause() {
  if (paused || (mode !== 'watch' && mode !== 'fly')) return;
  release();
  paused = true;
  sound.setAir(0, 0);
  show('pause', true);
}
function resume() { afterAd(() => { paused = false; show('pause', false); freeze = 1; }); }

// 全画面広告を出してから進む。Web 版ではすぐ進む
let busy = false;
async function afterAd(next) {
  if (busy) return;
  if (ads.native) { busy = true; try { await ads.showInterstitial(); } finally { busy = false; } }
  next();
}

// ---- 毎フレーム
let last = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  // タイトルと結果は動きが少ないので、スマホでは半分の回数で描く
  const idle = paused || mode === 'title' || (mode === 'land' && landTime > 2.5);
  if (mobile && idle && now - last < 30) return;
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(raw, 0.1);

  if (mode === 'watch' || mode === 'fly') {
    // 描くのが追いつかない端末だけ、細かさを下げる
    if (raw < 0.25) { seen++; if (raw > 0.024) slow++; }
    if (seen >= 60) { if (slow > 25) view.lighter(); seen = slow = 0; }
  }

  if (paused) {
    // 止めておく
  } else if (freeze > 0) {
    freeze -= dt;
  } else if (mode === 'watch') {
    clock += dt;
    watchLeft -= dt;
    if (watchLeft <= 0) {
      if (teach) store.set('taught', '1');
      teach = false;
      setMode('fly');
      clock = 0;
      say('hold');
      held = pressing.size > 0;
    }
  } else if (mode === 'fly') {
    carry += dt;
    while (carry >= FLIGHT.step && !flight.landed) {
      carry -= FLIGHT.step;
      prev = { x: flight.x, y: flight.y, z: flight.z };
      log.push(held);
      if (log.length % 60 === 1) saveDaily();
      stepFlight(flight, held);
      clock += FLIGHT.step;
      if (flight.bounces > bounced) { bounced = flight.bounces; sound.thud(); }
      if (flight.bag?.down && !bagSeen) { bagSeen = clock; flight.bag.wet ? sound.splash() : sound.thud(); }
    }
    sound.setBurner(held);
    // 一度うまく降りるまでは、次にすることを言葉で出す
    const left = distanceToTarget(flight);
    const turn = course.shift ? clock - course.shift.at + SHIFT_NOTICE : -1; // 前ぶれから何秒たったか
    const w = windAt(course, flight.y, clock, flight.z);
    sound.setAir(flight.y, flight.y > 0 ? Math.hypot(w.x - flight.vx, w.z - flight.vz) : 0);
    show('drop', !flight.bag);
    $('drop').disabled = !canDrop(flight);
    if (bagSeen && clock - bagSeen < 2.6) say(null, null, `${t('bag')} ${meters(bagScore().d)}`);
    else if (turn > 0 && turn < SHIFT_NOTICE + 4) say('shift');
    else if (flight.top < 8) say('hold');
    else if (novice && left < 75 && flight.y < 16 && flight.top > 24) say('soft');
    else if (novice && canDrop(flight) && left < 60) say('bagNow');
    else if (novice) say(left < 75 ? 'drop' : 'steer');
    else say();
    if (flight.landed) finish();
  } else {
    clock += dt;
    if (mode === 'land') {
      if (!busy) landTime += dt;
      if (offer && landTime > REWIND.wait) {
        show('rewind', true);
        const left = 1 - (landTime - REWIND.wait) / REWIND.ask;
        $('rewindBar').style.transform = `scaleX(${Math.max(0, left)})`;
        if (left <= 0) { offer = false; show('rewind', false); }
      }
      if (!offer && landTime > 1.3 && $('result').hidden) { show('result', true); if (pc) $(day ? 'share' : 'again').focus({ preventScroll: true }); }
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
    burning: mode === 'title' ? (clock % 7) < 1.1 : held && mode === 'fly' && freeze <= 0,
    heat, bag: mode === 'title' ? null : flight.bag, wind: windAt(course, 8, clock, course.target.z), here: windAt(course, p.y, clock, p.z), high: windAt(course, 100, clock), still: paused || freeze > 0, cheer: mode === 'land' && result?.rank === 'bull' && landTime < 8,
  });
  tips(guides);
  mark();
  // バナーはタイトル（遊び方）、一時停止、結果だけ。飛んでいる間は出さない
  ads.setBanner(mode === 'title' || paused || !$('result').hidden);
}

// 残りの距離と、いまの高さの風の強さを画面の上に出す。向きと×印の方角はレーダーで示す。×印の場所は、飛び立つ前だけ小さな▼で示す
function mark() {
  if (mode !== 'watch' && mode !== 'fly') return;
  const text = t('toTarget', { d: meters(distanceToTarget(flight), 0) });
  if ($('far').textContent !== text) $('far').textContent = text;
  const w = windAt(course, flight.y, clock, flight.z), power = Math.hypot(w.x, w.z);
  drawRadar($('radar'), { dx: course.target.x - flight.x, dz: course.target.z - flight.z, wind: w, yaw: view.yaw() });
  const now = `${t('windNow')} ${speed(power)}`;
  if ($('windText').textContent !== now) $('windText').textContent = now;
  $('windBars').dataset.level = power < 3.6 ? 1 : power < 5 ? 2 : 3;
  const { x, z } = course.target, at = view.project(x, 3, z);
  show('mark', mode === 'watch' && at.ok);
  $('mark').style.transform = `translate(${at.x}px, ${at.y - 6}px) translate(-50%, -100%)`;
}

// 最初の1回だけ、低い気球と高い気球を順に指して流れを教える
function tips(guides) {
  const on = mode === 'watch' && teach;
  const low = watchLeft > WATCH.first / 2;
  let at = null; // 画面に見えている気球を選んで指す
  if (on) for (const i of low ? [1, 0] : [2, 3, 4]) { const g = guides[i]; at = view.project(g.x, g.y + 21, g.z); if (at.ok) break; }
  show('tip', !!at?.ok);
  if (!at?.ok) return;
  const w = low ? course.winds[0] : course.winds.at(-1);
  $('tip').textContent = t(w.x > 0 ? 'flowR' : 'flowL');
  const half = $('tip').offsetWidth / 2 + 8;
  $('tip').style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, at.x))}px, ${Math.max(150, at.y)}px) translate(-50%, -100%)`;
}

// ---- 操作：押している間だけ焚く
const pressing = new Set();
function press(id, on) {
  on ? pressing.add(id) : pressing.delete(id);
  held = mode === 'fly' && !paused && pressing.size > 0;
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
  if (e.code === 'KeyD' && !e.repeat) drop();
  if (e.code === 'KeyR' && mode !== 'title' && !day && !paused && !e.repeat) afterAd(() => begin());
  if (e.code === 'Escape') { show('how', false); show('photo', false); }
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
addEventListener('pagehide', saveDaily);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveDaily();
  release();
  sound.sleep(document.hidden || ads.isShowing());
  if (ads.native && document.hidden && !ads.isShowing()) pause();
});

const click = (id, fn) => { $(id).onclick = () => { sound.unlock(); fn(); }; };
click('start', () => ready && afterAd(() => begin(0)));
click('howOpen', () => { show('adSet', ads.needsPrivacyOptions()); show('how', true); });
const closeHow = () => afterAd(() => show('how', false));
click('howClose', closeHow);
click('again', () => afterAd(() => begin()));
click('daily', () => ready && openDaily());
click('next', () => afterAd(() => begin((windNo + 1) % FLIGHTS.length)));
const goHome = () => afterAd(() => { saveDaily(); begin(0); flight = newFlight(course); result = null; setMode('title'); view.cut(); });
click('home', goHome);
click('pauseHome', goHome);
click('resume', resume);
click('rewindGo', rewind);
const skipRewind = () => { if (!busy) { offer = false; show('rewind', false); } };
click('rewindNo', skipRewind);
click('adSet', ads.showPrivacyOptions);
if (ads.native) {
  document.documentElement.classList.add('app');
  show('appInfo', true);
  $('version').textContent = window.APP_VERSION;
  // Android の戻るボタン
  ads.plugins.App?.addListener('backButton', () => {
    if (busy) return;
    if (!$('photo').hidden) show('photo', false);
    else if (!$('how').hidden) closeHow();
    else if (paused) resume();
    else if (mode === 'watch' || mode === 'fly') pause();
    else if (!$('rewind').hidden) skipRewind();
    else if (mode === 'title' || !$('result').hidden) ads.plugins.App.exitApp();
  });
}
const paintMute = () => { $('mute').classList.toggle('off', sound.isMuted()); $('mute').setAttribute('aria-pressed', String(!sound.isMuted())); };
// 離すのを待たず、触れた瞬間に落とす
$('drop').addEventListener('pointerdown', (e) => { e.preventDefault(); drop(); });
$('drop').onclick = drop;
click('trackOpen', () => show('photo', true));
click('photo', () => show('photo', false));
click('mute', () => { sound.toggleMute(); paintMute(); });
paintMute();

click('share', async () => {
  const text = `${day ? `${t('daily')} ${shortDate(day)}: ` : ''}${t(result.rank === 'miss' || result.rank === 'river' ? 'postMiss' : 'post', { d: meters(result.d) })}${result.bag && !result.bag.wet ? ` ${t('bag')}: ${meters(result.bag.d)}` : ''}${result.redo ? ` (${t('redo')})` : ''} #techgym`.replace(/[\u2060\u2066\u2069]/g, '');
  if (ads.plugins.Share) { ads.plugins.Share.share({ text: `${text} ${GAME_URL}` }).catch(() => {}); return; }
  if (picture && navigator.canShare?.({ files: [picture] })) {
    try { await navigator.share({ text: `${text} ${GAME_URL}`, files: [picture] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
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
  $('start').disabled = $('daily').disabled = false;
  $('start').textContent = t('start');
});

window.__kikyu = { get log() { return log; }, get paused() { return paused; }, view, course: () => course, begin, dailyFlight, dateKey, skip(sec) { flight.tick += Math.round(sec / FLIGHT.step); clock += sec; }, get flight() { return flight; }, get mode() { return mode; }, press }; // @web-only 動作確認用
