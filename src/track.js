// 코스(트랙) 수학 — 광안리 → 해운대·마린시티 → 벡스코 → 광안대교 → 피니시 순환 코스
// 둥근 직사각형 순환로: 아래(남) 변=광안리, 오른(동) 변=해운대, 위(북) 변=벡스코, 왼(서) 변=광안대교
import * as THREE from 'three';

export const R_INNER = 70;
export const HALF_X = 170; // x ∈ [-170, 170]
export const HALF_Z = 220; // z ∈ [-220, 220]
const ARC = (Math.PI * R_INNER) / 2; // 109.9557

// 구간 끝 누적 거리(m): 직선·호의 경계
export const PIECE_ENDS = [
  0,
  200,
  200 + ARC,
  500 + ARC,
  500 + 2 * ARC,
  700 + 2 * ARC,
  700 + 3 * ARC,
  1000 + 3 * ARC,
  1000 + 4 * ARC,
];
export const L = PIECE_ENDS[8]; // 1439.82 m

export const SECTIONS = [
  { id: 1, name: '광안리 해수욕장', short: '광안리', emoji: '🏖️', s0: 0, s1: PIECE_ENDS[2], color: '#ffab3d', accent: '#ff8a1f' },
  { id: 2, name: '해운대 해변 · 마린시티', short: '해운대', emoji: '🌴', s0: PIECE_ENDS[2], s1: PIECE_ENDS[4], color: '#3fa9ff', accent: '#1e8fff' },
  { id: 3, name: '벡스코 BEXCO', short: '벡스코', emoji: '🏛️', s0: PIECE_ENDS[4], s1: PIECE_ENDS[6], color: '#8f7bff', accent: '#6c56ff' },
  { id: 4, name: '광안대교 → 피니시', short: '광안대교', emoji: '🌉', s0: PIECE_ENDS[6], s1: L, color: '#ff5d8f', accent: '#ff2f75' },
];

// 광안대교 데크(고가) 프로필 — 4구간(왼쪽 직선+모서리) 안에서
export const BRIDGE = {
  sStart: PIECE_ENDS[6], // 1029.87 (왼쪽 위 모서리 끝)
  rampUp: 85,
  rampDownStart: 230,
  rampDown: 100,
  height: 8,
  tower1: 100, // sStart 기준 오프셋
  tower2: 195,
};

const PIECES = [
  { type: 'line', x0: -100, z0: 220, dx: 1, dz: 0, len: 200 },
  { type: 'arc', cx: 100, cz: 150, a0: Math.PI / 2, a1: 0, len: ARC },
  { type: 'line', x0: 170, z0: 150, dx: 0, dz: -1, len: 300 },
  { type: 'arc', cx: 100, cz: -150, a0: 0, a1: -Math.PI / 2, len: ARC },
  { type: 'line', x0: 100, z0: -220, dx: -1, dz: 0, len: 200 },
  { type: 'arc', cx: -100, cz: -150, a0: -Math.PI / 2, a1: -Math.PI, len: ARC },
  { type: 'line', x0: -170, z0: -150, dx: 0, dz: 1, len: 300 },
  { type: 'arc', cx: -100, cz: 150, a0: Math.PI, a1: Math.PI / 2, len: ARC },
];

export function modS(s) {
  s = s % L;
  if (s < 0) s += L;
  return s;
}

function smooth01(x) {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
}

export function elevAt(s) {
  const ss = modS(s);
  const t = ss - BRIDGE.sStart;
  if (t <= 0 || t > BRIDGE.rampDownStart + BRIDGE.rampDown) return 0;
  if (t < BRIDGE.rampUp) return BRIDGE.height * smooth01(t / BRIDGE.rampUp);
  if (t < BRIDGE.rampDownStart) return BRIDGE.height;
  return BRIDGE.height * (1 - smooth01((t - BRIDGE.rampDownStart) / BRIDGE.rampDown));
}

export function onDeck(s) {
  const ss = modS(s);
  const t = ss - BRIDGE.sStart;
  return t > BRIDGE.rampUp * 0.55 && t < BRIDGE.rampDownStart + BRIDGE.rampDown * 0.45;
}

export function sectionAt(s) {
  const ss = modS(s);
  for (const sec of SECTIONS) if (ss >= sec.s0 && ss < sec.s1) return sec;
  return SECTIONS[0];
}

