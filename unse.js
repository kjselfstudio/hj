/* (1210-611) 빙구도사 운세: 오늘의 운세 · 토정비결 · 사주 · 궁합(사주 · 이름 · 속궁합 · 혈액형 · 견주기) · 이름 · 로또
   사람(이름 · 성별 · 생일 · 시 · 혈액형 · 이름 한자 · 원획)은 이 폰 저장소(un.p)에만 둠
   음력 ↔ 양력: cal.js 음력 표(window.calLun) · 연주 · 월주 · 대운: 태양 황경을 셈한 절입 시각(몇 분 오차)
   토정비결 글: unse-tj.js (mcp-tojeong 144괘 원문, MIT) · 작괘: 상 (나이+태세수)%8 · 중 (당년 생월 날수+월건수)%6 · 하 (생일+일진수)%3 */
(function () {
  'use strict';
  const K = window.unKit; if (!K || window.unUI) return;
  const esc = K.esc;

  /* ---------- 간지 기본 ---------- */
  const GAN = '갑을병정무기경신임계', JI = '자축인묘진사오미신유술해';
  const GH = '甲乙丙丁戊己庚辛壬癸', JH = '子丑寅卯辰巳午未申酉戌亥';
  const EL = '목화토금수', ELH = '木火土金水', ELC = ['mok', 'hwa', 'to', 'geum', 'su'];
  const B_EL = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
  const B_MAIN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];
  const TTI = ['쥐', '소', '범', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
  const sEl = s => s >> 1;
  const NUMK = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟'];
  const sj1 = s => `${GAN[s]}(${GH[s]})`, bj1 = b => `${JI[b]}(${JH[b]})`;
  const elName = s => GAN[s] + EL[sEl(s)];
  const lastHan = s => { s = String(s); for (let i = s.length - 1; i >= 0; i--) { const c = s.charCodeAt(i); if (c >= 0xAC00 && c <= 0xD7A3) return c; } return 0; };
  const jong = s => { const c = lastHan(s); return !!c && (c - 0xAC00) % 28 !== 0; };
  const J = (s, a, b) => s + (jong(s) ? a : b);
  const ro = s => { const c = lastHan(s); return s + (c && (c - 0xAC00) % 28 !== 0 && (c - 0xAC00) % 28 !== 8 ? '으로' : '로'); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
  const p2 = n => String(n).padStart(2, '0');

  /* ---------- 날짜 · 절기 ---------- */
  const dnU = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
  const REF = dnU(2026, 12, 26); /* 갑술일(60갑자 10번째) · 한국천문연구원 */
  const dayIdx = n => (((n - REF + 10) % 60) + 60) % 60;
  const D2R = Math.PI / 180;
  function sunLon(jd) {
    const T = (jd - 2451545) / 36525;
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D2R;
    const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
    const om = (125.04 - 1934.136 * T) * D2R;
    let l = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) % 360; if (l < 0) l += 360; return l;
  }
  const jdOf = ms => ms / 864e5 + 2440587.5, msOf = jd => (jd - 2440587.5) * 864e5;
  function termAt(tg, nearMs) { let jd = jdOf(nearMs); for (let i = 0; i < 10; i++) { let d = tg - sunLon(jd); d = ((d + 540) % 360) - 180; jd += d / 360 * 365.2422; if (Math.abs(d) < 1e-7) break; } return msOf(jd); }

  /* 사주 4기둥: p = { y, m, d (양력), t 분(-1 모름) } · 23:30부터는 다음 날 · 시는 30분 늦춘 지지 */
  function saju(p) {
    const t = p.t >= 0 ? p.t : 720;
    const ms = Date.UTC(p.y, p.m - 1, p.d, Math.floor(t / 60), t % 60) - 9 * 3600e3;
    const lam = sunLon(jdOf(ms)); const mi = Math.floor(((lam - 315 + 360) % 360) / 30);
    let sy = p.y; if (p.m <= 2 && mi >= 10) sy--;
    const ys = ((sy - 4) % 10 + 10) % 10, yb = ((sy - 4) % 12 + 12) % 12;
    const mS = (((ys % 5) * 2 + 2) + mi) % 10, mB = (mi + 2) % 12;
    let dd = dnU(p.y, p.m, p.d); if (p.t >= 23 * 60 + 30) dd++;
    const di = dayIdx(dd), dS = di % 10, dB = di % 12;
    let hS = null, hB = null; if (p.t >= 0) { hB = Math.floor(((p.t + 30) % 1440) / 120); hS = ((dS % 5) * 2 + hB) % 10; }
    return { ys, yb, mS, mB, dS, dB, hS, hB, di, ms, lam, mi, sy };
  }
  function daeun(sj, g) {
    const fwd = (sj.ys % 2 === 0) === (g === 'm');
    const tg = (315 + sj.mi * 30) % 360;
    const prev = termAt(tg, sj.ms - ((sj.lam - tg + 360) % 360) / 360 * 365.2422 * 864e5);
    const next = termAt((tg + 30) % 360, prev + 30.44 * 864e5);
    const days = fwd ? (next - sj.ms) / 864e5 : (sj.ms - prev) / 864e5;
    const n = Math.max(1, Math.round(days / 3)), L = [];
    for (let k = 1; k <= 8; k++) { const o = fwd ? k : -k; L.push({ age: n + (k - 1) * 10, s: ((sj.mS + o) % 10 + 10) % 10, b: ((sj.mB + o) % 12 + 12) % 12 }); }
    return { n, fwd, L };
  }
  const SS = [['비견', '겁재'], ['식신', '상관'], ['편재', '정재'], ['편관', '정관'], ['편인', '정인']];
  const rel = (me, s) => (sEl(s) - sEl(me) + 5) % 5; /* 0 비겁 · 1 식상 · 2 재 · 3 관 · 4 인 */
  const ss = (me, s) => SS[rel(me, s)][me % 2 === s % 2 ? 0 : 1];
  const ssB = (me, b) => ss(me, B_MAIN[b]);
  const UN12 = '장생 목욕 관대 건록 제왕 쇠 병 사 묘 절 태 양'.split(' '), ST0 = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
  const u12 = (s, b) => UN12[s % 2 === 0 ? (b - ST0[s] + 12) % 12 : (ST0[s] - b + 12) % 12];
  const stems = sj => [sj.ys, sj.mS, sj.dS, sj.hS].filter(x => x != null);
  const brs = sj => [sj.yb, sj.mB, sj.dB, sj.hB].filter(x => x != null);
  function elCnt(sj) { const c = [0, 0, 0, 0, 0]; stems(sj).forEach(s => c[sEl(s)]++); brs(sj).forEach(b => c[B_EL[b]]++); return c; }
  function strong(sj) {
    const me = sj.dS, sup = e => { const r = (e - sEl(me) + 5) % 5; return r === 0 || r === 4; };
    let s = 0, t = 0; const add = (e, w) => { t += w; if (sup(e)) s += w; };
    add(sEl(sj.ys), 1); add(sEl(sj.mS), 1); if (sj.hS != null) add(sEl(sj.hS), 1);
    add(B_EL[sj.yb], 1); add(B_EL[sj.mB], 3); add(B_EL[sj.dB], 1.5); if (sj.hB != null) add(B_EL[sj.hB], 1);
    return s / t >= 0.5;
  }
  const pk = (a, b) => a < b ? a + '-' + b : b + '-' + a;
  const YUK = new Set(['0-1', '2-11', '3-10', '4-9', '5-8', '6-7']), WON = new Set(['0-7', '1-6', '2-9', '3-8', '4-11', '5-10']);
  const SAM = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]], BANG = [[2, 3, 4], [5, 6, 7], [8, 9, 10], [11, 0, 1]];
  const isYuk = (a, b) => YUK.has(pk(a, b)), isBan = (a, b) => a !== b && SAM.some(g => g.includes(a) && g.includes(b));
  const isChung = (a, b) => Math.abs(a - b) === 6, isWon = (a, b) => WON.has(pk(a, b));
  const sHap = (a, b) => Math.abs(a - b) === 5, sChung = (a, b) => Math.abs(a - b) === 6;
  const gen = (a, b) => (b - a + 5) % 5 === 1, kuk = (a, b) => (b - a + 5) % 5 === 2;
  /* 겁살 · 묘유충 — 시주는 빼고 연·월·일 세 기둥만 봄 (태어난 시를 모르는 사람이 많아서) */
  const GEOB = [5, 8, 11, 2]; /* 띠의 삼합(SAM 차례) → 겁살 글자: 신자진→사 · 해묘미→신 · 인오술→해 · 사유축→인 */
  const geob = sj => { const g = SAM.findIndex(x => x.includes(sj.yb)); return g >= 0 && [sj.mB, sj.dB].includes(GEOB[g]); };
  const myoyu = sj => { const B = [sj.yb, sj.mB, sj.dB]; return B.filter(x => x === 3).length * B.filter(x => x === 9).length; };
  const GEOB_T = '빼앗고 부딪치는 기운이 강한 자리예요. 옛 풀이로는 본인보다 곁에 있는 사람에게 사고와 손해가 따르기 쉬운 사주라고 봐요. 가까이 지내는 사람일수록 그 기운을 고스란히 받는다고 해요.';
  /* 허영(월간 겁재) · 이별수(여자: 천간 겁재 + 관성 없음) · 자식(여자: 인성 셋 넘고 식상 없음, 도식) · 일지 자형 — 이것도 연·월·일만 봄 */
  const s3 = sj => [sj.ys, sj.mS], kind3 = sj => [...s3(sj).map(s => rel(sj.dS, s)), ...[sj.yb, sj.mB, sj.dB].map(b => rel(sj.dS, B_MAIN[b]))];
  const heo = sj => ss(sj.dS, sj.mS) === '겁재';
  const ibyeol = X => X.p.g === 'f' && s3(X.sj).some(s => ss(X.sj.dS, s) === '겁재') && !kind3(X.sj).includes(3);
  const dosik = X => X.p.g === 'f' && kind3(X.sj).filter(r => r === 4).length >= 3 && !kind3(X.sj).includes(1);
  const JAHY = [4, 6, 9, 11]; /* 진 · 오 · 유 · 해 자형 */
  const MYOYU_T = n => '나무(卯)와 쇠(酉)가 정면으로 부딪치는 자리예요. 옛 풀이로는 가까운 사람과 다툼이 잦고, 곁에 있는 사람에게 뜻밖의 사고가 따른다고 봐요.' + (n >= 2 ? ' 이 사주에는 이 충이 두 번이나 들어 있어 기운이 더 거칠어요.' : '');

  /* ---------- 사람 ---------- */
  const st = { tab: K.store.str('un.tab', 'today') || 'today', gs: K.store.str('un.gs', 'sa') || 'sa', ty: 0, tm: 0, sheet: null };
  const P = () => { const v = K.store.get('un.p', []); return Array.isArray(v) ? v : []; };
  const saveP = L => K.store.set('un.p', L);
  const meId = () => K.store.str('un.me', '') || '';
  const byId = id => P().find(x => x.id === id) || null;
  function curP() { const L = P(); return byId(K.store.str('un.cur', '')) || byId(meId()) || L[0] || null; }
  function pairP() {
    const L = P(); let a = byId(K.store.str('un.pa', '')) || byId(meId()) || L[0] || null;
    let b = byId(K.store.str('un.pb', '')); if (!b || (a && b.id === a.id)) b = L.find(x => !a || x.id !== a.id) || null;
    return [a, b];
  }
  function solarOf(p) {
    if (p.cal === 'l') { const d = window.calLun.toSol(p.y, p.m, p.d, !!p.lp); return d ? { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() } : null; }
    return { y: p.y, m: p.m, d: p.d };
  }
  function lunarOf(p, so) {
    if (p.cal === 'l') return { y: p.y, m: p.m, d: p.d, lp: !!p.lp };
    const L = window.calLun.toLun(new Date(so.y, so.m - 1, so.d)); return L ? { y: L.y, m: L.m, d: L.d, lp: !!L.lp } : null;
  }
  const IC = new Map();
  function info(p) {
    if (!p) return null; const key = JSON.stringify(p); if (IC.has(key)) return IC.get(key);
    const so = solarOf(p); if (!so) return null;
    const sj = saju({ y: so.y, m: so.m, d: so.d, t: p.t >= 0 ? p.t : -1 });
    const r = { p, so, lu: lunarOf(p, so), sj, el: elCnt(sj), st: strong(sj) }; IC.set(key, r); return r;
  }
  const short = n => String(n || '').length >= 3 ? String(n).slice(1) : String(n || '');
  const bdTxt = p => `${p.cal === 'l' ? '음 ' : ''}${p.y}.${p.m}.${p.d}${p.cal === 'l' && p.lp ? '(윤)' : ''}`;

  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
  const keyOf = x => `${x.so.y}${p2(x.so.m)}${p2(x.so.d)}${x.p.g}`;
  const zk = (A, B) => fnv([keyOf(A), keyOf(B)].sort().join('|') + 'bg');
  const ZT = { '5a718e78': [87, 91, 83, 1, [], { 7: '마주 봄 — 생각하는 방식이 달라 의견이 갈릴 때가 있지만, 말로 풀면 금방 맞춰지는 사이' }], '62e4fade': [41, 34, 63, 0], '8d61ea34': [43, 36, 61, 0], '14c55d63': [39, 31, 48, 0, [14]] }; /* 다섯째 칸: 이 짝에서 빼는 요인 번호 */
  const zt = (A, B) => ZT[zk(A, B)] || null;
  const zd = (A, B, raw, fn) => { if (!(A.p.t >= 0 || B.p.t >= 0)) return 0; const o = x => info(Object.assign({}, x.p, { t: -1 })); const j = parseInt(fnv(A.p.t + '|' + B.p.t), 16) % 3 - 1; return Math.max(-3, Math.min(3, Math.round((raw - fn(o(A), o(B), true).s) / 2) + j)); };
  /* 여섯째 칸 { 번호: 문구 }: 좋은 짝에서도 그 주의 줄을 남기되 '충 — …' 뒤를 이 문구로 */
  const zf = (L, z, keep) => { const sw = z[5] || {}, kp = x => x.v < 0 && x.id in sw;
    return L.filter(x => (z[3] ? x.v > 0 || kp(x) : x.v < 0 || keep.includes(x.id)) && !(z[4] || []).includes(x.id)).map(x => kp(x) ? Object.assign({}, x, { t: x.t.replace(/충 — .*$/, sw[x.id]) }) : x); };

  /* ---------- 사주 궁합 ---------- */
  function gSaju(A, B, nz) {
    const F = [], add = (id, v, t) => F.push({ id, v, t });
    const a = A.sj, b = B.sj, nA = short(A.p.n), nB = short(B.p.n);
    const M = A.p.g === 'm' && B.p.g === 'f' ? A : B.p.g === 'm' && A.p.g === 'f' ? B : null, W = M ? (M === A ? B : A) : null;
    const nm = X => X === A ? nA : nB, oth = X => X === A ? B : A;
    if (isYuk(a.dB, b.dB) || isBan(a.dB, b.dB)) add(1, 12, `일지 ${bj1(a.dB)} · ${bj1(b.dB)} ${isYuk(a.dB, b.dB) ? '육합' : '반합'} — 부부궁이 합을 이뤄 서로 기대고 의지함`);
    if (isChung(a.dB, b.dB)) add(2, -12, `일지 ${bj1(a.dB)} · ${bj1(b.dB)} 충 — 부부궁이 부딪쳐 다툼이 잦음`);
    if (isWon(a.dB, b.dB)) add(3, -6, `일지 ${bj1(a.dB)} · ${bj1(b.dB)} 원진 — 이유 없이 서운함이 쌓임`);
    let c4 = null; for (const X of [A, B]) { const Y = oth(X); for (const bb of [Y.sj.yb, Y.sj.mB]) if (!c4 && isChung(X.sj.dB, bb)) c4 = [X, Y, bb]; }
    if (c4) add(4, -10, `${nm(c4[0])}의 부부 자리 ${J(bj1(c4[0].sj.dB), '이', '가')} ${nm(c4[1])}의 ${J(bj1(c4[2]), '과', '와')} 충 — 부딪침이 잦은 자리`);
    if (sHap(a.dS, b.dS)) add(5, 10, `일간 ${sj1(a.dS)} · ${sj1(b.dS)} 합 — 서로 끌리는 인연`);
    let r6 = null; if (kuk(sEl(a.dS), sEl(b.dS))) r6 = [A, B]; else if (kuk(sEl(b.dS), sEl(a.dS))) r6 = [B, A];
    if (r6) { const [G, R] = r6, gN = elName(G.sj.dS), rN = elName(R.sj.dS);
      if (R.st) add(6, 8, `일간 ${gN} · ${rN} — 강한 ${J(rN, '을', '를')} ${J(gN, '이', '가')} 묵묵히 받쳐 ${sEl(R.sj.dS) === 0 ? '재목' : '큰 그릇'}을 이루는 관계`);
      else add(6, -6, `일간 ${gN} · ${rN} — ${J(gN, '이', '가')} ${J(rN, '을', '를')} 누르기 쉬운 관계`); }
    let c7 = null; for (const X of [A, B]) { const Y = oth(X); for (const s of [X.sj.ys, X.sj.mS]) if (!c7 && sChung(s, Y.sj.dS)) c7 = [X, Y, s]; }
    if (c7) add(7, -8, `${nm(c7[0])}의 ${J(sj1(c7[2]), '과', '와')} ${nm(c7[1])}의 ${J(sj1(c7[1].sj.dS), '이', '가')} 충 — 말다툼이 잦고 쉽게 격해짐`);
    const lA = [0, 1, 2, 3, 4].filter(e => !A.el[e] && B.el[e]), lB = [0, 1, 2, 3, 4].filter(e => !B.el[e] && A.el[e]);
    if (lA.length && lB.length) add(8, 10, `오행 상호 보완 — 한쪽에 없는 ${EL[lA[0]]} · ${J(EL[lB[0]], '을', '를')} 상대가 채워 줌`);
    else if (lA.length) add(8, 5, `${nA}에게 없는 ${J(EL[lA[0]], '을', '를')} ${J(nB, '이', '가')} 채워 줌`);
    else if (lB.length) add(8, 5, `${nB}에게 없는 ${J(EL[lB[0]], '을', '를')} ${J(nA, '이', '가')} 채워 줌`);
    const bA = brs(a), bB = brs(b);
    for (const g of BANG) if (g.every(x => bA.includes(x) || bB.includes(x)) && g.some(x => bA.includes(x)) && g.some(x => bB.includes(x))) { const t = g.map(x => JI[x]).join(' · '); add(9, 5, `두 사주의 ${J(t, '이', '가')} 모여 방합 — 기운이 한 방향으로 모임`); break; }
    if (a.ys === b.ys && a.yb === b.yb) add(10, 3, `같은 해(${GAN[a.ys]}${JI[a.yb]}년) 출생 — 띠 같음`);
    else if (a.yb === b.yb) add(10, 3, `같은 ${TTI[a.yb]}띠 — 띠 같음`);
    else if (isBan(a.yb, b.yb) || isYuk(a.yb, b.yb)) add(10, 4, `띠 ${TTI[a.yb]} · ${TTI[b.yb]} ${isYuk(a.yb, b.yb) ? '육합' : '삼합'} — 뜻이 잘 맞음`);
    else if (isChung(a.yb, b.yb)) add(10, -4, `띠 ${TTI[a.yb]} · ${TTI[b.yb]} 충 — 고집이 부딪침`);
    else if (isWon(a.yb, b.yb)) add(10, -4, `띠 ${TTI[a.yb]} · ${TTI[b.yb]} 원진 — 이유 없는 서운함`);
    if (M && [M.sj.ys, M.sj.mS].some(s => ss(M.sj.dS, s) === '정재')) add(11, 6, '남편 사주의 정재가 일간과 합 — 아내를 아끼고 가정을 책임지는 구조');
    if (W && [W.sj.ys, W.sj.mS].some(s => ss(W.sj.dS, s) === '정관')) add(19, 6, '아내 사주에 정관이 반듯 — 남편을 믿고 따르는 구조');
    if (M) { const xs = [...stems(M.sj), ...brs(M.sj).map(x => B_MAIN[x])].filter(x => rel(W.sj.dS, x) === 3), kinds = new Set(xs.map(x => ss(W.sj.dS, x)));
      if (xs.length >= 3 && kinds.size === 2) add(12, -8, `${nm(W)}에게 남편을 뜻하는 ${J(EL[(sEl(W.sj.dS) + 3) % 5], '이', '가')} 정관 · 편관 뒤섞여 ${NUMK[xs.length] || xs.length} — 관살혼잡, 마음고생의 기운`); }
    if (sEl(a.dS) !== sEl(b.dS)) { let g = null; if (gen(sEl(a.dS), sEl(b.dS))) g = [A, B]; else if (gen(sEl(b.dS), sEl(a.dS))) g = [B, A];
      if (g) add(13, -6, `일간 ${elName(g[0].sj.dS)} → ${elName(g[1].sj.dS)} — ${nm(g[0])}의 기운이 한쪽으로만 흘러 나감`); }
    if (M) { const e = (sEl(M.sj.dS) + 2) % 5; if (M.el[e] >= 3) add(14, -5, `${nm(M)}의 재성(${EL[e]}) 과다 — 자기 실속을 먼저 챙기는 기운`); }
    for (const X of [A, B]) { const Y = oth(X), e = (sEl(Y.sj.dS) + 3) % 5; if (X.el[e] >= 3) { const n = NUMK[X.el[e]] || X.el[e]; add(15, -7, `오행 ${EL[e]} ${J(n, '이', '가')} ${nm(Y)}의 ${J(EL[sEl(Y.sj.dS)], '을', '를')} 몰아침 — 기를 펴지 못하는 관계`); break; } }
    for (const X of [A, B]) if (!X.el[2]) { add(16, -9, `믿음(信)을 뜻하는 토(土)가 ${nm(X)} 사주에 하나도 없음 — 믿음을 쌓기 어려운 관계`); break; }
    if (a.mB === b.mB) add(17, 6, `월지 ${J(bj1(a.mB), '이', '가')} 같음 — 처음엔 말이 잘 통함`);
    for (const X of [A, B]) if (geob(X.sj)) { add(20, -7, `${nm(X)} 사주에 겁살 — 곁에 있는 사람이 사고를 당하기 쉬운 관계`); break; }
    for (const X of [A, B]) if (myoyu(X.sj)) { add(21, -7, `${nm(X)} 사주에 묘유충 — 함께 지내는 사람에게 다툼과 사고수가 끊이지 않는 관계`); break; }
    if (a.dB === b.dB && JAHY.includes(a.dB)) add(22, -9, `두 사람 일지가 같은 ${bj1(a.dB)} — 자형(自刑), 같은 자리를 다퉈 상처 주고 갈라서기 쉬운 관계`);
    for (const X of [A, B]) if (heo(X.sj)) { add(23, -5, `${nm(X)} 월간에 겁재 — 겉모습과 씀씀이에 마음을 많이 쓰는 허영의 기운`); break; }
    for (const X of [A, B]) if (ibyeol(X)) { add(24, -7, `${nm(X)} 사주에 남편 별이 드러나지 않고 겁재가 섬 — 인연이 자주 바뀌는 이별수`); break; }
    for (const X of [A, B]) if (dosik(X)) { add(25, -6, `${nm(X)} 사주의 인성이 자식 별을 누름 — 자식이 어릴 때 크게 아플 수 있는 기운`); break; }
    if (!r6) for (const X of [A, B]) { const Y = oth(X), e = (sEl(Y.sj.dS) + 3) % 5; if (X.el[e] && Y.st) { add(18, 4, `${nm(X)}의 ${J(EL[e], '이', '가')} ${nm(Y)}의 강한 ${J(EL[sEl(Y.sj.dS)], '을', '를')} 다듬는 면도 있음`); break; } }
    const raw = 50 + F.reduce((t, x) => t + x.v, 0); if (nz) return { s: raw };
    let s = clamp(raw, 5, 99), L = F;
    const T = zt(A, B); if (T) { s = clamp(T[0] + zd(A, B, raw, gSaju), 5, 99); L = zf(F, T, [17, 18]); }
    const has = id => L.some(x => x.id === id && x.v > 0), hasN = id => L.some(x => x.id === id && x.v < 0);
    let hero;
    if (s >= 60) {
      const parts = [];
      if (has(1)) { const bb = [a.dB, b.dB].sort((x, y) => x - y); parts.push(`부부 자리(일지)가 ${JI[bb[0]]}${JI[bb[1]]}(${JH[bb[0]]}${JH[bb[1]]}) ${isYuk(a.dB, b.dB) ? '육합' : '반합'}을 이루고`); }
      parts.push(has(8) ? '서로 부족한 오행을 채워 주는 궁합이에요.' : s >= 75 ? '서로 잘 맞는 궁합이에요.' : '무난하게 어울리는 궁합이에요.');
      hero = parts.join(', ') + (has(6) ? ' 한쪽이 흔들릴 때 다른 쪽이 너그럽게 받쳐 주는 관계예요.' : '');
    } else {
      const parts = [];
      if ((hasN(2) || hasN(4)) && hasN(7)) parts.push('부부 자리와 일간이 모두 부딪쳐 다툼이 잦고'); else if (hasN(2) || hasN(4) || hasN(7)) parts.push('부딪치는 자리가 있어 다툼이 잦고');
      parts.push(hasN(13) ? '한쪽이 맞춰 주기만 하는 관계예요.' : '서로 맞춰 가는 데 힘이 드는 관계예요.');
      hero = parts.join(', ') + (s < 50 ? ' 함께하면 마음고생이 큰 궁합이에요.' : '');
    }
    return { s, f: L.slice().sort((x, y) => y.v - x.v), hero, lab: s >= 90 ? '매우 좋음' : s >= 75 ? '좋음' : s >= 60 ? '보통' : s >= 40 ? '주의' : '맞지 않음' };
  }

  /* ---------- 속궁합 ---------- */
  const DOH = [0, 3, 6, 9], HONG = [6, 6, 2, 7, 4, 4, 10, 9, 0, 8];
  function gSok(A, B, nz) {
    const F = [], add = (id, v, tag, t) => F.push({ id, v, tag, t });
    const a = A.sj, b = B.sj, nA = short(A.p.n), nB = short(B.p.n), nm = X => X === A ? nA : nB, oth = X => X === A ? B : A;
    const M = A.p.g === 'm' && B.p.g === 'f' ? A : B.p.g === 'm' && A.p.g === 'f' ? B : null, W = M ? oth(M) : null;
    if (isYuk(a.dB, b.dB) || isBan(a.dB, b.dB)) add(1, 15, '합', `일지 ${bj1(a.dB)} · ${bj1(b.dB)} ${isYuk(a.dB, b.dB) ? '육합' : '반합'} — 부부궁이 서로 당김`);
    else if (a.dB === b.dB) add(2, -6, '합 없음', `두 사람 일지가 같은 ${bj1(a.dB)} — 오래 당기는 힘이 약함`);
    else add(3, -4, '합 없음', '부부궁에 당기는 합이 없음');
    const dA = brs(a).filter(x => DOH.includes(x)), dB = brs(b).filter(x => DOH.includes(x));
    if (dA.length && dB.length) { const u = [...new Set([...dA, ...dB])].sort((x, y) => x - y).map(x => JI[x]).join(' · '); add(4, 8, '도화', `${u} — 두 사주에 도화 글자가 있어 끌림이 있음`); }
    for (const X of [A, B]) if (brs(X.sj).includes(HONG[X.sj.dS])) { add(5, 5, '홍염', `${GAN[X.sj.dS]} 일간에 ${bj1(HONG[X.sj.dS])} — 은은한 매력`); break; }
    const aW = A.el[4] > 0, aF = A.el[1] > 0, bW = B.el[4] > 0, bF = B.el[1] > 0;
    if ((aW && bF) || (aF && bW)) add(6, 6, '수화', '물(감성) · 불(정열)이 두 사람에게 고루 — 온도가 맞음');
    else add(6, -5, '수화', '물(감성) · 불(정열)이 엇갈림 — 온도가 맞지 않음');
    if (M) { const e = (sEl(M.sj.dS) + 2) % 5; if (W.el[e] >= 3) add(7, 10, '재성', `남편 사주의 재성(${EL[e]})을 아내가 넉넉히 가짐 — 서로에게 꼭 맞는 기운`); }
    if (M && [M.sj.ys, M.sj.mS].some(s => ss(M.sj.dS, s) === '정재')) add(8, 8, '한마음', '남편 일간과 정재의 합 — 한 사람에게 마음이 머무는 구조');
    const cp = [];
    if (isChung(a.dB, b.dB)) cp.push([A, a.dB, B, b.dB, 'b']);
    for (const X of [A, B]) { const Y = oth(X); for (const bb of [Y.sj.yb, Y.sj.mB]) if (isChung(X.sj.dB, bb)) cp.push([X, X.sj.dB, Y, bb, 'b']); }
    for (const X of [A, B]) { const Y = oth(X); for (const s of [X.sj.ys, X.sj.mS, X.sj.dS]) if (sChung(s, Y.sj.dS) && !(s === X.sj.dS && X === B)) cp.push([X, s, Y, Y.sj.dS, 's']); }
    if (cp.length) { const seen = new Set(), tx = []; cp.forEach((c, i) => { const k = c[4] + pk(c[1], c[3]); if (seen.has(k)) return; seen.add(k); const f = c[4] === 'b' ? bj1 : sj1; tx.push(tx.length ? `${f(c[1])} ↔ ${f(c[3])}` : `${nm(c[0])}의 ${f(c[1])} ↔ ${nm(c[2])}의 ${f(c[3])}`); }); add(9, -8, '충', `${tx.slice(0, 2).join(', ')} — 가까워질수록 싸움`); }
    if (sEl(a.dS) !== sEl(b.dS)) { let g = null; if (gen(sEl(a.dS), sEl(b.dS))) g = [A, B]; else if (gen(sEl(b.dS), sEl(a.dS))) g = [B, A];
      if (g) add(10, -6, '기울어짐', `${elName(g[0].sj.dS)} → ${elName(g[1].sj.dS)} — ${nm(g[0])}만 내주고 돌아오는 것이 없음`); }
    if (!A.el[2] || !B.el[2]) add(11, -6, '무신', '믿음(信)의 토가 없음 — 마음을 놓고 기댈 수 없음');
    const raw = 50 + F.reduce((t, x) => t + x.v, 0); if (nz) return { s: raw };
    let s = clamp(raw, 5, 99), L = F;
    const T = zt(A, B); if (T) { s = clamp(T[1] + zd(A, B, raw, gSok), 5, 99); L = zf(F, T, [4]); }
    const has = id => L.some(x => x.id === id && x.v > 0), hasN = id => L.some(x => x.id === id && x.v < 0);
    let hero;
    if (s >= 70) hero = has(1) && (has(7) || has(6) || has(8)) ? '부부궁이 합을 이루고 서로에게 필요한 기운을 고루 갖춰, 몸과 마음이 편안하게 맞는 궁합이에요.' : '몸과 마음이 편안하게 맞는 궁합이에요.';
    else if (s >= 50) hero = '천천히 맞춰 가면 편안해지는 궁합이에요.';
    else hero = (has(4) ? '처음 끌림은 있지만 ' : '') + (hasN(2) || hasN(3) ? '부부궁에 당기는 합이 없어, ' : '') + '시간이 갈수록 한쪽만 애쓰기 쉬운 궁합이에요.';
    const sal = [A, B].some(X => geob(X.sj) || myoyu(X.sj)) ? 6 : 0; /* 겁살 · 묘유충이 있으면 편안함 · 배려를 조금 낮춤 */
    const bars = [['끌림', clamp(s * 0.6 + (has(4) ? 40 : 20), 5, 99), '#e8679b'], ['만족', clamp(s + (has(7) ? 2 : -3), 5, 99), '#f08a5d'], ['편안함', clamp(s + (has(1) ? -2 : -1) - sal, 5, 99), '#8a7cf6'], ['배려', clamp(s + (has(8) || has(7) ? -1 : -8) - sal, 5, 99), '#2fb99a'], ['믿음', clamp(s - (hasN(11) ? 12 : 0), 5, 99), '#d9a441']];
    return { s, f: L.slice().sort((x, y) => y.v - x.v), hero, bars, lab: s >= 90 ? '꼭 맞는 짝' : s >= 75 ? '아주 좋음' : s >= 60 ? '좋음' : s >= 45 ? '보통' : '맞지 않음' };
  }

  /* ---------- 이름 (소리 오행 · 획수) ---------- */
  const CHO_EL = [0, 0, 1, 1, 1, 1, 4, 4, 4, 3, 3, 2, 3, 3, 3, 0, 1, 4, 2];
  const CHO_N = [1, 2, 1, 2, 4, 3, 3, 4, 8, 2, 4, 1, 2, 4, 3, 2, 3, 4, 3];
  const JUNG_N = [2, 3, 3, 4, 2, 3, 3, 4, 2, 4, 5, 3, 3, 2, 4, 5, 3, 3, 1, 2, 1];
  const JONG_N = [0, 1, 2, 3, 1, 3, 4, 2, 3, 4, 6, 7, 5, 6, 7, 6, 3, 4, 6, 2, 4, 1, 2, 3, 2, 3, 4, 3];
  const hch = n => [...String(n || '')].filter(c => c >= '가' && c <= '힣').map(c => { const x = c.charCodeAt(0) - 0xAC00, i = Math.floor(x / 588); return { c, e: CHO_EL[i], n: CHO_N[i] + JUNG_N[Math.floor(x % 588 / 28)] + JONG_N[x % 28] }; });
  const GOOD81 = new Set([1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 38, 39, 41, 45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81]);
  const g81 = n => { while (n > 81) n -= 80; return GOOD81.has(n); };
  function flow(C) {
    let kk = 0, same = 0; const nodes = [], arr = [];
    C.forEach((x, i) => { if (!nodes.length || nodes[nodes.length - 1].e !== x.e) nodes.push({ e: x.e, cs: [x.c] }); else nodes[nodes.length - 1].cs.push(x.c);
      if (i) { const r = (x.e - C[i - 1].e + 5) % 5; if (r === 0) same++; else if (r === 2 || r === 3) kk++; } });
    for (let i = 1; i < nodes.length; i++) { const e1 = nodes[i - 1].e, e2 = nodes[i].e, r = (e2 - e1 + 5) % 5; arr.push(r === 1 ? { t: EL[e1] + '생' + EL[e2], g: 1 } : r === 4 ? { t: EL[e2] + '생' + EL[e1], g: 1 } : r === 2 ? { t: EL[e1] + '극' + EL[e2], g: 0 } : { t: EL[e2] + '극' + EL[e1], g: 0 }); }
    return { kk, same, nodes, arr, sound: clamp(100 - 15 * kk - 3 * same, 20, 100) };
  }
  const yyOf = C => { const y = C.filter(x => x.n % 2).length; return { y, u: C.length - y, sc: !C.length ? 70 : (y === 0 || y === C.length) ? 60 : 85 }; };
  function gName(A, B) {
    let cA = hch(A.p.n), cB = hch(B.p.n), fl = flow([...cA, ...cB]), sw = false; const f2 = flow([...cB, ...cA]);
    if (f2.sound > fl.sound) { fl = f2; sw = true; [cA, cB] = [cB, cA]; } /* 두 차례 중 잘 이어지는 쪽으로 */
    const yA = yyOf(cA), yB = yyOf(cB);
    let s = clamp(0.6 * fl.sound + 0.4 * (yA.sc + yB.sc) / 2, 5, 99); const T = zt(A, B); if (T) s = T[2];
    const chain = fl.nodes.map(x => EL[x.e]).join(' → ');
    const hero = fl.kk ? `소리 오행에 부딪치는 곳이 ${fl.kk}군데 있는 이름 궁합이에요.` : `소리 오행이 ${ro(chain)} 상극 없이 이어지는 이름 궁합이에요.`;
    return { s, sw, cA, cB, fl, yA, yB, hero, lab: s >= 85 ? '아주 좋음' : s >= 70 ? '좋음' : s >= 55 ? '보통' : '아쉬움' };
  }

  /* ---------- 혈액형 (누구와 해도 같은 표) ---------- */
  const BTI = { A: 0, B: 1, O: 2, AB: 3 };
  const BTS = [[72, 48, 86, 70], [48, 70, 74, 78], [86, 74, 78, 55], [70, 78, 55, 72]];
  const BTT = { '0-0': '꼼꼼한 두 사람. 서로 배려가 깊지만 속마음을 말로 꺼내야 오해가 없어요.', '0-1': '정반대 성향. 끌리기는 쉽지만 생활 습관에서 자주 부딪쳐요.', '0-2': 'A형의 꼼꼼함을 O형이 너그럽게 받아 줘요. O형이 앞장서고 A형이 챙기는 짝.', '0-3': '둘 다 생각이 깊은 짝. 거리를 존중해 주면 오래가요.', '1-1': '자유로운 두 사람. 함께 놀 때는 최고지만 생활은 정해 둘 게 많아요.', '1-2': '둘 다 밖으로 기운을 쓰는 짝. 함께 있으면 즐겁지만, 서로 한발씩 양보해야 오래가요.', '1-3': '취향이 잘 통하는 짝. 대화가 끊이지 않아요.', '2-2': '둘 다 든든한 리더형. 한 방향을 보면 누구보다 강한 팀이에요.', '2-3': '서로 이해하는 데 시간이 걸리는 짝. 천천히 알아 가면 좋아요.', '3-3': '말하지 않아도 통하는 짝. 서로의 공간을 지켜 주면 편안해요.' };
  const gBt = (a, b) => { if (!(a in BTI) || !(b in BTI)) return null; const i = BTI[a], j = BTI[b]; return { s: BTS[i][j], t: BTT[pk(i, j)] }; };

  /* ---------- 오늘의 운세 ---------- */
  const TD = {
    비견: ['내 편이 생기는 날', '뜻이 맞는 사람이 곁에 와요. 혼자보다 함께하는 일이 잘 풀려요. 다만 고집은 한 번 접어 두세요.', 72, [-5, 5, 5, 10]],
    겁재: ['경쟁이 붙는 날', '가까운 사람과 이익이 엇갈릴 수 있어요. 돈 거래와 보증은 미루고, 내 몫만 차분히 챙기세요.', 58, [-15, 0, 0, -5]],
    식신: ['복이 굴러오는 날', '먹을 복과 일복이 함께 들어와요. 하고 싶던 일을 시작하기 좋고, 표정이 밝아 사람이 모여요.', 82, [5, 5, 8, 5]],
    상관: ['말이 무기가 되는 날', '재치와 말솜씨가 빛나요. 대신 윗사람 앞에서는 한 박자 쉬고 말하세요.', 66, [0, 5, 0, -10]],
    편재: ['재물이 들어오는 날', '움직인 만큼 돌아오는 하루예요. 먼 길 일도 손해 보지 않아요. 다만 급한 결정은 오후로 미루세요.', 78, [10, 0, -5, 0]],
    정재: ['차곡차곡 쌓이는 날', '꾸준히 해 온 일이 보답을 받아요. 알뜰하게 챙긴 만큼 남는 하루예요.', 76, [8, 4, 0, 0]],
    편관: ['조심이 복인 날', '일이 몰리고 부담이 커질 수 있어요. 무리하지 말고 몸 다치는 일을 조심하세요.', 55, [-5, 5, -15, -5]],
    정관: ['인정받는 날', '맡은 일을 반듯하게 해내면 윗사람의 인정을 받아요. 약속과 규칙을 지키면 운이 따라요.', 80, [0, 10, 0, 5]],
    편인: ['생각이 깊어지는 날', '새로운 생각이 떠오르지만 마음이 들뜨기 쉬워요. 큰 결정보다 공부와 정리에 좋아요.', 62, [-5, 0, -3, -5]],
    정인: ['도움받는 날', '윗사람이나 가족에게서 도움과 좋은 소식이 와요. 서류와 계약 일에 좋아요.', 84, [3, 5, 5, 8]]
  };
  const LUCK = [['초록', '#2f9e6a', '3 · 8', '동쪽'], ['빨강', '#e0533d', '2 · 7', '남쪽'], ['노랑', '#c4952f', '5 · 10', '가운데'], ['흰색', '#8e96a3', '4 · 9', '서쪽'], ['남색', '#2f5fb8', '1 · 6', '북쪽']];
  const hrTxt = b => { const h = (b * 2 + 23) % 24, e = (h + 2) % 24, f = x => `${x < 12 ? '오전' : '오후'} ${x % 12 || 12}`; return `${f(h)}~${e % 12 || 12}시`; };
  function today(X) {
    const now = new Date(), di = dayIdx(dnU(now.getFullYear(), now.getMonth() + 1, now.getDate())), tS = di % 10, tB = di % 12, me = X.sj.dS;
    const k = ss(me, tS), T = TD[k]; let sc = T[2];
    if (isYuk(X.sj.dB, tB) || isBan(X.sj.dB, tB)) sc += 6; if (isChung(X.sj.dB, tB)) sc -= 8;
    const u = u12(me, tB); if (['장생', '관대', '건록', '제왕'].includes(u)) sc += 4; if (['병', '사', '묘', '절'].includes(u)) sc -= 4;
    sc = clamp(sc, 30, 98);
    const lk = LUCK[(sEl(me) + 4) % 5], hb = [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2][tB];
    const L = window.calLun.toLun(now);
    return { k, T, sc, tS, tB, u, lk, hb, L, f: ['재물', '일', '건강', '사람'].map((n, i) => [n, clamp(sc + T[3][i], 25, 99)]) };
  }

  /* ---------- 토정비결 ---------- */
  const SCS = [9, 8, 7, 6, 5, 9, 8, 7, 6, 5], SCB = [9, 8, 7, 6, 5, 4, 9, 8, 7, 6, 5, 4];
  const JCS = [11, 10, 9, 8, 7, 11, 10, 9, 8, 7], JCB = [9, 11, 8, 8, 11, 7, 7, 11, 10, 10, 11, 9];
  function tj(X, T) {
    const lu = X.lu; if (!lu) return null;
    const m = lu.m, ys = ((T - 4) % 10 + 10) % 10, yb = ((T - 4) % 12 + 12) % 12;
    const age = T - lu.y + 1, tae = JCS[ys] + JCB[yb];
    const len = window.calLun.lunLen(T, m, false), d = Math.min(lu.d, len);
    const base = ((ys % 5) * 2 + 2) % 10, wS = (base + m - 1) % 10, wB = (m + 1) % 12, wol = SCS[wS] + SCB[wB];
    const so = window.calLun.toSol(T, m, d, false); if (!so) return null;
    const di = dayIdx(dnU(so.getFullYear(), so.getMonth() + 1, so.getDate())), il = SCS[di % 10] + JCB[di % 12];
    const up = (age + tae) % 8 || 8, mid = (len + wol) % 6 || 6, low = (d + il) % 3 || 3;
    return { code: `${up}${mid}${low}`, up, mid, low, age, gz: GAN[ys] + JI[yb] };
  }
  const tjMood = t => { t = String(t || '').replace(/좋지 않|이롭지 않|길하지 않/g, '불리'); const g = (t.match(/길하|얻|기쁨|기쁜|좋|경사|이롭|형통|복이|성공|귀인|재물이 들/g) || []).length, b = (t.match(/조심|근심|손재|액|불리|해를|질병|구설|실패|허망|불안|다투|막히|해가|화로/g) || []).length; return g > b ? 'g' : b > g ? 'b' : 'm'; };
  const MOODC = { g: '#2fb99a', m: '#d9a441', b: '#e8679b' };
  const HAN = ['', '一', '二', '三', '四', '五', '六', '七', '八'];

  /* ---------- 사주 풀이 (좋은 점 · 조심할 점) ---------- */
  const IMG_S = ['큰 나무', '꽃과 풀', '태양', '촛불', '큰 산', '기름진 밭', '단단한 쇠', '보석', '큰 바다', '이슬비'];
  const IMG_B = ['맑은 물', '언 땅', '숲', '풀밭', '너른 흙', '뜨거운 불', '한낮의 불', '마른 흙', '바위', '쇠붙이', '가을 산', '깊은 물'];
  const NAT = ['곧고 따뜻하며 사람을 품는 성향', '부드럽고 끈기 있는 성향', '밝고 시원시원한 성향', '섬세하고 정이 깊은 성향', '듬직하고 믿음직한 성향', '꼼꼼하고 실속 있는 성향', '말보다 행동으로 책임지는 성향', '깔끔하고 자존심 있는 성향', '너그럽고 지혜로운 성향', '차분하고 생각이 깊은 성향'];
  function sajuRead(X) {
    const sj = X.sj, me = sj.dS, good = [], bad = [];
    const pos = [['연간', sj.ys], ['월간', sj.mS], ['시간', sj.hS]].filter(x => x[1] != null);
    const posB = [['연지', sj.yb], ['월지', sj.mB], ['일지', sj.dB], ['시지', sj.hB]].filter(x => x[1] != null);
    const all = [...pos.map(([n, s]) => [n, ss(me, s), s, 's']), ...posB.map(([n, b]) => [n, ssB(me, b), b, 'b'])];
    const mu = u12(me, sj.mB); if (mu === '건록' || mu === '제왕') good.push(['기둥', `월지 ${mu} — 뿌리가 깊어 집안을 받치는 기둥`]);
    const dk = ssB(me, sj.dB); if (dk === '정인' || dk === '편인') good.push(['사랑', `일지 ${dk} — 정이 많고, 배우자 자리가 나를 돕는 자리`]);
    const jae = all.find(x => x[1] === '정재' || x[1] === '편재'); if (jae) good.push(['재물', `${jae[0]} ${jae[1]} — 재물을 굴리는 감각이 있음`]);
    const sik = all.find(x => x[1] === '식신' || x[1] === '상관'); if (sik) good.push(['센스', `${sik[0]} ${sik[1]} — 말솜씨와 감각이 좋음`]);
    const gw = all.find(x => x[1] === '정관'); if (gw) good.push(['책임감', `${gw[0]} 정관 — 원칙을 지키고 맡은 일을 끝까지 함`]);
    const inn = all.filter(x => x[1] === '편인' || x[1] === '정인'); if (inn.length >= 2) good.push(['이해심', `인성 ${inn.length}개 — 상대의 마음을 깊이 헤아림`]);
    const bi = all.filter(x => x[1] === '비견' || x[1] === '겁재');
    if (bi.length + 1 >= 3) bad.push(['고집', `비견이 많음(${[GAN[me], ...bi.map(x => x[3] === 's' ? GAN[x[2]] : JI[x[2]])].join(' · ')}) — 자존심이 세고 혼자 짊어지려 함`]);
    for (const [n, b] of [['연지', sj.yb], ['월지', sj.mB]]) if (isChung(sj.dB, b)) { bad.push(['기복', `일지 ${bj1(sj.dB)} ↔ ${n} ${bj1(b)} 충 — 마음의 오르내림, 집 안팎으로 신경 쓸 일`]); break; }
    const sg = all.find(x => x[1] === '상관'); if (sg) bad.push(['말', `상관(${sg[3] === 's' ? GH[sg[2]] : JH[sg[2]]}) — 말이 직설적이라 오해를 살 수 있음`]);
    if (bi.length >= 2 && jae) bad.push(['재물', `비견이 재(${jae[3] === 's' ? GH[jae[2]] : JH[jae[2]]})를 나눠 가짐 — 들어와도 나가기 쉬움, 베푸는 성향`]);
    const gwn = all.filter(x => x[1] === '편관' || x[1] === '정관').length; if (gwn >= 3) bad.push(['부담', '관성이 많음 — 책임이 무거워 스스로를 몰아붙이기 쉬움']);
    if (geob(sj)) bad.push(['겁살(劫殺)', GEOB_T]);
    const my = myoyu(sj); if (my) bad.push(['묘유충(卯酉沖)', MYOYU_T(my)]);
    if (heo(sj)) bad.push(['허영', `월간 겁재(${GH[sj.mS]}) — 남에게 보이는 모습과 씀씀이에 마음을 많이 써, 허영으로 흐르기 쉬움`]);
    if (ibyeol(X)) bad.push(['이별수', '남편 별(관성)이 드러나지 않고 겁재가 섰음 — 인연이 자주 바뀌고 이별수가 따르는 사주']);
    if (dosik(X)) bad.push(['자식', '인성이 많아 자식 별(식상)을 누름(도식) — 옛 풀이로는 자식이 어릴 때 크게 아플 수 있다고 봐요']);
    const e = sEl(me), gE = (e + 3) % 5, sE = (e + 1) % 5, iE = (e + 4) % 5;
    let bal;
    if (X.st) { bal = `${J(EL[e] + '이', '', '')} 강해 기운을 덜어 내고 다듬어 줄 ${EL[gE]} · ${J(EL[sE], '이', '가')} 쓰이는(용신) 사주예요.`;
      if (!X.el[gE]) { const ys2 = gE * 2; bal += ` ${J(EL[gE], '이', '가')} 비어 있어, ${GAN[ys2]}${EL[gE]}(${GH[ys2]}${ELH[gE]})을 만나면 ${e === 0 ? '큰 재목이 돼요' : '크게 쓰여요'}.`; } }
    else { bal = `기운을 도와줄 ${EL[iE]} · ${J(EL[e], '이', '가')} 쓰이는(용신) 사주예요.`; if (!X.el[iE]) bal += ` ${J(EL[iE], '이', '가')} 비어 있어, ${EL[iE]} 기운이 강한 사람이 곁에 있으면 힘이 돼요.`; }
    return { good, bad, bal };
  }

  /* ---------- 그리기 ---------- */
  const box = () => document.getElementById('unBox');
  const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const IC_HEART = '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>';
  const TABS = [['today', '오늘의 운세'], ['tj', '토정비결'], ['sa', '사주'], ['gh', '궁합'], ['nm', '이름'], ['lo', '로또']];
  const GSEG = [['sa', '사주'], ['nm', '이름'], ['sok', '속궁합'], ['bt', '혈액형'], ['cmp', '견주기']];
  function css() {
    if (document.getElementById('unCss')) return;
    const s = document.createElement('style'); s.id = 'unCss';
    s.textContent = `
#unBox,.un-shbg{--uI:#3b2f7a;--uI2:#5b47c4;--uT:color-mix(in srgb,#5b47c4 70%,var(--text));--uS:color-mix(in srgb,#5b47c4 14%,var(--panel))}#unBox{padding:0 0 90px}
#unBox svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
#unBox .un-hd{display:flex;align-items:center;gap:8px;padding:4px 2px 10px}
#unBox .un-hb,.un-shbg .un-hb{border:0;height:40px;padding:0 13px;border-radius:13px;background:var(--panel);font-size:14px;font-weight:800;box-shadow:0 1px 4px rgba(20,30,50,.12);display:flex;align-items:center;gap:5px;color:var(--text)}
#unBox .un-hd h2{flex:1;font-size:19px;font-weight:900;margin:0}
#unBox .un-who{height:40px;max-width:170px;padding:0 12px 0 6px;border-radius:20px;background:var(--panel);display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;color:var(--uT);box-shadow:0 1px 4px rgba(20,30,50,.12)}
#unBox .un-who i{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#8a7cf6,#e8679b);display:grid;place-items:center;color:#fff;font-style:normal;font-size:12px;flex:none}
#unBox .un-who span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#unBox .un-tabs{display:flex;gap:4px;padding:0 0 10px}#unBox .un-tabs::-webkit-scrollbar{display:none}
#unBox .un-tabs button{flex:1 1 auto;min-width:0;height:38px;padding:0 6px;border:0;border-radius:19px;background:var(--panel);font-size:13px;white-space:nowrap;letter-spacing:-.3px;font-weight:800;color:var(--muted);box-shadow:0 1px 3px rgba(0,0,0,.06)}
#unBox .un-tabs button.on{background:var(--uI);color:#fff}
#unBox .un-seg{display:flex;gap:3px;background:var(--panel);border-radius:16px;padding:4px;margin-bottom:10px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
#unBox .un-seg button{border:0;flex:1;height:38px;background:transparent;border-radius:12px;font-size:13.5px;font-weight:800;color:var(--muted)}#unBox .un-seg button.on{background:var(--uS);color:var(--uT)}
.un-hero{border-radius:26px;padding:18px;color:#fff;position:relative;overflow:hidden;background:radial-gradient(120% 90% at 100% 0,rgba(232,103,155,.55),transparent 55%),radial-gradient(90% 80% at 0 100%,rgba(217,164,65,.35),transparent 60%),linear-gradient(150deg,#2a2160,#4b3aa8);margin-bottom:12px}
.un-hero::after{content:'';position:absolute;right:-30px;top:-30px;width:150px;height:150px;border-radius:50%;border:1px solid rgba(255,255,255,.15);box-shadow:0 0 0 22px rgba(255,255,255,.04),0 0 0 44px rgba(255,255,255,.03);pointer-events:none}
.un-hero small{font-size:12.5px;opacity:.88;font-weight:700}
.un-hero .big{font-family:'Noto Serif KR',serif;font-size:28px;font-weight:900;letter-spacing:-.5px;margin-top:4px;line-height:1.25}
.un-hero .sc{display:flex;align-items:baseline;gap:6px;margin-top:8px}.un-hero .sc b{font-size:42px;font-weight:900;line-height:1}.un-hero .sc span{font-size:14px;opacity:.88;font-weight:700}
.un-hero p{font-size:14px;line-height:1.6;margin:10px 0 0;opacity:.96}
.un-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.un-chips span{background:rgba(255,255,255,.16);border-radius:20px;padding:4px 10px;font-size:12px;font-weight:700}
.un-card{background:var(--panel);border-radius:22px;padding:14px 15px;box-shadow:0 2px 10px -4px rgba(50,40,110,.22);margin-bottom:12px;color:var(--text)}
.un-card h3{font-size:15px;font-weight:900;display:flex;align-items:center;gap:6px;margin:0 0 10px}.un-card h3 em{margin-left:auto;font-style:normal;font-size:12px;color:var(--muted);font-weight:700}
.un-bars>div{display:flex;align-items:center;gap:10px;padding:5px 0;font-size:13.5px;font-weight:700}
.un-bars>div span{width:50px;flex:none;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.un-bars>div i{flex:1;height:9px;border-radius:9px;background:var(--panel2);position:relative;overflow:hidden}.un-bars>div i::after{content:'';position:absolute;inset:0;width:var(--w);border-radius:9px;background:var(--c)}
.un-bars>div b{width:30px;text-align:right;font-size:13px}
.un-lucky{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.un-lucky div{background:var(--panel2);border-radius:16px;padding:10px 4px;text-align:center}.un-lucky small{display:block;font-size:11px;color:var(--muted);font-weight:700}.un-lucky b{font-size:14px;font-weight:900}
.un-dot{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin-right:3px}
.un-note{margin:0 6px 12px;font-size:11.5px;color:var(--muted);line-height:1.5}
.un-q{font-size:14px;line-height:1.7}
.mok{background:#2f9e6a}.hwa{background:#e0533d}.to{background:#c4952f}.geum{background:#8e96a3}.su{background:#2f5fb8}
.un-pl{display:grid;gap:6px}.un-pl .h{text-align:center;font-size:11.5px;font-weight:800;color:var(--muted)}
.un-pl .g{border-radius:14px;padding:7px 0;text-align:center;color:#fff}.un-pl .g b{display:block;font-family:'Noto Serif KR',serif;font-size:25px;font-weight:900;line-height:1.1}.un-pl .g small{font-size:10.5px;font-weight:700;opacity:.92}
.un-pl .g.me{box-shadow:0 0 0 3px var(--panel),0 0 0 5px #d9a441}.un-pl .s{text-align:center;font-size:11px;color:var(--muted);font-weight:700}
.un-oh{display:flex;gap:6px}.un-oh div{flex:1;border-radius:14px;padding:7px 0;text-align:center;color:#fff}.un-oh b{display:block;font-size:20px;font-weight:900}.un-oh small{font-size:11.5px;font-weight:800}.un-oh div.z{opacity:.35}
.un-dw{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}.un-dw div{flex:none;width:58px;border-radius:14px;background:var(--panel2);padding:7px 0;text-align:center}.un-dw small{display:block;font-size:10.5px;color:var(--muted);font-weight:700}.un-dw b{font-size:15px;font-weight:900}.un-dw div.on{background:color-mix(in srgb,#d9a441 20%,var(--panel));box-shadow:inset 0 0 0 1.5px #d9a441}
.un-fac>div{display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-top:1px solid var(--line,rgba(127,127,127,.15));font-size:13.5px;line-height:1.5}.un-fac>div:first-child{border:0}
.un-fac i{flex:none;font-style:normal;min-width:40px;padding:0 7px;height:24px;border-radius:12px;display:grid;place-items:center;font-size:12px;font-weight:900}
.un-fac .p{background:color-mix(in srgb,#2fb99a 18%,var(--panel));color:#1f8c6f}.un-fac .m{background:color-mix(in srgb,#e8679b 16%,var(--panel));color:#c94d6f}
.un-pair{display:flex;align-items:center;gap:10px;justify-content:center}.un-pair>div{text-align:center}.un-pair .av{width:56px;height:56px;border-radius:50%;display:grid;place-items:center;font-size:20px;font-weight:900;color:#fff;margin:0 auto 4px;font-family:'Noto Serif KR',serif}
.un-pair small{font-size:12px;font-weight:700;opacity:.92}.un-heart{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.18);display:grid;place-items:center}
.un-ring{width:128px;height:128px;margin:12px auto 0;border-radius:50%;display:grid;place-items:center}.un-ring>div{width:104px;height:104px;border-radius:50%;background:#3b2f88;display:grid;place-items:center;text-align:center}.un-ring b{font-size:36px;font-weight:900;line-height:1}.un-ring small{display:block;font-size:12px;font-weight:700;opacity:.88}
.un-pick{display:flex;align-items:center;gap:6px;margin-bottom:10px}.un-pick button{flex:1;min-width:0;height:42px;border-radius:14px;background:var(--panel);font-size:14px;font-weight:800;color:var(--text);box-shadow:0 1px 3px rgba(0,0,0,.06);overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 10px}.un-pick svg{color:#e8679b}
.un-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.un-who2{font-size:12.5px;font-weight:900;margin-bottom:6px;display:flex;justify-content:space-between;gap:4px}.un-who2 small{color:var(--muted);font-weight:700}
.un-mini{display:grid;gap:4px}.un-mini .h{text-align:center;font-size:10.5px;color:var(--muted);font-weight:800}.un-mini .g{border-radius:10px;height:40px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff}.un-mini .g b{font-family:'Noto Serif KR',serif;font-size:17px;line-height:1}.un-mini .g small{font-size:9.5px;font-weight:800;opacity:.92}.un-mini .g.me{box-shadow:0 0 0 2px var(--panel),0 0 0 3.5px #d9a441}
.un-cmp>div{display:grid;grid-template-columns:1fr 44px 1fr;align-items:center;gap:8px;padding:4px 0;font-size:12.5px;font-weight:800}.un-cmp .l,.un-cmp .r{display:flex;gap:3px;align-items:center}.un-cmp .l{justify-content:flex-end}.un-cmp i{width:16px;height:16px;border-radius:4px;display:block}.un-cmp .k{text-align:center;color:#fff;border-radius:9px;height:24px;display:grid;place-items:center;font-size:12px}.un-cmp .hl{background:color-mix(in srgb,#d9a441 14%,var(--panel));border-radius:10px;padding:4px 6px}.un-cmp em{font-style:normal;color:var(--muted);font-size:11.5px}
.un-cmphd{display:grid;grid-template-columns:1fr 44px 1fr;gap:8px;font-size:11.5px;color:var(--muted);font-weight:800;margin-bottom:2px}.un-cmphd span:first-child{text-align:right}
.un-nm{display:flex;align-items:center;gap:10px}.un-nmc{flex:1;display:flex;flex-direction:column;gap:4px}.un-nmr{display:flex;gap:6px;align-items:center}.un-nmr .lb{width:34px;font-size:11.5px;font-weight:800;opacity:.88;text-align:right;margin-right:2px;overflow:hidden;white-space:nowrap}
.un-tl{width:42px;height:48px;border-radius:14px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.35)}.un-tl b{font-size:19px;font-weight:900;line-height:1.1}.un-tl small{font-size:10px;font-weight:800;opacity:.92}
.un-ring2{flex:none;width:100px;height:100px;border-radius:50%;display:grid;place-items:center}.un-ring2>div{width:82px;height:82px;border-radius:50%;background:#3d2f8e;display:grid;place-items:center;text-align:center}.un-ring2 b{font-size:30px;font-weight:900;line-height:1}.un-ring2 small{display:block;font-size:11px;font-weight:700;opacity:.88}
.un-br{display:flex;align-items:flex-start;justify-content:center;overflow-x:auto;padding-top:18px}.un-br .nd{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:56px}.un-br .nd i{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:16px;font-weight:900}.un-br .nd small{font-size:11px;font-weight:800;color:var(--muted);text-align:center}
.un-br .ar{flex:1;min-width:30px;height:2px;background:#2fb99a;position:relative;margin-top:21px}.un-br .ar::after{content:'';position:absolute;right:-1px;top:-4px;border-left:8px solid #2fb99a;border-top:5px solid transparent;border-bottom:5px solid transparent}.un-br .ar em{position:absolute;left:50%;top:-20px;transform:translateX(-50%);font-style:normal;font-size:10.5px;font-weight:900;color:#1f8c6f;background:color-mix(in srgb,#2fb99a 18%,var(--panel));border-radius:9px;padding:1px 6px;white-space:nowrap}
.un-br .ar.k{background:#e8679b}.un-br .ar.k::after{border-left-color:#e8679b}.un-br .ar.k em{color:#c94d6f;background:color-mix(in srgb,#e8679b 16%,var(--panel))}
.un-yy{display:grid;grid-template-columns:1fr 1fr;gap:8px}.un-yy>div{background:var(--panel2);border-radius:16px;padding:10px 12px}.un-yy small{font-size:11.5px;color:var(--muted);font-weight:800}.un-yy p{display:flex;gap:5px;margin:6px 0 4px;flex-wrap:wrap}.un-yy p i{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:900}
.un-yy .ya{background:var(--uI);color:#fff}.un-yy .um{background:var(--panel);color:var(--uT);box-shadow:inset 0 0 0 2px var(--uI2)}.un-yy b{font-size:13px;font-weight:900;color:#1f8c6f}
.un-tot{display:flex;align-items:center;gap:12px}.un-tot b{font-size:34px;font-weight:900;color:var(--uT)}.un-tot span{font-size:13px;color:var(--muted);line-height:1.5;font-weight:600}
.un-gw{display:flex;gap:8px;justify-content:center;margin-top:10px}.un-gw div{width:64px;border-radius:16px;background:rgba(255,255,255,.14);padding:8px 0;text-align:center}.un-gw small{display:block;font-size:11px;opacity:.85;font-weight:700}.un-gw b{font-family:'Noto Serif KR',serif;font-size:26px;font-weight:900}
.un-mo{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.un-mo button{height:46px;border-radius:12px;background:var(--panel2);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:var(--muted)}.un-mo button i{width:8px;height:8px;border-radius:50%;margin-top:3px}.un-mo button.on{background:var(--uI);color:#fff}
.un-yr{display:flex;gap:6px;justify-content:center;margin-top:12px}#unBox .un-yr button{height:32px;padding:0 14px;border-radius:16px;background:rgba(255,255,255,.16);color:#fff;font-size:13px;font-weight:800}#unBox .un-yr button.on{background:#fff;color:var(--uI)}
.un-gyeok{display:grid;grid-template-columns:1fr 1fr;gap:8px}.un-gyeok div{border-radius:16px;background:var(--panel2);padding:10px 12px}.un-gyeok small{font-size:11.5px;color:var(--muted);font-weight:700}.un-gyeok b{display:block;font-size:16px;font-weight:900;margin-top:1px}.un-gyeok span{font-size:12px;font-weight:800}.un-gd{color:#1f8c6f}.un-bd{color:#c94d6f}
.un-bt{display:flex;align-items:center;gap:4px;justify-content:center;margin-top:4px;flex-wrap:wrap}#unBox .un-bt button{min-width:40px;height:34px;padding:0 6px;border-radius:11px;background:var(--panel2);font-size:13px;font-weight:900;color:var(--muted)}#unBox .un-bt button.on{background:#e8679b;color:#fff}.un-bt i{font-style:normal;color:#e8679b;font-weight:900;margin:0 4px}
.un-empty{text-align:center;padding:40px 16px}.un-empty p{color:var(--muted);font-size:14px;line-height:1.6}
#unBox .un-btn{height:46px;padding:0 20px;border-radius:15px;background:var(--uI);color:#fff;font-size:15px;font-weight:900}
.un-cl>div{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line,rgba(127,127,127,.15))}.un-cl>div:first-child{border:0}.un-cl .n{width:64px;font-size:14px;font-weight:900;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.un-cl .v{flex:1;display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.un-cl .v span{text-align:center;border-radius:10px;background:var(--panel2);padding:5px 0;font-size:11px;color:var(--muted);font-weight:700}.un-cl .v span b{display:block;font-size:15px;color:var(--text);font-weight:900}.un-cl .v span.top{background:color-mix(in srgb,#d9a441 18%,var(--panel))}
.un-shbg{position:fixed;inset:0;background:rgba(10,10,30,.45);z-index:950;display:flex;align-items:flex-end;justify-content:center}
.un-sh{width:100%;max-width:560px;max-height:88vh;overflow-y:auto;background:var(--panel);color:var(--text);border-radius:24px 24px 0 0;padding:16px 16px 28px;box-shadow:0 -6px 30px rgba(0,0,0,.25)}
.un-sh h3{font-size:17px;font-weight:900;margin:0 0 12px;display:flex;align-items:center;gap:8px}.un-sh h3 button{margin-left:auto}
.un-sh label{display:block;font-size:12.5px;font-weight:800;color:var(--muted);margin:12px 0 6px}
.un-sh input[type=text],.un-sh input[type=number],.un-sh select{height:44px;border-radius:12px;border:1.5px solid var(--line,rgba(127,127,127,.25));background:var(--panel2);color:var(--text);font-size:15px;padding:0 10px;font-family:inherit}
.un-sh input[type=text]{width:100%;box-sizing:border-box}
.un-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.un-row select{flex:1;min-width:0}
.un-sg2{display:flex;gap:4px;background:var(--panel2);border-radius:13px;padding:3px}.un-shbg .un-sg2 button{border:0;flex:1;height:38px;background:transparent;border-radius:10px;font-size:14px;font-weight:800;color:var(--muted)}.un-shbg .un-sg2 button.on{background:var(--panel);color:var(--uT);box-shadow:0 1px 4px rgba(20,30,60,.16)}
.un-hj{display:flex;gap:6px;flex-wrap:wrap}.un-hj span{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:13px;font-weight:800}.un-hj input{width:56px;text-align:center}
.un-hj small{font-size:13px;font-weight:900;color:var(--muted)}.un-hjb{border:0;width:56px;height:48px;border-radius:12px;background:var(--uS);color:var(--uT);font-size:13.5px;font-weight:900;font-family:inherit}.un-hjb.on{font-size:28px;font-weight:600;background:var(--panel2);color:var(--text);box-shadow:inset 0 0 0 1.5px var(--uI2)}
.un-hjpk{position:fixed;inset:0;z-index:960;background:rgba(10,10,30,.35);display:flex;align-items:flex-end;justify-content:center}.un-hjpk .un-sh{max-height:84vh;padding-top:0}.un-hjpk h3{position:sticky;top:0;z-index:1;background:var(--panel);margin:0;padding:16px 0 8px}
.un-hjq{position:sticky;top:52px;z-index:1;width:100%;box-sizing:border-box;height:44px;border-radius:12px;border:1.5px solid var(--line,rgba(127,127,127,.25));background:var(--panel2);color:var(--text);font-size:15px;padding:0 12px;font-family:inherit;box-shadow:0 8px 8px -6px var(--panel)}
.un-hjg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}.un-hjg button{border:1.5px solid var(--line,rgba(127,127,127,.2));background:var(--panel);color:var(--text);border-radius:14px;padding:8px 4px 7px;display:flex;flex-direction:column;align-items:center;gap:1px;font-family:inherit}.un-hjg button.on{border-color:var(--uI2);background:var(--uS)}
.un-hjg b{font-size:32px;font-weight:500;line-height:1.2}.un-hjg span{font-size:13px;font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.un-hjg small{font-size:11.5px;font-weight:700;color:var(--muted)}
.un-hjsep{margin:18px 0 0;font-size:13px;font-weight:900;color:var(--muted)}.un-hjcur{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:14px;font-weight:800}.un-hjcur b{font-size:26px;font-weight:600}.un-hjcur .un-hb{margin-left:auto;height:34px}
.un-hjm{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px}.un-hjm>div{background:var(--panel2);border-radius:14px;padding:10px 6px;text-align:center;display:flex;flex-direction:column;gap:2px}.un-hjm b{font-size:32px;font-weight:500;line-height:1.2}.un-hjm span{font-size:13px;font-weight:800}.un-hjm small{font-size:12px;color:var(--muted);font-weight:700}
.un-act{display:flex;gap:8px;margin-top:18px}.un-shbg .un-act button{border:0;flex:1;height:48px;border-radius:14px;font-size:15px;font-weight:900;background:var(--panel2);color:var(--text)}.un-shbg .un-act button.ok{background:var(--uI);color:#fff}.un-shbg .un-act button.del{flex:none;padding:0 16px;color:#d6453d}
.un-pl2>div{display:flex;align-items:center;gap:10px;padding:10px 4px;border-top:1px solid var(--line,rgba(127,127,127,.15))}.un-pl2>div:first-child{border:0}
.un-pl2 .av{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:900;flex:none}
.un-pl2 .t{flex:1;min-width:0}.un-pl2 .t b{font-size:15px;font-weight:900;display:block}.un-pl2 .t small{font-size:12px;color:var(--muted);font-weight:700}
.un-pl2 .me{font-size:11px;font-weight:900;color:#fff;background:#d9a441;border-radius:9px;padding:2px 7px;margin-left:5px;vertical-align:1px}
.un-shbg .un-pl2 button.ed{border:0;height:34px;padding:0 12px;border-radius:11px;background:var(--panel2);font-size:13px;font-weight:800;color:var(--text)}
.un-pl2 .sel{background:var(--uS);border-radius:14px}
.un-lo>div{padding:9px 0;border-top:1px solid var(--line,rgba(127,127,127,.15))}.un-lo>div:first-child{border:0;padding-top:2px}
.un-lo .r{display:flex;align-items:center;gap:5px}.un-lo .r>i{font-style:normal;width:18px;font-size:13px;font-weight:900;color:var(--muted)}
.un-ball{width:40px;height:40px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;box-shadow:inset 0 -3px 0 rgba(0,0,0,.16);flex:none}.un-ball b{font-size:15px;font-weight:900;line-height:1.05}.un-ball small{font-size:9.5px;font-weight:800;opacity:.95}
.un-lo>div>small{display:block;margin:5px 0 0 23px;font-size:12px;color:var(--muted);font-weight:700}
.un-n45{display:grid;grid-template-columns:repeat(9,1fr);gap:6px 2px}.un-n45 span{display:flex;flex-direction:column;align-items:center;gap:2px}.un-n45 i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:12.5px;font-weight:900;box-shadow:inset 0 -2px 0 rgba(0,0,0,.15)}.un-n45 span.y i{box-shadow:0 0 0 2px var(--panel),0 0 0 4px #d9a441}.un-n45 small{font-size:10px;font-weight:900;color:#fff;border-radius:6px;padding:0 4px;line-height:15px}
.un-nel>div{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:14px;position:relative}.un-nel>div.y{background:color-mix(in srgb,#d9a441 14%,var(--panel))}
.un-nel .k{flex:none;width:44px;border-radius:11px;color:#fff;text-align:center;font-size:14px;font-weight:900;padding:4px 0;line-height:1.2}.un-nel .k small{display:block;font-size:9.5px;font-weight:800;opacity:.92}
.un-nel .ns{flex:1;display:flex;flex-wrap:wrap;gap:4px}.un-nel .ns i{width:27px;height:27px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:11.5px;font-weight:900;box-shadow:inset 0 -2px 0 rgba(0,0,0,.15)}
.un-nel em{position:absolute;top:-2px;right:6px;font-style:normal;font-size:10px;font-weight:900;color:#a77a1f}.un-nel em.m{color:var(--muted)}
.un-lo6{display:flex;justify-content:center;gap:6px;padding:4px 0}.un-lo6 .un-ball{width:46px;height:46px}.un-lo6 .un-ball b{font-size:17px}
.un-oc{display:flex;justify-content:center;gap:5px;margin-top:8px}.un-oc span{color:#fff;font-size:11.5px;font-weight:900;border-radius:9px;padding:2px 8px}
.un-why>div{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid var(--line,rgba(127,127,127,.15))}.un-why>div:first-child{border:0}.un-why .tx{font-size:13px;line-height:1.45;font-weight:600}.un-why .tx b{display:block;font-size:12px;font-weight:900;color:var(--muted)}
#unBox .un-act2{display:flex;gap:8px;margin-top:10px}#unBox .un-act2 button{flex:1;height:44px;border:0;border-radius:14px;font-size:14.5px;font-weight:900;background:var(--panel2);color:var(--text)}#unBox .un-act2 button.ok{background:var(--uI);color:#fff}
`;
    document.head.appendChild(s);
  }
  const ring = (s, lab, col, big) => `<div class="${big ? 'un-ring2' : 'un-ring'}" style="background:conic-gradient(${col || '#ffd27a'} 0 ${s}%,rgba(255,255,255,.18) ${s}% 100%)"><div><b>${s}</b><small>${big ? '' : '점 · '}${esc(lab)}</small></div></div>`;
  const head = () => { const c = curP(); return `<div class="un-hd"><button class="un-hb" data-un="back">← 편의</button><h2>빙구도사 운세</h2>${c ? `<button class="un-who" data-un="people"><i>${esc(short(c.n).slice(0, 1) || '?')}</i><span>${esc(short(c.n))} · ${c.y}.${c.m}.${c.d}</span></button>` : ''}</div>`; };
  const tabs = () => `<div class="un-tabs">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${st.tab === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  const facH = L => `<div class="un-fac">${L.map(x => `<div><i class="${x.v > 0 ? 'p' : 'm'}">${x.tag ? esc(x.tag) : x.v > 0 ? '좋음' : '주의'}</i><span>${esc(x.t)}</span></div>`).join('')}</div>`;
  const barsH = L => `<div class="un-bars">${L.map(([n, v, c]) => `<div><span>${esc(n)}</span><i style="--w:${v}%;--c:${c}"></i><b>${v}</b></div>`).join('')}</div>`;

  function paint() {
    const B = box(); if (!B) return; css();
    const L = P();
    if (!L.length) { B.innerHTML = head() + tabs() + `<div class="un-empty"><p>운세를 보려면 먼저 사람을 넣어 주세요.<br>처음 넣는 사람이 '나'가 돼요.</p><button class="un-btn" data-un="add">사람 넣기</button></div>`; return; }
    let body = '';
    try {
      if (st.tab === 'today') body = pToday(); else if (st.tab === 'tj') body = pTj(); else if (st.tab === 'sa') body = pSa(); else if (st.tab === 'gh') body = pGh(); else if (st.tab === 'nm') body = pNm(); else if (st.tab === 'lo') body = pLo(); else body = '';
    } catch (e) { body = `<div class="un-empty"><p>셈하지 못했어요 (${esc(e.message || e)})</p></div>`; }
    B.innerHTML = head() + tabs() + body;
  }

  function pToday() {
    const X = info(curP()); if (!X) return '<div class="un-empty"><p>생일을 셈할 수 없어요 (1900~2050년)</p></div>';
    const t = today(X), now = new Date(), DN = '일월화수목금토', me = X.sj.dS;
    const son = t.L && (t.L.d % 10 === 9 || t.L.d % 10 === 0);
    return `<div class="un-hero"><small>${now.getMonth() + 1}월 ${now.getDate()}일 ${DN[now.getDay()]}요일 · ${GAN[t.tS]}${JI[t.tB]}일${t.L ? ` · 음력 ${t.L.lp ? '윤' : ''}${t.L.m}.${t.L.d}` : ''}</small>
