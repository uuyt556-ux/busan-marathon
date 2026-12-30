// 모두의 마라톤 부산 — 메인 컨트롤러 (상태 머신 · 레이스 시뮬레이션 · 입력 · HUD · 꾸미기 · 기록 카드)
import * as THREE from 'three';
import {
  GAME, PHYS, MEDALS, TOD_OPTIONS, TOD_LABEL, TOD_ICON, WX_OPTIONS, WX_LABEL, WX_ICON,
  SKINS, BODIES, HATS, HAT_COLORS, TOPS, BOTTOMS, SHOES, ACCS, DEFAULT_CUSTOM,
  sanitizeCustom, clampNumber, mulberry32, fmtTime, BUSAN_GWANGALLI,
} from './config.js';
import { L, SECTIONS, elevAt, modS, sectionAt, worldPoint, sampleAt, yawAt, PIECE_ENDS } from './track.js';
import { World } from './world.js';
import { Environment } from './environment.js';
import { RunnerRig, getRivalGeometry } from './runner.js';
import { AudioEngine } from './audio.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

// ───────── 로컬 저장 ─────────
function loadSave() {
  try {
    const j = JSON.parse(localStorage.getItem(GAME.storageKey) || '{}');
    return j && typeof j === 'object' ? j : {};
  } catch (e) { return {}; }
}
const saved = loadSave();

const S = {
  mode: 'boot',
  ready: false,
  autoPilot: false,
  timeScale: 1,
  // 레이스 상태
  sRaw: 0, s: 0, laneIdx: 1, laneX: 0, y: 0, vy: 0, airborne: false,
  speed: 0, stamina: PHYS.staminaMax, sprinting: false, sprintLock: false, gelT: 0, stumbleT: 0, invulnT: 0, regenDelayT: 0,
  raceTime: 0, countdownT: 0, countdownLast: 4, shakeT: 0,
  hits: 0, cups: 0, gels: 0, topSpeed: 0, sectionId: 1, sectionsVisited: [1], flag200: false,
  objects: [], rivals: 0, raceSeed: (Date.now() % 1000000) + 1,
  // 설정·커스텀
  custom: sanitizeCustom(saved.custom || DEFAULT_CUSTOM),
  best: saved.best && Number.isFinite(saved.best.time) ? saved.best : null,
  todOv: ['auto', 'day', 'sunset', 'night'].includes(saved.todOv) ? saved.todOv : 'auto',
  wxOv: ['auto', 'clear', 'rain', 'snow'].includes(saved.wxOv) ? saved.wxOv : 'auto',
  tod: 'day', weather: 'clear',
  liveWx: saved.liveWx && typeof saved.liveWx === 'object' ? saved.liveWx : null,
  muted: !!saved.muted,
  // 결과
  lastResult: null, finT: 0,
  custFrom: 'title', custAngle: 0.55,
};

function writeSave() {
  try {
    localStorage.setItem(GAME.storageKey, JSON.stringify({
      custom: S.custom, best: S.best, todOv: S.todOv, wxOv: S.wxOv, muted: S.muted, liveWx: S.liveWx,
    }));
  } catch (e) { /* 저장 불가 환경 무시 */ }
}

// ───────── 렌더러 · 씬 ─────────
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4200);
scene.add(camera);

const env = new Environment(scene, renderer);
const world = new World(scene);
const audio = new AudioEngine();
audio.muted = S.muted;

const player = new RunnerRig(S.custom, { bib: true });
scene.add(player.group);

// 발밑 그림자 (블롭)
const blob = new THREE.Mesh(
  new THREE.CircleGeometry(0.62, 18).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: '#06182f', transparent: true, opacity: 0.3, depthWrite: false }),
);
blob.renderOrder = 2;
scene.add(blob);

// 레이스 오브젝트 그룹
const raceGroup = new THREE.Group();
scene.add(raceGroup);

// ───────── 장애물 · 아이템 공유 지오메트리/머티리얼 ─────────
const OG = {
  cone: new THREE.ConeGeometry(0.3, 0.78, 10),
  coneBand: new THREE.CylinderGeometry(0.185, 0.235, 0.14, 10),
  coneBase: new THREE.BoxGeometry(0.56, 0.06, 0.56),
  puddle: new THREE.CircleGeometry(1.0, 18).rotateX(-Math.PI / 2),
  ring: new THREE.TorusGeometry(0.58, 0.06, 8, 26).rotateX(-Math.PI / 2),
  cup: new THREE.CylinderGeometry(0.14, 0.1, 0.3, 10),
  cupBand: new THREE.CylinderGeometry(0.135, 0.125, 0.08, 10),
  gel: new THREE.CapsuleGeometry(0.1, 0.2, 4, 8),
  glowDot: new THREE.SphereGeometry(0.32, 10, 8),
};
const OM = {
  cone: new THREE.MeshLambertMaterial({ color: '#ff6a1f' }),
  coneWhite: new THREE.MeshLambertMaterial({ color: '#fff6ec' }),
  puddle: new THREE.MeshPhongMaterial({ color: '#3e86bd', transparent: true, opacity: 0.72, shininess: 90, specular: '#d6efff' }),
  ringCup: new THREE.MeshBasicMaterial({ color: '#38e0ff' }),
  cup: new THREE.MeshLambertMaterial({ color: '#ffffff' }),
  cupBand: new THREE.MeshLambertMaterial({ color: '#2a9bff' }),
  ringGel: new THREE.MeshBasicMaterial({ color: '#ffd23f' }),
  gel: new THREE.MeshLambertMaterial({ color: '#ff8a2a', emissive: new THREE.Color('#ff5200'), emissiveIntensity: 0.5 }),
  rival: new THREE.MeshLambertMaterial({ vertexColors: true }),
};

// ───────── 입력 상태 ─────────
const input = { sprint: false, left: false, right: false };

// ───────── 환경(시간대·날씨) ─────────
function mapWmo(code) {
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) return 'rain';
  return 'clear';
}

