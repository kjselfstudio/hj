// 편의 › 학원 (웹 1210-625): 초 · 중 · 고 학생이 다니는 가까운 학원 · 교습소 · 운동
//   공부 · 예체능 = 나이스 교육정보 개방 포털 '학원교습소정보'(acaInsTiInfo, 학교와 같은 키 · 웹에서 바로 됨): 시도 교육청 + 시군구로 그 동네 전부
//     (분야 · 교습과정 · 정원 · 개원일 · 1인 수강료(신고) · 주소 · 전화. 위치는 없어서 도로명 주소를 카카오 주소 검색으로 바꿈 → ac.geo에 기억)
//     수학 · 영어 등은 나이스가 '보습' 하나로만 줘서 학원 이름 · 수강료 글에서 찾음 · 직업기술 · 기타(애견미용 등) · 성인만 적힌 곳은 뺌 (사용자 2026-12-28: 초 · 중 · 고)
//   운동(태권도 · 합기도 · 검도 · 줄넘기 · 농구 · 축구 · 수영 · 발레) = 학원이 아니라 체육시설이라 나이스에 없음 → 카카오 장소 검색(가까운 순)
//   카카오 행정구역(법정동)으로 시도 · 시군구를 정함: 광주는 '전남광주통합특별시'로 나옴 · 수원시 영통구처럼 시 아래 구면 나이스는 '수원시'로 묻고 주소로 그 구만
(() => {
  'use strict';
  const A = window.acKit, { esc, store } = A, $ = (s, r) => (r || document).querySelector(s);
  const box = $('#acBox');
  const NEIS = 'https://open.neis.go.kr/hub/acaInsTiInfo', NK = '78092c68b9734c26a166c1b9c0680bfc';
  const ac = { c: '', open: false, p: null, z: null, L: [], er: '', run: 0, sel: null, find: '', ov: [], n: 40, at: 0, gN: 0, gT: 0, kk: false };

  // ---------- 분야 (칸: 키, 이름, 그림, 색) ----------
  const G1 = [['math', '수학', 'math', '#4f8cff'], ['eng', '영어', 'eng', '#ff8a5c'], ['kor', '국어·논술', 'book', '#3fbf98'], ['sci', '과학', 'flask', '#40b9d2'],
    ['soc', '사회·역사', 'globe', '#b48cf0'], ['code', '코딩', 'code', '#6f9cff'], ['lang', '외국어', 'talk', '#e8b22c'], ['etc', '보습·종합', 'pen', '#9a96ad'], ['read', '독서실', 'lamp', '#8fb8a0']];
  const G2 = [['mus', '피아노·음악', 'note', '#f08cb5'], ['art', '미술', 'palette', '#f0a35e'], ['dance', '발레·무용', 'spark', '#ff8fb1'], ['go', '바둑·서예', 'stone', '#8f9bb3']];
  const G3 = [['tkd', '태권도', 'kick', '#ff7a70'], ['hap', '합기도·검도', 'sword', '#c2a46f'], ['jump', '줄넘기', 'rope', '#45b884'], ['bb', '농구', 'bball', '#f08a24'], ['fb', '축구', 'fball', '#2f9e74'], ['swim', '수영', 'wave', '#3f8fd2']];
  const ALL = [...G1, ...G2, ...G3], chOf = k => ALL.find(v => v[0] === k);
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="M15.5 15.5l5 5"/>', me: '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>',
    star: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>', starf: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/>',
    nav: '<path d="M12 3l7.5 17.5L12 16.5 4.5 20.5z"/>', tel: '<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
    re: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5V9H15"/>', chev: '<path d="M6 9l6 6 6-6"/>', photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8"/>',
    won: '<path d="M4 7l3 11 3-8h4l3 8 3-11M3 11h18M3 14h18"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.4"/>',
    all: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
    math: '<path d="M6.5 4v6M3.5 7h6M14.5 7h6M4 15.5l5 5M9 15.5l-5 5M14.5 16h6M14.5 20h6"/>', eng: '<path d="M4.5 19L9 5h1.5l4.5 14M6.2 14h7.1"/><path d="M16.5 10.5h4M18.5 8.5v4"/>',
    book: '<path d="M4 5.5c2.5-1 5.5-1 8 .8 2.5-1.8 5.5-1.8 8-.8v13c-2.5-1-5.5-1-8 .8-2.5-1.8-5.5-1.8-8-.8z"/><path d="M12 6.3v13.2"/>', flask: '<path d="M9.5 3.5h5M10.5 3.5v5.5L5 18.5a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9V3.5"/><path d="M7.5 14.5h9"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>',
    code: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.5 5l-3 14"/>', talk: '<path d="M4 5.5h11a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 15 14.5H9l-3.5 3v-3H4A1.5 1.5 0 0 1 2.5 13V7A1.5 1.5 0 0 1 4 5.5z"/><path d="M16.5 9.5H20a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-1v2.5l-3-2.5h-3.5"/>',
    pen: '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13 7l4 4"/>', lamp: '<path d="M8 3.5h8l3 7H5z"/><path d="M12 10.5v8M7.5 20.5h9"/>',
    note: '<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>', palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.5-1-2.6 0-1 .8-1.7 1.8-1.7h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1.2"/><circle cx="10.5" cy="7.3" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
    spark: '<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z"/><path d="M18 15.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/>', stone: '<circle cx="8.5" cy="9" r="4"/><circle cx="15.5" cy="15" r="4"/><path d="M3.5 18.5h5M15.5 3.5v5"/>',
    kick: '<circle cx="14" cy="4.8" r="2"/><path d="M13 8.5l-3.5 4 3 3-1 5M9.5 12.5L4 11.5M13 8.5l3.5 2.5 4.5-2"/>', sword: '<path d="M18.5 3.5l2 2-11 11-2-2z"/><path d="M6 14l4 4M5 19l2-2M3.5 20.5l1.5-1.5"/>',
    rope: '<circle cx="12" cy="5" r="2"/><path d="M12 7.5v6.5l-3 6M12 14l3 6M8 10h8"/><path d="M5 10c-1.5 4 0 9 7 9.5s8.5-5.5 7-9.5"/>', bball: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c2.5 2 2.5 10 0 12M18 6c-2.5 2-2.5 10 0 12"/>',
    fball: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.2l3.2 2.3-1.2 3.7h-4l-1.2-3.7zM12 8.2V4M15.2 10.5l4-1.3M14 14.2l2.5 3.3M10 14.2l-2.5 3.3M8.8 10.5l-4-1.3"/>', wave: '<path d="M3 9c3-2 6 2 9 0s6-2 9 0M3 14c3-2 6 2 9 0s6-2 9 0M3 19c3-2 6 2 9 0s6-2 9 0"/><circle cx="15" cy="4.5" r="1.8"/>'
  };
  const ic = (k, w, sw) => `<svg viewBox="0 0 24 24" width="${w || 22}" height="${w || 22}" fill="none" stroke="currentColor" stroke-width="${sw || 2.2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;

  // ---------- 모양 (병원과 같은 짜임 · 살구 · 노랑 · 하늘 파스텔) ----------
  const DK = '--ac: #f0a35e; --acd: #ffc58f; --acs: #3d2c1c; --lav: #b9a8ff; --lavs: #2b2744; --blue: #a3bdf6; --blues: #1e2940; --go: #f0a35e; --goc: #2b1806; --star: #f5c45e; --tb: var(--panel); --tf: #fff; --gl: rgba(255,255,255,.1); --gl2: rgba(34,36,48,.82); --hero: linear-gradient(155deg, #3a2c1d 0%, #2a2a40 55%, #1d3340 100%); --dh: linear-gradient(165deg, #3a2c1d 0%, #262a40 60%, var(--bg) 100%); --ht: #f2eee8; --hs: #f3c99b; --hm: #c2bcb2; --sh: 0 1px 2px rgba(0,0,0,.3), 0 6px 18px rgba(0,0,0,.22);';
  const css = document.createElement('style'); css.textContent = `
  .ac { --ac: #f6b26b; --acd: #a85a12; --acs: #fff0e0; --lav: #7b63d6; --lavs: #eeebfc; --blue: #4f74c9; --blues: #e3ecfd; --go: #ffc993; --goc: #5a2e05; --star: #f2b84b; --tb: #fff; --tf: #000; --gl: rgba(255,255,255,.6); --gl2: rgba(255,255,255,.82); --hero: linear-gradient(155deg, #ffe2c4 0%, #fff1c9 50%, #d9ecfb 100%); --dh: linear-gradient(165deg, #ffe2c4 0%, #fff1d6 60%, var(--bg) 100%); --ht: #3d2f22; --hs: #9a6a3a; --hm: #6d6258; --sh: 0 1px 2px rgba(120,80,40,.06), 0 6px 18px rgba(120,80,40,.09); position: relative; margin: -12px -12px -24px; overflow: hidden; word-break: keep-all; }
  :root[data-theme="dark"] .ac { ${DK} }
  @media (prefers-color-scheme: dark) { :root[data-theme="auto"] .ac { ${DK} } }
  .ac [hidden] { display: none !important; } .ac button { border: 0; background: none; padding: 0; margin: 0; color: inherit; font: inherit; cursor: pointer; } .ac svg { display: block; flex: none; } .ac a { color: inherit; text-decoration: none; }
  .ac-sc { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 12px calc(28px + env(safe-area-inset-bottom)); }
  .ac-hd { display: flex; gap: 8px; align-items: center; } .ac .ac-ib { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); }
  .ac-hero { position: relative; z-index: 4; margin: 0 -12px 2px; padding: 12px 16px 16px; border-radius: 0 0 26px 26px; background: var(--hero); }
  .ac .ac-hero .ac-ib { background: var(--gl); box-shadow: none; color: var(--ht); } .ac-hero h1 { flex: 1; min-width: 0; margin: 0; font-size: 24px; font-weight: 900; line-height: 1.2; letter-spacing: -.8px; color: var(--ht); } .ac-hero h1 small { display: block; margin-top: 2px; font-size: 13px; font-weight: 700; letter-spacing: 0; color: var(--hs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ac-fd { position: relative; margin-top: 14px; } .ac-fd > svg { position: absolute; left: 14px; top: 15px; color: var(--muted); pointer-events: none; }
  .ac-fd input { display: block; box-sizing: border-box; width: 100%; height: 52px; padding: 0 14px 0 44px; border: 0; border-radius: 17px; background: var(--panel); color: var(--text); box-shadow: 0 6px 18px rgba(140,100,60,.12); font: inherit; font-size: 16px; font-weight: 700; outline: none; } .ac-fd input:focus { box-shadow: 0 0 0 2px var(--ac), 0 6px 18px rgba(140,100,60,.12); }
  .ac-h3 { display: flex; align-items: center; gap: 6px; margin: 16px 2px 9px; font-size: 15px; font-weight: 900; letter-spacing: -.3px; } .ac-h3 > svg { color: var(--star); } .ac .ac-h3 .mr { margin-left: auto; color: var(--acd); font-size: 13px; font-weight: 800; }
  .ac-fv { display: flex; gap: 8px; margin: -2px -12px -8px; padding: 2px 12px 10px; overflow-x: auto; scrollbar-width: none; } .ac-fv::-webkit-scrollbar, .ac-chips::-webkit-scrollbar { display: none; }
  .ac .ac-fv button { flex: none; width: 168px; padding: 11px 12px; border-radius: 16px; background: var(--panel); box-shadow: var(--sh); text-align: left; } .ac-fv b { display: block; font-size: 14.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ac-fv small { display: block; margin-top: 5px; font-size: 12px; font-weight: 700; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ac-gr { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .ac .ac-gr button { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 11px 2px 10px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 12.5px; font-weight: 800; line-height: 1.2; letter-spacing: -.4px; text-align: center; }
  .ac-gr i { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 15px; background: color-mix(in srgb, var(--c) 20%, var(--tb)); color: color-mix(in srgb, var(--c) 82%, var(--tf)); }
  .ac .ac-gr button.on { background: var(--acs); color: var(--acd); box-shadow: inset 0 0 0 2px var(--ac), var(--sh); }
  .ac-chips { display: flex; gap: 6px; margin: 12px -12px -4px; padding: 2px 12px 6px; overflow-x: auto; scrollbar-width: none; }
  .ac .ac-chips button { flex: none; display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 12px; border-radius: 19px; background: var(--acs); color: var(--acd); box-shadow: inset 0 0 0 2px var(--ac); font-size: 13.5px; font-weight: 800; white-space: nowrap; } .ac-chips small { font-size: 11.5px; font-weight: 800; opacity: .75; }
  .ac-mapw { position: relative; z-index: 0; height: 230px; margin-top: 12px; border-radius: 20px; overflow: hidden; background: var(--panel2); box-shadow: var(--sh); } #acMap { position: absolute; inset: 0; }
  .ac .ac-here { position: absolute; z-index: 3; left: 50%; bottom: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 5px; height: 36px; padding: 0 14px; border-radius: 18px; background: var(--panel); color: var(--acd); box-shadow: 0 3px 10px rgba(60,70,110,.25); font-size: 13.5px; font-weight: 900; white-space: nowrap; }
  .ac-rad { position: absolute; z-index: 3; left: 8px; top: 8px; padding: 4px 9px; border-radius: 9px; background: rgba(255,255,255,.88); color: #6a4a2a; font-size: 12px; font-weight: 800; pointer-events: none; }
  .ac .ac-pin { display: grid; place-items: center; width: 28px; height: 28px; } .ac .ac-pin i { width: 14px; height: 14px; border-radius: 50%; background: #f0a35e; border: 2.5px solid #fff; box-shadow: 0 1px 5px rgba(40,40,80,.35); } .ac .ac-pin.k i { background: #5d9be8; } .ac .ac-pin.on { width: auto; height: auto; padding: 4px 10px 5px; border-radius: 11px; background: #c26a1d; color: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.3); font-size: 13px; font-weight: 900; white-space: nowrap; } .ac .ac-pin.on i { display: none; }
  .ac-msg { margin: 12px 2px 0; font-size: 14px; font-weight: 700; color: var(--muted); line-height: 1.5; }
  .ac-cnt { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 2px 8px; font-size: 13.5px; font-weight: 800; color: var(--muted); } .ac-cnt b { color: var(--text); } .ac-cnt .w { flex: none; color: var(--acd); font-size: 12.5px; }
  .ac .ac-row { display: block; cursor: pointer; width: 100%; margin-bottom: 9px; padding: 13px 13px 12px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); text-align: left; }
  .ac-r1 { display: flex; align-items: flex-start; gap: 10px; } .ac-rn { flex: 1; min-width: 0; } .ac-rn b { display: block; font-size: 16.5px; font-weight: 900; letter-spacing: -.4px; } .ac-rn small { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 700; color: var(--muted); } .ac-r1 em { flex: none; font-style: normal; font-size: 15px; font-weight: 900; color: var(--text); }
  .ac-st { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 9px; }
  .ac-lv { display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: 8px; font-size: 12px; font-weight: 900; } .ac-lv.e { background: #fff0d9; color: #b86a0c; } .ac-lv.m { background: #e3f3ea; color: #2a8a5c; } .ac-lv.h { background: #e6ecfd; color: #4462b8; } .ac-lv.k { background: var(--blues); color: var(--blue); }
  :root[data-theme="dark"] .ac-lv.e { background: #3b2d16; color: #f2c26b; } :root[data-theme="dark"] .ac-lv.m { background: #17362b; color: #6fd9a9; } :root[data-theme="dark"] .ac-lv.h { background: #1e2940; color: #a3bdf6; }
  .ac-fee { display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: 8px; background: var(--panel2); color: var(--text); font-size: 12px; font-weight: 800; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ac-ac { display: flex; gap: 7px; margin-top: 11px; } .ac .ac-ac > * { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; height: 42px; border-radius: 13px; background: var(--panel2); color: var(--text); font-size: 14px; font-weight: 800; white-space: nowrap; } .ac .ac-ac .go { flex: 1.3; background: var(--go); color: var(--goc); }
  .ac .ac-ac .sv { cursor: pointer; } .ac .ac-ac .sv.on svg { color: var(--star); } .ac .ac-ac .sv.on svg path { fill: currentColor; }
  .ac .ac-mr { width: 100%; height: 46px; border-radius: 14px; background: var(--panel); box-shadow: var(--sh); font-size: 14.5px; font-weight: 800; color: var(--muted); } .ac-nt { margin: 14px 4px 0; font-size: 12.5px; line-height: 1.55; color: var(--muted); }
  .ac-dt { position: absolute; z-index: 8; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .ac-ds { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 14px calc(26px + env(safe-area-inset-bottom)); }
  .ac-dbar { position: sticky; z-index: 3; top: 0; height: 0; } .ac-dbar > div { display: flex; justify-content: space-between; padding-top: 10px; pointer-events: none; } .ac-dbar button { pointer-events: auto; }
  .ac .ac-dbar .ac-ib { background: var(--gl2); color: var(--ht); box-shadow: 0 2px 8px rgba(40,40,80,.12); } .ac .ac-dbar .st.on { color: var(--star); } .ac-dbar .st.on path { fill: currentColor; }
  .ac-dh { margin: 0 -14px; padding: 64px 16px 16px; border-radius: 0 0 26px 26px; background: var(--dh); } .ac-dh h2 { margin: 0 2px 4px; font-size: 25px; font-weight: 900; line-height: 1.25; letter-spacing: -.8px; color: var(--ht); } .ac-dh p { margin: 0 2px; font-size: 13.5px; font-weight: 700; color: var(--hs); } .ac-dh .ac-st { margin-top: 10px; }
  .ac-qa { display: grid; gap: 8px; margin-top: 14px; } .ac .ac-q { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 11px 0 9px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 12.5px; font-weight: 800; white-space: nowrap; }
  .ac-q i { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 14px; background: var(--q, var(--acs)); color: var(--qc, var(--acd)); } .ac-q.go i { background: var(--go); color: var(--goc); } .ac .ac-q.wide { flex-direction: row; justify-content: center; gap: 12px; font-size: 16px; } .ac-q.wide i { width: 54px; height: 54px; border-radius: 18px; }
  .ac-sec { margin-top: 12px; padding: 13px 14px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); } .ac-sec h4 { display: flex; align-items: center; gap: 7px; margin: 0 0 10px; font-size: 15px; font-weight: 900; } .ac-sec h4 > svg { color: var(--acd); } .ac-sec h4 small { margin-left: auto; font-size: 11.5px; font-weight: 700; color: var(--muted); text-align: right; }
  .ac-tb { border-radius: 14px; background: var(--panel2); overflow: hidden; } .ac-tb > div { display: flex; gap: 10px; align-items: baseline; padding: 9px 12px; font-size: 14.5px; } .ac-tb > div + div { border-top: 1px solid var(--line); } .ac-tb span { flex: 1; min-width: 0; color: var(--text); font-weight: 700; } .ac-tb b { flex: none; font-weight: 900; font-variant-numeric: tabular-nums; } .ac-tb .k { flex: none; width: 70px; color: var(--muted); }
  .ac-sec .ac-nt { margin: 9px 2px 0; } .ac-kkn { margin: 7px 4px 0; font-size: 12px; font-weight: 700; color: var(--muted); text-align: right; }
  .ac-kkw { position: absolute; z-index: 9; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .ac-kkw .ac-hd { padding: 10px 12px; } .ac-kkw h3 { flex: 1; min-width: 0; margin: 0; font-size: 17px; font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .ac-kkf { position: relative; flex: 1; margin: 0 8px 8px; border-radius: 16px; overflow: hidden; background: #fff; box-shadow: var(--sh); } .ac-kkf p { position: absolute; inset: 40% 0 auto; margin: 0; text-align: center; color: #667; font-size: 15px; font-weight: 700; } .ac-kkf iframe { position: relative; display: block; width: 100%; height: 100%; border: 0; background: transparent; }
  .ac-rvf { display: flex; flex-direction: column; overflow-y: auto; background: var(--card, #fff); } .ac-rvn { display: flex; align-items: center; gap: 8px; margin: 12px 12px 10px; padding: 10px 12px; border-radius: 12px; background: var(--lavs); color: var(--ink); font-size: 14px; font-weight: 700; line-height: 1.4; } .ac-rvn svg { flex: none; color: var(--lav); }
  .ac-rv { position: relative; flex: none; height: 46vh; min-height: 240px; margin: 0 12px; border-radius: 14px; overflow: hidden; background: #dfe3ea; } .ac-rv p, .ac-rvf .ac-rv p { position: absolute; inset: 45% 0 auto; margin: 0; text-align: center; color: #667; font-size: 15px; font-weight: 700; }
  .ac-rvm { flex: none; height: 150px; margin: 10px 12px 0; border-radius: 14px; overflow: hidden; } .ac-rvt { margin: 10px 12px 14px; }
  @media (min-width: 700px) { .ac { width: 100vw; margin-left: calc(50% - 50vw); margin-right: 0; } .ac-sc, .ac-ds { padding-left: max(12px, calc(50vw - 330px)); padding-right: max(12px, calc(50vw - 330px)); } }`;
  document.head.appendChild(css);

  // ---------- 거리 ----------
  const km = (a, b, c, d) => { const x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180, s = Math.sin(x / 2) ** 2 + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
  const kmTxt = d => d == null ? '' : d < 1 ? `${Math.round(d * 1000 / 10) * 10}m` : `${d < 10 ? d.toFixed(1) : Math.round(d)}km`;
  const nz = s => String(s || '').replace(/\s+|\(.*?\)|[·.,\-]/g, '').toLowerCase();
  const telD = s => String(s || '').replace(/\D/g, '');

  // ---------- 동네 (카카오 행정구역 → 나이스 시도 교육청 · 시군구) ----------
  const ATPT = [[/서울/, 'B10'], [/부산/, 'C10'], [/대구/, 'D10'], [/인천/, 'E10'], [/대전/, 'G10'], [/울산/, 'H10'], [/세종/, 'I10'], [/경기/, 'J10'], [/강원/, 'K10'], [/충청북|충북/, 'M10'], [/충청남|충남/, 'N10'], [/전라북|전북/, 'P10'], [/경상북|경북/, 'R10'], [/경상남|경남/, 'S10'], [/제주/, 'T10']];
  const atpt = (d1, d2) => { if (/광주/.test(d1) && (/광역/.test(d1) || /^(동구|서구|남구|북구|광산구)$/.test(d2))) return 'F10'; if (/전라남|전남/.test(d1)) return 'Q10'; const x = ATPT.find(([re]) => re.test(d1)); return x ? x[1] : ''; };
  async function region(p) {
    const { j } = await A.kk(`/v2/local/geo/coord2regioncode.json?x=${p.lng.toFixed(6)}&y=${p.lat.toFixed(6)}`);
    const d = ((j && j.documents) || []).find(x => x.region_type === 'B') || ((j && j.documents) || [])[0]; if (!d) throw new Error('동네를 알 수 없어요');
    const w = String(d.region_2depth_name || '').split(/\s+/), a = atpt(d.region_1depth_name, w[0]); if (!a) throw new Error('이 지역은 학원 정보를 찾지 못했어요');
    return { a, zn: a === 'I10' ? '' : w[0], sub: w[1] || '', dong: d.region_3depth_name || '', nm: [w.join(' '), d.region_3depth_name].filter(Boolean).join(' ') };
  }

  // ---------- 나이스 학원교습소정보 ----------
  const RL = { b: /보습/, j: /종합/, g: /국제화/, y: /예능/, k: /기예/, r: /독서실/, i: /^정보$/ };
  const RE = { math: /수학|매쓰|매스|math|연산|사고력셈/i, eng: /영어|잉글|english|파닉스|\beng/i, kor: /국어|논술|독서|글쓰기|한자|한문|문해|토론|속독/, sci: /과학|사이언스|science|물리|화학|생명과학|지구과학|실험/i, soc: /사회|역사|한국사/,
    code: /코딩|로봇|소프트웨어|컴퓨터|프로그래밍|\bSW\b|아두이노|정보올림/i, mus: /음악|피아노|바이올린|첼로|플루트|플룻|통기타|드럼|보컬|성악|뮤직|오케스트라|현악|관악|우쿨렐레|색소폰/, art: /미술|아트|그림|드로잉|디자인|만화|웹툰|소묘|수채/, dance: /발레|무용/, go: /바둑|서예|주산|암산|공예|종이접기|캘리|체스/ };
  const ADULT = /성인|일반인|자격증|취업|공무원|간호|미용|바리스타|애견|조리|운전|요양|부동산|세무|회계|직장인/, KID = /초등|중등|고등|유아|어린이|키즈|학생|초\s?\d|중\s?\d|고\s?\d|수능|입시|주니어|청소년/;
  const lvOf = r => { const t = r.n + ' ' + r.fee, L = []; if (/초등|초\s?[1-6](?!\d)|유아|어린이|키즈|유치/.test(t)) L.push('e'); if (/중등|중학|중\s?[1-3](?!\d)/.test(t)) L.push('m'); if (/고등|고교|고\s?[1-3](?!\d)|수능|재수/.test(t)) L.push('h'); return L; };
  const LVN = { e: '초등', m: '중등', h: '고등' };
  const nr = r0 => { const r = {}; for (const k in r0) { const v = r0[k]; r[k] = v == null || /^\s*(null|undefined|-)\s*$/i.test(String(v)) ? '' : v; } /* 나이스가 빈 칸을 'null' 글자로 줄 때 */ const x = { id: 'n' + (r.ACA_ASNUM || r.ACA_NM), src: 'n', n: String(r.ACA_NM || '').trim(), rl: r.REALM_SC_NM || '', cr: [r.LE_ORD_NM, r.LE_CRSE_LIST_NM, r.LE_CRSE_NM].map(v => String(v || '').trim()).filter((v, i, a) => v && a.indexOf(v) === i).join(' · '),
    fee: String(r.PSNBY_THCC_CNTNT || '').trim(), tel: String(r.FA_TELNO || '').trim(), a: String(r.FA_RDNMA || '').trim(), a2: String(r.FA_RDNDA || '').replace(/^\s*,\s*/, '').trim(), cap: +r.TOFOR_SMTOT || 0, est: r.ESTBL_YMD || '', ty: r.ACA_INSTI_SC_NM || '', br: r.BRHS_ACA_YN === 'Y' }; x.dong = ((x.a2.match(/\(([^,)]+)/) || [])[1] || '').trim(); x.lv = lvOf(x); return x; };
  const keep = r => !/직업기술|기타/.test(r.rl) && !(ADULT.test(r.n + ' ' + r.fee) && !KID.test(r.n + ' ' + r.fee));
  const isStudy = r => RL.b.test(r.rl) || RL.j.test(r.rl) || RL.g.test(r.rl) || RL.i.test(r.rl);
  const tx = r => r.n + ' ' + r.fee + ' ' + r.cr;
  function pass(r, c) {
    if (!c) return true; const t = tx(r);
    if (c === 'math' || c === 'kor' || c === 'sci' || c === 'soc') return isStudy(r) && RE[c].test(t);
    if (c === 'eng') return (isStudy(r)) && RE.eng.test(t);
    if (c === 'code') return RL.i.test(r.rl) || (isStudy(r) && RE.code.test(t));
    if (c === 'lang') return RL.g.test(r.rl);
    if (c === 'etc') return (RL.b.test(r.rl) || RL.j.test(r.rl)) && !['math', 'eng', 'kor', 'sci', 'soc', 'code'].some(k => RE[k].test(t));
    if (c === 'read') return RL.r.test(r.rl);
    if (c === 'mus') return RL.y.test(r.rl) && (/음악/.test(r.cr) || RE.mus.test(t));
    if (c === 'art') return RL.y.test(r.rl) && (/미술/.test(r.cr) || RE.art.test(t));
    if (c === 'dance') return /무용/.test(r.cr) || RE.dance.test(r.n);
    if (c === 'go') return RL.k.test(r.rl) || RE.go.test(r.n + ' ' + r.cr);
    return false;
  }
  const ZC = new Map();
  async function neisPage(z, pi) {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(`${NEIS}?KEY=${NK}&Type=json&pIndex=${pi}&pSize=1000&ATPT_OFCDC_SC_CODE=${z.a}${z.zn ? `&ADMST_ZONE_NM=${encodeURIComponent(z.zn)}` : ''}`, { signal: ctl.signal });
      const j = await r.json(), b = j.acaInsTiInfo; if (!b) { if (j.RESULT && /INFO-200/.test(j.RESULT.CODE || '')) return { n: 0, L: [] }; throw new Error('나이스 학원 정보를 받지 못했어요'); }
      return { n: +b[0].head[0].list_total_count || 0, L: (b[1] && b[1].row) || [] };
    } catch (e) { throw new Error(e && e.name === 'AbortError' ? '나이스 서버가 늦게 답해요. 잠시 뒤 다시 해 보세요' : (e && e.message) || '나이스 학원 정보를 받지 못했어요'); } finally { clearTimeout(tm); }
  }
  async function zoneRows(z) {
    const key = `${z.a}|${z.zn}|2`; /* |2 = 626: 예전 기억에 남은 null 글자 버림 */ if (ZC.has(key)) return ZC.get(key);
    const m = store.get('ac.z', null, o => o && o.k && Array.isArray(o.R)); if (m && m.k === key && Date.now() - m.t < 7 * 864e5) { ZC.set(key, m.R); return m.R; }
    const f = await neisPage(z, 1); let L = f.L; const pages = Math.min(8, Math.ceil(f.n / 1000));
    if (pages > 1) (await Promise.all(Array.from({ length: pages - 1 }, (_, i) => neisPage(z, i + 2)))).forEach(x => { L = L.concat(x.L); });
    const R = L.map(nr).filter(keep); ZC.set(key, R);
    try { const s = JSON.stringify({ k: key, t: Date.now(), R }); if (s.length < 900000) store.set('ac.z', JSON.parse(s)); } catch { }
    return R;
  }

  // ---------- 주소 → 위치 (카카오 주소 검색, 기억) ----------
  const GEO = store.get('ac.geo', {}, o => o && typeof o === 'object' && !Array.isArray(o));
  let geoSaveT = 0;
  const geoSave = () => { clearTimeout(geoSaveT); geoSaveT = setTimeout(() => { const k = Object.keys(GEO); if (k.length > 5000) k.slice(0, k.length - 5000).forEach(x => delete GEO[x]); try { store.set('ac.geo', GEO); } catch { } }, 800); };
  async function geo1(a) {
    try { const { j } = await A.kk(`/v2/local/search/address.json?query=${encodeURIComponent(a)}&size=1`); if (!j || !j.documents) return; const d = j.documents[0]; GEO[a] = d ? [+(+d.y).toFixed(6), +(+d.x).toFixed(6)] : 0; } catch { }
  }
  const putGeo = r => { if (r.la != null || !r.a) return; const g = GEO[r.a]; if (g) { r.la = g[0]; r.ln = g[1]; } else if (g === 0) r.la = r.ln = NaN; };
  async function geoRun(L, my) {
    L.forEach(putGeo);
    const dong = ac.z && ac.z.dong, todo = [...new Set(L.filter(r => r.la == null && r.a && !(r.a in GEO)).sort((x, y) => (x.dong === dong ? 0 : 1) - (y.dong === dong ? 0 : 1)).map(r => r.a))];
    ac.gT = todo.length; ac.gN = 0; if (!todo.length) return;
    let i = 0, last = 0; const step = () => { L.forEach(putGeo); if (Date.now() - last > 500) { last = Date.now(); paint(); pins(); } };
    const worker = async () => { while (i < todo.length && my === ac.run) { const a = todo[i++]; await geo1(a); ac.gN++; step(); } };
    await Promise.all(Array.from({ length: 6 }, worker));
    geoSave(); if (my !== ac.run) return; ac.gT = 0; L.forEach(putGeo); paint(); pins();
  }

  // ---------- 운동 · 이름 찾기 (카카오 장소) ----------
  const T = d => (d.place_name || '') + ' ' + (d.category_name || '');
  const KQ = {
    tkd: { q: ['태권도'], ok: d => /태권/.test(T(d)) },
    hap: { q: ['합기도', '검도'], ok: d => /합기|검도/.test(T(d)) },
    jump: { q: ['줄넘기'], ok: d => /줄넘기|점프/.test(d.place_name) || /줄넘기/.test(d.category_name) },
    /* (2026-12-28 시험) 카카오 분류: '스포츠,레저 > 농구 · 축구' = 교실 · 클럽, '농구 > 농구장' · '축구 > 축구장 · 풋살장' = 그냥 운동장 → 분류로 가름 */
    bb: { q: ['농구교실', '농구'], ok: d => / > 농구$/.test(d.category_name) || (/농구/.test(d.place_name) && /교실|클럽|아카데미|스쿨|유소년|키즈/.test(d.place_name) && !/농구장/.test(T(d))) },
    fb: { q: ['축구', '유소년축구', '풋살교실'], ok: d => / > 축구$/.test(d.category_name) || (/축구|풋살|FC|풋볼/i.test(d.place_name) && /교실|클럽|아카데미|스쿨|유소년|키즈|축구단|FC/i.test(d.place_name) && !/축구장|풋살장|풋살파크/.test(T(d))) },
    swim: { q: ['수영장', '어린이수영'], ok: d => /수영장/.test(d.category_name) && !/주차장|수영복|용품|사우나|찜질/.test(d.place_name) },
    dance: { q: ['발레'], ok: d => /발레|무용/.test(T(d)) && !/필라테스|요가|바레/.test(d.place_name) }
  };
  const SPORT = new Set(['tkd', 'hap', 'jump', 'bb', 'fb', 'swim']);
  const kr = d => ({ id: 'k' + d.id, src: 'k', kid: d.id, n: d.place_name, cat: String(d.category_name || '').split(' > ').slice(-2).join(' · '), tel: d.phone || '', a: d.road_address_name || d.address_name || '', la: +d.y, ln: +d.x, lv: [] });
  async function kkWord(q, p, cat) {
    const one = pg => A.kk(`/v2/local/search/keyword.json?query=${encodeURIComponent(q)}&x=${p.lng.toFixed(6)}&y=${p.lat.toFixed(6)}&radius=5000&sort=distance&size=15&page=${pg}${cat ? `&category_group_code=${cat}` : ''}`).then(({ j }) => j || {}).catch(() => ({}));
    const f = await one(1); let D = f.documents || []; const n = Math.min(3, Math.ceil(((f.meta && f.meta.pageable_count) || 0) / 15));
    if (n > 1) (await Promise.all(Array.from({ length: n - 1 }, (_, i) => one(i + 2)))).forEach(x => { D = D.concat(x.documents || []); });
    return D;
  }
  // 나이스 줄과 카카오 장소가 같은 곳이면 하나로 (전화 · 이름)
  function merge(L, K) {
    const out = L.slice();
    for (const k of K) {
      const t = telD(k.tel), n = nz(k.n).replace(/(교습소|학원|아카데미)$/, '');
      const m = out.find(r => r.src === 'n' && ((t.length >= 9 && telD(r.tel) === t) || (n.length >= 2 && nz(r.n).replace(/(교습소|학원|아카데미)$/, '') === n)));
      if (m) { if (!m.kid) m.kid = k.kid; if (m.la == null || isNaN(m.la)) { m.la = k.la; m.ln = k.ln; } } else out.push(k);
    }
    return out;
  }

  function nearDup() {
    const N = ac.L.filter(r => r.src === 'n' && r.la != null && !isNaN(r.la)), keepK = []; N.forEach(x => { delete x.kid2; });
    for (const r of ac.L) { if (r.src !== 'k') continue; const m = N.find(x => !x.kid2 && km(x.la, x.ln, r.la, r.ln) < .04); if (m) { m.kid2 = 1; if (!m.kid) m.kid = r.kid; } else keepK.push(r); }
    if (keepK.length !== ac.L.filter(r => r.src === 'k').length) ac.L = ac.L.filter(r => r.src === 'n' || keepK.includes(r));
  }
  // ---------- 불러오기 ----------
  async function load() {
    const my = ++ac.run, p = ac.p; ac.er = ''; ac.L = []; ac.n = 40; ac.gT = 0; ac.at = Date.now(); ac.busy = true; paint(); pins();
    try {
      const z = ac.z && ac.z.p && km(ac.z.p.lat, ac.z.p.lng, p.lat, p.lng) < .3 ? ac.z : Object.assign(await region(p), { p }); if (my !== ac.run) return; ac.z = z;
      const c = ac.find ? '' : ac.c; let L = [];
      if (!SPORT.has(c)) {
        const R = await zoneRows(z); if (my !== ac.run) return;
        L = R.filter(r => (!z.sub || r.a.includes(z.sub)) && pass(r, c));
        if (ac.find) { const q = nz(ac.find); L = R.filter(r => nz(r.n).includes(q)); }
      }
      if (KQ[c] || ac.find) {
        const qs = ac.find ? [[ac.find, 'AC5']] : KQ[c].q.map(q => [q, '']), K = [];
        for (const D of await Promise.all(qs.map(([q, cat]) => kkWord(q, p, cat)))) for (const d of D) if ((ac.find ? nz(d.place_name).includes(nz(ac.find)) : KQ[c].ok(d)) && !K.some(x => x.kid === d.id)) K.push(kr(d));
        if (my !== ac.run) return; L = merge(L, K);
      }
      L.forEach(putGeo); ac.L = L; if (KQ[c]) nearDup(); ac.busy = false; paint(); pins();
      await geoRun(L.filter(r => r.src === 'n'), my); if (my === ac.run && KQ[c]) { nearDup(); paint(); pins(); }
    } catch (e) { if (my !== ac.run) return; ac.busy = false; ac.er = (e && e.message) || '학원 정보를 받지 못했어요'; paint(); }
  }
  const located = () => ac.L.filter(r => r.la != null && !isNaN(r.la)).map(r => (r.d = ac.p ? km(ac.p.lat, ac.p.lng, r.la, r.ln) : null, r)).sort((a, b) => a.d - b.d);

  // ---------- 즐겨찾기 (ac.fav) ----------
  const favs = () => store.get('ac.fav', [], Array.isArray).filter(x => x && x.id), isFav = id => favs().some(x => x.id === id);
  function favTog(r) { const L = favs(), i = L.findIndex(x => x.id === r.id); if (i >= 0) L.splice(i, 1); else L.unshift({ id: r.id, n: r.n, la: r.la, ln: r.ln, a: r.a, tel: r.tel, s: subOf(r), kid: r.kid || '' }); store.set('ac.fav', L.slice(0, 40)); }

  // ---------- 화면 ----------
  const on = () => A.on(), K = () => window.kakao && window.kakao.maps;
  function fit() { const t = box.getBoundingClientRect().top + window.scrollY; box.style.height = Math.max(420, innerHeight - Math.round(t)) + 'px'; }
  function shell() {
    if ($('#acSc')) return;
    box.innerHTML = `<div class="ac-sc" id="acSc"><div class="ac-hero"><div class="ac-hd"><button type="button" class="ac-ib" data-ac="back" aria-label="뒤로">${ic('back')}</button><h1>학원<small id="acSub">초·중·고 학원 · 교습소 · 운동</small></h1><button type="button" class="ac-ib" data-ac="me" aria-label="내 위치에서 다시 찾기">${ic('me')}</button></div>`
      + `<div class="ac-fd">${ic('find', 21, 2.3)}<input id="acIn" type="search" enterkeyhint="search" autocomplete="off" placeholder="학원 이름으로 찾기"></div></div>`
      + `<div id="acFv"></div><div id="acTop"></div><div class="ac-mapw" id="acMw"><div id="acMap"></div><div class="ac-rad" id="acRad" hidden></div><button type="button" class="ac-here" data-ac="here" id="acHere" hidden>${ic('re', 16)}이 자리에서 다시 찾기</button></div><div id="acLs"></div></div><div class="ac-dt" id="acDt" hidden></div><div class="ac-kkw" id="acKk" hidden></div>`;
    $('#acIn').addEventListener('keydown', e => { if (e.key === 'Enter') { const v = e.target.value.trim(); e.target.blur(); ac.find = v; if (ac.p) load(); } });
    $('#acIn').addEventListener('input', e => { if (!e.target.value.trim() && ac.find) { ac.find = ''; if (ac.p) load(); } });
  }
  const grid = (t, G) => `<div class="ac-h3">${t}</div><div class="ac-gr">${G.map(([k, n, i, c]) => `<button type="button" data-ac="ch" data-k="${k}" class="${ac.c === k ? 'on' : ''}" style="--c:${c}"><i>${ic(i, 24, 2)}</i>${n}</button>`).join('')}</div>`;
  const rlS = s => String(s || '').replace(/^입시\.검정 및 /, '').replace(/\(대\)$/, ''); /* '입시.검정 및 보습' → '보습' · '예능(대)' → '예능' */
  const subOf = r => r.src === 'k' ? r.cat : [rlS(r.cr.split(' · ').pop() || r.rl), r.ty].filter(Boolean).join(' · ');
  const feeL = r => r.fee.split(/\s*,\s*(?=[^,]*:)/).map(v => { const m = v.match(/^(.*?)\s*:\s*([\d,]+)\s*원?$/); return m ? [m[1].trim(), +m[2].replace(/,/g, '')] : [v.trim(), 0]; }).filter(v => v[0] || v[1]);
  const won = n => !n ? '' : n % 10000 === 0 ? `${(n / 10000).toLocaleString()}만원` : n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만원` : `${n.toLocaleString()}원`;
  const feeTop = r => { const F = feeL(r).filter(v => v[1]); if (!F.length) return ''; const c = ac.c && RE[ac.c], f = (c && F.find(v => c.test(v[0]))) || F[0]; return `${esc(f[0].length > 12 ? f[0].slice(0, 12) + '…' : f[0])} ${won(f[1])}${F.length > 1 ? ` 외 ${F.length - 1}` : ''}`; };
  const lvH = r => (r.lv || []).map(l => `<span class="ac-lv ${l}">${LVN[l]}</span>`).join('');
  const telA = t => t ? `<a href="tel:${esc(telD(t))}">${ic('tel', 17)}전화</a>` : '';
  const svA = r => { const f = isFav(r.id); return `<span class="sv${f ? ' on' : ''}" role="button" tabindex="0" data-ac="sv" data-id="${esc(r.id)}">${ic('star', 17)}${f ? '저장됨' : '저장'}</span>`; };
  function rowH(r) {
    const ft = r.src === 'n' ? feeTop(r) : '';
    return `<div class="ac-row" role="button" tabindex="0" data-ac="open" data-id="${esc(r.id)}"><div class="ac-r1"><div class="ac-rn"><b>${esc(r.n)}</b><small>${esc(subOf(r))}</small></div><em>${kmTxt(r.d)}</em></div>`
      + `${lvH(r) || ft || r.src === 'k' ? `<div class="ac-st">${r.src === 'k' ? '<span class="ac-lv k">카카오 장소</span>' : ''}${lvH(r)}${ft ? `<span class="ac-fee">${ft}</span>` : ''}</div>` : ''}`
      + `<div class="ac-ac">${telA(r.tel)}${svA(r)}<span class="go" data-ac="go" data-id="${esc(r.id)}">${ic('nav', 17)}길안내</span></div></div>`;
  }
  function paint() {
    if (!$('#acSc')) return;
    const sub = $('#acSub'); if (sub) sub.textContent = ac.z ? `${ac.z.nm} 둘레 · 초·중·고` : '초·중·고 학원 · 교습소 · 운동';
    const F = favs(), fv = $('#acFv'), fh = F.length ? `<div class="ac-h3">${ic('starf', 16)}즐겨찾기</div><div class="ac-fv">${F.map(f => { const dd = ac.p && isFinite(f.la) ? km(ac.p.lat, ac.p.lng, f.la, f.ln) : null; return `<button type="button" data-ac="fav" data-id="${esc(f.id)}"><b>${esc(f.n)}</b><small>${esc(f.s || '')}${dd != null ? ` · ${kmTxt(dd)}` : ''}</small></button>`; }).join('')}</div>` : '';
    if (fv._h !== fh) { fv._h = fh; fv.innerHTML = fh; } fv.hidden = !fh;
    const top = $('#acTop'), ch = chOf(ac.c);
    if (ch && !ac.open && !ac.find) top.innerHTML = `<div class="ac-chips"><button type="button" data-ac="pick">${ic(ch[2], 16, 2)}${esc(ch[1])}<small>바꾸기</small>${ic('chev', 14)}</button></div>`;
    else if (ac.find) top.innerHTML = `<div class="ac-chips"><button type="button" data-ac="clr">'${esc(ac.find)}' 찾기<small>지우기</small></button></div>`;
    else top.innerHTML = `<div class="ac-h3">공부${ac.c ? '<button type="button" class="mr" data-ac="all">전체 학원 보기</button>' : ''}</div><div class="ac-gr">${G1.map(([k, n, i, c]) => `<button type="button" data-ac="ch" data-k="${k}" class="${ac.c === k ? 'on' : ''}" style="--c:${c}"><i>${ic(i, 24, 2)}</i>${n}</button>`).join('')}</div>` + grid('예체능', G2) + grid('운동', G3);
    const ls = $('#acLs');
    if (!ac.p) { ls.innerHTML = `<div class="ac-msg">${ac.er ? esc(ac.er) : '내 위치를 찾는 중…'}</div>`; return; }
    if (ac.er) { ls.innerHTML = `<div class="ac-msg">${esc(ac.er)}</div>`; return; }
    const what = ac.find ? `'${esc(ac.find)}'` : ch ? esc(ch[1]) : '학원', L = located();
    if (ac.busy) { ls.innerHTML = `<div class="ac-msg">${what} 찾는 중…</div>`; return; }
    const w = ac.gT ? `<span class="w">위치 찾는 중 ${ac.gN}/${ac.gT}</span>` : '';
    const head = `<div class="ac-cnt"><span><b>${what} ${L.length.toLocaleString()}곳</b> · 가까운 순</span>${w}</div>`;
    const nt = SPORT.has(ac.c) ? '출처: 카카오 장소 검색(가까운 5km). 운동은 학원이 아니라 체육시설이라 수강료 · 대상 학년 정보가 없어요. 상세보기에서 확인해 보세요.'
      : `출처: 나이스 교육정보 개방 포털 학원교습소정보(교육청에 등록된 학원 · 교습소${ac.z ? ` · ${esc(ac.z.zn || ac.z.nm)}` : ''}). 수강료는 학원이 교육청에 신고한 1인 금액이라 실제와 다를 수 있어요. 직업 · 성인 대상 학원은 뺐어요.${ac.c === 'dance' ? ' 발레는 카카오 장소도 같이 보여요.' : ''}`;
    ls.innerHTML = (ac.pn ? `<div class="ac-msg">${esc(ac.pn)}</div>` : '') + head + `<div class="ac-ls">${L.slice(0, ac.n).map(rowH).join('') || `<div class="ac-msg">${ac.gT ? '가까운 곳 위치를 찾는 중이에요…' : '조건에 맞는 곳이 없어요'}</div>`}</div>` + (L.length > ac.n ? `<button type="button" class="ac-mr" data-ac="more">더 보기 (${L.length - ac.n}곳)</button>` : '') + `<div class="ac-nt">${nt}</div>`;
  }

  // ---------- 지도 (찾은 자리에서 2km 안 · 많아야 50곳) ----------
  const PIN_KM = 2, PIN_MIN = 5, PIN_MAX = 50;
  function pins() {
    if (!ac.m || !K()) return; for (const o of ac.ov) o.setMap(null); ac.ov = []; if (ac.circ) { ac.circ.setMap(null); ac.circ = null; }
    const all = located(), near = all.filter(r => r.d <= PIN_KM), L = (near.length >= PIN_MIN ? near : all.slice(0, PIN_MIN)).slice(0, PIN_MAX), b = new (K().LatLngBounds)();
    for (const r of L) {
      const el = document.createElement('button'); el.type = 'button'; const sel = ac.sel && ac.sel.id === r.id;
      el.className = 'ac-pin' + (r.src === 'k' ? ' k' : '') + (sel ? ' on' : ''); if (sel) el.textContent = r.n; else el.innerHTML = '<i></i>'; el.setAttribute('aria-label', r.n);
      el.addEventListener('click', e => { e.stopPropagation(); openD(r); });
      const ll = new (K().LatLng)(r.la, r.ln); b.extend(ll); ac.ov.push(new (K().CustomOverlay)({ map: ac.m, position: ll, content: el, yAnchor: .5, zIndex: sel ? 6 : 3 }));
    }
    if (ac.p) {
      const ll = new (K().LatLng)(ac.p.lat, ac.p.lng); b.extend(ll); ac.ov.push(new (K().CustomOverlay)({ map: ac.m, position: ll, content: '<div class="pm-me"></div>', yAnchor: .5, zIndex: 5 }));
      if (L.length) try { ac.circ = new (K().Circle)({ map: ac.m, center: ll, radius: PIN_KM * 1000, strokeWeight: 2, strokeColor: '#f0a35e', strokeOpacity: .85, strokeStyle: 'shortdash', fillColor: '#f6b26b', fillOpacity: .07 }); } catch { }
    }
    const rd = $('#acRad'); if (rd) { rd.hidden = !L.length; rd.textContent = near.length >= PIN_MIN ? `${PIN_KM}km 안 ${near.length > L.length ? '가까운 ' : ''}${L.length}곳` : `가까운 ${L.length}곳`; }
    if (ac.sel) return; /* 상세를 보는 동안은 지도를 옮기지 않음 */
    ac.fitting = Date.now(); if (L.length) { ac.m.setBounds(b, 16, 16, 16, 16); try { const lv = ac.m.getLevel(); if (lv > 1) { ac.m.setLevel(lv - 1); const g = ac.m.getBounds(); if (!(g.contain(b.getSouthWest()) && g.contain(b.getNorthEast()))) ac.m.setLevel(lv); } } catch { } } else if (ac.p) { ac.m.setLevel(5); ac.m.setCenter(new (K().LatLng)(ac.p.lat, ac.p.lng)); }
    $('#acHere').hidden = true;
  }
  async function mapInit() {
    try { await window.kkSdk(); } catch { $('#acMw').hidden = true; return; } if (!on() || ac.m) { if (ac.m) ac.m.relayout(); return; }
    ac.m = new (K().Map)($('#acMap'), { center: new (K().LatLng)(ac.p ? ac.p.lat : 35.1595, ac.p ? ac.p.lng : 126.8526), level: 5 });
    K().event.addListener(ac.m, 'dragend', () => { $('#acHere').hidden = false; });
    K().event.addListener(ac.m, 'zoom_changed', () => { if (Date.now() - (ac.fitting || 0) > 800) $('#acHere').hidden = false; });
    pins();
  }
  function me(again) {
    A.posNow(p => { if (!p) return; ac.pn = ''; ac.p = { lat: p.lat, lng: p.lng }; if (again || !ac.at) load(); mapInit(); }, () => { if (!ac.p) { ac.pn = '내 위치를 찾지 못해서 광주시청 둘레를 보여 줘요. 지도를 옮긴 뒤 [이 자리에서 다시 찾기]를 눌러 보세요'; ac.p = { lat: 35.1595, lng: 126.8526 }; load(); mapInit(); } });
  }
  async function show() { shell(); fit(); paint(); if (!ac.p) me(false); else if (Date.now() - ac.at > 18e5) load(); mapInit(); }

  // ---------- 상세 ----------
  const kkQ = r => [ac.z ? ac.z.zn : '', String(r.n || '').replace(/\(.*?\)/g, '').trim()].filter(Boolean).join(' ');
  async function kkFind(r) {
    if (r.kid) return r.kid;
    const q = String(r.n || '').replace(/\(.*?\)/g, '').trim() || r.n, n = nz(r.n).replace(/(교습소|학원)$/, ''), t = telD(r.tel);
    const at = `&x=${r.ln.toFixed(6)}&y=${r.la.toFixed(6)}`, docs = async p => { const { j } = await A.kk(p); return (j && j.documents) || []; };
    const telOk = d => t.length >= 9 && telD(d.phone) === t, nmOk = d => { const m = nz(d.place_name).replace(/(교습소|학원)$/, ''); return n.length >= 2 && m.length >= 2 && (m === n || m.includes(n) || n.includes(m)); };
    try {
      const D = await docs(`/v2/local/search/keyword.json?query=${encodeURIComponent(q)}${at}&radius=500&size=10&sort=distance`);
      let x = D.find(telOk) || D.find(nmOk);
      if (!x) { /* 같은 건물(40m) 학원 가운데 이름 겹침: '리아나북앤톡영어교실영어교습소' ↔ '리아나북앤톡영어학원' */
        const core = n.replace(/수학|영어|국어|과학|음악|피아노|미술|논술|독서|보습|입시|아카데미|에듀|어학원|공부방|교실/g, '');
        const C = await docs(`/v2/local/search/category.json?category_group_code=AC5${at}&radius=40&size=15&sort=distance`);
        x = C.find(telOk) || C.find(nmOk) || (core.length >= 2 ? C.find(d => nz(d.place_name).includes(core)) : null);
      }
      if (!x && t.length >= 9) x = (await docs(`/v2/local/search/keyword.json?query=${encodeURIComponent(r.tel)}&size=5`)).find(telOk);
      const al = nz((String(r.n).match(/\(([^)]+)\)/) || [])[1] || '');
      if (!x && al.length >= 2) x = (await docs(`/v2/local/search/keyword.json?query=${encodeURIComponent(al)}${at}&radius=500&size=5&sort=distance`)).find(d => nz(d.place_name).includes(al));
      if (x && !r.tel && x.phone) r.tel = x.phone; /* 나이스에 전화가 없으면 카카오 장소 전화 */
      return x ? x.id : '';
    } catch { return null; }
  }
  const sec = (i, t, body, sm) => `<div class="ac-sec"><h4>${ic(i, 18)}${t}${sm ? `<small>${sm}</small>` : ''}</h4>${body}</div>`;
  const ymd = s => /^\d{8}$/.test(s) ? `${s.slice(0, 4)}. ${+s.slice(4, 6)}. ${+s.slice(6)}.` : '';
  function openD(r) {
    if (!r) return; ac.sel = r; const e = $('#acDt'); e.hidden = false; drawD(); A.hist(); pins();
    if (r.kid === undefined && r.la != null && !isNaN(r.la)) { r.kid = null; r.kp = kkFind(r).then(k => { r.kid = k === null ? undefined : k; if (ac.sel === r) drawD(); }); }
  }
  function drawD() {
    const r = ac.sel, e = $('#acDt'); if (!r || e.hidden) return; const sc = $('.ac-ds', e), y = sc ? sc.scrollTop : 0, fv = isFav(r.id);
    let x = `<div class="ac-ds"><div class="ac-dbar"><div><button type="button" class="ac-ib" data-ac="dx" aria-label="뒤로">${ic('back')}</button><button type="button" class="ac-ib st${fv ? ' on' : ''}" data-ac="star" aria-label="즐겨찾기">${ic('star', 24)}</button></div></div>`;
    x += `<div class="ac-dh"><h2>${esc(r.n)}</h2><p>${[esc(subOf(r)), r.d != null && !isNaN(r.d) ? kmTxt(r.d) : ''].filter(Boolean).join(' · ')}</p>${lvH(r) ? `<div class="ac-st">${lvH(r)}</div>` : ''}</div>`;
    const Q = [r.tel ? `<a class="ac-q" href="tel:${esc(telD(r.tel))}" style="--q:var(--blues);--qc:var(--blue)"><i>${ic('tel', 20)}</i>전화</a>` : '', r.la != null && !isNaN(r.la) ? `<button type="button" class="ac-q go" data-ac="go" data-id="${esc(r.id)}"><i>${ic('nav', 20)}</i>길안내</button>` : '',
      `<button type="button" class="ac-q wide" data-ac="kk" style="--q:var(--lavs);--qc:var(--lav)"><i>${ic('photo', 28)}</i>상세보기</button>`].filter(Boolean);
    x += `<div class="ac-qa" style="grid-template-columns:${Q.map(q => q.includes(' wide') ? '2fr' : '1fr').join(' ')}">${Q.join('')}</div>` + (r.kid === '' ? '<div class="ac-kkn">카카오맵에 없는 곳이에요 · 상세보기는 건물 로드뷰</div>' : '');
    if (r.src === 'n') {
      const F = feeL(r);
      x += sec('won', '수강료', F.length ? `<div class="ac-tb">${F.map(([n, w]) => `<div><span>${esc(n)}</span><b>${w ? won(w) : ''}</b></div>`).join('')}</div><div class="ac-nt">학원이 교육청에 신고한 1인 수강료(교습비)예요. 실제 금액은 전화로 확인해 보세요.</div>` : '<div class="ac-msg" style="margin:0">교육청에 신고한 수강료가 없어요</div>', '교육청 신고');
      const I = [['분야', r.rl], ['교습과정', r.cr], ['구분', [r.ty, r.br ? '분원' : ''].filter(Boolean).join(' · ')], ['정원', r.cap ? `${r.cap.toLocaleString()}명` : ''], ['개원', ymd(r.est)], ['주소', [r.a, r.a2].filter(Boolean).join(' ')], ['전화', r.tel]].filter(v => v[1]);
      x += sec('info', '학원 정보', `<div class="ac-tb">${I.map(([k, v]) => `<div><span class="k">${k}</span><span>${esc(v)}</span></div>`).join('')}</div>`, '나이스 학원교습소정보');
    } else {
      const I = [['분류', r.cat], ['주소', r.a], ['전화', r.tel]].filter(v => v[1]);
      x += sec('info', '장소 정보', `<div class="ac-tb">${I.map(([k, v]) => `<div><span class="k">${k}</span><span>${esc(v)}</span></div>`).join('')}</div><div class="ac-nt">운동은 학원이 아니라 체육시설이라 교육청 정보가 없어요. 수강료 · 시간은 상세보기에서 확인해 보세요.</div>`, '카카오 장소');
    }
    e.innerHTML = x + '</div>'; const s2 = $('.ac-ds', e); if (s2 && y) s2.scrollTop = y;
  }
  function closeD() { kkEnd(); ac.sel = null; const e = $('#acDt'); e.hidden = true; e.innerHTML = ''; pins(); }
  async function kkOpen(r) {
    if (!r) return; ac.kk = true; const e = $('#acKk'); e.hidden = false; ac.kkH = history.length;
    const head = `<div class="ac-hd"><button type="button" class="ac-ib" data-ac="kkx" aria-label="닫기">${ic('back')}</button><h3>${esc(r.n)}</h3></div>`;
    e.innerHTML = head + `<div class="ac-kkf"><p>카카오맵에서 찾는 중이에요…</p></div>`;
    if (r.kid === null && r.kp) await r.kp; if (!ac.kk) return;
    if (!r.kid) { e.innerHTML = head + rvBox(r); ac.kkH = history.length; rvRun(r); return; }
    e.innerHTML = head + `<div class="ac-kkf"><p>카카오맵을 여는 중이에요…</p><iframe src="https://place.map.kakao.com/${esc(r.kid)}" title="카카오맵 상세보기" referrerpolicy="no-referrer"></iframe></div>`; ac.kkH = history.length;
  }
  /* (1210-626) 카카오맵에 없는 학원(교육청에만 신고된 교습소 등): 건물 로드뷰 + 작은 지도 + 주소 · 전화 */
  const rvBox = r => `<div class="ac-kkf ac-rvf"><div class="ac-rvn">${ic('info', 18)}<span>카카오맵에 등록되지 않은 곳이라 건물 모습을 보여 드려요</span></div><div class="ac-rv" id="acRv"><p>로드뷰를 여는 중이에요…</p></div><div class="ac-rvm" id="acRvM"></div>`
    + `<div class="ac-tb ac-rvt">${[['주소', [r.a, r.a2].filter(Boolean).join(' ')], ['전화', r.tel]].filter(v => v[1]).map(([k, v]) => `<div><span class="k">${k}</span><span>${esc(v)}</span></div>`).join('')}</div></div>`;
  function rvRun(r) {
    const k = K(), el = $('#acRv'), mEl = $('#acRvM'); if (!k || !el || r.la == null || isNaN(r.la)) { if (el) el.innerHTML = '<p>위치가 없어 로드뷰를 못 보여 줘요</p>'; return; }
    const at = new k.LatLng(r.la, r.ln);
    try { const m = new k.Map(mEl, { center: at, level: 3, draggable: false, disableDoubleClickZoom: true }); new k.Marker({ position: at, map: m }); } catch { mEl.hidden = true; }
    new k.RoadviewClient().getNearestPanoId(at, 80, id => {
      if (!ac.kk || !$('#acRv')) return; if (!id) { el.innerHTML = '<p>이 근처는 로드뷰가 없어요</p>'; return; }
      el.innerHTML = ''; const rv = new k.Roadview(el); rv.setPanoId(id, at);
      k.event.addListener(rv, 'init', () => { const p = rv.getPosition(), dy = r.la - p.getLat(), dx = (r.ln - p.getLng()) * Math.cos(r.la * Math.PI / 180); rv.setViewpoint({ pan: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360, tilt: 0, zoom: 0 }); });
    });
  }
  function kkEnd() { if (!ac.kk) return; ac.kk = false; const e = $('#acKk'), n = history.length - (ac.kkH || history.length), fin = () => { if (!ac.kk) e.innerHTML = ''; }; e.hidden = true; if (n > 0 && n < 20 && window.__hjApp && window.__hjApp.v >= 33) { history.go(-n); setTimeout(fin, 600); } else fin(); }
  { const prev = window.hjBack; window.hjBack = () => ac.kk ? (kkEnd(), true) : !!(prev && prev()); }

  const findR = id => ac.L.find(r => r.id === id) || (ac.sel && ac.sel.id === id ? ac.sel : null) || (() => { const f = favs().find(x => x.id === id); if (!f) return null; for (const R of ZC.values()) { const r = R.find(v => v.id === id); if (r) { putGeo(r); return r; } } return { id: f.id, src: 'k', kid: f.kid || (/^k/.test(f.id) ? f.id.slice(1) : undefined), n: f.n, la: f.la, ln: f.ln, a: f.a || '', tel: f.tel || '', cat: f.s || '', lv: [], d: ac.p && isFinite(f.la) ? km(ac.p.lat, ac.p.lng, f.la, f.ln) : null }; })();
  const goTo = r => { if (r && r.la != null && !isNaN(r.la)) A.go({ q: r.n, lat: r.la, lng: r.ln }); };

  box.addEventListener('click', e => {
    const b = e.target.closest('[data-ac]'); if (!b) return; const d = b.dataset;
    if (d.ac === 'go') { e.preventDefault(); e.stopPropagation(); goTo(findR(d.id)); return; }
    if (e.target.closest('a[href]')) return;
    if (d.ac === 'back') A.back(); else if (d.ac === 'me') { $('#acHere').hidden = true; me(true); }
    else if (d.ac === 'here') { if (ac.m) { const c = ac.m.getCenter(); ac.pn = ''; ac.p = { lat: c.getLat(), lng: c.getLng() }; load(); } }
    else if (d.ac === 'ch') { ac.c = ac.c === d.k ? '' : d.k; ac.open = false; ac.find = ''; $('#acIn').value = ''; load(); }
    else if (d.ac === 'pick') { ac.open = true; paint(); } else if (d.ac === 'all') { ac.c = ''; ac.open = false; load(); }
    else if (d.ac === 'clr') { ac.find = ''; $('#acIn').value = ''; load(); }
    else if (d.ac === 'more') { ac.n += 40; paint(); }
    else if (d.ac === 'sv') { const r = findR(d.id); if (!r) return; const sc = $('#acSc'), y0 = b.getBoundingClientRect().top; favTog(r); paint(); const nb = sc.querySelector(`[data-ac="sv"][data-id="${CSS.escape(d.id)}"]`); if (nb) sc.scrollTop += nb.getBoundingClientRect().top - y0; }
    else if (d.ac === 'open' || d.ac === 'fav') openD(findR(d.id));
    else if (d.ac === 'dx') closeD(); else if (d.ac === 'kk') kkOpen(ac.sel); else if (d.ac === 'kkx') kkEnd();
    else if (d.ac === 'star' && ac.sel) { favTog(ac.sel); drawD(); paint(); }
  });
  window.addEventListener('resize', () => { if (on()) setTimeout(() => { if (on()) { fit(); if (ac.m) ac.m.relayout(); } }, 150); });

  window.acUI = { show, back: () => { if (ac.kk) { kkEnd(); return true; } if (ac.sel) { closeD(); return true; } if (ac.open && ac.c) { ac.open = false; paint(); return true; } return false; }, ac };
})();