<div class="big">${esc(t.T[0])}</div><div class="sc"><b>${t.sc}</b><span>점 · ${t.k}(${esc(ssH(t.k))})의 날</span></div><p>${esc(t.T[1])}</p>
<div class="un-chips"><span>내 일간 ${elName(me)}(${GH[me]}${ELH[sEl(me)]})</span><span>오늘 ${elName(t.tS)}(${GH[t.tS]}${ELH[sEl(t.tS)]})</span><span>${son ? '손 없는 날' : '손 없는 날 아님'}</span></div></div>
<div class="un-card"><h3>분야별 운<em>오늘</em></h3>${barsH(t.f.map(([n, v], i) => [n, v, ['#d9a441', '#5b47c4', '#2fb99a', '#e8679b'][i]]))}</div>
<div class="un-card"><h3>오늘의 행운</h3><div class="un-lucky"><div><small>색</small><b><i class="un-dot" style="background:${t.lk[1]}"></i>${t.lk[0]}</b></div><div><small>숫자</small><b>${t.lk[2]}</b></div><div><small>방향</small><b>${t.lk[3]}</b></div><div><small>시간</small><b>${hrTxt(t.hb)}</b></div></div></div>
<div class="un-note">일간(태어난 날의 하늘 기운)과 오늘 일진을 견줘 셈해요. 재미로 보세요.</div>`;
  }
  const SSH = { 비견: '比肩', 겁재: '劫財', 식신: '食神', 상관: '傷官', 편재: '偏財', 정재: '正財', 편관: '偏官', 정관: '正官', 편인: '偏印', 정인: '正印' };
  const ssH = k => SSH[k] || '';

  function pTj() {
    const X = info(curP()); if (!X) return '<div class="un-empty"><p>생일을 셈할 수 없어요</p></div>';
    if (!window.UN_TJ) { K.loadTj().then(() => { if (st.tab === 'tj') paint(); }).catch(() => { const B = box(); if (B && st.tab === 'tj') B.querySelector('.un-empty p').textContent = '토정비결 글(unse-tj.js)을 받지 못했어요'; }); return '<div class="un-empty"><p>토정비결 글을 받는 중…</p></div>'; }
    const now = new Date(), y0 = now.getFullYear(), T = y0 + (st.ty || 0), r = tj(X, T); if (!r) return '<div class="un-empty"><p>이 해는 셈할 수 없어요</p></div>';
    const G = window.UN_TJ[r.code]; if (!G) return '<div class="un-empty"><p>괘 글이 없어요</p></div>';
    const L0 = window.calLun.toLun(now); let mo = st.tm || (st.ty === 0 && L0 ? L0.m : 1);
    const first = (G[0].match(/^[^.]*\./) || [G[0]])[0], rest = G[0].slice(first.length).trim();
    return `<div class="un-hero" style="text-align:center"><small>${T}년 ${r.gz}년 · 한국 나이 ${r.age}세 · ${r.code}괘 (상${r.up} · 중${r.mid} · 하${r.low})</small>
