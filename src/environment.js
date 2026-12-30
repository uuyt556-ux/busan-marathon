// 하늘·시간대(낮/노을/밤)·날씨(맑음/비/눈) 환경 시스템
import * as THREE from 'three';
import { makeSoftDot } from './textures.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

const PRESETS = {
  day: {
    top: '#2b88ef', horizon: '#c6eaff', bottom: '#a9d7f2',
    fog: '#cfe9fb', fogD: 0.00072,
    sun: '#fff3cf', sunInt: 2.5, sunDir: V3(0.35, 0.82, 0.46), sunSize: 46, sunOpacity: 1,
    hemiSky: '#e6f4ff', hemiGround: '#9c907a', hemiInt: 1.25,
    exposure: 1.0, stars: 0, lamp: 0.0, window: 0.05, led: 0.5,
    water: '#2f8bd4', cloud: '#ffffff', skyGlow: 1,
  },
  sunset: {
    top: '#3b3274', horizon: '#ff9d5c', bottom: '#d2795a',
    fog: '#f0a373', fogD: 0.00108,
    sun: '#ff8038', sunInt: 1.9, sunDir: V3(-0.72, 0.13, 0.52), sunSize: 78, sunOpacity: 1,
    hemiSky: '#ffc199', hemiGround: '#5d4a4c', hemiInt: 0.8,
    exposure: 0.98, stars: 0.22, lamp: 0.82, window: 0.6, led: 0.82,
    water: '#cf8a70', cloud: '#ffb78f', skyGlow: 0.75,
  },
  night: {
    top: '#07102a', horizon: '#1e3664', bottom: '#132346',
    fog: '#162749', fogD: 0.00105,
    sun: '#b9ceff', sunInt: 0.95, sunDir: V3(0.42, 0.6, -0.5), sunSize: 30, sunOpacity: 1,
    hemiSky: '#4a63a0', hemiGround: '#1a2236', hemiInt: 1.05,
    exposure: 1.2, stars: 1, lamp: 1.0, window: 1.4, led: 1.0,
    water: '#16395f', cloud: '#34426a', skyGlow: 0.9,
  },
};

const PRESET_WATER_SUNSET = '#bf7a68';

const WX = {
  clear: null,
  rain: {
    mixTop: '#5b6774', kTop: 0.64, mixHor: '#6f7c89', kHor: 0.62, mixFog: '#6b7783', kFog: 0.72,
    sunMul: 0.3, hemiMul: 0.86, fogMul: 2.2, cloud: '#a9b3be', water: '#2f5a79', waterK: 0.55,
    starMul: 0.05, expMul: 0.96, lampMin: 0.38, ledMul: 1.0, skyGlowMul: 0.5,
  },
  snow: {
    mixTop: '#bccadc', kTop: 0.62, mixHor: '#e6edf5', kHor: 0.72, mixFog: '#e4ebf3', kFog: 0.78,
    sunMul: 0.5, hemiMul: 1.05, fogMul: 2.5, cloud: '#e8eef5', water: '#9db7ca', waterK: 0.6,
    starMul: 0.1, expMul: 1.02, lampMin: 0.28, ledMul: 0.85, skyGlowMul: 0.7,
  },
};

