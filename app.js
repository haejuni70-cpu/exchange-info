/* 교환학생 협정교 탐색 — 데이터: schools.json (tools/build_data.py 로 생성), 지도: world.json */
{
'use strict';

// ---------- small helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = n => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('ko-KR');
const store = {
  get(k, d) { try { const v = localStorage.getItem('exg2-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('exg2-' + k, JSON.stringify(v)); } catch (e) { } }
};
const CONT_VAR = { '북아메리카': '--c-na', '유럽': '--c-eu', '아시아': '--c-as', '오세아니아': '--c-oc', '중남미': '--c-sa', '아프리카': '--c-af' };
const cssv = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const ccol = cont => `var(${CONT_VAR[cont] || '--faint'})`;
const ZONES = ['영어권', '중어권', '일어권', '노어권'];
const LANGS = ['필수', '권장', '불필요', '미기재'];
const REGION_ORDER = {
  '미국': ['동부', '남부', '중서부', '서부', '하와이'], '캐나다': ['서부', '중부', '동부'],
  '중국': ['화북', '동북', '화동', '화중', '화남', '서부'], '대만': ['북부', '중부', '남부'],
  '일본': ['홋카이도', '간토', '주부', '간사이'], '독일': ['북부', '동부', '서부', '남부'],
  '프랑스': ['파리권', '북부', '동부', '중부', '남부'], '스페인': ['카탈루냐', '북부', '동부', '남부'],
  '오스트레일리아': ['북동부', '동부', '남부', '태즈메이니아']
};
const SEOUL = [126.98, 37.57];

// ---------- state ----------
let META = {}, S = [], byId = {}, CONT_ORDER = [];
const st = {
  view: 'home', lastView: 'home', path: [], sort: store.get('sort', 'geo'), sortDir: 1, q: '',
  f: Object.assign({ zone: [], cont: [], lang: [], ibt: '', band: '', ielts: '', gpa: '', hideUnmet: false, sem: '', to: '', left: false, cross: false, notes: false, fav: false, major: '', majLv: 'check' }, store.get('filters', {})),
  fav: new Set(store.get('fav', [])), memo: store.get('memo', {}), cmp: store.get('cmp', []), cdiff: false, detail: null
};

// ---------- search index ----------
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const chosung = s => [...String(s)].map(ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join('');
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC').replace(/[^0-9a-zㄱ-ㆎ가-힣]/g, '');
const isCho = q => /^[ㄱ-ㅎ]+$/.test(q);
function indexSchool(s) {
  const abbr = (s.en.match(/\(([A-Za-z.\s]+)\)/) || [])[1] || '';
  s._hay = norm([s.ko, s.en, abbr, s.country, s.city, s.region, s.cont, s.zone].join(' '));
  s._ko = norm(s.ko); s._en = norm(s.en);
  s._cho = [s.ko, s.city, s.country].map(x => norm(chosung(x))).join('|');
}
function matchScore(s, q) {
  if (!q) return 1;
  if (isCho(q)) return s._cho.includes(q) ? (chosung(s.ko).startsWith(q) ? 3 : 1) : 0;
  if (s._ko.startsWith(q) || s._en.startsWith(q)) return 4;
  if (s._ko.includes(q)) return 3;
  if (s._en.includes(q)) return 2;
  return s._hay.includes(q) ? 1 : 0;
}

// ---------- eligibility (내 점수) ----------
const myScores = () => {
  const n = v => v === '' || v == null ? null : Number(v);
  return { ibt: n(st.f.ibt), band: n(st.f.band), ielts: n(st.f.ielts), gpa: n(st.f.gpa) };
};
const hasScores = () => Object.values(myScores()).some(v => v != null && !isNaN(v));
function elig(s) {
  const m = myScores(); const out = { lang: 'na', gpa: 'na', notes: [] };
  if (s.langReq === '불필요') out.lang = m.ibt != null || m.band != null || m.ielts != null ? 'ok' : 'na';
  else {
    const res = [];
    if (m.ibt != null && s.toefl != null) res.push(m.ibt >= s.toefl);
    if (m.band != null && s.toeflNew != null) res.push(m.band >= s.toeflNew);
    if (m.ielts != null && s.ielts != null) res.push(m.ielts >= s.ielts);
    const tried = m.ibt != null || m.band != null || m.ielts != null;
    out.lang = !tried ? 'na' : res.length === 0 ? 'unknown' : res.some(Boolean) ? 'ok' : 'unmet';
  }
  if (m.gpa != null) out.gpa = s.gpa ? (m.gpa / 4.5 >= s.gpa.min / s.gpa.scale - 1e-9 ? 'ok' : 'unmet') : 'unknown';
  out.all = [out.lang, out.gpa].includes('unmet') ? 'unmet' : [out.lang, out.gpa].includes('ok') && ![out.lang, out.gpa].includes('unknown') ? 'ok' : (out.lang === 'na' && out.gpa === 'na') ? 'na' : [out.lang, out.gpa].includes('ok') ? 'ok' : 'unknown';
  return out;
}
const leftBefore = s => (s.hist || []).some(h => h.kind === 'left' && h.listed && (h.v || 0) > 0);

// ---------- majors ----------
const MAJORS = [['econ', '경제학부', '경제'], ['mech', '기계공학부', '기계'], ['psych', '심리학과', '심리'], ['chem', '화학과', '화학']];
const MLV = { Y: ['가능 (명시)', 'ok', 0], O: ['제한 언급 없음', 'ok2', 1], '?': ['확인 필요', 'warn', 2], X: ['어려움', 'bad', 3] };
const majCode = (s, k) => (s.maj && s.maj[k]) || '?~';
const majLv = (s, k) => majCode(s, k).replace('~', '');
const majInf = (s, k) => majCode(s, k).endsWith('~');
const majName = k => (MAJORS.find(m => m[0] === k) || [])[1] || '';
const majShort = k => (MAJORS.find(m => m[0] === k) || [])[2] || '';
const majText = (s, k) => MLV[majLv(s, k)][0] + (majInf(s, k) ? ' · 추정' : '');
const majBadge = (s, k, short) => `<span class="badge mj ${MLV[majLv(s, k)][1]}" title="${esc(majName(k))}: ${esc(majText(s, k))}${s.majNote ? ' — ' + esc(s.majNote) : ''}">${esc(short ? majShort(k) : majName(k))} ${esc(short ? { Y: '◎', O: '○', '?': '△', X: '✕' }[majLv(s, k)] : majText(s, k))}</span>`;
function majPass(s) {
  const f = st.f; if (!f.major) return true;
  const lv = majLv(s, f.major);
  if (f.majLv === 'sure') return lv === 'Y' || lv === 'O';
  if (f.majLv === 'check') return lv !== 'X';
  return true;
}

// ---------- filtering ----------
function pass(s, skip) {
  const f = st.f;
  if (st.q && !matchScore(s, st.q)) return false;
  if (skip !== 'zone' && f.zone.length && !f.zone.includes(s.zone)) return false;
  if (skip !== 'cont' && f.cont.length && !f.cont.includes(s.cont)) return false;
  if (skip !== 'lang' && f.lang.length && !f.lang.includes(s.langReq)) return false;
  if (f.sem !== '' && !(s.minSem != null && s.minSem <= Number(f.sem))) return false;
  if (f.to !== '' && !((s.to || 0) >= Number(f.to))) return false;
  if (f.left && !leftBefore(s)) return false;
  if (f.cross && !/interdisciplinary|가능|yes/i.test(s.cross)) return false;
  if (f.notes && !s.notes) return false;
  if (f.fav && !st.fav.has(s.id)) return false;
  if (f.hideUnmet && hasScores() && elig(s).all === 'unmet') return false;
  if (skip !== 'major' && !majPass(s)) return false;
  return true;
}
const filtered = () => S.filter(s => pass(s));
function activeFilterCount() {
  const f = st.f; let n = f.zone.length + f.cont.length + f.lang.length;
  ['sem', 'to'].forEach(k => { if (f[k] !== '') n++; });
  ['left', 'cross', 'notes', 'fav'].forEach(k => { if (f[k]) n++; });
  if (f.hideUnmet && hasScores()) n++;
  if (f.major) n++;
  if (st.q) n++;
  return n;
}

// ---------- grouping ----------
const sum = (arr, k) => arr.reduce((a, s) => a + (s[k] || 0), 0);
const contOrder = c => { const i = CONT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
const regionOrder = (country, r) => { const o = REGION_ORDER[country] || []; const i = o.indexOf(r); return i < 0 ? 50 : i; };
function hasRegions(country) { return Object.keys(REGION_ORDER).includes(country) && new Set(S.filter(s => s.country === country && s.region).map(s => s.region)).size > 1; }
function geoSort(a, b) {
  return contOrder(a.cont) - contOrder(b.cont) || a.country.localeCompare(b.country, 'ko') ||
    regionOrder(a.country, a.region) - regionOrder(b.country, b.region) || (a.ko || a.en).localeCompare(b.ko || b.en, 'ko');
}
function groupBy(arr, fn) { const m = new Map(); arr.forEach(x => { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }

// ---------- formatting of fields ----------
const langLabel = s => s.langReq === '불필요' ? '불필요' : s.langReq;
function toeflText(s) {
  const p = [];
  if (s.toefl != null) p.push(`iBT ${s.toefl}`);
  if (s.toeflNew != null) p.push(`새 점수 ${s.toeflNew}`);
  return p.join(' · ') || (s.langReq === '불필요' ? '제출 불필요' : (s.toeflRaw ? '원문 확인' : '—'));
}
const gpaText = s => s.gpa ? `${s.gpa.min} / ${s.gpa.scale}` : (s.gpaRaw && s.gpaRaw.toUpperCase() !== 'N' ? '원문 확인' : '기준 없음');
const semText = s => s.minSem == null ? (s.minSemRaw ? '원문 확인' : '—') : s.minSem === 0 ? '조건 없음' : `${s.minSem}학기`;
const locText = s => [s.country, s.region, s.city].filter(Boolean).join(' · ');
function eligBadge(s) {
  if (!hasScores()) return '';
  const e = elig(s).all;
  return e === 'ok' ? '<span class="badge ok">내 점수 충족</span>' : e === 'unmet' ? '<span class="badge bad">내 점수 미달</span>' : e === 'unknown' ? '<span class="badge warn">기준 확인 필요</span>' : '';
}
function histBadge(s) {
  const l = (s.hist || []).filter(h => h.kind === 'left' && h.listed && (h.v || 0) > 0).pop();
  return l ? `<span class="badge ok">${esc(l.label)} ${l.v}</span>` : '';
}
const starSvg = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
const cmpSvg = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 4v16M16 4v16M3 8h5M16 16h5"/></svg>';

// ---------- toast ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 1800); }

// ---------- favorites / compare ----------
function toggleFav(id) {
  st.fav.has(id) ? st.fav.delete(id) : st.fav.add(id);
  store.set('fav', [...st.fav]); toast(st.fav.has(id) ? '관심 학교에 추가했어요' : '관심 학교에서 뺐어요'); refresh();
}
function toggleCmp(id) {
  const i = st.cmp.indexOf(id);
  if (i >= 0) st.cmp.splice(i, 1);
  else { if (st.cmp.length >= 3) { toast('비교는 최대 3개까지예요. 하나를 빼고 추가해 주세요.'); return; } st.cmp.push(id); toast('비교 목록에 추가했어요'); }
  store.set('cmp', st.cmp); refresh();
}

// ---------- school card ----------
function card(s) {
  return `<article class="scard" style="--cc:${ccol(s.cont)}">
    <h3><button type="button" data-open="${esc(s.id)}">${esc(s.ko || s.en)}<small>${esc(s.ko ? s.en : '')}</small></button></h3>
    <div class="loc">${esc(locText(s))}</div>
    <div class="facts">
      <span class="badge ac">정원 ${s.to ?? '—'}</span>
      <span class="badge">${esc(s.zone)}</span>
      <span class="badge">TOEFL ${esc(toeflText(s))}</span>
      <span class="badge">학점 ${esc(gpaText(s))}</span>
      <span class="badge">이수 ${esc(semText(s))}</span>
      ${histBadge(s)}${eligBadge(s)}${s.notes ? '<span class="badge ac">추가 정보</span>' : ''}
    </div>
    ${st.f.major ? `<div class="facts">${majBadge(s, st.f.major)}</div>` : ''}
    ${st.memo[s.id] ? `<p class="hint">메모: ${esc(st.memo[s.id]).slice(0, 120)}</p>` : ''}
    <div class="acts">
      <button type="button" class="ibtn star" data-fav="${esc(s.id)}" aria-pressed="${st.fav.has(s.id)}" aria-label="관심 학교">${starSvg}</button>
      <button type="button" class="ibtn" data-cmp="${esc(s.id)}" aria-pressed="${st.cmp.includes(s.id)}" aria-label="비교에 추가">${cmpSvg}</button>
      <button type="button" class="btn" data-open="${esc(s.id)}" style="margin-left:auto">자세히</button>
    </div>
  </article>`;
}

// ---------- filters UI ----------
function renderFilters() {
  const chip = (group, val, count) => `<button type="button" class="chip" data-f="${group}" data-v="${esc(val)}" aria-pressed="${st.f[group].includes(val)}">${group === 'cont' ? `<i class="dot" style="background:${ccol(val)}"></i>` : ''}${esc(val)} <span class="c">${count}</span></button>`;
  const cnt = (k, v) => S.filter(s => s[k] === v).length;
  $('#f-zone').innerHTML = ZONES.filter(z => cnt('zone', z)).map(z => chip('zone', z, cnt('zone', z))).join('');
  $('#f-cont').innerHTML = CONT_ORDER.filter(c => cnt('cont', c)).map(c => chip('cont', c, cnt('cont', c))).join('');
  $('#f-lang').innerHTML = LANGS.filter(l => cnt('langReq', l)).map(l => chip('lang', l, cnt('langReq', l))).join('');
  $('#f-ibt').value = st.f.ibt; $('#f-band').value = st.f.band; $('#f-ielts').value = st.f.ielts; $('#f-gpa').value = st.f.gpa;
  $('#f-hide-unmet').checked = st.f.hideUnmet; $('#f-sem').value = st.f.sem; $('#f-to').value = st.f.to;
  ['left', 'cross', 'notes', 'fav'].forEach(k => $('#f-' + k).checked = !!st.f[k]);
  const base = S.filter(s => pass(s, 'major'));
  $('#f-major').innerHTML = MAJORS.map(([k, l]) => `<button type="button" class="chip" data-major="${k}" aria-pressed="${st.f.major === k}">${esc(l)} <span class="c">${base.filter(s => majLv(s, k) !== 'X').length}</span></button>`).join('');
  $('#f-majlv').value = st.f.majLv; $('#f-majlv-row').hidden = !st.f.major;
  if (st.f.major) {
    const c = { Y: 0, O: 0, '?': 0, X: 0 }; base.forEach(s => c[majLv(s, st.f.major)]++);
    $('#f-major-hint').innerHTML = `${esc(majName(st.f.major))} 기준: 가능 명시 ${c.Y} · 제한 언급 없음 ${c.O} · 확인 필요 ${c['?']} · 어려움 ${c.X}곳`;
  } else $('#f-major-hint').textContent = '고르면 그 학과로 지원·수강하기 어려운 학교를 걸러내요. 숫자는 "어려움"이 아닌 학교 수예요.';
}
function saveFilters() { store.set('filters', st.f); }

// ---------- views ----------
const VIEWS = ['home', 'browse', 'globe', 'list', 'compare', 'saved', 'guide'];
function refresh() {
  const list = filtered();
  const n = activeFilterCount();
  $('#f-count').textContent = n ? `${n}개 적용 · ${list.length}곳` : `${list.length}곳`;
  $('#n-list').textContent = list.length;
  $('#n-cmp').textContent = st.cmp.length;
  $('#n-fav').textContent = st.fav.size;
  $$('.fbtn').forEach(b => b.textContent = n ? `조건 설정 (${n})` : '조건 설정');
  const v = st.view;
  if (v === 'home') renderHome(list);
  if (v === 'browse') renderBrowse(list);
  if (v === 'globe') renderGlobe(list);
  if (v === 'list') renderList(list);
  if (v === 'compare') renderCompare();
  if (v === 'saved') renderSaved();
  renderTray();
  if (st.detail) renderDetail(byId[st.detail], true);
}

// ----- 개요 -----
function bars(title, rows, max, clickAttr) {
  return `<h3>${esc(title)}</h3>` + (rows.length ? rows.map(r => `<${clickAttr ? 'button type="button"' : 'div'} class="bar" ${clickAttr ? clickAttr(r) : ''}>
    <span class="bar-l">${r.dot ? `<i class="dot" style="background:${r.dot};margin-right:6px"></i>` : ''}${esc(r.label)}</span>
    <span class="bar-t"><i style="width:${max ? Math.max(2, r.v / max * 100) : 0}%;${r.dot ? `background:${r.dot}` : ''}"></i></span>
    <span class="bar-v">${esc(r.text ?? nf(r.v))}</span></${clickAttr ? 'button' : 'div'}>`).join('') : '<p class="muted">해당하는 학교가 없어요</p>');
}
function renderHome(list) {
  const countries = new Set(list.map(s => s.country));
  const noLang = list.filter(s => s.langReq === '불필요').length;
  $('#home-sub').textContent = `${META.label} 기준이에요. 왼쪽 조건을 바꾸면 모든 숫자가 같이 바뀌어요.`;
  $('#kpis').innerHTML = [
    [nf(list.length), '협정교'], [nf(countries.size), '국가'], [nf(sum(list, 'to')), '정원 합계'],
    [nf(list.filter(leftBefore).length), '지난 2차 모집에 자리가 남았던 학교']
  ].map(([b, t]) => `<div class="kpi"><b>${b}</b><span>${t}</span></div>`).join('');
  const byCont = groupBy(list, s => s.cont);
  $('#conts').innerHTML = CONT_ORDER.filter(c => byCont.has(c)).map(c => {
    const arr = byCont.get(c); const top = [...groupBy(arr, s => s.country)].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
    return `<button type="button" class="cont" data-path='${esc(JSON.stringify([c]))}' style="--cc:${ccol(c)}">
      <h3>${esc(c)} <span>${arr.length}곳 · 정원 ${sum(arr, 'to')}</span></h3>
      <p>${top.map(([k, v]) => `${esc(k)} ${v.length}`).join(' · ')}${groupBy(arr, s => s.country).size > 4 ? ' 외' : ''}</p></button>`;
  }).join('') || '<div class="empty"><b>조건에 맞는 학교가 없어요</b>조건을 줄여 보세요.</div>';
  const byC = [...groupBy(list, s => s.country)].map(([k, v]) => ({ label: k, v: v.length, text: `${v.length}곳 · ${sum(v, 'to')}명`, dot: ccol(v[0].cont), path: [v[0].cont, k] })).sort((a, b) => b.v - a.v).slice(0, 12);
  $('#bars-country').innerHTML = bars('학교가 많은 나라', byC, byC[0]?.v, r => `data-path='${esc(JSON.stringify(r.path))}'`);
  const bk = [['60 이하', s => s.toefl <= 60], ['61~70', s => s.toefl > 60 && s.toefl <= 70], ['71~80', s => s.toefl > 70 && s.toefl <= 80], ['81~90', s => s.toefl > 80 && s.toefl <= 90], ['91 이상', s => s.toefl > 90]];
  const tRows = bk.map(([l, fn]) => ({ label: `iBT ${l}`, v: list.filter(s => s.toefl != null && s.langReq !== '불필요' && fn(s)).length }));
  tRows.push({ label: '제출 불필요', v: list.filter(s => s.langReq === '불필요').length });
  tRows.push({ label: '숫자 없음·원문 확인', v: list.filter(s => s.toefl == null && s.langReq !== '불필요').length });
  $('#bars-toefl').innerHTML = bars('TOEFL iBT 최소 기준', tRows, Math.max(...tRows.map(r => r.v)));
  const zRows = ZONES.map(z => { const a = list.filter(s => s.zone === z); return { label: z, v: a.length, text: `${a.length}곳 · ${sum(a, 'to')}명` }; }).filter(r => r.v);
  $('#bars-zone').innerHTML = bars('언어권', zRows, Math.max(0, ...zRows.map(r => r.v)));
  const sRows = [['조건 없음', 0], ['1학기', 1], ['2학기', 2], ['3학기', 3], ['4학기 이상', 4]].map(([l, k]) => ({ label: l, v: list.filter(s => k === 4 ? s.minSem >= 4 : s.minSem === k).length }));
  sRows.push({ label: '미기재·원문 확인', v: list.filter(s => s.minSem == null).length });
  $('#bars-sem').innerHTML = bars('파견 전 필수 이수 학기', sRows, Math.max(...sRows.map(r => r.v)));
}

// ----- 지역별 탐색 -----
function renderBrowse(list) {
  let [cont, country, region] = st.path;
  const node = (label, sub, count, to, attrs, cur, dot) => `<button type="button" class="node" ${attrs} aria-current="${!!cur}">
    ${dot ? `<i class="dot" style="background:${dot}"></i>` : '<span></span>'}
    <span class="nm">${esc(label)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</span>
    <span class="ct">${count}곳${to != null ? `<br>${to}명` : ''} <span class="chev">›</span></span></button>`;
  const col = (title, body, active, back) => `<div class="col${active ? ' active' : ''}"><div class="col-h"><span>${back ? `<button type="button" class="linkbtn miller-mobile-back" data-back style="padding:0 8px 0 0">‹ 뒤로</button>` : ''}${esc(title)}</span></div><div class="col-b">${body}</div></div>`;
  const cols = [];
  const byCont = groupBy(list, s => s.cont);
  if (cont && !byCont.has(cont)) { st.path = []; return renderBrowse(list); }
  cols.push(col('대륙', CONT_ORDER.filter(c => byCont.has(c)).map(c => node(c, '', byCont.get(c).length, sum(byCont.get(c), 'to'), `data-path='${esc(JSON.stringify([c]))}'`, c === cont, ccol(c))).join('') || '<p class="muted" style="padding:10px">조건에 맞는 학교가 없어요</p>', !cont));
  let schools = null;
  if (cont) {
    const inC = byCont.get(cont); const byCountry = [...groupBy(inC, s => s.country)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko'));
    if (country && !byCountry.some(([k]) => k === country)) { st.path = [cont]; country = null; region = null; }
    cols.push(col(`${cont}의 국가`, byCountry.map(([k, v]) => node(k, [...new Set(v.map(s => s.city).filter(Boolean))].slice(0, 3).join(', '), v.length, sum(v, 'to'), `data-path='${esc(JSON.stringify([cont, k]))}'`, k === country)).join(''), !country, true));
    if (country) {
      const inN = inC.filter(s => s.country === country);
      if (hasRegions(country)) {
        const byR = [...groupBy(inN, s => s.region || '기타')].sort((a, b) => regionOrder(country, a[0]) - regionOrder(country, b[0]));
        cols.push(col(`${country}의 지역`, node('전체', '', inN.length, sum(inN, 'to'), `data-path='${esc(JSON.stringify([cont, country, '*']))}'`, region === '*') + byR.map(([k, v]) => node(k, [...new Set(v.map(s => s.city))].slice(0, 3).join(', '), v.length, sum(v, 'to'), `data-path='${esc(JSON.stringify([cont, country, k]))}'`, k === region)).join(''), !region, true));
        if (region) schools = region === '*' ? inN : inN.filter(s => (s.region || '기타') === region);
      } else schools = inN;
    }
  }
  if (schools) {
    schools = schools.slice().sort((a, b) => regionOrder(a.country, a.region) - regionOrder(b.country, b.region) || (a.ko || a.en).localeCompare(b.ko || b.en, 'ko'));
    cols.push(col(`학교 ${schools.length}곳`, schools.map(s => `<button type="button" class="node sch" data-open="${esc(s.id)}" aria-current="${st.detail === s.id}">
      <i class="dot" style="background:${ccol(s.cont)}"></i>
      <span class="nm">${esc(s.ko || s.en)}<span class="sub">${esc(s.en)} · ${esc(s.city)}</span></span>
      <span class="ct">정원 ${s.to ?? '—'}<br>${s.toefl != null ? 'iBT ' + s.toefl : esc(langLabel(s))}</span></button>`).join(''), true, true));
  }
  const m = $('#miller'); m.style.setProperty('--cols', Math.max(cols.length, window.innerWidth > 1100 ? 4 : 3)); m.innerHTML = cols.join('');
  const crumbs = [['전체', []]];
  if (cont) crumbs.push([cont, [cont]]);
  if (country) crumbs.push([country, [cont, country]]);
  if (region) crumbs.push([region === '*' ? '전체 지역' : region, [cont, country, region]]);
  $('#crumbs').innerHTML = crumbs.map(([l, p], i) => `${i ? '<span class="sep">›</span>' : ''}<button type="button" data-path='${esc(JSON.stringify(p))}' ${i === crumbs.length - 1 ? 'aria-current="location"' : ''}>${esc(l)}</button>`).join('');
  const shown = schools || (country ? list.filter(s => s.cont === cont && s.country === country) : cont ? byCont.get(cont) : null);
  $('#browse-cards').innerHTML = shown ? `<div class="sec-h" style="margin:18px 0 10px"><h2 style="font-size:18px">${esc(crumbs[crumbs.length - 1][0])} 학교 ${shown.length}곳</h2><span class="status">정원 합계 ${sum(shown, 'to')}명</span></div><div class="cards">${shown.slice().sort(geoSort).map(card).join('')}</div>` : '';
}

// ----- 전체 목록 -----
const COLS = [
  ['fav', '', null], ['name', '학교', (a, b) => (a.ko || a.en).localeCompare(b.ko || b.en, 'ko')],
  ['loc', '위치', geoSort], ['zone', '언어권', (a, b) => a.zone.localeCompare(b.zone, 'ko')],
  ['to', '정원', (a, b) => (b.to || 0) - (a.to || 0)], ['toefl', 'TOEFL', (a, b) => (a.toefl ?? 999) - (b.toefl ?? 999)],
  ['ielts', 'IELTS', (a, b) => (a.ielts ?? 99) - (b.ielts ?? 99)], ['gpa', '학점', (a, b) => (a.gpa ? a.gpa.min / a.gpa.scale : 0) - (b.gpa ? b.gpa.min / b.gpa.scale : 0)],
  ['sem', '이수 학기', (a, b) => (a.minSem ?? 99) - (b.minSem ?? 99)], ['lang', '어학 제출', (a, b) => LANGS.indexOf(a.langReq) - LANGS.indexOf(b.langReq)],
  ['major', '전공', (a, b) => st.f.major ? MLV[majLv(a, st.f.major)][2] - MLV[majLv(b, st.f.major)][2] : 0], ['hist', '모집 이력', null], ['cmp', '비교', null]
];
const SORTS = { geo: geoSort, name: COLS[1][2], to: COLS[4][2], toefl: COLS[5][2], sem: COLS[8][2] };
function sorted(list) {
  const key = st.sort; const fn = SORTS[key] || (COLS.find(c => c[0] === key) || [])[2] || geoSort;
  const out = list.slice().sort((a, b) => fn(a, b) * st.sortDir || geoSort(a, b));
  if (st.q) out.sort((a, b) => matchScore(b, st.q) - matchScore(a, st.q));
  return out;
}
function renderList(list) {
  $('#list-sub').textContent = `${META.label} · 숫자는 요약표 문장에서 자동으로 뽑은 값이고, 아래 작은 글씨가 원문이에요. 전공 열: ◎ 가능 명시 · ○ 제한 언급 없음 · △ 확인 필요 · ✕ 어려움`;
  $('#list-status').textContent = `${list.length}곳 · 정원 합계 ${sum(list, 'to')}명${st.q ? ` · "${$('#q').value}" 검색 결과` : ''}`;
  $('#sort').value = SORTS[st.sort] ? st.sort : 'geo';
  const rows = sorted(list);
  const unmet = (s, k) => { if (!hasScores()) return ''; const e = elig(s); return (k === 'lang' && e.lang === 'unmet') || (k === 'gpa' && e.gpa === 'unmet') ? ' unmet' : ''; };
  $('#tbl').innerHTML = `<thead><tr>${COLS.map(([k, l, fn]) => `<th ${st.sort === k ? `aria-sort="${st.sortDir > 0 ? 'ascending' : 'descending'}"` : ''}>${fn ? `<button type="button" data-sort="${k}">${l}${st.sort === k ? (st.sortDir > 0 ? ' ↑' : ' ↓') : ''}</button>` : l}</th>`).join('')}</tr></thead><tbody>` +
    (rows.length ? rows.map(s => `<tr>
      <td data-l="관심"><button type="button" class="ibtn star" data-fav="${esc(s.id)}" aria-pressed="${st.fav.has(s.id)}" aria-label="관심 학교">${starSvg}</button></td>
      <td data-l="학교"><a href="#s-${esc(s.id)}" class="nm" style="color:inherit;text-decoration:none"><i class="dot" style="background:${ccol(s.cont)};margin-right:6px"></i>${esc(s.ko || s.en)}<small>${esc(s.en)}</small></a></td>
      <td data-l="위치">${esc(s.country)}<small class="raw" style="white-space:normal">${esc([s.region, s.city].filter(Boolean).join(' · '))}</small></td>
      <td data-l="언어권">${esc(s.zone)}</td>
      <td data-l="정원" class="n">${s.to ?? '—'}</td>
      <td data-l="TOEFL" class="n${unmet(s, 'lang')}">${esc(toeflText(s))}${s.toeflRaw ? `<span class="raw" title="${esc(s.toeflRaw)}">${esc(s.toeflRaw)}</span>` : ''}</td>
      <td data-l="IELTS" class="n">${s.ielts ?? (s.ieltsRaw ? '원문 확인' : '—')}${s.ieltsRaw ? `<span class="raw" title="${esc(s.ieltsRaw)}">${esc(s.ieltsRaw)}</span>` : ''}</td>
      <td data-l="학점" class="n${unmet(s, 'gpa')}">${esc(gpaText(s))}</td>
      <td data-l="이수 학기" class="n">${esc(semText(s))}</td>
      <td data-l="어학 제출">${esc(langLabel(s))}</td>
      <td data-l="전공">${st.f.major ? majBadge(s, st.f.major) : `<span class="mjs">${MAJORS.map(([k]) => majBadge(s, k, true)).join('')}</span>`}</td>
      <td data-l="모집 이력">${(s.hist || []).filter(h => h.kind === 'left').map(h => `<span class="badge ${h.listed && h.v ? 'ok' : ''}" style="margin:0 4px 4px 0">${esc(h.label)} ${h.listed ? (h.v ?? '?') : '없음'}</span>`).join('')}</td>
      <td data-l="비교"><button type="button" class="ibtn" data-cmp="${esc(s.id)}" aria-pressed="${st.cmp.includes(s.id)}" aria-label="비교에 추가">${cmpSvg}</button></td></tr>`).join('')
      : `<tr><td colspan="${COLS.length}"><div class="empty"><b>조건에 맞는 학교가 없어요</b>조건이나 검색어를 줄여 보세요.</div></td></tr>`) + '</tbody>';
}
function csv(list, sep) {
  const head = ['국가', '지역', '도시', '학교(한글)', '학교(영문)', '언어권', '대륙', '정원', '어학 제출', 'TOEFL(추출)', '새 TOEFL(추출)', 'TOEFL 원문', 'IELTS 원문', '학점 원문', '이수 학기 원문', '타전공', '수강 불가', '특정 학과만', ...MAJORS.map(m => m[1] + ' 판정'), '전공 판정 근거', ...META.history.map(h => h.label), '팩트시트'];
  const q = v => { const s = String(v ?? '').replace(/\r?\n/g, ' '); return sep === ',' && /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s.replace(/\t/g, ' '); };
  return [head, ...sorted(list).map(s => [s.country, s.region, s.city, s.ko, s.en, s.zone, s.cont, s.to, s.langReq, s.toefl, s.toeflNew, s.toeflRaw, s.ieltsRaw, s.gpaRaw, s.minSemRaw, s.cross, s.restrict, s.only, ...MAJORS.map(([k]) => majText(s, k)), s.majNote, ...s.hist.map(h => h.listed ? h.v : ''), s.fact])].map(r => r.map(q).join(sep)).join('\n');
}

// ----- 상세 -----
function distKm(a, b) { return Math.round(d3.geoDistance(a, b) * 6371); }
function openDetail(id) { if (byId[id]) location.hash = 's-' + id; }
function closeDetail() { location.hash = st.lastView; }
function renderDetail(s, keepScroll) {
  if (!s) return;
  const d = $('#drawer'); const scroll = keepScroll ? ($('.d-body', d)?.scrollTop || 0) : 0;
  const kv = rows => `<dl class="kv">${rows.filter(r => r[1]).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const e = hasScores() ? elig(s) : null;
  const links = [s.fact && ['팩트시트 (중앙대 게시)', s.fact], ...(s.links || []).map((l, i) => [`관련 링크 ${i + 1}`, l])].filter(Boolean).filter(([, u]) => /^https?:\/\//.test(u));
  const linkNotes = (s.links || []).filter(l => !/^https?:\/\//.test(l));
  const path = [s.cont, s.country, hasRegions(s.country) ? (s.region || '기타') : null].filter(Boolean);
  d.innerHTML = `<div class="d-top">
      <nav class="crumbs" aria-label="학교 위치">${path.map((p, i) => `${i ? '<span class="sep">›</span>' : ''}<button type="button" data-path='${esc(JSON.stringify(path.slice(0, i + 1)))}' data-go-browse>${esc(p)}</button>`).join('')}</nav>
      <button type="button" class="ibtn" id="d-close" aria-label="닫기">✕</button></div>
    <div class="d-body">
      <div class="d-head" style="--cc:${ccol(s.cont)}">
        <h2 id="d-title">${esc(s.ko || s.en)}</h2>
        <div class="en">${esc(s.en)}</div>
        <div class="facts"><span class="badge">${esc(locText(s))}</span><span class="badge">${esc(s.zone)}</span>${histBadge(s)}${eligBadge(s)}</div>
      </div>
      <div class="d-acts">
        <button type="button" class="btn ${st.fav.has(s.id) ? 'on' : ''}" data-fav="${esc(s.id)}">${starSvg}${st.fav.has(s.id) ? '관심 학교' : '관심 학교에 추가'}</button>
        <button type="button" class="btn ${st.cmp.includes(s.id) ? 'on' : ''}" data-cmp="${esc(s.id)}">${cmpSvg}${st.cmp.includes(s.id) ? '비교 목록에 있음' : '비교에 추가'}</button>
        <button type="button" class="btn" data-globe="${esc(s.id)}">지구본에서 보기</button>
        <button type="button" class="btn" data-copy-link="${esc(s.id)}">링크 복사</button>
      </div>
      <div class="keys">
        <div class="key"><span>${esc(META.toHeader || '정원')}</span><b>${s.to ?? '—'}명</b></div>
        <div class="key"><span>TOEFL 최소</span><b>${esc(toeflText(s))}</b>${e && e.lang !== 'na' ? `<small>${{ ok: '내 점수 충족', unmet: '내 점수 미달', unknown: '같은 시험 기준 없음' }[e.lang]}</small>` : ''}</div>
        <div class="key"><span>IELTS 최소</span><b>${s.ielts ?? (s.ieltsRaw ? '원문 확인' : '—')}</b></div>
        <div class="key"><span>학점 기준</span><b>${esc(gpaText(s))}</b>${e && e.gpa !== 'na' ? `<small>${{ ok: '내 학점 충족 (비율 환산)', unmet: '내 학점 미달 (비율 환산)', unknown: '숫자 기준 없음' }[e.gpa]}</small>` : ''}</div>
        <div class="key"><span>파견 전 이수</span><b>${esc(semText(s))}</b></div>
        <div class="key"><span>서울에서</span><b>약 ${nf(distKm(SEOUL, [s.lon, s.lat]))}km</b>${s.approx ? '<small>위치 임시 표시</small>' : ''}</div>
      </div>
      ${s.notes ? `<section class="d-sec"><h3>추가 조사 정보 <span class="badge ac">2026.11 조사</span></h3>${kv(s.notes.items)}<p class="hint">학교 팩트시트, Niche, FBI 통계 등을 모은 참고 메모예요. 최신 공지와 다를 수 있어요.</p></section>` : ''}
      <section class="d-sec"><h3>지원 조건 (요약표 원문)</h3>${kv([
        ['최소 학점', s.gpaRaw], ['어학 성적 제출', s.langReq], ['TOEFL iBT', s.toeflRaw], ['TOEFL My Best', s.myBest], ['TOEFL Home', s.home],
        ['IELTS', s.ieltsRaw], ['TOEIC', s.toeic], ['기타 어학', s.otherLang], ['어학 세부', s.langDetail]])}</section>
      <section class="d-sec"><h3>전공별 가능성 <span class="badge">중앙대 학과 기준</span></h3>
        <div class="mjgrid">${MAJORS.map(([k, l]) => `<div class="mjrow ${st.f.major === k ? 'sel' : ''}"><span>${esc(l)}</span>${majBadge(s, k, false).replace(esc(l) + ' ', '')}</div>`).join('')}</div>
        ${s.majNote ? `<p class="mjnote">근거: ${esc(s.majNote)}</p>` : ''}
        <p class="hint">아래 '수강' 원문을 바탕으로 정리한 판정이에요. '추정'은 원문에 언급이 없어 학교의 개설 학과로 판단한 것이니, 상대교 과목 목록으로 꼭 확인하세요.</p></section>
      <section class="d-sec"><h3>수강</h3>${kv([['파견 전 이수 학기', s.minSemRaw], ['타전공 수강', s.cross], ['수강 불가', s.restrict], ['특정 학과만 가능', s.only]]) || '<p class="muted">요약표에 적힌 내용이 없어요</p>'}</section>
      ${s.hist && s.hist.length ? `<section class="d-sec"><h3>모집 이력</h3><div class="hist">${s.hist.map(h => `<div>${esc(h.label)}<b>${h.listed ? (h.v ?? '?') + '명' : (h.kind === 'left' ? '목록에 없음' : '—')}</b></div>`).join('')}</div><p class="hint">"2차 잔여"는 1차 선발 뒤 남은 자리예요. 목록에 없으면 1차에서 마감됐거나 그 학기 모집이 없었어요.</p></section>` : ''}
      <section class="d-sec"><h3>위치</h3><div class="mini"><canvas id="d-map" aria-label="${esc(s.city)} 위치 지도"></canvas></div><p class="hint">${esc(s.city || s.country)} · 위도 ${s.lat.toFixed(2)}°, 경도 ${s.lon.toFixed(2)}° · 캠퍼스가 있는 도시 기준</p></section>
      ${links.length || linkNotes.length ? `<section class="d-sec"><h3>자료 링크</h3><div class="links">${links.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}<span>${esc(u.replace(/^https?:\/\//, ''))}</span></a>`).join('')}</div>${linkNotes.map(t => `<p class="hint" style="white-space:pre-line">${esc(t)}</p>`).join('')}</section>` : ''}
      <section class="d-sec"><h3>내 메모</h3><textarea class="memo" id="d-memo" placeholder="이 학교에 대한 메모 (이 브라우저에만 저장)">${esc(st.memo[s.id] || '')}</textarea></section>
    </div>`;
  d.hidden = false; $('#scrim').hidden = false;
  $('.d-body', d).scrollTop = scroll;
  $('#d-memo').addEventListener('input', ev => { const v = ev.target.value.trim(); if (v) st.memo[s.id] = ev.target.value; else delete st.memo[s.id]; store.set('memo', st.memo); });
  drawMini(s);
  if (!keepScroll) $('#d-close').focus();
}
function drawMini(s) {
  const c = $('#d-map'); if (!c) return;
  if (!WORLD) { loadWorld().then(() => drawMini(s)); return; }
  const w = c.clientWidth, h = c.clientHeight, dpr = devicePixelRatio || 1;
  c.width = w * dpr; c.height = h * dpr; const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pr = d3.geoOrthographic().rotate([-s.lon, -s.lat]).scale(Math.max(w, h) * 1.4).translate([w / 2, h / 2]).clipAngle(90);
  const p = d3.geoPath(pr, x);
  x.fillStyle = cssv('--ocean'); x.fillRect(0, 0, w, h);
  x.beginPath(); p(WORLD.countries); x.fillStyle = cssv('--land'); x.fill(); x.strokeStyle = cssv('--land-line'); x.lineWidth = .8; x.stroke();
  S.filter(o => o.id !== s.id).forEach(o => { const q = pr([o.lon, o.lat]); if (q && d3.geoDistance([o.lon, o.lat], [s.lon, s.lat]) < 1.2) { x.beginPath(); x.arc(q[0], q[1], 3, 0, 7); x.fillStyle = cssv('--faint'); x.fill(); } });
  const q = pr([s.lon, s.lat]); x.beginPath(); x.arc(q[0], q[1], 7, 0, 7); x.fillStyle = cssv(CONT_VAR[s.cont] || '--accent'); x.fill(); x.lineWidth = 3; x.strokeStyle = cssv('--bg'); x.stroke();
  x.font = `700 13px ${cssv('--font')}`; x.fillStyle = cssv('--ink'); x.textAlign = 'center'; x.fillText(s.city || s.country, q[0], q[1] - 14);
}

// ----- 비교 -----
const CMP_ROWS = [
  ['기본', null],
  ['위치', s => locText(s)], ['대륙', s => s.cont], ['언어권', s => s.zone], ['서울에서 거리', s => `약 ${nf(distKm(SEOUL, [s.lon, s.lat]))}km`],
  ['정원', s => s.to ?? '—', 'max', s => s.to],
  ['지원 조건', null],
  ['학점 기준', s => s.gpaRaw && s.gpaRaw.toUpperCase() !== 'N' ? s.gpaRaw : '기준 없음'], ['어학 성적 제출', s => s.langReq],
  ['TOEFL (추출)', s => toeflText(s), 'min', s => s.toefl], ['TOEFL 원문', s => s.toeflRaw], ['IELTS', s => s.ieltsRaw], ['TOEIC', s => s.toeic],
  ['My Best · Home', s => [s.myBest && 'My Best: ' + s.myBest, s.home && 'Home: ' + s.home].filter(Boolean).join('\n')], ['기타 어학', s => s.otherLang], ['어학 세부', s => s.langDetail],
  ['수강', null],
  ['파견 전 이수 학기', s => s.minSemRaw || '—', 'min', s => s.minSem], ['타전공 수강', s => s.cross], ['수강 불가', s => s.restrict], ['특정 학과만 가능', s => s.only],
  ['전공별 가능성', null],
  ...MAJORS.map(([k, l]) => [l, s => majText(s, k), 'min', s => MLV[majLv(s, k)][2]]),
  ['판정 근거', s => s.majNote || ''],
  ['모집 이력', null],
  ['__hist', null],
  ['추가 정보', null],
  ['__notes', null],
  ['내 메모', s => st.memo[s.id] || '']
];
function renderCompare() {
  const items = st.cmp.map(id => byId[id]).filter(Boolean);
  $('#c-diff').checked = st.cdiff;
  $('#c-pick').innerHTML = [0, 1, 2].map(i => { const s = items[i]; return s ? `<div class="slot full" style="--cc:${ccol(s.cont)}"><b>${esc(s.ko || s.en)}</b><small>${esc(s.en)} · ${esc(s.country)}</small><div class="tools"><button type="button" class="btn" data-open="${esc(s.id)}">자세히</button><button type="button" class="btn" data-cmp="${esc(s.id)}">빼기</button></div></div>`
    : `<div class="slot"><small>비교할 학교 ${i + 1}</small><div class="search" style="max-width:none;flex:none"><input type="search" class="c-add" placeholder="학교 이름으로 추가" aria-label="비교할 학교 검색" style="padding-left:12px;height:40px"><div class="sugg c-sugg" hidden></div></div></div>`; }).join('');
  if (!items.length) { $('#c-wrap').innerHTML = '<div class="empty" style="border:0"><b>비교할 학교를 골라 주세요</b>위 칸에서 검색하거나, 목록과 학교 정보 창의 비교 버튼으로 추가해요.</div>'; return; }
  const histLabels = META.history || [];
  const rows = [];
  CMP_ROWS.forEach(([label, fn, best, numFn]) => {
    if (label === '__hist') { histLabels.forEach((h, i) => rows.push({ label: h.label, vals: items.map(s => { const x = s.hist[i]; return x && x.listed ? `${x.v ?? '?'}명` : (h.kind === 'left' ? '목록에 없음' : '—'); }) })); return; }
    if (label === '__notes') {
      const keys = [...new Set(items.flatMap(s => (s.notes?.items || []).map(r => r[0])))];
      if (!keys.length) rows.push({ label: '조사 메모', vals: items.map(() => '없음') });
      keys.forEach(k => rows.push({ label: k, vals: items.map(s => ((s.notes?.items || []).find(r => r[0] === k) || [])[1] || '—') }));
      return;
    }
    if (!fn) { rows.push({ grp: label }); return; }
    const vals = items.map(s => String(fn(s) ?? ''));
    let bestIdx = [];
    if (best && items.length > 1) {
      const nums = items.map(numFn); const valid = nums.filter(v => v != null);
      if (valid.length > 1) { const b = best === 'max' ? Math.max(...valid) : Math.min(...valid); if (valid.some(v => v !== b)) bestIdx = nums.map((v, i) => v === b ? i : -1).filter(i => i >= 0); }
    }
    rows.push({ label, vals, bestIdx });
  });
  const html = rows.map(r => {
    if (r.grp) return `<tr class="grp"><th colspan="${items.length + 1}">${esc(r.grp)}</th></tr>`;
    const diff = items.length > 1 && new Set(r.vals.map(v => v.trim())).size > 1;
    if (st.cdiff && !diff) return '';
    return `<tr class="${diff ? 'diff' : ''}"><th scope="row">${esc(r.label)}</th>${r.vals.map((v, i) => `<td class="${(r.bestIdx || []).includes(i) ? 'best' : ''}">${esc(v || '—')}</td>`).join('')}</tr>`;
  }).join('');
  $('#c-wrap').innerHTML = `<table class="ctbl"><thead><tr><th>항목</th>${items.map(s => `<th><div class="chead"><b><i class="dot" style="background:${ccol(s.cont)};margin-right:6px"></i>${esc(s.ko || s.en)}</b><small>${esc(s.en)}</small></div></th>`).join('')}</tr></thead><tbody>${html}</tbody></table>
    <p class="hint" style="padding:10px 12px">노란 줄은 학교마다 값이 다른 항목, 초록 글자는 그 항목에서 가장 유리한 값(정원은 많을수록, 점수·학기 조건은 낮을수록)이에요.</p>`;
}

// ----- 관심 학교 -----
function renderSaved() {
  const items = [...st.fav].map(id => byId[id]).filter(Boolean).sort(geoSort);
  const memoOnly = Object.keys(st.memo).filter(id => !st.fav.has(id) && byId[id]).map(id => byId[id]);
  $('#saved-list').innerHTML = items.length || memoOnly.length ? [...items, ...memoOnly].map(card).join('') : '<div class="empty"><b>아직 관심 학교가 없어요</b>학교 카드나 정보 창의 별표를 누르면 여기에 모여요.</div>';
}

// ----- 비교 트레이 -----
function renderTray() {
  const t = $('#tray');
  if (!st.cmp.length || st.view === 'compare') { t.hidden = true; return; }
  t.hidden = false;
  t.innerHTML = `<span class="tl">비교 ${st.cmp.length}/3</span><span class="tc">${st.cmp.map(id => byId[id]).filter(Boolean).map(s => `<span>${esc(s.ko || s.en)}<button type="button" data-cmp="${esc(s.id)}" aria-label="${esc(s.ko || s.en)} 빼기">×</button></span>`).join('')}</span><button type="button" class="go" data-goto="compare">비교하기</button>`;
}

// ---------- globe ----------
let WORLD = null, worldP = null;
function loadWorld() {
  if (!worldP) worldP = fetch('world.json').then(r => r.json()).then(w => {
    WORLD = { land: topojson.feature(w.land, w.land.objects.land), countries: topojson.feature(w.countries, w.countries.objects.countries), borders: topojson.mesh(w.countries, w.countries.objects.countries, (a, b) => a !== b) };
  }).catch(() => { $('#g-hint').textContent = '지도 데이터를 불러오지 못했어요'; });
  return worldP;
}
const G = { inited: false, rot: [-127, -30, 0], zoom: 1, pts: [], hover: null, anim: null, list: [] };
function initGlobe() {
  if (G.inited) return; G.inited = true;
  const cv = $('#g-canvas'); G.cv = cv; G.ctx = cv.getContext('2d');
  G.proj = d3.geoOrthographic().clipAngle(90).precision(.5); G.path = d3.geoPath(G.proj, G.ctx);
  G.grat = d3.geoGraticule10();
  const ro = new ResizeObserver(() => { sizeGlobe(); drawGlobe(); }); ro.observe(cv);
  const ptrs = new Map(); let last = null, pinch = null, moved = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); moved = 0; stopAnim(); last = [e.offsetX, e.offsetY];
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: G.zoom }; } hidePick(); });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) { hoverAt(e.offsetX, e.offsetY); return; }
    ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; G.zoom = Math.max(.8, Math.min(14, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); drawGlobe(); return; }
    const dx = e.offsetX - last[0], dy = e.offsetY - last[1]; moved += Math.abs(dx) + Math.abs(dy); last = [e.offsetX, e.offsetY];
    if (moved > 3) { cv.classList.add('drag'); const k = 0.25 / G.zoom; G.rot = [G.rot[0] + dx * k, Math.max(-85, Math.min(85, G.rot[1] - dy * k)), 0]; drawGlobe(); }
  });
  const up = e => { const wasClick = moved <= 3 && ptrs.size === 1; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; cv.classList.remove('drag'); if (wasClick && e.type === 'pointerup') clickAt(e.offsetX, e.offsetY); if (!ptrs.size) renderGlobeList(); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { $('#g-tip').hidden = true; G.hover = null; drawGlobe(); });
  cv.addEventListener('wheel', e => { e.preventDefault(); G.zoom = Math.max(.8, Math.min(14, G.zoom * Math.exp(-e.deltaY * .0015))); drawGlobe(); clearTimeout(G.wt); G.wt = setTimeout(renderGlobeList, 200); }, { passive: false });
  $('#g-in').onclick = () => zoomTo(G.zoom * 1.6); $('#g-out').onclick = () => zoomTo(G.zoom / 1.6);
  $('#g-home').onclick = () => flyTo(SEOUL[0], SEOUL[1], 1);
  loadWorld().then(() => { $('#g-hint').textContent = '▲ 서울 · 테두리 있는 점은 비교 중인 학교'; drawGlobe(); });
}
function sizeGlobe() { const r = G.cv.getBoundingClientRect(), dpr = devicePixelRatio || 1; G.w = r.width; G.h = r.height; G.cv.width = r.width * dpr; G.cv.height = r.height * dpr; G.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
function drawGlobe() {
  if (!G.inited || !G.w) return;
  const { ctx, proj, path, w, h } = G, R = Math.min(w, h) / 2 - 10;
  proj.rotate(G.rot).scale(R * G.zoom).translate([w / 2, h / 2]);
  ctx.clearRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w / 2 - R * G.zoom * .3, h / 2 - R * G.zoom * .3, 0, w / 2, h / 2, R * G.zoom);
  g.addColorStop(0, cssv('--ocean')); g.addColorStop(1, cssv('--ocean2'));
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); path(G.grat); ctx.strokeStyle = cssv('--grat'); ctx.lineWidth = 1; ctx.stroke();
  if (WORLD) { ctx.beginPath(); path(WORLD.land); ctx.fillStyle = cssv('--land'); ctx.fill(); ctx.strokeStyle = cssv('--land-line'); ctx.lineWidth = .8; ctx.stroke();
    ctx.beginPath(); path(WORLD.borders); ctx.strokeStyle = cssv('--land-line'); ctx.lineWidth = .5; ctx.globalAlpha = .7; ctx.stroke(); ctx.globalAlpha = 1; }
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.strokeStyle = cssv('--land-line'); ctx.lineWidth = 1; ctx.stroke();
  const center = [-G.rot[0], -G.rot[1]];
  // 서울
  if (d3.geoDistance(SEOUL, center) < Math.PI / 2) { const p = proj(SEOUL); ctx.beginPath(); ctx.moveTo(p[0], p[1] - 6); ctx.lineTo(p[0] + 5, p[1] + 4); ctx.lineTo(p[0] - 5, p[1] + 4); ctx.closePath(); ctx.fillStyle = cssv('--ink'); ctx.fill(); }
  G.pts = [];
  const cols = {}; CONT_ORDER.forEach(c => cols[c] = cssv(CONT_VAR[c] || '--faint'));
  const r = Math.max(3.2, Math.min(7, 2.6 + G.zoom * .9)), bg = cssv('--bg'), ink = cssv('--ink');
  G.list.forEach(s => {
    if (d3.geoDistance([s.lon, s.lat], center) > Math.PI / 2 - .02) return;
    const p = proj([s.lon, s.lat]); G.pts.push({ s, x: p[0], y: p[1] });
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fillStyle = cols[s.cont] || '#888'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = bg; ctx.stroke();
    if (st.cmp.includes(s.id) || st.detail === s.id) { ctx.beginPath(); ctx.arc(p[0], p[1], r + 4, 0, 7); ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.stroke(); }
  });
  // 이름표: 확대했을 때 또는 비교·선택 학교
  ctx.font = `600 12px ${cssv('--font')}`; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  const boxes = [];
  const label = (pt, strong) => { const t = pt.s.ko || pt.s.en; const tw = ctx.measureText(t).width, x = pt.x + r + 5, y = pt.y + 4;
    const b = [x - 2, y - 12, x + tw + 2, y + 3]; if (!strong && boxes.some(o => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]))) return; boxes.push(b);
    ctx.lineWidth = 4; ctx.strokeStyle = bg; ctx.strokeText(t, x, y); ctx.fillStyle = ink; ctx.fillText(t, x, y); };
  G.pts.filter(p => st.cmp.includes(p.s.id) || st.detail === p.s.id || G.hover === p.s.id).forEach(p => label(p, true));
  if (G.zoom >= 2.6) G.pts.forEach(p => label(p, false));
}
function stopAnim() { if (G.anim) { G.anim.stop(); G.anim = null; } }
function flyTo(lon, lat, zoom) {
  stopAnim(); const r0 = G.rot.slice(), r1 = [-lon, -lat, 0], z0 = G.zoom, z1 = zoom ?? G.zoom;
  const ip = d3.geoInterpolate([-r0[0], -r0[1]], [lon, lat]); const dur = 900;
  G.anim = d3.timer(t => { const k = Math.min(1, t / dur), e = d3.easeCubicInOut(k); const c = ip(e); G.rot = [-c[0], -c[1], 0]; G.zoom = z0 + (z1 - z0) * e; drawGlobe(); if (k >= 1) { stopAnim(); renderGlobeList(); } });
}
function zoomTo(z) { stopAnim(); const z0 = G.zoom, z1 = Math.max(.8, Math.min(14, z)); G.anim = d3.timer(t => { const k = Math.min(1, t / 300); G.zoom = z0 + (z1 - z0) * d3.easeCubicOut(k); drawGlobe(); if (k >= 1) { stopAnim(); renderGlobeList(); } }); }
function near(x, y) { return G.pts.map(p => ({ p, d: Math.hypot(p.x - x, p.y - y) })).filter(o => o.d < 11).sort((a, b) => a.d - b.d); }
function hoverAt(x, y) {
  const n = near(x, y); const tip = $('#g-tip');
  if (!n.length) { if (G.hover) { G.hover = null; drawGlobe(); } tip.hidden = true; G.cv.style.cursor = ''; return; }
  const s = n[0].p.s; G.cv.style.cursor = 'pointer';
  if (G.hover !== s.id) { G.hover = s.id; drawGlobe(); }
  tip.innerHTML = `<b>${esc(s.ko || s.en)}</b>${n.length > 1 ? ` 외 ${n.length - 1}곳` : ''}<br>${esc(s.city)} · 정원 ${s.to ?? '—'}`; tip.style.left = n[0].p.x + 'px'; tip.style.top = n[0].p.y + 'px'; tip.hidden = false;
}
function hidePick() { $('#g-pick').hidden = true; }
function clickAt(x, y) {
  const n = near(x, y); if (!n.length) { hidePick(); return; }
  if (n.length === 1 || n[0].d < 3 && n[1].d > 6) { openDetail(n[0].p.s.id); return; }
  const pk = $('#g-pick'); pk.innerHTML = `<div class="head" style="font-size:12px;color:var(--muted);padding:4px 8px">이 근처 학교 ${n.length}곳</div>` + n.map(o => `<button type="button" data-open="${esc(o.p.s.id)}"><i class="dot" style="background:${ccol(o.p.s.cont)}"></i>${esc(o.p.s.ko || o.p.s.en)}</button>`).join('');
  pk.style.left = Math.min(x, G.w - 270) + 'px'; pk.style.top = Math.min(y + 10, G.h - 200) + 'px'; pk.hidden = false;
}
function renderGlobe(list) {
  initGlobe(); G.list = list;
  const byCont = groupBy(list, s => s.cont);
  $('#g-jump').innerHTML = CONT_ORDER.filter(c => byCont.has(c)).map(c => `<button type="button" data-fly-cont="${esc(c)}"><i class="dot" style="background:${ccol(c)}"></i>${esc(c)} ${byCont.get(c).length}</button>`).join('');
  sizeGlobe(); drawGlobe(); renderGlobeList();
}
function renderGlobeList() {
  if (st.view !== 'globe') return;
  const center = [-G.rot[0], -G.rot[1]];
  const vis = G.list.map(s => ({ s, d: d3.geoDistance([s.lon, s.lat], center) })).filter(o => o.d < Math.min(Math.PI / 2, 1.9 / G.zoom)).sort((a, b) => a.d - b.d);
  $('#g-list-h').textContent = '지구본 가운데에 가까운 학교';
  $('#g-list-n').textContent = `${vis.length}곳 / 전체 ${G.list.length}곳`;
  $('#g-list').innerHTML = vis.slice(0, 120).map(({ s }) => `<button type="button" class="node sch" data-open="${esc(s.id)}" data-hover="${esc(s.id)}">
    <i class="dot" style="background:${ccol(s.cont)}"></i><span class="nm">${esc(s.ko || s.en)}<span class="sub">${esc(s.country)} · ${esc(s.city)}</span></span><span class="ct">정원 ${s.to ?? '—'}</span></button>`).join('') || '<p class="muted" style="padding:12px">이 근처에는 조건에 맞는 학교가 없어요. 지구본을 돌리거나 축소해 보세요.</p>';
}