let fetchingWeather = false;
async function fetchLiveWeather(force = false) {
  if (fetchingWeather) return;
  const now = Date.now();
  if (!force && S.liveWx && S.liveWx.at && now - S.liveWx.at < 30 * 60 * 1000) return;
  fetchingWeather = true;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = ctrl ? setTimeout(() => ctrl.abort(), 6500) : null;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${BUSAN_GWANGALLI.lat}&longitude=${BUSAN_GWANGALLI.lon}&current=temperature_2m,weather_code&timezone=Asia%2FSeoul`;
    const r = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (to) clearTimeout(to);
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const code = Number(j?.current?.weather_code ?? 0);
    const temp = Number(j?.current?.temperature_2m);
    S.liveWx = { ok: true, weather: mapWmo(code), temp: Number.isFinite(temp) ? temp : null, code, at: Date.now(), place: BUSAN_GWANGALLI.name };
  } catch (e) {
    if (!S.liveWx || !S.liveWx.ok) S.liveWx = { ok: false, at: Date.now() };
  }
  fetchingWeather = false;
  resolveEnv();
  writeSave();
}

function resolveEnv() {
  let tod = S.todOv;
  if (tod === 'auto') {
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    tod = h >= 6 && h < 16.5 ? 'day' : h >= 16.5 && h < 18.8 ? 'sunset' : 'night';
  }
  let wx = S.wxOv;
  if (wx === 'auto') {
    if (S.liveWx && S.liveWx.ok) wx = S.liveWx.weather;
    else {
      wx = 'clear';
      if (!S.liveWx || Date.now() - (S.liveWx.at || 0) > 10 * 60 * 1000) fetchLiveWeather();
    }
  }
  S.tod = tod;
  S.weather = wx;
  env.apply(tod, wx);
  world.setSnow(wx === 'snow' ? 1 : 0);
  world.update(0, T, env.state);
  audio.setAmbience(wx);
  updateEnvBadge();
  refreshChips();
}

function updateEnvBadge() {
  $('hud-tod-ico').textContent = TOD_ICON[S.tod];
  $('hud-tod').textContent = TOD_LABEL[S.tod];
  $('hud-wx-ico').textContent = WX_ICON[S.weather];
  $('hud-wx').textContent = WX_LABEL[S.weather];
  const live = $('hud-live');
  const isLive = S.wxOv === 'auto' && S.liveWx && S.liveWx.ok;
  live.hidden = !isLive;
  const envEl = $('hud-env');
  if (isLive) {
    const t = S.liveWx.temp != null ? ` ${S.liveWx.temp.toFixed(1)}°C` : '';
    envEl.title = `부산 광안리 실황${t} (Open-Meteo)`;
  } else {
    envEl.title = '현재 시간대와 날씨 — 일시정지에서 바꿀 수 있어요';
  }
}

// ───────── 칩 UI (시간대·날씨) ─────────
const chipGroups = [
  { el: $('title-tod'), type: 'tod' },
  { el: $('pause-tod'), type: 'tod' },
  { el: $('title-wx'), type: 'wx' },
  { el: $('pause-wx'), type: 'wx' },
];
function buildChips() {
  for (const g of chipGroups) {
    const opts = g.type === 'tod' ? TOD_OPTIONS : WX_OPTIONS;
    g.el.innerHTML = '';
    for (const o of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.id = o.id;
      b.innerHTML = `<small>${o.icon}</small>${o.label}`;
      b.addEventListener('click', () => {
        audio.unlock();
        audio.click();
        if (g.type === 'tod') { S.todOv = o.id; } else { S.wxOv = o.id; }
        writeSave();
        resolveEnv();
      });
      g.el.appendChild(b);
    }
  }
}
function refreshChips() {
  for (const g of chipGroups) {
    const cur = g.type === 'tod' ? S.todOv : S.wxOv;
    for (const b of g.el.children) b.classList.toggle('on', b.dataset.id === cur);
  }
}

// ───────── 캐릭터 꾸미기 UI ─────────
const CUST_GROUPS = [
  { key: 'skin', title: '피부톤', type: 'swatch', options: SKINS },
  { key: 'body', title: '체형', type: 'text', options: BODIES },
  { key: 'hat', title: '헤어 · 모자', type: 'icon', options: HATS },
  { key: 'hatColor', title: '모자 색상', type: 'swatch', options: HAT_COLORS, showIf: () => S.custom.hat !== 'hair' },
  { key: 'top', title: '유니폼 상의', type: 'swatch', options: TOPS },
  { key: 'number', title: '등번호 (1 ~ 9999)', type: 'number' },
  { key: 'bottom', title: '하의', type: 'swatch', options: BOTTOMS },
  { key: 'shoes', title: '러닝화', type: 'swatch', options: SHOES },
  { key: 'acc', title: '액세서리', type: 'icon', options: ACCS },
];

function applyCustomLive({ rebuildPanel = true, rebuildBib = true } = {}) {
  S.custom = sanitizeCustom(S.custom);
  player.applyCustom(S.custom, { rebuildBib });
  writeSave();
  if (rebuildPanel) renderCustomizer();
}

function renderCustomizer() {
  const panel = $('cust-panel');
  panel.innerHTML = '';
  for (const g of CUST_GROUPS) {
    if (g.showIf && !g.showIf()) continue;
    const wrap = document.createElement('div');
    wrap.className = 'cust-group';
    const head = document.createElement('div');
    head.className = 'cg-title';
    const curVal = S.custom[g.key];
    const curOpt = g.type === 'number' ? null : (g.type === 'icon' ? g.options.find((o) => o.id === curVal) : g.options[curVal]);
    const curName = g.type === 'number' ? `#${S.custom.number}` : (curOpt && (curOpt.name || curOpt.label)) || '';
    head.innerHTML = `<span>${g.title}</span><i>${curName}</i>`;
    wrap.appendChild(head);
    if (g.type === 'number') {
      const row = document.createElement('div');
      row.className = 'num-row';
      const input = document.createElement('input');
      input.id = 'cust-number';
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '1';
      input.max = '9999';
      input.value = String(S.custom.number);
      input.setAttribute('aria-label', '등번호 1에서 9999');
      const commit = () => {
        S.custom.number = clampNumber(input.value);
        input.value = String(S.custom.number);
        head.querySelector('i').textContent = `#${S.custom.number}`;
        applyCustomLive({ rebuildPanel: false });
      };
      input.addEventListener('change', commit);
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { commit(); input.blur(); } });
      const rnd = document.createElement('button');
      rnd.type = 'button';
      rnd.className = 'btn-mini';
      rnd.textContent = '🎲 랜덤';
      rnd.addEventListener('click', () => {
        input.value = String(1 + Math.floor(Math.random() * 9999));
        commit();
        audio.click();
      });
      row.appendChild(input);
      row.appendChild(rnd);
      wrap.appendChild(row);
    } else {
      const sw = document.createElement('div');
      sw.className = 'swatches';
      g.options.forEach((o, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        const isOn = g.type === 'icon' ? curVal === o.id : curVal === i;
        b.className = 'sw' + (isOn ? ' on' : '');
        b.dataset.key = g.key;
        b.dataset.idx = String(i);
        if (g.type === 'swatch') {
          b.innerHTML = `<span class="dot" style="background:${o.color}"></span>${o.name}`;
        } else if (g.type === 'icon') {
          b.innerHTML = `<span class="ico">${o.icon || '⭐'}</span>${o.name}`;
        } else {
          b.innerHTML = `<span>${o.name}</span>`;
        }
        b.addEventListener('click', () => {
          audio.unlock();
          audio.click();
          S.custom[g.key] = g.type === 'icon' ? o.id : i;
          applyCustomLive();
        });
        sw.appendChild(b);
      });
      wrap.appendChild(sw);
    }
    panel.appendChild(wrap);
  }
}

// ───────── 화면 전환 ─────────
const screens = { title: $('screen-title'), customize: $('screen-customize'), finish: $('screen-finish'), pause: $('screen-pause') };

function applyViewOffset() {
  const w = window.innerWidth, h = window.innerHeight;
  if (S.mode === 'customize') {
    if (w >= 860) camera.setViewOffset(w, h, 200, 8, w, h);
    else camera.setViewOffset(w, h, 0, Math.round(h * 0.19), w, h);
  } else {
    camera.clearViewOffset();
  }
}

function setMode(mode) {
  S.mode = mode;
  app.dataset.mode = mode;
  screens.title.hidden = mode !== 'title';
  screens.customize.hidden = mode !== 'customize';
  screens.finish.hidden = mode !== 'finished';
  screens.pause.hidden = mode !== 'paused';
  applyViewOffset();
  if (mode === 'title') updateTitleBest();
}

