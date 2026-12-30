// 모두의 마라톤 부산 — 공용 설정 · 문구 · 커스터마이징 옵션
// 원철프로그램연구소 (Everyone's Marathon Busan)

export const GAME = {
  title: '모두의 마라톤 부산',
  titleEn: "EVERYONE'S MARATHON BUSAN",
  tagline: '광안리 → 해운대·벡스코 → 광안대교 → 피니시',
  studio: '원철프로그램연구소',
  version: '1.0.0',
  storageKey: 'busanMarathon_v1',
  site: 'https://woncheollab.com/busan-marathon/',
};

// ── 조작감·밸런스 상수 ─────────────────────────────
export const PHYS = {
  laneWidth: 3.6,            // 레인 간격 (m)
  roadHalf: 6.2,             // 도로 반폭 (m)
  baseSpeed: 19.5,           // 기본 주속 (m/s)
  sprintMul: 1.5,            // 스퍼트 배율
  gelMul: 1.32,              // 에너지젤 배율
  gelTime: 4.0,              // 젤 지속 (s)
  stumbleMul: 0.5,           // 충돌 직후 감속 배율
  stumbleTime: 1.15,         // 충돌 회복 시간 (s)
  invulnTime: 1.0,           // 충돌 무적 (s)
  lateralSpeed: 15.0,        // 레인 이동 속도 (m/s)
  jumpVel: 6.6,              // 점프 초기 속도 (m/s)
  gravity: 20.0,             // 중력
  staminaMax: 100,
  sprintDrain: 24,           // 스퍼트 소모 (/s)
  staminaRegen: 7.5,         // 기본 회복 (/s)
  regenDelay: 0.7,           // 스퍼트 후 회복 지연 (s)
  cupGain: 36,               // 급수 회복
  gelGain: 14,               // 젤 추가 회복
  cupScore: 50,
  gelScore: 120,
  weather: {
    clear: { speed: 1.0, grip: 1.0, label: '맑음' },
    rain: { speed: 0.965, grip: 0.82, label: '비' },
    snow: { speed: 0.94, grip: 0.68, label: '눈' },
  },
};

// 완주 등급 (초) — 60~90초 판 기준
export const MEDALS = [
  { id: 'gold', name: '금메달', icon: '🥇', max: 66.0, color: '#f5b400', msg: '광안대교를 접수한 완벽한 레이스!' },
  { id: 'silver', name: '은메달', icon: '🥈', max: 75.0, color: '#8a98ab', msg: '흔들림 없는 안정적인 페이스!' },
  { id: 'bronze', name: '동메달', icon: '🥉', max: 88.0, color: '#c27a3a', msg: '끝까지 해낸 멋진 완주!' },
  { id: 'finisher', name: '피니셔', icon: '🏅', max: Infinity, color: '#2f9bff', msg: '완주가 곧 승리 — 다음엔 더 빠르게!' },
];

// ── 시간대·날씨 ─────────────────────────────────
export const TOD_OPTIONS = [
  { id: 'auto', label: '자동', icon: '🕒' },
  { id: 'day', label: '낮', icon: '☀️' },
  { id: 'sunset', label: '노을', icon: '🌇' },
  { id: 'night', label: '밤', icon: '🌙' },
];
export const TOD_LABEL = { day: '낮', sunset: '노을', night: '밤' };
export const TOD_ICON = { day: '☀️', sunset: '🌇', night: '🌙' };

export const WX_OPTIONS = [
  { id: 'auto', label: '자동', icon: '📡' },
  { id: 'clear', label: '맑음', icon: '🌤️' },
  { id: 'rain', label: '비', icon: '🌧️' },
  { id: 'snow', label: '눈', icon: '❄️' },
];
export const WX_LABEL = { clear: '맑음', rain: '비', snow: '눈' };
export const WX_ICON = { clear: '🌤️', rain: '🌧️', snow: '❄️' };

// 부산 광안리 좌표 — Open-Meteo 실황
export const BUSAN_GWANGALLI = { lat: 35.1532, lon: 129.1187, name: '부산 광안리' };

