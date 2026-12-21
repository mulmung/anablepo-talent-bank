'use strict';
// 리퀴드 글래스: 유리 가장자리에서 뒤 화면이 휘어 보이는 굴절 + 살짝 갈라지는 색(색수차)
// 크롬 계열(안드로이드 크롬 · 삼성 인터넷 등)에서만 굴절을 켜고, 사파리(아이폰)는 기존 흐린 유리 그대로 둬요.
(() => {
const ua = navigator.userAgent;
const chromium = /Chrome|CriOS|SamsungBrowser|Edg\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua); // iOS 브라우저는 전부 사파리 엔진
if (!chromium || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
document.documentElement.classList.add('lg-on');

const NS = 'http://www.w3.org/2000/svg';
const svg = document.createElementNS(NS, 'svg');
svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
document.body.append(svg);

// 둥근 사각형 안쪽 가장자리일수록 바깥→안쪽으로 당기는 변위 지도 (R = 가로, G = 세로)
function mapURL(w, h, r, band) {
  const k = 0.5, W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), img = x.createImageData(W, H), d = img.data;
  const rr = Math.min(r, w / 2, h / 2);
  const sdf = (px, py) => { // 음수 = 안쪽, 0 = 가장자리
    const qx = Math.abs(px - w / 2) - (w / 2 - rr), qy = Math.abs(py - h / 2) - (h / 2 - rr);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const px = (i + .5) / k, py = (j + .5) / k, s = -sdf(px, py); // s = 가장자리까지 거리
    let dx = 0, dy = 0;
    if (s > 0 && s < band) {
      const e = 1, gx = sdf(px + e, py) - sdf(px - e, py), gy = sdf(px, py + e) - sdf(px, py - e), gl = Math.hypot(gx, gy) || 1;
      const t = 1 - s / band, m = t * t * (3 - 2 * t); // 가장자리에서 가장 크게, 안쪽으로 갈수록 0
      dx = -gx / gl * m; dy = -gy / gl * m; // 안쪽에서 끌어와요 (바깥은 비어 있어서 끌어오면 색 테두리가 생겨요)
    }
    const o = (j * W + i) * 4; d[o] = 128 + dx * 127; d[o + 1] = 128 + dy * 127; d[o + 2] = 128; d[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c.toDataURL();
}

function build(id, w, h, r, band, scale, blur) {
  let f = svg.querySelector('#' + id);
  if (!f) { f = document.createElementNS(NS, 'filter'); f.id = id; svg.append(f) }
  f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', h);
  f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse'); f.setAttribute('color-interpolation-filters', 'sRGB');
  const ch = (s, keep, res) => `<feDisplacementMap in="soft" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="d${res}"/>
    <feColorMatrix in="d${res}" type="matrix" values="${keep}" result="${res}"/>`;
  f.innerHTML = `<feImage href="${mapURL(w, h, r, band)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="soft"/>
    ${ch(scale * 1.06, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'r')}
    ${ch(scale, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'g')}
    ${ch(scale * .94, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'b')}
    <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
}

// 유리로 만들 요소: [선택자, 필터 id, 가장자리 굴절 폭, 휘는 세기, 흐림]
const TARGETS = [['#tabbar', 'lgTab', 22, 44, 3.5], ['#menu', 'lgMenu', 30, 56, 6]];
function apply() {
  TARGETS.forEach(([sel, id, band, scale, blur]) => {
    const el = document.querySelector(sel); if (!el) return;
    const b = el.getBoundingClientRect(); if (b.width < 10 || b.height < 10) return;
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const key = `${Math.round(b.width)}x${Math.round(b.height)}x${r}`;
    if (el.dataset.lg === key) return; el.dataset.lg = key;
    build(id, Math.round(b.width), Math.round(b.height), r, band, scale, blur);
    el.style.backdropFilter = el.style.webkitBackdropFilter = `url(#${id}) saturate(170%) brightness(1.04)`;
  });
}
let t = 0; const later = () => { clearTimeout(t); t = setTimeout(apply, 120) };
addEventListener('resize', later);
new ResizeObserver(later).observe(document.body);
apply(); setTimeout(apply, 600);
window.LIQUID = { refresh: () => { document.querySelectorAll('[data-lg]').forEach(e => delete e.dataset.lg); apply() } };
})();
