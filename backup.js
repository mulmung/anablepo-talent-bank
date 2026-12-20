'use strict';
// 백업 · 되살리기 (최고 관리자만)
// 백업: 서버 데이터를 엑셀 파일로 받아요. 보기용 시트 + 숨김 시트 "백업정보"(되살리기용 원본, 검사값 포함).
// 되살리기: ① 파일 고르기 → ② 범위 → ③ 지금과 비교 → ④ "되살리기" 입력 → ⑤ 결과 (30일 안에 되살리기 취소 가능)
// 엑셀에서 보기용 시트를 고쳐도 되살리기에는 반영되지 않아요. 원본 부분이 바뀌거나 망가진 파일은 막아요.
(() => {
const A = window.APP, q = s => document.querySelector(s);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const DAY = 864e5, REMIND = 30;
const TYPE = { give: '지급', take: '차감', use: '잔치 사용', event: '이벤트' };
const PARTS = [
  ['members', '회원 · 달란트', '회원, 잔액, 달란트 기록 (잔액이 맞아야 해서 함께 되살려요)'],
  ['events', '이벤트', '이벤트, 참여 기록, 별점'],
  ['notices', '공지', '우편함 공지와 읽음 기록, 가입 환영 메시지'],
  ['bulletins', '주보', '모든 주보와 섬기는 이들 · 헌금 계좌'],
  ['items', '잔치 상품', '상품과 가격']
];
const fmt = t => { if (!t) return ''; const d = new Date(t); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
const num = n => Number(n || 0).toLocaleString('ko-KR');
let lib = null, picked = null;

function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (lib) return lib;
  lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = XLSX_URL; s.onload = () => ok(window.XLSX); s.onerror = () => { lib = null; no(new Error('엑셀 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요')) }; document.head.append(s) });
  return lib;
}
async function sha(text) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }

// 파일 저장: 미리보기(Claude)에서는 downloads 기능, 실제 앱에서는 일반 다운로드
async function saveFile(name, bytes) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  try {
    if (window.claude && window.claude.use) { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: new Blob([bytes], { type }) }); return } }
  } catch (e) { if (e && e.name !== 'TypeError') throw e }
  const url = URL.createObjectURL(new Blob([bytes], { type })), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ===== 엑셀 만들기 (실제 데이터베이스 칸 이름 기준) =====