// ---------- suggestions ----------
let sugIdx = -1;
function suggestions(qraw, limit) {
  const q = norm(qraw); if (!q) return { schools: [], places: [] };
  const schools = S.map(s => ({ s, sc: matchScore(s, q) })).filter(o => o.sc).sort((a, b) => b.sc - a.sc || geoSort(a.s, b.s)).slice(0, limit).map(o => o.s);
  const places = [];
  const seen = new Set();
  S.forEach(s => {
    const cands = [[s.country, [s.cont, s.country]], [s.region && hasRegions(s.country) ? `${s.country} ${s.region}` : null, [s.cont, s.country, s.region]], [s.city, null]];
    cands.forEach(([label, path]) => { if (!label || seen.has(label)) return; const n = norm(label);
      if (n.includes(q) || (isCho(q) && norm(chosung(label)).includes(q))) { seen.add(label); places.push({ label, path, count: path ? S.filter(o => o.country === path[1] && (!path[2] || o.region === path[2])).length : S.filter(o => o.city === label).length, cont: s.cont }); } });
  });
  return { schools, places: places.slice(0, 4) };
}
function renderSugg(box, input, onPick) {
  const { schools, places } = suggestions(input.value, 7);
  if (!input.value.trim() || (!schools.length && !places.length)) { box.hidden = true; input.setAttribute('aria-expanded', 'false'); box.innerHTML = input.value.trim() ? '' : ''; if (input.value.trim()) { box.innerHTML = '<p class="hint" style="padding:10px">맞는 학교가 없어요</p>'; box.hidden = false; } return; }
  box.innerHTML = (places.length && !onPick ? '<div class="head">지역</div>' + places.map(p => `<button type="button" role="option" data-${p.path ? 'path' : 'city'}='${esc(p.path ? JSON.stringify(p.path) : p.label)}'><i class="dot" style="background:${ccol(p.cont)}"></i><span class="t">${esc(p.label)}</span><span class="r">${p.count}곳</span></button>`).join('') : '') +
    (schools.length ? '<div class="head">학교</div>' + schools.map(s => `<button type="button" role="option" data-${onPick ? 'pick' : 'open'}="${esc(s.id)}"><i class="dot" style="background:${ccol(s.cont)}"></i><span class="t">${esc(s.ko || s.en)}<span class="s">${esc(s.en)}</span></span><span class="r">${esc(s.country)}</span></button>`).join('') : '') +
    (!onPick ? `<button type="button" class="all" data-all>"${esc(input.value.trim())}" 검색 결과 전체 보기</button>` : '');
  box.hidden = false; input.setAttribute('aria-expanded', 'true'); sugIdx = -1;
}
function sugKeys(e, box) {
  const opts = $$('button', box); if (box.hidden || !opts.length) return false;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; opts.forEach((o, i) => o.setAttribute('aria-selected', i === sugIdx)); opts[sugIdx].scrollIntoView({ block: 'nearest' }); return true; }
  if (e.key === 'Enter' && sugIdx >= 0) { e.preventDefault(); opts[sugIdx].click(); return true; }
  if (e.key === 'Escape') { box.hidden = true; return true; }
  return false;
}