function nightScale(tod) {
  return tod === 'night' ? 0.3 : tod === 'sunset' ? 0.62 : 1;
}

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.state = {
      tod: 'day', weather: 'clear', lamp: 0, window: 0.05, led: 0.5,
      cloud: new THREE.Color('#ffffff'), water: new THREE.Color('#2f8bd4'),
    };

    // ── 하늘 돔 (정점 색 그라데이션)
    const skyGeo = new THREE.SphereGeometry(1900, 32, 18);
    const cnt = skyGeo.attributes.position.count;
    skyGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cnt * 3), 3));
    this.skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    scene.add(this.sky);
    // 정점별 높이(-1..1) 미리 계산
    const pos = skyGeo.attributes.position;
    this._skyH = new Float32Array(cnt);
    for (let i = 0; i < cnt; i++) this._skyH[i] = pos.getY(i) / 1900;

    // ── 해·달
    this.sunMat = new THREE.MeshBasicMaterial({ color: '#fff3cf', fog: false, transparent: true, opacity: 1, depthWrite: false });
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.sunMat);
    this.sun.renderOrder = -9;
    scene.add(this.sun);
    this.glowMat = new THREE.MeshBasicMaterial({ color: '#fff3cf', fog: false, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.glowMat);
    this.glow.renderOrder = -9;
    scene.add(this.glow);

    // ── 별
    const starGeo = new THREE.BufferGeometry();
    const N = 700;
    const sp = new Float32Array(N * 3);
    let seed = 12345;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.05 + rnd() * 0.95;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      sp[i * 3] = Math.cos(a) * r * 1750;
      sp[i * 3 + 1] = y * 1750;
      sp[i * 3 + 2] = Math.sin(a) * r * 1750;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -8;
    scene.add(this.stars);

    // ── 조명
    this.hemi = new THREE.HemisphereLight('#e6f4ff', '#9c907a', 1.25);
    scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight('#fff3cf', 2.5);
    this.dir.position.set(120, 280, 160);
    scene.add(this.dir);
    scene.add(this.dir.target);
    // 러너 주변 보조광 (밤에만)
    this.runnerLight = new THREE.PointLight('#ffe4b0', 0, 44, 1.2);
    scene.add(this.runnerLight);

    // ── 안개
    this.fog = new THREE.FogExp2('#cfe9fb', 0.00072);
    scene.fog = this.fog;

    // ── 비 파티클
    this.rainCount = 1100;
    this.rainBox = { x: 17, y: 26, z: 17 };
    const rainPos = new Float32Array(this.rainCount * 2 * 3);
    this.rainSpeed = new Float32Array(this.rainCount);
    this.rainSeed = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainSeed[i * 3] = (Math.random() * 2 - 1) * this.rainBox.x;
      this.rainSeed[i * 3 + 1] = Math.random() * this.rainBox.y;
      this.rainSeed[i * 3 + 2] = (Math.random() * 2 - 1) * this.rainBox.z;
      this.rainSpeed[i] = 26 + Math.random() * 14;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainMat = new THREE.LineBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.5, depthWrite: false });
    this.rain = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    // ── 눈 파티클
    this.snowCount = 900;
    this.snowBox = { x: 21, y: 22, z: 21 };
    const snowPos = new Float32Array(this.snowCount * 3);
    this.snowData = new Float32Array(this.snowCount * 4); // speed, phase, amp, size seed
    for (let i = 0; i < this.snowCount; i++) {
      snowPos[i * 3] = (Math.random() * 2 - 1) * this.snowBox.x;
      snowPos[i * 3 + 1] = Math.random() * this.snowBox.y;
      snowPos[i * 3 + 2] = (Math.random() * 2 - 1) * this.snowBox.z;
      this.snowData[i * 4] = 1.7 + Math.random() * 1.6;
      this.snowData[i * 4 + 1] = Math.random() * Math.PI * 2;
      this.snowData[i * 4 + 2] = 0.3 + Math.random() * 0.7;
      this.snowData[i * 4 + 3] = i;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: '#ffffff', size: 0.3, map: makeSoftDot(), transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true, alphaTest: 0.01,
    });
    this.snow = new THREE.Points(snowGeo, this.snowMat);
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    scene.add(this.snow);

    this.heavySky = null;
    this._c = new THREE.Color();
    this._c2 = new THREE.Color();
    this.time = 0;
  }

  /** 시간대·날씨 적용 → 파생 상태 계산 */
  apply(tod, weather) {
    const P = PRESETS[tod] || PRESETS.day;
    const W = WX[weather] || null;
    const ns = nightScale(tod);
    const top = new THREE.Color(P.top);
    const hor = new THREE.Color(P.horizon);
    const bottom = new THREE.Color(P.bottom);
    const fogC = new THREE.Color(P.fog);
    let sunInt = P.sunInt;
    let hemiInt = P.hemiInt;
    let fogD = P.fogD;
    let exposure = P.exposure;
    let stars = P.stars;
    let lamp = P.lamp;
    let windowE = P.window;
    let led = P.led;
    let skyGlow = P.skyGlow;
    const water = new THREE.Color(P.water);
    const cloud = new THREE.Color(P.cloud);

    if (W) {
      const m = (hex) => this._c.set(hex).multiplyScalar(ns);
      top.lerp(m(W.mixTop), W.kTop);
      hor.lerp(m(W.mixHor), W.kHor);
      bottom.lerp(m(W.mixHor), W.kHor * 0.8);
      fogC.lerp(m(W.mixFog), W.kFog);
      cloud.copy(W.cloud).multiplyScalar(tod === 'night' ? 0.32 : tod === 'sunset' ? 0.78 : 1);
      water.lerp(this._c2.set(W.water).multiplyScalar(ns), W.waterK);
      sunInt *= W.sunMul;
      hemiInt *= W.hemiMul;
      fogD *= W.fogMul;
      stars *= W.starMul;
      exposure *= W.expMul;
      lamp = Math.max(lamp, W.lampMin);
      led *= W.ledMul;
      skyGlow *= W.skyGlowMul;
    }

    // 하늘 정점 색
    const colAttr = this.sky.geometry.attributes.color;
    const arr = colAttr.array;
    for (let i = 0; i < this._skyH.length; i++) {
      const h = this._skyH[i]; // -1..1
      let c;
      if (h <= 0) {
        c = this._c.copy(bottom).lerp(hor, Math.max(0, 1 + h * 6));
      } else {
        const k = Math.pow(Math.min(1, h / 0.62), 0.6);
        c = this._c.copy(hor).lerp(top, k);
      }
      arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
    }
    colAttr.needsUpdate = true;

    // 해/달
    const sunDir = P.sunDir;
    this._sunDir = sunDir;
    this.sunMat.color.set(P.sun).multiplyScalar(weather === 'clear' ? 1 : 0.35);
    this.sunMat.opacity = weather === 'clear' ? 1 : 0.0;
    this.glowMat.color.set(P.sun);
    this.glowMat.opacity = 0.16 * skyGlow;
    this.sunSize = P.sunSize;
    this.sun.visible = weather === 'clear';
    this.glow.visible = weather !== 'snow';

    // 별
    this.starMat.opacity = stars;
    this.stars.visible = stars > 0.02;

    // 조명
    this.hemi.color.set(P.hemiSky).lerp(new THREE.Color(W ? W.mixHor : P.hemiSky), W ? 0.25 * ns : 0);
    this.hemi.groundColor.set(P.hemiGround);
    this.hemi.intensity = hemiInt;
    this.dir.color.set(P.sun);
    this.dir.intensity = sunInt;
    this.dir.position.copy(sunDir).multiplyScalar(300);
    this.dir.target.position.set(0, 0, 0);
    this.renderer.toneMappingExposure = exposure;
    this.runnerLight.intensity = Math.max(0, lamp - 0.3) * 46;

    // 안개
    this.fog.color.copy(fogC);
    this.fog.density = fogD;

    // 파티클
    this.rain.visible = weather === 'rain';
    this.snow.visible = weather === 'snow';
    if (weather === 'rain') this.rainMat.opacity = tod === 'night' ? 0.42 : 0.55;
    if (weather === 'snow') this.snowMat.opacity = tod === 'night' ? 0.85 : 0.97;

    const st = this.state;
    st.tod = tod; st.weather = weather;
    st.lamp = lamp; st.window = windowE; st.led = led;
    st.cloud.copy(cloud); st.water.copy(water);
    st.fog = fogC; st.top = top; st.horizon = hor;
    st.ns = ns;
    return st;
  }

  /** 매 프레임: 하늘·입자 추적 */
  update(dt, t, camera) {
    this.time = t;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    this.sky.position.set(cx, cy - 20, cz);
    this.stars.position.set(cx, cy - 20, cz);
    if (this._sunDir) {
      this.sun.position.copy(this._sunDir).multiplyScalar(1500).add(new THREE.Vector3(cx, cy, cz));
      this.sun.scale.setScalar(this.sunSize);
      this.glow.position.copy(this.sun.position);
      this.glow.scale.setScalar(this.sunSize * 3.2);
    }

    if (this.rain.visible) {
      const g = this.rain.geometry.attributes.position;
      const a = g.array;
      const B = this.rainBox;
      this.rain.position.set(cx, cy - 8, cz);
      const len = 1.15;
      const slant = 0.22;
      for (let i = 0; i < this.rainCount; i++) {
        let y = this.rainSeed[i * 3 + 1] - this.rainSpeed[i] * dt;
        if (y < 0) y += B.y;
        this.rainSeed[i * 3 + 1] = y;
        const x = this.rainSeed[i * 3];
        const z = this.rainSeed[i * 3 + 2];
        const o = i * 6;
        a[o] = x; a[o + 1] = y; a[o + 2] = z;
        a[o + 3] = x - slant * len; a[o + 4] = y - len; a[o + 5] = z + slant * 0.4;
      }
      g.needsUpdate = true;
    }
    if (this.snow.visible) {
      const g = this.snow.geometry.attributes.position;
      const a = g.array;
      const B = this.snowBox;
      this.snow.position.set(cx, cy - 7, cz);
      for (let i = 0; i < this.snowCount; i++) {
        const sp = this.snowData[i * 4];
        const ph = this.snowData[i * 4 + 1];
        const amp = this.snowData[i * 4 + 2];
        let y = a[i * 3 + 1] - sp * dt;
        if (y < 0) y += B.y;
        a[i * 3 + 1] = y;
        a[i * 3] += Math.sin(t * 0.9 + ph) * amp * dt;
        a[i * 3 + 2] += Math.cos(t * 0.7 + ph * 1.3) * amp * dt * 0.7;
        if (a[i * 3] > B.x) a[i * 3] -= B.x * 2;
        else if (a[i * 3] < -B.x) a[i * 3] += B.x * 2;
        if (a[i * 3 + 2] > B.z) a[i * 3 + 2] -= B.z * 2;
        else if (a[i * 3 + 2] < -B.z) a[i * 3 + 2] += B.z * 2;
        // 카메라 바로 앞 큰 눈송이 방지: 카메라 높이 근처 + 수평 거리 3.2m 이내면 바깥으로 밀어낸다
        const hx = a[i * 3], hz = a[i * 3 + 2];
        const hd = Math.hypot(hx, hz);
        if (Math.abs(y - 7) < 3.4 && hd < 3.2) {
          const k = 3.2 / (hd + 0.001);
          if (hd < 0.05) { a[i * 3] = 3.2; } else { a[i * 3] = hx * k; a[i * 3 + 2] = hz * k; }
        }
      }
      g.needsUpdate = true;
    }
  }

  setRunnerLightPos(p) {
    this.runnerLight.position.copy(p);
  }
}