const actM = D => D.members.filter(m => !m.removed && m.status === 'approved');
const okLogs = D => D.logs.filter(l => !l.undone);
async function buildXlsx(snap) {
  const X = await loadXLSX(), D = snap.data, wb = X.utils.book_new();
  const mName = id => (D.members.find(m => m.id === id) || {}).name || '(삭제됨)';
  const eName = id => (D.events.find(e => e.id === id) || {}).title || '(삭제된 이벤트)';
  const add = (name, rows, widths) => { const ws = X.utils.aoa_to_sheet(rows); if (widths) ws['!cols'] = widths.map(w => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name) };
  const liveM = D.members.filter(m => !m.removed);
  const events = D.events.filter(e => !e.removed), claims = D.claims.filter(c => !c.revoked);
  const notices = D.notices.filter(n => !n.removed);
  add('요약', [['아나블레포 백업'], [], ['백업 날짜', fmt(snap.meta.at)], ['받은 사람', snap.meta.by], ['회원 수', actM(D).length], ['전체 달란트', actM(D).reduce((s, m) => s + (m.balance || 0), 0)], ['달란트 기록', okLogs(D).length], ['이벤트', events.length], ['공지', notices.length], ['주보', D.bulletins.length], [], ['이 파일의 "백업정보" 시트는 숨겨져 있어요. 되살리기에 쓰니 지우거나 고치지 마세요.']], [16, 40]);
  add('회원', [['이름', '구분', '최고 관리자', '상태', '가입일', '달란트']].concat(liveM.map(m => [m.name, m.role === 'admin' ? '관리자' : '회원', m.is_owner ? 'O' : '', m.status === 'pending' ? '승인 대기' : '활동', fmt(m.created_at).slice(0, 12), m.balance || 0])), [12, 8, 10, 10, 14, 10]);
  add('달란트 기록', [['날짜', '이름', '종류', '사유', '금액', '잔액', '처리한 관리자']].concat(okLogs(D).slice().sort((x, y) => new Date(y.created_at) - new Date(x.created_at)).map(l => [fmt(l.created_at), l.name || mName(l.member_id), TYPE[l.type] || l.type, l.reason || '', l.delta, l.after, l.admin_name || ''])), [18, 12, 10, 24, 8, 8, 12]);
  add('이벤트', [['이름', '달란트', '시작', '끝', '켜짐', '참여 인원']].concat(events.map(e => [e.title, e.reward, fmt(e.starts_at), fmt(e.ends_at), e.active ? 'O' : '', claims.filter(c => c.event_id === e.id).length])), [24, 8, 18, 18, 6, 10]);
  add('이벤트 참여', [['이벤트', '이름', '참여 시각', '별점', '후기']].concat(claims.map(c => { const r = D.event_ratings.find(x => x.event_id === c.event_id && x.member_id === c.member_id && !x.off) || {}; return [eName(c.event_id), mName(c.member_id), fmt(c.created_at), r.score ?? '', r.comment || ''] })), [24, 12, 18, 6, 30]);
  add('잔치 상품', [['상품', '가격']].concat(D.items.filter(i => !i.removed).map(i => [i.name, i.price])), [20, 8]);
  add('공지', [['날짜', '제목', '내용', '보낸 사람', '받는 사람']].concat(notices.map(n => [fmt(n.created_at), n.title, n.body, n.sender_name || '', n.target === 'all' ? '전체' : D.notice_targets.filter(t => t.notice_id === n.id && !t.off).map(t => mName(t.member_id)).join(', ')])), [18, 24, 50, 12, 20]);
  add('주보', [['날짜', '설교 제목', '설교자', '성경봉독', '상태', '광고']].concat(D.bulletins.map(b => { const o = Array.isArray(b.order) ? b.order : [], s = o.find(x => x[0] === '설교') || [], r = o.find(x => x[0] === '성경봉독') || []; return [b.date, s[2] || '', s[1] || '', r[1] || '', b.status === 'published' ? '올라감' : '작성 중', (b.news || []).map(n => n.t).join(' / ')] })), [12, 24, 12, 14, 8, 50]);
  const raw = JSON.stringify(snap), parts = [];
  for (let i = 0; i < raw.length; i += 30000) parts.push([raw.slice(i, i + 30000)]);
  add('백업정보', [['anablepo-backup'], [1], [snap.meta.at], [await sha(raw)]].concat(parts));
  wb.Workbook = wb.Workbook || {}; wb.Workbook.Sheets = wb.SheetNames.map(n => ({ Hidden: n === '백업정보' ? 1 : 0 }));
  return X.write(wb, { bookType: 'xlsx', type: 'array' });
}
async function readXlsx(file) {
  const X = await loadXLSX(), wb = X.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets['백업정보'];
  if (!ws) throw new Error('아나블레포 백업 파일이 아니에요. "엑셀로 백업 받기"로 받은 파일을 골라 주세요');
  const rows = X.utils.sheet_to_json(ws, { header: 1, raw: true });
  if ((rows[0] || [])[0] !== 'anablepo-backup') throw new Error('아나블레포 백업 파일이 아니에요');
  const raw = rows.slice(4).map(r => r[0] || '').join('');
  if (await sha(raw) !== String((rows[3] || [])[0])) throw new Error('백업 파일의 원본 부분이 바뀌었거나 망가졌어요. 되살릴 수 없어요');
  return JSON.parse(raw);
}

// ===== 화면 =====
async function render() {
  try {
    const i = await A.call('owner_backup_info');
    q('#bkLast').textContent = i.last ? `마지막 백업: ${fmt(i.last.at)} · ${i.last.by}` : '아직 백업한 적이 없어요';
    q('#bkUndo').classList.toggle('hide', !i.undo);
    if (i.undo) q('#bkUndoTxt').textContent = `${fmt(i.undo.at)}에 ${i.undo.by}님이 되살렸어요. ${fmt(i.undo.until).slice(0, 12)}까지 되살리기 전으로 돌아갈 수 있어요.`;
    q('#bkHist').innerHTML = i.restores.length ? i.restores.map(r => `<div class="row" style="cursor:default"><div class="nm" style="cursor:default"><b>${r.undo ? '되살리기 취소' : '되살리기'}</b><div class="muted">${esc(fmt(r.at))} · ${esc(r.by)}${r.from ? ` · ${esc(fmt(r.from))} 백업` : ''}</div></div></div>`).join('') : '<p class="muted" style="margin:0">아직 되살린 적이 없어요.</p>';
  } catch (e) { A.fail(e) }
}
async function home() {
  const bar = q('#bkBar'); if (!bar) return;
  if (!A.isOwner()) { bar.classList.add('hide'); return }
  try { const i = await A.call('owner_backup_info'); const old = !i.last || (Date.now() - new Date(i.last.at)) > REMIND * DAY; bar.classList.toggle('hide', !old); q('#bkBarTxt').textContent = i.last ? `백업한 지 ${REMIND}일이 지났어요` : '아직 백업한 적이 없어요' } catch (e) {}
}
async function doBackup() {
  const b = q('#bkGo'); b.disabled = true; const o = b.textContent; b.textContent = '백업 만드는 중…';
  try {
    const snap = await A.call('owner_backup');
    const bytes = await buildXlsx(snap);
    await saveFile(`아나블레포_백업_${today()}.xlsx`, bytes);
    A.toast('백업 파일을 받았어요'); render(); home();
  } catch (e) { if (e && e.code !== 'declined') A.fail(e) } finally { b.disabled = false; b.textContent = o }
}

