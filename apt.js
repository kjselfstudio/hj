// 편의 › 부동산 (웹 1210-513): 광주 아파트 실거래가를 카카오 지도에
//   지나간 거래 = apt.txt (국토교통부 실거래가, 매매 5년 · 전월세 2년. 만들기: 아파트자료\만들기.ps1) · 최근 달은 열 때 국토교통부에서 바로 받아 바꿔 넣음
//   apt.txt: '!만든날' / '=번호|지역|이름|동|지번|도로명|지은해|위도|경도|동번호|본번|부번' / 'T전용면적 날짜,층,만원[d 직거래] …' / 'R전용면적 날짜,층,보증금[/월세][r 갱신] …' / 'K…' 단지 정보
(() => {
  'use strict';
  const A = window.apKit, { esc, store, fetchJson } = A, $ = (s, r) => (r || document).querySelector(s);
  const box = $('#apBox'), GN = { 12210: '동구', 12240: '서구', 12270: '남구', 12300: '북구', 12330: '광산구' };
  const ap = { by: new Map(), L: [], day: '', band: 'b', sel: null, g: 0, rg: 1, tab: 't', more: 0, ov: new Map(), lv: new Map(), er: '', find: false };
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="M15.500 15.500L20.500 20.500"/>', me: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.800" fill="currentColor" stroke="none"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', star: '<path d="M12 3.600l2.600 5.300 5.800.800-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.800z"/>', nav: '<path d="M12 3l7.500 17.500L12 16.500 4.500 20.500z"/>'
  };
  const ic = (k, w) => `<svg viewBox="0 0 24 24" width="${w || 22}" height="${w || 22}" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

  // ---------- 모양 ----------
  const css = document.createElement('style'); css.textContent = `
  .ap { --ap: #b4552d; --aps: #fbeee7; --s1: #257de0; --s2: #f47230; --up: #d6342c; --dn: #2468d6; --sh: 0 1px 3px rgba(20,30,50,.12), 0 5px 16px rgba(20,30,50,.12); position: relative; margin: -12px -12px -24px; overflow: hidden; word-break: keep-all; }
  :root[data-theme="dark"] .ap { --ap: #f0935f; --aps: #3a2a22; --s1: #338ced; --s2: #e76624; --up: #ff7a70; --dn: #79a9ff; }
  @media (prefers-color-scheme: dark) { :root[data-theme="auto"] .ap { --ap: #f0935f; --aps: #3a2a22; --s1: #338ced; --s2: #e76624; --up: #ff7a70; --dn: #79a9ff; } }
  .ap [hidden] { display: none !important; } .ap button { border: 0; background: none; padding: 0; margin: 0; color: inherit; font: inherit; cursor: pointer; } .ap svg { display: block; flex: none; }
  #apMap { position: absolute; inset: 0; background: var(--panel2); }
  .ap-top { position: absolute; z-index: 5; left: 0; right: 0; top: 0; padding: 10px 12px 0; pointer-events: none; } .ap-top > * { pointer-events: auto; }
  .ap-hd { display: flex; gap: 7px; align-items: center; } .ap .ap-ib { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); }
  .ap .ap-sb { flex: 1; min-width: 0; height: 44px; display: flex; align-items: center; gap: 8px; padding: 0 14px; border-radius: 14px; background: var(--panel); color: var(--muted); box-shadow: var(--sh); font-size: 15.500px; font-weight: 700; text-align: left; white-space: nowrap; overflow: hidden; }
  .ap-fv { display: flex; gap: 8px; margin: 8px -12px 0; padding: 0 12px 4px; overflow-x: auto; scrollbar-width: none; } .ap-fv::-webkit-scrollbar, .ap-ch::-webkit-scrollbar, .ap-ar::-webkit-scrollbar { display: none; }
  .ap .ap-fc { flex: none; max-width: 218px; padding: 8px 13px 9px; border-radius: 15px; border-left: 4px solid #f2a600; background: var(--panel); box-shadow: var(--sh); text-align: left; } .ap-fc span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.500px; font-weight: 800; color: var(--muted); } .ap-fc b { font-size: 17px; font-weight: 900; letter-spacing: -.400px; white-space: nowrap; }
  .ap-ud { margin-left: 6px; font-style: normal; font-size: 13px; font-weight: 800; white-space: nowrap; } .ap-ud.u { color: var(--up); } .ap-ud.d { color: var(--dn); }
  .ap-ch { display: flex; gap: 7px; margin: 7px -12px 0; padding: 0 12px 8px; overflow-x: auto; scrollbar-width: none; } .ap .ap-ch button { flex: none; height: 36px; padding: 0 13px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 14px; font-weight: 800; } .ap .ap-ch button.on { background: var(--ap); color: #fff; } :root[data-theme="dark"] .ap .ap-ch button.on { color: #2a1509; }
  .ap-msg { display: inline-block; margin: 0 0 6px; padding: 7px 12px; border-radius: 12px; background: var(--panel); box-shadow: var(--sh); font-size: 13.500px; font-weight: 700; color: var(--muted); }
  .ap .ap-pin { position: relative; padding: 4px 9px 5px; border-radius: 11px; background: #fff; color: #1c1f24; border: 1.500px solid #b4552d; box-shadow: 0 2px 7px rgba(0,0,0,.28); text-align: center; line-height: 1.200; white-space: nowrap; } .ap-pin::after { content: ''; position: absolute; left: 50%; bottom: -6px; width: 9px; height: 9px; margin-left: -5px; background: inherit; border: solid #b4552d; border-width: 0 1.500px 1.500px 0; transform: rotate(45deg); }
  .ap-pin small { display: block; max-width: 112px; overflow: hidden; text-overflow: ellipsis; font-size: 11.500px; font-weight: 700; color: #5c6470; } .ap-pin b { font-size: 14.500px; font-weight: 900; letter-spacing: -.300px; }
  .ap .ap-pin.old b { color: #6b7280; } .ap .ap-pin.fv { background: #fff4cf; border-color: #d99400; } .ap-pin.fv::after { border-color: #d99400; } .ap .ap-pin.on { background: #b4552d; color: #fff; } .ap .ap-pin.on b, .ap-pin.on small { color: #fff; }
  .ap .ap-dot { width: 26px; height: 26px; display: grid; place-items: center; } .ap-dot::after { content: ''; width: 11px; height: 11px; border-radius: 50%; background: #b4552d; border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4); }
  .ap .ap-gu { padding: 5px 9px 6px; border-radius: 13px; background: #b4552d; color: #fff; box-shadow: 0 2px 9px rgba(0,0,0,.32); text-align: center; line-height: 1.250; white-space: nowrap; } .ap-gu b { display: block; font-size: 15px; font-weight: 900; } .ap-gu small { font-size: 11.500px; font-weight: 700; }
  .ap-sh { position: absolute; z-index: 7; left: 0; right: 0; bottom: 0; height: 68%; display: flex; flex-direction: column; border-radius: 22px 22px 0 0; background: var(--bg); box-shadow: 0 -6px 24px rgba(0,0,0,.24); overflow: hidden; } .ap-sh.full { height: 100%; border-radius: 0; }
  .ap .ap-gr { flex: none; width: 100%; height: 22px; display: grid; place-items: center; } .ap-gr i { width: 44px; height: 5px; border-radius: 3px; background: var(--line); }
  .ap-sc { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 16px calc(22px + env(safe-area-inset-bottom)); }
  .ap-h { flex: none; display: flex; align-items: flex-start; gap: 6px; padding: 0 12px 8px 16px; } .ap-h > div { flex: 1; min-width: 0; } .ap-h h2 { margin: 0; font-size: 22px; font-weight: 900; line-height: 1.250; letter-spacing: -.700px; } .ap-h p { margin: 3px 0 0; font-size: 14px; color: var(--muted); }
  .ap .ap-h button { display: grid; place-items: center; flex: none; width: 44px; height: 44px; margin-top: -4px; border-radius: 13px; color: var(--muted); } .ap .ap-h .st.on { color: #f2a600; } .ap-h .st.on path { fill: currentColor; }
  .ap-ar { display: flex; gap: 7px; margin: 2px -16px 0; padding: 0 16px 4px; overflow-x: auto; scrollbar-width: none; } .ap .ap-ar button { flex: none; min-height: 46px; padding: 4px 13px; border-radius: 13px; background: var(--panel); border: 1.500px solid var(--line); font-size: 15px; font-weight: 900; line-height: 1.250; } .ap-ar small { display: block; font-size: 12px; font-weight: 700; color: var(--muted); } .ap .ap-ar button.on { border-color: var(--ap); background: var(--aps); }
  .ap-big { margin-top: 13px; padding: 14px 16px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); } .ap-big small { font-size: 13.500px; font-weight: 700; color: var(--muted); } .ap-big > b { display: block; margin: 1px 0; font-size: 29px; font-weight: 900; letter-spacing: -1px; } .ap-big .ap-ud { margin-left: 0; font-size: 14.500px; }
  .ap-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 11px; padding-top: 11px; border-top: 1px solid var(--line); } .ap-2 b { display: block; font-size: 17.500px; font-weight: 900; letter-spacing: -.500px; } .ap-2 small { display: block; }
  .ap-ct { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 20px 2px 8px; } .ap-ct > b { font-size: 17px; font-weight: 900; } .ap-sg { display: flex; padding: 3px; border-radius: 12px; background: var(--panel2); } .ap .ap-sg button { min-width: 46px; height: 34px; padding: 0 11px; border-radius: 10px; font-size: 14px; font-weight: 800; color: var(--muted); } .ap .ap-sg button.on { background: var(--panel); color: var(--text); box-shadow: 0 1px 3px rgba(0,0,0,.16); }
  .ap-in { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; border-radius: 16px; overflow: hidden; background: var(--line); box-shadow: var(--sh); } .ap-in > div { padding: 11px 14px; background: var(--panel); } .ap-in > .w { grid-column: 1 / -1; } .ap-in small { display: block; font-size: 13px; font-weight: 700; color: var(--muted); } .ap-in b { font-size: 16px; font-weight: 800; } .ap-in b { word-break: keep-all; overflow-wrap: anywhere; } .ap-in a { color: inherit; text-decoration: underline; text-underline-offset: 3px; } .ap-in b i { font-style: normal; font-size: 13.500px; font-weight: 700; color: var(--muted); } .ap-in small i { font-style: normal; font-weight: 600; }
  .ap-ty { display: grid; grid-template-columns: 1fr auto; gap: 5px 14px; margin-top: 3px; } .ap-ty > span:nth-child(2n) { text-align: right; font-variant-numeric: tabular-nums; } /* (1210-521) 면적별 세대수 */
  .ap-gf { position: relative; padding: 10px 6px 6px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); touch-action: pan-y; } .ap-gf svg { width: 100%; } .ap-gf text { fill: var(--muted); font-size: 12px; } .ap-lg { display: flex; gap: 14px; padding: 0 10px 4px; font-size: 13px; font-weight: 700; color: var(--muted); } .ap-lg i { display: inline-block; width: 14px; height: 3px; margin-right: 5px; border-radius: 2px; vertical-align: 4px; }
  .ap-tp { position: absolute; z-index: 2; top: 30px; padding: 6px 10px; border-radius: 10px; background: var(--text); color: var(--bg); font-size: 13px; font-weight: 700; line-height: 1.450; white-space: nowrap; pointer-events: none; }
  .ap-ls { border-radius: 16px; background: var(--panel); box-shadow: var(--sh); overflow: hidden; } .ap-ls > div { display: flex; align-items: baseline; gap: 10px; padding: 11px 14px; font-size: 15px; } .ap-ls > div + div { border-top: 1px solid var(--line); } .ap-ls span { flex: none; width: 78px; color: var(--muted); font-size: 14px; font-variant-numeric: tabular-nums; } .ap-ls em { flex: none; width: 42px; font-style: normal; color: var(--muted); font-size: 14px; } .ap-ls b { flex: 1; text-align: right; font-weight: 900; font-variant-numeric: tabular-nums; } .ap-ls i { flex: none; font-style: normal; padding: 1px 6px; border-radius: 6px; background: var(--panel2); font-size: 12px; font-weight: 800; color: var(--muted); }
  .ap .ap-mr { width: 100%; height: 46px; border-top: 1px solid var(--line); font-size: 14.500px; font-weight: 800; color: var(--muted); } .ap-no { padding: 22px 12px; text-align: center; font-size: 14.500px; color: var(--muted); } .ap-nt { margin: 14px 2px 0; font-size: 12.500px; line-height: 1.500; color: var(--muted); }
  .ap .ap-go { display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; height: 52px; margin-top: 16px; border-radius: 16px; background: var(--ap); color: #fff; font-size: 16.500px; font-weight: 900; } :root[data-theme="dark"] .ap .ap-go { color: #2a1509; }
  .ap .ap-kb { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; width: 100%; min-height: 50px; margin-top: 10px; padding: 5px 12px; border: 2px solid var(--ap); border-radius: 15px; background: var(--panel); color: var(--ap); text-align: center; } .ap .ap-kb b { font-size: 16px; font-weight: 900; } .ap .ap-kb small { color: var(--muted); font-size: 12.5px; font-weight: 700; } /* (1210-524) 상세정보 보기 · 평형 아래 */
  .ap-kbw { position: absolute; z-index: 9; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .ap-kbw .ap-hd { padding: 10px 12px; } .ap-kbw h3 { flex: 1; min-width: 0; margin: 0; font-size: 17px; font-weight: 900; line-height: 1.250; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ap-kbw h3 small { display: block; font-size: 12.5px; font-weight: 700; color: var(--muted); } .ap .ap-kbo { flex: none; padding: 10px 12px; border-radius: 12px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 14px; font-weight: 800; text-decoration: none; } .ap-kbf { position: relative; flex: 1; margin: 0 8px 8px; border-radius: 16px; overflow: hidden; background: #fff; box-shadow: var(--sh); } .ap-kbf p { position: absolute; inset: 40% 0 auto; margin: 0; text-align: center; color: #667; font-size: 15px; font-weight: 700; } .ap-kbf iframe { position: relative; display: block; width: 100%; height: 100%; border: 0; background: transparent; } /* (1210-524) KB 팝업 */
  .ap-fd { position: absolute; z-index: 8; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .ap-fd .ap-hd { padding: 10px 12px; } .ap-fd input { flex: 1; min-width: 0; height: 46px; padding: 0 15px; border: 2px solid var(--ap); border-radius: 14px; background: var(--panel); color: var(--text); font: inherit; font-size: 16px; font-weight: 700; outline: none; }
  .ap-fr { flex: 1; overflow-y: auto; padding: 0 12px 24px; } .ap-fr h3 { margin: 10px 4px 6px; font-size: 14px; font-weight: 800; color: var(--muted); } .ap .ap-fr button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 14px; margin-bottom: 8px; border-radius: 16px; background: var(--panel); box-shadow: var(--sh); text-align: left; } .ap-fr button > span { flex: 1; min-width: 0; } .ap-fr button b { display: block; font-size: 16px; font-weight: 900; } .ap-fr button small { font-size: 13.500px; color: var(--muted); } .ap-fr button em { flex: none; font-style: normal; font-size: 15.500px; font-weight: 900; text-align: right; } .ap-fr button em small { display: block; font-weight: 700; } .ap-fr .sv { color: #f2a600; } .ap-fr .sv path { fill: currentColor; }
  @media (min-width: 700px) { .ap { width: 100vw; margin-left: calc(50% - 50vw); margin-right: 0; } }
  @media (min-width: 760px) and (orientation: landscape) { .ap-sh { left: auto; top: 0; width: 420px; height: auto; border-radius: 22px 0 0 22px; } .ap-sh.full { height: auto; } .ap .ap-gr { height: 12px; } .ap-gr i { display: none; } .ap.op .ap-top { right: 420px; } }`;
  document.head.appendChild(css);

  // ---------- 자료 ----------
  const won = v => { const e = Math.floor(v / 10000), r = v % 10000; return (e ? e + '억' : '') + (r ? (e ? ' ' : '') + r.toLocaleString() : ''); }, wonM = v => won(v) + (v % 10000 ? '만' : '');
  const py = a => Math.round(a * 1.33 / 3.3058), dt = d => `${d / 10000 | 0}.${(d / 100 | 0) % 100}.${d % 100}`, md = d => `${(d / 100 | 0) % 100}월 ${d % 100}일`;
  const ym = d => { const s = new Date(d); return s.getFullYear() % 100 * 100 + s.getMonth() + 1; }, ago = y => { const n = new Date(); return (n.getFullYear() % 100 - y) * 10000 + (n.getMonth() + 1) * 100 + n.getDate(); };
  const tok = s => { const p = s.split(','), q = p[2].match(/^(\d+)(?:\/(\d+))?([dr])?$/) || [0, 0]; return { d: +p[0], f: +p[1], p: +q[1], m: +q[2] || 0, k: q[3] || '' }; };
  function parse(t) {
    const L = []; let c = null; ap.day = '';
    for (const l of t.split('\n')) {
      const h = l[0];
      if (h === '!') ap.day = l.slice(1, 9);
      else if (h === '=') { const p = l.slice(1).split('|'); c = { s: p[0], cd: p[1], n: p[2], u: p[3], j: p[4], r: p[5], y: +p[6] || 0, la: +p[7], ln: +p[8], T: [], R: [], nt: 0 }; L.push(c); }
      else if ((h === 'T' || h === 'R') && c) { const i = l.indexOf(' '); const x = { a: +l.slice(1, i), v: l.slice(i + 1).split(' ') }; c[h].push(x); if (h === 'T') c.nt += x.v.length; }
      else if (h === 'K' && c) c.k = Object.fromEntries(l.slice(1).split('|').map(v => [v.slice(0, 2), v.slice(2)]));
    }
    return L;
  }
  // 전용면적 소수점만 다른 크기(84.94 · 84.97)는 한 크기로 묶음
  function groups(c) {
    if (c.G) return c.G; const G = new Map(), g0 = a => { const g = Math.floor(a); return G.get(g) || (G.set(g, { g, a, T: [], R: [] }), G.get(g)); };
    for (const h of ['T', 'R']) for (const x of c[h]) g0(x.a)[h].push(...x.v.map(tok));
    for (const x of G.values()) { x.T.sort((a, b) => b.d - a.d); x.R.sort((a, b) => b.d - a.d); }
    return (c.G = [...G.values()].sort((a, b) => a.g - b.g));
  }
  const BD = [['b', '기본 평수'], ['59', '59㎡대', 55, 66], ['74', '74㎡대', 66, 80], ['84', '84㎡대', 80, 91], ['l', '큰 평수', 91, 999], ['s', '작은 평수', 0, 55]];
  function pick(c, b) { // 그 크기 묶음 중 거래가 가장 많은 크기. 기본 = 84㎡대 → 없으면 거래가 가장 많은 크기
    c.P = c.P || {}; if (b in c.P) return c.P[b]; const L = groups(c).filter(x => x.T.length), top = M => M.sort((x, y) => y.T.length - x.T.length)[0] || null, in_ = k => { const z = BD.find(v => v[0] === k); return L.filter(x => x.g >= z[2] && x.g < z[3]); };
    return (c.P[b] = b === 'b' ? top(in_('84')) || top(L) : top(in_(b)));
  }
  const diff = x => { const a = x.T[0], b = x.T[1]; return a && b ? a.p - b.p : 0; };
  const ud = (v, w) => v ? `<i class="ap-ud ${v > 0 ? 'u' : 'd'}">${v > 0 ? '▲' : '▼'} ${wonM(Math.abs(v))}${w || ''}</i>` : '';
  let ldP = null;
  const load = () => ldP || (ldP = fetch('apt.txt', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('파일'); return r.text(); }).then(t => { if (t[0] !== '!') throw new Error('파일'); ap.L = parse(t); ap.by = new Map(ap.L.map(c => [c.s, c])); }).catch(e => { ldP = null; throw e; }));
  // 최근 달: 파일을 만든 달의 앞 달부터 이번 달까지 (6달까지) 새로 받아 그 달 거래를 통째로 바꿈. 구마다 3시간
  const months = () => { const L = [], n = new Date(), f = new Date(+ap.day.slice(0, 4), +ap.day.slice(4, 6) - 2, 1); for (let i = 0; i < 6; i++) { const d = new Date(n.getFullYear(), n.getMonth() - i, 1); if (d < f) break; L.push(d.getFullYear() * 100 + d.getMonth() + 1); } return L; };
  const liveQ = { p: Promise.resolve() };
  function live(cd, kind) {
    const k = cd + kind, o = ap.lv.get(k); if (o && (o.run || Date.now() - o.at < (o.er ? 120000 : 108e5))) return o.p;
    const q = { run: 1, at: Date.now() }; ap.lv.set(k, q);
    q.p = liveQ.p = liveQ.p.then(async () => {
      try {
        const N = new Map(), M = months(), S = kind === 'T' ? 'AptTradeDev' : 'AptRent', str = v => String(v == null ? '' : v).trim(), num = v => +str(v).replace(/,/g, '') || 0;
        for (const m of M) {
          const { j } = await fetchJson(`https://apis.data.go.kr/1613000/RTMSDataSvc${S}/getRTMSDataSvc${S}?serviceKey=hjk_dgk&LAWD_CD=${cd}&DEAL_YMD=${m}&pageNo=1&numOfRows=5000&_type=json`, {}, 20000);
          if (!j || !j.response || !j.response.header || j.response.header.resultCode !== '000') throw new Error('실거래가');
          const it = j.response.body && j.response.body.items && j.response.body.items.item;
          for (const x of [].concat(it || [])) {
            if (kind === 'T' && str(x.cdealType) === 'O') continue; const s = str(x.aptSeq), a = Math.round(+x.excluUseAr * 100) / 100; if (!ap.by.has(s) || !a) continue;
            const d = num(x.dealYear) % 100 * 10000 + num(x.dealMonth) * 100 + num(x.dealDay), mo = num(x.monthlyRent);
            const v = kind === 'T' ? `${d},${num(x.floor)},${num(x.dealAmount)}${str(x.dealingGbn) === '직거래' ? 'd' : ''}` : `${d},${num(x.floor)},${num(x.deposit)}${mo ? '/' + mo : ''}${str(x.contractType) === '갱신' ? 'r' : ''}`;
            if (!N.has(s)) N.set(s, new Map()); const z = N.get(s); if (!z.has(a)) z.set(a, []); z.get(a).push(v);
          }
        }
        const MS = new Set(M.map(m => m % 10000));
        for (const c of ap.L) if (c.cd === cd) {
          const n = N.get(c.s); for (const x of c[kind]) x.v = x.v.filter(v => v && !MS.has(Math.floor(parseInt(v, 10) / 100)));
          if (n) for (const [a, v] of n) { const x = c[kind].find(y => y.a === a); if (x) x.v = v.concat(x.v); else c[kind].push({ a, v }); }
          c[kind] = c[kind].filter(x => x.v.length); c.G = null; c.P = null;
        }
        q.er = 0; q.ok = Date.now();
      } catch { q.er = 1; }
      q.run = 0; q.at = Date.now(); paintSoon();
    });
    return q.p;
  }

  // ---------- 즐겨찾기 (ap.fav: [{ s 번호, g 크기 }], 설정 백업에 들어감) ----------
  const favs = () => store.get('ap.fav', [], Array.isArray).filter(x => x && x.s), isFav = s => favs().some(x => x.s === s);
  function favTog(c) { const L = favs(), i = L.findIndex(x => x.s === c.s); if (i >= 0) L.splice(i, 1); else L.unshift({ s: c.s, g: ap.g, n: c.n }); store.set('ap.fav', L.slice(0, 60)); }
  function favRow() { // 맨 위 줄: 즐겨찾기한 단지의 최근 실거래가
    return favs().map(f => { const c = ap.by.get(f.s); if (!c) return ''; const x = groups(c).find(y => y.g === f.g && y.T.length) || pick(c, 'b'), t = x && x.T[0]; return `<button type="button" class="ap-fc" data-ap="open" data-s="${esc(c.s)}" data-g="${x ? x.g : 0}"><span>${esc(c.n)}${x ? ` ${x.g}㎡` : ''}</span><b>${t ? won(t.p) : '거래 없음'}</b>${x ? ud(diff(x)) : ''}${t ? `<span>${md(t.d)} · ${t.f}층</span>` : ''}</button>`; }).join('');
  }

  // ---------- 지도 ----------
  const on = () => A.on(), K = () => window.kakao.maps, FAR = 7; // 이 단계부터는 멀리 본 것 = 구 이름만, 6단계까지 확대하면 아파트
  // 처음 = 광주 전체 (아파트가 있는 곳이 다 들어오게, 끝 2%는 뺌)
  function home() {
    const q = k => ap.L.map(c => c[k]).sort((a, b) => a - b), a = q('la'), o = q('ln'), n = a.length, i = Math.floor(n * .02), b = new (K().LatLngBounds)(); if (!n) return;
    b.extend(new (K().LatLng)(a[i], o[i])); b.extend(new (K().LatLng)(a[n - 1 - i], o[n - 1 - i])); ap.m.setBounds(b, $('.ap-top', box).offsetHeight + 24, 30, 40, 30);
    if (ap.m.getLevel() > 8) { const L = gus(), v = k => L.map(g => g[k]), m_ = k => (Math.min(...v(k)) + Math.max(...v(k))) / 2; ap.m.setLevel(8); ap.m.setCenter(new (K().LatLng)(m_('la'), m_('ln'))); ap.m.panBy(0, -Math.round($('.ap-top', box).offsetHeight / 2)); } // 폰에서는 다섯 구가 화면에 차게
  }
  function gus() { // 구 이름: 그 구 아파트들의 가운데 자리
    if (!ap.gu) { ap.gu = Object.keys(GN).map(cd => { const L = ap.L.filter(c => c.cd === cd), md_ = k => L.map(c => c[k]).sort((a, b) => a - b)[L.length >> 1]; return { cd, n: L.length, la: md_('la'), ln: md_('ln') }; }).filter(g => g.n); }
    return ap.gu;
  }
  const inGj = p => p && p.lat > 35.03 && p.lat < 35.28 && p.lng > 126.63 && p.lng < 127.03;
  function fit() { const t = box.getBoundingClientRect().top + window.scrollY; box.style.height = Math.max(420, innerHeight - Math.round(t)) + 'px'; if (ap.m) ap.m.relayout(); }
  function shell() {
    if ($('#apMap')) return;
    box.innerHTML = `<div id="apMap"></div><div class="ap-top"><div class="ap-hd"><button type="button" class="ap-ib" data-ap="back" aria-label="뒤로">${ic('back')}</button><button type="button" class="ap-sb" data-ap="find">${ic('find', 20)}<span>광주 아파트 찾기</span></button><button type="button" class="ap-ib" data-ap="me" aria-label="내 위치">${ic('me')}</button></div><div class="ap-fv" id="apFv"></div><div class="ap-ch" id="apCh"></div><div class="ap-msg" id="apMsg" hidden></div></div><div class="ap-sh" id="apSh" hidden></div><div class="ap-fd" id="apFd" hidden></div><div class="ap-kbw" id="apKb" hidden></div>`;
  }
  const msg = t => { const e = $('#apMsg'); if (e) { e.hidden = !t; e.textContent = t || ''; } };
  // (1210-518) 끌거나 굴리는 동안에는 새로 그리지 않음: 손가락이 닿은 것을 지우면 끌기가 그 자리에서 멈춤
  let tn = 0, tt = 0, sT = 0, dn = null; const touching = () => tn > 0 && Date.now() - tt < 4000, busy = () => touching() || Date.now() - sT < 350;
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) box.addEventListener(t, e => { tn = e.touches.length; tt = Date.now(); }, { passive: true, capture: true });
  box.addEventListener('scroll', () => { sT = Date.now(); }, { passive: true, capture: true });
  box.addEventListener('pointerdown', e => { dn = { x: e.clientX, y: e.clientY, pin: !!e.target.closest('.ap-pin, .ap-dot, .ap-gu') }; }, true);
  const tap = (el, f) => el.addEventListener('click', e => { e.stopPropagation(); if (e.detail && dn && Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 10) return; f(); }); // 가격표를 잡고 끈 것은 누름이 아님
  let pT = 0; const paintSoon = w => { if (!pT) pT = setTimeout(() => { pT = 0; if (!on()) return; if (busy()) paintSoon(200); else paint(); }, w || 60); };
  let pP = 0; const pinSoon = () => { if (!touching()) pins(); else if (!pP) pP = setTimeout(() => { pP = 0; pinSoon(); }, 120); };
  function paint() {
    const f = $('#apFv'), h = favRow(), x = f.scrollLeft; if (f._h !== h) { f._h = h; f.innerHTML = h; f.scrollLeft = x; } f.hidden = !h;
    const c = $('#apCh'), y = c.scrollLeft, ch = BD.map(b => `<button type="button" data-ap="band" data-b="${b[0]}" class="${ap.band === b[0] ? 'on' : ''}" aria-pressed="${ap.band === b[0]}">${b[1]}</button>`).join(''); if (c._h !== ch) { c._h = ch; c.innerHTML = ch; c.scrollLeft = y; }
    pins(); if (ap.sel) sheet(true);
  }
  function pins() {
    if (!ap.m || !on()) return; const lv = ap.m.getLevel(), bd = ap.m.getBounds(), sw = bd.getSouthWest(), ne = bd.getNorthEast(), pj = ap.m.getProjection(), F = new Set(favs().map(x => x.s)), old = ago(1), seen = new Set(), R = [];
    const L = ap.L.filter(c => c.la > sw.getLat() && c.la < ne.getLat() && c.ln > sw.getLng() && c.ln < ne.getLng()).map(c => ({ c, x: pick(c, ap.band) })).filter(o => o.x || o.c === ap.sel).sort((a, b) => (b.c === ap.sel) - (a.c === ap.sel) || F.has(b.c.s) - F.has(a.c.s) || b.c.nt - a.c.nt);
    const far = lv >= FAR; if (far) for (const g of gus()) {
      const k = 'gu' + g.cd; seen.add(k); if (ap.ov.has(k)) continue; const el = document.createElement('button'); el.type = 'button'; el.className = 'ap-gu'; el.innerHTML = `<b>${GN[g.cd]}</b><small>아파트 ${g.n}곳</small>`;
      tap(el, () => { ap.m.setLevel(5); ap.m.setCenter(new (K().LatLng)(g.la, g.ln)); }); ap.ov.set(k, new (K().CustomOverlay)({ map: ap.m, position: new (K().LatLng)(g.la, g.ln), content: el, yAnchor: .5, zIndex: 3, clickable: false }));
    }
    const hint = '지도를 확대하면 아파트가 나와요'; if (far && !ap.sel) msg(hint); else if ($('#apMsg').textContent === hint) msg('');
    let dots = 0;
    for (const { c, x } of L) {
      if (far && c !== ap.sel) continue;
      const p = pj.containerPointFromCoords(new (K().LatLng)(c.la, c.ln)), nm = lv <= 4 || F.has(c.s) || c === ap.sel, w = nm ? 100 : 76, hh = nm ? 46 : 30, r = [p.x - w / 2, p.y - hh - 6, p.x + w / 2, p.y], sel = c === ap.sel;
      const hit = !sel && R.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (hit && (lv > 5 || ++dots > 160)) continue; if (!hit) R.push(r);
      const t = x && x.T[0], k = [c.s, hit ? 'o' : nm ? 'n' : 'p', sel, F.has(c.s), t ? t.p + '.' + t.d : ''].join('|'); seen.add(k); if (ap.ov.has(k)) continue;
      const el = document.createElement('button'); el.type = 'button'; el.setAttribute('aria-label', c.n + (t ? ' ' + wonM(t.p) : ''));
      if (hit) el.className = 'ap-dot'; else { el.className = 'ap-pin' + (sel ? ' on' : '') + (F.has(c.s) ? ' fv' : '') + (t && t.d < old ? ' old' : ''); el.innerHTML = (nm ? `<small>${F.has(c.s) ? '★ ' : ''}${esc(c.n)}</small>` : '') + `<b>${t ? t.p < 10000 ? wonM(t.p) : won(t.p) : '거래 없음'}</b>`; }
      tap(el, () => open(c, x ? x.g : 0)); // clickable: false = 가격표 위에서 끌어도 지도가 움직임
      ap.ov.set(k, new (K().CustomOverlay)({ map: ap.m, position: new (K().LatLng)(c.la, c.ln), content: el, yAnchor: hit ? .5 : 1.12, zIndex: sel ? 9 : F.has(c.s) ? 6 : hit ? 2 : 4, clickable: false }));
    }
    for (const [k, o] of ap.ov) if (!seen.has(k)) { o.setMap(null); ap.ov.delete(k); }
    const n = L.length && !ap.sel && !far ? near() : null; if (n) live(n.cd, 'T');
  }
  function near() { const p = ap.m.getCenter(); let b = null, d = 1e9; for (const c of ap.L) { const q = Math.abs(c.la - p.getLat()) * 1.22 + Math.abs(c.ln - p.getLng()); if (q < d) { d = q; b = c; } } return b; }
  // 상세 창이 덮지 않는 자리의 가운데로
  function center(c) {
    if (!ap.m) return; if (ap.m.getLevel() > 5) ap.m.setLevel(4); const wide = matchMedia('(min-width: 760px) and (orientation: landscape)').matches, W = box.clientWidth, H = box.clientHeight, pj = ap.m.getProjection(), p = pj.containerPointFromCoords(new (K().LatLng)(c.la, c.ln));
    const top = Math.min(H * .3, $('.ap-top', box).offsetHeight), tx = wide ? (W - 420) / 2 : W / 2, ty = wide ? H * .55 : Math.max(H * .32 - 22, Math.min(H * .32 - 10, top + 52));
    ap.m.panBy(Math.round(p.x - tx), Math.round(p.y - ty));
  }
  function me(go) {
    A.posNow(p => { if (!ap.m || !p) return; const ll = new (K().LatLng)(p.lat, p.lng); if (!ap.me) ap.me = new (K().CustomOverlay)({ map: ap.m, position: ll, content: '<div class="pm-me"></div>', yAnchor: .5, zIndex: 3 }); else ap.me.setPosition(ll); if (go) { ap.m.setLevel(4); ap.m.setCenter(ll); if (go === 2 && !inGj(p)) { msg('지금은 광주 아파트만 나와요'); setTimeout(() => msg(''), 3500); } } }, () => { if (go === 2) { msg('내 위치를 찾지 못했어요'); setTimeout(() => msg(''), 3500); } });
  }
  async function show() {
    shell(); fit(); if (!ap.L.length) msg('아파트 자료 받는 중…');
    const [a, b] = await Promise.allSettled([load(), window.kkSdk()]); if (!on()) return;
    if (a.status !== 'fulfilled') { msg('아파트 자료(apt.txt)를 받지 못했어요'); return; } if (b.status !== 'fulfilled') { msg('카카오 지도를 불러오지 못했어요'); return; }
    msg('');
    if (!ap.m) {
      ap.m = new (K().Map)($('#apMap'), { center: new (K().LatLng)(35.1595, 126.8526), level: 9 }); ap.m.setMaxLevel(10);
      K().event.addListener(ap.m, 'idle', pinSoon); K().event.addListener(ap.m, 'click', () => { if (ap.sel && !(dn && dn.pin)) close(); });
    } else ap.m.relayout();
    if (ap.sel) close(); paint(); home(); me(0); for (const cd of new Set(favs().map(f => (ap.by.get(f.s) || {}).cd).filter(Boolean))) live(cd, 'T');
  }

  // ---------- 상세 ----------
  function open(c, g) {
    ap.sel = c; const x = groups(c).find(y => y.g === +g) || pick(c, 'b') || groups(c)[0]; ap.g = x ? x.g : 0; ap.tab = 't'; ap.more = 0; ap.full = false;
    findEnd(); box.classList.add('op'); sheet(); center(c); pins(); live(c.cd, 'T'); live(c.cd, 'R'); A.hist();
  }
  function close() { kbEnd(); ap.sel = null; box.classList.remove('op'); $('#apSh').hidden = true; pins(); }
  const med = L => { const s = L.slice().sort((a, b) => a - b), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
  // 가격 흐름: 거래마다 점 · 달마다 가운데 값을 선으로 (매매 · 전세, 같은 눈금)
  function chart(x) {
    const n = new Date(), m1 = n.getFullYear() * 12 + n.getMonth(), m0 = m1 - ap.rg * 12 + 1, W = Math.max(280, Math.min(box.clientWidth, 420) - 44), H = 190, l = 46, r = 10, t = 12, b = 24;
    const mi = d => 24000 + (d / 10000 | 0) * 12 + (d / 100 | 0) % 100 - 1, S = [['매매', 'var(--s1)', x.T], ['전세', 'var(--s2)', x.R.filter(v => !v.m)]].map(([nm, c, L]) => { const P = L.filter(v => mi(v.d) >= m0), B = new Map(); P.forEach(v => { const k = mi(v.d); if (!B.has(k)) B.set(k, []); B.get(k).push(v.p); }); return { nm, c, P, M: [...B].map(([k, v]) => [k, med(v), v.length]).sort((p, q) => p[0] - q[0]) }; }).filter(s => s.P.length);
    ap.ch = null; if (!S.length) return '<div class="ap-no">이 기간에는 거래가 없어요</div>';
    const al = S.flatMap(s => s.P.map(v => v.p)); let lo = Math.min(...al), hi = Math.max(...al); const gap = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000].find(v => (hi - lo) / v <= 4) || 200000; lo = Math.max(0, Math.floor(lo / gap) * gap); hi = Math.ceil(hi / gap) * gap; if (hi === lo) hi = lo + gap;
    const X = m => l + (m - m0) / (ap.rg * 12) * (W - l - r), Y = p => t + (hi - p) / (hi - lo) * (H - t - b); let s = '';
    for (let v = lo; v <= hi; v += gap) s += `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${v ? won(v).replace(/ (\d),?(\d)00$/, '.$1').replace(/ (\d)00$/, '.0$1') : 0}</text>`;
    const st = ap.rg === 1 ? 3 : 12; for (let m = m0; m <= m1; m++) if (ap.rg === 1 ? (m - m0) % st === 0 : m % 12 === 0) s += `<text x="${X(m + .5)}" y="${H - 6}" text-anchor="middle">${ap.rg === 1 ? (m % 12 + 1) + '월' : (m / 12 | 0) + '년'}</text>`;
    for (const z of S) s += z.P.map(v => `<circle cx="${X(mi(v.d) + (v.d % 100 - .5) / 31).toFixed(1)}" cy="${Y(v.p).toFixed(1)}" r="2.500" fill="${z.c}" opacity=".32"/>`).join('');
    for (const z of S) { const Q = z.M.map(([k, v]) => `${X(k + .5).toFixed(1)},${Y(v).toFixed(1)}`); s += Q.length > 1 ? `<polyline points="${Q.join(' ')}" fill="none" stroke="${z.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''; const e = z.M[z.M.length - 1]; s += `<circle cx="${X(e[0] + .5)}" cy="${Y(e[1])}" r="4.500" fill="${z.c}" stroke="var(--panel)" stroke-width="2"/>`; }
    ap.ch = { S, m0, X, W, l, r };
    return `<div class="ap-lg">${S.map(z => `<span><i style="background:${z.c}"></i>${z.nm} <small>(달마다 가운데 값)</small></span>`).join('')}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${ap.rg}년 가격 흐름">${s}<line id="apCx" y1="${t}" y2="${H - b}" stroke="var(--muted)" stroke-width="1" visibility="hidden"/></svg><div class="ap-tp" id="apTp" hidden></div>`;
  }
  function tip(e) { // 그림을 짚으면 그 달 값
    const g = e.target.closest('.ap-gf'), C = ap.ch; if (!g || !C) return; const sv = $('svg', g), q = sv.getBoundingClientRect(), px = (e.clientX - q.left) * C.W / q.width, U = [...new Set(C.S.flatMap(s => s.M.map(v => v[0])))]; if (!U.length) return;
    const m = U.sort((a, b) => Math.abs(C.X(a + .5) - px) - Math.abs(C.X(b + .5) - px))[0], x = C.X(m + .5), cx = $('#apCx'), tp = $('#apTp'); cx.setAttribute('x1', x); cx.setAttribute('x2', x); cx.setAttribute('visibility', 'visible');
    tp.innerHTML = `${m / 12 | 0}년 ${m % 12 + 1}월` + C.S.map(s => { const v = s.M.find(w => w[0] === m); return v ? `<br>${s.nm} ${wonM(Math.round(v[1]))} (${v[2]}건)` : ''; }).join(''); tp.hidden = false; const w = tp.offsetWidth, gx = x * q.width / C.W + 6; tp.style.left = Math.max(6, Math.min(g.clientWidth - w - 6, gx - w / 2)) + 'px';
  }
  const info = c => { // 단지 정보 (K 줄이 있으면 세대수 · 주차 · 난방 …)
    const L = [], y = new Date().getFullYear(), add = (a, b, w) => { if (b) L.push(`<div${w ? ' class="w"' : ''}><small>${a}</small><b>${b}</b></div>`); }, k = c.k || {}, hh = +k.hh || 0, pu = +k.pu || 0, pd = +k.pd || 0, pk = pu + pd || +k.pt || 0, N = v => (+v).toLocaleString(), ud_ = k.ud || '', yy = +ud_.slice(0, 4) || c.y;
    // K 줄: hh 세대 · dc 동 · pu/pd 주차 지상/지하 · ud 사용승인일 · ht 난방 · bc 시공사 · ac 시행사 · tf/bf 층 · el 승강기 · hl 복도 · mg 관리 · eu/ed 충전기 지상/지하 · cc CCTV · wf 시설 · tl 관리사무소 · fr 용적률 · br 건폐율 · st 구조
    add('세대수', hh ? `${N(hh)}세대${k.dc ? ` <i>${N(k.dc)}개 동</i>` : ''}` : ''); add('세대당 주차', hh && pk ? `${(Math.floor(pk / hh * 100) / 100).toFixed(2)}대` : '');
    add('준공', yy ? `${ud_.length === 8 ? `${yy}년 ${+ud_.slice(4, 6)}월` : `${yy}년`} <i>${y - yy + 1}년 차</i>` : ''); add('주차대수', pk ? `${N(pk)}대 <i>${[pu && `지상 ${N(pu)}`, pd && `지하 ${N(pd)}`] /* (1210-522) 건축물대장 옥외·옥내(pi)도 지상·지하로 씀 (사용자: 지상 지하로 맞춰줘) */.filter(Boolean).join(' · ')}</i>` : '');
    add('층', k.tf ? `최고 ${k.tf}층${k.bf ? ` <i>지하 ${k.bf}층</i>` : ''}` : ''); add('난방', esc(k.ht)); add('복도', esc(k.hl)); add('승강기', +k.el ? `${N(k.el)}대` : ''); add('용적률', k.fr ? `${k.fr}%` : ''); add('건폐율', k.br ? `${k.br}%` : '');
    const ev = (+k.eu || 0) + (+k.ed || 0); add('전기차 충전기', ev ? `${N(ev)}대` : ''); add('CCTV', +k.cc ? `${N(k.cc)}대` : ''); add('관리 방식', esc(k.mg)); add('구조', esc(k.st));
    const s = groups(c).filter(x => x.T.length); add('전용면적', s.length ? (s.length > 1 ? `${s[0].g} ~ ${s[s.length - 1].g}㎡` : `${s[0].g}㎡`) : ''); if (L.length % 2) L[L.length - 1] = L[L.length - 1].replace('<div>', '<div class="w">');
    // (1210-521) ty = 면적별 세대수 '84:1200,114:130' (건축물대장 집마다 전용면적, 소수점 아래를 버린 ㎡ · 위 면적 단추와 같은 묶음) · tn = 센 집 수
    const ty = String(k.ty || '').split(',').map(v => v.split(':').map(Number)).filter(v => v[0] > 0 && v[1] > 0), tn = +k.tn || 0;
    if (ty.length) add(`면적별 세대수${tn && hh && Math.abs(tn - hh) > hh * 0.05 ? ` <i>건축물대장 ${N(tn)}세대 기준</i>` : ''}`, `<span class="ap-ty">${ty.map(([a, n]) => `<span>${a}㎡ <i>약 ${py(a)}평</i></span><span>${N(n)}세대</span>`).join('')}</span>`, 1);
    add('시공사', esc(k.bc), 1); add('시행사', esc(k.ac), 1); add('단지 시설', esc(k.wf), 1); if (k.tl) add('관리사무소', `<a href="tel:${esc(k.tl.replace(/[^\d]/g, ''))}">${esc(k.tl)}</a>`, 1);
    add('주소', `광주 ${GN[c.cd]} ${esc(c.u)} ${esc(c.j)}${c.r ? `<br><i>${esc(c.r)}</i>` : ''}`, 1); return L.join('');
  };
  function sheet(keep) {
    const c = ap.sel, e = $('#apSh'), o = $('.ap-sc', e), y = keep && o ? o.scrollTop : 0, ax = keep && $('.ap-ar', e) ? $('.ap-ar', e).scrollLeft : null; if (!c) return;
    const G = groups(c), x = G.find(v => v.g === ap.g) || G[0] || { g: 0, a: 0, T: [], R: [] }, a = x.T[0], J = x.R.filter(v => !v.m), W = x.R.filter(v => v.m), y1 = x.T.filter(v => v.d >= ago(1)), fv = isFav(c.s);
    const lt = ap.lv.get(c.cd + 'T'), lr = ap.lv.get(c.cd + 'R'), run = (lt && lt.run) || (lr && lr.run), er = (lt && lt.er) || (lr && lr.er), TB = { t: ['매매', x.T], j: ['전세', J], w: ['월세', W] }, LS = TB[ap.tab][1], n = 10 + ap.more * 30;
    e.hidden = false; e.classList.toggle('full', !!ap.full);
    e.innerHTML = `<button type="button" class="ap-gr" data-ap="full" aria-label="${ap.full ? '작게' : '크게'}"><i></i></button><div class="ap-h"><div><h2>${esc(c.n)}</h2><p>${GN[c.cd]} ${esc(c.u)}${c.y ? ` · ${c.y}년` : ''}${c.k && c.k.hh ? ` · ${(+c.k.hh).toLocaleString()}세대` : ''}</p></div><button type="button" class="st${fv ? ' on' : ''}" data-ap="fav" aria-pressed="${fv}" aria-label="즐겨찾기">${ic('star', 26)}</button><button type="button" data-ap="close" aria-label="닫기">${ic('x')}</button></div><div class="ap-sc">`
      + `<div class="ap-ar">${G.map(v => `<button type="button" data-ap="area" data-g="${v.g}" class="${v === x ? 'on' : ''}">${v.g}㎡<small>약 ${py(v.a)}평 · ${v.T.length}건</small></button>`).join('')}</div>`
      // (1210-524) 상세정보 보기: 평형 단추 바로 아래 · 누르면 KB부동산 단지 화면을 앱 안 팝업(apKb)으로. KB 번호(K 줄 kb)가 없으면 KB 지도를 단지 자리로
      + `<button type="button" class="ap-kb" data-ap="kb"><b>상세정보 보기</b><small>KB부동산 · 평면도 · 단지글 · 주변시설</small></button>`
      + `<div class="ap-big"><small>최근 매매 실거래가 · 전용 ${x.a}㎡</small><b>${a ? wonM(a.p) : '거래 없음'}</b>${a ? `<small>20${dt(a.d)} · ${a.f}층${a.k === 'd' ? ' · 직거래' : ''}</small>${x.T[1] ? `<div>${diff(x) ? ud(diff(x)) : '<small>값 같음</small>'} <small>바로 전 거래(20${dt(x.T[1].d)})보다</small></div>` : ''}` : ''}`
      + `<div class="ap-2"><div><small>최근 전세</small><b>${J[0] ? wonM(J[0].p) : '없음'}</b><small>${J[0] ? `20${dt(J[0].d)} · ${J[0].f}층` : ''}</small></div><div><small>최근 월세</small><b>${W[0] ? `${won(W[0].p) || 0} / ${W[0].m}` : '없음'}</b><small>${W[0] ? `20${dt(W[0].d)} · ${W[0].f}층` : ''}</small></div>`
      + (y1.length ? `<div><small>1년 최고가</small><b>${wonM(Math.max(...y1.map(v => v.p)))}</b></div><div><small>1년 최저가</small><b>${wonM(Math.min(...y1.map(v => v.p)))}</b></div>` : '') + '</div></div>'
      + `<div class="ap-ct"><b>단지 정보</b></div><div class="ap-in">${info(c)}</div>`
      + `<div class="ap-ct"><b>가격 흐름</b><div class="ap-sg">${[1, 3, 5].map(v => `<button type="button" data-ap="rg" data-v="${v}" class="${ap.rg === v ? 'on' : ''}">${v}년</button>`).join('')}</div></div><div class="ap-gf">${chart(x)}</div>`
      + `<div class="ap-ct"><b>거래 목록</b><div class="ap-sg">${Object.keys(TB).map(k => `<button type="button" data-ap="tab" data-v="${k}" class="${ap.tab === k ? 'on' : ''}">${TB[k][0]}</button>`).join('')}</div></div><div class="ap-ls">`
      + (LS.length ? LS.slice(0, n).map(v => `<div><span>${dt(v.d)}</span><em>${v.f}층</em>${v.k ? `<i>${v.k === 'd' ? '직거래' : '갱신'}</i>` : ''}<b>${ap.tab === 'w' ? `${won(v.p) || 0} / ${v.m}` : wonM(v.p)}</b></div>`).join('') : `<div class="ap-no">${TB[ap.tab][0]} 거래가 없어요</div>`) + '</div>' + (LS.length > n ? `<button type="button" class="ap-mr" data-ap="more">더 보기 (${LS.length - n}건)</button>` : '')
      + `<button type="button" class="ap-go" data-ap="go">${ic('nav', 20)}길안내</button><div class="ap-nt">${run ? '최근 거래를 새로 받는 중이에요.<br>' : er ? `최근 거래를 새로 받지 못해 ${+ap.day.slice(4, 6)}월 ${+ap.day.slice(6)}일까지의 거래예요.<br>` : ''}출처: 국토교통부 실거래가. 계약한 뒤 30일 안에 신고해서 최근 거래는 늦게 나올 수 있어요. 취소된 거래는 뺐어요. 평수는 전용면적으로 어림한 값이에요. 전월세는 최근 2년 것만 있어요.${c.k ? ' 단지 정보는 국토교통부 아파트 단지 정보와 건축물대장에서 왔어요.' : ''} 월세는 보증금 / 월세(만 원)예요.</div></div>`;
    $('.ap-sc', e).scrollTop = y; const r = $('.ap-ar', e), b = $('.on', r); if (ax != null) r.scrollLeft = ax; else if (b) r.scrollLeft = b.offsetLeft - 60;
  }

  // ---------- 찾기 ----------
  const nz = s => String(s || '').toLowerCase().replace(/아파트|[\s()·.,-]/g, '');
  function findRows() {
    const q = nz($('#apIn').value), F = favs().map(f => ap.by.get(f.s)).filter(Boolean), row = c => { const x = pick(c, 'b'), t = x && x.T[0]; return `<button type="button" data-ap="open" data-s="${esc(c.s)}" data-g="${x ? x.g : 0}">${isFav(c.s) ? `<i class="sv">${ic('star', 18)}</i>` : ''}<span><b>${esc(c.n)}</b><small>${GN[c.cd]} ${esc(c.u)}${c.y ? ` · ${c.y}년` : ''}</small></span><em>${t ? won(t.p) : ''}${x ? `<small>${x.g}㎡</small>` : ''}</em></button>`; };
    const sc = c => { const n = nz(c.n); return n === q ? 4 : n.startsWith(q) ? 3 : n.includes(q) ? 2 : nz(GN[c.cd] + c.u + c.n).includes(q) || nz(c.u + c.n).includes(q) || nz(c.r).includes(q) ? 1 : 0; };
    const L = q ? ap.L.map(c => [sc(c) + (isFav(c.s) ? 10 : 0), c]).filter(v => v[0] % 10).sort((a, b) => b[0] - a[0] || b[1].nt - a[1].nt).slice(0, 60).map(v => v[1]) : F;
    $('#apRs').innerHTML = (q ? '' : F.length ? '<h3>즐겨찾기</h3>' : '<div class="ap-no">단지 이름이나 동 이름을 넣어 보세요</div>') + (L.map(row).join('') || (q ? '<div class="ap-no">찾는 아파트가 없어요</div>' : ''));
  }
  function find() { ap.find = true; const e = $('#apFd'); e.hidden = false; e.innerHTML = `<div class="ap-hd"><button type="button" class="ap-ib" data-ap="unfind" aria-label="뒤로">${ic('back')}</button><input id="apIn" type="search" enterkeyhint="search" autocomplete="off" placeholder="단지 이름 · 동 이름"></div><div class="ap-fr" id="apRs"></div>`; $('#apIn').addEventListener('input', findRows); findRows(); $('#apIn').focus(); A.hist(); }
  // (1210-524) KB부동산 상세정보 팝업: 틀(iframe) 안에 KB 단지 화면 · 뒤로/닫기 = 팝업만 닫힘 · [브라우저] = 바깥으로 열기 (앱은 다른 주소를 바깥 브라우저 · KB 앱으로)
  const kbUrl = c => c.k && /^\d+$/.test(c.k.kb || '') ? `https://kbland.kr/c/${c.k.kb}` : `https://kbland.kr/map?xy=${c.la},${c.ln},18`;
  function kbOpen(c) { if (!c) return; ap.kb = true; const e = $('#apKb'), u = kbUrl(c); e.hidden = false; e.innerHTML = `<div class="ap-hd"><button type="button" class="ap-ib" data-ap="kbx" aria-label="닫기">${ic('back')}</button><h3>${esc(c.n)}<small>KB부동산 상세정보${c.k && c.k.kb ? '' : ' · 지도에서 단지를 눌러 주세요'}</small></h3><a class="ap-kbo" href="${u}" target="_blank" rel="noopener">브라우저</a></div><div class="ap-kbf"><p>KB부동산을 여는 중이에요…</p><iframe src="${u}" title="KB부동산 상세정보" referrerpolicy="no-referrer"></iframe></div>`; ap.kbH = history.length; }
  // (1210-525) 닫을 때 KB가 틀 안에서 쌓은 기록만큼 되돌림 (앱 7.6부터: 뒤로 가기를 웹에 먼저 물어서 틀 안으로 안 들어감 · 그 전 앱은 틀 안에서 뒤로 갔을 수 있어 안 되돌림)
  function kbEnd() { if (!ap.kb) return; ap.kb = false; const e = $('#apKb'), n = history.length - (ap.kbH || history.length), fin = () => { if (!ap.kb) e.innerHTML = ''; }; e.hidden = true; if (n > 0 && n < 20 && window.__hjApp && window.__hjApp.v >= 33) { history.go(-n); setTimeout(fin, 600); } else fin(); }
  { const prev = window.hjBack; window.hjBack = () => ap.kb ? (kbEnd(), true) : !!(prev && prev()); } // (1210-525) 앱 7.6: 휴대폰 뒤로 가기 = 팝업 먼저 닫기
  function findEnd() { if (!ap.find) return; ap.find = false; const e = $('#apFd'); if (e.contains(document.activeElement)) document.activeElement.blur(); e.hidden = true; e.innerHTML = ''; }

  box.addEventListener('click', e => {
    const g = e.target.closest('.ap-gf'); if (g) { tip(e); return; } const b = e.target.closest('[data-ap]'); if (!b) return; const d = b.dataset, c = ap.sel;
    if (d.ap === 'back') A.back(); else if (d.ap === 'find') { if (ap.L.length) find(); } else if (d.ap === 'unfind') findEnd(); else if (d.ap === 'kb') kbOpen(ap.sel); else if (d.ap === 'kbx') kbEnd(); else if (d.ap === 'me') me(2);
    else if (d.ap === 'band') { ap.band = d.b; paint(); } else if (d.ap === 'open') { const x = ap.by.get(d.s); if (x) open(x, d.g); } else if (d.ap === 'close') close();
    else if (d.ap === 'full') { ap.full = !ap.full; $('#apSh').classList.toggle('full', ap.full); } else if (!c) return;
    else if (d.ap === 'fav') { favTog(c); paint(); } else if (d.ap === 'area') { ap.g = +d.g; ap.more = 0; sheet(true); } else if (d.ap === 'rg') { ap.rg = +d.v; sheet(true); } else if (d.ap === 'tab') { ap.tab = d.v; ap.more = 0; sheet(true); } else if (d.ap === 'more') { ap.more++; sheet(true); }
    else if (d.ap === 'go') A.go({ q: c.n, lat: c.la, lng: c.ln });
  });
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') tip(e); });
  // 상세 창 위쪽을 위로 끌면 크게 · 아래로 끌면 작게 → 닫기
  let dr = null; box.addEventListener('pointerdown', e => { const h = e.target.closest('.ap-gr, .ap-h'); dr = h && !e.target.closest('.ap-h button') ? e.clientY : null; });
  window.addEventListener('pointerup', e => { if (dr == null) return; const y = e.clientY - dr; dr = null; if (Math.abs(y) < 36 || !ap.sel) return; if (y < 0) ap.full = true; else if (ap.full) ap.full = false; else { close(); return; } $('#apSh').classList.toggle('full', ap.full); ap.skip = Date.now(); });
  box.addEventListener('click', e => { if (ap.skip && Date.now() - ap.skip < 300) { e.stopPropagation(); ap.skip = 0; } }, true);
  window.addEventListener('resize', () => { if (on()) setTimeout(() => { if (on()) { fit(); paint(); if (ap.sel) center(ap.sel); } }, 150); });

  window.apUI = { show, back: () => { if (ap.kb) { kbEnd(); return true; } if (ap.find) { findEnd(); return true; } if (ap.sel) { if (ap.full) { ap.full = false; $('#apSh').classList.remove('full'); } else close(); return true; } return false; }, ap };
})();
