// 편의 › 병원 (웹 1210-558): 진료과목으로 가까운 병원 찾기 · 지금 진료 중 · 야간 · 토 · 일 · 공휴일 · 상세 · 응급실 빈 병상 · 심장충격기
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
    ['재활의학과', 'D016', '21'], ['가정의학과', 'D022', '23'], ['신경과', 'D003', '02'], ['정신건강의학과', 'D004', '03'], ['마취통증의학과', 'D017', '09'], ['기타 진료과목', 'etc', '']];
  const SBX = [['성형외과', 'D010', '08'], ['흉부외과', 'D007', '07'], ['영상의학과', 'D018', '16'], ['응급의학과', 'D024', '24'], ['결핵과', 'D015', '20'], ['핵의학과', 'D023', '22'], ['종합병원', 'Z:A', 'c11'], ['병원', 'Z:B', 'c21'], ['의원', 'Z:C', 'c31']];
  const FL = [['now', '현재 진료 중'], ['night', '야간 진료'], ['sat', '토요일 진료'], ['sun', '일요일 진료'], ['hol', '공휴일 진료']];
  const DAYS = ['', '월', '화', '수', '목', '금', '토', '일', '공휴일'];
  const IC = {
    back: '<path d="M15 5l-7 7 7 7"/>', find: '<circle cx="10.800" cy="10.800" r="6.300"/><path d="M15.500 15.500L20.500 20.500"/>', me: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="1.800" fill="currentColor" stroke="none"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', star: '<path d="M12 3.600l2.600 5.300 5.800.800-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.800z"/>', nav: '<path d="M12 3l7.500 17.500L12 16.500 4.500 20.500z"/>',
    tel: '<path d="M6.500 3.500h3l1.500 4-2 1.300a11 11 0 0 0 6.200 6.200l1.300-2 4 1.500v3a2 2 0 0 1-2.200 2A17 17 0 0 1 4.500 5.700a2 2 0 0 1 2-2.200z"/>', map: '<path d="M12 21s-6.500-6.200-6.500-11a6.500 6.500 0 0 1 13 0c0 4.800-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
    er: '<path d="M9 3.500h6v5.500h5.500v6H15v5.500H9V15H3.500V9H9z"/>', aed: '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.500 2.500C19.500 15.400 12 20 12 20z"/><path d="M12.800 8.800l-2.300 3.700h3l-2.300 3.700"/>', re: '<path d="M19.500 12a7.500 7.500 0 1 1-2.200-5.300"/><path d="M19.500 4.500v4.500H15"/>'
  };
  const ic = (k, w) => `<svg viewBox="0 0 24 24" width="${w || 22}" height="${w || 22}" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

  // ---------- 모양 ----------
  const css = document.createElement('style'); css.textContent = `
  .hp { --hp: #12896b; --hps: #e3f5ef; --ok: #13915f; --no: #8a929c; --bad: #d6342c; --sh: 0 1px 3px rgba(20,30,50,.12), 0 5px 16px rgba(20,30,50,.10); position: relative; margin: -12px -12px -24px; overflow: hidden; word-break: keep-all; }
  :root[data-theme="dark"] .hp { --hp: #3fcf9f; --hps: #17352c; --ok: #4fd69a; --no: #9aa3ad; --bad: #ff7a70; }
  @media (prefers-color-scheme: dark) { :root[data-theme="auto"] .hp { --hp: #3fcf9f; --hps: #17352c; --ok: #4fd69a; --no: #9aa3ad; --bad: #ff7a70; } }
  .hp [hidden] { display: none !important; } .hp button { border: 0; background: none; padding: 0; margin: 0; color: inherit; font: inherit; cursor: pointer; } .hp svg { display: block; flex: none; } .hp a { color: inherit; text-decoration: none; }
  .hp-sc { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; padding: 10px 12px calc(28px + env(safe-area-inset-bottom)); }
  .hp-hd { display: flex; gap: 7px; align-items: center; } .hp .hp-ib { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); }
  .hp-hd input { flex: 1; min-width: 0; height: 44px; padding: 0 14px; border: 0; border-radius: 14px; background: var(--panel); color: var(--text); box-shadow: var(--sh); font: inherit; font-size: 15.5px; font-weight: 700; outline: none; } .hp-hd input:focus { box-shadow: 0 0 0 2px var(--hp); }
  .hp-fv { display: flex; gap: 7px; margin: 9px -12px 0; padding: 0 12px 2px; overflow-x: auto; scrollbar-width: none; } .hp-fv::-webkit-scrollbar, .hp-fl::-webkit-scrollbar, .hp-md::-webkit-scrollbar { display: none; }
  .hp .hp-fv button { flex: none; display: flex; align-items: center; gap: 5px; max-width: 200px; height: 36px; padding: 0 12px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); font-size: 14px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .hp-fv svg { color: #f2a600; } .hp-fv svg path { fill: currentColor; }
  .hp-md { display: flex; gap: 7px; margin: 9px -12px 0; padding: 0 12px 2px; overflow-x: auto; scrollbar-width: none; } .hp .hp-md button { flex: none; display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px 0 11px; border-radius: 19px; background: var(--panel); box-shadow: var(--sh); font-size: 14.5px; font-weight: 800; } .hp .hp-md button.on { background: var(--hp); color: #fff; } :root[data-theme="dark"] .hp .hp-md button.on { color: #06231a; }
  .hp-card { margin-top: 10px; padding: 14px 12px 12px; border-radius: 20px; background: var(--panel); box-shadow: var(--sh); } .hp-card h3 { display: flex; align-items: center; justify-content: space-between; margin: 0 2px 11px; font-size: 17px; font-weight: 900; } .hp .hp-card h3 button { font-size: 13.5px; font-weight: 800; color: var(--hp); }
  .hp-gr { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .hp .hp-gr button { min-height: 44px; padding: 6px 4px; border-radius: 12px; border: 1.5px solid var(--line); background: var(--bg); font-size: 15px; font-weight: 800; line-height: 1.2; } .hp .hp-gr button.on { border-color: var(--hp); background: var(--hps); color: var(--hp); }
  .hp-fl { display: flex; gap: 6px; margin: 12px -12px 0; padding: 12px 12px 0; border-top: 1px solid var(--line); overflow-x: auto; scrollbar-width: none; } .hp .hp-fl button { flex: none; height: 32px; padding: 0 11px; border-radius: 16px; background: var(--panel2); color: var(--muted); font-size: 13.5px; font-weight: 800; } .hp .hp-fl button.on { background: var(--hps); color: var(--ok); box-shadow: inset 0 0 0 1.5px var(--ok); }
  .hp-sel { display: flex; align-items: center; gap: 8px; } .hp .hp-sel > button:first-child { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; height: 44px; padding: 0 14px; border-radius: 13px; background: var(--hps); color: var(--hp); font-size: 16px; font-weight: 900; } .hp-sel small { font-size: 13px; font-weight: 800; }
  .hp-mapw { position: relative; height: 230px; margin-top: 10px; border-radius: 20px; overflow: hidden; background: var(--panel2); box-shadow: var(--sh); } #hpMap { position: absolute; inset: 0; } .hp .hp-here { position: absolute; z-index: 3; left: 50%; top: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 5px; height: 34px; padding: 0 13px; border-radius: 17px; background: var(--panel); color: var(--hp); box-shadow: var(--sh); font-size: 13.5px; font-weight: 900; white-space: nowrap; }
  .hp .hp-pin { display: grid; place-items: center; width: 26px; height: 26px; } .hp .hp-pin i { width: 13px; height: 13px; border-radius: 50%; background: #8a929c; border: 2px solid #fff; box-shadow: 0 1px 4px rgba(0,0,0,.35); } .hp .hp-pin.ok i { background: #13915f; } .hp .hp-pin.on { width: auto; height: auto; padding: 4px 10px 5px; border-radius: 11px; background: #12896b; color: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.3); font-size: 13px; font-weight: 900; white-space: nowrap; } .hp .hp-pin.on i { display: none; }
  .hp-msg { margin: 12px 2px 0; font-size: 14px; font-weight: 700; color: var(--muted); } .hp-msg b { color: var(--text); }
  .hp-ls { margin-top: 10px; } .hp .hp-row { display: block; cursor: pointer; width: 100%; margin-bottom: 9px; padding: 12px 14px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); text-align: left; }
  .hp-r1 { display: flex; align-items: baseline; gap: 8px; } .hp-r1 b { flex: 1; min-width: 0; font-size: 17px; font-weight: 900; letter-spacing: -.3px; } .hp-r1 em { flex: none; font-style: normal; font-size: 14px; font-weight: 800; color: var(--muted); }
  .hp-r2 { margin-top: 2px; font-size: 13.5px; color: var(--muted); } .hp-st { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 8px; margin-top: 7px; font-size: 14px; font-weight: 800; } .hp-st .ok { color: var(--ok); } .hp-st .no { color: var(--no); } .hp-st .bad { color: var(--bad); }
  .hp-tg { padding: 2px 7px; border-radius: 7px; background: var(--panel2); color: var(--muted); font-size: 12px; font-weight: 800; } .hp-tg.g { background: var(--hps); color: var(--hp); }
  .hp-ac { display: flex; gap: 7px; margin-top: 10px; } .hp .hp-ac > * { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border-radius: 12px; background: var(--panel2); font-size: 14.5px; font-weight: 900; } .hp .hp-ac .go { background: var(--hp); color: #fff; } :root[data-theme="dark"] .hp .hp-ac .go { color: #06231a; }
  .hp .hp-mr { width: 100%; height: 46px; border-radius: 14px; background: var(--panel); box-shadow: var(--sh); font-size: 14.5px; font-weight: 800; color: var(--muted); } .hp-nt { margin: 14px 4px 0; font-size: 12.5px; line-height: 1.55; color: var(--muted); }
  .hp-dt { position: absolute; z-index: 8; inset: 0; display: flex; flex-direction: column; background: var(--bg); } .hp-dt .hp-hd { padding: 10px 12px 6px; } .hp-dt h2 { flex: 1; min-width: 0; margin: 0; font-size: 20px; font-weight: 900; line-height: 1.25; letter-spacing: -.5px; } .hp-dt h2 small { display: block; margin-top: 2px; font-size: 13.5px; font-weight: 700; color: var(--muted); letter-spacing: 0; }
  .hp .hp-dt .st.on { color: #f2a600; } .hp-dt .st.on path { fill: currentColor; } .hp-ds { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 14px calc(26px + env(safe-area-inset-bottom)); }
  .hp-big { margin-top: 6px; padding: 13px 15px; border-radius: 18px; background: var(--panel); box-shadow: var(--sh); } .hp-big > b { font-size: 19px; font-weight: 900; } .hp-big .ok { color: var(--ok); } .hp-big .no { color: var(--no); } .hp-big small { display: block; margin-top: 3px; font-size: 13.5px; color: var(--muted); }
  .hp-ct { margin: 20px 2px 8px; font-size: 16.5px; font-weight: 900; } .hp-ct small { margin-left: 6px; font-size: 12.5px; font-weight: 700; color: var(--muted); }
  .hp-tb { border-radius: 16px; background: var(--panel); box-shadow: var(--sh); overflow: hidden; } .hp-tb > div { display: flex; gap: 10px; padding: 10px 14px; font-size: 15px; } .hp-tb > div + div { border-top: 1px solid var(--line); } .hp-tb span { flex: none; width: 82px; white-space: nowrap; color: var(--muted); font-weight: 700; } .hp-tb b { flex: 1; font-weight: 800; font-variant-numeric: tabular-nums; } .hp-tb .td { background: var(--hps); } .hp-tb .td span, .hp-tb .td b { color: var(--hp); } .hp-tb i { font-style: normal; color: var(--muted); font-weight: 700; }
  .hp-cps { display: flex; flex-wrap: wrap; gap: 6px; } .hp-cps span { padding: 6px 10px; border-radius: 10px; background: var(--panel); box-shadow: var(--sh); font-size: 14px; font-weight: 800; } .hp-cps span i { font-style: normal; margin-left: 5px; color: var(--hp); font-size: 12.5px; }
  .hp-in { display: grid; grid-template-columns: 1fr 1fr; gap: 1px; border-radius: 16px; overflow: hidden; background: var(--line); box-shadow: var(--sh); } .hp-in > div { padding: 11px 14px; background: var(--panel); } .hp-in > .w { grid-column: 1 / -1; } .hp-in small { display: block; font-size: 13px; font-weight: 700; color: var(--muted); } .hp-in b { font-size: 15.5px; font-weight: 800; overflow-wrap: anywhere; } .hp-in a { text-decoration: underline; text-underline-offset: 3px; } .hp-in i { font-style: normal; font-size: 13px; color: var(--muted); font-weight: 700; }
  .hp-ev > div { display: flex; align-items: center; gap: 10px; } .hp-ev em { flex: none; min-width: 52px; padding: 3px 0; border-radius: 8px; text-align: center; font-style: normal; font-size: 13.5px; font-weight: 900; color: #fff; } .hp-ev .g1, .hp-ev .g2 { background: #13915f; } .hp-ev .g3 { background: #d99400; } .hp-ev .g4, .hp-ev .g5 { background: #d6342c; } .hp-ev .gx { background: #8a929c; }
  .hp details { margin-top: 10px; border-radius: 16px; background: var(--panel); box-shadow: var(--sh); } .hp summary { padding: 13px 15px; font-size: 15.5px; font-weight: 900; cursor: pointer; } .hp details > div { padding: 0 15px 13px; font-size: 14.5px; line-height: 1.6; } .hp-np > div { display: flex; gap: 10px; padding: 7px 0; border-top: 1px solid var(--line); } .hp-np span { flex: 1; } .hp-np b { flex: none; font-variant-numeric: tabular-nums; }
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
  function stat(W) {
    if (!hasW(W)) return { k: '?', t: '진료시간 모름' };
    const n = new Date(), t = n.getHours() * 100 + n.getMinutes(), d = today(), w = W[d], y = W[yday()];
    if (y && y[1] > 2400 && t < y[1] - 2400) return { k: 'ok', t: `진료 중 · ${hm(y[1] - 2400)}까지` };
    if (w && t >= w[0] && t < w[1]) return { k: 'ok', t: `진료 중 · ${w[1] - w[0] >= 2359 ? '24시간' : hm(w[1]) + '까지'}` };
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
  function areas(p) {
    return mget('ar' + rk(p), 6e5, async () => {
      const L = await xget('B552657/HsptlAsembySearchService/getHsptlMdcncLcinfoInqire', { WGS84_LON: p.lng.toFixed(6), WGS84_LAT: p.lat.toFixed(6), numOfRows: 80 });
      const M = new Map(); for (const it of L) { const w = (it.dutyAddr || '').split(/\s+/), d = +it.distance; if (!w[0] || (M.size && d > 3)) continue; const q1 = /[시군구]$/.test(w[1] || '') ? w[1] : ''; const k = w[0] + '|' + q1; if (!M.has(k)) M.set(k, { q0: w[0], q1 }); if (M.size >= 4) break; }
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
  // 심평원 의사 · 전문의 수 (목록에 붙임, 느리면 안 붙임)
  function hiraNear(p, code) {
    return mget(`hn${rk(p)}|${code}`, 18e5, async () => {
      const q = { xPos: p.lng.toFixed(6), yPos: p.lat.toFixed(6), radius: 1500, numOfRows: 100 }; if (code[0] === 'c') q.clCd = code.slice(1); else if (code) q.dgsbjtCd = code;
      return xget2('B551182/hospInfoServicev2/getHospBasisList', q, 25000, 1);
    });
  }
  const nz = s => String(s || '').replace(/의료법인|재단법인|사단법인|\(.*?\)|[\s·.,()-]/g, '');
  const sdr = x => (+x.mdeptSdrCnt || 0) + (+x.detySdrCnt || 0) + (+x.cmdcSdrCnt || 0);

  async function load() {
    const p = hp.p; if (!p) return; const my = ++hp.run; hp.er = ''; hp.L = []; hp.n = 40; paint();
    try {
      if (hp.mode === 'er') { await loadEr(p, my); return; } if (hp.mode === 'aed') { await loadAed(p, my); return; }
      const ar = await areas(p); if (my !== hp.run) return; if (!ar.length) throw new Error('none');
      let L;
      if (hp.find) L = (await Promise.all(ar.filter((a, i, s) => s.findIndex(b => b.q0 === a.q0) === i).map(a => nameList(a, hp.find)))).flat();
      else L = (await Promise.all(ar.map(a => areaList(a, hp.sb)))).flat();
      if (my !== hp.run) return;
      const seen = new Set(); hp.L = L.map(row2h).filter(h => h.id && isFinite(h.la) && isFinite(h.ln) && !seen.has(h.id) && seen.add(h.id)).map(h => (h.d = km(p.lat, p.lng, h.la, h.ln), h)).sort((a, b) => a.d - b.d);
      hp.at = Date.now(); paint(); pins();
      const s = [...SB, ...SBX].find(v => v[1] === hp.sb), hc = hp.find ? '' : s ? s[2] : '';
      if (!hp.find) hiraNear(p, hc).then(H => { if (my !== hp.run) return; for (const h of hp.L) { const n = nz(h.n), x = H.find(y => nz(y.yadmNm) === n && Math.abs(+y.YPos - h.la) < .003 && Math.abs(+y.XPos - h.ln) < .003); if (x) { h.dr = +x.drTotCnt || 0; h.sd = sdr(x); h.yk = x.ykiho; } } paint(); }).catch(() => {});
    } catch (e) { if (my !== hp.run) return; hp.er = e.message === 'noauth' ? '병원 정보 사용 신청이 아직 안 된 것 같아요 (공공데이터포털)' : '병원 정보를 받지 못했어요'; paint(); }
  }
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
    box.innerHTML = `<div class="hp-sc" id="hpSc"><div class="hp-hd"><button type="button" class="hp-ib" data-hp="back" aria-label="뒤로">${ic('back')}</button><input id="hpIn" type="search" enterkeyhint="search" autocomplete="off" placeholder="병원 이름으로 찾기"><button type="button" class="hp-ib" data-hp="me" aria-label="내 위치에서 다시 찾기">${ic('me')}</button></div>`
      + `<div class="hp-fv" id="hpFv"></div><div class="hp-md" id="hpMd"></div><div id="hpTop"></div><div class="hp-mapw" id="hpMw"><div id="hpMap"></div><button type="button" class="hp-here" data-hp="here" id="hpHere" hidden>${ic('re', 16)}이 자리에서 다시 찾기</button></div><div id="hpLs"></div></div><div class="hp-dt" id="hpDt" hidden></div>`;
    $('#hpIn').addEventListener('keydown', e => { if (e.key === 'Enter') { const v = e.target.value.trim(); e.target.blur(); hp.find = v; if (hp.mode !== 'h') hp.mode = 'h'; load(); } });
    $('#hpIn').addEventListener('input', e => { if (!e.target.value.trim() && hp.find) { hp.find = ''; load(); } });
  }
  const sbName = () => { const s = [...SB, ...SBX].find(v => v[1] === hp.sb); return s ? s[0] : ''; };
  function paint() {
    if (!$('#hpSc')) return;
    const F = favs(), fv = $('#hpFv'), fh = F.map(f => `<button type="button" data-hp="fav" data-id="${esc(f.id)}">${ic('star', 15)}${esc(f.n)}</button>`).join(''); if (fv._h !== fh) { fv._h = fh; fv.innerHTML = fh; } fv.hidden = !fh;
    $('#hpMd').innerHTML = [['h', '병원', 'map'], ['er', '응급실 빈 병상', 'er'], ['aed', '심장충격기', 'aed']].map(([k, t, i]) => `<button type="button" data-hp="mode" data-k="${k}" class="${hp.mode === k ? 'on' : ''}" aria-pressed="${hp.mode === k}">${ic(i, 18)}${t}</button>`).join('');
    const top = $('#hpTop');
    if (hp.mode !== 'h') top.innerHTML = '';
    else if (hp.sb && !hp.etc && !hp.open) top.innerHTML = `<div class="hp-card"><div class="hp-sel"><button type="button" data-hp="pick"><span>${esc(sbName())}</span><small>과목 바꾸기</small></button></div>${flRow()}</div>`;
    else top.innerHTML = `<div class="hp-card"><h3>진료과목 선택${hp.sb ? `<button type="button" data-hp="all">전체 병원 보기</button>` : ''}</h3><div class="hp-gr">${(hp.etc ? [...SBX, ['← 돌아가기', 'etcx', '']] : SB).map(([n, c]) => `<button type="button" data-hp="sb" data-c="${c}" class="${hp.sb === c ? 'on' : ''}">${n}</button>`).join('')}</div>${flRow()}</div>`;
    const ls = $('#hpLs'), p = hp.p;
    if (!p) { ls.innerHTML = `<div class="hp-msg">${hp.er ? esc(hp.er) : '내 위치를 찾는 중…'}</div>`; return; }
    if (hp.er) { ls.innerHTML = `<div class="hp-msg">${esc(hp.er)}</div>`; return; }
    const L = hp.mode === 'h' ? hp.L.filter(passF) : hp.L, what = hp.mode === 'er' ? '응급실' : hp.mode === 'aed' ? '심장충격기' : hp.find ? `'${esc(hp.find)}'` : hp.sb ? esc(sbName()) : '병원';
    if (hp.run && !hp.at && !hp.L.length) { ls.innerHTML = `<div class="hp-msg">${what} 찾는 중…</div>`; return; }
    if (!hp.L.length && !hp.at) { ls.innerHTML = ''; return; }
    const head = `<div class="hp-msg">가까운 순 · <b>${what}</b> ${L.length.toLocaleString()}곳${hp.f.size && hp.mode === 'h' ? ` <span>(거른 것 ${[...hp.f].map(f => FL.find(x => x[0] === f)[1]).join(' · ')})</span>` : ''}</div>`;
    ls.innerHTML = head + `<div class="hp-ls">${L.slice(0, hp.n).map(rowH).join('') || `<div class="hp-msg">조건에 맞는 곳이 없어요</div>`}</div>` + (L.length > hp.n ? `<button type="button" class="hp-mr" data-hp="more">더 보기 (${L.length - hp.n}곳)</button>` : '')
      + `<div class="hp-nt">${hp.mode === 'er' ? '출처: 국립중앙의료원 응급의료기관 정보(실시간 가용병상). 빈 병상은 병원이 올린 값이라 실제와 다를 수 있어요. 급하면 119.' : hp.mode === 'aed' ? '출처: 국립중앙의료원 자동심장충격기(AED) 정보. 놓인 건물의 문이 닫혀 있으면 못 쓸 수 있어요.' : '출처: 국립중앙의료원 전국 병·의원 찾기, 건강보험심사평가원. 진료시간은 병원이 올린 값이라 바뀌었을 수 있으니 가기 전에 전화해 보세요.'}</div>`;
  }
  const flRow = () => `<div class="hp-fl">${FL.map(([k, t]) => `<button type="button" data-hp="fl" data-k="${k}" class="${hp.f.has(k) ? 'on' : ''}" aria-pressed="${hp.f.has(k)}">${t}</button>`).join('')}</div>`;
  const telA = (t, lb) => t ? `<a href="tel:${esc(t.replace(/[^\d]/g, ''))}">${ic('tel', 17)}${lb || '전화'}</a>` : '';
  function rowH(h) {
    const d = kmTxt(h.d);
    if (h.k === 'aed') { const w = h.tm, now = new Date().getHours() * 100 + new Date().getMinutes(), okk = w && now >= w[0] && now < w[1]; return `<div class="hp-row"><div class="hp-r1"><b>${esc(h.n)}</b><em>${d}</em></div><div class="hp-r2">${esc(h.plc || h.a)}</div><div class="hp-st">${w ? `<span class="${okk ? 'ok' : 'no'}">${okk ? '지금 쓸 수 있는 시간' : '지금은 닫힌 시간일 수 있어요'} · 오늘 ${w[0] === 0 && w[1] >= 2400 ? '24시간' : hm(w[0]) + '~' + hm(w[1])}</span>` : '<span class="no">오늘 이용 시간 모름</span>'}</div><div class="hp-ac">${telA(h.tel)}<button type="button" class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</button></div></div>`; }
    if (h.k === 'er') return `<div class="hp-row" role="button" tabindex="0" data-hp="open" data-id="${esc(h.id)}"><div class="hp-r1"><b>${esc(h.n)}</b><em>${d}</em></div><div class="hp-r2">${esc(h.dv)}${h.upd ? ` · ${h.upd} 기준` : ''}</div><div class="hp-st">${h.bed == null ? '<span class="no">빈 병상 정보 받는 중이거나 없음</span>' : h.bed > 0 ? `<span class="ok">응급실 빈 병상 ${h.bed}</span>` : `<span class="bad">응급실 빈 병상 없음${h.bed < 0 ? ` (대기 ${-h.bed})` : ''}</span>`}</div><div class="hp-ac">${telA(h.etel || h.tel, '응급실 전화')}<span class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</span></div></div>`;
    const s = stat(h.W), T = tags(h.W);
    return `<div class="hp-row" role="button" tabindex="0" data-hp="open" data-id="${esc(h.id)}"><div class="hp-r1"><b>${isFav(h.id) ? '★ ' : ''}${esc(h.n)}</b><em>${d}</em></div><div class="hp-r2">${esc(h.dv)}${h.sd ? ` · 전문의 ${h.sd}명` : h.dr ? ` · 의사 ${h.dr}명` : ''}${h.er ? ' · 응급실' : ''}</div><div class="hp-st"><span class="${s.k === 'ok' ? 'ok' : 'no'}">${s.t}</span>${T.map(t => `<span class="hp-tg${t === '야간' ? ' g' : ''}">${t}</span>`).join('')}</div><div class="hp-ac">${telA(h.tel)}<span class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</span></div></div>`;
  }

  // ---------- 지도 ----------
  function pins() {
    if (!hp.m || !K()) return; for (const o of hp.ov) o.setMap(null); hp.ov = [];
    const L = (hp.mode === 'h' ? hp.L.filter(passF) : hp.L).slice(0, Math.min(hp.n, 40)), b = new (K().LatLngBounds)();
    for (const h of L) {
      const el = document.createElement('button'); el.type = 'button'; const ok = hp.mode === 'h' ? stat(h.W).k === 'ok' : hp.mode === 'er' ? h.bed > 0 : false;
      el.className = 'hp-pin' + (ok ? ' ok' : '') + (hp.sel && hp.sel.id === h.id ? ' on' : ''); if (hp.sel && hp.sel.id === h.id) el.textContent = h.n; else el.innerHTML = '<i></i>'; el.setAttribute('aria-label', h.n);
      el.addEventListener('click', e => { e.stopPropagation(); if (h.k === 'aed') goTo(h); else openD(h); });
      const ll = new (K().LatLng)(h.la, h.ln); b.extend(ll); hp.ov.push(new (K().CustomOverlay)({ map: hp.m, position: ll, content: el, yAnchor: .5, zIndex: hp.sel && hp.sel.id === h.id ? 6 : ok ? 4 : 3 }));
    }
    if (hp.p) { const ll = new (K().LatLng)(hp.p.lat, hp.p.lng); b.extend(ll); hp.ov.push(new (K().CustomOverlay)({ map: hp.m, position: ll, content: '<div class="pm-me"></div>', yAnchor: .5, zIndex: 5 })); }
    hp.fitting = Date.now(); if (L.length) hp.m.setBounds(b, 30, 30, 30, 30); else if (hp.p) { hp.m.setLevel(5); hp.m.setCenter(new (K().LatLng)(hp.p.lat, hp.p.lng)); }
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
  function openD(h) {
    if (!h) return; hp.sel = h; const e = $('#hpDt'); e.hidden = false; drawD(); A.hist(); pins();
    let o = dtl.get(h.id); if (o) { if (o.yk === null) hira(h, o); return; } o = { H: {} }; dtl.set(h.id, o);
    if (h.k !== 'aed' && /^[A-Z]\d+$/.test(h.id)) xget('B552657/HsptlAsembySearchService/getHsptlBassInfoInqire', { HPID: h.id }, 12000).then(L => { o.b = L[0] || null; if (o.b && !hasW(h.W)) h.W = wk(o.b); drawD(); }).catch(() => { o.b = null; drawD(); });
    // 카카오맵 장소 (이름 + 300m 안)
    A.kk(`/v2/local/search/keyword.json?query=${encodeURIComponent(h.n)}&x=${h.ln.toFixed(6)}&y=${h.la.toFixed(6)}&radius=400&size=5&sort=distance`).then(({ j }) => { const D = (j && j.documents) || [], n = nz(h.n); const x = D.find(d => nz(d.place_name) === n) || D.find(d => nz(d.place_name).includes(n) || n.includes(nz(d.place_name))) || null; o.kid = x ? x.id : ''; drawD(); }).catch(() => { o.kid = ''; });
    hira(h, o);
  }
  // 심평원: 요양기관 기호(ykiho) → 상세 · 과목별 전문의 · 평가 · 전문병원 · 장비 · 교통 (못 받으면 o.yk = null → 다시 열 때 다시 물음 · 심평원에 없는 곳 = '')
  function hira(h, o) {
    if (h.k === 'aed') return; o.yk = undefined; o.H = {};
    (async () => {
      let yk = h.yk;
      if (!yk) { const L = await xget2('B551182/hospInfoServicev2/getHospBasisList', { xPos: h.ln.toFixed(6), yPos: h.la.toFixed(6), radius: 150, numOfRows: 60 }, 25000); const n = nz(h.n); const x = L.find(y => nz(y.yadmNm) === n) || L.find(y => nz(y.yadmNm).includes(n) || n.includes(nz(y.yadmNm))); if (!x) { o.yk = ''; drawD(); return; } o.y = x; yk = x.ykiho; h.dr = h.dr || +x.drTotCnt || 0; h.sd = h.sd || sdr(x); }
      o.yk = yk; drawD(); const M = 'B551182/MadmDtlInfoService2.8/', q = { ykiho: yk };
      const job = (k, p, x) => xget2(p, { ...q, ...(x || {}) }).then(L => { o.H[k] = L; }).catch(() => { o.H[k] = null; }).finally(() => { if (hp.sel === h) drawD(); });
      await Promise.all([job('dtl', M + 'getDtlInfo2.8'), job('sbj', M + 'getDgsbjtInfo2.8', { numOfRows: 60 }), job('asm', 'B551182/hospAsmInfoService1/getHospAsmInfo1', { numOfRows: 5 }), job('spcl', M + 'getSpclHospAsgFldList2.8', { numOfRows: 20 }), job('oft', M + 'getMedOftInfo2.8', { numOfRows: 60 }), job('trn', M + 'getTrnsprtInfo2.8', { numOfRows: 20 })]);
    })().catch(() => { o.yk = null; if (hp.sel === h) drawD(); });
  }
  function closeD() { hp.sel = null; const e = $('#hpDt'); e.hidden = true; e.innerHTML = ''; pins(); }
  const kmLink = (h, kid) => /Android/i.test(navigator.userAgent) ? A.appUrl('kakaomap', 'net.daum.android.map', kid ? `place?id=${kid}` : `search?q=${encodeURIComponent(h.n)}&p=${h.la.toFixed(6)},${h.ln.toFixed(6)}`, kid ? `https://place.map.kakao.com/${kid}` : '') : kid ? `https://place.map.kakao.com/${kid}` : `https://map.kakao.com/link/search/${encodeURIComponent(h.n)}`;
  const yn = v => v === 'Y' ? '운영' : v === 'N' ? '안 함' : '';
  function drawD() {
    const h = hp.sel, e = $('#hpDt'); if (!h || e.hidden) return; const o = dtl.get(h.id) || { H: {} }, b = o.b, H = o.H, D = (H.dtl || [])[0] || {}, sc = $('.hp-ds', e), y = sc ? sc.scrollTop : 0, np = e.querySelector('details.np[open]');
    let W = h.W; if (!hasW(W) && D.trmtMonStart) { W = []; ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d, i) => { const a = num(D[`trmt${d}Start`]), c = num(D[`trmt${d}End`]); if (a && c) W[i + 1] = [a, c <= a ? c + 2400 : c]; }); }
    const s = stat(W), td = today(), fv = isFav(h.id), wait = h.k !== 'aed' && (o.yk === undefined || (o.yk && !('asm' in H))) ? '<div class="hp-wait">심평원 자료(의사 수 · 점심시간 · 주차 · 평가) 받는 중… 심평원 서버가 느려서 1분쯤 걸릴 수 있어요</div>' : o.yk === null ? '<div class="hp-wait">심평원 서버가 바빠서 의사 수 · 평가를 못 받았어요. 나중에 다시 열어 보세요</div>' : '';
    let x = `<div class="hp-hd"><button type="button" class="hp-ib" data-hp="dx" aria-label="뒤로">${ic('back')}</button><h2>${esc(h.n)}<small>${esc(h.dv)}${h.d != null ? ` · ${kmTxt(h.d)}` : ''}</small></h2><button type="button" class="hp-ib st${fv ? ' on' : ''}" data-hp="star" aria-pressed="${fv}" aria-label="즐겨찾기">${ic('star', 24)}</button></div><div class="hp-ds">`;
    x += `<div class="hp-big"><b class="${s.k === 'ok' ? 'ok' : 'no'}">${s.t}</b>${tags(W).length ? `<small>${tags(W).join(' · ')} 진료</small>` : ''}<div class="hp-ac">${telA(h.tel)}<button type="button" class="go" data-hp="go" data-id="${esc(h.id)}">${ic('nav', 17)}길안내</button><a href="${esc(kmLink(h, o.kid))}"${/Android/i.test(navigator.userAgent) ? '' : ' target="_blank" rel="noopener"'}>${ic('map', 17)}카카오맵</a></div></div>`;
    if (h.k === 'er' && h.bed != null) x += `<div class="hp-big"><b class="${h.bed > 0 ? 'ok' : 'no'}">응급실 빈 병상 ${h.bed > 0 ? h.bed : '없음'}</b><small>${h.upd ? h.upd + ' 기준 · ' : ''}병원이 올린 값이에요</small>${h.etel ? `<div class="hp-ac">${telA(h.etel, '응급실 전화')}</div>` : ''}</div>`;
    // 진료시간
    if (hasW(W)) { x += `<div class="hp-ct">진료시간</div><div class="hp-tb">` + [1, 2, 3, 4, 5, 6, 7, 8].map(d => `<div class="${d === td ? 'td' : ''}"><span>${DAYS[d]}${d === td ? ' (오늘)' : ''}</span><b>${W[d] ? `${hm(W[d][0])} ~ ${hm(W[d][1])}` : '<i>휴진</i>'}</b></div>`).join('')
      + (D.lunchWeek ? `<div><span>점심</span><b>${esc(D.lunchWeek)}${D.lunchSat && D.lunchSat !== D.lunchWeek ? ` <i>토 ${esc(D.lunchSat)}</i>` : ''}</b></div>` : '') + (D.rcvWeek ? `<div><span>접수</span><b>${esc(D.rcvWeek)}${D.rcvSat && D.rcvSat !== D.rcvWeek ? ` <i>토 ${esc(D.rcvSat)}</i>` : ''}</b></div>` : '') + '</div>'
      + (D.noTrmtSun || D.noTrmtHoli ? `<div class="hp-nt">${esc([D.noTrmtSun, D.noTrmtHoli].filter(Boolean).join(' · '))}</div>` : ''); }
    else x += `<div class="hp-ct">진료시간</div><div class="hp-msg">${b === undefined ? '받는 중…' : '올라온 진료시간이 없어요. 전화로 물어보세요'}</div>`;
    // 진료과목 (심평원이 있으면 과목별 전문의 수)
    const SJ = (H.sbj || []).filter(v => v.dgsbjtCdNm), bs = b && b.dgidIdName ? b.dgidIdName.split(',').map(v => v.trim()).filter(Boolean) : [];
    if (SJ.length || bs.length) x += `<div class="hp-ct">진료과목${SJ.length ? '<small>숫자 = 전문의 수</small>' : ''}</div><div class="hp-cps">${SJ.length ? SJ.map(v => `<span>${esc(v.dgsbjtCdNm)}${+v.dgsbjtPrSdrCnt ? `<i>${+v.dgsbjtPrSdrCnt}</i>` : ''}</span>`).join('') : bs.map(v => `<span>${esc(v)}</span>`).join('')}</div>`;
    // 병원 정보
    const I = [], add = (a, v, w) => { if (v) I.push(`<div${w ? ' class="w"' : ''}><small>${a}</small><b>${v}</b></div>`); }, Y = o.y || {};
    add('의사', h.dr ? `${h.dr}명${h.sd ? ` <i>전문의 ${h.sd}명</i>` : ''}` : ''); add('주차', D.parkQty ? `${(+D.parkQty).toLocaleString()}대` + (D.parkXpnsYn === 'Y' ? ' <i>유료</i>' : D.parkXpnsYn === 'N' ? ' <i>무료</i>' : '') : D.parkXpnsYn ? (D.parkXpnsYn === 'Y' ? '있음' : '') : '');
    const emy = [D.emyDayYn === 'Y' && '주간', D.emyNgtYn === 'Y' && '야간'].filter(Boolean); add('응급실', emy.length ? `${emy.join(' · ')} 운영` : h.er || (b && b.dutyEryn === '1') ? '운영' : '');
    add('개설', Y.estbDd && Y.estbDd.length === 8 ? `${Y.estbDd.slice(0, 4)}년` : ''); if (I.length % 2) I[I.length - 1] = I[I.length - 1].replace('<div>', '<div class="w">');
    add('주차 안내', esc(D.parkEtc || ''), 1); add('찾아가는 길', esc((b && b.dutyMapimg) || ''), 1); add('주소', esc(h.a), 1); if (h.tel) add('전화', `<a href="tel:${esc(h.tel.replace(/[^\d]/g, ''))}">${esc(h.tel)}</a>`, 1);
    if (Y.hospUrl) add('누리집', `<a href="${esc(/^https?:/i.test(Y.hospUrl) ? Y.hospUrl : 'http://' + Y.hospUrl)}" target="_blank" rel="noopener">${esc(Y.hospUrl.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>`, 1);
    x += `<div class="hp-ct">병원 정보</div><div class="hp-in">${I.join('')}</div>` + wait;
    // 병원평가
    const AS = (H.asm || [])[0]; if (AS) { const G = Object.keys(AS).filter(k => /^asmGrd\d+$/.test(k) && AS[k]).map(k => [k.slice(6), AS[k]]); if (G.length) x += `<div class="hp-ct">병원평가<small>건강보험심사평가원 · 1등급이 가장 좋음</small></div><div class="hp-tb hp-ev">${G.map(([c, g]) => `<div><em class="${/^[1-5]$/.test(g) ? 'g' + g : 'gx'}">${/^[1-5]$/.test(g) ? g + '등급' : esc(g)}</em><b>${esc(ASM[c] || '평가 ' + c)}</b></div>`).join('')}</div>`; }
    const SP = (H.spcl || []).map(v => v.srchCdNm || v.dgsbjtCdNm || v.spclHospAsgFldNm || '').filter(Boolean); if (SP.length) x += `<div class="hp-ct">전문병원 지정 분야</div><div class="hp-cps">${SP.map(v => `<span>${esc(v)}</span>`).join('')}</div>`;
    const OF = (H.oft || []).filter(v => v.oftCdNm); if (OF.length) x += `<details><summary>의료장비 ${OF.length}가지</summary><div>${OF.map(v => `${esc(v.oftCdNm)} ${+v.oftCnt || ''}대`).join(' · ')}</div></details>`;
    const TR = (H.trn || []).filter(v => v.trafNm || v.lineNo); if (TR.length) x += `<details><summary>대중교통</summary><div>${TR.map(v => esc([v.trafNm, v.lineNo, v.arivPlc && v.arivPlc + ' 하차', v.dir, v.dist && v.dist + (/\d$/.test(v.dist) ? 'm' : '')].filter(Boolean).join(' · '))).join('<br>')}</div></details>`;
    if (o.yk) x += `<details class="np"${np ? ' open' : ''}><summary>비급여 진료비</summary><div class="hp-np" id="hpNp">${npHtml(o)}</div></details>`;
    x += `<div class="hp-nt">출처: 국립중앙의료원 병·의원 정보, 건강보험심사평가원 병원정보 · 의료기관별 상세정보 · 병원평가 · 비급여 진료비. 병원이 올린 값이라 지금과 다를 수 있어요.</div></div>`;
    e.innerHTML = x; const s2 = $('.hp-ds', e); if (s2) s2.scrollTop = y;
    const d2 = e.querySelector('details.np'); if (d2) d2.addEventListener('toggle', () => { if (d2.open) npLoad(h, o); });
  }
  function npHtml(o) {
    if (o.np === undefined) return '<div>여는 중…</div>'; if (!o.np) return '<div>비급여 진료비를 받지 못했어요</div>'; if (!o.np.length) return '<div>올라온 비급여 진료비가 없어요</div>';
    return o.np.slice(0, 80).map(v => `<div><span>${esc(v.npayKorNm || v.yadmNpayCdNm || '')}${v.yadmNpayCdNm && v.yadmNpayCdNm !== v.npayKorNm ? `<br><small>${esc(v.yadmNpayCdNm)}</small>` : ''}</span><b>${(+v.curAmt || 0).toLocaleString()}원</b></div>`).join('') + (o.np.length > 80 ? `<div><span>외 ${o.np.length - 80}가지</span></div>` : '');
  }
  function npLoad(h, o) { if (o.npRun || o.np !== undefined) return; o.npRun = 1; xget2('B551182/nonPaymentDamtInfoService/getNonPaymentItemHospDtlList', { ykiho: o.yk, numOfRows: 300 }, 40000).then(L => { o.np = L; }).catch(() => { o.np = null; }).finally(() => { o.npRun = 0; const n = $('#hpNp'); if (n && hp.sel === h) n.innerHTML = npHtml(o); }); }
  const findH = id => hp.L.find(h => h.id === id) || (hp.sel && hp.sel.id === id ? hp.sel : null) || (() => { const f = favs().find(x => x.id === id); return f ? { id: f.id, n: f.n, la: f.la, ln: f.ln, dv: f.dv || '', a: f.a || '', tel: f.tel || '', W: [], d: hp.p ? km(hp.p.lat, hp.p.lng, f.la, f.ln) : null } : null; })();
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
    else if (d.hp === 'open') openD(findH(d.id)); else if (d.hp === 'fav') openD(findH(d.id));
    else if (d.hp === 'dx') closeD(); else if (d.hp === 'star' && hp.sel) { favTog(hp.sel); drawD(); paint(); }
  });
  window.addEventListener('resize', () => { if (on()) setTimeout(() => { if (on()) { fit(); if (hp.m) hp.m.relayout(); } }, 150); });

  window.hpUI = { show, back: () => { if (hp.sel) { closeD(); return true; } if (hp.etc) { hp.etc = false; paint(); return true; } if (hp.open && hp.sb) { hp.open = false; paint(); return true; } return false; }, hp };
})();