// ===== 되살리기 창 =====
const ov = () => q('#rsOv'), body = () => q('#rsBody');
function step(html) { body().innerHTML = html; ov().classList.remove('hide'); body().scrollTop = 0 }
function close() { ov().classList.add('hide'); picked = null; q('#bkFile').value = '' }
async function onFile(f) {
  if (!f) return;
  step('<p class="muted">파일을 확인하는 중…</p>');
  try { picked = await readXlsx(f) } catch (e) { step(`<h3 style="margin:0">① 파일 확인</h3><p style="color:#c2324a;margin:0">${esc(e.message)}</p><button type="button" class="ghost" data-rs="close">닫기</button>`); return }
  const m = picked.meta;
  step(`<h3 style="margin:0">② 무엇을 되살릴까요?</h3>
    <p class="muted" style="margin:0">${esc(fmt(m.at))} · ${esc(m.by)}님이 받은 백업이에요.</p>
    <label class="pubOpt"><input type="checkbox" id="rsAll" checked><span><b>전체</b><small>아래 항목을 모두 되살려요</small></span></label>
    ${PARTS.map(([k, t, d]) => `<label class="pubOpt"><input type="checkbox" class="rsPart" value="${k}" checked><span><b>${t}</b><small>${d}</small></span></label>`).join('')}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" class="ghost" data-rs="close">취소</button><button type="button" class="pri" data-rs="compare">다음</button></div>`);
}
async function compare() {
  const parts = [...document.querySelectorAll('.rsPart:checked')].map(x => x.value);
  if (!parts.length) return A.toast('되살릴 항목을 하나 이상 골라 주세요');
  step('<p class="muted">지금 데이터와 비교하는 중…</p>');
  let now; try { now = await A.call('owner_backup', { p_peek: true }) } catch (e) { return A.fail(e) }
  const B = picked.data, N = now.data, at = new Date(picked.meta.at);
  const live = (D, k) => D[k].filter(x => !x.removed);
  const rows = [];
  if (parts.includes('members')) {
    rows.push(['회원 수', actM(N).length, actM(B).length], ['전체 달란트', num(actM(N).reduce((s, m) => s + m.balance, 0)), num(actM(B).reduce((s, m) => s + m.balance, 0))], ['달란트 기록', okLogs(N).length, okLogs(B).length]);
  }
  if (parts.includes('events')) rows.push(['이벤트', live(N, 'events').length, live(B, 'events').length]);
  if (parts.includes('notices')) rows.push(['공지', live(N, 'notices').length, live(B, 'notices').length]);
  if (parts.includes('bulletins')) rows.push(['주보', N.bulletins.length, B.bulletins.length]);
  if (parts.includes('items')) rows.push(['잔치 상품', live(N, 'items').length, live(B, 'items').length]);
  const lost = parts.includes('members') ? okLogs(N).filter(l => new Date(l.created_at) > at).length : 0;
  const newM = parts.includes('members') ? N.members.filter(m => !m.removed && !B.members.some(b => b.id === m.id)).length : 0;
  picked.parts = parts;
  step(`<h3 style="margin:0">③ 지금과 비교</h3>
    <table class="rsT"><thead><tr><th></th><th>지금</th><th>백업</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td><b>${r[2]}</b></td></tr>`).join('')}</tbody></table>
    ${lost || newM ? `<p class="rsWarn">백업 이후에 생긴 ${lost ? `달란트 기록 <b>${lost}개</b>` : ''}${lost && newM ? '와 ' : ''}${newM ? `새 회원 <b>${newM}명</b>` : ''}이 사라져요.</p>` : ''}
    <p class="muted" style="margin:0">되살리기 직전 상태는 자동으로 저장돼요. 30일 안에는 "되살리기 취소"로 돌아갈 수 있어요.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" class="ghost" data-rs="close">취소</button><button type="button" class="pri" data-rs="confirm">다음</button></div>`);
}
function confirmStep() {
  step(`<h3 style="margin:0">④ 마지막 확인</h3>
    <p style="margin:0">정말 되살리려면 아래 칸에 <b>되살리기</b>라고 입력해 주세요.</p>
    <input type="text" id="rsType" autocomplete="off" placeholder="되살리기" aria-label="확인 문구 입력">
    <p class="muted" style="margin:0">주일 예배 시간처럼 많이 쓰는 시간은 피하는 게 좋아요.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><button type="button" class="ghost" data-rs="close">취소</button><button type="button" class="pri" data-rs="run" style="background:#c2324a">되살리기</button></div>`);
  setTimeout(() => q('#rsType') && q('#rsType').focus(), 50);
}
async function run() {
  if ((q('#rsType').value || '').trim() !== '되살리기') return A.toast('"되살리기"라고 정확히 입력해 주세요');
  step('<p class="muted">지금 상태를 저장하고 되살리는 중…</p>');
  try {
    try { const cur = await A.call('owner_backup', { p_peek: true }); await saveFile(`아나블레포_되살리기전_${today()}.xlsx`, await buildXlsx(cur)) } catch (e) { /* 파일 저장을 거절해도 서버에는 되살리기 전 상태가 저장돼요 */ }
    const r = await A.call('owner_restore', { p_data: picked, p_parts: picked.parts });
    step(`<h3 style="margin:0">⑤ 되살렸어요</h3>
      <p style="margin:0">${esc(fmt(picked.meta.at))} 백업으로 ${picked.parts.map(k => PARTS.find(p => p[0] === k)[1]).join(', ')}을(를) 되살렸어요.</p>
      ${r.noPin && r.noPin.length ? `<p class="rsWarn">다시 생긴 회원 ${r.noPin.length}명은 번호가 없어서 로그인할 수 없어요. 명단에서 새 번호를 정해 주세요: <b>${r.noPin.map(esc).join(', ')}</b></p>` : ''}
      <p class="muted" style="margin:0">잘못 되살렸다면 백업 화면의 "되살리기 취소"로 30일 안에 돌아갈 수 있어요.</p>
      <button type="button" class="pri" data-rs="done">확인</button>`);
  } catch (e) { step(`<h3 style="margin:0">되살리지 못했어요</h3><p style="margin:0;color:#c2324a">${esc(e.message)}</p><p class="muted" style="margin:0">아무것도 바뀌지 않았어요.</p><button type="button" class="ghost" data-rs="close">닫기</button>`) }
}
async function undo() {
  if (!await A.ask('되살리기 취소', '되살리기 직전 상태로 돌아가요. 되살린 뒤에 생긴 기록은 사라져요.', '돌아가기')) return;
  try { await A.call('owner_undo_restore'); A.toast('되살리기 전으로 돌아갔어요'); render() } catch (e) { A.fail(e) }
}

