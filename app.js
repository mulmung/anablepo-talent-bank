'use strict';
(() => {
// ===== 설정 =====
const VER = '20261221151315';
const SB_URL = 'https://aaexwsopfelklwxcfnrx.supabase.co';
const SB_KEY = 'sb_publishable_POyS-pwtQp9KHYLpLurU-w_vFpIV7Bs'; // 공개용 키 (브라우저에 넣어도 되는 키)
const TK = 'atb_token', PEND = 'atb_pending_ev';

// ===== 도우미 =====
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Number(n || 0).toLocaleString('ko-KR');
const ls = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) {} } };
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hide'), 2600) }
function ask(title, msg, yes = '확인') {
  return new Promise(r => {
    $('#askT').textContent = title; $('#askM').textContent = msg; $('#askYes').textContent = yes; $('#askOv').classList.remove('hide');
    const done = v => { $('#askOv').classList.add('hide'); $('#askYes').onclick = $('#askNo').onclick = null; r(v) };
    $('#askYes').onclick = () => done(true); $('#askNo').onclick = () => done(false);
  });
}
const fmtT = t => { const d = new Date(t), n = new Date(); const hm = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? '오늘 ' + hm : (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm };
const fmtD = t => { const d = new Date(t); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) };
const toLocalInput = t => { if (!t) return ''; const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` };
const period = e => e.starts_at || e.ends_at ? `${e.starts_at ? fmtD(e.starts_at) : '지금'} ~ ${e.ends_at ? fmtD(e.ends_at) : '계속'}` : '기간 제한 없음';

// ===== 롤링 숫자 =====
// 0(또는 이전 숫자)부터 새 숫자까지 쭉 세어 올라가요. 자동차 계기판처럼 일의 자리가 계속 돌고,
// 십의 자리·백의 자리는 아래 자리가 9→0으로 넘어갈 때 함께 넘어가요.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STRIP = '<span class="odc"><span>0</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span><span>0</span></span>';
function roll(el, n) {
  if (!el) return;
  n = Math.round(+n || 0);
  const s = num(n); if (el.dataset.v === s) return;
  const from = el.dataset.v ? +el.dataset.v.replace(/,/g, '') || 0 : 0;
  el.dataset.v = s; el.setAttribute('aria-label', s);
  cancelAnimationFrame(el._raf);
  if (reduceMotion || n < 0 || from < 0) { el.textContent = s; delete el.dataset.d; return }
  const D = String(Math.max(n, from, 1)).length;
  if (el.dataset.d !== String(D)) {
    el.dataset.d = D; let h = '';
    for (let i = D - 1; i >= 0; i--) { h += `<span class="od" data-i="${i}" aria-hidden="true">${STRIP}</span>`; if (i > 0 && i % 3 === 0) h += `<span class="ods" data-i="${i}" aria-hidden="true">,</span>` }
    el.innerHTML = h;
  }
  const cols = [...el.querySelectorAll('.od')].map(c => [+c.dataset.i, c, c.firstChild]), commas = [...el.querySelectorAll('.ods')].map(c => [+c.dataset.i, c]);
  const dur = 900 + Math.min(700, D * 160), t0 = performance.now();
  const frame = now => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    const v = p === 1 ? n : from + (n - from) * e, k = String(Math.max(1, Math.floor(v))).length;
    for (const [i, c, strip] of cols) {
      c.style.display = i < k ? '' : 'none';
      const pl = Math.pow(10, i);
      const pos = i === 0 ? v % 10 : Math.floor(v / pl) % 10 + Math.max(0, (v % pl) - (pl - 1));
      strip.style.transform = `translateY(${-pos * 100 / 11}%)`;
    }
    for (const [i, c] of commas) c.style.display = i < k ? '' : 'none';
    if (p < 1) el._raf = requestAnimationFrame(frame);
  };
  el._raf = requestAnimationFrame(frame);
}

// ===== 서버 =====
let token = ls.get(TK);
async function rpc(fn, args = {}) {
  let r;
  try {
    r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  } catch (e) { throw new Error('인터넷 연결을 확인해 주세요') }
  const txt = await r.text(); let d = null; try { d = txt ? JSON.parse(txt) : null } catch (e) {}
  if (!r.ok) {
    if (d && d.hint === 'AUTH') { signOutLocal(); throw new Error('다시 로그인해 주세요') }
    throw new Error((d && d.message) || '서버 오류가 났어요');
  }
  return d;
}
const call = (fn, args = {}) => rpc(fn, { p_token: token, ...args });

// ===== 상태 =====
let ME = null, MEMBERS = [], LOGS = [], ITEMS = [], EVENTS = [];
let tab = 'home', fromHome = false, selMode = false, fPid = null, gTargets = [], editEv = null;
const sel = new Set();
const isAdmin = () => ME && ME.role === 'admin';

// ===== 로그인 / 가입 =====
let aMode = 'login';
function setAMode(m) {
  aMode = m; $$('.seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
  $('#aPin2Wrap').classList.toggle('hide', m !== 'signup'); $('#aPin2').required = m === 'signup';
  $('#aBtn').textContent = m === 'signup' ? '가입하기' : '로그인';
  $('#aHint').textContent = m === 'signup' ? '가입하면 관리자가 승인한 뒤에 로그인할 수 있어요. 이름과 번호를 꼭 기억해 주세요.' : '처음이면 위에서 ‘회원가입’을 눌러 주세요.';
  $('#aErr').textContent = '';
}
$$('.seg button').forEach(b => b.onclick = () => setAMode(b.dataset.m));
['#aPin', '#aPin2', '#ePin', '#renPin', '#pOld', '#pNew', '#pNew2'].forEach(s => $(s).addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4) }));
$('#aForm').onsubmit = async e => {
  e.preventDefault();
  const name = $('#aName').value.trim(), pin = $('#aPin').value;
  if (!name) return $('#aErr').textContent = '이름을 입력해 주세요';
  if (!/^\d{4}$/.test(pin)) return $('#aErr').textContent = '숫자 4자리를 입력해 주세요';
  if (aMode === 'signup' && pin !== $('#aPin2').value) return $('#aErr').textContent = '두 번 입력한 번호가 달라요';
  $('#aBtn').disabled = true; $('#aErr').textContent = '';
  try {
    const r = await rpc(aMode === 'signup' ? 'signup' : 'login', { p_name: name, p_pin: pin });
    if (r.pending) { $('#aPin').value = $('#aPin2').value = ''; setAMode('login'); $('#aName').value = r.name; $('#aErr').innerHTML = '<span style="color:var(--ok)">가입 신청이 완료됐어요! 관리자가 승인하면 같은 이름과 번호로 로그인할 수 있어요.</span>'; return }
    token = r.token; ls.set(TK, token); ME = r.me;
    $('#aPin').value = $('#aPin2').value = '';
    enterApp(aMode === 'signup' ? `${ME.name}님, 가입을 환영해요!` + (ME.role === 'admin' ? ' (첫 관리자)' : '') : `${ME.name}님, 반가워요`);
  } catch (err) { $('#aErr').textContent = err.message }
  finally { $('#aBtn').disabled = false }
};
function signOutLocal() { token = null; ls.set(TK, null); ME = null; showAuth() }
async function signOut() { if (!await ask('로그아웃', '이 기기에서 로그아웃할까요?', '로그아웃')) return; try { await call('logout') } catch (e) {} signOutLocal() }
function showAuth() { $('#app').classList.add('hide'); $('#auth').classList.remove('hide'); menuOpen(false); stopScan() }

// ===== 메뉴 / 화면 이동 =====
const TITLES = { backup: '백업', bmanage: '주보 관리', me: '내 정보', bulletin: '주보', account: '내 통장', mail: '우편함', people: '명단', fest: '달란트 잔치', logs: '기록', events: '이벤트', admins: '관리자' };
let UNREAD = 0;
const ADMIN_ONLY = ['people', 'fest', 'events', 'admins', 'bmanage', 'backup'];
const isOwner = () => !!(ME && ME.owner);
const MENU_ICONS = {
  bulletin: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  account: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 14.5h2"/>',
  pay: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2M20 14v6h-6M17 18h0"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18.5 14.8c1.6.8 2.6 2.5 3 5.2"/>',
  fest: '<rect x="3" y="9" width="18" height="12" rx="2"/><path d="M12 9v12M3 13h18M12 9c-2.5 0-5-1-5-3s3 -2 5 3c2-5 5-5 5-3s-2.5 3-5 3"/>',
  logs: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  events: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M12 13.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"/>',
  admins: '<path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  bmanage: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
  backup: '<path d="M7 18a4.5 4.5 0 01-.6-9A6 6 0 0118 9.5a4 4 0 01-1 8.5"/><path d="M12 11v9M9 17l3 3 3-3"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  out: '<path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M9 16l-4-4 4-4M5 12h11"/>'
};
function buildMenu() {
  const items = isAdmin()
    ? [['bulletin', '주보', '이번 주 예배 · 광고'], ['account', '내 통장', '받고 쓴 내역 · 참여한 이벤트'], ['mail', '우편함', '공지 확인 · 공지 보내기'], ['people', '명단', '가입 승인 · 달란트 지급'], ['fest', '달란트 잔치', '상품을 골라 달란트 사용'], ['logs', '기록', '지급 · 사용 내역과 되돌리기'], ['events', '이벤트', '이벤트 만들기 · QR 인쇄'], ['admins', '관리자', '관리자 지정 · 해제'], ['bmanage', '주보 관리', '새 주보 올리기 · 지난 주보 수정']]
    : [['bulletin', '주보', '이번 주 예배 · 광고'], ['account', '내 통장', '받고 쓴 내역 · 참여한 이벤트'], ['pay', '결제 QR', '잔치 때 보여 주기'], ['mail', '우편함', '공지 확인']];
  if (isOwner()) items.splice(items.findIndex(x => x[0] === 'bmanage') + 1, 0, ['backup', '백업', '엑셀로 받기 · 되살리기 (최고 관리자)']);
  const ic = k => `<svg class="mic" viewBox="0 0 24 24" aria-hidden="true">${MENU_ICONS[k] || ''}</svg>`;
  const row = ([t, a, b]) => `<button class="mi" data-t="${t}"${t === tab ? ' aria-current="page"' : ''}>${ic(t)}<span class="mt"><span>${a}${t === 'mail' && UNREAD ? `<span class="mbadge">${UNREAD}</span>` : ''}</span><small>${b}</small></span></button>`;
  const split = items.findIndex(x => x[0] === 'people');
  const main = split < 0 ? items : items.slice(0, split), mng = split < 0 ? [] : items.slice(split);
  $('#menuList').innerHTML = `<p class="msec">메뉴</p>` + main.map(row).join('') + (mng.length ? `<p class="msec">관리</p>` + mng.map(row).join('') : '') +
    `<p class="msec">계정</p>` + row(['me', '내 정보', '이름 · 가입일 · 번호 바꾸기']) + `<button class="mi" data-out="1">${ic('out')}<span class="mt"><span>로그아웃</span><small>이 기기에서 나가기</small></span></button>`;
}
// 왼쪽에서 밀려 나오는 드로어 메뉴
const isMenuOpen = () => $('#menu').classList.contains('open');
const menuOpen = o => {
  const m = $('#menu'); if (o === isMenuOpen()) return;
  if (o && ME) { $('#dName').textContent = ME.name + (isAdmin() ? ' · 관리자' : ''); $('#dAv').textContent = ME.name.slice(-2); $('#dBal').textContent = num(ME.balance) }
  m.classList.toggle('open', o); $('#menuDim').classList.toggle('open', o); m.setAttribute('aria-hidden', !o);
  if (!o) { m.classList.add('closing'); setTimeout(() => m.classList.remove('closing'), 360) }
  $('#menuBtn').setAttribute('aria-expanded', o); $('#menuBtn').setAttribute('aria-label', o ? '메뉴 닫기' : '메뉴 열기');
  document.body.style.overflow = o ? 'hidden' : '';
  if (o) $$('#menuList .mi').forEach((b, i) => b.style.animationDelay = (60 + i * 35) + 'ms');
};
let keepCard = false;
function show(t) {
  if (!TITLES[t] || (!isAdmin() && ADMIN_ONLY.includes(t)) || (t === 'backup' && !isOwner())) t = 'home';
  tab = t;
  $$('#menu [data-t]').forEach(x => x.dataset.t === t ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  $$('section.tab').forEach(s => s.classList.toggle('hide', s.id !== 't-' + t));
  $$('#tabbar [data-t]').forEach(x => x.dataset.t === t && !acctId ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  $('#secHead').classList.toggle('hide', t === 'home');
  if (t !== 'account') acctId = null;
  if (TITLES[t]) $('#secTitle').textContent = t === 'logs' && !isAdmin() ? '내 기록' : t === 'account' && acctId ? '통장 보기' : TITLES[t];
  menuOpen(false); if (t !== 'people' && selMode) exitSel(); window.scrollTo(0, 0);
  if (t === 'people') { staggerPeople = true; if (MEMBERS.length) renderPeople() }
  if (t === 'people') ['#stN', '#stT', '#stD', '#stU'].forEach(k => { const el = $(k); delete el.dataset.v; delete el.dataset.d });
  if (t === 'home') (keepCard ? [] : ['#myBalN']).forEach(k => { const el = $(k); delete el.dataset.v; delete el.dataset.d }); // 홈에 올 때마다 0부터 다시 굴러가게
  load(t);
}
const afterLayers = fn => window.BACKNAV ? window.BACKNAV.run(fn) : fn(); // 열린 메뉴·창 기록을 먼저 걷고 이동
function nav(t) { menuOpen(false); if (t === tab) return; afterLayers(() => { if (tab === 'home') { fromHome = true; location.hash = t } else location.replace('#' + t) }) }
function goHome() { menuOpen(false); if (tab === 'home') return; afterLayers(() => { if (fromHome) { fromHome = false; history.back() } else location.replace('#') }) }
$('#menuBtn').onclick = e => { e.stopPropagation(); menuOpen(!isMenuOpen()) };
$('#menuX').onclick = () => menuOpen(false); $('#menuDim').onclick = () => menuOpen(false);
{ let sx = null; const d = $('#menu'); d.addEventListener('touchstart', e => { sx = e.touches[0].clientX }, { passive: true }); d.addEventListener('touchmove', e => { if (sx != null && e.touches[0].clientX - sx < -60) { sx = null; menuOpen(false) } }, { passive: true }); d.addEventListener('touchend', () => sx = null) } // 왼쪽으로 밀면 닫기
$('#menuList').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t === 'pay') { menuOpen(false); openPayQR(); return } if (b.dataset.out) { menuOpen(false); signOut() } else if (b.dataset.t === 'account' && tab === 'account' && acctId) { acctId = null; menuOpen(false); show('account') } else nav(b.dataset.t) };
$('#homeBtn').onclick = goHome; $('#backBtn').onclick = goHome;

// 홈 ↔ 내 통장: 보라색 카드가 그대로 커지고 작아지는 공유 요소 전환
function prefillAccount() {
  if (acctId || !ME) return;
  $('#acLabel').textContent = '지금 내 달란트'; $('#acWho').textContent = ME.name + (isAdmin() ? ' · 관리자' : '');
  const big = $('#acBal'), v = num(ME.balance); big.textContent = v; big.dataset.v = v; delete big.dataset.d; // 카드가 움직이는 동안 숫자는 그대로
}
window.addEventListener('hashchange', () => {
  const t = location.hash.slice(1) || 'home'; if (!TITLES[t]) fromHome = false;
  const shared = (tab === 'home' && t === 'account' && !acctId) || (tab === 'account' && !acctId && (t === 'home' || !TITLES[t]));
  // 홈 ↔ 내 통장에서 보라색 카드가 커지던 전환 모션은 뺐어요. 다른 화면처럼 바로 바뀌어요.
  if (t === 'account' && shared) prefillAccount();
  show(t);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { menuOpen(false); closeGive(); if (PQ) closePayQR(); $('#rateOv').classList.add('hide'); $('#ratingsOv').classList.add('hide'); $('#noteOv').classList.add('hide'); $('#composeOv').classList.add('hide'); $('#renOv').classList.add('hide'); stopScan(); $('#posterOv').classList.add('hide') } });

function load(t) {
  if (t === 'home') return loadHome();
  if (t === 'people') return loadMembers();
  if (t === 'fest') return Promise.all([loadMembers(), loadItems()]);
  if (t === 'logs') return loadLogs();
  if (t === 'events') return loadEvents();
  if (t === 'admins') return loadMembers();
  if (t === 'mail') return loadMail();
  if (t === 'account') return loadAccount();
  if (t === 'me') return loadMe();
  if (t === 'bmanage') return window.BMANAGE && window.BMANAGE.render();
  if (t === 'backup') return window.BACKUP && window.BACKUP.render();
  if (t === 'bulletin') return window.BULLETIN && window.BULLETIN.render();
}
const fail = e => toast(e.message || '문제가 생겼어요');

// ===== 홈 =====
async function loadHome() {
  try {
    const h = await call('home'); ME = h.me; renderMe(); if (window.BULLETIN) window.BULLETIN.home(); if (window.BACKUP) window.BACKUP.home();
    setUnread(h.mail ? +h.mail.unread : 0); const lt = h.mail && h.mail.latest;
    $('#mailBar').classList.toggle('hide', !UNREAD || !lt); if (lt) { $('#mailTitle').textContent = lt.title; $('#mailN').textContent = UNREAD; $('#mailBar').dataset.id = lt.id }
    const pn = h.stats ? h.stats.pending || 0 : 0; $('#pendBar').classList.toggle('hide', !pn); $('#pendN').textContent = pn;
    const ev = h.events || []; HOMEEV = ev;
    $('#homeEvents').innerHTML = ev.length ? ev.map(e => `<div class="ev${e.claimed ? ' done' : ''}">
      <div class="ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/></svg></div>
      <div class="t"><b>${esc(e.title)}</b>${ratingLine(e.rating)}<small>${esc(e.ends_at ? fmtD(e.ends_at) + '까지' : '기간 제한 없음')}</small></div>
      <div style="display:grid;gap:6px;justify-items:end"><div class="rw">${e.claimed ? '받음 ✓' : '+' + num(e.reward)}</div>${e.claimed ? `<button class="myr" data-rate="${e.id}">${e.mine != null ? '내 별점 ' + (+e.mine).toFixed(1) : '평가하기'}</button>` : ''}</div></div>`).join('')
      : '<div class="none"><b>지금 진행 중인 이벤트가 없어요</b>새 이벤트가 열리면 여기에 보여요.</div>';
  } catch (e) { fail(e) }
}
function renderMe() {
  if (!ME) return;
  $('#meChip').innerHTML = `${esc(ME.name)} · <b>${num(ME.balance)}</b>`;
  roll($('#myBalN'), ME.balance); $('#myName').textContent = ME.name + (isAdmin() ? ' · 관리자' : '');
  $('#homeT').textContent = `${ME.name}님의 달란트`;
}
$('#pendBar').onclick = () => nav('people');
$('#myBal').onclick = () => { acctId = null; nav('account') };
$('#mailBar').onclick = () => { openAfter = +$('#mailBar').dataset.id; mTab = 'in'; nav('mail') };
$('#evRefresh').onclick = () => { loadHome(); toast('새로고침했어요') };

document.addEventListener('visibilitychange', () => { if (!document.hidden && token && tab === 'home') loadHome() });

// ===== 명단 =====
// 달란트 현황(등록 인원 · 모두 가진 달란트 · 오늘 지급 · 오늘 사용)은 홈이 아니라 명단 위에 보여 줘요.
async function loadStats() {
  try {
    const h = await call('home'); $('#adminStats').classList.toggle('hide', !h.stats);
    if (h.stats) { roll($('#stN'), h.stats.n); roll($('#stT'), h.stats.total); roll($('#stD'), h.stats.given); roll($('#stU'), h.stats.used) }
  } catch (e) { fail(e) }
}
let PENDING = [];
let staggerPeople = false;
async function loadMembers() { try { const all = await call('admin_members'); MEMBERS = all.filter(m => m.status !== 'pending'); PENDING = all.filter(m => m.status === 'pending').sort((a, b) => new Date(a.created_at) - new Date(b.created_at)); renderReq(); renderPeople(); renderFest(); renderAdmins(); if (tab === 'people') loadStats() } catch (e) { fail(e) } }
function renderReq() {
  $('#reqBox').classList.toggle('hide', !PENDING.length); $('#reqN').textContent = PENDING.length + '명';
  $('#reqList').innerHTML = PENDING.map(p => `<div class="row req"><div class="nm" style="cursor:default"><b>${esc(p.name)}</b><div class="muted">${fmtT(p.created_at)} 신청</div></div><button class="ghost danger" data-rej="${esc(p.id)}">거절</button><button class="ok" data-apv="${esc(p.id)}">승인</button></div>`).join('');
}
$('#reqList').onclick = async e => {
  const a = e.target.closest('[data-apv]'), r = e.target.closest('[data-rej]'); if (!a && !r) return;
  const id = (a || r).dataset.apv || (a || r).dataset.rej, p = PENDING.find(x => x.id === id);
  if (r && !await ask('가입 거절', `${p.name}님의 가입 신청을 거절할까요? 다시 가입하려면 새로 신청해야 해요.`, '거절')) return;
  try { await call('admin_approve', { p_id: id, p_approve: !!a }); toast(a ? `${p.name}님 가입을 승인했어요` : '거절했어요'); loadMembers() } catch (err) { fail(err) }
};
function renderPeople() {
  const q = $('#pSearch').value.trim(), so = $('#pSort').value;
  const ps = MEMBERS.filter(p => !q || p.name.includes(q)).sort(so === 'name' ? (a, b) => a.name.localeCompare(b.name, 'ko') : (a, b) => b.balance - a.balance || a.name.localeCompare(b.name, 'ko'));
  if (!MEMBERS.length) { $('#pList').innerHTML = '<div class="empty"><b>아직 명단이 비어 있어요</b>회원가입 신청이 오면 위에서 승인해 주세요.</div>'; return }
  if (!ps.length) { $('#pList').innerHTML = '<p class="muted">찾는 사람이 없어요.</p>'; return }
  const stg = staggerPeople; staggerPeople = false;
  $('#pList').innerHTML = ps.map(p => `<div class="row${stg ? ' rv' : ''}">
    ${selMode ? `<input type="checkbox" class="ck" data-ck="${esc(p.id)}"${sel.has(p.id) ? ' checked' : ''} aria-label="${esc(p.name)} 선택">` : ''}
    <div class="nm" data-open="${esc(p.id)}"><b>${esc(p.name)}</b>${p.role === 'admin' ? '<span class="tag ad">관리자</span>' : ''}${p.has_pin ? '' : '<span class="tag np">번호 없음</span>'}</div>
    <div class="bal"><span class="coin">T</span><b class="bn" data-id="${esc(p.id)}" data-n="${p.balance}">${stg ? '0' : num(p.balance)}</b></div>
    ${selMode ? '' : `<button class="ed" data-ren="${esc(p.id)}" aria-label="${esc(p.name)} 이름 수정">수정</button><button class="q" data-q="${esc(p.id)}">지급</button>`}</div>`).join('');
  $('#bulkN').textContent = sel.size + '명 선택';
  if (stg) revealRows();
}
// 스태거드 스크롤: 줄이 화면에 들어올 때마다 차례로 올라오고, 달란트 숫자가 0부터 굴러가요
let pObs = null;
function revealRows() {
  if (pObs) pObs.disconnect();
  const rows = $$('#pList .rv');
  const show = (el, k) => { el.style.animationDelay = k * 110 + 'ms'; el.classList.add('in'); const b = el.querySelector('.bn'); setTimeout(() => b && roll(b, +b.dataset.n), k * 110 + 180) };
  if (!('IntersectionObserver' in window) || reduceMotion) { rows.forEach(r => { r.classList.add('in'); const b = r.querySelector('.bn'); if (b) b.textContent = num(+b.dataset.n) }); return }
  pObs = new IntersectionObserver(ents => {
    ents.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      .forEach((e, k) => { pObs.unobserve(e.target); show(e.target, k) });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.15 });
  rows.forEach(r => pObs.observe(r));
}
$('#pSearch').oninput = renderPeople; $('#pSort').onchange = renderPeople;
$('#pList').onclick = e => {
  const ck = e.target.closest('[data-ck]'); if (ck) { ck.checked ? sel.add(ck.dataset.ck) : sel.delete(ck.dataset.ck); $('#bulkN').textContent = sel.size + '명 선택'; return }
  const rn = e.target.closest('[data-ren]'); if (rn) return openRename(rn.dataset.ren);
  const q = e.target.closest('[data-q]'); if (q) return openGive([q.dataset.q]);
  const o = e.target.closest('[data-open]'); if (o) { if (selMode) { const id = o.dataset.open; sel.has(id) ? sel.delete(id) : sel.add(id); renderPeople() } else openGive([o.dataset.open]) }
};
function exitSel() { selMode = false; sel.clear(); $('#bulkBar').classList.add('hide'); $('#selBtn').textContent = '여러 명 선택'; renderPeople() }
$('#selBtn').onclick = () => { if (selMode) return exitSel(); selMode = true; $('#bulkBar').classList.remove('hide'); $('#selBtn').textContent = '선택 끝내기'; renderPeople() };
$('#bulkCancel').onclick = exitSel;
$('#bulkAll').onclick = () => { $$('[data-ck]').forEach(c => sel.add(c.dataset.ck)); renderPeople() };
$('#bulkGive').onclick = () => { if (!sel.size) return toast('사람을 선택해 주세요'); openGive([...sel]) };
$('#copyBtn').onclick = async () => {
  const txt = '이름\t달란트\n' + [...MEMBERS].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(p => p.name + '\t' + p.balance).join('\n');
  try { await navigator.clipboard.writeText(txt); toast('복사했어요') } catch (e) { toast('복사가 막혀 있어요') }
};

// ===== 지급 시트 =====
const REASONS = ['출석', '예배 태도', '성경 암송', '친구 전도', '헌금', '말씀 노트', '생일'];
$('#gReasons').innerHTML = REASONS.map(r => `<button class="chip" data-r="${r}">${r}</button>`).join('');
$('#gReasons').onclick = e => { const b = e.target.closest('[data-r]'); if (b) $('#gReason').value = b.dataset.r };
const byId = id => MEMBERS.find(m => m.id === id);
function openGive(ids) {
  gTargets = ids.filter(byId); if (!gTargets.length) return;
  const one = gTargets.length === 1, p = byId(gTargets[0]);
  $('#gTitle').textContent = one ? p.name : gTargets.length + '명에게';
  $('#gSub').textContent = one ? (p.role === 'admin' ? '관리자' : '') : gTargets.map(id => byId(id).name).slice(0, 6).join(', ') + (gTargets.length > 6 ? ' 외' : '');
  $('#gBal').innerHTML = one ? `<span class="coin">T</span>${num(p.balance)}` : '';
  $('#gEdit').classList.toggle('hide', !one); $('#gEdit').open = false; $('#gAcct').classList.toggle('hide', !one);
  if (one) { $('#eName').value = p.name; $('#ePin').value = '' }
  $('#gAmt').value = ''; $('#gReason').value = '';
  gStep(1); $('#cfGo').className = 'mbtn';
  $('#giveOv').classList.remove('hide'); setTimeout(() => $('#gAmt').focus(), 60);
}
function gStep(n, back) {
  const s1 = $('#gStep1'), s2 = $('#gStep2'), on = n === 1 ? s1 : s2, off = n === 1 ? s2 : s1;
  off.classList.add('hide'); on.classList.remove('hide', 'gIn', 'gBk');
  if (back !== undefined) { void on.offsetWidth; on.classList.add(back ? 'gBk' : 'gIn') }
}
const closeGive = () => { $('#giveOv').classList.add('hide'); gStep(1); $('#cfGo').className = 'mbtn'; clearTimeout(gCloseT) };
let gSign = 1, gAmtN = 0, gCloseT = null, gOld = {};
// 주기·빼기를 누르면 바로 처리하지 않고 확인 카드로 넘어가요
function doGive(sign) {
  const a = parseInt($('#gAmt').value); if (!(a > 0)) { $('#gAmt').focus(); return toast('달란트 수를 입력해 주세요') }
  gSign = sign; gAmtN = a;
  const n = gTargets.length, one = n === 1, p = byId(gTargets[0]), give = sign > 0, reason = $('#gReason').value.trim();
  $('#cfCard').classList.toggle('take', !give); $('#cfDone').classList.add('hide');
  $('#cfTopT').textContent = (give ? '지급 확인' : '차감 확인') + (one ? '' : ` · ${n}명`);
  $('#cfWho').textContent = one ? `${p.name}님${give ? '에게' : '에게서'}` : `${n}명${give ? '에게' : '에게서'} 각각`;
  $('#cfAmt').innerHTML = `${give ? '+' : '−'}${num(a)}<small>달란트</small>`;
  $('#cfFlow').classList.toggle('hide', !one);
  if (one) { const nb = p.balance + sign * a; $('#cfOld').textContent = num(p.balance); const el = $('#cfNew'); delete el.dataset.v; delete el.dataset.d; el.textContent = num(nb); $('#cfLab').textContent = '바뀔 잔액' }
  $('#cfNames').classList.toggle('hide', one); $('#cfTot').classList.toggle('hide', one);
  if (!one) { const names = gTargets.map(id => byId(id).name); $('#cfNames').innerHTML = names.slice(0, 8).map(x => `<span>${esc(x)}</span>`).join('') + (n > 8 ? `<span>외 ${n - 8}명</span>` : ''); $('#cfTotN').textContent = `${give ? '+' : '−'}${num(a * n)} 달란트` }
  $('#cfRs').innerHTML = `<span>사유 · ${esc(reason || '사유 없음')}</span>${ME ? `<span>처리 · ${esc(ME.name)}</span>` : ''}`;
  $('#cfLbl').textContent = one ? `${num(a)} 달란트 ${give ? '주기' : '빼기'}` : `${n}명에게 ${num(a)}씩 ${give ? '주기' : '빼기'}`;
  $('#cfGo').className = 'mbtn' + (give ? '' : ' t');
  gStep(2, false);
}
$('#cfBack').onclick = $('#cfBack2').onclick = () => { if ($('#cfGo').classList.contains('busy') || $('#cfGo').classList.contains('ok')) return; gStep(1, true); setTimeout(() => $('#gAmt').focus(), 60) };
$('#cfGo').onclick = async () => {
  const btn = $('#cfGo'); if (btn.classList.contains('busy') || btn.classList.contains('ok')) return;
  const give = gSign > 0, ids = [...gTargets]; gOld = {}; ids.forEach(id => { const m = byId(id); if (m) gOld[id] = m.balance });
  btn.classList.add('busy');
  try {
    await call('admin_adjust', { p_ids: ids, p_delta: gSign * gAmtN, p_type: give ? 'give' : 'take', p_reason: $('#gReason').value.trim() });
    btn.classList.remove('busy'); btn.classList.add('ok'); try { navigator.vibrate && navigator.vibrate(50) } catch (e) {}
    $('#cfDoneT').textContent = give ? '지급 완료' : '차감 완료'; $('#cfDone').classList.remove('hide');
    if (ids.length === 1) { $('#cfLab').textContent = '지금 잔액'; const el = $('#cfNew'); el.dataset.v = num(gOld[ids[0]]); el.textContent = num(gOld[ids[0]]); roll(el, gOld[ids[0]] + gSign * gAmtN) }
    gCloseT = setTimeout(async () => {
      closeGive(); if (selMode) exitSel();
      await loadMembers();
      ids.forEach(id => { const el = document.querySelector(`#pList .bn[data-id="${CSS.escape(id)}"]`), m = byId(id); if (el && m && gOld[id] != null) { el.dataset.v = num(gOld[id]); delete el.dataset.d; el.textContent = num(gOld[id]); roll(el, m.balance) } });
    }, 1300);
  } catch (e) {
    btn.classList.remove('busy'); btn.classList.add('err'); toast(e.message || '문제가 생겼어요'); setTimeout(() => btn.classList.remove('err'), 900);
  }
};
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !$('#giveOv').classList.contains('hide') && !$('#gStep2').classList.contains('hide')) { e.preventDefault(); $('#cfGo').click() } });
$('#gGive').onclick = () => doGive(1); $('#gTake').onclick = () => doGive(-1);
$('#gAmt').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); doGive(1) } }; // 같은 Enter가 확인까지 눌러 버리지 않게
$('#gClose').onclick = closeGive; $('#giveOv').onclick = e => { if (e.target.id === 'giveOv' && !$('#cfGo').classList.contains('busy')) closeGive() };
$('#eSave').onclick = async () => {
  const p = byId(gTargets[0]), n = $('#eName').value.trim(), pin = $('#ePin').value;
  if (!n) return toast('이름을 입력해 주세요'); if (pin && !/^\d{4}$/.test(pin)) return toast('번호는 숫자 4자리예요');
  try { await call('admin_update_member', { p_id: p.id, p_name: n, p_pin: pin || null, p_role: p.role }); toast('저장했어요'); closeGive(); loadMembers() } catch (e) { fail(e) }
};
$('#eDel').onclick = async () => {
  const p = byId(gTargets[0]); closeGive();
  if (await ask(p.name + ' 삭제', '명단에서 지우고 로그인도 막아요. 지금까지의 기록은 남아요.', '삭제')) { try { await call('admin_remove_member', { p_id: p.id }); toast('삭제했어요'); loadMembers() } catch (e) { fail(e) } }
};

