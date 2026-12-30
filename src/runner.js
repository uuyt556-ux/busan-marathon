// 러너 캐릭터 모델 (로우폴리) — 꾸미기 옵션 실시간 반영 · 달리기 애니메이션
import * as THREE from 'three';
import { SKINS, BODIES, HATS, HAT_COLORS, TOPS, BOTTOMS, SHOES, ACCS, sanitizeCustom, mulberry32 } from './config.js';
import { makeBibTexture } from './textures.js';

// 공유 지오메트리
const G = {
  head: new THREE.SphereGeometry(0.155, 16, 12),
  eye: new THREE.SphereGeometry(0.026, 8, 6),
  torso: new THREE.CylinderGeometry(0.165, 0.185, 0.54, 14),
  shorts: new THREE.CylinderGeometry(0.185, 0.2, 0.24, 14),
  pelvis: new THREE.SphereGeometry(0.17, 12, 8),
  upperArm: new THREE.CapsuleGeometry(0.052, 0.2, 3, 8),
  forearm: new THREE.CapsuleGeometry(0.045, 0.2, 3, 8),
  hand: new THREE.SphereGeometry(0.055, 8, 6),
  thigh: new THREE.CapsuleGeometry(0.085, 0.25, 3, 8),
  shin: new THREE.CapsuleGeometry(0.062, 0.23, 3, 8),
  shoe: new THREE.BoxGeometry(0.125, 0.105, 0.29),
  sole: new THREE.BoxGeometry(0.135, 0.035, 0.3),
  bib: new THREE.PlaneGeometry(0.27, 0.2),
  // 모자
  hair: new THREE.SphereGeometry(0.166, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.46),
  hairBack: new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
  capDome: new THREE.SphereGeometry(0.172, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.52),
  capBrim: new THREE.CylinderGeometry(0.15, 0.16, 0.022, 18),
  band: new THREE.CylinderGeometry(0.166, 0.166, 0.055, 18, 1, true),
  beanieDome: new THREE.SphereGeometry(0.176, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
  beanieCuff: new THREE.CylinderGeometry(0.178, 0.178, 0.075, 16, 1, false),
  pom: new THREE.SphereGeometry(0.045, 8, 6),
  bucketCrown: new THREE.CylinderGeometry(0.145, 0.185, 0.16, 16),
  bucketBrim: new THREE.CylinderGeometry(0.3, 0.31, 0.02, 20),
  lens: new THREE.BoxGeometry(0.088, 0.052, 0.024),
  bridge: new THREE.BoxGeometry(0.05, 0.014, 0.02),
  visor: new THREE.BoxGeometry(0.25, 0.068, 0.035),
  strap: new THREE.TorusGeometry(0.16, 0.014, 6, 18),
};

function lam(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}

export class RunnerRig {
  constructor(custom, { bib = true, simple = false } = {}) {
    this.simple = simple;
    this.custom = sanitizeCustom(custom);
    this.group = new THREE.Group();
    this.group.name = 'runner';
    this.phase = 0;
    this.time = 0;
    this.curSpeed = 0;

    this.mats = {
      skin: lam('#ffd6b5'),
      top: lam('#2aa3ff'),
      bottom: lam('#20242f'),
      shoes: lam('#d7ff3c'),
      sole: lam('#f6f6f0'),
      hat: lam('#37a2ff'),
      hair: lam('#2c2119'),
      acc: lam('#14161d'),
      goggle: lam('#3fe6ff', { emissive: new THREE.Color('#1aa8cc'), emissiveIntensity: 0.55 }),
      bib: lam('#ffffff'),
    };

    const m = this.mats;
    const rig = new THREE.Group();
    this.rig = rig;
    this.group.add(rig);

    const body = new THREE.Group();
    this.body = body;
    rig.add(body);

    // ── 골반·반바지
    const hips = new THREE.Group();
    hips.position.y = 0.92;
    this.hips = hips;
    body.add(hips);

    const shorts = new THREE.Mesh(G.shorts, m.bottom);
    shorts.position.y = -0.04;
    shorts.scale.z = 0.8;
    hips.add(shorts);
    const pelvis = new THREE.Mesh(G.pelvis, m.bottom);
    pelvis.position.y = 0.03;
    pelvis.scale.set(1, 0.7, 0.8);
    hips.add(pelvis);

    // ── 상체
    const torsoGroup = new THREE.Group();
    this.torsoGroup = torsoGroup;
    hips.add(torsoGroup);
    const torso = new THREE.Mesh(G.torso, m.top);
    torso.position.y = 0.3;
    torso.scale.z = 0.74;
    torsoGroup.add(torso);
    // 어깨 라인 (싱글렛 느낌)
    if (!simple) {
      this.bibFront = new THREE.Mesh(G.bib, m.bib);
      this.bibFront.position.set(0, 0.33, 0.137);
      torsoGroup.add(this.bibFront);
      this.bibBack = new THREE.Mesh(G.bib, m.bib);
      this.bibBack.position.set(0, 0.33, -0.137);
      this.bibBack.rotation.y = Math.PI;
      torsoGroup.add(this.bibBack);
      this.bibTex = null;
    }
    // 목
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 8), m.skin);
    neck.position.y = 0.6;
    torsoGroup.add(neck);

    // ── 머리
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.64;
    this.headGroup = headGroup;
    torsoGroup.add(headGroup);
    const head = new THREE.Mesh(G.head, m.skin);
    head.position.y = 0.05;
    headGroup.add(head);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(G.eye, m.acc);
      eye.position.set(sx * 0.056, 0.075, 0.132);
      headGroup.add(eye);
    }
    // 입 (미소)
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), lam('#b4553f'));
    mouth.position.set(0, -0.015, 0.146);
    headGroup.add(mouth);

    // 모자 그룹들
    this.hatGroups = {};
    const mk = (key, meshes) => {
      const g = new THREE.Group();
      for (const mesh of meshes) g.add(mesh);
      g.visible = false;
      headGroup.add(g);
      this.hatGroups[key] = g;
    };
    // 헤어 (기본 머리카락)
    {
      const h1 = new THREE.Mesh(G.hair, m.hair);
      h1.position.y = 0.075;
      h1.rotation.x = -0.18;
      const h2 = new THREE.Mesh(G.hairBack, m.hair);
      h2.position.y = 0.05;
      h2.rotation.x = -0.32;
      h2.scale.set(1.02, 1.0, 1.04);
      mk('hair', [h1, h2]);
    }
    {
      const dome = new THREE.Mesh(G.capDome, m.hat);
      dome.position.y = 0.108;
      dome.rotation.x = -0.14;
      dome.scale.set(0.96, 0.92, 0.96);
      const brim = new THREE.Mesh(G.capBrim, m.hat);
      brim.position.set(0, 0.116, 0.1);
      brim.rotation.x = 0.1;
      brim.scale.set(1.02, 1, 1);
      mk('cap', [dome, brim]);
    }
    {
      const band = new THREE.Mesh(G.band, m.hat);
      band.material.side = THREE.DoubleSide;
      band.position.y = 0.13;
      mk('headband', [band]);
    }
    {
      const dome = new THREE.Mesh(G.beanieDome, m.hat);
      dome.position.y = 0.105;
      const cuff = new THREE.Mesh(G.beanieCuff, m.hat);
      cuff.position.y = 0.142;
      cuff.scale.y = 0.72;
      const pom = new THREE.Mesh(G.pom, m.sole);
      pom.position.y = 0.262;
      mk('beanie', [dome, cuff, pom]);
    }
    {
      const crown = new THREE.Mesh(G.bucketCrown, m.hat);
      crown.position.y = 0.17;
      const brim = new THREE.Mesh(G.bucketBrim, m.hat);
      brim.position.y = 0.095;
      mk('bucket', [crown, brim]);
    }

    // 액세서리
    {
      const g = new THREE.Group();
      for (const sx of [-1, 1]) {
        const l = new THREE.Mesh(G.lens, m.acc);
        l.position.set(sx * 0.062, 0.078, 0.148);
        g.add(l);
      }
      const br = new THREE.Mesh(G.bridge, m.acc);
      br.position.set(0, 0.086, 0.15);
      g.add(br);
      g.visible = false;
      headGroup.add(g);
      this.accGroups = { sunglasses: g };
    }
    {
      const g = new THREE.Group();
      const v = new THREE.Mesh(G.visor, m.goggle);
      v.position.set(0, 0.08, 0.14);
      g.add(v);
      const st = new THREE.Mesh(G.strap, m.acc);
      st.position.y = 0.08;
      st.rotation.x = Math.PI / 2;
      g.add(st);
      g.visible = false;
      headGroup.add(g);
      this.accGroups.goggles = g;
    }

    // ── 팔
    const mkArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.235, 0.49, 0);
      torsoGroup.add(shoulder);
      const upper = new THREE.Mesh(G.upperArm, m.skin);
      upper.position.y = -0.14;
      shoulder.add(upper);
      // 민소매 싱글렛 어깨끈
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.15), m.top);
      strap.position.set(-side * 0.035, 0.035, 0);
      shoulder.add(strap);
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);
      const fore = new THREE.Mesh(G.forearm, m.skin);
      fore.position.y = -0.12;
      elbow.add(fore);
      const hand = new THREE.Mesh(G.hand, m.skin);
      hand.position.y = -0.255;
      elbow.add(hand);
      return { shoulder, elbow };
    };
    this.armL = mkArm(1);
    this.armR = mkArm(-1);

    // ── 다리
    const mkLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.105, 0, 0);
      hips.add(hip);
      const thigh = new THREE.Mesh(G.thigh, m.skin);
      thigh.position.y = -0.21;
      hip.add(thigh);
      // 반바지 다리 부분
      const legShorts = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.1, 0.17, 10), m.bottom);
      legShorts.position.y = -0.07;
      hip.add(legShorts);
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);
      const shin = new THREE.Mesh(G.shin, m.skin);
      shin.position.y = -0.18;
      knee.add(shin);
      // 양말
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.09, 10), m.sole);
      sock.position.y = -0.32;
      knee.add(sock);
      const shoe = new THREE.Mesh(G.shoe, m.shoes);
      shoe.position.set(0, -0.385, 0.05);
      knee.add(shoe);
      const sole = new THREE.Mesh(G.sole, m.sole);
      sole.position.set(0, -0.445, 0.05);
      knee.add(sole);
      return { hip, knee };
    };
    this.legL = mkLeg(1);
    this.legR = mkLeg(-1);

    this.applyCustom(this.custom, { rebuildBib: bib });
  }

  applyCustom(custom, { rebuildBib = true } = {}) {
    const c = sanitizeCustom(custom);
    this.custom = c;
    const m = this.mats;
    m.skin.color.set(SKINS[c.skin].color);
    m.top.color.set(TOPS[c.top].color);
    m.bottom.color.set(BOTTOMS[c.bottom].color);
    m.shoes.color.set(SHOES[c.shoes].color);
    m.hat.color.set(HAT_COLORS[c.hatColor].color);
    // 모자: 기본 'hair'는 헤어 + 나머지 모자에도 헤어를 살짝 보이게
    for (const k of Object.keys(this.hatGroups)) this.hatGroups[k].visible = false;
    // 머리카락은 모자와 무관하게 항상 보이고(밑단이 보임), 모자를 함께 표시
    this.hatGroups.hair.visible = true;
    if (c.hat !== 'hair' && this.hatGroups[c.hat]) this.hatGroups[c.hat].visible = true;
    for (const k of Object.keys(this.accGroups)) this.accGroups[k].visible = false;
    if (c.acc !== 'none' && this.accGroups[c.acc]) this.accGroups[c.acc].visible = true;
    const b = BODIES[c.body];
    this.body.scale.set(b.sx, 1, b.sz);
    if (rebuildBib && this.bibFront) {
      const tex = makeBibTexture(c.number);
      const old = this.bibTex;
      for (const mesh of [this.bibFront, this.bibBack]) {
        mesh.material = new THREE.MeshLambertMaterial({ map: tex });
      }
      if (old && old.map) old.map.dispose();
      // 이전 머티리얼 정리
      this.bibTex = tex;
    }
  }

  /**
   * a: { mode: 'idle'|'run'|'celebrate', speed, airborne, stumbleT }
   */
  update(dt, a = {}) {
    const mode = a.mode || 'idle';
    this.time += dt;
    const speed = a.speed || 0;
    const sprintK = Math.min(1, Math.max(0, (speed - 19) / 10));
    const amp = 0.72 + sprintK * 0.3;

    if (mode === 'run') {
      const freq = 1.7 + speed * 0.052;
      this.phase += dt * freq * Math.PI * 2;
      const ph = this.phase;
      const air = a.airborne;
      if (air) {
        this.legL.hip.rotation.x = -0.95;
        this.legR.hip.rotation.x = 0.35;
        this.legL.knee.rotation.x = 1.35;
        this.legR.knee.rotation.x = 0.55;
        this.armL.shoulder.rotation.x = -1.5;
        this.armR.shoulder.rotation.x = 1.1;
        this.armL.elbow.rotation.x = -1.0;
        this.armR.elbow.rotation.x = -0.6;
      } else {
        this.legL.hip.rotation.x = -Math.sin(ph) * amp;
        this.legR.hip.rotation.x = Math.sin(ph) * amp;
        this.legL.knee.rotation.x = Math.max(0, Math.sin(ph + 1.0)) * (1.05 + sprintK * 0.35);
        this.legR.knee.rotation.x = Math.max(0, Math.sin(ph + 1.0 + Math.PI)) * (1.05 + sprintK * 0.35);
        this.armL.shoulder.rotation.x = Math.sin(ph) * amp * 0.95;
        this.armR.shoulder.rotation.x = -Math.sin(ph) * amp * 0.95;
        this.armL.elbow.rotation.x = -1.25 - Math.max(0, Math.sin(ph)) * 0.4;
        this.armR.elbow.rotation.x = -1.25 - Math.max(0, -Math.sin(ph)) * 0.4;
        this.armL.shoulder.rotation.z = 0.12;
        this.armR.shoulder.rotation.z = -0.12;
      }
      this.rig.position.y = air ? 0 : Math.abs(Math.sin(ph)) * (0.05 + sprintK * 0.03);
      this.rig.rotation.x = 0.03 + sprintK * 0.09; // 속도에 따른 상체 기울기
      this.torsoGroup.rotation.y = Math.sin(ph) * 0.09;
      this.headGroup.rotation.x = -0.04 - sprintK * 0.05;
    } else if (mode === 'celebrate') {
      const t = this.time;
      this.armL.shoulder.rotation.x = -2.5 + Math.sin(t * 8) * 0.2;
      this.armR.shoulder.rotation.x = -2.5 - Math.sin(t * 8) * 0.2;
      this.armL.shoulder.rotation.z = 0.45;
      this.armR.shoulder.rotation.z = -0.45;
      this.armL.elbow.rotation.x = -0.25;
      this.armR.elbow.rotation.x = -0.25;
      this.legL.hip.rotation.x = 0;
      this.legR.hip.rotation.x = 0;
      this.legL.knee.rotation.x = 0;
      this.legR.knee.rotation.x = 0;
      this.rig.position.y = Math.abs(Math.sin(t * 6.5)) * 0.14;
      this.rig.rotation.x = 0;
      this.torsoGroup.rotation.y = Math.sin(t * 3) * 0.25;
      this.headGroup.rotation.x = -0.08;
    } else {
      // idle
      const t = this.time;
      const ease = 1 - Math.exp(-dt * 8);
      this.legL.hip.rotation.x += (0 - this.legL.hip.rotation.x) * ease;
      this.legR.hip.rotation.x += (0.08 - this.legR.hip.rotation.x) * ease;
      this.legL.knee.rotation.x += (0 - this.legL.knee.rotation.x) * ease;
      this.legR.knee.rotation.x += (0.1 - this.legR.knee.rotation.x) * ease;
      this.armL.shoulder.rotation.x += (0.05 - this.armL.shoulder.rotation.x) * ease;
      this.armR.shoulder.rotation.x += (0.05 - this.armR.shoulder.rotation.x) * ease;
      this.armL.shoulder.rotation.z += (0.16 + Math.sin(t * 1.6) * 0.02 - this.armL.shoulder.rotation.z) * ease;
      this.armR.shoulder.rotation.z += (-0.16 - Math.sin(t * 1.6) * 0.02 - this.armR.shoulder.rotation.z) * ease;
      this.armL.elbow.rotation.x += (-0.25 - this.armL.elbow.rotation.x) * ease;
      this.armR.elbow.rotation.x += (-0.25 - this.armR.elbow.rotation.x) * ease;
      this.rig.position.y = Math.sin(t * 1.8) * 0.012;
      this.rig.rotation.x = 0;
      this.torsoGroup.rotation.y = Math.sin(t * 0.8) * 0.05;
      this.headGroup.rotation.x = Math.sin(t * 0.6) * 0.03;
      this.phase = 0;
    }
    // 충돌 휘청임
    if (a.stumbleT > 0) {
      const k = Math.min(1, a.stumbleT / 0.9);
      this.rig.rotation.z = Math.sin(a.stumbleT * 22) * 0.16 * k;
      this.rig.rotation.x = 0.12 + 0.28 * k;
    } else {
      this.rig.rotation.z += (0 - this.rig.rotation.z) * Math.min(1, dt * 10);
    }
  }
}