// 위치·방향 계산: out = {x, z, tx, tz}
export function sampleAt(s, out = {}) {
  const ss = modS(s);
  let i = 0;
  while (i < 7 && ss >= PIECE_ENDS[i + 1]) i++;
  const pc = PIECES[i];
  const d = ss - PIECE_ENDS[i];
  if (pc.type === 'line') {
    out.x = pc.x0 + pc.dx * d;
    out.z = pc.z0 + pc.dz * d;
    out.tx = pc.dx;
    out.tz = pc.dz;
  } else {
    const a = pc.a0 + ((pc.a1 - pc.a0) * d) / pc.len;
    out.x = pc.cx + R_INNER * Math.cos(a);
    out.z = pc.cz + R_INNER * Math.sin(a);
    out.tx = Math.sin(a);
    out.tz = -Math.cos(a);
  }
  return out;
}

const _s = {};
export function worldPoint(s, lateral, y, target = new THREE.Vector3()) {
  sampleAt(s, _s);
  const rx = -_s.tz;
  const rz = _s.tx;
  return target.set(_s.x + rx * lateral, elevAt(s) + (y || 0), _s.z + rz * lateral);
}

export function yawAt(s) {
  sampleAt(s, _s);
  return Math.atan2(_s.tx, _s.tz);
}

const _fi = {}, _fj = {};
// 위치·접선·오른쪽 벡터(로컬)
export function frameAt(s) {
  const p = { ...sampleAt(s, _fi) };
  const t = new THREE.Vector3(p.tx, 0, p.tz);
  const r = new THREE.Vector3(-p.tz, 0, p.tx);
  return { x: p.x, z: p.z, y: elevAt(s), tx: p.tx, tz: p.tz, t, r };
}

// ── 리본(띠) 지오메트리 ────────────────────────────
const _tmp = new THREE.Color();
const _p = new THREE.Vector3();

function val(v, s) {
  return typeof v === 'function' ? v(s) : v;
}

/**
 * 도로·모래·광장 등 수평 띠
 * opts: { s0, s1, step, offL, offR (숫자|함수, 왼쪽<오른쪽), yL, yR (도로면 기준 높이), colorFn(s, t01) → THREE.Color|string, closed }
 */
