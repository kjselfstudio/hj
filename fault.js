// 편의 › 과실비율 계산기 (웹 1210-566): 손해보험협회 「자동차사고 과실비율 인정기준」 224가지 사고 유형
//   자료 = fault.json (2026-12-23 carcalc.manuz.com/accident/fault 에 실린 것 그대로 · 인정기준 확인일 2026-09-24)
//     유형마다 { title 제목, group 무리, chart 도표 번호, summary 설명, a · b 두 쪽이 한 일, ka · kb 자동차 · 보행자 · 자전거, base A 기본 과실, mods 사정, svg 그림 }
//   계산 = 그 사이트와 같음: A 과실 = 기본 + 체크한 사정의 delta (+면 A가 더, -면 B가 더) · 같은 쪽에 '중대한 과실'을 체크하면 그 쪽 '현저한 과실'은 안 셈 · 0~100
(() => {
  'use strict';
  if (window.frUI) return; // 두 번 불려도 누름이 두 번 걸리지 않게
  const K = window.frKit, { esc, store } = K, $ = (s, r) => (r || document).querySelector(s);
  const box = $('#frBox');
  const fr = { C: null, keys: [], v: 'home', g: -1, sub: '', q: '', k: '', from: 'home', on: new Set(), me: store.get('fr.me', 'A', v => v === 'A' || v === 'B'), y: {}, uid: 0 };
  // 큰 무리 (사이트의 15개 무리를 8개로 묶음) · 그림은 그 무리의 대표 유형
  const TOP = [
    ['신호 교차로', ['신호 교차로'], '녹색 · 황색 · 적색 · 좌회전 화살표 · 비보호', 'signal-green-vs-red'],
    ['신호 없는 교차로', ['신호 없는 교차로'], '먼저 들어간 차 · 대로와 소로 · 일시정지', ''],
    ['같은 방향', ['같은 방향'], '추돌 · 차로 변경 · 합류 · 끼어들기', 'lane-change'],
    ['중앙선 · 유턴', ['중앙선·유턴'], '중앙선 침범 · 유턴 · 맞은편 차', ''],
    ['주차장 · 회전교차로', ['주차장·기타'], '주차장 · 문 열림 · 회전교차로', ''],
    ['보행자', ['보행자 · 횡단보도 내', '보행자 · 횡단보도 부근', '보행자 · 횡단시설 부근', '보행자 · 횡단보도 없음', '보행자 · 기타'], '횡단보도 · 무단횡단 · 차도 보행', ''],
    ['자전거', ['자전거 · 교차로', '자전거 · 같은 방향', '자전거 · 마주보는 방향', '자전거 · 기타'], '교차로 · 같은 방향 · 자전거도로', ''],
    ['이륜차', ['이륜차 특수'], '오토바이 틈새 주행 · 보도 주행 · 문 열림', '']
  ];
  // 찾기: 흔히 쓰는 말을 자료에 있는 말로
  const SYN = { 차선: '차로', 깜빡이: '신호', 깜박이: '신호', 방향지시등: '신호', 오토바이: '이륜차', 바이크: '이륜차', 사람: '보행자', 인도: '보도', 로터리: '회전교차로', 끼어들기: '진로변경', 차로변경: '진로변경', 칼치기: '진로변경', 문열림: '문', 꼬리물기: '추돌', 뒤에서: '추돌', 박음: '추돌', 박았: '추돌', 좌회: '좌회전', 우회: '우회전' };
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="M15.500 15.500L20.500 20.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    go: '<path d="M9 5l7 7-7 7"/>', re: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300"/><path d="M19.500 4.500v4.500H15"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.500a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 4 18.500v-11A1.500 1.500 0 0 1 5.500 6H10"/>'
  };
  const ic = (k, w) => `<svg viewBox="0 0 24 24" width="${w || 22}" height="${w || 22}" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

  // ---------- 모양 ----------
  const css = document.createElement('style'); css.textContent = `
  .fr { --fa: #2a78d6; --fb: #eb6834; --fas: #e6f0fc; --fbs: #fdece5; --frc: #3b4cca; --sh: 0 1px 3px rgba(20,30,50,.12), 0 5px 16px rgba(20,30,50,.10);
    --verge: #eef0e8; --road: #d4d8cf; --paint: #ffffff; --yellow-line: #e2b100; --car-a: var(--fa); --car-b: var(--fb); --paper: #ffffff; --warn: #b45309; --line-2: #b9bfc6;
    margin: -12px -12px -24px; padding: 10px 12px calc(28px + env(safe-area-inset-bottom)); word-break: keep-all; min-height: calc(100vh - 60px); }
  :root[data-theme="dark"] .fr { --fa: #5aa2ff; --fb: #ff8a57; --fas: #172a44; --fbs: #3b2116; --frc: #8b96ff; --verge: #2a302b; --road: #4a5057; --paint: #d8dde2; --paper: #1b1f24; --warn: #f59e0b; --line-2: #6b737c; }
  @media (prefers-color-scheme: dark) { :root[data-theme="auto"] .fr { --fa: #5aa2ff; --fb: #ff8a57; --fas: #172a44; --fbs: #3b2116; --frc: #8b96ff; --verge: #2a302b; --road: #4a5057; --paint: #d8dde2; --paper: #1b1f24; --warn: #f59e0b; --line-2: #6b737c; } :root[data-theme="auto"] .fr .scene .walk { fill: #4b463d; } }
  .fr-hd { display: flex; gap: 8px; align-items: center; margin-bottom: 10px; } .fr-hd h2 { flex: 1; min-width: 0; margin: 0; font-size: 21px; font-weight: 900; letter-spacing: -.6px; line-height: 1.25; }
  .fr-hd h2 small { display: block; margin-top: 2px; font-size: 13px; font-weight: 700; color: var(--muted); letter-spacing: 0; }
  .fr .fr-ib { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border: 0; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); }
  .fr-fd { position: relative; margin-bottom: 14px; } .fr-fd input { width: 100%; box-sizing: border-box; height: 50px; padding: 0 46px 0 44px; border: 0; border-radius: 16px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; font-size: 16px; font-weight: 700; outline: none; }
  .fr-fd input:focus { box-shadow: 0 0 0 2px var(--frc); } .fr-fd > svg { position: absolute; left: 13px; top: 14px; color: var(--muted); pointer-events: none; }
  .fr-fd button { position: absolute; right: 5px; top: 5px; width: 40px; height: 40px; border: 0; border-radius: 12px; background: none; color: var(--muted); display: grid; place-items: center; }
  .fr-h3 { margin: 16px 2px 8px; font-size: 14.5px; font-weight: 900; color: var(--muted); letter-spacing: -.2px; }
  .fr-rc { display: flex; gap: 7px; overflow-x: auto; padding: 2px 2px 6px; margin: 0 -2px; scrollbar-width: none; } .fr-rc::-webkit-scrollbar { display: none; }
  .fr-rc button { flex: none; max-width: 200px; padding: 9px 13px; border: 0; border-radius: 13px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; font-size: 14px; font-weight: 800; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fr-gr { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .fr-tl { display: flex; flex-direction: column; gap: 0; padding: 0; border: 0; border-radius: 18px; overflow: hidden; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; text-align: left; }
  .fr-tl .fr-th { aspect-ratio: 16 / 9; overflow: hidden; background: var(--verge); } .fr-tl .fr-th svg { width: 100%; height: auto; display: block; margin-top: -22%; }
  .fr-tl b { display: flex; align-items: baseline; gap: 5px; padding: 9px 11px 0; font-size: 16px; font-weight: 900; letter-spacing: -.4px; } .fr-tl b i { font-style: normal; font-size: 12.5px; font-weight: 800; color: var(--muted); }
  .fr-tl small { padding: 3px 11px 11px; font-size: 12.5px; font-weight: 600; line-height: 1.35; color: var(--muted); }
  .fr-nt { margin: 18px 4px 0; font-size: 12.5px; line-height: 1.5; color: var(--muted); } .fr-nt a { color: inherit; font-weight: 800; }
  .fr-ch { display: flex; gap: 6px; overflow-x: auto; margin: 0 -12px 10px; padding: 2px 12px 4px; scrollbar-width: none; } .fr-ch::-webkit-scrollbar { display: none; }
  .fr-ch button { flex: none; height: 36px; padding: 0 13px; border: 0; border-radius: 18px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; font-size: 14px; font-weight: 800; }
  .fr-ch button.on { background: var(--frc); color: #fff; }
  .fr-ls { display: flex; flex-direction: column; gap: 9px; }
  .fr-it { display: flex; gap: 11px; align-items: center; width: 100%; padding: 9px 12px 9px 9px; border: 0; border-radius: 16px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; text-align: left; }
  .fr-it .fr-th { flex: none; width: 62px; height: 62px; border-radius: 12px; overflow: hidden; background: var(--verge); } .fr-it .fr-th svg { width: 100%; height: 100%; display: block; }
  .fr-it .fr-tx { flex: 1; min-width: 0; } .fr-it .fr-tx b { display: block; font-size: 15.5px; font-weight: 800; line-height: 1.3; letter-spacing: -.3px; }
  .fr-it .fr-tx small { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 600; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fr-pl { flex: none; display: flex; flex-direction: column; align-items: center; gap: 3px; } .fr-pl span { font-size: 15px; font-weight: 900; letter-spacing: -.3px; font-variant-numeric: tabular-nums; }
  .fr-pl .a { color: var(--fa); } .fr-pl .b { color: var(--fb); } .fr-pl i { display: flex; width: 50px; height: 5px; border-radius: 3px; overflow: hidden; background: var(--fb); } .fr-pl i u { display: block; background: var(--fa); }
  .fr-em { padding: 40px 16px; text-align: center; color: var(--muted); font-weight: 700; }
  .fr-sc { margin: 0 0 12px; padding: 12px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); }
  .fr-sc .fr-sv { max-width: 250px; margin: 0 auto; border-radius: 14px; overflow: hidden; }
  .fr .scene { width: 100%; height: auto; display: block; }
  .fr .scene .g { fill: var(--verge); } .fr .scene .r { fill: var(--road); } .fr .scene .lot { fill: var(--verge); stroke: var(--line-2); stroke-dasharray: 4 3; }
  .fr .scene .c { stroke: var(--yellow-line); stroke-width: 2; fill: none; } .fr .scene .l { stroke: var(--paint); stroke-width: 2; stroke-dasharray: 8 6; fill: none; }
  .fr .scene .pa, .fr .scene .pb { fill: none; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; } .fr .scene .pa { stroke: var(--car-a); } .fr .scene .pb { stroke: var(--car-b); stroke-dasharray: 7 4; }
  .fr .scene .ma { fill: var(--car-a); } .fr .scene .mb { fill: var(--car-b); } .fr .scene .ca circle { fill: var(--car-a); stroke: var(--paper); stroke-width: 2; } .fr .scene .cb circle { fill: var(--car-b); stroke: var(--paper); stroke-width: 2; }
  .fr .scene text { fill: #fff; font: 800 11px sans-serif; } .fr .scene .zebra { fill: var(--paint); } .fr .scene .walk { fill: #e7e2d6; } .fr .scene .curb { stroke: #9aa093; stroke-width: 3; }
  .fr .scene .bike { fill: #c9a98f; opacity: .6; } .fr .scene .hit { fill: none; stroke: var(--warn); stroke-width: 3; stroke-dasharray: 3 2; }
  :root[data-theme="dark"] .fr .scene .walk { fill: #4b463d; }
  .fr-lg { display: flex; flex-direction: column; gap: 5px; margin-top: 10px; font-size: 14px; font-weight: 700; } .fr-lg span { display: flex; gap: 7px; align-items: center; }
  .fr-lg i, .fr-me i, .fr-md h4 i { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: #fff; font-style: normal; font-size: 12px; font-weight: 900; } .fr .ia { background: var(--fa); } .fr .ib { background: var(--fb); }
  .fr-lg em { font-style: normal; color: var(--muted); font-weight: 700; }
  .fr-su { margin: 0 2px 4px; font-size: 15.5px; line-height: 1.55; font-weight: 600; }
  .fr-me { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .fr-me button { display: flex; gap: 8px; align-items: center; min-height: 54px; padding: 8px 11px; border: 2px solid transparent; border-radius: 15px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; font-size: 14px; font-weight: 800; text-align: left; line-height: 1.3; }
  .fr-me button small { display: block; font-size: 12px; font-weight: 700; color: var(--muted); }
  .fr-me button.on.a { border-color: var(--fa); background: var(--fas); } .fr-me button.on.b { border-color: var(--fb); background: var(--fbs); }
  .fr-md { display: flex; flex-direction: column; gap: 7px; }
  .fr-md h4 { display: flex; gap: 7px; align-items: center; margin: 10px 2px 1px; font-size: 14px; font-weight: 900; } .fr-md h4 i { width: 20px; height: 20px; font-size: 11px; }
  .fr-mo { display: flex; gap: 11px; align-items: center; width: 100%; min-height: 52px; padding: 8px 12px; border: 2px solid transparent; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; text-align: left; }
  .fr-mo .bx { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; border: 2px solid var(--line-2); color: transparent; }
  .fr-mo.on .bx { border-color: var(--frc); background: var(--frc); color: #fff; } .fr-mo.on { border-color: var(--frc); }
  .fr-mo .t { flex: 1; min-width: 0; font-size: 15px; font-weight: 700; line-height: 1.35; } .fr-mo .t small { display: block; font-size: 12px; font-weight: 700; color: var(--muted); }
  .fr-mo .d { flex: none; padding: 4px 8px; border-radius: 9px; font-size: 13px; font-weight: 900; white-space: nowrap; } .fr-mo .d.a { color: var(--fa); background: var(--fas); } .fr-mo .d.b { color: var(--fb); background: var(--fbs); }
  .fr-mo.off { opacity: .55; } .fr-mo.off .d { text-decoration: line-through; }
  .fr-rs { position: sticky; bottom: calc(8px + env(safe-area-inset-bottom)); z-index: 3; margin-top: 16px; padding: 13px 14px 12px; border-radius: 20px; background: var(--panel); box-shadow: 0 -2px 8px rgba(20,30,50,.08), 0 8px 26px rgba(20,30,50,.22); }
  .fr-rs .top { display: flex; align-items: flex-end; gap: 10px; } .fr-rs .my { flex: 1; min-width: 0; font-size: 14px; font-weight: 800; color: var(--muted); }
  .fr-rs .my b { display: block; font-size: 34px; font-weight: 900; letter-spacing: -1px; line-height: 1.05; color: var(--text); font-variant-numeric: tabular-nums; } .fr-rs .my b.a { color: var(--fa); } .fr-rs .my b.b { color: var(--fb); }
  .fr-rs .rt { text-align: right; font-size: 13px; font-weight: 800; color: var(--muted); } .fr-rs .rt b { display: block; font-size: 20px; font-weight: 900; color: var(--text); font-variant-numeric: tabular-nums; }
  .fr-br { display: flex; height: 28px; margin-top: 10px; border-radius: 10px; overflow: hidden; background: var(--line-2); }
  .fr-br span { display: flex; align-items: center; min-width: 0; overflow: hidden; color: #fff; font-size: 13.5px; font-weight: 900; white-space: nowrap; transition: flex-basis .25s ease; }
  .fr-br .a { background: var(--fa); padding-left: 9px; } .fr-br .b { background: var(--fb); justify-content: flex-end; padding-right: 9px; } .fr-br span[data-z] { padding: 0; }
  .fr-rs .nt { display: flex; gap: 8px; align-items: center; margin-top: 8px; font-size: 12.5px; font-weight: 700; color: var(--muted); } .fr-rs .nt span { flex: 1; min-width: 0; }
  .fr-rs .nt button { flex: none; display: flex; gap: 4px; align-items: center; height: 32px; padding: 0 10px; border: 0; border-radius: 10px; background: var(--bg); color: var(--text); font: inherit; font-size: 13px; font-weight: 800; }
  `; document.head.appendChild(css);

  // ---------- 자료 ----------
  let loading = null;
  function load() {
    if (fr.C) return Promise.resolve(fr.C);
    if (!loading) loading = fetch(`fault.json?v=${K.ver()}`, { cache: 'force-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(C => {
      fr.C = C; fr.keys = Object.keys(C);
      for (const k of fr.keys) { const c = C[k]; c.hay = nz([c.title, c.summary, c.a, c.b, c.group, c.chart, c.ka, c.kb, ...Object.values(c.mods || {}).map(m => m.label)].join(' ')); c.ht = nz(c.title + c.a + c.b); }
      return C;
    }).catch(e => { loading = null; throw e; });
    return loading;
  }
  const nz = s => String(s || '').toLowerCase().replace(/[\s·・,.()\-—_/:'"’]+/g, '');
  // 그림 안 이름(id)이 여러 그림에서 겹치지 않게
  const scn = (k, cls) => { const c = fr.C[k], u = ++fr.uid; return String(c.svg || '').replace(/(id="|url\(#)([\w-]+)/g, `$1$2-f${u}`).replace('<svg ', `<svg ${cls ? `class="scene ${cls}" ` : ''}`).replace('class="scene" class=', 'class='); };
  const topOf = g => TOP.findIndex(t => t[1].includes(g));
  const subNm = g => String(g).split(' · ').slice(1).join(' · ') || g;
  const kindIc = s => s === '자동차' ? '차' : s === '보행자' ? '보행자' : s === '자전거' ? '자전거' : s;
  // 과실 계산 (A 과실 %)
  function calc(c, on) {
    const sev = {}; for (const k of on) { const m = c.mods[k]; if (m && m.kind === 'severe') sev[m.party] = 1; }
    let a = +c.base || 0; for (const k of on) { const m = c.mods[k]; if (!m || (m.kind === 'notable' && sev[m.party])) continue; a += +m.delta || 0; }
    return Math.max(0, Math.min(100, a));
  }
  const pill = a => `<span class="fr-pl"><span><b class="a">${a}</b> : <b class="b">${100 - a}</b></span><i><u style="width:${a}%"></u></i></span>`;

  // ---------- 화면 ----------
  function hd(title, sub, back) { return `<div class="fr-hd"><button type="button" class="fr-ib" data-fr="${back || 'back'}" aria-label="뒤로">${ic('back')}</button><h2>${title}${sub ? `<small>${sub}</small>` : ''}</h2></div>`; }
  function item(k) {
    const c = fr.C[k];
    return `<button type="button" class="fr-it" data-fk="${esc(k)}"><span class="fr-th">${scn(k)}</span><span class="fr-tx"><b>${esc(c.title)}</b><small>A ${esc(c.a)} · B ${esc(c.b)}</small></span>${pill(c.base)}</button>`;
  }
  function find(q) {
    const T = nz(q).length ? String(q).trim().split(/\s+/).map(w => { const n = nz(w); for (const s in SYN) if (n.includes(s)) return nz(SYN[s]); return n; }).filter(Boolean) : [];
    if (!T.length) return [];
    const R = []; for (const k of fr.keys) { const c = fr.C[k]; if (T.every(t => c.hay.includes(t))) R.push([k, T.filter(t => c.ht.includes(t)).length]); }
    return R.sort((x, y) => y[1] - x[1]).map(x => x[0]);
  }
  function paintHome() {
    const rec = store.get('fr.rec', [], Array.isArray).filter(k => fr.C[k]).slice(0, 8);
    let x = hd('과실비율 계산기', '손해보험협회 인정기준 · 224가지 사고') + `<div class="fr-fd">${ic('find', 21)}<input id="frIn" type="search" enterkeyhint="search" autocomplete="off" placeholder="사고 찾기 · 예) 유턴, 차로 변경, 문 열림" value="${esc(fr.q)}"><button type="button" data-fr="qx" aria-label="지우기"${fr.q ? '' : ' hidden'}>${ic('x', 20)}</button></div><div id="frBody">`;
    x += homeBody(rec) + '</div>';
    box.innerHTML = x;
  }
  function homeBody(rec) {
    if (fr.q.trim()) {
      const R = find(fr.q);
      return R.length ? `<div class="fr-h3">찾은 사고 ${R.length}가지</div><div class="fr-ls">${R.slice(0, 60).map(item).join('')}</div>` : `<div class="fr-em">'${esc(fr.q.trim())}'에 맞는 사고가 없어요<br><small>다른 말로 찾거나 아래 사고 장소에서 골라 보세요</small></div>${tiles()}`;
    }
    rec = rec || store.get('fr.rec', [], Array.isArray).filter(k => fr.C[k]).slice(0, 8);
    return (rec.length ? `<div class="fr-h3">최근 본 사고</div><div class="fr-rc">${rec.map(k => `<button type="button" data-fk="${esc(k)}">${esc(fr.C[k].title)}</button>`).join('')}</div>` : '') + tiles()
      + `<p class="fr-nt">손해보험협회 「자동차사고 과실비율 인정기준」(2026-09-24 확인)을 줄인 것이에요. 실제 과실은 블랙박스 · 현장 사정과 보험사 · 분쟁심의위원회 판단에 따라 달라질 수 있어요. <a href="https://accident.knia.or.kr"${/Android/i.test(navigator.userAgent) ? '' : ' target="_blank" rel="noopener"'}>과실비율정보포털</a></p>`;
  }
  function tiles() {
    return `<div class="fr-h3">사고 장소</div><div class="fr-gr">${TOP.map((t, i) => {
      const K2 = fr.keys.filter(k => t[1].includes(fr.C[k].group)), rep = t[3] && fr.C[t[3]] ? t[3] : K2[0];
      return `<button type="button" class="fr-tl" data-fg="${i}"><span class="fr-th">${rep ? scn(rep) : ''}</span><b>${t[0]}<i>${K2.length}</i></b><small>${t[2]}</small></button>`;
    }).join('')}</div>`;
  }
  function paintList() {
    const t = TOP[fr.g]; if (!t) { fr.v = 'home'; paint(); return; }
    const subs = t[1].length > 1 ? t[1] : [];
    const L = fr.keys.filter(k => (fr.sub ? fr.C[k].group === fr.sub : t[1].includes(fr.C[k].group)));
    let x = hd(t[0], `${L.length}가지 · 눌러서 과실 계산`);
    if (subs.length) x += `<div class="fr-ch"><button type="button" data-fs=""${fr.sub ? '' : ' class="on"'}>전체</button>${subs.map(s => `<button type="button" data-fs="${esc(s)}"${fr.sub === s ? ' class="on"' : ''}>${esc(subNm(s))}</button>`).join('')}</div>`;
    x += `<div class="fr-ls">${L.map(item).join('')}</div>`;
    box.innerHTML = x;
  }
  function paintDt() {
    const c = fr.C[fr.k]; if (!c) { fr.v = fr.from; paint(); return; }
    const M = Object.entries(c.mods || {}), sev = {}; for (const k of fr.on) { const m = c.mods[k]; if (m && m.kind === 'severe') sev[m.party] = 1; }
    const side = p => M.filter(([, m]) => m.party === p);
    const mo = ([k, m]) => { const on = fr.on.has(k), off = on && m.kind === 'notable' && sev[m.party], d = +m.delta || 0, w = d > 0 ? 'a' : 'b';
      return `<button type="button" class="fr-mo${on ? ' on' : ''}${off ? ' off' : ''}" data-fm="${esc(k)}" aria-pressed="${on}"><span class="bx">${ic('ok', 18)}</span><span class="t">${esc(m.label)}${off ? '<small>중대한 과실과 같이 체크하면 빼고 계산해요</small>' : ''}</span>${d ? `<span class="d ${w}">${w.toUpperCase()} +${Math.abs(d)}</span>` : ''}</button>`; };
    let x = hd(esc(c.title), `${esc(c.group)} · 도표 ${esc(c.chart)}`);
    x += `<div class="fr-sc"><div class="fr-sv">${scn(fr.k)}</div><div class="fr-lg"><span><i class="ia">A</i>${esc(c.a)} <em>${esc(kindIc(c.ka))}</em></span><span><i class="ib">B</i>${esc(c.b)} <em>${esc(kindIc(c.kb))}</em></span></div></div>`;
    x += `<p class="fr-su">${esc(c.summary)}</p>`;
    x += `<div class="fr-h3">나는</div><div class="fr-me">${['A', 'B'].map(p => `<button type="button" class="${p.toLowerCase()}${fr.me === p ? ' on' : ''}" data-fme="${p}" aria-pressed="${fr.me === p}"><i class="i${p.toLowerCase()}">${p}</i><span>${esc(p === 'A' ? c.a : c.b)}<small>${esc(kindIc(p === 'A' ? c.ka : c.kb))}</small></span></button>`).join('')}</div>`;
    if (M.length) x += `<div class="fr-h3">해당하는 사정 <small style="font-weight:700">(블랙박스 · 현장으로 확인되는 것만)</small></div><div class="fr-md">${['A', 'B'].map(p => side(p).length ? `<h4><i class="i${p.toLowerCase()}">${p}</i>${esc(p === 'A' ? c.a : c.b)}</h4>${side(p).map(mo).join('')}` : '').join('')}</div>`;
    x += `<div class="fr-rs" id="frRs"></div>`;
    box.innerHTML = x; paintRs();
  }
  function paintRs() {
    const c = fr.C[fr.k], el = $('#frRs'); if (!c || !el) return;
    const a = calc(c, fr.on), b = 100 - a, my = fr.me === 'A' ? a : b, ch = fr.on.size > 0;
    el.innerHTML = `<div class="top"><div class="my">내 과실<b class="${fr.me.toLowerCase()}">${my}%</b></div><div class="rt">상대 과실<b>${100 - my}%</b></div></div>`
      + `<div class="fr-br"><span class="a" style="flex-basis:${a}%"${a < 12 ? ' data-z' : ''}>${a >= 12 ? `A ${a}` : ''}</span><span class="b" style="flex-basis:${b}%"${b < 12 ? ' data-z' : ''}>${b >= 12 ? `B ${b}` : ''}</span></div>`
      + `<div class="nt"><span>${ch ? `기본 ${c.base} : ${100 - c.base} → 사정 ${fr.on.size}개 반영` : `기본 과실 · 사정을 체크하면 바로 바뀌어요`}</span>${ch ? `<button type="button" data-fr="clr">${ic('re', 15)}체크 풀기</button>` : ''}</div>`;
  }
  function paint() {
    if (!fr.C) { box.innerHTML = hd('과실비율 계산기') + '<div class="fr-em">사고 자료 받는 중…</div>'; load().then(() => { if (K.on()) paint(); }).catch(() => { box.innerHTML = hd('과실비율 계산기') + '<div class="fr-em">사고 자료(fault.json)를 받지 못했어요<br><button type="button" class="fr-ib" data-fr="rl" style="margin:14px auto 0;width:auto;padding:0 16px">다시 받기</button></div>'; }); return; }
    if (fr.v === 'dt') paintDt(); else if (fr.v === 'list') paintList(); else paintHome();
  }
  const keepY = () => { fr.y[fr.v + (fr.v === 'list' ? fr.g : '')] = window.scrollY; };
  const goY = () => { window.scrollTo(0, fr.y[fr.v + (fr.v === 'list' ? fr.g : '')] || 0); };
  function openK(k) {
    if (!fr.C[k]) return; keepY(); fr.from = fr.v === 'dt' ? fr.from : fr.v; fr.k = k; fr.on = new Set(); fr.v = 'dt';
    const R = store.get('fr.rec', [], Array.isArray).filter(x => x !== k); R.unshift(k); store.set('fr.rec', R.slice(0, 8));
    paint(); window.scrollTo(0, 0);
  }
  function back() {
    if (fr.v === 'dt') { fr.v = fr.from; paint(); goY(); return true; }
    if (fr.v === 'list') { fr.v = 'home'; fr.sub = ''; paint(); goY(); return true; }
    if (fr.q) { fr.q = ''; paint(); return true; }
    return false;
  }

  // ---------- 누름 ----------
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-fr],[data-fk],[data-fg],[data-fs],[data-fm],[data-fme]'); if (!t) return;
    const d = t.dataset;
    if (d.fk != null) openK(d.fk);
    else if (d.fg != null) { keepY(); fr.g = +d.fg; fr.sub = ''; fr.v = 'list'; paint(); window.scrollTo(0, 0); }
    else if (d.fs != null) { fr.sub = d.fs; paint(); }
    else if (d.fm != null) { fr.on.has(d.fm) ? fr.on.delete(d.fm) : fr.on.add(d.fm); const y = window.scrollY; paintDt(); window.scrollTo(0, y); }
    else if (d.fme) { fr.me = d.fme; store.set('fr.me', fr.me); const y = window.scrollY; paintDt(); window.scrollTo(0, y); }
    else if (d.fr === 'back') K.back();
    else if (d.fr === 'clr') { fr.on.clear(); const y = window.scrollY; paintDt(); window.scrollTo(0, y); }
    else if (d.fr === 'qx') { fr.q = ''; const i = $('#frIn'); i.value = ''; $('#frBody').innerHTML = homeBody(); t.hidden = true; i.focus(); }
    else if (d.fr === 'rl') paint();
  });
  let qt = 0;
  box.addEventListener('input', e => {
    if (e.target.id !== 'frIn') return; fr.q = e.target.value; const x = box.querySelector('[data-fr="qx"]'); if (x) x.hidden = !fr.q;
    clearTimeout(qt); qt = setTimeout(() => { const b = $('#frBody'); if (b) b.innerHTML = homeBody(); }, 120);
  });
  box.addEventListener('keydown', e => { if (e.target.id === 'frIn' && e.key === 'Enter') e.target.blur(); });

  function show() { paint(); }
  window.frUI = { show, back, fr, calc, find, load };
})();