// ===== 우편함 =====
let INBOX = [], SENT = [], mTab = 'in', openAfter = null, cpEdit = null, cpTarget = 'all';
const cpSel = new Set();
function setUnread(n) { UNREAD = Math.max(0, n | 0); $('#tabMail').textContent = UNREAD > 99 ? '99+' : UNREAD; $('#tabMail').classList.toggle('hide', !UNREAD); $('#menuDot').textContent = UNREAD > 99 ? '99+' : UNREAD; $('#menuDot').classList.toggle('hide', !UNREAD); buildMenu() }
function setMTab(t) {
  mTab = isAdmin() ? t : 'in';
  $$('#mailTabs [data-mt]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mt === mTab));
  ['in', 'sent', 'welcome'].forEach(k => $('#mt-' + k).classList.toggle('hide', k !== mTab));
  if (mTab === 'sent') loadSent(); else if (mTab === 'welcome') loadWelcome();
}
$('#mailTabs').onclick = e => { const b = e.target.closest('[data-mt]'); if (b) setMTab(b.dataset.mt) };
async function loadMail() {
  $('#mailTabs').classList.toggle('hide', !isAdmin()); setMTab(mTab);
  try {
    INBOX = await call('mailbox'); renderIn(); setUnread(INBOX.filter(n => !n.read).length);
    if (openAfter) { const n = INBOX.find(x => x.id === openAfter); openAfter = null; if (n) openNote(n) }
  } catch (e) { fail(e) }
}
function renderIn() {
  $('#inList').innerHTML = INBOX.length ? INBOX.map(n => `<button class="note${n.read ? '' : ' unread'}" data-note="${n.id}"><span class="dot"></span><span style="overflow:hidden"><b>${n.pinned ? '<span class="tag pn" style="margin:0 6px 0 0">고정</span>' : ''}${esc(n.title)}</b><small>${esc(n.sender)} · ${esc(n.body.split('\n')[0])}</small></span><span class="when">${fmtT(n.created_at)}</span></button>`).join('')
    : '<div class="empty"><b>받은 편지가 없어요</b>관리자가 공지를 보내면 여기에 와요.</div>';
}
$('#inList').onclick = e => { const b = e.target.closest('[data-note]'); if (b) openNote(INBOX.find(n => n.id == b.dataset.note)) };
async function openNote(n) {
  $('#nTitle').textContent = n.title; $('#nMeta').textContent = `${n.sender} · ${fmtD(n.created_at)}`; $('#nBody').textContent = n.body; $('#nPin').classList.toggle('hide', !n.pinned);
  $('#noteOv').classList.remove('hide');
  if (!n.read) { n.read = true; renderIn(); setUnread(UNREAD - 1); try { await call('read_notice', { p_id: n.id }) } catch (e) {} }
}
$('#nClose').onclick = () => $('#noteOv').classList.add('hide'); $('#noteOv').onclick = e => { if (e.target.id === 'noteOv') $('#noteOv').classList.add('hide') };

async function loadSent() { try { [SENT] = await Promise.all([call('admin_notices'), MEMBERS.length ? null : loadMembers()]); renderSent() } catch (e) { fail(e) } }
function renderSent() {
  $('#sentList').innerHTML = SENT.length ? SENT.map(n => { const pct = n.recipients ? Math.round(n.reads / n.recipients * 100) : 0; return `<div class="sent">
    <div><b>${n.pinned ? '<span class="tag pn" style="margin:0 6px 0 0">고정</span>' : ''}${esc(n.title)}</b><div class="muted">${esc(n.sender)} · ${fmtT(n.created_at)} · ${n.target === 'all' ? '전체' : num(n.recipients) + '명'}에게</div></div>
    <div style="display:flex;justify-content:space-between;font-size:13px"><span class="muted">읽음</span><b>${num(n.reads)} / ${num(n.recipients)}명</b></div>
    <div class="rbar"><i style="width:${pct}%"></i></div>
    <div class="acts"><button class="sec" data-rd="${n.id}">읽은 사람</button><button class="ghost" data-ed="${n.id}">수정</button><button class="ghost" data-pn="${n.id}">${n.pinned ? '고정 풀기' : '고정'}</button><button class="ghost danger" data-rm="${n.id}">삭제</button></div></div>` }).join('')
    : '<div class="empty"><b>보낸 공지가 없어요</b>위의 ‘공지 쓰기’로 첫 공지를 보내 보세요.</div>';
}
$('#sentList').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const id = +(b.dataset.rd || b.dataset.ed || b.dataset.pn || b.dataset.rm); const n = SENT.find(x => x.id === id); if (!n) return;
  if (b.dataset.rd) { try { const rs = await call('admin_notice_reads', { p_id: id }); const rd = rs.filter(r => r.read_at), un = rs.filter(r => !r.read_at);
    $('#cTitle').textContent = `${n.title} · 읽음 ${rd.length}/${rs.length}`;
    $('#cList').innerHTML = (rd.length ? '<b class="muted">읽은 사람</b>' + rd.map(r => `<div class="row"><div class="nm"><b>${esc(r.name)}</b></div><span class="muted">${fmtT(r.read_at)}</span></div>`).join('') : '') + (un.length ? '<b class="muted" style="margin-top:8px">아직 안 읽은 사람</b>' + un.map(r => `<div class="row"><div class="nm"><b>${esc(r.name)}</b></div></div>`).join('') : '');
    $('#claimsOv').classList.remove('hide') } catch (err) { fail(err) } return }
  if (b.dataset.ed) return openCompose(n);
  if (b.dataset.pn) { try { await call('admin_pin_notice', { p_id: id, p_pinned: !n.pinned }); loadSent() } catch (err) { fail(err) } return }
  if (b.dataset.rm) { if (await ask('공지 삭제', `‘${n.title}’ 공지를 지우면 모든 사람의 우편함에서 사라져요.`, '삭제')) { try { await call('admin_remove_notice', { p_id: id }); toast('삭제했어요'); loadSent() } catch (err) { fail(err) } } }
};
function setTarget(t) { cpTarget = t; $$('#composeOv [data-tg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tg === t)); $('#cpPick').classList.toggle('hide', t !== 'some'); renderPick() }
function renderPick() {
  const q = $('#cpSearch').value.trim();
  $('#cpList').innerHTML = MEMBERS.filter(m => !q || m.name.includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(m => `<label class="row" style="cursor:pointer"><input type="checkbox" class="ck" data-pk="${esc(m.id)}"${cpSel.has(m.id) ? ' checked' : ''}><div class="nm"><b>${esc(m.name)}</b>${m.role === 'admin' ? '<span class="tag ad">관리자</span>' : ''}</div></label>`).join('') || '<p class="muted">찾는 사람이 없어요.</p>';
  $('#cpN').textContent = cpSel.size + '명 선택';
}
function openCompose(n) {
  cpEdit = n ? n.id : null; cpSel.clear(); if (n && n.ids) n.ids.forEach(id => cpSel.add(id));
  $('#cpT').textContent = n ? '공지 수정' : '공지 쓰기'; $('#cpSend').textContent = n ? '수정 저장' : '보내기';
  $('#cpTitle').value = n ? n.title : ''; $('#cpBody').value = n ? n.body : ''; $('#cpPinned').checked = !!(n && n.pinned); $('#cpSearch').value = '';
  setTarget(n ? n.target : 'all'); $('#composeOv').classList.remove('hide'); setTimeout(() => $('#cpTitle').focus(), 60);
}
$('#newNotice').onclick = () => openCompose(null);
$$('#composeOv [data-tg]').forEach(b => b.onclick = () => setTarget(b.dataset.tg));
$('#cpSearch').oninput = renderPick;
$('#cpList').onchange = e => { const c = e.target.closest('[data-pk]'); if (!c) return; c.checked ? cpSel.add(c.dataset.pk) : cpSel.delete(c.dataset.pk); $('#cpN').textContent = cpSel.size + '명 선택' };
$('#cpAll').onclick = () => { $$('#cpList [data-pk]').forEach(c => cpSel.add(c.dataset.pk)); renderPick() };
$('#cpCancel').onclick = () => $('#composeOv').classList.add('hide');
$('#cpSend').onclick = async () => {
  const t = $('#cpTitle').value.trim(), b = $('#cpBody').value.trim();
  if (!t) return toast('제목을 입력해 주세요'); if (!b) return toast('내용을 입력해 주세요'); if (cpTarget === 'some' && !cpSel.size) return toast('받는 사람을 골라 주세요');
  $('#cpSend').disabled = true;
  try { await call('admin_send_notice', { p_id: cpEdit, p_title: t, p_body: b, p_target: cpTarget, p_ids: cpTarget === 'some' ? [...cpSel] : null, p_pinned: $('#cpPinned').checked });
    toast(cpEdit ? '수정했어요' : (cpTarget === 'all' ? '전체에게 보냈어요' : cpSel.size + '명에게 보냈어요')); $('#composeOv').classList.add('hide'); loadSent(); loadMail() }
  catch (e) { fail(e) } finally { $('#cpSend').disabled = false }
};
async function loadWelcome() { try { const w = await call('admin_get_welcome'); $('#wTitle').value = w.title || ''; $('#wBody').value = w.body || ''; prevWelcome() } catch (e) { fail(e) } }
function prevWelcome() { const r = v => v.split('{이름}').join('김하늘'); $('#wPrevT').textContent = r($('#wTitle').value); $('#wPrevB').textContent = r($('#wBody').value) }
$('#wTitle').oninput = prevWelcome; $('#wBody').oninput = prevWelcome;
$('#wForm').onsubmit = async e => { e.preventDefault(); try { await call('admin_set_welcome', { p_title: $('#wTitle').value.trim(), p_body: $('#wBody').value.trim() }); toast('환영 메시지를 저장했어요. 다음 가입자부터 적용돼요') } catch (err) { fail(err) } };

// ===== 내 통장 =====
let acctId = null, ACC = null, acFilter = 'all';
const TYPEINFO = { give: ['관리자 지급', '#a8d94a', '＋'], event: ['이벤트 QR', '#5b2eff', '▣'], use: ['잔치 사용', '#f08c2e', '🛍'], take: ['차감', '#c2324a', '−'] };
const dayLabel = t => { const d = new Date(t), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1);
  if (d.toDateString() === n.toDateString()) return '오늘'; if (d.toDateString() === y.toDateString()) return '어제';
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})` + (d.getFullYear() !== n.getFullYear() ? ` ${d.getFullYear()}` : '') };
async function loadAccount() {
  try {
    ACC = await call('my_account', acctId ? { p_member: acctId } : {}); const a = ACC, m = a.me, self = m.self;
    $('#secTitle').textContent = self ? '내 통장' : `${m.name}님 통장`;
    $('#acLabel').textContent = self ? '지금 내 달란트' : '지금 달란트'; $('#acWho').textContent = m.name + (m.role === 'admin' ? ' · 관리자' : '');
    const big = $('#acBal'); if (!self) { delete big.dataset.v; delete big.dataset.d } roll(big, m.balance);
    $('#acMIn').textContent = '+' + num(a.sum.month_in); $('#acMOut').textContent = '−' + num(a.sum.month_out);
    $('#acAll').textContent = `지금까지 받은 달란트 +${num(a.sum.all_in)} · 쓴 달란트 −${num(a.sum.all_out)}`;
    const bt = a.by_type || {}, keys = ['give', 'event', 'use', 'take'].filter(k => bt[k] && bt[k].amount > 0), tot = keys.reduce((x, k) => x + bt[k].amount, 0);
    $('#acStack').innerHTML = tot ? keys.map(k => `<i style="width:${bt[k].amount / tot * 100}%;background:${TYPEINFO[k][1]}" title="${TYPEINFO[k][0]}"></i>`).join('') : '';
    $('#acLegend').innerHTML = tot ? keys.map(k => `<span><em style="background:${TYPEINFO[k][1]}"></em>${TYPEINFO[k][0]} <b>${num(bt[k].amount)}</b> (${num(bt[k].count)}번)</span>`).join('') : '<span>아직 받거나 쓴 달란트가 없어요.</span>';
    $('#acTop').innerHTML = (a.top || []).length ? '<div class="muted" style="margin-top:4px">많이 받은 이유 TOP 3</div>' + a.top.map((t, i) => `<div class="topr"><span class="rk">${i + 1}</span><span class="nm2">${esc(t.reason)}</span><span class="ct">${num(t.count)}번</span><span class="am">+${num(t.amount)}</span></div>`).join('') : '';
    renderTx();
    $('#acEv').innerHTML = a.events.length ? a.events.map(e => `<div class="row"><div class="nm" style="cursor:default"><b>${esc(e.title)}</b><div class="muted">${fmtD(e.at)}</div>${ratingLine(e.rating)}</div><div style="display:grid;gap:6px;justify-items:end"><b style="color:var(--priInk)">+${num(e.reward)}</b>${self ? `<button class="myr" data-rate="${e.id}">${e.mine != null ? '내 별점 ' + (+e.mine).toFixed(1) : '평가하기'}</button>` : ''}</div></div>`).join('') : '<div class="empty"><b>아직 참여한 이벤트가 없어요</b>QR을 찍으면 여기에 모여요.</div>';
  } catch (e) { fail(e) }
}
// 내 정보: 메뉴 맨 아래(로그아웃 바로 위)에서 들어와요. 이름 · 가입일 · 구분 · 번호 바꾸기
async function loadMe() {
  try {
    const m = (await call('my_account')).me, jd = new Date(m.created_at);
    $('#acInfo').innerHTML = `<div class="r"><span>이름</span><b>${esc(m.name)}</b></div><div class="r"><span>가입일</span><b>${jd.getFullYear()}년 ${jd.getMonth() + 1}월 ${jd.getDate()}일</b></div><div class="r"><span>구분</span><b>${m.role === 'admin' ? '관리자' : '회원'}</b></div>`;
    $('#pinBox').open = false;
  } catch (e) { fail(e) }
}
async function refreshAccount() { try { const a = await call('my_account', acctId ? { p_member: acctId } : {}); ACC = a; roll($('#acBal'), a.me.balance); $('#acMIn').textContent = '+' + num(a.sum.month_in); $('#acMOut').textContent = '−' + num(a.sum.month_out); renderTx() } catch (e) {} }
function renderTx() {
  if (!ACC) return;
  const L = ACC.logs.filter(l => acFilter === 'all' || (acFilter === 'in' && l.delta > 0) || (acFilter === 'out' && l.delta < 0) || (acFilter === 'event' && l.type === 'event'));
  if (!L.length) { $('#acTx').innerHTML = '<div class="empty"><b>내역이 없어요</b>달란트를 받거나 쓰면 여기에 남아요.</div>'; return }
  let last = '', h = '';
  for (const l of L) {
    const dl = dayLabel(l.at); if (dl !== last) { h += `<div class="dgrp">${dl}</div>`; last = dl }
    const ti = TYPEINFO[l.type] || ['', '#999', '•'];
    h += `<div class="tx"><span class="ti ${l.type}">${ti[2]}</span><span class="tm"><b>${esc(l.reason || ti[0])}</b><small>${ti[0]} · ${new Date(l.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}${l.admin ? ' · ' + esc(l.admin) : ''}</small></span><span class="tr"><b class="${l.delta > 0 ? 'plusT' : 'minusT'}">${l.delta > 0 ? '+' : '−'}${num(Math.abs(l.delta))}</b><small>잔액 ${num(l.after)}</small></span></div>`;
  }
  $('#acTx').innerHTML = h;
}
$$('.ftabs [data-f]').forEach(b => b.onclick = () => { acFilter = b.dataset.f; $$('.ftabs [data-f]').forEach(x => x.setAttribute('aria-pressed', x === b)); renderTx() });
$('#pinForm').onsubmit = async e => {
  e.preventDefault(); const o = $('#pOld').value, n1 = $('#pNew').value, n2 = $('#pNew2').value;
  if (!/^\d{4}$/.test(o)) return toast('지금 번호 4자리를 입력해 주세요'); if (!/^\d{4}$/.test(n1)) return toast('새 번호는 숫자 4자리예요'); if (n1 !== n2) return toast('새 번호 두 개가 달라요');
  try { await call('change_pin', { p_old: o, p_new: n1 }); $('#pOld').value = $('#pNew').value = $('#pNew2').value = ''; $('#pinBox').open = false; toast('번호를 바꿨어요. 다음 로그인부터 새 번호를 써요') } catch (err) { fail(err) }
};
$('#gAcct').onclick = () => { const id = gTargets[0]; closeGive(); acctId = id; nav('account') };

// ===== 이름 수정 =====
let renId = null;
function openRename(id) {
  const m = byId(id); if (!m) return; renId = id;
  $('#renSub').textContent = `지금 이름: ${m.name}${m.role === 'admin' ? ' · 관리자' : ''}${m.id === ME.id ? ' (나)' : ''}`;
  $('#renName').value = m.name; $('#renPin').value = '';
  $('#renOv').classList.remove('hide'); setTimeout(() => { $('#renName').focus(); $('#renName').select() }, 60);
}
const closeRename = () => $('#renOv').classList.add('hide');
$('#renNo').onclick = closeRename; $('#renOv').onclick = e => { if (e.target.id === 'renOv') closeRename() };
$('#renName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#renOk').click() } };
$('#renOk').onclick = async () => {
  const m = byId(renId), n = $('#renName').value.trim(), pin = $('#renPin').value;
  if (!n) return toast('이름을 입력해 주세요'); if (pin && !/^\d{4}$/.test(pin)) return toast('번호는 숫자 4자리예요');
  if (n === m.name && !pin) return closeRename();
  $('#renOk').disabled = true;
  try {
    await call('admin_update_member', { p_id: m.id, p_name: n, p_pin: pin || null, p_role: m.role });
    toast(`${m.name} → ${n} 저장했어요`); closeRename();
    if (m.id === ME.id) { ME.name = n; renderMe() }
    loadMembers();
  } catch (e) { fail(e) } finally { $('#renOk').disabled = false }
};

// ===== 잔치 =====
async function loadItems() { try { ITEMS = await call('list_items'); renderFest() } catch (e) { fail(e) } }
function renderFest() {
  const q = $('#fSearch').value.trim();
  let ps = [...MEMBERS].sort((a, b) => a.name.localeCompare(b.name, 'ko')); if (q) ps = ps.filter(p => p.name.includes(q));
  $('#fPick').innerHTML = ps.slice(0, q ? 40 : 12).map(p => `<button class="chip" data-f="${esc(p.id)}" aria-pressed="${p.id === fPid}">${esc(p.name)} · ${num(p.balance)}</button>`).join('') + (!q && ps.length > 12 ? '<span class="muted" style="align-self:center">이름을 검색하면 더 보여요</span>' : '');
  const p = byId(fPid); $('#fPicked').classList.toggle('hide', !p);
  if (p) { $('#fName').textContent = p.name; $('#fBal').textContent = num(p.balance) }
  const ed = $('#iEdit').checked;
  $('#fItems').innerHTML = ITEMS.length ? ITEMS.map(i => `<button class="item" data-item="${i.id}"${p && p.balance < i.price ? ' disabled' : ''}>${ed ? `<span class="x" data-delitem="${i.id}" role="button" aria-label="${esc(i.name)} 삭제">✕</span>` : ''}<b>${esc(i.name)}</b><span class="price">${num(i.price)}</span></button>`).join('') : '<p class="muted" style="grid-column:1/-1;margin:0">아래 “상품 관리”에서 잔치 상품과 가격을 등록해 보세요.</p>';
}
$('#fSearch').oninput = renderFest;
$('#fPick').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { fPid = b.dataset.f; renderFest() } };
async function useTalent(amount, what) {
  const p = byId(fPid); if (!p) return toast('먼저 사람을 선택해 주세요');
  if (p.balance < amount && !await ask('달란트가 부족해요', `${p.name}의 잔액은 ${num(p.balance)}이에요. 그래도 사용할까요? (잔액이 마이너스가 돼요)`, '사용')) return false;
  try { await call('admin_adjust', { p_ids: [p.id], p_delta: -amount, p_type: 'use', p_reason: what }); toast(`${p.name} · ${what} (−${num(amount)})`); await loadMembers(); return true } catch (e) { fail(e); return false }
}
$('#fItems').onclick = async e => {
  const x = e.target.closest('[data-delitem]');
  if (x) { e.stopPropagation(); const it = ITEMS.find(i => i.id == x.dataset.delitem); if (await ask(it.name + ' 삭제', '상품 목록에서 지워요.', '삭제')) { try { await call('admin_remove_item', { p_id: it.id }); loadItems() } catch (err) { fail(err) } } return }
  const b = e.target.closest('[data-item]'); if (!b || b.disabled) return; const it = ITEMS.find(i => i.id == b.dataset.item); useTalent(it.price, it.name);
};
$('#fUse').onclick = async () => { const a = parseInt($('#fAmt').value); if (!(a > 0)) return toast('사용할 달란트를 입력해 주세요'); if (await useTalent(a, $('#fWhat').value.trim() || '잔치 사용')) { $('#fAmt').value = $('#fWhat').value = '' } };
$('#itemForm').onsubmit = async e => { e.preventDefault(); const n = $('#iName').value.trim(), pr = parseInt($('#iPrice').value); if (!n || !(pr > 0)) return; try { await call('admin_add_item', { p_name: n, p_price: pr }); $('#iName').value = $('#iPrice').value = ''; toast('상품 추가됨'); loadItems() } catch (err) { fail(err) } };
$('#iEdit').onchange = renderFest;

// ===== 기록 =====
const TYPE = { give: '지급', take: '차감', use: '잔치 사용', event: '이벤트' };
async function loadLogs() { $('#logBar').classList.toggle('hide', !isAdmin()); try { LOGS = await call(isAdmin() ? 'admin_logs' : 'my_logs'); renderLogs() } catch (e) { fail(e) } }
function renderLogs() {
  const q = $('#lSearch').value.trim(), ty = $('#lType').value, adm = isAdmin();
  const ls_ = LOGS.filter(l => (!ty || l.type === ty) && (!q || [l.name, l.reason, l.admin_name].join(' ').includes(q)));
  $('#lList').innerHTML = ls_.length ? ls_.slice(0, 300).map(l => `<div class="log"><div class="d ${l.delta >= 0 ? 'plus' : 'minus'}">${l.delta >= 0 ? '+' : ''}${num(l.delta)}</div>
    <div>${adm ? `<b>${esc(l.name)}</b> ` : ''}<span class="${adm ? 'muted' : ''}">${esc(TYPE[l.type] || '')}${l.reason ? ' · ' + esc(l.reason) : ''}</span>
    <div class="meta">${fmtT(l.created_at)}${l.admin_name ? ' · ' + esc(l.admin_name) : ''} · 잔액 ${num(l.after)}</div></div>
    ${adm ? `<button data-undo="${l.id}">되돌리기</button>` : '<span></span>'}</div>`).join('') : '<div class="empty"><b>기록이 없어요</b>달란트를 받거나 쓰면 여기에 남아요.</div>';
}
$('#lSearch').oninput = renderLogs; $('#lType').onchange = renderLogs;
$('#lList').onclick = async e => {
  const b = e.target.closest('[data-undo]'); if (!b) return; const l = LOGS.find(x => x.id == b.dataset.undo); if (!l) return;
  if (!await ask('기록 되돌리기', `${l.name}의 ${l.delta > 0 ? '+' : ''}${l.delta} 달란트를 취소하고 잔액을 원래대로 돌려요.` + (l.type === 'event' ? ' 이벤트도 다시 받을 수 있게 돼요.' : ''), '되돌리기')) return;
  try { await call('admin_undo', { p_log: l.id }); toast('되돌렸어요'); loadLogs() } catch (err) { fail(err) }
};

// ===== 이벤트 관리 =====
const qrLink = code => `${location.origin}${location.pathname}?ev=${code}`;
async function loadEvents() { try { EVENTS = await call('admin_events'); renderEvents() } catch (e) { fail(e) } }
function evState(e) { const n = Date.now(); if (!e.active) return ['off', '꺼짐']; if (e.starts_at && new Date(e.starts_at) > n) return ['wait', '시작 전']; if (e.ends_at && new Date(e.ends_at) <= n) return ['off', '끝남']; return ['on', '진행 중'] }
function renderEvents() {
  $('#evList').innerHTML = EVENTS.length ? EVENTS.map(e => { const [c, t] = evState(e); return `<div class="evAdmin">
    <div class="top"><div><b>${esc(e.title)}</b><div class="muted">+${num(e.reward)} 달란트 · ${esc(period(e))}</div><div class="muted">받은 사람 ${num(e.claims)}명</div>${ratingLine(e.rating)}</div><span class="st ${c}">${t}</span></div>
    <div class="acts"><button class="sec" data-qr="${e.id}">QR 보기 · 인쇄</button><button class="ghost" data-cl="${e.id}">받은 사람</button><button class="ghost" data-rt="${e.id}">평점 보기</button><button class="ghost" data-tg="${e.id}">${e.active ? '끄기' : '켜기'}</button><button class="ghost" data-ed="${e.id}">수정</button><button class="ghost danger" data-rm="${e.id}">삭제</button></div></div>` }).join('')
    : '<div class="empty"><b>아직 이벤트가 없어요</b>위에서 첫 이벤트를 만들어 보세요.</div>';
}
function resetEvForm() { editEv = null; $('#evForm').reset(); $('#evFormT').textContent = '+ 새 이벤트 만들기'; $('#evSave').textContent = '이벤트 만들기'; $('#evCancel').classList.add('hide') }
$('#evCancel').onclick = resetEvForm;
$('#evForm').onsubmit = async e => {
  e.preventDefault(); const t = $('#eTitle').value.trim(), r = parseInt($('#eReward').value);
  if (!t || !(r > 0)) return toast('이름과 달란트를 입력해 주세요');
  const s = $('#eStart').value ? new Date($('#eStart').value).toISOString() : null, en = $('#eEnd').value ? new Date($('#eEnd').value).toISOString() : null;
  try { await call('admin_save_event', { p_id: editEv, p_title: t, p_reward: r, p_starts: s, p_ends: en, p_active: true }); toast(editEv ? '수정했어요' : '이벤트를 만들었어요. QR을 인쇄해 보세요'); resetEvForm(); loadEvents() } catch (err) { fail(err) }
};
$('#evList').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return; const id = +(b.dataset.qr || b.dataset.cl || b.dataset.tg || b.dataset.ed || b.dataset.rm || b.dataset.rt); const ev = EVENTS.find(x => x.id === id); if (!ev) return;
  if (b.dataset.rt) return openRatings(ev);
  if (b.dataset.qr) return openPoster(ev);
  if (b.dataset.cl) { try { const cs = await call('admin_event_claims', { p_id: id }); $('#cTitle').textContent = `${ev.title} · ${cs.length}명`; $('#cList').innerHTML = cs.length ? cs.map(c => `<div class="row"><div class="nm"><b>${esc(c.name)}</b></div><span class="muted">${fmtT(c.at)}</span></div>`).join('') : '<p class="muted">아직 받은 사람이 없어요.</p>'; $('#claimsOv').classList.remove('hide') } catch (err) { fail(err) } return }
  if (b.dataset.tg) { try { await call('admin_toggle_event', { p_id: id, p_active: !ev.active }); loadEvents() } catch (err) { fail(err) } return }
  if (b.dataset.ed) { editEv = id; $('#eTitle').value = ev.title; $('#eReward').value = ev.reward; $('#eStart').value = toLocalInput(ev.starts_at); $('#eEnd').value = toLocalInput(ev.ends_at); $('#evFormT').textContent = '이벤트 수정'; $('#evSave').textContent = '수정 저장'; $('#evCancel').classList.remove('hide'); $('#evBox').open = true; window.scrollTo({ top: 0, behavior: 'smooth' }); return }
  if (b.dataset.rm) { if (await ask(ev.title + ' 삭제', '이벤트를 지우면 QR로 더 이상 받을 수 없어요. 이미 받은 달란트는 그대로예요.', '삭제')) { try { await call('admin_remove_event', { p_id: id }); loadEvents() } catch (err) { fail(err) } } }
};
$('#cClose').onclick = () => $('#claimsOv').classList.add('hide');
let posterEv = null;
function openPoster(ev) {
  posterEv = ev; $('#pTitle').textContent = ev.title; $('#pReward').textContent = `+${num(ev.reward)} 달란트`; $('#pPeriod').textContent = period(ev);
  if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(qrLink(ev.code)); q.make(); $('#pQr').innerHTML = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true }) }
  else $('#pQr').innerHTML = '<p class="muted">QR을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>';
  $('#posterOv').classList.remove('hide');
}
$('#pClose').onclick = () => $('#posterOv').classList.add('hide');
$('#pPrint').onclick = () => window.print();
$('#pCopy').onclick = async () => { try { await navigator.clipboard.writeText(qrLink(posterEv.code)); toast('링크를 복사했어요') } catch (e) { toast('복사가 막혀 있어요') } };

// ===== 관리자 =====
function renderAdmins() {
  const ad = MEMBERS.filter(m => m.role === 'admin'), others = MEMBERS.filter(m => m.role !== 'admin');
  $('#adList').innerHTML = ad.map(a => `<div class="row"><div class="nm"><b>${esc(a.name)}</b>${a.id === ME.id ? '<span class="tag ad">나</span>' : ''}</div><button class="ed" data-ren="${esc(a.id)}">이름 수정</button>${a.id === ME.id ? '' : `<button class="ghost danger" data-unad="${esc(a.id)}">해제</button>`}</div>`).join('');
  $('#adPick').innerHTML = others.length ? '<option value="">사람 선택</option>' + others.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('') : '<option value="">지정할 수 있는 사람이 없어요</option>';
}
async function setRole(id, role) { const m = byId(id); try { await call('admin_update_member', { p_id: id, p_name: m.name, p_pin: null, p_role: role }); toast(role === 'admin' ? m.name + ' 관리자 지정' : m.name + ' 관리자 해제'); loadMembers() } catch (e) { fail(e) } }
$('#adAdd').onclick = () => { const id = $('#adPick').value; if (!id) return toast('사람을 선택해 주세요'); setRole(id, 'admin') };
$('#adList').onclick = async e => { const rn = e.target.closest('[data-ren]'); if (rn) return openRename(rn.dataset.ren); const b = e.target.closest('[data-unad]'); if (!b) return; const m = byId(b.dataset.unad); if (await ask('관리자 해제', `${m.name}님을 일반 회원으로 바꿀까요?`, '해제')) setRole(m.id, 'member') };

// ===== QR 스캔 / 받기 =====
let stream = null, scanning = false, detector = null, scanMode = 'event';
function codeFrom(text) {
  if (!text) return null; text = text.trim();
  try { const u = new URL(text); const c = u.searchParams.get('ev'); if (c) return c } catch (e) {}
  return /^[0-9a-f]{18}$/i.test(text) ? text : null;
}
async function startScan(mode) {
  scanMode = mode === 'pay' ? 'pay' : 'event';
  $('#scanOv h2').textContent = scanMode === 'pay' ? '손님의 결제 QR을 비춰 주세요' : 'QR을 네모 안에 맞춰 주세요';
  $('#scanOv').classList.remove('hide'); $('#scanMsg').textContent = '카메라를 켜는 중…';
  try {
    if ('BarcodeDetector' in window) { try { const f = await BarcodeDetector.getSupportedFormats(); const want = ['qr_code', 'code_128'].filter(x => f.includes(x)); detector = want.length ? new BarcodeDetector({ formats: want }) : null } catch (e) {} }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const v = $('#video'); v.srcObject = stream; await v.play();
    $('#scanMsg').textContent = scanMode === 'pay' ? 'QR이나 바코드를 비추면 자동으로 읽어요' : 'QR을 비추면 자동으로 읽어요'; scanning = true; tick();
  } catch (e) { $('#scanMsg').textContent = '카메라를 켤 수 없어요. 카메라 권한을 허용하거나 아래 ‘사진으로 찍어서 올리기’를 눌러 주세요.' }
}
function stopScan() { scanning = false; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null } $('#scanOv').classList.add('hide') }
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
async function decodeSource(src, w, h) {
  if (detector) { try { const r = await detector.detect(src); if (r[0]) return r[0].rawValue } catch (e) {} }
  if (window.jsQR) { const s = Math.min(1, 800 / Math.max(w, h)); cv.width = w * s | 0; cv.height = h * s | 0; cx.drawImage(src, 0, 0, cv.width, cv.height); const d = cx.getImageData(0, 0, cv.width, cv.height); const r = jsQR(d.data, d.width, d.height); if (r) return r.data }
  return null;
}
async function tick() {
  if (!scanning) return; const v = $('#video');
  if (v.readyState >= 2) { const t = await decodeSource(v, v.videoWidth, v.videoHeight); if (t) { if (handleScanned(t)) return; $('#scanMsg').textContent = scanMode === 'pay' ? '결제 QR이 아니에요' : '달란트 은행 QR이 아니에요' } }
  setTimeout(() => requestAnimationFrame(tick), 120);
}
$('#scanFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const bmp = await createImageBitmap(f); const t = await decodeSource(bmp, bmp.width, bmp.height); if (!handleScanned(t)) $('#scanMsg').textContent = '사진에서 QR을 찾지 못했어요. 더 가까이, 밝은 곳에서 찍어 주세요.' }
  catch (err) { $('#scanMsg').textContent = '사진을 읽지 못했어요' }
};
$('#scanBtn').onclick = () => startScan('event'); $('#scanClose').onclick = stopScan;
function handleScanned(t) {
  if (!t) return false;
  if (scanMode === 'pay') { const d = String(t).replace(/\D/g, ''); if (d.length === 16) { stopScan(); payLookup(d); return true } return false }
  const c = codeFrom(t); if (c) { stopScan(); claim(c); return true } return false;
}
async function claim(code) {
  try {
    const r = await call('claim_event', { p_code: code });
    if (ME) { ME.balance = r.balance; renderMe() }
    openRate({ id: r.id, title: r.title, mine: r.mine }, r); loadHome(); return;
  } catch (e) {
    $('#resBody').innerHTML = `<div class="badge no">!</div><h2>받지 못했어요</h2><p class="muted" style="margin:0">${esc(e.message)}</p>`;
  }
  $('#resOv').classList.remove('hide'); loadHome();
}
$('#resOk').onclick = () => $('#resOv').classList.add('hide');

// ===== 실시간 업데이트 =====
// 서버에서 무언가 바뀌면 "바뀌었어요" 신호만 받고, 내용은 로그인 확인을 거쳐 다시 불러와요.
const SB_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFhZXh3c29wZmVsa2x3eGNmbnJ4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMzM2OTYsImV4cCI6MjExMjcwOTY5Nn0.LXJUUPkoKJOnR4IS1coYH_mmRul11_eIBFuXi27sgcQ';
let rtLive = false, rtTimer = null, rtTables = new Set();
function refreshNow() {
  const ts = rtTables; rtTables = new Set();
  if (!token || !ME) return;
  loadHome(); // 홈 숫자, 내 달란트, 안 읽은 편지 수
  if (tab === 'home') return;
  if (tab === 'mail') { call('mailbox').then(r => { INBOX = r; renderIn(); setUnread(INBOX.filter(n => !n.read).length) }).catch(() => {}); if (mTab === 'sent') loadSent(); return }
  if (tab === 'fest') { loadMembers(); if (ts.has('items')) loadItems(); return }
  if (tab === 'account') { refreshAccount(); return }
  load(tab);
}
function onChange(t) { rtTables.add(t || ''); clearTimeout(rtTimer); rtTimer = setTimeout(refreshNow, 500) }
function startRealtime() {
  if (!window.supabase || !window.supabase.createClient) { setTimeout(startRealtime, 1500); return }
  try {
    const sb = window.supabase.createClient(SB_URL, SB_ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    sb.channel('talent').on('postgres_changes', { event: '*', schema: 'public', table: 'pulse' }, m => onChange(m && m.new && m.new.t))
      .subscribe(st => { const was = rtLive; rtLive = st === 'SUBSCRIBED'; if (rtLive && !was) onChange('') });
  } catch (e) { rtLive = false }
}
// 실시간 연결이 끊겼을 때를 위한 예비 새로고침 (30초)
setInterval(() => { if (!rtLive && token && !document.hidden) refreshNow() }, 30000);

// ===== 새 버전 자동 확인 =====
async function checkVersion() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const v = (await r.json()).v;
    if (v && v !== VER) {
      const busy = !$('#giveOv').classList.contains('hide') || !$('#scanOv').classList.contains('hide') || !$('#renOv').classList.contains('hide') || !$('#composeOv').classList.contains('hide') || !$('#rateOv').classList.contains('hide') || !$('#payQrOv').classList.contains('hide') || !$('#payOv').classList.contains('hide') || document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
      if (busy) return; // 입력 중이면 다음에
      location.replace(location.pathname + '?u=' + v + location.hash);
    }
  } catch (e) {}
}
setInterval(() => { if (!document.hidden) checkVersion() }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion() });

// ===== 이벤트 별점 =====
let HOMEEV = [];
const STAR_P = 'M12 2.6l2.85 5.95 6.55.85-4.8 4.55 1.25 6.5L12 17.25 6.15 20.45l1.25-6.5-4.8-4.55 6.55-.85z';
function starsHTML(v, z) {
  let h = '';
  for (let i = 1; i <= 5; i++) {
    const f = Math.max(0, Math.min(1, v - (i - 1)));
    h += `<span class="s"><svg width="${z}" height="${z}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_P}" fill="#e4e1ee"/></svg><span class="f" style="width:${f * 100}%"><svg width="${z}" height="${z}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_P}" fill="#f5b82e" stroke="#e0a118" stroke-width=".8" stroke-linejoin="round"/></svg></span></span>`;
  }
  return h;
}
function ratingLine(r) {
  if (!r || !+r.cnt) return '<div class="evr">아직 평가가 없어요</div>';
  return `<div class="evr"><span class="stv" aria-label="평균 별점 ${(+r.avg).toFixed(1)}점">${starsHTML(+r.avg, 13)}</span><b>${(+r.avg).toFixed(1)}</b> · ${num(r.cnt)}명 평가</div>`;
}
let rateEv = null, rateV = 0;
function drawRate() { $('#rateStars').innerHTML = starsHTML(rateV, 32); $('#rateVal').textContent = rateV ? rateV.toFixed(1) : '–'; $('#rateCap').setAttribute('aria-valuenow', rateV || 0) }
function openRate(ev, claimed) {
  rateEv = ev; rateV = ev.mine != null ? +ev.mine : 0; $('#rateCmt').value = '';
  $('#rateHead').innerHTML = claimed
    ? `<div class="badge">+${num(claimed.reward)}</div><h2 style="font-size:22px">달란트를 받았어요!</h2><p class="muted" style="margin:0">${esc(ev.title)} · 지금 내 달란트 <b style="color:var(--priInk)">${num(claimed.balance)}</b></p>`
    : `<h2 style="font-size:20px">${esc(ev.title)}</h2>`;
  $('#rateSave').textContent = ev.mine != null ? '별점 바꾸기' : '별점 남기기';
  $('#rateLater').textContent = claimed ? '나중에 할게요' : '닫기';
  drawRate(); $('#rateOv').classList.remove('hide');
}
const closeRate = () => $('#rateOv').classList.add('hide');
function pickRate(x) { const r = $('#rateStars').getBoundingClientRect(); rateV = Math.max(.5, Math.min(5, Math.ceil(((x - r.left) / r.width) * 10) / 2)); drawRate() }
let rateDown = false;
$('#rateCap').addEventListener('pointerdown', e => { rateDown = true; pickRate(e.clientX) });
window.addEventListener('pointermove', e => { if (rateDown) pickRate(e.clientX) });
window.addEventListener('pointerup', () => rateDown = false);
$('#rateCap').addEventListener('keydown', e => { if (e.key === 'ArrowRight') { rateV = Math.min(5, (rateV || 0) + .5); drawRate() } if (e.key === 'ArrowLeft') { rateV = Math.max(.5, (rateV || 1) - .5); drawRate() } });
$('#rateLater').onclick = closeRate; $('#rateOv').onclick = e => { if (e.target.id === 'rateOv') closeRate() };
$('#rateSave').onclick = async () => {
  if (!rateV) return toast('별을 눌러 별점을 골라 주세요');
  $('#rateSave').disabled = true;
  try { await call('rate_event', { p_event: rateEv.id, p_score: rateV, p_comment: $('#rateCmt').value.trim() }); toast(`별점 ${rateV.toFixed(1)}점을 남겼어요`); closeRate(); loadHome(); if (tab === 'account') loadAccount() }
  catch (e) { fail(e) } finally { $('#rateSave').disabled = false }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rate]'); if (!b) return;
  const id = +b.dataset.rate, ev = HOMEEV.find(x => x.id === id) || (ACC && ACC.events.find(x => x.id === id));
  if (ev) openRate(ev, null);
});
async function openRatings(ev) {
  try {
    const r = await call('admin_event_ratings', { p_event: ev.id }), cnt = +r.cnt || 0;
    $('#rtT').textContent = ev.title; $('#rtAvg').textContent = cnt ? (+r.avg).toFixed(1) : '–'; $('#rtStars').innerHTML = starsHTML(cnt ? +r.avg : 0, 20);
    $('#rtCnt').textContent = `참여 ${num(r.claims)}명 중 ${num(cnt)}명 평가`;
    $('#rtDist').innerHTML = [5, 4, 3, 2, 1].map(k => { const n = +(r.dist && r.dist[k]) || 0; return `<div class="dr"><span>${k}점</span><span class="dbar"><i style="width:${cnt ? n / cnt * 100 : 0}%"></i></span><span>${n}</span></div>` }).join('');
    $('#rtCm').innerHTML = (r.comments || []).length ? r.comments.map(c => `<div class="cm"><span class="sm">★ ${(+c.score).toFixed(1)}</span><span>${esc(c.comment)}</span></div>`).join('') : '<p class="muted" style="margin:0">아직 후기가 없어요.</p>';
    $('#ratingsOv').classList.remove('hide');
  } catch (e) { fail(e) }
}
$('#rtClose').onclick = () => $('#ratingsOv').classList.add('hide'); $('#ratingsOv').onclick = e => { if (e.target.id === 'ratingsOv') $('#ratingsOv').classList.add('hide') };

// ===== 결제 QR (회원) =====
let PQ = null, pqTick = null, pqPoll = null, pqBusy = false;
const wait = ms => new Promise(r => setTimeout(r, ms));
const fmtCode = c => c.replace(/(\d{4})(?=\d)/g, '$1 ');
function drawPayCode(code) {
  if (window.qrcode) { const q = qrcode(0, 'M'); q.addData(code); q.make(); $('#qrImg').innerHTML = q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }) }
  else $('#qrImg').innerHTML = '<p class="muted" style="font-size:13px">QR을 불러오지 못했어요. 아래 코드를 보여 주세요.</p>';
  const bar = $('#pqBar');
  if (window.JsBarcode) { try { JsBarcode(bar, code, { format: 'CODE128', displayValue: false, height: 48, margin: 0, width: 2, background: 'transparent', lineColor: '#16122a' }); const w = bar.getAttribute('width'), h = bar.getAttribute('height'); bar.setAttribute('viewBox', `0 0 ${parseFloat(w)} ${parseFloat(h)}`); bar.setAttribute('preserveAspectRatio', 'none'); bar.removeAttribute('width'); bar.removeAttribute('height') } catch (e) { bar.innerHTML = '' } }
  $('#pqCode').textContent = fmtCode(code);
}
async function fetchPayCode() {
  const r = await call('issue_pay_code');
  return { code: r.code, exp: Date.now() + (new Date(r.expires_at) - new Date(r.server_now)), name: r.name, balance: r.balance };
}
function applyPayCode(c) {
  PQ = c; drawPayCode(c.code); $('#pqName').textContent = c.name; roll($('#pqBal'), c.balance);
}
function pqTimer() {
  if (!PQ) return;
  const left = Math.max(0, PQ.exp - Date.now()), m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
  if (!pqBusy) $('#pqTime').textContent = `한 번 쓰면 새 QR로 바뀌어요 · ${m}:${String(sec).padStart(2, '0')} 후 자동 교체`;
  $('#pqProg').style.width = (left / 300000 * 100) + '%';
  if (left <= 0 && !pqBusy) { pqBusy = true; fetchPayCode().then(applyPayCode).catch(fail).finally(() => pqBusy = false) }
}
async function pqCheck() {
  if (!PQ || pqBusy || document.hidden) return;
  try { const st = await call('pay_code_status', { p_code: PQ.code }); if (st.state === 'used' && !pqBusy) payMorph(st) } catch (e) {}
}
async function openPayQR() {
  const m = $('#qrm'); m.className = 'qrm'; $('#pqDone').classList.add('hide'); $('#pqMain').classList.remove('hide');
  $('#qrImg').innerHTML = ''; $('#pqCode').textContent = '–'; $('#pqTime').textContent = '새 QR을 받는 중…';
  $('#payQrOv').classList.remove('hide');
  try { applyPayCode(await fetchPayCode()) } catch (e) { fail(e); return }
  clearInterval(pqTick); clearInterval(pqPoll); pqTick = setInterval(pqTimer, 1000); pqTimer(); pqPoll = setInterval(pqCheck, 2500);
}
function closePayQR() { clearInterval(pqTick); clearInterval(pqPoll); PQ = null; $('#payQrOv').classList.add('hide'); if (tab === 'home') loadHome() }
// 결제되는 순간: QR 네모 → 라임 동그라미 → 체크 → 다시 네모로 커지며 새 QR
async function payMorph(st) {
  pqBusy = true; const m = $('#qrm'); const next = fetchPayCode().catch(() => null);
  m.classList.add('shrink'); await wait(250);
  m.classList.add('circle'); await wait(380);
  m.classList.add('tick', 'pop'); try { navigator.vibrate && navigator.vibrate(60) } catch (e) {}
  $('#pqMain').classList.add('hide'); $('#pqDone').classList.remove('hide'); $('#pqDone').classList.remove('pqUp'); void $('#pqDone').offsetWidth; $('#pqDone').classList.add('pqUp');
  $('#pqDoneT').textContent = `−${num(st.amount)} 달란트 결제 완료`; $('#pqDoneS').textContent = `${st.summary || '잔치 결제'} · 남은 잔액 ${num(st.after)}`;
  $('#pqTime').textContent = '결제가 끝났어요'; roll($('#pqBal'), st.after); if (ME) { ME.balance = st.after; renderMe() }
  await wait(1300);
  const n = await next;
  if (n) applyPayCode(n); else { $('#pqTime').textContent = '새 QR을 받지 못했어요. 닫고 다시 열어 주세요' }
  m.classList.remove('tick', 'pop'); await wait(60); m.classList.remove('circle'); await wait(380);
  m.classList.remove('shrink'); m.classList.add('grow'); setTimeout(() => m.classList.remove('grow'), 400);
  $('#pqDoneT').textContent = '새 QR이 준비됐어요'; $('#pqDoneS').textContent = '다음 구매 때 이 QR을 보여 주세요';
  pqBusy = false; pqTimer();
  setTimeout(() => { if (!pqBusy && PQ) { $('#pqDone').classList.add('hide'); $('#pqMain').classList.remove('hide') } }, 2200);
}
$('#payBtn').onclick = openPayQR; $('#pqClose').onclick = closePayQR;
document.addEventListener('visibilitychange', () => { if (!document.hidden && PQ) { pqCheck(); pqTimer() } });

// ===== 잔치 결제 (관리자) =====
let PAY = null, PSEL = {}, payReq = null;
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16) }));
async function payLookup(code) {
  try {
    const [r] = await Promise.all([call('admin_pay_lookup', { p_code: code }), ITEMS.length ? null : loadItems()]);
    PAY = r; PSEL = {}; payReq = uuid(); $('#payCustom').value = '';
    $('#payName').textContent = r.name; $('#payBal').textContent = num(r.balance); setToday(r.today);
    $('#payForm').classList.remove('hide'); $('#payRcpt').classList.add('hide'); $('#payBtnMain').className = 'mbtn';
    renderPay(); $('#payOv').classList.remove('hide');
  } catch (e) {
    if (await ask('결제할 수 없어요', e.message, '다시 찍기')) startScan('pay');
  }
}
function setToday(t) { if (t) $('#payToday').textContent = `오늘 ${num(t.count)}건 · ${num(t.sum)} 달란트` }
function payTotal() { return ITEMS.reduce((x, i) => x + (PSEL[i.id] || 0) * i.price, 0) + (parseInt($('#payCustom').value) || 0) }
function paySummary() {
  const parts = ITEMS.filter(i => PSEL[i.id]).map(i => `${i.name} ×${PSEL[i.id]}`); const c = parseInt($('#payCustom').value) || 0;
  if (c) parts.push(`직접 입력 ${c}`); return parts.join(', ') || '잔치 결제';
}
function renderPay() {
  if (!PAY) return;
  $('#payItems').innerHTML = ITEMS.length ? ITEMS.map(i => { const q = PSEL[i.id] || 0; return `<button class="pit${q ? ' on' : ''}" data-pi="${i.id}"><span class="nm3">${esc(i.name)}${q ? `<span class="qq">${q}</span>` : ''}</span><span style="display:flex;align-items:center;gap:6px">${q ? `<span class="mn" data-pm="${i.id}" role="button" aria-label="${esc(i.name)} 하나 빼기">−</span>` : ''}<span class="pr">${num(i.price)}</span></span></button>` }).join('') : '<p class="muted" style="grid-column:1/-1;margin:0">상품이 없어요. 아래에 금액을 직접 입력해 주세요.</p>';
  const t = payTotal(), after = PAY.balance - t;
  $('#payTotal').textContent = t ? '−' + num(t) : '0';
  $('#payAfter').textContent = t > PAY.balance ? `잔액이 ${num(t - PAY.balance)} 부족해요` : `결제 후 잔액 ${num(after)}`;
  $('#payAfter').style.color = t > PAY.balance ? 'var(--neg)' : '';
  $('#payLbl').textContent = !t ? '상품을 골라 주세요' : t > PAY.balance ? '잔액이 부족해요' : `${PAY.name}님 ${num(t)} 달란트 결제`;
}
$('#payItems').onclick = e => {
  const mn = e.target.closest('[data-pm]'); if (mn) { e.stopPropagation(); const id = mn.dataset.pm; PSEL[id] = Math.max(0, (PSEL[id] || 0) - 1); renderPay(); return }
  const b = e.target.closest('[data-pi]'); if (b) { const id = b.dataset.pi; PSEL[id] = (PSEL[id] || 0) + 1; renderPay() }
};
$('#payCustom').oninput = renderPay;
$('#payBtnMain').onclick = async () => {
  const btn = $('#payBtnMain'); if (btn.classList.contains('busy') || btn.classList.contains('ok')) return;
  const t = payTotal();
  if (!t) return toast('상품을 고르거나 금액을 입력해 주세요');
  if (t > PAY.balance) { btn.classList.add('err'); setTimeout(() => btn.classList.remove('err'), 900); return toast(`잔액이 부족해요 (잔액 ${num(PAY.balance)})`) }
  btn.classList.add('busy');
  try {
    const r = await call('admin_pay', { p_code: PAY.code, p_amount: t, p_summary: paySummary(), p_req: payReq });
    btn.classList.remove('busy'); btn.classList.add('ok'); try { navigator.vibrate && navigator.vibrate(60) } catch (e) {}
    $('#rcName').textContent = r.name; $('#rcItems').textContent = r.summary; $('#rcAmt').textContent = '−' + num(r.amount); $('#rcAfter').textContent = num(r.after); setToday(r.today);
    await wait(700);
    const swap = () => { $('#payForm').classList.add('hide'); $('#payRcpt').classList.remove('hide') };
    if (document.startViewTransition && !reduceMotion) document.startViewTransition(swap); else swap();
    if (tab === 'fest') loadMembers();
  } catch (e) {
    btn.classList.remove('busy'); btn.classList.add('err'); toast(e.message); setTimeout(() => btn.classList.remove('err'), 900);
  }
};
const closePay = () => { $('#payOv').classList.add('hide'); PAY = null };
$('#payCancel').onclick = () => { closePay(); startScan('pay') };
$('#rcNext').onclick = () => { closePay(); startScan('pay') };
$('#rcClose').onclick = () => { closePay(); setTimeout(() => $('#payCodeIn').focus(), 50) };
$('#payScanBtn').onclick = () => startScan('pay');
$('#payCodeForm').onsubmit = e => { e.preventDefault(); const d = $('#payCodeIn').value.replace(/\D/g, ''); $('#payCodeIn').value = ''; if (d.length !== 16) return toast('코드 16자리를 확인해 주세요'); payLookup(d) };


// ===== 어둡게 보기 =====
const TH_KEY = 'anb-theme', thMQ = matchMedia('(prefers-color-scheme: dark)');
const thSaved = () => { try { return localStorage.getItem(TH_KEY) } catch (e) { return null } };
function applyTheme(anim) {
  const s = thSaved(), dark = s ? s === 'dark' : thMQ.matches, h = document.documentElement;
  if ((h.dataset.theme === 'dark') === dark) return thSync(dark, s);
  const set = () => { if (dark) h.dataset.theme = 'dark'; else delete h.dataset.theme; thSync(dark, s) };
  if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) return set();
  // 바꾸는 동안만 모든 색에 같은 전환 효과를 걸고, 끝나면 걷어요
  clearTimeout(thT); h.classList.add('thAnim'); set();
  thT = setTimeout(() => h.classList.remove('thAnim'), 450);
}
let thT = 0;
function thSync(dark, s) {
  const h = document.documentElement;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = dark ? '#0e0b1a' : '#ffffff';
  const b = $('#thBtn'); if (b) { b.setAttribute('aria-checked', dark); $('#thSub').textContent = s ? (dark ? '켜짐' : '꺼짐') : '기기 설정을 따라요' }
}
$('#thBtn').onclick = () => { const dark = $('#thBtn').getAttribute('aria-checked') !== 'true'; $('#thBtn').setAttribute('aria-checked', dark); try { localStorage.setItem(TH_KEY, dark ? 'dark' : 'light') } catch (e) {} applyTheme(true) };
thMQ.addEventListener && thMQ.addEventListener('change', () => applyTheme(true));
applyTheme(false);
// ===== 시작 =====
let rtStarted = false;
function enterApp(msg) {
  if (!rtStarted && isAdmin()) { rtStarted = true; startRealtime() } // 실시간은 관리자만 (회원은 열 때·돌아올 때·30초마다 새로고침)
  $('#auth').classList.add('hide'); $('#app').classList.remove('hide');
  renderMe(); buildMenu(); show(location.hash.slice(1)); if (msg) toast(msg);
  const p = ls.get(PEND); if (p) { ls.set(PEND, null); setTimeout(() => claim(p), 300) }
}

// ===== 합친 앱: 아래 메뉴 · 주보 카드 =====
// 주보(bulletin.js)와 주보 관리(bmanage.js)가 쓰는 공용 기능
window.APP = { call, toast, ask, fail, nav, isAdmin, isOwner };
$('#tabbar').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; const t = b.dataset.t; if (t === 'home') return goHome(); if (t === 'account') acctId = null; if (t === tab && !(t === 'account' && acctId)) return window.scrollTo({ top: 0, behavior: 'smooth' }); nav(t) };
$('#homeWord').onclick = () => nav('bulletin');
{ const d = $('.dMe'); d.setAttribute('role', 'button'); d.tabIndex = 0; d.setAttribute('aria-label', '내 정보 보기'); d.onclick = () => nav('me'); d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nav('me') } } }
(async function init() {
  const qs = new URLSearchParams(location.search), ev = qs.get('ev');
  if (ev) ls.set(PEND, ev);
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  checkVersion();
  if (!token) { showAuth(); if (ev) $('#aErr').textContent = '로그인하면 이벤트 달란트를 바로 받아요'; return }
  try { const h = await call('home'); ME = h.me; enterApp() } catch (e) { if (token) { toast(e.message); } showAuth() }
})();
})();