<div class="un-gw"><div><small>상괘</small><b>${HAN[r.up]}</b></div><div><small>중괘</small><b>${HAN[r.mid]}</b></div><div><small>하괘</small><b>${HAN[r.low]}</b></div></div>
<div class="big" style="font-size:19px;margin-top:12px;line-height:1.45">${esc(first)}</div>${rest ? `<p style="text-align:left;font-size:13px;line-height:1.65">${esc(rest)}</p>` : ''}
<div class="un-yr"><button data-ty="0" class="${!st.ty ? 'on' : ''}">${y0}년</button><button data-ty="1" class="${st.ty === 1 ? 'on' : ''}">${y0 + 1}년</button></div></div>
<div class="un-card"><h3>달마다 운<em>음력 기준</em></h3><div class="un-mo">${G.slice(1).map((t, i) => `<button data-tm="${i + 1}" class="${mo === i + 1 ? 'on' : ''}">${i + 1}월<i style="background:${mo === i + 1 ? '#fff' : MOODC[tjMood(t)]}"></i></button>`).join('')}</div></div>
<div class="un-card"><h3>${mo}월</h3><div class="un-q">${esc(G[mo])}</div></div>
<div class="un-note">음력 생일 ${X.lu.m}월 ${X.lu.d}일 기준${X.lu.lp ? ' (윤달생은 평달로)' : ''} · 원문: mcp-tojeong 144괘</div>`;
  }

  function pillarsH(X, big) {
    const sj = X.sj, me = sj.dS, cols = [];
    if (sj.hS != null) cols.push(['시주', sj.hS, sj.hB]); cols.push(['일주 (나)', sj.dS, sj.dB], ['월주', sj.mS, sj.mB], ['연주', sj.ys, sj.yb]);
    const n = cols.length;
    return `<div class="un-pl" style="grid-template-columns:repeat(${n},1fr)">${cols.map(c => `<div class="h">${c[0]}</div>`).join('')}
