'use strict';
// 휴대폰 뒤로가기로 열린 창 닫기
// 창(공지 · 확인 · 결제 등), 왼쪽 메뉴, 선택 창이 열리면 방문 기록을 한 칸 쌓아 두고,
// 뒤로가기를 누르면 페이지를 떠나는 대신 맨 위의 창만 닫아요.
(() => {
// 창마다 "닫기"에 해당하는 버튼 (그 버튼을 눌러야 카메라 끄기 같은 정리도 함께 돼요)
const CLOSE = {
  giveOv: '#gClose', askOv: '#askNo', scanOv: '#scanClose', resOv: '#resOk', rateOv: '#rateLater',
  ratingsOv: '#rtClose', payQrOv: '#pqClose', payOv: '#rcClose', posterOv: '#pClose', renOv: '#renNo',
  noteOv: '#nClose', composeOv: '#cpCancel', claimsOv: '#cClose', pubOv: '#pubCancel', rsOv: '#rsClose'
};
const layers = () => {
  const out = [];
  document.querySelectorAll('.ov').forEach(o => { if (!o.classList.contains('hide')) out.push({ el: o, close: () => { const b = o.querySelector(CLOSE[o.id] || '') || document.querySelector(CLOSE[o.id] || '#_none'); if (b) b.click(); else o.classList.add('hide') } }) });
  const fs = document.getElementById('fsSheet'); if (fs && fs.classList.contains('open')) out.push({ el: fs, close: () => fs.querySelector('.fsX').click() });
  const dim = document.getElementById('menuDim'); if (dim && dim.classList.contains('open')) out.push({ el: dim, close: () => { const x = document.getElementById('menuX'); if (x) x.click(); else dim.click() } });
  return out;
};
let pushed = 0, ignore = 0, byBack = false;
function sync() {
  const n = layers().length;
  while (pushed < n) { history.pushState({ layer: pushed + 1 }, '', location.href); pushed++ }
  // 버튼으로 닫았을 때는 쌓아 둔 기록을 조용히 걷어 내요.
  // 단, 메뉴 항목처럼 닫으면서 바로 다른 화면으로 이동했다면 그 이동을 되돌리지 않게 그대로 둬요.
  if (pushed > n && !byBack) { const k = pushed - n; pushed = n; if (history.state && history.state.layer) { ignore += k; history.go(-k) } }
}
// 메뉴 항목처럼 "창을 닫으면서 다른 화면으로 이동"할 때: 쌓아 둔 창 기록을 먼저 걷어 낸 뒤 이동해요.
// (먼저 이동하면 창 기록 칸이 새 화면으로 바뀌어 남아서, 홈 버튼·뒤로가기가 엉뚱한 화면으로 가요)
let after = null;
window.BACKNAV = {
  run(fn) {
    if (pushed > 0 && history.state && history.state.layer) { const k = pushed; pushed = 0; byBack = true; after = fn; history.go(-k) }
    else fn();
  }
};
addEventListener('popstate', () => {
  if (after) { const f = after; after = null; byBack = false; f(); sync(); return }
  if (ignore > 0) { ignore--; return }
  const open = layers();
  if (open.length && pushed > 0) {
    pushed--; byBack = true;
    // 가장 나중에 열린(화면 맨 위) 창부터 닫아요: 선택 창 → 확인 창 → 메뉴 순
    const top = open.find(l => l.el.id === 'fsSheet') || open.find(l => l.el.id === 'askOv') || open.find(l => l.el.id !== 'menuDim') || open[0];
    top.close();
    setTimeout(() => { byBack = false; sync() }, 0);
  }
});
const mo = new MutationObserver(() => { if (!byBack) sync() });
const watch = () => {
  document.querySelectorAll('.ov, #fsSheet, #menuDim').forEach(el => { if (!el._bw) { el._bw = 1; mo.observe(el, { attributes: true, attributeFilter: ['class'] }) } });
};
watch(); setTimeout(watch, 1000);
})();