function updateTitleBest() {
  const el = $('title-best');
  if (S.best) {
    const m = MEDALS.find((x) => x.id === S.best.medal) || MEDALS[MEDALS.length - 1];
    el.textContent = `${m.icon} 내 최고 기록 ${fmtTime(S.best.time)} · ${m.name}`;
  } else {
    el.textContent = '🏅 첫 완주에 도전해 보세요!';
  }
}

function openCustomize(from) {
  S.custFrom = from || 'title';
  S.custAngle = 3.4; // 정면 3/4 뷰에서 시작해 천천히 회전
  setMode('customize');
  renderCustomizer();
}
function closeCustomize() {
  writeSave();
  if (S.custFrom === 'finish') { setMode('finished'); }
  else setMode('title');
}

// ───────── 레이스 생성 ─────────
function placeObject(o) {
  const p = worldPoint(o.s, o.lat, 0);
  o.group.position.copy(p);
  o.group.rotation.y = yawAt(o.s);
}

function addObstacle(type, s, lane, rnd) {
  const lat = (lane - 1) * PHYS.laneWidth;
  const g = new THREE.Group();
  const o = { kind: 'obs', type, s, lane, lat, group: g, hitDone: false, done: false, kb: 0 };
  if (type === 'cone') {
    const c = new THREE.Mesh(OG.cone, OM.cone);
    c.position.y = 0.39;
    c.name = 'cone';
    g.add(c);
    const band = new THREE.Mesh(OG.coneBand, OM.coneWhite);
    band.position.y = 0.46;
    g.add(band);
    const base = new THREE.Mesh(OG.coneBase, OM.cone);
    base.position.y = 0.03;
    g.add(base);
  } else if (type === 'puddle') {
    const m = new THREE.Mesh(OG.puddle, OM.puddle);
    m.position.y = 0.015;
    m.scale.set(1.25, 1, 0.8);
    g.add(m);
    const shine = new THREE.Mesh(OG.puddle, new THREE.MeshBasicMaterial({ color: '#bfe6ff', transparent: true, opacity: 0.35, depthWrite: false }));
    shine.position.y = 0.02;
    shine.scale.set(0.55, 1, 0.32);
    g.add(shine);
  } else {
    const variant = Math.floor(rnd() * 6);
    const mesh = new THREE.Mesh(getRivalGeometry(variant), OM.rival);
    g.add(mesh);
    o.speed = 6.5 + rnd() * 4.5;
    o.phase = rnd() * 6.28;
    S.rivals++;
  }
  placeObject(o);
  raceGroup.add(g);
  S.objects.push(o);
  return o;
}

function addPickup(pkp, s, lane) {
  const lat = (lane - 1) * PHYS.laneWidth;
  const g = new THREE.Group();
  const o = { kind: 'pick', pkp, s, lane, lat, group: g, done: false, taken: false };
  if (pkp === 'cup') {
    const ring = new THREE.Mesh(OG.ring, OM.ringCup);
    ring.position.y = 0.08;
    g.add(ring);
    const cup = new THREE.Mesh(OG.cup, OM.cup);
    cup.position.y = 1.0;
    g.add(cup);
    const band = new THREE.Mesh(OG.cupBand, OM.cupBand);
    band.position.y = 1.03;
    g.add(band);
    const glow = new THREE.Mesh(OG.glowDot, new THREE.MeshBasicMaterial({ color: '#7fe9ff', transparent: true, opacity: 0.22, depthWrite: false }));
    glow.position.y = 1.0;
    glow.scale.set(1.2, 1.2, 1.2);
    g.add(glow);
    o.spin = ring;
  } else {
    const ring = new THREE.Mesh(OG.ring, OM.ringGel);
    ring.position.y = 0.08;
    g.add(ring);
    const gel = new THREE.Mesh(OG.gel, OM.gel);
    gel.position.y = 1.0;
    gel.rotation.z = 0.5;
    g.add(gel);
    const glow = new THREE.Mesh(OG.glowDot, new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.22, depthWrite: false }));
    glow.position.y = 1.0;
    g.add(glow);
    o.spin = ring;
  }
  placeObject(o);
  raceGroup.add(g);
  S.objects.push(o);
  return o;
}

function buildRace() {
  // 이전 오브젝트 정리
  while (raceGroup.children.length) {
    const c = raceGroup.children.pop();
    raceGroup.remove(c);
  }
  S.objects = [];
  S.rivals = 0;
  const rnd = mulberry32(S.raceSeed);
  let s = 92;
  let lastCup = -999, lastGel = -999;
  while (s < L - 72) {
    const sec = sectionAt(s).id;
    const r = rnd();
    if (s - lastGel >= 92 && r < 0.14) {
      addPickup('gel', s, Math.floor(rnd() * 3));
      lastGel = s;
      s += 14 + rnd() * 8;
      continue;
    }
    if (s - lastCup >= 48 && r < 0.36) {
      const lane = Math.floor(rnd() * 3);
      addPickup('cup', s, lane);
      if (rnd() < 0.35) addPickup('cup', s, (lane + (rnd() < 0.5 ? 1 : 2)) % 3);
      lastCup = s;
      s += 14 + rnd() * 8;
      continue;
    }
    const two = rnd() < (sec >= 2 ? 0.45 : 0.3);
    const lanes = [0, 1, 2];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const tmp = lanes[i]; lanes[i] = lanes[j]; lanes[j] = tmp;
    }
    const cnt = two ? 2 : 1;
    for (let k = 0; k < cnt; k++) {
      const lane = lanes[k];
      const tr = rnd();
      let type;
      if (sec === 1) type = tr < 0.45 ? 'cone' : tr < 0.75 ? 'puddle' : 'runner';
      else if (sec === 2) type = tr < 0.45 ? 'runner' : tr < 0.73 ? 'cone' : 'puddle';
      else if (sec === 3) type = tr < 0.5 ? 'cone' : tr < 0.8 ? 'puddle' : 'runner';
      else type = tr < 0.5 ? 'runner' : 'cone';
      addObstacle(type, s + rnd() * 1.2, lane, rnd);
    }
    s += 15 + rnd() * 8;
  }
}

// ───────── 레이스 시작 · 종료 ─────────
function startRace() {
  audio.unlock();
  buildRace();
  S.sRaw = 0; S.s = 0; S.laneIdx = 1; S.laneX = 0; S.y = 0; S.vy = 0; S.airborne = false;
  S.speed = 0; S.stamina = PHYS.staminaMax; S.sprinting = false; S.sprintLock = false;
  S.gelT = 0; S.stumbleT = 0; S.invulnT = 0; S.regenDelayT = 0; S.shakeT = 0;
  S.raceTime = 0; S.hits = 0; S.cups = 0; S.gels = 0; S.topSpeed = 0;
  S.sectionId = 1; S.sectionsVisited = [1]; S.flag200 = false;
  S.countdownT = 3.0; S.countdownLast = 4;
  S.lastResult = null;
  input.sprint = false; input.left = false; input.right = false;
  setMode('countdown');
  $('countdown').textContent = '';
  $('countdown').classList.remove('show', 'go');
  $('run-banner').classList.remove('show');
  $('toast').classList.remove('show');
  audio.setAmbience(S.weather);
  audio.startMusic();
  updateHud(true);
}