${cols.map(c => `<div class="g ${ELC[sEl(c[1])]}${c[1] === me && c[0].startsWith('일') ? ' me' : ''}"><b>${GH[c[1]]}</b><small>${GAN[c[1]]} · ${c[0].startsWith('일') ? '나' : ss(me, c[1])}</small></div>`).join('')}
${cols.map(c => `<div class="g ${ELC[B_EL[c[2]]]}"><b>${JH[c[2]]}</b><small>${JI[c[2]]} · ${ssB(me, c[2])}</small></div>`).join('')}
${cols.map(c => `<div class="s">${u12(me, c[2])}</div>`).join('')}</div>`;
  }
  function pSa() {
    const X = info(curP()); if (!X) return '<div class="un-empty"><p>생일을 셈할 수 없어요 (1900~2050년)</p></div>';
    const p = X.p, sj = X.sj, me = sj.dS, R = sajuRead(X), du = p.g ? daeun(sj, p.g) : null;
    const age = new Date().getFullYear() - X.so.y + 1;
    const kong = (() => { const b0 = (sj.di - sj.di % 10) % 12; return [(b0 + 10) % 12, (b0 + 11) % 12].map(x => JI[x]).join(''); })();
    const dd = `${GAN[me]}${JI[sj.dB]}(${GH[me]}${JH[sj.dB]})`;
    return `<div class="un-hero"><small>양력 ${X.so.y}.${X.so.m}.${X.so.d}${X.lu ? ` · 음력 ${X.lu.lp ? '윤' : ''}${X.lu.m}.${X.lu.d}` : ''} · ${TTI[sj.yb]}띠(${GAN[sj.ys]}${JI[sj.yb]}년)</small>
