'use strict';
// 기본 드롭다운(<select>) 대신 앱 디자인에 맞춘 아래에서 올라오는 선택 창.
// 원래 <select>는 숨겨 두고 값만 바꿔서, app.js의 기존 코드(onchange 등)는 그대로 동작해요.
(() => {
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const chev = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const check = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const dim = document.createElement('div'); dim.id = 'fsDim';
const sheet = document.createElement('div'); sheet.id = 'fsSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
sheet.innerHTML = '<div class="fsGrab" aria-hidden="true"></div><div class="fsHead"><b id="fsTitle"></b><button type="button" class="fsX" aria-label="닫기">×</button></div><div class="fsList" role="listbox"></div>';
document.body.append(dim, sheet);
let cur = null, opener = null;

function label(sel) { const o = sel.options[sel.selectedIndex]; return o ? o.textContent : (sel.dataset.empty || '선택하기') }
function close() { sheet.classList.remove('open'); dim.classList.remove('open'); if (opener) opener.focus(); cur = opener = null }
function open(sel, btn) {
  cur = sel; opener = btn;
  sheet.querySelector('#fsTitle').textContent = sel.getAttribute('aria-label') || '선택';
  const list = sheet.querySelector('.fsList');
  const opts = [...sel.options];
  list.innerHTML = opts.length ? opts.map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === sel.selectedIndex}"><span>${esc(o.textContent)}</span>${check}</button>`).join('') : '<p class="muted" style="margin:8px 4px 4px">고를 수 있는 항목이 없어요</p>';
  sheet.classList.add('open'); dim.classList.add('open');
  (list.querySelector('[aria-selected="true"]') || list.querySelector('button') || sheet.querySelector('.fsX')).focus();
}
sheet.querySelector('.fsList').onclick = e => {
  const b = e.target.closest('[data-i]'); if (!b || !cur) return;
  const sel = cur; sel.selectedIndex = +b.dataset.i; close();
  sel.dispatchEvent(new Event('change', { bubbles: true })); sync(sel);
};
sheet.querySelector('.fsX').onclick = close; dim.onclick = close;
addEventListener('keydown', e => {
  if (!sheet.classList.contains('open')) return;
  if (e.key === 'Escape') { e.preventDefault(); close() }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const bs = [...sheet.querySelectorAll('.fsList button')], i = bs.indexOf(document.activeElement);
    if (bs.length) { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus() }
  }
});

function sync(sel) { const b = sel._fs; if (b) b.querySelector('span').textContent = label(sel) }
function enhance(sel) {
  if (sel._fs) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'fsel';
  b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-label', (sel.getAttribute('aria-label') || '선택') + ' 고르기');
  b.innerHTML = `<span></span>${chev}`;
  sel.after(b); sel.classList.add('fsHidden'); sel._fs = b; sync(sel);
  b.onclick = () => open(sel, b);
  sel.addEventListener('change', () => sync(sel));
  new MutationObserver(() => sync(sel)).observe(sel, { childList: true, subtree: true, attributes: true });
}
document.querySelectorAll('#app select').forEach(enhance);
// 나중에 화면에 새로 생기는 선택 상자(주보 관리의 광고 버튼 등)도 같은 모양으로 바꿔요.
new MutationObserver(() => document.querySelectorAll('#app select').forEach(enhance)).observe(document.getElementById('app'), { childList: true, subtree: true });
// app.js가 값을 코드로 바꾸는 경우(초기화 등)에도 글자가 맞도록 가끔 확인해요.
setInterval(() => document.querySelectorAll('#app select').forEach(sync), 800);
})();