export function buildRibbon(opts) {
  const { s0 = 0, s1 = L, step = 4, offL, offR, yL = 0, yR = 0, colorFn, closed = (s0 === 0 && s1 === L), uv = false } = opts;
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const positions = [];
  const colors = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const col = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const s = closed && i === n ? s0 : Math.min(s1, s0 + i * ((s1 - s0) / n));
    const ss = s + 1e-4;
    const ol = val(offL, ss);
    const or = val(offR, ss);
    const yl = val(yL, ss);
    const yr = val(yR, ss);
    const a = worldPoint(ss, ol, yl, new THREE.Vector3());
    const b = worldPoint(ss, or, yr, new THREE.Vector3());
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    normals.push(0, 1, 0, 0, 1, 0);
    if (uv) uvs.push(0, i / n, 1, i / n);
    if (colorFn) {
      const c1 = colorFn(ss, 0, col);
      colors.push(c1.r, c1.g, c1.b);
      const c2 = colorFn(ss, 1, col);
      colors.push(c2.r, c2.g, c2.b);
    }
    if (i < n) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

/** 수직 벽 띠 (교량 측면·난간·담장) — 도로면 기준 yBottom..yTop */
export function buildWall(opts) {
  const { s0, s1, step = 4, off, yBottom, yTop, colorFn, closed = false, flip = false } = opts;
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const positions = [], colors = [], normals = [], indices = [];
  const col = new THREE.Color();
  for (let i = 0; i <= n; i++) {
    const s = closed && i === n ? s0 : Math.min(s1, s0 + i * ((s1 - s0) / n));
    const ss = s + 1e-4;
    const o = val(off, ss);
    const yb = val(yBottom, ss);
    const yt = val(yTop, ss);
    const a = worldPoint(ss, o, yb, new THREE.Vector3());
    const b = worldPoint(ss, o, yt, new THREE.Vector3());
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
    // 대략적인 옆면 노멀
    sampleAt(ss, _fi);
    const nx = -(-_fi.tz), nz = -(_fi.tx); // -right
    const sgn = flip ? 1 : -1;
    normals.push(nx * sgn, 0, nz * sgn, nx * sgn, 0, nz * sgn);
    if (colorFn) {
      const c = colorFn(ss, col);
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    if (i < n) {
      const k = i * 2;
      if (!flip) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      else indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

// ── 도로 색상 (구간별 · 경계 블렌딩) ─────────────────
const ROAD_COLORS = {
  1: new THREE.Color('#66707d'),
  2: new THREE.Color('#565f6c'),
  3: new THREE.Color('#b9b2a3'),
  4: new THREE.Color('#474e5b'),
};

export function roadColorAt(s, t01, out) {
  const ss = modS(s);
  const sec = sectionAt(ss);
  out.copy(ROAD_COLORS[sec.id]);
  // 구간 경계 ±5m 블렌딩
  for (const b of SECTIONS) {
    const edge = b.s1;
    const dist = ss - edge;
    if (Math.abs(dist) < 5 && b.id < 4) {
      const next = ROAD_COLORS[b.id + 1];
      const k = smooth01((dist + 5) / 10);
      out.copy(ROAD_COLORS[b.id]).lerp(next, k);
    }
  }
  // 3구간(벡스코 광장)은 타일 느낌의 약한 줄무늬
  if (sec.id === 3) {
    const stripe = Math.floor(ss / 3) % 2 === 0 ? 1.035 : 0.965;
    out.multiplyScalar(stripe);
  }
  return out;
}

// ── 코스 전체 도로·차선·연석·눈 덮임용 등록 ─────────────
export function buildRoad(group) {
  const snowables = [];
  const roadMat = new THREE.MeshLambertMaterial({ vertexColors: true });

  // 도로 본체 (닫힌 순환)
  const half = 6.2;
  const roadGeo = buildRibbon({
    s0: 0, s1: L, step: 3,
    offL: -half, offR: half,
    colorFn: (s, t, c) => roadColorAt(s, t, c),
    closed: true,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.name = 'road';
  group.add(roadMesh);
  snowables.push({ geom: roadGeo, base: roadGeo.attributes.color.array.slice(), k: 0.8 });

  // 차선 점선 (레인 경계 ±1.8m)
  const dashPos = [], dashIdx = [], dashNrm = [];
  const dashLen = 2.8, period = 7.0, dashHalf = 0.085;
  let vi = 0;
  for (let s = 0; s < L; s += period) {
    for (const lat of [-1.8, 1.8]) {
      const a = worldPoint(s, lat - dashHalf, 0.02, new THREE.Vector3());
      const b = worldPoint(s, lat + dashHalf, 0.02, new THREE.Vector3());
      const c = worldPoint(s + dashLen, lat - dashHalf, 0.02, new THREE.Vector3());
      const d = worldPoint(s + dashLen, lat + dashHalf, 0.02, new THREE.Vector3());
      dashPos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      for (let q = 0; q < 4; q++) dashNrm.push(0, 1, 0);
      dashIdx.push(vi, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2);
      vi += 4;
    }
  }
  const dashGeo = new THREE.BufferGeometry();
  dashGeo.setAttribute('position', new THREE.Float32BufferAttribute(dashPos, 3));
  dashGeo.setAttribute('normal', new THREE.Float32BufferAttribute(dashNrm, 3));
  dashGeo.setIndex(dashIdx);
  const dashMat = new THREE.MeshLambertMaterial({ color: '#f4f4ee' });
  group.add(new THREE.Mesh(dashGeo, dashMat));

  // 도로 가장자리 흰 실선
  const edgeMat = new THREE.MeshLambertMaterial({ color: '#f1f1ea' });
  for (const lat of [-5.55, 5.55]) {
    const g = buildRibbon({ s0: 0, s1: L, step: 4, offL: lat - 0.09, offR: lat + 0.09, yL: 0.025, yR: 0.025, closed: true });
    group.add(new THREE.Mesh(g, edgeMat));
  }

  // 연석 (도로 양옆 낮은 턱)
  const curbMat = new THREE.MeshLambertMaterial({ color: '#d9dde2' });
  const curbWallMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
  {
    for (const side of [-1, 1]) {
      const lat = side * (half + 0.02);
      const g = buildWall({
        s0: 0, s1: L, step: 4, off: lat, yBottom: 0, yTop: 0.16,
        colorFn: (s, c) => c.set(sectionAt(s).id === 3 ? '#e8e2d4' : '#d9dde2'),
        closed: true,
      });
      group.add(new THREE.Mesh(g, curbWallMat));
      const top = buildRibbon({ s0: 0, s1: L, step: 4, offL: lat - 0.12, offR: lat + 0.12, yL: 0.16, yR: 0.16, closed: true });
      group.add(new THREE.Mesh(top, curbMat));
    }
  }

  return { snowables, roadMat };
}
