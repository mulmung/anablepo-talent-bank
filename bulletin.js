'use strict';
// 주보 화면. 서버(Supabase)에 저장된 주보를 불러와 그려요.
// 관리자가 "주보 관리"에서 올린 주보만 회원에게 보이고, 미리보기 때는 작성 중인 주보를 잠깐 보여 줘요.
(() => {
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const q = s => document.querySelector(s);
const chev = '<svg class="chev" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// 저장된 주보 한 개 → 화면용 모양 (날짜 글자, 월 묶음 등)
function shape(b) {
  const d = new Date(b.date + 'T00:00:00'), m = d.getMonth() + 1, dd = d.getDate();
  const sm = (b.order || []).find(o => o[0] === '설교') || [];
  return { ...b, label: `${m}월 ${dd}일`, month: `${d.getFullYear()}년 ${m}월`, day: `${dd}일`, dateText: `${d.getFullYear()}. ${m}. ${dd}`, title: sm[2] || '(설교 제목 없음)' };
}
const subOf = w => { const s = (w.order || []).find(o => o[0] === '설교'), r = (w.order || []).find(o => o[0] === '성경봉독'); return [r && r[1], s && s[1]].filter(Boolean).join(' · ') };
// 이번 주 = 오늘이 일요일이면 오늘, 아니면 다가오는 일요일 (월~토에는 다음 주일 주보가 "이번 주")
function thisSunday() { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (7 - d.getDay()) % 7); return d }
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sunLabel = () => { const d = thisSunday(); return `${d.getMonth() + 1}월 ${d.getDate()}일` };
const isNow = w => !!w && w.date === ymd(thisSunday());
let WEEKS = [], COMMON = null, cur = 0, built = false, preview = null;
const toast = m => window.APP ? window.APP.toast(m) : null;

async function fetchAll() {
  const r = await window.APP.call('bulletins'); WEEKS = r.list.map(shape); COMMON = r.common;
}
async function home() {
  const h = q('#homeWord'); if (!h || !window.APP) return;
  try { await fetchAll() } catch (e) { return }
  if (!WEEKS.length) { h.classList.add('hide'); return }
  const w = WEEKS[0], now = isNow(w); h.classList.remove('hide'); h.classList.toggle('none', !now);
  if (now) { q('#hwTag').textContent = '이번 주 말씀 · ' + w.label; q('#hwTitle').textContent = w.title; q('#hwSub').textContent = subOf(w); q('#hwGo').textContent = '주보 보기 →' }
  else { q('#hwTag').textContent = '이번 주 주보 · ' + sunLabel(); q('#hwTitle').textContent = '아직 올라오지 않았어요'; q('#hwSub').textContent = `지난 주보: ${w.label} · ${w.title}`; q('#hwGo').textContent = '지난 주보 보기 →' }
}
function common(c) {
  if (!c) return;
  q('#bPeople').innerHTML = c.people.map(p => `<div class="stat"><span>${esc(p.role)}</span><b>${esc(p.name)}</b>${p.tel ? `<a href="tel:${esc(p.tel.replace(/[^0-9]/g, ''))}" style="font-size:13px;font-weight:700;color:var(--priInk)">${esc(p.tel)}</a>` : ''}</div>`).join('');
  q('#bStaff').innerHTML = c.staff.map(s => `<div><span>${esc(s.role)}</span><b>${esc(s.name)}</b></div>`).join('');
  q('#bStaffBox').classList.toggle('hide', !c.staff.length);
  q('#bBank').textContent = `${c.offering.bank} · 예금주 ${c.offering.holder}`; q('#bNum').textContent = c.offering.num;
  q('#bGive .bCopy').dataset.v = c.offering.num.replace(/[^0-9]/g, '');
}
function show(i, top) {
  const list = preview ? [preview.week] : WEEKS;
  const empty = !list.length; q('#bEmpty').classList.toggle('hide', !empty); q('#bBody').classList.toggle('hide', empty);
  q('#bPreview').classList.toggle('hide', !preview);
  common(preview ? preview.common : COMMON);
  if (empty) return;
  cur = i; const w = list[i], latest = i === 0, now = !preview && isNow(w);
  q('#bTag').textContent = preview ? '미리보기' : now ? '이번 주 말씀' : w.label + ' 말씀';
  q('#bNotYet').classList.toggle('hide', !!preview || isNow(WEEKS[0]));
  q('#bNotYet').querySelector('b').textContent = `이번 주(${sunLabel()}) 주보는 아직 없어요`;
  q('#bTitle').textContent = w.title; q('#bSub').textContent = [subOf(w), w.dateText].filter(Boolean).join(' · ');
  q('#bPlace').textContent = w.place || '';
  q('#bWk').textContent = w.label + ' 주보';
  q('#bPrev').disabled = i >= list.length - 1; q('#bNext').disabled = latest;
  q('#bPast').classList.toggle('hide', latest || !!preview);
  q('#bOrder').innerHTML = (w.order || []).map(o => o[2]
    ? `<li class="sermon"><span class="bk">${esc(o[0])}</span><span><span class="bt">${esc(o[2])}</span><span class="bp">${esc(o[1])}</span></span></li>`
    : `<li><span class="bk">${esc(o[0])}</span><span class="bv">${esc(o[1])}</span></li>`).join('');
  const live = latest; // 지난 주보는 배지를 "지남"으로, 계좌 복사는 숨겨요
  q('#bNews').innerHTML = (w.news || []).length ? w.news.map((n, k) => {
    let act = '';
    if (n.k === 'copy' && n.v && live) act = `<button type="button" class="sec bCopy" data-v="${esc(n.v.replace(/[^0-9]/g, ''))}">계좌번호 복사</button>`;
    if (n.k === 'tel' && n.v) act = `<a class="bTel" href="tel:${esc(n.v.replace(/[^0-9]/g, ''))}">전화 ${esc(n.v)}</a>`;
    if (n.k === 'link' && n.v && /^https?:\/\//.test(n.v)) act = `<a class="bTel" href="${esc(n.v)}" target="_blank" rel="noopener">${esc(n.vl || '링크 열기')} ↗</a>`;
    return `<details name="bnews"${k === 0 ? ' open' : ''}><summary><span class="no">${k + 1}</span><span class="tt">${esc(n.t)}</span>${n.b ? `<span class="bd${live ? '' : ' off'}">${live ? esc(n.b) : '지남'}</span>` : ''}<span class="muted" style="display:flex">${chev}</span></summary><div class="body">${(n.l || []).map(x => `<p>${esc(x)}</p>`).join('')}${act}</div></details>`;
  }).join('') : '<p class="muted" style="margin:0">이번 주 광고가 없어요</p>';
  const groups = []; list.forEach((x, k) => { let g = groups.find(y => y.m === x.month); if (!g) groups.push(g = { m: x.month, items: [] }); g.items.push([x, k]) });
  q('#bArcWrap').classList.toggle('hide', !!preview);
  q('#bArc').innerHTML = groups.map(g => `<div class="card bArcBox"><b class="muted">${esc(g.m)}</b>${g.items.map(([x, k]) => `<button type="button" data-wk="${k}"${k === i ? ' aria-current="true"' : ''}><span class="d">${esc(x.day)}</span><span class="t">${esc(x.title)}</span>${k === 0 && isNow(x) ? '<span class="now">이번 주</span>' : ''}</button>`).join('')}</div>`).join('');
  if (top) window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 상단 섹션 탭: 누르면 그 탭을 켜고, 이동이 끝난 뒤 손으로 40px 넘게 스크롤하면 보이는 섹션으로 바뀌어요.
const secs = ['worship', 'news', 'people', 'offering'];
let lockIdx = -1, moving = false, settleY = 0, settleT = 0;
function setOn(i) { document.querySelectorAll('#bNav button').forEach((b, j) => b.setAttribute('aria-pressed', i === j)) }
function settle() { moving = false; settleY = scrollY; calc() }
function calc() {
  if (q('#t-bulletin').classList.contains('hide') || q('#bBody').classList.contains('hide') || moving) return;
  if (lockIdx >= 0) { if (Math.abs(scrollY - settleY) < 40) return setOn(lockIdx); lockIdx = -1 }
  const line = q('#bNav').getBoundingClientRect().bottom + 16; let i = 0;
  secs.forEach((s, j) => { if (q('#b-' + s).getBoundingClientRect().top <= line) i = j });
  if (scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = secs.length - 1;
  setOn(i);
}
function build() {
  if (built) return; built = true;
  q('#bPrev').onclick = () => show(Math.min(cur + 1, WEEKS.length - 1));
  q('#bNext').onclick = () => show(Math.max(cur - 1, 0));
  q('#bPast').onclick = () => show(0, true);
  q('#bPreviewBack').onclick = () => { const back = preview && preview.back; preview = null; if (back) back() };
  // 광고는 한 번에 하나만 열려요.
  q('#bNews').addEventListener('toggle', e => { const d = e.target; if (!d.open) return; q('#bNews').querySelectorAll('details[open]').forEach(x => { if (x !== d) x.open = false }) }, true);
  q('#bArc').onclick = e => { const b = e.target.closest('[data-wk]'); if (b) show(+b.dataset.wk, true) };
  q('#t-bulletin').addEventListener('click', async e => {
    const b = e.target.closest('.bCopy'); if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.v); toast('계좌번호를 복사했어요') } catch (er) { toast('복사가 막혀 있어요. 길게 눌러 복사해 주세요') }
  });
  document.querySelectorAll('#bNav button').forEach((b, i) => b.onclick = () => {
    lockIdx = i; moving = true; setOn(i); clearTimeout(settleT);
    const nav = q('#bNav').getBoundingClientRect();
    const y = q('#b-' + secs[i]).getBoundingClientRect().top + scrollY - (nav.bottom - nav.top) - 61 - 12;
    window.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    settleT = setTimeout(settle, 900);
  });
  addEventListener('scrollend', () => { if (moving) { clearTimeout(settleT); settle() } });
  setInterval(() => { if (!document.hidden) calc() }, 300);
  let tk = false; addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(() => { tk = false; calc() }) } }, { passive: true });
}
async function render() {
  build(); lockIdx = -1; moving = false; setOn(0);
  if (!preview) { try { await fetchAll() } catch (e) { window.APP.fail(e); return } }
  show(0); requestAnimationFrame(calc);
}
window.BULLETIN = {
  render, home,
  // 주보 관리의 미리보기: 작성 중인 주보 하나만 실제 주보 화면으로 보여 줘요.
  preview(b, c, back) { preview = { week: shape(b), common: c, back } },
  inPreview: () => !!preview,
  endPreview() { preview = null }
};
})();
