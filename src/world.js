// 부산 랜드마크 월드 — 광안리 해수욕장 · 해운대/마린시티 · 벡스코 · 광안대교 · 아치 · 원경
import * as THREE from 'three';
import {
  buildRibbon, buildWall, buildRoad, L, SECTIONS, PIECE_ENDS, BRIDGE,
  worldPoint, yawAt, sampleAt, elevAt, modS,
} from './track.js';
import { makeArchTexture, makeSignTexture, makeTowerTextures, makeCheckerTexture, makeWaveTexture, canvasTexture } from './textures.js';
import { mulberry32 } from './config.js';

const SNOW = new THREE.Color('#eef4fa');
const UP = new THREE.Vector3(0, 1, 0);
const PARASOL_COLORS = ['#ff5c5f', '#ffd23f', '#37a2ff', '#ff8a1f', '#2fd3a6', '#ff7ab8', '#ffffff', '#8a5cf6'];
const FLAG_COLORS = ['#ff5252', '#ffd23f', '#37a2ff', '#ffffff', '#2fd3a6', '#ff7ab8', '#ff8a1f'];
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s3 = new THREE.Vector3();
const _c = new THREE.Color();

function lam(color, extra = {}) {
  return new THREE.MeshLambertMaterial({ color, ...extra });
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'world';
    scene.add(this.root);

    this.snowables = [];
    this.windowMats = [];
    this.glassMats = [];
    this.lampMats = [];
    this.ledMats = [];
    this.silhouetteMats = [];
    this.buildingSpecs = [];
    this.parasols = [];
    this.trees = [];
    this.bushes = [];
    this.blossoms = [];
    this.clouds = [];
    this.updaters = [];
    this.cableMeshes = [];
    this.beacons = [];

    this.buildSea();
    const road = buildRoad(this.root);
    this.snowables.push(...road.snowables);
    this.buildGround();
    this.buildGwangalli();
    this.buildHaeundae();
    this.buildBexco();
    this.buildBridge();
    this.buildArches();
    this.buildBuildings();
    this.buildLamps();
    this.buildInstances();
    this.buildFar();
    this.buildClouds();
    this.setSnow(0);
    this._lastLed = -1;
    this._lastWin = -1;
    this._lastLamp = -1;
  }

  // ── 바다 ────────────────────────────────────────
  buildSea() {
    const geo = new THREE.PlaneGeometry(4600, 4600, 1, 1);
    this.seaMat = new THREE.MeshPhongMaterial({ color: '#2f8bd4', shininess: 80, specular: '#9bd8ff' });
    const sea = new THREE.Mesh(geo, this.seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -1.35;
    sea.name = 'sea';
    this.root.add(sea);
    this.waveTex = makeWaveTexture();
    this.waveMat = new THREE.MeshBasicMaterial({ map: this.waveTex, transparent: true, opacity: 0.5, depthWrite: false });
    const wave = new THREE.Mesh(geo, this.waveMat);
    wave.rotation.x = -Math.PI / 2;
    wave.position.y = -1.3;
    this.root.add(wave);
  }

  // ── 지면 리본: 산책로 · 백사장 · 광장 · 부두벽 · 결승선 ──────
  buildGround() {
    const S2END = PIECE_ENDS[4]; // 719.91
    const S3END = PIECE_ENDS[6]; // 1029.87
    const mkSnowable = (geo, factor) => {
      if (geo.attributes.color) this.snowables.push({ geom: geo, base: geo.attributes.color.array.slice(), k: factor });
    };
    const concrete = new THREE.Color('#c9ced6');

    // S1·S2 바깥 산책로 + 백사장
    {
      const prom = buildRibbon({
        s0: 0, s1: S2END, step: 4, offL: 6.2, offR: 13, yL: 0.05, yR: 0.05,
        colorFn: (s, t, c) => (s < SECTIONS[1].s0 ? c.set('#ecdec6') : c.set('#e4e6e2')),
      });
      const m = new THREE.Mesh(prom, lam('#ffffff', { vertexColors: true }));
      this.root.add(m);
      // 좌우 색 경계가 딱 잘려 보이지 않도록 얇은 이동 구간은 생략 (산책로 색이 비슷함)
    }
    {
      const sand = buildRibbon({
        s0: 0, s1: S2END, step: 4, offL: 13, offR: 46, yL: 0.03, yR: -0.15,
        colorFn: (s, t, c) => (s < SECTIONS[1].s0 ? c.set('#f4dfb2') : c.set('#f6e3bd')),
      });
      this.root.add(new THREE.Mesh(sand, lam('#ffffff', { vertexColors: true })));
      mkSnowable(sand, 0.88);
      // 백사장 가장자리 펜스 느낌의 흰 라인
    }
    // S1·S2 안쪽 산책로 + 건물 부지
    {
      const prom = buildRibbon({
        s0: 0, s1: S2END, step: 4, offL: -13, offR: -6.2, yL: 0.05, yR: 0.05,
        colorFn: (s, t, c) => (s < SECTIONS[1].s0 ? c.set('#eaddc9') : c.set('#e2e5e1')),
      });
      this.root.add(new THREE.Mesh(prom, lam('#ffffff', { vertexColors: true })));
      const land = buildRibbon({ s0: 0, s1: S2END, step: 4, offL: -36, offR: -13, yL: 0, yR: 0, colorFn: (s, t, c) => c.set('#cfd3d4') });
      this.root.add(new THREE.Mesh(land, lam('#ffffff', { vertexColors: true })));
    }
    // S3 (벡스코) 바깥 광장 + 안쪽 광장
    {
      const outer = buildRibbon({
        s0: S2END, s1: S3END, step: 4, offL: 6.2, offR: 88, yL: 0.05, yR: 0.05,
        colorFn: (s, t, c) => {
          c.set('#d8d2c4');
          const k = (Math.floor(s / 4) % 2 === 0) ? 1 : 0.955;
          return c.multiplyScalar(k);
        },
      });
      this.root.add(new THREE.Mesh(outer, lam('#ffffff', { vertexColors: true })));
      mkSnowable(outer, 0.82);
      const inner = buildRibbon({
        s0: S2END, s1: S3END, step: 4, offL: -48, offR: -6.2, yL: 0.05, yR: 0.05,
        colorFn: (s, t, c) => c.set('#cfc9bb'),
      });
      this.root.add(new THREE.Mesh(inner, lam('#ffffff', { vertexColors: true })));
      mkSnowable(inner, 0.82);
      // 안쪽 잔디 광장
      const lawn = buildRibbon({ s0: S2END + 40, s1: S3END - 20, step: 4, offL: -40, offR: -24, yL: 0.09, yR: 0.09, colorFn: (s, t, c) => c.set('#6fbf62') });
      this.root.add(new THREE.Mesh(lawn, lam('#ffffff', { vertexColors: true })));
    }
    // 부두 벽 (지면 가장자리)
    const wallMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
    const walls = [
      { s0: 0, s1: S2END, off: 46, yb: -1.5, yt: -0.12, col: '#d8cfbc' },
      { s0: 0, s1: S2END, off: -36, yb: -1.5, yt: 0.0, col: '#b9c0c6' },
      { s0: S2END, s1: S3END, off: 88, yb: -1.5, yt: 0.05, col: '#c3c0b6' },
      { s0: S2END, s1: S3END, off: -48, yb: -1.5, yt: 0.05, col: '#b9b5a9' },
    ];
    for (const w of walls) {
      const g = buildWall({ s0: w.s0, s1: w.s1, step: 5, off: w.off, yBottom: w.yb, yTop: w.yt, colorFn: (s, c) => c.set(w.col) });
      this.root.add(new THREE.Mesh(g, wallMat));
    }
    // 결승선 체커
    {
      const g = buildRibbon({ s0: L - 3.4, s1: L - 1.2, step: 0.55, offL: -6.2, offR: 6.2, yL: 0.045, yR: 0.045, uv: true });
      const geo2 = g.toNonIndexed();
      geo2.computeVertexNormals();
      const m = new THREE.Mesh(geo2, new THREE.MeshBasicMaterial({ map: makeCheckerTexture() }));
      this.root.add(m);
    }
    // 백사장 파도 거품
    {
      const foamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false });
      const f1 = buildRibbon({ s0: 0, s1: S2END, step: 4, offL: 44.5, offR: 49.5, yL: -0.45, yR: -0.62 });
      const foam = new THREE.Mesh(f1, foamMat);
      this.root.add(foam);
      this.foamMat = foamMat;
      this.updaters.push((dt, t) => { foamMat.opacity = 0.42 + 0.26 * Math.sin(t * 1.5); });
    }
    // 안쪽 바다(수영만) 거품
    {
      const fMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
      const f = buildRibbon({ s0: 20, s1: S2END - 10, step: 5, offL: -37, offR: -40.5, yL: -0.55, yR: -0.7 });
      this.root.add(new THREE.Mesh(f, fMat));
      this.updaters.push((dt, t) => { fMat.opacity = 0.26 + 0.16 * Math.sin(t * 1.1 + 1.3); });
    }
    this._concrete = concrete;
  }

  // ── 건물 목록에 추가 (나중에 InstancedMesh로 일괄 생성) ───────
  addBuilding(s, lateral, { len = 16, depth = 14, h = 20, variant = 0, tint = '#ffffff', lift = 0 }) {
    const p = worldPoint(s, lateral, lift);
    this.buildingSpecs.push({ x: p.x, y: p.y, z: p.z, rot: yawAt(s), sx: depth, sy: h, sz: len, variant, tint });
    // 옥상 소품용
    return p;
  }

  addWorldBuilding(x, z, w, d, h, variant, tint) {
    this.buildingSpecs.push({ x, y: 0.05, z, rot: 0, sx: w, sy: h, sz: d, variant, tint });
  }

  // ── 1구간: 광안리 해수욕장 ─────────────────────────
  buildGwangalli() {
    const rnd = mulberry32(101);
    const tints = ['#ffffff', '#ffe9d6', '#e3f1ff', '#fff3c9', '#ffdfe0', '#e8f7ef', '#f3e6ff'];
    // 해변 뒤 저층·중층 건물들 (안쪽 — 도로 가까이 + 뒤줄)
    for (let s = 12; s < SECTIONS[0].s1 - 14; s += 19) {
      this.addBuilding(s + rnd() * 3, -(17.8 + rnd() * 4), {
        len: 13 + rnd() * 4, depth: 10 + rnd() * 2.5, h: 8 + rnd() * 10, variant: Math.floor(rnd() * 3), tint: tints[Math.floor(rnd() * tints.length)],
      });
      this.addBuilding(s + 9 + rnd() * 3, -(27 + rnd() * 5), {
        len: 12 + rnd() * 4, depth: 12 + rnd() * 3, h: 14 + rnd() * 14, variant: Math.floor(rnd() * 3), tint: tints[Math.floor(rnd() * tints.length)],
      });
    }
    // 파라솔
    for (let s = 18; s < 300; s += 10.5) {
      const lat = 17 + rnd() * 22;
      const p = worldPoint(s + rnd() * 4, lat, -0.12);
      this.parasols.push({ x: p.x, y: p.y, z: p.z, scale: 0.85 + rnd() * 0.3, color: PARASOL_COLORS[Math.floor(rnd() * PARASOL_COLORS.length)], rot: rnd() * 6.28 });
    }
    // 인명구조대 2곳
    for (const [s, lat] of [[112, 31], [236, 35]]) {
      const g = new THREE.Group();
      const p = worldPoint(s, lat, -0.12);
      g.position.copy(p);
      g.rotation.y = yawAt(s);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 2.2), lam('#ffffff'));
      body.position.y = 1.5;
      g.add(body);
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.5, 2.26), lam('#ff5252'));
      band.position.y = 2.0;
      g.add(band);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.1, 4), lam('#ff5252'));
      roof.position.y = 3.25;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      this.root.add(g);
    }
    // 광안리 간판 (백사장 쪽, 도로를 향해)
    this.addBoard(26, 13.4, 2.4, 8.4, 2.1, makeArchTexture({ title: '광안리 해수욕장', sub: 'Gwangalli Beach', bg1: '#1e8fff', bg2: '#39c6ff', emoji: '🏖️', w: 1024, h: 192 }), +1);
    // 벤치 몇 개
    for (let s = 40; s < 300; s += 60) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.8), lam('#c98b4a'));
      const p = worldPoint(s, 11.4, 0.28);
      b.position.copy(p);
      b.rotation.y = yawAt(s);
      this.root.add(b);
    }
  }

  // 도로 옆 간판: side=+1 → 오른쪽(바깥)에서 도로를 향해, -1 → 왼쪽(안쪽)
  addBoard(s, lateral, y, w, h, tex, side) {
    const g = new THREE.Group();
    const p = worldPoint(s, lateral, y);
    g.position.copy(p);
    g.rotation.y = side > 0 ? yawAt(s) + Math.PI / 2 : yawAt(s) - Math.PI / 2;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    g.add(face);
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.22), lam('#ffffff'));
    back.position.z = -0.14;
    g.add(back);
    const legMat = lam('#5a6372');
    const legH = Math.max(0.2, y - h / 2);
    for (const sx of [-0.38, 0.38]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, legH, 0.18), legMat);
      leg.position.set(sx * w, -(h / 2 + legH / 2), -0.06);
      g.add(leg);
    }
    this.root.add(g);
    return g;
  }

  // ── 2구간: 해운대 해변 · 마린시티 ──────────────────────
  buildHaeundae() {
    const rnd = mulberry32(202);
    const S1 = SECTIONS[1];
    const tints = ['#ffffff', '#e3f1ff', '#d5ecf0', '#f2ece4', '#cfdff2', '#e9f6ff', '#dfe9f6'];
    // 해변 파라솔
    for (let s = S1.s0 + 24; s < S1.s1 - 16; s += 12.5) {
      const lat = 17 + rnd() * 23;
      const p = worldPoint(s + rnd() * 4, lat, -0.12);
      this.parasols.push({ x: p.x, y: p.y, z: p.z, scale: 0.85 + rnd() * 0.3, color: PARASOL_COLORS[Math.floor(rnd() * PARASOL_COLORS.length)], rot: rnd() * 6.28 });
    }
    // 산책로 가로수 (바깥)
    for (let s = S1.s0 + 16; s < S1.s1 - 10; s += 19) {
      const p = worldPoint(s + rnd() * 3, 9.4, 0.05);
      this.trees.push({ x: p.x, y: p.y, z: p.z, scale: 0.9 + rnd() * 0.35, color: rnd() < 0.5 ? '#3f9b52' : '#57b062', trunk: 2.6 + rnd() * 0.3 });
    }
    // 동백꽃 덤불 (안쪽 산책로)
    for (let s = S1.s0 + 12; s < S1.s1 - 8; s += 15) {
      const p = worldPoint(s + rnd() * 3, -9.6, 0.05);
      this.bushes.push({ x: p.x, y: p.y, z: p.z, scale: 0.75 + rnd() * 0.3 });
      for (let k = 0; k < 4; k++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.5 + rnd() * 0.4;
        this.blossoms.push({ x: p.x + Math.cos(a) * r, y: p.y + 1.0 + rnd() * 0.45, z: p.z + Math.sin(a) * r, scale: 0.17 + rnd() * 0.06 });
      }
    }
    // 마린시티 고층 타워 스카이라인 (안쪽 · 도로 가까이 빽빽하게)
    let s = S1.s0 + 9;
    while (s < S1.s1 - 14) {
      const len = 12 + rnd() * 5;
      this.addBuilding(s, -(17.5 + rnd() * 6), {
        len, depth: 11 + rnd() * 3.5, h: 40 + rnd() * 66, variant: Math.floor(rnd() * 3), tint: tints[Math.floor(rnd() * tints.length)],
      });
      this.addBuilding(s + 3, -(27.5 + rnd() * 5), {
        len: len + 2, depth: 12.5, h: 58 + rnd() * 62, variant: Math.floor(rnd() * 3), tint: tints[Math.floor(rnd() * tints.length)],
      });
      s += len + 3 + rnd() * 4;
    }
    // 랜드마크 타워
    this.addBuilding(S1.s0 + 204, -20, { len: 14, depth: 12, h: 136, variant: 0, tint: '#ffffff' });
    this.addBuilding(S1.s0 + 224, -30, { len: 14, depth: 13, h: 104, variant: 2, tint: '#e3f1ff' });
    // 해운대 간판
    this.addBoard(S1.s0 + 20, 13.6, 2.4, 8.4, 2.1, makeArchTexture({ title: '해운대 해변', sub: 'Haeundae · Marine City', bg1: '#0f7be0', bg2: '#2fc3ff', emoji: '🌴', w: 1024, h: 192 }), +1);
    // 벤치
    for (let bs = S1.s0 + 50; bs < S1.s1 - 30; bs += 75) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 1.8), lam('#c98b4a'));
      const p = worldPoint(bs, 11.4, 0.28);
      b.position.copy(p);
      b.rotation.y = yawAt(bs);
      this.root.add(b);
    }
  }

  // ── 3구간: 벡스코 BEXCO ─────────────────────────────
  buildBexco() {
    const rnd = mulberry32(303);
    const S3 = SECTIONS[2];
    // 베이스 건물 (위쪽 직선은 z=-220, 바깥(오른쪽)은 -z 방향)
    const baseMat = lam('#eef3f8');
    const base = new THREE.Mesh(new THREE.BoxGeometry(160, 9, 30), baseMat);
    base.position.set(-28, 4.5 + 0.05, -251);
    this.root.add(base);
    // 유리 커튼월 밴드
    const bandMat = lam('#57b0ea', { emissive: new THREE.Color('#3fa6e8'), emissiveIntensity: 0.05 });
    const band = new THREE.Mesh(new THREE.BoxGeometry(160.4, 3.4, 0.6), bandMat);
    band.position.set(-28, 5.6, -235.6);
    this.root.add(band);
    this.glassMats.push(bandMat);
    // 곡선 유리 볼트 지붕 3기
    const vaultMat = lam('#9dd5f3', {
      transparent: true, opacity: 0.86, side: THREE.DoubleSide,
      emissive: new THREE.Color('#3fa6e8'), emissiveIntensity: 0.06,
    });
    this.glassMats.push(vaultMat);
    const wireMat = new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.3 });
    const vaultGeo = new THREE.CylinderGeometry(15, 15, 56, 22, 8, true, Math.PI, Math.PI).rotateZ(-Math.PI / 2);
    for (const cx of [24, -26, -76]) {
      const v = new THREE.Mesh(vaultGeo, vaultMat);
      v.position.set(cx, 9.05, -251);
      this.root.add(v);
      const wmesh = new THREE.Mesh(vaultGeo, wireMat);
      wmesh.position.copy(v.position);
      this.root.add(wmesh);
    }
    // 건물 옥상 라인 (흰 프레임)
    const frame = new THREE.Mesh(new THREE.BoxGeometry(162, 1.1, 31), lam('#dfe8f0'));
    frame.position.set(-28, 9.3, -251);
    this.root.add(frame);

    // BEXCO 간판 (광장 앞, 도로 쪽 +z를 향해)
    const signGroup = new THREE.Group();
    signGroup.position.set(30, 0, -231.4);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.8), new THREE.MeshBasicMaterial({ map: makeSignTexture({ text: 'BEXCO', sub: '벡스코 · 부산 컨벤션센터' }) }));
    board.position.y = 4.5;
    signGroup.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(24.6, 5.3, 0.5), lam('#ffffff'));
    back.position.set(0, 4.5, -0.28);
    signGroup.add(back);
    for (const px of [-10, 10]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), lam('#8a93a3'));
      post.position.set(px, 1.1, -0.2);
      signGroup.add(post);
    }
    this.root.add(signGroup);

    // 분수대 (안쪽 광장)
    const fx = -12, fz = -198;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.7, 0.7, 20), lam('#e9edf1'));
    rim.position.set(fx, 0.4, fz);
    this.root.add(rim);
    const poolMat = lam('#49b8f0', { emissive: new THREE.Color('#2f8fd0'), emissiveIntensity: 0.1 });
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.74, 20), poolMat);
    pool.position.set(fx, 0.42, fz);
    this.root.add(pool);
    this.glassMats.push(poolMat);
    const jetMat = new THREE.MeshLambertMaterial({ color: '#dff4ff', transparent: true, opacity: 0.8 });
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 10), jetMat);
    jet.position.set(fx, 2.0, fz);
    this.root.add(jet);
    this.updaters.push((dt, t) => { jet.scale.y = 1 + 0.16 * Math.sin(t * 3.4); jet.scale.x = 1 + 0.1 * Math.sin(t * 2.3); });

    // 깃발 줄 (광장 바깥쪽)
    for (let i = 0; i < 4; i++) {
      this.addFlagPole(72 - i * 8, -229.8, 6.2, FLAG_COLORS[i % FLAG_COLORS.length], 0);
    }
    // 깃발 줄 (안쪽 광장)
    for (let i = 0; i < 9; i++) {
      this.addFlagPole(84 - i * 20, -209.5, 5.6, FLAG_COLORS[(i + 3) % FLAG_COLORS.length], 0);
    }
    // 안쪽 광장 나무들
    for (let i = 0; i < 10; i++) {
      if (i === 3) continue;
      const s = S3.s0 + 30 + i * 27;
      const lat = -(15 + rnd() * 14);
      const p = worldPoint(s, lat, 0.05);
      this.trees.push({ x: p.x, y: p.y, z: p.z, scale: 1.0 + rnd() * 0.5, color: rnd() < 0.5 ? '#3f9b52' : '#4fae5f', trunk: 2.8 + rnd() * 0.8 });
    }
    // 바깥 광장 화단 가로수 (건물 앞)
    for (const tx of [56, -1, -20, -39, -58, -77]) {
      this.trees.push({ x: tx + rnd() * 2, y: 0.05, z: -234.0, scale: 0.8 + rnd() * 0.25, color: '#3f9b52', trunk: 2.4 });
    }
    // 벡스코 간판 옆 조형물 (구체)
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), lam('#8f7bff', { emissive: new THREE.Color('#6c56ff'), emissiveIntensity: 0.25 }));
    orb.position.set(12, 1.6, -230.4);
    this.root.add(orb);
    const orbBase = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.5, 10), lam('#e9edf1'));
    orbBase.position.set(12, 0.3, -230.4);
    this.root.add(orbBase);
  }

  addFlagPole(x, z, h, color, y0 = 0) {
    const g = new THREE.Group();
    g.position.set(x, y0 + 0.05, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, h, 6), lam('#e9edf2'));
    pole.position.y = h / 2;
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    flag.position.set(0.78, h - 0.55, 0);
    g.add(flag);
    this.root.add(g);
    this.updaters.push((dt, t) => { flag.rotation.y = Math.sin(t * 2.2 + x) * 0.25; });
    return g;
  }

  // ── 4구간: 광안대교 (다이아몬드 주탑 · 케이블 · LED · 피니시) ──────
  buildBridge() {
    const s0 = BRIDGE.sStart;
    const wallMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
    // 측면 거더 (교면 측판)
    for (const off of [6.25, -6.25]) {
      const g = buildWall({ s0, s1: L, step: 3, off, yBottom: -1.15, yTop: 0.06, colorFn: (s, c) => c.set(elevAt(s) > 0.3 ? '#d5dbe3' : '#cdd3da') });
      this.root.add(new THREE.Mesh(g, wallMat));
    }
    // 난간 (상·하단 레일)
    const railMat = lam('#eef1f5');
    for (const lat of [6.5, -6.5]) {
      for (const hgt of [0.55, 1.04]) {
        const g = buildRibbon({ s0, s1: L, step: 3, offL: lat - 0.07, offR: lat + 0.07, yL: hgt, yR: hgt });
        this.root.add(new THREE.Mesh(g, railMat));
      }
    }
    // 난간 기둥
    {
      const count = Math.floor((L - s0) / 5) * 2 + 2;
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), railMat, count);
      let i = 0;
      for (const lat of [6.5, -6.5]) {
        for (let s = s0; s <= L - 0.5 && i < count; s += 5) {
          worldPoint(s, lat, 0.52, _v);
          _m.makeTranslation(_v.x, _v.y, _v.z);
          mesh.setMatrixAt(i++, _m);
        }
      }
      mesh.count = i;
      this.root.add(mesh);
    }
    // LED 띠 (무지개 색 — 밤에 밝아짐)
    {
      const ledMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#888888' });
      this.ledMats.push(ledMat);
      for (const [a, b] of [[6.24, 6.52], [-6.52, -6.24]]) {
        const g = buildRibbon({
          s0, s1: L, step: 2, offL: a, offR: b, yL: 0.12, yR: 0.12,
          colorFn: (s, t, c) => {
            const hue = (((s - s0) / 34) % 1 + 1) % 1;
            return c.setHSL(hue, 0.95, 0.56);
          },
        });
        this.root.add(new THREE.Mesh(g, ledMat));
      }
    }
    // 교각 (물속 기둥) — 바닥 y=-1.35 에서 교면 아래(e-0.85)까지
    {
      const pierMat = lam('#c6ccd4');
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1, 2.4), pierMat, 36);
      let i = 0;
      for (let t = 36; t < L - s0 - 60 && i < 34; t += 40) {
        const e = elevAt(s0 + t);
        if (e < 1.2) continue;
        const h = e + 0.5;
        for (const lat of [3.9, -3.9]) {
          worldPoint(s0 + t, lat, -e / 2 - 1.1, _v);
          _m.compose(_v, _q.identity(), _s3.set(1, h, 1));
          mesh.setMatrixAt(i++, _m);
        }
      }
      mesh.count = i;
      mesh.instanceMatrix.needsUpdate = true;
      this.root.add(mesh);
    }
    // 주탑 2기 + 케이블
    this.towerMat = lam('#eef2f6', { emissive: new THREE.Color('#3fd9ff'), emissiveIntensity: 0 });
    this.glassMats.push(this.towerMat); // window/led 업데이트에 함께 반영
    const cableMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const cableSpecs = [];
    for (const [ti, sT] of [[0, s0 + BRIDGE.tower1], [1, s0 + BRIDGE.tower2]]) {
      this.buildTower(sT);
      for (const side of [-1, 1]) {
        for (const dir of [-1, 1]) {
          for (let k = 0; k < 8; k++) {
            const hRel = 12 + k * 5.8;
            const latLeg = side * (11.5 - 10.6 * (hRel + 0.3) / (58 - 0.3));
            const from = worldPoint(sT, latLeg, hRel, new THREE.Vector3());
            const sD = sT + dir * (15 + k * 6.6 + ti * 1.5);
            const to = worldPoint(sD, side * 6.25, 1.0, new THREE.Vector3());
            cableSpecs.push({ from, to, k, ti });
          }
        }
      }
    }
    const cableMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.085, 1, 5), cableMat, cableSpecs.length);
    const dayCol = new THREE.Color('#e3e9f0');
    cableSpecs.forEach((c, i) => {
      const dirv = _v.copy(c.to).sub(c.from);
      const len = dirv.length();
      dirv.normalize();
      _q.setFromUnitVectors(UP, dirv);
      _s3.set(1, len, 1);
      _m.compose(_v.copy(c.from).add(c.to).multiplyScalar(0.5), _q, _s3);
      cableMesh.setMatrixAt(i, _m);
      cableMesh.setColorAt(i, dayCol);
      c.hue = ((c.k / 8) * 0.85 + c.ti * 0.28 + (c.from.z > c.to.z ? 0 : 0.08)) % 1;
      c.dayCol = dayCol;
    });
    cableMesh.instanceColor.needsUpdate = true;
    this.root.add(cableMesh);
    this.cableMesh = cableMesh;
    this.cableSpecs = cableSpecs;

    // 교량 조명 (난간 위 작은 등)
    {
      const lampMat = lam('#fff3d0', { emissive: new THREE.Color('#ffdf99'), emissiveIntensity: 0 });
      this.lampMats.push(lampMat);
      const n = Math.floor((L - s0) / 11) * 2 + 2;
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), lampMat, n);
      let i = 0;
      for (const lat of [6.5, -6.5]) {
        for (let s = s0 + 5; s <= L - 2 && i < n; s += 11) {
          worldPoint(s, lat, 1.2, _v);
          _m.makeTranslation(_v.x, _v.y, _v.z);
          mesh.setMatrixAt(i++, _m);
        }
      }
      mesh.count = i;
      this.root.add(mesh);
    }
    // 마지막 200m 체커 깃발
    {
      const fMat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
      const poleMat = lam('#dfe4ea');
      const list = [];
      for (let s = L - 200; s < L - 6; s += 12) {
        for (const side of [1, -1]) list.push({ s, side, color: FLAG_COLORS[Math.floor((s + (side > 0 ? 0 : 3)) / 12) % FLAG_COLORS.length] });
      }
      const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.055, 3.3, 5), poleMat, list.length);
      const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 0.72), fMat, list.length);
      list.forEach((f, i) => {
        const lat = f.side * 7.15;
        worldPoint(f.s, lat, 1.65, _v);
        _q.identity();
        _m.compose(_v, _q, _s3.set(1, 1, 1));
        poles.setMatrixAt(i, _m);
        worldPoint(f.s, lat + f.side * 0.62, 2.85, _v);
        _q.setFromEuler(new THREE.Euler(0, yawAt(f.s) + Math.PI / 2, 0));
        _m.compose(_v, _q, _s3.set(1, 1, 1));
        flags.setMatrixAt(i, _m);
        flags.setColorAt(i, _c.set(f.color));
      });
      flags.instanceColor.needsUpdate = true;
      this.root.add(poles);
      this.root.add(flags);
    }
  }

  buildTower(sT) {
    const e = elevAt(sT);
    const mat = this.towerMat;
    const accentCyan = new THREE.MeshBasicMaterial({ color: '#33e6ff' });
    const accentPink = new THREE.MeshBasicMaterial({ color: '#ff4fa8' });
    this.ledMats.push(accentCyan, accentPink);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const addLeg = (from, to, mat2, w = 1.9, d = 2.3) => {
      const dir = _v.copy(to).sub(from);
      const len = dir.length();
      dir.normalize();
      _q.setFromUnitVectors(UP, dir);
      const mesh = new THREE.Mesh(box, mat2);
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.quaternion.copy(_q);
      mesh.scale.set(w, len, d);
      this.root.add(mesh);
    };
    for (const side of [-1, 1]) {
      const from = worldPoint(sT, side * 11.5, 0.3, new THREE.Vector3());
      const to = worldPoint(sT, side * 0.9, 58, new THREE.Vector3());
      addLeg(from, to, mat);
      // 네온 액센트 (앞뒤에 얇게)
      for (const dz of [-1.28, 1.28]) {
        const f2 = worldPoint(sT + dz, side * 11.5, 0.3, new THREE.Vector3());
        const t2 = worldPoint(sT + dz, side * 0.9, 58, new THREE.Vector3());
        addLeg(f2, t2, dz > 0 ? accentCyan : accentPink, 0.5, 0.42);
      }
    }
    // 가로 보 2개
    for (const hRel of [20, 40]) {
      const lat = 11.5 - 10.6 * hRel / (58 - 0.3);
      const w = lat * 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(w, 1.0, 1.5), mat);
      const p = worldPoint(sT, 0, hRel);
      strut.position.copy(p);
      strut.rotation.y = yawAt(sT);
      this.root.add(strut);
    }
    // 꼭대기 캡 + 항공 장애등
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.6), mat);
    cap.position.copy(worldPoint(sT, 0, 58.6));
    this.root.add(cap);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), beaconMat);
    beacon.position.copy(worldPoint(sT, 0, 60.4));
    this.root.add(beacon);
    this.beacons.push(beaconMat);
  }

  // ── 아치: START · 구간 진입 · FINISH ─────────────────────
  buildArch(s, { title, sub = '', bg1, bg2, pillar, accent = '#ffe14a', emoji = '', h = 6.0, bannerH = 2.0 }) {
    const g = new THREE.Group();
    g.position.copy(worldPoint(s, 0, 0));
    g.rotation.y = yawAt(s);
    const pMat = lam(pillar);
    for (const sx of [-7.6, 7.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.75, h, 0.75), pMat);
      post.position.set(sx, h / 2, 0);
      g.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.4, 1.25), lam('#ffffff'));
      foot.position.set(sx, 0.2, 0);
      g.add(foot);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16.9, bannerH, 0.5), lam('#ffffff'));
    beam.position.set(0, h + bannerH / 2 - 0.1, 0);
    g.add(beam);
    const tex = makeArchTexture({ title, sub, bg1, bg2, accent, emoji });
    const fMat = new THREE.MeshBasicMaterial({ map: tex });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(16.6, bannerH), fMat);
    front.position.set(0, h + bannerH / 2 - 0.1, 0.27);
    g.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(16.6, bannerH), fMat);
    back.position.set(0, h + bannerH / 2 - 0.1, -0.27);
    back.rotation.y = Math.PI;
    g.add(back);
    this.root.add(g);
    return g;
  }

  buildArches() {
    this.buildArch(28, { title: 'START', sub: '광안리 해수욕장 출발', bg1: '#ff9a1f', bg2: '#ff5a2a', pillar: '#ff8a1f', emoji: '🏁' });
    this.buildArch(SECTIONS[1].s0, { title: '해운대 해변', sub: 'Haeundae · Marine City', bg1: '#0f7be0', bg2: '#2fc3ff', pillar: '#2a9bff', emoji: '🌴' });
    this.buildArch(SECTIONS[2].s0, { title: '벡스코 BEXCO', sub: 'BEXCO · 부산 컨벤션', bg1: '#6c56ff', bg2: '#a06bff', pillar: '#7a63ff', emoji: '🏛️' });
    this.buildArch(SECTIONS[3].s0, { title: '광안대교', sub: 'Gwangandaegyo Bridge', bg1: '#ff2f75', bg2: '#ff7a3d', pillar: '#ff4b86', emoji: '🌉' });
    this.buildArch(L - 30, { title: 'FINISH', sub: "EVERYONE'S MARATHON BUSAN", bg1: '#ff2f75', bg2: '#ff8a1f', pillar: '#ff2f75', emoji: '🏁', h: 6.4, bannerH: 2.2 });
  }

  // ── 건물 InstancedMesh 일괄 생성 ────────────────────────
  buildBuildings() {
    const variants = [makeTowerTextures(11), makeTowerTextures(29), makeTowerTextures(47)];
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    for (let v = 0; v < 3; v++) {
      const specs = this.buildingSpecs.filter((b) => b.variant === v);
      if (!specs.length) continue;
      const mat = new THREE.MeshLambertMaterial({
        map: variants[v].map, emissiveMap: variants[v].emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.05,
      });
      this.windowMats.push(mat);
      const mesh = new THREE.InstancedMesh(geo, mat, specs.length);
      specs.forEach((b, i) => {
        _q.setFromEuler(new THREE.Euler(0, b.rot, 0));
        _v.set(b.x, b.y, b.z);
        _m.compose(_v, _q, _s3.set(b.sx, b.sy, b.sz));
        mesh.setMatrixAt(i, _m);
        mesh.setColorAt(i, _c.set(b.tint));
      });
      mesh.instanceColor.needsUpdate = true;
      this.root.add(mesh);
    }
  }

  // ── 가로등 ─────────────────────────────────────────
  buildLamps() {
    const poleMat = lam('#5a6372');
    this.lampMat = lam('#fff3d0', { emissive: new THREE.Color('#ffe09a'), emissiveIntensity: 0 });
    this.lampMats.push(this.lampMat);
    const list = [];
    const S2END = PIECE_ENDS[4];
    const S3END = PIECE_ENDS[6];
    // 바깥 산책로 (S1·S2·S3)
    for (let s = 22; s < S3END - 10; s += 46) list.push({ s, side: 1 });
    // 안쪽 산책로 (S1·S2·S3)
    for (let s = 30; s < S3END - 10; s += 46) list.push({ s, side: -1 });
    // 피니시 구간 (광안대교 하강 램프 ~ 결승)
    for (let s = PIECE_ENDS[6] + 332; s < L - 6; s += 24) { list.push({ s, side: 1 }); list.push({ s: s + 12, side: -1 }); }
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.1, 5.4, 6), poleMat, list.length);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.1, 0.1), poleMat, list.length);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.14, 0.3), this.lampMat, list.length);
    list.forEach((l, i) => {
      const lat = l.side * 7.5;
      worldPoint(l.s, lat, 0.05 + 2.7, _v);
      _m.makeTranslation(_v.x, _v.y, _v.z);
      poles.setMatrixAt(i, _m);
      worldPoint(l.s, lat - l.side * 0.5, 0.05 + 5.35, _v);
      _q.setFromEuler(new THREE.Euler(0, yawAt(l.s), 0));
      _m.compose(_v, _q, _s3.set(1, 1, 1));
      arms.setMatrixAt(i, _m);
      worldPoint(l.s, lat - l.side * 1.02, 0.05 + 5.26, _v);
      _m.compose(_v, _q, _s3.set(1, 1, 1));
      heads.setMatrixAt(i, _m);
    });
    this.root.add(poles, arms, heads);
  }

  // ── 파라솔 · 나무 · 동백 덤불 인스턴스 ────────────────────
  buildInstances() {
    // 파라솔
    if (this.parasols.length) {
      const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1.75, 0.8, 8), lam('#ffffff'), this.parasols.length);
      const poleG = new THREE.CylinderGeometry(0.04, 0.05, 2.35, 5);
      const poles = new THREE.InstancedMesh(poleG, lam('#f2f2ee'), this.parasols.length);
      this.parasols.forEach((p, i) => {
        _q.setFromEuler(new THREE.Euler(0, p.rot, 0));
        _v.set(p.x, p.y + 2.35 + 0.3 * p.scale, p.z);
        _m.compose(_v, _q, _s3.set(p.scale, p.scale, p.scale));
        canopy.setMatrixAt(i, _m);
        canopy.setColorAt(i, _c.set(p.color));
        _v.set(p.x, p.y + 1.18, p.z);
        _m.compose(_v, _q, _s3.set(p.scale, p.scale, p.scale));
        poles.setMatrixAt(i, _m);
      });
      canopy.instanceColor.needsUpdate = true;
      this.root.add(canopy, poles);
    }
    // 나무
    if (this.trees.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 1, 6);
      trunkGeo.translate(0, 0.5, 0);
      const trunks = new THREE.InstancedMesh(trunkGeo, lam('#8a5a35'), this.trees.length);
      const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.55, 1), lam('#ffffff'), this.trees.length);
      const crowns2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.05, 1), lam('#ffffff'), this.trees.length);
      this.trees.forEach((t, i) => {
        _q.identity();
        _v.set(t.x, t.y, t.z);
        _m.compose(_v, _q, _s3.set(t.scale, t.trunk, t.scale));
        trunks.setMatrixAt(i, _m);
        _v.set(t.x, t.y + t.trunk + 1.15 * t.scale, t.z);
        _m.compose(_v, _q, _s3.set(t.scale * 1.05, t.scale * 0.95, t.scale * 1.05));
        crowns.setMatrixAt(i, _m);
        crowns.setColorAt(i, _c.set(t.color));
        _v.set(t.x + 0.7 * t.scale, t.y + t.trunk + 0.45 * t.scale, t.z + 0.35 * t.scale);
        _m.compose(_v, _q, _s3.set(t.scale * 0.9, t.scale * 0.85, t.scale * 0.9));
        crowns2.setMatrixAt(i, _m);
        crowns2.setColorAt(i, _c.set(t.color).multiplyScalar(1.12));
      });
      crowns.instanceColor.needsUpdate = true;
      crowns2.instanceColor.needsUpdate = true;
      this.root.add(trunks, crowns, crowns2);
    }
    // 동백 덤불 + 꽃
    if (this.bushes.length) {
      const bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.0, 1), lam('#2f8a4a'), this.bushes.length);
      this.bushes.forEach((b, i) => {
        _q.identity();
        _v.set(b.x, b.y + 0.75 * b.scale, b.z);
        _m.compose(_v, _q, _s3.set(b.scale * 1.15, b.scale * 0.85, b.scale * 1.15));
        bush.setMatrixAt(i, _m);
      });
      this.root.add(bush);
      if (this.blossoms.length) {
        const bl = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), lam('#ff4d6d', { emissive: new THREE.Color('#c2183e'), emissiveIntensity: 0.18 }), this.blossoms.length);
        this.blossoms.forEach((b, i) => {
          _q.identity();
          _v.set(b.x, b.y, b.z);
          _m.compose(_v, _q, _s3.set(b.scale, b.scale, b.scale));
          bl.setMatrixAt(i, _m);
        });
        this.root.add(bl);
      }
    }
  }

  // ── 원경: 산 · 멀리 보이는 광안대교 실루엣 ─────────────────
  buildFar() {
    // 산 능선 (북·동·서)
    const mts = [
      [-102, 1080, 280, 135], [-66, 1100, 300, 165], [-40, 1060, 250, 128],
      [14, 1080, 245, 120], [-144, 1060, 265, 150], [176, 1100, 275, 140], [142, 1100, 245, 115],
    ];
    const mgeo = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const mmesh = new THREE.InstancedMesh(mgeo, lam('#6f917e'), mts.length);
    mts.forEach((m, i) => {
      const a = (m[0] * Math.PI) / 180;
      _q.setFromEuler(new THREE.Euler(0, i * 0.7, 0));
      _v.set(Math.cos(a) * m[1], -1.3, Math.sin(a) * m[1]);
      _m.compose(_v, _q, _s3.set(m[2], m[3], m[2]));
      mmesh.setMatrixAt(i, _m);
      mmesh.setColorAt(i, _c.set(i % 2 ? '#6a8d7c' : '#78998a'));
    });
    mmesh.instanceColor.needsUpdate = true;
    this.root.add(mmesh);

    // 멀리 보이는 광안대교 실루엣 (남쪽 바다 위 — 광안리 앞바다에서 바라보는 원경)
    const g = new THREE.Group();
    g.position.set(-170, -1.3, 780);
    g.rotation.y = 0.1;
    const sMat = lam('#7089a6', { emissive: new THREE.Color('#3fd9ff'), emissiveIntensity: 0 });
    this.silhouetteMats.push(sMat);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(660, 3.4, 10), sMat);
    deck.position.y = 19;
    g.add(deck);
    const addLeg = (from, to, w) => {
      const dir = new THREE.Vector3().subVectors(to, from);
      const len = dir.length();
      dir.normalize();
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), sMat);
      mesh.position.copy(from).add(to).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(UP, dir);
      g.add(mesh);
    };
    for (const tx of [-150, 150]) {
      for (const side of [-1, 1]) {
        addLeg(new THREE.Vector3(tx + side * 15, 17, 0), new THREE.Vector3(tx + side * 1.5, 74, 0), 2.2);
      }
      const strut = new THREE.Mesh(new THREE.BoxGeometry(20, 1.8, 2), sMat);
      strut.position.set(tx, 44, 0);
      g.add(strut);
      // 케이블
      for (const side of [-1, 1]) {
        for (let k = 0; k < 7; k++) {
          const from = new THREE.Vector3(tx + side * (14 - 12 * (22 + k * 6.5) / 55), 22 + k * 6.5, 0);
          const to = new THREE.Vector3(tx + side * (30 + k * 22), 20, 0);
          const dir = new THREE.Vector3().subVectors(to, from);
          const len = dir.length();
          const wire = new THREE.Mesh(new THREE.BoxGeometry(0.35, len, 0.35), sMat);
          wire.position.copy(from).add(to).multiplyScalar(0.5);
          wire.quaternion.setFromUnitVectors(UP, dir.normalize());
          g.add(wire);
        }
      }
    }
    for (let x = -320; x <= 320; x += 80) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(6, 20, 6), sMat);
      pier.position.set(x, 9, 0);
      g.add(pier);
    }
    this.root.add(g);
  }

  // ── 구름 ──────────────────────────────────────────
  buildClouds() {
    const rnd = mulberry32(909);
    const puff = new THREE.IcosahedronGeometry(1, 1);
    this.cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.94 });
    for (let i = 0; i < 11; i++) {
      const g = new THREE.Group();
      const a = rnd() * Math.PI * 2;
      const r = 430 + rnd() * 320;
      g.position.set(Math.cos(a) * r, 140 + rnd() * 80, Math.sin(a) * r);
      const n = 3 + Math.floor(rnd() * 2);
      const base = 14 + rnd() * 13;
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(puff, this.cloudMat);
        m.position.set((k - n / 2) * base * 0.85, rnd() * base * 0.25, (rnd() - 0.5) * base * 0.5);
        const sc = base * (0.75 + rnd() * 0.5);
        m.scale.set(sc, sc * 0.52, sc * 0.8);
        g.add(m);
      }
      g.userData.speed = 1.1 + rnd() * 1.6;
      this.root.add(g);
      this.clouds.push(g);
    }
  }

  setSnow(k) {
    for (const s of this.snowables) {
      const arr = s.geom.attributes.color.array;
      const base = s.base;
      const kk = Math.min(1, Math.max(0, k)) * s.k;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = base[i] + (SNOW.r - base[i]) * kk;
        arr[i + 1] = base[i + 1] + (SNOW.g - base[i + 1]) * kk;
        arr[i + 2] = base[i + 2] + (SNOW.b - base[i + 2]) * kk;
      }
      s.geom.attributes.color.needsUpdate = true;
    }
  }

  // ── 환경 상태 반영 (매 프레임) ───────────────────────────
  update(dt, t, env) {
    this.seaMat.color.copy(env.water);
    this.waveTex.offset.x = (t * 0.012) % 1;
    this.waveTex.offset.y = (t * 0.006) % 1;

    if (Math.abs(env.window - this._lastWin) > 0.01) {
      this._lastWin = env.window;
      for (const m of this.windowMats) m.emissiveIntensity = env.window;
      for (const m of this.glassMats) m.emissiveIntensity = 0.07 + env.window * 0.55;
    }
    if (Math.abs(env.lamp - this._lastLamp) > 0.01) {
      this._lastLamp = env.lamp;
      for (const m of this.lampMats) m.emissiveIntensity = env.lamp * 2.4;
      for (const m of this.silhouetteMats) m.emissiveIntensity = env.lamp * 0.55;
    }
    if (Math.abs(env.led - this._lastLed) > 0.01) {
      this._lastLed = env.led;
      const v = 0.32 + env.led * 0.8;
      for (const m of this.ledMats) m.color.setScalar(v);
      // 케이블 인스턴스 색: 낮 회색 → 밤 무지개
      const night = Math.max(0, (env.led - 0.6) / 0.4);
      const cc = new THREE.Color();
      this.cableSpecs.forEach((c, i) => {
        if (night > 0.02) {
          cc.setHSL(c.hue, 0.9, 0.6);
          cc.lerp(c.dayCol, 1 - night);
          this.cableMesh.setColorAt(i, cc);
        } else {
          this.cableMesh.setColorAt(i, c.dayCol);
        }
      });
      this.cableMesh.instanceColor.needsUpdate = true;
    }
    this.cloudMat.color.copy(env.cloud);
    this.cloudMat.visible = env.weather !== 'rain'; // 비 올 때는 구름 덩어리 대신 먹구름 하늘로
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 720) c.position.x = -720;
    }
    const blink = 0.45 + 0.55 * Math.pow(Math.abs(Math.sin(t * 2.2)), 3);
    for (const b of this.beacons) b.color.setRGB(blink, blink * 0.15, blink * 0.15);
    for (const u of this.updaters) u(dt, t);
  }
}
