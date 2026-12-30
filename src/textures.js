// Canvas 기반 텍스처 생성 — 간판·아치·등번호·빌딩 창문·눈송이·결승선
import * as THREE from 'three';
import { mulberry32 } from './config.js';

const FONT_KR = "'Noto Sans CJK KR','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
const FONT_NUM = "Arial Black,Impact,'Noto Sans CJK KR',sans-serif";

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function canvasTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
  }
  t.needsUpdate = true;
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 구간 아치 배너 텍스처 (가로로 긴 간판) */
export function makeArchTexture({ title, sub = '', bg1 = '#ff8a1f', bg2 = '#ff5d8f', fg = '#ffffff', accent = '#ffe14a', w = 1024, h = 176, emoji = '' }) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, bg1);
  g.addColorStop(1, bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // 사선 액센트
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffffff';
  for (let x = -h; x < w + h; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 34, h);
    ctx.lineTo(x + 34 + h * 0.6, 0);
    ctx.lineTo(x + h * 0.6, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // 위·아래 라인
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 9);
  ctx.fillRect(0, h - 9, w, 9);
  // 텍스트
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const hasSub = !!sub;
  const ty = hasSub ? h * 0.41 : h * 0.52;
  ctx.font = `900 ${hasSub ? h * 0.42 : h * 0.52}px ${FONT_KR}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.strokeText(`${emoji ? emoji + ' ' : ''}${title}`, w / 2, ty);
  ctx.fillStyle = fg;
  ctx.fillText(`${emoji ? emoji + ' ' : ''}${title}`, w / 2, ty);
  if (hasSub) {
    ctx.font = `700 ${h * 0.2}px ${FONT_KR}`;
    ctx.fillStyle = accent;
    ctx.fillText(sub, w / 2, h * 0.76);
  }
  return canvasTexture(c);
}

/** 사각 간판 (BEXCO 등) */
export function makeSignTexture({ text, sub = '', bg = '#ffffff', fg = '#12326b', accent = '#1e8fff', w = 1024, h = 256 }) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 28, h);
  ctx.fillRect(w - 28, 0, 28, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.font = `900 ${sub ? h * 0.5 : h * 0.62}px ${FONT_NUM}`;
  ctx.fillText(text, w / 2, sub ? h * 0.4 : h * 0.52);
  if (sub) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${h * 0.2}px ${FONT_KR}`;
    ctx.fillText(sub, w / 2, h * 0.8);
  }
  return canvasTexture(c);
}

/** 등번호 bib 텍스처 */
export function makeBibTexture(number) {
  const w = 256, h = 192;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 4, 4, w - 8, h - 8, 22);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1e63d6';
  ctx.stroke();
  ctx.fillStyle = '#1e63d6';
  ctx.fillRect(4, 4, w - 8, 44);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 27px ${FONT_KR}`;
  ctx.fillText('BUSAN MARATHON', w / 2, 28);
  ctx.fillStyle = '#13233f';
  ctx.font = `900 ${String(number).length > 3 ? 92 : 108}px ${FONT_NUM}`;
  ctx.fillText(String(number), w / 2, 122);
  return canvasTexture(c);
}

/** 빌딩 창문 텍스처: { map(낮), emissive(밤 불빛) } */
export function makeTowerTextures(seed) {
  const rnd = mulberry32(seed);
  const w = 128, h = 256;
  const cols = 6, rows = 16;
  const dayC = makeCanvas(w, h);
  const emC = makeCanvas(w, h);
  const d = dayC.getContext('2d');
  const e = emC.getContext('2d');
  const facade = ['#35506f', '#3d5a7c', '#2f4764', '#48607f'][Math.floor(rnd() * 4)];
  d.fillStyle = facade;
  d.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);
  const cw = w / cols, ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cw + cw * 0.16;
      const y = r * ch + ch * 0.18;
      const ww = cw * 0.68;
      const hh = ch * 0.62;
      const tone = rnd();
      d.fillStyle = tone > 0.7 ? '#9fd0f2' : tone > 0.35 ? '#6ea6d2' : '#4f7ea8';
      d.fillRect(x, y, ww, hh);
      // 위쪽 하이라이트
      d.fillStyle = 'rgba(255,255,255,0.18)';
      d.fillRect(x, y, ww, hh * 0.28);
      const lit = rnd() < 0.42;
      if (lit) {
        const warm = rnd();
        e.fillStyle = warm > 0.75 ? '#fff3cf' : warm > 0.3 ? '#ffd98a' : '#ffc46b';
        e.fillRect(x, y, ww, hh);
      }
    }
  }
  return { map: canvasTexture(dayC), emissive: canvasTexture(emC) };
}

/** 눈송이·발광점용 부드러운 원형 텍스처 */
export function makeSoftDot(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const s = 64;
  const c = makeCanvas(s, s);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return canvasTexture(c);
}

/** 결승선 체커 텍스처 */
export function makeCheckerTexture() {
  const w = 256, h = 64;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const cols = 16, rows = 4;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#1b1e26';
      ctx.fillRect((col * w) / cols, (r * h) / rows, w / cols + 1, h / rows + 1);
    }
  }
  return canvasTexture(c);
}

/** 바다 물결 텍스처 */
export function makeWaveTexture() {
  const w = 256, h = 256;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(255,255,255,0)';
  ctx.clearRect(0, 0, w, h);
  const rnd = mulberry32(77);
  for (let i = 0; i < 90; i++) {
    const x = rnd() * w, y = rnd() * h, len = 14 + rnd() * 46;
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + rnd() * 0.3})`;
    ctx.lineWidth = 1.5 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y - 4, x + len, y);
    ctx.stroke();
  }
  const t = canvasTexture(c, { repeatX: 26, repeatY: 26 });
  return t;
}

/** 입자 스프라이트 (깃발·현수막용) — 단색은 material color 로 처리 */
export function makeGradientTexture(c1, c2) {
  const c = makeCanvas(4, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  return canvasTexture(c);
}
