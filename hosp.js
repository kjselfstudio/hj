// 편의 › 병원 (웹 1210-558, 559, 560, 561 건강검진): 진료과목으로 가까운 병원 찾기 · 지금 진료 중 · 야간 · 토 · 일 · 공휴일 · 상세 · 응급실 빈 병상 · 심장충격기 · 이름 후보 · 카카오맵 상세보기
//   목록 = 국립중앙의료원 전국 병·의원 찾기 (시도 · 시군구 + 진료과목, 요일별 진료시간이 같이 옴) · 그 동네는 가까운 병원 주소로 정함
//     (2026-12-23: 광주 시도 이름이 '전남광주통합특별시'로 바뀌어 '광주광역시'로 물으면 0건 → 공공데이터 주소를 그대로 씀)
//   상세 = 국립중앙의료원 기본정보(진료과목 · 찾아가는 길) + 심평원(의사 · 전문의 수 · 점심 · 주차 · 응급 · 평가 · 장비 · 비급여, 느려서 뒤에 채움) + 카카오맵 장소
//   응급실 = 국립중앙의료원 응급의료기관 위치 + 실시간 가용병상 · 심장충격기 = 자동심장충격기(AED) 위치
(() => {
  'use strict';
  const A = window.hpKit, { esc, store } = A, $ = (s, r) => (r || document).querySelector(s);
  const box = $('#hpBox');
  const hp = { sb: '', f: new Set(), mode: 'h', p: null, L: [], er: '', run: 0, sel: null, find: '', ov: [], etc: false, n: 40, at: 0 };
  // 진료과목 (사용자가 정한 차례 · 3칸씩). 코드: D = 국립중앙의료원 진료과목, Z = 병원 종류(치과의원 N · 치과병원 M · 한의원 G · 한방병원 E), H = 심평원 진료과목 · 종별
  const SB = [['내과', 'D001', '01'], ['정형외과', 'D008', '05'], ['이비인후과', 'D013', '13'], ['소아청소년과', 'D002', '11'], ['피부과', 'D005', '14'], ['안과', 'D012', '12'],
    ['치과', 'Z:N,M', 'c51'], ['한의원', 'Z:G,E', 'c93'], ['신경외과', 'D009', '06'], ['산부인과', 'D011', '10'], ['비뇨의학과', 'D014', '15'], ['외과', 'D006', '04'],
    ['재활의학과', 'D016', '21'], ['가정의학과', 'D022', '23'], ['신경과', 'D003', '02'], ['정신건강의학과', 'D004', '03'], ['건강검진', 'HC', ''], ['기타 진료과목', 'etc', '']];
  // (1210-561) 마취통증의학과 자리에 [건강검진] (사용자 2026-12-23) · 마취통증의학과는 기타 진료과목으로
  const SBX = [['마취통증의학과', 'D017', '09'], ['성형외과', 'D010', '08'], ['흉부외과', 'D007', '07'], ['영상의학과', 'D018', '16'], ['응급의학과', 'D024', '24'], ['결핵과', 'D015', '20'], ['핵의학과', 'D023', '22'], ['종합병원', 'Z:A', 'c11'], ['병원', 'Z:B', 'c21'], ['의원', 'Z:C', 'c31']];
  // (1210-567) 과목 칸 그림 · 색 · 짧은 이름 (코드 → [그림, 색, 칸에 쓸 이름])
  const SBI = { D001: ['s-in', '#3fbf98'], D008: ['s-bone', '#f0a35e'], D013: ['s-ear', '#7aa7ff'], D002: ['s-kid', '#e8b22c'], D005: ['s-skin', '#ff8fb1'], D012: ['s-eye', '#40b9d2'], 'Z:N,M': ['s-tooth', '#8f9bb3'], 'Z:G,E': ['s-leaf', '#8fd16a'],
    D009: ['s-brain', '#c39bff'], D011: ['s-mom', '#ff9a8a'], D014: ['s-drop', '#6fb8ff'], D006: ['s-cut', '#ff7a70'], D016: ['s-walk', '#45b884'], D022: ['s-home', '#f5b85c'], D003: ['s-wave', '#a6b4ff'], D004: ['s-mind', '#ffa3d1', '정신건강'], HC: ['s-check', '#3fc2a6'], etc: ['s-more', '#a3a0b5', '기타 과목'],
    D017: ['s-syr', '#7fc8e8', '마취통증'], D010: ['s-spark', '#f59ac0'], D007: ['s-lung', '#ff9a8a'], D018: ['s-xray', '#8fa8d8'], D024: ['er', '#ff7a70'], D015: ['s-lung', '#9bc4a8'], D023: ['s-atom', '#b9a0f0'], 'Z:A': ['s-bld', '#6fb8d8'], 'Z:B': ['s-bld', '#8fc7a8'], 'Z:C': ['s-bld', '#c2b28f'], etcx: ['back', '#a3a0b5', '돌아가기'] };
  const FL = [['now', '지금 진료 중', 'clock'], ['night', '야간 진료', 'moon'], ['sat', '토요일', 'cal'], ['sun', '일요일', 'cal'], ['hol', '공휴일', 'cal']]; /* (1210-567) 그림 · 짧은 이름 */
  const DAYS = ['', '월', '화', '수', '목', '금', '토', '일', '공휴일'];
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="M15.500 15.500L20.500 20.500"/>', me: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.800" fill="currentColor" stroke="none"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', star: '<path d="M12 3.600l2.600 5.300 5.800.800-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.800z"/>', nav: '<path d="M12 3l7.500 17.500L12 16.500 4.500 20.500z"/>',
    tel: '<path d="M6.500 3.500h3l1.500 4-2 1.300a11 11 0 0 0 6.200 6.200l1.300-2 4 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>', map: '<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0 1 13 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
    er: '<path d="M9 3.500h6v5.500h5.500v6H15v5.500H9V15H3.500V9H9z"/>', aed: '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.500 2.500C19.500 15.400 12 20 12 20z"/><path d="M12.800 8.800l-2.300 3.700h3l-2.300 3.700"/>', re: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300"/><path d="M19.500 4.500v4.500H15"/>',
    // (1210-567) 파스텔 시안 그림: 세 갈래 · 언제 갈까요 · 상세 · 진료과목
    starf: '<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="currentColor"/>', cross: '<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z" fill="currentColor" stroke="none"/>',
    erb: '<rect x="3" y="7" width="18" height="12" rx="2.5"/><path d="M8 7V5h8v2M12 10v6M9 13h6"/>', chev: '<path d="M6 9l6 6 6-6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    doc: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 20.5c.8-4 3.6-6 7-6s6.2 2 7 6"/>', photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8"/>', award: '<circle cx="12" cy="9" r="5.5"/><path d="M8.5 13.5L7 21l5-2.5 5 2.5-1.5-7.5"/>',
    's-in': '<path d="M6 3.5v5a4 4 0 0 0 8 0v-5"/><path d="M10 12.5v2.5a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="1.8"/>', 's-bone': '<path d="M8.5 15.5l7-7M6.5 13a2.2 2.2 0 1 1-1.8-3.6 2.2 2.2 0 1 1 3.6-1.8zM17.5 11a2.2 2.2 0 1 1 1.8 3.6 2.2 2.2 0 1 1-3.6 1.8z"/>',
    's-ear': '<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5.5 1.5M10 9.5a2 2 0 0 1 4 0c0 1.3-1.5 1.7-1.5 3"/>', 's-kid': '<circle cx="12" cy="12" r="8"/><path d="M9 11h.01M15 11h.01M9.5 15a3.5 3.5 0 0 0 5 0M12 4c-1 1.2-.6 2.6.8 2.8"/>',
    's-skin': '<path d="M12 3.5s-5.5 6-5.5 10a5.5 5.5 0 0 0 11 0c0-4-5.5-10-5.5-10z"/><path d="M10 14.5a2 2 0 0 0 2 2"/>', 's-eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    's-tooth': '<path d="M7.5 4c-2.5 0-3.5 2-3.5 4 0 3 1.5 4 2 7s1 5 2.5 5 1.5-4 3.5-4 2 4 3.5 4 2-2 2.5-5 2-4 2-7c0-2-1-4-3.5-4-2 0-2.5 1-4.5 1S9.5 4 7.5 4z"/>', 's-leaf': '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19l8-8"/>',
    's-brain': '<path d="M12 5a3 3 0 0 0-5.5 1.5A3 3 0 0 0 4.5 11a3 3 0 0 0 1 5 3 3 0 0 0 4 3.2c1 .5 2.5.3 2.5-1.2zM12 5a3 3 0 0 1 5.5 1.5 3 3 0 0 1 2 4.5 3 3 0 0 1-1 5 3 3 0 0 1-4 3.2c-1 .5-2.5.3-2.5-1.2z"/>', 's-mom': '<circle cx="11" cy="5.5" r="2.5"/><path d="M8 21v-6l-1.5-1 2-5h4l1.5 3a4 4 0 0 1-1.5 6.5V21"/>',
    's-drop': '<path d="M9 3.5h6M10 3.5v4.5l-4 7a4 4 0 0 0 3.5 6h5a4 4 0 0 0 3.5-6l-4-7V3.5"/><path d="M7.5 14h9"/>', 's-cut': '<path d="M4 20l9.5-9.5M13.5 10.5l5-5.5 1.5 1.5-5.5 5"/><path d="M4 20h6"/>',
    's-walk': '<circle cx="13" cy="4.5" r="2"/><path d="M8 21l3-6 2.5 2.5V21M11 15l1-5 3 2.5 3 .5M9 9.5l3-.5"/>', 's-home': '<path d="M4 11l8-7 8 7v9H4z"/><path d="M12 11v6M9 14h6"/>', 's-wave': '<path d="M2.5 12h4l2-5 3 10 3-12 2.5 7h4.5"/>',
    's-mind': '<path d="M12 20s-7-4.3-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.7 12 20 12 20z"/><path d="M9 3.5l1.5 2M15 3.5l-1.5 2M12 3v2.5"/>', 's-check': '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.8h6V4M8.5 12.5l2.5 2.5 4.5-5"/>',
    's-more': '<g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18" cy="12" r="1.8"/></g>',
    's-syr': '<path d="M17 3.5l3.5 3.5M18.8 5.2L9 15l-3-3 9.8-9.8M6 12l-2.5 2.5 3 3L9 15M4.5 19.5l1.5-1.5M10 9l1.5 1.5M12.5 6.5L14 8"/>', 's-spark': '<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z"/><path d="M18 15.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/>',
    's-lung': '<path d="M12 4v7.5M12 11.5c-1 .8-2.2 1.2-3 1.2M12 11.5c1 .8 2.2 1.2 3 1.2"/><path d="M9 8.5C6 8 3.5 12 3.5 16.5c0 2 1 3 2.5 3 2 0 3-1.5 3-4zM15 8.5c3-.5 5.5 3.5 5.5 8 0 2-1 3-2.5 3-2 0-3-1.5-3-4z"/>', 's-xray': '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 7.5v9M9 10h6M9.5 13h5"/>',
    's-atom': '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(-60 12 12)"/>', 's-bld': '<path d="M4 20.5V7.5l8-4 8 4v13M2.5 20.5h19"/><path d="M12 7.5v5M9.5 10h5M10 20.5v-4h4v4"/>'
  };
  const ic = (k, w, sw) => `<svg viewBox="0 0 24 24" width="${w || 22}" height="${w || 22}" fill="none" stroke="currentColor" stroke-width="${sw || 2.2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`; /* (1210-567) 선 굵기 sw */

  // ---------- 모양 ----------
  // (1210-567) 파스텔 시안: 밝은 화면 = 민트 · 하늘 · 보라 파스텔, 어두운 화면 = 같은 색을 어두운 바탕 위 강조색으로
  const DK = '--hp: #5cc4a5; --hpd: #8fe3c8; --hps: #1b3831; --ok: #6fd9a9; --oks: #17362b; --no: #a6a2b6; --bad: #ff8f86; --bads: #432420; --warn: #f2c26b; --warns: #3b3019; --lav: #b9a8ff; --lavs: #2b2744; --blue: #a3bdf6; --blues: #1e2940; --go: #5cc4a5; --goc: #08261d; --star: #f5c45e; --tb: var(--panel); --tf: #fff; --gl: rgba(255,255,255,.1); --gl2: rgba(34,36,48,.82); --hero: linear-gradient(155deg, #1c3a33 0%, #1d2840 55%, #2a2240 100%); --dh: linear-gradient(165deg, #1c3a33 0%, #1f2940 60%, var(--bg) 100%); --ht: #eef2f6; --hs: #9fd8c6; --hm: #b8c2cc; --sh: 0 1px 2px rgba(0,0,0,.3), 0 6px 18px rgba(0,0,0,.22);';
  const css = document.createElement('style'); css.textContent = `
  .hp { --hp: #6fcfb2; --hpd: #23715c; --hps: #e2f6ef; --ok: #2f9e74; --oks: #e0f5ec; --no: #8f8b9f; --bad: #e0675d; --bads: #fde8e6; --warn: #c98a1e; --warns: #fff1d6; --lav: #7b63d6; --lavs: #eeebfc; --blue: #4f74c9; --blues: #e3ecfd; --go: #8fdcc4; --goc: #174d3f; --star: #f2b84b; --tb: #fff; --tf: #000; --gl: rgba(255,255,255,.6); --gl2: rgba(255,255,255,.8); --hero: linear-gradient(155deg, #c4efe1 0%, #d9e4fb 55%, #e9defa 100%); --dh: linear-gradient(165deg, #c4efe1 0%, #dfe6fb 60%, var(--bg) 100%); --ht: #2a3b4a; --hs: #4f7a70; --hm: #5d6a78; --sh: 0 1px 2px rgba(80,70,130,.06), 0 6px 18px rgba(80,70,130,.08); position: relative; margin: -12px -12px -24px; overflow: hidden; word-break: keep-all; }
  :root[data-theme="dark"] .hp { ${DK} }
  @media (prefers-color-scheme: dark) { :root[data-theme="auto"] .hp { ${DK} } }
  .hp [hidden] { display: none !important; } .hp button { border: 0; background: none; padding: 0; margin: 0; color: inherit; font: inherit; cursor: pointer; } .hp svg { display: block; flex: none; } .hp a { color: inherit; text-decoration: none; }
  .hp-sc { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 12px calc(28px + env(safe-area-inset-bottom)); }
  .hp-hd { display: flex; gap: 8px; align-items: center; } .hp .hp-ib { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); }
  .hp-hero { position: relative; z-index: 4; margin: 0 -12px 2px; padding: 12px 16px 16px; border-radius: 0 0 26px 26px; background: var(--hero); }
  .hp .hp-hero .hp-ib { background: var(--gl); box-shadow: none; color: var(--ht); } .hp-hero h1 { flex: 1; min-width: 0; margin: 0; font-size: 24px; font-weight: 900; line-height: 1.2; letter-spacing: -.8px; color: var(--ht); } .hp-hero h1 small { display: block; margin-top: 2px; font-size: 13px; font-weight: 700; letter-spacing: 0; color: var(--hs); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hp-fd { position: relative; margin-top: 14px; } .hp-fd > svg { position: absolute; left: 14px; top: 15px; color: var(--muted); pointer-events: none; }
  .hp-fd input { display: block; box-sizing: border-box; width: 100%; height: 52px; padding: 0 14px 0 44px; border: 0; border-radius: 17px; background: var(--panel); color: var(--text); box-shadow: 0 6px 18px rgba(80,90,140,.12); font: inherit; font-size: 16px; font-weight: 700; outline: none; } .hp-fd input:focus { box-shadow: 0 0 0 2px var(--hp), 0 6px 18px rgba(80,90,140,.12); }
  .hp-md { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-top: 12px; padding: 4px; border-radius: 16px; background: var(--gl); }
  .hp .hp-md button { display: flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; height: 40px; border-radius: 12px; color: var(--hm); font-size: 14px; font-weight: 800; letter-spacing: -.3px; white-space: nowrap; } .hp .hp-md button.er { color: var(--bad); } .hp .hp-md button.on { background: var(--panel); color: var(--hpd); box-shadow: 0 2px 8px rgba(80,90,140,.14); } .hp .hp-md button.er.on { color: var(--bad); }
  .hp-h3 { display: flex; align-items: center; gap: 6px; margin: 16px 2px 9px; font-size: 15px; font-weight: 900; letter-spacing: -.3px; } .hp-h3 > svg { color: var(--star); } .hp .hp-h3 .mr { margin-left: auto; color: var(--hpd); font-size: 13px; font-weight: 800; }
  .hp-fv { display: flex; gap: 8px; margin: -2px -12px -8px; padding: 2px 12px 10px; overflow-x: auto; scrollbar-width: none; } .hp-fv::-webkit-scrollbar, .hp-chips::-webkit-scrollbar { display: none; }
  .hp .hp-fv button { flex: none; width: 168px; padding: 11px 12px; border-radius: 16px; background: var(--panel); box-shadow: var(--sh); text-align: left; } .hp-fv b { display: block; font-size: 14.5px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .hp-fv small { display: flex; align-items: center; gap: 6px; margin-top: 5px; font-size: 12px; font-weight: 700; color: var(--muted); white-space: nowrap; overflow: hidden; } .hp-fv .hp-pl { height: 20px; padding: 0 7px; font-size: 11.5px; }
  .hp-gr { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .hp .hp-gr button { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 11px 2px 10px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 12.5px; font-weight: 800; line-height: 1.2; letter-spacing: -.4px; text-align: center; }
  .hp-gr i { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 15px; background: var(--hps); color: var(--hpd); background: color-mix(in srgb, var(--c) 20%, var(--tb)); color: color-mix(in srgb, var(--c) 82%, var(--tf)); }
  .hp .hp-gr button.on { background: var(--hps); color: var(--hpd); box-shadow: inset 0 0 0 2px var(--hp), var(--sh); }
  .hp-fl { display: flex; flex-wrap: wrap; gap: 7px; } .hp-chips { display: flex; gap: 6px; margin: 12px -12px -4px; padding: 2px 12px 6px; overflow-x: auto; scrollbar-width: none; }
  .hp .hp-fl button, .hp .hp-chips button { flex: none; display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 13px; border-radius: 19px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 13.5px; font-weight: 800; white-space: nowrap; } .hp-fl svg, .hp-chips svg { color: var(--muted); }
  .hp .hp-fl button.on, .hp .hp-chips button.on { background: var(--hps); color: var(--hpd); box-shadow: inset 0 0 0 2px var(--hp); } .hp-fl .on svg, .hp-chips .on svg { color: inherit; } .hp-chips .sb small { font-size: 11.5px; font-weight: 800; opacity: .75; } .hp .hp-chips .sb { padding: 0 11px 0 12px; }
  .hp-mapw { position: relative; z-index: 0; height: 230px; margin-top: 12px; border-radius: 20px; overflow: hidden; background: var(--panel2); box-shadow: var(--sh); } #hpMap { position: absolute; inset: 0; }
  .hp .hp-here { position: absolute; z-index: 3; left: 50%; bottom: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 5px; height: 36px; padding: 0 14px; border-radius: 18px; background: var(--panel); color: var(--hpd); box-shadow: 0 3px 10px rgba(60,70,110,.25); font-size: 13.5px; font-weight: 900; white-space: nowrap; }
  .hp-rad { position: absolute; z-index: 3; left: 8px; top: 8px; padding: 4px 9px; border-radius: 9px; background: rgba(255,255,255,.88); color: #3d5b53; font-size: 12px; font-weight: 800; pointer-events: none; }
  .hp .hp-pin { display: grid; place-items: center; width: 28px; height: 28px; } .hp .hp-pin i { width: 14px; height: 14px; border-radius: 50%; background: #b3aec4; border: 2.5px solid #fff; box-shadow: 0 1px 5px rgba(40,40,80,.35); } .hp .hp-pin.ok i { background: #3fbf98; } .hp .hp-pin.on { width: auto; height: auto; padding: 4px 10px 5px; border-radius: 11px; background: #2f8f74; color: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.3); font-size: 13px; font-weight: 900; white-space: nowrap; } .hp .hp-pin.on i { display: none; }
  .hp-msg { margin: 12px 2px 0; font-size: 14px; font-weight: 700; color: var(--muted); } .hp-msg b { color: var(--text); }
  .hp-cnt { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 12px 2px 8px; font-size: 13.5px; font-weight: 800; color: var(--muted); } .hp-cnt b { color: var(--text); } .hp-cnt .ok { flex: none; color: var(--ok); }
  .hp .hp-row { display: block; cursor: pointer; width: 100%; margin-bottom: 9px; padding: 13px 13px 12px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); text-align: left; }
  .hp-r1 { display: flex; align-items: flex-start; gap: 10px; } .hp-rn { flex: 1; min-width: 0; } .hp-rn b { display: block; font-size: 16.5px; font-weight: 900; letter-spacing: -.4px; } .hp-rn small { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 700; color: var(--muted); } .hp-r1 em { flex: none; font-style: normal; font-size: 15px; font-weight: 900; color: var(--text); }
  .hp-st { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 9px; }
  .hp-pl { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px; border-radius: 9px; background: var(--panel2); color: var(--no); font-size: 12.5px; font-weight: 900; } .hp-pl i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: currentColor; } .hp-pl.ok { background: var(--oks); color: var(--ok); } .hp-pl.soon { background: var(--warns); color: var(--warn); } .hp-pl.bad { background: var(--bads); color: var(--bad); }
  .hp-tg { display: inline-flex; align-items: center; height: 24px; padding: 0 8px; border-radius: 8px; background: var(--panel2); color: var(--muted); font-size: 12px; font-weight: 800; } .hp-tg.g { background: var(--lavs); color: var(--lav); }
  .hp-ac { display: flex; gap: 7px; margin-top: 11px; } .hp .hp-ac > * { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; height: 42px; border-radius: 13px; background: var(--panel2); color: var(--text); font-size: 14px; font-weight: 800; white-space: nowrap; } .hp .hp-ac .go { flex: 1.3; background: var(--go); color: var(--goc); }
  .hp .hp-ac .sv { cursor: pointer; } .hp .hp-ac .sv.on svg { color: var(--star); } .hp .hp-ac .sv.on svg path { fill: currentColor; }
  .hp .hp-oth { height: auto; min-height: 56px; padding: 9px 14px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: var(--text); } .hp .hp-oth small { font-size: 12px; font-weight: 700; color: var(--muted); line-height: 1.4; } .hp .hp-x { flex: none; height: 32px; padding: 0 12px; border-radius: 10px; background: var(--panel2); color: var(--muted); font-size: 13px; font-weight: 800; }
  .hp .hp-mr { width: 100%; height: 46px; border-radius: 14px; background: var(--panel); box-shadow: var(--sh); font-size: 14.5px; font-weight: 800; color: var(--muted); } .hp-nt { margin: 14px 4px 0; font-size: 12.5px; line-height: 1.55; color: var(--muted); }
  .hp-dt { position: absolute; z-index: 8; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .hp-ds { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 14px calc(26px + env(safe-area-inset-bottom)); }
  .hp-dbar { position: sticky; z-index: 3; top: 0; height: 0; } .hp-dbar > div { display: flex; justify-content: space-between; padding-top: 10px; pointer-events: none; } .hp-dbar button { pointer-events: auto; }
  .hp .hp-dbar .hp-ib { background: var(--gl2); color: var(--ht); box-shadow: 0 2px 8px rgba(40,40,80,.12); } .hp .hp-dbar .st.on { color: var(--star); } .hp-dbar .st.on path { fill: currentColor; }
  .hp-dh { margin: 0 -14px; padding: 64px 16px 16px; border-radius: 0 0 26px 26px; background: var(--dh); } .hp-dh h2 { margin: 0 2px 4px; font-size: 25px; font-weight: 900; line-height: 1.25; letter-spacing: -.8px; color: var(--ht); } .hp-dh p { margin: 0 2px; font-size: 13.5px; font-weight: 700; color: var(--hs); }
  .hp-big { display: flex; align-items: center; gap: 12px; margin-top: 14px; padding: 13px 14px; border-radius: 20px; background: var(--gl2); box-shadow: 0 4px 16px rgba(80,90,140,.08); } .hp-big > div:last-child { flex: 1; min-width: 0; }
  .hp-big b { display: block; font-size: 19px; font-weight: 900; color: var(--no); } .hp-big b.ok { color: var(--ok); } .hp-big b.soon { color: var(--warn); } .hp-big b.bad { color: var(--bad); } .hp-big small { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 700; line-height: 1.45; color: var(--muted); }
  .hp-ring { position: relative; flex: none; width: 58px; height: 58px; } .hp-ring svg { width: 58px; height: 58px; } .hp-ring .tr { stroke: var(--hps); } .hp-ring .fg { stroke: var(--hp); } .hp-ring.soon .tr { stroke: var(--warns); } .hp-ring.soon .fg { stroke: var(--warn); }
  .hp-big .hp-ring b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 13px; color: var(--hpd); font-variant-numeric: tabular-nums; } .hp-big .hp-ring.soon b { color: var(--warn); } .hp-ico { display: grid; place-items: center; flex: none; width: 54px; height: 54px; border-radius: 18px; background: var(--panel2); color: var(--no); }
  .hp-qa { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 14px; } .hp .hp-q { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; padding: 11px 0 9px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); color: var(--text); font-size: 12.5px; font-weight: 800; white-space: nowrap; }
  .hp-q i { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 14px; background: var(--q, var(--hps)); color: var(--qc, var(--hpd)); } .hp-q.go i { background: var(--go); color: var(--goc); } .hp .hp-q.wide { flex-direction: row; justify-content: center; gap: 12px; font-size: 16px; } .hp-q.wide i { width: 54px; height: 54px; border-radius: 18px; } .hp-kkn { margin: 7px 4px 0; font-size: 12px; font-weight: 700; color: var(--muted); text-align: right; }
  .hp-sec { margin-top: 12px; padding: 13px 14px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); } .hp-sec h4 { display: flex; align-items: center; gap: 7px; margin: 0 0 10px; font-size: 15px; font-weight: 900; } .hp-sec h4 > svg { color: var(--hpd); } .hp-sec h4 small { margin-left: auto; font-size: 11.5px; font-weight: 700; color: var(--muted); text-align: right; }
  .hp-sec .hp-msg { margin: 0; } .hp-sec .hp-nt { margin: 10px 2px 0; } .hp-sec .hp-ac { margin-top: 10px; } .hp-bed { display: block; font-size: 18px; font-weight: 900; color: var(--no); } .hp-bed.ok { color: var(--ok); } .hp-bed.bad { color: var(--bad); } .hp-sec > small { display: block; margin-top: 3px; font-size: 12.5px; font-weight: 700; color: var(--muted); }
  .hp-wk { display: grid; grid-template-columns: repeat(8, 1fr); gap: 4px; } .hp-wk div { display: flex; flex-direction: column; align-items: center; gap: 1px; min-width: 0; padding: 7px 0; border-radius: 11px; background: var(--panel2); color: var(--muted); font-size: 10.5px; font-weight: 700; letter-spacing: -.3px; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .hp-wk b { margin-bottom: 2px; font-size: 13px; color: var(--text); } .hp-wk .td { background: var(--hps); color: var(--hpd); box-shadow: inset 0 0 0 2px var(--hp); } .hp-wk .td b { color: var(--hpd); } .hp-wk .x { background: var(--bads); } .hp-wk .x b, .hp-wk .x span { color: var(--bad); opacity: .85; }
  .hp-bar { position: relative; height: 10px; margin: 14px 0 5px; border-radius: 5px; background: var(--panel2); } .hp-bar i { position: absolute; top: 0; bottom: 0; border-radius: 5px; background: var(--hp); } .hp-bar u { position: absolute; top: -4px; width: 4px; height: 18px; margin-left: -2px; border-radius: 2px; background: var(--lav); } .hp-bt { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; font-weight: 700; color: var(--muted); }
  .hp-tb { margin-top: 10px; border-radius: 14px; background: var(--panel2); overflow: hidden; } .hp-sec h4 + .hp-tb { margin-top: 0; } .hp-tb > div { display: flex; gap: 10px; padding: 9px 12px; font-size: 14.5px; } .hp-tb > div + div { border-top: 1px solid var(--line); } .hp-tb span { flex: none; width: 82px; white-space: nowrap; color: var(--muted); font-weight: 700; } .hp-tb b { flex: 1; font-weight: 800; font-variant-numeric: tabular-nums; } .hp-tb i { font-style: normal; color: var(--muted); font-weight: 700; }
  .hp-cps { display: flex; flex-wrap: wrap; gap: 6px; } .hp-cps span { display: inline-flex; align-items: center; min-height: 30px; padding: 4px 10px; border-radius: 10px; background: var(--cp, var(--hps)); color: var(--text); font-size: 13.5px; font-weight: 800; } .hp-cps span i { margin-left: 5px; font-style: normal; font-size: 12.5px; font-weight: 900; color: var(--cc, var(--hpd)); }
  .hp-in { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .hp-in > div { min-width: 0; padding: 10px 11px; border-radius: 14px; background: var(--k, var(--panel2)); } .hp-in > .w { grid-column: 1 / -1; } .hp-in small { display: block; font-size: 11.5px; font-weight: 700; color: var(--muted); } .hp-in b { display: block; margin-top: 3px; font-size: 14.5px; font-weight: 800; overflow-wrap: anywhere; } .hp-in > div:not(.w) b { font-size: 17px; font-weight: 900; } .hp-in a { text-decoration: underline; text-underline-offset: 3px; } .hp-in i { font-style: normal; font-size: 13px; color: var(--muted); font-weight: 700; }
  .hp-gd { display: flex; flex-wrap: wrap; gap: 6px; } .hp-gd span { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 4px 10px; border-radius: 10px; background: var(--lavs); color: var(--text); font-size: 13px; font-weight: 800; } .hp-gd b { flex: none; font-weight: 900; } .hp-gd .g1, .hp-gd .g2 { color: var(--ok); } .hp-gd .g3 { color: var(--warn); } .hp-gd .g4, .hp-gd .g5 { color: var(--bad); } .hp-gd .gx { color: var(--muted); }
  .hp details { margin-top: 12px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); } .hp summary { padding: 14px 15px; font-size: 15px; font-weight: 900; cursor: pointer; } .hp details > div { padding: 0 15px 13px; font-size: 14.5px; line-height: 1.6; } .hp-np > div { display: flex; gap: 10px; padding: 7px 0; border-top: 1px solid var(--line); } .hp-np span { flex: 1; } .hp-np b { flex: none; font-variant-numeric: tabular-nums; }
  .hp-kkw { position: absolute; z-index: 9; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .hp-kkw .hp-hd { padding: 10px 12px; } .hp-kkw h3 { flex: 1; min-width: 0; margin: 0; font-size: 17px; font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hp-kkf { position: relative; flex: 1; margin: 0 8px 8px; border-radius: 16px; overflow: hidden; background: #fff; box-shadow: var(--sh); } .hp-kkf p { position: absolute; inset: 40% 0 auto; margin: 0; text-align: center; color: #667; font-size: 15px; font-weight: 700; } .hp-kkf iframe { position: relative; display: block; width: 100%; height: 100%; border: 0; background: transparent; }
  .hp-ex { color: var(--hpd); font-weight: 800; } .hp-sg { position: absolute; z-index: 6; left: 0; right: 0; top: 58px; border-radius: 16px; background: var(--panel); box-shadow: 0 8px 24px rgba(40,40,80,.22); overflow: hidden; } .hp .hp-sg button { display: block; width: 100%; padding: 10px 14px; text-align: left; } .hp .hp-sg button + button { border-top: 1px solid var(--line); } .hp-sg b { display: block; font-size: 15.5px; font-weight: 800; } .hp-sg b mark { background: none; color: var(--hpd); } .hp-sg small { font-size: 12.5px; color: var(--muted); font-weight: 700; } .hp-sg p { margin: 0; padding: 11px 14px; font-size: 13.5px; color: var(--muted); font-weight: 700; }
  .hp-wait { margin-top: 10px; font-size: 13.5px; color: var(--muted); font-weight: 700; }
  @media (min-width: 700px) { .hp { width: 100vw; margin-left: calc(50% - 50vw); margin-right: 0; } .hp-sc, .hp-ds { padding-left: max(12px, calc(50vw - 330px)); padding-right: max(12px, calc(50vw - 330px)); } }`;
  document.head.appendChild(css);

  // ---------- 자료 ----------
  const API = 'https://apis.data.go.kr/';
  // 공공데이터포털 XML → [{ 칸: 값 }] · 키 없음 = 'noauth' · 서버 바쁨(99) = 'busy'
  async function xget(path, q, ms) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms || 12000); let r, t;
    try { r = await fetch(`${API}${path}?serviceKey=hjk_dgk&pageNo=1&${new URLSearchParams(q)}`, { signal: ac.signal }); t = await r.text(); } finally { clearTimeout(to); }
    if (r.status === 401 || r.status === 403 || /SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|Unauthorized|등록되지 않은/i.test(t)) throw new Error('noauth');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = new DOMParser().parseFromString(t, 'text/xml'), c = ((d.getElementsByTagName('resultCode')[0] || {}).textContent || '').trim();
    if (c && c !== '00') throw new Error(c === '99' ? 'busy' : 'code ' + c);
    const it = [...d.getElementsByTagName('item')].map(e => Object.fromEntries([...e.children].map(x => [x.tagName, x.textContent.trim()])));
    it.total = +((d.getElementsByTagName('totalCount')[0] || {}).textContent || 0); return it;
  }
  // 심평원은 느리고 가끔 '바쁨' → 한 번 더
  //   (2026-12-23 시험: 한꺼번에 여러 개 물으면 99 '바쁨'이 잦음 → 줄 세워 하나씩, 바쁘면 1.5초 쉬고 세 번까지. 상세(앞줄)가 목록 보강(뒷줄)보다 먼저)
  const hq = { a: [], run: 0 };
  function xget2(path, q, ms, low) {
    return new Promise((ok, no) => { const job = { path, q, ms: ms || 25000, ok, no, low }; const i = low ? -1 : hq.a.findIndex(x => x.low); if (i < 0) hq.a.push(job); else hq.a.splice(i, 0, job); hqNext(); });
  }
  async function hqNext() {
    if (hq.run || !hq.a.length) return; hq.run = 1; const j = hq.a.shift();
    for (let n = 0; ; n++) { try { j.ok(await xget(j.path, j.q, j.ms)); break; } catch (e) { if (e.message === 'noauth' || n >= 2) { j.no(e); break; } await new Promise(r => setTimeout(r, 1500)); } }
    hq.run = 0; hqNext();
  }
  const km = (a, b, c, d) => { const R = 6371, x = (c - a) * Math.PI / 180, y = (d - b) * Math.PI / 180, s = Math.sin(x / 2) ** 2 + Math.cos(a * Math.PI / 180) * Math.cos(c * Math.PI / 180) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
  const kmTxt = v => v == null ? '' : v < 1 ? Math.round(v * 100) * 10 + 'm' : v.toFixed(v < 10 ? 1 : 0) + 'km';
  const hm = s => { s = typeof s === 'number' ? String(s) : String(s || '').replace(/\D/g, ''); if (!s) return ''; s = s.padStart(4, '0'); const h = +s.slice(0, -2), m = s.slice(-2); return h > 24 || (h === 24 && m !== '00') ? `다음날 ${h - 24}:${m}` : `${h}:${m}`; };
  const num = s => +String(s || '').replace(/\D/g, '') || 0;
  // 요일별 진료시간 [1 월 … 7 일, 8 공휴일] → [시작, 끝] 숫자 (끝이 시작보다 작거나 같으면 자정 넘김)
  const wk = it => { const W = []; for (let d = 1; d <= 8; d++) { const s = it[`dutyTime${d}s`], c = it[`dutyTime${d}c`]; if (s && c && /\d/.test(s) && /\d/.test(c)) { const a = num(s), b = num(c); W[d] = [a, b <= a ? b + 2400 : b]; } } return W; };
  const today = () => { const d = new Date(); return A.isHol(d) ? 8 : d.getDay() || 7; };
  const yday = () => { const d = new Date(Date.now() - 864e5); return A.isHol(d) ? 8 : d.getDay() || 7; };
  const hasW = W => W.some(Boolean);
  // 지금 진료 상태 → { k: 'ok' | 'no' | '?', t: 글 }
  //   (1210-567) 진료 중이면 r = 남은 분 · tot = 오늘 진료 분 · soon = 1시간 안에 끝남('곧 끝나요') · all = 24시간
  const mi = v => Math.floor(v / 100) * 60 + v % 100;
  const leftTxt = r => r >= 60 ? `${Math.floor(r / 60)}시간${r % 60 ? ` ${r % 60}분` : ''}` : `${r}분`;
  function stat(W) {
    if (!hasW(W)) return { k: '?', t: '진료시간 모름' };
    const n = new Date(), t = n.getHours() * 100 + n.getMinutes(), d = today(), w = W[d], y = W[yday()];
    const go = (a, b, now, end) => { const r = Math.max(0, mi(b) - mi(now)), s = r <= 60; return { k: 'ok', t: `${s ? '곧 끝나요' : '진료 중'} · ${end}까지`, soon: s, r, tot: Math.max(1, mi(b) - mi(a)) }; };
    if (y && y[1] > 2400 && t < y[1] - 2400) return go(y[0], y[1], t + 2400, hm(y[1] - 2400));
    if (w && t >= w[0] && t < w[1]) return w[1] - w[0] >= 2359 ? { k: 'ok', t: '진료 중 · 24시간', all: 1 } : go(w[0], w[1], t, hm(w[1]));
    if (w && t < w[0]) return { k: 'no', t: `오늘 ${hm(w[0])} 시작` };
    if (w) return { k: 'no', t: '오늘 진료 끝' };
    return { k: 'no', t: d === 8 ? '공휴일 휴진' : '오늘 휴진' };
  }
  const night = W => [1, 2, 3, 4, 5].some(d => W[d] && W[d][1] >= 2000);
  const tags = W => [night(W) && '야간', W[6] && '토', W[7] && '일', W[8] && '공휴일'].filter(Boolean);
  const passF = h => [...hp.f].every(f => f === 'now' ? stat(h.W).k === 'ok' : f === 'night' ? night(h.W) : f === 'sat' ? !!h.W[6] : f === 'sun' ? !!h.W[7] : f === 'hol' ? !!h.W[8] : true);
  const row2h = it => ({ id: it.hpid, n: it.dutyName || '', a: it.dutyAddr || '', tel: it.dutyTel1 || '', dv: it.dutyDivNam || it.dutyDivName || '', la: +(it.wgs84Lat || it.latitude), ln: +(it.wgs84Lon || it.longitude), W: wk(it), er: it.dutyEryn === '1' });

  // 그 자리 둘레의 시도 · 시군구 (가까운 병원 주소 앞 두 낱말, 3km 안 · 많아야 4곳)
  const memo = new Map(), mget = (k, ms, f) => { const o = memo.get(k); if (o && Date.now() - o.t < ms && !o.er) return o.p; const q = { t: Date.now() }; q.p = f().catch(e => { q.er = 1; throw e; }); memo.set(k, q); return q.p; };
  const rk = p => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;
  //   (1210-603) 2026-12-24: 국립중앙의료원 위치 검색이 '전남광주통합특별시'(광주 · 전남)에서 0곳을 줌 (서울 · 인천 · 대전 등은 됨 · 이름 검색은 됨)
  //   → 0곳이거나 실패하면 카카오 행정구역(가운데 + 동서남북 2.5km)으로 시도 · 시군구를 얻음
  function areas(p) {
    return mget('ar' + rk(p), 6e5, async () => {
      let L = []; try { L = await xget('B552657/HsptlAsembySearchService/getHsptlMdcncLcinfoInqire', { WGS84_LON: p.lng.toFixed(6), WGS84_LAT: p.lat.toFixed(6), numOfRows: 80 }); } catch (e) { if (e.message === 'noauth') throw e; }
      const M = new Map(); for (const it of L) { const w = (it.dutyAddr || '').split(/\s+/), d = +it.distance; if (!w[0] || (M.size && d > 3)) continue; const q1 = /[시군구]$/.test(w[1] || '') ? w[1] : ''; const k = w[0] + '|' + q1; if (!M.has(k)) M.set(k, { q0: w[0], q1 }); if (M.size >= 4) break; }
      if (!M.size && A.kk) {
        const P = [[0, 0], [0.0225, 0], [-0.0225, 0], [0, 0.0275], [0, -0.0275]].map(([a, b]) => A.kk(`/v2/local/geo/coord2regioncode.json?x=${(p.lng + b).toFixed(5)}&y=${(p.lat + a).toFixed(5)}`).then(({ r, j }) => r.ok && j ? (j.documents || []).find(x => x.region_type === 'B') || null : null).catch(() => null));
        for (const x of await Promise.all(P)) { if (!x || !x.region_1depth_name) continue; const w1 = String(x.region_2depth_name || '').split(/\s+/)[0], q1 = /[시군구]$/.test(w1) ? w1 : '', k = x.region_1depth_name + '|' + q1; if (!M.has(k)) M.set(k, { q0: x.region_1depth_name, q1 }); if (M.size >= 4) break; }
      }
      return [...M.values()];
    });
  }
  // 한 동네의 그 과목 병원 전부 (30분 기억)
  function areaList(a, code) {
    return mget(`ls${a.q0}|${a.q1}|${code}`, 18e5, async () => {
      const qs = code.startsWith('Z:') ? code.slice(2).split(',').map(z => ({ QZ: z })) : [code ? { QD: code } : {}], out = [];
      for (const x of qs) { const L = await xget('B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire', { Q0: a.q0, ...(a.q1 ? { Q1: a.q1 } : {}), ...x, numOfRows: code ? 1500 : 3000 }, 20000); out.push(...L); }
      return out;
    });
  }
  // 이름으로 찾기 (그 시도 안)
  const nameList = (a, q) => mget(`nm${a.q0}|${q}`, 6e5, () => xget('B552657/HsptlAsembySearchService/getHsptlMdcncListInfoInqire', { Q0: a.q0, QN: q, numOfRows: 100 }, 15000));
  const nz = s => String(s || '').replace(/의료법인|재단법인|사단법인|\(.*?\)|[\s·.,()-]/g, '');
  const sdr = x => (+x.mdeptSdrCnt || 0) + (+x.detySdrCnt || 0) + (+x.cmdcSdrCnt || 0);

  // ---------- (1210-559) 심평원 파일: hosp/<지역>.txt ----------
  //   심평원 '전국 병의원 및 약국 현황'(공공데이터포털 15051059, 분기마다)을 미리 시도별로 나눈 것 → 의사 · 전문의 수 · 점심 · 접수 · 주차 · 과목별 전문의 · 전문병원 · 우수기관을 기다림 없이
  //   (심평원 API는 2~45초 · 자주 '바쁨'이라 폰에서 너무 느렸음 → API는 병원평가 · 비급여 · 의원 많이 본 질환만)
  //   한 줄 = 0 요양기호(숫자 34자) | 1 이름 | 2 종별 | 3 위도 | 4 경도 | 5 의사 | 6 전문의 | 7 과목:전문의 | 8 전문병원 | 9 우수기관(평가:회) | 10 전화 | 11~21 주차 · 휴진 · 응급 · 점심 · 접수 | 22~35 일 · 월 … 토 시작 · 끝
  const HF_VER = '2026-09';
  const AREA = [[/^서울/, 'seoul'], [/^부산/, 'busan'], [/^대구/, 'daegu'], [/^인천/, 'incheon'], [/^(전남광주|광주|전라남|전남)/, 'gwangju'], [/^대전/, 'daejeon'], [/^울산/, 'ulsan'], [/^세종/, 'sejong'], [/^경기/, 'gyeonggi'], [/^강원/, 'gangwon'], [/^(충청북|충북)/, 'chungbuk'], [/^(충청남|충남)/, 'chungnam'], [/^(전북|전라북)/, 'jeonbuk'], [/^(경상북|경북)/, 'gyeongbuk'], [/^(경상남|경남)/, 'gyeongnam'], [/^제주/, 'jeju']];
  const areaKey = q0 => { const a = AREA.find(v => v[0].test(q0 || '')); return a ? a[1] : ''; };
  const hfFiles = new Map();
  function hfLoad(key) {
    if (!key) return Promise.resolve(null);
    if (!hfFiles.has(key)) hfFiles.set(key, fetch(`hosp/${key}.txt?v=${HF_VER}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(hfParse).catch(e => { hfFiles.delete(key); throw e; }));
    return hfFiles.get(key);
  }
  function hfParse(t) {
    const F = { C: {}, S: {}, R: [], byN: new Map() };
    for (const l of t.split('\n')) {
      if (!l) continue;
      if (l[0] === '#') { const m = /^#([CS]) (.*)$/.exec(l); if (m) for (const kv of m[2].split(',')) { const i = kv.indexOf('='); if (i > 0) F[m[1]][kv.slice(0, i)] = kv.slice(i + 1); } continue; }
      const c = l.split('|'), r = { y: c[0], n: c[1], cl: c[2], la: +c[3], ln: +c[4], dr: +c[5] || 0, sd: +c[6] || 0, sj: c[7] || '', sp: c[8] || '', ex: c[9] || '', tel: c[10] || '', x: c.length > 11 ? c.slice(11) : null };
      F.R.push(r); const k = nz(r.n); if (!F.byN.has(k)) F.byN.set(k, []); F.byN.get(k).push(r);
    }
    for (const r of F.R) { r.dv = F.C[r.cl] || ''; r.S = F.S; } return F;
  }
  // 줄인 요양기호(숫자 34자) → 심평원 API에 쓰는 ykiho
  const ykOf = s => { if (!/^\d{34}$/.test(s || '')) return ''; let i = 0; const g = [6, 2, 1, 1, 2, 6, 2, 1, 1, 2, 6, 2, 1, 1].map(n => s.slice(i, i += n)); return btoa(`$${g[0]}#${g[1]}#$${g[2]}#$${g[3]}#$${g[4]}$${g[5]}#${g[6]}#$${g[7]}#$${g[8]}#$${g[9]}$${g[10]}#${g[11]}#$${g[12]}#$${g[13]}#$83`); };
  // 파일 진료시간 → W (22~35 = 일 시작 · 끝, 월 … 토)
  const hfW = r => { const W = []; if (r && r.x) for (let i = 0; i < 7; i++) { const a = num(r.x[11 + i * 2]), b = num(r.x[12 + i * 2]); if (b) W[i === 0 ? 7 : i] = [a, b <= a ? b + 2400 : b]; } return W; };
  // 그 병원의 파일 줄 (이름이 같고 500m 안)
  /* (1210-604) 500m 안에 없으면 이름과 전화번호가 같은 줄 (파일은 분기마다라 그사이 옮긴 의원: 광주 57곳 중 33곳 · 소망의원 790m 등) */
  function hfMatch(F, h) { const L = F && F.byN.get(nz(h.n)); if (!L) return null; let best = null, bd = .5; for (const r of L) { const d = km(h.la, h.ln, r.la, r.ln); if (d < bd) { bd = d; best = r; } } if (!best) { const t = String(h.tel || '').replace(/\D/g, ''); if (t.length >= 8) best = L.find(r => String(r.tel || '').replace(/\D/g, '') === t) || null; } return best; }
  function hfPut(h, r) { if (!r) return; h.hf = r; h.dr = r.dr; h.sd = r.sd; h.yk = h.yk || ykOf(r.y); if (!hasW(h.W)) h.W = hfW(r); if (!h.tel) h.tel = r.tel; }
  const hfOf = keys => Promise.all([...new Set(keys)].map(k => hfLoad(k).catch(() => null))).then(L => L.filter(Boolean));
  // 우수기관 '고혈압·당뇨병:3' → [이름, '3회 연속 우수']
  const exOf = r => (r && r.ex ? r.ex.split('.') : []).map(v => { const i = v.lastIndexOf(':'), g = v.slice(i + 1); return [v.slice(0, i), g === '3' ? '3회 연속 우수' : g === '2' ? '2회 연속 우수' : '최근 우수']; });
  // (1210-559) 한의원 · 한방병원은 [한의원]을 고를 때만 · 요양병원은 어디서도 안 보임 (이름으로 찾기는 그대로)
  const isOri = h => /한의원|한방병원/.test(h.dv || ''), isNur = h => /요양병원/.test((h.dv || '') + ' ' + (h.n || ''));

  async function load() {
    const p = hp.p; if (!p) return; const my = ++hp.run; hp.er = ''; hp.L = []; hp.n = 40; hp.oth = false; hp.on = 40; paint();
    try {
      if (hp.mode === 'er') { await loadEr(p, my); return; } if (hp.mode === 'aed') { await loadAed(p, my); return; }
      if (hp.sb === 'HC' && !hp.find) { await loadHc(p, my); return; }
      const ar = await areas(p); if (my !== hp.run) return; if (!ar.length) throw new Error('none');
      hp.ak = [...new Set(ar.map(a => areaKey(a.q0)).filter(Boolean))]; const fP = hfOf(hp.ak);
      let L;
      if (hp.find) L = (await Promise.all(ar.filter((a, i, s) => s.findIndex(b => b.q0 === a.q0) === i).map(a => nameList(a, hp.find)))).flat();
      else L = (await Promise.all(ar.map(a => areaList(a, hp.sb)))).flat();
      if (my !== hp.run) return;
      const seen = new Set(), ori = hp.sb === 'Z:G,E';
      hp.L = L.map(row2h).filter(h => h.id && isFinite(h.la) && isFinite(h.ln) && !seen.has(h.id) && seen.add(h.id) && (hp.find || (!isNur(h) && (ori || !isOri(h))))).map(h => (h.d = km(p.lat, p.lng, h.la, h.ln), h)).sort((a, b) => a.d - b.d);
      hp.at = Date.now(); paint(); pins();
      // 심평원 파일로 의사 · 전문의 수 · 우수기관 붙임 (보통 이미 받아 둠)
      fP.then(Fs => { if (my !== hp.run || !Fs.length) return; for (const h of hp.L) { let r = null; for (const F of Fs) if ((r = hfMatch(F, h))) break; hfPut(h, r); } paint(); if (sbCd()) pins(); /* (1210-569) 과목으로 거른 것을 지도에도 */ });
    } catch (e) { if (my !== hp.run) return; hp.er = e.message === 'noauth' ? '병원 정보 사용 신청이 아직 안 된 것 같아요 (공공데이터포털)' : '병원 정보를 받지 못했어요'; paint(); }
  }
  // (1210-561) 건강검진 = 국민건강보험공단 검진기관 찾기(지역별: 시도 · 시군구 코드) → 가까운 순 · 진료시간 · 의사 수는 심평원 파일에서 (같은 이름 500m 안)
  //   2026-12-23 폰 시험: 광주 북구 227곳 (종합병원 · 병원 · 의원 …) · 좌표 cxVl · cyVl · 상세(검진기관별 정보)는 ykiho = 검진기관번호
  //   시도 · 시군구 코드는 공단 코드 조회(광주 = 12 전남광주통합특별시 · 북구 300 · '청주시 상당구'처럼 시 아래 구까지) · 30일 기억
  const hcCodes = () => mget('hcC', 864e5, async () => {
    const o = store.get('hp.hcc', null, v => v && Array.isArray(v.S) && Array.isArray(v.G)); if (o && o.S.length && Date.now() - o.t < 30 * 864e5) return o;
    const [S, G] = await Promise.all([xget('B550928/CodeServices/getSiDoList', { numOfRows: 50 }), xget('B550928/CodeServices/getSiGunGuList', { numOfRows: 500 }, 15000)]);
    const v = { t: Date.now(), S: S.map(x => [x.siDoCd, x.siDoNm]), G: G.map(x => [x.siDoCd, x.siGunGuCd, x.siGunGuNm]) }; if (v.S.length && v.G.length) store.set('hp.hcc', v); return v;
  });
  const sdK = s => { s = String(s || ''); if (/^광주/.test(s)) return '전남'; return s.replace(/^(충청|전라|경상)([남북])도?/, (m, a, b) => a[0] + b).slice(0, 2); }; // '충청북도' = '충북' · '전북특별자치도' = '전북'
  async function loadHc(p, my) {
    const [ar, C] = await Promise.all([areas(p), hcCodes()]); if (my !== hp.run) return; if (!ar.length) throw new Error('none');
    hp.ak = [...new Set(ar.map(a => areaKey(a.q0)).filter(Boolean))]; const fP = hfOf(hp.ak), Q = [];
    for (const a of ar) {
      const s = C.S.find(x => x[1] === a.q0) || C.S.find(x => sdK(x[1]) === sdK(a.q0)); if (!s) continue;
      const g = C.G.filter(x => x[0] === s[0]), m = a.q1 ? g.filter(x => x[2] === a.q1 || x[2].startsWith(a.q1 + ' ')) : g.length <= 1 ? g : [];
      for (const x of m.slice(0, 6)) if (!Q.some(q => q[0] === x[0] && q[1] === x[1])) Q.push(x);
    }
    if (!Q.length) throw new Error('none');
    const L = (await Promise.all(Q.slice(0, 8).map(x => mget(`hc${x[0]}|${x[1]}`, 18e5, () => xget('B550928/HmcSearchService/getRegnHmcList', { siDoCd: x[0], siGunGuCd: x[1], numOfRows: 1000 }, 20000))))).flat(); if (my !== hp.run) return;
    const seen = new Set();
    hp.L = L.map(it => ({ id: 'hc' + it.hmcNo, n: it.hmcNm || '', a: String(it.locAddr || '').trim(), tel: it.hmcTelNo || '', etel: it.exmdrTelNo || '', dv: it.ykindnm || '', la: +it.cyVl, ln: +it.cxVl, W: [], k: 'hc' })).filter(h => h.n && h.la > 30 && h.ln > 120 && !/치과/.test(h.dv) && !isNur(h) && !seen.has(h.id) && seen.add(h.id)).map(h => (h.d = km(p.lat, p.lng, h.la, h.ln), h)).sort((a, b) => a.d - b.d); /* 치과의원 · 치과병원은 구강검진만이라 뺌 (광주 북구 227곳 중 가까운 곳이 치과로 덮임) · 요양병원도 다른 과목처럼 안 보임 */
    hp.at = Date.now(); paint(); pins();
    fP.then(Fs => { if (my !== hp.run || !Fs.length) return; for (const h of hp.L) { let r = null; for (const F of Fs) if ((r = hfMatch(F, h))) break; hfPut(h, r); } paint(); if (sbCd()) pins(); /* (1210-569) 과목으로 거른 것을 지도에도 */ });
  }
  const hcOff = v => /^(1|Y)$/i.test(String(v == null ? '' : v).trim()); // 휴진 표시: 1 · Y
  // 검진기관별 정보의 진료시간 → W (평일 · 토요일만 옴)
  const hcW = c => { const W = [], a = num(c.wkdayMcareFrTm), b = num(c.wkdayMcareToTm), s = num(c.satMcareFrTm), t = num(c.satMcareToTm); if (a && b) for (let d = 1; d <= 5; d++) W[d] = [a, b <= a ? b + 2400 : b]; if (!hcOff(c.satAllSusmdtYn) && s && t) W[6] = [s, t <= s ? t + 2400 : t]; return W; };
  // 응급실: 가까운 응급의료기관 + 실시간 가용병상(시도 단위)
  async function loadEr(p, my) {
    const L = await mget('er' + rk(p), 6e4, () => xget('B552657/ErmctInfoInqireService/getEgytLcinfoInqire', { WGS84_LON: p.lng.toFixed(6), WGS84_LAT: p.lat.toFixed(6), numOfRows: 40 })); if (my !== hp.run) return;
    hp.L = L.map(it => ({ id: it.hpid, n: it.dutyName, a: it.dutyAddr || '', tel: it.dutyTel1 || '', dv: it.dutyDivName || '', la: +it.latitude, ln: +it.longitude, W: [], er: true, k: 'er' })).filter(h => h.id && isFinite(h.la)).map(h => (h.d = km(p.lat, p.lng, h.la, h.ln), h)).sort((a, b) => a.d - b.d);
    paint(); pins();
    const S = [...new Set(hp.L.slice(0, 20).map(h => h.a.split(/\s+/)[0]).filter(Boolean))].slice(0, 2);
    const R = (await Promise.all(S.map(s => mget('rt' + s, 6e4, () => xget('B552657/ErmctInfoInqireService/getEmrrmRltmUsefulSckbdInfoInqire', { STAGE1: s, numOfRows: 300 }, 15000)).catch(() => [])))).flat(); if (my !== hp.run) return;
    for (const h of hp.L) { const x = R.find(y => y.hpid === h.id); if (x) { h.bed = x.hvec != null && x.hvec !== '' ? +x.hvec : null; h.etel = x.dutyTel3 || ''; const t = x.hvidate || ''; h.upd = t.length >= 12 ? `${+t.slice(8, 10)}:${t.slice(10, 12)}` : ''; } }
    hp.at = Date.now(); paint();
  }
  // 심장충격기
  async function loadAed(p, my) {
    const L = await mget('aed' + rk(p), 6e5, () => xget('B552657/AEDInfoInqireService/getAedLcinfoInqire', { WGS84_LON: p.lng.toFixed(6), WGS84_LAT: p.lat.toFixed(6), numOfRows: 40 })); if (my !== hp.run) return;
    const dk = ['', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'][new Date().getDay() || 7];
    hp.L = L.map((it, i) => ({ id: 'aed' + i + (it.serialSeq || ''), n: it.org || '심장충격기', a: it.buildAddress || '', plc: it.buildPlace || '', tel: it.clerkTel || '', la: +it.wgs84Lat, ln: +it.wgs84Lon, W: [], k: 'aed', tm: it[dk + 'SttTme'] && it[dk + 'EndTme'] ? [num(it[dk + 'SttTme']), num(it[dk + 'EndTme'])] : null })).filter(h => isFinite(h.la)).map(h => (h.d = km(p.lat, p.lng, h.la, h.ln), h)).sort((a, b) => a.d - b.d);
    hp.at = Date.now(); paint(); pins();
  }

  // ---------- 즐겨찾기 (hp.fav: [{ id, n, la, ln, dv }]) ----------
  const favs = () => store.get('hp.fav', [], Array.isArray).filter(x => x && x.id), isFav = id => favs().some(x => x.id === id);
  function favTog(h) { const L = favs(), i = L.findIndex(x => x.id === h.id); if (i >= 0) L.splice(i, 1); else L.unshift({ id: h.id, n: h.n, la: h.la, ln: h.ln, dv: h.dv, a: h.a, tel: h.tel }); store.set('hp.fav', L.slice(0, 40)); }

  // ---------- 화면 ----------
  const on = () => A.on(), K = () => window.kakao && window.kakao.maps;
  function fit() { const t = box.getBoundingClientRect().top + window.scrollY; box.style.height = Math.max(420, innerHeight - Math.round(t)) + 'px'; }
  function shell() {
    if ($('#hpSc')) return;
    // (1210-567) 머리 = 파스텔 그라데이션(뒤로 · 제목 · 내 위치) + 큰 찾기 칸(후보는 그 아래) + 세 갈래(병원 · 응급실 · 심장충격기) · 지도 왼쪽 위에 표시 반경
    box.innerHTML = `<div class="hp-sc" id="hpSc"><div class="hp-hero"><div class="hp-hd"><button type="button" class="hp-ib" data-hp="back" aria-label="뒤로">${ic('back')}</button><h1>병원<small id="hpSub"></small></h1><button type="button" class="hp-ib" data-hp="me" aria-label="내 위치에서 다시 찾기">${ic('me')}</button></div>`
      + `<div class="hp-fd">${ic('find', 21, 2.3)}<input id="hpIn" type="search" enterkeyhint="search" autocomplete="off" placeholder="병원 이름으로 찾기"><div class="hp-sg" id="hpSg" hidden></div></div><div class="hp-md" id="hpMd"></div></div>`
      + `<div id="hpFv"></div><div id="hpTop"></div><div class="hp-mapw" id="hpMw"><div id="hpMap"></div><div class="hp-rad" id="hpRad" hidden></div><button type="button" class="hp-here" data-hp="here" id="hpHere" hidden>${ic('re', 16)}이 자리에서 다시 찾기</button></div><div id="hpLs"></div></div><div class="hp-dt" id="hpDt" hidden></div><div class="hp-kkw" id="hpKk" hidden></div>`;
    $('#hpIn').addEventListener('keydown', e => { if (e.key === 'Enter') { const v = e.target.value.trim(); e.target.blur(); sgHide(); hp.find = v; if (hp.mode !== 'h') hp.mode = 'h'; load(); } });
    $('#hpIn').addEventListener('input', e => { const v = e.target.value.trim(); if (!v && hp.find) { hp.find = ''; load(); } sgShow(v); });
    $('#hpIn').addEventListener('blur', () => setTimeout(sgHide, 250)); $('#hpIn').addEventListener('focus', e => sgShow(e.target.value.trim())); $('#hpSg').addEventListener('mousedown', e => e.preventDefault()); /* 후보를 누르는 동안 입력칸이 안 닫히게 */
  }
  const sbName = () => { const s = [...SB, ...SBX].find(v => v[1] === hp.sb); return s ? s[0] : ''; };
  // (1210-567) 상태 알약: 진료 중(민트) · 곧 끝나요(살구) · 진료 끝(회색)
  const stCls = s => s.k === 'ok' ? (s.soon ? 'soon' : 'ok') : 'no';
  const pill = (c, t) => `<span class="hp-pl ${c}"><i></i>${t}</span>`;
  function paint() {
    if (!$('#hpSc')) return;
    const sub = $('#hpSub'); if (sub) sub.textContent = hp.mode === 'er' ? '가까운 응급실 · 실시간 빈 병상' : hp.mode === 'aed' ? '가까운 자동심장충격기(AED)' : '진료과목 · 지금 진료 중인 가까운 병원';
    // (1210-567) 즐겨찾기 = 가로로 넘기는 카드 (목록에 있으면 지금 상태 · 거리)
    const F = favs(), fv = $('#hpFv'), fh = F.length ? `<div class="hp-h3">${ic('starf', 16)}즐겨찾기</div><div class="hp-fv">${F.map(f => { const x = hp.L.find(h => h.id === f.id), s = x && hasW(x.W) ? stat(x.W) : null, dd = hp.p && isFinite(f.la) ? km(hp.p.lat, hp.p.lng, f.la, f.ln) : null; return `<button type="button" data-hp="fav" data-id="${esc(f.id)}"><b>${esc(f.n)}</b><small>${s ? pill(stCls(s), s.k === 'ok' ? (s.soon ? '곧 끝나요' : '진료 중') : s.t) : esc(f.dv || '')}${dd != null ? `<span>${kmTxt(dd)}</span>` : ''}</small></button>`; }).join('')}</div>` : '';
    if (fv._h !== fh) { fv._h = fh; fv.innerHTML = fh; } fv.hidden = !fh;
    $('#hpMd').innerHTML = [['h', '병원', 'cross'], ['er', '응급실', 'erb'], ['aed', '심장충격기', 'aed']].map(([k, t, i]) => `<button type="button" data-hp="mode" data-k="${k}" class="${k === 'er' ? 'er' : ''}${hp.mode === k ? ' on' : ''}" aria-pressed="${hp.mode === k}">${ic(i, 17)}${t}</button>`).join('');
    const top = $('#hpTop');
    if (hp.mode !== 'h') top.innerHTML = '';
    else if (hp.sb && !hp.etc && !hp.open) { const k = SBI[hp.sb] || ['s-more', '#a3a0b5']; top.innerHTML = `<div class="hp-chips"><button type="button" class="sb on" data-hp="pick" style="--c:${k[1]}">${ic(k[0], 16, 2)}${esc(sbName())}<small>바꾸기</small>${ic('chev', 14)}</button>${flBtns()}</div>`; }
    else top.innerHTML = `<div class="hp-h3">${hp.etc ? '기타 진료과목' : '진료과목'}${hp.sb ? `<button type="button" class="mr" data-hp="all">전체 병원 보기</button>` : ''}</div><div class="hp-gr">${(hp.etc ? [...SBX, ['돌아가기', 'etcx', '']] : SB).map(([n, c]) => { const k = SBI[c] || ['s-more', '#a3a0b5']; return `<button type="button" data-hp="sb" data-c="${c}" class="${hp.sb === c ? 'on' : ''}" style="--c:${k[1]}"><i>${ic(k[0], 24, 2)}</i>${k[2] || n}</button>`; }).join('')}</div><div class="hp-h3">언제 갈까요</div><div class="hp-fl">${flBtns()}</div>`;
    const ls = $('#hpLs'), p = hp.p;
    if (!p) { ls.innerHTML = `<div class="hp-msg">${hp.er ? esc(hp.er) : '내 위치를 찾는 중…'}</div>`; return; }
    if (hp.er) { ls.innerHTML = `<div class="hp-msg">${esc(hp.er)}</div>`; return; }
    const L0 = hp.mode === 'h' ? hp.L.filter(passF) : hp.L, L = L0.filter(subOk), O = L0.filter(h => !subOk(h)), what = hp.mode === 'er' ? '응급실' : hp.mode === 'aed' ? '심장충격기' : hp.find ? `'${esc(hp.find)}'` : hp.sb ? esc(sbName()) : '병원';
    if (hp.run && !hp.at && !hp.L.length) { ls.innerHTML = `<div class="hp-msg">${what} 찾는 중…</div>`; return; }
    if (!hp.L.length && !hp.at) { ls.innerHTML = ''; return; }
    // (1210-567) 몇 곳 줄: 왼쪽 = 무엇 몇 곳 · 가까운 순, 오른쪽 = 지금 진료 중(병원) · 빈 병상 있음(응급실)
    const okN = hp.mode === 'h' && !hp.f.has('now') ? L.filter(h => stat(h.W).k === 'ok').length : hp.mode === 'er' ? L.filter(h => h.bed > 0).length : 0;
    const head = `<div class="hp-cnt"><span><b>${what} ${L.length.toLocaleString()}곳</b> · 가까운 순</span>${okN ? `<span class="ok">${hp.mode === 'er' ? '빈 병상 있음' : '지금 진료 중'} ${okN.toLocaleString()}곳</span>` : ''}</div>`;
    ls.innerHTML = head + `<div class="hp-ls">${L.slice(0, hp.n).map(rowH).join('') || `<div class="hp-msg">조건에 맞는 곳이 없어요</div>`}</div>` + (L.length > hp.n ? `<button type="button" class="hp-mr" data-hp="more">더 보기 (${L.length - hp.n}곳)</button>` : '') + othH(O)
      + `<div class="hp-nt">${hp.mode === 'er' ? '출처: 국립중앙의료원 응급의료기관 정보(실시간 가용병상). 빈 병상은 병원이 올린 값이라 실제와 다를 수 있어요. 급하면 119.' : hp.mode === 'aed' ? '출처: 국립중앙의료원 자동심장충격기(AED) 정보. 놓인 건물의 문이 닫혀 있으면 못 쓸 수 있어요.' : hp.sb === 'HC' && !hp.find ? '출처: 국민건강보험공단 검진기관 찾기 · 검진기관별 정보, 건강보험심사평가원. 치과(구강검진만)는 뺐어요. 검진 종류와 예약은 가기 전에 전화로 확인해 보세요.' : '출처: 국립중앙의료원 전국 병·의원 찾기, 건강보험심사평가원. 진료시간은 병원이 올린 값이라 바뀌었을 수 있으니 가기 전에 전화해 보세요.'}</div>`;
  }
  // (1210-569) 진료과목으로 찾으면 그 과목을 '적어 둔' 곳이 다 나와서 너무 많았음 (사용자 2026-12-23 · 광주 내과 200곳 넘음)
  //   → 위에는 그 과목 전문의가 있거나(심평원 파일 7번 칸) 이름에 과목이 든 곳 · 종합병원 · 상급종합 · 심평원 파일에 없는 곳
  //   전문의는 있는데 과목 칸이 빈 곳(광주 북구 우리연합의원 등, 광주시 의원 56곳)은 숨기지 않고 '과목 모름' 표시
  //   나머지(일반의 · 다른 과 전문의 의원)는 맨 아래 [다른 의원 N곳 더 보기]로 접음
  const SB_KW = { '01': /내과/, '05': /정형/, '13': /이비인후/, '11': /소아/, '14': /피부/, '12': /안과/, '06': /신경외과/, '10': /산부인|여성/, '15': /비뇨/, '04': /(^|[^형경흉성])외과/, '21': /재활/, '23': /가정의학/, '02': /신경과/, '03': /정신|신경정신|마음/, '09': /마취|통증/, '08': /성형/, '07': /흉부/, '16': /영상/, '24': /응급/, '20': /결핵/, '22': /핵의학/ };
  const sbCd = () => { if (hp.find || hp.mode !== 'h' || !hp.sb) return ''; const s = [...SB, ...SBX].find(v => v[1] === hp.sb); return s && /^\d\d$/.test(s[2]) ? s[2] : ''; };
  const sjHas = (f, c) => !!f && !!f.sj && f.sj.split('.').some(v => v.split(':')[0] === c);
  const sjUnk = f => !!f && f.sd > 0 && !f.sj;
  function subOk(h) {
    const c = sbCd(), f = h.hf; if (!c || !f) return true;
    return f.cl === '01' || f.cl === '11' || sjHas(f, c) || sjUnk(f) || (SB_KW[c] || /(?!)/).test(String(h.n || '').replace(/한방|한의/g, ''));
  }
  const othH = O => !O.length ? '' : !hp.oth ? `<button type="button" class="hp-mr hp-oth" data-hp="oth">다른 의원 ${O.length.toLocaleString()}곳 더 보기<small>${esc(sbName())} 전문의는 없지만 ${esc(sbName())}도 본다고 적은 곳 (일반의 · 다른 과 전문의)</small></button>`
    : `<div class="hp-cnt"><span><b>다른 의원 ${O.length.toLocaleString()}곳</b> · ${esc(sbName())} 전문의 없음</span><button type="button" class="hp-x" data-hp="oth">접기</button></div><div class="hp-ls">${O.slice(0, hp.on).map(rowH).join('')}</div>`
      + (O.length > hp.on ? `<button type="button" class="hp-mr" data-hp="omore">더 보기 (${O.length - hp.on}곳)</button>` : '');
  const flBtns = () => FL.map(([k, t, i]) => `<button type="button" data-hp="fl" data-k="${k}" class="${hp.f.has(k) ? 'on' : ''}" aria-pressed="${hp.f.has(k)}">${ic(i, 16)}${t}</button>`).join('');
  const telA = (t, lb) => t ? `<a href="tel:${esc(t.replace(/[^\d]/g, ''))}">${ic('tel', 17)}${lb || '전화'}</a>` : '';
  // (1210-567) 목록 카드의 [저장] = 즐겨찾기 넣기 · 빼기 (상세의 별과 같음)
  const svA = h => { const f = isFav(h.id); return `<span class="sv${f ? ' on' : ''}" role="button" tabindex="0" data-hp="sv" data-id="${esc(h.id)}" aria-pressed="${f}">${ic('star', 17)}${f ? '저장됨' : '저장'}</span>`; };
  const rTop = (h, sub, d) => `<div class="hp-r1"><div class="hp-rn"><b>${esc(h.n)}</b>${sub ? `<small>${sub}</small>` : ''}</div><em>${d}</em></div>`;
  function rowH(h) {
    const d = kmTxt(h.d);
    if (h.k === 'aed') { const w = h.tm, now = new Date().getHours() * 100 + new Date().getMinutes(), okk = w && now >= w[0] && now < w[1]; return `<div class="hp-row">${rTop(h, esc(h.plc || h.a), d)}<div class="hp-st">${w ? pill(okk ? 'ok' : 'no', `${okk ? '지금 쓸 수 있는 시간' : '지금은 닫힌 시간일 수 있어요'} · 오늘 ${w[0] === 0 && w[1] >= 2400 ? '24시간' : hm(w[0]) + '~' + hm(w[1])}`) : pill('no', '오늘 이용 시간 모름')}</div><div class="hp-ac">${telA(h.tel)}<button type="button" class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</button></div></div>`; }
    if (h.k === 'er') return `<div class="hp-row" role="button" tabindex="0" data-hp="open" data-id="${esc(h.id)}">${rTop(h, `${esc(h.dv)}${h.upd ? ` · ${h.upd} 기준` : ''}`, d)}<div class="hp-st">${h.bed == null ? pill('no', '빈 병상 정보 받는 중이거나 없음') : h.bed > 0 ? pill('ok', `응급실 빈 병상 ${h.bed}`) : pill('bad', `응급실 빈 병상 없음${h.bed < 0 ? ` (대기 ${-h.bed})` : ''}`)}</div><div class="hp-ac">${telA(h.etel || h.tel, '응급실 전화')}${svA(h)}<span class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</span></div></div>`;
    const s = stat(h.W), T = tags(h.W), sub = [esc(h.dv), h.sd ? `전문의 ${h.sd}명${sbCd() && sjUnk(h.hf) ? ' (과목 모름)' : ''}` : h.dr ? `의사 ${h.dr}명` : '', h.er ? '응급실' : '', h.hf && h.hf.ex ? '<span class="hp-ex">우수기관</span>' : ''].filter(Boolean).join(' · ');
    return `<div class="hp-row" role="button" tabindex="0" data-hp="open" data-id="${esc(h.id)}">${rTop(h, sub, d)}<div class="hp-st">${pill(stCls(s), s.t)}${T.map(t => `<span class="hp-tg${t === '야간' ? ' g' : ''}">${t}</span>`).join('')}</div><div class="hp-ac">${telA(h.tel)}${svA(h)}<span class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</span></div></div>`;
  }

  // ---------- 지도 ----------
  // (1210-567) 지도에는 찾은 자리(hp.p)에서 2km 안만 보이고 거기에 맞춰 넓힘 (그 안이 5곳보다 적으면 가까운 5곳) · 많아도 40곳
  //   사용자 2026-12-23: 표시 반경이 너무 넓음 → 1km는 좁음 → 2km · 더 멀리는 지도를 옮겨 [이 자리에서 다시 찾기] · 아래 목록은 그대로
  const PIN_KM = 2, PIN_MIN = 5, PIN_MAX = 40;
  function pins() {
    if (!hp.m || !K()) return; for (const o of hp.ov) o.setMap(null); hp.ov = []; if (hp.circ) { hp.circ.setMap(null); hp.circ = null; }
    const all = (hp.mode === 'h' ? hp.L.filter(passF) : hp.L).filter(subOk), dk = /* (1210-569) 지도도 위 목록만 */ h => h.d != null ? h.d : hp.p ? km(hp.p.lat, hp.p.lng, h.la, h.ln) : 0;
    const near = all.filter(h => dk(h) <= PIN_KM), L = (near.length >= PIN_MIN ? near : all.slice(0, PIN_MIN)).slice(0, PIN_MAX), b = new (K().LatLngBounds)();
    for (const h of L) {
      const el = document.createElement('button'); el.type = 'button'; const ok = hp.mode === 'h' ? stat(h.W).k === 'ok' : hp.mode === 'er' ? h.bed > 0 : false;
      el.className = 'hp-pin' + (ok ? ' ok' : '') + (hp.sel && hp.sel.id === h.id ? ' on' : ''); if (hp.sel && hp.sel.id === h.id) el.textContent = h.n; else el.innerHTML = '<i></i>'; el.setAttribute('aria-label', h.n);
      el.addEventListener('click', e => { e.stopPropagation(); if (h.k === 'aed') goTo(h); else openD(h); });
      const ll = new (K().LatLng)(h.la, h.ln); b.extend(ll); hp.ov.push(new (K().CustomOverlay)({ map: hp.m, position: ll, content: el, yAnchor: .5, zIndex: hp.sel && hp.sel.id === h.id ? 6 : ok ? 4 : 3 }));
    }
    if (hp.p) {
      const ll = new (K().LatLng)(hp.p.lat, hp.p.lng); b.extend(ll); hp.ov.push(new (K().CustomOverlay)({ map: hp.m, position: ll, content: '<div class="pm-me"></div>', yAnchor: .5, zIndex: 5 }));
      if (L.length) try { hp.circ = new (K().Circle)({ map: hp.m, center: ll, radius: PIN_KM * 1000, strokeWeight: 2, strokeColor: '#5cc4a5', strokeOpacity: .85, strokeStyle: 'shortdash', fillColor: '#6fcfb2', fillOpacity: .08 }); } catch {}
    }
    const rd = $('#hpRad'); if (rd) { rd.hidden = !L.length; rd.textContent = near.length >= PIN_MIN ? `${PIN_KM}km 안 ${near.length > L.length ? '가까운 ' : ''}${L.length}곳` : `가까운 ${L.length}곳`; }
    /* (1210-568) 카카오 setBounds는 여백 때문에 한 단계 넓게 잡을 때가 많음(폰에서 2km 원이 지도 폭의 1/3) → 한 단계 가깝게 해 보고 핀이 다 들어오면 그대로 */
    hp.fitting = Date.now(); if (L.length) { hp.m.setBounds(b, 16, 16, 16, 16); try { const lv = hp.m.getLevel(); if (lv > 1) { hp.m.setLevel(lv - 1); const g = hp.m.getBounds(); if (!(g.contain(b.getSouthWest()) && g.contain(b.getNorthEast()))) hp.m.setLevel(lv); } } catch {} } else if (hp.p) { hp.m.setLevel(5); hp.m.setCenter(new (K().LatLng)(hp.p.lat, hp.p.lng)); }
    $('#hpHere').hidden = true;
  }
  async function mapInit() {
    try { await window.kkSdk(); } catch { $('#hpMw').hidden = true; return; } if (!on() || hp.m) { if (hp.m) hp.m.relayout(); return; }
    hp.m = new (K().Map)($('#hpMap'), { center: new (K().LatLng)(hp.p ? hp.p.lat : 35.1595, hp.p ? hp.p.lng : 126.8526), level: 5 });
    K().event.addListener(hp.m, 'dragend', () => { $('#hpHere').hidden = false; });
    K().event.addListener(hp.m, 'zoom_changed', () => { if (Date.now() - (hp.fitting || 0) > 800) $('#hpHere').hidden = false; });
    pins();
  }
  function me(again) {
    A.posNow(p => { if (!p) return; hp.p = { lat: p.lat, lng: p.lng }; if (again || !hp.at) load(); }, () => { if (!hp.p) { hp.er = '내 위치를 찾지 못했어요. 지도를 옮긴 뒤 [이 자리에서 다시 찾기]를 눌러 보세요'; hp.p = { lat: 35.1595, lng: 126.8526 }; paint(); mapInit(); } });
  }
  async function show() {
    shell(); fit(); paint(); try { A.holLoad(); } catch {}
    if (!hp.p) me(false); else if (Date.now() - hp.at > 6e5) load(); mapInit();
  }

  // ---------- 상세 ----------
  const ASM = { '01': '급성기뇌졸중', '03': '혈액투석', '04': '의료급여 정신과', '05': '수술 감염 예방 항생제', '06': '관상동맥우회술', '07': '감기(상기도감염) 항생제 처방', '08': '주사제 처방', '09': '약 가짓수', '10': '요양병원', '12': '대장암', '13': '위암', '14': '유방암', '15': '폐암', '16': '천식', '17': '만성폐쇄성폐질환', '18': '폐렴', '19': '중환자실', '20': '신생아중환자실', '21': '마취', '22': '정신건강 입원', '23': '급성하기도감염 항생제 처방', '24': '고혈압·당뇨병' };
  const dtl = new Map(); // id → { b 기본, y 심평원 목록 한 줄, H: { dtl, sbj, asm, spcl, oft, trn, np }, kid }
  // (1210-560) 카카오맵에서 이 병원 찾기: 2026-12-23 폰 광주 가까운 80곳 중 19곳 '못 찾았어요' →
  //   ① 이름 끝만 다름(천주의성요한의원 ↔ 카카오 '천주의성요한병원') = 끝말(의원 · 병원 · 치과의원 …)과 앞의 시 · 도 이름을 떼고 200m 안
  //   ② 검색어에서 앞의 '(사단법인)' 등을 뺌 ③ 보건소 '광주광역시' ↔ '전남광주통합특별시' (②의 시 · 도 떼기)
  //   ④ 400m 안에 없으면 거리 없이 다시: 같은 이름 + 같은 전화(강문항외과 2.9km 어긋남) · 같은 이름 1km 안
  //   나머지(작은 의원 15곳 쯤)는 개발자 검색(API)에는 없지만 카카오맵에는 있기도 함(문내과의원 = 카카오맵 10422558, API는 대전 · 세종 것만 줌)
  //   → 상세보기가 카카오맵 모바일 검색 '광주 서구 문내과의원'(시 · 도 + 시 · 군 · 구 + 이름)을 같은 팝업에 엶 · 결과를 누르면 장소 화면
  const kkQ = h => { const w = String(h.a || '').split(/\s+/), sd = (w[0] || '').replace(/^전남광주통합특별시$/, '광주').replace(/^(충|전|경)(청|라|상)([남북])도$/, '$1$3').replace(/(특별시|광역시|특별자치시|특별자치도|도)$/, ''), gu = /[시군구]$/.test(w[1] || '') ? w[1] + (/시$/.test(w[1]) && /구$/.test(w[2] || '') ? ' ' + w[2] : '') : ''; return [sd, gu, String(h.n || '').replace(/^\s*\(.*?\)\s*/, '')].filter(Boolean).join(' '); };
  const kkRg = /^(서울특별시|서울시|[가-힣]{2}광역시|세종특별자치시|제주특별자치도|강원특별자치도|전북특별자치도|전남광주통합특별시|경기도|충청[남북]도|전라[남북]도|경상[남북]도)/;
  const kkSt = s => nz(s).replace(kkRg, '').replace(/(치과의원|치과병원|한방병원|요양병원|의원|병원|의료원|클리닉)$/, '');
  const kkTel = s => String(s || '').replace(/\D/g, '');
  async function kkFind(h) {
    const q = String(h.n || '').replace(/^\s*\(.*?\)\s*/, '').replace(/^(의료법인|재단법인|사단법인|사회복지법인)\s*/, '') || h.n, n = nz(h.n), st = kkSt(h.n), tel = kkTel(h.tel || (h.hf && h.hf.tel));
    const same = d => { const m = nz(d.place_name); return m === n || m.includes(n) || n.includes(m); }, sameSt = d => st.length >= 2 && kkSt(d.place_name) === st; /* 이름 전체로 ('북구보건소 민원실' · '…병원 피부과'는 안 맞음) */
    const ask = r => A.kk(`/v2/local/search/keyword.json?query=${encodeURIComponent(q)}&x=${h.ln.toFixed(6)}&y=${h.la.toFixed(6)}${r ? `&radius=${r}` : ''}&size=10&sort=distance`).then(({ j }) => (j && j.documents) || []);
    const D = await ask(400), x = D.find(same) || D.find(d => sameSt(d) && +d.distance <= 200); if (x) return x;
    const E = await ask(0); return E.find(d => (same(d) || sameSt(d)) && tel.length >= 9 && kkTel(d.phone) === tel) || E.find(d => same(d) && +d.distance <= 1000) || null;
  }
  function openD(h) {
    if (!h) return; hp.sel = h; const e = $('#hpDt'); e.hidden = false; drawD(); A.hist(); pins();
    let o = dtl.get(h.id); if (o) { if (o.yk === null) hira(h, o); return; } o = { H: {} }; dtl.set(h.id, o);
    if (/^hc\d+$/.test(h.id)) xget('B550928/HmcSpecificInfoService/getWorkHourInfoDetail', { ykiho: h.id.slice(2) }, 12000).then(L => { o.hc = L[0] || null; if (o.hc && !hasW(h.W)) h.W = hcW(o.hc); drawD(); }).catch(() => { o.hc = null; drawD(); }); // (1210-561) 건강검진 기관: 접수 · 점심 · 예약 전화
    if (h.k !== 'aed' && /^[A-Z]\d+$/.test(h.id)) xget('B552657/HsptlAsembySearchService/getHsptlBassInfoInqire', { HPID: h.id }, 12000).then(L => { o.b = L[0] || null; if (o.b && !hasW(h.W)) h.W = wk(o.b); drawD(); }).catch(() => { o.b = null; drawD(); });
    // 카카오맵 장소 → [카카오맵] · [상세보기] (못 찾으면 o.kid = '' → 단추가 '카카오맵에 없음')
    o.kp = kkFind(h).then(x => { o.kid = x ? x.id : ''; if (x && !h.a) h.a = x.road_address_name || x.address_name || ''; drawD(); }).catch(() => { o.kid = ''; drawD(); });
    // 심평원 파일 줄이 아직 없으면 (응급실 목록 · 즐겨찾기 등) 그 지역 파일에서 찾음
    const fP = h.hf || h.k === 'aed' ? Promise.resolve() : hfOf([areaKey((h.a || '').split(/\s+/)[0]), ...(hp.ak || [])]).then(Fs => { for (const F of Fs) { const r = hfMatch(F, h); if (r) { hfPut(h, r); break; } } });
    fP.then(() => { drawD(); hira(h, o); });
  }
  // 심평원 API (느림 · 한 번에 하나씩): 병원평가 · 의원이면 많이 본 질환 5개 · 파일에 없는 곳만 기본 · 상세 · 과목
  //   못 받으면 o.yk = null → 다시 열 때 다시 물음 · 심평원에 없는 곳 = ''
  function hira(h, o) {
    if (h.k === 'aed') return; o.yk = undefined; o.H = {};
    (async () => {
      let yk = h.yk;
      if (!yk) { const L = await xget2('B551182/hospInfoServicev2/getHospBasisList', { xPos: h.ln.toFixed(6), yPos: h.la.toFixed(6), radius: 150, numOfRows: 60 }, 25000); const n = nz(h.n); const x = L.find(y => nz(y.yadmNm) === n) || L.find(y => nz(y.yadmNm).includes(n) || n.includes(nz(y.yadmNm))); if (!x) { o.yk = ''; drawD(); return; } o.y = x; yk = x.ykiho; h.dr = h.dr || +x.drTotCnt || 0; h.sd = h.sd || sdr(x); }
      o.yk = yk; drawD(); const M = 'B551182/MadmDtlInfoService2.8/', q = { ykiho: yk }, f = h.hf;
      const job = (k, p, x) => xget2(p, { ...q, ...(x || {}) }).then(L => { o.H[k] = L; }).catch(() => { o.H[k] = null; }).finally(() => { if (hp.sel === h) drawD(); });
      const J = [job('asm', 'B551182/hospAsmInfoService1/getHospAsmInfo1', { numOfRows: 5 })];
      if (f ? f.cl === '31' : /^의원$/.test(h.dv || '')) J.push(job('top', 'B551182/hospDiagInfoService1/getClinicTop5List1', { numOfRows: 1 }));
      if (!f) J.push(job('dtl', M + 'getDtlInfo2.8'), job('sbj', M + 'getDgsbjtInfo2.8', { numOfRows: 60 }), job('exl', 'B551182/exclInstHospAsmInfoService1/getExclInstHospAsmInfo1', { numOfRows: 30 }));
      await Promise.all(J);
    })().catch(() => { o.yk = null; if (hp.sel === h) drawD(); });
  }
  function closeD() { kkEnd(); hp.sel = null; const e = $('#hpDt'); e.hidden = true; e.innerHTML = ''; pins(); }
  const kmLink = (h, kid) => /Android/i.test(navigator.userAgent) ? A.appUrl('kakaomap', 'net.daum.android.map', kid ? `place?id=${kid}` : `search?q=${encodeURIComponent(h.n)}&p=${h.la.toFixed(6)},${h.ln.toFixed(6)}`, kid ? `https://place.map.kakao.com/${kid}` : '') : kid ? `https://place.map.kakao.com/${kid}` : `https://map.kakao.com/link/search/${encodeURIComponent(h.n)}`;
  // 파일 줄 → API 상세와 같은 이름 (점심 · 접수 · 주차 · 휴진 · 응급)
  const hfD = r => { const x = (r && r.x) || []; return { parkQty: x[0], parkXpnsYn: x[1], parkEtc: x[2], noTrmtSun: x[3], noTrmtHoli: x[4], emyDayYn: x[5], emyNgtYn: x[6], lunchWeek: x[7], lunchSat: x[8], rcvWeek: x[9], rcvSat: x[10] }; };
  const hfSJ = r => r && r.sj ? r.sj.split('.').map(v => { const [c, n] = v.split(':'); return { dgsbjtCdNm: (r.S && r.S[c]) || c, dgsbjtPrSdrCnt: n }; }) : [];
  // (1210-567) 상세 = 파스텔 머리(이름 · 지금 상태 · 남은 시간 고리) + 큰 단추 넷(전화 · 길안내 · 카카오맵 · 상세보기) + 색 칸 묶음(진료 시간 주간표 · 병원 정보 · 평가)
  const sec = (i, t, body, sm) => `<div class="hp-sec"><h4>${ic(i, 18)}${t}${sm ? `<small>${sm}</small>` : ''}</h4>${body}</div>`;
  function drawD() {
    const h = hp.sel, e = $('#hpDt'); if (!h || e.hidden) return; const o = dtl.get(h.id) || { H: {} }, b = o.b, H = o.H, f = h.hf, D = f ? hfD(f) : (H.dtl || [])[0] || {}, sc = $('.hp-ds', e), y = sc ? sc.scrollTop : 0, np = e.querySelector('details.np[open]');
    let W = h.W; if (!hasW(W) && D.trmtMonStart) { W = []; ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d, i) => { const a = num(D[`trmt${d}Start`]), c = num(D[`trmt${d}End`]); if (a && c) W[i + 1] = [a, c <= a ? c + 2400 : c]; }); }
    const s = stat(W), td = today(), fv = isFav(h.id), wait = h.k !== 'aed' && (o.yk === undefined || (o.yk && !('asm' in H))) ? '<div class="hp-wait">병원평가 받는 중… 심평원 서버가 느려서 시간이 걸릴 수 있어요</div>' : o.yk === null ? '<div class="hp-wait">심평원 서버가 바빠서 병원평가를 못 받았어요. 나중에 다시 열어 보세요</div>' : '';
    const tw = W[td], lu = td === 6 ? D.lunchSat || D.lunchWeek : td <= 5 ? D.lunchWeek : '', and = Android();
    // 머리: 뒤로 · 별은 위에 붙어 있음 (내려도 보임)
    let x = `<div class="hp-ds"><div class="hp-dbar"><div><button type="button" class="hp-ib" data-hp="dx" aria-label="뒤로">${ic('back')}</button><button type="button" class="hp-ib st${fv ? ' on' : ''}" data-hp="star" aria-pressed="${fv}" aria-label="즐겨찾기">${ic('star', 24)}</button></div></div>`;
    const ring = s.k !== 'ok' ? `<div class="hp-ico">${ic('clock', 26)}</div>` : s.all ? `<div class="hp-ring"><svg viewBox="0 0 58 58" aria-hidden="true"><circle class="fg" cx="29" cy="29" r="24" fill="none" stroke-width="6"/></svg><b>24시간</b></div>`
      : `<div class="hp-ring${s.soon ? ' soon' : ''}"><svg viewBox="0 0 58 58" aria-hidden="true"><circle class="tr" cx="29" cy="29" r="24" fill="none" stroke-width="6"/><circle class="fg" cx="29" cy="29" r="24" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="150.8" stroke-dashoffset="${(150.8 * (1 - Math.min(1, s.r / s.tot))).toFixed(1)}" transform="rotate(-90 29 29)"/></svg><b>${Math.floor(s.r / 60)}:${String(s.r % 60).padStart(2, '0')}</b></div>`;
    const l1 = [tw ? `오늘 ${tw[1] - tw[0] >= 2359 ? '24시간' : `${hm(tw[0])} ~ ${hm(tw[1])}`}` : '', s.k === 'ok' && !s.all ? `${leftTxt(s.r)} 남음` : ''].filter(Boolean).join(' · '), l2 = [lu ? `점심 ${esc(lu)}` : '', tags(W).length ? `${tags(W).join(' · ')} 진료` : ''].filter(Boolean).join(' · ');
    x += `<div class="hp-dh"><h2>${esc(h.n)}</h2><p>${[esc(h.dv), h.d != null ? kmTxt(h.d) : ''].filter(Boolean).join(' · ')}</p><div class="hp-big">${ring}<div><b class="${stCls(s)}">${s.t}</b>${l1 || l2 ? `<small>${[l1, l2].filter(Boolean).join('<br>')}</small>` : ''}</div></div></div>`;
    // 큰 단추: 있는 기능만 (전화는 번호가 있을 때)
    const Q = [h.tel ? `<a class="hp-q" href="tel:${esc(h.tel.replace(/[^\d]/g, ''))}" style="--q:var(--blues);--qc:var(--blue)"><i>${ic('tel', 20)}</i>전화</a>` : '', `<button type="button" class="hp-q go" data-hp="go" data-id="${esc(h.id)}"><i>${ic('nav', 20)}</i>길안내</button>`,
      `<button type="button" class="hp-q wide" data-hp="kk" style="--q:var(--lavs);--qc:var(--lav)"><i>${ic('photo', 28)}</i>상세보기</button>`].filter(Boolean); /* (1210-559) 상세보기 = 카카오맵 장소 화면을 앱 안 팝업으로 · (1210-611) 카카오맵 단추는 뺌(상세보기가 같은 곳) · 상세보기는 두 칸 */
    x += `<div class="hp-qa" style="grid-template-columns:${Q.map(q => q.includes(' wide') ? '2fr' : '1fr').join(' ')}">${Q.join('')}</div>` + (o.kid === '' ? '<div class="hp-kkn">상세보기: 카카오맵 검색에서 병원을 눌러 보세요</div>' /* (1210-560) */ : '');
    if (h.k === 'er' && h.bed != null) x += sec('erb', '응급실 빈 병상', `<b class="hp-bed ${h.bed > 0 ? 'ok' : 'bad'}">${h.bed > 0 ? `빈 병상 ${h.bed}` : '빈 병상 없음'}</b><small>${h.upd ? h.upd + ' 기준 · ' : ''}병원이 올린 값이에요</small>${h.etel ? `<div class="hp-ac">${telA(h.etel, '응급실 전화')}</div>` : ''}`);
    // 진료 시간: 주간표(오늘 강조 · 휴진 붉은 칸) + 오늘 막대(지금 = 보라 눈금) + 점심 · 접수
    if (hasW(W)) {
      const t5 = v => hm(v > 2400 ? v - 2400 : v), cell = d => { const w = W[d]; return `<div class="${d === td ? 'td' : w ? '' : 'x'}"><b>${d === 8 ? '휴일' : DAYS[d]}</b>${w ? (w[1] - w[0] >= 2359 ? '<span>24시간</span>' : `<span>${t5(w[0])}</span><span>${t5(w[1])}</span>`) : '<span>휴진</span>'}</div>`; };
      let bar = '';
      if (tw && tw[1] - tw[0] < 2359) { const lo = Math.min(6, Math.floor(tw[0] / 100)), hi = Math.max(22, Math.ceil(mi(tw[1]) / 60)), P = v => Math.max(0, Math.min(100, (v / 60 - lo) / (hi - lo) * 100)), nw = new Date(), nm = nw.getHours() * 60 + nw.getMinutes(); bar = `<div class="hp-bar"><i style="left:${P(mi(tw[0])).toFixed(1)}%;width:${(P(mi(tw[1])) - P(mi(tw[0]))).toFixed(1)}%"></i>${nm >= lo * 60 && nm <= hi * 60 ? `<u style="left:${P(nm).toFixed(1)}%"></u>` : ''}</div><div class="hp-bt"><span>${lo}시</span><span>오늘</span><span>${hi > 24 ? `다음날 ${hi - 24}` : hi}시</span></div>`; }
      const RW = (D.lunchWeek ? `<div><span>점심</span><b>${esc(D.lunchWeek)}${D.lunchSat && D.lunchSat !== D.lunchWeek ? ` <i>토 ${esc(D.lunchSat)}</i>` : ''}</b></div>` : '') + (D.rcvWeek ? `<div><span>접수</span><b>${esc(D.rcvWeek)}${D.rcvSat && D.rcvSat !== D.rcvWeek ? ` <i>토 ${esc(D.rcvSat)}</i>` : ''}</b></div>` : '');
      x += sec('clock', '진료 시간', `<div class="hp-wk">${[1, 2, 3, 4, 5, 6, 7, 8].map(cell).join('')}</div>${bar}${RW ? `<div class="hp-tb">${RW}</div>` : ''}`
        + (D.noTrmtSun || D.noTrmtHoli ? `<div class="hp-nt">${esc([D.noTrmtSun && '일요일 ' + D.noTrmtSun, D.noTrmtHoli && '공휴일 ' + D.noTrmtHoli].filter(Boolean).join(' · '))}</div>` : ''));
    }
    else x += sec('clock', '진료 시간', `<div class="hp-msg">${b === undefined && !f ? '받는 중…' : '올라온 진료시간이 없어요. 전화로 물어보세요'}</div>`);
    // (1210-561) 건강검진 (국민건강보험공단 검진기관별 정보)
    if (/^hc\d+$/.test(h.id)) {
      const c = o.hc, tt = (a, z) => num(a) && num(z) ? `${hm(num(a))} ~ ${hm(num(z))}` : '', R = [], r = (k, v) => { if (v) R.push(`<div><span>${k}</span><b>${v}</b></div>`); };
      if (c) { r('평일', tt(c.wkdayMcareFrTm, c.wkdayMcareToTm)); r('토요일', hcOff(c.satAllSusmdtYn) ? '<i>휴진</i>' : tt(c.satMcareFrTm, c.satMcareToTm)); r('평일 접수', tt(c.wkdayRecvFrTm, c.wkdayRecvToTm)); r('토요일 접수', hcOff(c.satAllSusmdtYn) ? '' : tt(c.satRecvFrTm, c.satRecvToTm)); r('점심', tt(c.wkdayLunchFrTm, c.wkdayLunchToTm)); r('일요일', hcOff(c.dumAllSusmdtYn) ? '<i>휴진</i>' : ''); r('공휴일', hcOff(c.hldAllSusmdtYn) ? '<i>휴진</i>' : ''); }
      const tl = [h.etel && telA(h.etel, '검진실 전화'), c && c.mcareRsvtTelNo1 && c.mcareRsvtTelNo1 !== String(h.tel || '').replace(/\D/g, '') && telA(c.mcareRsvtTelNo1, '예약 전화')].filter(Boolean);
      x += sec('s-check', '건강검진', (R.length ? `<div class="hp-tb">${R.join('')}</div>` : `<div class="hp-msg">${c === undefined ? '받는 중…' : '올라온 검진 시간이 없어요. 전화로 물어보세요'}</div>`) + (tl.length ? `<div class="hp-ac">${tl.join('')}</div>` : '') + `<div class="hp-nt">검진 종류(일반 · 암 · 구강)와 예약은 전화로 확인해 보세요.</div>`, '국민건강보험공단 지정 검진기관');
    }
    // 우수기관 (심평원 우수기관 평가)
    const EX = f ? exOf(f) : (H.exl || []).filter(v => v.asmNm).map(v => [v.asmNm, v.asmGrd === '3' ? '3회 연속 우수' : v.asmGrd === '2' ? '2회 연속 우수' : '최근 우수']);
    if (EX.length) x += sec('award', '우수기관', `<div class="hp-cps" style="--cp:var(--lavs);--cc:var(--lav)">${EX.map(([a, g]) => `<span>${esc(a)}<i>${g}</i></span>`).join('')}</div>`, '건강보험심사평가원 평가');
    // 진료과목 (과목별 전문의 수)
    const SJ = f ? hfSJ(f) : (H.sbj || []).filter(v => v.dgsbjtCdNm), bs = b && b.dgidIdName ? b.dgidIdName.split(',').map(v => v.trim()).filter(Boolean) : [];
    const SJn = new Set(SJ.map(v => v.dgsbjtCdNm)), SJall = SJ.concat(bs.filter(v => !SJn.has(v)).map(v => ({ dgsbjtCdNm: v })));
    if (SJall.length) x += sec('cross', '진료과목', `<div class="hp-cps">${SJall.map(v => `<span>${esc(v.dgsbjtCdNm)}${+v.dgsbjtPrSdrCnt ? `<i>${+v.dgsbjtPrSdrCnt}</i>` : ''}</span>`).join('')}</div>`, SJ.length ? '숫자 = 전문의 수' : '');
    // 의원에서 많이 본 질환 (최근 1년, 가나다순)
    const TP = (H.top || [])[0]; if (TP) { const T = [1, 2, 3, 4, 5].map(i => TP['mfrnIntrsIlnsCdNm' + i] || TP['mfrnIntrsIlnsNm' + i]).filter(Boolean).map(v => v.trim()); if (T.length) x += sec('s-in', '많이 보는 질환', `<div class="hp-cps" style="--cp:var(--blues)">${T.map(v => `<span>${esc(v)}</span>`).join('')}</div>`, '최근 1년 · 가나다순'); }
    // 병원 정보: 짧은 칸은 색 칸 둘씩(하늘 · 보라 · 민트 · 살구), 긴 칸은 한 줄
    const I = [], add = (a, v, w) => { if (v) I.push({ a, v, w: !!w }); }, Y = o.y || {};
    add('의사', h.dr ? `${h.dr}명${h.sd ? ` <i>전문의 ${h.sd}명</i>` : ''}` : ''); add('주차', +D.parkQty ? `${(+D.parkQty).toLocaleString()}대` + (D.parkXpnsYn === 'Y' ? ' <i>유료</i>' : D.parkXpnsYn === 'N' ? ' <i>무료</i>' : '') : D.parkXpnsYn === 'Y' ? '있음 <i>유료</i>' : '');
    const emy = [D.emyDayYn === 'Y' && '주간', D.emyNgtYn === 'Y' && '야간'].filter(Boolean); add('응급실', emy.length ? `${emy.join(' · ')} 운영` : h.er || (b && b.dutyEryn === '1') ? '운영' : '');
    add('개설', Y.estbDd && Y.estbDd.length === 8 ? `${Y.estbDd.slice(0, 4)}년` : ''); if (I.length % 2) I[I.length - 1].w = true;
    const SP = f ? (f.sp ? f.sp.split('.') : []) : []; if (SP.length) add('전문병원', esc(SP.join(' · ')), 1);
    add('주차 안내', esc(D.parkEtc || ''), 1); add('찾아가는 길', esc((b && b.dutyMapimg) || ''), 1); add('주소', esc(h.a || (b && b.dutyAddr) || ''), 1); if (h.tel) add('전화', `<a href="tel:${esc(h.tel.replace(/[^\d]/g, ''))}">${esc(h.tel)}</a>`, 1);
    if (Y.hospUrl) add('누리집', `<a href="${esc(/^https?:/i.test(Y.hospUrl) ? Y.hospUrl : 'http://' + Y.hospUrl)}" target="_blank" rel="noopener">${esc(Y.hospUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>`, 1);
    const TN = ['var(--blues)', 'var(--lavs)', 'var(--hps)', 'var(--warns)']; let ti = 0;
    if (I.length) x += sec('doc', '병원 정보', `<div class="hp-in">${I.map(v => `<div${v.w ? ' class="w"' : ` style="--k:${TN[ti++ % 4]}"`}><small>${v.a}</small><b>${v.v}</b></div>`).join('')}</div>`);
    x += wait;
    // 병원평가 (1등급이 가장 좋음: 1 · 2 민트, 3 살구, 4 · 5 붉은색)
    const AS = (H.asm || [])[0]; if (AS) { const G = Object.keys(AS).filter(k => /^asmGrd\d+$/.test(k) && AS[k]).map(k => [k.slice(6), AS[k]]); if (G.length) x += sec('starf', '병원평가', `<div class="hp-gd">${G.map(([c, g]) => `<span>${esc(ASM[c] || '평가 ' + c)}<b class="${/^[1-5]$/.test(g) ? 'g' + g : 'gx'}">${/^[1-5]$/.test(g) ? g + '등급' : esc(g)}</b></span>`).join('')}</div>`, '건강보험심사평가원 · 1등급이 가장 좋음'); }
    if (o.yk) x += `<details class="np"${np ? ' open' : ''}><summary>비급여 진료비</summary><div class="hp-np" id="hpNp">${npHtml(o)}</div></details>`;
    x += `<div class="hp-nt">출처: 국립중앙의료원 병·의원 정보, 건강보험심사평가원 전국 병의원 현황(${HF_VER}) · 병원평가 · 우수기관 · 비급여 진료비 · 병원진료정보. 병원이 올린 값이라 지금과 다를 수 있어요.</div></div>`;
    e.innerHTML = x; const s2 = $('.hp-ds', e); if (s2) s2.scrollTop = y;
    const d2 = e.querySelector('details.np'); if (d2) d2.addEventListener('toggle', () => { if (d2.open) npLoad(h, o); });
  }
  const Android = () => /Android/i.test(navigator.userAgent);
  // (1210-559) 카카오맵 상세보기 팝업: 틀(iframe) 안에 place.map.kakao.com · 뒤로/닫기 = 팝업만 닫힘 (부동산 KB 팝업과 같은 방식)
  async function kkOpen(h) {
    if (!h) return; const o = dtl.get(h.id) || {}; hp.kk = true; const e = $('#hpKk'); e.hidden = false; hp.kkH = history.length;
    const head = `<div class="hp-hd"><button type="button" class="hp-ib" data-hp="kkx" aria-label="닫기">${ic('back')}</button><h3>${esc(h.n)}</h3></div>`;
    e.innerHTML = head + `<div class="hp-kkf"><p>카카오맵에서 찾는 중이에요…</p></div>`;
    if (o.kid === undefined && o.kp) await o.kp; if (!hp.kk) return;
    if (!o.kid) { e.innerHTML = head + `<div class="hp-kkf"><p>카카오맵 검색을 여는 중이에요…</p><iframe src="https://m.map.kakao.com/actions/searchView?q=${encodeURIComponent(kkQ(h))}" title="카카오맵 검색" referrerpolicy="no-referrer"></iframe></div>`; hp.kkH = history.length; return; }
    e.innerHTML = head + `<div class="hp-kkf"><p>카카오맵을 여는 중이에요…</p><iframe src="https://place.map.kakao.com/${esc(o.kid)}" title="카카오맵 상세보기" referrerpolicy="no-referrer"></iframe></div>`; hp.kkH = history.length;
  }
  function kkEnd() { if (!hp.kk) return; hp.kk = false; const e = $('#hpKk'), n = history.length - (hp.kkH || history.length), fin = () => { if (!hp.kk) e.innerHTML = ''; }; e.hidden = true; if (n > 0 && n < 20 && window.__hjApp && window.__hjApp.v >= 33) { history.go(-n); setTimeout(fin, 600); } else fin(); }
  { const prev = window.hjBack; window.hjBack = () => hp.kk ? (kkEnd(), true) : !!(prev && prev()); }
  function npHtml(o) {
    if (o.np === undefined) return '<div>여는 중…</div>'; if (!o.np) return '<div>비급여 진료비를 받지 못했어요</div>'; if (!o.np.length) return '<div>올라온 비급여 진료비가 없어요</div>';
    return o.np.slice(0, 80).map(v => `<div><span>${esc(v.npayKorNm || v.yadmNpayCdNm || '')}${v.yadmNpayCdNm && v.yadmNpayCdNm !== v.npayKorNm ? `<br><small>${esc(v.yadmNpayCdNm)}</small>` : ''}</span><b>${(+v.curAmt || 0).toLocaleString()}원</b></div>`).join('') + (o.np.length > 80 ? `<div><span>외 ${o.np.length - 80}가지</span></div>` : '');
  }
  function npLoad(h, o) { if (o.npRun || o.np !== undefined) return; o.npRun = 1; xget2('B551182/nonPaymentDamtInfoService/getNonPaymentItemHospDtlList', { ykiho: o.yk, numOfRows: 300 }, 40000).then(L => { o.np = L; }).catch(() => { o.np = null; }).finally(() => { o.npRun = 0; const n = $('#hpNp'); if (n && hp.sel === h) n.innerHTML = npHtml(o); }); }
  // (1210-559) 이름 칠 때 아래에 병원 후보 (지도 찾기처럼): 그 지역 심평원 파일 이름에서 바로 · 앞이 같은 것 먼저, 그다음 가까운 순 · 8개
  const sgHide = () => { hp.sgRun = (hp.sgRun || 0) + 1; const e = $('#hpSg'); if (e) { e.hidden = true; e.innerHTML = ''; } };
  const mark = (n, v) => { const i = n.indexOf(v); return i < 0 ? esc(n) : esc(n.slice(0, i)) + '<mark>' + esc(v) + '</mark>' + esc(n.slice(i + v.length)); };
  async function sgShow(v) {
    const e = $('#hpSg'); if (!e) return; if (!v) { sgHide(); return; } const my = hp.sgRun = (hp.sgRun || 0) + 1;
    let keys = hp.ak;
    if (!keys || !keys.length) { if (!hp.p) return; try { keys = hp.ak = [...new Set((await areas(hp.p)).map(a => areaKey(a.q0)).filter(Boolean))]; } catch { return; } }
    if (!keys.every(k => hfFiles.has(k))) { e.hidden = false; e.innerHTML = '<p>병원 목록 받는 중…</p>'; }
    const Fs = await hfOf(keys); if (my !== hp.sgRun || $('#hpIn').value.trim() !== v) return;
    const q = nz(v), p = hp.p, out = [];
    if (q) for (const F of Fs) for (const r of F.R) { const i = nz(r.n).indexOf(q); if (i >= 0) out.push([r, i === 0 ? 0 : 1, p ? km(p.lat, p.lng, r.la, r.ln) : 0]); }
    out.sort((a, b) => a[1] - b[1] || a[2] - b[2]); hp.sg = out.slice(0, 8).map(x => x[0]);
    e.hidden = false;
    e.innerHTML = hp.sg.length ? out.slice(0, 8).map((x, i) => `<button type="button" data-hp="sg" data-i="${i}"><b>${mark(x[0].n, v)}</b><small>${esc(x[0].dv)}${p ? ' · ' + kmTxt(x[2]) : ''}</small></button>`).join('') : Fs.length ? `<p>'${esc(v)}' 이름의 병원이 없어요</p>` : '<p>병원 목록을 받지 못했어요 · [찾기]를 누르면 국립중앙의료원에서 찾아요</p>';
  }
  // 파일 한 줄 → 화면에서 쓰는 병원 (목록에 같은 병원이 있으면 그것)
  function recH(r) {
    const L = hp.L.find(h => h.hf === r) || hp.L.find(h => nz(h.n) === nz(r.n) && km(h.la, h.ln, r.la, r.ln) < .5); if (L) return L;
    const h = { id: 'y' + r.y, n: r.n, dv: r.dv, la: r.la, ln: r.ln, tel: '', a: '', W: [], d: hp.p ? km(hp.p.lat, hp.p.lng, r.la, r.ln) : null }; hfPut(h, r); return h;
  }
  const findH = id =>hp.L.find(h => h.id === id) || (hp.sel && hp.sel.id === id ? hp.sel : null) || (() => { const f = favs().find(x => x.id === id); return f ? { id: f.id, n: f.n, la: f.la, ln: f.ln, dv: f.dv || '', a: f.a || '', tel: f.tel || '', W: [], d: hp.p ? km(hp.p.lat, hp.p.lng, f.la, f.ln) : null } : null; })();
  const goTo = h => { if (h) A.go({ q: h.n, lat: h.la, lng: h.ln }); };

  box.addEventListener('click', e => {
    const b = e.target.closest('[data-hp]'); if (!b) return; const d = b.dataset;
    if (d.hp === 'go') { e.preventDefault(); e.stopPropagation(); goTo(findH(d.id)); return; }
    if (e.target.closest('a[href]')) return;
    if (d.hp === 'back') A.back(); else if (d.hp === 'me') { $('#hpHere').hidden = true; me(true); }
    else if (d.hp === 'here') { if (hp.m) { const c = hp.m.getCenter(); hp.p = { lat: c.getLat(), lng: c.getLng() }; load(); } }
    else if (d.hp === 'mode') { hp.mode = d.k; hp.sel = null; load(); }
    else if (d.hp === 'sb') { if (d.c === 'etc') { hp.etc = true; paint(); return; } if (d.c === 'etcx') { hp.etc = false; paint(); return; } hp.sb = hp.sb === d.c ? '' : d.c; hp.etc = false; hp.open = false; hp.find = ''; $('#hpIn').value = ''; load(); }
    else if (d.hp === 'pick') { hp.open = true; paint(); } else if (d.hp === 'all') { hp.sb = ''; hp.open = false; hp.etc = false; load(); }
    else if (d.hp === 'fl') { if (hp.f.has(d.k)) hp.f.delete(d.k); else hp.f.add(d.k); hp.n = 40; paint(); pins(); }
    else if (d.hp === 'more') { hp.n += 40; paint(); pins(); }
    else if (d.hp === 'oth') { hp.oth = !hp.oth; hp.on = 40; paint(); } else if (d.hp === 'omore') { hp.on += 40; paint(); } /* (1210-569) 다른 의원 펼치기 · 접기 */
    else if (d.hp === 'sv') { const h = findH(d.id); if (!h) return; const sc = $('#hpSc'), y0 = b.getBoundingClientRect().top; favTog(h); paint(); const nb = sc.querySelector(`[data-hp="sv"][data-id="${CSS.escape(d.id)}"]`); if (nb) sc.scrollTop += nb.getBoundingClientRect().top - y0; } /* (1210-567) 목록 [저장]: 위 즐겨찾기 줄이 늘어도 누른 카드가 제자리에 */
    else if (d.hp === 'open') openD(findH(d.id)); else if (d.hp === 'fav') openD(findH(d.id));
    else if (d.hp === 'dx') closeD(); else if (d.hp === 'kk') kkOpen(hp.sel); else if (d.hp === 'kkx') kkEnd();
    else if (d.hp === 'sg') { const r = hp.sg && hp.sg[+d.i]; sgHide(); $('#hpIn').blur(); if (r) openD(recH(r)); } else if (d.hp === 'star' && hp.sel) { favTog(hp.sel); drawD(); paint(); }
  });
  window.addEventListener('resize', () => { if (on()) setTimeout(() => { if (on()) { fit(); if (hp.m) hp.m.relayout(); } }, 150); });

  window.hpUI = { show, back: () => { if (hp.kk) { kkEnd(); return true; } if (hp.sel) { closeD(); return true; } if (hp.etc) { hp.etc = false; paint(); return true; } if (hp.open && hp.sb) { hp.open = false; paint(); return true; } return false; }, hp };
})();