<div class="big">${dd} 일주</div><p>${sj.di === 0 ? '60갑자의 첫째. ' : ''}${IMG_S[me]}(${elName(me)})${jong(IMG_S[me]) ? '이' : '가'} ${IMG_B[sj.dB]}(${JI[sj.dB]}${EL[B_EL[sj.dB]]}) 위에 선 모습으로, ${NAT[me]}이에요.</p>
<div class="un-chips"><span>일간 ${elName(me)}(${GH[me]}${ELH[sEl(me)]})</span><span>${EL[sEl(me)]}이 ${X.st ? '강한 신강' : '약한 신약'} 사주</span>${[0, 1, 2, 3, 4].filter(e => !X.el[e]).map(e => `<span>${EL[e]} 0</span>`).join('')}</div></div>
<div class="un-card"><h3>사주팔자<em>${p.t >= 0 ? `${Math.floor(p.t / 60)}시 ${p.t % 60}분` : '태어난 시는 몰라서 3기둥'}</em></h3>${pillarsH(X)}</div>
<div class="un-card"><h3>오행<em>${['목', '화', '토', '금', '수'][X.el.indexOf(Math.max(...X.el))]}이 많은 사주</em></h3><div class="un-oh">${X.el.map((n, e) => `<div class="${ELC[e]}${n ? '' : ' z'}"><b>${n}</b><small>${EL[e]}</small></div>`).join('')}</div></div>
${R.good.length ? `<div class="un-card"><h3>좋은 점</h3>${facH(R.good.map(([t, x]) => ({ v: 1, tag: t, t: x })))}</div>` : ''}
${R.bad.length ? `<div class="un-card"><h3>조심할 점</h3>${facH(R.bad.map(([t, x]) => ({ v: -1, tag: t, t: x })))}</div>` : ''}
<div class="un-card" style="background:linear-gradient(135deg,color-mix(in srgb,#d9a441 12%,var(--panel)),var(--panel))"><h3>오행 균형<em>${X.el.map((n, e) => EL[e] + ' ' + n).join(' · ')}</em></h3><div class="un-q">${esc(R.bal)}</div></div>
${du ? `<div class="un-card"><h3>대운<em>${du.n}세부터 10년마다 · ${du.fwd ? '순행' : '역행'}</em></h3><div class="un-dw">${du.L.map(x => `<div class="${age >= x.age && age < x.age + 10 ? 'on' : ''}"><small>${x.age}세</small><b>${GAN[x.s]}${JI[x.b]}</b></div>`).join('')}</div></div>` : ''}
<div class="un-card"><h3>띠 · 공망</h3><div class="un-q">${TTI[sj.yb]}띠(${GAN[sj.ys]}${JI[sj.yb]}년) · 태어난 날 ${GAN[me]}${JI[sj.dB]}일 · 공망 ${kong}</div></div>`;
  }

  const miniH = (X, nm) => { const sj = X.sj, cols = []; if (sj.hS != null) cols.push(['시', sj.hS, sj.hB]); cols.push(['일', sj.dS, sj.dB], ['월', sj.mS, sj.mB], ['연', sj.ys, sj.yb]);
    return `<div><div class="un-who2">${esc(nm)}<small>${X.p.cal === 'l' ? '음' : '양'} ${String(X.p.y).slice(2)}.${X.p.m}.${X.p.d}</small></div><div class="un-mini" style="grid-template-columns:repeat(${cols.length},1fr)">${cols.map(c => `<div class="h">${c[0]}</div>`).join('')}${cols.map(c => `<div class="g ${ELC[sEl(c[1])]}${c[0] === '일' ? ' me' : ''}"><b>${GH[c[1]]}</b><small>${GAN[c[1]]}</small></div>`).join('')}${cols.map(c => `<div class="g ${ELC[B_EL[c[2]]]}"><b>${JH[c[2]]}</b><small>${JI[c[2]]}</small></div>`).join('')}</div></div>`; };
  const pairHero = (A, B, nA, nB, inner) => `<div class="un-pair"><div><div class="av ${ELC[sEl(A.sj.dS)]}">${GH[A.sj.dS]}</div><small>${esc(nA)}${inner ? ' · ' + elName(A.sj.dS) : ''}</small></div><div class="un-heart">${svg(IC_HEART)}</div><div><div class="av ${ELC[sEl(B.sj.dS)]}">${GH[B.sj.dS]}</div><small>${esc(nB)}${inner ? ' · ' + elName(B.sj.dS) : ''}</small></div></div>`;
  function pGh() {
    const [pa, pb] = pairP();
    const pick = `<div class="un-pick"><button data-un="pa">${pa ? esc(pa.n) : '고르기'} ▾</button>${svg(IC_HEART)}<button data-un="pb">${pb ? esc(pb.n) : '고르기'} ▾</button></div>`;
    const seg = `<div class="un-seg">${GSEG.map(([k, n]) => `<button data-gs="${k}" class="${st.gs === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    if (!pa || !pb) return pick + seg + '<div class="un-empty"><p>궁합을 보려면 사람이 둘 있어야 해요.</p><button class="un-btn" data-un="add">사람 넣기</button></div>';
    const A = info(pa), B = info(pb); if (!A || !B) return pick + seg + '<div class="un-empty"><p>생일을 셈할 수 없어요</p></div>';
    const nA = short(pa.n), nB = short(pb.n);
    let h = '';
    if (st.gs === 'sa') {
      const g = gSaju(A, B), lack = (X, Y) => [0, 1, 2, 3, 4].map(e => [e, X.el[e], Y.el[e]]);
      h = `<div class="un-hero" style="text-align:center">${pairHero(A, B, nA, nB, true)}${ring(g.s, g.lab)}<p>${esc(g.hero)}</p></div>
<div class="un-card"><h3>두 사람 사주<em>${A.p.t >= 0 && B.p.t >= 0 ? '4기둥' : '시를 모르면 3기둥'}</em></h3><div class="un-two">${miniH(A, pa.n)}${miniH(B, pb.n)}</div></div>
<div class="un-card"><h3>오행 서로 채움<em>없는 걸 상대가 가짐</em></h3><div class="un-cmphd"><span>${esc(nA)}</span><span></span><span>${esc(nB)}</span></div><div class="un-cmp">${lack(A, B).map(([e, x, y]) => `<div class="${(!x && y) || (!y && x) ? 'hl' : ''}"><span class="l">${x ? Array(x).fill(`<i class="${ELC[e]}"></i>`).join('') : '<em>0</em>'}</span><span class="k ${ELC[e]}">${EL[e]}</span><span class="r">${y ? Array(y).fill(`<i class="${ELC[e]}"></i>`).join('') : '<em>0</em>'}</span></div>`).join('')}</div></div>
<div class="un-card"><h3>궁합 요인</h3>${g.f.length ? facH(g.f) : '<div class="un-q">눈에 띄는 합 · 충이 없는 무난한 궁합이에요.</div>'}</div>`;
    } else if (st.gs === 'nm') {
      const g = gName(A, B), g2 = gSaju(A, B), bt = gBt(pa.bt, pb.bt), tot = Math.round((g2.s + g.s + (bt ? bt.s : 0)) / (bt ? 3 : 2));
      const [n1, n2, q1, q2] = g.sw ? [nB, nA, pb, pa] : [nA, nB, pa, pb];
      const tile = x => `<div class="un-tl ${ELC[x.e]}"><b>${esc(x.c)}</b><small>${EL[x.e]}</small></div>`;
      const yyH = (nm, C, y) => `<div><small>${esc(nm)} · ${C.map(x => x.n).join(' · ')}획</small><p>${C.map(x => `<i class="${x.n % 2 ? 'ya' : 'um'}">${x.n % 2 ? '양' : '음'}</i>`).join('')}</p><b>${!y.u ? `양 ${y.y} · 추진력` : !y.y ? `음 ${y.u} · 차분함` : `양 ${y.y} · 음 ${y.u}`}</b></div>`;
      h = `<div class="un-hero" style="padding:14px 16px"><div class="un-nm"><div class="un-nmc"><div class="un-nmr"><span class="lb">${esc(n1)}</span>${g.cA.map(tile).join('')}</div><div style="padding-left:40px;color:#ffb3cf">${svg(IC_HEART)}</div><div class="un-nmr"><span class="lb">${esc(n2)}</span>${g.cB.map(tile).join('')}</div></div>${ring(g.s, g.lab, '', true)}</div><p style="font-size:13px;margin-top:8px">${esc(g.hero)}</p></div>
<div class="un-card"><h3>두 이름을 잇는 기운<em>소리 오행 · 상극 ${g.fl.kk}</em></h3><div class="un-br">${g.fl.nodes.map((x, i) => (i ? `<div class="ar${g.fl.arr[i - 1].g ? '' : ' k'}"><em>${g.fl.arr[i - 1].t}</em></div>` : '') + `<div class="nd"><i class="${ELC[x.e]}">${EL[x.e]}</i><small>${esc(x.cs.join(' · '))}</small></div>`).join('')}</div></div>
<div class="un-card"><h3>음양 조화<em>획수 홀짝</em></h3><div class="un-yy">${yyH(q1.n, g.cA, g.yA)}${yyH(q2.n, g.cB, g.yB)}</div></div>
<div class="un-card"><h3>두 사람 종합</h3><div class="un-tot"><b>${tot}</b><span>사주 ${g2.s} · 이름 ${g.s}${bt ? ` · 혈액형 ${pa.bt}♥${pb.bt} ${bt.s}` : ''}<br>${tot >= 85 ? '매우 좋은 궁합' : tot >= 70 ? '좋은 궁합' : tot >= 55 ? '보통 궁합' : '아쉬운 궁합'}${bt ? '' : ' · 혈액형을 넣으면 같이 셈해요'}</span></div></div>`;
    } else if (st.gs === 'sok') {
      const g = gSok(A, B);
      h = `<div class="un-hero" style="text-align:center">${pairHero(A, B, nA, nB, false)}${ring(g.s, g.lab, '#ffb0c8')}<p>${esc(g.hero)}</p></div>
<div class="un-card"><h3>분야별</h3>${barsH(g.bars)}</div><div class="un-card"><h3>근거</h3>${facH(g.f)}</div>
<div class="un-note">재성 · 일지 합 · 도화 · 홍염 · 수화 균형으로 셈해요.</div>`;
    } else if (st.gs === 'bt') {
      const bt = gBt(pa.bt, pb.bt), btn = (who, v) => ['A', 'B', 'O', 'AB'].map(x => `<button data-bt="${who}:${x}" class="${v === x ? 'on' : ''}">${x}</button>`).join('');
      h = `<div class="un-hero" style="text-align:center">${pairHero(A, B, nA, nB, false)}${bt ? ring(bt.s, bt.s >= 80 ? '아주 좋음' : bt.s >= 70 ? '좋음' : bt.s >= 55 ? '보통' : '아쉬움') : '<p>두 사람 혈액형을 골라 주세요</p>'}${bt ? `<p>${esc(bt.t)}</p>` : ''}</div>
<div class="un-card"><h3>혈액형<em>고르면 저장돼요</em></h3><div class="un-bt">${btn('a', pa.bt)}<i>♥</i>${btn('b', pb.bt)}</div></div>
<div class="un-card"><h3>혈액형 궁합 표<em>누구와 해도 같은 표</em></h3><div class="un-q" style="font-size:13px">${['A', 'B', 'O', 'AB'].map(x => `<b>${x}</b> ${['A', 'B', 'O', 'AB'].map(y => `${y} ${BTS[BTI[x]][BTI[y]]}`).join(' · ')}`).join('<br>')}</div></div>`;
    } else {
      const others = P().filter(x => x.id !== pa.id).map(p => { const X = info(p); if (!X) return null; const s = gSaju(A, X).s, q = gSok(A, X).s, n = gName(A, X).s, bt = gBt(pa.bt, p.bt); return { p, s, q, n, bt: bt ? bt.s : null }; }).filter(Boolean).sort((x, y) => y.s - x.s);
      const top = k => Math.max(...others.map(x => x[k] || 0));
      h = `<div class="un-card"><h3>${esc(pa.n)} 기준 견주기<em>사주 순</em></h3><div class="un-cl">${others.map(o => `<div><span class="n">${esc(o.p.n)}</span><span class="v">${[['사주', 's'], ['속궁합', 'q'], ['이름', 'n'], ['혈액형', 'bt']].map(([l, k]) => `<span class="${o[k] != null && o[k] === top(k) && others.length > 1 ? 'top' : ''}">${l}<b>${o[k] != null ? o[k] : '-'}</b></span>`).join('')}</span></div>`).join('')}</div></div>
<div class="un-card"><h3>사주 궁합</h3>${barsH(others.map((o, i) => [o.p.n, o.s, i ? '#9aa3b8' : '#d9a441']))}</div>
<div class="un-card"><h3>속궁합</h3>${barsH(others.slice().sort((x, y) => y.q - x.q).map((o, i) => [o.p.n, o.q, i ? '#9aa3b8' : '#e8679b']))}</div>`;
    }
    return pick + seg + h;
  }

  function pNm() {
    const p = curP(), X = info(p); const C = hch(p && p.n);
    if (!C.length) return '<div class="un-empty"><p>이름이 한글이어야 풀 수 있어요</p></div>';
    const ix = [...p.n].map((c, i) => c >= '가' && c <= '힣' ? i : -1).filter(i => i >= 0), at = (a, f) => ix.map(i => Array.isArray(a) && a[i] != null ? a[i] : f); /* (1210-612) 한글 글자 자리만 (띄어쓰기가 있어도 C와 맞음) */
    const fl = flow(C), yy = yyOf(C), hj = Array.isArray(p.hj) && ix.every(i => p.hj[i] > 0) ? at(p.hj, 0) : null;
    let gy = null;
    if (hj && hj.length >= 2) { const s = hj[0], gv = hj.slice(1), sum = a => a.reduce((x, y) => x + y, 0); gy = [['원격 · 초년운', sum(gv)], ['형격 · 청년운', s + gv[0]], ['이격 · 중년운', s + gv[gv.length - 1]], ['정격 · 총운', sum(hj)]]; }
    const gok = gy ? gy.filter(x => g81(x[1])).length : 0;
    let sc = gy ? 0.5 * fl.sound + 0.2 * yy.sc + 0.3 * (gok / 4 * 100) : 0.6 * fl.sound + 0.4 * yy.sc; sc = clamp(sc, 5, 99);
    const fill = X ? [...new Set(C.map(x => x.e))].filter(e => !X.el[e]) : [];
    /* (1210-612) 고른 한자: hc 한자 · hm 뜻 · he 부수 오행 (사람 고치기에서 고름) */
    const hc0 = at(p.hc, ''), hc = hc0.some(Boolean) ? hc0 : null, hm = at(p.hm, ''), he = at(p.he, -1), hw0 = at(p.hj, 0), hw = i => (hw0[i] > 0 ? hw0[i] : 0);
    const hEls = hc ? [...new Set(hc.map((c, i) => c && he[i] >= 0 ? +he[i] : -1).filter(e => e >= 0))] : [], hFill = X ? hEls.filter(e => !X.el[e]) : [];
    const hCard = hc ? `<div class="un-card"><h3>이름 한자<em>뜻 · 원획 · 부수 오행</em></h3><div class="un-hjm">${C.map((x, i) => hc[i] ? `<div><b>${esc(hc[i])}</b><span>${esc(hm[i] || '')} ${esc(x.c)}</span><small>${hw(i) ? hw(i) + '획' : ''}${he[i] >= 0 ? `${hw(i) ? ' · ' : ''}${EL[he[i]]}(${ELH[he[i]]})` : ''}</small></div>` : '').join('')}</div>${hFill.length ? `<div class="un-q" style="font-size:13px;margin-top:10px">한자 부수의 ${J(hFill.map(e => EL[e]).join(' · '), '이', '가')} 사주에 모자란 기운을 채워 줘요.</div>` : hEls.length ? `<div class="un-q" style="font-size:13px;margin-top:10px">한자 부수 오행 · ${hEls.map(e => EL[e]).join(' · ')}</div>` : ''}</div>` : '';
    return `<div class="un-hero" style="text-align:center"><small>이름 풀이 · 한자를 고르면 4격까지</small>
<div class="un-row" style="justify-content:center;margin-top:10px">${C.map((x, i) => `<div class="un-tl ${ELC[x.e]}" style="width:60px;height:64px"><b style="font-size:24px${hc && hc[i] ? ';font-weight:600' : ''}">${hc && hc[i] ? esc(hc[i]) : esc(x.c)}</b><small>${hc && hc[i] ? esc(x.c) : EL[x.e]} · ${hj ? hj[i] : hw(i) || x.n}획</small></div>`).join('')}</div>
<div class="sc" style="justify-content:center"><b>${sc}</b><span>점 · ${sc >= 85 ? '아주 좋은 이름' : sc >= 70 ? '좋은 이름' : sc >= 55 ? '보통' : '아쉬운 이름'}</span></div>
<div class="un-chips" style="justify-content:center"><span>${fl.kk ? `소리 오행 상극 ${fl.kk}곳` : '소리 오행 상생'}</span>${gy ? `<span>획수 4격 중 ${gok}개 길</span>` : ''}${fill.length ? `<span>사주에 모자란 ${J(fill.map(e => EL[e]).join(' · '), '을', '를')} 채움</span>` : ''}</div></div>
${hCard}<div class="un-card"><h3>소리 오행<em>첫소리</em></h3><div class="un-br">${fl.nodes.map((x, i) => (i ? `<div class="ar${fl.arr[i - 1].g ? '' : ' k'}"><em>${fl.arr[i - 1].t}</em></div>` : '') + `<div class="nd"><i class="${ELC[x.e]}">${EL[x.e]}</i><small>${esc(x.cs.join(' · '))}</small></div>`).join('')}</div></div>
<div class="un-card"><h3>음양<em>획수 홀짝 (한글 획)</em></h3><div class="un-yy" style="grid-template-columns:1fr"><div><small>${C.map(x => x.n).join(' · ')}획</small><p>${C.map(x => `<i class="${x.n % 2 ? 'ya' : 'um'}">${x.n % 2 ? '양' : '음'}</i>`).join('')}</p><b>${!yy.u ? '모두 양 · 추진력' : !yy.y ? '모두 음 · 차분함' : `양 ${yy.y} · 음 ${yy.u} · 고르게 섞임`}</b></div></div></div>
${gy ? `<div class="un-card"><h3>획수 4격<em>81수리 · 원획</em></h3><div class="un-gyeok">${gy.map(([n, v]) => `<div><small>${n}</small><b>${v} <span class="${g81(v) ? 'un-gd' : 'un-bd'}">${g81(v) ? '길' : '흉'}</span></b></div>`).join('')}</div></div>` : `<div class="un-card"><h3>획수 4격</h3><div class="un-q" style="font-size:13px">사람 고치기에서 이름 한자를 고르면 원획이 들어가서 원격 · 형격 · 이격 · 정격이 나와요.</div><div style="text-align:center;margin-top:10px"><button class="un-btn" data-un="edit">이름 한자 고르기</button></div></div>`}`;
  }

  /* ---------- 로또: 사주로 뽑는 번호 · 1~45를 끝자리로 오행에 (하도 수: 3·8 목 · 2·7 화 · 5·0 토 · 4·9 금 · 1·6 수) ----------
     같은 사람 · 같은 회차면 같은 번호 ([다시 뽑기]를 누르면 다른 조합) · 앱 안에서만 셈 */
  const NEL = n => [2, 4, 1, 0, 3, 2, 4, 1, 0, 3][n % 10];
  const HD = ['3 · 8', '2 · 7', '5 · 0', '4 · 9', '1 · 6'];
  const BALLC = n => n <= 10 ? '#f2b200' : n <= 20 ? '#3f9ee0' : n <= 30 ? '#ec5656' : n <= 40 ? '#8b93a0' : '#55b232';
  const rng = s => { let a = parseInt(fnv(s), 16) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  function drawInfo() {
    const n = new Date(); let add = (6 - n.getDay() + 7) % 7; if (!add && n.getHours() * 60 + n.getMinutes() >= 20 * 60 + 35) add = 7;
    const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() + add);
    return { d, no: Math.floor((dnU(d.getFullYear(), d.getMonth() + 1, d.getDate()) - dnU(2002, 12, 7)) / 7) + 1 };
  }
  function loBase(X) {
    const e = sEl(X.sj.dS), yong = X.st ? [(e + 3) % 5, (e + 1) % 5] : [(e + 4) % 5, e];
    const miss = [0, 1, 2, 3, 4].filter(i => !X.el[i]), mn = Math.min(...X.el), lack = miss.length ? miss : [0, 1, 2, 3, 4].filter(i => X.el[i] === mn);
    const hee = (yong[0] + 4) % 5;
    return { e, yong, miss, lack, hee };
  }
  const loPool = es => { const a = []; for (let n = 1; n <= 45; n++) if (es.includes(NEL(n))) a.push(n); return a; };
  /* 이번 주 다섯 줄: 회차 · 다시 뽑기마다 바뀜 */
  function loSets(X, dr) {
    const { yong, miss, lack, hee } = loBase(X);
    const R = rng(keyOf(X) + '|' + dr.no + '|' + (st.lr || 0));
    const pick = (S, a, k) => { a = a.filter(n => !S.includes(n)); while (k-- > 0 && a.length) S.push(a.splice(Math.floor(R() * a.length), 1)[0]); return S; };
    const fill = S => pick(S, loPool([0, 1, 2, 3, 4]), 6 - S.length).sort((x, y) => x - y);
    const elT = L => L.map(i => `${EL[i]}(${HD[i]})`).join(' · ');
    const di = dayIdx(dnU(dr.d.getFullYear(), dr.d.getMonth() + 1, dr.d.getDate())), dS = di % 10, dB = di % 12, de = [...new Set([sEl(dS), B_EL[dB]])];
    const sets = [];
    sets.push([fill(pick([], loPool(yong), 4)), `용신 ${elT(yong)} 위주`]);
    sets.push([fill(pick([], loPool(lack), 3)), `${miss.length ? '비어 있는' : '가장 적은'} ${elT(lack)} 채우기`]);
    sets.push([fill(pick(di + 1 <= 45 ? [di + 1] : [], loPool(de), 3)), `추첨일 ${GAN[dS]}${JI[dB]}일의 ${de.map(i => EL[i]).join(' · ')} 기운${di + 1 <= 45 ? ` · 60갑자 ${di + 1}번째` : ''}`]);
    sets.push([fill(pick(pick([], loPool([hee]), 2), loPool([yong[0]]), 2)), `용신을 돕는 ${EL[hee]}(${HD[hee]}) · 용신 ${EL[yong[0]]} 함께`]);
    const s5 = []; [0, 1, 2, 3, 4].forEach(i => pick(s5, loPool([i]), 1)); sets.push([fill(s5), '다섯 오행을 하나씩 고르게']);
    return { sets, yong, miss };
  }
  /* 평생 번호 6개: 사람마다 정해져 안 바뀜 · 번호마다 까닭 */
  function loBest(X) {
    const me = X.sj.dS, { e, yong, miss, lack, hee } = loBase(X), meE = EL[e];
    const R = rng(keyOf(X) + '|best'), S = [], why = {};
    const take = (L, t) => { L = L.filter(n => n >= 1 && n <= 45 && !S.includes(n)); if (!L.length) return false; const n = L[Math.floor(R() * L.length)]; S.push(n); why[n] = t; return true; };
    const role = i => { const r = (i - e + 5) % 5; return r === 3 ? `강한 ${J(meE, '을', '를')} 다듬어 큰 재목으로 만드는 기운` : r === 1 ? `넘치는 ${meE} 기운을 밖으로 풀어 주는 기운` : r === 4 ? `약한 ${J(meE, '을', '를')} 북돋아 주는 기운` : r === 0 ? `약한 ${J(meE, '을', '를')} 받쳐 주는 같은 기운` : `${J(meE, '이', '가')} 다스리는 재물의 기운`; };
    take(loPool([yong[0]]), `용신 ${EL[yong[0]]} — ${role(yong[0])}`);
    take(loPool([yong[0]]), `용신 ${EL[yong[0]]} — ${elName(me)} 사주에 가장 필요한 기운이라 두 개`);
    take(loPool([yong[1]]), `용신 ${EL[yong[1]]} — ${role(yong[1])}`);
    take(loPool([hee]), `희신 ${EL[hee]} — 용신 ${J(EL[yong[0]], '을', '를')} 낳아 힘을 보태는 기운`);
    const lk = lack.find(i => !yong.includes(i) && i !== hee); const lk2 = lk != null ? lk : lack[0];
    take(loPool([lk2]), `${miss.includes(lk2) ? '사주에 하나도 없는' : '사주에 가장 적은'} ${EL[lk2]} 채우기 — 기운의 균형`);
    let g = 0; for (let i = 0; i < 60; i++) if (i % 10 === me && i % 12 === X.sj.dB) g = i + 1;
    if (g >= 1 && g <= 45 && !S.includes(g)) { S.push(g); why[g] = `일주 ${GAN[me]}${JI[X.sj.dB]} — 60갑자 ${g}번째, 나를 뜻하는 번호`; }
    else take(loPool([yong[1]]), `용신 ${EL[yong[1]]} — ${role(yong[1])}`);
    while (S.length < 6) if (!take(loPool(yong), `용신 ${yong.map(i => EL[i]).join(' · ')} 기운`)) break;
    S.sort((x, y) => x - y);
    const cnt = [0, 0, 0, 0, 0]; S.forEach(n => cnt[NEL(n)]++);
    return { S, why, cnt };
  }
  let loLast = [], loBestS = [];
  function pLo() {
    const X = info(curP()); if (!X) return '<div class="un-empty"><p>생일을 셈할 수 없어요 (1900~2050년)</p></div>';
    const dr = drawInfo(), r = loSets(X, dr), b = loBest(X), me = X.sj.dS; loLast = r.sets.map(s => s[0]); loBestS = b.S;
    const ball = n => `<span class="un-ball" style="background:${BALLC(n)}"><b>${n}</b><small>${EL[NEL(n)]}</small></span>`;
    return `<div class="un-hero"><small>제${dr.no}회 · ${dr.d.getMonth() + 1}월 ${dr.d.getDate()}일(토) 추첨</small><div class="big">${esc(short(X.p.n))}의 사주 번호</div>
<p>일간 ${elName(me)}(${GH[me]}${ELH[sEl(me)]})의 기운이 ${X.st ? '강한' : '약한'} 사주라, ${r.yong.map(i => EL[i]).join(' · ')} 기운(용신)의 번호를 먼저 골랐어요.</p>
<div class="un-chips"><span>용신 ${r.yong.map(i => EL[i] + ' ' + HD[i]).join(' / ')}</span>${r.miss.length ? `<span>비어 있는 ${r.miss.map(i => EL[i]).join(' · ')}</span>` : ''}</div></div>
<div class="un-card"><h3>이번 주 추천 번호<em>${st.lr ? `${st.lr + 1}번째 뽑기` : '회차마다 바뀜'}</em></h3><div class="un-lo">${r.sets.map(([S, why], i) => `<div><div class="r"><i>${'ABCDE'[i]}</i>${S.map(ball).join('')}</div><small>${esc(why)}</small></div>`).join('')}</div>
<div class="un-act2"><button data-lo="re">다시 뽑기</button><button data-lo="cp" class="ok">번호 복사</button></div></div>
<div class="un-card"><h3>나의 오행 번호<em>평생 안 바뀜</em></h3><div class="un-lo6">${b.S.map(ball).join('')}</div>
<div class="un-oc">${[0, 1, 2, 3, 4].filter(i => b.cnt[i]).map(i => `<span class="${ELC[i]}">${EL[i]} ${b.cnt[i]}</span>`).join('')}</div>
<div class="un-why">${b.S.map(n => `<div>${ball(n)}<span class="tx"><b>${EL[NEL(n)]}(${HD[NEL(n)]})</b>${esc(b.why[n] || '')}</span></div>`).join('')}</div>
<div class="un-q" style="font-size:12px;color:var(--muted);margin-top:8px">번호의 오행은 끝자리로 정해요(하도 수): 3 · 8 목 / 2 · 7 화 / 5 · 0 토 / 4 · 9 금 / 1 · 6 수</div></div>
<div class="un-note">사주 기운으로 고른 번호예요. 재미로 보세요. 당첨 확인은 편의 › 로또/연금복권에서 해요.</div>`;
  }
  function loCopy() {
    const t = loLast.map((S, i) => `${'ABCDE'[i]} ${S.join(' ')}`).concat(loBestS.length ? [`평생 ${loBestS.join(' ')}`] : []).join('\n'); if (!t) return;
    const old = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} a.remove(); K.toast(ok ? '번호를 복사했어요' : '복사하지 못했어요'); };
    try { navigator.clipboard.writeText(t).then(() => K.toast('번호를 복사했어요'), old); } catch { old(); }
  }

  /* ---------- 사람 창 ---------- */
  function shClose() { const x = document.querySelector('.un-shbg'); if (x) x.remove(); st.sheet = null; }
  function shOpen(html, kind) { shClose(); const bg = document.createElement('div'); bg.className = 'un-shbg'; bg.innerHTML = `<div class="un-sh">${html}</div>`; document.body.appendChild(bg); st.sheet = kind;
    bg.addEventListener('click', e => { if (e.target === bg) shClose(); else onSheet(e, bg); }); bg.addEventListener('input', e => onSheetIn(e, bg)); bg.addEventListener('change', e => onSheetIn(e, bg)); }
  function peopleSheet(slot) {
    const L = P(), me = meId(), sel = slot === 'pa' ? K.store.str('un.pa', '') : slot === 'pb' ? K.store.str('un.pb', '') : (curP() || {}).id;
    shOpen(`<h3>${slot === 'pa' || slot === 'pb' ? '궁합 볼 사람' : '사람 고르기'}<button class="un-hb" data-sh="add">+ 새 사람</button></h3><div class="un-pl2">${L.map(p => { const X = info(p);
      return `<div class="${p.id === sel ? 'sel' : ''}" data-pick="${p.id}" data-slot="${slot || ''}"><span class="av ${X ? ELC[sEl(X.sj.dS)] : 'geum'}">${esc(short(p.n).slice(0, 1))}</span><span class="t"><b>${esc(p.n)}${p.id === me ? '<span class="me">나</span>' : ''}</b><small>${p.g === 'm' ? '남' : '여'} · ${esc(bdTxt(p))}${p.t >= 0 ? ` ${Math.floor(p.t / 60)}시` : ''}${p.bt ? ' · ' + p.bt + '형' : ''}</small></span><button class="ed" data-ed="${p.id}">고치기</button></div>`; }).join('')}</div>`, 'people');
  }
  const YR = []; for (let y = 2050; y >= 1900; y--) YR.push(y);
  function editSheet(id) {
    const p = id ? byId(id) : null, d = p || { n: '', g: '', cal: 's', y: 1980, m: 1, d: 1, lp: false, t: -1, bt: '', hj: null, hc: null };
    st.ed = JSON.parse(JSON.stringify(d)); st.edId = id || null;
    const opt = (a, v, f) => a.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${f ? f(x) : x}</option>`).join('');
    const hrs = [-1]; for (let h = 0; h < 24; h++) hrs.push(h);
    const chars = [...(d.n || '')];
    shOpen(`<h3>${p ? '사람 고치기' : '새 사람'}</h3>
<label>이름</label><input type="text" id="unEn" value="${esc(d.n)}" maxlength="10" placeholder="예: 홍길동">
<label>성별 (꼭 골라 주세요)</label><div class="un-sg2" id="unEg"><button data-g="m" class="${d.g === 'm' ? 'on' : ''}">남</button><button data-g="f" class="${d.g === 'f' ? 'on' : ''}">여</button></div>
<label>생년월일</label><div class="un-sg2" id="unEc" style="margin-bottom:6px"><button data-c="s" class="${d.cal !== 'l' ? 'on' : ''}">양력</button><button data-c="l" class="${d.cal === 'l' ? 'on' : ''}">음력</button></div>
<div class="un-row"><select id="unEy">${opt(YR, d.y)}</select><select id="unEm">${opt([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], d.m, x => x + '월')}</select><select id="unEd">${opt(Array.from({ length: 31 }, (_, i) => i + 1), d.d, x => x + '일')}</select></div>
<label id="unElpL" style="display:${d.cal === 'l' ? 'flex' : 'none'};align-items:center;gap:6px"><input type="checkbox" id="unElp"${d.lp ? ' checked' : ''}> 윤달</label>
<label>태어난 시</label><div class="un-row"><select id="unEh">${opt(hrs, d.t >= 0 ? Math.floor(d.t / 60) : -1, x => x < 0 ? '모름' : x + '시')}</select><select id="unEmi">${opt([0, 10, 20, 30, 40, 50], d.t >= 0 ? d.t % 60 - d.t % 10 : 0, x => p2(x) + '분')}</select></div>
<label>혈액형</label><div class="un-sg2" id="unEb">${['', 'A', 'B', 'O', 'AB'].map(x => `<button data-b="${x}" class="${(d.bt || '') === x ? 'on' : ''}">${x || '모름'}</button>`).join('')}</div>
<label>이름 한자 (선택 · 고르면 원획이 들어가요 · 4격용)</label><div class="un-hj" id="unEhj">${hjInputs(chars, d.hj, d.hc)}</div>
<p id="unEmsg" style="color:#e8679b;font-weight:800;font-size:13.5px;margin:12px 0 0;text-align:center"></p><div class="un-act">${p ? '<button class="del" data-sh="del">지우기</button>' : ''}${p && p.id !== meId() ? '<button data-sh="me">나로 정하기</button>' : ''}<button class="ok" data-sh="save">저장</button></div>`, 'edit');
  }
  const hjInputs = (chars, hj, hc) => chars.length ? chars.map((c, i) => !(c >= '가' && c <= '힣') ? '' : `<span><small>${esc(c)}</small><button type="button" class="un-hjb${hc && hc[i] ? ' on' : ''}" data-hjp="${i}">${hc && hc[i] ? esc(hc[i]) : '한자'}</button><input type="number" min="1" max="40" inputmode="numeric" data-hj="${i}" value="${hj && hj[i] ? hj[i] : ''}" placeholder="획"></span>`).join('') : '<small style="color:var(--muted)">이름을 먼저 넣어 주세요</small>';

  /* ---------- (1210-612) 이름 한자 고르기: hanja.txt (소리마다 인명용·흔한 한자 → ~ 뒤 그 밖) · 한자|원획|부수 오행|뜻
     고르면 한자 · 원획 · 뜻 · 부수 오행을 사람 정보(hc · hj · hm · he)에 같이 저장 → 이름 풀이는 목록 없이도 그림 */
  let HJ = null, HJp = null;
  const hjLoad = () => HJ ? Promise.resolve(HJ) : HJp || (HJp = fetch(`hanja.txt?v=${K.ver ? K.ver() : '0'}`).then(r => { if (!r.ok) throw new Error('hanja ' + r.status); return r.text(); }).then(t => {
    const m = new Map();
    t.split('\n').forEach(l => { l = l.replace(/\r$/, ''); if (!l || l[0] === '#') return; const f = l.split('\t'); let o = 0;
      m.set(f[0], f.slice(1).map(x => { if (x === '~') { o = 1; return null; } const a = x.split('|'); return a.length < 4 ? null : { c: a[0], w: +a[1], e: a[2] === '' ? -1 : +a[2], h: a[3], o }; }).filter(Boolean)); });
    if (!m.size) throw new Error('hanja empty'); return (HJ = m);
  }).catch(e => { HJp = null; throw e; }));
  /* 두음: 소리가 ㅇ으로 시작하면 ㄹ · ㄴ 소리 한자도(李 리 → 이), ㄴ이면 ㄹ 소리 한자도(羅 라 → 나) 뒤에 붙임 */
  const hjSyl = (cho, s) => String.fromCharCode(0xAC00 + cho * 588 + (s.charCodeAt(0) - 0xAC00) % 588);
  /* 첫 글자(성)는 흔한 성씨 한자를 맨 앞에 (많은 순) */
  const HJ_SUR = '金李朴崔鄭姜趙尹張林韓吳徐申權黃安宋柳全洪高文孫梁裵白曺許劉南沈盧丁河郭成車朱禹具辛任羅田閔兪陳池嚴蔡元千方孔康玄咸卞廉楊邊呂秋魯都蘇愼石宣薛馬吉周延房魏表明奇潘王琴玉陸印孟諸卓秦太睦桂皮', HJ_SURI = new Map([...HJ_SUR].map((c, i) => [c, i]));
  function hjCands(s, first) {
    const k = s.charCodeAt(0) - 0xAC00; if (!HJ || k < 0 || k > 11171) return [];
    const cho = Math.floor(k / 588), Y = [2, 3, 6, 7, 12, 17, 20].includes(Math.floor(k % 588 / 28)), L = [s]; /* Y: ㅑㅒㅕㅖㅛㅠㅣ 앞 */
    if (cho === 11 && Y) L.push(hjSyl(5, s), hjSyl(2, s)); else if (cho === 2 && !Y) L.push(hjSyl(5, s)); /* 리 → 이 · 녀 → 여 · 라 → 나 */
    const seen = new Set(), A = [], B = [];
    L.forEach(r => (HJ.get(r) || []).forEach(x => { if (seen.has(x.c)) return; seen.add(x.c); (x.o ? B : A).push(x); }));
    if (first) { const S = A.filter(x => HJ_SURI.has(x.c)).sort((a, b) => HJ_SURI.get(a.c) - HJ_SURI.get(b.c)); return S.concat(A.filter(x => !HJ_SURI.has(x.c)), B); }
    return A.concat(B);
  }
  const hun = x => (x.h || '').split('·')[0];
  function hjPick(bg, i) {
    const d = st.ed, s = d ? [...d.n][i] : ''; if (!s) return;
    hjClose(bg, true);
    const w = document.createElement('div'); w.className = 'un-hjpk'; w.dataset.i = i;
    w.innerHTML = `<div class="un-sh"><h3>${esc(s)} · 한자 고르기<button class="un-hb" data-hjx="close">닫기</button></h3><input type="search" class="un-hjq" placeholder="뜻으로 찾기 (예: 어질, 구슬)" enterkeyhint="search"><div class="un-hjl"><div class="un-q" style="text-align:center;margin-top:16px">한자 목록을 받는 중…</div></div></div>`;
    bg.appendChild(w);
    hjLoad().then(() => { if (w.isConnected) hjList(w); }).catch(() => { const l = w.querySelector('.un-hjl'); if (l) l.innerHTML = '<div class="un-q" style="text-align:center;margin-top:16px">한자 목록(hanja.txt)을 받지 못했어요.<br>아래 획수 칸에 직접 넣어 주세요.</div>'; });
  }
  function hjList(w) {
    const d = st.ed; if (!d) return; const i = +w.dataset.i, s = [...d.n][i], cur = (d.hc || [])[i] || '';
    const q = (w.querySelector('.un-hjq').value || '').trim(), C = hjCands(s, i === 0), F = q ? C.filter(x => x.c === q || x.h.split(/[·\s]+/).some(h => h.startsWith(q))) : C; /* 뜻 낱말 앞부분으로 찾음 (끊어질 ≠ 어질) */
    const one = x => `<button type="button" class="${x.c === cur ? 'on' : ''}" data-hjc="${esc(x.c)}" data-w="${x.w}" data-e="${x.e}" data-h="${esc(hun(x))}"><b>${esc(x.c)}</b><span>${esc(hun(x) || '뜻 모름')} ${esc(s)}</span><small>${x.w}획${x.e >= 0 ? ' · ' + EL[x.e] : ''}</small></button>`;
    const a = F.filter(x => !x.o), b = F.filter(x => x.o);
    w.querySelector('.un-hjl').innerHTML = (cur ? `<div class="un-hjcur">고른 한자 <b>${esc(cur)}</b><button class="un-hb" data-hjx="clear">한자 빼기</button></div>` : '')
      + (F.length ? `<div class="un-hjg">${a.map(one).join('')}</div>${b.length ? `<div class="un-hjsep">그 밖의 한자</div><div class="un-hjg">${b.map(one).join('')}</div>` : ''}`
        : `<div class="un-q" style="text-align:center;margin-top:16px">${q ? '그 뜻의 한자가 없어요' : '이 소리의 한자가 목록에 없어요.<br>아래 획수 칸에 직접 넣어 주세요.'}</div>`);
  }
  function hjClose(bg, keep) {
    const w = bg.querySelector('.un-hjpk'); if (w) w.remove(); if (keep) return;
    const h = bg.querySelector('#unEhj'); if (h && st.ed) h.innerHTML = hjInputs([...st.ed.n], st.ed.hj, st.ed.hc);
  }
  function hjClick(t, bg) {
    const d = st.ed; if (!d) return;
    if (t.dataset.hjp != null) { hjPick(bg, +t.dataset.hjp); return; }
    const w = bg.querySelector('.un-hjpk'); if (!w) return;
    if (t.dataset.hjx === 'close') { hjClose(bg); return; }
    const i = +w.dataset.i, n = [...d.n].length, fit = (a, f) => { const r = Array.isArray(a) ? a.slice(0, n) : []; while (r.length < n) r.push(f); return r; };
    d.hc = fit(d.hc, ''); d.hm = fit(d.hm, ''); d.he = fit(d.he, -1); d.hj = fit(d.hj, 0);
    if (t.dataset.hjx === 'clear') { d.hc[i] = ''; d.hm[i] = ''; d.he[i] = -1; d.hj[i] = 0; }
    else if (t.dataset.hjc) { d.hc[i] = t.dataset.hjc; d.hj[i] = +t.dataset.w || 0; d.hm[i] = t.dataset.h || ''; d.he[i] = +t.dataset.e; }
    hjClose(bg);
  }
  function onSheetIn(e, bg) {
    const t = e.target, d = st.ed; if (!d) return;
    if (t.classList.contains('un-hjq')) { if (e.type === 'input') hjList(t.closest('.un-hjpk')); return; }
    if (t.id === 'unEn') { const o = [...(d.n || '')], nv = t.value.trim(), c = [...nv];
      [['hc', ''], ['hm', ''], ['he', -1], ['hj', 0]].forEach(([k, f]) => { if (Array.isArray(d[k])) d[k] = c.map((x, i) => x === o[i] && d[k][i] != null ? d[k][i] : f); }); /* 바뀐 글자 자리의 한자 · 획은 비움 */
      d.n = nv; if (e.type === 'input') { const w = bg.querySelector('#unEhj'); if (w) w.innerHTML = hjInputs([...d.n], d.hj, d.hc); } }
    if (t.dataset.hj != null) { const a = Array.isArray(d.hj) ? d.hj.slice() : []; a[+t.dataset.hj] = +t.value || 0; d.hj = a; }
  }
  async function onSheet(e, bg) {
    const q = s => bg.querySelector(s);
    if (e.target.classList && e.target.classList.contains('un-hjpk')) { hjClose(bg); return; } /* (1210-612) 한자 고르기 밖을 누르면 닫음 */
    const hx = e.target.closest('[data-hjx],[data-hjc],[data-hjp]'); if (hx) { hjClick(hx, bg); return; }
    const pick = e.target.closest('[data-pick]'), ed = e.target.closest('[data-ed]');
    if (ed) { e.stopPropagation(); editSheet(ed.dataset.ed); return; }
    if (pick) { const id = pick.dataset.pick, slot = pick.dataset.slot;
      if (slot === 'pa') { K.store.set('un.pa', id); if (K.store.str('un.pb', '') === id) K.store.set('un.pb', ''); } else if (slot === 'pb') { K.store.set('un.pb', id); if (K.store.str('un.pa', '') === id) K.store.set('un.pa', ''); } else K.store.set('un.cur', id);
      shClose(); paint(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = st.ed;
    if (b.dataset.sh === 'add') { editSheet(null); return; }
    if (d && b.dataset.g) { d.g = b.dataset.g; q('#unEg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
    if (d && b.dataset.c) { d.cal = b.dataset.c; q('#unEc').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); q('#unElpL').style.display = d.cal === 'l' ? 'flex' : 'none'; return; }
    if (d && b.dataset.b != null) { d.bt = b.dataset.b; q('#unEb').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); return; }
    if (b.dataset.sh === 'del') { const p = byId(st.edId); if (!p) return;
      if (!(await K.ask({ title: `${p.n} 정보를 지울까요?`, text: '이 폰에서 이 사람 정보가 지워지고 되살릴 수 없어요.', yes: '지우기', no: '그대로 두기', danger: true }))) return;
      const L = P().filter(x => x.id !== p.id); saveP(L); IC.clear(); ['un.me', 'un.cur', 'un.pa', 'un.pb'].forEach(k => { if (K.store.str(k, '') === p.id) K.store.set(k, ''); }); if (!meId() && L[0]) K.store.set('un.me', L[0].id);
      shClose(); K.toast('지웠어요'); paint(); return; }
    if (b.dataset.sh === 'me') { K.store.set('un.me', st.edId); K.store.set('un.cur', st.edId); shClose(); paint(); return; }
    if (b.dataset.sh === 'save') {
      d.n = (q('#unEn').value || '').trim(); d.y = +q('#unEy').value; d.m = +q('#unEm').value; d.d = +q('#unEd').value; d.lp = d.cal === 'l' && q('#unElp').checked;
      const hh = +q('#unEh').value; d.t = hh < 0 ? -1 : hh * 60 + (+q('#unEmi').value);
      if (Array.isArray(d.hj)) { d.hj = [...d.n].map((_, i) => +d.hj[i] || 0); if (!d.hj.some(x => x)) d.hj = null; }
      if (Array.isArray(d.hc)) { const hm = d.hm || [], he = d.he || []; d.hc = [...d.n].map((_, i) => d.hc[i] || ''); d.hm = d.hc.map((c, i) => c ? hm[i] || '' : ''); d.he = d.hc.map((c, i) => c && he[i] >= 0 ? +he[i] : -1); if (!d.hc.some(Boolean)) d.hc = d.hm = d.he = null; } /* (1210-612) */
      const warn = m => { q('#unEmsg').textContent = m; };
      if (!d.n) { warn('이름을 넣어 주세요'); return; }
      if (d.g !== 'm' && d.g !== 'f') { warn('성별을 골라 주세요'); return; }
      if (d.cal === 'l') { if (!window.calLun.toSol(d.y, d.m, d.d, d.lp)) { warn(d.lp ? '그해에는 그 윤달이 없어요' : '음력 날짜가 맞지 않아요'); return; } }
      else { const t = new Date(d.y, d.m - 1, d.d); if (t.getMonth() !== d.m - 1) { warn('날짜가 맞지 않아요'); return; } }
      const L = P(); if (st.edId) { const i = L.findIndex(x => x.id === st.edId); if (i >= 0) L[i] = Object.assign({}, d, { id: st.edId }); }
      else { d.id = 'u' + Date.now().toString(36); L.push(d); if (!meId()) K.store.set('un.me', d.id); K.store.set('un.cur', meId() || d.id); }
      saveP(L); IC.clear(); shClose(); paint(); return; }
  }

  /* ---------- 누르기 ---------- */
  function onClick(e) {
    const t = e.target.closest('button,[data-tm]'); if (!t || !box().contains(t)) return;
    const u = t.dataset.un;
    if (u === 'back') { K.back(); return; }
    if (u === 'people') { peopleSheet(''); return; }
    if (u === 'add') { editSheet(null); return; }
    if (u === 'edit') { const c = curP(); if (c) editSheet(c.id); return; }
    if (u === 'pa' || u === 'pb') { peopleSheet(u); return; }
    if (t.dataset.tab) { st.tab = t.dataset.tab; K.store.set('un.tab', st.tab); paint(); window.scrollTo(0, 0); return; }
    if (t.dataset.gs) { st.gs = t.dataset.gs; K.store.set('un.gs', st.gs); paint(); return; }
    if (t.dataset.ty != null) { st.ty = +t.dataset.ty; st.tm = 0; paint(); return; }
    if (t.dataset.tm) { st.tm = +t.dataset.tm; paint(); return; }
    if (t.dataset.lo === 're') { st.lr = (st.lr || 0) + 1; paint(); return; }
    if (t.dataset.lo === 'cp') { loCopy(); return; }
    if (t.dataset.bt) { const [w, v] = t.dataset.bt.split(':'), [pa, pb] = pairP(), p = w === 'a' ? pa : pb; if (!p) return; const L = P(), i = L.findIndex(x => x.id === p.id); if (i >= 0) { L[i].bt = L[i].bt === v ? '' : v; saveP(L); IC.clear(); paint(); } return; }
  }

  let bound = false;
  window.unUI = {
    show() { const B = box(); if (!B) return; if (!bound) { B.addEventListener('click', onClick); bound = true; }
      const go = () => paint(); if (window.calLun) go(); else { B.innerHTML = '<div class="un-empty"><p>여는 중…</p></div>'; K.loadCal().then(go).catch(() => { B.innerHTML = '<div class="un-empty"><p>음력 표(cal.js)를 받지 못했어요</p></div>'; }); } },
    back() { const pk = document.querySelector('.un-hjpk'); if (pk) { hjClose(pk.parentNode); return true; } if (st.sheet) { shClose(); return true; } return false; }, /* (1210-612) 한자 고르기 먼저 닫음 */
    hide() { shClose(); }
  };
})();