function enterSection(sid) {
  S.sectionId = sid;
  if (!S.sectionsVisited.includes(sid)) S.sectionsVisited.push(sid);
  const sec = SECTIONS.find((x) => x.id === sid);
  if (sec) {
    showBanner(`${sec.id}구간 · ${sec.name}`, `SECTION ${sec.id} / 4`);
    audio.section();
  }
}

function finishRace() {
  const time = S.raceTime;
  const medal = MEDALS.find((m) => time <= m.max) || MEDALS[MEDALS.length - 1];
  const isRecord = !S.best || time < S.best.time;
  const prevBest = S.best ? { ...S.best } : null;
  const dateStr = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' });
  if (isRecord) S.best = { time, date: dateStr, medal: medal.id, number: S.custom.number };
  const res = {
    time, medal, hits: S.hits, cups: S.cups, gels: S.gels, topSpeed: S.topSpeed,
    number: S.custom.number, tod: S.tod, weather: S.weather, isRecord, prevBest, date: dateStr,
  };
  S.lastResult = res;
  writeSave();
  audio.stopMusic();
  audio.finish();
  fillFinishUI(res);
  S.finT = 0;
  setMode('finished');
}

function fillFinishUI(res) {
  $('cert-medal-ico').textContent = res.medal.icon;
  $('cert-medal-name').textContent = res.medal.name;
  $('cert-medal-name').style.color = res.medal.id === 'gold' ? '#c98a00' : res.medal.id === 'silver' ? '#5d6b80' : res.medal.id === 'bronze' ? '#a05a1c' : '#1f6fd0';
  $('cert-medal-msg').textContent = res.medal.msg;
  $('cert-time').textContent = fmtTime(res.time);
  $('cert-number').textContent = `#${res.number}`;
  $('cert-env').textContent = `${TOD_ICON[res.tod]} ${TOD_LABEL[res.tod]} · ${WX_ICON[res.weather]} ${WX_LABEL[res.weather]}`;
  $('cert-stats').textContent = `💧 급수 ${res.cups} · 🍊 젤 ${res.gels} · 💥 충돌 ${res.hits}`;
  const bestEl = $('cert-best');
  if (res.isRecord) {
    bestEl.textContent = res.prevBest ? `🎉 신기록! 이전 최고 ${fmtTime(res.prevBest.time)} → ${fmtTime(res.time)}` : '🎉 첫 완주 기록 등록!';
    bestEl.classList.add('record');
  } else {
    bestEl.textContent = `🏆 내 최고 기록 ${fmtTime(S.best.time)} (${fmtTime(res.time - S.best.time)} 차이)`;
    bestEl.classList.remove('record');
  }
  $('cert-date').textContent = res.date;
  $('cert-card').dataset.medal = res.medal.id;
}

