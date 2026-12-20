'use strict';
// 주보 관리 (관리자만): 목록 → 작성(기본 · 예배 순서 · 광고 · 공통 정보) → 미리보기 · 올리기
// 작성 중에는 자동 저장돼요. 올라간 주보도 고칠 수 있고, 고친 내용은 바로 반영돼요("수정됨" 표시는 하지 않아요).
(() => {
const A = window.APP, q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ST = { draft: '작성 중', scheduled: '예약됨', published: '올라감' };
let LIST = [], COMMON = null, B = null, panel = 'basic', saveT = 0, commonT = 0, saving = Promise.resolve();

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const label = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}월 ${d.getDate()}일` };
const sermon = b => ((b.order || []).find(o => o[0] === '설교') || [])[2] || '(설교 제목 없음)';
const clone = x => JSON.parse(JSON.stringify(x));
function nextSunday(from) { const d = new Date(from); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return d }

// ===== 목록 =====
async function loadList() { const r = await A.call('admin_bulletins'); LIST = r.list; COMMON = r.common }
function drawList() {
  q('#bmCards').innerHTML = LIST.length ? LIST.map(b => `<div class="bmCard">
    <button type="button" class="main" data-edit="${esc(b.id)}"><small>${esc(label(b.date))}</small><b>${esc(sermon(b))}</b></button>
    <span class="bmSt ${b.state}">${ST[b.state]}</span>
    <span class="acts"><button type="button" class="ghost" data-copy="${esc(b.id)}" aria-label="${esc(label(b.date))} 주보 복사하기">복사</button><button type="button" class="ghost" data-del="${esc(b.id)}" aria-label="${esc(label(b.date))} 주보 삭제" style="color:#c2324a">삭제</button></span>
  </div>`).join('') : '<p class="muted">아직 만든 주보가 없어요.</p>';
}
async function createFrom(src) {
  const latest = LIST[0];
  let d = nextSunday(new Date());
  if (latest) { const after = new Date(latest.date + 'T00:00:00'); after.setDate(after.getDate() + 7); if (after > d) d = after }
  while (LIST.some(b => b.date === ymd(d))) d.setDate(d.getDate() + 7);
  const base = src || latest || { place: '', order: [['찬양', ''], ['대표기도', ''], ['성경봉독', ''], ['설교', '', ''], ['헌금', ''], ['축도', '']], news: [] };
  const data = { date: ymd(d), place: base.place, order: clone(base.order), news: clone(base.news) };
  try { const r = await A.call('admin_save_bulletin', { p_id: null, p_data: data }); await loadList(); A.toast(`${label(data.date)} 주보를 만들었어요`); openEdit(r.id) } catch (e) { A.fail(e) }
}

// ===== 작성 =====
function openEdit(id) {
  const b = LIST.find(x => x.id === id); if (!b) return;
  B = clone(b); q('#bmList').classList.add('hide'); q('#bmEdit').classList.remove('hide');
  q('#beSaved').textContent = ''; setPanel(panel); drawAll(); window.scrollTo(0, 0);
}
function closeEdit() { B = null; q('#bmEdit').classList.add('hide'); q('#bmList').classList.remove('hide'); drawList(); window.scrollTo(0, 0) }
function setPanel(p) {
  panel = p; qa('#beTabs [data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === p));
  qa('#bmEdit [data-panel]').forEach(el => el.classList.toggle('hide', el.dataset.panel !== p));
}
const rowHead = (title, i, n, kind) => `<div class="head"><b>${esc(title)}</b><button type="button" data-mv="${kind}:${i}:-1" aria-label="위로"${i === 0 ? ' style="visibility:hidden"' : ''}>↑</button><button type="button" data-mv="${kind}:${i}:1" aria-label="아래로"${i === n - 1 ? ' style="visibility:hidden"' : ''}>↓</button><button type="button" class="del" data-rm="${kind}:${i}" aria-label="삭제">×</button></div>`;
function drawOrder() {
  const n = B.order.length;
  q('#beOrder').innerHTML = B.order.map((o, i) => `<div class="beRow${o[0] === '설교' ? ' sermon' : ''}">${rowHead(`${i + 1}번째`, i, n, 'order')}
    <div class="two"><label>항목<input type="text" data-k="order" data-i="${i}" data-f="0" value="${esc(o[0])}" placeholder="예: 찬양"></label><label>${o[0] === '설교' ? '설교자' : '맡은 사람 · 내용'}<input type="text" data-k="order" data-i="${i}" data-f="1" value="${esc(o[1])}"></label></div>
    ${o[0] === '설교' ? `<label>설교 제목<input type="text" data-k="order" data-i="${i}" data-f="2" value="${esc(o[2] || '')}" placeholder="예: 네 짐을 여호와께 맡기라"></label>` : ''}
  </div>`).join('') || '<p class="beHint">아직 항목이 없어요.</p>';
}
function drawNews() {
  const n = B.news.length;
  q('#beNews').innerHTML = B.news.map((x, i) => `<div class="beRow">${rowHead(`광고 ${i + 1}`, i, n, 'news')}
    <label>제목<input type="text" data-k="news" data-i="${i}" data-f="t" value="${esc(x.t)}" placeholder="예: 전야제 및 신환회"></label>
    <label>날짜 배지 (선택)<input type="text" data-k="news" data-i="${i}" data-f="b" value="${esc(x.b || '')}" placeholder="예: 12/24, ~1/3"></label>
    <label>내용 (한 줄에 하나씩)<textarea data-k="news" data-i="${i}" data-f="l" placeholder="예: 일시: 12/24(목) 19:00">${esc((x.l || []).join('\n'))}</textarea></label>
    <div class="three">
      <label>버튼 (선택)<select data-k="news" data-i="${i}" data-f="k" aria-label="광고 ${i + 1} 버튼"><option value="">없음</option><option value="copy"${x.k === 'copy' ? ' selected' : ''}>계좌 복사</option><option value="tel"${x.k === 'tel' ? ' selected' : ''}>전화 걸기</option><option value="link"${x.k === 'link' ? ' selected' : ''}>링크 열기</option></select></label>
      <label>${x.k === 'copy' ? '계좌번호' : x.k === 'tel' ? '전화번호' : x.k === 'link' ? '링크 주소' : '버튼 값'}<input type="text" data-k="news" data-i="${i}" data-f="v" value="${esc(x.v || '')}" ${x.k ? '' : 'disabled placeholder="버튼을 먼저 골라요"'}${x.k === 'link' ? ' placeholder="https://"' : ''}></label>
    </div>
  </div>`).join('') || '<p class="beHint">아직 광고가 없어요. 아래에서 추가하거나 지난주 광고를 불러와요.</p>';
}
function drawCommon() {
  const c = COMMON;
  q('#bePeople').innerHTML = c.people.map((p, i) => `<div class="beRow">${rowHead(p.role || '섬기는 분', i, c.people.length, 'people')}
    <div class="three"><label>역할<input type="text" data-k="people" data-i="${i}" data-f="role" value="${esc(p.role)}" placeholder="예: 담임목사"></label><label>이름<input type="text" data-k="people" data-i="${i}" data-f="name" value="${esc(p.name)}"></label></div>
    <label>전화번호 (선택)<input type="tel" data-k="people" data-i="${i}" data-f="tel" value="${esc(p.tel || '')}" placeholder="넣으면 주보에서 바로 걸 수 있어요"></label></div>`).join('');
  q('#beStaff').innerHTML = c.staff.map((s, i) => `<div class="beRow">${rowHead(s.role || '임원', i, c.staff.length, 'staff')}
    <div class="three"><label>역할<input type="text" data-k="staff" data-i="${i}" data-f="role" value="${esc(s.role)}"></label><label>이름<input type="text" data-k="staff" data-i="${i}" data-f="name" value="${esc(s.name)}"></label></div></div>`).join('');
  qa('#bmEdit [data-o]').forEach(el => el.value = c.offering[el.dataset.o] || '');
}
function drawBar() {
  const st = stateOf();
  q('#beState').className = 'bmSt ' + st; q('#beState').textContent = ST[st];
  q('#beBar').innerHTML = st === 'published'
    ? `<span class="note">올라간 주보예요. 고친 내용은 바로 반영돼요.</span><button type="button" class="ghost" id="bePrev">미리보기</button>`
    : `<button type="button" class="ghost" id="bePrev">미리보기</button><button type="button" class="pri" id="bePub">${st === 'scheduled' ? '예약 바꾸기' : '올리기'}</button>`;
}
function stateOf() { if (!B || B.status !== 'published') return 'draft'; return B.publish_at && new Date(B.publish_at) > new Date() ? 'scheduled' : 'published' }
function drawAll() { q('#beDate').value = B.date; q('#bePlace').value = B.place || ''; drawOrder(); drawNews(); drawCommon(); drawBar() }

// ===== 저장 (자동) =====
function queueSave() { q('#beSaved').textContent = '저장 중…'; clearTimeout(saveT); saveT = setTimeout(save, 700) }
function save() {
  if (!B) return saving; const id = B.id, data = { date: B.date, place: B.place, order: B.order, news: B.news };
  saving = saving.then(async () => {
    try { await A.call('admin_save_bulletin', { p_id: id, p_data: data }); const i = LIST.findIndex(x => x.id === id); if (i >= 0) Object.assign(LIST[i], data); q('#beSaved').textContent = '저장됨 · 방금' }
    catch (e) { q('#beSaved').textContent = '저장 안 됨'; A.fail(e) }
  });
  return saving;
}
function queueCommon() { q('#beSaved').textContent = '저장 중…'; clearTimeout(commonT); commonT = setTimeout(async () => { try { await A.call('admin_set_common', { p_common: COMMON }); q('#beSaved').textContent = '저장됨 · 방금' } catch (e) { A.fail(e) } }, 700) }

// ===== 올리기 =====
function openPub() {
  const d = new Date(B.date + 'T09:00:00');
  q('#pubAt').value = B.publish_at && new Date(B.publish_at) > new Date() ? (() => { const x = new Date(B.publish_at); return `${ymd(x)}T${pad(x.getHours())}:${pad(x.getMinutes())}` })() : `${B.date}T09:00`;
  q(d > new Date() ? '#pubOv input[value=at]' : '#pubOv input[value=now]').checked = true;
  q('#pubT').textContent = `${label(B.date)} 주보 올리기`;
  q('#pubOv').classList.remove('hide'); q('#pubGo').focus();
}
async function doPub() {
  const at = q('#pubOv input[name=pubWhen]:checked').value === 'at' ? q('#pubAt').value : '';
  if (at && new Date(at) <= new Date()) return A.toast('예약 시각은 지금보다 뒤로 골라 주세요');
  try {
    clearTimeout(saveT); await save();
    await A.call('admin_publish_bulletin', { p_id: B.id, p_at: at ? new Date(at).toISOString() : null, p_notify: q('#pubNotify').checked });
    B.status = 'published'; B.publish_at = at ? new Date(at).toISOString() : null;
    const i = LIST.findIndex(x => x.id === B.id); if (i >= 0) { LIST[i].status = B.status; LIST[i].publish_at = B.publish_at; LIST[i].state = stateOf() }
    q('#pubOv').classList.add('hide'); drawBar();
    A.toast(at ? `${label(B.date)} 주보를 예약했어요` : `${label(B.date)} 주보를 올렸어요`);
  } catch (e) { A.fail(e) }
}

// ===== 이벤트 =====
function wire() {
  q('#bmNew').onclick = () => createFrom(null);
  q('#bmCards').onclick = async e => {
    const ed = e.target.closest('[data-edit]'), cp = e.target.closest('[data-copy]'), del = e.target.closest('[data-del]');
    if (ed) openEdit(ed.dataset.edit);
    if (cp) createFrom(LIST.find(x => x.id === cp.dataset.copy));
    if (del) { const b = LIST.find(x => x.id === del.dataset.del); if (b && await A.ask('주보 삭제', `${label(b.date)} 주보를 지울까요? 지우면 되돌릴 수 없어요.`, '삭제')) { try { await A.call('admin_remove_bulletin', { p_id: b.id }); await loadList(); drawList(); A.toast('주보를 지웠어요') } catch (er) { A.fail(er) } } }
  };
  q('#beBack').onclick = async () => { clearTimeout(saveT); await save(); await loadList(); closeEdit() };
  q('#beTabs').onclick = e => { const b = e.target.closest('[data-p]'); if (b) setPanel(b.dataset.p) };
  q('#beDate').onchange = () => { B.date = q('#beDate').value; queueSave() };
  q('#bePlace').oninput = () => { B.place = q('#bePlace').value; queueSave() };
  const ed = q('#bmEdit');
  ed.addEventListener('input', e => {
    const t = e.target, k = t.dataset.k; if (!k) return;
    const i = +t.dataset.i, f = t.dataset.f;
    if (k === 'order') { B.order[i][+f] = t.value; queueSave() }
    if (k === 'news') { B.news[i][f] = f === 'l' ? t.value.split('\n').map(s => s.trim()).filter(Boolean) : t.value; queueSave() }
    if (k === 'people' || k === 'staff') { COMMON[k][i][f] = t.value; queueCommon() }
  });
  ed.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.k === 'order' && t.dataset.f === '0') drawOrder(); // "설교"로 바꾸면 제목 칸이 생겨요
    if (t.dataset.k === 'news' && t.dataset.f === 'k') { B.news[+t.dataset.i].k = t.value; queueSave(); drawNews() }
    if (t.dataset.o) { COMMON.offering[t.dataset.o] = t.value; queueCommon() }
  });
  ed.addEventListener('click', e => {
    const mv = e.target.closest('[data-mv]'), rm = e.target.closest('[data-rm]');
    const arr = k => k === 'order' ? B.order : k === 'news' ? B.news : COMMON[k];
    const after = k => { if (k === 'order') { drawOrder(); queueSave() } else if (k === 'news') { drawNews(); queueSave() } else { drawCommon(); queueCommon() } };
    if (mv) { const [k, i, d] = mv.dataset.mv.split(':'), a = arr(k), j = +i + +d; if (j < 0 || j >= a.length) return; [a[+i], a[j]] = [a[j], a[+i]]; after(k) }
    if (rm) { const [k, i] = rm.dataset.rm.split(':'); arr(k).splice(+i, 1); after(k) }
    if (e.target.closest('#bePrev')) {
      clearTimeout(saveT); save();
      window.BULLETIN.preview(clone(B), clone(COMMON), () => A.nav('bmanage')); A.nav('bulletin');
    }
    if (e.target.closest('#bePub')) openPub();
  });
  q('#beOrderAdd').onclick = () => { B.order.push(['', '']); drawOrder(); queueSave(); const ins = qa('#beOrder input'); ins[ins.length - 2]?.focus() };
  q('#beNewsAdd').onclick = () => { B.news.push({ t: '', l: [] }); drawNews(); queueSave(); const t = qa('#beNews [data-f=t]').pop(); t && t.focus() };
  q('#beNewsLoad').onclick = async () => {
    const prev = LIST.filter(x => x.id !== B.id && x.date < B.date).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!prev) return A.toast('불러올 지난주 주보가 없어요');
    if (B.news.length && !await A.ask('지난주 광고 불러오기', `지금 광고 ${B.news.length}개를 ${label(prev.date)} 주보의 광고 ${prev.news.length}개로 바꿀까요?`, '바꾸기')) return;
    B.news = clone(prev.news); drawNews(); queueSave(); A.toast(`${label(prev.date)} 광고를 불러왔어요`);
  };
  q('#bePeopleAdd').onclick = () => { COMMON.people.push({ role: '', name: '', tel: '' }); drawCommon(); queueCommon() };
  q('#beStaffAdd').onclick = () => { COMMON.staff.push({ role: '', name: '' }); drawCommon(); queueCommon() };
  q('#pubCancel').onclick = () => q('#pubOv').classList.add('hide');
  q('#pubGo').onclick = doPub;
  q('#pubAt').addEventListener('focus', () => { q('#pubOv input[value=at]').checked = true });
  // 미리보기에서 다른 화면으로 가면 미리보기를 끝내요.
  addEventListener('hashchange', () => { if (location.hash !== '#bulletin' && window.BULLETIN.inPreview() && location.hash !== '#bmanage') window.BULLETIN.endPreview() });
}
let wired = false;
window.BMANAGE = {
  async render() {
    if (!wired) { wire(); wired = true }
    if (window.BULLETIN.inPreview()) window.BULLETIN.endPreview();
    try { await loadList() } catch (e) { return A.fail(e) }
    if (B) { const fresh = LIST.find(x => x.id === B.id); if (fresh) { B = Object.assign(clone(fresh), { order: B.order, news: B.news, date: B.date, place: B.place }); q('#bmList').classList.add('hide'); q('#bmEdit').classList.remove('hide'); drawAll(); setPanel(panel); return } B = null }
    closeEdit();
  }
};
})();