// ── 장애물용 단순 러너 (버텍스 컬러 병합 메시) ─────────────
function colorOf(arr, idx) {
  return new THREE.Color(arr[idx % arr.length].color);
}
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _sc = new THREE.Vector3();
const _m4 = new THREE.Matrix4();

function addPart(list, geo, color, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  _e.set(rot[0], rot[1], rot[2]);
  _q.setFromEuler(_e);
  _v.set(pos[0], pos[1], pos[2]);
  _sc.set(scale[0], scale[1], scale[2]);
  _m4.compose(_v, _q, _sc);
  list.push({ geo, matrix: _m4.clone(), color: new THREE.Color(color) });
}

export function mergeColored(parts) {
  let total = 0;
  const prepared = [];
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    g.applyMatrix4(p.matrix);
    prepared.push({ g, color: p.color });
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3);
  const nrm = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (const { g, color } of prepared) {
    const p = g.attributes.position.array;
    const n = g.attributes.normal ? g.attributes.normal.array : null;
    pos.set(p, o);
    if (n) nrm.set(n, o);
    for (let i = 0; i < g.attributes.position.count; i++) {
      col[o + i * 3] = color.r;
      col[o + i * 3 + 1] = color.g;
      col[o + i * 3 + 2] = color.b;
    }
    o += p.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

const rivalGeoCache = [];
export function getRivalGeometry(variant) {
  const idx = ((variant % 6) + 6) % 6;
  if (rivalGeoCache[idx]) return rivalGeoCache[idx];
  const rnd = mulberry32(1000 + idx * 37);
  const skin = SKINS[idx % SKINS.length].color;
  const top = TOPS[(idx * 3 + 1) % TOPS.length].color;
  const bottom = BOTTOMS[(idx + 1) % BOTTOMS.length].color;
  const shoes = SHOES[(idx * 2 + 1) % SHOES.length].color;
  const hat = HAT_COLORS[(idx * 2) % HAT_COLORS.length].color;
  const parts = [];
  const ph = idx * 0.9;
  const s = Math.sin(ph), c = Math.cos(ph);
  // 몸통
  addPart(parts, G.torso, top, [0, 1.22, 0], [0.06, 0, 0], [1, 1, 0.74]);
  addPart(parts, G.shorts, bottom, [0, 0.9, 0], [0, 0, 0], [1, 1, 0.8]);
  addPart(parts, G.pelvis, bottom, [0, 0.95, 0], [0, 0, 0], [1, 0.7, 0.8]);
  // 머리
  addPart(parts, G.head, skin, [0, 1.61, 0.02], [0, 0, 0], [1, 1, 1]);
  addPart(parts, G.capDome, hat, [0, 1.64, 0.02], [-0.1, 0, 0], [1, 1, 1]);
  // 목
  addPart(parts, new THREE.CylinderGeometry(0.055, 0.065, 0.1, 6), skin, [0, 1.47, 0]);
  // 다리 2개 (달리기 자세)
  for (const side of [1, -1]) {
    const swing = side > 0 ? -s * 0.8 : s * 0.8;
    const knee = side > 0 ? Math.max(0, c) * 0.9 + 0.2 : Math.max(0, -c) * 0.9 + 0.2;
    const hipX = side * 0.105;
    // 허벅지: 엉덩이(0.92)에서 아래로 swing
    const thDir = new THREE.Vector3(0, -Math.cos(swing), -Math.sin(swing) * -1); // forward = -rot.x
    thDir.set(0, -Math.cos(swing), Math.sin(-swing)).normalize();
    const hipPivot = new THREE.Vector3(hipX, 0.92, 0);
    const kneePos = hipPivot.clone().addScaledVector(thDir, 0.42);
    const thCenter = hipPivot.clone().addScaledVector(thDir, 0.21);
    addPart(parts, G.thigh, skin, [thCenter.x, thCenter.y, thCenter.z], [-swing, 0, 0], [1, 1, 1]);
    // 정강이: 무릎에서 knee 만큼 뒤로 꺾임
    const shinRot = -swing + knee;
    const shDir = new THREE.Vector3(0, -Math.cos(shinRot), Math.sin(-shinRot)).normalize();
    const footPos = kneePos.clone().addScaledVector(shDir, 0.36);
    const shCenter = kneePos.clone().addScaledVector(shDir, 0.18);
    addPart(parts, G.shin, skin, [shCenter.x, shCenter.y, shCenter.z], [-shinRot, 0, 0], [1, 1, 1]);
    addPart(parts, G.shoe, shoes, [footPos.x, footPos.y - 0.04, footPos.z + 0.05], [-shinRot * 0.3, 0, 0], [1, 1, 1]);
    // 팔 2개
    const armSw = side > 0 ? s * 0.85 : -s * 0.85;
    const shX = side * 0.24;
    const aDir = new THREE.Vector3(0, -Math.cos(armSw), Math.sin(-armSw)).normalize();
    const shPivot = new THREE.Vector3(shX, 1.41, 0);
    const elCenter = shPivot.clone().addScaledVector(aDir, 0.14);
    const elbowPos = shPivot.clone().addScaledVector(aDir, 0.29);
    addPart(parts, G.upperArm, skin, [elCenter.x, elCenter.y, elCenter.z], [-armSw, 0, 0], [1, 1, 1]);
    const foreRot = -armSw - 1.25;
    const fDir = new THREE.Vector3(0, -Math.cos(foreRot), Math.sin(-foreRot)).normalize();
    const fCenter = elbowPos.clone().addScaledVector(fDir, 0.12);
    addPart(parts, G.forearm, skin, [fCenter.x, fCenter.y, fCenter.z], [-foreRot, 0, 0], [1, 1, 1]);
    addPart(parts, G.hand, skin, [elbowPos.x + fDir.x * 0.26, elbowPos.y + fDir.y * 0.26, elbowPos.z + fDir.z * 0.26]);
  }
  const geo = mergeColored(parts);
  rivalGeoCache[idx] = geo;
  return geo;
}

export function randomRunnerConfig(seed) {
  const rnd = mulberry32(seed);
  const hats = ['hair', 'cap', 'headband', 'beanie', 'bucket'];
  return sanitizeCustom({
    skin: Math.floor(rnd() * SKINS.length),
    body: 1,
    hat: hats[Math.floor(rnd() * hats.length)],
    hatColor: Math.floor(rnd() * HAT_COLORS.length),
    top: Math.floor(rnd() * TOPS.length),
    bottom: Math.floor(rnd() * BOTTOMS.length),
    shoes: Math.floor(rnd() * SHOES.length),
    acc: 'none',
    number: 1 + Math.floor(rnd() * 9999),
  });
}