// ---------- routing ----------
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('s-') && byId[h.slice(2)]) {
    st.detail = h.slice(2);
    if (!$('#v-' + st.view) || $('#v-' + st.view).hidden) showView(st.lastView);
    renderDetail(byId[st.detail]); if (st.view === 'globe') drawGlobe();
    return;
  }
  st.detail = null; $('#drawer').hidden = true; $('#scrim').hidden = !$('#filters').classList.contains('open');
  showView(VIEWS.includes(h) ? h : 'home');
}
function showView(v) {
  if (st.view !== v) window.scrollTo(0, 0);
  st.view = v; st.lastView = v; store.set('view', v);
  VIEWS.forEach(x => $('#v-' + x).hidden = x !== v);
  $$('.tabs a').forEach(a => { if (a.dataset.view === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  $('#layout').classList.toggle('no-filter', ['compare', 'saved', 'guide'].includes(v));
  $('#filters').hidden = ['compare', 'saved', 'guide'].includes(v);
  refresh();
}
function goBrowse(path) { st.path = path; if (location.hash !== '#browse') location.hash = 'browse'; else refresh(); window.scrollTo({ top: 0 }); }

// ---------- events ----------
function bind() {
  document.addEventListener('click', e => {
    const t = e.target.closest('button,a'); if (!t) return;
    const d = t.dataset;
    if (d.open) { e.preventDefault(); $('#sugg').hidden = true; openDetail(d.open); return; }
    if (d.fav) { toggleFav(d.fav); return; }
    if (d.cmp) { toggleCmp(d.cmp); return; }
    if (d.pick) { toggleCmp(d.pick); return; }
    if (d.path) { $('#sugg').hidden = true; const p = JSON.parse(d.path); if (st.detail) { st.detail = null; } goBrowse(p); return; }
    if (d.city) { $('#q').value = d.city; st.q = norm(d.city); $('#sugg').hidden = true; location.hash = 'list'; refresh(); return; }
    if ('all' in d) { st.q = norm($('#q').value); $('#sugg').hidden = true; location.hash = 'list'; refresh(); return; }
    if ('back' in d) { st.path = st.path.slice(0, st.path.length - 1); refresh(); return; }
    if (d.goto) { location.hash = d.goto; return; }
    if (d.globe) { const s = byId[d.globe]; location.hash = 'globe'; setTimeout(() => { flyTo(s.lon, s.lat, Math.max(G.zoom, 3.2)); st.detail = null; drawGlobe(); }, 50); return; }
    if (d.copyLink) { const url = location.href.split('#')[0] + '#s-' + d.copyLink; navigator.clipboard?.writeText(url).then(() => toast('링크를 복사했어요'), () => toast(url)); return; }
    if (d.flyCont) { const arr = G.list.filter(s => s.cont === d.flyCont); const c = d3.geoCentroid({ type: 'MultiPoint', coordinates: arr.map(s => [s.lon, s.lat]) }); flyTo(c[0], c[1], d.flyCont === '유럽' ? 3.2 : 1.8); return; }
    if (d.sort) { if (st.sort === d.sort) st.sortDir *= -1; else { st.sort = d.sort; st.sortDir = 1; } store.set('sort', st.sort); refresh(); return; }
    if (d.major) { st.f.major = st.f.major === d.major ? '' : d.major; saveFilters(); renderFilters(); refresh(); return; }
    if (d.f) { const arr = st.f[d.f]; const i = arr.indexOf(d.v); i >= 0 ? arr.splice(i, 1) : arr.push(d.v); saveFilters(); renderFilters(); refresh(); return; }
    if ('openFilters' in d) { $('#filters').classList.add('open'); $('#scrim').hidden = false; return; }
  });
  document.addEventListener('mouseover', e => { const t = e.target.closest('[data-hover]'); if (t && G.inited && st.view === 'globe' && G.hover !== t.dataset.hover) { G.hover = t.dataset.hover; drawGlobe(); } });
  $('#scrim').onclick = () => { if (st.detail) closeDetail(); $('#filters').classList.remove('open'); $('#scrim').hidden = true; };
  $('#f-close').onclick = () => { $('#filters').classList.remove('open'); if (!st.detail) $('#scrim').hidden = true; };
  document.addEventListener('click', e => { if (e.target.id === 'd-close') closeDetail(); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); }
    if (e.key === 'Escape' && st.detail && !/input|textarea/i.test(document.activeElement.tagName)) closeDetail();
  });
  // header search
  const q = $('#q'), box = $('#sugg');
  let qt;
  q.addEventListener('input', () => { renderSugg(box, q); clearTimeout(qt); qt = setTimeout(() => { st.q = norm(q.value); refresh(); }, 180); });
  q.addEventListener('focus', () => q.value && renderSugg(box, q));
  q.addEventListener('keydown', e => { if (sugKeys(e, box)) return; if (e.key === 'Enter') { st.q = norm(q.value); box.hidden = true; if (!['list', 'browse', 'globe', 'home'].includes(st.view)) location.hash = 'list'; refresh(); } });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.search')) $$('.sugg').forEach(b => b.hidden = true); });
  // compare add search
  document.addEventListener('input', e => { if (e.target.classList.contains('c-add')) renderSugg(e.target.nextElementSibling, e.target, true); });
  document.addEventListener('keydown', e => { if (e.target.classList?.contains('c-add')) sugKeys(e, e.target.nextElementSibling); });
  // filters
  const num = (id, key) => $(id).addEventListener('input', e => { st.f[key] = e.target.value; saveFilters(); refresh(); });
  num('#f-ibt', 'ibt'); num('#f-band', 'band'); num('#f-ielts', 'ielts'); num('#f-gpa', 'gpa');
  $('#f-hide-unmet').onchange = e => { st.f.hideUnmet = e.target.checked; saveFilters(); refresh(); };
  $('#f-majlv').onchange = e => { st.f.majLv = e.target.value; saveFilters(); renderFilters(); refresh(); };
  $('#f-sem').onchange = e => { st.f.sem = e.target.value; saveFilters(); refresh(); };
  $('#f-to').onchange = e => { st.f.to = e.target.value; saveFilters(); refresh(); };
  ['left', 'cross', 'notes', 'fav'].forEach(k => $('#f-' + k).onchange = e => { st.f[k] = e.target.checked; saveFilters(); refresh(); });
  $('#f-reset').onclick = () => { const keep = { ibt: st.f.ibt, band: st.f.band, ielts: st.f.ielts, gpa: st.f.gpa, major: st.f.major, majLv: st.f.majLv }; st.f = Object.assign({ zone: [], cont: [], lang: [], hideUnmet: false, sem: '', to: '', left: false, cross: false, notes: false, fav: false, major: '', majLv: 'check' }, keep); st.q = ''; $('#q').value = ''; saveFilters(); renderFilters(); refresh(); toast('조건을 초기화했어요 (입력한 점수는 남겨둬요)'); };
  $('#sort').onchange = e => { st.sort = e.target.value; st.sortDir = 1; store.set('sort', st.sort); refresh(); };
  $('#c-diff').onchange = e => { st.cdiff = e.target.checked; refresh(); };
  $('#c-clear').onclick = () => { st.cmp = []; store.set('cmp', st.cmp); refresh(); };
  $('#csv-copy').onclick = () => { const t = csv(filtered(), '\t'); navigator.clipboard?.writeText(t).then(() => toast('표를 복사했어요. 엑셀이나 시트에 붙여넣으세요'), () => toast('복사하지 못했어요')); };
  $('#csv-dl').onclick = () => { try { const b = new Blob(['﻿' + csv(filtered(), ',')], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '교환학생_협정교.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); } catch (e) { toast('이 화면에서는 저장할 수 없어요. 표 복사를 써 주세요'); } };
  window.addEventListener('hashchange', route);
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (st.view === 'browse') refresh(); }, 150); });
}