// 기록 카드 PNG 저장 (1080×1350)
function saveRecordCard() {
  const res = S.lastResult;
  if (!res) return;
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#fff3e4'); g.addColorStop(1, '#ffe4ef');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  const top = x.createLinearGradient(0, 0, 1080, 0);
  top.addColorStop(0, '#ff9a1f'); top.addColorStop(0.4, '#ff2f75'); top.addColorStop(0.7, '#8f7bff'); top.addColorStop(1, '#2a9bff');
  x.fillStyle = top; x.fillRect(0, 0, 1080, 34);
  x.textAlign = 'center';
  x.fillStyle = '#c2471c'; x.font = '900 34px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText('FINISH RECORD · 완주 기록 인증', 540, 120);
  x.fillStyle = '#0f2a4d'; x.font = '900 92px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText('모두의 마라톤 부산', 540, 240);
  x.fillStyle = '#28527f'; x.font = '800 30px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText("EVERYONE'S MARATHON BUSAN", 540, 290);

  // 메달 원
  x.beginPath(); x.arc(540, 470, 108, 0, Math.PI * 2);
  const mg = x.createRadialGradient(500, 430, 10, 540, 470, 120);
  const mc = res.medal.color;
  mg.addColorStop(0, '#fff6c9'); mg.addColorStop(1, mc);
  x.fillStyle = mg; x.fill();
  x.lineWidth = 12; x.strokeStyle = '#ffffff'; x.stroke();
  x.fillStyle = '#ffffff'; x.font = '900 96px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(res.medal.id === 'gold' ? '1' : res.medal.id === 'silver' ? '2' : res.medal.id === 'bronze' ? '3' : '★', 540, 505);

  x.fillStyle = '#0f2a4d'; x.font = '900 64px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(res.medal.name, 540, 660);
  x.fillStyle = '#ff5a2a'; x.font = '900 190px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(fmtTime(res.time), 540, 850);
  x.fillStyle = '#7a5a3a'; x.font = '800 34px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(res.medal.msg, 540, 910);

  x.fillStyle = '#12305a'; x.font = '800 36px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(`등번호 #${res.number}  ·  ${TOD_LABEL[res.tod]} · ${WX_LABEL[res.weather]}`, 540, 1000);
  x.fillText(`💧 급수 ${res.cups}  ·  🍊 젤 ${res.gels}  ·  💥 충돌 ${res.hits}`, 540, 1056);
  x.fillText('광안리 → 해운대 → 벡스코 → 광안대교', 540, 1112);

  x.fillStyle = 'rgba(18,48,90,.75)'; x.font = '800 30px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(res.isRecord ? `신기록! 내 최고 기록 ${fmtTime(S.best.time)}` : `내 최고 기록 ${fmtTime(S.best.time)}`, 540, 1190);
  x.fillStyle = '#12305a'; x.font = '900 34px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText('원철프로그램연구소', 540, 1270);
  x.fillStyle = '#4a6d94'; x.font = '700 26px "Noto Sans CJK KR","Noto Sans KR",sans-serif';
  x.fillText(res.date, 540, 1312);

  try {
    const url = c.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `모두의-마라톤-부산-기록카드-${fmtTime(res.time).replace(/[:.]/g, '-')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('⬇ 기록 카드 이미지를 저장했어요!', 1800);
  } catch (e) { showToast('저장에 실패했어요', 1500); }
}

// ───────── 입력 동작 ─────────
function changeLane(dir) {
  if (S.mode !== 'playing') return;
  const nx = Math.max(0, Math.min(2, S.laneIdx + dir));
  if (nx !== S.laneIdx) {
    S.laneIdx = nx;
    audio._tone({ type: 'sine', f0: 520 + dir * 60, f1: 600 + dir * 60, dur: 0.055, vol: 0.07 });
  }
}
function doJump() {
  if (S.mode !== 'playing' || S.airborne) return;
  S.airborne = true;
  S.vy = PHYS.jumpVel;
  audio.jump();
}
function setSprint(on) {
  input.sprint = !!on;
  $('btn-sprint').classList.toggle('on', !!on && S.sprinting);
}
function togglePause() {
  if (S.mode === 'playing') pauseGame();
  else if (S.mode === 'paused') resumeGame();
}
function pauseGame() {
  if (S.mode !== 'playing') return;
  setMode('paused');
  $('pause-time').textContent = fmtTime(S.raceTime);
  refreshChips();
  setSprint(false);
}
function resumeGame() {
  if (S.mode !== 'paused') return;
  setMode('playing');
}
function quitToTitle() {
  audio.stopMusic();
  setSprint(false);
  S.autoPilot = false;
  setMode('title');
}
function toggleMute() {
  S.muted = !S.muted;
  audio.setMuted(S.muted);
  writeSave();
  syncMuteButtons();
}
function syncMuteButtons() {
  const ico = S.muted ? '🔇' : '🔊';
  $('btn-sound').textContent = ico;
  $('btn-title-sound').textContent = ico;
}

// ───────── HUD ─────────
const mm = $('minimap');
const mmCtx = mm.getContext('2d');
const MAP_POINTS = [];
for (let i = 0; i <= 180; i++) {
  const s = (i / 180) * L;
  const p = sampleAt(s, {});
  MAP_POINTS.push({ x: p.x, z: p.z, sec: sectionAt(s).id });
}
const MAP_COLORS = { 1: '#ffab3d', 2: '#3fa9ff', 3: '#a08dff', 4: '#ff5d8f' };
const mapXY = (x, z) => [84 + x * 0.28, 84 + z * 0.28];

function drawMinimap() {
  const c = mmCtx;
  c.clearRect(0, 0, 168, 168);
  c.lineCap = 'round'; c.lineJoin = 'round';
  // 바탕 트랙
  c.strokeStyle = 'rgba(255,255,255,0.28)';
  c.lineWidth = 9;
  c.beginPath();
  MAP_POINTS.forEach((p, i) => { const [px, py] = mapXY(p.x, p.z); if (i === 0) c.moveTo(px, py); else c.lineTo(px, py); });
  c.stroke();
  // 구간 색
  c.lineWidth = 6;
  for (let i = 0; i < MAP_POINTS.length - 1; i++) {
    const a = MAP_POINTS[i], b = MAP_POINTS[i + 1];
    const [x1, y1] = mapXY(a.x, a.z), [x2, y2] = mapXY(b.x, b.z);
    c.strokeStyle = MAP_COLORS[a.sec];
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  // 시작점
  const [sx, sy] = mapXY(-100, 220);
  c.fillStyle = '#3fe0a0';
  c.beginPath(); c.arc(sx, sy, 6, 0, Math.PI * 2); c.fill();
  // 러너
  const p = sampleAt(S.s, {});
  const rx = p.x + -p.tz * S.laneX;
  const rz = p.z + p.tx * S.laneX;
  const [ux, uy] = mapXY(rx, rz);
  c.fillStyle = '#ffffff';
  c.beginPath(); c.arc(ux, uy, 8, 0, Math.PI * 2); c.fill();
  c.lineWidth = 4; c.strokeStyle = '#ff5a2a'; c.stroke();
}

const hudCache = { time: '', dist: '', stamina: -1, cups: -1, gels: -1, hits: -1, sec: -1, sprint: null, low: null };
function updateHud(force = false) {
  if (S.mode !== 'playing' && S.mode !== 'paused' && S.mode !== 'countdown') return;
  const t = fmtTime(S.raceTime);
  if (force || t !== hudCache.time) { hudCache.time = t; $('hud-time').textContent = t; }
  const d = (Math.min(S.sRaw, L) / 1000).toFixed(2) + ' km';
  if (force || d !== hudCache.dist) { hudCache.dist = d; $('hud-dist').textContent = d; }
  // 진행바
  const pct = Math.max(0, Math.min(1, S.sRaw / L)) * 100;
  $('progress-dot').style.left = pct.toFixed(2) + '%';
  const segs = document.querySelectorAll('.pseg');
  segs.forEach((seg) => {
    const id = Number(seg.dataset.sec);
    const sec = SECTIONS[id - 1];
    const a = (sec.s0 / L) * 100, b = (sec.s1 / L) * 100;
    seg.classList.toggle('done', pct >= b);
    seg.classList.toggle('cur', pct >= a && pct < b);
  });
  // 스태미나
  const st = Math.round(S.stamina);
  if (force || st !== hudCache.stamina) {
    hudCache.stamina = st;
    $('stamina-fill').style.width = st + '%';
  }
  if (force || S.sprinting !== hudCache.sprint || (st < 25) !== hudCache.low) {
    hudCache.sprint = S.sprinting; hudCache.low = st < 25;
    $('stamina-box').className = 'stamina' + (S.sprinting ? ' sprint' : (st < 25 ? ' low' : ''));
    $('btn-sprint').classList.toggle('on', S.sprinting);
  }
  if (force || S.cups !== hudCache.cups) { hudCache.cups = S.cups; $('ctr-cup').textContent = `💧 ${S.cups}`; }
  if (force || S.gels !== hudCache.gels) { hudCache.gels = S.gels; $('ctr-gel').textContent = `🍊 ${S.gels}`; }
  if (force || S.hits !== hudCache.hits) { hudCache.hits = S.hits; $('ctr-hit').textContent = `💥 ${S.hits}`; }
  if (force || S.sectionId !== hudCache.sec) {
    hudCache.sec = S.sectionId;
    const sec = SECTIONS.find((x) => x.id === S.sectionId);
    $('hud-section').textContent = `${sec.id}구간 · ${sec.name}`;
  }
  drawMinimap();
}

let bannerTimer = 0, toastTimer = 0, flashTimer = 0, cdTimer = 0;
function showBanner(title, sub = '') {
  const el = $('run-banner');
  el.innerHTML = `${title}${sub ? `<small>${sub}</small>` : ''}`;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 2300);
}
function showToast(text, ms = 1300) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function flashScreen() {
  const el = $('flash');
  el.classList.add('on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('on'), 130);
}
function showCountdown(text, go = false) {
  const el = $('countdown');
  el.textContent = text;
  el.classList.remove('show', 'go');
  // 리플로우 강제로 애니메이션 재시작
  void el.offsetWidth;
  el.classList.add('show');
  if (go) el.classList.add('go');
  clearTimeout(cdTimer);
  cdTimer = setTimeout(() => el.classList.remove('show'), go ? 950 : 800);
}

// ───────── 시뮬레이션 ─────────
function hitObstacle(o) {
  S.hits++;
  S.stumbleT = PHYS.stumbleTime;
  S.invulnT = PHYS.invulnTime;
  S.stamina = Math.max(0, S.stamina - 15);
  S.shakeT = 0.4;
  o.hitDone = true;
  o.kb = 0.6;
  audio.hit();
  flashScreen();
  showToast('휘청! 💥 장애물을 피해요', 1100);
}

function collect(o) {
  o.done = true;
  o.taken = true;
  o.group.visible = false;
  if (o.pkp === 'cup') {
    S.cups++;
    S.stamina = Math.min(PHYS.staminaMax, S.stamina + PHYS.cupGain);
    audio.pickupCup();
    showToast(`💧 급수 완료! 스태미나 +${PHYS.cupGain}`, 1000);
  } else {
    S.gels++;
    S.gelT = PHYS.gelTime;
    S.stamina = Math.min(PHYS.staminaMax, S.stamina + PHYS.gelGain);
    audio.pickupGel();
    audio.boost();
    showToast('🍊 에너지젤! 스피드 부스트!', 1200);
  }
}

function stepSim(dt) {
  S.raceTime += dt;
  if (S.sprinting) {
    S.stamina = Math.max(0, S.stamina - PHYS.sprintDrain * dt);
    S.regenDelayT = PHYS.regenDelay;
    if (S.stamina <= 0) { S.sprinting = false; S.sprintLock = true; }
  } else if (S.regenDelayT > 0) {
    S.regenDelayT -= dt;
  } else {
    S.stamina = Math.min(PHYS.staminaMax, S.stamina + PHYS.staminaRegen * dt);
  }
  if (S.gelT > 0) S.gelT -= dt;
  if (S.stumbleT > 0) S.stumbleT -= dt;
  if (S.invulnT > 0) S.invulnT -= dt;
  if (S.shakeT > 0) S.shakeT -= dt;

  const wx = PHYS.weather[S.weather] || PHYS.weather.clear;
  let sp = PHYS.baseSpeed * wx.speed;
  if (S.gelT > 0) sp *= PHYS.gelMul;
  if (S.sprinting) sp *= PHYS.sprintMul;
  if (S.stumbleT > 0) sp *= PHYS.stumbleMul + (1 - PHYS.stumbleMul) * (1 - S.stumbleT / PHYS.stumbleTime);
  S.speed = sp;
  if (sp > S.topSpeed) S.topSpeed = sp;

  // 레인 이동
  const target = (S.laneIdx - 1) * PHYS.laneWidth;
  const maxLat = PHYS.lateralSpeed * wx.grip * dt;
  const dl = target - S.laneX;
  if (Math.abs(dl) <= maxLat) S.laneX = target;
  else S.laneX += Math.sign(dl) * maxLat;

  // 점프
  if (S.airborne) {
    S.vy -= PHYS.gravity * dt;
    S.y += S.vy * dt;
    if (S.y <= 0) { S.y = 0; S.vy = 0; S.airborne = false; audio.land(); }
  }

  // 전진
  const prevRaw = S.sRaw;
  S.sRaw += sp * dt;
  S.s = modS(S.sRaw);

  if (S.sRaw >= L) { finishRace(); return; }

  // 구간 진입
  const sid = sectionAt(S.s).id;
  if (sid !== S.sectionId) enterSection(sid);
  if (!S.flag200 && S.sRaw >= L - 200) { S.flag200 = true; showToast('🏁 마지막 200m! 피니시까지 질주!', 1900); }

  // 라이벌 이동
  for (const o of S.objects) {
    if (o.kind === 'obs' && o.type === 'runner' && !o.done) o.s += o.speed * dt;
  }

  // 충돌·획득 판정 (스윕 구간으로 터널링 방지)
  for (const o of S.objects) {
    if (o.done) continue;
    if (o.kind === 'pick') {
      if (o.s > prevRaw - 1.15 && o.s < S.sRaw + 1.15) {
        if (Math.abs(o.lat - S.laneX) < 1.3) collect(o);
        else if (o.s < prevRaw - 0.5) o.done = true; // 지나침
      }
    } else {
      if (o.hitDone) { if (o.s < prevRaw - 3) o.done = true; continue; }
      if (o.s > prevRaw - 0.9 && o.s < S.sRaw + 0.9) {
        if (Math.abs(o.lat - S.laneX) < 1.1) {
          if ((o.type === 'cone' || o.type === 'puddle') && S.y > 0.5) continue; // 점프로 통과
          if (S.invulnT > 0) continue;
          hitObstacle(o);
        }
      } else if (o.s < prevRaw - 3) {
        o.done = true;
      }
    }
  }
}

function simulate(dtTotal) {
  if (!(dtTotal > 0)) return;
  const steps = Math.min(24, Math.max(1, Math.ceil(dtTotal / 0.04)));
  const dt = dtTotal / steps;
  for (let i = 0; i < steps && S.mode === 'playing'; i++) stepSim(dt);
}

// ───────── 자동 파일럿 (테스트용 · 공개 훅으로만 동작) ─────────
function autoPilotThink() {
  const look = 46;
  const danger = [Infinity, Infinity, Infinity];
  const pick = [Infinity, Infinity, Infinity];
  for (const o of S.objects) {
    if (o.done) continue;
    const ds = o.s - S.sRaw;
    if (ds < -1 || ds > look) continue;
    if (o.kind === 'pick') {
      if (!o.taken && ds > 1 && ds < 34) pick[o.lane] = Math.min(pick[o.lane], ds);
    } else if (o.type === 'runner') {
      danger[o.lane] = Math.min(danger[o.lane], ds);
    } else {
      danger[o.lane] = Math.min(danger[o.lane], ds + 12); // 점프로 피할 수 있지만 웬만하면 비켜감
    }
  }
  let best = S.laneIdx, bestScore = -Infinity;
  for (let i = 0; i < 3; i++) {
    const d = danger[i];
    let score = Math.min(d, 48);
    if (d > 34) score += 7;
    if (pick[i] < 26 && pick[i] + 2 < d) score += 5;
    if (i === S.laneIdx) score += 2.5;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  if (best !== S.laneIdx) S.laneIdx = best;
  // 점프 타이밍
  for (const o of S.objects) {
    if (o.done || o.kind !== 'obs' || o.lane !== S.laneIdx) continue;
    const ds = o.s - S.sRaw;
    if ((o.type === 'cone' || o.type === 'puddle') && ds > 0.8 && ds < 11 && !S.airborne) { doJump(); break; }
  }
  // 스퍼트
  if (S.sprintLock && S.stamina > 16) S.sprintLock = false;
  input.sprint = S.stamina > 38 && !S.sprintLock;
}

// ───────── 플레이어 · 카메라 ─────────
const _tmpV = new THREE.Vector3();
let stepTimer = 0;

function placePlayerAt(s, lateral, mode = 'idle', dt = 0.016, anim = {}) {
  const p = worldPoint(s, lateral, 0);
  player.group.position.set(p.x, p.y + (anim.y || 0), p.z);
  player.group.rotation.set(0, yawAt(s), anim.lean || 0);
  blob.position.set(p.x, p.y + 0.05, p.z);
  blob.scale.set(1, 1, 1);
  blob.material.opacity = 0.3;
}

function updatePlayerVisual(dt) {
  if (S.mode === 'title' || S.mode === 'customize') {
    placePlayerAt(10, 0);
    // 타이틀·꾸미기에서는 카메라 쪽을 향해 서 있게
    player.group.rotation.set(0, 2.82, 0);
    player.update(dt, { mode: 'idle' });
    return;
  }
  if (S.mode === 'finished') {
    const p = worldPoint(L - 1.4, S.laneX, 0);
    player.group.position.set(p.x, p.y, p.z);
    player.group.rotation.set(0, yawAt(L - 1.4), 0);
    blob.position.set(p.x, p.y + 0.05, p.z);
    blob.scale.set(1, 1, 1);
    blob.material.opacity = 0.3;
    player.update(dt, { mode: 'celebrate' });
    return;
  }
  // countdown · playing · paused
  const p = worldPoint(S.s, S.laneX, 0);
  const targetLat = (S.laneIdx - 1) * PHYS.laneWidth;
  const lean = Math.max(-0.22, Math.min(0.22, (targetLat - S.laneX) * 0.11));
  player.group.position.set(p.x, p.y + S.y, p.z);
  player.group.rotation.set(0, yawAt(S.s), lean);
  if (S.mode !== 'paused') {
    player.update(dt, S.mode === 'countdown' ? { mode: 'idle' } : { mode: 'run', speed: S.speed, airborne: S.airborne, stumbleT: S.stumbleT });
  }
  const sp = worldPoint(S.s, S.laneX, 0.05);
  blob.position.set(sp.x, sp.y, sp.z);
  const k = Math.max(0.45, 1 - S.y * 0.42);
  blob.scale.set(k, 1, k);
  blob.material.opacity = 0.3 * k;
  // 발걸음 소리
  if (S.mode === 'playing' && !S.airborne) {
    stepTimer -= dt * (1.15 + S.speed * 0.052);
    if (stepTimer <= 0) {
      stepTimer = 1;
      audio.step(S.speed / 26);
    }
  }
}

let camFovTarget = 60;
function updateCamera(dt, t) {
  if (S.mode === 'title') {
    const base = worldPoint(10, 0, 0, _tmpV);
    const sw = Math.sin(t * 0.24);
    camera.position.set(base.x + 1.7 + sw * 1.0, base.y + 2.65 + Math.sin(t * 0.4) * 0.08, base.z - 5.4 + Math.cos(t * 0.24) * 0.25);
    camera.lookAt(base.x + 0.1, base.y + 1.0, base.z + 0.4);
    camFovTarget = 54;
  } else if (S.mode === 'customize') {
    S.custAngle += dt * 0.32;
    const base = worldPoint(10, 0, 0, _tmpV);
    const r = 5.1;
    const ang = S.custAngle;
    camera.position.set(base.x + Math.cos(ang) * r, base.y + 1.5, base.z + Math.sin(ang) * r);
    camera.lookAt(base.x, base.y + 1.0, base.z);
    camFovTarget = 50;
  } else if (S.mode === 'finished') {
    S.finT += dt;
    const base = worldPoint(L - 1.4, S.laneX, 0, _tmpV);
    const ang = 0.8 + S.finT * 0.35;
    camera.position.set(base.x + Math.cos(ang) * 4.8, base.y + 1.9, base.z + Math.sin(ang) * 4.8);
    camera.lookAt(base.x, base.y + 1.15, base.z);
    camFovTarget = 50;
  } else {
    // countdown · playing · paused : 뒤에서 따라오는 러너 시점
    const camBack = 7.4 + Math.max(0, S.speed - 19) * 0.07;
    const cs = S.sRaw - camBack;
    const p = worldPoint(cs, 0, 0, _tmpV);
    sampleAt(cs, _sm);
    const rx = -_sm.tz, rz = _sm.tx;
    const latCam = S.laneX * 0.62;
    const shake = S.shakeT > 0 ? S.shakeT : 0;
    const sx = shake ? (Math.random() - 0.5) * shake * 0.9 : 0;
    const sy = shake ? (Math.random() - 0.5) * shake * 0.7 : 0;
    const camY = p.y + 3.5 - S.y * 0.1;
    camera.position.set(p.x + rx * latCam + sx, camY + sy, p.z + rz * latCam);
    const la = 10 + S.speed * 0.2;
    const pt = worldPoint(S.sRaw + la, S.laneX * 0.82, 0, _v2);
    camera.lookAt(pt.x, pt.y + 1.2 + S.y * 0.18, pt.z);
    camFovTarget = 60 + (S.sprinting ? 5 : 0) + (S.gelT > 0 ? 4 : 0) + Math.min(4, Math.max(0, S.speed - 22) * 0.5)
      + (camera.aspect < 0.7 ? 8 : camera.aspect < 1 ? 4 : 0);
  }
  if (Math.abs(camera.fov - camFovTarget) > 0.05) {
    camera.fov += (camFovTarget - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
}
const _sm = {};
const _v2 = new THREE.Vector3();

// ───────── 레이스 오브젝트 시각 업데이트 ─────────
function updateRaceObjects(dt, t) {
  const near = 130;
  for (const o of S.objects) {
    if (o.done && o.kind === 'pick') continue;
    const ds = o.s - S.sRaw;
    if (ds < -12 || ds > near) continue;
    if (o.kind === 'pick') {
      const p = worldPoint(o.s, o.lat, 0);
      o.group.position.y = p.y + Math.sin(t * 3 + o.s) * 0.08;
      if (o.spin) o.spin.rotation.y = t * 2.5;
      o.group.rotation.y = yawAt(o.s);
    } else if (o.type === 'runner') {
      const p = worldPoint(o.s, o.lat, 0);
      o.group.position.set(p.x, p.y + Math.abs(Math.sin(t * 9 + o.phase)) * 0.06, p.z);
      o.group.rotation.y = yawAt(o.s);
    } else if (o.type === 'cone' && o.kb > 0) {
      o.kb -= dt;
      const k = Math.max(0, o.kb / 0.6);
      const cone = o.group.getObjectByName('cone');
      if (cone) { cone.rotation.z = (1 - k) * 1.25; cone.position.x = (1 - k) * 0.5; }
    }
  }
}

// ───────── 프레임 루프 ─────────
let T = 0;
let lastNow = performance.now();
let started = false;

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = Math.min(0.25, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  T += rawDt;

  if (S.mode === 'countdown') {
    S.countdownT -= rawDt;
    const n = Math.ceil(S.countdownT);
    if (n >= 1 && n <= 3 && n !== S.countdownLast) {
      S.countdownLast = n;
      showCountdown(String(n));
      audio.unlock();
      audio.beep(false);
    }
    if (S.countdownT <= 0) {
      showCountdown('GO!', true);
      audio.beep(true);
      setMode('playing');
      showBanner('출발! 광안리 해수욕장', 'SECTION 1 / 4 · 광안리 → 해운대 → 벡스코 → 광안대교');
    }
  } else if (S.mode === 'playing') {
    if (S.autoPilot) autoPilotThink();
    // 스퍼트 상태 결정
    if (S.sprintLock && S.stamina > 16) S.sprintLock = false;
    S.sprinting = input.sprint && !S.sprintLock && S.stamina > 0.5 && S.mode === 'playing';
    simulate(rawDt * S.timeScale);
  }

  updatePlayerVisual(S.mode === 'paused' ? 0 : rawDt);
  updateRaceObjects(S.mode === 'playing' ? rawDt * S.timeScale : rawDt, T);
  updateCamera(rawDt, T);
  env.update(rawDt, T, camera);
  world.update(rawDt, T, env.state);

  // 러너 보조광
  const pp = player.group.position;
  env.setRunnerLightPos(_tmpV.set(pp.x, pp.y + 2.6, pp.z));

  audio.updateMusic();
  updateHud(false);
  renderer.render(scene, camera);
}

// ───────── 리사이즈 ─────────
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  applyViewOffset();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

// ───────── 이벤트 바인딩 ─────────
function bindEvents() {
  // 터치 기기 감지
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
  if (isTouch) document.body.classList.add('is-touch');

  $('btn-start').addEventListener('click', () => { audio.unlock(); audio.click(); startRace(); });
  $('btn-customize').addEventListener('click', () => { audio.unlock(); audio.click(); openCustomize('title'); });
  $('btn-title-sound').addEventListener('click', () => { audio.unlock(); toggleMute(); audio.click(); });
  $('btn-sound').addEventListener('click', () => { audio.unlock(); toggleMute(); });
  $('btn-pause').addEventListener('click', () => { audio.click(); togglePause(); });
  $('btn-resume').addEventListener('click', () => { audio.click(); resumeGame(); });
  $('btn-restart').addEventListener('click', () => { audio.click(); startRace(); });
  $('btn-quit').addEventListener('click', () => { audio.click(); quitToTitle(); });
  $('btn-cust-back').addEventListener('click', () => { audio.click(); closeCustomize(); });
  $('btn-cust-done').addEventListener('click', () => { audio.click(); closeCustomize(); });
  $('btn-again').addEventListener('click', () => { audio.click(); startRace(); });
  $('btn-finish-custom').addEventListener('click', () => { audio.click(); openCustomize('finish'); });
  $('btn-finish-home').addEventListener('click', () => { audio.click(); quitToTitle(); });
  $('btn-finish-save').addEventListener('click', () => { audio.click(); saveRecordCard(); });

  // 모바일 버튼 (포인터 이벤트 · 멀티터치)
  const holdBtn = (el, down, up) => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture?.(e.pointerId); } catch (err) { /* 합성 이벤트 등 캡처 불가 시 무시 */ }
      down();
    });
    el.addEventListener('pointerup', (e) => { e.preventDefault(); up && up(); });
    el.addEventListener('pointercancel', () => { up && up(); });
    el.addEventListener('lostpointercapture', () => { up && up(); });
  };
  holdBtn($('btn-left'), () => { audio.unlock(); changeLane(-1); });
  holdBtn($('btn-right'), () => { audio.unlock(); changeLane(1); });
  holdBtn($('btn-jump'), () => { audio.unlock(); doJump(); });
  holdBtn($('btn-sprint'), () => { audio.unlock(); input.sprint = true; }, () => { input.sprint = false; });

  // 캔버스 스와이프/드래그
  let pd = null;
  canvas.addEventListener('pointerdown', (e) => {
    audio.unlock();
    pd = { x: e.clientX, y: e.clientY, moved: 0 };
    if (S.mode === 'customize') { try { canvas.setPointerCapture?.(e.pointerId); } catch (err) { /* ignore */ } }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pd) return;
    const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
    if (S.mode === 'customize') {
      S.custAngle -= dx * 0.012;
      pd.x = e.clientX; pd.y = e.clientY;
      pd.moved += Math.abs(dx);
    } else {
      pd.moved += Math.abs(dx) + Math.abs(dy);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!pd) return;
    const dx = e.clientX - pd.x, dy = e.clientY - pd.y;
    if (S.mode === 'playing' && pd.moved < 90) {
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.2) changeLane(dx > 0 ? 1 : -1);
      else if (dy < -44 && Math.abs(dy) > Math.abs(dx)) doJump();
    }
    pd = null;
  });
  canvas.addEventListener('pointercancel', () => { pd = null; });

  // 키보드
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.code;
    if (k === 'ArrowLeft' || k === 'KeyA') { e.preventDefault(); changeLane(-1); }
    else if (k === 'ArrowRight' || k === 'KeyD') { e.preventDefault(); changeLane(1); }
    else if (k === 'ArrowUp' || k === 'KeyW') { e.preventDefault(); doJump(); }
    else if (k === 'Space') { e.preventDefault(); if (S.mode === 'playing') input.sprint = true; }
    else if (k === 'KeyP' || k === 'Escape') {
      e.preventDefault();
      if (S.mode === 'customize') closeCustomize();
      else if (S.mode === 'paused') resumeGame();
      else if (S.mode === 'playing') pauseGame();
    } else if (k === 'KeyM') { toggleMute(); }
    else if (k === 'Enter') {
      if (S.mode === 'title') startRace();
      else if (S.mode === 'finished') startRace();
      else if (S.mode === 'paused') resumeGame();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') input.sprint = false;
  });
  window.addEventListener('blur', () => { input.sprint = false; });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && S.mode === 'playing') pauseGame();
  });
}

// ───────── 부팅 ─────────
function boot() {
  resize();
  buildChips();
  syncMuteButtons();
  bindEvents();
  audio.muted = S.muted;
  audio.setMuted(S.muted);
  resolveEnv();
  updateTitleBest();
  setMode('title');
  lastNow = performance.now();
  requestAnimationFrame(frame);
  // 부팅 화면 숨김
  setTimeout(() => {
    const b = $('boot');
    b.classList.add('hide');
    setTimeout(() => { b.style.display = 'none'; }, 450);
    S.ready = true;
  }, 350);
  // 실황 날씨 (백그라운드)
  if (S.wxOv === 'auto') fetchLiveWeather();
}

boot();

// ───────── 테스트·디버그 공개 훅 ─────────
window.__BM = {
  GAME,
  get state() { return S; },
  api: {
    startRace, pauseGame, resumeGame, quitToTitle,
    togglePause, changeLane, doJump,
    openCustomize, closeCustomize,
    setCustom(patch, { rebuildBib = true } = {}) {
      S.custom = sanitizeCustom({ ...S.custom, ...patch });
      player.applyCustom(S.custom, { rebuildBib });
      writeSave();
      if (S.mode === 'customize') renderCustomizer();
    },
    setTodOverride(id) { S.todOv = id; writeSave(); resolveEnv(); },
    setWxOverride(id) { S.wxOv = id; writeSave(); resolveEnv(); },
    fetchLiveWeather,
    setAutoPilot(v) { S.autoPilot = !!v; },
    setTimeScale(v) { S.timeScale = Math.max(0, Number(v) || 0); },
    setSprint(v) { input.sprint = !!v; },
    setSeed(n) { S.raceSeed = (n >>> 0) || 1; if (S.mode !== 'playing') buildRace(); },
    teleport(s) { S.sRaw = Math.max(0, Math.min(L - 1, s)); S.s = modS(S.sRaw); S.sectionId = sectionAt(S.s).id; S.flag200 = S.sRaw >= L - 200; },
    freeze(s) { if (s != null) this.teleport(s); S.timeScale = 0; },
    unfreeze(v = 1) { S.timeScale = Number(v) || 1; },
    getSnapshot() {
      return {
        mode: S.mode, ready: S.ready, s: Number(S.sRaw.toFixed(2)), section: S.sectionId, sectionsVisited: S.sectionsVisited.slice(),
        time: Number(S.raceTime.toFixed(2)), speed: Number(S.speed.toFixed(2)), stamina: Number(S.stamina.toFixed(1)),
        sprinting: S.sprinting, laneIdx: S.laneIdx, laneX: Number(S.laneX.toFixed(2)), y: Number(S.y.toFixed(2)), airborne: S.airborne,
        hits: S.hits, cups: S.cups, gels: S.gels, objects: S.objects.length, rivals: S.rivals,
        tod: S.tod, weather: S.weather, todOv: S.todOv, wxOv: S.wxOv, liveWx: S.liveWx ? { ok: !!S.liveWx.ok, weather: S.liveWx.weather, temp: S.liveWx.temp } : null,
        custom: { ...S.custom }, best: S.best ? { ...S.best } : null,
        result: S.lastResult ? {
          time: Number(S.lastResult.time.toFixed(2)), medal: S.lastResult.medal.id, isRecord: S.lastResult.isRecord,
          hits: S.lastResult.hits, cups: S.lastResult.cups, gels: S.lastResult.gels,
        } : null,
        render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles },
        envApplied: { top: env.state.top.getHexString(), lamp: env.state.lamp, led: env.state.led },
        envFx: { rain: env.rain.visible, snow: env.snow.visible, stars: env.stars.visible, fog: Number(env.fog.density.toFixed(5)) },
        timeScale: S.timeScale, autoPilot: S.autoPilot,
      };
    },
  },
};
