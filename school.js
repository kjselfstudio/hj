/* (1210-624) 학교: 급식 · 학사일정 · 시간표 = 나이스 교육정보 개방 포털(open.neis.go.kr, 웹에서 바로 됨)
   가정통신문 = 학교 홈페이지 게시판 (CORS가 없어 중계 서버 /sc 로 받음)
   방과후학교 · 돌봄교실 · 학생 수 = 학교알리미 공시: 선창초는 PC에서 받아 둔 school-info.txt, 다른 학교는 중계 /k (Cloudflare 비밀 값 SCHOOLINFO_KEY)
   학교 목록 · 고른 학년·반은 이 폰(sc.list)에만 */
(function () {
  'use strict';
  const K = window.scKit; if (!K || window.scUI) return;
  const esc = K.esc, store = K.store;
  const NEIS = 'https://open.neis.go.kr/hub/', NK = '78092c68b9734c26a166c1b9c0680bfc';
  const W = '일월화수목금토';
  const ALG = ['', '난류', '우유', '메밀', '땅콩', '대두', '밀', '고등어', '게', '새우', '돼지고기', '복숭아', '토마토', '아황산류', '호두', '닭고기', '쇠고기', '오징어', '조개류', '잣'];
  const DEF = { a: 'F10', s: '7402244', n: '선창초등학교', k: '초등학교', f: '공립', ad: '광주광역시 광산구 신창로35번길 67', tel: '062-958-3270', hp: 'https://nk-sunchang.jge.es.kr' };
  const TTS = { '초등학교': 'elsTimetable', '중학교': 'misTimetable', '고등학교': 'hisTimetable', '특수학교': 'spsTimetable' };

  /* ---------- 날짜 ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  const pd = s => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
  const day0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
  const mdw = d => `${md(d)}(${W[d.getDay()]})`;
  /* 주말이면 다음 주 월~금 */
  const weekOf = off => { const t = day0(), w = t.getDay(), mon = addD(t, w === 0 ? 1 : w === 6 ? 2 : 1 - w); return [0, 1, 2, 3, 4].map(i => addD(mon, i + off * 7)); };
  const wkName = (off, wk) => off === 0 ? '이번 주' : off === 1 ? '다음 주' : off === -1 ? '지난주' : `${md(wk[0])} 주`;
  const ayOf = d => d.getMonth() >= 2 ? d.getFullYear() : d.getFullYear() - 1; /* 학년도는 3월부터 */

  /* ---------- 학교 목록 ---------- */
  const sid = s => `${s.a}-${s.s}`;
  const list = () => { const l = store.get('sc.list', null, Array.isArray); return l && l.length ? l : [{ ...DEF }]; };
  const saveL = l => store.set('sc.list', l);
  const cur = () => { const l = list(), id = store.str('sc.cur'); return l.find(s => sid(s) === id) || l[0]; };
  const upd = (s, o) => { const l = list(), i = l.findIndex(x => sid(x) === sid(s)); if (i >= 0) { Object.assign(l[i], o); saveL(l); } Object.assign(s, o); };
  const short = n => n.replace(/초등학교$/, '초').replace(/중학교$/, '중').replace(/고등학교$/, '고');
  const shortAd = a => String(a || '').replace(/^\S+(특별시|광역시|특별자치시|특별자치도|통합특별시|도)(\([^)]*\))?\s+/, '');

  /* ---------- 받아 오기 (한 번 받은 것은 화면에 남김) ---------- */
  const R = new Map();
  let painting = 0;
  function need(key, fn) {
    const x = R.get(key); if (x) return x;
    const o = { ld: 1 }; R.set(key, o);
    fn().then(v => { R.set(key, { v, t: Date.now() }); later(); }, e => { R.set(key, { err: (e && e.message) || '받지 못했어요', t: Date.now() }); later(); });
    return o;
  }
  function later() { if (painting) return; painting = 1; requestAnimationFrame(() => { painting = 0; paint(); if (st.sh === 'cls') shPaint(); }); }
  const C = new Map();
  async function neis(svc, q) {
    const u = `${NEIS}${svc}?KEY=${NK}&Type=json&pSize=1000&${q}`;
    const c = C.get(u); if (c && Date.now() - c.t < 6e5) return c.p;
    const p = (async () => {
      const { j } = await K.fj(u, {}, 12000);
      if (!j) throw new Error('나이스 답을 읽지 못했어요');
      const b = j[svc];
      if (!b) { const r = j.RESULT || {}; if (r.CODE === 'INFO-200') return []; throw new Error(r.MESSAGE || '나이스에서 받지 못했어요'); }
      return (b[1] && b[1].row) || [];
    })();
    C.set(u, { t: Date.now(), p }); p.catch(() => C.delete(u));
    return p;
  }
  /* 학교 홈페이지: 중계 서버(/sc)로 받은 HTML */
  /* (1210-625) 학교 홈페이지가 처음에 늦게 답할 때가 있어 20초까지 기다리고, 못 받으면 1.5초 뒤 한 번 더 */
  async function page1(u) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 20000);
    try {
      const r = await fetch(`${K.proxy}/sc?u=${encodeURIComponent(u)}`, { signal: ac.signal });
      const t = await r.text();
      if (r.status === 400 || /^HJ proxy ok/.test(t)) throw new Error('nosc');
      if (!r.ok) throw new Error('홈페이지가 답하지 않아요');
      return t;
    } catch (e) { throw new Error(e && e.message === 'nosc' ? 'nosc' : '홈페이지가 늦게 답해서 받지 못했어요'); }
    finally { clearTimeout(tm); }
  }
  async function page(u) {
    try { return await page1(u); }
    catch (e) { if (e.message === 'nosc') throw e; await new Promise(r => setTimeout(r, 1500)); return page1(u); }
  }
  const dom = h => new DOMParser().parseFromString(h, 'text/html');
  /* 홈페이지 첫 화면에서 가정통신문 · 방과후 · 돌봄 메뉴 주소 찾기 (7일 기억) */
  async function links(s) {
    const mem = store.get('sc.lk', {}, o => o && typeof o === 'object'), m = mem[sid(s)];
    if (m && m.v === 2 && Date.now() - m.t < 7 * 864e5) return m; /* (1210-625) v2: 이달의 식단(fm) 주소도 */
    let u = s.hp.replace(/^http:/, 'https:'), h = await page(u);
    for (let i = 0; i < 2; i++) { const r = h.match(/location\.(?:href|replace)\s*(?:=|\()\s*["']([^"']+)["']/); if (!r || h.length > 5000) break; u = new URL(r[1], u).href; h = await page(u); }
    const D = dom(h), A = [...D.querySelectorAll('a')], abs = x => { try { return new URL(x, u).href; } catch { return ''; } };
    const real = a => { const x = a.getAttribute('href') || ''; return x && !/^(#|javascript)/i.test(x) ? abs(x) : ''; };
    const find = re => {
      for (const a of A) {
        if (!re.test(a.textContent.trim())) continue;
        const x = real(a); if (x) return x;
        const li = a.closest('li'), b = li && [...li.querySelectorAll('a')].find(y => real(y));
        if (b) return real(b);
      }
      return '';
    };
    const fmA = A.find(a => /selectFoodMenuView\.do/.test(a.getAttribute('href') || ''));
    const o = { v: 2, t: Date.now(), nt: find(/^가정\s*통신/), ah: find(/방과후/), dl: find(/돌봄/), fm: fmA ? real(fmA) : find(/이달의\s*식단|^식단/), home: u };
    mem[sid(s)] = o; store.set('sc.lk', mem);
    return o;
  }
  /* (1210-625) 급식 사진: 홈페이지 '이달의 식단' 한 주 표 → { 'YYYYMMDD|중식': 사진 주소 } */
  async function photos(fm, mon) {
    const u = new URL(fm); u.searchParams.set('schDt', `${mon.getFullYear()}-${p2(mon.getMonth() + 1)}-${p2(mon.getDate())}`);
    const D = dom(await page(u.href)), out = {};
    const ds = [...D.querySelectorAll('thead th .dt')].map(e => e.textContent.replace(/\D/g, ''));
    for (const tr of D.querySelectorAll('tbody tr')) {
      const lb = (tr.querySelector('th') || {}).textContent || '';
      [...tr.querySelectorAll('td')].forEach((td, i) => {
        const im = td.querySelector('.fm_img img, img.img1'), src = im && im.getAttribute('src');
        if (!src || /no-img/.test(src) || !ds[i]) return;
        try { out[`${ds[i]}|${lb.trim()}`] = new URL(src, u.href).href.replace(/^http:/, 'https:'); } catch { }
      });
    }
    return out;
  }
  async function board(u) {
    const D = dom(await page(u)), out = [], seen = new Set();
    const B = new URL(u), mi = B.searchParams.get('mi');
    for (const tr of D.querySelectorAll('tbody tr')) {
      const a = tr.querySelector('a[data-id]'); if (!a) continue;
      const id = a.getAttribute('data-id'); if (seen.has(id)) continue; seen.add(id);
      const t = (tr.querySelector('.tit') || a).textContent.replace(/\s+/g, ' ').trim();
      const dt = (tr.textContent.match(/(\d{4})[.\-](\d{2})[.\-](\d{2})/) || []);
      const v = new URL(B.href); v.pathname = v.pathname.replace(/selectNttList\.do$/, 'selectNttInfo.do'); v.search = `?${mi ? 'mi=' + mi + '&' : ''}nttSn=${id}`;
      out.push({ t, d: dt[1] ? new Date(+dt[1], +dt[2] - 1, +dt[3]) : null, nw: !!tr.querySelector('.new'), u: v.href });
    }
    return out;
  }
  /* 학교알리미 (파일에 없는 학교): 중계 /k 가 열쇠(SCHOOLINFO_KEY)를 붙여 물음 · 지역 코드는 카카오 주소 검색의 법정동 코드 앞자리 · 30일 기억(sc.si) */
  const SI_KND = { '초등학교': '02', '중학교': '03', '고등학교': '04', '특수학교': '05' };
  async function siFetch(s) {
    const mem = store.get('sc.si', {}, o => o && typeof o === 'object'), m = mem[sid(s)];
    if (m && Date.now() - m.t < 30 * 864e5) return m.d;
    let doc = null;
    try { const r = await K.kk(`/v2/local/search/address.json?query=${encodeURIComponent(s.ad)}`); doc = r && r.j && r.j.documents && r.j.documents[0]; } catch { }
    const bc = doc && doc.address && doc.address.b_code;
    if (!bc) throw new Error('학교 주소의 지역을 찾지 못했어요');
    if (!s.la && doc.y) upd(s, { la: +doc.y, ln: +doc.x });
    const q = (t, y) => `https://www.schoolinfo.go.kr/openApi.do?apiKey=hjk_si&apiType=${t}&pbanYr=${y}&sidoCode=${bc.slice(0, 2)}&sggCode=${bc.slice(0, 5)}&schulKndCode=${SI_KND[s.k] || '02'}`;
    const get = async u => {
      const { r, j } = await K.fj(`${K.proxy}/k?u=${encodeURIComponent(u)}`, {}, 25000);
      if (!j) throw new Error(r && r.status === 500 ? 'Cloudflare에 SCHOOLINFO_KEY 비밀 값을 넣어 주세요' : r && r.status === 400 ? 'Cloudflare 중계 코드를 바꾸면 보여요' : '학교알리미 답을 읽지 못했어요');
      return (Array.isArray(j.list) ? j.list : []).filter(x => x && x.SCHUL_NM);
    };
    const nm = x => String(x || '').replace(/\s/g, ''), pick = L => L.find(x => nm(x.SCHUL_NM) === nm(s.n));
    const Y = new Date().getFullYear(); let a = null, yr = 0;
    const some = x => x && (+x.SUM_ASL_PGM_FGR || +x.ECC_PM_OPER_CCCLA_FGR || +x.ASL_LINK_ECC_OPER_CCCLA_FGR || +x.ECC_DINNR_OPER_CCCLA_FGR);
    let a0 = null, u = null;
    a = pick(await get(q('59', Y))); yr = Y;
    try { a0 = pick(await get(q('59', Y - 1))); } catch { }
    if (!a || (!some(a) && some(a0))) { a = a0; yr = Y - 1; a0 = null; try { a0 = pick(await get(q('59', Y - 2))); } catch { } } /* 올해 공시가 아직이거나 모두 0이면 작년 것 */
    if (!a) throw new Error('학교알리미에서 이 학교를 찾지 못했어요');
    try { u = pick(await get(q('09', yr))); } catch { }
    const N = v => +v || 0;
    const d = { yr,
      asl: { pgm: N(a.SUM_ASL_PGM_FGR), curr: N(a.ASL_CURR_PGM_FGR), spabl: N(a.ASL_SPABL_APTD_PGM_FGR), stu: N(a.ASL_PTPT_STDNT_FGR), reg: N(a.SUM_ASL_REG_STDNT_FGR) },
      ecc: { pm: [N(a.ECC_PM_OPER_CCCLA_FGR), N(a.ECC_PM_PTPT_STDNT_FGR)], link: [N(a.ASL_LINK_ECC_OPER_CCCLA_FGR), N(a.ASL_LINK_ECC_PTPT_STDNT_FGR)], din: [N(a.ECC_DINNR_OPER_CCCLA_FGR), N(a.ECC_DINNR_PTPT_STDNT_FGR)], din0: a0 ? [N(a0.ECC_DINNR_OPER_CCCLA_FGR), N(a0.ECC_DINNR_PTPT_STDNT_FGR)] : null },
      stu: u ? { all: N(u.COL_S_SUM), cls: N(u.COL_C_SUM), tch: N(u.TEACH_CNT) } : null };
    mem[sid(s)] = { t: Date.now(), d }; store.set('sc.si', mem);
    return d;
  }
  const info = () => need('info',() => fetch(`school-info.txt?v=${K.ver()}`).then(r => { if (!r.ok) throw new Error(''); return r.text(); }).then(t => JSON.parse(t.replace(/^\s*\/\/.*\n/, ''))));

  /* ---------- 화면 ---------- */
  const st = { mw: 0, md: '', tw: 0, evAll: false, ntAll: false, sh: '', g: 0 };
  const box = () => document.getElementById('scBox');
  const svg = (p, c) => `<svg viewBox="0 0 24 24" aria-hidden="true"${c ? ` style="color:${c}"` : ''}>${p}</svg>`;
  const I = {
    tel: '<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    go: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    meal: '<path d="M4 11h16a8 8 0 0 1-16 0zM8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    tt: '<rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M3.5 9h17M9 9v11M14.5 9v11"/>',
    nt: '<path d="M6 3.5h8l4 4V20a.5.5 0 0 1-.5.5h-11A.5.5 0 0 1 6 20z"/><path d="M14 3.5V8h4M9 12h6M9 15.5h6"/>',
    star: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
    home: '<path d="M4 11.5L12 5l8 6.5V20H4z"/><path d="M10 20v-5h4v5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', srch: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    ppl: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.3 6-5.3s5.4 2 6 5.3M16 5.2a3 3 0 0 1 0 5.8M18 14.6c1.6.7 2.6 2.4 3 4.9"/>'
  };
  const wait = t => `<div class="sc-wait"><i></i>${esc(t || '받는 중…')}</div>`;
  const bad = (t, k) => `<div class="sc-bad">${esc(t)}<button data-sc="retry" data-k="${esc(k)}">다시</button></div>`;
  const ttl = (ic, c, t, right) => `<div class="sc-ttl"><b>${svg(ic, c)}${t}</b>${right || ''}</div>`;
  const wkNav = (k, off, wk) => `<span class="sc-wk"><button data-sc="${k}-" aria-label="앞 주">${svg(I.left)}</button><b>${wkName(off, wk)}</b><button data-sc="${k}+" aria-label="다음 주">${svg(I.right)}</button></span>`;

  function css() {
    if (document.getElementById('scCss')) return;
    const s = document.createElement('style'); s.id = 'scCss';
    s.textContent = `
#scBox{--sA:#6c5ce7;--sM:color-mix(in srgb,var(--text) 58%,transparent);--sL:color-mix(in srgb,var(--text) 11%,transparent);--sF:color-mix(in srgb,var(--text) 4%,var(--panel));padding:0 0 90px;word-break:keep-all}
#scBox svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#scBox button{border:0;background:none;padding:0;margin:0;font:inherit;color:inherit;cursor:pointer}
#scBox a{color:inherit;text-decoration:none}
.sc-hd{display:flex;align-items:center;gap:8px;padding:4px 2px 10px}
.sc-hd h2{flex:1;font-size:19px;font-weight:900;margin:0}
#scBox .sc-hb{height:40px;padding:0 13px;border-radius:13px;background:var(--panel);font-size:14px;font-weight:800;box-shadow:0 1px 4px rgba(20,30,50,.12)}
.sc-chips{display:flex;gap:8px;overflow-x:auto;padding:0 0 12px;scrollbar-width:none}.sc-chips::-webkit-scrollbar{display:none}
#scBox .sc-chip{flex:none;height:36px;padding:0 14px;border-radius:999px;background:var(--panel);border:1px solid var(--sL);font-size:14px;font-weight:800;color:var(--sM);display:flex;align-items:center;gap:5px}
#scBox .sc-chip svg{width:15px;height:15px;stroke-width:2.4}
#scBox .sc-chip.on{background:var(--sA);border-color:var(--sA);color:#fff}
.sc-card{background:var(--panel);border-radius:18px;padding:14px;margin:0 0 12px;box-shadow:0 1px 2px rgba(80,70,130,.06),0 6px 18px rgba(80,70,130,.08)}
.sc-hero{background:linear-gradient(135deg,color-mix(in srgb,#8a7cf6 22%,var(--panel)),color-mix(in srgb,#5fb8f0 20%,var(--panel)))}
.sc-hero h3{margin:0;font-size:20px;font-weight:900}.sc-hero .ad{font-size:13px;color:var(--sM);margin-top:3px}
.sc-acts{display:flex;gap:8px;margin-top:12px}
#scBox .sc-acts>*{flex:1;height:40px;border-radius:12px;background:color-mix(in srgb,var(--panel) 85%,transparent);font-size:14px;font-weight:800;color:color-mix(in srgb,var(--sA) 80%,var(--text));display:flex;align-items:center;justify-content:center;gap:5px}
#scBox .sc-acts svg{width:16px;height:16px}
.sc-ttl{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;min-height:30px}
.sc-ttl>b{font-size:16.5px;font-weight:900;display:flex;align-items:center;gap:7px}
.sc-ttl small{font-size:12.5px;color:var(--sM)}
.sc-wk{display:flex;align-items:center;gap:2px;background:var(--sF);border-radius:999px;padding:2px}
.sc-wk b{font-size:13px;font-weight:800;min-width:50px;text-align:center}
#scBox .sc-wk button{width:30px;height:28px;border-radius:999px;display:grid;place-items:center;color:var(--sM)}
#scBox .sc-wk svg{width:15px;height:15px;stroke-width:2.4}
.sc-days{display:flex;gap:6px;margin-bottom:10px}
#scBox .sc-days button{flex:1;border:1px solid var(--sL);background:var(--sF);border-radius:12px;padding:8px 0;font-size:12.5px;font-weight:600;color:var(--sM);display:flex;justify-content:center;align-items:baseline;gap:1px;position:relative;white-space:nowrap}
#scBox .sc-days button b{font-size:15.5px;font-weight:800;color:var(--text)}
#scBox .sc-days button.td::after{top:4px;right:5px}
#scBox .sc-days button.no{opacity:.42}
#scBox .sc-days button.td::after{content:'';position:absolute;top:5px;right:7px;width:5px;height:5px;border-radius:50%;background:#f08a24}
#scBox .sc-days button.on{background:color-mix(in srgb,#f6a04d 18%,var(--panel));border-color:#f6b26b;color:color-mix(in srgb,#c2620d 80%,var(--text))}
#scBox .sc-days button.on b{color:color-mix(in srgb,#c2620d 85%,var(--text))}
.sc-msub{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--sM);font-weight:700;margin:2px 0 5px}
.sc-msub .kc{margin-left:auto;padding:2px 9px;border-radius:999px;background:color-mix(in srgb,#f6a04d 16%,var(--panel));color:color-mix(in srgb,#c2620d 80%,var(--text));font-size:12px;font-weight:800}
.sc-menu{font-size:15.5px;font-weight:700;line-height:1.6}
#scBox .sc-mph{display:block;width:100%;padding:0;border:0;background:var(--sF);border-radius:14px;overflow:hidden;margin:2px 0 10px;position:relative}
#scBox .sc-mph img{display:block;width:100%;height:170px;object-fit:cover}
#scBox .sc-mph.big img{height:auto;object-fit:contain}
#scBox .sc-mph span{position:absolute;left:8px;bottom:8px;padding:3px 9px;border-radius:999px;background:rgba(0,0,0,.55);color:#fff;font-size:11.5px;font-weight:700}
.sc-menu span{white-space:nowrap}.sc-menu i{font-style:normal;color:color-mix(in srgb,#f08a24 70%,transparent);margin:0 5px;font-weight:900}
.sc-alg{margin-top:6px;font-size:12px;color:var(--sM);line-height:1.5}
.sc-none{padding:14px 4px;text-align:center;color:var(--sM);font-size:14px;font-weight:600}.sc-none small{display:inline-block;margin-top:3px;font-size:12.5px;font-weight:500}
.sc-ev{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--sL)}
.sc-ev:last-of-type{border-bottom:0}
.sc-ev .dt{flex:none;width:54px;text-align:center;border-radius:12px;padding:4px 0;background:color-mix(in srgb,#8a7cf6 12%,var(--panel));font-size:11.5px;color:var(--sM);font-weight:700}
.sc-ev .dt b{display:block;font-size:16px;color:var(--text);line-height:1.2}
.sc-ev .tx{flex:1;min-width:0}.sc-ev .tx b{font-size:15px;display:block;font-weight:800}.sc-ev .tx small{font-size:12.5px;color:var(--sM)}
.sc-ev .dd{flex:none;font-size:12.5px;font-weight:900;color:color-mix(in srgb,var(--sA) 85%,var(--text));background:color-mix(in srgb,var(--sA) 13%,var(--panel));border-radius:999px;padding:3px 9px}
.sc-ev .dd.now{background:var(--sA);color:#fff}
.sc-ev .dd.ps{background:var(--sF);color:var(--sM);font-weight:700}.sc-ev.past .tx b,.sc-ev.past .dt b{opacity:.65}
.sc-evl{margin:12px 0 2px;padding-top:10px;border-top:1px dashed var(--sL);font-size:12.5px;font-weight:800;color:var(--sM)}
.sc-ev.hol .dt{background:color-mix(in srgb,#f0506a 14%,var(--panel))}.sc-ev.hol .dt b{color:#e0435c}
.sc-ev.vac .dt{background:color-mix(in srgb,#3d93e6 14%,var(--panel))}.sc-ev.vac .dt b{color:#2b84dc}
#scBox .sc-more{display:flex;align-items:center;justify-content:center;gap:4px;width:100%;height:38px;margin-top:8px;border-radius:12px;background:var(--sF);font-size:13.5px;font-weight:800;color:var(--sM)}
#scBox .sc-more svg{width:15px;height:15px}#scBox .sc-more.up svg{transform:rotate(180deg)}
#scBox .sc-sel{display:flex;align-items:center;gap:3px;height:32px;padding:0 11px;border-radius:999px;font-size:13.5px;font-weight:800;color:color-mix(in srgb,#1f9d8f 85%,var(--text));background:color-mix(in srgb,#1f9d8f 14%,var(--panel))}
#scBox .sc-sel svg{width:14px;height:14px;stroke-width:2.4}
.sc-twk{display:flex;justify-content:center;margin:-2px 0 6px}
.sc-tt{width:100%;border-collapse:separate;border-spacing:3px;table-layout:fixed}
.sc-tt th{font-size:12px;color:var(--sM);font-weight:700;padding:0 0 4px;white-space:nowrap}.sc-tt th b{font-size:14px;color:var(--text)}
.sc-tt th.p{width:20px}.sc-tt th.on,.sc-tt th.on b{color:color-mix(in srgb,#1f9d8f 90%,var(--text))}
.sc-tt td{background:color-mix(in srgb,#1f9d8f 6%,var(--panel));border-radius:9px;text-align:center;font-size:13px;font-weight:700;padding:7px 1px;line-height:1.2;overflow-wrap:anywhere}
.sc-tt td.on{background:color-mix(in srgb,#1f9d8f 17%,var(--panel))}
.sc-tt td.p{background:none;color:var(--sM);font-size:11.5px;padding:0}
.sc-tt td.off{background:color-mix(in srgb,#f0506a 9%,var(--panel));color:#e0435c;font-size:12.5px;writing-mode:vertical-rl;letter-spacing:3px;vertical-align:middle}
.sc-tt td.e{background:var(--sF)}
.sc-nt{display:flex;align-items:center;gap:10px;padding:9px 2px;border-bottom:1px solid var(--sL)}
.sc-nt:last-of-type{border-bottom:0}
.sc-nt .tx{flex:1;min-width:0}.sc-nt .tx b{display:block;font-size:14.5px;font-weight:700;line-height:1.35}
.sc-nt .tx small{font-size:12px;color:var(--sM)}
.sc-nt .nw{display:inline-block;margin-left:5px;padding:0 6px;border-radius:6px;background:#f0506a;color:#fff;font-size:10.5px;font-weight:900;vertical-align:2px}
.sc-nt>svg{color:var(--sM);width:16px!important;height:16px!important}
.sc-nums{display:flex;gap:8px}.sc-nums div{flex:1;background:color-mix(in srgb,#e0457b 9%,var(--panel));border-radius:14px;padding:9px 0;text-align:center}
.sc-nums b{display:block;font-size:22px;font-weight:900;color:color-mix(in srgb,#c2386b 85%,var(--text))}.sc-nums small{font-size:12px;color:var(--sM)}
.sc-bar{display:flex;gap:3px;margin-top:9px;border-radius:10px;overflow:hidden}
.sc-bar span{color:#fff;font-size:12.5px;font-weight:800;padding:5px 8px;white-space:nowrap;overflow:hidden;min-width:0}
.sc-note{font-size:12.5px;color:var(--sM);margin-top:9px;line-height:1.5}
#scBox .sc-lnk{display:flex;align-items:center;justify-content:center;gap:5px;width:100%;height:40px;margin-top:9px;border-radius:12px;font-size:14px;font-weight:800;background:color-mix(in srgb,#e0457b 10%,var(--panel));color:color-mix(in srgb,#c2386b 85%,var(--text))}
#scBox .sc-lnk svg{width:16px;height:16px}
#scBox .sc-lnk.or{background:color-mix(in srgb,#f08a24 12%,var(--panel));color:color-mix(in srgb,#c2620d 85%,var(--text))}
#scBox .sc-lnk.bl{background:color-mix(in srgb,#3d7be6 11%,var(--panel));color:color-mix(in srgb,#2b63c4 85%,var(--text))}
.sc-ecc{display:flex;flex-direction:column;gap:6px}
.sc-ecc div{display:flex;justify-content:space-between;align-items:center;background:color-mix(in srgb,#f08a24 10%,var(--panel));border-radius:12px;padding:10px 12px;font-size:15px;font-weight:700}
.sc-ecc span{font-weight:900;color:color-mix(in srgb,#c2620d 85%,var(--text))}
.sc-ecc .off{background:var(--sF)}.sc-ecc .off span{color:var(--sM);font-weight:700;font-size:13px}
.sc-stu{display:flex;align-items:center;justify-content:center;gap:6px;font-size:14.5px;font-weight:700;color:var(--sM);background:color-mix(in srgb,#8a7cf6 10%,var(--panel))}
.sc-stu b{color:var(--text);font-weight:900}
.sc-wait{display:flex;align-items:center;gap:8px;justify-content:center;padding:16px 0;color:var(--sM);font-size:13.5px}
.sc-wait i{width:15px;height:15px;border-radius:50%;border:2.5px solid var(--sL);border-top-color:var(--sA);animation:scSp .8s linear infinite}
@keyframes scSp{to{transform:rotate(360deg)}}
.sc-bad{display:flex;align-items:center;justify-content:center;gap:10px;padding:12px 0;color:var(--sM);font-size:13.5px}
#scBox .sc-bad button{height:30px;padding:0 12px;border-radius:999px;background:var(--sF);font-weight:800;color:var(--text)}
#scBox .sc-pick{display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 0 4px;color:var(--sM);font-size:14px}
#scBox .sc-pick button{height:40px;padding:0 18px;border-radius:12px;background:color-mix(in srgb,#1f9d8f 15%,var(--panel));color:color-mix(in srgb,#1f9d8f 85%,var(--text));font-weight:900}
.sc-shbg{position:fixed;inset:0;z-index:60;background:rgba(15,15,30,.42);display:flex;align-items:flex-end;justify-content:center}
.sc-sh{width:100%;max-width:560px;max-height:82vh;overflow-y:auto;background:var(--panel);color:var(--text);border-radius:22px 22px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom));word-break:keep-all}
.sc-sh h4{margin:0 0 12px;font-size:17px;font-weight:900;display:flex;align-items:center;justify-content:space-between}
.sc-sh button{border:0;background:none;padding:0;margin:0;font:inherit;color:inherit;cursor:pointer}
.sc-sh svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.sc-sh .x{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--text) 6%,var(--panel))}
.sc-sh .lb{font-size:13px;font-weight:800;color:color-mix(in srgb,var(--text) 58%,transparent);margin:12px 0 7px}
.sc-sh .gr{display:flex;flex-wrap:wrap;gap:7px}
.sc-sh .gr button{min-width:58px;height:40px;padding:0 12px;border-radius:12px;background:color-mix(in srgb,var(--text) 5%,var(--panel));font-size:15px;font-weight:800}
.sc-sh .gr button.on{background:#1f9d8f;color:#fff}
.sc-sh .q{display:flex;gap:8px}
.sc-sh .q input{flex:1;min-width:0;height:44px;border-radius:12px;border:1.5px solid color-mix(in srgb,var(--text) 15%,transparent);background:var(--panel);color:var(--text);padding:0 12px;font-size:16px;font-family:inherit}
.sc-sh .q button{width:52px;height:44px;border-radius:12px;background:#6c5ce7;color:#fff;display:grid;place-items:center}
.sc-sh .rs button,.sc-sh .my>div{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:10px 4px;border-bottom:1px solid color-mix(in srgb,var(--text) 9%,transparent)}
.sc-sh .rs b,.sc-sh .my b{display:block;font-size:15px;font-weight:800}.sc-sh .rs small,.sc-sh .my small{font-size:12.5px;color:color-mix(in srgb,var(--text) 58%,transparent)}
.sc-sh .rs span,.sc-sh .my span{flex:1;min-width:0}
.sc-sh .rs em{font-style:normal;font-size:12px;font-weight:800;color:#6c5ce7;flex:none}
.sc-sh .my .rm{flex:none;height:32px;padding:0 12px;border-radius:999px;background:color-mix(in srgb,#f0506a 12%,var(--panel));color:#e0435c;font-size:13px;font-weight:800}
.sc-sh .msg{padding:14px 0;text-align:center;color:color-mix(in srgb,var(--text) 58%,transparent);font-size:14px}`;
    document.head.appendChild(s);
  }

  /* ---------- 부분마다 ---------- */
  function heroH(s) {
    const tel = String(s.tel || '').replace(/[^\d]/g, '');
    return `<div class="sc-card sc-hero"><h3>${esc(s.n)}</h3><div class="ad">${esc(shortAd(s.ad))}${s.f || s.k ? ` · ${esc([s.f, s.k].filter(Boolean).join(' '))}` : ''}</div>
      <div class="sc-acts">${tel ? `<a href="tel:${tel}">${svg(I.tel)}전화</a>` : ''}${s.hp ? `<a href="${esc(s.hp)}" target="_blank" rel="noopener">${svg(I.web)}홈페이지</a>` : ''}<button data-sc="go">${svg(I.go)}길안내</button></div></div>`;
  }
  const evName = e => e.replace(/\s*,\s*/g, ' · ');
  function weekEv(s, wk) { /* 그 주 학사일정: 수업 없는 날 이름 붙이기 */
    const x = need(`ew|${sid(s)}|${ymd(wk[0])}`, () => neis('SchoolSchedule', `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&AA_FROM_YMD=${ymd(wk[0])}&AA_TO_YMD=${ymd(wk[4])}`));
    const o = {}; (x.v || []).forEach(r => { if (r.EVENT_NM && !/토요휴업/.test(r.EVENT_NM)) (o[r.AA_YMD] = o[r.AA_YMD] || []).push(r.EVENT_NM.trim()); });
    return o;
  }
  function mealH(s, lk) {
    const wk = weekOf(st.mw), key = `m|${sid(s)}|${ymd(wk[0])}`, td = ymd(day0());
    const x = need(key, () => neis('mealServiceDietInfo', `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&MLSV_FROM_YMD=${ymd(wk[0])}&MLSV_TO_YMD=${ymd(wk[4])}`));
    const head = ttl(I.meal, '#f08a24', '급식', wkNav('mw', st.mw, wk));
    if (x.ld) return `<div class="sc-card">${head}${wait()}</div>`;
    if (x.err) return `<div class="sc-card">${head}${bad(x.err, key)}</div>`;
    const by = {}; x.v.forEach(r => (by[r.MLSV_YMD] = by[r.MLSV_YMD] || []).push(r));
    let sel = wk.some(d => ymd(d) === st.md) ? st.md : '';
    if (!sel) sel = wk.some(d => ymd(d) === td) ? td : (wk.find(d => by[ymd(d)]) ? ymd(wk.find(d => by[ymd(d)])) : ymd(wk[0]));
    const days = `<div class="sc-days">${wk.map(d => { const k = ymd(d); return `<button data-sc="md" data-d="${k}" class="${k === sel ? 'on' : ''}${by[k] ? '' : ' no'}${k === td ? ' td' : ''}"><b>${d.getDate()}</b>(${W[d.getDay()]})</button>`; }).join('')}</div>`;
    const rows = by[sel], sd = pd(sel);
    const evs = a => [...new Set(a.flatMap(e => e.split(/\s*,\s*/)))].join(' · ');
    if (!x.v.length) {
      const ev = weekEv(s, wk), nm = evs(Object.values(ev).flat()), off = Object.keys(ev).length >= 5 && Object.values(ev).every(a => a.some(e => /방학|휴업|공휴|재량/.test(e)));
      const msg = st.mw > 0 && !off ? '급식표가 아직 올라오지 않았어요' : '이 주는 급식이 없어요';
      return `<div class="sc-card">${head}${days}<div class="sc-none">${msg}${nm ? `<br><small>${esc(nm)}</small>` : ''}</div></div>`;
    }
    if (!rows) { const ev = weekEv(s, wk)[sel]; return `<div class="sc-card">${head}${days}<div class="sc-none">${mdw(sd)} 급식이 없어요${ev ? ` (${esc(evs(ev))})` : ''}</div></div>`; }
    /* (1210-625) 급식 사진: 학교 홈페이지 이달의 식단 (사진 올린 날만) */
    const fm = lk && lk.v && lk.v.fm, ph = fm ? need(`p|${sid(s)}|${ymd(wk[0])}`, () => photos(fm, wk[0])) : null;
    const body = rows.map(r => {
      const al = new Set();
      const items = String(r.DDISH_NM || '').split(/<br\s*\/?>/i).map(t => t.trim()).filter(Boolean).map(t => {
        const m = t.match(/^(.*?)\s*\(([\d.\s]+)\)\s*$/); if (m) m[2].split('.').forEach(n => { n = +n; if (n > 0 && n < ALG.length) al.add(n); });
        return (m ? m[1] : t).replace(/[*#@&]+$/, '').trim();
      });
      const pu = ph && ph.v && (ph.v[`${sel}|${(r.MMEAL_SC_NM || '').trim()}`] || (rows.length === 1 && Object.entries(ph.v).find(([k2]) => k2.startsWith(sel + '|')) || [])[1]);
      return `${pu ? `<button class="sc-mph${st.phBig ? ' big' : ''}" data-sc="ph"><img src="${esc(pu)}" alt="${esc(mdw(sd))} 급식 사진" loading="lazy" onerror="this.parentNode.remove()"><span>${st.phBig ? '사진 접기' : '급식 사진'}</span></button>` : ''}<div class="sc-msub">${mdw(sd)} ${esc(r.MMEAL_SC_NM || '')}${sel === td ? ' · 오늘' : ''}${r.CAL_INFO ? `<span class="kc">${esc(String(r.CAL_INFO).replace(/\s*kcal/i, 'kcal'))}</span>` : ''}</div>
        <div class="sc-menu">${items.map(t => `<span>${esc(t)}</span>`).join('<i>·</i>')}</div>
        ${al.size ? `<div class="sc-alg">알레르기: ${[...al].sort((a, b) => a - b).map(n => ALG[n]).join(' · ')}</div>` : ''}`;
    }).join('<div style="height:10px"></div>');
    return `<div class="sc-card">${head}${days}${body}</div>`;
  }
  function evMerge(rows) {
    const H = rows.filter(r => r.EVENT_NM && !/토요휴업/.test(r.EVENT_NM)).map(r => ({ d: r.AA_YMD, e: r.EVENT_NM.trim(), k: r.SBTR_DD_SC_NM || '' })).sort((a, b) => a.d.localeCompare(b.d));
    const R2 = [];
    for (const h of H) {
      const d = pd(h.d), l = [...R2].reverse().find(q => q.e === h.e);
      if (l && d - l.to <= 864e5 * 3) { if (d > l.to) l.to = d; continue; }
      R2.push({ e: h.e, k: h.k, fr: d, to: d });
    }
    return R2.filter(r => !R2.some(q => q !== r && +q.fr === +r.fr && q.e.length > r.e.length && q.e.split(/\s*,\s*/).includes(r.e)));
  }
  function evH(s) {
    const t = day0(), key = `e|${sid(s)}|${ymd(t)}`;
    const x = need(key, () => neis('SchoolSchedule', `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&AA_FROM_YMD=${ymd(t)}&AA_TO_YMD=${ymd(addD(t, 240))}`));
    const head = ttl(I.cal, '#6c5ce7', '학사일정', '<small>다가오는 일정</small>');
    if (x.ld) return `<div class="sc-card">${head}${wait()}</div>`;
    if (x.err) return `<div class="sc-card">${head}${bad(x.err, key)}</div>`;
    const all = evMerge(x.v), N = st.evAll ? 20 : 5;
    const one = (r, past) => {
      const dd = Math.round((r.fr - t) / 864e5), cls = (r.k === '공휴일' ? 'hol' : /방학/.test(r.e) ? 'vac' : '') + (past ? ' past' : '');
      const rng = +r.to !== +r.fr ? `${mdw(r.fr)} ~ ${mdw(r.to)} · ${Math.round((r.to - r.fr) / 864e5) + 1}일` : `${mdw(r.fr)}${r.k && r.k !== '해당없음' ? ' · ' + esc(r.k) : ''}`;
      const tag = past ? `<span class="dd ps">${Math.round((t - r.to) / 864e5)}일 전</span>` : `<span class="dd${dd <= 0 ? ' now' : ''}">${dd <= 0 ? '오늘' : 'D-' + dd}</span>`;
      return `<div class="sc-ev ${cls}"><div class="dt">${r.fr.getMonth() + 1}월<b>${r.fr.getDate()}</b></div><div class="tx"><b>${esc(evName(r.e))}</b><small>${rng}</small></div>${tag}</div>`;
    };
    const rows = all.length ? all.slice(0, N).map(r => one(r)).join('') : '<div class="sc-none">다가오는 일정이 없어요</div>';
    /* 더 보기: 다가오는 일정을 더 · 이번 학년도 지난 일정도 (가까운 것부터) */
    let past = '';
    if (st.evAll) {
      const a0 = new Date(ayOf(t), 2, 1), pk = `ep|${sid(s)}|${ymd(t)}`;
      const y = need(pk, () => neis('SchoolSchedule', `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&AA_FROM_YMD=${ymd(a0)}&AA_TO_YMD=${ymd(addD(t, -1))}`));
      past = `<div class="sc-evl">지난 일정</div>` + (y.ld ? wait() : y.err ? bad(y.err, pk) : (() => { const P = evMerge(y.v).reverse().slice(0, 15); return P.length ? P.map(r => one(r, 1)).join('') : '<div class="sc-none">지난 일정이 없어요</div>'; })());
    }
    const more = `<button class="sc-more${st.evAll ? ' up' : ''}" data-sc="evAll">${st.evAll ? '접기' : '더 보기'}${svg(I.down)}</button>`;
    return `<div class="sc-card">${head}${rows}${past}${more}</div>`;
  }
  const subj = t => String(t || '').replace(/^[-*\s]+/, '').replace('자율·자치활동', '자율').replace('자율활동', '자율').replace('동아리활동', '동아리').replace('봉사활동', '봉사').replace('진로활동', '진로').replace(/창의적\s*체험활동/, '창체').trim();
  function ttH(s) {
    const svc = TTS[s.k] || 'elsTimetable', wk = weekOf(st.tw), td = ymd(day0());
    const right = `<button class="sc-sel" data-sc="cls">${s.g ? `${s.g}학년 ${esc(s.c)}반` : '학년·반'}${svg(I.down)}</button>`;
    const head = ttl(I.tt, '#1f9d8f', '시간표', right);
    if (!s.g) return `<div class="sc-card">${head}<div class="sc-pick">학년과 반을 한 번 고르면 다음부터 바로 보여요<button data-sc="cls">학년·반 고르기</button></div></div>`;
    const key = `t|${sid(s)}|${s.g}|${s.c}|${ymd(wk[0])}`;
    const x = need(key, () => neis(svc, `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&GRADE=${s.g}&CLASS_NM=${encodeURIComponent(s.c)}&TI_FROM_YMD=${ymd(wk[0])}&TI_TO_YMD=${ymd(wk[4])}`));
    const nav = `<div class="sc-twk">${wkNav('tw', st.tw, wk)}</div>`;
    if (x.ld) return `<div class="sc-card">${head}${nav}${wait()}</div>`;
    if (x.err) return `<div class="sc-card">${head}${nav}${bad(x.err, key)}</div>`;
    const g = {}; x.v.forEach(r => { const t = subj(r.ITRT_CNTNT); if (!t) return; const d = r.ALL_TI_YMD, p = +r.PERIO; (g[d] = g[d] || {}); if (!g[d][p]) g[d][p] = t; });
    const P = [...new Set(Object.values(g).flatMap(o => Object.keys(o).map(Number)))].sort((a, b) => a - b);
    const ev = weekEv(s, wk);
    if (!P.length) { const nm = [...new Set(Object.values(ev).flat().flatMap(e => e.split(/\s*,\s*/)))].join(' · '); return `<div class="sc-card">${head}${nav}<div class="sc-none">${st.tw > 0 && !nm ? '시간표가 아직 올라오지 않았어요' : '이 주는 수업이 없어요'}${nm ? `<br><small>${esc(nm)}</small>` : ''}</div></div>`; }
    let h = `<tr><th class="p"></th>${wk.map(d => `<th class="${ymd(d) === td ? 'on' : ''}"><b>${d.getDate()}</b>(${W[d.getDay()]})</th>`).join('')}</tr>`;
    P.forEach((p, pi) => {
      h += `<tr><td class="p">${p}</td>` + wk.map(d => {
        const k = ymd(d);
        if (!g[k]) return pi === 0 ? `<td class="off" rowspan="${P.length}">${esc(((ev[k] || [])[0] || '쉬는 날').replace(/\s*,.*$/, '').slice(0, 8))}</td>` : '';
        const t = g[k][p]; return `<td class="${t ? (k === td ? 'on' : '') : 'e'}">${esc(t || '')}</td>`;
      }).join('') + '</tr>';
    });
    return `<div class="sc-card">${head}${nav}<table class="sc-tt">${h}</table></div>`;
  }
  function ntH(s, lk) {
    const head = ttl(I.nt, '#3d7be6', '가정통신문', '<small>학교 홈페이지</small>');
    const open = (u, t) => `<a class="sc-lnk bl" href="${esc(u)}" target="_blank" rel="noopener">${svg(I.out)}${t}</a>`;
    if (lk.ld) return `<div class="sc-card">${head}${wait('홈페이지에서 받는 중…')}</div>`;
    if (lk.err || !lk.v.nt) {
      const nosc = lk.err === 'nosc';
      const msg = lk.err && !nosc ? bad(lk.err, `l|${sid(s)}`) : `<div class="sc-note">${nosc ? '중계 서버에 학교 홈페이지 길(/sc)이 아직 없어요. Cloudflare 코드를 바꾸면 여기에 목록이 나와요' : '이 학교 홈페이지에서 가정통신문 게시판을 찾지 못했어요'}</div>`;
      return `<div class="sc-card">${head}${msg}${open((lk.v && lk.v.home) || s.hp, '홈페이지에서 보기')}</div>`;
    }
    const key = `n|${sid(s)}`, x = need(key, () => board(lk.v.nt));
    if (x.ld) return `<div class="sc-card">${head}${wait('가정통신문 받는 중…')}</div>`;
    if (x.err || !x.v.length) return `<div class="sc-card">${head}${x.err ? bad(x.err, key) : '<div class="sc-none">글을 읽지 못했어요</div>'}${open(lk.v.nt, '홈페이지 게시판 열기')}</div>`;
    const t = day0(), N = st.ntAll ? 15 : 5;
    const rows = x.v.slice(0, N).map(n => `<a class="sc-nt" href="${esc(n.u)}" target="_blank" rel="noopener"><span class="tx"><b>${esc(n.t)}${n.nw || (n.d && t - n.d <= 2 * 864e5) ? '<span class="nw">새 글</span>' : ''}</b><small>${n.d ? `${n.d.getFullYear() !== t.getFullYear() ? n.d.getFullYear() + '. ' : ''}${mdw(n.d)}` : ''}</small></span>${svg(I.right)}</a>`).join('');
    const more = x.v.length > 5 ? `<button class="sc-more${st.ntAll ? ' up' : ''}" data-sc="ntAll">${st.ntAll ? '접기' : '더 보기'}${svg(I.down)}</button>` : '';
    return `<div class="sc-card">${head}${rows}${more}${open(lk.v.nt, '게시판 전체 보기')}</div>`;
  }
  function infoH(s, lk) {
    const ix = info(), L2 = lk.v || {};
    if (ix.ld) return '';
    let d = ix.v && ix.v[sid(s)], y = null;
    if (!d) { y = need(`si|${sid(s)}`, () => siFetch(s)); d = y.v; }
    const yr = d ? `<small>${d.yr} 학교알리미</small>` : '';
    const lnk = (u, t, c) => u ? `<a class="sc-lnk${c ? ' ' + c : ''}" href="${esc(u)}" target="_blank" rel="noopener">${svg(I.out)}${t}</a>` : '';
    if (!d && y && y.ld) return `<div class="sc-card">${ttl(I.star, '#e0457b', '방과후학교 · 돌봄교실')}${wait('학교알리미에서 받는 중…')}</div>`;
    if (!d) return `<div class="sc-card">${ttl(I.star, '#e0457b', '방과후학교 · 돌봄교실')}${bad((y && y.err) || '받지 못했어요', `si|${sid(s)}`)}${lnk(L2.ah, '홈페이지 방과후 안내')}${lnk(L2.dl, '홈페이지 돌봄 안내', 'or')}${!L2.ah && !L2.dl ? lnk(s.hp, '홈페이지 열기') : ''}</div>`;
    const a = d.asl || {}, e = d.ecc || {}, u = d.stu || {};
    const pc = a.curr || 0, ps = a.spabl || 0;
    const asl = !a.pgm ? `<div class="sc-card">${ttl(I.star, '#e0457b', '방과후학교', yr)}<div class="sc-none">학교알리미에 공시된 방과후 프로그램이 없어요</div>${lnk(L2.ah || s.hp, L2.ah ? '홈페이지 방과후 안내' : '홈페이지 열기')}</div>` : `<div class="sc-card">${ttl(I.star, '#e0457b', '방과후학교', yr)}
      <div class="sc-nums"><div><b>${a.pgm || 0}</b><small>프로그램</small></div><div><b>${a.stu || 0}</b><small>참여 학생</small></div><div><b>${a.reg || 0}</b><small>수강 신청</small></div></div>
      ${pc + ps ? `<div class="sc-bar">${pc ? `<span style="flex:${pc} 1 0;background:#7c6cf0">교과 ${pc}</span>` : ''}${ps ? `<span style="flex:${ps} 1 0;background:#ee8fb0">특기·적성 ${ps}</span>` : ''}</div>` : ''}
      <div class="sc-note">프로그램 이름·요일·시간은 학교알리미에 없어서 홈페이지 안내로 바로 가요</div>${lnk(L2.ah || s.hp, L2.ah ? '홈페이지 방과후 안내' : '홈페이지 열기')}</div>`;
    const row = (nm, v, v0) => { const on = v && v[0] > 0; return `<div class="${on ? '' : 'off'}"><b>${nm}</b><span>${on ? `${v[0]}실 · ${v[1]}명` : `없음${v0 && v0[0] > 0 ? ` (작년 ${v0[0]}실 · ${v0[1]}명)` : ''}`}</span></div>`; };
    const ecc = s.k !== '초등학교' && !(e.pm && e.pm[0]) && !(e.link && e.link[0]) ? '' : `<div class="sc-card">${ttl(I.home, '#f08a24', '돌봄교실', yr)}<div class="sc-ecc">${row('오후돌봄', e.pm)}${row('방과후 연계형', e.link)}${row('저녁돌봄', e.din, e.din0)}</div>${lnk(L2.dl, '홈페이지 돌봄 안내', 'or')}</div>`;
    const stu = u.all ? `<div class="sc-card sc-stu">${svg(I.ppl)}<span><b>학생 ${u.all}명</b> · ${u.cls}학급 · 교원 ${u.tch}명 <small>(학급당 ${Math.round(u.all / Math.max(1, u.cls))}명)</small></span></div>` : '';
    return asl + ecc + stu;
  }

  function paint() {
    const B = box(); if (!B || B.hidden) return;
    let M = B.querySelector('.sc-in'); if (!M) { B.innerHTML = '<div class="sc-in"></div><div class="sc-shw"></div>'; M = B.querySelector('.sc-in'); }
    const l = list(), s = cur();
    const lk = s.hp ? need(`l|${sid(s)}`, () => links(s)) : { v: {} };
    M.innerHTML = `<div class="sc-hd"><button class="sc-hb" data-sc="back">← 편의</button><h2>학교</h2></div>
      <div class="sc-chips">${l.map(x => `<button class="sc-chip${sid(x) === sid(s) ? ' on' : ''}" data-sc="pick" data-id="${esc(sid(x))}">${esc(short(x.n))}</button>`).join('')}<button class="sc-chip" data-sc="add">${svg(I.plus)}학교 추가</button></div>
      ${heroH(s)}${mealH(s, lk)}${evH(s)}${ttH(s)}${s.hp ? ntH(s, lk) : ''}${infoH(s, lk)}`;
  }

  /* ---------- 아래에서 올라오는 창 ---------- */
  function shPaint() {
    const B = box(), W2 = B && B.querySelector('.sc-shw'); if (!W2) return;
    if (!st.sh) { W2.innerHTML = ''; return; }
    const s = cur();
    if (st.sh === 'cls') {
      const ay = ayOf(day0()), key = `c|${sid(s)}|${ay}`;
      const x = need(key, () => neis('classInfo', `ATPT_OFCDC_SC_CODE=${s.a}&SD_SCHUL_CODE=${s.s}&AY=${ay}`));
      let body;
      if (x.ld) body = '<div class="msg">반 목록 받는 중…</div>';
      else if (x.err) body = `<div class="msg">${esc(x.err)}</div>`;
      else {
        const G = {}; x.v.forEach(r => { const gg = +r.GRADE; if (!gg || !r.CLASS_NM) return; (G[gg] = G[gg] || []); if (!G[gg].includes(r.CLASS_NM)) G[gg].push(r.CLASS_NM); });
        const gs = Object.keys(G).map(Number).sort((a, b) => a - b);
        if (!gs.length) body = '<div class="msg">반 정보가 없어요</div>';
        else {
          const g = st.g && G[st.g] ? st.g : (s.g && G[s.g] ? s.g : gs[0]); st.g = g;
          const cs = G[g].slice().sort((a, b) => (+a || 0) - (+b || 0) || String(a).localeCompare(String(b)));
          body = `<div class="lb">학년</div><div class="gr">${gs.map(v => `<button data-sc="g" data-g="${v}" class="${v === g ? 'on' : ''}">${v}학년</button>`).join('')}</div>
            <div class="lb">반</div><div class="gr">${cs.map(c => `<button data-sc="c" data-c="${esc(c)}" class="${s.g === g && String(s.c) === String(c) ? 'on' : ''}">${esc(c)}반</button>`).join('')}</div>`;
        }
      }
      W2.innerHTML = `<div class="sc-shbg" data-sc="shx"><div class="sc-sh"><h4>${esc(short(s.n))} 학년·반<button class="x" data-sc="shx">${svg(I.x)}</button></h4>${body}</div></div>`;
      return;
    }
    if (st.sh === 'add') {
      const l = list();
      const old = W2.querySelector('.sc-q'), qv = old ? old.value : '';
      W2.innerHTML = `<div class="sc-shbg" data-sc="shx"><div class="sc-sh"><h4>학교 추가<button class="x" data-sc="shx">${svg(I.x)}</button></h4>
        <div class="q"><input class="sc-q" placeholder="학교 이름 (예: 선창초)" value="${esc(qv)}" enterkeyhint="search"><button data-sc="find" aria-label="찾기">${svg(I.srch)}</button></div>
        <div class="rs"></div>
        <div class="lb">내 학교 목록</div><div class="my">${l.map(x => `<div><span><b>${esc(x.n)}</b><small>${esc(shortAd(x.ad))}</small></span>${l.length > 1 ? `<button class="rm" data-sc="rm" data-id="${esc(sid(x))}">빼기</button>` : ''}</div>`).join('')}</div></div></div>`;
      rsPaint();
      const inp = W2.querySelector('.sc-q'); if (inp && !qv) setTimeout(() => inp.focus(), 50);
    }
  }
  let rs = { q: '', v: null, ld: 0, err: '' };
  function rsPaint() {
    const B = box(), el = B && B.querySelector('.sc-shw .rs'); if (!el) return;
    if (rs.ld) { el.innerHTML = '<div class="msg">찾는 중…</div>'; return; }
    if (rs.err) { el.innerHTML = `<div class="msg">${esc(rs.err)}</div>`; return; }
    if (!rs.v) { el.innerHTML = ''; return; }
    if (!rs.v.length) { el.innerHTML = '<div class="msg">찾은 학교가 없어요</div>'; return; }
    const have = new Set(list().map(sid));
    el.innerHTML = rs.v.slice(0, 30).map((r, i) => `<button data-sc="addr" data-i="${i}"><span><b>${esc(r.SCHUL_NM)}</b><small>${esc(shortAd(r.ORG_RDNMA || ''))} · ${esc(r.SCHUL_KND_SC_NM || '')}</small></span>${have.has(`${r.ATPT_OFCDC_SC_CODE}-${r.SD_SCHUL_CODE}`) ? '<em>있음</em>' : ''}</button>`).join('');
  }
  async function findSchool() {
    const B = box(), inp = B && B.querySelector('.sc-q'), q = inp ? inp.value.trim() : '';
    if (q.length < 2) { rs = { q, v: null, ld: 0, err: '두 글자 이상 넣어 주세요' }; rsPaint(); return; }
    if (inp) inp.blur();
    rs = { q, v: null, ld: 1, err: '' }; rsPaint();
    try { const v = await neis('schoolInfo', `SCHUL_NM=${encodeURIComponent(q)}`); if (rs.q === q) rs = { q, v, ld: 0, err: '' }; }
    catch (e) { if (rs.q === q) rs = { q, v: null, ld: 0, err: e.message || '찾지 못했어요' }; }
    rsPaint();
  }
  function shClose() { st.sh = ''; rs = { q: '', v: null, ld: 0, err: '' }; shPaint(); }

  async function goSchool(s) {
    let la = s.la, ln = s.ln;
    if (!la) { const ix = R.get('info'), d = ix && ix.v && ix.v[sid(s)]; if (d && d.lat) { la = d.lat; ln = d.lng; } }
    if (!la) {
      try {
        let r = await K.kk(`/v2/local/search/address.json?query=${encodeURIComponent(s.ad)}`), d = r && r.j && r.j.documents && r.j.documents[0];
        if (!d) { r = await K.kk(`/v2/local/search/keyword.json?query=${encodeURIComponent(s.n)}`); d = r && r.j && r.j.documents && r.j.documents[0]; }
        if (d) { la = +d.y; ln = +d.x; upd(s, { la, ln }); }
      } catch { }
    }
    if (!la) { K.toast('학교 위치를 찾지 못했어요'); return; }
    K.go({ q: s.n, lat: la, lng: ln });
  }

  function onClick(e) {
    const t = e.target.closest('[data-sc]'); if (!t) return;
    const k = t.dataset.sc, s = cur();
    if (k === 'shx') { if (t.classList.contains('sc-shbg') && e.target !== t) return; shClose(); return; }
    if (k === 'back') { K.back(); return; }
    if (k === 'pick') { store.set('sc.cur', t.dataset.id); st.mw = st.tw = 0; st.md = ''; st.evAll = st.ntAll = false; paint(); window.scrollTo(0, 0); return; }
    if (k === 'add') { st.sh = 'add'; shPaint(); return; }
    if (k === 'find') { findSchool(); return; }
    if (k === 'addr') {
      const r = rs.v && rs.v[+t.dataset.i]; if (!r) return;
      const o = { a: r.ATPT_OFCDC_SC_CODE, s: r.SD_SCHUL_CODE, n: r.SCHUL_NM, k: r.SCHUL_KND_SC_NM || '', f: r.FOND_SC_NM || '', ad: r.ORG_RDNMA || '', tel: r.ORG_TELNO || '', hp: /^https?:\/\//i.test(r.HMPG_ADRES || '') ? r.HMPG_ADRES.trim() : (r.HMPG_ADRES ? 'http://' + r.HMPG_ADRES.trim() : '') };
      const l = list(); if (!l.some(x => sid(x) === sid(o))) { l.push(o); saveL(l.slice(-10)); }
      store.set('sc.cur', sid(o)); st.mw = st.tw = 0; st.md = ''; shClose(); paint(); window.scrollTo(0, 0); K.toast(`${o.n}을(를) 넣었어요`); return;
    }
    if (k === 'rm') {
      const id = t.dataset.id, l = list().filter(x => sid(x) !== id); if (!l.length) return;
      K.ask({ title: '학교 빼기', text: '이 학교를 목록에서 뺄까요?', btns: [['no', '취소'], ['yes', '빼기', 1]] }).then(v => { if (v !== 'yes') return; saveL(l); if (store.str('sc.cur') === id) store.set('sc.cur', sid(l[0])); shPaint(); paint(); });
      return;
    }
    if (k === 'cls') { st.sh = 'cls'; st.g = s.g || 0; shPaint(); return; }
    if (k === 'g') { st.g = +t.dataset.g; shPaint(); return; }
    if (k === 'c') { upd(s, { g: st.g, c: t.dataset.c }); st.tw = 0; shClose(); paint(); return; }
    if (k === 'go') { goSchool(s); return; }
    if (k === 'md') { st.md = t.dataset.d; paint(); return; }
    if (k === 'mw-' || k === 'mw+') { st.mw = Math.max(-8, Math.min(8, st.mw + (k === 'mw+' ? 1 : -1))); st.md = ''; paint(); return; }
    if (k === 'tw-' || k === 'tw+') { st.tw = Math.max(-8, Math.min(8, st.tw + (k === 'tw+' ? 1 : -1))); paint(); return; }
    if (k === 'evAll') { st.evAll = !st.evAll; paint(); return; }
    if (k === 'ntAll') { st.ntAll = !st.ntAll; paint(); return; }
    if (k === 'ph') { st.phBig = !st.phBig; paint(); return; }
    if (k === 'retry') { const key = t.dataset.k; R.delete(key); for (const [u, c] of C) if (c) C.delete(u); paint(); }
  }
  function onKey(e) { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('sc-q')) { e.preventDefault(); findSchool(); } }

  let bound = false, shownAt = 0;
  window.scUI = {
    show() {
      const B = box(); if (!B) return; css();
      if (!bound) { B.addEventListener('click', onClick); B.addEventListener('keydown', onKey); bound = true; }
      /* 30분 넘게 지났으면 새로 받음 (오늘 날짜 · 새 글) */
      if (Date.now() - shownAt > 18e5) { for (const [k2, v] of R) if (k2 !== 'info' && !(v && v.ld)) R.delete(k2); C.clear(); }
      else for (const [k2, v] of R) if (v && v.err) R.delete(k2); /* (1210-625) 못 받은 것은 다시 들어올 때마다 새로 물음 (30분 기다리지 않음) */
      shownAt = Date.now(); paint(); shPaint();
    },
    back() { if (st.sh) { shClose(); return true; } return false; },
    hide() { if (st.sh) shClose(); }
  };
})();