// ---------- load ----------
async function fetchJSON(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(r.status);
  if (!r.body || !onProgress) return r.json();
  const rd = r.body.getReader(); const chunks = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onProgress(got); }
  const all = new Uint8Array(got); let o = 0; chunks.forEach(c => { all.set(c, o); o += c.length; });
  return JSON.parse(new TextDecoder().decode(all));
}
async function init() {
  try {
    const bar = $('#load-bar'); bar.max = 360000;
    const data = await fetchJSON('schools.json', n => bar.value = n);
    META = data.meta; S = data.schools; CONT_ORDER = META.contOrder || [];
    CONT_ORDER.push(...[...new Set(S.map(s => s.cont))].filter(c => !CONT_ORDER.includes(c)));
    S.forEach(s => { byId[s.id] = s; indexSchool(s); });
    st.cmp = st.cmp.filter(id => byId[id]);
  } catch (e) {
    $('#loading').innerHTML = '학교 데이터를 불러오지 못했어요. 페이지를 새로고침해 주세요.<br><small class="hint">파일을 직접 열었다면(file://) 간단한 웹 서버로 열어야 해요. 안내 탭을 참고하세요.</small>'; return;
  }
  $('#loading').hidden = true;
  $('#data-label').textContent = `${META.label} · ${META.count}개교`;
  $('#guide-data').innerHTML = `지금 보이는 데이터는 <b>${esc(META.label)}</b>예요 (파일: ${esc(META.source)}, ${esc(META.built)} 변환). 모집 이력에는 ${META.history.map(h => esc(h.label)).join(', ')}을 함께 넣었어요.`;
  renderFilters(); bind();
  if (!location.hash) { const v = store.get('view', 'home'); location.replace('#' + (VIEWS.includes(v) ? v : 'home')); }
  route();
}
init();
}