let wired = false;
function wire() {
  q('#bkGo').onclick = doBackup;
  q('#bkRestore').onclick = () => q('#bkFile').click();
  q('#bkFile').onchange = e => onFile(e.target.files[0]);
  q('#bkUndoBtn').onclick = undo;
  q('#bkBar').onclick = () => A.nav('backup');
  body().addEventListener('click', e => {
    const b = e.target.closest('[data-rs]'); if (b) { const k = b.dataset.rs; if (k === 'close') close(); if (k === 'compare') compare(); if (k === 'confirm') confirmStep(); if (k === 'run') run(); if (k === 'done') { close(); setTimeout(() => location.reload(), 400) } }
  });
  body().addEventListener('change', e => {
    if (e.target.id === 'rsAll') document.querySelectorAll('.rsPart').forEach(x => x.checked = e.target.checked);
    if (e.target.classList.contains('rsPart')) q('#rsAll').checked = [...document.querySelectorAll('.rsPart')].every(x => x.checked);
  });
  q('#rsClose').onclick = close;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };
window.BACKUP = { render() { if (!wired) { wire(); wired = true } return render() }, home: () => { if (!wired) { wire(); wired = true } return home() } };
// 첫 화면이 백업이면 (새로고침 등) 스크립트가 늦게 뜬 만큼 다시 그려요
if (location.hash === '#backup' && A.isOwner && A.isOwner()) window.BACKUP.render();
})();
