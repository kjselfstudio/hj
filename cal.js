/* (1210-610) 일정/알람: 달력 · 음력 · 손 없는 날 · 공휴일 · D-day · 일정 알람 · 음양 변환 · 날짜 셈
   일정 = 메모(etc.memo)에 cal 칸을 붙인 것 → 메모 목록 · 알람 목록에도 같이 나옴
   cal = { d 'YYYY-MM-DD'(양력 첫날), lu [음력 월, 일, 윤] 음력으로 넣었을 때, rep '' 안 함 · w 매주 · m 매달 · y 매년,
           tm 하루 중 분(-1 종일), al 몇 분 전에 알람(-1 없음 · 종일은 아침 8시 기준), dd D-day로 보기, c 색 번호 }
   알람: 매주는 앱의 요일 반복 알람. 매달 · 매년(음력 포함)은 한 번 알람을 걸고, 울린 뒤 앱을 열면 다음 날로 다시 맞춤(rearm)
   음력 표: 한국천문연구원 음양력 정보(공공데이터포털)로 1900~2050년을 한 번 받아 줄인 것. 앱은 이 API를 부르지 않음 */
(function () {
  'use strict';
  const K = window.calKit; if (!K || window.calUI) return;
  const esc = K.esc;

  /* ---------- 음력 표: 해마다 16진수 하나 (0~3비트 윤달 월 · 4비트 윤달 30일 · 5~16비트 1~12월 30일) ---------- */
  const LT = '17a48,ea40,1d4a0,16545,c960,15360,154d4,ad40,16b20,17542,ea40,1b4a6,164a0,14960,12b65,155a0,ad40,b6a2,17520,1ba47,1b240,1a4a0,1a5a5,12ac0,56a0,15ba4,da80,1b520,1d942,1d240,d4c6,a4e0,14ae0,12ad5,15b40,da80,ea33,e920,16277,15260,a560,a376,12da0,16d40,1b494,17480,16920,1a962,152a0,15567,a5a0,155a0,15555,1b640,1b480,1d433,1a940,1b2a8,152c0,aac0,aea6,15aa0,da40,eaa4,1d4a0,1c940,c9c3,15360,15ac7,ad40,16b20,17645,ea40,e4a0,16564,14960,13568,55a0,ad60,b536,1b520,1b240,1b2a4,1a4a0,1c9aa,14ac0,56c0,15da6,da80,1b520,1da45,1d240,1a4c0,a5c3,14ae0,136c8,16b40,da80,ed25,e920,d260,152e4,a560,14b60,155c2,6d40,1baa7,17480,16920,1aa65,152a0,a5a0,a5b3,155a0,17549,ba40,1b4a0,1d545,1a940,152a0,153a4,aac0,156a0,15ac2,da40,eca6,1d4a0,1c940,cac5,19360,ab40,ada3,16d20,1ea4b,ea40,164a0,16176,14960,9560,5765,ada0,16d20,1b542,1b240,1d4a7,1a4a0,149a0,149b5,56c0,b6a0,da33'.split(',').map(h => parseInt(h, 16));
  const LY0 = 1900, LY1 = LY0 + LT.length - 1, LD0 = Date.UTC(1900, 0, 31) / 864e5, DMAX = Date.UTC(2050, 11, 31) / 864e5;
  const lunMs = y => { const v = LT[y - LY0], lp = v & 15, A = []; for (let m = 1; m <= 12; m++) { A.push([m, 0, v >> (4 + m) & 1 ? 30 : 29]); if (m === lp) A.push([m, 1, v >> 4 & 1 ? 30 : 29]); } return A; };
  const YS = [LD0]; for (let i = 0; i < LT.length; i++) YS.push(YS[i] + lunMs(LY0 + i).reduce((s, x) => s + x[2], 0));
  const dn = d => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const fromDn = n => { const u = new Date(n * 864e5); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
  function toLun(d) {
    const n = dn(d); if (n < LD0 || n > DMAX) return null;
    let i = Math.min(LT.length - 1, Math.max(0, Math.floor((n - LD0) / 365.25))); while (i > 0 && YS[i] > n) i--; while (YS[i + 1] <= n) i++;
    let r = n - YS[i];
    for (const [m, lp, len] of lunMs(LY0 + i)) { if (r < len) return { y: LY0 + i, m, d: r + 1, lp: !!lp, n: len }; r -= len; }
    return null;
  }
  function toSol(y, m, d, lp) {
    if (!(y >= LY0 && y <= LY1)) return null;
    let n = YS[y - LY0];
    for (const [mm, l, len] of lunMs(y)) { if (mm === m && !!l === !!lp) { if (d < 1 || d > len) return null; const x = n + d - 1; return x > DMAX ? null : fromDn(x); } n += len; }
    return null;
  }
  const lunLeap = y => y >= LY0 && y <= LY1 ? LT[y - LY0] & 15 : 0;
  const lunLen = (y, m, lp) => { if (!(y >= LY0 && y <= LY1)) return 30; const x = lunMs(y).find(v => v[0] === m && !!v[1] === !!lp); return x ? x[2] : 30; };
  const GAN = '갑을병정무기경신임계', JI = '자축인묘진사오미신유술해', TTI = ['쥐', '소', '범', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  const gz = y => GAN[(y + 6) % 10] + JI[(y + 8) % 12];
  const tti = y => TTI[(y + 8) % 12];
  const son = L => !!L && (L.d % 10 === 9 || L.d % 10 === 0); /* 손 없는 날: 음력 9 · 10 · 19 · 20 · 29 · 30일 */
  window.calLun = { toLun, toSol, lunLen, lunLeap }; /* (1210-611) 운세(unse.js)도 같은 음력 표를 씀 */

  /* ---------- 날짜 글 ---------- */
  const p2 = n => String(n).padStart(2, '0');
  const DN = '일월화수목금토';
  const ymd = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const pd = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const day0 = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const lastDay = d => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const fmtD = (d, y) => `${y || d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '년 ' : ''}${d.getMonth() + 1}월 ${d.getDate()}일 (${DN[d.getDay()]})`;
  const fmtL = (L, y) => L ? `${y ? L.y + '년 ' : ''}${L.lp ? '윤' : ''}${L.m}월 ${L.d}일` : '';
  const hmTxt = tm => { const h = Math.floor(tm / 60); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${p2(tm % 60)}`; };
  const ddTxt = n => n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;

  /* ---------- 공휴일 이름 ---------- */
  const FIX = { '1-1': '신정', '3-1': '삼일절', '5-5': '어린이날', '6-6': '현충일', '8-15': '광복절', '10-3': '개천절', '10-9': '한글날', '12-25': '성탄절' };
  function holName0(d, L) {
    const f = FIX[`${d.getMonth() + 1}-${d.getDate()}`]; if (f) return f;
    if (!L || L.lp) return '';
    if (L.m === 1 && L.d <= 2 || L.m === 12 && L.d === L.n && lunLeap(L.y) !== 12) return '설날';
    if (L.m === 4 && L.d === 8) return '부처님오신날';
    if (L.m === 8 && L.d >= 14 && L.d <= 16) return '추석';
    return '';
  }
  function holName(d, L) {
    const n = holName0(d, L); if (n) return n;
    let isH = false; try { isH = K.isHol(d); } catch {}
    if (!isH) return '';
    for (let k = 1; k <= 3; k++) { const x = addD(d, -k); if (holName0(x, toLun(x))) return '대체공휴일'; }
    return '공휴일';
  }

  /* ---------- 일정 ---------- */
  const C = ['#2fb99a', '#7c6cf0', '#e8679b', '#f2a100', '#3b82f6'];
  const evs = () => K.memoAll().filter(m => m && m.cal && pd(m.cal.d));
  const clr = m => C[(m.cal && m.cal.c) | 0] || C[1];
  function onDay(m, d) {
    const c = m.cal, b = pd(c.d); if (!b || dn(d) < dn(b)) return false;
    if (c.rep === 'w') return d.getDay() === b.getDay();
    if (c.rep === 'm') return d.getDate() === b.getDate() || b.getDate() > lastDay(d) && d.getDate() === lastDay(d);
    if (c.rep === 'y') {
      if (Array.isArray(c.lu)) { const L = toLun(d); if (!L || L.lp || L.m !== c.lu[0]) return false; return L.d === c.lu[1] || c.lu[1] > L.n && L.d === L.n; }
      return d.getMonth() === b.getMonth() && (d.getDate() === b.getDate() || b.getDate() > lastDay(d) && d.getDate() === lastDay(d));
    }
    return dn(d) === dn(b);
  }
  function nextOcc(m, from) { /* from(그날 포함) 뒤 첫 날 */
    const c = m.cal, b = pd(c.d); if (!b) return null;
    if (!c.rep) return dn(from) <= dn(b) ? b : null;
    const s = dn(from) < dn(b) ? b : day0(from), lim = c.rep === 'y' ? 800 : c.rep === 'm' ? 62 : 7;
    for (let i = 0; i <= lim; i++) { const x = addD(s, i); if (onDay(m, x)) return x; }
    return null;
  }
  const baseMin = c => c.tm >= 0 ? c.tm : 480;
  const alAt = (m, d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, baseMin(m.cal) - m.cal.al).getTime();
  const repTxt = c => c.rep === 'w' ? '매주' : c.rep === 'm' ? '매달' : c.rep === 'y' ? (Array.isArray(c.lu) ? '매년 (음력)' : '매년') : '';
  const AL_DAY = [[-1, '없음'], [0, '당일 아침 8시'], [1440, '하루 전'], [4320, '사흘 전'], [10080, '일주일 전']];
  const AL_TM = [[-1, '없음'], [0, '정시'], [10, '10분 전'], [30, '30분 전'], [60, '1시간 전'], [1440, '하루 전']];
  /* (1210-611) 알람은 메모 알람 창(팝업)으로 고름: al = 일정 시작(종일은 아침 8시)보다 몇 분 앞(음수면 뒤) · ao 알람 있음(예전 일정은 al >= 0) · ar 요일 반복 {rep, tm, hol} */
  const hasAl = c => !!c && (c.ar ? true : c.ao != null ? !!c.ao : c.al >= 0);
  const durTxt = n => { const d = Math.floor(n / 1440), h = Math.floor(n % 1440 / 60), mi = n % 60; return n === 1440 ? '하루' : [d ? d + '일' : '', h ? h + '시간' : '', mi ? mi + '분' : ''].filter(Boolean).join(' '); };
  const alTxt = c => {
    if (!hasAl(c)) return '';
    if (c.ar) { try { return K.maShort({ rep: c.ar.rep, tm: c.ar.tm, hol: !!c.ar.hol }); } catch { return '요일 반복'; } }
    if (c.tm >= 0) { const v = Math.abs(c.al), neat = v % 5 === 0 && (v <= 60 || v % 60 === 0); return c.al === 0 ? '정시' : !neat ? '시각 지정' : c.al > 0 ? `${durTxt(c.al)} 전` : `${durTxt(-c.al)} 뒤`; }
    const x = 480 - c.al, dd = Math.floor(x / 1440), t = (x % 1440 + 1440) % 1440;
    return `${dd === 0 ? '당일' : dd < 0 ? (dd === -1 ? '하루 전' : `${-dd}일 전`) : `${dd}일 뒤`} ${hmTxt(t)}`;
  };

  // 알람 맞추기 → 'ok' · 'noapp' · 'off' · 'past' · 'fail'
  function arm(m) {
    const c = m.cal;
    if (!hasAl(c)) { K.maOff(m.id); return 'off'; }
    if (!K.maApp()) return 'noapp';
    const now = Date.now(), b = pd(c.d);
    if (c.ar) { /* (1210-611) 요일 반복으로 고른 알람 */
      const at = K.maNext(c.ar.rep, c.ar.tm, !!c.ar.hol, now);
      return at && K.maSet(m, { at, rep: c.ar.rep, tm: c.ar.tm, hol: !!c.ar.hol }) ? 'ok' : 'fail';
    }
    if (c.rep === 'w') { /* 매주: 앱의 요일 반복 알람 (공휴일에도 울림) */
      const w = ((b.getDay() * 1440 + baseMin(c) - c.al) % 10080 + 10080) % 10080, rep = 1 << Math.floor(w / 1440), tm = w % 1440;
      const at = K.maNext(rep, tm, false, Math.max(now, alAt(m, b) - 60000)); /* maNext는 from + 1초보다 뒤만 줌 → 첫 주 알람이 빠지지 않게 1분 앞에서 */
      return at && K.maSet(m, { at, rep, tm }) ? 'ok' : 'fail';
    }
    let d = day0();
    for (let k = 0; k < 8; k++) {
      const o = nextOcc(m, d); if (!o) break;
      const at = alAt(m, o); if (at > now + 30000) return K.maSet(m, { at, rep: 0 }) ? 'ok' : 'fail';
      d = addD(o, 1);
    }
    K.maOff(m.id); return 'past';
  }
  // 앱을 열 때: 매달 · 매년 일정 알람이 울리고 사라졌으면 다음 날로
  function rearm() {
    if (!K.maApp()) return 0;
    const now = Date.now(); let n = 0;
    for (const m of evs()) {
      const c = m.cal; if (!hasAl(c) || c.ar || !c.rep || c.rep === 'w') continue;
      const a = K.maOf(m.id); if (a && (a.on === false || a.n || a.at > now - 3 * 3600e3)) continue;
      if (arm(m) === 'ok') n++;
    }
    return n;
  }

  /* ---------- 화면 상태 ---------- */
  const S = { v: 'cal', ym: null, sel: null, ed: null, hy: new Set(), cv: { t: 'ls', ly: 0, lm: 1, ld: 1, lp: false, sd: '', bd: '', n: '100', ad: '', bd2: '' }, sw: null };
  const box = () => document.getElementById('calBox');
  const SV = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const IC = {
    l: SV('<path d="M15 5l-7 7 7 7"/>'), r: SV('<path d="M9 5l7 7-7 7"/>'), x: SV('<path d="m7 7 10 10M17 7 7 17"/>'), plus: SV('<path d="M12 5.500v13M5.500 12h13"/>'),
    cv: SV('<path d="M4 8.500h15M15.500 5 19 8.500 15.500 12M20 15.500H5M8.500 12 5 15.500 8.500 19"/>'),
    bell: SV('<path d="M12 3.500a5.500 5.500 0 0 0-5.500 5.500v3.600L4.600 16h14.800l-1.900-3.400V9A5.500 5.500 0 0 0 12 3.500z"/><path d="M9.800 18.600a2.300 2.300 0 0 0 4.400 0"/>'),
    rep: SV('<path d="M4 11a7 7 0 0 1 12-4.900L18.500 8.500M18.500 4v4.500H14M20 13a7 7 0 0 1-12 4.900L5.500 15.500M5.500 20v-4.500H10"/>'),
    cal: SV('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
    clk: SV('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.200V12l3.200 2"/>'),
    dd: SV('<path d="M6 3.500h12v17H6z"/><path d="M9.500 9h5M12 9v7"/>'),
    memo: SV('<path d="M6 3.500h9l3.500 3.500v13.500H6zM9 11h6M9 15h6"/>'),
    today: SV('<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8.500"/>')
  };

  /* ---------- 스타일 (한 번만) ---------- */
  function css() {
    if (document.getElementById('calCss')) return;
    const st = document.createElement('style'); st.id = 'calCss';
    st.textContent = `
#calBox{--cl:#7c6cf0;--clT:color-mix(in srgb,#7c6cf0 78%,var(--text));--clS:color-mix(in srgb,#7c6cf0 15%,var(--panel));--sun:#e5484d;--sat:#3b82f6;padding-bottom:90px}
#calBox:not([hidden]){display:block}
#calBox{--x:0}:where(#calBox) button{font:inherit;color:inherit;cursor:pointer;border:0;background:none;padding:0;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#calBox svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.cl-hd{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.cl-hd b{flex:1;font-size:19px;font-weight:900}
#calBox .cl-hb{height:40px;padding:0 13px;border-radius:13px;background:var(--panel);font-size:14px;font-weight:800;box-shadow:0 1px 4px rgba(20,30,50,.12);display:flex;align-items:center;gap:5px}
#calBox .cl-hb.ic{width:40px;padding:0;justify-content:center;color:var(--clT)}
.cl-sg{display:flex;gap:4px;padding:4px;border-radius:16px;background:var(--panel2);margin-bottom:10px}
#calBox .cl-sg button{flex:1;height:40px;border-radius:12px;font-size:15px;font-weight:800;color:var(--muted)}
#calBox .cl-sg button.on{background:var(--panel);color:var(--clT);box-shadow:0 1px 5px rgba(20,30,60,.16)}
.cl-card{background:var(--panel);border-radius:22px;padding:12px 8px 8px;box-shadow:0 2px 10px -4px rgba(40,40,90,.25)}
.cl-mo{display:flex;align-items:center;gap:6px;padding:0 6px 8px}
.cl-mo .t{flex:1;min-width:0;display:flex;align-items:baseline;gap:6px;flex-wrap:wrap}
.cl-mo .t b{font-size:25px;font-weight:900;letter-spacing:-.5px}.cl-mo .t b small{font-size:15px;color:var(--muted);font-weight:700;margin-right:5px}
.cl-mo .t i{font-style:normal;font-size:12px;font-weight:700;color:var(--clT);background:var(--clS);border-radius:20px;padding:3px 9px}
#calBox .cl-mo button{width:36px;height:36px;border-radius:11px;background:var(--panel2);display:grid;place-items:center;color:var(--muted)}
#calBox .cl-mo button.td{width:auto;padding:0 10px;font-size:13px;font-weight:800;color:var(--clT);background:var(--clS)}
.cl-lg{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;padding:0 6px 4px;font-size:11.5px;color:var(--muted)}
.cl-lg span{display:flex;align-items:center;gap:4px}.cl-lg i{width:8px;height:8px;border-radius:50%}
.cl-wk,.cl-gd{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.cl-wk div{text-align:center;font-size:12.5px;font-weight:800;color:var(--muted);padding:3px 0 5px}
.cl-wk div:first-child{color:var(--sun)}.cl-wk div:last-child{color:var(--sat)}
.cl-gd{touch-action:pan-y}
#calBox .cl-c{position:relative;height:62px;margin:1.5px;border-radius:14px;display:flex;flex-direction:column;align-items:center;padding-top:4px;min-width:0}
.cl-c b{font-size:16px;font-weight:700;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;line-height:1}
.cl-c small{font-size:10.5px;color:var(--muted);line-height:1.15;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cl-c small.h{color:var(--sun);font-weight:700;font-size:10px}
.cl-c.su b,.cl-c.ho b{color:var(--sun)}.cl-c.sa b{color:var(--sat)}
.cl-c.out{opacity:.33}
.cl-c.sn{background:color-mix(in srgb,#7c6cf0 16%,var(--panel))}
.cl-c.to b{background:var(--cl);color:#fff!important}
.cl-c.se{box-shadow:inset 0 0 0 2px var(--cl);background:color-mix(in srgb,#7c6cf0 6%,var(--panel))}
.cl-c .dt{display:flex;gap:3px;margin-top:2px;height:6px}.cl-c .dt i{width:6px;height:6px;border-radius:50%}
.cl-c .bd{position:absolute;top:2px;right:2px;font-style:normal;font-size:9px;font-weight:900;color:#e8679b}
.cl-day{margin-top:12px;background:var(--panel);border-radius:22px;padding:15px 15px 6px;box-shadow:0 2px 10px -4px rgba(40,40,90,.25)}
.cl-dh{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px}
.cl-dh b{font-size:17px;font-weight:900}.cl-dh small{font-size:13px;color:var(--muted);font-weight:600}
.cl-dh em{font-style:normal;font-size:11.5px;font-weight:800;border-radius:20px;padding:3px 9px;background:var(--clS);color:var(--clT)}
.cl-dh em.h{background:color-mix(in srgb,#e5484d 14%,var(--panel));color:var(--sun)}
#calBox .cl-it{display:flex;gap:12px;align-items:center;width:100%;text-align:left;padding:11px 0;border-top:1px solid var(--line)}
.cl-it .br{width:4px;align-self:stretch;border-radius:4px;flex:none}
.cl-it .tm{flex:none;width:52px;font-size:14px;font-weight:800;line-height:1.25}.cl-it .tm small{display:block;font-size:11px;color:var(--muted);font-weight:600}
.cl-it .tx{flex:1;min-width:0}.cl-it .tx b{display:block;font-size:15.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cl-it .tx span{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);margin-top:2px}.cl-it .tx span svg{width:13px;height:13px}
.cl-it.off{opacity:.5}
.cl-emp{padding:16px 0 12px;text-align:center;font-size:14px;color:var(--muted);border-top:1px solid var(--line)}
#calBox .cl-emp button{margin-top:8px;height:38px;padding:0 14px;border-radius:12px;background:var(--clS);color:var(--clT);font-weight:800;font-size:14px}
.cl-sec{display:flex;justify-content:space-between;align-items:baseline;margin:16px 4px 8px;font-size:13.5px;font-weight:800;color:var(--muted)}
.cl-dr{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 -12px;padding:0 12px 4px}
#calBox .cl-dc{flex:none;width:128px;text-align:left;border-radius:17px;padding:11px 13px;background:color-mix(in srgb,var(--c) 15%,var(--panel));box-shadow:0 1px 5px -3px rgba(20,30,60,.3)}
.cl-dc em{display:block;font-style:normal;font-size:21px;font-weight:900;letter-spacing:-.5px;color:color-mix(in srgb,var(--c) 80%,var(--text))}
.cl-dc b{display:block;font-size:13px;font-weight:800;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cl-dc small{font-size:11.5px;color:var(--muted)}
#calBox .cl-fab{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom,0px) + var(--hjb,0px));z-index:30;height:54px;padding:0 21px 0 17px;border-radius:27px;background:linear-gradient(120deg,#8a7cf6,#6a58e6);color:#fff;display:flex;align-items:center;gap:6px;font-size:16px;font-weight:900;box-shadow:0 8px 20px -6px rgba(106,88,230,.7)}
#calBox .cl-fab svg{stroke-width:2.8}
.cl-dim{position:fixed;inset:0;z-index:60;background:rgba(10,12,30,.45);display:flex;align-items:flex-end;justify-content:center;animation:clF .18s}
@keyframes clF{from{opacity:0}}@keyframes clU{from{transform:translateY(40px);opacity:.4}}
.cl-sh{width:100%;max-width:560px;max-height:92dvh;overflow:auto;background:var(--panel);border-radius:26px 26px 0 0;padding:10px 18px calc(18px + env(safe-area-inset-bottom,0px));animation:clU .22s cubic-bezier(.2,1,.4,1)}
.cl-gb{width:42px;height:4px;border-radius:4px;background:var(--line);margin:0 auto 10px}
.cl-alb{display:flex;align-items:center;gap:12px;width:100%;margin:2px 0 6px;padding:12px 14px;border:1px solid var(--line);border-radius:16px;background:var(--panel2,var(--panel));color:var(--text);font:inherit;text-align:left;cursor:pointer}
.cl-alb>svg{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.cl-alb>svg:last-child{width:18px;height:18px;opacity:.5}
.cl-alb span{flex:1;min-width:0;display:flex;flex-direction:column}.cl-alb b{font-size:15.5px;font-weight:800}.cl-alb small{font-size:12.5px;color:var(--muted);margin-top:2px}
.cl-alb.on{border-color:#e0a100;background:color-mix(in srgb,#e0a100 13%,var(--panel))}.cl-alb.on>svg:first-child{color:#c98f00}
.cl-sh h3{display:flex;align-items:center;justify-content:space-between;margin:0 0 8px;font-size:18px;font-weight:900}
#calBox .cl-sh h3 button,.cl-sh h3 button{width:38px;height:38px;display:grid;place-items:center;border-radius:12px;color:var(--muted)}
.cl-ti{width:100%;box-sizing:border-box;font:inherit;font-size:18px;font-weight:800;color:var(--text);background:transparent;border:0;border-bottom:2px solid var(--cl);padding:9px 2px;margin-bottom:12px;outline:none}
.cl-seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--panel2)}
.cl-seg button{flex:1;height:38px;border-radius:11px;font-size:14.5px;font-weight:800;color:var(--muted)}
.cl-seg button.on{background:var(--panel);color:var(--clT);box-shadow:0 1px 4px rgba(20,30,60,.18)}
.cl-row{display:flex;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid var(--line)}
.cl-row>svg{color:var(--clT)}.cl-row .k{flex:none;font-size:14.5px;font-weight:700}.cl-row .v{flex:1;min-width:0;display:flex;justify-content:flex-end;align-items:center;gap:6px;flex-wrap:wrap}
.cl-row input[type=date],.cl-row input[type=time],.cl-row select,.cl-cv input,.cl-cv select{font:inherit;font-size:15.5px;font-weight:800;color:var(--text);background:var(--panel2);border:0;border-radius:11px;padding:8px 10px;min-height:40px;box-sizing:border-box;color-scheme:light dark}
.cl-sub{width:100%;text-align:right;font-size:12.5px;color:var(--muted);margin-top:-2px}
.cl-lb{font-size:12.5px;font-weight:800;color:var(--muted);margin:12px 0 0}
.cl-ch{display:flex;flex-wrap:wrap;gap:6px;padding-top:8px}
.cl-ch button,.cl-sh .cl-ch button{min-height:36px;padding:0 12px;border-radius:18px;background:var(--panel2);font-size:13.5px;font-weight:700;color:var(--muted)}
.cl-ch button.on{background:var(--clS);color:var(--clT);box-shadow:inset 0 0 0 1.5px var(--cl)}
.cl-sw{position:relative;flex:none;width:46px;height:28px;border-radius:14px;background:var(--line);transition:background .18s}
.cl-sw::after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:left .18s}
.cl-sw.on{background:var(--cl)}.cl-sw.on::after{left:21px}
.cl-cs{display:flex;gap:12px;padding:10px 2px 2px}
.cl-cs button{width:30px;height:30px;border-radius:50%}.cl-cs button.on{box-shadow:0 0 0 3px var(--panel),0 0 0 5px currentColor}
.cl-ta{width:100%;box-sizing:border-box;font:inherit;font-size:15px;color:var(--text);background:var(--panel2);border:0;border-radius:13px;padding:10px 12px;margin-top:8px;min-height:64px;resize:vertical;outline:none}
.cl-bt{display:flex;gap:8px;margin-top:14px}
.cl-bt button{flex:1;height:52px;border-radius:16px;font-size:16px;font-weight:900}
.cl-bt .p{background:linear-gradient(120deg,#8a7cf6,#6a58e6);color:#fff!important}.cl-bt .s{background:var(--clS);color:var(--clT)}.cl-bt .d{flex:none;width:92px;background:color-mix(in srgb,#e5484d 14%,var(--panel));color:var(--sun)}
.cl-nt{display:flex;gap:6px;align-items:flex-start;font-size:12.5px;color:var(--muted);line-height:1.5;margin-top:10px}.cl-nt svg{width:15px!important;height:15px!important;margin-top:2px;color:var(--clT)}
.cl-msg{font-size:13px;color:var(--sun);font-weight:700;min-height:0;margin-top:6px}
.cl-cv .cl-tb{display:flex;gap:4px;padding:4px;border-radius:16px;background:var(--panel2);margin-bottom:12px}
#calBox .cl-cv .cl-tb button{flex:1;height:40px;border-radius:12px;font-size:14.5px;font-weight:800;color:var(--muted)}
#calBox .cl-cv .cl-tb button.on{background:var(--panel);color:var(--clT);box-shadow:0 1px 5px rgba(20,30,60,.16)}
.cl-big{border-radius:24px;padding:16px;background:linear-gradient(140deg,color-mix(in srgb,#7c6cf0 16%,var(--panel)),color-mix(in srgb,#e8679b 13%,var(--panel)))}
.cl-big .f{font-size:13px;color:var(--muted);font-weight:800;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
.cl-ip{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px}
.cl-ip label{display:flex;flex-direction:column;gap:3px;font-size:11.5px;font-weight:800;color:var(--muted);text-align:center}
.cl-cv .cl-ip select,.cl-cv .cl-ip input{width:100%;text-align:center;font-size:19px;background:var(--panel);min-height:48px;border-radius:14px}
.cl-cv input[type=date]{width:100%;font-size:18px;background:var(--panel);min-height:50px;border-radius:14px;text-align:center}
.cl-ar{display:grid;place-items:center;margin:10px 0 6px}.cl-ar i{width:40px;height:40px;border-radius:50%;background:var(--panel);display:grid;place-items:center;color:var(--clT);box-shadow:0 2px 8px -2px rgba(124,108,240,.5)}
.cl-rs{text-align:center}.cl-rs .lb{font-size:12.5px;color:var(--muted);font-weight:800}
.cl-rs b{display:block;font-size:27px;font-weight:900;color:var(--clT);letter-spacing:-.6px;margin-top:2px;line-height:1.25}
.cl-rs b.no{font-size:17px;color:var(--muted)}
.cl-tg{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px}.cl-tg span{background:var(--panel);border-radius:20px;padding:4px 11px;font-size:12.5px;font-weight:800}
.cl-ys{margin-top:12px;background:var(--panel);border-radius:18px;padding:2px 14px;box-shadow:0 1px 6px -3px rgba(20,30,60,.3)}
.cl-ys div{display:flex;justify-content:space-between;align-items:center;padding:12px 0;font-size:15px}.cl-ys div+div{border-top:1px solid var(--line)}
.cl-ys span{color:var(--muted);font-weight:600}.cl-ys b{font-weight:800}.cl-ys em{font-style:normal;margin-left:6px;font-size:12.5px;font-weight:900;color:#e8679b}
.cl-chk{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:var(--text)}.cl-chk input{width:18px;height:18px;accent-color:#7c6cf0}
`;
    document.head.appendChild(st);
  }

  /* ---------- 달력 ---------- */
  function segHtml() {
    const all = K.memoAll(), nA = all.filter(m => K.maOf(m.id)).length;
    return `<div class="cl-sg"><button class="on" data-cl="seg-cal">달력</button><button data-cl="seg-all">메모 ${all.length}</button><button data-cl="seg-al">알람 ${nA}</button></div>`;
  }
  function memoAlarms() { /* 일정이 아닌 메모 알람 → [{m, a}] */
    return K.memoAll().filter(m => !m.cal).map(m => ({ m, a: K.maOf(m.id) })).filter(x => x.a);
  }
  function alOnDay(x, d) {
    const a = x.a, t0 = day0();
    if (!a.rep) return dn(new Date(a.at)) === dn(d);
    if (dn(d) < dn(t0)) return false;
    if (!(a.rep >> d.getDay() & 1)) return false;
    try { if (a.hol && K.isHol(d)) return false; } catch {}
    return true;
  }
  function itemsOn(d, E, AL) {
    const R = [];
    for (const m of E) if (onDay(m, d)) R.push({ k: 'e', m, tm: m.cal.tm >= 0 ? m.cal.tm : -1 });
    for (const x of AL) if (alOnDay(x, d)) R.push({ k: 'a', m: x.m, a: x.a, tm: x.a.rep ? x.a.tm : new Date(x.a.at).getHours() * 60 + new Date(x.a.at).getMinutes() });
    return R.sort((p, q) => p.tm - q.tm);
  }
  function ddList(E) {
    const t = day0(), R = [];
    for (const m of E) {
      if (!m.cal.dd) continue;
      const o = nextOcc(m, t) || pd(m.cal.d); if (!o) continue;
      R.push({ m, o, n: dn(o) - dn(t) });
    }
    return R.sort((p, q) => (p.n < 0) - (q.n < 0) || (p.n >= 0 ? p.n - q.n : q.n - p.n));
  }
  function paintCal() {
    const t = day0(); if (!S.ym) S.ym = new Date(t.getFullYear(), t.getMonth(), 1); if (!S.sel) S.sel = t;
    const y = S.ym.getFullYear(), mo = S.ym.getMonth();
    if (K.holYear && !S.hy.has(y)) { S.hy.add(y); K.holYear(y).then(() => { if (S.v === 'cal' && !S.ed && S.ym.getFullYear() === y && !box().hidden) paintCal(); }); } /* 그해 공휴일(대체공휴일)을 받아 오면 다시 그림 */
    const _y = y, first = new Date(y, mo, 1), st = addD(first, -first.getDay());
    const last = new Date(y, mo + 1, 0), rows = Math.ceil((first.getDay() + last.getDate()) / 7);
    const E = evs(), AL = memoAlarms(), DD = ddList(E), ddN = new Map(DD.filter(x => x.n >= 0 && x.n <= 999).map(x => [dn(x.o), x.n]));
    const L1 = toLun(first), L2 = toLun(last);
    let g = '';
    for (let i = 0; i < rows * 7; i++) {
      const d = addD(st, i), L = toLun(d), hn = holName(d, L), out = d.getMonth() !== mo, it = itemsOn(d, E, AL);
      const cl = ['cl-c']; if (d.getDay() === 0) cl.push('su'); if (d.getDay() === 6) cl.push('sa'); if (hn) cl.push('ho'); if (out) cl.push('out'); if (son(L) && !out) cl.push('sn');
      if (dn(d) === dn(t)) cl.push('to'); if (dn(d) === dn(S.sel)) cl.push('se');
      const dots = [...new Set(it.map(x => x.k === 'e' ? clr(x.m) : '#f2a100'))].slice(0, 3);
      const bd = !out && ddN.has(dn(d)) && dn(d) !== dn(t) ? `<em class="bd">${ddTxt(ddN.get(dn(d)))}</em>` : '';
      g += `<button class="${cl.join(' ')}" data-cd="${ymd(d)}">${bd}<b>${d.getDate()}</b>${hn ? `<small class="h">${esc(hn)}</small>` : `<small>${L ? (L.d === 1 ? `${L.lp ? '윤' : ''}${L.m}.1` : `${L.m}.${L.d}`) : ''}</small>`}<span class="dt">${dots.map(c => `<i style="background:${c}"></i>`).join('')}</span></button>`;
    }
    const isNow = y === t.getFullYear() && mo === t.getMonth();
    const sel = S.sel, SL = toLun(sel), shn = holName(sel, SL), its = itemsOn(sel, E, AL), isT = dn(sel) === dn(t);
    const dif = dn(sel) - dn(t);
    const itHtml = its.length ? its.map(x => {
      if (x.k === 'e') {
        const c = x.m.cal, a = K.maOf(x.m.id), first = String(x.m.b || '').split('\n').map(s => s.trim()).find(Boolean) || '';
        const tags = [repTxt(c), Array.isArray(c.lu) ? `음력 ${c.lu[2] ? '윤' : ''}${c.lu[0]}.${c.lu[1]}` : '', hasAl(c) ? `${IC.bell}${alTxt(c)}${a && a.on === false ? ' (꺼짐)' : ''}` : '', c.dd ? 'D-day' : '', first ? esc(first.slice(0, 30)) : ''].filter(Boolean);
        return `<button class="cl-it" data-ev="${esc(x.m.id)}"><i class="br" style="background:${clr(x.m)}"></i><span class="tm">${c.tm >= 0 ? `${p2(Math.floor(c.tm / 60))}:${p2(c.tm % 60)}` : '종일'}${c.rep ? `<small>${repTxt(c).replace(' (음력)', '')}</small>` : ''}</span><span class="tx"><b>${esc(x.m.t || first || '제목 없음')}</b>${tags.length ? `<span>${tags.join(' · ')}</span>` : ''}</span></button>`;
      }
      const a = x.a, off = a.on === false, first = String(x.m.b || '').split('\n').map(s => s.trim()).find(Boolean) || '';
      return `<button class="cl-it${off ? ' off' : ''}" data-mm="${esc(x.m.id)}"><i class="br" style="background:#f2a100"></i><span class="tm">${p2(Math.floor(x.tm / 60))}:${p2(x.tm % 60)}${a.rep ? `<small>${a.rep === 127 ? '매일' : a.rep === 62 ? '평일' : a.rep === 65 ? '주말' : '요일'}</small>` : ''}</span><span class="tx"><b>${esc(x.m.t || first || '제목 없음')}</b><span>${IC.bell}메모 알람${a.rep && a.hol ? ' · 공휴일 쉼' : ''}${off ? ' · 꺼짐' : ''}</span></span></button>`;
    }).join('') : `<div class="cl-emp">이날은 일정이 없어요<br><button data-cl="new">+ 이날 일정 넣기</button></div>`;
    const ddHtml = DD.length ? `<div class="cl-sec"><span>D-day</span><span>${DD.length}개</span></div><div class="cl-dr">${DD.map(x => `<button class="cl-dc" data-ev="${esc(x.m.id)}" style="--c:${clr(x.m)}"><em>${ddTxt(x.n)}</em><b>${esc(x.m.t || '제목 없음')}</b><small>${Array.isArray(x.m.cal.lu) ? `음력 ${x.m.cal.lu[0]}.${x.m.cal.lu[1]} · ` : ''}${x.o.getFullYear() !== t.getFullYear() ? x.o.getFullYear() + '.' : ''}${x.o.getMonth() + 1}.${x.o.getDate()} (${DN[x.o.getDay()]})</small></button>`).join('')}</div>` : '';
    box().innerHTML = `<div class="cl-hd"><button class="cl-hb" data-cl="back">← 편의</button><b>일정/알람</b><button class="cl-hb ic" data-cl="cv" aria-label="음양 변환 · 날짜 셈">${IC.cv}</button></div>${segHtml()}
<div class="cl-card"><div class="cl-mo"><div class="t"><b><small>${y}</small>${mo + 1}월</b>${L1 && L2 ? `<i>음 ${L1.m}.${L1.d} ~ ${L2.m}.${L2.d}</i>` : ''}</div>${isNow ? '' : `<button class="td" data-cl="today">오늘</button>`}<button data-cl="prev" aria-label="지난달">${IC.l}</button><button data-cl="next" aria-label="다음 달">${IC.r}</button></div>
<div class="cl-lg"><span><i style="background:#7c6cf0"></i>일정</span><span><i style="background:#f2a100"></i>메모 알람</span><span><i style="background:color-mix(in srgb,#7c6cf0 40%,var(--panel))"></i>손 없는 날</span></div>
<div class="cl-wk">${[...DN].map(c => `<div>${c}</div>`).join('')}</div><div class="cl-gd" id="clGd">${g}</div></div>
<div class="cl-day"><div class="cl-dh"><b>${sel.getMonth() + 1}월 ${sel.getDate()}일 ${DN[sel.getDay()]}요일</b>${SL ? `<small>음력 ${fmtL(SL)}</small>` : ''}${isT ? '<em>오늘</em>' : `<em>${ddTxt(dif)}</em>`}${shn ? `<em class="h">${esc(shn)}</em>` : ''}${son(SL) ? '<em>손 없는 날</em>' : ''}</div>${itHtml}</div>
${ddHtml}<button class="cl-fab" data-cl="new">${IC.plus}일정</button>`;
  }

  /* ---------- 일정 넣기 · 고치기 ---------- */
  function edOpen(id, d) {
    const m = id ? K.memoAll().find(x => x.id === id) : null;
    if (id && (!m || !m.cal)) return false;
    const c = m ? m.cal : null, b = c ? pd(c.d) : d || S.sel || day0();
    const L = toLun(b);
    S.ed = m ? { id: m.id, t: m.t || '', b: m.b || '', lun: Array.isArray(c.lu), sd: b, ly: L ? L.y : b.getFullYear(), lm: c.lu ? c.lu[0] : L ? L.m : 1, ld: c.lu ? c.lu[1] : L ? L.d : 1, lp: c.lu ? !!c.lu[2] : !!(L && L.lp), allDay: !(c.tm >= 0), tm: c.tm >= 0 ? c.tm : 540, rep: c.rep || '', al: typeof c.al === 'number' ? c.al : -1, ao: hasAl(c) && !c.ar, ar: c.ar ? { ...c.ar } : null, dd: !!c.dd, c: c.c | 0, msg: '' }
      : { id: null, t: '', b: '', lun: false, sd: b, ly: L ? L.y : b.getFullYear(), lm: L ? L.m : 1, ld: L ? L.d : 1, lp: !!(L && L.lp), allDay: true, tm: 540, rep: '', al: -1, ao: false, ar: null, dd: false, c: 1, msg: '' };
    paintEd(true); return true;
  }
  function edDate() { /* 지금 고른 날 (양력 Date) 또는 null */
    const e = S.ed; if (!e.lun) return e.sd;
    return toSol(e.ly, e.lm, Math.min(e.ld, lunLen(e.ly, e.lm, e.lp)), e.lp);
  }
  function paintEd(first) {
    const e = S.ed; let dim = document.getElementById('clEd');
    if (!dim) { dim = document.createElement('div'); dim.className = 'cl-dim'; dim.id = 'clEd'; box().appendChild(dim); }
    const sd = edDate(), L = sd ? toLun(sd) : null;
    const yOpt = () => { let h = ''; for (let y = LY0; y <= 2050; y++) h += `<option value="${y}"${y === e.ly ? ' selected' : ''}>${y}년</option>`; return h; };
    const mOpt = () => { const lp = lunLeap(e.ly); let h = ''; for (let m = 1; m <= 12; m++) { h += `<option value="${m}"${m === e.lm && !e.lp ? ' selected' : ''}>${m}월</option>`; if (m === lp) h += `<option value="${m}L"${m === e.lm && e.lp ? ' selected' : ''}>윤${m}월</option>`; } return h; };
    const dOpt = () => { const n = lunLen(e.ly, e.lm, e.lp); let h = ''; for (let d = 1; d <= n; d++) h += `<option value="${d}"${d === Math.min(e.ld, n) ? ' selected' : ''}>${d}일</option>`; return h; };
    const dateV = e.lun ? `<select data-ce="ly">${yOpt()}</select><select data-ce="lm">${mOpt()}</select><select data-ce="ld">${dOpt()}</select>` : `<input type="date" data-ce="sd" value="${ymd(e.sd)}" min="1900-01-31" max="2050-12-31">`;
    const sub = sd ? (e.lun ? `양력 ${fmtD(sd, true)}` : L ? `음력 ${fmtL(L, true)}${son(L) ? ' · 손 없는 날' : ''}` : '') : '그런 날이 없어요';
    const reps = [['', '안 함'], ['w', '매주'], ...(e.lun ? [] : [['m', '매달']]), ['y', e.lun ? '매년 (음력)' : '매년']];
    const alOn = !!(e.ao || e.ar), alC = edCal(), alW = alOn ? alNextTxt(alC) : '';
    const scroll = first ? 0 : (dim.firstChild ? dim.firstChild.scrollTop : 0);
    dim.innerHTML = `<div class="cl-sh" role="dialog" aria-label="일정"><div class="cl-gb"></div><h3>${e.id ? '일정 고치기' : '새 일정'}<button data-ce="x" aria-label="닫기">${IC.x}</button></h3>
<input class="cl-ti" data-ce="t" maxlength="80" placeholder="무슨 일정인가요?" value="${esc(e.t)}" autocomplete="off" enterkeyhint="done">
<div class="cl-seg"><button data-ce="sol" class="${e.lun ? '' : 'on'}">양력</button><button data-ce="lun" class="${e.lun ? 'on' : ''}">음력</button></div>
<div class="cl-row">${IC.cal}<span class="k">날짜</span><span class="v">${dateV}</span></div><div class="cl-sub">${esc(sub)}</div>
<div class="cl-row">${IC.clk}<span class="k">시간</span><span class="v"><span class="cl-chk"><input type="checkbox" data-ce="all"${e.allDay ? ' checked' : ''}>종일</span>${e.allDay ? '' : `<input type="time" data-ce="tm" value="${p2(Math.floor(e.tm / 60))}:${p2(e.tm % 60)}">`}</span></div>
<div class="cl-lb">반복</div><div class="cl-ch">${reps.map(([k, n]) => `<button data-cr="${k}" class="${e.rep === k ? 'on' : ''}">${n}</button>`).join('')}</div>
<div class="cl-lb">알람</div><button type="button" class="cl-alb${alOn ? ' on' : ''}" data-ce="al">${IC.bell}<span><b>${alOn ? esc(alTxt(alC)) : '알람 맞추기'}</b>${alW ? `<small>${esc(alW)}</small>` : ''}</span>${IC.r}</button>
<div class="cl-row" style="border:0;padding-top:14px">${IC.dd}<span class="k" style="flex:1">D-day로 보기</span><button class="cl-sw${e.dd ? ' on' : ''}" data-ce="dd" role="switch" aria-checked="${e.dd}" aria-label="D-day로 보기"></button></div>
<div class="cl-lb" style="margin-top:2px">색</div><div class="cl-cs">${C.map((c, i) => `<button data-cc="${i}" class="${e.c === i ? 'on' : ''}" style="background:${c};color:${c}" aria-label="색 ${i + 1}"></button>`).join('')}</div>
<textarea class="cl-ta" data-ce="b" placeholder="메모 (주소 · 연락처 등)">${esc(e.b)}</textarea>
<div class="cl-msg">${esc(e.msg || '')}</div>
<div class="cl-bt">${e.id ? '<button class="d" data-ce="del">지우기</button>' : ''}<button class="p" data-ce="save">저장</button></div>
<div class="cl-nt">${IC.memo}<span>저장하면 메모 목록에도 들어가요.${alOn ? (K.maApp() ? ' 알람은 메모 알람과 같은 소리로 울려요.' : ' 알람은 빙구네비 앱에서만 울려요.') : ''}</span></div></div>`;
    if (!first && dim.firstChild) dim.firstChild.scrollTop = scroll;
    if (first && !e.id) setTimeout(() => { const t = dim.querySelector('[data-ce="t"]'); if (t) t.focus(); }, 60);
  }
  function edClose() { const d = document.getElementById('clEd'); if (d) d.remove(); S.ed = null; }
  /* (1210-611) 지금 일정 창의 값 → cal 칸 (저장 · 알람 글 · 팝업 기본값에 같이 씀) */
  function edCal() {
    const e = S.ed, sd = edDate() || e.sd, on = !!(e.ao || e.ar);
    const cal = { d: ymd(sd), rep: e.rep, tm: e.allDay ? -1 : e.tm, al: on && !e.ar ? e.al : -1, ao: on ? 1 : 0, dd: e.dd, c: e.c };
    if (on && e.ar) cal.ar = { rep: e.ar.rep, tm: e.ar.tm, hol: !!e.ar.hol };
    if (e.lun) cal.lu = [e.lm, Math.min(e.ld, lunLen(e.ly, e.lm, e.lp)), e.lp ? 1 : 0];
    return cal;
  }
  const occBase = (c, o) => new Date(o.getFullYear(), o.getMonth(), o.getDate(), 0, baseMin(c)).getTime();
  function alNextTxt(c) { /* 다음에 울릴 때 */
    const now = Date.now();
    if (c.ar) { const at = K.maNext(c.ar.rep, c.ar.tm, !!c.ar.hol, now); return at ? `다음 알람 ${K.maLabel(at)}` : ''; }
    let d = day0();
    for (let k = 0; k < 8; k++) { const o = nextOcc({ cal: c }, d); if (!o) break; const at = occBase(c, o) - c.al * 60000; if (at > now + 30000) return `다음 알람 ${K.maLabel(at)}`; d = addD(o, 1); }
    return '이미 지난 시각 · 다시 맞춰 주세요';
  }
  function alRow() { const e = S.ed, b = document.querySelector('#clEd .cl-alb span'); if (!e || !b || !(e.ao || e.ar)) return; const c = edCal(), w = alNextTxt(c); b.innerHTML = `<b>${esc(alTxt(c))}</b>${w ? `<small>${esc(w)}</small>` : ''}`; }
  function alPop() { /* 메모 알람 창을 팝업으로 */
    edRead(); const e = S.ed, c = edCal();
    if (!edDate()) { e.msg = '날짜를 먼저 골라 주세요'; paintEd(); return; }
    const o = nextOcc({ cal: c }, day0()) || pd(c.d), base = occBase(c, o);
    const cur = e.ar ? { ...e.ar } : e.ao ? { at: base - e.al * 60000, rep: 0 } : null;
    const defAt = base - (c.tm >= 0 ? 10 : 0) * 60000, dd = new Date(defAt);
    const def = e.rep === 'w' ? { at: defAt, rep: 1 << dd.getDay(), tm: dd.getHours() * 60 + dd.getMinutes(), hol: false } : { at: defAt };
    K.maPop({
      title: e.t.trim(), cur, def, ev: { at: base, d0: new Date(o.getFullYear(), o.getMonth(), o.getDate()).getTime(), allDay: !(c.tm >= 0), once: !e.rep }, /* (1210-612) 일정 기준 빠른 단추 · once 반복 없는 일정 */
      done: p => {
        const x = S.ed; if (!x) return; x.msg = '';
        if (!p) { x.ao = false; x.ar = null; x.al = -1; return; }
        if (p.rep) { x.ar = { rep: p.rep, tm: p.tm, hol: !!p.hol }; x.ao = true; return; }
        const c2 = edCal(), o2 = nextOcc({ cal: c2 }, day0(new Date(p.at))) || nextOcc({ cal: c2 }, day0()) || pd(c2.d);
        x.al = Math.round((occBase(c2, o2) - p.at) / 60000); x.ao = true; x.ar = null;
      },
      close: () => { if (S.ed) paintEd(); }
    });
  }
  function edRead() { const e = S.ed, dim = document.getElementById('clEd'); if (!e || !dim) return; const t = dim.querySelector('[data-ce="t"]'), b = dim.querySelector('[data-ce="b"]'); if (t) e.t = t.value; if (b) e.b = b.value; }
  async function edSave() {
    edRead(); const e = S.ed, sd = edDate();
    if (!e.t.trim()) { e.msg = '일정 이름을 써 주세요'; paintEd(); return; }
    if (!sd) { e.msg = '그런 날이 없어요. 날짜를 다시 골라 주세요'; paintEd(); return; }
    const cal = edCal();
    const list = K.memoAll(), now = Date.now();
    let m;
    if (e.id) { const i = list.findIndex(x => x.id === e.id); if (i < 0) { e.msg = '이 일정을 찾지 못했어요'; paintEd(); return; } m = list[i] = { ...list[i], t: e.t.trim(), b: e.b.replace(/\s+$/, ''), at: now, cal }; }
    else { m = { id: 'm' + now.toString(36) + Math.random().toString(36).slice(2, 6), t: e.t.trim(), b: e.b.replace(/\s+$/, ''), at: now, c: now, cal }; list.push(m); }
    if (!K.memoSave(list)) { e.msg = '저장공간이 모자라 저장하지 못했어요'; paintEd(); return; }
    const r = arm(m);
    const say = r === 'ok' ? (() => { const a = K.maOf(m.id); return `저장했어요 · 알람 ${a ? K.maLabel(a.at) : ''}`; })() : r === 'noapp' ? '저장했어요 · 알람은 빙구네비 앱에서만 울려요' : r === 'past' ? '저장했어요 · 알람 시각이 이미 지나 알람은 안 걸었어요' : r === 'fail' ? '저장했어요 · 알람은 맞추지 못했어요' : '저장했어요';
    edClose(); S.sel = sd; S.ym = new Date(S.sel.getFullYear(), S.sel.getMonth(), 1);
    paintCal(); K.toast(say);
  }
  async function edDel() {
    const e = S.ed; if (!e || !e.id) return;
    if (!(await K.ask({ title: '이 일정을 지울까요?', text: '메모 목록에서도 지워지고, 알람도 꺼져요.', yes: '지우기', no: '그대로 두기', danger: true }))) return;
    if (!K.memoSave(K.memoAll().filter(x => x.id !== e.id))) { e.msg = '저장공간이 모자라 지우지 못했어요'; paintEd(); return; }
    K.maOff(e.id); edClose(); paintCal(); K.toast('지웠어요');
  }

  /* ---------- 음양 변환 · 날짜 셈 ---------- */
  function paintCv() {
    const v = S.cv, t = day0();
    if (!v.ly) { const L = toLun(t); v.ly = L.y; v.lm = L.m; v.ld = L.d; v.lp = L.lp; v.sd = ymd(t); v.bd = ymd(t); v.ad = ymd(t); v.bd2 = ymd(addD(t, 100)); }
    let body = '';
    if (v.t === 'ls') {
      const lp = lunLeap(v.ly), n = lunLen(v.ly, v.lm, v.lp && lp === v.lm), d = Math.min(v.ld, n), s = toSol(v.ly, v.lm, d, v.lp && lp === v.lm);
      let yo = ''; for (let y = LY0; y <= 2050; y++) yo += `<option value="${y}"${y === v.ly ? ' selected' : ''}>${y}</option>`;
      let mo = ''; for (let m = 1; m <= 12; m++) mo += `<option value="${m}"${m === v.lm ? ' selected' : ''}>${m}</option>`;
      let dd = ''; for (let k = 1; k <= 30; k++) dd += `<option value="${k}"${k === v.ld ? ' selected' : ''}>${k}</option>`;
      const yrs = []; for (let y = t.getFullYear(); y <= t.getFullYear() + 2; y++) { const ln = lunLen(y, v.lm, false), x = toSol(y, v.lm, Math.min(v.ld, ln), false); if (x) yrs.push(x); }
      body = `<div class="cl-big"><div class="f"><span>음력</span>${lp ? `<label class="cl-chk"><input type="checkbox" data-cv="lp"${v.lp && lp === v.lm ? ' checked' : ''}${lp === v.lm ? '' : ' disabled'}>윤${lp}월${lp === v.lm ? '' : ' (이해 윤달)'}</label>` : '<span>이해는 윤달 없음</span>'}</div>
<div class="cl-ip"><label>년<select data-cv="ly">${yo}</select></label><label>월<select data-cv="lm">${mo}</select></label><label>일<select data-cv="ld">${dd}</select></label></div>
<div class="cl-ar"><i>${SV('<path d="M12 5v14M6 13l6 6 6-6"/>')}</i></div>
<div class="cl-rs"><div class="lb">양력</div>${s ? `<b>${fmtD(s, true)}</b><div class="cl-tg"><span>${gz(v.ly)}년</span><span>${tti(v.ly)}띠</span><span>${ddTxt(dn(s) - dn(t))}</span>${v.ld > n ? `<span>${v.lm}월은 ${n}일까지</span>` : ''}</div>` : '<b class="no">이 범위는 바꿀 수 없어요 (1900~2050년)</b>'}</div></div>
${yrs.length ? `<div class="cl-sec"><span>해마다 음력 ${v.lm}월 ${v.ld}일은</span></div><div class="cl-ys">${yrs.map(x => { const k = dn(x) - dn(t); return `<div><span>${x.getFullYear()}년</span><b>${x.getMonth() + 1}월 ${x.getDate()}일 (${DN[x.getDay()]})<em>${k < 0 ? '지남' : ddTxt(k)}</em></b></div>`; }).join('')}</div>` : ''}
${s ? `<div class="cl-bt"><button class="s" data-cv="mkdd">D-day로 저장</button><button class="p" data-cv="mkev">일정으로 넣기</button></div>` : ''}`;
    } else if (v.t === 'sl') {
      const s = pd(v.sd), L = s ? toLun(s) : null;
      body = `<div class="cl-big"><div class="f"><span>양력</span></div><input type="date" data-cv="sd" value="${esc(v.sd)}" min="1900-01-31" max="2050-12-31">
<div class="cl-ar"><i>${SV('<path d="M12 5v14M6 13l6 6 6-6"/>')}</i></div>
<div class="cl-rs"><div class="lb">음력</div>${L ? `<b>${fmtL(L, true)}</b><div class="cl-tg"><span>${gz(L.y)}년</span><span>${tti(L.y)}띠</span><span>${L.lp ? '윤달' : '평달'} · ${L.n}일까지</span>${son(L) ? '<span>손 없는 날</span>' : ''}${s ? `<span>${DN[s.getDay()]}요일</span>` : ''}</div>` : '<b class="no">이 범위는 바꿀 수 없어요 (1900~2050년)</b>'}</div></div>
${L && !L.lp ? (() => { const ys = []; for (let y = t.getFullYear(); y <= t.getFullYear() + 2; y++) { const x = toSol(y, L.m, Math.min(L.d, lunLen(y, L.m, false)), false); if (x) ys.push(x); } return ys.length ? `<div class="cl-sec"><span>해마다 음력 ${L.m}월 ${L.d}일은 (음력 생일 · 제사)</span></div><div class="cl-ys">${ys.map(x => { const k = dn(x) - dn(t); return `<div><span>${x.getFullYear()}년</span><b>${x.getMonth() + 1}월 ${x.getDate()}일 (${DN[x.getDay()]})<em>${k < 0 ? '지남' : ddTxt(k)}</em></b></div>`; }).join('')}</div>` : ''; })() : ''}
${L ? `<div class="cl-bt"><button class="p" data-cv="mkev2">음력 매년 일정으로 넣기</button></div>` : ''}`;
    } else {
      const b = pd(v.bd), n = parseInt(v.n, 10), r = b && isFinite(n) ? addD(b, n) : null, r1 = b && isFinite(n) ? addD(b, n - 1) : null;
      const a = pd(v.ad), z = pd(v.bd2), gap = a && z ? dn(z) - dn(a) : null;
      body = `<div class="cl-big"><div class="f"><span>며칠 뒤 · 며칠 전</span></div><input type="date" data-cv="bd" value="${esc(v.bd)}">
<div class="cl-ch" style="justify-content:center">${['-30', '30', '50', '100', '200', '365', '1000'].map(k => `<button data-cn="${k}" class="${v.n === k ? 'on' : ''}">${k.startsWith('-') ? `${k.slice(1)}일 전` : k === '365' ? '1년' : k + '일'}</button>`).join('')}</div>
<div class="cl-ip" style="grid-template-columns:1fr;margin-top:8px"><label>며칠 (빼려면 −)<input type="number" inputmode="numeric" data-cv="n" value="${esc(v.n)}"></label></div>
<div class="cl-rs" style="margin-top:12px">${r ? `<div class="lb">${Math.abs(n)}일 ${n < 0 ? '전' : '뒤'}</div><b>${fmtD(r, true)}</b><div class="cl-tg">${n > 0 ? `<span>첫날을 1일로 세면 ${r1.getMonth() + 1}.${r1.getDate()} (${DN[r1.getDay()]})</span>` : ''}${toLun(r) ? `<span>음력 ${fmtL(toLun(r))}</span>` : ''}</div>` : '<b class="no">날짜와 날 수를 넣어 주세요</b>'}</div></div>
<div class="cl-big" style="margin-top:12px"><div class="f"><span>두 날 사이</span></div><div class="cl-ip" style="grid-template-columns:1fr 1fr"><label>처음<input type="date" data-cv="ad" value="${esc(v.ad)}"></label><label>끝<input type="date" data-cv="bd2" value="${esc(v.bd2)}"></label></div>
<div class="cl-rs" style="margin-top:12px">${gap != null ? `<b>${Math.abs(gap).toLocaleString('ko-KR')}일 ${gap < 0 ? '전' : '차이'}</b><div class="cl-tg"><span>첫날 포함 ${(Math.abs(gap) + 1).toLocaleString('ko-KR')}일째</span><span>${Math.floor(Math.abs(gap) / 7)}주 ${Math.abs(gap) % 7}일</span>${Math.abs(gap) >= 30 ? `<span>약 ${(Math.abs(gap) / 30.44).toFixed(1)}개월</span>` : ''}</div>` : '<b class="no">두 날을 골라 주세요</b>'}</div></div>`;
    }
    box().innerHTML = `<div class="cl-cv"><div class="cl-hd"><button class="cl-hb" data-cl="cvx">← 달력</button><b>날짜 바꾸기</b></div>
<div class="cl-tb"><button data-ct="ls" class="${v.t === 'ls' ? 'on' : ''}">음력 → 양력</button><button data-ct="sl" class="${v.t === 'sl' ? 'on' : ''}">양력 → 음력</button><button data-ct="dc" class="${v.t === 'dc' ? 'on' : ''}">날짜 셈</button></div>${body}</div>`;
  }

  /* ---------- 누르기 ---------- */
  function onClick(e) {
    const T = e.target;
    const cd = T.closest('[data-cd]'); if (cd) { const d = pd(cd.dataset.cd); if (S.sel && dn(S.sel) === dn(d) && !S.ed) { edOpen(null, d); return; } S.sel = d; if (d.getMonth() !== S.ym.getMonth()) S.ym = new Date(d.getFullYear(), d.getMonth(), 1); paintCal(); return; }
    const ev = T.closest('[data-ev]'); if (ev) { edOpen(ev.dataset.ev); return; }
    const mm = T.closest('[data-mm]'); if (mm) { K.memoEdit(mm.dataset.mm); return; }
    const ct = T.closest('[data-ct]'); if (ct) { S.cv.t = ct.dataset.ct; paintCv(); return; }
    const cn = T.closest('[data-cn]'); if (cn) { S.cv.n = cn.dataset.cn; paintCv(); return; }
    const cr = T.closest('[data-cr]'); if (cr && S.ed) { edRead(); S.ed.rep = cr.dataset.cr; S.ed.msg = ''; paintEd(); return; }
    const ca = T.closest('[data-ca]'); if (ca && S.ed) { edRead(); S.ed.al = +ca.dataset.ca; S.ed.msg = ''; paintEd(); return; }
    const cc = T.closest('[data-cc]'); if (cc && S.ed) { edRead(); S.ed.c = +cc.dataset.cc; paintEd(); return; }
    const ce = T.closest('[data-ce]');
    if (ce && S.ed) {
      const k = ce.dataset.ce;
      if (k === 'x') edClose();
      else if (k === 'sol' || k === 'lun') { edRead(); const sd = edDate() || S.ed.sd; S.ed.lun = k === 'lun'; const L = toLun(sd); S.ed.sd = sd; if (L) { S.ed.ly = L.y; S.ed.lm = L.m; S.ed.ld = L.d; S.ed.lp = L.lp; } if (S.ed.lun && S.ed.rep === 'm') S.ed.rep = 'y'; paintEd(); }
      else if (k === 'dd') { edRead(); S.ed.dd = !S.ed.dd; paintEd(); }
      else if (k === 'al') alPop(); /* (1210-611) */
      else if (k === 'save') edSave();
      else if (k === 'del') edDel();
      return;
    }
    if (T.classList && T.classList.contains('cl-dim')) { edClose(); return; }
    const cv = T.closest('[data-cv]');
    if (cv && (cv.dataset.cv === 'mkev' || cv.dataset.cv === 'mkdd' || cv.dataset.cv === 'mkev2')) {
      const v = S.cv; let ly, lm, ld, lp;
      if (cv.dataset.cv === 'mkev2') { const L = toLun(pd(v.sd)); if (!L) return; ly = L.y; lm = L.m; ld = L.d; lp = L.lp; }
      else { ly = v.ly; lm = v.lm; ld = v.ld; lp = !!(v.lp && lunLeap(v.ly) === v.lm); }
      const t = day0(), nxt = (() => { for (let y = t.getFullYear(); y <= t.getFullYear() + 1; y++) { const x = toSol(y, lm, Math.min(ld, lunLen(y, lm, false)), false); if (x && dn(x) >= dn(t)) return [y, x]; } return null; })();
      S.v = 'cal'; paintCal();
      const sd = toSol(ly, lm, Math.min(ld, lunLen(ly, lm, lp)), lp);
      const base = nxt ? nxt[1] : sd || t, L = toLun(base);
      S.ed = { id: null, t: '', b: '', lun: true, sd: base, ly: L ? L.y : ly, lm, ld, lp: false, allDay: true, tm: 540, rep: 'y', al: cv.dataset.cv === 'mkdd' ? -1 : 1440, ao: cv.dataset.cv !== 'mkdd', ar: null, dd: true, c: 2, msg: '' };
      paintEd(true); return;
    }
    const b = T.closest('[data-cl]'); if (!b) return;
    const a = b.dataset.cl;
    if (a === 'back') K.back();
    else if (a === 'seg-all') K.memoTab('all');
    else if (a === 'seg-al') K.memoTab('al');
    else if (a === 'prev' || a === 'next') { S.ym = new Date(S.ym.getFullYear(), S.ym.getMonth() + (a === 'next' ? 1 : -1), 1); paintCal(); }
    else if (a === 'today') { S.sel = day0(); S.ym = new Date(S.sel.getFullYear(), S.sel.getMonth(), 1); paintCal(); }
    else if (a === 'new') edOpen(null, S.sel);
    else if (a === 'cv') { S.v = 'cv'; paintCv(); window.scrollTo(0, 0); }
    else if (a === 'cvx') { S.v = 'cal'; paintCal(); window.scrollTo(0, 0); }
  }
  function onInput(e) {
    const T = e.target;
    if (S.ed && T.dataset.ce) {
      const k = T.dataset.ce, e2 = S.ed;
      if (k === 't' || k === 'b') { e2[k] = T.value; return; }
      edRead();
      if (k === 'sd') { const d = pd(T.value); if (d) e2.sd = d; }
      else if (k === 'ly') { e2.ly = +T.value; if (e2.lp && lunLeap(e2.ly) !== e2.lm) e2.lp = false; }
      else if (k === 'lm') { e2.lp = /L$/.test(T.value); e2.lm = parseInt(T.value, 10); }
      else if (k === 'ld') e2.ld = +T.value;
      else if (k === 'all') { e2.allDay = T.checked; if (!e2.ar) { e2.al = e2.allDay ? 0 : 10; } }
      else if (k === 'tm') { const [h, m] = T.value.split(':').map(Number); if (isFinite(h)) e2.tm = h * 60 + (m || 0); alRow(); return; } /* (1210-612) 시각을 바꾸면 알람 줄만 다시 씀 */
      e2.msg = ''; paintEd(); return;
    }
    const k = T.dataset.cv; if (!k) return;
    const v = S.cv;
    if (k === 'ly' || k === 'lm' || k === 'ld') { v[k] = +T.value; if (k !== 'ld' && !(lunLeap(v.ly) === v.lm)) v.lp = false; }
    else if (k === 'lp') v.lp = T.checked;
    else if (k === 'n') { v.n = T.value; if (e.type === 'input') { clearTimeout(S.nt); S.nt = setTimeout(paintCvKeep, 350); return; } }
    else v[k] = T.value;
    paintCv();
  }
  function paintCvKeep() { const a = document.activeElement, k = a && a.dataset && a.dataset.cv; paintCv(); if (k) { const x = box().querySelector(`[data-cv="${k}"]`); if (x) { x.focus(); try { x.setSelectionRange(x.value.length, x.value.length); } catch {} } } }
  // 달력 밀어서 다음 달 · 지난달
  function onDown(e) { const g = e.target.closest('#clGd'); if (!g) { S.sw = null; return; } S.sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; }
  function onUp(e) {
    const s = S.sw; S.sw = null; if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { S.ym = new Date(S.ym.getFullYear(), S.ym.getMonth() + (dx < 0 ? 1 : -1), 1); S.swT = Date.now(); paintCal(); }
  }
  let bound = false;
  function bind() {
    if (bound) return; bound = true; const B = box();
    B.addEventListener('click', e => { if (Date.now() - (S.swT || 0) < 350) return; onClick(e); });
    B.addEventListener('change', onInput); B.addEventListener('input', e => { if (e.target.dataset.cv === 'n' || e.target.dataset.ce === 't' || e.target.dataset.ce === 'b') onInput(e); });
    B.addEventListener('pointerdown', onDown); B.addEventListener('pointerup', onUp); B.addEventListener('pointercancel', () => { S.sw = null; });
  }

  window.calUI = {
    show(id) { css(); bind(); if (id) { S.v = 'cal'; paintCal(); edOpen(id); return; } if (S.v === 'cv') paintCv(); else { S.v = 'cal'; const t = day0(); if (!S.sel || S.selDay !== dn(t)) { S.sel = t; S.ym = new Date(t.getFullYear(), t.getMonth(), 1); S.selDay = dn(t); } paintCal(); } },
    paint() { if (S.v === 'cal' && !S.ed && box() && !box().hidden) paintCal(); },
    back() { if (S.ed) { edClose(); return true; } if (S.v === 'cv') { S.v = 'cal'; paintCal(); return true; } return false; },
    rearm, toLun, toSol, gz, tti,
    tag(c) { const d = pd(c && c.d); if (!d) return ''; return `${Array.isArray(c.lu) ? `음력 ${c.lu[2] ? '윤' : ''}${c.lu[0]}.${c.lu[1]}` : `${d.getMonth() + 1}/${d.getDate()}`}${c.rep ? ' ' + repTxt(c) : ''}`; }
  };
})();