// ── 캐릭터 꾸미기 옵션 ─────────────────────────────
export const SKINS = [
  { name: '밝은 살구', color: '#ffd6b5' },
  { name: '웜 베이지', color: '#f2be92' },
  { name: '태닝 브론즈', color: '#cd8f5f' },
  { name: '딥 브라운', color: '#8d5a3a' },
];
export const BODIES = [
  { name: '슬림', sx: 0.9, sz: 0.88 },
  { name: '보통', sx: 1.0, sz: 1.0 },
  { name: '든든', sx: 1.14, sz: 1.14 },
];
export const HATS = [
  { id: 'hair', name: '헤어', icon: '💇' },
  { id: 'cap', name: '캡모자', icon: '🧢' },
  { id: 'headband', name: '헤드밴드', icon: '🎽' },
  { id: 'beanie', name: '비니', icon: '🧶' },
  { id: 'bucket', name: '버킷햇', icon: '👒' },
];
export const HAT_COLORS = [
  { name: '화이트', color: '#f5f5ef' },
  { name: '블랙', color: '#252935' },
  { name: '레드', color: '#ff5252' },
  { name: '스카이', color: '#37a2ff' },
  { name: '옐로', color: '#ffd23f' },
  { name: '민트', color: '#2fd3a6' },
];
export const TOPS = [
  { name: '스카이 블루', color: '#2aa3ff' },
  { name: '코랄 레드', color: '#ff5c5f' },
  { name: '네이비', color: '#243a78' },
  { name: '민트', color: '#22c9a0' },
  { name: '선샤인 옐로', color: '#ffc42e' },
  { name: '퍼플', color: '#8a5cf6' },
  { name: '화이트', color: '#f6f6f1' },
  { name: '블랙', color: '#20242f' },
];
export const BOTTOMS = [
  { name: '블랙', color: '#20242f' },
  { name: '네이비', color: '#26407a' },
  { name: '그레이', color: '#8b95a6' },
  { name: '레드', color: '#e63c4b' },
  { name: '화이트', color: '#f0f0ea' },
];
export const SHOES = [
  { name: '화이트', color: '#f6f6f0' },
  { name: '네온 옐로', color: '#d7ff3c' },
  { name: '레드', color: '#ff4040' },
  { name: '블루', color: '#2e7cff' },
  { name: '블랙', color: '#22252e' },
];
export const ACCS = [
  { id: 'none', name: '없음', icon: '🚫' },
  { id: 'sunglasses', name: '선글라스', icon: '🕶️' },
  { id: 'goggles', name: '스포츠 고글', icon: '🥽' },
];

export const DEFAULT_CUSTOM = {
  skin: 0,
  body: 1,
  hat: 'cap',
  hatColor: 2,
  top: 0,
  bottom: 0,
  shoes: 1,
  acc: 'sunglasses',
  number: 1004,
};

export function sanitizeCustom(c) {
  const d = { ...DEFAULT_CUSTOM };
  if (!c || typeof c !== 'object') return d;
  const pick = (v, arr, fb) => (Number.isInteger(v) && v >= 0 && v < arr.length ? v : fb);
  const pickId = (v, arr, fb) => (arr.some((o) => o.id === v) ? v : fb);
  return {
    skin: pick(c.skin, SKINS, d.skin),
    body: pick(c.body, BODIES, d.body),
    hat: pickId(c.hat, HATS, d.hat),
    hatColor: pick(c.hatColor, HAT_COLORS, d.hatColor),
    top: pick(c.top, TOPS, d.top),
    bottom: pick(c.bottom, BOTTOMS, d.bottom),
    shoes: pick(c.shoes, SHOES, d.shoes),
    acc: pickId(c.acc, ACCS, d.acc),
    number: clampNumber(c.number),
  };
}

export function clampNumber(n) {
  let v = parseInt(n, 10);
  if (!Number.isFinite(v)) v = DEFAULT_CUSTOM.number;
  return Math.max(1, Math.min(9999, v));
}

// ── 유틸 ───────────────────────────────────────
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(sec) {
  if (!Number.isFinite(sec)) sec = 0;
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  const whole = Math.floor(r);
  const tenth = Math.floor((r - whole) * 10);
  return `${String(m).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenth}`;
}

export function fmtTimeLong(sec) {
  if (!Number.isFinite(sec)) return '-';
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}분 ${r.toFixed(1)}초`;
}
