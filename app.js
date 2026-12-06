// 앱 코드 (index.html이 부름). 이 파일을 고쳐 올릴 때는 index.html의 app.js?v= 값도 바꿔야 휴대폰이 예전 파일을 쓰지 않아요
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // ---------- 앱 안 팝업 (휴대폰 기본 창 대신: 맨 위 주소 줄 없이, [아니오] [네]) ----------
  // appAsk({ icon, title, text, yes, no, danger }) → true/false
  // input을 주면 이름 칸이 있는 팝업 → 쓴 글자 또는 null (취소)
  function appAsk(o) {
    return new Promise(done => {
      const wrap = document.createElement('div');
      wrap.className = 'ask-bg';
      const inp = o.input != null;
      wrap.innerHTML = `<div class="ask-card" role="dialog" aria-modal="true">
        ${o.icon ? `<div class="ask-ic${o.danger ? ' red' : ''}">${o.icon}</div>` : ''}
        ${o.title ? `<div class="ask-tt">${esc(o.title)}</div>` : ''}
        ${o.text ? `<div class="ask-tx">${esc(o.text).replace(/\n/g, '<br>')}</div>` : ''}
        ${inp ? `<input class="ask-in" value="${esc(o.input)}" placeholder="${esc(o.placeholder || '')}" maxlength="30">` : ''}
        <div class="ask-bt"><button class="no">${esc(o.no || (inp ? '취소' : '아니오'))}</button><button class="yes${o.danger ? ' red' : ''}">${esc(o.yes || (inp ? '확인' : '네'))}</button></div>
      </div>`;
      // 전체 화면(블박)이나 설정 창 같은 맨 위 창이 열려 있으면 그 안에 띄움 (그 밖에 붙이면 그 창 뒤에 가려 안 보임)
      const top = document.fullscreenElement || [...document.querySelectorAll('dialog[open]')].find(d => { try { return d.matches(':modal'); } catch { return false; } });
      (top || document.body).appendChild(wrap);
      requestAnimationFrame(() => wrap.classList.add('on'));
      const field = wrap.querySelector('.ask-in');
      if (field) setTimeout(() => { field.focus(); field.select(); }, 60);
      let closed = false;
      const close = v => {
        if (closed) return; closed = true;
        wrap.classList.remove('on'); setTimeout(() => wrap.remove(), 180);
        document.removeEventListener('keydown', key, true);
        done(v);
      };
      const ok = () => close(inp ? field.value : true), no = () => close(inp ? null : false);
      // 바깥을 누르거나 Esc: 보통은 '아니오'와 같음. outside를 주면 그 값 (예: 업로드 취소는 null)
      const out = () => 'outside' in o ? close(o.outside) : no();
      const key = e => { if (e.key === 'Escape') { e.preventDefault(); out(); } else if (e.key === 'Enter' && inp) { e.preventDefault(); ok(); } };
      document.addEventListener('keydown', key, true);
      wrap.addEventListener('click', e => { if (e.target === wrap) out(); });
      wrap.querySelector('.no').addEventListener('click', no);
      wrap.querySelector('.yes').addEventListener('click', ok);
    });
  }
  window.appAsk = appAsk; // 지도(map.js)에서도 같은 팝업

  // =====================================================================
  // 저장소: 읽기·쓰기 공통 함수 (손상된 값·용량 초과에도 멈추지 않게)
  // =====================================================================
  const broken = [];
  const store = {
    get(key, fallback, check) {
      let raw = null;
      try { raw = localStorage.getItem(key); } catch { return fallback; }
      if (raw == null) return fallback;
      try {
        const v = JSON.parse(raw);
        if (check && !check(v)) throw new Error('형식이 맞지 않음');
        return v;
      } catch {
        try { localStorage.setItem(key + '.broken', raw); localStorage.removeItem(key); } catch {}
        broken.push(key);
        return fallback;
      }
    },
    str(key, fallback = '') { try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; } },
    set(key, value) {
      const s = typeof value === 'string' ? value : JSON.stringify(value);
      try { localStorage.setItem(key, s); return true; } catch {}
      // 꽉 찼으면 큰 캐시(CCTV 목록, 충전소 목록)부터 지우고 한 번 더
      try {
        Object.keys(localStorage).filter(k => k !== key && /^(cctv\.index\.|ev\.region\.)/.test(k)).forEach(k => localStorage.removeItem(k));
        localStorage.setItem(key, s); return true;
      } catch { return false; }
    },
    del(key) { try { localStorage.removeItem(key); } catch {} },
  };
  const isArr = Array.isArray;
  const isObj = v => !!v && typeof v === 'object' && !isArr(v);
  const finite = v => Number.isFinite(+v);

  // =====================================================================
  // 요청: 시간 제한 · 취소 · 같은 요청 공유 · 동시 개수 제한 · 화면별 요청 번호
  // =====================================================================
  const abortErr = () => { const e = new Error('취소됨'); e.name = 'AbortError'; return e; };
  const isAbort = e => !!e && e.name === 'AbortError';

  async function getText(url, { timeout = 10000, signal } = {}) {
    if (signal && signal.aborted) throw abortErr();
    const ctl = new AbortController();
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; ctl.abort(); }, timeout);
    const onAbort = () => ctl.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await fetch(url, { signal: ctl.signal });
      const text = await res.text();
      return { res, text };
    } catch (e) {
      if (timedOut) throw new Error(`서버가 ${timeout / 1000}초 동안 응답하지 않았어요`);
      if (signal && signal.aborted) throw abortErr();
      throw new Error('서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
    } finally {
      clearTimeout(t);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // 같은 요청이 진행 중이면 새로 보내지 않고 함께 기다림. 기다리는 쪽이 모두 취소하면 실제 요청도 끊음
  const inflight = new Map();
  function shared(key, make, signal) {
    let e = inflight.get(key);
    if (e && e.ctl.signal.aborted) { inflight.delete(key); e = null; } // 이미 취소된 요청에는 붙지 않고 새로 보냄
    if (!e) {
      const ctl = new AbortController();
      e = { ctl, users: 0 };
      e.p = make(ctl.signal).finally(() => { if (inflight.get(key) === e) inflight.delete(key); });
      e.p.catch(() => {});
      inflight.set(key, e);
    }
    e.users++;
    return new Promise((resolve, reject) => {
      let settled = false;
      const leave = () => {
        if (settled) return; settled = true; e.users--;
        if (e.users <= 0) { e.ctl.abort(); if (inflight.get(key) === e) inflight.delete(key); } // 취소하는 순간 목록에서도 바로 뺌
        reject(abortErr());
      };
      if (signal) { if (signal.aborted) return leave(); signal.addEventListener('abort', leave, { once: true }); }
      e.p.then(v => { if (settled) return; settled = true; signal && signal.removeEventListener('abort', leave); resolve(v); },
               err => { if (settled) return; settled = true; signal && signal.removeEventListener('abort', leave); reject(err); });
    });
  }

  // 실제 API 요청 기준으로 동시에 max개까지만
  function makeLimiter(max) {
    let running = 0; const q = [];
    const pump = () => {
      while (running < max && q.length) {
        const job = q.shift();
        if (job.signal && job.signal.aborted) { job.reject(abortErr()); continue; }
        running++;
        Promise.resolve().then(job.fn).then(job.resolve, job.reject).finally(() => { running--; pump(); });
      }
    };
    return {
      run(fn, signal) { return new Promise((resolve, reject) => { q.push({ fn, signal, resolve, reject }); pump(); }); },
      clear() { q.splice(0).forEach(j => j.reject(abortErr())); },
    };
  }
  const evQueue = makeLimiter(4);

  // 화면 영역별 요청 번호: 새 요청을 시작하면 이전 요청은 취소되고, 늦게 온 결과는 버림
  const areas = {};
  function begin(name) {
    const a = areas[name] || (areas[name] = { n: 0, ctl: null });
    if (a.ctl) a.ctl.abort();
    a.ctl = new AbortController(); a.n++;
    return { n: a.n, signal: a.ctl.signal };
  }
  const current = (name, n) => !!areas[name] && areas[name].n === n;
  function cancel(name) { const a = areas[name]; if (!a) return; if (a.ctl) a.ctl.abort(); a.ctl = null; a.n++; }
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // =====================================================================
  // 설정값
  // =====================================================================
  // 인증키 (개인용). 설정에서 바꾸는 칸은 없음: 키를 바꿀 때는 여기를 고침
  const DEFAULT_ITS_KEY = '0fa512e2f1d442a9b1b59559922f7478'; // 월 50,000건 (2026-11 증설)
  const DEFAULT_EV_KEY = 'f52be3b0e502e99c69aeb7b7db55d9ff7b8f9a35eb046e4d3aa94089e7ff79cd';
  const API = 'https://openapi.its.go.kr:9443/cctvInfo';
  const KOREA = { minX: 124.5, maxX: 131.0, minY: 33.0, maxY: 38.7 };
  const LS = { key: 'cctv.apiKey', menus: 'cctv.menus', menusOnce: 'cctv.menusOnce', stars: 'cctv.stars', oldFavs: 'cctv.favs', lastRoute: 'cctv.lastRoute', index: t => `cctv.index.${t}` };
  // 전국 CCTV 목록 3일. ITS가 가끔 CCTV를 빠뜨려서(2026-12-06 호남선 반월·동림·서광주) 새로 받을 때 바로 지우지 않음:
  // 서로 다른 날 3번 연속 빠졌을 때만 지움, 크게 줄어든 목록(10% 넘게)은 서버 오류로 보고 받지 않음 (loadIndex)
  const INDEX_TTL = 3 * 24 * 3600 * 1000;
  const IDX_MISS_MAX = 3, IDX_SHRINK = 0.9, IDX_REJ_MAX = 3;
  const URL_TTL = 10 * 60 * 1000;          // 영상 주소 10분
  const diag = { segDur: null };

  // ===== 광주 메뉴 =====
  const DEFAULT_MENUS = [
    { name: '광주', sub: '호남고속도로', items: [
      { find: '광주영업소', road: '호남', type: 'ex' },
      { find: '산월', road: '호남', type: 'ex' }, { find: '반월', road: '호남', type: 'ex' }, { find: '동림', road: '호남', type: 'ex' },
      { find: '서광주', road: '호남', type: 'ex' }, { find: '용봉', road: '호남', type: 'ex' }, { find: '문흥', road: '호남', type: 'ex' },
    ] },
    // 위 [순환도로] 탭 (2026-12-05 추가). 광주교통정보센터 영상. once: 예전에 쓰던 휴대폰에도 한 번만 넣어 줌
    { name: '광주', sub: '순환도로', once: true, items: [
      { find: '산월IC', road: '북문대로', type: 'gj' }, { find: '서창IC', road: '상무대로', type: 'gj' },
      { find: '서광주역교차로', road: '제2순환도로', type: 'gj' }, { find: '풍암IC', road: '회재로', type: 'gj' },
    ] },
  ];
  // ===== 광주 시내 CCTV (광주광역시교통정보센터 홈페이지가 쓰는 목록, 2026-12-05 추가) =====
  // 공식 오픈API가 아니라서 목록은 하루 한 번만 받고, 영상은 누를 때만 엶. 영상 주소가 http로 와서 https로 바꿔 씀
  const GJ_LIST = 'https://www.gjtic.go.kr/cctvList';
  const GJ_TTL = 24 * 3600 * 1000;
  const GJ_SRC = '광주교통정보센터 제공';
  const gjUrls = new Map(); // CCTV id → 영상 주소

  // ===== 지점 좌표 [위도, 경도] =====
  // 분기점(JC) 좌표는 표준노드링크에서 두 노선이 실제로 만나는 곳 (2026-12-02 고침: 천안·논산·서평택·고창·장성·김제·서완주·신갈·안산·월곶·조남·둔대)
  const P = {
    hannam: [37.528, 127.016], yangjae: [37.462, 127.040], pangyoJC: [37.408, 127.098], singalJC: [37.2902, 127.1036],
    suwonSingal: [37.268, 127.108], osan: [37.150, 127.080], anseong: [37.005, 127.135], ipjang: [36.940, 127.190], cheonanJC: [36.775, 127.1775],
    mokcheon: [36.700, 127.270], namiJC: [36.5989, 127.4223], hoedeokJC: [36.4054, 127.4187], sintanjin: [36.4402, 127.4202],
    jeongan: [36.580, 127.120], gongju: [36.450, 127.100], yuseong: [36.370, 127.330], gyeryong: [36.250, 127.200], nonsanJC: [36.0826, 127.1014],
    hanamJC: [37.5331, 127.1917], gyeonggiGwangju: [37.3772, 127.3192], hobeopJC: [37.2355, 127.4274], iljuk: [37.0887, 127.4504],
    jincheon: [36.8692, 127.4742], ochang: [36.7151, 127.4434],
    // 외곽순환 남쪽 (하남JC → 조남JC)·포승JC (서해안 ↔ 서부내륙)
    seohanam: [37.5156, 127.1515], songpa: [37.4749, 127.1299], seongnamIC: [37.4274, 127.1253], pyeongchon: [37.3790, 126.9577], poseungJC: [36.9696, 126.8717],
    guri: [37.610, 127.140], seongnamE: [37.470, 127.170], yonginE: [37.250, 127.250], anseongSS: [37.030, 127.270],
    uijeongbu: [37.740, 127.070], toegyewon: [37.650, 127.150], hanamRing: [37.550, 127.190], seongnamRing: [37.440, 127.140],
    ilsan: [37.680, 126.770], gimpo: [37.580, 126.780], gyeyang: [37.540, 126.750], songnae: [37.490, 126.770],
    siheungRing: [37.410, 126.820], jonamJC: [37.3696, 126.8686],
    geumcheon: [37.455, 126.895], iljikJC: [37.420, 126.880], ansanJC: [37.3437, 126.8625], bibong: [37.220, 126.870], songsanSH: [37.100, 126.860],
    seopyeongtaekJC: [37.0543, 126.8883], haengdamdo: [36.945, 126.807], dangjin: [36.900, 126.700], seosan: [36.740, 126.540], haemi: [36.700, 126.560],
    hongseong: [36.580, 126.620], daecheon: [36.330, 126.600], chunjangdae: [36.170, 126.620], seocheon: [36.070, 126.700],
    donggunsan: [35.950, 126.760], gimjeJC: [35.8375, 126.840], buan: [35.730, 126.730], julpo: [35.580, 126.660], gochangJC: [35.4197, 126.6547],
    seochangJC: [37.433, 126.748], wolgotJC: [37.3765, 126.767], gunpo: [37.330, 126.930], bukSuwon: [37.300, 127.000], dongSuwon: [37.270, 127.060],
    songsan: [37.240, 126.760], seowanjuJC: [35.8085, 127.0264],
    // 호남선 (논산JC → 광주)
    yeosan: [36.070, 127.070], iksan: [35.980, 127.030], gimjeIC: [35.790, 126.960], taein: [35.660, 126.920], jeongeup: [35.570, 126.860],
    baekyangsa: [35.420, 126.820], jangseongJC: [35.3301, 126.8046], gwangjuEnd: [35.2237, 126.9568], // 광주 끝 = 고서JC (서광주·용봉·동광주·문흥 포함)
    bukyi: [35.360, 126.720],
    namAnseongJC: [36.9765, 127.3211], anseongJC: [37.0362, 127.1388], // 서울세종 끝 ↔ 평택제천 ↔ 경부가 만나는 곳
    // 서부내륙 경로 (수원광명 → 평택화성 → 서부내륙 → 서천공주/당진영덕). 표준노드링크 IC·JC 위치
    sohaJC: [37.4404, 126.8997], namgwangmyeong: [37.4148, 126.8617], dongsiheung: [37.392, 126.862], dundaeJC: [37.3267, 126.9249],
    namgunpo: [37.3213, 126.9279], geumgok: [37.2794, 126.9505], bongdam: [37.224, 126.960],
    seoosanJC: [37.175, 126.995], hyangnam: [37.130, 126.998], eoyeon: [37.055, 126.989], oseong: [37.013, 126.990],
    anjung: [36.968, 126.966], hyeondeokJC: [36.932, 126.918], yeongin: [36.873, 126.923], sinam: [36.750, 126.816], yesanJC: [36.670, 126.787],
    cheongyang: [36.435, 126.785], buyeoJC: [36.283, 126.833], seobuyeo: [36.239, 126.793], dongseocheonJC: [36.0587, 126.7731],
    sinyang: [36.593, 126.865], yugu: [36.565, 126.975], magoksa: [36.493, 127.027], seogongjuJC: [36.485, 127.063], gongjuJC: [36.4896, 127.0938],
  };
  // 노선: road = 대표 이름, exact = ITS에서 쓰는 정확한 노선 이름(먼저 찾음), alt = 다른 이름, not = 들어가면 안 되는 말
  const R = {
    gb: { road: '경부', exact: ['경부선'] },
    cn: { road: '천안논산', exact: ['천안논산선', '논산천안선'] },
    hnj: { road: '호남지선', exact: ['호남지선', '호남선지선', '호남선(지선)'] },
    hn: { road: '호남', exact: ['호남선'], not: ['지선'] },
    jb: { road: '중부', exact: ['중부선'], not: ['내륙', '제2'] }, // 중부내륙선·제2중부선은 다른 길
    ss: { road: '서울세종', exact: ['서울세종선', '세종포천선', '구리세종선'], alt: ['세종포천', '구리포천'] },
    ring: { road: '수도권제1순환', exact: ['수도권제1순환선'], alt: ['외곽순환'] },
    sh: { road: '서해안', exact: ['서해안선'] },
    yd: { road: '영동', exact: ['영동선'] },
    pt: { road: '평택시흥', exact: ['평택시흥선'], alt: ['제2서해안'] },
    smg: { road: '새만금포항', exact: ['새만금포항선(새만금-전주)', '새만금포항선', '새만금전주선'], alt: ['새만금전주'] },
    gd: { road: '고창담양', exact: ['고창담양선'] },
    pj: { road: '평택제천', exact: ['평택제천선'] }, // 서울세종 끝(남안성JC) → 경부(안성JC) 사이 연결 구간. ITS 소통정보 자료는 없음(회색)
    sgm: { road: '수원광명', exact: ['수원광명선'] },
    phs: { road: '평택화성', exact: ['평택화성선'] },
    sbn: { road: '서부내륙', exact: ['서부내륙선', '서부내륙선(평택부여)'] },
    sgj: { road: '서천공주', exact: ['서천공주선'] },
    dy: { road: '당진영덕', exact: ['당진영덕선', '당진대전선', '청주영덕선'], alt: ['당진대전', '청주영덕'] }, // CCTV 이름은 '당진대전선', 도로공사 휴게소 목록은 '청주영덕선'
  };
  const seg = (r, ...path) => ({ ...R[r], key: r, path });
  // 노선 대표 선(ROAD_LINES)에 없는 갈래·구간은 따로 그린 선(SEG_LINES)으로 실제 도로 모양을 맞춤
  const segL = (r, line, ...path) => ({ ...seg(r, ...path), line });
  // '호남' → '호남선'. '제2순환도로'·'상무대로'처럼 '로'로 끝나는 시내 도로 이름은 그대로
  const roadName = r => r.endsWith('선') || r.endsWith('로') ? r : r + '선';

  const SH_TO_SEOCHEON = [P.seopyeongtaekJC, P.haengdamdo, P.dangjin, P.seosan, P.haemi, P.hongseong, P.daecheon, P.chunjangdae, P.seocheon];
  const SH_TO_GIMJE = [...SH_TO_SEOCHEON, P.donggunsan, P.gimjeJC];
  const GB_SEOUL = [P.hannam, P.yangjae, P.pangyoJC, P.singalJC, P.osan, P.anseong, P.ipjang, P.cheonanJC];
  const CN = seg('cn', P.cheonanJC, P.jeongan, P.gongju, P.nonsanJC);
  const HNJ = seg('hnj', P.hoedeokJC, P.yuseong, P.gyeryong, P.nonsanJC);
  const SMG = seg('smg', P.gimjeJC, P.seowanjuJC);
  // 서부내륙 경로 공통 구간: 봉담 → 평택화성 → 서부내륙(→ 부여JC 또는 → 예산JC) → 서천공주(부여JC → 동서천JC)
  const PHS = seg('phs', P.seoosanJC, P.hyangnam, P.eoyeon, P.oseong);
  const SBN_BUYEO = seg('sbn', P.anjung, P.hyeondeokJC, P.yeongin, P.sinam, P.yesanJC, P.cheongyang, P.buyeoJC);
  const SGJ = seg('sgj', P.buyeoJC, P.seobuyeo, P.dongseocheonJC);

  const ORIGINS = ['서울', '인천', '수원'];
  // CCTV 경로: 상습 정체 구간(논산 부근)까지
  const ROUTES = [
    { id: 'seoul-gb-cn', from: '서울', area: '강남', label: '경부→천안논산', segs: [seg('gb', ...GB_SEOUL), CN] },
    // 남양주·하남에서 출발 (네이버 지도 추천, 2026-12-03 추가): 중부 → 경부(남이JC~회덕JC) → 호남지선
    { id: 'seoul-jb-hnj', from: '서울', area: '동부', label: '중부→호남지선', segs: [
      seg('jb', P.hanamJC, P.gyeonggiGwangju, P.hobeopJC, P.iljuk, P.jincheon, P.ochang, P.namiJC), segL('gb', 'gbNami', P.namiJC, P.sintanjin, P.hoedeokJC), HNJ] },
    // 남양주·하남에서 출발 (네이버 지도 추천, 2026-12-03 추가): 외곽순환(하남JC → 판교 → 평촌 → 조남JC) → 서해안 → 포승JC → 서부내륙 → 서천공주 → 서해안 → 고창담양
    { id: 'seoul-ring-sbn', from: '서울', area: '동부', label: '외곽순환→서해안→서부내륙', segs: [
      segL('ring', 'ringS', P.hanamJC, P.seohanam, P.songpa, P.seongnamIC, P.pangyoJC, P.pyeongchon, P.jonamJC),
      seg('sh', P.jonamJC, P.ansanJC, P.bibong, P.songsanSH, P.seopyeongtaekJC, P.poseungJC),
      segL('sbn', 'sbnPoseung', P.poseungJC, P.hyeondeokJC), seg('sbn', P.hyeondeokJC, P.yeongin, P.sinam, P.yesanJC, P.cheongyang, P.buyeoJC), SGJ] },
    { id: 'seoul-ss-cn', from: '서울', area: '동북부', label: '서울세종→경부→천안논산', segs: [
      seg('ss', P.guri, P.seongnamE, P.yonginE, P.namAnseongJC), seg('pj', P.namAnseongJC, P.anseongJC), seg('gb', P.anseongJC, P.ipjang, P.cheonanJC), CN] },
    { id: 'seoul-ring-gb', from: '서울', area: '북부', label: '외곽순환→경부→천안논산', segs: [
      seg('ring', P.uijeongbu, P.toegyewon, P.hanamRing, P.seongnamRing, P.pangyoJC), seg('gb', P.pangyoJC, P.singalJC, P.osan, P.anseong, P.ipjang, P.cheonanJC), CN] },
    { id: 'seoul-ring-sh', from: '서울', area: '북부', label: '외곽순환→서해안', segs: [
      seg('ring', P.ilsan, P.gimpo, P.gyeyang, P.songnae, P.siheungRing, P.jonamJC), seg('sh', P.jonamJC, P.ansanJC, P.bibong, P.songsanSH, ...SH_TO_SEOCHEON)] },
    { id: 'seoul-sh', from: '서울', area: '서남부', label: '서해안', segs: [seg('sh', P.geumcheon, P.iljikJC, P.ansanJC, P.bibong, P.songsanSH, ...SH_TO_SEOCHEON)] },
    { id: 'seoul-pt', from: '서울', area: '서남부', label: '평택시흥→서해안', segs: [
      seg('sh', P.geumcheon, P.iljikJC, P.ansanJC), seg('yd', P.ansanJC, P.wolgotJC), seg('pt', P.wolgotJC, P.songsan, P.seopyeongtaekJC), seg('sh', ...SH_TO_SEOCHEON)] },
    { id: 'seoul-smg', from: '서울', area: '서남부', label: '서해안→새만금', segs: [seg('sh', P.geumcheon, P.iljikJC, P.ansanJC, P.bibong, P.songsanSH, ...SH_TO_GIMJE), SMG] },
    // 서부내륙고속도로 경로 (네이버 지도 추천, 2026-12-02 추가): 수원광명 → 평택화성 → 서부내륙 → 서천공주 → 서해안 → 고창담양
    { id: 'seoul-sbn', from: '서울', area: '서남부', label: '서부내륙→서해안', segs: [
      seg('sgm', P.sohaJC, P.namgwangmyeong, P.dongsiheung, P.namgunpo, P.geumgok, P.bongdam), PHS, SBN_BUYEO, SGJ] },
    { id: 'incheon-sh', from: '인천', label: '영동→서해안', segs: [seg('yd', P.seochangJC, P.wolgotJC, P.ansanJC), seg('sh', P.ansanJC, P.bibong, P.songsanSH, ...SH_TO_SEOCHEON)] },
    { id: 'incheon-pt', from: '인천', label: '평택시흥→서해안', segs: [seg('yd', P.seochangJC, P.wolgotJC), seg('pt', P.wolgotJC, P.songsan, P.seopyeongtaekJC), seg('sh', ...SH_TO_SEOCHEON)] },
    { id: 'incheon-pt-smg', from: '인천', label: '평택시흥→서해안→새만금', segs: [seg('yd', P.seochangJC, P.wolgotJC), seg('pt', P.wolgotJC, P.songsan, P.seopyeongtaekJC), seg('sh', ...SH_TO_GIMJE), SMG] },
    { id: 'incheon-gb-cn', from: '인천', label: '영동→경부→천안논산', segs: [
      seg('yd', P.seochangJC, P.wolgotJC, P.ansanJC, P.gunpo, P.bukSuwon, P.dongSuwon, P.singalJC), seg('gb', P.singalJC, P.osan, P.anseong, P.ipjang, P.cheonanJC), CN] },
    { id: 'incheon-sbn-sh', from: '인천', label: '서부내륙→서해안', segs: [
      seg('yd', P.seochangJC, P.wolgotJC, P.ansanJC, P.dundaeJC), seg('sgm', P.namgunpo, P.geumgok, P.bongdam), PHS, SBN_BUYEO, SGJ] },
    { id: 'incheon-sbn-cn', from: '인천', label: '서부내륙→천안논산', segs: [
      seg('yd', P.seochangJC, P.wolgotJC, P.ansanJC, P.dundaeJC), seg('sgm', P.namgunpo, P.geumgok, P.bongdam), PHS,
      seg('sbn', P.anjung, P.hyeondeokJC, P.yeongin, P.sinam, P.yesanJC), seg('dy', P.yesanJC, P.sinyang, P.yugu, P.magoksa, P.seogongjuJC, P.gongjuJC),
      seg('cn', P.gongjuJC, P.gongju, P.nonsanJC)] },
    { id: 'suwon-gb-cn', from: '수원', label: '경부→천안논산', segs: [seg('gb', P.suwonSingal, P.osan, P.anseong, P.ipjang, P.cheonanJC), CN] },
    { id: 'suwon-sbn', from: '수원', label: '서부내륙→서해안', segs: [seg('sgm', P.geumgok, P.bongdam), PHS, SBN_BUYEO, SGJ] },
    { id: 'suwon-sh', from: '수원', label: '영동→서해안', segs: [seg('yd', P.bukSuwon, P.gunpo, P.ansanJC), seg('sh', P.ansanJC, P.bibong, P.songsanSH, ...SH_TO_SEOCHEON)] },
  ];
  // 전기차충전 경로: CCTV 경로 + 광주까지 연장
  const HN_FROM_NONSAN = seg('hn', P.nonsanJC, P.yeosan, P.iksan, P.seowanjuJC, P.gimjeIC, P.taein, P.jeongeup, P.baekyangsa, P.jangseongJC, P.gwangjuEnd);
  const HN_FROM_SEOWANJU = seg('hn', P.seowanjuJC, P.gimjeIC, P.taein, P.jeongeup, P.baekyangsa, P.jangseongJC, P.gwangjuEnd);
  const EV_ROUTES = ROUTES.map(r => {
    const segs = r.segs.slice();
    const last = segs[segs.length - 1];
    if (last.road === '천안논산' || last.road === '호남지선') segs.push(HN_FROM_NONSAN);
    else if (last.road === '새만금포항') segs.push(HN_FROM_SEOWANJU);
    else if (last.road === '서천공주') segs.push(seg('sh', P.dongseocheonJC, P.donggunsan, P.buan, P.julpo, P.gochangJC), seg('gd', P.gochangJC, P.bukyi, P.jangseongJC), seg('hn', P.jangseongJC, P.gwangjuEnd));
    else if (last.road === '서해안') {
      segs[segs.length - 1] = { ...last, path: [...last.path, P.donggunsan, P.buan, P.julpo, P.gochangJC] };
      segs.push(seg('gd', P.gochangJC, P.bukyi, P.jangseongJC), seg('hn', P.jangseongJC, P.gwangjuEnd));
    }
    return { ...r, segs };
  });

  // =====================================================================
  // 상태
  // =====================================================================
  const validStar = s => isObj(s) && typeof s.id === 'string' && typeof s.name === 'string' && finite(s.x) && finite(s.y);
  // 기본 메뉴 구분: 이름 + 작은 글씨 (광주 · 호남고속도로 / 광주 · 순환도로)
  const menuKey = m => m.name + '|' + (m.sub || '');
  function loadMenus() {
    const m = store.get(LS.menus, null, v => isArr(v) && v.length && v.every(x => isObj(x) && typeof x.name === 'string' && isArr(x.items)));
    if (m) { addDefaultsTo(m); return m; }
    const menus = JSON.parse(JSON.stringify(DEFAULT_MENUS));
    store.set(LS.menusOnce, DEFAULT_MENUS.filter(d => d.once).map(menuKey));
    const old = store.get(LS.oldFavs, [], isArr).filter(validStar);
    if (old.length) menus.push({ name: '내 CCTV', items: old });
    return menus;
  }
  function addDefaultsTo(menus) {
    // 새로 생긴 기본 메뉴(once)는 한 번만 넣음: 그 뒤에 지우면 다시 넣지 않음
    const added = store.get(LS.menusOnce, [], isArr);
    for (const def of DEFAULT_MENUS) {
      if (!def.once || added.includes(menuKey(def))) continue;
      added.push(menuKey(def));
      if (!menus.some(x => menuKey(x) === menuKey(def))) menus.push(JSON.parse(JSON.stringify(def)));
    }
    store.set(LS.menusOnce, added);
    for (const def of DEFAULT_MENUS) {
      const m = menus.find(x => menuKey(x) === menuKey(def)); if (!m) continue;
      // 이름이 그 말로 시작하는지로 판단 ('광주영업소'가 '동광주영업소'에 걸리지 않게)
      const same = (it, d) => it.find === d.find || (it.name && splitName(it.name).place.startsWith(d.find));
      const has = d => m.items.some(it => same(it, d));
      // 고치기: 기본 항목이 노선이 다른 CCTV로 저장됐으면(예: '반월' → 영동선 반월육교) 다시 찾게 비움 (2026-12-06)
      // (camRoadOk는 아래에 있어 여기서는 아직 못 씀: 같은 계산을 그대로)
      def.items.forEach(d => {
        if (!d.road) return;
        m.items.forEach((it, j) => {
          if (it.find === d.find && it.name && !norm(splitName(it.name).road || it.name).includes(norm(d.road))) m.items[j] = { ...d };
        });
      });
      def.items.forEach((d, i) => {
        if (has(d)) return;
        const prev = def.items[i - 1];
        const at = prev ? m.items.findIndex(it => same(it, prev)) : -1;
        m.items.splice(at >= 0 ? at + 1 : i === 0 ? 0 : m.items.length, 0, { ...d }); // 기본 목록의 첫 항목은 맨 위에
      });
    }
    store.set(LS.menus, menus);
  }
  const state = {
    mode: 'cctv',
    // 인증키는 앱 안의 키만 (설정에서 바꾸는 칸을 뺐으므로 예전에 휴대폰에 넣어 둔 키는 안 씀)
    key: DEFAULT_ITS_KEY,
    menus: loadMenus(),
    stars: store.get(LS.stars, [], isArr).filter(validStar),
    view: 'home',
    searchType: 'ex',
    index: {},             // type -> { t, list }
    urlCache: new Map(),   // id -> { url, t }
  };
  const lastRoute = store.get(LS.lastRoute, {}, isObj);
  const saveMenus = () => store.set(LS.menus, state.menus);
  const saveStars = () => store.set(LS.stars, state.stars);
  // 메뉴 화면 = 광주 메뉴처럼 영상 카드가 늘어서서 같이 재생되는 화면 ('m0'… 내 메뉴, 'fav' ⭐ 즐겨찾기)
  const isMenuView = () => state.view.startsWith('m') || state.view === 'fav';
  // 기본 '광주 · 호남고속도로' 메뉴 (광주영업소·산월·동림 등) 자리. 없으면 -1
  const honamMenu = () => { const i = state.menus.findIndex(m => m.sub === '호남고속도로'); return i >= 0 ? i : state.menus.findIndex(m => m.name === '광주' && m.sub !== '순환도로'); };
  // '광주 · 순환도로' 메뉴 (산월IC·서창IC·서광주역교차로·풍암IC) 자리. 없으면 -1
  const ringMenu = () => state.menus.findIndex(m => m.sub === '순환도로');
  const isHome = () => state.view === 'home';
  // ⭐ 즐겨찾기 화면의 목록은 CCTV 즐겨찾기 그대로 (순서 바꾸기·빼기도 즐겨찾기에 바로)
  const FAV_MENU = { name: '⭐ 즐겨찾기', fav: true, get items() { return state.stars; }, set items(v) { state.stars = v; } };
  const menu = () => state.view === 'fav' ? FAV_MENU : state.menus[+state.view.slice(1)];
  // CCTV 경로도 광주까지 전체 (전기차·사고정보와 같은 경로)
  const route = () => EV_ROUTES.find(r => r.id === state.view.slice(2));
  // CCTV 경로 방향: 'down' 하행(서울·인천·수원 → 광주) / 'up' 상행(광주 → 서울·인천·수원)
  let cctvDir = store.str('cctv.dir', 'down') === 'up' ? 'up' : 'down';
  const isStar = id => state.stars.some(s => s.id === id);
  // ↔ 좌우 반전: CCTV마다 따로 기억 (어느 화면에서 열어도 같은 CCTV면 반전). 영상 칸(.screen)의 data-cam은 playInto가 넣음
  const flips = new Set(store.get('cctv.flip', [], isArr).filter(x => typeof x === 'string'));
  function flipPaint(sc) {
    const on = !!sc.dataset.cam && flips.has(sc.dataset.cam);
    sc.classList.toggle('flipped', on);
    $$('[data-flipbtn]', sc).forEach(b => { b.classList.toggle('on', on); b.title = on ? '좌우 반전 끄기' : '좌우 반전'; });
  }
  function flipToggle(id) {
    if (!id) return;
    if (flips.has(id)) flips.delete(id); else flips.add(id);
    store.set('cctv.flip', [...flips]);
    $$('.screen[data-cam]').forEach(flipPaint);
    $$('#feed [data-act="flip"]').forEach(b => { const c = b.closest('.card'); if (c) b.textContent = flips.has(c.dataset.id) ? '↔ 좌우 반전 끄기' : '↔ 좌우 반전'; });
  }
  // 영상 칸의 ↔ 버튼 (경로 화면 플레이어·지도 CCTV 창·검색·사고 영상). 메뉴·즐겨찾기 카드는 ⋯ 메뉴에서
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-flipbtn]'); if (!b) return;
    const sc = b.closest('.screen'); if (!sc || !sc.dataset.cam) return;
    e.stopPropagation(); flipToggle(sc.dataset.cam);
  });
  const camId = c => `${c.type}|${c.name}|${(+c.x).toFixed(4)}|${(+c.y).toFixed(4)}`;
  const slim = c => ({ id: c.id, type: c.type, name: c.name, x: c.x, y: c.y });
  function splitName(name) {
    const m = /^\s*\[([^\]]+)\]\s*(.*)$/.exec(name || '');
    return m ? { road: m[1], place: m[2] || m[1] } : { road: '', place: name || '(이름 없음)' };
  }
  function showBanner(html) { const b = $('#banner'); b.innerHTML = html || ''; b.classList.toggle('show', !!html); }

  // =====================================================================
  // CCTV API
  // =====================================================================
  async function api(type, box, { timeout = 10000, signal } = {}) {
    if (!state.key) throw new Error('ITS 인증키 오류예요');
    const p = new URLSearchParams({ apiKey: state.key, type, cctvType: '4', minX: box.minX, maxX: box.maxX, minY: box.minY, maxY: box.maxY, getType: 'json' });
    const { res, text } = await getText(`${API}?${p}`, { timeout, signal });
    let j = null; try { j = JSON.parse(text); } catch {}
    const h = j && (j.header || (j.response && j.response.header));
    if (h && h.resultCode && String(h.resultCode) !== '0') throw new Error(h.resultMsg || `ITS 오류 ${h.resultCode}`);
    if (!res.ok) throw new Error(`ITS 서버 오류 (HTTP ${res.status})`);
    if (!j || !j.response) throw new Error('ITS 응답을 읽지 못했어요.');
    const d = j.response.data;
    return (d == null ? [] : isArr(d) ? d : [d])
      .filter(r => r && r.cctvurl && finite(r.coordx) && finite(r.coordy))
      .map(r => { const c = { type, name: r.cctvname, url: r.cctvurl, x: +r.coordx, y: +r.coordy }; c.id = camId(c); return c; });
  }

  // 저장 한 줄: [이름, 경도, 위도] + 빠진 적이 있으면 [.., 연속으로 빠진 횟수, 마지막으로 빠진 날(20261206)]
  const idxRow = c => c.miss ? [c.name, c.x, c.y, c.miss, c.md] : [c.name, c.x, c.y];
  const idxSave = (type, o) => store.set(LS.index(type), { t: o.t, rej: o.rej || 0, list: o.list.map(idxRow) });
  const dayNum = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  // 새로 받은 목록 안전장치 (휴게소 위치·휴게소 충전소에 씀. CCTV 목록은 loadIndex에 같은 규칙)
  //   prev: 지난 목록(빠진 것은 o.miss·o.md), fresh: 새로 받은 목록, key: 같은 것을 알아보는 값, rej: 지난번까지 연속으로 거절한 횟수
  //   → { reject: true } 이면 원래 목록을 그대로 쓸 것 / 아니면 { list }: 새 목록 + 아직 3번 안 빠진 지난 것
  function listGuard(prev, fresh, key, rej = 0) {
    const prevN = prev ? prev.filter(o => !o.miss).length : 0;
    if (prevN && fresh.length < prevN * IDX_SHRINK && rej + 1 < IDX_REJ_MAX) return { reject: true, rej: rej + 1 };
    const got = new Set(fresh.map(key)), today = dayNum(), list = fresh.slice();
    for (const o of prev || []) {
      if (got.has(key(o))) continue;
      const miss = o.md === today ? o.miss || 1 : (o.miss || 0) + 1;
      if (miss < IDX_MISS_MAX) { o.miss = miss; o.md = today; list.push(o); }
    }
    return { list, rej: 0 };
  }
  function idxSaved(type) {
    const c = store.get(LS.index(type), null, v => isObj(v) && finite(v.t) && isArr(v.list)); if (!c) return null;
    const list = c.list.filter(x => isArr(x) && typeof x[0] === 'string' && finite(x[1]) && finite(x[2]))
      .map(([name, x, y, miss, md]) => { const cam = { type, name, x: +x, y: +y }; cam.id = camId(cam); if (miss > 0) { cam.miss = +miss; cam.md = +md || 0; } return cam; });
    return { t: c.t, rej: +c.rej || 0, list };
  }
  // 전국 CCTV 목록: 메모리에 있어도 받은 지 3일 지났으면 새로 받음. 받는 중이면 함께 기다림
  function loadIndex(type, { force = false, signal } = {}) {
    if (type === 'all') return Promise.allSettled(SR_ALL_T.map(t => loadIndex(t, { force, signal }))).then(r => {
      const ab = r.find(x => x.status === 'rejected' && isAbort(x.reason)); if (ab) throw ab.reason;
      srAllTried = true;
      if (r.every(x => x.status === 'rejected')) throw r[0].reason;
    });
    if (type === 'gj') return loadGj({ force, signal });
    const mem = state.index[type];
    if (!force && mem && Date.now() - mem.t < INDEX_TTL) return Promise.resolve(mem.list);
    if (!force && !mem) {
      const c = idxSaved(type);
      if (c && Date.now() - c.t < INDEX_TTL) { state.index[type] = c; return Promise.resolve(c.list); }
    }
    return shared(`index:${type}${force ? ':force' : ''}`, async sig => {
      const cams = await api(type, KOREA, { timeout: 30000, signal: sig });
      const now = Date.now();
      cams.forEach(c => state.urlCache.set(c.id, { url: c.url, t: now }));
      const prev = state.index[type] || idxSaved(type);
      const prevN = prev ? prev.list.filter(c => !c.miss).length : 0; // 지난번에 실제로 받은 개수 (남겨 둔 빠진 CCTV는 빼고)
      // 안전장치 1: 전보다 10% 넘게 줄었으면 서버가 잘못 준 것으로 보고 원래 목록을 씀 (1시간 뒤 다시 받아 봄)
      //   3번 연속 그러면 정말 줄어든 것으로 보고 받음
      if (prevN && cams.length < prevN * IDX_SHRINK && (prev.rej || 0) + 1 < IDX_REJ_MAX) {
        const keep = { t: now - INDEX_TTL + 3600 * 1000, rej: (prev.rej || 0) + 1, list: prev.list };
        state.index[type] = keep; idxSave(type, keep);
        return keep.list;
      }
      // 안전장치 2: 새 목록에 없는 CCTV는 바로 지우지 않고 남겨 둠. 서로 다른 날 3번 연속 빠졌을 때만 지움 (같은 날 여러 번 빠지면 1번)
      const list = cams.map(({ url, ...c }) => c), got = new Set(list.map(c => c.id)), today = dayNum();
      if (prev) for (const c of prev.list) {
        if (got.has(c.id)) continue;
        const miss = c.md === today ? c.miss || 1 : (c.miss || 0) + 1;
        if (miss < IDX_MISS_MAX) list.push({ ...c, miss, md: today });
      }
      state.index[type] = { t: now, rej: 0, list };
      idxSave(type, state.index[type]);
      if (type === 'ex' && mapCamList) { mapCamList = null; mapCamsPaint(); } // 새 목록으로 경로 위 CCTV(지도 아이콘·검색)도 다시
      return list;
    }, signal);
  }
  // CCTV 검색 [전체] 탭: 고속도로·국도·광주시내 목록을 합친 것 (id에 종류가 들어 있어 겹치지 않음). 세 목록을 다 받아 본 뒤부터(못 받은 것은 빼고)
  const SR_ALL_T = ['ex', 'its', 'gj'], SR_TS = { ex: '고속', its: '국도', gj: '시내' };
  let srAllTried = false, srAllMemo = null;
  function srAllList() {
    if (!srAllTried) return null;
    const ls = SR_ALL_T.map(t => (state.index[t] && state.index[t].list) || []);
    if (!srAllMemo || srAllMemo.src.some((l, i) => l !== ls[i])) srAllMemo = { src: ls, list: [].concat(...ls) };
    return srAllMemo.list;
  }
  const indexList = type => type === 'all' ? srAllList() : state.index[type] && state.index[type].list;
  // 영상을 열 때 받은 주변 CCTV로 전국 목록 고치기: 없는 것은 더하고, 빠졌다고 세던 것은 다시 0으로
  // (받은 시각은 그대로 → 3일 지나면 원래대로 새로 받음). 더했으면 지도 CCTV 아이콘·경로 위 목록도 다시
  function indexMerge(type, cams) {
    const mem = state.index[type]; if (type === 'gj' || !mem || !cams.length) return;
    const byId = new Map(mem.list.map(c => [c.id, c]));
    let changed = false;
    for (const c of cams) { const o = byId.get(c.id); if (o && o.miss) { delete o.miss; delete o.md; changed = true; } }
    const add = cams.filter(c => !byId.has(c.id)).map(({ url, ...c }) => c);
    if (add.length) { mem.list = mem.list.concat(add); changed = true; }
    if (!changed) return;
    idxSave(type, mem);
    if (add.length && type === 'ex') { mapCamList = null; mapCamsPaint(); }
  }
  // 기본 메뉴 항목: 고른 CCTV가 정해 둔 노선인지 ('호남' → [호남선] …)
  const camRoadOk = (c, road) => !road || norm(splitName(c.name).road || c.name).includes(norm(road));
  // 광주 시내 CCTV 목록: 하루 한 번 (휴대폰에 저장). 줄마다 [이름, 경도, 위도, 영상 주소]
  function gjSet(rows) {
    return rows.filter(x => isArr(x) && typeof x[0] === 'string' && finite(x[1]) && finite(x[2]) && typeof x[3] === 'string')
      .map(([name, x, y, url]) => { const c = { type: 'gj', name, x: +x, y: +y }; c.id = camId(c); gjUrls.set(c.id, url); return c; });
  }
  function loadGj({ force = false, signal } = {}) {
    const mem = state.index.gj;
    if (!force && mem && Date.now() - mem.t < GJ_TTL) return Promise.resolve(mem.list);
    if (!force && !mem) {
      const c = store.get(LS.index('gj'), null, v => isObj(v) && finite(v.t) && isArr(v.list));
      if (c && Date.now() - c.t < GJ_TTL) { const list = gjSet(c.list); state.index.gj = { t: c.t, list }; return Promise.resolve(list); }
    }
    return shared(`index:gj${force ? ':force' : ''}`, async sig => {
      const { res, text } = await getText(GJ_LIST, { timeout: 15000, signal: sig });
      if (!res.ok) throw new Error(`광주교통정보센터 오류 (HTTP ${res.status})`);
      let j = null; try { j = JSON.parse(text); } catch {}
      const groups = j && j.sectGroups; if (!isObj(groups)) throw new Error('광주 CCTV 목록을 읽지 못했어요');
      const rows = [], seen = new Set();
      for (const k of Object.keys(groups)) for (const r of isArr(groups[k]) ? groups[k] : []) {
        const x = +r.lgtd, y = +r.lttd, url = String(r.videoLink || '').replace(/^http:\/\//, 'https://');
        if (!r.cctvNm || !finite(x) || !finite(y) || !/^https:\/\/([a-z0-9-]+\.)*gjtic\.go\.kr\//.test(url) || seen.has(r.id || url)) continue;
        seen.add(r.id || url);
        rows.push([`[${r.sectNm || k}] ${r.cctvNm}`, x, y, url]);
      }
      if (!rows.length) throw new Error('광주 CCTV 목록이 비어 있어요');
      const now = Date.now(), list = gjSet(rows);
      state.index.gj = { t: now, list }; store.set(LS.index('gj'), { t: now, list: rows });
      mapCamsPaint();
      return list;
    }, signal);
  }
  // 영상 주소: 목록에 들어 있음. 오류가 나서 다시 받을 때도 목록은 5분에 한 번까지만 새로 받음
  async function gjUrl(cam, { force = false, signal } = {}) {
    const mem = state.index.gj;
    const list = await loadGj({ force: force && !(mem && Date.now() - mem.t < 5 * 60000), signal });
    const c = pickSame(list, cam);
    if (!c) throw new Error('이 CCTV를 더 이상 찾을 수 없어요 (철거·이름 변경?)');
    return gjUrls.get(c.id);
  }

  const dist2 = (a, b) => (a.y - b.y) ** 2 + ((a.x - b.x) * 0.81) ** 2;
  // 같은 CCTV 고르기: ID가 같으면 그것, 아니면 이름이 같은 것 중 좌표가 가장 가까운 것(약 5km 안)
  function pickSame(cams, cam) {
    const exact = cams.find(c => c.id === cam.id); if (exact) return exact;
    const same = cams.filter(c => c.name === cam.name && dist2(c, cam) < 0.05 ** 2);
    return same.sort((a, b) => dist2(a, cam) - dist2(b, cam))[0] || null;
  }

  // 영상 주소: 10분 캐시. 오류가 나면 force로 새로 받음. 같은 CCTV를 동시에 열면 요청 공유
  function freshUrl(cam, { force = false, signal } = {}) {
    if (cam.type === 'gj') return gjUrl(cam, { force, signal });
    const hit = state.urlCache.get(cam.id);
    if (!force && hit && Date.now() - hit.t < URL_TTL) return Promise.resolve(hit.url);
    return shared(`url:${cam.id}`, async sig => {
      const d = 0.01;
      let cams = await api(cam.type, { minX: cam.x - d, maxX: cam.x + d, minY: cam.y - d, maxY: cam.y + d }, { signal: sig });
      indexMerge(cam.type, cams); // 영상을 열 때 받은 주변 CCTV 중 전국 목록에 빠진 것은 채워 넣음 (지도·검색에도 나오게)
      let c = pickSame(cams, cam);
      if (!c) {
        cams = await api(cam.type, KOREA, { timeout: 30000, signal: sig });
        const now = Date.now();
        cams.forEach(x => state.urlCache.set(x.id, { url: x.url, t: now }));
        c = pickSame(cams, cam);
      }
      if (!c) throw new Error('이 CCTV를 더 이상 찾을 수 없어요 (철거·이름 변경?)');
      state.urlCache.set(cam.id, { url: c.url, t: Date.now() });
      return c.url;
    }, signal);
  }

  function bestMatch(cams, find, road) {
    const f = norm(find), r = norm(road);
    const hits = cams.filter(c => norm(splitName(c.name).place).includes(f) || norm(c.name).includes(f));
    if (!hits.length) return null;
    const score = c => {
      const n = splitName(c.name), place = norm(n.place);
      let s = 0;
      if (r && norm(n.road || c.name).includes(r)) s += 100;
      if (r && norm(n.road) === r + '선') s += 50;   // 정확한 노선 이름이면 더 우선
      if (place === f) s += 30; else if (place.startsWith(f)) s += 20;
      if (/ic$|나들목$/.test(place)) s += 5;
      return s - place.length * 0.1;
    };
    return hits.sort((a, b) => score(b) - score(a))[0];
  }
  async function resolvePending(m, signal) {
    const pending = m.items.filter(it => !it.id);
    if (!pending.length) return;
    for (const type of new Set(pending.map(p => p.type || 'ex'))) {
      let cams = await loadIndex(type, { signal }), fresh = false;
      for (const it of pending.filter(p => (p.type || 'ex') === type)) {
        // 노선이 다른 같은 이름(예: 호남선 반월 대신 영동선 반월육교)은 고르지 않음
        // 저장해 둔 목록에 없으면 목록을 한 번 새로 받아 다시 찾음 (ITS가 잠깐 빠뜨렸던 목록일 수 있음)
        const pick = () => { const c = bestMatch(cams, it.find, it.road); return c && camRoadOk(c, it.road) ? c : null; };
        let c = pick();
        if (!c && !fresh && type !== 'gj') { fresh = true; try { cams = await loadIndex(type, { force: true, signal }); c = pick(); } catch (e) { if (isAbort(e)) throw e; } }
        if (c) { Object.assign(it, slim(c)); delete it.missing; } else it.missing = true;
      }
    }
    saveMenus();
  }

  // =====================================================================
  // 경로 위치 계산 (경로선에 가장 가까운 곳 + 출발지에서의 거리)
  // =====================================================================
  const KX = 0.81, NEAR = 0.09, EDGE = 0.02;
  // (아주 자주 불림: 부를 때마다 임시 배열을 만들지 않고 경로 점을 그대로 훑음)
  // 같은 경로선을 두 번째 부를 때부터는 그 경로선의 계산표를 만들어 두고 다시 씀 (지도를 열 때 수천 번 불림):
  //   점 좌표·구간 길이·누적 길이를 미리 계산해 두고, 16구간씩 묶은 상자로 '이 묶음에는 더 가까운 곳이 있을 수 없다'를 먼저 걸러 냄.
  //   결과는 처음부터 끝까지 훑는 것과 완전히 같음 (같은 계산식·같은 순서, 거르는 데만 상자를 씀)
  const pathIdx = new WeakMap(), PCH = 16, PIDX_MIN = 48;
  function pathIndex(path) {
    const n = path.length, X = new Float64Array(n), Y = new Float64Array(n), L = new Float64Array(n), C = new Float64Array(n);
    for (let i = 0; i < n; i++) { X[i] = path[i][1] * KX; Y[i] = path[i][0]; }
    let cum = 0;
    for (let i = 0; i < n - 1; i++) { C[i] = cum; L[i] = Math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i]) || 1e-9; cum += L[i]; }
    const nc = Math.ceil((n - 1) / PCH), B = new Float64Array(nc * 4);
    for (let k = 0; k < nc; k++) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = k * PCH, e = Math.min(n - 1, i + PCH); i <= e; i++) { if (X[i] < x0) x0 = X[i]; if (X[i] > x1) x1 = X[i]; if (Y[i] < y0) y0 = Y[i]; if (Y[i] > y1) y1 = Y[i]; }
      B[k * 4] = x0; B[k * 4 + 1] = x1; B[k * 4 + 2] = y0; B[k * 4 + 3] = y1;
    }
    return { n, X, Y, L, C, B, nc, total: cum, p0: path[0], p1: path[n - 1] };
  }
  // 계산표가 이 경로선 것이 맞는지 (점 수·처음·끝 점이 그대로인지)
  const pathIdxOk = (ix, path) => ix.n === path.length && ix.p0 === path[0] && ix.p1 === path[path.length - 1];
  function placeIdx(ix, px, py) {
    const { n, X, Y, L, C, B, nc } = ix;
    // 가장 가까운 거리의 위쪽 한계: 묶음 첫 점들·맨 끝 점까지 거리 중 가장 짧은 것 (진짜 답은 이보다 멀 수 없음)
    let ub = Math.hypot(px - X[n - 1], py - Y[n - 1]);
    for (let i = 0; i < n - 1; i += PCH) { const d = Math.hypot(px - X[i], py - Y[i]); if (d < ub) ub = d; }
    ub += 1e-9;
    let bd = Infinity, ba = 0;
    for (let k = 0; k < nc; k++) {
      // 첫·끝 묶음은 늘 계산 (양 끝 구간은 선 밖으로 늘여서 재므로 상자로 거를 수 없음)
      if (k > 0 && k < nc - 1) {
        const o = k * 4, ex = px < B[o] ? B[o] - px : px > B[o + 1] ? px - B[o + 1] : 0, ey = py < B[o + 2] ? B[o + 2] - py : py > B[o + 3] ? py - B[o + 3] : 0;
        if (ex > ub || ey > ub || Math.hypot(ex, ey) > ub) continue;
      }
      for (let i = k * PCH, e = Math.min(n - 1, i + PCH); i < e; i++) {
        const ax = X[i], ay = Y[i], dx = X[i + 1] - ax, dy = Y[i + 1] - ay, len = L[i];
        let t = ((px - ax) * dx + (py - ay) * dy) / (len * len);
        t = Math.min(i === n - 2 ? Infinity : 1, Math.max(i === 0 ? -Infinity : 0, t));
        const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
        if (d < bd) { bd = d; ba = C[i] + t * len; }
      }
    }
    return { d: bd, along: ba, total: ix.total };
  }
  function placeOnPath(path, c) {
    const n = path.length, px = c.x * KX, py = c.y;
    let ax = path[0][1] * KX, ay = path[0][0];
    if (n === 1) return { d: Math.hypot(px - ax, py - ay), along: 0, total: 0 };
    // 처음 보는 경로선(한 번 쓰고 버리는 선도 많음)·짧은 선은 그냥 훑고, 다시 불린 긴 선은 계산표로
    let ix = pathIdx.get(path);
    if (!ix) pathIdx.set(path, 1);
    else if (n >= PIDX_MIN) {
      if (ix === 1 || !pathIdxOk(ix, path)) pathIdx.set(path, ix = pathIndex(path));
      return placeIdx(ix, px, py);
    }
    let bd = Infinity, ba = 0, cum = 0;
    for (let i = 0; i < n - 1; i++) {
      const bx = path[i + 1][1] * KX, by = path[i + 1][0];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
      let t = ((px - ax) * dx + (py - ay) * dy) / (len * len);
      t = Math.min(i === n - 2 ? Infinity : 1, Math.max(i === 0 ? -Infinity : 0, t));
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d < bd) { bd = d; ba = cum + t * len; }
      cum += len; ax = bx; ay = by;
    }
    return { d: bd, along: ba, total: cum };
  }
  // 경로선 길이: 계산표가 있으면 거기 적힌 값 그대로 (정체 구간을 나눌 때 링크마다 불림)
  function pathLen(path) {
    const ix = pathIdx.get(path);
    if (ix && ix !== 1 && pathIdxOk(ix, path)) return ix.total;
    return placeOnPath(path, { x: path[0][1], y: path[0][0] }).total;
  }

  // CCTV 경로: 정확한 노선 이름이 있으면 그것만, 없을 때만 부분 일치
  // segs: 방향별 구간 (하행은 순환도로 구간이 붙음), gj: 광주 시내 CCTV 목록 (순환도로 구간에서 씀)
  function camsForRoute(r, all, segs = r.segs, gj = null) {
    const byRoad = new Map();
    all.forEach(c => { const k = norm(splitName(c.name).road); if (!byRoad.has(k)) byRoad.set(k, []); byRoad.get(k).push(c); });
    return segs.map(s => {
      let pool = [];
      if (s.gj) pool = (gj || []).filter(c => GJ_ROUTE_CAMS.includes(splitName(c.name).place));
      else (s.exact || []).forEach(n => { pool = pool.concat(byRoad.get(norm(n)) || []); });
      if (!pool.length && !s.gj) {
        const keys = [s.road, ...(s.alt || [])].map(norm), nots = (s.not || []).map(norm);
        pool = all.filter(c => { const rd = norm(splitName(c.name).road); return keys.some(k => rd.includes(k)) && !nots.some(k => rd.includes(k)); });
      }
      const hits = pool.map(c => ({ c, ...placeOnPath(s.path, c) }))
        .filter(o => o.d <= NEAR && o.along >= -EDGE && o.along <= o.total + (s.cutEnd ? 0.003 : EDGE))
        .sort((a, b) => a.along - b.along);
      return { road: s.road, seg: s, cams: hits.map(o => o.c), at: hits.map(o => o.along) };
    });
  }

  // =====================================================================
  // 영상 재생: 상태 표시 · 자동 재연결 · 멈춤 감시 · 주소 재발급
  // =====================================================================
  const HLS_CONFIG = {
    enableWorker: true, lowLatencyMode: true, liveDurationInfinity: true,
    liveSyncDurationCount: 3, liveMaxLatencyDurationCount: 6,
    maxBufferLength: 10, maxMaxBufferLength: 20, backBufferLength: 0,
    manifestLoadingMaxRetry: 2, levelLoadingMaxRetry: 2, fragLoadingMaxRetry: 2,
  };
  const BADGE = { live: 'LIVE', connecting: '연결 중', reconnect: '재연결', idle: '대기 중', offline: '오프라인' };
  function setBadge(el, st, extra) { if (!el) return; el.className = 'live st-' + st; el.textContent = BADGE[st] + (extra ? ' ' + extra : ''); }

  // box 안의 video/.msg/.live 로 cam 영상을 틀고 { destroy } 를 돌려줌
  function playInto(box, cam, { force = false } = {}) {
    const video = $('video', box), msg = $('.msg', box), badge = $('.live', box);
    { const sc = box.classList.contains('screen') ? box : $('.screen', box) || box; sc.dataset.cam = cam.id; sc.toggleAttribute('data-gj', cam.type === 'gj'); flipPaint(sc); } // 광주 CCTV는 이름표를 위 가운데로 // ↔ 이 CCTV를 좌우 반전해 뒀으면
    let hls = null, dead = false, tries = 0, mediaFix = 0, stallRestarts = 0, bigBuffer = false;
    let retryTimer = null, healthyTimer = null, ac = null, lastT = -1, lastMove = Date.now(), playing = false;
    const showMsg = (t, button) => {
      msg.innerHTML = t ? `<div>${t}${button ? '<br><button class="btn" data-act="reconnect">다시 연결</button>' : ''}</div>` : '';
      msg.classList.toggle('hide', !t);
    };
    msg.onclick = e => { if (e.target.closest('[data-act="reconnect"]')) { tries = 0; stallRestarts = 0; start(true); } };
    const teardown = () => {
      playing = false;
      if (hls) { try { hls.destroy(); } catch {} hls = null; }
      video.removeAttribute('src'); try { video.load(); } catch {}
    };
    const onTime = () => {
      if (video.currentTime !== lastT) {
        lastT = video.currentTime; lastMove = Date.now();
        if (!playing && !video.paused) {
          playing = true; setBadge(badge, 'live'); showMsg('');
          clearTimeout(healthyTimer);
          healthyTimer = setTimeout(() => { tries = 0; mediaFix = 0; }, 60000); // 1분 잘 나오면 재시도 횟수 초기화
        }
      }
    };
    const onWaiting = () => { if (!dead && !video.paused && playing) { playing = false; setBadge(badge, 'connecting'); } };
    const onPause = () => { if (!dead && !document.hidden && video.src) { playing = false; setBadge(badge, 'idle'); } };
    const onNativeError = () => { if (!hls && !dead) retry('영상 연결이 끊겼어요'); };
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('playing', onTime);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('stalled', onWaiting);
    video.addEventListener('pause', onPause);
    video.addEventListener('error', onNativeError);
    // 멈춤 감시: 재생 중인데 10초 넘게 화면이 안 바뀌면 다시 연결
    const watch = setInterval(() => {
      if (dead || document.hidden || video.paused || !video.src && !hls) return;
      if (badge.classList.contains('st-reconnect') || badge.classList.contains('st-offline')) return;
      if (Date.now() - lastMove > 10000) {
        stallRestarts++;
        if (stallRestarts >= 2) bigBuffer = true; // 자꾸 멈추면 버퍼를 한 단계 늘림
        retry('영상이 멈췄어요');
      }
    }, 2000);

    async function start(fresh) {
      if (dead) return;
      clearTimeout(retryTimer);
      if (ac) ac.abort();
      ac = new AbortController();
      setBadge(badge, tries ? 'reconnect' : 'connecting', tries ? `${tries}/3` : '');
      showMsg(tries ? `재연결 중… (${tries}/3)` : '연결 중…');
      let url;
      try { url = await freshUrl(cam, { force: fresh, signal: ac.signal }); }
      catch (e) { if (dead || isAbort(e)) return; return retry(e.message); }
      if (dead) return;
      teardown();
      lastT = -1; lastMove = Date.now();
      if (window.Hls && Hls.isSupported()) {
        hls = new Hls({ ...HLS_CONFIG, ...(bigBuffer ? { maxBufferLength: 20, maxMaxBufferLength: 40, liveSyncDurationCount: 4 } : {}) });
        hls.on(Hls.Events.LEVEL_LOADED, (_, d) => { if (d && d.details && d.details.targetduration) diag.segDur = d.details.targetduration; });
        hls.on(Hls.Events.MANIFEST_PARSED, () => { video.play().catch(() => {}); });
        hls.on(Hls.Events.ERROR, (_, d) => {
          if (!d.fatal || dead) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaFix < 2) { // 디코딩 오류는 그 자리에서 복구
            mediaFix++;
            try { if (mediaFix === 2) hls.swapAudioCodec(); hls.recoverMediaError(); return; } catch {}
          }
          const code = d.response && d.response.code;
          retry(code === 401 || code === 403 || code === 404 ? '영상 주소가 만료됐어요' : '영상 연결이 끊겼어요');
        });
        hls.loadSource(url); hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url; video.play().catch(() => {});
      } else { setBadge(badge, 'offline'); showMsg('이 브라우저는 실시간 영상(HLS)을 지원하지 않아요'); }
    }
    // 2초 → 4초 → 8초 후 새 주소로 다시 연결, 3번 실패하면 수동 버튼
    function retry(why) {
      if (dead) return;
      teardown(); clearTimeout(healthyTimer); clearTimeout(retryTimer);
      if (tries >= 3) { setBadge(badge, 'offline'); showMsg(esc(why), true); return; }
      tries++;
      setBadge(badge, 'reconnect', `${tries}/3`); showMsg(`재연결 중… (${tries}/3)`);
      retryTimer = setTimeout(() => start(true), 2000 * 2 ** (tries - 1));
    }
    start(force);
    return {
      destroy(text = '대기 중') {
        dead = true; clearInterval(watch); clearTimeout(retryTimer); clearTimeout(healthyTimer);
        if (ac) ac.abort();
        ['timeupdate', 'playing'].forEach(ev => video.removeEventListener(ev, onTime));
        video.removeEventListener('waiting', onWaiting); video.removeEventListener('stalled', onWaiting);
        video.removeEventListener('pause', onPause); video.removeEventListener('error', onNativeError);
        msg.onclick = null;
        teardown(); setBadge(badge, 'idle'); showMsg(text);
      },
    };
  }

  // =====================================================================
  // CCTV 즐겨찾기 · 영상 하나 플레이어 (순번이 아니라 CCTV ID로 관리)
  // =====================================================================
  let routeCams = [];
  const listItems = name => name === 'favs' ? state.stars : name === 'route' ? routeCams : name === 'inc' ? incCams : [];
  const player = { handle: null, cam: null, list: null, id: null, idx: -1 };

  function toggleStar(cam) {
    if (isStar(cam.id)) state.stars = state.stars.filter(s => s.id !== cam.id);
    else state.stars.push(slim(cam));
    saveStars();
    renderFavs(); refreshStars(); updatePlayerHead(); mapFavPaint();
    // ⭐ 즐겨찾기 화면이면 카드도 다시 (빼면 카드가 사라짐)
    if (state.mode === 'cctv' && state.view === 'fav') { renderMenuTools(); renderFeed(); }
  }
  function refreshStars() {
    $$('.cam[data-id]').forEach(el => {
      const on = isStar(el.dataset.id);
      el.classList.toggle('fav', on);
      const s = $('.star', el); if (s) { s.classList.toggle('on', on); s.textContent = on ? '★' : '☆'; }
    });
    $$('.card[data-id] .star').forEach(s => { const on = isStar(s.closest('.card').dataset.id); s.classList.toggle('on', on); s.textContent = on ? '★' : '☆'; });
  }
  const camBtn = (c, list) => {
    const on = isStar(c.id);
    return `<span class="cam ${on ? 'fav' : ''}" data-id="${esc(c.id)}" data-list="${list}">` +
      `<button class="play">${esc(splitName(c.name).place)}</button>` +
      `<button class="star ${on ? 'on' : ''}" title="즐겨찾기">${on ? '★' : '☆'}</button></span>`;
  };
  // 고정 위치 계산용: 맨 위 메뉴 줄 높이, 즐겨찾기 칸 높이, 버튼 2줄 높이
  const rootCss = document.documentElement.style;
  new ResizeObserver(() => {
    rootCss.setProperty('--toph', $('.top').offsetHeight + 'px');
    rootCss.setProperty('--favh', $('#favs').offsetHeight + 'px');
  }).observe($('.top'));
  new ResizeObserver(() => rootCss.setProperty('--favh', $('#favs').offsetHeight + 'px')).observe($('#favs'));
  // 메인 화면: 위 날씨(수도권) 글자 높이와 안전운전 카드 높이 → 카드가 날씨 글자를 가리지 않게 (index.html .hw-card)
  {
    const nt = $('.hw-nt'), hc = $('.hw-card');
    if (nt && hc) new ResizeObserver(() => { rootCss.setProperty('--hwnt', nt.offsetHeight + 'px'); rootCss.setProperty('--hwcard', hc.offsetHeight + 'px'); hwFitSoon(); }).observe(nt), new ResizeObserver(() => { rootCss.setProperty('--hwcard', hc.offsetHeight + 'px'); hwFitSoon(); }).observe(hc);
    const wx = $('#homeWx'), as = $('.hw-as');
    if (wx) new ResizeObserver(hwFitSoon).observe(wx);
    if (as) new MutationObserver(hwFitSoon).observe(as, { childList: true });
    new ResizeObserver(hwFitSoon).observe($('#favs'));
  }
  // 메인 화면 차·도드람 건물이 안전운전 카드를 가리지 않게: 카드 아래 ~ 광주 날씨 위 빈 자리에 맞춰 차를 내리고(모자라면 조금 작게), 건물도 작게
  function hwFitSoon() { cancelAnimationFrame(hwFitSoon.f); hwFitSoon.f = requestAnimationFrame(hwFit); }
  function hwFit() {
    const car = $('#homeWx .hw-car'), dd = $('#homeWx .hw-dd'), hc = $('.hw-card'), st = $('.hw-st'), as = $('.hw-as');
    if (!car || !dd || !hc) return;
    car.classList.remove('nofit'); dd.classList.remove('nofit'); // 숨겼던 것도 다시 재 봄
    if (!hc.offsetHeight || !car.offsetParent) return; // 메인 화면이 숨어 있으면 다음에
    const pt = car.offsetParent.getBoundingClientRect().top, top = cb => cb.getBoundingClientRect().top - pt;
    const lo = hc.getBoundingClientRect().bottom - pt + 6; // 카드 바로 아래
    // 차: 원래 자리·크기(CSS)에서 시작
    car.style.top = car.style.width = car.style.marginLeft = '';
    const r = car.getBoundingClientRect(), k = r.height / r.width, cx = r.left + r.width / 2; let w = r.width, y = r.top - pt + r.height / 2;
    // 광주 날씨 글자·그림 바로 위까지 (차와 옆으로 겹치는 것만 따짐: 오른쪽 그림은 차 폭이 좁으면 옆으로 비켜 있음)
    const fit = hi => (hi - lo < r.height ? Math.max(96, (hi - lo) / k) : r.width);
    const over = (el, w) => { if (!el) return false; const b = el.getBoundingClientRect(); return b.left < cx + w / 2 && b.right > cx - w / 2; };
    let hi = (st ? top(st) : 1e9) - 4;
    if (as && as.childElementCount && over(as, fit(hi))) hi = Math.min(hi, top(as) - 4);
    if (hi - lo < 56) car.classList.add('nofit'); // 자리가 거의 없는 작은 화면: 차는 숨김 (카드·글자를 가리느니)
    else if (r.top - pt < lo || r.bottom - pt > hi) {
      w = fit(hi); // 자리가 모자라면 작게 (너무 작아지지는 않게)
      const h = w * k; y = Math.max(lo + h / 2, Math.min(y, hi - h / 2));
      car.style.top = y.toFixed(1) + 'px'; car.style.width = w.toFixed(1) + 'px'; car.style.marginLeft = (-w / 2).toFixed(1) + 'px';
    }
    // 건물: 아래는 그대로 두고, 위가 카드에 닿으면 작게
    dd.style.transition = 'none'; dd.style.width = '';
    const d = dd.getBoundingClientRect();
    if (d.width && d.top - pt < lo) { const dw = (d.bottom - pt - lo) / (d.height / d.width); if (dw < 64) dd.classList.add('nofit'); else dd.style.width = dw.toFixed(1) + 'px'; } // 너무 작아지면 숨김
    void dd.offsetWidth; dd.style.transition = '';
  }
  function fitFavRows() { // 버튼 한 줄 높이를 재서 2줄 높이로
    const b = $('#favs .cam'); if (!b || !b.offsetHeight) return; // 숨겨져 있으면 다음에
    rootCss.setProperty('--fav2', (b.offsetHeight * 2 + 6 + 2) + 'px');
  }
  function renderFavs() {
    const n = state.stars.length;
    // 즐겨찾기가 있으면 제목이 버튼: 누르면 ⭐ 즐겨찾기 화면에서 모두 재생
    $('#favs').innerHTML = (n
      ? `<button class="sec-title fav-all" data-favall title="즐겨찾기 모두 재생">⭐ 즐겨찾기 <small>${n}개</small><span class="go">▶ 모두 보기</span></button>`
      : `<div class="sec-title">⭐ 즐겨찾기</div>`) + (n
      ? `<div class="btn-wrap">${state.stars.map(c => camBtn(c, 'favs')).join('')}</div>`
      : `<div class="favs-empty">CCTV 버튼의 ☆를 누르거나, 위 🔍로 검색해서 추가하세요.</div>`);
    markPlaying(); fitFavRows();
  }
  function markPlaying() {
    $$('.cam[data-id]').forEach(el => el.classList.toggle('on', !!player.id && el.dataset.list === player.list && el.dataset.id === player.id));
  }
  // 지금 재생 중인 CCTV가 목록 몇 번째인지는 그때그때 ID로 찾음
  function playerPos() {
    const items = listItems(player.list);
    const i = items.findIndex(c => c.id === player.id);
    if (i >= 0) player.idx = i;
    return { items, i };
  }
  function updatePlayerHead() {
    const box = $('#player');
    if (!player.cam) return;
    const { items, i } = playerPos();
    const n = splitName(player.cam.name);
    const where = player.list === 'favs' ? '⭐ 즐겨찾기' : n.road;
    $('.place', box).textContent = n.place;
    $('.road', box).textContent = i >= 0 ? `${where} · ${i + 1} / ${items.length}` : `${where} · 목록에서 빠짐`;
    const on = isStar(player.cam.id), st = $('[data-pact="star"]', box);
    st.hidden = false; st.classList.toggle('on', on); st.textContent = on ? '★' : '☆';
    const prev = i >= 0 ? i - 1 : player.idx - 1, next = i >= 0 ? i + 1 : player.idx;
    $('[data-pact="prev"]', box).disabled = prev < 0 || prev >= items.length;
    $('[data-pact="next"]', box).disabled = next < 0 || next >= items.length;
    $('[data-pact="close"]', box).hidden = false; // ✕는 어느 화면에서나
  }
  function playOne(list, id, force) {
    const cam = listItems(list).find(c => c.id === id) || (player.id === id ? player.cam : null);
    if (!cam) return;
    Object.assign(player, { cam, list, id });
    const box = $('#player');
    box.hidden = false;
    if (player.handle) player.handle.destroy();
    updatePlayerHead(); markPlaying();
    if (isMenuView()) stopFeed(); // 광주 화면에서는 위 영상 하나만 재생 (데이터 절약)
    player.handle = playInto(box, cam, { force });
  }
  function navPlayer(step) {
    const { items, i } = playerPos();
    const target = i >= 0 ? i + step : (step > 0 ? player.idx : player.idx - 1);
    if (items[target]) playOne(player.list, items[target].id);
  }
  function stopOne(reset) {
    if (player.handle) { player.handle.destroy(reset ? '📹 버튼을 눌러보세요' : '대기 중'); player.handle = null; }
    if (reset) {
      Object.assign(player, { cam: null, list: null, id: null, idx: -1 });
      const box = $('#player');
      $('.place', box).textContent = 'CCTV를 골라주세요';
      $('.road', box).textContent = '위 버튼을 누르면 여기서 재생돼요';
      ['prev', 'next'].forEach(a => { $(`[data-pact="${a}"]`, box).disabled = true; });
      $('[data-pact="star"]', box).hidden = true;
      markPlaying();
    }
  }
  $('#player').addEventListener('click', e => {
    const b = e.target.closest('[data-pact]'); if (!b) return;
    const a = b.dataset.pact;
    if (a === 'prev') navPlayer(-1);
    if (a === 'next') navPlayer(1);
    if (a === 'star' && player.cam) toggleStar(player.cam);
    if (a === 'close') { if (bigEl && $('#player').contains(bigEl)) bigClose(); stopOne(true); $('#player').hidden = true; observeFeed(); }
  });
  $('#favs').addEventListener('click', e => { if (e.target.closest('[data-favall]')) setView('fav'); });
  document.addEventListener('click', e => {
    const wrap = e.target.closest('.cam[data-id]'); if (!wrap) return;
    const list = wrap.dataset.list, id = wrap.dataset.id;
    const cam = listItems(list).find(c => c.id === id); if (!cam) return;
    if (e.target.closest('.star')) { toggleStar(cam); return; }
    if (list === 'favs' && isMenuView()) setView('home'); // 광주 같은 메뉴 화면에서 즐겨찾기를 누르면 즐겨찾기 화면으로 가서 재생
    playOne(list, id);
    $('#player').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // =====================================================================
  // CCTV 상단 목록 · 화면 전환
  // =====================================================================
  function renderMenus() {
    const cur = !isMenuView() && !isHome() ? route() : null;
    // 광주(호남고속도로) 메뉴는 위 [호남고속도로] 버튼으로 옮겨서 아래 줄에서는 뺌. 직접 만든 메뉴만
    // 순환도로 메뉴도 위 [순환도로] 버튼에 있어서 뺌
    const hi = honamMenu(), ri = ringMenu();
    const menuChips = state.menus.map((m, i) => i === hi || i === ri ? '' :
      `<button class="chip ${state.view === 'm' + i ? 'on' : ''}" data-view="m${i}">${esc(m.name)}${m.sub ? `<small>${esc(m.sub)}</small>` : ''}</button>`);
    // 하행 3개 먼저, 상행 3개 다음 (전기차충전·사고·정체 화면과 같은 순서)
    const trip = (o, d) => `<button class="chip ${cur && cur.from === o && cctvDir === d ? 'on' : ''}" data-trip="${o}|${d}">${d === 'up' ? `광주<span class="arrow">→</span>${esc(o)}` : `${esc(o)}<span class="arrow">→</span>광주`}<small>${d === 'up' ? '상행' : '하행'}</small></button>`;
    // 위 [하행 | 상행]을 고른 동안은 그 방향 출발지 셋만, 메인·광주 메뉴 화면에서는 내 메뉴들 + ＋ 메뉴
    $('#menus').innerHTML = cur ? ORIGINS.map(o => trip(o, cctvDir)).join('')
      : menuChips.join('') + `<button class="chip new" data-new="1">＋ 메뉴</button>`;
    const sub = $('#routeChips');
    sub.hidden = !cur;
    if (cur) {
      sub.innerHTML = EV_ROUTES.filter(r => r.from === cur.from).map(r => {
        const label = cctvDir === 'up' ? r.label.split('→').reverse().join('→') : r.label;
        return `<button class="chip ${r === cur ? 'on' : ''}" data-view="r:${r.id}">${r.area ? `<span class="from">${esc(r.area)}</span>` : ''}${esc(label)}</button>`;
      }).join('');
      const on2 = $('.chip.on', sub); if (on2) on2.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
    const on = $('#menus .chip.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  $('#routeChips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) setView(c.dataset.view); });
  $('#menus').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    if (c.dataset.trip) {
      const [o, d] = c.dataset.trip.split('|');
      cctvDir = d; store.set('cctv.dir', d);
      const id = EV_ROUTES.some(r => r.id === lastRoute[o]) ? lastRoute[o] : EV_ROUTES.find(r => r.from === o).id;
      setView('r:' + id); return;
    }
    if (c.dataset.new) {
      appAsk({ icon: '➕', title: '새 메뉴 이름', input: '', placeholder: '예: 출근길' }).then(v => {
        const name = (v || '').trim(); if (!name) return;
        state.menus.push({ name, items: [] }); saveMenus(); setView('m' + (state.menus.length - 1));
      });
      return;
    }
    setView(c.dataset.view);
  });
  function setView(v) {
    state.view = v;
    if (v.startsWith('r:') && route()) { lastRoute[route().from] = route().id; store.set(LS.lastRoute, lastRoute); store.set('cctv.org', route().from); }
    render();
    histSync(); // 뒤로 가기 기록 맞추기
  }

  // ---------- 광주 같은 메뉴 화면 ----------
  const players = new Map();
  // ✕로 끈 카드 (화면을 누르면 다시 재생. 앱을 다시 열면 초기화)
  const feedOff = new Set(), FEED_OFF_MSG = '꺼 둠 · 화면을 누르면 다시 나와요';
  const io =new IntersectionObserver(entries => {
    for (const e of entries) {
      const id = e.target.dataset.id;
      if (e.isIntersecting) {
        if (players.has(id) || player.handle || feedOff.has(id)) continue;
        const cam = menu() && menu().items.find(f => f.id === id);
        if (cam) players.set(id, playInto(e.target, cam));
      } else { const p = players.get(id); if (p) { p.destroy(); players.delete(id); } }
    }
  }, { rootMargin: '100px 0px', threshold: 0.25 });
  function stopFeed() { players.forEach(p => p.destroy()); players.clear(); io.disconnect(); }
  function observeFeed() { if (isMenuView() && state.mode === 'cctv' && !player.handle) $$('.card[data-id]').forEach(el => io.observe(el)); }

  async function renderFeed() {
    stopFeed();
    const { n, signal } = begin('feed');
    const feed = $('#feed'), m = menu();
    if (m.items.some(it => !it.id && !it.missing)) {
      feed.innerHTML = `<div class="empty">'${esc(m.name)}' CCTV 찾는 중…</div>`;
      try { await resolvePending(m, signal); }
      catch (e) {
        if (isAbort(e) || !current('feed', n)) return;
        feed.innerHTML = `<div class="empty">⚠ ${esc(e.message)}<br><button class="btn" data-act="reload">다시 시도</button></div>`; return;
      }
      if (!current('feed', n)) return;
    }
    if (!m.items.length) { feed.innerHTML = m.fav ? `<div class="empty">즐겨찾기한 CCTV가 없어요.<br><button class="btn primary" data-act="add">＋ 즐겨찾기 추가</button></div>` : `<div class="empty">'${esc(m.name)}' 메뉴가 비어 있어요.<br><button class="btn primary" data-act="add">＋ CCTV 추가</button></div>`; return; }
    // 영상 위에 반투명 표시: 왼쪽 위 상태·이름, 오른쪽 위 ☆, 왼쪽 아래 노선, 오른쪽 아래 ⋯(위로·아래로·빼기)
    // ⭐ 즐겨찾기 화면은 맨 위에 제목 줄 (어느 화면인지 알 수 있게)
    const head = m.fav ? `<div class="feed-head">⭐ 즐겨찾기 <small>${m.items.length}개 · 화면에 보이는 영상이 모두 재생돼요</small></div>` : '';
    feed.innerHTML = head + m.items.map((f, i) => {
      const more = `<button class="ov br obtn" data-act="more" title="더보기">⋯</button>
        <div class="moremenu" hidden>
          <button data-act="up" ${i === 0 ? 'disabled' : ''}>▲ 위로</button>
          <button data-act="down" ${i === m.items.length - 1 ? 'disabled' : ''}>▼ 아래로</button>
          ${f.id ? `<button data-act="flip">${flips.has(f.id) ? '↔ 좌우 반전 끄기' : '↔ 좌우 반전'}</button>` : ''}
          <button class="danger" data-act="remove">${m.fav ? '☆ 즐겨찾기에서 빼기' : '✕ 빼기'}</button>
        </div>`;
      if (!f.id) {
        return `<div class="card" data-i="${i}"><div class="screen">
          <div class="msg" style="pointer-events:auto"><div>'${esc(f.find)}' CCTV를 찾지 못했어요.<br><button class="btn" data-act="pick">직접 고르기</button></div></div>
          <div class="ov tl"><span class="pill"><span class="live st-offline">못 찾음</span><span class="sep">·</span><span class="place">${esc(f.find)}</span></span></div>
          <div class="ov bl">${esc(f.road ? f.road : '')}</div>${more}</div></div>`;
      }
      const nm = splitName(f.name), on = isStar(f.id), off = feedOff.has(f.id);
      return `<div class="card${off ? ' off' : ''}" data-i="${i}" data-id="${esc(f.id)}"><div class="screen">
          <video muted playsinline preload="none"></video><div class="msg">${off ? FEED_OFF_MSG : '대기 중'}</div>
          <div class="ov tl"><span class="pill"><span class="live st-idle">대기 중</span><span class="sep">·</span><span class="place">${esc(nm.place)}</span></span></div>
          <div class="ov tr"><button class="obtn star ${on ? 'on' : ''}" data-act="star" title="즐겨찾기">${on ? '★' : '☆'}</button><button class="obtn" data-fs title="크게 보기">⛶</button><button class="obtn vx" data-act="close" title="닫기">✕</button></div>
          <div class="ov bl">${esc(nm.road)}</div>${more}</div></div>`;
    }).join('') + (m.items.some(f => f.type === 'gj') ? `<div class="src-note">영상: ${GJ_SRC}</div>` : '');
    observeFeed();
  }
  function renderMenuTools() {
    if (menu().fav) { $('#menuTools').innerHTML = `<button class="btn primary" data-tool="add">＋ 즐겨찾기 추가</button>`; return; }
    $('#menuTools').innerHTML = `<button class="btn primary" data-tool="add">＋ CCTV 추가</button><button class="btn" data-tool="rename">메뉴 이름 바꾸기</button>` + (state.menus.length > 1 ? `<button class="btn danger" data-tool="delete">메뉴 삭제</button>` : '');
  }
  $('#menuTools').addEventListener('click', e => {
    const t = e.target.closest('[data-tool]'); if (!t) return;
    const m = menu();
    if (t.dataset.tool === 'add') { openSheet(m.fav ? 'star' : 'menu'); return; } // 검색해서 누르면 ✓ 추가, 다시 누르면 빠짐
    if (t.dataset.tool === 'rename') {
      appAsk({ icon: '✏️', title: '메뉴 이름', input: m.name }).then(v => {
        const name = (v || '').trim(); if (!name) return;
        m.name = name; delete m.sub; saveMenus(); render();
      });
      return;
    }
    if (t.dataset.tool === 'delete') {
      const at = +state.view.slice(1);
      appAsk({ icon: '🗑️', danger: true, title: `'${m.name}' 메뉴를 삭제할까요?` }).then(y => {
        if (!y || state.menus[at] !== m) return;
        state.menus.splice(at, 1); saveMenus(); setView('m0');
      });
      return;
    }
    saveMenus(); render();
  });
  let pickFor = null;
  $('#feed').addEventListener('click', e => {
    // ✕로 끈 카드: 영상(버튼이 아닌 곳)을 누르면 다시 재생
    const offCard = e.target.closest('.card.off[data-id]');
    if (offCard && !e.target.closest('button, .moremenu')) {
      const id = offCard.dataset.id, cam = menu() && menu().items.find(f => f.id === id);
      feedOff.delete(id); offCard.classList.remove('off');
      if (cam && !players.has(id) && !player.handle) players.set(id, playInto(offCard, cam));
      return;
    }
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'reconnect') return; // 영상 안 '다시 연결'은 플레이어가 처리
    if (act === 'add') { openSheet(menu().fav ? 'star' : 'menu'); return; }
    if (act === 'reload') { renderFeed(); return; }
    const card = btn.closest('.card'); if (!card) return;
    if (act === 'close') { // ✕: 이 카드 영상만 끔 (스크롤해서 다시 보여도 저절로 안 켬)
      const id = card.dataset.id, p = players.get(id);
      feedOff.add(id); card.classList.add('off');
      if (p) { p.destroy(FEED_OFF_MSG); players.delete(id); } else { const m = $('.msg', card); if (m) { m.textContent = FEED_OFF_MSG; m.classList.remove('hide'); } }
      return;
    }
    const items = menu().items, i = +card.dataset.i;
    if (act === 'more') { // ⋯ 메뉴 열고 닫기 (다른 카드 메뉴는 닫음)
      const mm = $('.moremenu', card), open = mm.hidden;
      $$('#feed .moremenu').forEach(x => { x.hidden = true; });
      mm.hidden = !open; return;
    }
    if (act === 'star') { toggleStar(items[i]); return; }
    if (act === 'flip') { flipToggle(items[i] && items[i].id); $('.moremenu', card).hidden = true; return; } // ↔ 좌우 반전 (CCTV마다 기억)
    // ⭐ 즐겨찾기 화면: 빼기 = 즐겨찾기 해제 (카드는 toggleStar가 다시 그림)
    if (act === 'remove' && menu().fav) { toggleStar(items[i]); return; }
    if (act === 'pick') { pickFor = i; openSheet('pick', items[i].find); return; }
    if (act === 'remove') items.splice(i, 1);
    if (act === 'up' && i > 0) [items[i - 1], items[i]] = [items[i], items[i - 1]];
    if (act === 'down' && i < items.length - 1) [items[i + 1], items[i]] = [items[i], items[i + 1]];
    if (menu().fav) { saveStars(); renderFavs(); mapFavPaint(); } else saveMenus();
    renderFeed();
  });

  // ---------- CCTV 경로 화면 ----------
  async function renderRoute() {
    const r = route();
    $('#incWrap').innerHTML = ''; renderRouteIncidents(r); // 사고 요약 줄 + 사고 카드 (광주까지 전체)
    const { n, signal } = begin('route');
    const camsBox = $('#cams');
    const up = cctvDir === 'up', place = `${r.from}${r.area ? ' ' + r.area : ''}`;
    const segs = segsOf(r, cctvDir); // 하행: 산월IC → 제2순환도로 → 엠플러스광주
    $('#routeInfo').innerHTML = `<b>${esc(up ? '광주 → ' + place : place + ' → 광주')}</b> · ${(up ? [...segs].reverse() : segs).map(s => esc(roadName(s.road))).join(' → ')} <span style="opacity:.7">(${up ? '상행' : '하행'})</span>`;
    routeCams = [];
    camsBox.innerHTML = `<div class="none">CCTV 목록 불러오는 중…</div>`;
    let all, gj = null;
    try {
      // 순환도로 CCTV 목록은 못 받아도 고속도로 CCTV는 그대로 보여 줌
      [all, gj] = await Promise.all([loadIndex('ex', { signal }), segs.some(s => s.gj) ? loadIndex('gj', { signal }).catch(e => { if (isAbort(e)) throw e; return null; }) : null]);
    }
    catch (e) { if (isAbort(e) || !current('route', n)) return; camsBox.innerHTML = `<div class="none">⚠ ${esc(e.message)}</div>`; return; }
    if (!current('route', n)) return;
    const seen = new Set(), list = [];
    // 상행이면 광주 쪽부터: 노선 순서와 노선 안 CCTV 순서를 모두 뒤집음 (◀ ▶도 이 순서)
    let groups = camsForRoute(r, all, segs, gj);
    if (up) groups = groups.reverse().map(g => ({ ...g, cams: [...g.cams].reverse(), at: [...g.at].reverse() }));
    camsBox.innerHTML = groups.map(g => {
      const keep = g.cams.map((c, i) => !seen.has(c.id) && seen.add(c.id) ? i : -1).filter(i => i >= 0);
      const shown = keep.map(i => g.cams[i]);
      list.push(...shown);
      // 노선 안에서 IC·JC 구간별로 묶음: "안성IC ~ 천안IC"
      const secs = [];
      keep.forEach(i => {
        // 순환도로 구간에는 고속도로 IC 표가 없어서 소제목을 정해 둠
        const lbl = g.seg.gj ? '산월IC ~ 풍암IC (→ 엠플러스광주)' : routeSection(r, segs.indexOf(g.seg), g.at[i], up ? 'up' : 'down', segs);
        const last = secs[secs.length - 1];
        if (last && last.lbl === lbl) last.cams.push(g.cams[i]); else secs.push({ lbl, cams: [g.cams[i]] });
      });
      return `<div class="road-label">${esc(roadName(g.road))}<small>${shown.length}개${g.seg.gj ? ' · ' + GJ_SRC : ''}</small></div>` +
        (shown.length ? secs.map(sc => (sc.lbl ? `<div class="sec-label">${esc(sc.lbl)}</div>` : '') + `<div class="btn-wrap">${sc.cams.map(c => camBtn(c, 'route')).join('')}</div>`).join('')
          : `<div class="none">이 구간 CCTV를 찾지 못했어요</div>`);
    }).join('');
    routeCams = list;
    markPlaying(); updatePlayerHead();
  }

  // =====================================================================
  // ⚡ 전기차충전
  // =====================================================================
  const EV_API = 'https://apis.data.go.kr/B552584/EvCharger/';
  const EV_INFO_TTL = 24 * 3600 * 1000;   // 휴게소 위치·충전소ID·출력·종류: 하루
  const EV_POLL = 60 * 1000;              // 실시간 상태: 60초 (바뀐 것만)
  const EV_BG_POLL = 3 * 60 * 1000;       // 다른 화면에 있을 때 뒤에서: 3분
  const EV_STALE = 10 * 60 * 1000;        // 사용 가능 숫자는 10분 지나면 '확인 중…'
  const EV_ZONES = ['11', '28', '41', '44', '43', '30', '36', '52', '12']; // 서울 인천 경기 충남 충북 대전 세종 전북 전남광주
  // 예비용 내장 목록 [충전소ID, 이름, 위도, 경도, 주소의 고속도로 이름, 지역코드] (2026-11-29 기준)
  const EV_STATIONS = [
    ['ME178009','서울만남(부산) 휴게소',37.46002,127.04204,'','11'],
    ['ST116534','서울만남휴게소 (부산)',37.45958,127.04233,'','11'],
    ['KP005479','(고속도로)곡성휴게소 논산방향',35.2597,127.1529,'호남','12'],
    ['KP005478','(고속도로)곡성휴게소 순천방향',35.2586,127.1503,'호남','12'],
    ['KP005456','(고속도로)섬진강휴게소 부산방향',34.98,127.77,'','12'],
    ['SGMAC039','곡성휴게소(순천)',35.25821,127.15133,'호남','12'],
    ['SGMAC040','곡성휴게소(천안)',35.25958,127.15219,'호남','12'],
    ['KP005443','백양사(순천) 휴게소',35.394,126.8053,'','12'],
    ['KP005444','백양사(천안) 휴게소',35.393,126.8071,'호남','12'],
    ['SGMAC046','백양사휴게소(순천)',35.39395,126.80534,'호남','12'],
    ['SGMAC030','백양사휴게소(천안)',35.39364,126.80734,'호남','12'],
    ['KP005462','보성녹차(순천)휴게소',34.8101,127.1826,'남해','12'],
    ['KP005463','보성녹차(영암) 휴게소',34.8139,127.1275,'남해','12'],
    ['SGMAC027','보성녹차휴게소(순천)',34.80775,127.18164,'남해','12'],
    ['SGMAC034','보성녹차휴게소(영암)',34.81456,127.12519,'남해','12'],
    ['KP005455','섬진강휴게소 순천방향',34.9849,127.7686,'','12'],
    ['SGMAC049','섬진강휴게소(부산)',34.98502,127.77134,'','12'],
    ['SGMAC055','섬진강휴게소(순천)',34.98514,127.76844,'','12'],
    ['SGMAC042','순천휴게소(순천)',35.00864,127.4454,'호남','12'],
    ['ME21A914','장흥정남진 휴게소',34.72093,126.92937,'','12'],
    ['SGMAC025','장흥정남진휴게소(목포)',34.72031,126.93093,'남해','12'],
    ['SGMAC041','주암휴게소(순천)',35.07596,127.26431,'호남','12'],
    ['SGMAC032','주암휴게소(천안)',35.0762,127.26567,'호남','12'],
    ['ST468601','함평나비휴게소 (광주)',35.03713,126.50925,'무안광주','12'],
    ['HY002097','함평나비휴게소 (무안방향) E-pit',35.03849,126.50995,'무안광주','12'],
    ['HY001975','함평나비휴게소 (무안방향) E-pit',35.03849,126.50995,'무안광주','12'],
    ['HD000012','함평나비휴게소 (무안방향) E-pit',35.03849,126.50995,'무안광주','12'],
    ['SGMAC033','함평나비휴게소(광주)',35.03764,126.51229,'무안광주','12'],
    ['ME21X006','함평천지(목포) 휴게소',35.0702,126.47838,'서해안','12'],
    ['ME21D028','함평천지(서울) 휴게소',35.12984,126.48201,'서해안','12'],
    ['ME178024','함평천지(서울) 휴게소',35.12956,126.48185,'서해안','12'],
    ['SGMAC029','함평천지휴게소(목포)',35.06876,126.47837,'서해안','12'],
    ['CV004574','함평천지휴게소(서울방향)',35.13134,126.48205,'서해안','12'],
    ['ST461507','황전휴게소 (순천)',35.14884,127.45417,'순천완주','12'],
    ['ST461506','황전휴게소 (전주)',35.15323,127.45442,'순천완주','12'],
    ['SGMAC020','황전휴게소(순천)',35.14834,127.4547,'순천완주','12'],
    ['SGMAC050','황전휴게소(완주)',35.15332,127.45464,'순천완주','12'],
    ['HE240378','아라마루휴게소',37.57264,126.70139,'','28'],
    ['CV004157','영종대교휴게소',37.55377,126.60704,'','28'],
    ['ME21A906','신탄진(서울) 휴게소',36.42671,127.41818,'','30'],
    ['ST302307','신탄진휴게소 (서울)',36.42849,127.41785,'','30'],
    ['SGMAC060','신탄진휴게소(국도부)',36.42773,127.41899,'','30'],
    ['BE250818','워터 신탄진휴게소 서울방향',36.42515,127.41839,'','30'],
    ['KP005430','(고속도로)여주휴게소 강릉방향',37.23,127.57,'','41'],
    ['KP005429','(고속도로)용인휴게소 인천방향',37.24,127.24,'','41'],
    ['EO000309','E1 용인처인휴게소(세종방향) 전기차충전소',37.34089,127.21927,'','41'],
    ['EO000310','E1 용인처인휴게소(포천방향) 전기차충전소',37.34052,127.22102,'','41'],
    ['HM110281','HK하이웨이 평택휴게소(상행_서울인천 방향)',37.04394,126.94413,'평택제천','41'],
    ['HM110282','HK하이웨이 평택휴게소(하행_음성제천방향)',37.04505,126.94511,'평택제천','41'],
    ['ME22A309','가평(서울)휴게소',37.70085,127.54349,'','41'],
    ['ME22A310','가평(춘천)휴게소',37.70285,127.54682,'','41'],
    ['HD000042','가평휴게소(서울방향) E-pit',37.70041,127.54377,'','41'],
    ['HY002005','가평휴게소(서울방향) E-pit',37.70041,127.54377,'','41'],
    ['HD000043','가평휴게소(춘천방향) E-pit',37.70304,127.54628,'','41'],
    ['HY002006','가평휴게소(춘천방향) E-pit',37.70304,127.54628,'','41'],
    ['CV002823','경기광주휴게소 상행선',37.3802,127.4239,'','41'],
    ['CV002804','경기광주휴게소 하행선',37.37871,127.4372,'','41'],
    ['CV001160','경기안산복합휴게소',37.35085,126.81771,'영동','41'],
    ['CV001776','경기안산복합휴게소',37.35115,126.81883,'영동','41'],
    ['CV002822','경기양평휴게소 상행선',37.39874,127.7228,'','41'],
    ['CV002821','경기양평휴게소 하행선',37.39589,127.72751,'','41'],
    ['GS000049','고양휴게소(문산방향)',37.63092,126.85202,'수원문산','41'],
    ['ME178123','구리(일산) 휴게소',37.62766,127.13947,'수도권제1순환','41'],
    ['ME178003','기흥(부산) 휴게소',37.23566,127.10502,'','41'],
    ['ST414634','기흥휴게소 (부산)',37.23573,127.10356,'','41'],
    ['EC410100','남한강(창원)휴게소 (급)',37.48345,127.466,'','41'],
    ['EC410101','남한강(포천)휴게소 (급)',37.4833,127.4662,'','41'],
    ['SGMAC011','덕평자연휴게소(강릉방향)',37.2426,127.39015,'','41'],
    ['SGMAC010','덕평자연휴게소(인천방향)',37.24124,127.38987,'','41'],
    ['SGMAC001','마장프리미엄휴게소 상행선',37.26267,127.4079,'중부','41'],
    ['SGMAC002','마장프리미엄휴게소 하행선',37.26616,127.40479,'중부','41'],
    ['ME18B131','매송(목포) 휴게소',37.26483,126.88756,'서해안','41'],
    ['ME20A802','매송(목포) 휴게소',37.26414,126.88845,'서해안','41'],
    ['ME18B130','매송(서울) 휴게소',37.26387,126.89065,'서해안','41'],
    ['ME20A803','매송(서울) 휴게소',37.26578,126.89231,'서해안','41'],
    ['ST413601','별내휴게소',37.6919,127.12986,'','41'],
    ['ST601528','서여주휴게소 (양평)',37.27932,127.58033,'중부내륙','41'],
    ['EC410099','서여주휴게소(양평방향) (급)',37.27818,127.5802,'중부내륙','41'],
    ['ST414517','서하남 간이 휴게소 (판교)',37.52584,127.1933,'수도권제1순환','41'],
    ['ME21D044','서하남(판교) 휴게소',37.52574,127.19261,'','41'],
    ['ME178124','성남휴게소(외측방향)',37.43601,127.12429,'','41'],
    ['ME20A192','송산포도(시흥) 휴게소',37.23628,126.75717,'평택시흥','41'],
    ['ME18B150','송산포도(평택) 휴게소',37.23802,126.75665,'평택시흥','41'],
    ['ME20A277','송산포도(평택) 휴게소',37.23803,126.75654,'평택시흥','41'],
    ['ST600363','송산포도휴게소(시흥방향)',37.23634,126.75708,'평택시흥','41'],
    ['ST600362','송산포도휴게소(평택방향)',37.23725,126.75719,'평택시흥','41'],
    ['CV004280','수동휴게소(포천방향)',37.73373,127.29127,'','41'],
    ['CV004279','수동휴게소(화도방향)',37.7275,127.2922,'','41'],
    ['CV004565','시흥하늘휴게소(일산방향)',37.38526,126.85573,'수도권제1순환','41'],
    ['CV004770','시흥하늘휴게소(판교방향 1층)',37.38307,126.85528,'','41'],
    ['CV004580','시흥하늘휴게소(판교방향 2층)',37.38311,126.85406,'','41'],
    ['HD000044','안산 시화나래휴게소 E-pit',37.31089,126.60709,'','41'],
    ['HY002007','안산 시화나래휴게소 E-pit',37.31089,126.60709,'','41'],
    ['ME18B303','안성(부산) 휴게소',37.01341,127.1448,'경부','41'],
    ['ME184013','안성(서울) 휴게소',37.07746,127.13174,'경부','41'],
    ['ME181108','안성(서울) 휴게소',37.07652,127.13289,'','41'],
    ['ME20A403','안성(서울) 휴게소',37.07752,127.13171,'경부','41'],
    ['ME178109','안성맞춤(제천) 휴게소',36.96806,127.275,'','41'],
    ['ME184016','안성맞춤(제천) 휴게소',36.96816,127.2748,'평택제천','41'],
    ['ME22C160','안성맞춤(제천)휴게소',36.96805,127.27508,'평택제천','41'],
    ['ME22B310','안성맞춤(제천)휴게소',36.96805,127.27508,'평택제천','41'],
    ['ME21A905','안성맞춤(평택) 휴게소',36.96964,127.27458,'평택제천','41'],
    ['ST601529','안성휴게소 (부산)',37.01437,127.14392,'경부','41'],
    ['HD000003','안성휴게소 (부산방향) E-pit',37.0129,127.14522,'경부','41'],
    ['HY002105','안성휴게소 (부산방향) E-pit',37.0129,127.14522,'경부','41'],
    ['HY001966','안성휴게소 (부산방향) E-pit',37.0129,127.14522,'경부','41'],
    ['HY001965','안성휴게소 (서울방향) E-pit',37.07558,127.13299,'경부','41'],
    ['HD000002','안성휴게소 (서울방향) E-pit',37.07558,127.13299,'경부','41'],
    ['HY002088','안성휴게소 (서울방향) E-pit',37.07558,127.13299,'경부','41'],
    ['KGKHG005','양주휴게소',37.67914,126.9159,'수도권제1순환','41'],
    ['SGKHE000','양주휴게소 (일산방향)',37.6792,126.91578,'수도권제1순환','41'],
    ['HY000160','양평 용문휴게소',37.4946,127.59358,'','41'],
    ['ST416712','여주휴게소 (강릉)',37.23848,127.5718,'','41'],
    ['ST416713','여주휴게소 (인천)',37.23986,127.57064,'','41'],
    ['ME178142','오산(과천) 휴게소',37.17902,127.03736,'','41'],
    ['ME19F120','오산(과천) 휴게소',37.17901,127.0365,'수도권제2순환','41'],
    ['ME23A212','오산(과천)휴게소',37.17907,127.03745,'','41'],
    ['ME23B202','오산(과천)휴게소',37.17907,127.03745,'수도권제2순환','41'],
    ['ME23B203','오산(동탄) 휴게소',37.17639,127.0389,'수도권제2순환','41'],
    ['ME178143','오산(동탄) 휴게소',37.17648,127.03865,'수도권제2순환','41'],
    ['KP005428','용인휴게소 강릉방향',37.2455,127.2433,'','41'],
    ['BE260401','워터 고삼호수휴게소 세종방향',37.07589,127.29423,'','41'],
    ['BE260402','워터 고삼호수휴게소 포천방향',37.07716,127.29467,'','41'],
    ['BE241211','워터 서여주휴게소 창원방향',37.27898,127.57835,'중부내륙','41'],
    ['BE250810','워터 안성맞춤휴게소 제천방향',36.96814,127.27534,'','41'],
    ['BE250811','워터 안성맞춤휴게소 평택방향',36.96978,127.27567,'','41'],
    ['BE241212','워터 여주휴게소 강릉방향',37.23809,127.57029,'','41'],
    ['BE241213','워터 여주휴게소 인천방향',37.23939,127.57001,'','41'],
    ['BE241215','워터 용인휴게소 강릉방향',37.24615,127.24116,'','41'],
    ['BE241216','워터 용인휴게소 인천방향',37.24788,127.23889,'','41'],
    ['BE241202','워터 평택호휴게소 익산방향',36.92377,126.91657,'','41'],
    ['BE241201','워터 평택호휴게소 평택방향',36.92338,126.91675,'','41'],
    ['ME21X004','의왕(의왕) 휴게소',37.3492,126.98453,'','41'],
    ['SGKHE004','의왕휴게소',37.34697,126.98518,'','41'],
    ['ST411501','의정부휴게소',37.73183,127.115,'구리포천','41'],
    ['ME20A602','이천(남이) 휴게소',37.26508,127.40298,'','41'],
    ['ME178043','이천(남이) 휴게소',37.26512,127.40322,'','41'],
    ['SGMAC058','이천쌀휴게소(국도부)',37.29394,127.3794,'','41'],
    ['SGMAC015','이천쌀휴게소(하남)',37.29313,127.37901,'','41'],
    ['ST415015','이천휴게소 (하남)',37.2939,127.37954,'','41'],
    ['ME20D901','죽전(서울) 휴게소',37.33168,127.10454,'경부','41'],
    ['SGMAC023','죽전휴게소(서울)',37.33173,127.10444,'경부','41'],
    ['SGKHE006','평택복합휴게소(제천방향)',37.04483,126.94602,'평택제천','41'],
    ['SGKHE005','평택복합휴게소(평택방향)',37.34697,126.98518,'평택제천','41'],
    ['ME178066','하남드림 휴게소',37.53046,127.20689,'중부','41'],
    ['ME20D801','화성(서울) 휴게소',37.14313,126.88135,'서해안','41'],
    ['HY001967','화성휴게소 (목포방향) E-pit',37.14595,126.8788,'서해안','41'],
    ['HY002089','화성휴게소 (목포방향) E-pit',37.14595,126.8788,'서해안','41'],
    ['HD000004','화성휴게소 (목포방향) E-pit',37.14595,126.8788,'서해안','41'],
    ['ST601527','화성휴게소 (서울)',37.14234,126.88096,'서해안','41'],
    ['SGMAC051','화성휴게소(목포)',37.14605,126.87883,'서해안','41'],
    ['ME21A403','괴산(양평) 휴게소',36.8319,127.95989,'중부내륙','43'],
    ['ST437604','괴산휴게소 (창원)',36.83141,127.95787,'중부내륙','43'],
    ['ME178012','금강(부산) 휴게소',36.27915,127.67368,'','43'],
    ['ME178111','금왕(제천) 휴게소',36.96884,127.5903,'평택제천','43'],
    ['ME22C1H0','금왕(제천)휴게소',36.96882,127.59017,'평택제천','43'],
    ['ME22A351','금왕(제천)휴게소',36.96882,127.59017,'평택제천','43'],
    ['ME21A216','금왕(평택) 휴게소',36.97039,127.5896,'','43'],
    ['ME22C297','금왕(평택)휴게소',36.97068,127.58982,'','43'],
    ['ME178075','단양팔경(부산) 휴게소',36.99468,128.28858,'','43'],
    ['ME21B413','단양팔경(부산) 휴게소',36.99511,128.28746,'','43'],
    ['ME22C402','단양팔경(부산)휴게소',36.9948,128.28856,'','43'],
    ['ME178076','단양팔경(춘천) 휴게소',36.94347,128.32354,'','43'],
    ['ME21A402','단양팔경(춘천) 휴게소',36.94279,128.32259,'','43'],
    ['ME22C303','단양팔경(춘천)휴게소',36.94266,128.32282,'','43'],
    ['EC430006','단양팔경휴게소 (부산방향) (급)',36.99458,128.2884,'','43'],
    ['EC430007','단양팔경휴게소 (춘천방향) (급)',36.94339,128.3236,'','43'],
    ['ST431148','문의청남대휴게소 (영덕)',36.54353,127.48304,'당진영덕','43'],
    ['ST431147','문의청남대휴게소 (청주)',36.5442,127.48455,'당진영덕','43'],
    ['ME21A915','속리산(청주) 휴게소',36.44698,127.86915,'','43'],
    ['EC430008','속리산휴게소 (청주방향) (급)',36.4469,127.8688,'','43'],
    ['ME20C2b6','오창(남이) 휴게소',36.75916,127.48148,'중부','43'],
    ['ME21A113','오창(남이) 휴게소',36.75916,127.48148,'중부','43'],
    ['ME18C289','오창(하남) 휴게소',36.75585,127.48134,'중부','43'],
    ['EC430009','오창휴게소 (통영방향) (급)',36.759,127.4813,'중부','43'],
    ['ST431149','오창휴게소 (하남)',36.7566,127.4822,'중부','43'],
    ['ME178014','옥산(부산) 휴게소',36.65677,127.3704,'경부','43'],
    ['ME18C510','옥산(부산) 휴게소',36.65695,127.37054,'경부','43'],
    ['ME22A354','옥산(부산)휴게소',36.65704,127.37034,'','43'],
    ['EC430012','옥산(부산)휴게소 (급)',36.65763,127.36984,'경부','43'],
    ['ME18C282','옥천(부산) 휴게소',36.29704,127.59517,'','43'],
    ['ME178016','옥천만남 휴게소',36.30791,127.57313,'','43'],
    ['SGMAC017','옥천휴게소(부산)',36.29657,127.59637,'','43'],
    ['SGMAC028','옥천휴게소(서울)',36.29793,127.59907,'','43'],
    ['BE241223','워터 괴산휴게소 창원방향',36.83095,127.95783,'중부내륙','43'],
    ['BE250807','워터 금왕휴게소 제천방향',36.96874,127.59014,'','43'],
    ['BE250808','워터 금왕휴게소 평택방향',36.97073,127.5901,'','43'],
    ['BE250809','워터 속리산휴게소 청주방향',36.44696,127.86915,'','43'],
    ['BE250812','워터 음성휴게소 남이방향',37.02046,127.48118,'','43'],
    ['BE250813','워터 음성휴게소 하남방향',37.02112,127.48412,'','43'],
    ['BE250821','워터 죽암휴게소 서울방향',36.49586,127.43058,'','43'],
    ['BE241227','워터 천등산휴게소 제천방향',37.06172,127.93947,'평택제천','43'],
    ['BE241228','워터 천등산휴게소 평택방향',37.07647,127.98839,'평택제천','43'],
    ['BE250823','워터 청주휴게소 서울방향',36.71617,127.34851,'','43'],
    ['BE241229','워터 충주휴게소 양평방향',37.02346,127.83926,'중부내륙','43'],
    ['BE250814','워터 충주휴게소 창원방향',37.023,127.83654,'','43'],
    ['ME178017','음성(남이) 휴게소',37.01869,127.48091,'','43'],
    ['ME22B616','음성(남이)휴게소',37.01829,127.4807,'중부','43'],
    ['ME22C298','음성(남이)휴게소',37.01829,127.4807,'중부','43'],
    ['ME21A311','음성(하남) 휴게소',37.02272,127.48428,'','43'],
    ['ME178045','음성(하남) 휴게소',37.02275,127.48443,'중부','43'],
    ['HD000001','음성휴게소 (통영방향) E-pit',37.01869,127.48079,'중부','43'],
    ['HY001964','음성휴게소 (통영방향) E-pit',37.01869,127.48079,'중부','43'],
    ['HY002087','음성휴게소 (통영방향) E-pit',37.01869,127.48079,'중부','43'],
    ['EC430010','음성휴게소 (하남방향) (급)',37.0214,127.4841,'중부','43'],
    ['ME21A308','죽암(서울) 휴게소',36.49693,127.43044,'','43'],
    ['ST431146','죽암휴게소 (부산)',36.48697,127.42919,'경부','43'],
    ['ME18C291','천등산(제천) 휴게소',37.06151,127.94013,'','43'],
    ['ME21A217','천등산(제천) 휴게소',37.06166,127.93936,'평택제천','43'],
    ['ME21A218','천등산(평택) 휴게소',37.07655,127.98931,'평택제천','43'],
    ['ME21A210','청주(서울) 휴게소',36.71645,127.34865,'','43'],
    ['ME178020','청주(서울) 휴게소',36.71625,127.34879,'경부','43'],
    ['ME18C511','청주(서울) 휴게소',36.71654,127.34877,'경부','43'],
    ['ST431145','청주휴게소 (서울)',36.71673,127.34742,'경부','43'],
    ['EV011687','충북옥천 금강휴게소',36.27945,127.67373,'','43'],
    ['ME21A907','충주(양평) 휴게소',37.02284,127.83891,'중부내륙','43'],
    ['ME184147','충주(양평) 휴게소',37.02424,127.83702,'중부내륙','43'],
    ['ME178070','충주(양평) 휴게소',37.02356,127.83906,'중부내륙','43'],
    ['ME178069','충주(창원) 휴게소',37.0219,127.83794,'중부내륙','43'],
    ['ME21A401','충주(창원) 휴게소',37.02195,127.83786,'중부내륙','43'],
    ['EC430011','충주휴게소 (창원방향) (급)',37.02309,127.8363,'중부내륙','43'],
    ['ME21C274','황간(서울) 휴게소',36.24859,127.85451,'','43'],
    ['ME22B342','황간(서울)휴게소',36.24852,127.8547,'','43'],
    ['ME22C148','황간(서울)휴게소',36.24852,127.8547,'','43'],
    ['SGMAC022','황간휴게소(부산)',36.24962,127.85284,'','43'],
    ['ME21A407','공주(당진) 휴게소',36.49863,127.16646,'','44'],
    ['ME21A111','공주(대전) 휴게소',36.49689,127.16509,'','44'],
    ['ST441504','공주휴게소 (대전)',36.49686,127.16691,'당진영덕','44'],
    ['ME178055','금산인삼랜드(대전) 휴게소',36.15507,127.49648,'','44'],
    ['ME21A909','금산인삼랜드(대전) 휴게소',36.15471,127.49739,'','44'],
    ['ST601532','금산인삼랜드휴게소 (대전)',36.15386,127.49787,'','44'],
    ['ST447102','금산인삼랜드휴게소 (통영)',36.15457,127.49521,'','44'],
    ['SGMAC035','금산인삼랜드휴게소(통영)',36.15387,127.49524,'','44'],
    ['ME21A913','대천(목포) 휴게소',36.37271,126.55601,'','44'],
    ['ME21A211','대천(서울) 휴게소',36.37524,126.55785,'','44'],
    ['ST601533','대천휴게소 (목포)',36.37374,126.55598,'서해안','44'],
    ['ST601534','대천휴게소 (서울)',36.37477,126.55775,'서해안','44'],
    ['ST441324','망향휴게소 (부산)',36.85418,127.18043,'','44'],
    ['SGMAC044','망향휴게소(부산)',36.85431,127.18047,'','44'],
    ['CV003604','면천휴게소(당진방향)',36.79088,126.67993,'당진영덕','44'],
    ['CV003603','면천휴게소(상주방향)',36.79091,126.67857,'당진영덕','44'],
    ['ME18A186','벌곡(대전) 휴게소',36.21096,127.27094,'','44'],
    ['ME22B337','벌곡(대전)휴게소',36.20982,127.26979,'','44'],
    ['ME22C1G4','벌곡(대전)휴게소',36.20982,127.26979,'','44'],
    ['KP004999','벌곡휴게소',36.2177,127.2733,'호남지선','44'],
    ['ST601535','벌곡휴게소 (논산)',36.21836,127.27426,'호남지선','44'],
    ['EC440005','벌곡휴게소 (논산방향) (급)',36.2175,127.2734,'호남지선','44'],
    ['EC440006','벌곡휴게소 (대전방향) (급)',36.2098,127.2701,'','44'],
    ['ME178126','부여백제(공주) 휴게소',36.25954,126.80075,'서천공주','44'],
    ['ME178127','부여백제(서천) 휴게소',36.25709,126.79611,'서천공주','44'],
    ['HE230161','상월휴게소',36.31447,127.13013,'','44'],
    ['ME19D104','서산(목포) 휴게소',36.74381,126.56571,'서해안','44'],
    ['ME21A215','서산(목포) 휴게소',36.74381,126.56571,'서해안','44'],
    ['ST442106','서산휴게소 (목포)',36.74291,126.56502,'서해안','44'],
    ['ST442107','서산휴게소 (시흥)',36.73395,126.56493,'서해안','44'],
    ['SGMAC047','서산휴게소(서울)',36.73399,126.56704,'서해안','44'],
    ['ME178031','서천(서울) 휴게소',36.13208,126.62753,'서해안','44'],
    ['ME21A109','서천(서울) 휴게소',36.13226,126.62738,'서해안','44'],
    ['ME22B338','서천(서울)휴게소',36.13216,126.62751,'서해안','44'],
    ['ST447703','서천휴게소 (목포)',36.12955,126.62646,'','44'],
    ['ST601536','서천휴게소 (서울)',36.13132,126.6282,'서해안','44'],
    ['EC440007','서천휴게소 (서울방향) (급)',36.1322,126.6277,'서해안','44'],
    ['SGMAC048','서천휴게소(목포)',36.13012,126.62593,'서해안','44'],
    ['CV001981','신풍휴게소(당진방향)',36.51942,126.99974,'당진영덕','44'],
    ['CV001888','신풍휴게소(상주방향)',36.52326,126.99647,'당진영덕','44'],
    ['ME21A214','예산(당진) 휴게소',36.61835,126.84714,'','44'],
    ['ME18A200','예산(당진) 휴게소',36.61944,126.84633,'당진영덕','44'],
    ['ME178107','예산(당진) 휴게소',36.61829,126.84713,'당진영덕','44'],
    ['ME21A904','예산(대전) 휴게소',36.62431,126.83957,'','44'],
    ['BE250817','워터 서산휴게소 목포방향',36.74372,126.56553,'','44'],
    ['BE241205','워터 예산예당호휴게소 익산방향',36.62872,126.78236,'','44'],
    ['BE241204','워터 예산예당호휴게소 평택방향',36.6284,126.78278,'','44'],
    ['BE250819','워터 예산휴게소 당진방향',36.6186,126.847,'','44'],
    ['ME178010','입장거봉포도(서울) 휴게소',36.94278,127.19437,'','44'],
    ['ME21A307','입장거봉포도(서울) 휴게소',36.94282,127.19422,'','44'],
    ['ST441325','입장휴게소 (서울)',36.94319,127.19017,'','44'],
    ['SGMAC005','정안알밤휴게소(상행선)',36.56945,127.1151,'논산천안','44'],
    ['SGMAC006','정안알밤휴게소(하행선)',36.5708,127.112,'논산천안','44'],
    ['ME178011','천안삼거리(서울) 휴게소',36.78821,127.17351,'','44'],
    ['ME21A309','천안삼거리(서울) 휴게소',36.78769,127.17333,'','44'],
    ['ME21A209','천안호두(부산) 휴게소',36.73042,127.26388,'','44'],
    ['EC440004','천안호두휴게소 (부산방향) (급)',36.73043,127.26308,'','44'],
    ['SGMAC009','탄천휴게소(논산방향)',36.31916,127.07004,'논산천안','44'],
    ['SGMAC007','행담도휴게소(상행선)',36.94554,126.80692,'서해안','44'],
    ['SGMAC008','행담도휴게소(하행선)',36.94551,126.80689,'서해안','44'],
    ['ME184138','홍성(목포) 휴게소',36.55185,126.57977,'서해안','44'],
    ['ME178032','홍성(목포) 휴게소',36.55203,126.57963,'서해안','44'],
    ['ST601843','홍성휴게소 (목포)',36.55322,126.57983,'서해안','44'],
    ['EC440008','홍성휴게소 (목포방향) (급)',36.5531,126.5795,'','44'],
    ['ST448004','홍성휴게소 (서울)',36.55101,126.58128,'서해안','44'],
    ['SGMAC052','홍성휴게소(서울)',36.55373,126.58178,'서해안','44'],
    ['ME18A167','강천산(광주) 휴게소',35.36576,127.10546,'광주대구','52'],
    ['ME178094','강천산(대구) 휴게소',35.36441,127.10447,'88올림픽','52'],
    ['ME21A912','고창고인돌(목포) 휴게소',35.46843,126.67407,'서해안','52'],
    ['ST601531','고창고인돌휴게소 (목포)',35.4698,126.67466,'서해안','52'],
    ['ST457902','고창고인돌휴게소 (시흥)',35.46123,126.67177,'서해안','52'],
    ['SGMAC024','고창고인돌휴게소(서울)',35.4612,126.67271,'서해안','52'],
    ['ME21A207','군산(목포) 휴게소',35.98051,126.82945,'서해안','52'],
    ['ME22B605','군산(목포)휴게소',35.98123,126.82862,'서해안','52'],
    ['ME22C216','군산(목포)휴게소',35.98123,126.82862,'서해안','52'],
    ['HY002094','군산휴게소 (서울방향) E-pit',36.0196,126.79724,'서해안','52'],
    ['HY001972','군산휴게소 (서울방향) E-pit',36.0196,126.79724,'서해안','52'],
    ['HD000009','군산휴게소 (서울방향) E-pit',36.0196,126.79724,'서해안','52'],
    ['SGMAC045','군산휴게소(서울)',36.01924,126.79734,'서해안','52'],
    ['ST601540','김제휴게소 (새만금)',35.84174,126.90387,'','52'],
    ['ST601541','김제휴게소 (전주)',35.8394,126.89652,'','52'],
    ['ST457402','덕유산휴게소 (통영)',35.81182,127.64363,'통영대전','52'],
    ['ST457303','덕유산휴게소 (하남)',35.81511,127.645,'통영대전','52'],
    ['SGMAC031','덕유산휴게소(대전)',35.81695,127.64596,'통영대전','52'],
    ['SGMAC019','덕유산휴게소(통영)',35.81426,127.64355,'통영대전','52'],
    ['ME22C1E3','부안고려청자(목포)휴게소',35.67137,126.73169,'','52'],
    ['ME22B333','부안고려청자(목포)휴게소',35.67137,126.73169,'','52'],
    ['ME22C1E2','부안고려청자(서울)휴게소',35.67244,126.73492,'','52'],
    ['ME22B332','부안고려청자(서울)휴게소',35.67244,126.73492,'','52'],
    ['SGMAC037','부안고려청자휴게소(목포)',35.67139,126.73186,'서해안','52'],
    ['SGMAC038','부안고려청자휴게소(서울)',35.6721,126.73484,'서해안','52'],
    ['HE240021','사선대휴게소',35.68351,127.26414,'','52'],
    ['ME21B1F9','여산(순천) 휴게소',36.04789,127.10267,'호남','52'],
    ['ST457502','오수휴게소 (순천)',35.54101,127.30939,'순천완주','52'],
    ['ST457503','오수휴게소 (완주)',35.54025,127.31162,'순천완주','52'],
    ['SGMAC018','오수휴게소(순천)',35.5403,127.30934,'순천완주','52'],
    ['SGMAC016','오수휴게소(완주)',35.53935,127.31118,'순천완주','52'],
    ['ST601538','이서휴게소 (순천)',35.8032,127.02411,'호남','52'],
    ['EC450021','이서휴게소 (순천방향) (급)',35.8045,127.0241,'호남','52'],
    ['ST601539','이서휴게소 (천안)',35.80139,127.02543,'호남','52'],
    ['EC450022','이서휴게소 (천안방향) (급)',35.80126,127.0252,'호남','52'],
    ['EC450020','익산미륵사지(천안)휴게소 (급)',36.049,127.1048,'호남','52'],
    ['EC450033','익산미륵사지(천안)휴게소 (급)',36.049,127.1048,'호남','52'],
    ['ST451403','익산미륵사지휴게소 (순천)',36.04899,127.10258,'호남','52'],
    ['ST601836','정읍녹두장군 휴게소 (천안)',35.59993,126.86363,'','52'],
    ['ME178041','정읍녹두장군(순천) 휴게소',35.60159,126.86268,'','52'],
    ['ME21A107','정읍녹두장군(천안) 휴게소',35.60028,126.86422,'','52'],
    ['EC450023','정읍녹두장군휴게소 (순천방향) (급)',35.6014,126.8624,'','52'],
    ['EC450024','정읍녹두장군휴게소 (천안방향) (급)',35.5999,126.8686,'','52'],
    ['EC450025','정읍녹두장군휴게소 (천안방향)(급)',35.6005,126.8652,'','52'],
    ['KP005439','지리산휴게소 대구방향',35.4813,127.5673,'광주대구','52'],
    ['SGMAC036','지리산휴게소(광주)',35.48359,127.56801,'광주대구','52'],
    ['SGMAC043','지리산휴게소(대구)',35.4809,127.56618,'광주대구','52'],
    ['ST601844','진안마이산 휴게소 (익산)',35.7778,127.42529,'익산장수','52'],
    ['ME178100','진안마이산(익산) 휴게소',35.77827,127.42574,'익산장수','52'],
    ['ME21A212','진안마이산(익산) 휴게소',35.77827,127.42589,'익산장수','52'],
    ['ME178101','진안마이산(장수) 휴게소',35.77493,127.42628,'익산장수','52'],
    ['EC450026','진안마이산휴게소 (장수방향) (급)',35.7752,127.4263,'익산장수','52'],
    ['EC450029','춘향휴게소 (순천방향) (급)',35.33769,127.3516,'순천완주','52'],
    ['EC450030','춘향휴게소 (순천방향) (급)',35.33655,127.3516,'순천완주','52'],
    ['EC450032','춘향휴게소 (완주방향) (급)',35.3377,127.3538,'순천완주','52'],
    ['EC450031','춘향휴게소 (완주방향) (급)',35.3377,127.3538,'순천완주','52'],
    ['CV004732','춘향휴게소(순천방향)',35.33702,127.35163,'순천완주','52'],
    ['CV004731','춘향휴게소(완주방향)',35.33774,127.35381,'순천완주','52'],
  ];
  // 노선별 방향 이름: [상행 끝 지명들, 상행 끝 좌표, 하행 끝 지명들, 하행 끝 좌표]
  const EV_ENDS = {
    '경부': [['서울'], P.hannam, ['부산'], [35.50, 129.00]],
    '천안논산': [['천안'], P.cheonanJC, ['논산'], P.nonsanJC],
    '호남지선': [['대전', '회덕'], P.hoedeokJC, ['논산'], P.nonsanJC],
    '호남': [['천안', '논산', '서울', '대전'], P.nonsanJC, ['순천', '광주', '목포'], [34.95, 127.48]],
    '중부': [['하남', '서울'], P.hanamJC, ['통영', '남이', '대전'], [35.00, 128.40]],
    '서울세종': [['구리', '서울', '포천'], P.guri, ['안성', '세종'], [36.50, 127.25]],
    '서해안': [['서울', '시흥', '서서울'], P.geumcheon, ['목포'], [34.80, 126.40]],
    '영동': [['인천'], P.seochangJC, ['강릉'], [37.75, 128.90]],
    '평택시흥': [['시흥', '월곶'], P.wolgotJC, ['평택'], P.seopyeongtaekJC],
    '새만금포항': [['새만금', '김제'], [35.85, 126.60], ['전주', '완주', '포항'], [35.90, 128.00]],
    '고창담양': [['고창'], P.gochangJC, ['담양', '광주', '대구'], [35.30, 127.00]],
    '평택제천': [['제천', '충주', '음성'], [37.13, 128.19], ['평택', '서평택'], [36.99, 126.87]],
    '수원광명': [['광명', '서울'], P.sohaJC, ['수원', '봉담'], P.bongdam],
    '평택화성': [['봉담', '화성'], P.seoosanJC, ['평택', '오성'], P.oseong],
    '서부내륙': [['평택', '안중'], P.anjung, ['익산', '부여', '청양', '예산'], P.buyeoJC], // 휴게소 이름은 '평택방향/익산방향'
    '서천공주': [['공주', '부여'], [36.4844, 127.0631], ['서천'], P.dongseocheonJC],
    '당진영덕': [['당진', '예산'], [36.8495, 126.6205], ['공주', '대전', '영덕', '상주', '청주'], P.gongjuJC], // 신풍휴게소 '상주방향'
  };
  const ROAD_ALIAS = { '논산천안': '천안논산', '세종포천': '서울세종', '구리포천': '서울세종', '구리세종': '서울세종', '새만금전주': '새만금포항' };
  const roadOfHint = h => h ? (ROAD_ALIAS[h] || h) : '';
  const sq = (a, b) => (a[0] - b[0]) ** 2 + ((a[1] - b[1]) * KX) ** 2;
  function segDirs(s) {
    const e = EV_ENDS[s.road]; if (!e) return null;
    const first = s.path[0], last = s.path[s.path.length - 1];
    const down = sq(last, e[3]) < sq(first, e[3]); // 이 구간을 따라가면 하행 끝에 가까워짐
    return down ? { fwd: e[2], back: e[0], fwdAbs: 'down' } : { fwd: e[0], back: e[2], fwdAbs: 'up' };
  }
  const NEUTRAL = /국도부|입구|^급$|층|완속|급속/; // 방향과 상관없는 괄호 말 (외측·내측은 외곽순환 표시라 다른 노선에선 뺌)
  function dirWords(name) {
    const words = [];
    for (const m of name.matchAll(/[(（]([^)）]+)[)）]/g)) if (!/고속도로/.test(m[1])) words.push(m[1].replace(/\s*방향$/, '').trim());
    for (const m of name.matchAll(/([가-힣]+)\s*방향/g)) words.push(m[1]);
    return words;
  }
  // 이 구간을 따라갈 때 그 충전소가 진행 방향(fwd)인지 반대(back)인지, 방향 표시 없음(both), 다른 노선 것(none)
  function nameDir(name, d) {
    const n = name.replace(/\s/g, '');
    const upDown = /\(상\)|상행/.test(n) ? 'up' : /\(하\)|하행/.test(n) ? 'down' : null;
    if (upDown) return d ? (upDown === d.fwdAbs ? 'fwd' : 'back') : 'both';
    if (!d) return 'both';
    let foreign = false;
    for (const w of dirWords(name)) {
      let best = null, at = -1;
      for (const k of d.fwd) { const i = w.lastIndexOf(k); if (i > at) { at = i; best = 'fwd'; } }
      for (const k of d.back) { const i = w.lastIndexOf(k); if (i > at) { at = i; best = 'back'; } }
      if (best) return best;
      if (!NEUTRAL.test(w)) foreign = true;
    }
    return foreign ? 'none' : 'both';
  }
  // 노선과 상관없이 상행/하행 판단 (검색·즐겨찾기 표시용)
  function absDirOf(name, hint) {
    const n = name.replace(/\s/g, '');
    if (/\(상\)|상행/.test(n)) return 'up';
    if (/\(하\)|하행/.test(n)) return 'down';
    const words = dirWords(name).filter(w => !NEUTRAL.test(w));
    if (!words.length) return 'none';
    if (hint && !EV_ENDS[roadOfHint(hint)]) return 'none'; // 방향 이름을 모르는 노선(예: 평택제천선)은 짐작하지 않음
    const roads = hint ? [roadOfHint(hint)] : Object.keys(EV_ENDS);
    const found = new Set();
    for (const r of roads) {
      const e = EV_ENDS[r];
      for (const w of words) {
        if (e[0].some(k => w.includes(k))) found.add('up');
        if (e[2].some(k => w.includes(k))) found.add('down');
      }
    }
    return found.size === 1 ? [...found][0] : 'none';
  }
  // 화면용 이름: "기흥(부산) 휴게소" → { base: "기흥휴게소", dir: "부산방향" }
  function restName(name) {
    name = name.replace(/^(\(고속도로\)|E1|워터|HK하이웨이|SK|GS|채비)\s*/, '');
    let w = dirWords(name).find(x => !NEUTRAL.test(x));
    if (!w && /상행/.test(name)) w = '상행'; if (!w && /하행/.test(name)) w = '하행';
    let base = name.replace(/[(（][^)）]*[)）]/g, ' ').replace(/[가-힣]+\s*방향/g, ' ').replace(/\s*(상행|하행)선?/g, ' ')
      .replace(/전기차\s*충전소|충전소$|E-?pit/gi, ' ').replace(/\s+/g, ' ').trim().replace(/\s+휴게소$/, '휴게소');
    const dir = !w ? '' : /^(상행|하행)/.test(w) ? w.slice(0, 2) : (w.endsWith('방향') ? w : w + '방향');
    return { base: base || name, dir };
  }
  const baseKey = name => norm(restName(name).base).replace(/휴게소.*$/, '').replace(/e-?pit/g, '');
  const DIRTAG = { up: '<span class="dirtag up">상행</span>', down: '<span class="dirtag down">하행</span>', none: '<span class="dirtag none">방향 정보 없음</span>' };

  const ev = {
    key: DEFAULT_EV_KEY, // 앱 안의 키만
    car: 'other', // 탁송이라 차가 계속 바뀜: 차 종류 설정은 없앰. 테슬라 전용 충전기는 흐리게 + '테슬라 전용 N/N'으로 따로 보여 줌
    trip: store.str('ev.trip', '서울|down'),
    lastRoute: store.get('ev.lastRoute', {}, isObj),
    filter: (() => { const v = store.get('ev.filter', {}, isObj); return { kw: [100, 200, 300].includes(v.kw) ? v.kw : 0, free: v.free === true, tesla: v.tesla === true }; })(),
    favs: store.get('ev.favs', [], isArr).filter(f => isObj(f) && typeof f.bk === 'string' && finite(f.lat) && finite(f.lng)),
    regions: {},          // 지역코드 -> { t, statusT, stations: Map }
    regionErr: {},        // 지역코드 -> 마지막 오류 메시지
    timer: null, ageTimer: null, lastOk: 0,
    busyZ: new Set(),     // 지금 받고 있는 지역 (화면에 '받는 중' 표시용)
  };
  if (!/^((서울|인천|수원)\|(up|down)|fav)$/.test(ev.trip)) ev.trip = '서울|down';
  const isEvFavView = () => ev.trip === 'fav';           // ⭐ 즐겨찾기 화면
  let lastTrip = isEvFavView() ? '서울|down' : ev.trip;  // 즐겨찾기 화면에서도 경로 계산용으로 기억
  const evOrigin = () => lastTrip.split('|')[0], evDir = () => lastTrip.split('|')[1];
  const evRoute = () => { const o = evOrigin(); return EV_ROUTES.find(r => r.id === ev.lastRoute[o] && r.from === o) || EV_ROUTES.find(r => r.from === o); };
  const evKeyParam = () => { let k = ev.key; try { if (/%[0-9A-F]{2}/i.test(k)) k = decodeURIComponent(k); } catch {} return k; };

  async function evGet(op, params, { timeout = 10000, signal } = {}) {
    if (!ev.key) throw new Error('전기차충전 인증키 오류예요');
    const p = new URLSearchParams({ serviceKey: evKeyParam(), pageNo: 1, dataType: 'JSON', ...params });
    const { text } = await getText(`${EV_API}${op}?${p}`, { timeout, signal });
    let j = null; try { j = JSON.parse(text); } catch {}
    const err = j && j.OpenAPI_ServiceResponse && j.OpenAPI_ServiceResponse.cmmMsgHeader;
    if (err) throw new Error(err.returnAuthMsg === '등록되지 않은 서비스키' ? '전기차충전 인증키가 등록되지 않았어요' : (err.returnAuthMsg || err.errMsg || '충전소 서버 오류'));
    if (!j) throw new Error('충전소 응답을 읽지 못했어요');
    const code = j.resultCode || (j.response && j.response.header && j.response.header.resultCode);
    if (code && code !== '00') throw new Error(j.resultMsg || `충전소 오류 ${code}`);
    const body = j.response ? j.response.body : j;
    let items = body && body.items; items = items && (items.item || items);
    return items == null ? [] : isArr(items) ? items : [items];
  }
  const hintOf = addr => { const m = /([가-힣0-9~]+)고속(?:국)?도로/.exec(addr || ''); return m ? m[1] : ''; };
  function regionFromRows(rows, t) {
    const stations = new Map();
    for (const r of rows) {
      if (!r || !r.statId || r.delYn === 'Y' || !finite(r.lat) || !finite(r.lng)) continue;
      let st = stations.get(r.statId);
      if (!st) { st = { statId: r.statId, name: String(r.statNm || ''), lat: +r.lat, lng: +r.lng, hint: hintOf(r.addr), z: String(r.zcode || ''), busiNm: String(r.busiNm || ''), chargers: new Map() }; stations.set(r.statId, st); }
      st.chargers.set(String(r.chgerId), { chgerId: String(r.chgerId), chgerType: String(r.chgerType || ''), output: String(r.output || ''), powerType: String(r.powerType || ''),
        limitYn: r.limitYn === 'Y', limitDetail: String(r.limitDetail || ''), stat: String(r.stat || '9'), statUpdDt: String(r.statUpdDt || '') });
    }
    return { t, statusT: t, stations };
  }
  // 저장용으로 줄인 형태
  // (충전소 줄 끝 [.., 연속으로 빠진 횟수, 마지막으로 빠진 날]은 새 목록에서 빠졌지만 남겨 둔 충전소. rej = 연속으로 거절한 횟수)
  const packRegion = reg => ({ t: reg.t, statusT: reg.statusT, rej: reg.rej || 0, s: [...reg.stations.values()].map(st => [st.statId, st.name, st.lat, st.lng, st.hint, st.z, st.busiNm,
    [...st.chargers.values()].map(c => [c.chgerId, c.chgerType, c.output, c.powerType, c.limitYn ? 1 : 0, c.limitDetail, c.stat, c.statUpdDt])].concat(st.miss ? [st.miss, st.md] : [])) });
  function unpackRegion(o) {
    const stations = new Map();
    for (const a of o.s) {
      if (!isArr(a) || a.length < 8 || !finite(a[2]) || !finite(a[3]) || !isArr(a[7])) continue;
      stations.set(a[0], { statId: a[0], name: String(a[1]), lat: +a[2], lng: +a[3], hint: a[4] || '', z: a[5] || '', busiNm: a[6] || '',
        chargers: new Map(a[7].filter(isArr).map(c => [String(c[0]), { chgerId: String(c[0]), chgerType: c[1] || '', output: c[2] || '', powerType: c[3] || '', limitYn: !!c[4], limitDetail: c[5] || '', stat: String(c[6] || '9'), statUpdDt: c[7] || '' }])),
        ...(a[8] > 0 ? { miss: +a[8], md: +a[9] || 0 } : {}) });
    }
    return { t: o.t, statusT: o.statusT || o.t, rej: +o.rej || 0, stations };
  }
  // 지역별 휴게소 충전기 전체 (하루 1번). 메모리 캐시도 유효기간 확인, 같은 지역 요청은 공유, 동시 4개 제한
  function evLoadRegion(z, { force = false, signal } = {}) {
    const mem = ev.regions[z];
    if (!force && mem && Date.now() - mem.t < EV_INFO_TTL) return Promise.resolve(mem);
    if (!force && !mem) {
      const o = store.get('ev.region.' + z, null, v => isObj(v) && finite(v.t) && isArr(v.s));
      if (o && Date.now() - o.t < EV_INFO_TTL) { ev.regions[z] = unpackRegion(o); return Promise.resolve(ev.regions[z]); }
    }
    return shared(`evr:${z}${force ? ':force' : ''}`, sig => evQueue.run(async () => {
      ev.busyZ.add(z); evAgeText();
      let rows; try { rows = await evGet('getChargerInfo', { numOfRows: 9999, zcode: z, kindDetail: 'C001' }, { timeout: 30000, signal: sig }); }
      finally { ev.busyZ.delete(z); setTimeout(evAgeText); }
      const reg = regionFromRows(rows, Date.now());
      // 안전장치: 10% 넘게 줄었으면 원래 목록(1시간 뒤 다시), 빠진 충전소는 서로 다른 날 3번 연속 빠질 때까지 남김 (listGuard)
      //   남겨 둔 충전소는 지금 상태를 모르므로 충전기 상태를 '확인 안 됨'으로
      let prev = ev.regions[z];
      if (!prev) { const o = store.get('ev.region.' + z, null, v => isObj(v) && finite(v.t) && isArr(v.s)); if (o) prev = unpackRegion(o); }
      const g = listGuard(prev && [...prev.stations.values()], [...reg.stations.values()], st => st.statId, prev ? prev.rej || 0 : 0);
      if (g.reject) {
        prev.t = reg.t - EV_INFO_TTL + 3600 * 1000; prev.rej = g.rej;
        ev.regions[z] = prev; delete ev.regionErr[z];
        store.set('ev.region.' + z, packRegion(prev));
        return prev;
      }
      for (const st of g.list) if (st.miss && !reg.stations.has(st.statId)) { st.chargers.forEach(c => { c.stat = '9'; }); reg.stations.set(st.statId, st); }
      reg.rej = 0;
      ev.regions[z] = reg; delete ev.regionErr[z];
      store.set('ev.region.' + z, packRegion(reg));
      return reg;
    }, sig), signal);
  }
  // 바뀐 상태만 받기: 마지막 갱신 후 지난 분(1~10분)만큼. 10분 넘게 비었으면 전체 다시 받기
  function evPollRegion(z, signal) {
    const reg = ev.regions[z];
    if (!reg || Date.now() - reg.t > EV_INFO_TTL) return evLoadRegion(z, { force: !!reg, signal });
    const gap = Date.now() - reg.statusT;
    if (gap > 9.5 * 60 * 1000) return evLoadRegion(z, { force: true, signal });
    const period = Math.min(10, Math.max(1, Math.ceil(gap / 60000) + 1));
    const asked = Date.now();
    return shared(`evs:${z}`, sig => evQueue.run(async () => {
      ev.busyZ.add(z); evAgeText();
      let rows; try { rows = await evGet('getChargerStatus', { numOfRows: 9999, zcode: z, period, kindDetail: 'C001' }, { timeout: 10000, signal: sig }); }
      finally { ev.busyZ.delete(z); setTimeout(evAgeText); }
      if (ev.regions[z] !== reg) return ev.regions[z]; // 그사이 전체 목록을 새로 받았으면 예전 목록으로 덮어쓰지 않음
      let unknown = false;
      for (const r of rows) {
        const st = reg.stations.get(r.statId);
        const c = st && st.chargers.get(String(r.chgerId));
        if (!c) { unknown = true; continue; }
        if (!c.statUpdDt || String(r.statUpdDt || '') >= c.statUpdDt) { c.stat = String(r.stat); c.statUpdDt = String(r.statUpdDt || c.statUpdDt); }
      }
      reg.statusT = asked; delete ev.regionErr[z];
      if (unknown) reg.t = 0; // 새 충전기가 보이면 다음에 전체 목록을 다시 받음
      store.set('ev.region.' + z, packRegion(reg));
      return reg;
    }, sig), signal);
  }

  // 지금 쓸 수 있는 충전소들: 받아둔 지역은 실제 데이터, 아직 못 받은 지역은 내장 목록(충전기 정보 없음)
  function allStations() {
    const out = [];
    for (const z of EV_ZONES) {
      const reg = ev.regions[z];
      if (reg) reg.stations.forEach(st => out.push(st));
      else EV_STATIONS.forEach(a => { if (a[5] === z) out.push({ statId: a[0], name: a[1], lat: a[2], lng: a[3], hint: a[4], z: a[5], busiNm: '', chargers: null }); });
    }
    return out;
  }
  const roadOk = (hint, s) => {
    if (!hint) return true;
    const h = norm(roadOfHint(hint));
    return [s.road, ...(s.alt || [])].map(norm).includes(h);
  };
  // 경로 위 휴게소 카드 만들기 (같은 고속도로 + 같은 휴게소 이름 + 같은 방향 + 2km 안일 때만 한 카드로)
  // 충전소가 이 경로의 어느 구간·어디에 있는지는 충전기 상태와 상관없이 늘 같음 → 한 번 계산한 것을 휴대폰에 저장해 두고 한 달 동안 그대로 씀
  // (모든 충전소 × 모든 구간을 재는 계산이라 느림. 한 달이 지났거나 경로선이 바뀌면(실제 도로 좌표로 교체·앱 업데이트) 그 경로만 다시 계산)
  // 저장 내용: 경로마다 { 경로선 지문: { t 처음 계산한 때, h { 충전소 지문: [구간 번호, 방향, 구간 안 위치] 또는 0(이 경로 위가 아님) } } }
  // (경로선은 앱에 든 대략 모양 → 실제 도로 좌표로 한 번 바뀌므로 지문별로 따로, 최근 3개까지 둠)
  // ※ 아래 판정 방법(거리 0.045·roadOk·nameDir)을 고치면 EV_HIT_KEY의 숫자를 올려서 저장해 둔 것을 버릴 것
  const EV_HIT_TTL = 30 * 24 * 3600 * 1000, EV_HIT_KEY = 'ev.hit1.';
  const hash32 = (s, h) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const evHitKey = mk => hash32(mk, 2166136261).toString(36) + '.' + hash32(mk, 0x9747b28c).toString(36);
  function evPathSig(r) {
    let h = 2166136261;
    for (const s of r.segs) {
      h = hash32(`${s.road}|${(s.alt || []).join(',')}|${s.path.length}`, h);
      for (const p of s.path) { h = Math.imul(h ^ Math.round(p[0] * 1e5), 16777619); h = Math.imul(h ^ Math.round(p[1] * 1e5), 16777619); }
    }
    return (h >>> 0).toString(36);
  }
  const evHitMemo = new WeakMap(), evHitDirty = new Set();
  let evHitT = null;
  // 새로 계산한 것이 생기면 1.5초 뒤 한 번에 저장
  function evHitSave(r) {
    evHitDirty.add(r);
    if (evHitT) return;
    evHitT = setTimeout(() => {
      evHitT = null;
      const now = Date.now();
      for (const x of evHitDirty) {
        const m = evHitMemo.get(x); if (!m) continue;
        const all = store.get(EV_HIT_KEY + x.id, null, isObj) || {}, out = {};
        all[m.sig] = { t: m.t, h: Object.fromEntries(m.saved) };
        // 지금 것 + 한 달 안 지난 다른 지문 중 최근 것, 모두 3개까지
        const rest = Object.keys(all).filter(k => k !== m.sig && isObj(all[k]) && finite(all[k].t) && now - all[k].t < EV_HIT_TTL).sort((a, b) => all[b].t - all[a].t);
        for (const k of [m.sig, ...rest].slice(0, 3)) out[k] = all[k];
        store.set(EV_HIT_KEY + x.id, out);
      }
      evHitDirty.clear();
    }, 1500);
  }
  function evCardsFor(r, dir) {
    let memo = evHitMemo.get(r);
    if (!memo || memo.paths.length !== r.segs.length || memo.paths.some((p, i) => p !== r.segs[i].path)) {
      const offsets = []; let acc = 0;
      r.segs.forEach(s => { offsets.push(acc); acc += pathLen(s.path); });
      // 구간마다 범위 상자: 충전소가 경로선 0.045 안(+ 끝에서 EDGE 0.02 밖까지)이어야 하므로, 상자에서 위도 0.07·경도 0.09 넘게 벗어나면 잴 필요 없음
      const boxes = r.segs.map(s => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        for (const p of s.path) { if (p[1] < x0) x0 = p[1]; if (p[1] > x1) x1 = p[1]; if (p[0] < y0) y0 = p[0]; if (p[0] > y1) y1 = p[0]; }
        return { x0: x0 - 0.09, x1: x1 + 0.09, y0: y0 - 0.07, y1: y1 + 0.07 };
      });
      const sig = evPathSig(r), now = Date.now();
      const old = (store.get(EV_HIT_KEY + r.id, null, isObj) || {})[sig];
      const keep = isObj(old) && finite(old.t) && isObj(old.h) && now - old.t < EV_HIT_TTL && old.t < now + 24 * 3600 * 1000;
      memo = { paths: r.segs.map(s => s.path), offsets, boxes, hits: new Map(), sig, t: keep ? old.t : now, saved: new Map(keep ? Object.entries(old.h) : []) };
      evHitMemo.set(r, memo);
    }
    const offsets = memo.offsets;
    const items = [];
    for (const st of allStations()) {
      if (!st.name.includes('휴게소')) continue;
      const mk = `${st.statId}|${st.lat}|${st.lng}|${st.name}|${st.hint || ''}`;
      let hit = memo.hits.get(mk);
      if (hit === undefined) {
        hit = null;
        const near = memo.boxes.map(b => st.lng >= b.x0 && st.lng <= b.x1 && st.lat >= b.y0 && st.lat <= b.y1);
        if (near.includes(true)) {
          const sk = evHitKey(mk), sv = memo.saved.get(sk);
          if (isArr(sv) && r.segs[sv[0]] && ['fwd', 'back', 'both'].includes(sv[1]) && finite(sv[2])) {
            // 저장해 둔 결과 그대로
            const s = r.segs[sv[0]];
            hit = { s, i: sv[0], p: { along: sv[2] }, nd: sv[1], d: segDirs(s) };
          } else if (sv !== 0) {
            const cands = r.segs.map((s, i) => near[i] ? { s, i, p: placeOnPath(s.path, { x: st.lng, y: st.lat }) } : null)
              .filter(o => o && roadOk(st.hint, o.s) && o.p.d <= 0.045 && o.p.along >= -EDGE && o.p.along <= o.p.total + EDGE)
              .sort((a, b) => a.p.d - b.p.d);
            for (const o of cands) { const d = segDirs(o.s); const nd = nameDir(st.name, d); if (nd !== 'none') { hit = { ...o, nd, d }; break; } }
            memo.saved.set(sk, hit ? [hit.i, hit.nd, +hit.p.along.toFixed(6)] : 0);
            evHitSave(r);
          }
        }
        memo.hits.set(mk, hit);
      }
      if (!hit) continue;
      if (dir === 'down' && hit.nd === 'back') continue;
      if (dir === 'up' && hit.nd === 'fwd') continue;
      const abs = hit.nd === 'both' ? 'none' : hit.d ? (hit.nd === 'fwd' ? hit.d.fwdAbs : (hit.d.fwdAbs === 'up' ? 'down' : 'up')) : 'none';
      items.push({ st, road: hit.s.road, pos: offsets[hit.i] + hit.p.along, abs });
    }
    const cards = groupCards(items);
    cards.sort((a, b) => a.pos - b.pos);
    return dir === 'up' ? cards.reverse() : cards;
  }
  function groupCards(items) {
    const cards = [];
    for (const it of items) {
      const bk = baseKey(it.st.name);
      const c = cards.find(c => c.road === it.road && c.bk === bk && c.abs === it.abs && sq([c.lat, c.lng], [it.st.lat, it.st.lng]) < 0.02 ** 2);
      const rn = restName(it.st.name);
      if (c) { c.stations.push(it.st); if (!c.dir && rn.dir) c.dir = rn.dir; if (rn.base.length < c.base.length) c.base = rn.base; }
      else cards.push({ road: it.road, bk, abs: it.abs, base: rn.base, dir: rn.dir, lat: it.st.lat, lng: it.st.lng, pos: it.pos, stations: [it.st] });
    }
    cards.forEach(c => { c.key = `${c.road}|${c.bk}|${c.abs}|${c.lat.toFixed(2)}|${c.lng.toFixed(2)}`; });
    return cards;
  }
  // 검색·즐겨찾기용: 노선과 상관없이 모든 휴게소를 이름·방향·위치로 묶음
  function allCards() {
    const cards = [];
    for (const st of allStations()) {
      if (!st.name.includes('휴게소')) continue;
      const bk = baseKey(st.name), abs = absDirOf(st.name, st.hint), rn = restName(st.name);
      const c = cards.find(c => c.bk === bk && c.abs === abs && sq([c.lat, c.lng], [st.lat, st.lng]) < 0.02 ** 2);
      if (c) { c.stations.push(st); if (!c.dir && rn.dir) c.dir = rn.dir; if (!c.road && st.hint) c.road = roadOfHint(st.hint); if (rn.base.length < c.base.length) c.base = rn.base; }
      else cards.push({ bk, abs, base: rn.base, dir: rn.dir, road: roadOfHint(st.hint), lat: st.lat, lng: st.lng, stations: [st] });
    }
    cards.forEach(c => { c.key = `fav|${c.bk}|${c.abs}|${c.lat.toFixed(2)}|${c.lng.toFixed(2)}`; });
    return cards;
  }
  const favMatch = (f, c) => f.bk === c.bk && (f.abs === c.abs || f.abs === 'none' || c.abs === 'none') && sq([f.lat, f.lng], [c.lat, c.lng]) < 0.02 ** 2;
  const isEvFav = c => ev.favs.some(f => favMatch(f, c));
  function toggleEvFav(c) {
    if (isEvFav(c)) ev.favs = ev.favs.filter(f => !favMatch(f, c));
    else ev.favs.push({ bk: c.bk, abs: c.abs, base: c.base, dir: c.dir, road: c.road || '', lat: c.lat, lng: c.lng });
    store.set('ev.favs', ev.favs); mapFavPaint();
  }
  // 즐겨찾기 카드: 저장한 위치 근처에서 같은 이름·방향인 충전소를 모음
  function favCards() {
    const all = allCards();
    return ev.favs.map(f => {
      const hits = all.filter(c => favMatch(f, c));
      const stations = hits.flatMap(c => c.stations);
      return { key: `fav|${f.bk}|${f.abs}|${(+f.lat).toFixed(2)}|${(+f.lng).toFixed(2)}`, bk: f.bk, abs: f.abs, base: f.base, dir: f.dir, road: f.road, lat: f.lat, lng: f.lng, stations, fav: true };
    });
  }

  // ---------- 도시 급속 충전소 (서울·인천·수원·광주 지도) ----------
  // 목록(ev-city.js, 앱에 넣어 둔 급속 충전소 위치·충전기 ID)은 지도를 열 때 한 번 불러옴.
  // 사용 가능 여부는 도시 전체를 한꺼번에 받을 수 없어서(서울만 충전기 7.7만 대) 충전소 하나씩: 지도에서 누를 때·즐겨찾기 화면에서만 받음
  const EVC_LIVE_TTL = 3 * 60 * 1000; // 받은 상태는 3분 동안 다시 받지 않음
  const evc = { list: null, loading: null, live: new Map(), err: new Map(),
    favs: store.get('ev.cityFavs', [], isArr).filter(f => isObj(f) && typeof f.id === 'string' && typeof f.name === 'string' && finite(f.lat) && finite(f.lng)) };
  const EVC_LOAD_MAX = 25000; // 충전소 목록 파일 시간 제한: 넘으면 실패로 보고 다음에 지도를 열 때 다시 받음
  // 충전소 목록이 제대로 들어왔는지 (파일은 받았어도 안에서 오류가 나면 비어 있을 수 있음)
  const evcOk = () => !!(window.EV_CITY && isArr(window.EV_CITY.s) && window.EV_CITY.s.length > 0); // 0곳도 잘못 받은 것으로 봄
  // 비었거나 깨진 목록과 그 파일 요소를 지움 (다음에 새로 받게)
  function evcDrop() { delete window.EV_CITY; evc.list = null; document.querySelectorAll('script[src^="ev-city.js"]').forEach(s => s.remove()); }
  function evcLoad() {
    if (evcOk()) return Promise.resolve();
    if (!evc.loading) {
      if (window.EV_CITY) evcDrop();
      // 도심 충전소 목록은 '업데이트.bat'으로 새로 만들어 이 파일만 올리므로, 지도 버전 대신 1시간마다 새 주소로
      evc.loading = loadFileOnce('ev-city', `ev-city.js?h=${Math.floor(Date.now() / 3600000)}`, false, EVC_LOAD_MAX, () => {
        if (!evcOk()) { evcDrop(); throw new Error('충전소 자료가 비어 있어요'); }
        // 기다리던 쪽이 시간 제한으로 이미 끝난 뒤 늦게 왔으면(기다리는 쪽 없음) 여기서 지도에 올림
        if (!evc.loading && mapOn()) mapEvcStart();
      }).catch(e => { evc.loading = null; throw e; });
    }
    return evc.loading;
  }
  // 지도용 목록 { id, name, lat, lng, addr, busi, zs(시군구코드), ids(급속 충전기), kw(최대), park(무료주차) }
  function mapEvCity() {
    if (evc.list) return evc.list;
    if (!window.EV_CITY || !isArr(window.EV_CITY.s)) return null;
    return evc.list = window.EV_CITY.s.filter(a => isArr(a) && finite(a[2]) && finite(a[3]) && !/test|테스트/i.test(a[1]))
      .map(a => ({ id: String(a[0]), name: String(a[1]), lat: +a[2], lng: +a[3], addr: String(a[4] || ''), busi: String(a[5] || ''), zs: String(a[6] || ''), ids: a[7] ? String(a[7]).split(',') : [], kw: +a[8] || 0, park: !!a[9],
        conn: String(a[10] || ''), use: String(a[11] || ''), cau: +a[12] || 0, lim: String(a[13] || '') }));
  }
  // 이용 제한: limitYn이 'N'이어도 제한 내용에 '버스전용' 등이 있으면 일반 차는 못 씀 (목록을 만들 때와 같은 기준)
  const EVC_EXCL = /(버스|택시|운수사|직원|임직원|관계자|입주민|사원|회원)\s*전용|버스\s*충전|관계자\s*외|외부(인)?\s*(이용|사용|출입)\s*(불가|금지)|\s외\s*(출입|이용|사용)\s*(불가|제한|금지)/;
  const EVC_CLOSED = /^\s*(비개방|미개방)/; // 이용시간이 비개방
  const EVC_CONN = { C: 'DC콤보', N: 'NACS(테슬라)', D: '차데모', A: 'AC3상' };
  const EVC_CAU = { 1: '택시 차고지라 이용이 어려울 수 있어요', 2: '버스·운수 회사 차고지라 이용이 어려울 수 있어요', 3: '차량기지라 이용이 어려울 수 있어요',
    4: '자동차 전시장·서비스센터라 영업시간에만 쓸 수 있을 수 있어요', 5: '이용이 제한될 수 있어요 (안내문 확인)' };
  const evcConnText = st => [...(st.conn || '')].map(c => EVC_CONN[c]).filter(Boolean).join(' · ');
  // 주의(⚠)와 운영기관 안내(ℹ)는 따로: 주의가 없어도 '어댑터 사용 불가' 같은 안내는 보여 줌. '제한없음' 같은 뜻 없는 값은 숨김
  const evcLimText = st => { const t = (st.lim || '').trim(); return !t || /^(제한\s*없음|없음|해당\s*없음|-+|\.)$/.test(t) ? '' : t; };
  const evcNote = st => [st.cau ? `⚠ ${EVC_CAU[st.cau] || EVC_CAU[5]}` : '', evcLimText(st) ? `ℹ ${esc(evcLimText(st))}` : ''].filter(Boolean).join('<br>');
  const evcById = id => (mapEvCity() || []).find(s => s.id === id) || evc.favs.find(f => f.id === id) || null;
  // 지역 이름: 시군구코드 앞자리(11 서울·28 인천·41 수원·12 광주) + 주소 첫 낱말(구)
  const evcArea = st => `${({ '11': '서울', '28': '인천', '41': '수원', '12': '광주' })[st.zs.slice(0, 2)] || ''} ${(/(?:^|\s)(\S+[구군])(?=\s|$)/.exec(st.addr) || ['', ''])[1]}`.trim();
  // 충전소 하나의 충전기 상태 (100kW 넘는 급속만: 완속 02·DC콤보 완속 08과 100kW 이하는 뺌)
  function evcFetch(st, { force = false, signal } = {}) {
    const hit = evc.live.get(st.id);
    if (!force && hit && Date.now() - hit.t < EVC_LIVE_TTL) return Promise.resolve(hit);
    return shared(`evc:${st.id}`, sig => evQueue.run(async () => {
      let rows;
      try { rows = await evGet('getChargerInfo', { numOfRows: 200, statId: st.id }, { timeout: 15000, signal: sig }); }
      catch (e) { if (!isAbort(e)) evc.err.set(st.id, e.message); throw e; }
      const chargers = new Map(); let useTime = '';
      for (const r of rows) {
        if (!r || r.statId !== st.id || r.delYn === 'Y' || r.chgerType === '02' || r.chgerType === '08') continue;
        if (!(parseFloat(r.output) > 100)) continue; // 100kW 넘는 충전기만 (목록과 같은 기준)
        useTime = useTime || String(r.useTime || '');
        chargers.set(String(r.chgerId), { chgerId: String(r.chgerId), chgerType: String(r.chgerType || ''), output: String(r.output || ''), powerType: String(r.powerType || ''),
          limitYn: r.limitYn === 'Y' || EVC_EXCL.test(String(r.limitDetail || '')) || EVC_CLOSED.test(String(r.useTime || '')), limitDetail: String(r.limitDetail || (EVC_CLOSED.test(String(r.useTime || '')) ? '비개방' : '')), stat: String(r.stat || '9'), statUpdDt: String(r.statUpdDt || '') });
      }
      const v = { t: Date.now(), chargers, useTime };
      evc.live.set(st.id, v); evc.err.delete(st.id);
      return v;
    }, sig), signal);
  }
  // 충전 화면 카드·지도 창이 쓰는 모양 (휴게소 카드와 같은 계산: cardStats)
  function evcCard(st) {
    const v = evc.live.get(st.id);
    return { key: 'evc|' + st.id, city: true, id: st.id, base: st.name, dir: '', abs: 'none', road: '', area: evcArea(st), lat: st.lat, lng: st.lng, fav: true, note: evcNote(st),
      stations: [{ statId: st.id, name: st.name, lat: st.lat, lng: st.lng, z: '', busiNm: st.busi, chargers: v ? v.chargers : null, liveT: v ? v.t : 0 }] };
  }
  const isEvcFav = id => evc.favs.some(f => f.id === id);
  function toggleEvcFav(st) {
    if (isEvcFav(st.id)) evc.favs = evc.favs.filter(f => f.id !== st.id);
    else evc.favs.push({ id: st.id, name: st.name, lat: st.lat, lng: st.lng, addr: st.addr, busi: st.busi, zs: st.zs, ids: st.ids, kw: st.kw, park: st.park, conn: st.conn, use: st.use, cau: st.cau, lim: st.lim });
    store.set('ev.cityFavs', evc.favs); mapFavPaint();
  }
  const evcFavCards = () => evc.favs.map(f => evcCard((evc.list && evc.list.find(s => s.id === f.id)) || f)); // 목록을 받았으면 최신 정보(커넥터·주의)로
  const cardFav = c => c.city ? isEvcFav(c.id) : isEvFav(c); // 카드 ☆: 도시 충전소 / 휴게소
  // 충전 화면 ⭐ 즐겨찾기: 도심 충전소 상태 (3분 안에 받은 것은 그대로, ↻ 새로고침이면 다시)
  function evcFavRefresh(signal, force) {
    if (!isEvFavView() || !evc.favs.length) return Promise.resolve([]);
    return Promise.allSettled(evc.favs.map(f => evcFetch(f, { force: !!force, signal })));
  }
  const evFavCount = () => ev.favs.length + evc.favs.length;
  // 지도 ⚡ 이름표: 상태를 받았으면 '⚡사용 가능/전체', 아니면 급속 충전기 수 '⚡4대'
  function evcText(st) {
    const v = evc.live.get(st.id);
    if (v && Date.now() - v.t < EV_STALE) { const s = cardStats(evcCard(st), { noFilter: true }); if (s.all) return { txt: `⚡${s.free}/${s.all}`, zero: !s.free, known: !s.quiet }; } // 하루 넘게 변화 없으면 회색
    return { txt: `⚡${st.ids.length}대`, zero: false, known: false };
  }
  const mapEvcPaint = () => { if (mapOn() && window.MapView && window.MapView.evCity) window.MapView.evCity(); };

  // 출력(kW): API 값 그대로. 없으면 충전기용량 글자에서, 그래도 없으면 '출력 미확인'
  // 출력 숫자(kW). 없으면 null
  function kwNum(c) {
    let kw = parseFloat(c.output);
    if (!(kw > 0)) { const m = /(\d+(?:\.\d+)?)\s*kW/i.exec(c.powerType || ''); if (m) kw = parseFloat(m[1]); }
    return kw > 0 ? kw : null;
  }
  function kwLabel(c) {
    let kw = parseFloat(c.output);
    if (!(kw > 0)) { const m = /(\d+(?:\.\d+)?)\s*kW/i.exec(c.powerType || ''); if (m) kw = parseFloat(m[1]); }
    return kw > 0 ? `${+kw.toFixed(1)}kW` : '출력 미확인';
  }
  // 카드 숫자 계산: 중복 등록된 충전기는 한 번만, 테슬라 전용·이용 제한·고장·미확인은 따로
  // 충전소 등록이 '살아 있는지': 상태를 아는 충전기(미확인 9 제외) 중 가장 최근 갱신이 24시간 안
  const ymdToMs = s => { const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : 0; };
  function stationAlive(st) {
    let newest = 0;
    for (const c of st.chargers.values()) {
      if (c.stat === '9') continue; // 상태 미확인 충전기의 갱신 시각은 판단에 쓰지 않음
      newest = Math.max(newest, ymdToMs(c.statUpdDt));
    }
    return newest > 0 && Date.now() - newest < 24 * 3600 * 1000;
  }
  const chargerSig = c => `${c.chgerId}|${c.output}|${c.chgerType}`;
  // 중복 등록 판단은 충전소 단위로: 이름·위치가 같고, 충전기 구성이 다른 충전소 안에 다 들어 있고,
  // 그쪽은 살아 있는데 이쪽은 죽어 있을 때만 '옛 등록'으로 보고 뺌. 둘 다 살아 있으면 다른 운영사 충전기로 보고 둘 다 셈
  function duplicateStations(stations) {
    const withData = stations.filter(s => s.chargers && s.chargers.size);
    const alive = new Map(withData.map(s => [s.statId, stationAlive(s)]));
    const dup = new Set();
    for (const b of withData) {
      if (alive.get(b.statId)) continue;
      const nb = norm(b.name).replace(/e-?pit/g, ''), sb = [...b.chargers.values()].map(chargerSig);
      const owner = withData.find(a => a !== b && !dup.has(a.statId) && alive.get(a.statId)
        && norm(a.name).replace(/e-?pit/g, '') === nb
        && sq([a.lat, a.lng], [b.lat, b.lng]) < 0.0006 ** 2
        && (() => { const sa = new Set([...a.chargers.values()].map(chargerSig)); return sb.every(x => sa.has(x)); })());
      if (owner) dup.add(b.statId);
    }
    return dup;
  }
  // noFilter: 충전 메뉴의 출력·TESLA 필터를 무시 (지도·휴게소 메뉴 숫자). 차량 종류(테슬라 전용 충전기 빼기)는 그대로
  function cardStats(card, { noFilter = false } = {}) {
    const dup = duplicateStations(card.stations);
    const list = [];
    let hasData = false;
    for (const st of card.stations) {
      if (!st.chargers) continue;
      hasData = true;
      if (dup.has(st.statId)) continue;
      for (const c of st.chargers.values()) list.push({ c, st });
    }
    const f = noFilter ? {} : ev.filter;
    const tiers = new Map(), out = { hasData, tiers, broken: 0, unknown: 0, limited: 0, limitText: '', teslaOnly: { free: 0, all: 0 }, nacs: { free: 0, all: 0 }, dupCount: dup.size, free: 0, all: 0, max: 0, lastChg: 0, quiet: false };
    for (const { c, st } of list) {
      // 충전기 쪽 상태가 마지막으로 '바뀐' 시각 (statUpdDt). 쭉 비어 있어도 안 바뀌므로 오래됐다고 고장으로 보지는 않음
      if (c.stat !== '9') { const m = ymdToMs(c.statUpdDt); if (m > out.lastChg) out.lastChg = m; }
      const kw = kwNum(c);
      const teslaOnly = /테슬라|tesla/i.test(st.busiNm) || c.chgerType === '09';
      const nacs = c.chgerType === '09' || c.chgerType === '10' || teslaOnly;
      // 필터: 출력(이상)·TESLA에 안 맞는 충전기는 아예 세지 않음
      if (f.kw && !(kw >= f.kw)) continue;
      if (f.tesla && !nacs) continue;
      if (c.limitYn) { out.limited++; out.limitText = out.limitText || c.limitDetail; continue; }
      if (c.stat === '1' || c.stat === '4' || c.stat === '5') { out.broken++; continue; }
      if (c.stat === '9') { out.unknown++; continue; }
      const free = c.stat === '2';
      if (teslaOnly && ev.car !== 'tesla') { out.teslaOnly.all++; if (free) out.teslaOnly.free++; continue; }
      const t = kwLabel(c);
      const cell = tiers.get(t) || { free: 0, all: 0 }; cell.all++; if (free) cell.free++; tiers.set(t, cell);
      out.all++; if (free) out.free++;
      if (kw > out.max) out.max = kw;
      if (nacs) { out.nacs.all++; if (free) out.nacs.free++; }
    }
    out.order = [...tiers.keys()].sort((a, b) => (parseFloat(b) || -1) - (parseFloat(a) || -1));
    // 사용 가능 숫자를 받은 지 10분이 넘었으면(휴대폰에 저장해 둔 예전 숫자) 보여 주지 않음
    // 도시 충전소(liveT)는 충전소마다 받은 시각으로
    // 모든 충전기가 하루 넘게 상태 변화가 없음: 통신이 끊겼을 수도 있어서 조심 표시만 (숫자는 그대로, 고장으로 세지 않음)
    out.quiet = out.lastChg > 0 && Date.now() - out.lastChg > 24 * 3600 * 1000;
    out.stale = hasData && card.stations.some(st => st.chargers && (st.liveT ? Date.now() - st.liveT > EV_STALE : (!ev.regions[st.z] || Date.now() - ev.regions[st.z].statusT > EV_STALE)));
    return out;
  }
  const fv = (s, n) => s.stale ? '–' : String(n); // 확인 중이면 사용 가능 숫자 대신 –
  // 충전소 필터 (전체 / 충전 가능 / 100·200·300kW↑ / TESLA). 출력은 하나만, 나머지는 함께 걸 수 있음
  const evFilterOn = () => !!(ev.filter.kw || ev.filter.free || ev.filter.tesla);
  function renderEvFilters() {
    const f = ev.filter;
    const chip = (key, label, on) => `<button class="fchip ${on ? 'on' : ''}" data-f="${key}">${label}</button>`;
    $('#evFilters').innerHTML = chip('all', '전체', !evFilterOn()) + chip('free', '충전 가능', f.free)
      + [100, 200, 300].map(k => chip('kw' + k, `${k}kW↑`, f.kw === k)).join('') + chip('tesla', 'TESLA', f.tesla);
  }
  $('#evFilters').addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    const k = b.dataset.f, f = ev.filter;
    if (k === 'all') { f.kw = 0; f.free = false; f.tesla = false; }
    else if (k === 'free') f.free = !f.free;
    else if (k === 'tesla') f.tesla = !f.tesla;
    else { const kw = +k.slice(2); f.kw = f.kw === kw ? 0 : kw; }
    store.set('ev.filter', f);
    renderEvFilters(); evPaint();
  });
  // 필터에 맞는 카드만 (아직 불러오는 중인 카드는 그대로 보여 줌)
  function applyEvFilter(cards) {
    if (!evFilterOn()) return { cards, hidden: 0 };
    const kept = cards.filter(card => {
      const s = cardStats(card);
      if (!s.hasData) return true;
      if (ev.filter.free && s.stale) return true; // 확인 중인 카드는 숨기지 않음
      if ((ev.filter.kw || ev.filter.tesla) && !(s.all + s.teslaOnly.all + s.broken + s.unknown)) return false;
      if (ev.filter.free && !s.free) return false;
      return true;
    });
    return { cards: kept, hidden: cards.length - kept.length };
  }
  function cardIssue(card) {
    if (card.city) { const m = evc.err.get(card.id); return m ? (card.stations[0].chargers ? `⚠ 갱신하지 못했어요 (${esc(m)})` : `⚠ ${esc(m)}`) : ''; }
    const zs = [...new Set(card.stations.map(s => s.z))];
    const failed = zs.filter(z => ev.regionErr[z]);
    if (!failed.length) return '';
    const msg = ev.regionErr[failed[0]];
    const anyData = card.stations.some(s => s.chargers);
    return anyData ? `⚠ 일부 정보를 갱신하지 못했어요 (${esc(msg)})` : `⚠ ${esc(msg)}`;
  }
  function tiersHtml(s) {
    if (!s.hasData) return '<span class="none">불러오는 중…</span>';
    if (!s.order.length) return '<span class="none">사용할 수 있는 충전기 정보가 없어요</span>';
    return s.order.map(t => { const v = s.tiers.get(t); return `<div class="tier ${v.free || s.stale ? '' : 'none'}" data-t="${esc(t)}"><span class="kw">${esc(t)}</span><span class="n"><b>${fv(s, v.free)}</b><small> / ${v.all}</small></span></div>`; }).join('');
  }
  function extraHtml(s) {
    const lines = [];
    if (s.nacs.all) lines.push(`<span class="t">T</span> 테슬라 단자(NACS) 지원 ${fv(s, s.nacs.free)} / ${s.nacs.all}`);
    if (s.teslaOnly.all) lines.push(`<span class="t">T</span> 테슬라 전용 ${fv(s, s.teslaOnly.free)} / ${s.teslaOnly.all} <span style="opacity:.6">(다른 차는 사용 불가)</span>`);
    if (s.limited) lines.push(`🔒 이용 제한 ${s.limited}대${s.limitText ? ` <span style="opacity:.6">(${esc(s.limitText)})</span>` : ''}`);
    if (s.quiet) lines.push('⚠ 하루 넘게 상태 변화가 없어요 <span style="opacity:.6">(통신이 끊겼을 수 있어요)</span>');
    return lines.join('<br>');
  }
  // 카드 기준 갱신 시각: 이 휴게소가 있는 지역 중 가장 오래된 수신
  function cardAge(card) {
    const ts = card.city ? card.stations.map(s => s.liveT).filter(Boolean) : [...new Set(card.stations.map(s => s.z))].map(z => ev.regions[z] && ev.regions[z].statusT).filter(Boolean);
    if (!ts.length) return '';
    const s = Math.round((Date.now() - Math.min(...ts)) / 1000);
    return s < 10 ? '방금 갱신' : s < 60 ? `${s}초 전 갱신` : `${Math.floor(s / 60)}분 전 갱신`;
  }
  const chgAgo = ms => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`; };
  function footHtml(s, card) {
    const parts = ['사용 가능 / 전체'];
    const age = card && cardAge(card); if (age) parts.push(age);
    if (s.lastChg) parts.push(`상태 변경 ${chgAgo(s.lastChg)}`); // 충전기 쪽 시각 (앱이 받은 시각과 다름)
    if (s.broken) parts.push(`점검·고장 ${s.broken}대`);
    if (s.unknown) parts.push(`상태 미확인 ${s.unknown}대`);
    return parts.join(' · ');
  }
  // 카드 위쪽 요약: "최대 350kW" / "7대 가능"
  const maxText = s => !s.hasData ? '' : s.max ? `최대 ${+s.max.toFixed(1)}kW` : (s.all ? '출력 미확인' : '');
  const availText = s => !s.hasData ? '' : s.stale ? '확인 중…' : `${s.free}대 가능`;
  const cardExtra = (card, s) => [card.note, extraHtml(s)].filter(Boolean).join('<br>'); // 도심 충전소: 이용이 어려울 수 있는 곳 안내 + 테슬라·이용 제한 등
  function restCardHtml(card, k) {
    const s = cardStats(card), fav = cardFav(card);
    const tag = card.city ? '<span class="dirtag city">도심 급속</span>' : card.abs !== 'none' ? (card.fav ? DIRTAG[card.abs] : '') : (card.dir ? '' : DIRTAG.none);
    return `<div class="rest ${card.abs === 'none' && !card.city ? 'nodir' : ''}" data-key="${esc(card.key)}">
      <div class="top-row">${k != null ? `<span class="seq">${k + 1}</span>` : ''}
        <div class="who"><div class="name">${esc(card.base)}${card.dir ? `<small>${esc(card.dir)}</small>` : ''}${tag}</div><div class="maxkw">${maxText(s)}</div></div>
        <div class="side">${card.flwKm != null ? flwKmHtml(card.flwKm) : ''}<span class="avail ${s.hasData && !s.stale && !s.free ? 'zero' : ''}">${availText(s)}</span><span class="road">${card.city ? esc(card.area) : card.road ? esc(roadName(card.road)) : ''}</span></div>
        <button class="evr" data-evref="${esc(card.key)}" title="${card.city ? '이 충전소' : '이 휴게소'} 새로고침">↻</button>
        <button class="star ${fav ? 'on' : ''}" data-evstar="${esc(card.key)}" title="즐겨찾기">${fav ? '★' : '☆'}</button></div>
      <div class="tiers">${tiersHtml(s)}</div>
      <div class="extra">${cardExtra(card, s)}</div>
      <div class="foot">${footHtml(s, card)}${cardIssue(card) ? ` <span class="warn">${cardIssue(card)}</span>` : ''}</div>
      ${card.city && finite(+card.lat) && finite(+card.lng) ? destLinksHtml({ q: card.base, lat: +card.lat, lng: +card.lng }) : ''}
    </div>`; // 🧭 길찾기 [카카오·네이버·티맵]: 도심 급속 충전소 카드만 (🎤 내 주변 충전소 · ⭐ 즐겨찾기). 고속도로 휴게소 카드는 넣지 않음
  }
  // 카드 목록 그리기: 같은 카드들이면 숫자만 바꾸고(깜빡임·스크롤 변화 없음), 구성이 바뀌었을 때만 다시 그림
  const shownCards = { evList: [], evFavs: [] };
  function paintCards(containerId, cards, numbered) {
    const box = document.getElementById(containerId);
    // 🧭 앞 거리 표시가 생기거나 없어져도 다시 그림
    const same = shownCards[containerId].length === cards.length && shownCards[containerId].every((c, i) => c.key === cards[i].key && (c.flwKm == null) === (cards[i].flwKm == null));
    shownCards[containerId] = cards;
    if (!same) { box.innerHTML = cards.map((c, k) => restCardHtml(c, numbered ? k : null)).join(''); return; }
    cards.forEach(card => {
      const el = box.querySelector(`.rest[data-key="${CSS.escape(card.key)}"]`); if (!el) return;
      const km = $('.near-km', el); if (km && card.flwKm != null) km.outerHTML = flwKmHtml(card.flwKm);
      const s = cardStats(card);
      const tiersEl = $('.tiers', el);
      const cells = $$('.tier', tiersEl).map(x => x.dataset.t);
      if (!s.hasData || cells.join() !== s.order.join()) tiersEl.innerHTML = tiersHtml(s);
      else s.order.forEach(t => {
        const v = s.tiers.get(t), cell = tiersEl.querySelector(`.tier[data-t="${CSS.escape(t)}"]`);
        const b = $('b', cell), sm = $('small', cell);
        if (b.textContent !== fv(s, v.free) || sm.textContent !== ` / ${v.all}`) {
          b.textContent = fv(s, v.free); sm.textContent = ` / ${v.all}`;
          cell.classList.toggle('none', !v.free && !s.stale);
          cell.classList.add('flash'); setTimeout(() => cell.classList.remove('flash'), 900);
        }
      });
      const av = $('.avail', el), at = availText(s);
      if (av.textContent !== at) { av.textContent = at; av.classList.toggle('zero', s.hasData && !s.stale && !s.free); }
      const mx = $('.maxkw', el), mt = maxText(s); if (mx.textContent !== mt) mx.textContent = mt;
      const ex = cardExtra(card, s); if ($('.extra', el).innerHTML !== ex) $('.extra', el).innerHTML = ex;
      const issue = cardIssue(card);
      const ft = footHtml(s, card) + (issue ? ` <span class="warn">${issue}</span>` : ''); if ($('.foot', el).innerHTML !== ft) $('.foot', el).innerHTML = ft;
      const fav = cardFav(card), st = $('.star', el); st.classList.toggle('on', fav); st.textContent = fav ? '★' : '☆';
    });
  }

  function renderEvMenus() {
    const trip = (o, d) => `<button class="chip ${ev.trip === o + '|' + d ? 'on' : ''}" data-trip="${o}|${d}">${d === 'up' ? `광주<span class="arrow">→</span>${o}` : `${o}<span class="arrow">→</span>광주`} <small>${d === 'up' ? '상행' : '하행'}</small></button>`;
    const favChip = `<button class="chip fav-chip ${isEvFavView() ? 'on' : ''}" data-trip="fav">⭐ 즐겨찾기<small>${evFavCount() || ''}</small></button>`;
    $('#evTrips').innerHTML = favChip + '<span class="gap"></span>' + ORIGINS.map(o => trip(o, 'down')).join('') + '<span class="gap"></span>' + ORIGINS.map(o => trip(o, 'up')).join('');
    $('#evRoutes').hidden = isEvFavView();
    const cur = evRoute(), up = evDir() === 'up';
    $('#evRoutes').innerHTML = EV_ROUTES.filter(r => r.from === evOrigin()).map(r => {
      const label = up ? r.label.split('→').reverse().join('→') : r.label;
      return `<button class="chip ${r === cur ? 'on' : ''}" data-route="${r.id}">${r.area ? `<span class="from">${esc(r.area)}</span>` : ''}${esc(label)}</button>`;
    }).join('');
    ['#evTrips', '#evRoutes'].forEach(s => { const on = $(s + ' .chip.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); });
    flwInfoPaint(); // ⭐ 즐겨찾기 화면이면 🧭 안내 숨김
  }
  $('#evTrips').addEventListener('click', e => {
    const c = e.target.closest('[data-trip]'); if (!c) return;
    ev.trip = c.dataset.trip; store.set('ev.trip', ev.trip);
    if (!isEvFavView()) lastTrip = ev.trip;
    tripShare(true); evOpen();
  });
  $('#evRoutes').addEventListener('click', e => {
    const c = e.target.closest('[data-route]'); if (!c) return;
    ev.lastRoute[evOrigin()] = c.dataset.route; store.set('ev.lastRoute', ev.lastRoute); tripShare(true); evOpen();
  });
  function evZonesOf(cards) { return [...new Set(cards.flatMap(c => c.stations.map(s => s.z)).filter(Boolean))]; }
  // 경로 화면이면 경로 위 휴게소, ⭐ 즐겨찾기 화면이면 즐겨찾기한 휴게소만
  function evPaint() {
    $('#evFavWrap').hidden = true;
    shownCards.evFavs = [];
    const favView = isEvFavView();
    $('#evListTitle').textContent = favView ? '⭐ 즐겨찾기 충전소' : '경로 위 휴게소';
    const all = favView ? [...favCards(), ...evcFavCards()] : evCardsFor(evRoute(), evDir()); // 즐겨찾기: 휴게소 + 지도에서 고른 도심 급속 충전소
    // 🧭 따라가는 중: 앞에 있는 곳만 목록에, 지나친 곳은 맨 아래 접어서
    const sp = favView ? null : flwSplit(all, evRoute(), evDir(), c => c.key);
    const { cards, hidden } = applyEvFilter(sp ? sp.ahead : all);
    $('#evListTitle').textContent += hidden ? ` · 필터로 ${hidden}곳 숨김` : '';
    if (!cards.length) {
      shownCards.evList = [];
      $('#evList').innerHTML = (sp ? sp.ahead : all).length && hidden
        ? `<div class="empty">필터에 맞는 휴게소가 없어요.<br><button class="btn" data-f="all">필터 풀기</button></div>`
        : favView
          ? `<div class="empty">아직 즐겨찾기한 충전소가 없어요.<br>경로 화면의 휴게소 카드나 지도의 도심 충전소(⚡)에서 ☆를 누르거나,<br>위 🔍로 검색해서 추가하세요.</div>`
          : sp && sp.passed.length ? `<div class="empty">🧭 이 경로에 앞으로 남은 휴게소 충전소가 없어요.</div>`
          : `<div class="empty">이 경로에서 찾은 휴게소 충전소가 없어요.</div>`;
    } else paintCards('evList', cards, !favView);
    // 지나친 곳 (☆·↻도 되게 shownCards.evPassed에)
    const passed = sp ? applyEvFilter(sp.passed).cards : [];
    shownCards.evPassed = flw.showPassed ? passed : [];
    $('#evPassed').innerHTML = passed.length ? flwPassedHtml(passed.length) + (flw.showPassed ? `<div class="near-passed">${passed.map(c => restCardHtml(c, null)).join('')}</div>` : '') : '';
    // 화면에서 숨긴 카드의 지역도 계속 갱신해야 필터가 풀릴 때 최신 숫자가 나오므로 전체를 돌려줌
    shownCards.evAll = all;
    return all;
  }
  const EV_ZONE_NAME = { '11': '서울', '28': '인천', '41': '경기', '44': '충남', '43': '충북', '30': '대전', '36': '세종', '52': '전북', '12': '전남광주' };
  function evAgeText() {
    const el = $('#evAge'); if (!el) return;
    const zs = evZonesOf([...(shownCards.evAll || shownCards.evList), ...shownCards.evFavs]);
    const bad = zs.filter(z => ev.regionErr[z]), good = zs.filter(z => !ev.regionErr[z] && ev.regions[z]);
    const tsOf = list => list.map(z => ev.regions[z] && ev.regions[z].statusT).filter(Boolean);
    // 받는 중은 빨간 깜빡임, 다 받은 최신 정보(3분 안)는 초록 굵게, 실패는 주황
    const loading = zs.some(z => ev.busyZ.has(z)), tail = loading ? '<span class="loading">받는 중</span>' : '';
    // 보이는 지역이 모두 실패했을 때만 '갱신 실패'
    if (zs.length && !good.length) {
      const ts = tsOf(zs);
      el.innerHTML = ts.length ? `<span class="warn">⚠ 갱신 실패 · 마지막 정상 수신 ${hhmm(Math.max(...ts))}</span>` + (tail && ' · ' + tail)
        : (tail || (bad.length ? '<span class="warn">⚠ 충전소 정보를 받지 못했어요</span>' : ''));
      return;
    }
    const ts = tsOf(good); if (!ts.length) { el.innerHTML = tail; return; }
    // 성공한 지역 기준 갱신 시각 + 실패한 지역만 따로 주황으로
    const okAt = Math.min(...ts), s = Math.round((Date.now() - okAt) / 1000);
    const txt = s > EV_STALE / 1000 ? `${hhmm(okAt)} 자료` : s < 5 ? '방금 갱신' : s < 60 ? `${s}초 전 갱신` : `${Math.floor(s / 60)}분 전 갱신`;
    const badTxt = bad.length ? ` · <span class="warn">⚠ ${bad.map(z => `${EV_ZONE_NAME[z] || z} 지역 갱신 실패${ev.regions[z] ? ` (${hhmm(ev.regions[z].statusT)} 자료)` : ''}`).join(', ')}</span>` : '';
    el.innerHTML = `<span class="${!loading && s < 180 ? 'fresh' : ''}">${txt}</span>` + badTxt + (tail && ' · ' + tail);
  }
  // 경로·방향을 고르거나 화면에 돌아왔을 때
  // 새로고침 버튼 잠금/풀기 (경로를 바꾸거나 화면을 떠나면 항상 풀림)
  function setRefreshBusy(busy) { const b = $('#evRefresh'); b.disabled = busy; b.textContent = busy ? '↻ 갱신 중…' : '↻ 새로고침'; }
  async function evOpen() {
    const { n, signal } = begin('ev');
    evUseT = Date.now(); // 충전 화면을 봄: 다른 화면으로 가도 15분 동안은 뒤에서 이어 받음
    clearTimeout(ev.timer);
    setRefreshBusy(false); evRetry = 0;
    if (flwLive()) flwUpdate(); // 🧭 따라가는 중이면 지금 달리는 경로로 먼저
    renderEvMenus(); renderEvFilters();
    const r = evRoute(), dir = evDir();
    const place = `${r.from}${r.area ? ' ' + r.area : ''}`;
    const roads = (dir === 'down' ? r.segs : [...r.segs].reverse()).map(s => roadName(s.road)).join(' → ');
    $('#evInfo').innerHTML = isEvFavView()
      ? `<b>⭐ 즐겨찾기 충전소</b> · ${evFavCount()}곳<br><span id="evAge"></span>`
      : `<b>${esc(dir === 'down' ? place + ' → 광주' : '광주 → ' + place)}</b> · ${esc(roads)}<br><span id="evAge"></span>`;
    evAgeText();
    if (!ev.key) {
      shownCards.evList = []; $('#evFavWrap').hidden = true;
      $('#evList').innerHTML = `<div class="empty">⚠ 전기차충전 인증키 오류예요.</div>`; return;
    }
    const cards = evPaint();
    const zs = evZonesOf(cards);
    const [res] = await Promise.all([Promise.allSettled(zs.map(z => evLoadRegion(z, { signal }))), evcFavRefresh(signal)]);
    if (!current('ev', n)) return;
    res.forEach((x, i) => { if (x.status === 'rejected' && !isAbort(x.reason)) ev.regionErr[zs[i]] = x.reason.message; });
    if (res.some(x => x.status === 'fulfilled')) ev.lastOk = Math.max(ev.lastOk, ...zs.map(z => ev.regions[z] ? ev.regions[z].statusT : 0));
    evPaint(); evAgeText();
    // 저장해 둔(오래된) 상태면 60초를 기다리지 않고 바로 새로 받음
    if (zs.some(z => ev.regions[z] && Date.now() - ev.regions[z].statusT > EV_POLL)) evTick(n); else scheduleTick(n);
  }
  // 다음 자동 갱신 예약: 등록 직전에 기존 타이머를 항상 지워서 타이머가 하나만 남게
  // 지역 목록을 아직 못 받은 곳(서버 시간 초과 등)이 있으면 10초 → 20초 → 40초 뒤 다시 시도, 다 받았으면 60초
  let evRetry = 0;
  function scheduleTick(n) {
    const missing = evZonesOf([...(shownCards.evAll || shownCards.evList), ...shownCards.evFavs]).some(z => !ev.regions[z]);
    const delay = missing ? [10000, 20000, 40000][Math.min(evRetry++, 2)] : (evRetry = 0, EV_POLL);
    clearTimeout(ev.timer); ev.timer = setTimeout(() => evTick(n), delay);
  }
  // 60초마다: 바뀐 상태만 받아서 숫자만 바꿈.
  // 이미 갱신이 진행 중이면 새로 시작하지 않고 그 결과를 같이 기다림 (자동 갱신 + ↻가 겹쳐도 한 번만)
  let evTickRun = null; // { n, p }
  function evTick(n, manual) {
    const unlock = () => { if (manual && current('ev', n)) setRefreshBusy(false); };
    if (evTickRun && evTickRun.n === n) { evTickRun.p.finally(unlock); return evTickRun.p; }
    const p = (async () => {
      if (!current('ev', n) || state.mode !== 'ev' || document.hidden) return;
      clearTimeout(ev.timer);
      const signal = areas.ev.ctl && areas.ev.ctl.signal;
      const zs = evZonesOf([...(shownCards.evAll || shownCards.evList), ...shownCards.evFavs]); // 필터로 숨긴 카드 지역도 갱신
      const [res] = await Promise.all([Promise.allSettled(zs.map(z => evPollRegion(z, signal))), evcFavRefresh(signal, manual)]);
      if (!current('ev', n)) return;
      let ok = false;
      res.forEach((x, i) => { if (x.status === 'fulfilled') ok = true; else if (!isAbort(x.reason)) ev.regionErr[zs[i]] = x.reason.message; });
      if (ok) ev.lastOk = Date.now();
      evPaint(); evAgeText();
      scheduleTick(n);
    })();
    evTickRun = { n, p };
    p.catch(() => {}).finally(() => { if (evTickRun && evTickRun.p === p) evTickRun = null; });
    // 성공·실패·취소와 상관없이, 이 새로고침이 아직 지금 화면 것이면 버튼을 풂 (다른 경로로 갔으면 evOpen이 이미 풂)
    p.finally(unlock).catch(() => {});
    return p;
  }
  // ---------- 전기차충전 뒤에서 받기: 충전 정보를 쓸 때만, 다른 화면에서는 3분마다 ----------
  // 쓸 때 = 충전 화면을 열었을 때, 지도에서 ⚡충전을 켜 둔 동안, 지도에서 충전소가 있는 휴게소 창·⭐ 충전 즐겨찾기를 볼 때.
  // 마지막으로 쓴 뒤 15분이 지나면 그만 받음 (충전을 안 쓰는 날은 한 번도 받지 않음: 데이터·배터리 아낌)
  // 마지막으로 본 전기차 경로 지역 + 즐겨찾기 지역 먼저, 그다음 나머지 지역. 화면이 꺼지면 멈춤
  const EV_KEEP = 15 * 60 * 1000;
  let evUseT = 0, evMapOn = false;
  const evWanted = () => evMapOn || Date.now() - evUseT < EV_KEEP;
  function evNeed() { evUseT = Date.now(); evBgKick(); }
  const evBg = { timer: null, running: false, retry: 0 };
  function evBgZones() {
    let first = [];
    try { first = evZonesOf([...evCardsFor(evRoute(), evDir()), ...favCards()]); } catch {}
    return [...new Set([...first, ...EV_ZONES])];
  }
  function evBgTick() {
    clearTimeout(evBg.timer); evBg.timer = null;
    if (!evWanted()) return; // 충전 정보를 쓰는 중이 아니면 받지 않음 (다시 쓰면 evNeed가 깨움)
    if (document.hidden || !ev.key || state.mode === 'ev' || state.mode === 'bb' || evBg.running) return; // 전기차 화면은 evOpen·evTick이 60초마다, 블박 중엔 쉼
    const { n, signal } = begin('evbg');
    evBg.running = true;
    const zones = evBgZones();
    Promise.allSettled(zones.map(z => evLoadRegion(z, { signal }).then(reg => {
      if (Date.now() - reg.statusT < 60 * 1000) return reg; // 방금 받은 지역은 건너뜀
      return evPollRegion(z, signal);
    }).then(reg => { delete ev.regionErr[z]; return reg; }, e => { if (!isAbort(e)) ev.regionErr[z] = e.message; throw e; }))).then(res => {
      if (!current('evbg', n)) return;
      evBg.running = false;
      if (res.some(x => x.status === 'fulfilled')) ev.lastOk = Date.now();
      if (state.mode === 'ev') { evPaint(); evAgeText(); return; } // 그사이 전기차 화면으로 왔으면 그쪽이 이어받음
      // 다음 받기를 먼저 예약 (아래에서 지도를 다시 그릴 때 evNeed가 불려도 곧바로 또 받지 않게)
      const failed = res.some(x => x.status === 'rejected' && !isAbort(x.reason));
      const delay = failed && evBg.retry < 3 ? [10000, 20000, 40000][evBg.retry++] : (evBg.retry = 0, EV_BG_POLL);
      evBg.timer = setTimeout(evBgTick, delay);
      mapRestEvPaint(); // 지도 휴게소 ⚡ 숫자·열린 휴게소 창도 새 숫자로
      if (mapSheet.rest) mapSheet.rest();
    });
  }
  const evBgKick = () => { if (!evBg.timer && !evBg.running) evBgTick(); };
  function evBgStop() { cancel('evbg'); clearTimeout(evBg.timer); evBg.timer = null; evBg.running = false; }

  $('#evRefresh').addEventListener('click', () => {
    if (!areas.ev || !ev.key) { evOpen(); return; }
    setRefreshBusy(true); evTick(areas.ev.n, true);
  });
  function evStop() { cancel('ev'); evQueue.clear(); clearTimeout(ev.timer); setRefreshBusy(false); }
  $('#ev').addEventListener('click', e => {
    if (e.target.closest('#evList [data-f="all"]')) { ev.filter = { kw: 0, free: false, tesla: false }; store.set('ev.filter', ev.filter); renderEvFilters(); evPaint(); return; }
    const rf = e.target.closest('[data-evref]');
    if (rf) { // 카드 ↻: 이 휴게소가 있는 지역만 바로 새로 받기 (충전소 API가 지역 단위로만 줌)
      if (rf.classList.contains('spin')) return;
      const card = [...shownCards.evList, ...shownCards.evFavs, ...(shownCards.evPassed || [])].find(c => c.key === rf.dataset.evref); if (!card) return;
      const zs = evZonesOf([card]), n = areas.ev && areas.ev.n, signal = areas.ev && areas.ev.ctl && areas.ev.ctl.signal;
      rf.classList.add('spin');
      if (card.city) { // 도심 충전소: 이 충전소만 다시 받기
        const st = evcById(card.id), done = () => { if (n != null && current('ev', n)) { evPaint(); evAgeText(); } const b = $(`.rest[data-key="${CSS.escape(card.key)}"] [data-evref]`); if (b) b.classList.remove('spin'); };
        if (!st) { done(); return; }
        evcFetch(st, { force: true, signal }).then(done, done);
        return;
      }
      Promise.allSettled(zs.map(z => (ev.regions[z] ? evPollRegion(z, signal) : evLoadRegion(z, { signal }))
        .then(() => { delete ev.regionErr[z]; }, err => { if (!isAbort(err)) ev.regionErr[z] = err.message; throw err; })))
        .then(res => {
          if (res.some(x => x.status === 'fulfilled')) ev.lastOk = Date.now();
          if (n != null && current('ev', n)) { evPaint(); evAgeText(); }
          const b = $(`.rest[data-key="${CSS.escape(card.key)}"] [data-evref]`); if (b) b.classList.remove('spin');
        });
      return;
    }
    const s = e.target.closest('[data-evstar]'); if (!s) return;
    const key = s.dataset.evstar;
    const card = [...shownCards.evList, ...shownCards.evFavs, ...(shownCards.evPassed || [])].find(c => c.key === key); if (!card) return;
    if (card.city) { const st = evcById(card.id); if (st) toggleEvcFav(st); } else toggleEvFav(card);
    renderEvMenus(); evPaint();
    if (isEvFavView()) { const b = $('#evInfo b'); if (b && b.nextSibling) b.nextSibling.textContent = ` · ${evFavCount()}곳`; }
    if (areas.ev) { clearTimeout(ev.timer); evTick(areas.ev.n); } // 새 즐겨찾기 지역도 바로 받기
  });

  // =====================================================================
  // 🛣 고속도로 구간 자료 (국가교통정보센터 전국표준노드링크 2026-11-11 + ITS 교통소통정보 본선 구간)
  // =====================================================================
  const TR_ROADS = ['경부','천안논산','호남','호남지선','중부','서울세종','수도권제1순환','서해안','영동','평택시흥','새만금포항','수원광명','평택화성','서부내륙','서천공주','당진영덕']; // 뒤 5개: 서부내륙 경로용 (2026-12-02 추가)
  // "링크ID,노선번호(TR_ROADS 순서),시작위도,시작경도,끝위도,끝경도(×1e5),길이(m)"
  const TR_LINKS = new Map('1060057800,5,3760410,12711476,3759879,12711477,590;1060057900,5,3760763,12711478,3760410,12711476,391;1060058100,5,3759347,12711490,3759879,12711490,590;1060058200,5,3760410,12711490,3760763,12711491,392;1060066000,5,3760763,12711491,3761390,12711416,700;1060066100,5,3762010,12711325,3761387,12711402,705;1100172600,6,3767396,12709454,3767531,12708988,438;1100172700,6,3767495,12708968,3767359,12709438,441;1100172800,6,3767531,12708988,3767587,12708838,147;1100172900,6,3767708,12708496,3767685,12708540,47;1100173000,6,3767741,12708524,3768186,12707687,888;1100173100,6,3769044,12705986,3768599,12706823,888;1170000300,7,3743686,12689984,3744490,12689847,919;1170000400,7,3746010,12689069,3745261,12689489,912;1210000702,0,3746063,12704276,3746155,12704188,128;1210000711,0,3743929,12706111,3744468,12705725,689;1210000721,0,3745481,12704823,3746063,12704276,808;1210000800,0,3746118,12704201,3745895,12704413,311;1210001901,0,3746300,12704028,3746118,12704201,253;1210001902,0,3746391,12703941,3746368,12703963,32;1210001903,0,3746564,12703777,3746391,12703941,241;1210002001,0,3746155,12704188,3746318,12704034,227;1210002002,0,3746318,12704034,3746329,12704023,15;1210002003,0,3746402,12703954,3746574,12703790,240;1210002900,0,3746574,12703790,3746781,12703594,289;1210003000,0,3748147,12702660,3747372,12703018,921;1210003901,0,3748294,12702607,3748147,12702660,170;1210003902,0,3748398,12702569,3748362,12702582,41;1210003903,0,3748530,12702520,3748398,12702569,153;1210004001,0,3748115,12702691,3748322,12702616,239;1210004002,0,3748322,12702616,3748346,12702607,28;1210004003,0,3748406,12702585,3748591,12702516,215;1210004100,0,3750103,12701928,3749619,12702112,561;1210004200,0,3748591,12702516,3748723,12702468,152;1210004702,0,3750722,12701687,3750345,12701830,437;1210004703,0,3751171,12701529,3751014,12701580,181;1210004802,0,3750343,12701850,3751018,12701597,782;1210177500,0,3743064,12706967,3743492,12706530,612;1210177600,0,3743923,12706100,3743486,12706520,612;1210177700,0,3745475,12704813,3744970,12705268,689;1210177800,0,3745824,12704481,3745475,12704813,487;1210177900,0,3745895,12704413,3745824,12704481,99;1230000803,6,3747137,12712554,3747373,12712733,308;1230000901,6,3747563,12712977,3747140,12712541,622;1230000902,6,3747793,12713304,3747563,12712977,386;1230001000,6,3747373,12712733,3747781,12713323,692;1230434100,6,3747781,12713323,3748127,12713537,432;1230434200,6,3750438,12714413,3750304,12714342,161;1240003502,6,3755402,12717721,3755872,12717541,546;1240003600,6,3756958,12716831,3756402,12717286,736;1240004101,6,3756911,12716888,3757281,12716575,495;1240004102,6,3757281,12716575,3757554,12716348,363;1240004200,6,3757270,12716532,3756958,12716831,436;1240004302,6,3757452,12716379,3757270,12716532,243;1240224900,6,3754571,12718106,3755402,12717721,986;1240225000,6,3755399,12717696,3754563,12718078,991;1400006900,0,3525332,12909976,3524782,12909453,777;1400007000,0,3524775,12909462,3525326,12909987,777;1400008700,0,3525326,12909987,3525927,12910261,714;1400008800,0,3527160,12910831,3526509,12910591,756;1400011102,0,3529533,12908684,3529390,12908834,210;1400011103,0,3528728,12909990,3528383,12910378,530;1400011104,0,3528383,12910378,3528283,12910437,123;1400011202,0,3528388,12910390,3528737,12909998,536;1400011203,0,3528737,12909998,3528902,12909715,316;1400011204,0,3527158,12910839,3527720,12910761,648;1400294200,0,3529040,12909449,3529397,12908844,683;1400294500,0,3529850,12908337,3529533,12908684,473;1510043900,0,3588293,12869904,3588668,12869310,679;1510044300,0,3589047,12868721,3589345,12868240,546;1510044500,0,3591029,12866779,3590614,12867122,559;1510047000,0,3591694,12863049,3591684,12863336,260;1510047100,0,3591684,12863336,3591680,12863547,190;1510047200,0,3591453,12865629,3591620,12865030,571;1510047300,0,3591695,12863337,3591709,12863050,260;1510051900,0,3591244,12866391,3591453,12865629,726;1510053100,0,3591440,12865623,3591225,12866383,726;1510596700,0,3587221,12874168,3587031,12874893,715;1510596800,0,3587462,12876070,3587310,12875654,412;1510596900,0,3587227,12874174,3587308,12874027,160;1510597000,0,3587301,12874021,3587221,12874168,160;1510597300,0,3587308,12874027,3587521,12872987,987;1510597400,0,3587958,12870422,3587765,12870772,383;1510597500,0,3587964,12870427,3588128,12870158,304;1510597600,0,3588123,12870154,3587958,12870422,304;1510597700,0,3588128,12870158,3588293,12869904,294;1510619601,0,3589037,12868711,3588890,12868934,260;1510620201,0,3588516,12869527,3588390,12869728,229;1510620401,0,3588390,12869728,3588123,12870154,485;1540003511,0,3590835,12857693,3590701,12857035,613;1540003521,0,3589748,12855028,3589670,12854652,351;1540003531,0,3589670,12854652,3589520,12853921,681;1540003621,0,3589660,12854655,3589738,12855032,351;1540003631,0,3589738,12855032,3590176,12855609,735;1540009700,0,3590957,12858305,3590835,12857693,568;1540009800,0,3590824,12857697,3590946,12858308,568;1540096400,0,3590946,12858308,3590991,12858537,213;1540096500,0,3591281,12860013,3591398,12860664,603;1540096700,0,3591289,12860011,3591149,12859291,668;1540096800,0,3591406,12860662,3591289,12860011,603;1540096900,0,3591709,12863050,3591710,12862291,687;1540430300,0,3589454,12850528,3589470,12851262,666;1570892100,0,3593155,12847619,3593510,12846733,892;1570892200,0,3593871,12846285,3593535,12846644,498;1650004300,8,3743842,12673982,3743344,12673850,565;1650004400,8,3742838,12673781,3743342,12673863,564;1650314500,6,3746858,12675456,3746816,12675457,47;1650314900,6,3745872,12677536,3745877,12677425,98;1650321600,6,3745861,12677535,3745835,12678033,442;1650321700,6,3745845,12678035,3745872,12677536,443;1650350800,8,3739549,12674374,3739706,12674278,194;1650350900,8,3742839,12673772,3742065,12673794,863;1660000500,6,3746857,12675485,3747465,12675444,687;1660000600,6,3748556,12674775,3747957,12674974,688;1660002701,6,3752441,12675154,3751640,12675009,898;1660002801,6,3751637,12675038,3752437,12675182,897;1663026600,6,3751475,12675007,3751637,12675038,182;1663026700,6,3751640,12675009,3751478,12674978,182;1670002400,6,3753296,12675181,3752441,12675154,953;1670002500,6,3752437,12675182,3753299,12675209,962;1670002800,6,3753299,12675209,3754118,12674979,931;1670002900,6,3754112,12674951,3753296,12675181,929;1670003400,6,3754118,12674979,3754664,12674821,623;1670003500,6,3754660,12674793,3754112,12674951,623;1670004000,6,3756674,12675243,3756005,12675242,745;1670004100,6,3754664,12674821,3755176,12674845,574;1670004601,6,3757208,12675352,3757130,12675335,88;1670004602,6,3757130,12675335,3756674,12675243,512;1670004701,6,3756673,12675272,3757125,12675362,509;1670004702,6,3757125,12675362,3757203,12675381,88;1670221800,6,3757203,12675381,3757872,12675547,757;1670221900,6,3757877,12675518,3757208,12675352,757;1670222800,6,3757872,12675547,3758501,12675913,777;1670222900,6,3758515,12675890,3757877,12675518,789;1780003511,2,3518308,12692650,3518249,12691733,887;1780003521,2,3518386,12690753,3518400,12690561,175;1780003531,2,3518400,12690561,3518408,12690346,196;1780003541,2,3518409,12690306,3518431,12689891,379;1780003611,2,3518481,12688512,3518451,12689172,602;1780003621,2,3518444,12689313,3518426,12689833,474;1780003641,2,3518393,12690561,3518379,12690752,175;1780003651,2,3518379,12690752,3518246,12691710,886;1780004700,2,3518524,12687991,3518481,12688512,487;1780004800,2,3518497,12688512,3518539,12688000,477;1780004900,2,3518303,12692656,3519038,12692926,863;1780005000,2,3518970,12692889,3518308,12692650,777;1780006900,2,3519253,12686852,3518953,12687482,666;1780007000,2,3518539,12688000,3518966,12687493,670;1780007300,2,3519246,12685873,3519253,12686852,895;1780007400,2,3519263,12686855,3519255,12685873,897;1780263900,2,3519698,12692906,3518970,12692889,811;1780264100,2,3519038,12692926,3519698,12692933,734;1780264900,2,3520786,12693916,3520474,12693295,663;1780265000,2,3519698,12692933,3520438,12693272,912;1780436600,2,3520770,12693926,3521093,12694474,620;1780436700,2,3521816,12694952,3521798,12694941,22;1790015202,2,3520084,12684206,3519493,12684932,931;1790015203,2,3520268,12683981,3520084,12684206,289;1790015204,2,3520582,12683602,3520268,12683981,491;1790015205,2,3521526,12682838,3521352,12682910,204;1790015302,2,3519255,12685873,3519500,12684939,923;1790015303,2,3520092,12684215,3520275,12683990,289;1790015304,2,3520275,12683990,3520589,12683611,491;1790015305,2,3520589,12683611,3521291,12682954,988;1790018400,2,3521885,12682748,3521526,12682838,408;1790018500,2,3521528,12682849,3521887,12682764,407;1790021411,2,3523226,12682545,3522656,12682626,637;1790021511,2,3521887,12682764,3522057,12682729,191;1830184000,0,3635275,12746184,3634800,12746828,782;1830184100,0,3634808,12746837,3635283,12746193,782;1830184800,0,3634800,12746828,3634610,12747362,531;1830184900,0,3634621,12747365,3634808,12746837,524;1830186500,0,3634610,12747362,3634599,12747440,72;1830186600,0,3634610,12747442,3634621,12747365,71;1830187400,0,3634599,12747440,3634579,12747635,176;1830187500,0,3634591,12747636,3634610,12747442,176;1830189400,0,3634579,12747635,3634526,12748111,431;1830189500,0,3634537,12748113,3634591,12747636,432;1830191300,0,3634526,12748111,3634505,12748338,206;1830191400,0,3634517,12748340,3634537,12748113,205;1830191700,0,3634650,12748952,3634517,12748340,577;1830191800,0,3634505,12748338,3634641,12748960,586;1830191900,0,3634952,12749459,3634650,12748952,566;1830192000,0,3634641,12748960,3634943,12749468,566;1830192100,0,3635097,12749769,3634952,12749459,322;1830192200,0,3634943,12749468,3635086,12749774,319;1830192300,0,3635109,12749812,3635097,12749769,41;1830192400,0,3635086,12749774,3635098,12749817,41;1830192500,0,3634961,12751423,3635109,12750627,736;1830192600,0,3635098,12749817,3635097,12750624,734;1850000500,3,3625487,12728021,3624975,12727975,570;1850000600,3,3624974,12727988,3625487,12728035,570;1850176900,3,3627672,12731139,3627495,12730794,369;1850177000,3,3627484,12730800,3627664,12731148,374;1850324200,3,3627664,12731148,3628096,12731454,560;1850324300,3,3628573,12731656,3628099,12731443,560;1860006300,3,3636545,12733112,3636205,12733056,383;1860006400,3,3636202,12733065,3636545,12733121,386;1860007302,3,3636545,12733121,3637272,12733194,813;1860007303,3,3639281,12734275,3639590,12734769,563;1860007304,3,3638646,12733836,3639281,12734275,811;1860007402,3,3638648,12733832,3637965,12733497,816;1860007403,3,3641073,12738019,3640747,12737103,916;1860007404,3,3639284,12734272,3638648,12733832,813;1860010902,3,3640475,12741651,3640506,12741368,257;1860011002,3,3641228,12738618,3641030,12739493,817;1860012100,3,3641238,12738619,3641073,12738019,581;1860012200,3,3641066,12738026,3641228,12738618,574;1860183600,3,3626653,12729183,3626539,12729106,145;1860183700,3,3626533,12729117,3626649,12729195,147;1860332400,3,3632937,12731168,3632141,12730852,929;1860332500,3,3629806,12731448,3630506,12730911,929;1860332600,3,3632956,12731181,3632937,12731168,24;1860332700,3,3632933,12731177,3632953,12731190,24;1860333000,3,3633402,12731465,3632956,12731181,556;1860333100,3,3632953,12731190,3633398,12731474,556;1860333200,3,3633425,12731480,3633402,12731465,29;1860333300,3,3633398,12731474,3633421,12731489,29;1860333400,3,3629803,12731437,3629432,12731590,434;1860333500,3,3629436,12731602,3629806,12731448,434;1860334000,3,3633766,12731695,3633425,12731480,425;1860334100,3,3633421,12731489,3633763,12731704,425;1860334300,3,3629432,12731590,3629391,12731607,48;1860334600,3,3629394,12731620,3629436,12731602,48;1860335100,3,3629391,12731607,3629135,12731711,299;1860335200,3,3629139,12731728,3629394,12731620,300;1860335500,3,3633829,12731734,3633766,12731695,78;1860335600,3,3633763,12731704,3633825,12731743,78;1860335700,3,3634158,12731941,3633829,12731734,410;1860335800,3,3633825,12731743,3634155,12731950,410;1860336400,3,3634217,12731978,3634158,12731941,74;1860336500,3,3634155,12731950,3634214,12731987,74;1860336800,3,3634319,12732042,3634217,12731978,126;1860336900,3,3634214,12731987,3634315,12732051,126;1860337000,3,3634350,12732060,3634319,12732042,38;1860337100,3,3634315,12732051,3634346,12732069,38;1860338100,3,3635088,12732472,3634350,12732060,899;1860338400,3,3634346,12732069,3635085,12732481,899;1860338900,3,3635263,12732564,3635088,12732472,211;1860339100,3,3635085,12732481,3635260,12732573,211;1860339500,3,3635805,12732851,3635263,12732564,655;1860339600,3,3635260,12732573,3635802,12732860,655;1860340300,3,3635894,12732899,3635805,12732851,108;1860340400,3,3635802,12732860,3635891,12732908,108;1860340800,3,3636205,12733056,3635894,12732899,373;1860340900,3,3635891,12732908,3636202,12733065,373;1860631300,3,3626649,12729195,3627220,12729463,680;1860631400,3,3627495,12730794,3627499,12730056,680;1860631500,3,3628570,12731667,3629139,12731728,642;1860631600,3,3629135,12731711,3628573,12731656,635;1870003500,0,3641003,12742125,3640173,12741816,962;1870003600,0,3640170,12741834,3640998,12742146,961;1870195200,0,3645670,12741648,3645353,12741725,359;1870195300,0,3645355,12741737,3645672,12741659,359;1870195400,0,3642944,12741720,3642881,12741709,71;1870195500,0,3642879,12741721,3642942,12741732,71;1870195600,0,3645353,12741725,3645047,12741796,346;1870195700,0,3645049,12741808,3645355,12741737,345;1870195800,0,3645047,12741796,3645017,12741805,34;1870195900,0,3645019,12741817,3645049,12741808,34;1870196100,0,3645017,12741805,3644920,12741827,110;1870196300,0,3642061,12741920,3642879,12741721,947;1870196400,0,3644922,12741839,3645019,12741817,110;1870196600,0,3644920,12741827,3644874,12741838,52;1870196900,0,3640149,12741819,3640093,12741814,63;1870197000,0,3644875,12741849,3644922,12741839,52;1870197100,0,3643761,12741953,3642944,12741720,931;1870197200,0,3640093,12741814,3639853,12741825,267;1870197300,0,3640173,12741816,3640149,12741819,27;1870197400,0,3640093,12741826,3640148,12741831,62;1870197501,0,3642942,12741732,3643235,12741810,333;1870197600,0,3639853,12741825,3639801,12741835,58;1870197700,0,3639855,12741837,3640093,12741826,265;1870197800,0,3640148,12741831,3640170,12741834,24;1870197900,0,3639803,12741847,3639855,12741837,58;1870198000,0,3644874,12741838,3644359,12741961,582;1870198100,0,3644360,12741972,3644875,12741849,582;1870198200,0,3643934,12741977,3643761,12741953,193;1870198300,0,3644359,12741961,3643974,12741982,428;1870198400,0,3643759,12741965,3643933,12741988,194;1870198500,0,3643974,12741982,3643934,12741977,46;1870198600,0,3643974,12741992,3644360,12741972,429;1870198900,0,3643933,12741988,3643974,12741992,46;1870199600,0,3642055,12741909,3641560,12742248,636;1870199800,0,3640998,12742146,3641562,12742260,641;1870203300,0,3639801,12741835,3639038,12742278,940;1870203400,0,3636712,12744800,3637061,12743882,936;1870204900,0,3636705,12744790,3636343,12745101,489;1870205000,0,3636349,12745111,3636712,12744800,490;1870205400,0,3636343,12745101,3636300,12745138,58;1870205500,0,3636306,12745148,3636349,12745111,58;1870205700,0,3636300,12745138,3635982,12745407,428;1870205800,0,3635988,12745418,3636306,12745148,429;1870206600,0,3635982,12745407,3635639,12745712,469;1870206800,0,3635645,12745722,3635988,12745418,468;1870207600,0,3635639,12745712,3635275,12746184,585;1870207700,0,3635283,12746193,3635645,12745722,584;1960020100,0,3555113,12912283,3555673,12912551,667;1960020200,0,3555675,12912545,3555117,12912273,667;1960028300,0,3556460,12912921,3556992,12913097,612;1960028400,0,3556993,12913090,3556462,12912915,611;1960037503,0,3556992,12913097,3557722,12913287,829;1960037505,0,3560213,12914245,3561008,12914659,959;1960037506,0,3565642,12917108,3565667,12917119,29;1960037517,0,3571506,12919204,3572145,12919363,724;1960037537,0,3565667,12917119,3566301,12917378,742;1960037601,0,3559174,12913705,3558453,12913470,830;1960037605,0,3565670,12917108,3565645,12917098,29;1960037624,0,3570908,12919007,3570423,12918755,585;1961175400,0,3549706,12909448,3550174,12909654,553;1961175500,0,3550178,12909642,3549709,12909436,553;1961187001,0,3550899,12909936,3550178,12909642,843;1961187101,0,3550174,12909654,3550892,12909964,846;1961187601,0,3552030,12910377,3551911,12910330,139;1961187701,0,3550892,12909964,3551374,12910159,564;1961190001,0,3552064,12910390,3552030,12910377,40;1961190101,0,3552020,12910413,3552054,12910426,40;1961190201,0,3552161,12910426,3552064,12910390,113;1961190301,0,3552054,12910426,3552153,12910462,115;1961190401,0,3552153,12910462,3552754,12910634,685;1961190501,0,3553844,12911339,3553310,12910954,688;1961191001,0,3553927,12911398,3553844,12911339,106;1961191101,0,3553829,12911372,3553911,12911431,106;1961191201,0,3553911,12911431,3554325,12911730,534;1961191301,0,3554755,12911995,3554341,12911697,534;1961192801,0,3554843,12912059,3554755,12911995,113;1961192901,0,3554740,12912028,3554826,12912092,112;1961193201,0,3555117,12912273,3554843,12912059,361;2000003100,8,3731917,12698924,3731696,12699457,533;2000003200,8,3731700,12699461,3731922,12698927,535;2000003901,8,3732198,12696435,3731985,12697239,763;2000004001,8,3731922,12698927,3732041,12698090,757;2007022500,8,3731084,12703311,3731368,12702474,839;2007022600,8,3731696,12699457,3731435,12699987,552;2030004700,8,3729851,12705306,3729945,12705094,215;2030004800,8,3730160,12704694,3729981,12704996,334;2030327500,8,3729110,12708815,3729329,12707949,806;2030327600,8,3729842,12705300,3729637,12706172,808;2030328400,8,3730168,12704701,3730599,12703978,800;2030328500,8,3731062,12703288,3730589,12703968,800;2040003701,6,3743518,12712330,3743904,12712274,431;2040003801,6,3747140,12712541,3747024,12712511,131;2040388600,0,3741781,12708240,3741420,12708605,515;2040388700,0,3741066,12708981,3741427,12708616,515;2040389100,0,3741059,12708971,3740637,12709396,601;2040389500,0,3740228,12709841,3740647,12709411,601;2040410000,6,3739579,12707631,3740011,12708282,752;2040410100,6,3740418,12708962,3740028,12708262,760;2040410400,6,3740760,12710674,3740853,12711486,736;2040410500,6,3741357,12712002,3740860,12711480,731;2040412000,0,3741788,12708250,3742425,12707607,908;2050003900,6,3742576,12712342,3742990,12712351,460;2050004000,6,3742990,12712343,3742576,12712330,460;2050210800,6,3741355,12712008,3741374,12712022,25;2050210900,6,3742576,12712330,3742205,12712328,412;2060001101,0,3736466,12710342,3737293,12710342,918;2060001201,0,3739111,12710166,3738861,12710220,282;2060007300,0,3739114,12710188,3739165,12710180,57;2060007400,0,3739340,12710132,3739208,12710150,147;2060010200,0,3740215,12709820,3739803,12710045,511;2060010300,0,3739341,12710146,3739805,12710062,520;2060010800,6,3740405,12708970,3740683,12709813,808;2060010900,6,3740699,12709806,3740418,12708962,810;2060358300,0,3733950,12710357,3734312,12710352,402;2060358400,0,3736466,12710319,3735748,12710322,797;2060358500,6,3739441,12703834,3739584,12704780,853;2060358600,6,3739597,12707619,3739521,12706690,841;2060360700,6,3740683,12709813,3740760,12710674,773;2060360800,6,3740770,12710673,3740699,12709806,777;2070011502,6,3770949,12703916,3770916,12703947,46;2070011503,6,3770428,12704263,3769716,12704810,933;2070011602,6,3770248,12704374,3770687,12704160,524;2070011603,6,3769727,12704824,3770248,12704374,705;2070011700,6,3769416,12705344,3769727,12704824,576;2070011800,6,3769716,12704810,3769394,12705327,581;2070381000,5,3771606,12710982,3770760,12710711,981;2070381200,5,3770761,12710724,3771602,12710995,976;2070382100,5,3772317,12711368,3771606,12710982,859;2070382300,5,3771602,12710995,3772312,12711380,859;2070383300,5,3773318,12711631,3773128,12711583,216;2070384100,5,3772312,12711380,3773126,12711597,928;2070384400,5,3774547,12712114,3773934,12711868,714;2070384900,5,3777402,12712019,3777159,12711960,274;2070385000,5,3777157,12711973,3777400,12712032,274;2070385200,5,3777159,12711960,3776461,12711862,783;2070385300,5,3775084,12712194,3775763,12711970,780;2070386100,5,3775082,12712180,3774547,12712114,602;2070386200,5,3774544,12712127,3775084,12712194,608;2070408500,6,3769077,12706014,3769200,12705781,247;2070408600,6,3769168,12705754,3769044,12705986,247;2070408700,6,3769200,12705781,3769249,12705690,97;2070408800,6,3769394,12705327,3769363,12705387,64;2070408900,6,3770687,12704160,3770884,12704021,251;2070409000,6,3771291,12703491,3771201,12703626,155;2070409100,6,3771322,12703521,3771692,12702744,800;2070409200,6,3772166,12701041,3771956,12701900,794;2080001300,7,3740312,12687733,3740521,12688196,471;2080001400,7,3740531,12688189,3740327,12687723,471;2080001901,7,3740521,12688196,3740622,12688419,227;2080002001,7,3741920,12689362,3741448,12689101,572;2080155400,6,3737069,12689207,3737179,12690034,743;2080155500,6,3737201,12690029,3737091,12689202,743;2080155600,6,3737179,12690034,3737226,12690388,318;2080155700,6,3737274,12690582,3737271,12690558,22;2080155800,6,3737251,12690587,3737356,12691405,734;2080155900,6,3737385,12691399,3737274,12690582,734;2090181200,6,3737691,12693736,3737909,12694240,511;2090181300,6,3737786,12695317,3737775,12695174,128;2090181600,6,3738023,12697217,3738190,12696685,507;2090181700,6,3738075,12696153,3738167,12696678,490;2130000700,7,3741916,12689383,3742367,12689494,511;2130000800,7,3742822,12689582,3742370,12689474,511;2130001301,7,3743457,12689856,3742822,12689582,750;2130001302,7,3743689,12689971,3743457,12689856,277;2130001401,7,3742820,12689595,3743453,12689868,746;2130001402,7,3743453,12689868,3743686,12689984,278;2140018300,7,3699570,12686943,3700114,12686920,604;2140018400,7,3700114,12686900,3699569,12686922,605;2140027301,7,3705046,12688684,3704246,12688275,959;2140027401,7,3700114,12686920,3700456,12686936,380;2140042900,7,3705041,12688697,3705538,12688892,578;2140043000,7,3706054,12688964,3705539,12688885,576;2140192500,9,3705568,12688245,3705427,12688832,545;2140192600,9,3705588,12688162,3705568,12688245,77;2140192900,9,3705598,12688166,3705662,12687900,246;2140193000,9,3705651,12687896,3705588,12688162,246;2140193200,9,3705303,12689424,3705442,12688837,545;2140193300,9,3705579,12688249,3705598,12688166,77;2140956100,0,3699682,12715335,3699756,12715307,86;2140956200,0,3700533,12714992,3699802,12715265,847;2140956500,0,3701502,12714526,3702055,12714303,647;2140956600,0,3702622,12714133,3702051,12714281,647;2140956900,0,3702626,12714155,3703291,12713982,754;2140957000,0,3703287,12713960,3702622,12714133,754;2140957400,7,3706053,12688974,3706354,12688962,334;2140957500,7,3706679,12688907,3706460,12688937,244;2140957800,0,3711819,12710933,3712251,12710342,711;2140957900,0,3713093,12709134,3712665,12709730,711;2160016000,8,3734319,12686516,3734541,12685663,798;2160016100,8,3734533,12685658,3734310,12686514,800;2160016200,7,3734114,12686415,3734836,12685985,956;2160016300,7,3734839,12685969,3734103,12686409,974;2160017200,8,3734880,12684268,3734880,12684450,161;2160017300,8,3734541,12685663,3734842,12684757,869;2160017400,8,3734712,12683363,3734880,12684268,825;2160017500,8,3734895,12684266,3734727,12683361,824;2160018001,7,3735642,12686380,3736098,12686609,545;2160018002,7,3734836,12685985,3735110,12686110,324;2160018101,7,3736569,12686779,3736103,12686594,544;2160018102,7,3735647,12686365,3735169,12686120,573;2160387100,7,3729117,12690226,3729592,12690194,530;2160387200,7,3730506,12689715,3730271,12689843,284;2160389100,7,3730512,12689733,3730567,12689701,67;2160389200,7,3732048,12688068,3731559,12688578,712;2160389300,7,3733143,12687685,3733836,12687280,871;2160389400,7,3734103,12686409,3734009,12686753,323;2160389500,8,3733357,12688035,3733957,12687385,881;2160389600,8,3734310,12686514,3733951,12687375,884;2160390500,6,3736846,12687270,3736852,12687402,117;2160390600,6,3737014,12688619,3736929,12687901,644;2160390700,6,3736991,12688624,3737069,12689207,523;2160390800,6,3737091,12689202,3737014,12688619,523;2170017100,8,3735055,12680662,3735033,12681265,535;2170017200,8,3734727,12683361,3734821,12682768,541;2170017500,8,3735213,12679863,3735162,12680049,174;2170017600,8,3735071,12680663,3735144,12680182,435;2170207200,9,3731356,12675127,3731268,12675128,97;2170207300,9,3732151,12674931,3731356,12675127,900;2170207400,9,3732481,12674856,3732151,12674931,373;2170207500,9,3732528,12674853,3732481,12674856,52;2170207600,9,3732772,12674877,3732528,12674853,273;2170208700,9,3733299,12675210,3732772,12674877,664;2170208800,9,3733521,12675488,3733299,12675210,348;2170208900,9,3733553,12675528,3733521,12675488,51;2170209000,9,3733723,12675720,3733553,12675528,253;2170209100,9,3732770,12674889,3733292,12675220,658;2170209200,9,3733292,12675220,3733514,12675497,347;2170209300,9,3733514,12675497,3733546,12675538,51;2170209400,9,3733546,12675538,3733716,12675730,254;2170209800,9,3733716,12675730,3734090,12676095,527;2170209900,9,3734097,12676085,3733723,12675720,526;2170210000,9,3734090,12676095,3734150,12676153,84;2170210300,9,3731268,12675139,3731357,12675139,98;2170210400,9,3731357,12675139,3732153,12674942,901;2170210500,9,3732153,12674942,3732482,12674868,372;2170210600,9,3732482,12674868,3732528,12674865,51;2170210700,9,3732528,12674865,3732770,12674889,270;2180005700,6,3761519,12679638,3762129,12680227,855;2180005800,6,3762140,12680209,3761529,12679621,854;2180007701,6,3762129,12680227,3762692,12680418,659;2180007801,6,3763277,12680422,3762692,12680401,650;2180009900,6,3763276,12680440,3763553,12680475,310;2180010000,6,3763750,12680483,3763650,12680460,113;2180125001,6,3767355,12689049,3767349,12689153,92;2180125003,6,3767416,12690778,3767600,12691149,386;2180125101,6,3767611,12691140,3767430,12690769,384;2180125103,6,3767381,12690631,3767317,12689963,599;2180125200,6,3765668,12681827,3765715,12681873,66;2180125300,6,3765976,12682105,3765776,12681904,285;2180125400,6,3765463,12681630,3765668,12681827,286;2180125500,6,3765680,12681808,3765474,12681612,287;2180127800,6,3767371,12689050,3767401,12688688,322;2180127900,6,3767420,12688258,3767402,12688476,193;2180319700,6,3767695,12691297,3767611,12691140,167;2180319800,6,3767600,12691149,3767683,12691307,167;2180319900,6,3767761,12691422,3767695,12691297,132;2180373500,6,3761072,12679262,3761519,12679638,597;2180373600,6,3761529,12679621,3761084,12679239,598;2180386401,6,3766213,12682370,3765976,12682105,352;2180386501,6,3765966,12682122,3766201,12682386,350;2180386601,6,3766201,12682386,3766399,12682644,316;2180386701,6,3766412,12682631,3766213,12682370,318;2180386801,6,3766399,12682644,3766749,12683322,716;2180386901,6,3766893,12684550,3766809,12683450,985;2180387401,6,3766876,12684546,3766826,12684947,358;2180387501,6,3766842,12684950,3766893,12684550,358;2210002200,6,3758410,12715690,3758238,12715783,207;2210002300,6,3758245,12715797,3758415,12715706,205;2210002701,6,3758938,12715659,3759316,12715693,421;2210002702,6,3758415,12715706,3758938,12715659,588;2210002801,6,3759997,12715470,3759721,12715615,332;2210002802,6,3758940,12715635,3758410,12715690,595;2210007300,6,3761787,12714098,3761294,12714222,559;2210007400,6,3761295,12714233,3761789,12714109,559;2210008701,6,3763763,12713365,3763439,12713424,363;2210008702,6,3763439,12713424,3763122,12713628,398;2210008801,6,3761789,12714109,3762463,12713954,761;2210008802,6,3763441,12713436,3763764,12713378,362;2210010100,6,3763764,12713378,3764125,12713255,416;2210010200,6,3764120,12713240,3763763,12713365,413;2210080400,5,3763600,12712712,3763245,12712491,439;2210080600,5,3763240,12712504,3763595,12712725,439;2210081300,5,3764180,12712972,3763600,12712712,684;2210081400,5,3763595,12712725,3764177,12712984,686;2210082100,5,3757850,12712979,3757869,12713335,315;2210082200,5,3757880,12713334,3757860,12712979,314;2210083000,5,3757869,12713335,3757873,12713470,119;2210083100,5,3757884,12713470,3757880,12713334,120;2210114600,6,3757554,12716348,3757856,12716100,400;2210114700,5,3757860,12712979,3758090,12712144,792;2210114800,5,3759347,12711477,3758640,12711588,796;2210114900,6,3758238,12715783,3757840,12716069,510;2210115000,6,3760624,12714806,3761295,12714233,915;2210115100,6,3761294,12714222,3760618,12714798,920;2210115300,5,3762008,12711338,3762607,12711938,868;2210115400,5,3763245,12712491,3762615,12711929,863;2220045401,6,3765234,12712186,3764943,12712407,377;2220045402,6,3764577,12712819,3764120,12713240,633;2220045501,6,3764125,12713255,3764588,12712833,639;2220045502,6,3764588,12712833,3764899,12712474,469;2220045600,6,3766123,12711570,3765682,12711876,559;2220045700,6,3765241,12712204,3765644,12711925,510;2220505100,5,3770495,12710807,3770064,12711256,630;2220505200,5,3769771,12711868,3770073,12711264,630;2220509100,5,3769044,12712906,3769467,12712454,618;2220510800,5,3769762,12711861,3769458,12712445,616;2220512100,5,3766873,12713648,3766215,12713371,771;2220512200,5,3764177,12712984,3764845,12713204,770;2220512300,5,3767447,12713805,3768288,12713500,988;2220513600,5,3767447,12713792,3766873,12713648,653;2220513800,5,3766870,12713661,3767447,12713805,657;2220751200,6,3760004,12715487,3760138,12715372,181;2220751300,6,3760618,12714798,3760179,12715321,671;2220752100,6,3766131,12711588,3766424,12711387,370;2220752200,6,3766970,12710743,3766457,12711336,784;2220752300,6,3767003,12710768,3767210,12710117,620;2220752400,6,3767359,12709438,3767173,12710100,620;2220752500,5,3770500,12710820,3770761,12710724,303;2220752600,5,3770760,12710711,3770495,12710807,307;2230003800,0,3714075,12708524,3714323,12708441,285;2230344200,0,3713107,12709151,3713517,12708730,595;2230344300,0,3714070,12708502,3714041,12708512,34;2230344400,0,3714540,12708368,3714829,12708374,321;2240007700,6,3736862,12687270,3737027,12686432,774;2240007800,6,3737014,12686424,3736846,12687270,781;2240007900,7,3737274,12686919,3736569,12686779,801;2240008000,7,3736563,12686806,3737275,12686936,807;2240008501,8,3737645,12676699,3737077,12676699,632;2240008502,8,3738361,12676072,3738060,12676490,502;2240008601,8,3735793,12678002,3735881,12677749,245;2240008602,8,3737647,12676708,3738065,12676497,506;2240009900,7,3737275,12686936,3737987,12686744,809;2240010000,7,3739405,12687066,3738704,12686825,807;2240011300,8,3739544,12674362,3739056,12674817,678;2240011400,8,3738366,12676076,3738691,12675428,678;2240012900,7,3739404,12687072,3739808,12687201,463;2240013000,7,3739809,12687195,3739405,12687066,463;2240014101,7,3739808,12687201,3740312,12687733,760;2240014201,7,3740327,12687723,3739809,12687195,768;2240014501,6,3737027,12686432,3737311,12686000,499;2240014502,6,3739356,12685110,3739879,12684544,767;2240014503,6,3739982,12684430,3740389,12683980,602;2240014601,6,3739348,12685098,3738832,12685478,674;2240014602,6,3739970,12684413,3739937,12684449,48;2240014603,6,3743402,12681950,3742804,12682504,826;2240021300,6,3743412,12681968,3744051,12681365,887;2240021400,6,3744040,12681347,3743402,12681950,887;2240029401,6,3745104,12680361,3745316,12680154,298;2240029402,6,3744051,12681365,3744309,12681119,360;2240029501,6,3745378,12680050,3745348,12680085,45;2240029502,6,3745093,12680344,3744858,12680573,331;2240031800,6,3745389,12680064,3745712,12679342,739;2240031900,6,3745692,12679336,3745378,12680050,731;2240157100,9,3734157,12676143,3734097,12676085,84;2240157200,9,3735611,12676839,3736296,12676964,787;2240157300,9,3734964,12676729,3734535,12676492,521;2240157400,9,3735404,12676816,3734964,12676729,496;2240157500,9,3735433,12676818,3735404,12676816,33;2240157600,9,3735592,12676826,3735433,12676818,177;2240157700,9,3735611,12676827,3735592,12676826,21;2240157800,9,3737645,12676699,3736960,12676670,762;2240157900,9,3734150,12676153,3734530,12676503,524;2240158000,9,3734961,12676740,3735403,12676828,498;2240158100,9,3735403,12676828,3735432,12676829,33;2240158200,9,3735432,12676829,3735592,12676838,177;2240158300,9,3735592,12676838,3735611,12676839,21;2240645200,6,3745835,12678033,3745799,12678456,376;2240645300,6,3745712,12679342,3745751,12679000,306;2240898100,8,3735224,12679868,3735527,12678819,988;2240898200,8,3735780,12677995,3735648,12678388,377;2250001300,8,3732279,12690919,3732318,12691226,276;2250001400,8,3732477,12691913,3732463,12691868,43;2250002500,8,3732671,12692438,3732477,12691913,512;2250002600,8,3732469,12691918,3732662,12692442,512;2250003101,8,3732662,12692442,3732889,12693263,775;2250003102,8,3732889,12693263,3732850,12694116,758;2250003201,8,3732857,12694117,3732896,12693262,759;2250003202,8,3732896,12693262,3732671,12692438,779;2250008700,6,3737718,12693722,3737598,12692969,683;2250008800,6,3737560,12692977,3737691,12693736,690;2250272800,7,3732059,12688097,3732593,12687873,627;2250272900,7,3733134,12687646,3732587,12687842,632;2250273100,8,3732288,12690917,3732215,12690115,717;2250273200,8,3733336,12688008,3732879,12688615,740;2250273300,8,3732813,12694808,3732857,12694117,615;2250273400,8,3732850,12694116,3732806,12694806,614;2250274600,6,3737356,12691405,3737439,12692045,575;2250274700,6,3737559,12692678,3737472,12692039,575;2250274800,6,3737521,12692686,3737560,12692977,261;2250274900,6,3737598,12692969,3737559,12692678,261;2260001500,8,3732495,12695820,3732198,12696435,637;2260001600,8,3732204,12696440,3732504,12695827,638;2260008600,6,3738934,12700728,3738733,12700141,568;2260008700,6,3738568,12699536,3738711,12700150,567;2260010000,6,3738914,12700743,3739088,12701095,366;2260010100,6,3739305,12702453,3739229,12701378,961;2260138500,8,3732504,12695827,3732813,12694808,974;2260138600,8,3732806,12694806,3732495,12695820,969;2260139500,6,3737980,12697896,3738281,12698714,799;2260139600,6,3738590,12699526,3738297,12698705,797;2260139700,6,3737997,12697889,3738023,12697217,612;2260139800,6,3738002,12697205,3737980,12697896,626;2260139900,6,3739282,12702453,3739353,12703147,621;2260140000,6,3739464,12703830,3739368,12703142,618;2270000902,4,3748305,12724151,3749067,12723912,873;2270000903,4,3751534,12722311,3752286,12722046,878;2270000904,4,3752286,12722046,3752600,12722005,350;2270001002,4,3751531,12722302,3751002,12722586,640;2270001003,4,3752285,12722035,3751531,12722302,881;2270001004,4,3752598,12721994,3752285,12722035,350;2270001900,6,3751320,12715456,3751163,12714955,481;2270002000,6,3751152,12714967,3751309,12715458,474;2270004600,4,3753001,12721650,3752598,12721994,554;2270004700,4,3752600,12722005,3753009,12721657,562;2270005401,4,3753152,12720162,3753128,12720887,642;2270005402,4,3753128,12720887,3753001,12721650,699;2270005500,4,3753009,12721657,3753135,12720923,673;2270005800,6,3753293,12719162,3752920,12719544,599;2270005900,6,3752917,12719586,3753306,12719170,738;2270007100,6,3754563,12718078,3753828,12718452,881;2270007200,6,3753306,12719170,3753834,12718466,872;2270544500,4,3747753,12724511,3748305,12724151,691;2270544600,4,3748303,12724145,3747749,12724507,694;2270545500,6,3750430,12714435,3750542,12714503,138;2270545600,6,3751163,12714955,3750828,12714664,455;2270546000,4,3753161,12720162,3753306,12719170,898;2270546100,4,3753293,12719162,3753152,12720162,905;2300019201,8,3723880,12742090,3723804,12742247,163;2300019202,8,3723804,12742247,3723472,12743060,814;2300019203,8,3723472,12743060,3723450,12743529,417;2300019301,8,3723465,12743529,3723488,12743065,413;2300019302,8,3723488,12743065,3723811,12742253,809;2300019303,8,3723811,12742253,3723891,12742099,163;2300019400,4,3723060,12742848,3723382,12742758,366;2300019500,4,3724214,12742495,3724151,12742516,73;2300020402,8,3724547,12749493,3724602,12748548,840;2300020403,8,3723786,12744941,3723718,12744678,245;2300020404,8,3723718,12744678,3723566,12744107,534;2300020502,8,3723450,12743529,3723550,12744114,534;2300020503,8,3723700,12744685,3723769,12744948,245;2300020504,8,3723769,12744948,3724004,12745848,840;2300021201,8,3724104,12736656,3724079,12737244,523;2300021301,8,3723891,12742099,3724087,12741194,864;2300022400,8,3724114,12736658,3724257,12736167,468;2300022500,8,3724249,12736160,3724104,12736656,472;2300024000,8,3724532,12749491,3724485,12750163,599;2300024100,8,3724496,12750164,3724547,12749493,598;2300026200,4,3724218,12742514,3724334,12742479,132;2300026300,4,3725347,12741544,3724923,12742102,683;2300029200,4,3725562,12741322,3725347,12741544,310;2300029300,4,3725352,12741550,3725564,12741327,308;2300032801,4,3727524,12739335,3727173,12739724,521;2300032802,4,3726409,12740543,3726190,12740775,320;2300032900,4,3725564,12741327,3726193,12740780,852;2300036000,4,3728000,12738816,3727761,12739075,351;2300036100,4,3727527,12739340,3727738,12739109,311;2300041211,4,3729104,12737792,3729439,12737311,573;2300041221,4,3728004,12738821,3728544,12738291,762;2300605700,4,3718748,12744147,3718203,12744122,605;2300605800,4,3718203,12744135,3718747,12744159,605;2300698000,4,3714797,12743884,3715648,12743953,947;2300698100,4,3718203,12744122,3717351,12744084,946;2300698400,4,3718747,12744159,3719600,12744312,956;2300698500,4,3723057,12742831,3722558,12742975,569;2300699200,8,3724055,12752750,3724364,12751944,797;2300699300,8,3724485,12750163,3724430,12751053,793;2300699800,8,3724257,12736167,3724850,12735547,867;2300699900,8,3725194,12733756,3725197,12734734,867;2300700800,4,3729439,12737311,3729654,12736573,698;2300701200,4,3730593,12735808,3730144,12736089,558;2310007300,0,3699676,12715313,3699160,12715511,600;2310007400,0,3699166,12715532,3699682,12715335,599;2310050900,4,3709331,12744875,3708908,12745243,572;2310051000,4,3708910,12745247,3709333,12744879,572;2310797700,0,3699160,12715511,3698627,12715730,623;2310798200,0,3700538,12715013,3701024,12714784,578;2310798300,0,3700938,12714807,3700533,12714992,479;2310798700,0,3703291,12713982,3704116,12713772,935;2310798800,0,3704455,12713689,3704335,12713708,134;2310799300,0,3704457,12713712,3705079,12713651,693;2310799400,4,3705309,12747554,3705897,12747420,664;2310799500,4,3708908,12745243,3708708,12745417,270;2310799700,0,3708111,12712772,3708249,12712710,163;2310799800,0,3709015,12712340,3708243,12712689,911;2310800100,4,3709333,12744879,3709776,12744614,550;2310800200,4,3714797,12743871,3713980,12744022,918;2320001900,6,3759572,12677195,3759203,12676614,660;2320002000,6,3759188,12676636,3759553,12677211,653;2320003100,6,3759553,12677211,3759919,12677916,743;2320003200,6,3759938,12677900,3759572,12677195,743;2320552600,6,3758501,12675913,3759188,12676636,997;2320552700,6,3759203,12676614,3758515,12675890,998;2320553400,6,3759919,12677916,3760423,12678684,883;2320553500,6,3761084,12679239,3760437,12678661,881;2330014500,7,3712079,12688345,3712328,12688250,289;2330014600,7,3712766,12688077,3712399,12688207,423;2330025903,0,3718281,12709572,3717395,12709493,994;2330053500,7,3724576,12688261,3724376,12688229,225;2330053600,7,3723913,12688152,3724331,12688232,470;2330060200,7,3727594,12689663,3726988,12689386,718;2330060300,7,3724575,12688274,3725074,12688360,559;2330061400,7,3727591,12689676,3728065,12689868,553;2330061500,7,3728067,12689860,3727594,12689663,553;2333328100,9,3720173,12676467,3720195,12676447,30;2333328200,9,3720195,12676447,3720664,12676087,613;2333328300,9,3720664,12676087,3721164,12675962,569;2333328400,9,3721164,12675962,3721635,12675972,523;2333328500,9,3722104,12676019,3722167,12676028,70;2333328600,9,3722167,12676028,3722458,12676074,326;2333328700,9,3722458,12676074,3722488,12676078,34;2333328800,9,3722488,12676078,3722638,12676099,167;2333328900,9,3722638,12676099,3722665,12676101,31;2333329000,9,3722665,12676101,3723013,12676105,386;2333329100,9,3723013,12676105,3723042,12676103,33;2333329200,9,3723042,12676103,3723345,12676055,338;2333329300,9,3723345,12676055,3723370,12676049,29;2333329400,9,3723370,12676049,3723480,12676019,126;2333329500,9,3723480,12676019,3724201,12675765,830;2333329600,9,3724201,12675765,3724723,12675578,603;2333330200,9,3706940,12685933,3706250,12686495,915;2333330300,9,3706984,12685900,3706940,12685933,57;2333330400,9,3708165,12685171,3707563,12685506,732;2333330500,9,3708190,12685158,3708165,12685171,31;2333330600,9,3708684,12684897,3708190,12685158,595;2333330700,9,3708725,12684874,3708684,12684897,50;2333330800,9,3709304,12684522,3708725,12684874,716;2333330900,9,3709460,12684422,3709304,12684522,194;2333331000,9,3709482,12684408,3709460,12684422,28;2333331100,9,3709960,12684100,3709482,12684408,597;2333331200,9,3709988,12684082,3709960,12684100,35;2333332500,9,3724723,12675578,3724758,12675563,41;2333332600,9,3724758,12675563,3724931,12675468,210;2333332700,9,3724931,12675468,3724996,12675423,82;2333332800,9,3724996,12675423,3725431,12674952,641;2333332900,9,3725431,12674952,3725450,12674930,28;2333333000,9,3725450,12674930,3725784,12674668,442;2333333100,9,3705662,12687900,3705690,12687786,106;2333333200,9,3729348,12674522,3728845,12674535,558;2333333300,9,3710079,12684033,3710105,12684014,33;2333333400,9,3710100,12684003,3710074,12684022,33;2333333500,9,3710074,12684022,3709988,12684082,109;2333333600,9,3709993,12684092,3710079,12684033,110;2333333900,9,3705713,12687644,3705679,12687782,128;2333334000,9,3705732,12687567,3705713,12687644,71;2333334100,9,3711263,12682640,3710718,12683373,889;2333334200,9,3711280,12682617,3711263,12682640,28;2333334300,9,3711554,12682249,3711280,12682617,446;2333334400,9,3711586,12682206,3711554,12682249,52;2333334500,9,3711687,12682069,3711586,12682206,166;2333334600,9,3712091,12681547,3711687,12682069,646;2333334700,9,3712909,12681097,3712478,12681263,501;2333334800,9,3712933,12681088,3712909,12681097,27;2333334900,9,3713636,12680828,3712933,12681088,814;2333335000,9,3713658,12680820,3713636,12680828,25;2333335100,9,3713766,12680780,3713658,12680820,125;2333335200,9,3713785,12680772,3713766,12680780,23;2333335300,9,3713932,12680718,3713785,12680772,170;2333335400,9,3713961,12680707,3713932,12680718,34;2333335500,9,3714174,12680628,3713961,12680707,246;2333335600,9,3714278,12680590,3714174,12680628,121;2333335700,9,3714880,12680366,3714278,12680590,696;2333335800,9,3705863,12687127,3705732,12687567,418;2333335900,9,3705874,12687100,3705863,12687127,27;2333336000,9,3706230,12686518,3705874,12687100,655;2333336100,9,3706250,12686495,3706230,12686518,30;2333336200,9,3705690,12687786,3705724,12687648,128;2333336300,9,3705724,12687648,3705743,12687572,71;2333336400,9,3705743,12687572,3705874,12687133,416;2333336500,9,3705874,12687133,3705884,12687106,27;2333336600,9,3705884,12687106,3706237,12686527,651;2333336700,9,3706237,12686527,3706257,12686505,30;2333336800,9,3706257,12686505,3706946,12685944,913;2333336900,9,3706946,12685944,3706990,12685911,57;2333337000,9,3725784,12674668,3725817,12674653,38;2333337100,9,3725817,12674653,3726559,12674589,831;2333337200,9,3728056,12674581,3728084,12674579,31;2333337300,9,3728084,12674579,3728846,12674546,845;2333337400,9,3715087,12680289,3714880,12680366,240;2333337500,9,3716608,12679564,3715874,12679997,907;2333337600,9,3716627,12679545,3716608,12679564,27;2333337700,9,3716972,12679082,3716627,12679545,563;2333337800,9,3717123,12678807,3716972,12679082,297;2333337900,9,3717264,12678604,3717123,12678807,239;2333338000,9,3717278,12678586,3717264,12678604,22;2333338100,9,3717666,12678219,3717278,12678586,543;2333338200,9,3717695,12678200,3717666,12678219,36;2333338300,9,3717793,12678139,3717695,12678200,121;2333338400,9,3717819,12678123,3717793,12678139,32;2333338600,9,3719074,12677404,3719053,12677420,28;2333338800,9,3719778,12676801,3719754,12676822,32;2333338900,9,3719884,12676708,3719778,12676801,144;2333339000,9,3719940,12676659,3719884,12676708,76;2333339100,9,3720167,12676456,3719940,12676659,310;2333339200,9,3720189,12676437,3720167,12676456,29;2333339300,9,3720661,12676076,3720189,12676437,615;2333339500,9,3721164,12675950,3720661,12676076,573;2333339600,9,3722106,12676007,3721635,12675960,524;2333339700,9,3722168,12676016,3722106,12676007,70;2333339800,9,3722459,12676062,3722168,12676016,326;2333339900,9,3722489,12676067,3722459,12676062,34;2333340000,9,3722638,12676087,3722489,12676067,166;2333340100,9,3722666,12676090,3722638,12676087,31;2333340200,9,3723012,12676094,3722666,12676090,385;2333340300,9,3723042,12676092,3723012,12676094,33;2333340400,9,3723343,12676044,3723042,12676092,337;2333340500,9,3723368,12676038,3723343,12676044,28;2333340600,9,3723478,12676008,3723368,12676038,125;2333340700,9,3724198,12675754,3723478,12676008,830;2333340800,9,3724720,12675566,3724198,12675754,602;2333340900,9,3724755,12675552,3724720,12675566,41;2333341000,9,3724927,12675457,3724755,12675552,209;2333341100,9,3724991,12675412,3724927,12675457,82;2333341200,9,3725424,12674942,3724991,12675412,638;2333341300,9,3725443,12674921,3725424,12674942,28;2333341400,9,3725781,12674656,3725443,12674921,446;2333341500,9,3725814,12674642,3725781,12674656,38;2333341600,9,3728056,12674569,3727308,12674578,830;2333341700,9,3728084,12674568,3728056,12674569,31;2333341800,9,3728845,12674535,3728084,12674568,845;2333341900,9,3706990,12685911,3707567,12685516,731;2333342000,9,3708168,12685182,3708194,12685169,31;2333342100,9,3708194,12685169,3708688,12684908,595;2333342200,9,3708688,12684908,3708729,12684885,50;2333342300,9,3708729,12684885,3709309,12684532,716;2333342400,9,3709309,12684532,3709465,12684433,194;2333342500,9,3709465,12684433,3709487,12684419,28;2333342600,9,3709487,12684419,3709965,12684110,597;2333342700,9,3709965,12684110,3709993,12684092,35;2333342800,9,3710105,12684014,3710726,12683382,892;2333342900,9,3711271,12682649,3711288,12682626,28;2333343000,9,3711288,12682626,3711562,12682258,446;2333343100,9,3711562,12682258,3711594,12682215,52;2333343200,9,3711594,12682215,3711695,12682078,166;2333343300,9,3711695,12682078,3712098,12681557,644;2333343400,9,3712098,12681557,3712482,12681274,497;2333343500,9,3712912,12681108,3712935,12681099,27;2333343600,9,3712935,12681099,3713638,12680839,814;2333343700,9,3713638,12680839,3713660,12680831,25;2333343800,9,3713660,12680831,3713768,12680791,125;2333343900,9,3713768,12680791,3713788,12680784,23;2333344000,9,3713788,12680784,3713934,12680730,170;2333344100,9,3713934,12680730,3713964,12680719,34;2333344200,9,3713964,12680719,3714177,12680640,246;2333344300,9,3714177,12680640,3714281,12680601,121;2333344400,9,3714281,12680601,3714882,12680377,696;2333344500,9,3714882,12680377,3715090,12680300,240;2333344600,9,3715090,12680300,3715877,12680008,911;2333344700,9,3716614,12679574,3716633,12679555,27;2333344800,9,3716633,12679555,3716981,12679090,566;2333344900,9,3716981,12679090,3717131,12678815,296;2333345000,9,3717131,12678815,3717271,12678613,237;2333345100,9,3717271,12678613,3717285,12678596,22;2333345200,9,3717285,12678596,3717671,12678230,540;2333345300,9,3717671,12678230,3717700,12678210,36;2333345400,9,3717700,12678210,3717797,12678150,121;2333345500,9,3717797,12678150,3717823,12678135,32;2333345700,9,3719058,12677431,3719079,12677415,28;2333345900,9,3719760,12676832,3719784,12676812,32;2333346000,9,3719784,12676812,3719890,12676718,144;2333346100,9,3719890,12676718,3719946,12676669,76;2333346200,9,3719946,12676669,3720173,12676467,310;2334281300,9,3705679,12687782,3705651,12687896,106;2334281900,7,3706680,12688922,3707163,12688851,540;2334282000,7,3712075,12688330,3711466,12688558,706;2334286400,0,3716070,12708894,3716616,12709150,647;2334286500,0,3717395,12709493,3716636,12709147,897;2334288700,0,3721409,12709632,3721903,12709892,598;2334288800,0,3721911,12709874,3721416,12709608,601;2334291800,7,3728065,12689868,3728586,12690075,607;2334291900,7,3729120,12690188,3728590,12690057,601;2334293000,9,3728846,12674546,3729347,12674534,557;2334423200,0,3718460,12709545,3718281,12709572,200;2334423300,0,3719143,12709533,3718460,12709545,759;2334423400,0,3719194,12709533,3719143,12709533,57;2334423500,0,3719368,12709533,3719194,12709533,193;2334423600,0,3720077,12709539,3719368,12709533,786;2334423700,0,3720498,12709543,3720077,12709539,467;2334423800,0,3720543,12709543,3720498,12709543,51;2334423900,0,3720604,12709544,3720543,12709543,68;2334424000,0,3721416,12709608,3720604,12709544,905;2340006500,4,3735415,12732029,3734902,12732223,595;2340006600,4,3734904,12732230,3735417,12732036,595;2340007711,4,3738250,12731549,3737711,12731612,602;2340007721,4,3744651,12727424,3744444,12727911,488;2340007811,4,3735417,12732036,3735469,12732017,60;2340007821,4,3737600,12731637,3737640,12731632,44;2340034300,4,3744662,12727429,3744906,12726628,760;2340034400,4,3744900,12726625,3744651,12727424,760;2340607800,4,3744906,12726628,3745024,12726260,351;2340607900,4,3747749,12724507,3747426,12724690,394;2350525700,6,3767683,12691307,3767749,12691432,132;2350525800,6,3767949,12691806,3767761,12691422,398;2350525900,6,3767749,12691432,3767933,12691817,396;2350526000,6,3768100,12692186,3767949,12691806,376;2350526100,6,3767933,12691817,3768082,12692196,373;2350526200,6,3768123,12692255,3768100,12692186,66;2350526300,6,3768082,12692196,3768103,12692265,65;2350526400,6,3768326,12692882,3768123,12692255,598;2350526500,6,3768103,12692265,3768303,12692897,601;2350526600,6,3768393,12693020,3768326,12692882,143;2350526700,6,3768303,12692897,3768368,12693041,146;2350526800,6,3768718,12693457,3768393,12693020,530;2350526900,6,3768368,12693041,3768693,12693492,540;2350527000,6,3769362,12694208,3768718,12693457,974;2350527100,6,3768693,12693492,3769342,12694234,973;2350527200,6,3769677,12694697,3769362,12694208,556;2350527300,6,3769342,12694234,3769655,12694717,550;2350527400,6,3770808,12696762,3770431,12696074,737;2350527500,6,3769655,12694717,3770031,12695405,737;2350527600,6,3770940,12696942,3770808,12696762,216;2350527700,6,3770785,12696785,3770914,12696974,219;2350527800,6,3771093,12697138,3770940,12696942,243;2350527900,6,3770914,12696974,3771069,12697168,243;2350529000,6,3771069,12697168,3771251,12697397,286;2350529500,6,3771324,12697453,3771093,12697138,378;2350529600,6,3771251,12697397,3771554,12697803,491;2350530100,6,3771573,12697781,3771324,12697453,400;2350631000,6,3767366,12690638,3767416,12690778,136;2350631100,6,3767430,12690769,3767381,12690631,134;2350631200,6,3771554,12697803,3771969,12698417,711;2350631300,6,3772319,12699793,3772260,12699155,569;2350631400,6,3772214,12701053,3772289,12700426,560;2350631500,6,3772278,12699792,3772242,12700419,554;2360339600,5,3777615,12712071,3777402,12712019,241;2360341400,5,3779583,12713154,3778883,12712973,815;2360341600,5,3777613,12712084,3778312,12712385,824;2360343400,5,3780120,12713278,3779583,12713154,612;2360343500,5,3779584,12713168,3780116,12713291,607;2360344300,5,3781263,12713859,3780700,12713540,688;2360344400,5,3780116,12713291,3780697,12713553,684;2360346400,5,3784501,12716702,3783881,12716099,886;2360346500,5,3781774,12714928,3782378,12715584,890;2360347200,5,3784705,12717325,3784501,12716702,595;2360347300,5,3784492,12716709,3784695,12717329,592;2360347600,5,3787932,12721745,3787458,12720938,893;2360347700,5,3784695,12717329,3785139,12718175,898;2360348300,5,3788315,12722047,3787932,12721745,502;2360348500,5,3787925,12721756,3788309,12722058,503;2360348800,5,3791836,12721900,3791159,12721826,834;2360348900,5,3790534,12722257,3791164,12721838,790;2360349200,5,3790529,12722245,3789795,12722611,879;2360349300,5,3788309,12722058,3789012,12722521,881;2360654200,5,3777400,12712032,3777613,12712084,241;2370012300,8,3723488,12758217,3723223,12758883,665;2370012400,8,3723385,12760099,3723200,12759164,869;2370015300,8,3725232,12765013,3725042,12763941,974;2370015400,8,3723377,12760104,3723774,12761084,975;2370016500,8,3725320,12765527,3725232,12765013,466;2370016600,8,3725221,12765016,3725306,12765531,466;2370602300,8,3723497,12758224,3723859,12757397,845;2370602400,8,3723837,12757459,3723488,12758217,781;2370602500,8,3723989,12756459,3724034,12755441,912;2370602600,8,3724046,12752742,3723918,12753782,965;2370603100,8,3724279,12774770,3724293,12774658,100;2370603200,8,3724282,12774656,3724271,12774768,100;2370603300,8,3724293,12774658,3724358,12774206,408;2370603400,8,3724333,12774201,3724282,12774656,408;2370603500,8,3724358,12774206,3724389,12773997,189;2370603600,8,3725450,12768686,3725443,12769059,330;2370603800,8,3725306,12765531,3725390,12766240,638;2370603900,8,3725487,12768044,3725481,12767626,371;2370604000,8,3725463,12768044,3725450,12768686,570;2370604100,8,3725472,12768687,3725487,12768044,571;2410150500,6,3763749,12680503,3764393,12680658,734;2410150600,6,3765474,12681612,3764948,12681107,734;2420007500,6,3750212,12674732,3749711,12674639,562;2420007800,6,3749204,12674613,3748556,12674775,735;2420008000,6,3749205,12674629,3749709,12674660,562;2420010400,6,3750928,12674871,3750212,12674732,804;2420011300,6,3750209,12674761,3750924,12674900,803;2420266400,6,3748561,12674799,3749205,12674629,733;2420268900,6,3750924,12674900,3751475,12675007,619;2420269000,6,3751478,12674978,3750928,12674871,618;2430198000,8,3723885,12729093,3723911,12729350,230;2430198100,8,3724102,12729830,3723966,12729501,330;2430202700,8,3724094,12729837,3724427,12730766,934;2430202800,8,3725204,12733756,3725013,12732731,942;2430211600,8,3724829,12723219,3724841,12723155,58;2430218300,8,3725577,12721192,3725193,12722166,964;2430218600,8,3725581,12721194,3725816,12720601,587;2430218700,8,3725809,12720597,3725577,12721192,587;2430219800,8,3725816,12720601,3726134,12719910,709;2430219900,8,3726623,12719059,3726537,12719206,162;2430278301,0,3710163,12711817,3709764,12711999,472;2430278401,0,3709021,12712360,3709749,12712029,859;2430278501,0,3710288,12711760,3710163,12711817,148;2430278601,0,3710169,12711838,3710294,12711782,148;2430278701,0,3710347,12711734,3710288,12711760,69;2430278801,0,3710294,12711782,3710353,12711757,69;2430279001,0,3711807,12710917,3711108,12711389,890;2430279101,0,3710353,12711757,3711114,12711411,899;2440060400,0,3721903,12709892,3722163,12710072,330;2440060500,0,3722168,12710061,3721911,12709874,330;2440063000,0,3722163,12710072,3722660,12710432,637;2440063100,0,3722664,12710423,3722168,12710061,637;2440069800,0,3722660,12710432,3723178,12710720,637;2440109000,0,3725954,12710374,3725350,12710379,671;2440113100,0,3726190,12710393,3726691,12710390,556;2440116900,0,3726584,12710370,3725954,12710374,699;2440119800,0,3726691,12710370,3726584,12710370,119;2440120000,0,3728444,12710360,3727568,12710366,973;2440179700,8,3728835,12715540,3728615,12716533,941;2440184900,8,3728839,12715542,3728920,12714624,831;2440185000,8,3729076,12710936,3729141,12711858,829;2440187100,8,3728969,12709894,3729076,12710936,933;2440187200,8,3729086,12710934,3728979,12709894,931;2440188100,8,3728979,12709894,3729110,12708815,976;2440188200,8,3729101,12708811,3728969,12709894,979;2440200500,0,3729524,12710378,3730211,12710374,763;2440200600,0,3732358,12710340,3732349,12710340,10;2440222001,0,3728444,12710382,3728984,12710381,599;2450086200,0,3732358,12710362,3732428,12710363,78;2450107500,0,3733060,12710362,3733437,12710362,418;2450119000,0,3733437,12710362,3733561,12710362,138;2450121500,0,3733561,12710362,3733950,12710357,432;2450128200,0,3733950,12710334,3733207,12710339,824;2510025900,8,3731311,12782798,3730939,12782368,562;2510026000,8,3730934,12782375,3731306,12782805,562;2510030501,8,3731306,12782805,3731691,12783260,588;2510030512,8,3733849,12785999,3733956,12786113,156;2510030522,8,3733956,12786113,3734433,12786772,790;2510030532,8,3734433,12786772,3734776,12787651,870;2510030611,8,3736196,12789888,3735613,12789260,873;2510030621,8,3734439,12786767,3733961,12786106,792;2510030631,8,3733961,12786106,3733378,12785561,808;2510048700,8,3736192,12789896,3736684,12790779,985;2510048800,8,3736692,12790775,3736196,12789888,992;2510051111,8,3740147,12794680,3739934,12793712,941;2510051121,8,3739159,12793309,3738692,12793112,546;2510051211,8,3736684,12790779,3736816,12791336,516;2510051221,8,3739157,12793315,3739930,12793717,935;2510056100,8,3740098,12795176,3740147,12794680,445;2510056200,8,3740142,12794678,3740094,12795177,446;2511021700,8,3724271,12774768,3724294,12775852,990;2511021800,8,3730939,12782368,3730125,12781950,983;2511022500,8,3740094,12795177,3740405,12796120,907;2511022600,8,3744646,12803722,3744157,12803084,786;2520010101,8,3768991,12877283,3768362,12877371,703;2520010201,8,3767099,12877488,3767732,12877471,703;2520013901,8,3777255,12882653,3777024,12881673,926;2520013902,8,3775751,12880281,3775702,12880096,172;2520014001,8,3776013,12880871,3776271,12881095,349;2520014002,8,3768988,12877333,3769093,12877314,119;2580005301,8,3746531,12813142,3746548,12812995,132;2580005302,8,3749215,12820353,3749132,12819715,573;2580005401,8,3744610,12807078,3744589,12807218,126;2580005402,8,3746365,12813866,3746409,12814007,134;2580008700,8,3744730,12806224,3744610,12807078,767;2580008800,8,3744621,12807079,3744740,12806226,767;2580022700,8,3749206,12820356,3749403,12820892,525;2580022800,8,3749412,12820886,3749215,12820353,522;2580024522,8,3752374,12827777,3752308,12827626,152;2580024523,8,3749788,12822719,3749773,12822678,40;2580024524,8,3749773,12822678,3749521,12821924,724;2580024602,8,3749403,12820892,3749460,12821064,164;2580024603,8,3749762,12822684,3749777,12822725,40;2580546400,8,3744638,12803733,3744927,12804433,715;2580546500,8,3744740,12806226,3744841,12805507,647;2580547000,8,3749777,12822725,3750102,12823410,708;2580547100,8,3753047,12828895,3753469,12829474,693;2580547200,8,3753910,12830030,3753489,12829451,693;2580547300,8,3753067,12828873,3752689,12828354,622;2600015511,8,3756120,12836603,3756027,12837330,652;2600015521,8,3756410,12838290,3756875,12838836,707;2600015531,8,3757340,12839383,3757667,12839773,500;2600015611,8,3758769,12841181,3758316,12840759,636;2600015621,8,3757360,12839358,3756894,12838811,707;2600015631,8,3756429,12838264,3756396,12838225,51;2600016300,8,3756129,12836605,3756167,12836337,241;2600016400,8,3756157,12836335,3756120,12836603,241;2600022900,8,3758764,12841194,3759127,12841503,491;2600023000,8,3759254,12841707,3759158,12841523,194;2600023901,8,3762929,12848654,3762654,12847746,875;2600023902,8,3760664,12845902,3760681,12844803,982;2600024001,8,3760606,12845668,3760679,12846005,310;2600024002,8,3759245,12841714,3759681,12842272,711;2600030000,8,3763358,12849319,3762929,12848654,770;2600030100,8,3762917,12848660,3763351,12849332,777;2600031101,8,3763351,12849332,3763965,12849933,864;2600031201,8,3764932,12855639,3764746,12854700,857;2600034100,8,3764922,12855645,3765329,12856516,892;2600034200,8,3765338,12856509,3764932,12855639,892;2600034701,8,3767857,12869104,3767937,12868061,940;2600034801,8,3765329,12856516,3765534,12857145,601;2600036101,8,3766372,12874672,3766506,12874044,575;2600036201,8,3766669,12873422,3766473,12874031,580;2600036501,8,3767889,12869792,3767899,12869924,117;2600036601,8,3766696,12873438,3766941,12872947,513;2600039300,8,3767900,12869791,3767857,12869104,608;2600039400,8,3767846,12869104,3767889,12869792,608;2600929300,8,3753890,12830053,3754488,12830873,983;2600929400,8,3755106,12831670,3754508,12830850,983;2600929500,8,3755086,12831693,3755301,12831989,354;2600929600,8,3756167,12836337,3756196,12836050,255;2710002502,4,3660463,12742025,3660755,12741996,325;2710002503,4,3661298,12741936,3662076,12742010,866;2710002504,4,3662076,12742010,3662585,12742064,567;2710002505,4,3662703,12742056,3663416,12741897,804;2710002506,4,3664233,12741813,3664607,12741928,428;2710002507,4,3663416,12741897,3664233,12741813,917;2710002602,4,3661242,12741928,3660810,12741975,481;2710002603,4,3662078,12742000,3661242,12741928,930;2710002604,4,3662702,12742042,3662680,12742044,25;2710002605,4,3663414,12741889,3662702,12742042,803;2710002606,4,3665032,12742056,3664965,12742034,78;2710002607,4,3664234,12741804,3663414,12741889,919;2710008700,0,3662481,12738398,3662870,12738248,452;2710008800,0,3662867,12738237,3662479,12738388,452;2710018500,4,3665490,12742201,3665032,12742056,525;2710018600,4,3665031,12742064,3665486,12742220,525;2710582400,4,3659319,12742441,3659866,12742130,671;2710582500,4,3660462,12742009,3659828,12741995,704;2710586000,0,3660457,12741176,3660821,12740495,732;2710586100,0,3662479,12738388,3662057,12738579,499;2710626200,0,3662870,12738248,3663321,12738084,521;2710656300,0,3665367,12737277,3666099,12737054,837;2710656400,0,3665416,12737240,3665363,12737260,61;2710656600,4,3665486,12742220,3666204,12742386,812;2710656700,4,3669097,12742552,3668934,12742540,181;2710659700,0,3666098,12737037,3665416,12737240,779;2710659900,0,3666099,12737054,3666930,12737339,969;2710660000,0,3670445,12734714,3669691,12735263,976;2710684100,0,3670446,12734727,3671048,12734906,694;2710684200,0,3671818,12733932,3671597,12734649,690;2710688100,0,3671829,12733936,3671843,12733883,50;2710688200,0,3671843,12733883,3672069,12733053,782;2710688300,0,3672377,12732272,3672058,12733049,780;2760275500,0,3634552,12752061,3634337,12752253,294;2760275600,0,3632404,12754727,3632947,12753886,966;2760276300,0,3632392,12754714,3632251,12754918,241;2760276400,0,3632261,12754929,3632404,12754727,241;2760277400,0,3632251,12754918,3631921,12755397,565;2760277500,0,3631930,12755406,3632261,12754929,564;2760278100,0,3631655,12755860,3631930,12755406,509;2760278500,0,3631921,12755397,3631408,12756255,960;2760278600,0,3631444,12756282,3631655,12755860,446;2760278900,0,3631408,12756255,3631218,12756668,427;2760279000,0,3631245,12756682,3631444,12756282,422;2760279100,0,3631218,12756668,3631175,12756763,98;2760279200,0,3631199,12756780,3631245,12756682,102;2760279600,0,3631175,12756763,3631123,12756879,119;2760279700,0,3631144,12756894,3631199,12756780,119;2760279800,0,3631123,12756879,3631067,12757001,126;2760280100,0,3630897,12757419,3631144,12756894,546;2760280200,0,3631067,12757001,3630887,12757412,420;2760280300,0,3630887,12757412,3630862,12757468,57;2760280400,0,3630872,12757475,3630897,12757419,57;2760280700,0,3630862,12757468,3630582,12758043,603;2760280800,0,3630297,12758616,3630591,12758050,603;2760280900,0,3630288,12758608,3630240,12758703,100;2760281000,0,3630249,12758710,3630297,12758616,100;2760281102,0,3629790,12759582,3629648,12759872,305;2760281202,0,3629657,12759879,3629801,12759590,305;2760281300,0,3628508,12764365,3628233,12764842,530;2760281400,0,3628266,12764858,3628516,12764379,516;2760281500,0,3628233,12764842,3628218,12764887,44;2760281600,0,3628252,12764904,3628266,12764858,44;2760281700,0,3628218,12764887,3628077,12765601,660;2760281800,0,3628113,12765611,3628252,12764904,655;2760281900,0,3628077,12765601,3628058,12765713,103;2760282000,0,3628092,12765723,3628113,12765611,103;2760282100,0,3628058,12765713,3627972,12766162,414;2760282200,0,3628004,12766170,3628092,12765723,414;2760282500,0,3628034,12767799,3628025,12767723,69;2760282600,0,3628015,12767725,3628024,12767801,69;2760282800,0,3628059,12769025,3628106,12768406,562;2760282900,0,3628029,12769013,3627968,12769215,194;2760283000,0,3628000,12769230,3628059,12769025,196;2760283100,0,3627968,12769215,3627948,12769274,58;2760283200,0,3627980,12769291,3628000,12769230,59;2760283300,0,3627948,12769274,3627809,12769702,414;2760283400,0,3627843,12769719,3627980,12769291,414;2760283500,0,3627809,12769702,3627785,12769782,77;2760283600,0,3627821,12769785,3627843,12769719,64;2760283700,0,3627785,12769782,3627600,12770624,785;2760283800,0,3627534,12771506,3627640,12770636,791;2760283900,0,3627500,12771502,3627488,12771657,140;2760284000,0,3627522,12771661,3627534,12771506,140;2760284100,0,3627488,12771657,3627416,12772570,825;2760284200,0,3627452,12772574,3627522,12771661,824;2760284300,0,3627416,12772570,3627405,12772725,140;2760284400,0,3627440,12772730,3627452,12772574,140;2760435400,0,3634561,12752078,3634961,12751423,744;2760435500,0,3634949,12751416,3634552,12752061,734;2770310700,0,3626819,12776447,3626856,12775437,924;2770310800,0,3626995,12777032,3626819,12776447,562;2770310900,0,3626794,12776458,3626962,12777053,567;2770311000,0,3627135,12777312,3626995,12777032,296;2770311100,0,3626962,12777053,3627101,12777343,303;2770311200,0,3627504,12777849,3627135,12777312,633;2770311300,0,3627101,12777343,3627481,12777874,637;2770311400,0,3627695,12780996,3628022,12780208,796;2770311600,0,3627682,12780988,3627660,12781039,52;2770311700,0,3627673,12781047,3627695,12780996,52;2770311800,0,3627660,12781039,3627503,12781413,378;2770311900,0,3627518,12781422,3627673,12781047,378;2770312000,0,3627503,12781413,3627467,12781503,91;2770312100,0,3627483,12781512,3627518,12781422,90;2770312200,0,3627467,12781503,3627404,12781773,253;2770312300,0,3627420,12781777,3627483,12781512,249;2770312400,0,3627404,12781773,3627394,12781826,49;2770312500,0,3627412,12781831,3627420,12781777,49;2770312600,0,3627394,12781826,3627349,12782089,241;2770312700,0,3627370,12782094,3627412,12781831,241;2770312800,0,3627349,12782089,3627330,12782205,106;2770312900,0,3627350,12782210,3627370,12782094,106;2770313100,0,3627330,12782205,3627043,12783136,903;2770313800,0,3626828,12783491,3627106,12783058,498;2770314100,0,3627043,12783136,3626744,12783567,512;2770314200,0,3626271,12784260,3626828,12783491,931;2770314300,0,3626744,12783567,3626256,12784247,820;2770314400,0,3626256,12784247,3626213,12784324,84;2770314500,0,3626229,12784337,3626271,12784260,84;2770314600,0,3626213,12784324,3625872,12784924,659;2770314700,0,3625887,12784937,3626229,12784337,660;2770314800,0,3625872,12784924,3625839,12784970,56;2770314900,0,3625852,12784986,3625887,12784937,58;2770315200,0,3625530,12785250,3625360,12785319,199;2770315300,0,3625364,12785336,3625537,12785269,202;2770315401,0,3625360,12785319,3625265,12785338,108;2770315501,0,3624314,12785423,3624684,12785395,412;2770315503,0,3625266,12785354,3625364,12785336,110;2770315600,0,3624313,12785406,3624267,12785410,51;2770315700,0,3624267,12785426,3624314,12785423,51;2770315800,0,3624267,12785410,3623584,12785672,811;2770315900,0,3622864,12787205,3623244,12786444,822;2770316000,0,3622856,12787192,3622812,12787228,59;2770316100,0,3622819,12787243,3622864,12787205,61;2770316200,0,3622812,12787228,3622622,12787364,244;2770316300,0,3622627,12787376,3622819,12787243,244;2770316400,0,3622622,12787364,3622580,12787394,53;2770316500,0,3622585,12787405,3622627,12787376,53;2770316600,0,3622580,12787394,3622392,12787528,241;2770316700,0,3622397,12787539,3622585,12787405,241;2770316800,0,3622392,12787528,3622347,12787561,58;2770316900,0,3622352,12787572,3622397,12787539,58;2770317000,0,3622347,12787561,3621893,12788346,894;2770317100,0,3621903,12788351,3622352,12787572,885;2770317200,0,3621893,12788346,3621867,12788426,78;2770317300,0,3621878,12788431,3621903,12788351,78;2770317400,0,3621835,12789776,3621688,12789111,638;2770317500,0,3621867,12788426,3621674,12789109,651;2770317600,0,3621884,12789854,3621835,12789776,88;2770317700,0,3621824,12789787,3621870,12789866,88;2770317800,0,3622032,12790094,3621884,12789854,272;2770318100,0,3621870,12789866,3622184,12790572,730;2770318700,0,3622256,12791207,3622214,12790629,523;2770319100,0,3622184,12790572,3622197,12790634,58;2770319300,0,3622004,12792571,3622261,12791934,655;2770319400,0,3621995,12792562,3621886,12792738,199;2770319500,0,3621894,12792746,3622004,12792571,199;2770319600,0,3621886,12792738,3621415,12793490,855;2770319700,0,3621427,12793501,3621894,12792746,854;2770319800,0,3621415,12793490,3621398,12793520,32;2770319900,0,3621412,12793531,3621427,12793501,31;2770320000,0,3621398,12793520,3621345,12793613,102;2770320100,0,3621368,12793628,3621412,12793531,100;2770320200,0,3621345,12793613,3621117,12794264,641;2770320300,0,3621142,12794286,3621368,12793628,646;2770320400,0,3621117,12794264,3621034,12795294,932;2770320500,0,3621146,12796295,3621044,12795295,915;2770320600,0,3621166,12796382,3621146,12796295,81;2770320700,0,3621137,12796298,3621155,12796386,81;2770320800,0,3621220,12796613,3621166,12796382,216;2770320900,0,3621155,12796386,3621209,12796617,216;2770321000,0,3621232,12796668,3621220,12796613,51;2770321100,0,3621209,12796617,3621222,12796671,51;2770321200,0,3621222,12796671,3621213,12797637,885;2770386800,0,3627351,12773421,3627440,12772730,629;2770386900,0,3627405,12772725,3627313,12773412,626;2790014700,4,3687198,12747491,3686855,12747504,382;2790014800,4,3686654,12747566,3686809,12747526,176;2790015523,4,3693385,12747454,3692726,12747606,744;2790015613,4,3687198,12747503,3687565,12747520,408;2790616300,4,3677584,12750548,3677669,12750600,104;2790616400,4,3686651,12747554,3686108,12747933,697;2810024300,4,3697986,12747010,3698429,12747192,517;2810024400,4,3698433,12747177,3697990,12746995,517;2810030902,4,3701480,12748132,3700686,12747960,894;2810030921,4,3702531,12748279,3702004,12748248,588;2810031012,4,3698429,12747192,3698689,12747298,304;2810031022,4,3701478,12748145,3702002,12748262,591;2810744100,4,3693387,12747465,3693921,12747337,604;2810744200,4,3695080,12747054,3694632,12747157,505;2810747500,4,3695081,12747064,3695320,12747011,269;2810747600,4,3697990,12746995,3697350,12746744,745;2810749000,4,3702532,12748292,3702686,12748264,174;2810749100,4,3705308,12747550,3704448,12747744,971;2830022800,0,3645672,12741659,3646275,12741631,679;2830022900,0,3646752,12742080,3646277,12741622,683;2830024900,0,3646748,12742083,3646781,12742141,63;2830025000,0,3646785,12742138,3646752,12742080,63;2830025100,0,3646781,12742141,3646858,12742279,151;2830025200,0,3646860,12742271,3646785,12742138,146;2830025300,0,3646858,12742279,3646910,12742373,101;2830025400,0,3646911,12742365,3646860,12742271,101;2830025500,0,3646910,12742373,3647159,12742768,451;2830025600,0,3647162,12742763,3646911,12742365,454;2830026500,0,3647159,12742768,3647199,12742803,54;2830026600,0,3647202,12742796,3647162,12742763,53;2830027100,0,3647199,12742803,3647681,12742994,565;2830029400,0,3648183,12743062,3647683,12742985,562;2830032200,0,3649029,12743012,3649266,12742996,264;2830032300,0,3649266,12742985,3649028,12743000,264;2830032800,0,3649266,12742996,3649300,12742994,38;2830032900,0,3649299,12742983,3649266,12742985,38;2830033000,0,3649300,12742994,3649369,12742989,77;2830033100,0,3649368,12742980,3649299,12742983,77;2830033600,0,3649369,12742989,3649389,12742988,22;2830035900,0,3649955,12742947,3650180,12742930,251;2830036600,0,3650180,12742919,3649414,12742975,851;2830036900,0,3650180,12742930,3650212,12742929,35;2830037000,0,3650211,12742916,3650180,12742919,35;2830037100,0,3650212,12742929,3650909,12742877,775;2830037200,0,3652253,12743246,3651604,12742950,776;2830041500,0,3652251,12743255,3652283,12743266,37;2830041600,0,3652285,12743256,3652253,12743246,36;2830041900,0,3652283,12743266,3652728,12743171,510;2830042000,0,3653156,12743002,3652724,12743160,504;2830045500,0,3653156,12743015,3653715,12743079,622;2830045600,0,3653716,12743066,3653156,12743002,624;2830047100,0,3653715,12743079,3654353,12743178,714;2830047200,0,3656167,12743153,3655830,12743245,383;2830051700,0,3656170,12743168,3657028,12742900,982;2830051800,0,3657023,12742886,3656167,12743153,981;2830056500,0,3657028,12742900,3657806,12742771,871;2830056600,0,3659311,12742428,3658566,12742658,869;2830066700,0,3659319,12742441,3659917,12741847,859;2830066800,0,3660443,12741166,3659904,12741835,854;2840156600,4,3669096,12742572,3669920,12742918,980;2840156700,4,3671366,12744175,3670645,12743541,980;2840198000,4,3671362,12744182,3671787,12744496,550;2840198100,4,3671790,12744488,3671366,12744175,549;2840223200,4,3671787,12744496,3672388,12744899,758;2840223300,4,3672393,12744885,3671790,12744488,757;2840243000,4,3672401,12744908,3673075,12745356,848;2840243100,4,3673715,12745872,3673078,12745348,849;2840262700,4,3673711,12745879,3673742,12745910,44;2840262800,4,3673746,12745904,3673715,12745872,45;2840263300,4,3673742,12745910,3673770,12745943,43;2840263400,4,3673775,12745937,3673746,12745904,43;2840264500,4,3673770,12745943,3673793,12745969,35;2840264600,4,3673798,12745963,3673775,12745937,35;2840265100,4,3673793,12745969,3674321,12746628,830;2840265200,4,3674326,12746622,3673798,12745963,830;2840274200,4,3674321,12746628,3674398,12746725,122;2840274300,4,3674403,12746719,3674326,12746622,122;2840275100,4,3674398,12746725,3674511,12746860,174;2840275200,4,3674519,12746850,3674403,12746719,174;2840275900,4,3674511,12746860,3674818,12747243,482;2840276000,4,3674824,12747235,3674519,12746850,482;2840280000,4,3674818,12747243,3674870,12747305,80;2840280100,4,3674876,12747296,3674824,12747235,80;2840281000,4,3674870,12747305,3675315,12747760,641;2840281100,4,3675319,12747753,3674876,12747296,640;2840285200,4,3675315,12747760,3675355,12747799,57;2840285300,4,3675359,12747792,3675319,12747753,57;2840285800,4,3675355,12747799,3675474,12747915,168;2840285900,4,3675479,12747908,3675359,12747792,168;2840286800,4,3675474,12747915,3675496,12747937,31;2840286900,4,3675501,12747930,3675479,12747908,31;2840287000,4,3675496,12747937,3676176,12748629,976;2840287100,4,3676182,12748622,3675501,12747930,977;2840290000,4,3676176,12748629,3676467,12749082,518;2840290100,4,3676733,12749562,3676475,12749076,520;2840292200,4,3676725,12749569,3676758,12749632,68;2840292300,4,3676766,12749625,3676733,12749562,67;2840292800,4,3676758,12749632,3677020,12750039,466;2840292900,4,3677023,12750034,3676766,12749625,464;2840294200,4,3677020,12750039,3677584,12750548,778;2840294300,4,3677590,12750536,3677023,12750034,777;2860001700,1,3630024,12706776,3629754,12706685,310;2860001800,1,3629521,12706622,3629612,12706652,104;2860002701,1,3642334,12708221,3641668,12708328,750;2860002702,1,3631650,12707139,3631062,12707035,660;2860002801,1,3635553,12706881,3636060,12707016,575;2860002802,1,3630021,12706790,3630434,12706917,473;2860024300,1,3642913,12707964,3642334,12708221,683;2860024400,1,3642338,12708235,3642917,12707978,683;2860025301,1,3657370,12711418,3657771,12711437,445;2860025304,1,3648952,12709394,3649458,12709656,610;2860025305,1,3648110,12708957,3648531,12709175,506;2860025306,1,3642917,12707978,3642951,12707964,40;2860025313,1,3650310,12710407,3650962,12710995,896;2860025323,1,3656025,12711144,3656484,12711199,514;2860025333,1,3656484,12711199,3656922,12711344,503;2860025401,1,3662181,12712026,3661433,12711938,838;2860025403,1,3648115,12708943,3647726,12708767,461;2860025404,1,3648957,12709379,3648536,12709161,506;2860025405,1,3650318,12710394,3650095,12710179,313;2860025416,1,3656738,12711267,3656487,12711184,288;2860025426,1,3656487,12711184,3656024,12711129,519;2860025436,1,3656024,12711129,3655208,12711437,950;2860058700,1,3662790,12712032,3662181,12712026,676;2860058800,1,3662181,12712041,3662790,12712047,676;2861049900,1,3627757,12706326,3628618,12706344,958;2861050000,1,3629524,12706608,3629234,12706510,334;2861052100,1,3662790,12712047,3663384,12711947,671;2861052200,1,3665530,12711091,3664804,12710974,814;2861052400,1,3665524,12711128,3665796,12711196,308;2861052500,1,3665802,12711155,3665530,12711091,308;2870005900,7,3624249,12656017,3623631,12656207,708;2870006000,7,3623633,12656216,3624250,12656027,706;2870007301,7,3633086,12657829,3632621,12658431,748;2870007401,7,3624250,12656027,3624619,12655955,415;2870017300,7,3633092,12657835,3633538,12657246,725;2870017400,7,3633533,12657240,3633086,12657829,724;2870019311,7,3649438,12658446,3649338,12658434,112;2870019312,7,3637124,12655736,3636842,12655788,316;2870019321,7,3647596,12658814,3646923,12659032,772;2870019322,7,3636842,12655788,3636075,12655929,862;2870019331,7,3646923,12659032,3646358,12659140,636;2870019332,7,3636075,12655929,3635768,12655986,344;2870019342,7,3635768,12655986,3634953,12656137,914;2870019352,7,3634953,12656137,3634240,12656452,845;2870019411,7,3637705,12655638,3637820,12655618,130;2870019412,7,3633538,12657246,3633615,12657145,125;2870019421,7,3646926,12659047,3647599,12658831,771;2870019422,7,3634954,12656146,3635769,12655995,914;2870019431,7,3647599,12658831,3648377,12658580,892;2870019432,7,3635769,12655995,3636076,12655939,344;2870019442,7,3636076,12655939,3636844,12655797,862;2870019452,7,3636844,12655797,3637705,12655638,966;2870031800,7,3649437,12658463,3650156,12658582,805;2870031900,7,3650158,12658566,3649438,12658446,805;2870216800,7,3617510,12659842,3617856,12659701,405;2870216900,7,3623631,12656207,3623074,12656622,724;2870218100,7,3650156,12658582,3650678,12658671,585;2870218200,7,3650680,12658653,3650158,12658566,585;2890006100,7,3670964,12656229,3671529,12656288,630;2890006200,7,3671531,12656271,3670965,12656213,631;2890006701,7,3673894,12656576,3674595,12656758,795;2890006702,7,3671529,12656288,3671543,12656291,15;2890006801,7,3680468,12657045,3679716,12656833,856;2890006802,7,3673885,12656556,3673187,12656381,791;2890019700,7,3680465,12657058,3680937,12657308,571;2890019800,7,3680944,12657294,3680468,12657045,574;2890279000,7,3664324,12655568,3664444,12655612,139;2890279100,7,3670015,12656057,3669315,12655721,833;2890279200,7,3670012,12656071,3670486,12656178,536;2890279300,7,3670487,12656163,3670015,12656057,533;2890279400,7,3670486,12656178,3670964,12656229,532;2890279500,7,3670965,12656213,3670487,12656163,532;2890279800,7,3680937,12657308,3681188,12657498,325;2890279900,7,3683328,12659249,3682821,12658818,681;2900000300,3,3608534,12710425,3608215,12710268,382;2900000400,3,3607601,12710194,3607916,12710204,351;2900000901,1,3610351,12708026,3610930,12707788,678;2900000902,1,3608638,12709806,3608716,12709724,114;2900001001,1,3614424,12706215,3614021,12706444,492;2900001002,1,3610344,12708006,3609810,12708460,724;2900001700,3,3612053,12713057,3611546,12712243,940;2900001800,3,3608530,12710435,3609286,12710904,940;2900003700,3,3612046,12713062,3612298,12713603,562;2900003800,3,3612302,12713600,3612053,12713057,562;2900004113,3,3615882,12721459,3615925,12721851,357;2900004123,3,3612298,12713603,3612877,12714319,929;2900004133,3,3615925,12721851,3616307,12722746,913;2900004201,3,3624975,12727975,3624256,12727756,827;2900004212,3,3621514,12727274,3620800,12726780,911;2900004222,3,3615933,12721848,3615887,12721458,355;2900004232,3,3615887,12721458,3616049,12720458,926;2900011500,1,3615296,12705718,3615286,12705724,11;2900011600,1,3614429,12706229,3614843,12705993,506;2900014111,1,3615301,12705732,3615758,12705479,556;2900014121,1,3618122,12705159,3618620,12705110,553;2900014131,1,3618620,12705110,3619458,12705145,932;2900014211,1,3622200,12705212,3621654,12705122,612;2900014221,1,3618618,12705095,3618121,12705144,554;2900014231,1,3618121,12705144,3617284,12705227,932;2900035100,1,3622846,12705440,3622508,12705310,393;2900035200,1,3622197,12705226,3622414,12705292,248;2900479700,1,3622842,12705454,3622974,12705504,153;2900479800,1,3625956,12706591,3625453,12706515,563;2910000502,3,3625487,12728035,3626076,12728457,789;2910000601,3,3626539,12729106,3626085,12728450,783;2940315000,1,3625956,12706606,3626185,12706603,254;2940315100,1,3627756,12706311,3626991,12706452,858;2950015500,7,3609868,12669188,3609917,12668491,630;2950015600,7,3609914,12668491,3609864,12669188,630;2950015901,7,3613468,12662437,3614052,12662311,660;2950015902,7,3609917,12668491,3610081,12667485,925;2950016001,7,3616573,12660270,3615956,12660828,852;2950016002,7,3612642,12662953,3612042,12663486,821;2950027300,7,3616576,12660276,3617026,12660046,543;2950027400,7,3617025,12660041,3616573,12660270,546;2950192000,7,3603204,12679226,3603810,12679049,691;2950192100,7,3603808,12679035,3603202,12679214,691;2950192200,7,3603810,12679049,3604016,12678986,236;2950192300,7,3605634,12677951,3605017,12678514,859;2950192400,7,3605640,12677957,3605826,12677325,611;2950192500,7,3605985,12676686,3605819,12677323,607;2950192600,7,3605991,12676690,3606376,12676113,674;2950192700,7,3609864,12669188,3609757,12670176,900;2950193000,7,3617026,12660046,3617510,12659842,573;2950193100,7,3617508,12659832,3617025,12660041,574;2970014900,7,3659033,12656102,3659478,12655943,514;2970015000,7,3659474,12655926,3659027,12656083,516;2970247400,7,3650678,12658671,3651321,12658717,715;2970247700,7,3655018,12658093,3654728,12658115,322;2970247800,7,3655611,12658032,3656148,12657835,623;2970247900,7,3659027,12656083,3658578,12656319,542;2970248000,7,3659478,12655943,3659753,12655850,316;2970248100,7,3659750,12655833,3659474,12655926,316;2970248200,7,3659753,12655850,3660288,12655671,615;2970248300,7,3660285,12655654,3659750,12655833,615;2970248400,7,3660288,12655671,3661082,12655491,897;2970248500,7,3661885,12655362,3661080,12655474,899;2970248600,7,3661886,12655379,3662424,12655301,601;2970248700,7,3662423,12655287,3661885,12655362,601;2970248800,7,3662424,12655301,3663211,12655267,875;2970248900,7,3664327,12655554,3664254,12655528,84;3000012300,7,3684833,12661439,3685049,12661768,379;3000012400,7,3685533,12662503,3685323,12662160,384;3000012711,7,3685523,12662512,3685908,12663463,952;3000012721,7,3685908,12663463,3686071,12664267,740;3000012731,7,3686071,12664267,3686193,12664955,628;3000012811,7,3689096,12670395,3688884,12670072,372;3000012821,7,3686084,12664264,3685920,12663458,742;3000012831,7,3685920,12663458,3685533,12662503,957;3000023500,7,3689529,12671057,3689096,12670395,761;3000023600,7,3689082,12670409,3689518,12671069,762;3000028301,7,3693326,12677703,3692884,12677143,699;3000028401,7,3689518,12671069,3689753,12671428,413;3000037400,7,3693678,12678148,3693326,12677703,558;3000037500,7,3693317,12677714,3693667,12678163,558;3000039202,7,3693667,12678163,3694190,12678934,904;3000039302,7,3694300,12680875,3694311,12679930,843;3000464600,7,3683320,12659261,3683833,12659911,815;3000464700,7,3684844,12661429,3684407,12660768,763;3000464800,7,3694279,12680944,3694312,12681796,761;3000464900,7,3694522,12682604,3694329,12681793,756;3010059300,1,3665796,12711196,3666374,12711329,653;3010059400,1,3666958,12711430,3666380,12711292,653;3010062700,1,3666953,12711462,3667710,12711637,855;3010062800,1,3672156,12713772,3671900,12712900,829;3010084700,1,3672145,12713777,3672453,12714393,650;3010084800,1,3672463,12714383,3672156,12713772,646;3010086700,0,3672390,12732276,3672471,12731812,424;3010086800,0,3673141,12729595,3673083,12729741,146;3010087900,1,3672453,12714393,3672819,12714807,550;3010088000,1,3673761,12715725,3673375,12715346,546;3010100000,0,3673153,12729602,3673368,12729078,525;3010107900,1,3673742,12715749,3674314,12716136,723;3010108000,1,3675088,12716430,3674467,12716203,720;3010135100,1,3675086,12716444,3675727,12716576,722;3010135200,1,3675730,12716564,3675088,12716430,724;3010144500,1,3675727,12716576,3675930,12716712,257;3010144600,1,3676493,12717742,3676220,12717175,591;3010146900,0,3675844,12721852,3675054,12721935,881;3010147200,0,3675845,12721865,3676258,12721327,695;3010147300,0,3676248,12721320,3675844,12721852,684;3010154400,0,3676258,12721327,3676273,12721293,34;3010154500,0,3676696,12718934,3676664,12719735,716;3010163300,0,3676709,12718936,3676930,12718170,742;3010163400,0,3677498,12717749,3676918,12718157,752;3010330800,0,3682454,12716785,3683118,12717254,849;3010330900,0,3683125,12717239,3682468,12716748,852;3010331400,0,3682468,12716748,3681715,12716592,855;3010339600,0,3683118,12717254,3683147,12717276,38;3010339700,0,3684530,12717674,3683862,12717513,756;3020411000,0,3684520,12717698,3685150,12718049,765;3020411100,0,3689528,12718906,3688718,12718913,899;3020470200,0,3689528,12718928,3690007,12718924,532;3020470300,0,3690008,12718899,3689528,12718906,532;3020477200,0,3690007,12718924,3690564,12718918,618;3020534200,0,3696222,12717631,3695656,12718085,748;3050592800,10,3578443,12706862,3578409,12706911,59;3050592900,10,3578409,12706911,3578330,12707024,134;3050593000,10,3578416,12706919,3578451,12706869,59;3050593100,10,3578330,12707024,3578241,12707150,151;3050593300,10,3578241,12707150,3577922,12707658,580;3050593400,10,3577930,12707665,3578416,12706919,865;3050593500,10,3577839,12707850,3577930,12707665,195;3050593600,10,3577622,12708407,3577839,12707850,559;3050593800,10,3577922,12707658,3577545,12708598,949;3050593900,10,3577555,12708602,3577622,12708407,191;3050594000,10,3577545,12708598,3577090,12709356,860;3050594100,10,3577090,12709356,3576991,12709480,157;3050594200,10,3576991,12709480,3576974,12709502,28;3050594300,10,3576974,12709502,3576878,12709621,151;3050594400,10,3576616,12709948,3576152,12710470,699;3050594500,10,3576878,12709621,3576616,12709948,415;3050594600,10,3577099,12709362,3577555,12708602,863;3050594700,10,3576998,12709488,3577099,12709362,159;3050594800,10,3576981,12709509,3576998,12709488,27;3050594900,10,3576887,12709627,3576981,12709509,150;3050595000,10,3576161,12710482,3576624,12709954,702;3050595100,10,3576624,12709954,3576887,12709627,416;3050595200,10,3576152,12710470,3575808,12710996,615;3050595300,10,3575759,12711182,3576161,12710482,784;3050595400,10,3575808,12710996,3575698,12711390,377;3050595500,10,3575713,12711395,3575759,12711182,199;3050595600,10,3575698,12711390,3575692,12711429,36;3050595700,10,3575692,12711429,3575688,12711453,22;3050595800,10,3575707,12711432,3575713,12711395,34;3050595900,10,3575688,12711453,3575675,12711710,234;3050596000,10,3575675,12711710,3575675,12711725,13;3050596100,10,3575689,12711710,3575707,12711432,252;3050596200,10,3575689,12711724,3575689,12711710,13;3050596300,10,3575675,12711725,3575677,12711782,52;3050596400,10,3575692,12711782,3575689,12711724,53;3050596900,10,3575677,12711782,3575695,12711984,183;3050597000,10,3575708,12711978,3575692,12711782,178;3050597700,10,3575695,12711984,3575769,12712602,565;3050597800,10,3575785,12712596,3575708,12711978,565;3050598300,10,3575769,12712602,3575778,12712726,112;3050598600,10,3575799,12712721,3575785,12712596,114;3050600500,10,3575922,12713461,3575799,12712721,685;3050600600,10,3576118,12713948,3575922,12713461,493;3050600700,10,3576484,12714439,3576118,12713948,603;3050600800,10,3576114,12714015,3576463,12714474,570;3050600900,10,3576463,12714474,3576960,12714866,656;3050601000,10,3577051,12714900,3576484,12714439,756;3050601100,10,3578165,12717789,3578176,12717808,21;3050601200,10,3578211,12717788,3577970,12717182,611;3050601300,10,3578230,12717823,3578211,12717788,39;3050601400,10,3578176,12717808,3578216,12717879,78;3050601500,10,3578269,12717888,3578230,12717823,73;3050601600,10,3578216,12717879,3578316,12718032,177;3050601700,10,3578365,12718030,3578269,12717888,166;3050601800,10,3578822,12718488,3578365,12718030,658;3050601900,10,3578316,12718032,3578803,12718526,704;3050602000,10,3579211,12718791,3578822,12718488,512;3050602100,10,3578803,12718526,3579188,12718825,506;3050602200,10,3579188,12718825,3579215,12718850,38;3050602300,10,3579280,12718855,3579211,12718791,96;3050602400,10,3579215,12718850,3579347,12718973,183;3050602500,10,3579420,12718992,3579280,12718855,198;3050602600,10,3579347,12718973,3579483,12719115,199;3050602700,10,3579514,12719086,3579420,12718992,135;3050602800,10,3579483,12719115,3579633,12719286,227;3050602900,10,3579669,12719265,3579514,12719086,236;3050603700,10,3579633,12719286,3579946,12719712,519;3050603800,10,3579978,12719693,3579669,12719265,518;3050603900,10,3579946,12719712,3579973,12719754,48;3050604000,10,3580007,12719737,3579978,12719693,50;3050604500,10,3579973,12719754,3580302,12720386,678;3050604600,10,3580334,12720366,3580007,12719737,675;3050604700,10,3580302,12720386,3580513,12720964,573;3050604800,10,3580513,12720964,3580694,12721839,817;3050604900,10,3578685,12706535,3578713,12706495,48;3050605000,10,3578675,12706530,3578594,12706646,138;3050605100,10,3578451,12706869,3578603,12706652,258;3050605200,10,3575778,12712726,3575876,12713430,649;3050605300,10,3576960,12714866,3577400,12715423,705;3050605400,10,3577970,12717182,3577822,12716608,545;3060014300,2,3588238,12705700,3587696,12705459,640;3060014400,2,3587694,12705465,3588237,12705703,640;3060642700,2,3585185,12704984,3586033,12705088,948;3060642800,2,3587696,12705459,3586885,12705139,947;3060643100,2,3588237,12705703,3588776,12705788,606;3060643200,2,3589323,12705772,3588776,12705786,607;3060643300,2,3589323,12705775,3589434,12705773,124;3060643400,2,3589434,12705770,3589323,12705772,124;3060663000,10,3580531,12720909,3580334,12720366,539;3060663100,10,3580728,12721830,3580531,12720909,862;3060663200,10,3580694,12721839,3580790,12722601,697;3060663300,10,3580829,12722629,3580728,12721830,730;3060663400,10,3580790,12722601,3580874,12723274,616;3070022900,7,3594824,12683439,3594518,12683404,341;3070023000,7,3594326,12683378,3594472,12683406,164;3070036700,7,3594823,12683453,3594880,12683458,63;3070036801,7,3597901,12683228,3597797,12683310,138;3070036802,7,3600526,12680187,3600465,12680236,81;3070052600,7,3600532,12680198,3600927,12679942,496;3070052700,7,3601235,12679795,3600976,12679903,303;3070055601,7,3601235,12679808,3601793,12679637,638;3070563900,7,3591387,12683901,3592145,12683466,928;3070564000,7,3594328,12683367,3594220,12683345,122;3070564400,7,3602255,12679501,3602351,12679473,109;3070564500,7,3602349,12679464,3601792,12679628,636;3070564600,7,3602351,12679473,3603204,12679226,973;3070564700,7,3603202,12679214,3602349,12679464,973;3080006600,2,3592332,12707769,3592752,12708013,519;3080006700,2,3592753,12708010,3592334,12707767,518;3080413700,2,3598816,12711379,3598110,12710938,895;3080413800,2,3595027,12709715,3595753,12710187,911;3080414300,2,3592752,12708013,3593376,12708130,700;3080414400,2,3593944,12708420,3594207,12708826,470;3080414500,2,3595030,12709709,3594568,12709365,601;3080414600,2,3593947,12708415,3593376,12708128,701;3080421900,2,3604769,12710376,3605486,12710548,812;3080422000,2,3599450,12711352,3600267,12711207,918;3080422100,2,3607601,12710180,3606893,12710408,816;3080422200,2,3604770,12710362,3604003,12710249,858;3090004300,2,3551239,12680310,3550727,12680112,596;3090004400,2,3550725,12680123,3551237,12680320,595;3090007702,2,3551859,12680477,3552709,12680571,959;3090007703,2,3551237,12680320,3551799,12680474,643;3090007704,2,3551799,12680474,3551859,12680477,67;3090007802,2,3557829,12683199,3557610,12683104,257;3090007803,2,3551860,12680461,3551799,12680458,67;3090007804,2,3551799,12680458,3551239,12680310,639;3090021100,2,3558105,12683316,3557829,12683199,324;3090021200,2,3557825,12683212,3558316,12683452,588;3090027701,2,3559910,12686054,3559628,12685584,530;3090027702,2,3566029,12692472,3565866,12692056,418;3090027801,2,3558316,12683452,3558573,12683647,335;3090027802,2,3560264,12686603,3560628,12687143,634;3090050300,2,3566020,12692477,3566234,12692986,518;3090050400,2,3566237,12692984,3566029,12692472,518;3090167800,2,3548586,12679334,3547831,12679294,885;3090167900,2,3547142,12679762,3547837,12679305,892;3090168000,2,3547141,12679748,3546471,12679738,744;3090168100,2,3546471,12679751,3547142,12679762,744;3090605900,2,3548581,12679346,3549266,12679714,831;3090606000,2,3550727,12680112,3549997,12679908,832;3090606500,2,3566234,12692986,3566588,12693643,715;3090606600,2,3571771,12697415,3570986,12697047,935;3110006300,2,3573452,12698694,3573805,12699035,501;3110006400,2,3573809,12699028,3573456,12698687,499;3110009900,2,3573805,12699035,3574460,12699463,824;3110010000,2,3577298,12699996,3576585,12699794,823;3110015900,2,3577298,12699998,3577694,12700389,566;3110016000,2,3577695,12700388,3577298,12699996,567;3110037900,7,3583740,12684000,3583295,12683920,500;3110038000,7,3583293,12683934,3583739,12684010,499;3110347900,2,3571769,12697424,3572469,12697770,840;3110348000,2,3573456,12698687,3573167,12698381,423;3110349200,7,3575266,12679605,3575303,12679631,47;3110349300,7,3575308,12679620,3575271,12679594,47;3110349400,7,3575303,12679631,3575462,12679740,202;3110349500,7,3583295,12683920,3582494,12683776,898;3110349600,2,3577694,12700389,3578249,12700947,798;3110349700,2,3579891,12702372,3579326,12702105,674;3110350000,7,3583739,12684010,3584402,12684133,743;3110350100,7,3591382,12683888,3590773,12684237,746;3110382200,10,3585392,12669387,3585402,12670277,816;3110382500,10,3585415,12670277,3585421,12669379,819;3110382800,10,3585402,12670277,3585379,12670372,89;3110383800,10,3585392,12670372,3585415,12670277,90;3110383900,10,3585379,12670372,3585304,12670600,222;3110384000,10,3585317,12670601,3585392,12670372,223;3110384100,10,3585304,12670600,3585275,12670673,74;3110384300,10,3585287,12670674,3585317,12670601,74;3110384800,10,3585278,12670697,3585287,12670674,23;3110385000,10,3585275,12670673,3585247,12670739,67;3110386000,10,3585255,12670750,3585278,12670697,55;3110386300,10,3585247,12670739,3585202,12670837,101;3110386400,10,3585215,12670839,3585255,12670750,91;3110386700,10,3585202,12670837,3585156,12670956,119;3110386800,10,3585169,12670957,3585215,12670839,119;3110386900,10,3585156,12670956,3585056,12671528,533;3110387000,10,3585069,12671523,3585169,12670957,527;3110387100,10,3585056,12671528,3585057,12671554,24;3110387200,10,3585070,12671550,3585069,12671523,24;3110387300,10,3585057,12671554,3585120,12671985,396;3110387400,10,3585133,12671981,3585070,12671550,397;3110387500,10,3585120,12671985,3585203,12672340,334;3110387600,10,3585222,12672367,3585133,12671981,362;3110387700,10,3585203,12672340,3585237,12672511,159;3110387800,10,3585250,12672508,3585222,12672367,131;3110387900,10,3585237,12672511,3585334,12673413,823;3110388000,10,3585347,12673411,3585250,12672508,824;3110388100,10,3585334,12673413,3585418,12674290,798;3110388200,10,3585431,12674289,3585347,12673411,798;3110388300,10,3585418,12674290,3585486,12675000,646;3110388400,10,3585499,12674999,3585431,12674289,646;3110388500,10,3585486,12675000,3585512,12675370,335;3110388600,10,3585526,12675367,3585499,12674999,334;3110388700,10,3585512,12675370,3585520,12675635,240;3110388800,10,3585534,12675633,3585526,12675367,240;3110388900,10,3585520,12675635,3585513,12676243,550;3110389000,10,3585526,12676242,3585534,12675633,550;3110389100,10,3585513,12676243,3585502,12676455,191;3110389200,10,3585515,12676454,3585526,12676242,192;3110389300,10,3585502,12676455,3585482,12676699,222;3110389400,10,3585495,12676696,3585515,12676454,220;3110389500,10,3585482,12676699,3585477,12676751,47;3110389600,10,3585491,12676746,3585495,12676696,45;3110389700,10,3585477,12676751,3585450,12677061,282;3110389800,10,3585463,12677058,3585491,12676746,284;3110389900,10,3585450,12677061,3585436,12677220,145;3110390000,10,3585449,12677220,3585463,12677058,147;3110390100,10,3585436,12677220,3585404,12677473,231;3110390200,10,3585404,12677473,3585355,12677736,244;3110390300,10,3585368,12677736,3585449,12677220,475;3110390400,10,3585355,12677736,3585345,12677777,39;3110390500,10,3585358,12677777,3585368,12677736,39;3110390600,10,3585345,12677777,3585338,12677808,30;3110390700,10,3585316,12677943,3585358,12677777,158;3110390800,10,3585232,12678203,3585316,12677943,252;3110390900,10,3585338,12677808,3585124,12678442,620;3110391000,10,3585135,12678446,3585232,12678203,245;3110391100,10,3585124,12678442,3585096,12678503,64;3110391200,10,3585107,12678508,3585135,12678446,64;3110391300,10,3585096,12678503,3584958,12678764,280;3110391400,10,3584958,12678764,3584935,12678802,43;3110391500,10,3584970,12678766,3585107,12678508,278;3110391600,10,3584948,12678803,3584970,12678766,41;3110391700,10,3584935,12678802,3584722,12679134,382;3110391800,10,3584722,12679134,3584697,12679171,43;3110391900,10,3584732,12679138,3584948,12678803,386;3110392000,10,3584709,12679173,3584732,12679138,41;3110392100,10,3584697,12679171,3584592,12679343,194;3110392200,10,3584605,12679343,3584709,12679173,192;3110392300,10,3584592,12679343,3584517,12679480,149;3110392400,10,3584530,12679482,3584605,12679343,151;3110392500,10,3584517,12679480,3584239,12680174,700;3110392600,10,3584252,12680175,3584530,12679482,699;3110392700,10,3584239,12680174,3584198,12680290,114;3110392800,10,3584211,12680290,3584252,12680175,114;3110392900,10,3584198,12680290,3584154,12680416,124;3110393000,10,3584166,12680417,3584211,12680290,125;3110393100,10,3584154,12680416,3584102,12680562,144;3110393200,10,3584115,12680562,3584166,12680417,143;3110393300,10,3584102,12680562,3583844,12681291,717;3110393400,10,3583855,12681297,3584115,12680562,724;3110393500,10,3583844,12681291,3583618,12681991,681;3110393600,10,3583631,12681991,3583855,12681297,675;3110393700,10,3583618,12681991,3583605,12682047,52;3110393800,10,3583618,12682046,3583631,12681991,52;3110393900,10,3583605,12682047,3583575,12682202,145;3110394000,10,3583588,12682204,3583618,12682046,146;3110394100,10,3583575,12682202,3583564,12682271,63;3110394200,10,3583577,12682270,3583588,12682204,61;3110394300,10,3583564,12682271,3583528,12682958,623;3110394400,10,3583541,12682955,3583577,12682270,621;3110394500,10,3583528,12682958,3583537,12683106,135;3110394600,10,3583550,12683104,3583541,12682955,135;3110394700,10,3583537,12683106,3583712,12683944,784;3110394800,10,3583724,12683939,3583550,12683104,782;3110394900,10,3583712,12683944,3583747,12684042,97;3110395000,10,3583759,12684037,3583724,12683939,96;3110395100,10,3583747,12684042,3583785,12684137,96;3110395200,10,3583797,12684133,3583759,12684037,96;3110395300,10,3583785,12684137,3583821,12684221,86;3110395400,10,3583832,12684212,3583797,12684133,81;3110395500,10,3583821,12684221,3583842,12684267,47;3110395600,10,3583853,12684259,3583832,12684212,49;3110395700,10,3583842,12684267,3583963,12684508,256;3110395800,10,3583963,12684508,3584025,12684632,132;3110395900,10,3584038,12684627,3583853,12684259,390;3110396400,10,3584025,12684632,3584056,12684700,70;3110396500,10,3584069,12684695,3584038,12684627,70;3110396600,10,3584165,12684948,3584069,12684695,253;3110396700,10,3584056,12684700,3584157,12684968,267;3110396800,10,3584170,12684964,3584165,12684948,16;3110397300,10,3584157,12684968,3584181,12685050,79;3110397400,10,3584194,12685046,3584170,12684964,78;3110398200,10,3584239,12685240,3584194,12685046,183;3110399000,10,3584181,12685050,3584264,12686028,896;3110399100,10,3584276,12686030,3584239,12685240,718;3110399200,10,3584264,12686028,3583983,12686976,919;3110399300,10,3583992,12686984,3584276,12686030,926;3110399400,10,3583983,12686976,3583767,12687501,532;3110399500,10,3583780,12687499,3583992,12686984,523;3110399600,10,3583767,12687501,3583704,12687799,279;3110399700,10,3583716,12687798,3583780,12687499,280;3110399800,10,3583704,12687799,3583685,12688016,197;3110399900,10,3583698,12688014,3583716,12687798,196;3110400000,10,3583685,12688016,3583788,12688796,719;3110400100,10,3583801,12688792,3583698,12688014,717;3110400200,10,3583788,12688796,3583865,12689022,221;3110400300,10,3583878,12689018,3583801,12688792,221;3110400400,10,3583865,12689022,3583945,12689262,234;3110400500,10,3583945,12689262,3583987,12689435,164;3110400900,10,3584078,12689988,3583878,12689018,909;3110401100,10,3583987,12689435,3584072,12690272,764;3110401500,10,3584071,12690586,3584078,12689988,541;3110401700,10,3584061,12690793,3584071,12690586,188;3110401800,10,3584072,12690272,3584032,12691149,794;3110401900,10,3584045,12691150,3584061,12690793,323;3110402200,10,3584032,12691149,3584019,12691427,251;3110402600,10,3584024,12691611,3584045,12691150,417;3110404100,10,3584019,12691427,3584005,12691724,269;3110407600,10,3583996,12692080,3584024,12691611,425;3110409300,10,3584005,12691724,3583922,12692613,809;3110409400,10,3583935,12692616,3583996,12692080,488;3110409500,10,3583922,12692613,3583880,12692961,317;3110409600,10,3583894,12692958,3583935,12692616,313;3110409700,10,3583880,12692961,3583876,12692997,33;3110409800,10,3583889,12692995,3583894,12692958,33;3110409900,10,3583876,12692997,3583846,12693249,230;3110410000,10,3583859,12693249,3583889,12692995,232;3110410100,10,3583846,12693249,3583841,12693285,33;3110410200,10,3583854,12693285,3583859,12693249,33;3110410300,10,3583841,12693285,3583835,12693335,46;3110410400,10,3583848,12693334,3583854,12693285,45;3110410500,10,3583835,12693335,3583774,12693841,462;3110410600,10,3583787,12693840,3583848,12693334,462;3110410700,10,3583774,12693841,3583756,12694451,554;3110410800,10,3583769,12694450,3583787,12693840,553;3110410900,10,3583756,12694451,3583866,12695064,568;3110411000,10,3583879,12695060,3583769,12694450,566;3110411100,10,3583866,12695064,3583886,12695161,90;3110411200,10,3583899,12695157,3583879,12695060,90;3110411300,10,3583886,12695161,3583871,12696187,936;3110411400,10,3583884,12696185,3583899,12695157,938;3110411500,10,3583871,12696187,3583861,12696231,41;3110411600,10,3583874,12696229,3583884,12696185,41;3110411700,10,3583861,12696231,3583680,12696786,542;3110411800,10,3583690,12696793,3583874,12696229,550;3110411900,10,3583680,12696786,3583333,12697438,706;3110412000,10,3583333,12697438,3582881,12698004,716;3110412100,10,3583340,12697446,3583690,12696793,709;3110412200,10,3582888,12698012,3583340,12697446,717;3110412300,10,3582881,12698004,3582490,12698558,664;3110412400,10,3582502,12698559,3582888,12698012,656;3110412500,10,3582490,12698558,3582295,12699466,861;3110412600,10,3582308,12699466,3582502,12698559,860;3110412900,10,3582295,12699466,3582301,12699719,228;3110413000,10,3578702,12706492,3578675,12706530,46;3110413100,10,3579036,12706018,3578702,12706492,566;3110413200,10,3578713,12706495,3579044,12706025,562;3110413300,10,3578594,12706646,3578443,12706862,257;3110413400,10,3578603,12706652,3578685,12706535,139;3110413700,10,3582301,12699719,3582302,12699824,95;3110413800,10,3579044,12706025,3579218,12705812,273;3120019500,2,3582871,12703481,3582452,12703191,533;3120019600,2,3582450,12703198,3582868,12703486,533;3120042400,2,3598812,12711415,3599450,12711352,712;3120042500,2,3599448,12711331,3598816,12711379,705;3120783400,2,3579997,12702412,3580034,12702426,44;3120783500,2,3582452,12703191,3581647,12702886,945;3120783800,2,3582868,12703486,3583632,12704010,970;3120783900,2,3585186,12704978,3584397,12704528,968;3120786300,2,3589434,12705773,3589922,12705761,541;3120786400,2,3589922,12705758,3589434,12705770,541;3120786500,2,3589922,12705761,3590467,12705748,605;3120786600,2,3592334,12707767,3591785,12706970,945;3120813200,10,3582314,12699718,3582308,12699466,227;3120813400,10,3582302,12699824,3582291,12700022,180;3120813800,10,3582288,12700144,3582314,12699718,387;3120814100,10,3582291,12700022,3582260,12700225,187;3120814200,10,3582252,12700317,3582288,12700144,162;3120814600,10,3582165,12700576,3582252,12700317,254;3120814700,10,3582260,12700225,3582097,12700694,462;3120814800,10,3582110,12700695,3582165,12700576,124;3120814900,10,3582097,12700694,3582001,12700859,184;3120815000,10,3582001,12700859,3581610,12701319,602;3120815100,10,3582013,12700862,3582110,12700695,184;3120815200,10,3581616,12701328,3582013,12700862,610;3120815400,10,3581610,12701319,3581153,12701932,753;3120815700,10,3581166,12701932,3581616,12701328,742;3120815800,10,3581153,12701932,3581121,12701988,62;3120815900,10,3581133,12701990,3581166,12701932,64;3120816100,10,3581121,12701988,3581049,12702124,146;3120816400,10,3581059,12702130,3581133,12701990,150;3120817000,10,3581049,12702124,3580855,12702596,478;3120817200,10,3580831,12702712,3581059,12702130,585;3120817500,10,3580855,12702596,3580751,12702957,346;3120817600,10,3580763,12702959,3580831,12702712,236;3120817700,10,3580751,12702957,3580732,12703029,69;3120818100,10,3580732,12703029,3580727,12703046,16;3120818200,10,3580743,12703033,3580763,12702959,70;3120818300,10,3580693,12703219,3580743,12703033,177;3120818700,10,3580633,12703438,3580693,12703219,209;3120819500,10,3580727,12703046,3580470,12704001,909;3120819600,10,3580481,12704003,3580633,12703438,538;3120819700,10,3580470,12704001,3580419,12704161,155;3120819800,10,3580435,12704167,3580481,12704003,156;3120819900,10,3579213,12705802,3579036,12706018,277;3120820000,10,3579249,12705762,3579213,12705802,53;3120820100,10,3580419,12704161,3580297,12704486,323;3120820200,10,3579218,12705812,3579257,12705769,58;3120820300,10,3580313,12704498,3580435,12704167,329;3120820400,10,3580297,12704486,3580235,12704624,142;3120820500,10,3580235,12704624,3580221,12704650,28;3120820600,10,3580245,12704631,3580313,12704498,142;3120820700,10,3580233,12704653,3580245,12704631,24;3120820800,10,3579631,12705406,3579249,12705762,533;3120820900,10,3580221,12704650,3580168,12704748,106;3120821000,10,3579257,12705769,3579638,12705412,532;3120821100,10,3580168,12704748,3580133,12704806,65;3120821200,10,3580177,12704753,3580233,12704653,109;3120821300,10,3580142,12704811,3580177,12704753,65;3120821400,10,3579789,12705256,3579631,12705406,222;3120821500,10,3580133,12704806,3579789,12705256,559;3120821600,10,3579638,12705412,3579797,12705262,222;3120821700,10,3579797,12705262,3580142,12704811,561;3120821800,10,3575876,12713430,3576114,12714015,593;3120821900,10,3577431,12715401,3577051,12714900,622;3120822000,10,3577400,12715423,3577592,12715864,453;3120822100,10,3577632,12715878,3577431,12715401,487;3120822200,10,3577592,12715864,3577608,12715920,54;3120822300,10,3577642,12715913,3577632,12715878,33;3120822400,10,3577608,12715920,3577635,12716017,93;3120822500,10,3577669,12716010,3577642,12715913,93;3120822600,10,3577693,12716103,3577669,12716010,88;3120822700,10,3577635,12716017,3577683,12716204,177;3120822800,10,3577683,12716204,3577789,12716622,396;3120822900,10,3577822,12716608,3577693,12716103,478;3120823000,10,3577946,12717235,3578165,12717789,558;3120823100,10,3577789,12716622,3577946,12717235,580;3120823200,10,3580909,12723268,3580829,12722629,585;3120823300,10,3580874,12723274,3580937,12723772,455;3120823400,10,3580964,12723747,3580909,12723268,437;3120823500,10,3580967,12723770,3580964,12723747,21;3120823600,10,3580937,12723772,3580941,12723805,30;3120823700,10,3580987,12723926,3580967,12723770,143;3120823800,10,3580941,12723805,3580962,12723966,148;3120823900,10,3580962,12723966,3580977,12724085,109;3120824000,10,3581013,12724126,3580987,12723926,183;3120824100,10,3580977,12724085,3580995,12724240,142;3120824200,10,3581029,12724258,3581013,12724126,120;3120824300,10,3580995,12724240,3581000,12724344,94;3120824400,10,3581035,12724343,3581029,12724258,78;3120824500,10,3581000,12724344,3580991,12724509,150;3120824600,10,3581039,12724495,3581035,12724343,137;3120824700,10,3580991,12724509,3580835,12725000,481;3120824900,10,3580835,12725000,3580412,12725650,759;3120825100,10,3580959,12725000,3581039,12724495,467;3120825200,10,3580515,12725486,3580959,12725000,675;3180013300,7,3544266,12666499,3543738,12666270,622;3180013400,7,3543733,12666284,3544262,12666512,622;3180020701,7,3544262,12666512,3544305,12666530,50;3180020702,7,3546678,12667404,3546995,12667565,381;3180020801,7,3546511,12667306,3546059,12667096,537;3180020802,7,3550649,12668310,3550280,12668297,409;3180027300,7,3550648,12668327,3550853,12668335,227;3180027400,7,3551190,12668348,3550911,12668315,310;3180039500,7,3543738,12666270,3543584,12666203,181;3180039600,7,3541970,12665468,3541719,12665294,320;3180039700,7,3541415,12665044,3541690,12665286,377;3180039800,7,3541965,12665480,3542622,12665801,786;3180252200,7,3530904,12656387,3531054,12656456,177;3180252300,7,3531057,12656444,3530909,12656374,177;3180252400,7,3531054,12656456,3531385,12656590,387;3180252500,7,3541422,12665033,3541224,12664820,293;3180253100,7,3551188,12668364,3551362,12668399,195;3180253200,7,3557096,12669500,3556482,12669346,696;3190002700,7,3559490,12669684,3559640,12669669,167;3190002800,7,3559975,12669620,3559705,12669645,301;3190009500,7,3559976,12669633,3560674,12669558,778;3190009600,7,3572442,12676729,3572206,12676539,313;3190026500,7,3572878,12677104,3572442,12676729,591;3190026600,7,3572437,12676738,3572874,12677111,591;3190280600,7,3557093,12669513,3557402,12669609,353;3190280700,7,3559489,12669664,3558731,12669752,845;3190281500,7,3572874,12677111,3572938,12677173,91;3190281600,7,3574777,12679255,3574406,12678955,494;3190281900,7,3574772,12679266,3575266,12679605,628;3190282000,7,3575271,12679594,3574777,12679255,628;3260036100,2,3500312,12748529,3500331,12747919,557;3260036611,2,3501035,12744155,3500918,12744628,451;3260036612,2,3501400,12737743,3501258,12738441,656;3260036621,2,3500918,12744628,3500699,12745436,777;3260036622,2,3501258,12738441,3501242,12738520,75;3260036632,2,3501242,12738520,3501214,12738656,128;3260036642,2,3501214,12738656,3501131,12739081,399;3260036652,2,3501131,12739081,3501154,12739923,771;3260036662,2,3501180,12742450,3501155,12743422,888;3260036672,2,3501155,12743422,3501035,12744155,686;3260036711,2,3500331,12747919,3500521,12747107,777;3260036721,2,3500928,12744631,3501044,12744158,451;3260036731,2,3501044,12744158,3501195,12743421,696;3260036741,2,3501195,12743421,3501217,12742451,886;3260036751,2,3501217,12742451,3501224,12741608,771;3260036761,2,3501138,12739083,3501221,12738658,398;3260036771,2,3501221,12738658,3501249,12738523,128;3260036781,2,3501249,12738523,3501265,12738443,75;3260036791,2,3501265,12738443,3501408,12737745,656;3260039800,2,3501536,12737081,3501400,12737743,623;3260039900,2,3501408,12737745,3501545,12737083,623;3260041611,2,3506527,12727093,3506444,12727109,92;3260041621,2,3506444,12727109,3506386,12727120,66;3260041631,2,3506386,12727120,3506271,12727146,130;3260041641,2,3506271,12727146,3506209,12727164,71;3260041651,2,3506209,12727164,3505762,12727472,577;3260041661,2,3503371,12730170,3503155,12730831,650;3260041671,2,3503155,12730831,3502986,12731581,710;3260041681,2,3502809,12732328,3502710,12732776,423;3260041691,2,3502710,12732776,3502636,12733111,317;3260041711,2,3501545,12737083,3501718,12736248,786;3260041721,2,3502734,12732784,3502837,12732338,423;3260041731,2,3502837,12732338,3502993,12731583,711;3260041741,2,3503162,12730833,3503377,12730174,648;3260041751,2,3503377,12730174,3503808,12729533,764;3260041761,2,3506211,12727175,3506272,12727158,70;3260041771,2,3506272,12727158,3506387,12727132,130;3260041781,2,3506387,12727132,3506446,12727120,66;3260041791,2,3506446,12727120,3506528,12727105,92;3260049900,2,3506918,12726930,3506527,12727093,464;3260050000,2,3506528,12727105,3506921,12726937,467;3260051101,2,3507181,12726704,3506918,12726930,358;3260051201,2,3506921,12726937,3507432,12726571,661;3260925600,2,3508011,12726404,3508056,12726392,52;3260925700,2,3508218,12726330,3508097,12726367,139;3260925800,2,3508775,12726052,3509007,12725896,294;3260925900,2,3508997,12725875,3508765,12726030,294;3260926000,2,3509007,12725896,3509692,12725613,808;3260926100,2,3510836,12724555,3510272,12725109,811;3290005101,2,3522402,12696203,3522311,12696786,540;3290005201,2,3523136,12699984,3522986,12699750,270;3290006700,2,3522371,12695679,3522402,12696203,483;3290006800,2,3522413,12696205,3522380,12695676,489;3290011300,2,3523411,12700404,3523136,12699984,490;3290011400,2,3523128,12699991,3523401,12700412,488;3290198300,2,3521810,12694966,3522371,12695679,928;3290198400,2,3522380,12695676,3521816,12694952,938;3290198500,2,3523401,12700412,3523423,12700447,40;3290198600,2,3524150,12701364,3524034,12701110,267;3290198700,2,3524139,12701368,3524293,12702211,796;3290198800,2,3524675,12703854,3524587,12702990,793;3290198900,2,3524664,12703854,3524857,12704872,984;3290199000,2,3526157,12709660,3526448,12708737,904;3300002300,2,3512502,12724619,3512749,12724698,283;3300002400,2,3512990,12724779,3512803,12724708,217;3300003301,2,3512987,12724793,3513514,12725112,659;3300003401,2,3522505,12722533,3521891,12723118,878;3300010900,2,3522740,12722088,3522505,12722533,482;3300011000,2,3522513,12722539,3522745,12722092,482;3300014301,2,3522745,12722092,3523098,12721373,764;3300014302,2,3525951,12714923,3525973,12714786,127;3300014401,2,3525757,12715564,3525739,12715703,128;3300014402,2,3525863,12711563,3525852,12711627,60;3300016900,2,3525951,12711054,3525900,12711346,272;3300017000,2,3525867,12711564,3525897,12711393,159;3300222700,2,3508221,12726344,3508775,12726052,673;3300222800,2,3508765,12726030,3508218,12726330,668;3300222900,2,3510839,12724562,3510859,12724553,24;3300223000,2,3512504,12724610,3511703,12724394,916;3300223300,2,3525956,12711055,3526055,12710356,647;3300223400,2,3526152,12709659,3526051,12710355,646;3390005900,7,3485980,12648321,3485634,12647934,523;3390006000,7,3485627,12647943,3485974,12648330,523;3390007301,7,3485974,12648330,3486317,12648713,518;3390007302,7,3486317,12648713,3487002,12649188,885;3390007401,7,3486324,12648703,3485980,12648321,518;3390007402,7,3500535,12649242,3500292,12649281,273;3390023500,7,3500917,12649180,3500535,12649242,428;3390023600,7,3500537,12649254,3500919,12649192,428;3390258500,7,3484326,12646375,3484732,12646938,690;3390258600,7,3484738,12646932,3484333,12646371,687;3390258700,7,3484732,12646938,3485077,12647328,523;3390258800,7,3485634,12647934,3485454,12647733,271;3390259100,7,3500919,12649192,3501634,12649074,801;3390259200,7,3501633,12649062,3500917,12649180,801;3400020900,7,3510232,12648145,3509682,12648157,610;3400021000,7,3509682,12648170,3510232,12648158,611;3400021501,7,3510232,12648158,3510513,12648150,312;3400034100,7,3506642,12647947,3506513,12647956,143;3400034200,7,3503560,12648398,3503700,12648374,157;3400034300,7,3503558,12648386,3503052,12648520,575;3400034400,7,3502565,12648729,3503055,12648532,573;3400034500,7,3509682,12648157,3509494,12648147,209;3400129400,7,3501634,12649074,3502106,12648925,542;3400129500,7,3502561,12648716,3502102,12648913,540;3400130200,7,3513520,12648109,3513876,12648114,395;3400130600,7,3519191,12648671,3518757,12648454,521;3410013900,7,3530204,12655955,3529921,12655775,354;3410014000,7,3529688,12655641,3529855,12655747,209;3410130500,7,3530199,12655967,3530630,12656239,539;3410130600,7,3530635,12656227,3530204,12655955,538;3410130700,7,3530630,12656239,3530904,12656387,333;3410130800,7,3530909,12656374,3530635,12656227,332;3420009300,2,3528685,12678594,3528355,12678840,429;3420009400,2,3528360,12678847,3528689,12678603,428;3420009702,2,3542500,12680244,3542108,12680187,438;3420009802,2,3539694,12680673,3539811,12680681,129;3420029500,2,3532594,12680037,3532968,12680436,551;3420029600,2,3533354,12680818,3532978,12680422,551;3420029700,2,3533344,12680834,3533690,12681060,437;3420029800,2,3538835,12680651,3538657,12680735,212;3420159400,2,3528355,12678840,3527766,12679205,740;3420159500,2,3527596,12679241,3527720,12679227,139;3420159600,2,3527596,12679228,3527114,12679212,535;3420159700,2,3526649,12679334,3527114,12679226,535;3420160400,2,3546471,12679738,3546102,12679777,413;3420160500,2,3545852,12679921,3545956,12679856,130;3420161200,2,3545846,12679909,3545102,12680388,933;3420161300,2,3545107,12680400,3545852,12679921,933;3420161800,2,3543019,12680419,3542941,12680384,92;3420161900,2,3542498,12680257,3542867,12680367,422;3420162000,2,3545102,12680388,3544620,12680683,598;3420162100,2,3543016,12680432,3543217,12680526,240;3420361600,2,3523229,12682560,3523770,12682234,678;3420361700,2,3523899,12682070,3523788,12682201,172;3420362200,2,3523906,12682078,3524081,12681837,293;3420362300,2,3525198,12680839,3524712,12681252,658;3420370501,2,3526210,12679756,3526167,12679819,74;3420370601,2,3525203,12680847,3525682,12680364,690;3420370701,2,3526644,12679322,3526249,12679699,561;3520031101,0,3583087,12911099,3583052,12911446,316;3520031102,0,3584093,12908734,3584003,12908836,137;3520031201,0,3581010,12918274,3581220,12917433,833;3520031202,0,3583099,12910734,3583115,12910369,331;3520040700,0,3584495,12908444,3584093,12908734,519;3520040800,0,3584100,12908743,3584498,12908452,515;3520811500,0,3587174,12906153,3587052,12906319,202;3520811600,0,3587059,12906328,3587182,12906162,203;3520811700,0,3587052,12906319,3586523,12907043,880;3520811800,0,3584498,12908452,3585232,12908112,877;3520900200,0,3581006,12918267,3580524,12918656,641;3520900300,0,3580528,12918664,3581010,12918274,642;3521194400,0,3572145,12919363,3572823,12919509,765;3521194500,0,3580524,12918656,3579832,12919108,873;3521194800,0,3587182,12906162,3587794,12905672,816;3521194900,0,3589169,12902604,3589182,12903534,851;3530025702,0,3613342,12809856,3613336,12810012,140;3530025703,0,3613355,12817343,3613761,12817861,649;3530025704,0,3613761,12817861,3614024,12818199,421;3530025802,0,3616143,12825961,3616146,12825852,98;3530025803,0,3613770,12817852,3613366,12817330,649;3530025804,0,3612526,12813209,3612692,12812668,521;3530032100,0,3613391,12809195,3613342,12809856,598;3530032200,0,3613392,12809431,3613419,12809023,369;3530038300,0,3615655,12827257,3615965,12826644,651;3530038400,0,3616134,12825960,3615957,12826638,647;3530114900,0,3615648,12827251,3615525,12827478,246;3530115000,0,3615534,12827486,3615655,12827257,246;3530271200,0,3620407,12800113,3619855,12800183,616;3530271400,0,3619856,12800202,3620468,12800120,683;3530271500,0,3619855,12800183,3619787,12800191,76;3530271600,0,3619787,12800191,3619701,12800201,96;3530271700,0,3619788,12800211,3619856,12800202,76;3530271800,0,3619702,12800221,3619788,12800211,96;3530272800,0,3618612,12800737,3619108,12800341,662;3530273100,0,3618600,12800722,3617914,12801360,964;3530273200,0,3617920,12801381,3618612,12800737,974;3530273300,0,3613427,12808900,3613488,12808086,736;3530273400,0,3617914,12801360,3617176,12801532,834;3530273500,0,3613423,12808955,3613427,12808900,49;3530273600,0,3613408,12808953,3613404,12809021,62;3530273700,0,3613419,12809023,3613423,12808955,62;3530273800,0,3613404,12809021,3613391,12809195,157;3530274300,0,3612513,12813204,3612470,12813353,142;3530274400,0,3612483,12813358,3612526,12813209,142;3530274600,0,3612470,12813353,3612576,12814262,863;3530274700,0,3613143,12816987,3613096,12816887,104;3530274800,0,3613083,12816896,3613128,12816998,105;3530274900,0,3613366,12817330,3613143,12816987,397;3530275000,0,3613128,12816998,3613355,12817343,402;3550056100,0,3613976,12830878,3613945,12830936,62;3550056300,0,3613954,12830944,3613985,12830888,61;3550061800,0,3613535,12832370,3613583,12832079,267;3550066000,0,3613524,12832367,3613513,12832424,53;3550066100,0,3613524,12832427,3613535,12832370,53;3550068900,0,3613513,12832424,3613430,12832900,438;3550069000,0,3613397,12833158,3613411,12833074,77;3550074100,0,3613385,12833155,3613372,12833235,74;3550074200,0,3613383,12833238,3613397,12833158,74;3550080900,0,3613372,12833235,3613069,12833882,677;3550081000,0,3613077,12833889,3613383,12833238,682;3550086600,0,3613069,12833882,3613032,12833942,68;3550086800,0,3613042,12833951,3613077,12833889,68;3550090300,0,3613032,12833942,3612958,12834068,140;3550090400,0,3612861,12834263,3612929,12834146,130;3550092900,0,3612849,12834252,3612820,12834304,57;3550093100,0,3612830,12834313,3612861,12834263,56;3550103500,0,3612820,12834304,3612451,12835150,866;3550103600,0,3612047,12835727,3612414,12835275,589;3550116800,0,3612041,12835712,3611928,12835763,134;3550117100,0,3611931,12835777,3612047,12835727,136;3550119800,0,3611044,12836044,3611105,12836025,70;3550120000,0,3611928,12835763,3611185,12835987,848;3550123400,0,3610923,12836080,3611044,12836044,138;3550123800,0,3610920,12836067,3610883,12836079,43;3550124400,0,3610886,12836094,3610923,12836080,44;3550125200,0,3608662,12836073,3608550,12836062,125;3550125700,0,3608549,12836074,3608662,12836085,125;3550126100,0,3610883,12836079,3610583,12836168,342;3550126200,0,3609170,12836120,3608662,12836073,564;3550126700,0,3610586,12836184,3610886,12836094,343;3550126900,0,3608662,12836085,3609169,12836133,565;3550127200,0,3609213,12836122,3609170,12836120,48;3550128100,0,3609169,12836133,3609212,12836136,48;3550128200,0,3609652,12836163,3609213,12836122,488;3550128600,0,3609212,12836136,3609651,12836180,488;3550128800,0,3609704,12836167,3609652,12836163,59;3550129100,0,3610583,12836168,3610235,12836215,390;3550129200,0,3610083,12836203,3609704,12836167,421;3550129300,0,3609651,12836180,3609704,12836184,59;3550129700,0,3610235,12836231,3610586,12836184,393;3550129800,0,3609704,12836184,3610082,12836220,421;3550129900,0,3610235,12836215,3610083,12836203,169;3550130400,0,3610082,12836220,3610235,12836231,170;3550132800,0,3608550,12836062,3607813,12836002,819;3550133300,0,3607008,12836558,3607115,12836255,300;3550139400,0,3606997,12836555,3606990,12837262,638;3550139500,0,3607002,12837262,3607008,12836558,636;3550146600,0,3607005,12838366,3607003,12837616,675;3550146800,0,3606990,12837262,3606990,12837569,276;3550151500,0,3607007,12838570,3607005,12838366,184;3550151600,0,3606992,12838366,3606991,12838570,184;3570003700,0,3592208,12894590,3592245,12895449,777;3570003800,0,3592251,12895448,3592212,12894589,778;3570480900,0,3588812,12887442,3589226,12888386,971;3570481000,0,3592212,12894589,3591802,12893868,821;3570481300,0,3591714,12900675,3592226,12900268,680;3570481400,0,3592245,12895449,3592591,12896358,927;3600020300,0,3587704,12878692,3587752,12878373,294;3600020400,0,3587704,12878523,3587678,12879257,664;3600020503,0,3587452,12876076,3587609,12876428,363;3600020602,0,3587752,12878373,3587842,12878048,311;3600021001,0,3587678,12879257,3587670,12879713,412;3600448800,0,3587780,12880728,3587747,12880434,268;3600749300,0,3588826,12887436,3588570,12886415,965;3690036400,0,3595452,12845553,3595974,12845444,587;3690036500,0,3595970,12845421,3595449,12845531,587;3690148100,0,3606994,12839238,3606814,12839725,495;3690148300,0,3603741,12841196,3604115,12841100,425;3690154900,0,3603739,12841175,3603666,12841187,81;3690155000,0,3603669,12841208,3603741,12841196,81;3690157100,0,3603666,12841187,3603037,12841294,708;3690157200,0,3602220,12842911,3602518,12842198,743;3690159400,0,3600894,12842821,3600751,12842785,163;3690159800,0,3599267,12842764,3599821,12842697,619;3690159900,0,3599264,12842735,3598957,12842773,343;3690160000,0,3598959,12842802,3599267,12842764,343;3690160500,0,3602210,12842894,3601570,12842997,750;3690160600,0,3600889,12842853,3601565,12843026,766;3690160700,0,3598957,12842773,3598460,12842833,554;3690160800,0,3597960,12843046,3598431,12842866,551;3690162700,0,3597954,12843034,3597516,12843499,648;3690162800,0,3597525,12843507,3597960,12843046,640;3690167500,0,3597516,12843499,3597125,12844228,788;3690167600,0,3595974,12845444,3596203,12845394,259;3690694600,0,3589471,12850526,3589465,12850129,360;3690694700,0,3589526,12849868,3589474,12850006,137;3690694800,0,3589540,12849879,3589609,12849765,128;3690694900,0,3589595,12849749,3589526,12849868,133;3690695400,0,3593878,12846300,3594614,12845760,952;3690695500,0,3595449,12845531,3594608,12845740,955;3690697500,0,3606991,12838570,3606994,12839238,602;3690697600,0,3607011,12839239,3607007,12838570,603;3690707401,0,3590219,12849368,3589595,12849749,785;3690707501,0,3589609,12849765,3590318,12849345,886;3690708301,0,3591326,12848862,3590777,12849129,656;3690708701,0,3590318,12849345,3590783,12849149,545;3690710001,0,3591101,12848998,3591545,12848772,533;3690710501,0,3592139,12848465,3592370,12848348,277;3690710601,0,3592370,12848348,3592642,12848206,329;3880009800,0,3532510,12905132,3532814,12904517,676;3880025101,0,3538096,12905253,3537619,12905096,549;3880025202,0,3537616,12905110,3538093,12905266,549;3880025203,0,3538093,12905266,3538809,12905541,834;3880407700,0,3537619,12905096,3537088,12904904,615;3880841400,0,3529856,12908345,3530220,12907962,533;3880841700,0,3532350,12905658,3532510,12905132,512;3880841800,0,3532504,12905130,3532144,12905804,772;2960028200,14,3637540,12694828,3637326,12694846,309;2940032802,14,3629273,12685756,3629253,12685704,52;2010099400,11,3728843,12694856,3728125,12694952,801;2860172212,15,3648437,12705631,3648376,12705194,397;2141056500,13,3693698,12693377,3693605,12693252,152;2980310700,13,3666945,12678691,3666837,12678702,120;2940315300,14,3632473,12687949,3631881,12687379,833;2141056300,13,3696408,12696132,3696493,12696266,151;2980318200,13,3668712,12678299,3669471,12678382,848;2980319400,13,3663966,12678273,3664414,12678381,506;2980032800,15,3667769,12677696,3667478,12677748,624;2884770400,13,3684489,12690609,3684535,12690610,52;2980034000,15,3659371,12687101,3659386,12686635,739;2980318600,13,3668711,12678286,3668652,12678288,66;2960028000,14,3637595,12695452,3637552,12694836,579;2884766900,13,3682837,12690051,3682518,12689674,489;2940035600,14,3631137,12686746,3630751,12686427,516;2130054800,11,3741484,12686661,3741866,12687381,783;2980034400,15,3659386,12686635,3658886,12686162,705;2940337200,13,3634957,12680619,3634683,12680802,346;2940033600,14,3623758,12678890,3624352,12679150,702;2940334800,13,3634683,12680802,3634006,12681190,828;2250094400,11,3732131,12692792,3731982,12692856,175;2333264100,12,3713266,12700144,3713536,12700220,307;2980315800,13,3657464,12677979,3657025,12677712,543;2940035200,14,3618448,12677431,3618937,12677444,543;2960237500,13,3644670,12678017,3644847,12677902,221;2884771200,13,3678473,12688573,3678506,12688611,50;2960241200,13,3645018,12677805,3645114,12677761,113;2940337400,13,3635583,12680245,3635470,12680299,134;2141054700,13,3692412,12691959,3692348,12691908,86;2860172102,15,3649516,12702332,3649302,12702726,426;2250095500,11,3730930,12693197,3731164,12693130,266;2940332400,13,3630857,12682529,3630181,12682861,808;2940334900,13,3634010,12681202,3634687,12680838,820;2884768300,13,3680915,12689202,3680884,12689211,36;2940337000,13,3629976,12682960,3629922,12682986,64;2884767700,13,3682891,12690121,3683652,12690552,936;2970271400,13,3653623,12676819,3652777,12676636,955;2940032100,14,3629679,12685258,3629582,12684859,879;2141051500,13,3693657,12691628,3693620,12691641,42;2940033102,14,3627935,12682693,3627626,12681744,921;2940034900,14,3619169,12677479,3619655,12677541,543;2970271000,13,3651940,12676400,3651899,12676399,46;2940032500,14,3629292,12685436,3629445,12685490,308;2884771000,13,3678594,12688700,3678621,12688726,37;2010098800,11,3729540,12694493,3729845,12693982,567;2960027900,14,3637311,12694858,3637579,12695461,618;2940336100,13,3625694,12683767,3625729,12683737,47;2884771100,13,3678513,12688601,3678480,12688563,50;2940336700,13,3635936,12680122,3636148,12680023,252;2960244000,13,3647412,12677202,3647718,12677032,372;2960239500,13,3636898,12679641,3636342,12679882,654;2940333500,13,3627321,12683164,3627535,12683219,243;2141050600,13,3692454,12691481,3692099,12691378,405;2160116600,11,3737028,12688271,3737198,12688131,226;2250092600,11,3734977,12690598,3734689,12690901,417;2860170500,15,3656444,12697338,3656458,12697672,546;2980320200,15,3666794,12678826,3666620,12679185,375;2141053800,13,3692539,12691718,3692499,12691940,205;2141057500,13,3695555,12688405,3695086,12688559,581;2940333100,13,3627323,12683151,3627197,12683132,141;2860172111,15,3649302,12702726,3649139,12703050,342;2141049700,13,3696607,12687519,3697015,12686864,751;2940335300,13,3634970,12680648,3635475,12680314,636;2010099500,11,3725638,12694925,3726161,12694889,583;2860169100,15,3658773,12692355,3658644,12692736,370;2980312600,13,3654833,12676681,3654696,12676680,151;2980324400,13,3667295,12678608,3667055,12678662,271;2240898600,11,3739517,12686367,3738986,12686615,631;2884766100,13,3686770,12692129,3686729,12692113,49;2980324600,15,3666372,12678723,3666462,12678735,101;2980310400,13,3666837,12678702,3666372,12678709,516;2940031700,14,3629569,12684872,3630016,12685544,782;2960242400,13,3640365,12679140,3640583,12679172,243;2980311800,13,3663920,12678252,3663572,12678195,389;2980312200,13,3653958,12676788,3653731,12676815,254;2980028601,15,3662112,12684300,3661629,12684804,700;2980318500,13,3661128,12677829,3661596,12677890,523;2980316700,13,3656502,12677413,3656580,12677460,96;2141056600,13,3693598,12693260,3693691,12693387,153;2940332200,13,3633080,12681619,3633200,12681573,139;2860172502,15,3648666,12706854,3648569,12706245,556;2980311200,13,3662247,12677970,3662015,12677925,261;2980318900,13,3654833,12676695,3655529,12676857,789;2860168000,15,3657406,12695055,3657660,12694384,668;2960028700,14,3637142,12694533,3637311,12694858,347;2980314600,13,3667163,12678676,3667417,12678604,289;2960241100,13,3645110,12677749,3645014,12677792,114;2884767200,13,3682830,12690061,3682891,12690121,86;2960237000,13,3648324,12676699,3648507,12676607,219;2960241500,13,3645789,12677639,3646024,12677655,262;2860167700,15,3657633,12694361,3657378,12695045,681;2980033104,15,3666639,12679201,3666906,12678706,532;2980028603,15,3661193,12685251,3660730,12685729,669;2250093000,11,3733786,12691860,3733182,12692256,761;2141051600,13,3693623,12691655,3693661,12691642,43;2960237200,13,3640900,12679164,3641615,12679024,804;2940095100,14,3629273,12685756,3629541,12685553,348;2940333800,13,3627762,12683281,3627592,12683224,196;2140191000,12,3703561,12698469,3704228,12698473,740;2980031900,15,3667491,12677765,3667926,12677410,581;2884768000,13,3680918,12689215,3681034,12689185,132;2334282800,12,3710044,12699544,3710754,12699515,795;2960237800,13,3644418,12678160,3644670,12678017,307;2884765600,13,3684966,12690679,3684535,12690597,484;2260138400,11,3731982,12692856,3731159,12693107,941;2960243800,13,3645114,12677761,3645305,12677694,221;2250273800,11,3734990,12690618,3735438,12690119,667;2860172403,15,3648652,12706856,3648661,12706970,104;2980313600,13,3675245,12681623,3675496,12681801,331;2980320600,13,3653623,12676832,3653731,12676828,120;2960244900,13,3643563,12678615,3643019,12678643,856;2250092900,11,3733796,12691882,3734254,12691405,662;2884769300,13,3678066,12687995,3677963,12687843,177;2884766600,13,3686729,12692113,3686295,12691850,538;2940336000,13,3625724,12683728,3625689,12683758,47;2970271900,13,3651322,12676485,3651239,12676515,96;2980316200,13,3656225,12677230,3656184,12677206,50;2141054800,13,3692340,12691915,3692408,12691972,92;2960238900,13,3637008,12679608,3636898,12679641,125;2980313700,13,3675504,12681791,3675245,12681609,340;2980028704,15,3661642,12684825,3662126,12684328,697;2141053200,13,3692309,12691862,3692340,12691915,59;2940033900,14,3623907,12679162,3623763,12678877,874;2980320400,13,3675502,12683238,3675603,12683740,462;2980315200,13,3662824,12678378,3662740,12678388,96;2980322400,15,3666932,12678714,3666912,12678727,366;2860169200,15,3658644,12692736,3658276,12693382,709;2980316800,15,3667139,12678282,3667174,12678214,72;2960238500,13,3640368,12679113,3640266,12679094,115;2240898500,11,3738992,12686627,3739520,12686380,628;2884771500,13,3688747,12691811,3689492,12691243,978;2950032400,14,3606287,12677235,3607067,12677375,874;2884766000,13,3688641,12691903,3688747,12691811,143;2980311000,13,3664615,12678420,3665045,12678486,481;2980312500,13,3653960,12676801,3654696,12676694,824;2141054200,13,3691783,12691284,3691728,12691267,63;2884769900,13,3677099,12686480,3676657,12685851,746;2884767900,13,3681032,12689172,3680915,12689202,132;2960240800,13,3648563,12676583,3649051,12676474,552;2980033300,15,3665230,12681787,3665609,12681098,746;2980313000,13,3675241,12682073,3675020,12681623,472;2940332100,13,3633922,12681245,3634010,12681202,105;2980323600,13,3675245,12681609,3674894,12681444,437;2860174400,15,3648591,12708572,3648588,12708632,54;2141050900,13,3692833,12691595,3692454,12691481,432;2960028800,14,3637155,12694522,3636902,12694048,510;2141057000,13,3690908,12691024,3690353,12691013,623;2860168100,15,3656749,12697181,3656458,12697334,459;2141053700,13,3692508,12691948,3692548,12691716,216;2860171503,15,3651355,12700333,3651763,12699958,565;2884767100,13,3682898,12690110,3682837,12690051,86;2860174200,15,3648661,12706970,3648669,12707082,100;2940335700,13,3625464,12683968,3625521,12683918,76;2141050100,13,3694866,12689685,3695114,12689083,603;2884764800,13,3687596,12692184,3688059,12692139,515;2860167803,15,3656772,12697141,3656749,12697181,44;2980318800,13,3656184,12677206,3655533,12676844,793;2141055400,13,3696598,12687510,3696109,12688008,705;2960028400,14,3637552,12694836,3637818,12694261,595;2960230400,14,3638579,12697423,3638705,12697650,248;2860171600,15,3650333,12701366,3649999,12701728,492;2980311700,13,3663281,12678161,3663530,12678202,279;2980029300,15,3659012,12685966,3658878,12686165,659;2980028500,15,3664015,12683092,3663388,12683464,771;2141051300,13,3693794,12691566,3693657,12691628,162;2884768500,13,3677205,12686659,3677099,12686480,199;2160390300,11,3735861,12689589,3736423,12688897,874;2980317000,13,3675496,12681801,3675729,12682058,349;2860171401,15,3652244,12699754,3651755,12699937,572;2980033003,15,3667157,12678199,3666889,12678692,532;2333328000,12,3717893,12699084,3717629,12699598,550;2860172222,15,3648376,12705194,3648447,12704493,638;2980028800,15,3662126,12684328,3662643,12683938,673;2980311600,13,3663531,12678189,3663282,12678148,278;2980033901,15,3659371,12687101,3659740,12686588,619;2940033001,14,3629241,12685714,3629264,12685762,50;2140188600,12,3703014,12698478,3703561,12698469,607;2980313400,13,3675245,12681609,3675012,12681631,665;2960238600,13,3640263,12679114,3640365,12679140,116;2250093500,11,3732338,12692720,3732673,12692550,402;2970271300,13,3651325,12676498,3651899,12676412,644;2130055300,11,3743602,12689406,3743348,12689184,344;2334030300,12,3709629,12699374,3710044,12699544,486;2960242700,13,3646366,12677646,3646585,12677595,248;2884769000,13,3687595,12692170,3687447,12692450,995;2884771600,13,3690353,12691013,3689489,12691230,979;2940336900,13,3630181,12682861,3629976,12682960,244;2980029200,15,3658886,12686162,3659007,12685978,277;2010099300,11,3726687,12694921,3726163,12694863,583;2960243300,13,3643914,12678748,3643563,12678615,408;2960244400,13,3637010,12679622,3637895,12679486,990;2960243700,13,3645303,12677681,3645110,12677749,222;2141052300,13,3694668,12688477,3695082,12688571,470;2960239900,13,3651190,12676534,3650437,12676724,856;2940033104,14,3628502,12683620,3628160,12683211,530;2980313100,13,3675012,12681631,3675231,12682079,469;2860169700,15,3655401,12698470,3655152,12698623,308;2260138200,11,3730925,12693173,3730197,12693532,881;2141057900,13,3696760,12696747,3696598,12696414,859;2160390400,11,3737015,12688250,3736408,12688878,875;2333264000,12,3717155,12699720,3716344,12699875,916;2130053200,11,3741033,12685793,3741466,12686168,747;2960244500,13,3643528,12678374,3643019,12678643,615;2884767000,13,3682511,12689684,3682830,12690061,489;2940335800,13,3625689,12683758,3625516,12683910,236;2980315900,13,3656580,12677460,3657017,12677729,542;2141050200,13,3695104,12689077,3694856,12689679,603;2980324800,15,3667295,12678608,3667139,12678282,445;2980322000,13,3666794,12678826,3666779,12678726,357;2884767400,13,3681063,12689178,3681635,12689169,637;2980310800,13,3667415,12678591,3666945,12678691,530;2141050000,13,3694823,12689761,3694547,12690432,672;2980312000,13,3662664,12678061,3663281,12678161,690;2141057100,13,3693274,12691996,3692833,12691595,706;2860171900,15,3649875,12701889,3650009,12701742,198;2980028703,15,3661207,12685272,3661642,12684825,627;2960240100,13,3649545,12676537,3649676,12676581,151;2141056000,13,3696598,12696414,3696501,12696258,175;2860174600,15,3648540,12709470,3648529,12709632,146;2980323800,13,3674703,12681250,3675245,12681623,863;2940334300,13,3635587,12680260,3635936,12680122,406;2141052700,13,3692316,12691858,3692451,12691499,846;2860172000,15,3649861,12701870,3649516,12702332,564;2884768600,13,3677090,12686488,3677196,12686667,198;2960028100,14,3637311,12694858,3637552,12694836,971;2960028300,14,3637540,12694828,3637579,12695461,735;2141054400,13,3691781,12691297,3692053,12691378,311;2141055900,13,3696493,12696266,3696589,12696422,175;2980320000,15,3666990,12678590,3667139,12678282,321;2141056200,13,3695288,12688760,3695561,12688416,432;2940031900,14,3629679,12685258,3630016,12685544,491;2940035500,14,3631263,12686849,3631137,12686746,167;2980029500,15,3658702,12685782,3658878,12686165,450;2884770500,13,3687575,12692622,3687893,12692974,476;2980317100,13,3675740,12682050,3675504,12681791,353;2141050300,13,3694856,12689679,3694823,12689761,81;2884769500,13,3687582,12692612,3687455,12692442,207;2940035700,14,3630016,12685544,3630467,12686156,744;2980316000,13,3657451,12678013,3658153,12678417,860;2960243200,13,3644072,12678846,3643914,12678748,203;2940033700,14,3624356,12679134,3623889,12679158,741;2940337100,13,3629926,12682998,3629980,12682972,64;2980033001,15,3667478,12677748,3667157,12678199,539;2960241800,13,3645305,12677694,3645700,12677638,441;2940035300,14,3618096,12677455,3618448,12677431,391;2960237400,13,3643730,12678334,3644246,12678230,581;2884771300,13,3686931,12692185,3687596,12692184,740;2940332500,13,3630185,12682873,3630867,12682563,807;2860172501,15,3648678,12706969,3648666,12706854,104;2940337500,13,3635475,12680314,3635587,12680260,134;2141054600,13,3692499,12691940,3692422,12691964,96;2960244300,13,3637889,12679448,3637008,12679608,989;2980313200,13,3675231,12682079,3675384,12682650,539;2141055100,13,3693274,12691996,3693623,12691655,576;2160116500,11,3737188,12688109,3737015,12688250,229;2980319200,13,3662441,12678008,3662247,12677970,217;2960243000,13,3643728,12678321,3643528,12678374,227;2860169800,15,3655152,12698623,3655046,12698680,128;2980316600,13,3656585,12677446,3656507,12677401,96;2141058300,13,3691781,12691297,3692309,12691862,849;2940333200,13,3625440,12683765,3625265,12683883,222;2980029602,15,3659265,12687287,3659102,12687854,540;2940034800,14,3618937,12677444,3619169,12677479,259;2940336200,13,3627197,12683132,3626413,12683246,882;2940032400,14,3629439,12685478,3629301,12685444,178;2980315600,13,3662845,12678457,3663188,12678712,555;2140188500,12,3705548,12698632,3704895,12698463,744;2980325000,13,3667055,12678662,3666887,12678686,187;2141053100,13,3692348,12691908,3692316,12691858,57;2010098900,11,3729525,12694473,3729209,12694758,436;2884766200,13,3686725,12692126,3686767,12692142,49;2960027800,14,3637595,12695452,3637326,12694846,620;2960240600,13,3648507,12676607,3648563,12676583,66;2980032000,15,3667463,12678529,3667390,12678192,361;2960240300,13,3648320,12676687,3648233,12676734,106;2940336600,13,3636136,12679986,3635927,12680095,251;2960239400,13,3638493,12679264,3638549,12679236,66;2980312100,13,3663282,12678148,3662666,12678048,690;2141050700,13,3692099,12691378,3692056,12691365,50;2960240200,13,3649679,12676568,3649547,12676524,152;2980033500,15,3665210,12681770,3664880,12682299,600;2884772200,13,3677846,12687686,3677926,12687808,141;2980324000,13,3675241,12682073,3675245,12681623,492;2141053900,13,3695114,12689083,3695288,12688760,347;2860170600,15,3656749,12697181,3656287,12697834,780;2141056900,13,3690355,12691027,3690906,12691037,618;2141049600,13,3697626,12687092,3697012,12686851,758;2140189800,12,3701765,12698532,3701583,12698460,216;2960242900,13,3643531,12678387,3643730,12678334,226;2980314900,13,3662846,12678443,3662744,12678400,124;2980323200,13,3663282,12678148,3662712,12678163,733;2980031402,15,3671560,12675719,3670926,12676297,876;2884766700,13,3685936,12691442,3685870,12691360,103;2980310500,13,3666372,12678723,3666838,12678715,517;2141056100,13,3695555,12688405,3695279,12688751,435;2980029703,15,3659282,12687297,3659371,12687101,203;2980311900,13,3663571,12678209,3663919,12678266,389;2860167901,15,3656763,12697194,3656784,12697151,45;2980318100,13,3674710,12681239,3673995,12680815,885;2884770600,13,3687897,12692961,3687582,12692612,472;2980317200,13,3674894,12681444,3674710,12681239,274;2980318400,13,3661600,12677855,3661129,12677790,526;2141055800,13,3693605,12693252,3693385,12692617,624;2960237100,13,3643019,12678643,3642329,12678892,802;2980033102,15,3667174,12678214,3667491,12677765,536;2940035400,14,3618448,12677407,3618095,12677432,392;2940033800,14,3623907,12679162,3624352,12679150,533;2980317800,13,3669471,12678382,3669633,12678425,184;2980028900,15,3658972,12690828,3658953,12691292,416;2980313300,13,3675513,12683234,3675394,12682647,541;2960237700,13,3644665,12678005,3644415,12678147,306;2884765500,13,3684535,12690610,3684963,12690692,481;2980325400,13,3666887,12678686,3666619,12678704,298;2860172232,15,3648447,12704493,3648741,12703841,671;2980320500,13,3675613,12683736,3675513,12683234,462;2130402300,11,3740171,12686125,3740470,12686010,347;2980316100,13,3661129,12677790,3660367,12677908,856;2141051700,13,3695082,12688571,3695104,12689077,552;2940095000,14,3629536,12685541,3629253,12685704,348;2940034700,14,3619171,12677458,3618939,12677424,259;2940336300,13,3625729,12683737,3626416,12683257,880;2940032700,14,3629439,12685478,3629247,12685612,248;2940095800,14,3629241,12685714,3629096,12685858,208;2140190100,12,3701476,12698957,3701333,12699377,448;2960027700,14,3638182,12696708,3637945,12696290,459;2250094000,11,3732138,12692815,3732338,12692720,238;2940336500,13,3627535,12683219,3627589,12683237,61;2960243900,13,3647706,12676998,3647407,12677163,363;2960239300,13,3638540,12679208,3638484,12679232,66;2860172503,15,3648569,12706245,3648437,12705631,570;2141054100,13,3691726,12691280,3691781,12691297,63;2333261500,11,3722374,12695994,3722896,12695681,643;2334281500,12,3706624,12699255,3707310,12699253,767;2980033600,15,3664030,12683134,3664509,12682789,619;2884769200,13,3686931,12692185,3687447,12692450,653;2860170700,15,3656292,12697843,3656763,12697194,783;2960242000,13,3645789,12677626,3645700,12677624,99;2980319800,13,3666619,12678704,3666372,12678709,274;2940032801,14,3629253,12685704,3629445,12685490,320;2141049900,13,3693798,12691579,3694264,12691102,676;2860172131,15,3648726,12703829,3648429,12704484,674;2980315300,13,3662744,12678400,3662823,12678391,90;2333264200,12,3712797,12700006,3713266,12700144,535;2860169300,15,3657660,12694384,3657800,12694129,276;2141052100,13,3694668,12688463,3694040,12688418,729;2240898400,11,3737721,12687766,3737188,12688109,666;2884765100,13,3685027,12690699,3684966,12690679,71;2950032500,14,3618095,12677432,3617794,12677453,335;2940335400,13,3629922,12682986,3629690,12683100,277;2980325800,15,3666887,12678686,3666885,12678660,371;2950032700,14,3608166,12677523,3608673,12677531,562;2980312400,13,3654696,12676680,3653958,12676788,826;2980032500,15,3667758,12677698,3667385,12678185,624;2884767800,13,3684489,12690595,3683654,12690539,930;2940335000,14,3628873,12683397,3628310,12683209,653;2960240900,13,3646024,12677655,3646256,12677657,257;2141052900,13,3696589,12696422,3697149,12696562,900;2141056400,13,3696501,12696258,3696417,12696124,151;2860174500,15,3648554,12709471,3648569,12709226,220;2960028900,14,3636633,12693586,3636887,12694060,510;2980314400,15,3666912,12678727,3666990,12678590,150;2960241300,13,3644944,12677843,3645018,12677805,89;2860171403,15,3650881,12700806,3650624,12701073,372;2860174300,15,3648609,12708574,3648612,12708520,48;2980034300,15,3659378,12686646,3659825,12686512,992;2960241700,13,3645700,12677624,3645303,12677681,444;2010099000,11,3729217,12694781,3729540,12694493,444;2950033400,14,3604259,12678534,3604793,12677839,908;2980029701,15,3659013,12690492,3659042,12689613,787;2884764900,13,3688221,12692097,3688058,12692125,183;2860167903,15,3657101,12696304,3657158,12696074,215;2141051800,13,3695114,12689083,3695086,12688559,811;2141055500,13,3693385,12692617,3693274,12691996,567;2980323400,13,3662664,12678061,3662824,12678378,588;2980312300,13,3653731,12676828,3653960,12676801,255;2130054100,11,3741508,12686654,3741493,12686165,436;2980321400,13,3666462,12678735,3666779,12678726,352;2980029900,15,3659001,12690830,3659013,12690492,303;2860172252,15,3649154,12703062,3649318,12702738,343;2141058500,13,3692830,12691611,3693240,12691991,589;2980313800,13,3667506,12678576,3668071,12678388,650;2140190800,12,3703014,12698464,3702388,12698477,695;2960238300,13,3640266,12679094,3639395,12678950,978;2884766400,13,3686767,12692142,3686931,12692185,186;2884770100,13,3681061,12689164,3681032,12689172,33;2860171502,15,3650895,12700826,3651355,12700333,675;2141049800,13,3696641,12686897,3696598,12687510,650;2960238700,13,3640583,12679172,3640900,12679164,352;2980033802,15,3659727,12686568,3659354,12687085,626;2940315200,14,3631256,12686863,3631874,12687389,833;2860169400,15,3658670,12692752,3658801,12692366,375;2980028604,15,3660231,12686144,3659808,12686484,560;2884771700,13,3675603,12683740,3675606,12683760,19;2860167802,15,3657086,12696298,3656772,12697141,834;2130053100,11,3741493,12686165,3741031,12685780,859;2950032600,14,3608673,12677508,3608167,12677496,562;2860172242,15,3648741,12703841,3649154,12703062,835;2960239100,13,3638484,12679232,3638449,12679246,41;2940336800,13,3629980,12682972,3630185,12682873,244;2950032800,14,3608673,12677531,3608894,12677533,245;2980028701,15,3659825,12686512,3660242,12686165,557;2010099200,11,3728845,12694884,3729217,12694781,425;2980312700,13,3654696,12676694,3654833,12676695,151;2130402400,11,3741031,12685780,3740587,12685950,515;2250093100,11,3732673,12692550,3733078,12692334,489;2940333000,13,3627196,12683144,3627321,12683164,140;2960241400,13,3645014,12677792,3644940,12677831,89;2860169600,15,3655408,12698486,3655868,12698206,570;2980319300,13,3662244,12677996,3662439,12678028,218;2980325200,13,3667092,12678306,3666619,12678704,659;2960239800,13,3647407,12677163,3646583,12677579,990;2980322200,13,3666779,12678726,3666932,12678714,171;2860168300,15,3656292,12697843,3656458,12697334,678;2980319700,13,3662439,12678028,3662664,12678061,252;2260138300,11,3731164,12693130,3731988,12692879,942;2970271100,13,3651899,12676412,3651940,12676414,45;2980033103,15,3665988,12680409,3666313,12679805,650;2940335900,13,3625521,12683918,3625694,12683767,236;2960240000,13,3649676,12676581,3650437,12676737,860;2940095900,14,3629102,12685870,3629264,12685762,205;2940033201,14,3625976,12680001,3626363,12680368,541;2884772100,13,3677935,12687800,3677854,12687678,141;2940334000,13,3628874,12683411,3629694,12683111,951;2980310900,13,3666945,12678704,3667417,12678604,531;2980032200,15,3667178,12678176,3667390,12678192,635;2860171800,15,3649999,12701728,3649861,12701870,199;2980311500,13,3663530,12678202,3663571,12678209,46;2860172151,15,3648359,12705196,3648420,12705636,400;2884770800,13,3678506,12688611,3678594,12688700,126;2960244200,13,3647718,12677032,3648237,12676747,630;2980311400,13,3663572,12678195,3663531,12678189,46;2980317600,13,3667503,12678563,3667415,12678591,101;2940334200,13,3635927,12680095,3635583,12680245,405;2141052600,13,3696417,12696124,3695975,12695417,799;2940032300,14,3629445,12685490,3629679,12685258,334;2884768700,13,3677196,12686667,3677512,12687186,581;2940035800,14,3631130,12686759,3631256,12686863,168;2940033400,14,3624352,12679150,3624932,12679323,662;2884768900,13,3687455,12692442,3687596,12692184,375;2940334600,13,3625459,12683959,3625269,12683895,754;2980319600,13,3662666,12678048,3662441,12678008,252;2884765900,13,3688740,12691801,3688635,12691892,142;2884770200,13,3681034,12689185,3681063,12689178,33;2250093300,11,3732667,12692526,3732328,12692698,406;2240160800,11,3738986,12686615,3738738,12686796,319;2970271200,13,3651899,12676399,3651322,12676485,647;2141054500,13,3692418,12691976,3692508,12691948,111;2960238400,13,3638549,12679236,3639396,12678963,976;2980029000,15,3658801,12692366,3658957,12691558,745;2980320900,13,3663919,12678266,3663966,12678273,53;2141053000,13,3697146,12696549,3696598,12696414,699;2980311300,13,3662011,12677959,3662244,12677996,261;2884768100,13,3680884,12689211,3680100,12689344,881;2141055000,13,3692408,12691972,3692351,12692042,93;2250094600,11,3731988,12692879,3732138,12692815,176;2980316500,13,3656220,12677242,3656502,12677413,348;2980029400,15,3658886,12686162,3658707,12685770,603;2960243500,13,3636342,12679882,3636136,12679986,247;2960244700,13,3643563,12678615,3643730,12678334,450;2884771800,13,3675617,12683757,3675613,12683736,19;2884769400,13,3677955,12687851,3678057,12688004,177;2884765300,13,3685870,12691360,3685483,12690962,559;2884769600,13,3687447,12692450,3687575,12692622,209;2960243100,13,3643911,12678760,3644068,12678861,203;2960244600,13,3643023,12678653,3643531,12678387,613;2250095400,11,3731159,12693107,3730925,12693173,266;2940333900,13,3627589,12683237,3627759,12683294,196;2960239700,13,3646585,12677595,3647412,12677202,984;2860172402,15,3648555,12706250,3648652,12706856,554;2940333700,13,3628873,12683397,3628313,12683412,623;2141050400,13,3694832,12689767,3694866,12689685,81;2980321000,15,3667503,12678563,3667295,12678608,235;2860169900,15,3652245,12699770,3653053,12699662,902;2141057700,13,3693620,12691641,3693240,12691991,797;2940333300,13,3625269,12683895,3625442,12683779,218;2980033400,15,3664509,12682789,3664902,12682323,604;2940336400,13,3627592,12683224,3627538,12683206,62;2980319000,13,3662015,12677925,3661600,12677855,465;2980315700,13,3663198,12678710,3662846,12678443,569;2960242200,13,3637895,12679486,3638459,12679280,654;2240898800,11,3740168,12686112,3739701,12686293,543;2884766300,13,3686933,12692172,3686770,12692129,184;2940332000,13,3634006,12681190,3633918,12681232,105;2980310600,13,3666838,12678715,3666945,12678704,120;2960240700,13,3649547,12676524,3649050,12676460,556;2980318300,13,3669473,12678368,3668711,12678286,850;2940332800,13,3633076,12681606,3632303,12681802,876;2940335100,13,3627925,12682697,3628182,12683489,781;2980032900,15,3667918,12677388,3667758,12677698,835;2860172141,15,3648429,12704484,3648359,12705196,648;2980318700,13,3668652,12678302,3668712,12678299,66;2141052500,13,3693691,12693387,3694334,12693762,799;2960238000,13,3644246,12678230,3644418,12678160,202;2980323000,13,3662712,12678163,3662666,12678048,681;2884768800,13,3677854,12687678,3677520,12687178,580;2884772000,13,3677963,12687843,3677935,12687800,50;2960028500,14,3638009,12693644,3637808,12694254,595;2980321600,13,3666932,12678714,3667163,12678676,258;2980314800,13,3662735,12678407,3662845,12678457,134;2960236900,13,3648504,12676594,3648320,12676687,220;2884764700,13,3688058,12692125,3687595,12692170,515;2940033203,14,3627925,12682697,3628149,12683220,534;2960241600,13,3646025,12677640,3645789,12677626,262;2960240500,13,3648560,12676570,3648504,12676594,66;2980029603,15,3659102,12687854,3659046,12688733,789;2940331900,13,3633200,12681573,3633922,12681245,854;2250093800,11,3732328,12692698,3732131,12692792,235;2884768200,13,3678621,12688726,3679318,12689192,883;2884770700,13,3678601,12688689,3678513,12688601,125;2980317300,13,3674703,12681250,3675012,12681631,484;2141051400,13,3693661,12691642,3693798,12691579,163;2130055400,11,3743335,12689205,3743593,12689424,345;2884769700,13,3678057,12688004,3678473,12688573,687;2980317500,13,3675020,12681623,3674894,12681444,213;2130054700,11,3743348,12689184,3742848,12688588,768;2980028602,15,3661629,12684804,3661193,12685251,627;2884765000,13,3688059,12692139,3688223,12692110,184;2141051000,13,3692451,12691499,3692830,12691611,432;2980317900,13,3669636,12678412,3669473,12678368,185;2940035100,14,3618939,12677424,3618448,12677407,545;2960237600,13,3644842,12677890,3644665,12678005,222;2884765400,13,3685024,12690712,3685477,12690974,556;2950031700,14,3606291,12677210,3605518,12677371,880;2140191800,12,3705542,12698648,3705947,12698912,507;2940333600,13,3627759,12683294,3628312,12683425,625;2960238100,13,3644847,12677902,3644944,12677843,120;2940333400,13,3627538,12683206,3627323,12683151,244;2141055300,13,3695561,12688416,3696114,12688020,709;2334281600,12,3709633,12699361,3708776,12699034,997;2250092700,11,3734703,12690921,3734990,12690618,416;2884769100,13,3687455,12692442,3686933,12692172,849;2884766800,13,3685863,12691369,3685928,12691451,103;2141054000,13,3695279,12688751,3695104,12689077,350;2860171402,15,3651342,12700314,3650881,12700806,675;2940032200,14,3629674,12685249,3629439,12685478,332;2980029702,15,3659128,12687858,3659282,12687297,532;2980033902,15,3659740,12686588,3659825,12686512,116;2940033002,14,3629247,12685612,3629241,12685714,94;2940032600,14,3629292,12685436,3629247,12685612,176;2980315400,13,3662823,12678391,3663281,12678161,679;2140188700,12,3703561,12698455,3703014,12698464,607;2240898700,11,3739520,12686380,3739654,12686326,156;2860167902,15,3656784,12697151,3657101,12696304,839;2960027600,14,3638590,12697413,3638182,12696708,778;2980315000,13,3662740,12678388,3662712,12678163,203;2960027400,14,3637579,12695461,3637823,12696058,600;2940031600,14,3630028,12685533,3629582,12684859,782;2960242500,13,3646364,12677631,3646255,12677640,121;2960239200,13,3638459,12679280,3638493,12679264,41;2240898300,11,3737198,12688131,3737730,12687788,664;2940332700,13,3630867,12682563,3631575,12682180,859;2141052400,13,3695086,12688559,3694668,12688463,475;2333261400,11,3723406,12695335,3722892,12695668,643;2980033700,15,3664488,12682760,3664015,12683092,607;2940332600,13,3631561,12682147,3630857,12682529,853;2141056700,13,3691728,12691267,3690908,12691024,935;2940332300,13,3633196,12681560,3633076,12681606,139;2980318000,13,3669633,12678425,3670378,12678764,882;2960028600,14,3637326,12694846,3637155,12694522,347;2333264300,12,3713268,12700131,3712799,12699993,534;2010099700,11,3726684,12694951,3727404,12695035,802;2884767300,13,3682181,12689382,3681636,12689156,641;2940033204,14,3628492,12683636,3629083,12684184,821;2980312800,13,3664599,12678383,3664419,12678346,201;2940033103,14,3629582,12684859,3629092,12684172,824;2940331800,13,3633918,12681232,3633196,12681560,853;2960230200,14,3636648,12693573,3636173,12692688,953;2980032400,15,3667390,12678192,3667769,12677696,635;2960241000,13,3646255,12677640,3646025,12677640,255;2860172401,15,3648420,12705636,3648555,12706250,570;2980032600,15,3667491,12677765,3667758,12677698,370;2960237300,13,3644243,12678217,3643728,12678321,580;2980311100,13,3666372,12678709,3665495,12678562,983;2980031800,15,3667918,12677388,3667478,12677748,587;2130054200,11,3741466,12686168,3741484,12686661,439;2141051100,13,3692830,12691611,3693623,12691655,893;2334282900,12,3712799,12699993,3712130,12699699,790;2960237900,13,3644415,12678147,3644243,12678217,201;2884765700,13,3688635,12691892,3688221,12692097,497;2980325600,15,3667092,12678306,3666885,12678660,392;2970271600,13,3651239,12676515,3651190,12676534,57;2980034200,15,3659808,12686484,3659386,12686635,534;2250273900,11,3735846,12689570,3735423,12690100,664;2980320700,13,3653731,12676815,3653623,12676819,119;2980029601,15,3659354,12687085,3659265,12687287,206;2970271800,13,3651242,12676528,3651325,12676498,96;2980316300,13,3656179,12677218,3656220,12677242,50;2141051900,13,3695082,12688571,3695288,12688760,718;2141054900,13,3692359,12692042,3692418,12691976,92;2884770000,13,3675606,12683760,3675821,12684554,749;2960238800,13,3640897,12679130,3640584,12679134,348;2960245100,13,3643528,12678374,3643559,12678628,898;2980029800,15,3658984,12690491,3658972,12690828,303;2960027500,14,3638166,12696723,3638579,12697423,777;2884771400,13,3687595,12692170,3686933,12692172,737;2140191500,12,3705959,12698888,3705548,12698632,510;2960238200,13,3644940,12677831,3644842,12677890,121;2950031800,14,3605525,12677391,3606287,12677235,867;2010099100,11,3729209,12694758,3728843,12694856,418;2980313900,13,3668652,12678288,3668069,12678375,652;2140190900,12,3701767,12698546,3702388,12698491,693;2884766500,13,3685928,12691451,3686288,12691861,542;2140191100,12,3706626,12699242,3705959,12698888,810;2980033200,15,3665969,12680393,3665590,12681081,746;2884769800,13,3678480,12688563,3678066,12687995,685;2940332900,13,3631575,12682180,3632306,12681818,877;2141050800,13,3692053,12691378,3692097,12691391,50;2884767500,13,3682518,12689674,3682181,12689382,456;2950032300,14,3608167,12677496,3607302,12677391,966;2980315100,13,3662712,12678163,3662729,12678392,214;2940335200,13,3635470,12680299,3634957,12680619,638;2860169500,15,3656287,12697834,3655860,12698184,570;2141054300,13,3692056,12691365,3691783,12691284,311;2980324200,13,3667157,12678199,3667092,12678306,121;2980314000,13,3666990,12678590,3667055,12678662,331;2940335600,13,3625516,12683910,3625459,12683959,76;2960242800,13,3646583,12677579,3646364,12677631,247;2960230100,14,3632464,12687963,3633144,12688631,964;2980032700,15,3667769,12677696,3667926,12677410,333;2884767600,13,3682176,12689394,3682511,12689684,453;2980032100,15,3667385,12678185,3667186,12678167,258;2141057300,13,3696589,12696422,3696571,12696902,502;2960230500,14,3642820,12702151,3642125,12701645,907;2860171700,15,3650009,12701742,3650346,12701386,491;2860174700,15,3648930,12711807,3648920,12711791,18;2970271500,13,3651940,12676414,3652774,12676649,953;2980314200,15,3666462,12678735,3666620,12679185,559;2940334100,13,3629690,12683100,3628873,12683397,949;2860168200,15,3656444,12697338,3656425,12697646,281;2141051200,13,3693620,12691641,3692833,12691595,887;2884768400,13,3680886,12689224,3680918,12689215,36;2980034100,15,3659378,12686646,3659354,12687085,455;2860171501,15,3650346,12701386,3650510,12701221,235;2960241900,13,3645700,12677638,3645789,12677639,99;2940337300,13,3634687,12680838,3634970,12680648,358;2980321800,13,3666639,12679201,3666731,12679038,178;2980033801,15,3659808,12686484,3659727,12686568,117;2980031601,15,3667926,12677410,3668317,12677246,458;2141055700,13,3693376,12692620,3693598,12693260,629;2860172300,15,3649533,12702352,3649875,12701889,563;2860167801,15,3657378,12695045,3657241,12695659,570;2980322800,13,3666731,12679038,3667163,12678676,600;2884770900,13,3678627,12688715,3678601,12688689,37;2141056800,13,3690906,12691037,3691726,12691280,935;2960239000,13,3636901,12679654,3637010,12679622,125;2980032300,15,3667385,12678185,3667455,12678539,567;2334030200,12,3710046,12699531,3709633,12699361,484;2980317700,13,3667417,12678604,3667506,12678576,101;2940032000,14,3629569,12684872,3629674,12685249,397;2980322600,15,3666731,12679038,3666912,12678727,344;2980028702,15,3660242,12686165,3660745,12685754,670;2960242600,13,3646256,12677657,3646366,12677646,122;2940033500,14,3624356,12679134,3623763,12678877,699;2141058700,13,3693240,12691991,3693376,12692620,581;2940033300,14,3625986,12679986,3625498,12679558,665;2980029100,15,3658878,12686165,3659378,12686646,718;2940035000,14,3623763,12678877,3623730,12678856,41;2250092800,11,3734689,12690901,3734240,12691384,657;2960242100,13,3638449,12679246,3637889,12679448,648;2140191200,12,3705947,12698912,3706624,12699255,814;2884765800,13,3688223,12692110,3688641,12691903,501;2884770300,13,3684535,12690597,3684489,12690595,51;2140190000,12,3701334,12699390,3701485,12698955,467;2240160900,11,3737730,12687788,3738132,12687490,520;2960243600,13,3636148,12680023,3636353,12679913,247;2960245000,13,3643023,12678653,3643559,12678628,636;2960244100,13,3648233,12676734,3647706,12676998,631;2980320800,13,3663967,12678259,3663920,12678252,53;2960243400,13,3643559,12678628,3643911,12678760,409;2141052200,13,3694035,12688430,3694668,12688477,735;2860172121,15,3649139,12703050,3648726,12703829,835;2970271700,13,3651193,12676547,3651242,12676528,57;2980316400,13,3656507,12677401,3656225,12677230,348;2141058100,13,3692454,12691481,3692145,12691469,582;2860172201,15,3649318,12702738,3649533,12702352,421;2884771900,13,3677926,12687808,3677955,12687851,50;2940031800,14,3630028,12685533,3629674,12685249,697;2884765200,13,3684963,12690692,3685024,12690712,71;2940335500,13,3629694,12683111,3629926,12682998,277;2980312900,13,3664414,12678381,3664615,12678420,226;2141053300,13,3692548,12691716,3692154,12691489,515;2980033004,15,3666620,12679185,3666290,12679786,650;2010098700,11,3730197,12693532,3729828,12693964,564;2960242300,13,3640584,12679134,3640368,12679113,240;2980321200,15,3666885,12678660,3666794,12678826,179;2960240400,13,3648237,12676747,3648324,12676699,106;2980319100,13,3661596,12677890,3662011,12677959,464;2960239600,13,3636353,12679913,3636901,12679654,652;2860170000,15,3655160,12698642,3655408,12698486,309;2141050500,13,3692097,12691391,3692451,12691499,405;2950033300,14,3605518,12677371,3604786,12677822,908;2140189900,12,3701485,12698955,3701767,12698546,521;2980319500,13,3664419,12678346,3663967,12678259,507;2260138100,11,3730210,12693552,3730930,12693197,872;2940334700,13,3625265,12683883,3625464,12683968,803'.split(';').filter(Boolean).map(s => {
    const a = s.split(','), fy = a[2] / 1e5, fx = a[3] / 1e5, ty = a[4] / 1e5, tx = a[5] / 1e5;
    return [a[0], { road: TR_ROADS[+a[1]], fy, fx, ty, tx, y: (fy + ty) / 2, x: (fx + tx) / 2, len: +a[6] }];
  }));
  // 노선별 실제 도로 모양 (약 0.5~2km 간격 점)
  const ROAD_LINES = {'경부':[[37.5219,127.0176],[37.5176,127.0165],[37.5151,127.0154],[37.5117,127.0153],[37.5072,127.0169],[37.4911,127.0231],[37.4815,127.0266],[37.4737,127.0302],[37.4547,127.0481],[37.4497,127.0527],[37.4446,127.0571],[37.4392,127.061],[37.4349,127.0652],[37.4022,127.0982],[37.3934,127.1013],[37.3879,127.1023],[37.3816,127.1031],[37.2483,127.1038],[37.2437,127.1042],[37.2324,127.1071],[37.2318,127.1071],[37.2312,127.107],[37.2293,127.1063],[37.2191,127.0987],[37.2142,127.0961],[37.2054,127.0954],[37.1914,127.0953],[37.1846,127.0954],[37.1828,127.0957],[37.174,127.0949],[37.1586,127.0879],[37.1547,127.086],[37.1486,127.0836],[37.1454,127.0834],[37.1351,127.0871],[37.1309,127.0913],[37.1181,127.1092],[37.1111,127.1139],[37.0824,127.1269],[37.075,127.1311],[37.0674,127.1348],[37.0445,127.1369],[37.0427,127.1372],[37.0205,127.1428],[37.0178,127.1436],[37.0094,127.1481],[37.0053,127.1499],[36.9916,127.1551],[36.9863,127.1573],[36.9814,127.1608],[36.9744,127.1663],[36.9504,127.1859],[36.9443,127.1895],[36.9197,127.1889],[36.8872,127.1891],[36.8791,127.1884],[36.8644,127.1861],[36.8591,127.1845],[36.8453,127.1767],[36.8333,127.1738],[36.8247,127.1675],[36.8171,127.1659],[36.8102,127.1653],[36.8095,127.1653],[36.8018,127.1659],[36.7952,127.1681],[36.7889,127.1717],[36.7823,127.1747],[36.775,127.1775],[36.7692,127.1816],[36.767,127.1893],[36.7666,127.1974],[36.7659,127.2053],[36.7625,127.2132],[36.7584,127.2185],[36.7505,127.2193],[36.7455,127.2261],[36.7444,127.2358],[36.741,127.2446],[36.7328,127.2595]],
    '천안논산':[[36.775,127.1775],[36.7697,127.1797],[36.7649,127.1774],[36.7615,127.1703],[36.7603,127.1681],[36.7594,127.167],[36.7573,127.1656],[36.7509,127.1643],[36.7447,127.162],[36.7432,127.1612],[36.7376,127.1572],[36.7283,127.148],[36.7246,127.1438],[36.7216,127.1377],[36.719,127.129],[36.7135,127.123],[36.7065,127.1198],[36.6991,127.1187],[36.6861,127.1182],[36.6553,127.1109],[36.648,127.1097],[36.6411,127.1123],[36.6338,127.1193],[36.6279,127.1203],[36.6218,127.1203],[36.6143,127.1194],[36.6068,127.1161],[36.6013,127.1149],[36.589,127.1148],[36.5777,127.1142],[36.5693,127.1133],[36.5649,127.1118],[36.5602,127.1113],[36.5521,127.1144],[36.5437,127.1143],[36.5377,127.1118],[36.5304,127.1103],[36.5256,127.11],[36.5175,127.1107],[36.5097,127.1098],[36.5032,127.1039],[36.4988,127.0998],[36.4952,127.0967],[36.4812,127.0894],[36.4773,127.0877],[36.4708,127.0885],[36.4639,127.0908],[36.4601,127.0914],[36.4549,127.091],[36.4498,127.0892],[36.4484,127.0884],[36.4461,127.0868],[36.4403,127.0813],[36.4353,127.0789],[36.4299,127.0794],[36.4233,127.0822],[36.4167,127.0833],[36.4102,127.0811],[36.4036,127.0773],[36.3972,127.0746],[36.3766,127.0738],[36.3721,127.0731],[36.3547,127.0684],[36.3486,127.0675],[36.3436,127.0683],[36.3327,127.0715],[36.3288,127.0722],[36.3226,127.0719],[36.3165,127.0714],[36.3106,127.0703],[36.3044,127.069],[36.2906,127.0645],[36.2862,127.0633],[36.2776,127.0631],[36.2623,127.0658],[36.2596,127.0659],[36.2539,127.065],[36.2454,127.0612],[36.2378,127.058],[36.2242,127.0528],[36.222,127.0521],[36.2165,127.0512],[36.211,127.0512],[36.1995,127.0516],[36.1862,127.0509],[36.1628,127.0533],[36.1581,127.0544],[36.153,127.0572],[36.1341,127.068],[36.128,127.0706],[36.1034,127.0801],[36.0981,127.0846],[36.0933,127.0905],[36.0863,127.0979]],
    '호남':[[36.0863,127.0979],[36.0814,127.1008],[36.076,127.1018],[36.0689,127.1041],[36.062,127.1069],[36.0549,127.1054],[36.0477,127.1036],[36.04,127.1025],[36.0323,127.1026],[36.0246,127.103],[36.0168,127.1031],[36.0097,127.1061],[36.0034,127.1115],[36.0026,127.1118],[35.9945,127.1133],[35.9882,127.1138],[35.9811,127.1094],[35.9736,127.1055],[35.9655,127.1041],[35.9576,127.1017],[35.9503,127.0971],[35.9457,127.0936],[35.9395,127.0842],[35.9338,127.0813],[35.9275,127.0801],[35.9233,127.0777],[35.9178,127.0697],[35.9126,127.0614],[35.9052,127.0574],[35.8878,127.0579],[35.8824,127.057],[35.877,127.0546],[35.8688,127.0514],[35.8603,127.0508],[35.8519,127.0498],[35.844,127.0453],[35.8245,127.0319],[35.8165,127.0289],[35.814,127.0284],[35.8064,127.0256],[35.7989,127.0237],[35.7933,127.021],[35.7877,127.0156],[35.7825,127.0095],[35.773,127],[35.7658,126.9979],[35.7585,126.9989],[35.7511,126.9989],[35.7381,126.9903],[35.7346,126.9869],[35.7309,126.983],[35.7247,126.9776],[35.7177,126.9741],[35.7099,126.9705],[35.7037,126.9635],[35.6997,126.9544],[35.6938,126.9474],[35.6856,126.9456],[35.6772,126.9447],[35.6767,126.9446],[35.6708,126.9415],[35.6659,126.9364],[35.6624,126.9298],[35.6581,126.9194],[35.6552,126.9143],[35.6522,126.9115],[35.6444,126.9085],[35.6373,126.904],[35.6262,126.8895],[35.6205,126.8822],[35.6134,126.8774],[35.6068,126.872],[35.5991,126.8605],[35.5963,126.8558],[35.5941,126.8497],[35.5898,126.8408],[35.5858,126.8364],[35.581,126.8332],[35.5754,126.8307],[35.5673,126.8264],[35.5587,126.8239],[35.5577,126.8238],[35.5494,126.8214],[35.542,126.816],[35.5341,126.8118],[35.5271,126.8056],[35.518,126.8046],[35.5124,126.8031],[35.5073,126.8011],[35.4927,126.7971],[35.4859,126.7933],[35.4783,126.7929],[35.4714,126.7975],[35.4647,126.7974],[35.461,126.7978],[35.4595,126.7984],[35.451,126.8039],[35.4462,126.8068],[35.4455,126.8071],[35.4389,126.8078],[35.4326,126.8053],[35.4287,126.8035],[35.425,126.8024],[35.4207,126.8018],[35.4131,126.8011],[35.4091,126.8016],[35.4041,126.8056],[35.3987,126.8067],[35.3932,126.8063],[35.3883,126.8065],[35.3866,126.8074],[35.38,126.8086],[35.3713,126.8085],[35.363,126.8113],[35.3556,126.8163],[35.3475,126.8152],[35.3369,126.8105],[35.3335,126.8082],[35.3225,126.7966],[35.32,126.7946],[35.3152,126.7934],[35.3106,126.7911],[35.3024,126.7888],[35.2948,126.785],[35.2868,126.7859],[35.2836,126.7884],[35.2777,126.7921],[35.276,126.7923],[35.2711,126.7921],[35.2664,126.7932],[35.2625,126.797],[35.2617,126.7982],[35.257,126.8033],[35.252,126.8084],[35.242,126.8167],[35.239,126.8207],[35.2376,126.8223],[35.2323,126.8254],[35.2189,126.8275],[35.2153,126.8284],[35.2135,126.8291],[35.2129,126.8294],[35.2058,126.836],[35.1949,126.8493],[35.1925,126.8587],[35.1925,126.8685],[35.1895,126.8748],[35.1852,126.8799],[35.1848,126.8851],[35.1838,126.9075],[35.1824,126.9173],[35.183,126.9266],[35.1904,126.9293],[35.197,126.9293],[35.2044,126.9327],[35.2077,126.9393],[35.2109,126.9447],[35.2181,126.9497],[35.2237,126.9568]],
    '호남지선':[[36.4048,127.4165],[36.4124,127.3862],[36.4107,127.3802],[36.3928,127.3427],[36.3865,127.3383],[36.3655,127.3311],[36.3589,127.3290],[36.3526,127.3256],[36.3435,127.3206],[36.3383,127.3173],[36.3296,127.3118],[36.2980,127.3144],[36.2914,127.3171],[36.2857,127.3166],[36.2767,127.3114],[36.2665,127.2918],[36.2549,127.2802],[36.2497,127.2797],[36.2151,127.2727],[36.1593,127.2185],[36.1230,127.1360],[36.1205,127.1306],[36.0853,127.1043],[36.0822,127.1027]],
    '중부':[[36.5932,127.4244],[36.6046,127.4202],[36.6130,127.4194],[36.6208,127.4201],[36.6270,127.4206],[36.6342,127.4190],[36.6423,127.4181],[36.6503,127.4206],[36.6910,127.4257],[36.7136,127.4418],[36.7240,127.4491],[36.7371,127.4588],[36.7432,127.4663],[36.7482,127.4724],[36.7531,127.4776],[36.7618,127.4863],[36.7672,127.4957],[36.7758,127.5055],[36.8665,127.4757],[36.8720,127.4750],[36.9339,127.4746],[36.9508,127.4706],[36.9799,127.4701],[37.0148,127.4815],[37.0253,127.4829],[37.0531,127.4755],[37.0891,127.4525],[37.0933,127.4488],[37.1480,127.4388],[37.1820,127.4413],[37.1875,127.4416],[37.2306,127.4285],[37.2422,127.4251],[37.2535,127.4155],[37.2753,127.3934],[37.2800,127.3882],[37.2910,127.3779],[37.2944,127.3731],[37.3490,127.3223],[37.3542,127.3204],[37.3760,127.3164],[37.4466,127.2743],[37.4491,127.2663],[37.4775,127.2451],[37.4830,127.2415],[37.5153,127.2231],[37.5229,127.2205],[37.5301,127.2166],[37.5316,127.2016],[37.5331,127.1917]],
    '서울세종':[[37.6076,127.1148],[37.5935,127.1148],[37.5864,127.1159],[37.5808,127.1214],[37.5785,127.1298],[37.5787,127.1347],[37.5786,127.1366],[37.5775,127.1403],[37.5759,127.1431],[37.5684,127.1531],[37.567,127.1546],[37.565,127.1559],[37.5642,127.1562],[37.5621,127.1568],[37.555,127.1567],[37.5482,127.1563],[37.5394,127.1569],[37.5385,127.1572],[37.5328,127.16],[37.5141,127.1698],[37.513,127.1703],[37.5083,127.1716],[37.5063,127.1718],[37.5031,127.1718],[37.4999,127.1714],[37.4911,127.1697],[37.4822,127.1685],[37.4733,127.1702],[37.4702,127.1716],[37.4661,127.1741],[37.4495,127.1858],[37.4408,127.1885],[37.4184,127.1926],[37.4135,127.1927],[37.4035,127.1914],[37.3985,127.1911],[37.3952,127.1917],[37.3935,127.1922],[37.3902,127.1937],[37.3889,127.1946],[37.3845,127.1984],[37.3712,127.2131],[37.3662,127.218],[37.3635,127.2194],[37.3596,127.2206],[37.3576,127.2207],[37.3492,127.2209],[37.3358,127.2199],[37.3274,127.2203],[37.3229,127.2209],[37.3154,127.2237],[37.3088,127.2312],[37.3051,127.2396],[37.3045,127.2406],[37.3024,127.2435],[37.2998,127.2461],[37.2927,127.2497],[37.2843,127.2501],[37.2629,127.2508],[37.2469,127.2507],[37.2433,127.2512],[37.2415,127.2518],[37.2387,127.253],[37.2359,127.255],[37.223,127.2651],[37.2203,127.2668],[37.2117,127.27],[37.2027,127.2699],[37.1906,127.2658],[37.187,127.2651],[37.1865,127.2651],[37.1788,127.2659],[37.1781,127.2661],[37.1565,127.2744],[37.1544,127.2754],[37.1508,127.2775],[37.1462,127.2799],[37.142,127.2815],[37.1315,127.284],[37.1287,127.2851],[37.1254,127.2868],[37.1201,127.2906],[37.1124,127.2964],[37.1039,127.3],[37.1,127.3007],[37.0946,127.3012],[37.0874,127.3009],[37.0825,127.2996],[37.0762,127.2971],[37.0724,127.2962],[37.0702,127.2961],[37.0617,127.2974],[37.051,127.3016],[37.0477,127.3022],[37.0405,127.3024],[37.0335,127.3031],[37.0317,127.3035],[37.0262,127.3057],[37.0142,127.3128],[37.0087,127.316],[37.0027,127.3184],[36.9958,127.3208],[36.9877,127.3222],[36.9789,127.3216],[36.9765,127.3211]],
    '평택제천':[[36.976,127.3147],[36.9757,127.3095],[36.9758,127.3028],[36.9743,127.2938],[36.9712,127.2863],[36.9692,127.2784],[36.9696,127.2701],[36.9731,127.252],[36.9748,127.2465],[36.978,127.2416],[36.9842,127.2345],[36.9889,127.2257],[36.9921,127.2159],[36.9963,127.2068],[37.0074,127.1908],[37.0158,127.1728],[37.0246,127.1679],[37.0315,127.1634],[37.0337,127.1605],[37.0349,127.1583],[37.0372,127.15],[37.0373,127.1485],[37.0373,127.146],[37.0363,127.1395],[37.0333,127.1258],[37.0328,127.1201],[37.0328,127.119],[37.0339,127.1121],[37.0356,127.1053],[37.0372,127.0948],[37.0344,127.0847],[37.0289,127.0765]], // 남안성JC(서울세종 끝) ~ 안성JC(경부) 사이
    '수도권제1순환':[[37.383,126.9871],[37.38,126.9789],[37.3802,126.9722],[37.3819,126.9669],[37.381,126.9614],[37.3783,126.9549],[37.3779,126.9532],[37.3777,126.9517],[37.3791,126.9478],[37.3794,126.9422],[37.3772,126.9372],[37.376,126.9297],[37.3701,126.8862],[37.3687,126.874],[37.3686,126.8727],[37.3703,126.8643],[37.3731,126.86],[37.3745,126.8587],[37.3786,126.8564],[37.3884,126.855],[37.3936,126.8511],[37.4077,126.8356],[37.414,126.8311],[37.4211,126.8283],[37.4281,126.8252],[37.4487,126.8059],[37.4532,126.8015],[37.4539,126.8006],[37.4571,126.7934],[37.4581,126.7846],[37.4585,126.7803],[37.4588,126.7742],[37.46,126.7687],[37.4615,126.7638],[37.4647,126.7557],[37.4682,126.7548],[37.4746,126.7544],[37.4796,126.7499],[37.4856,126.748],[37.492,126.7463],[37.4971,126.7466],[37.5244,126.7518],[37.533,126.7521],[37.5466,126.7482],[37.5518,126.7484],[37.56,126.7527],[37.5667,126.7527],[37.5713,126.7536],[37.5787,126.7555],[37.585,126.7591],[37.5919,126.7664],[37.5955,126.7721],[37.5992,126.7792],[37.6042,126.7868],[37.6107,126.7926],[37.6152,126.7964],[37.6213,126.8023],[37.6269,126.8042],[37.6328,126.8044],[37.6355,126.8048],[37.6375,126.805],[37.6439,126.8066],[37.6494,126.8112],[37.6597,126.8212],[37.662,126.8239],[37.664,126.8264],[37.6675,126.8332],[37.6679,126.8346],[37.6688,126.8455],[37.6671,126.8583],[37.6706,126.8677],[37.6747,126.8767],[37.6736,126.8905],[37.673,126.8996],[37.6737,126.9064],[37.6742,126.9078],[37.6793,126.9182],[37.6808,126.922],[37.683,126.929],[37.6837,126.9304],[37.6869,126.9349],[37.6934,126.9423],[37.6965,126.9472],[37.7079,126.9678],[37.7091,126.9697],[37.7125,126.974],[37.7155,126.978],[37.7197,126.9842],[37.7204,126.9858],[37.7222,126.9917],[37.7228,126.9979],[37.7224,127.0042],[37.7217,127.0104],[37.7196,127.019],[37.7164,127.0271],[37.7129,127.0349],[37.7112,127.0373],[37.7087,127.0399],[37.7043,127.0426],[37.6972,127.0481],[37.6939,127.0533],[37.6769,127.0854],[37.6755,127.0881],[37.6749,127.0897],[37.6717,127.101],[37.6697,127.1074],[37.6646,127.1134],[37.6523,127.1219],[37.6494,127.1241],[37.6458,127.1282],[37.6412,127.1324],[37.6376,127.1336],[37.6344,127.1342],[37.6309,127.1365],[37.6246,127.1394],[37.6129,127.1422],[37.6062,127.148],[37.6018,127.1532],[37.6,127.1547],[37.5972,127.1561],[37.5932,127.1568],[37.5894,127.1564],[37.5841,127.1569],[37.5824,127.1578],[37.5784,127.1607],[37.5727,127.1653],[37.5696,127.1683],[37.5633,127.1733],[37.554,127.177],[37.5456,127.1808],[37.5383,127.1845],[37.5329,127.1916],[37.5292,127.1954],[37.5223,127.1912],[37.5183,127.1832],[37.5155,127.1684],[37.5142,127.1614],[37.5132,127.1546],[37.5116,127.1496],[37.5083,127.1466],[37.506,127.1451],[37.503,127.1434],[37.4949,127.1394],[37.4885,127.1364],[37.4813,127.1351],[37.4779,127.133],[37.4756,127.1298],[37.4714,127.1254],[37.4702,127.1251],[37.4692,127.125],[37.4624,127.1254],[37.4557,127.1255],[37.4489,127.1258],[37.4399,127.1226],[37.439,127.1226],[37.4336,127.1234],[37.4299,127.1234],[37.4214,127.1233],[37.4153,127.1213],[37.4136,127.12],[37.4086,127.1148],[37.4077,127.1067],[37.407,127.0981],[37.4042,127.0896],[37.4003,127.0826],[37.396,127.0762],[37.3952,127.0669],[37.3961,127.0573],[37.396,127.0478],[37.3937,127.0314]],
    '서해안':[[37.4526,126.8949],[37.4449,126.8983],[37.4369,126.8997],[37.4346,126.8986],[37.4282,126.8958],[37.4192,126.8936],[37.4095,126.8882],[37.4063,126.8841],[37.4033,126.8772],[37.3981,126.8719],[37.387,126.8683],[37.3799,126.8674],[37.3727,126.8692],[37.3657,126.8678],[37.361,126.8659],[37.3517,126.8612],[37.3484,126.8597],[37.341,126.8641],[37.3397,126.8689],[37.3387,126.8717],[37.3382,126.8726],[37.3313,126.8765],[37.3259,126.8784],[37.3205,126.8807],[37.3156,126.8858],[37.3113,126.8917],[37.3062,126.8965],[37.3004,126.8998],[37.2959,126.9016],[37.2912,126.9019],[37.2859,126.9006],[37.2807,126.8986],[37.2759,126.8966],[37.2699,126.8939],[37.2688,126.8932],[37.2606,126.887],[37.2573,126.8852],[37.2557,126.8846],[37.2508,126.8835],[37.2433,126.8822],[37.2392,126.8813],[37.2336,126.8789],[37.2283,126.8759],[37.2239,126.874],[37.2129,126.8703],[37.2066,126.8699],[37.1845,126.8729],[37.1653,126.8738],[37.1578,126.8761],[37.1475,126.8797],[37.1408,126.8799],[37.1342,126.8798],[37.1277,126.8808],[37.1091,126.8877],[37.1021,126.8891],[37.095,126.8879],[37.0867,126.8863],[37.0829,126.8866],[37.0635,126.8895],[37.0605,126.8896],[37.0554,126.8888],[37.0505,126.8868],[37.0361,126.8795],[37.0211,126.8726],[37.0151,126.8709],[37.005,126.8693],[37.0011,126.869],[36.9957,126.8692],[36.9763,126.8709],[36.9712,126.8709],[36.9665,126.8688],[36.965,126.8676],[36.9604,126.8599],[36.9452,126.826],[36.9433,126.8179],[36.943,126.8088],[36.9431,126.7993],[36.9421,126.7892],[36.9368,126.7815],[36.9129,126.7512],[36.9097,126.7449],[36.9054,126.7292],[36.9023,126.7214],[36.8868,126.6976],[36.8815,126.692],[36.8759,126.687],[36.8712,126.6808],[36.8701,126.6789],[36.8668,126.6696],[36.8643,126.66],[36.8622,126.6502],[36.8608,126.6426],[36.8592,126.6346],[36.8553,126.625],[36.8532,126.6216],[36.8384,126.599],[36.8333,126.5925],[36.8282,126.5882],[36.8124,126.5752],[36.8094,126.5729],[36.8047,126.5705],[36.7965,126.5681],[36.7865,126.5656],[36.7814,126.5653],[36.7764,126.5662],[36.7691,126.5692],[36.7624,126.571],[36.761,126.5709],[36.755,126.5698],[36.7319,126.5638],[36.7248,126.5633],[36.7176,126.563],[36.7049,126.5616],[36.7001,126.5606],[36.6862,126.5537],[36.6851,126.5534],[36.6796,126.5525],[36.6741,126.5534],[36.6599,126.5579],[36.6537,126.5585],[36.6476,126.5572],[36.6399,126.5543],[36.6321,126.5525],[36.6242,126.5529],[36.6108,126.5547],[36.6028,126.5565],[36.5903,126.5608],[36.5858,126.5632],[36.5614,126.5783],[36.5559,126.5803],[36.5502,126.5809],[36.5395,126.5817],[36.5327,126.5826],[36.524,126.5852],[36.5158,126.5869],[36.5132,126.587],[36.5068,126.5865],[36.4944,126.5845],[36.4917,126.5843],[36.4837,126.5856],[36.4692,126.5903],[36.4636,126.5914],[36.4579,126.5903],[36.4427,126.5831],[36.4376,126.5808],[36.4318,126.5786],[36.4238,126.575],[36.4168,126.5689],[36.4101,126.5623],[36.403,126.5565],[36.3946,126.5548],[36.3782,126.5561],[36.3495,126.5614],[36.3424,126.5645],[36.3367,126.5706],[36.3262,126.5843],[36.3205,126.5887],[36.3198,126.589],[36.313,126.59],[36.3055,126.5885],[36.3002,126.5882],[36.2888,126.5894],[36.2816,126.5866],[36.2758,126.5802],[36.2704,126.5734],[36.2625,126.5643],[36.2577,126.5605],[36.2568,126.56],[36.252,126.5588],[36.2471,126.5593],[36.2425,126.5602],[36.2363,126.5621],[36.2307,126.5662],[36.225,126.5713],[36.2178,126.5755],[36.2106,126.5801],[36.2037,126.5851],[36.1966,126.5897],[36.1751,126.5983],[36.1703,126.6004],[36.1657,126.6027],[36.1596,126.6083],[36.1541,126.6149],[36.1478,126.6203],[36.1405,126.6228],[36.133,126.6247],[36.1264,126.6295],[36.1144,126.6402],[36.1087,126.646],[36.1055,126.6541],[36.1029,126.6649],[36.1008,126.6748],[36.0991,126.6849],[36.0986,126.6919],[36.0976,126.7018],[36.0942,126.7108],[36.0888,126.7183],[36.0745,126.737],[36.0721,126.7403],[36.069,126.7466],[36.0662,126.7532],[36.0637,126.7611],[36.0598,126.7669],[36.0582,126.7732],[36.0563,126.7795],[36.0502,126.7851],[36.0465,126.7876],[36.0408,126.7896],[36.0123,126.7979],[36.0092,126.7993],[36.0053,126.8019],[36.0042,126.8027],[35.998,126.8097],[35.9841,126.8266],[35.979,126.8323],[35.9775,126.8334],[35.9747,126.8349],[35.9701,126.8361],[35.9654,126.836],[35.9452,126.834],[35.9361,126.8322],[35.9343,126.832],[35.9308,126.8319],[35.9262,126.8326],[35.9218,126.8343],[35.9077,126.8424],[35.9013,126.8447],[35.8943,126.8453],[35.8878,126.8443],[35.8829,126.8432],[35.8771,126.8422],[35.8713,126.8422],[35.8589,126.8431],[35.8553,126.843],[35.8525,126.8427],[35.8079,126.8347],[35.804,126.8336],[35.8003,126.832],[35.7972,126.8301],[35.7924,126.8262],[35.7798,126.815],[35.7773,126.813],[35.7478,126.7925],[35.7441,126.7896],[35.7432,126.7887],[35.7404,126.7854],[35.7348,126.7776],[35.7304,126.7726],[35.7288,126.771],[35.7244,126.7673],[35.7172,126.7615],[35.7111,126.7578],[35.6994,126.7529],[35.6953,126.7505],[35.6859,126.743],[35.6815,126.7398],[35.6672,126.73],[35.6641,126.7281],[35.6506,126.7204],[35.6454,126.7162],[35.6438,126.7143],[35.6385,126.7078],[35.6331,126.7034],[35.626,126.6997],[35.6192,126.6963],[35.6157,126.6953],[35.6137,126.6951],[35.6067,126.6955],[35.5869,126.6976],[35.581,126.6976],[35.5793,126.6974],[35.5746,126.6961],[35.571,126.695],[35.5648,126.6935],[35.5586,126.6925],[35.5366,126.6899],[35.5301,126.6884],[35.5119,126.6835],[35.5085,126.6831],[35.5026,126.683],[35.4967,126.6824],[35.4956,126.6822],[35.475,126.6775],[35.47,126.6755],[35.4606,126.671],[35.4505,126.6681],[35.4457,126.6663],[35.4263,126.6579],[35.4197,126.6547],[35.4172,126.6529],[35.4142,126.6503],[35.4119,126.6479],[35.3905,126.6212],[35.3785,126.6049]],
    '영동':[[37.4328,126.7432],[37.4344,126.7375],[37.4206,126.7379],[37.4129,126.7392],[37.4039,126.7405],[37.4,126.7413],[37.397,126.7427],[37.3954,126.7436],[37.3906,126.7482],[37.3869,126.7542],[37.3836,126.7607],[37.3806,126.7649],[37.3765,126.767],[37.3708,126.767],[37.3651,126.7672],[37.3641,126.7677],[37.3622,126.7694],[37.3602,126.7732],[37.3595,126.7751],[37.3565,126.7839],[37.3513,126.8018],[37.3506,126.8066],[37.3502,126.8193],[37.3496,126.8229],[37.3481,126.8276],[37.3471,126.8336],[37.3488,126.8427],[37.3488,126.8445],[37.3483,126.8475],[37.3453,126.8566],[37.3431,126.8651],[37.3395,126.8738],[37.3334,126.8801],[37.3288,126.8862],[37.3244,126.8924],[37.3221,126.9002],[37.3221,126.9011],[37.3228,126.9092],[37.3233,126.9132],[37.3241,126.9173],[37.3247,126.9192],[37.3266,126.9244],[37.3289,126.9326],[37.3281,126.9481],[37.3249,126.9582],[37.322,126.9644],[37.3199,126.9724],[37.3203,126.9809],[37.3192,126.9892],[37.317,126.9946],[37.3112,127.0065],[37.3111,127.0158],[37.3135,127.0248],[37.3106,127.0329],[37.3059,127.0397],[37.2998,127.05],[37.2994,127.0509],[37.2984,127.053],[37.2964,127.0617],[37.2932,127.0795],[37.291,127.0881],[37.2897,127.0989],[37.2908,127.1094],[37.2914,127.1186],[37.29,127.1278]],
    '평택시흥':[[37.3765,126.767],[37.3696,126.7667],[37.3629,126.768],[37.3561,126.7683],[37.354,126.7682],[37.3496,126.7673],[37.3454,126.7649],[37.3372,126.7572],[37.3355,126.7553],[37.333,126.7521],[37.3277,126.7488],[37.3248,126.7486],[37.3136,126.7513],[37.3127,126.7513],[37.3071,126.7494],[37.3049,126.7484],[37.2991,126.7461],[37.2935,126.7452],[37.2806,126.7457],[37.2656,126.7458],[37.2581,126.7464],[37.2544,126.7492],[37.2499,126.7541],[37.2493,126.7546],[37.2472,126.7557],[37.2348,126.7601],[37.2334,126.7604],[37.2304,126.7609],[37.2267,126.7609],[37.2211,126.7601],[37.2164,126.7596],[37.2116,126.7595],[37.2066,126.7608],[37.2019,126.7644],[37.1929,126.7724],[37.1905,126.7742],[37.1767,126.7822],[37.1726,126.786],[37.1712,126.7881],[37.1697,126.7908],[37.1661,126.7956],[37.1587,126.8],[37.1248,126.8126],[37.1209,126.8155],[37.1169,126.8207],[37.1072,126.8337],[37.101,126.84],[37.093,126.8452],[37.0872,126.8487],[37.0756,126.8551],[37.0694,126.8593],[37.0625,126.8649],[37.0586,126.8713],[37.0573,126.8757],[37.0543,126.8883]],
    '새만금포항':[[35.8384,126.8129],[35.8362,126.8199],[35.8358,126.822],[35.8353,126.8296],[35.8354,126.8311],[35.8371,126.8394],[35.8382,126.8422],[35.8406,126.847],[35.8418,126.8505],[35.8426,126.8603],[35.8398,126.8698],[35.8377,126.875],[35.837,126.878],[35.8368,126.8802],[35.8379,126.888],[35.8394,126.8926],[35.8399,126.8944],[35.8407,126.9027],[35.8401,126.9172],[35.8392,126.9261],[35.8377,126.9384],[35.8376,126.9445],[35.8389,126.9516],[35.8387,126.9619],[35.8368,126.9679],[35.8333,126.9744],[35.8288,126.98],[35.8249,126.9856],[35.823,126.9947],[35.823,126.9982],[35.8229,127.0002],[35.8226,127.0023],[35.821,127.0069],[35.82,127.0086],[35.8161,127.0132],[35.8115,127.0193],[35.8105,127.0212],[35.8086,127.026],[35.8047,127.04],[35.803,127.0449],[35.8024,127.0462],[35.8013,127.0481],[35.7979,127.0526],[35.7925,127.0576],[35.7904,127.0602],[35.7859,127.0665]],
    '고창담양':[[35.4197,126.6547],[35.4156,126.6546],[35.4103,126.6609],[35.406,126.6682],[35.3991,126.681],[35.3929,126.6884],[35.3874,126.6936],[35.382,126.6992],[35.3793,126.7031],[35.3746,126.7104],[35.355,126.7457],[35.3517,126.7521],[35.3503,126.7586],[35.3498,126.7682],[35.3488,126.7739],[35.3461,126.7812],[35.3421,126.7902],[35.339,126.7947],[35.3331,126.8002],[35.3318,126.802]],
    // 서부내륙 경로용 (표준노드링크 본선에서 뽑음)
  '수원광명':[[37.4424,126.8974],[37.4374,126.8952],[37.436,126.8941],[37.4335,126.8918],[37.4285,126.8859],[37.4241,126.8792],[37.4188,126.8736],[37.4151,126.8665],[37.4149,126.8616],[37.4103,126.8578],[37.3952,126.8637],[37.3899,126.8662],[37.3874,126.868],[37.3846,126.8707],[37.3812,126.8747],[37.3772,126.8777],[37.3719,126.8811],[37.3702,126.8825],[37.3641,126.8888],[37.3542,126.901],[37.3498,126.906],[37.3379,126.9186],[37.3318,126.9226],[37.3213,126.9279],[37.3198,126.9286],[37.3093,126.9317],[37.302,126.9353],[37.2983,126.9396],[37.2952,126.9447],[37.2921,126.9476],[37.2884,126.9486],[37.2813,126.9495],[37.2741,126.9501],[37.2616,126.9486],[37.2563,126.9489],[37.2402,126.9511],[37.2325,126.9543],[37.2252,126.9588]],
  '평택화성':[[37.1763,126.996],[37.1715,126.9972],[37.1634,126.9988],[37.1553,126.9977],[37.1474,127.0004],[37.1396,127.0031],[37.1354,127.0021],[37.128,126.9999],[37.1213,126.997],[37.1146,126.9943],[37.1075,126.995],[37.1005,126.9953],[37.0878,126.9903],[37.0863,126.9901],[37.0816,126.9902],[37.0798,126.9905],[37.0731,126.9924],[37.0663,126.9924],[37.0596,126.9889],[37.0555,126.9863],[37.0489,126.9846],[37.0356,126.9846],[37.0239,126.9848],[37.0177,126.9853],[37.0158,126.9846],[37.0148,126.9896]],
  '서부내륙':[[36.966,126.9641],[36.9553,126.9471],[36.95,126.9411],[36.9434,126.9375],[36.937,126.9338],[36.9361,126.9325],[36.9339,126.9262],[36.9327,126.92],[36.9283,126.916],[36.9091,126.9102],[36.9035,126.9101],[36.8949,126.9123],[36.8863,126.9189],[36.8822,126.921],[36.8806,126.9213],[36.876,126.9217],[36.8693,126.9217],[36.8673,126.9211],[36.8629,126.9185],[36.8587,126.9136],[36.8548,126.9096],[36.8503,126.907],[36.8454,126.906],[36.8365,126.9054],[36.829,126.9011],[36.8252,126.8967],[36.8218,126.8938],[36.8164,126.8916],[36.8106,126.8916],[36.8088,126.8921],[36.801,126.8934],[36.7932,126.8918],[36.7863,126.8871],[36.7848,126.8856],[36.7807,126.8799],[36.7752,126.8718],[36.771,126.8648],[36.7666,126.8585],[36.7619,126.8526],[36.7583,126.8455],[36.7562,126.8376],[36.7539,126.8265],[36.7524,126.8207],[36.7502,126.8162],[36.7489,126.8144],[36.7471,126.8124],[36.74,126.8081],[36.7323,126.8052],[36.7251,126.8012],[36.7038,126.7875],[36.6964,126.7841],[36.6947,126.7837],[36.6865,126.7829],[36.6807,126.7837],[36.6741,126.7859],[36.6694,126.7869],[36.6637,126.7871],[36.6549,126.7856],[36.6397,126.7826],[36.6267,126.7805],[36.616,126.7785],[36.6113,126.7779],[36.6037,126.7791],[36.5967,126.783],[36.5892,126.7852],[36.5816,126.7838],[36.5746,126.7798],[36.5618,126.7721],[36.5553,126.7684],[36.5483,126.7668],[36.547,126.7668],[36.5396,126.7679],[36.5362,126.7682],[36.5278,126.7664],[36.5194,126.764],[36.519,126.764],[36.5132,126.7648],[36.5119,126.7653],[36.5044,126.7672],[36.4968,126.7657],[36.4955,126.7652],[36.4905,126.7646],[36.4856,126.7657],[36.485,126.7659],[36.4658,126.7758],[36.4636,126.7763],[36.4625,126.7764],[36.457,126.7762],[36.453,126.7768],[36.4511,126.7775],[36.4494,126.7783],[36.4441,126.7815],[36.4424,126.7822],[36.4373,126.7832],[36.4353,126.7837],[36.4302,126.7864],[36.4233,126.7889],[36.409,126.7913],[36.4058,126.7913],[36.4037,126.7911],[36.3939,126.7895],[36.3854,126.7921],[36.3789,126.7945],[36.3701,126.7961],[36.369,126.7964],[36.3634,126.7988],[36.3593,126.801],[36.3547,126.803],[36.3468,126.808],[36.3401,126.8119],[36.332,126.8156],[36.3308,126.8161],[36.323,126.818],[36.3156,126.8215],[36.3086,126.8253],[36.2969,126.831],[36.2887,126.834],[36.2831,126.8341]],
  '서천공주':[[36.2816,126.8321],[36.2793,126.8269],[36.2763,126.8174],[36.2706,126.81],[36.2599,126.7999],[36.255,126.7956],[36.2494,126.793],[36.2436,126.7913],[36.2376,126.7888],[36.2359,126.7874],[36.2299,126.7821],[36.223,126.7783],[36.2156,126.7771],[36.1998,126.7756],[36.1894,126.7742],[36.1845,126.7741],[36.1738,126.7748],[36.1676,126.7744],[36.1589,126.7722],[36.1444,126.7707],[36.1342,126.7675],[36.1265,126.7662],[36.1246,126.7663],[36.1212,126.7671],[36.1048,126.7738],[36.0985,126.7751],[36.0921,126.7752],[36.0817,126.775],[36.073,126.7739],[36.0629,126.7721]],
  '당진영덕':[[36.6689,126.7869],[36.6521,126.8177],[36.6488,126.823],[36.6449,126.8276],[36.6401,126.8309],[36.6263,126.8391],[36.6211,126.843],[36.6073,126.8573],[36.5981,126.8648],[36.5973,126.8657],[36.5935,126.8708],[36.5926,126.8729],[36.591,126.8785],[36.5905,126.8873],[36.5897,126.9083],[36.5893,126.9155],[36.5877,126.9236],[36.5864,126.9274],[36.5828,126.9338],[36.5778,126.9411],[36.5763,126.9436],[36.5738,126.9505],[36.5709,126.963],[36.5677,126.9714],[36.5629,126.9783],[36.5586,126.9818],[36.5515,126.9862],[36.5496,126.9872],[36.5414,126.9912],[36.534,126.9953],[36.5305,126.9964],[36.5224,126.9975],[36.5175,126.9994],[36.5134,127.0031],[36.4986,127.0187],[36.4952,127.0233],[36.4873,127.0383],[36.4843,127.0448],[36.4836,127.052],[36.4842,127.0564],[36.4856,127.0625],[36.4865,127.0686],[36.4867,127.0708],[36.4867,127.0732],[36.4856,127.0915]]};
  // 대표 선에 없는 구간 (표준노드링크 본선에서 뽑음, 2026-12-03): 외곽순환 남쪽 하남JC→조남JC, 경부 남이JC→회덕JC, 서부내륙 포승JC→현덕JC 갈래
  const SEG_LINES = { ringS: [[37.5329,127.1916],[37.5292,127.1954],[37.5223,127.1912],[37.5183,127.1832],[37.5155,127.1684],[37.5142,127.1614],[37.5132,127.1546],[37.5116,127.1496],[37.5083,127.1466],[37.506,127.1451],[37.503,127.1434],[37.4949,127.1394],[37.4885,127.1364],[37.4813,127.1351],[37.4779,127.133],[37.4756,127.1298],[37.4714,127.1254],[37.4702,127.1251],[37.4692,127.125],[37.4624,127.1254],[37.4557,127.1255],[37.4489,127.1258],[37.4399,127.1226],[37.439,127.1226],[37.4336,127.1234],[37.4299,127.1234],[37.4214,127.1233],[37.4153,127.1213],[37.4136,127.12],[37.4086,127.1148],[37.4077,127.1067],[37.407,127.0981],[37.4042,127.0896],[37.4003,127.0826],[37.396,127.0762],[37.3952,127.0669],[37.3961,127.0573],[37.396,127.0478],[37.3937,127.0314],[37.3931,127.0245],[37.3923,127.0138],[37.3911,127.0108],[37.3893,127.0073],[37.3873,127.0014],[37.3859,126.9953],[37.38,126.9789],[37.3802,126.9722],[37.3819,126.9669],[37.381,126.9614],[37.3783,126.9549],[37.3779,126.9532],[37.3777,126.9517],[37.3791,126.9478],[37.3794,126.9422],[37.3772,126.9372],[37.376,126.9297],[37.3701,126.8862],[37.3687,126.874],[37.3686,126.8727]],
    gbNami: [[36.5983,127.4199],[36.5931,127.4243],[36.5857,127.4266],[36.5818,127.4265],[36.5778,127.4265],[36.5617,127.4315],[36.5579,127.4325],[36.5499,127.4319],[36.5436,127.4316],[36.5372,127.4307],[36.5316,127.43],[36.5272,127.4316],[36.5228,127.4326],[36.516,127.4295],[36.5091,127.4287],[36.4818,127.4306],[36.4768,127.4298],[36.472,127.428],[36.4716,127.4276],[36.4691,127.4236],[36.4675,127.4208],[36.4628,127.4162],[36.4567,127.4165],[36.4436,127.4196],[36.4397,127.4198],[36.4376,127.4195],[36.4294,127.4172],[36.4267,127.4169],[36.424,127.4172],[36.4206,127.4191],[36.4156,127.4225],[36.41,127.4212]],
    sbnPoseung: [[36.966,126.8751],[36.9611,126.8801],[36.9555,126.884],[36.9528,126.8875],[36.951,126.8908],[36.9455,126.9043],[36.9426,126.9109],[36.9379,126.9157],[36.9362,126.9164]] };
  // IC·JC·휴게소 이름과 위치
  const TR_MARKS = [['갈매IC',37.6413,127.1325],['강릉JC',37.7726,128.8265],['강릉대관령휴게소',37.7575,128.8028],['강릉대관령휴게소',37.7601,128.8087],['강일IC',37.5691,127.1689],['강일IC',37.5745,127.1638],['강일IC',37.5755,127.1635],['건천IC',35.8409,129.0873],['건천IC',35.8450,129.0845],['건천휴게소',35.8309,129.1110],['경기광주JC',37.3825,127.3155],['경산IC',35.8768,128.7926],['경산IC',35.8775,128.7837],['경산휴게소',35.8778,128.8073],['경주IC',35.8053,129.1866],['경주화물휴게소',35.7214,129.1936],['계룡IC',36.2497,127.2797],['계양IC',37.5411,126.7495],['계양IC',37.5466,126.7482],['고서JC',35.2237,126.9568],['고양IC',37.6546,126.8163],['고양IC',37.6598,126.8211],['고양JC',37.6683,126.8495],['고창IC',35.4426,126.6651],['고창IC',35.4427,126.6650],['고창JC',35.4142,126.6503],['고창JC',35.4197,126.6547],['고창고인돌휴게소',35.4668,126.6740],['곡성IC',35.2251,127.2253],['곡성IC',35.2275,127.2209],['곡성기차마을휴게소',35.2595,127.1492],['곡성휴게소',35.2576,127.1556],['곤지암IC',37.3542,127.3203],['공주IC',36.5031,127.1041],['공주JC',36.4895,127.0939],['공주분기점',36.4811,127.0896],['광명역IC',37.4031,126.8773],['광명역IC',37.4052,126.8820],['광산IC',35.2189,126.8275],['광주IC',37.4466,127.2743],['광주TG',35.2520,126.8085],['광천IC',36.4944,126.5845],['광천IC',36.5016,126.5858],['구리IC',37.6129,127.1422],['구리IC',37.6179,127.1410],['구리TG',37.5894,127.1566],['구미IC',36.1059,128.3618],['구서IC',35.2478,129.0946],['구서IC',35.2533,129.0999],['군산IC',36.0123,126.7979],['군산휴게소',35.9790,126.8323],['군산휴게소',36.0226,126.7950],['군자JC',37.3765,126.7670],['군자TG',37.3579,126.7800],['군포IC',37.3247,126.9192],['군포IC',37.3266,126.9244],['금산사IC',35.7346,126.9869],['금산사IC',35.7381,126.9904],['금토JC',37.4178,127.0824],['기흥IC',37.2216,127.1007],['기흥IC',37.2266,127.1042],['기흥동탄IC',37.2141,127.0963],['기흥동탄IC',37.2190,127.0989],['김제(새만금방향)휴게소',35.8407,126.9059],['김제(새만금방향)휴게소',35.8408,126.8999],['김제(전주방향)휴게소',35.8399,126.8944],['김제(전주방향)휴게소',35.8407,126.9027],['김제IC',35.7730,127.0000],['김제IC',35.7769,127.0039],['김천IC',36.1334,128.0986],['김천IC',36.1343,128.0890],['김천JC',36.1566,128.2726],['김천JC',36.1613,128.2596],['김포IC',37.5955,126.7721],['김포TG',37.5920,126.7661],['남공주IC',36.4233,127.0822],['남공주IC',36.4291,127.0796],['남구리IC',37.5788,127.1347],['남구미IC',36.0699,128.3726],['남별내IC',37.6687,127.1365],['남사IC',37.1035,127.1173],['남안산IC',37.3277,126.7488],['남양주IC',37.6000,127.1547],['남양주휴게소',37.6904,127.1291],['남이JC',36.5932,127.4244],['남이JC',36.6046,127.4201],['남이천IC',37.1820,127.4412],['남이천IC',37.1875,127.4416],['남장성JC',35.2621,126.7976],['남전주IC',35.7567,127.1171],['남전주IC',35.7569,127.1145],['남천안IC',36.7509,127.1643],['남천안IC',36.7573,127.1656],['남청주IC',36.5316,127.4300],['남청주IC',36.5372,127.4307],['남풍세IC',36.7214,127.1378],['내장산IC',35.5072,126.8012],['노오지JC',37.5721,126.7535],['노포IC',35.2873,129.0999],['노포JC',35.2838,129.1038],['노포JC',35.2904,129.0945],['노포JC',35.2953,129.0868],['논산IC',36.1205,127.1306],['논산IC',36.1230,127.1360],['논산JC',36.0760,127.1019],['논산JC',36.0853,127.1044],['당진IC',36.8908,126.7041],['당진IC',36.8952,126.7107],['당진JC',36.8484,126.6143],['당진JC',36.8552,126.6251],['대관령IC',37.6786,128.6910],['대관령IC',37.6790,128.6979],['대덕JC',35.2467,127.0385],['대덕밸리IC',36.4107,127.3802],['대덕밸리IC',36.4124,127.3862],['대소IC',36.9799,127.4700],['대소JC',36.9508,127.4705],['대소분기점',36.9339,127.4745],['대왕판교IC',37.4106,127.0897],['대전IC',36.3598,127.4541],['대전IC',36.3671,127.4480],['대천IC',36.3309,126.5783],['대천IC',36.3354,126.5725],['대천휴게소',36.3712,126.5574],['대천휴게소',36.3770,126.5564],['덕평IC',37.2411,127.3666],['덕평IC',37.2426,127.3617],['도동JC',35.9103,128.6678],['도동JC',35.9145,128.6563],['도리JC',37.3936,126.8511],['도리JC',37.3997,126.8441],['동광주IC',35.1831,126.9265],['동군산IC',35.9482,126.8345],['동군포IC',37.3285,126.9412],['동김천IC',36.1337,128.1733],['동대구JC',35.8839,128.6973],['동대구JC',35.8852,128.6953],['동대구JC',35.8904,128.6871],['동둔내하이패스IC',37.5237,128.2778],['동림IC',35.1925,126.8587],['동림IC',35.1925,126.8685],['동서울TG',37.5153,127.2230],['동서울만남휴게소',37.5313,127.2089],['동서천JC',36.0564,126.7796],['동서천JC',36.0599,126.7669],['동수원IC',37.3016,127.0469],['동의정부IC',37.7232,127.1137],['동탄JC',37.1740,127.0949],['동탄JC',37.1828,127.0957],['둔내IC',37.4941,128.2089],['둔대JC',37.3228,126.9092],['마성IC',37.2884,127.1554],['만남의광장휴게소',37.4590,127.0441],['만종JC',37.3619,127.8990],['만종JC',37.3668,127.9078],['망향휴게소',36.8452,127.1770],['매송IC',37.2759,126.8968],['면온IC',37.5613,128.3661],['면온IC',37.5617,128.3634],['목감IC',37.3940,126.8707],['목감IC',37.3981,126.8720],['목천IC',36.7584,127.2185],['목천IC',36.7626,127.2133],['목포TG',34.8632,126.4871],['무안IC',35.0092,126.4918],['무창포IC',36.2363,126.5621],['문막IC',37.3093,127.8237],['문막IC',37.3131,127.8280],['문막휴게소',37.3385,127.8600],['문흥JC',35.1897,126.9289],['문흥JC',35.1970,126.9291],['민락IC',37.7455,127.1211],['반포IC',37.5035,127.0183],['발안IC',37.1208,126.8835],['발안IC',37.1277,126.8808],['백양사IC',35.4250,126.8024],['백양사IC',35.4302,126.8043],['백양사휴게소',35.3883,126.8065],['백양사휴게소',35.3969,126.8067],['벌곡휴게소',36.2151,127.2727],['별내IC',37.6612,127.1157],['부곡IC',37.3220,126.9644],['부안IC',35.7244,126.7673],['부안IC',35.7287,126.7711],['북광산IC',35.2323,126.8254],['북광산IC',35.2391,126.8208],['북김제IC',35.8401,126.9172],['북김제IC',35.8402,126.9143],['북대구IC',35.9095,128.5831],['북수원IC',37.3170,126.9946],['북천안IC',36.8953,127.1893],['불암산TG',37.6524,127.1220],['비룡IC',36.3458,127.4763],['비룡IC',36.3464,127.4896],['비봉IC',37.2391,126.8815],['비봉IC',37.2458,126.8827],['산곡JC',37.4830,127.2415],['산본IC',37.3756,126.9298],['산본IC',37.3769,126.9374],['산월IC',35.2027,126.8398],['삼례IC',35.9233,127.0777],['삼례IC',35.9275,127.0801],['삼성하이패스IC',37.0148,127.4813],['상관JC',35.8041,127.2565],['상관JC',35.8051,127.2549],['상일IC',37.5540,127.1772],['새만금IC',35.8542,126.6938],['새말IC',37.4461,128.0708],['새말IC',37.4474,128.0623],['서광주IC',35.1848,126.8851],['서광주IC',35.1854,126.8800],['서김제IC',35.8330,126.8392],['서김제IC',35.8374,126.8400],['서김제JC',35.8380,126.8413],['서김제JC',35.8416,126.8495],['서논산IC',36.2220,127.0521],['서논산IC',36.2284,127.0545],['서대전JC',36.2914,127.3173],['서대전JC',36.2980,127.3144],['서산IC',36.8047,126.5705],['서산IC',36.8094,126.5731],['서산휴게소',36.7389,126.5658],['서서울TG',37.3564,126.8638],['서순천IC',35.0031,127.4853],['서순천IC',35.0033,127.4792],['서시흥TG',37.3496,126.7674],['서안산IC',37.3507,126.8066],['서안산IC',37.3522,126.7987],['서용인JC',37.2662,127.1906],['서운JC',37.5244,126.7518],['서운JC',37.5330,126.7518],['서울TG',37.3647,127.1032],['서울만남의광장휴게소',37.4616,127.0419],['서울산IC',35.5512,129.1227],['서울산IC',35.5568,129.1255],['서울주JC',35.5090,129.0994],['서울주JC',35.5203,129.1038],['서이천IC',37.2753,127.3934],['서전주IC',35.8245,127.0320],['서전주IC',35.8287,127.0349],['서창JC',37.4284,126.7378],['서창JC',37.4384,126.7398],['서천IC',36.0987,126.6919],['서천IC',36.0992,126.6849],['서천휴게소',36.1264,126.6295],['서천휴게소',36.1347,126.6244],['서청주IC',36.6503,127.4206],['서초IC',37.4829,127.0261],['서초IC',37.4859,127.0252],['서평택IC',37.0011,126.8690],['서평택JC',37.0530,126.8942],['서평택JC',37.0557,126.8825],['서평택JC',37.0605,126.8897],['서하남IC',37.5115,127.1497],['석곡IC',35.1299,127.2478],['선단IC',37.8449,127.1671],['선단IC',37.8450,127.1670],['선운산IC',35.5119,126.6835],['성남IC',37.4258,127.1234],['성남TG',37.4352,127.1233],['소흘IC',37.8012,127.1328],['소흘분기점',37.8126,127.1386],['소흘분기점',37.8177,127.1493],['속사IC',37.6336,128.4932],['송내IC',37.4856,126.7480],['송산마도IC',37.2066,126.7608],['송산포도휴게소',37.2348,126.7601],['송산포도휴게소',37.2420,126.7575],['송악IC',36.9332,126.7771],['송악IC',36.9367,126.7816],['송추IC',37.7132,126.9745],['송추IC',37.7157,126.9778],['송파IC',37.4714,127.1254],['송파IC',37.4779,127.1330],['수원신갈IC',37.2619,127.1039],['수원신갈IC',37.2658,127.1037],['승주IC',35.0141,127.3775],['승주IC',35.0154,127.3708],['시흥IC',37.4538,126.8005],['시흥IC',37.4569,126.7934],['시흥TG',37.4509,126.8034],['신갈JC',37.2844,127.1038],['신갈JC',37.2898,127.0989],['신갈JC',37.2952,127.1038],['신둔하이패스IC',37.2910,127.3779],['신둔하이패스IC',37.2944,127.3731],['신북IC',37.9053,127.2226],['신북IC',37.9184,127.2190],['신양재IC',37.4547,127.0481],['신탄진IC',36.4436,127.4197],['신탄진휴게소',36.4206,127.4192],['신탄진휴게소',36.4324,127.4181],['안산IC',37.3471,126.8336],['안산IC',37.3488,126.8427],['안산JC',37.3411,126.8641],['안산JC',37.3432,126.8652],['안산JC',37.3484,126.8599],['안성IC',36.9916,127.1551],['안성IC',36.9968,127.1531],['안성JC',37.0262,127.1413],['안성JC',37.0445,127.1369],['안성휴게소',37.0094,127.1481],['안성휴게소',37.0811,127.1277],['안현JC',37.4340,126.8195],['안현JC',37.4404,126.8135],['양산IC',35.3762,129.0510],['양산분기점',35.3250,129.0513],['양산휴게소',35.3235,129.0566],['양재IC',37.4606,127.0428],['양재IC',37.4657,127.0379],['양지IC',37.2389,127.2909],['양지IC',37.2409,127.2984],['양촌IC',36.1589,127.2146],['양촌하이패스IC',36.1593,127.2185],['언양JC',35.5646,129.1291],['언양휴게소',35.5917,129.1371],['언양휴게소',35.6021,129.1425],['여산휴게소',36.0477,127.1036],['여주IC',37.2522,127.6502],['여주IC',37.2531,127.6553],['여주JC',37.2338,127.6010],['여주JC',37.2350,127.5822],['여주휴게소',37.2384,127.5746],['여주휴게소',37.2399,127.5646],['연무IC',36.1443,127.0623],['연무IC',36.1530,127.0573],['영광IC',35.2969,126.5564],['영동IC',36.2674,127.8357],['영동IC',36.2704,127.8314],['영락IC',35.2716,129.1084],['영천IC',35.9221,128.9459],['영천JC',35.9171,129.0067],['오산IC',37.1408,127.0852],['오산IC',37.1454,127.0837],['오창IC',36.7136,127.4418],['오창IC',36.7179,127.4450],['오창JC',36.7452,127.4685],['오창휴게소',36.7550,127.4793],['오창휴게소',36.7550,127.4794],['오창휴게소',36.7618,127.4863],['옥과IC',35.2587,127.1156],['옥과IC',35.2595,127.1105],['옥산JC',36.7044,127.3471],['옥산JC',36.7182,127.3393],['옥산하이패스IC',36.6610,127.3705],['옥산휴게소',36.6537,127.3728],['옥천IC',36.3107,127.5700],['옥천IC',36.3193,127.5541],['옥천휴게소',36.2966,127.5988],['완산JC',35.7967,127.1926],['왜관IC',35.9753,128.4351],['왜관IC',35.9796,128.4305],['용봉IC',35.1841,126.9035],['용봉IC',35.1844,126.8931],['용인IC',37.2558,127.2119],['용인휴게소',37.2483,127.2322],['원주IC',37.4009,127.9518],['원주JC',37.3916,127.9332],['월곶JC',37.3837,126.7608],['월곶JC',37.3954,126.7436],['유성IC',36.3620,127.3307],['유성IC',36.3655,127.3312],['유성JC',36.3928,127.3427],['음성IC',36.9843,127.4719],['음성휴게소',37.0253,127.4828],['의왕청계휴게소',37.3928,127.0245],['의정부IC',37.6939,127.0533],['의정부IC',37.6972,127.0481],['의정부휴게소',37.7332,127.1163],['이서(천안방향)휴게소',35.8003,127.0243],['이서JC',35.7989,127.0237],['이서JC',35.8073,127.0305],['이서JC',35.8106,127.0213],['이인휴게소',36.3555,127.0688],['이천IC',37.2450,127.5016],['이천IC',37.2455,127.4949],['이천휴게소',37.2641,127.4054],['익산IC',35.9945,127.1135],['익산JC',35.9394,127.0842],['익산JC',35.9503,127.0971],['일로IC',34.8563,126.4793],['일산IC',37.6375,126.8048],['일산IC',37.6375,126.8050],['일죽IC',37.0933,127.4488],['일직JC',37.4192,126.8938],['일직JC',37.4282,126.8959],['잠원IC',37.5072,127.0169],['장성IC',35.2836,126.7885],['장성IC',35.2869,126.7860],['장성JC',35.3259,126.8004],['장성JC',35.3335,126.8082],['장수IC',37.4686,126.7549],['장안TG',37.0931,126.8453],['전주(새만금방향)휴게소',35.7762,127.0841],['전주(완주방향)휴게소',35.7792,127.0766],['전주(완주방향)휴게소',35.7824,127.0715],['전주IC',35.8770,127.0546],['전주IC',35.8824,127.0570],['정안IC',36.6218,127.1204],['정안IC',36.6279,127.1205],['정안알밤휴게소',36.5674,127.1127],['정안휴게소',36.5737,127.1142],['정읍IC',35.5783,126.8320],['정읍휴게소',35.5991,126.8605],['정읍휴게소',35.6026,126.8660],['조남JC',37.3685,126.8727],['조남JC',37.3701,126.8642],['조암IC',37.1209,126.8155],['주암IC',35.0653,127.2709],['주암휴게소',35.0718,127.2670],['주암휴게소',35.0801,127.2640],['죽림IC',34.8473,126.4694],['죽림JC',34.8433,126.4637],['죽암휴게소',36.4818,127.4306],['죽암휴게소',36.4995,127.4295],['죽전휴게소',37.3306,127.1036],['죽전휴게소',37.3356,127.1036],['줄포IC',35.5949,126.6966],['줄포IC',35.5998,126.6963],['중동IC',37.5021,126.7473],['중랑IC',37.6076,127.1149],['증평IC',36.7702,127.5004],['증평IC',36.7758,127.5055],['진부IC',37.6493,128.5564],['진부IC',37.6534,128.5651],['진천IC',36.8720,127.4749],['진천IC',36.8720,127.4750],['창평IC',35.2340,127.0041],['천안IC',36.8247,127.1675],['천안IC',36.8312,127.1724],['천안JC',36.7649,127.1774],['천안JC',36.7670,127.1893],['천안JC',36.7750,127.1775],['청원휴게소',36.7184,127.3388],['청주IC',36.6248,127.3839],['청주JC',36.5617,127.4315],['청주JC',36.5703,127.4290],['청주강서하이패스IC',36.6130,127.4194],['청주강서하이패스IC',36.6208,127.4201],['추풍령IC',36.1970,128.0022],['추풍령휴게소',36.1979,128.0021],['춘장대IC',36.1703,126.6004],['칠곡JC',35.9032,128.4935],['칠곡JC',35.9133,128.4886],['칠곡물류IC',35.9545,128.4553],['칠곡물류IC',35.9597,128.4542],['칠곡휴게소',36.0089,128.4282],['칠곡휴게소',36.0222,128.4291],['탄천IC',36.2952,127.0661],['탄천휴게소',36.3165,127.0714],['태인IC',35.6603,126.9247],['태인IC',35.6623,126.9299],['토평IC',37.5841,127.1569],['통도사IC',35.4971,129.0944],['통도사IC',35.5018,129.0964],['통일로IC',37.6736,126.8905],['퇴계원IC',37.6376,127.1338],['판교IC',37.3934,127.1015],['판교JC',37.4023,127.0984],['판교JC',37.4040,127.0897],['판교JC',37.4068,127.0981],['팔곡JC',37.3051,126.8971],['평창IC',37.5876,128.4119],['평창IC',37.5924,128.4171],['평창휴게소',37.6061,128.4567],['포천IC',37.8793,127.2174],['하남IC',37.5229,127.2203],['하남IC',37.5301,127.2166],['하남JC',37.5292,127.1959],['하남JC',37.5331,127.1917],['학의JC',37.3859,126.9953],['학의JC',37.3893,127.0073],['함평IC',35.0968,126.4816],['함평JC',35.0256,126.4873],['함평JC',35.0356,126.4840],['함평천지휴게소',35.0664,126.4795],['함평휴게소',35.1352,126.4811],['해미IC',36.7096,126.5623],['해미IC',36.7153,126.5627],['행담도휴게소',36.9430,126.8088],['호법JC',37.2345,127.4353],['호법JC',37.2347,127.4306],['호법JC',37.2388,127.4209],['호법JC',37.2422,127.4251],['호원IC',37.7025,127.0437],['홍성IC',36.5947,126.5593],['홍성휴게소',36.5502,126.5809],['홍성휴게소',36.5561,126.5803],['활천IC',35.7091,129.1901],['활천IC',35.7151,129.1920],['황간IC',36.2203,127.9009],['황간IC',36.2226,127.9121],['황간휴게소',36.2468,127.8539],['회덕JC',36.4017,127.4183],['회덕JC',36.4100,127.4215],['횡성휴게소',37.4637,128.1387],['횡성휴게소',37.4653,128.1314],['청양IC',36.409,126.8559],['평택호휴게소',36.9242,126.9188],['동시흥JC',37.3945,126.8596],['예산추사고택(신암)IC',36.7503,126.8162],['예산수덕사IC',36.6754,126.7788],['면천IC',36.8248,126.6472],['예산예당호휴게소',36.6276,126.7836],['금곡IC',37.2794,126.9505],['서세종IC',36.494,127.1934],['서오산JC',37.1742,126.9968],['고덕IC',36.7603,126.7044],['예산수덕IC',36.6752,126.7803],['동안산당수IC',37.2991,126.9345],['소하JC',37.4404,126.8997],['평택호휴게소하이패스IC',36.922,126.9161],['오성IC',37.0141,126.9905],['공주JC',36.4857,127.0887],['어연IC',37.0548,126.9884],['부여JC',36.2827,126.8325],['예산예당호휴게소하이패스IC',36.6297,126.781],['당진JC',36.8495,126.6205],['부여IC',36.2963,126.8532],['안중IC',36.968,126.966],['봉담IC',37.2289,126.9566],['서부여IC',36.2391,126.7931],['공주IC',36.4927,127.1192],['동시흥IC',37.3941,126.863],['동서천JC',36.0587,126.7731],['영인IC',36.8733,126.9227],['신양IC',36.5932,126.865],['동공주IC',36.4941,127.1964],['소하IC',37.4369,126.895],['유구IC',36.565,126.9745],['예산JC',36.6696,126.7866],['평택JC',37.0325,126.9795],['남군포IC',37.3268,126.9275],['서공주JC',36.4847,127.063],['포승JC',36.9682,126.8718],['마곡사IC',36.4931,127.0273],['현덕JC',36.9324,126.9175],['향남IC',37.1311,126.9997],['서공주IC',36.4561,127.0582],['양감IC',37.0982,126.9944],['포승IC',36.9526,126.887]];
  // 휴게소·졸음쉼터 (표준노드링크 2026-11-11, 차로마다 노드 하나): "종류(r 휴게소/s 졸음쉼터),이름,위도,경도(×1e5),붙은 링크들(노선번호:시작위도:시작경도:끝위도:끝경도, /로 구분)"
  const REST_NODES = 'r,고삼휴게소,3707414,12729344,5:3707414:12729344:3707434:12729358/5:3707414:12729344:3707236:12729624/5:3707436:12729300:3707414:12729344;r,고삼휴게소,3707434,12729358,5:3707414:12729344:3707434:12729358/5:3707621:12729709:3707434:12729358/5:3707434:12729358:3707454:12729315;r,고삼휴게소,3707436,12729300,5:3707541:12729195:3707436:12729300/5:3707454:12729315:3707436:12729300/5:3707436:12729300:3707414:12729344;r,고삼휴게소,3707454,12729315,5:3707454:12729315:3707436:12729300/5:3707454:12729315:3707489:12729244/5:3707434:12729358:3707454:12729315;r,고삼휴게소,3707962,12729530,5:3707962:12729530:3707458:12729853/5:3707962:12729530:3707979:12729542/5:3707977:12729486:3707962:12729530;r,고삼휴게소,3707977,12729486,5:3707786:12729375:3707977:12729486/5:3707997:12729494:3707977:12729486/5:3707977:12729486:3707962:12729530;r,고삼휴게소,3707979,12729542,5:3707454:12729858:3707979:12729542/5:3707962:12729530:3707979:12729542/5:3707979:12729542:3707997:12729494;r,고삼휴게소,3707997,12729494,5:3707997:12729494:3707977:12729486/5:3707997:12729494:3707838:12729386/5:3707979:12729542:3707997:12729494;r,고창고인돌휴게소,3546511,12667306,7:3547001:12667547:3546511:12667306/7:3546511:12667306:3546059:12667096;r,고창고인돌휴게소,3546678,12667404,7:3546055:12667112:3546678:12667404/7:3546678:12667404:3546995:12667565;r,곡성기차마을휴게소,3525951,12714923,2:3525744:12715703:3525951:12714923/2:3525951:12714923:3525973:12714786;r,곡성휴게소,3525757,12715564,2:3525757:12715564:3525739:12715703/2:3525968:12714785:3525757:12715564;r,군산휴게소,3597901,12683228,7:3598410:12682662:3597901:12683228/7:3597901:12683228:3597797:12683310;r,군산휴게소,3602255,12679501,7:3601793:12679637:3602255:12679501/7:3602255:12679501:3602351:12679473;r,금강휴게소,3627891,12766999,0:3627884:12766912:3627891:12766999/0:3627891:12766999:3627920:12767219;r,금강휴게소,3627896,12766998,0:3627896:12766998:3627891:12766912/0:3627918:12766615:3627896:12766998/0:3627926:12767218:3627896:12766998;r,금강휴게소,3627920,12767219,0:3627891:12766999:3627920:12767219;r,금강휴게소,3627920,12767227,0:3627920:12767227:3628010:12767364;r,금강휴게소,3627926,12767218,0:3627926:12767218:3627896:12766998;r,금강휴게소,3627926,12767227,0:3628009:12767355:3627926:12767227/0:3627926:12767227:3628015:12767725;r,기흥휴게소,3723122,12710701,0:3723122:12710701:3722932:12710628/0:3723177:12710710:3723122:12710701;r,김제(새만금방향)휴게소,3584071,12690586,10:3584071:12690586:3584102:12690461/10:3584071:12690586:3584078:12689988/10:3584061:12690793:3584071:12690586;r,김제(새만금방향)휴게소,3584078,12689988,10:3584101:12690140:3584078:12689988/10:3584071:12690586:3584078:12689988/10:3584078:12689988:3583878:12689018;r,김제(전주방향)휴게소,3583987,12689435,10:3583987:12689435:3584000:12689632/10:3583987:12689435:3584072:12690272/10:3583945:12689262:3583987:12689435;r,김제(전주방향)휴게소,3584072,12690272,10:3583987:12689435:3584072:12690272/10:3584036:12689899:3584072:12690272/10:3584072:12690272:3584032:12691149;r,남양주휴게소,3769044,12712906,5:3769044:12712906:3769467:12712454/5:3768901:12713018:3769044:12712906;r,대천휴게소,3637124,12655736,7:3637820:12655609:3637124:12655736/7:3637124:12655736:3636842:12655788;r,대천휴게소,3637705,12655638,7:3637705:12655638:3637820:12655618/7:3636844:12655797:3637705:12655638;r,동서울만남휴게소,3753128,12720887,4:3753152:12720162:3753128:12720887/4:3753128:12720887:3753001:12721650;r,만남의광장휴게소,3745895,12704413,0:3745895:12704413:3745824:12704481/0:3746118:12704201:3745895:12704413;r,망향(부산방향)휴게소,3685295,12718109,0:3685625:12718294:3685295:12718109/0:3685295:12718109:3685157:12718028;r,망향(부산방향)휴게소,3685625,12718294,0:3685625:12718294:3685295:12718109/0:3685785:12718382:3685625:12718294;r,망향휴게소,3684520,12717698,0:3684520:12717698:3685150:12718049/0:3683860:12717531:3684520:12717698;r,망향휴게소,3684530,12717674,0:3685015:12717952:3684530:12717674/0:3684530:12717674:3683862:12717513;r,백양사휴게소,3538835,12680651,2:3538835:12680651:3538657:12680735/2:3539317:12680630:3538835:12680651;r,백양사휴게소,3539694,12680673,2:3539316:12680642:3539694:12680673/2:3539694:12680673:3539811:12680681;r,벌곡휴게소,3621514,12727274,3:3622154:12727744:3621514:12727274/3:3621514:12727274:3620800:12726780;r,서산휴게소,3673885,12656556,7:3674598:12656741:3673885:12656556/7:3673885:12656556:3673187:12656381;r,서산휴게소,3673894,12656576,7:3673894:12656576:3674595:12656758/7:3673184:12656401:3673894:12656576;r,서울만남의광장휴게소,3746155,12704188,0:3746155:12704188:3746318:12704034/0:3746155:12704188:3746490:12704199/0:3746063:12704276:3746155:12704188;r,서천휴게소,3612642,12662953,7:3613300:12662470:3612642:12662953/7:3612642:12662953:3612042:12663486;r,서천휴게소,3613468,12662437,7:3613317:12662516:3613468:12662437/7:3613468:12662437:3614052:12662311;r,송산포도휴게소,3723478,12676008,9:3724198:12675754:3723478:12676008/9:3723478:12676008:3723368:12676038;r,송산포도휴게소,3723480,12676019,9:3723370:12676049:3723480:12676019/9:3723480:12676019:3724201:12675765;r,송산포도휴게소,3724198,12675754,9:3724720:12675566:3724198:12675754/9:3724198:12675754:3723478:12676008;r,송산포도휴게소,3724201,12675765,9:3724201:12675765:3724723:12675578/9:3723480:12676019:3724201:12675765;r,신탄진(서울방향)휴게소,3642238,12741834,0:3642238:12741834:3642845:12741788/0:3642061:12741920:3642238:12741834/0:3642238:12741834:3642287:12741826;r,신탄진휴게소(남측),3642061,12741920,0:3642061:12741920:3642238:12741834/0:3641562:12742260:3642061:12741920/0:3642061:12741920:3642879:12741721;r,신탄진휴게소(북측),3643235,12741810,0:3643235:12741810:3643471:12741882/0:3642845:12741788:3643235:12741810/0:3642942:12741732:3643235:12741810;r,신탄진휴게소,3643471,12741882,0:3643235:12741810:3643471:12741882/0:3643471:12741882:3643759:12741965;r,안성(부산방향)휴게소,3701106,12714716,0:3701495:12714505:3701106:12714716/0:3701106:12714716:3701017:12714764;r,안성(부산방향)휴게소,3701592,12714453,0:3701592:12714453:3701495:12714505/0:3701778:12714364:3701592:12714453;r,안성(서울방향)휴게소,3707328,12713260,0:3707328:12713260:3707505:12713126/0:3706742:12713498:3707328:12713260;r,안성(서울방향)휴게소,3707872,12712886,0:3707505:12713126:3707872:12712886/0:3707872:12712886:3708111:12712772;r,안성휴게소,3700938,12714807,0:3700938:12714807:3700533:12714992/0:3701017:12714764:3700938:12714807;r,안성휴게소,3708111,12712772,0:3707872:12712886:3708111:12712772/0:3708111:12712772:3708249:12712710;r,여산휴게소,3604769,12710376,2:3604001:12710270:3604769:12710376/2:3604769:12710376:3605486:12710548;r,여산휴게소,3604770,12710362,2:3604770:12710362:3604003:12710249/2:3605488:12710537:3604770:12710362;r,여주휴게소,3723837,12757459,8:3723837:12757459:3723488:12758217/8:3723849:12757394:3723837:12757459;r,여주휴게소,3723989,12756459,8:3723989:12756459:3724034:12755441/8:3723859:12757397:3723989:12756459;r,영광휴게소목포방향,3524440,12651235,7:3524440:12651235:3524153:12650942/7:3524440:12651235:3524193:12650923/7:3524821:12651622:3524440:12651235;r,예산예당호휴게소,3662712,12678163,13:3662740:12678388:3662712:12678163/13:3663282:12678148:3662712:12678163/13:3662712:12678163:3662729:12678392;r,예산예당호휴게소,3662729,12678392,13:3662712:12678163:3662729:12678392/13:3662729:12678392:3662735:12678407;r,예산예당호휴게소,3662735,12678407,13:3662735:12678407:3662845:12678457/13:3662729:12678392:3662735:12678407;r,예산예당호휴게소,3662740,12678388,13:3662740:12678388:3662712:12678163/13:3662824:12678378:3662740:12678388;r,예산예당호휴게소,3662744,12678400,13:3662744:12678400:3662823:12678391/13:3662846:12678443:3662744:12678400;r,예산예당호휴게소,3662823,12678391,13:3662744:12678400:3662823:12678391/13:3662823:12678391:3663281:12678161;r,예산예당호휴게소,3662824,12678378,13:3662824:12678378:3662740:12678388/13:3662664:12678061:3662824:12678378;r,오창휴게소,3675496,12747937,4:3675496:12747937:3676176:12748629/4:3675474:12747915:3675496:12747937;r,오창휴게소,3675501,12747930,4:3675501:12747930:3675479:12747908/4:3676182:12748622:3675501:12747930;r,오창휴게소,3676176,12748629,4:3675496:12747937:3676176:12748629/4:3676176:12748629:3676467:12749082;r,오창휴게소,3676182,12748622,4:3676475:12749076:3676182:12748622/4:3676182:12748622:3675501:12747930;r,옥산휴게소,3665363,12737260,0:3665363:12737260:3665218:12737323/0:3665702:12737003:3665363:12737260/0:3665416:12737240:3665363:12737260;r,옥산휴게소,3665367,12737277,0:3665367:12737277:3666099:12737054/0:3665225:12737336:3665367:12737277/0:3665367:12737277:3665487:12737265;r,옥산휴게소,3665416,12737240,0:3666098:12737037:3665416:12737240/0:3665416:12737240:3665363:12737260;r,옥천(부산방향)휴게소,3629976,12759218,0:3629976:12759218:3629790:12759582/0:3630051:12759074:3629976:12759218;r,옥천(서울방향)휴게소,3629566,12760075,0:3629508:12760241:3629566:12760075/0:3629566:12760075:3629657:12759879;r,옥천휴게소,3629648,12759872,0:3629648:12759872:3629520:12760175/0:3629790:12759582:3629648:12759872;r,옥천휴게소,3629657,12759879,0:3629657:12759879:3629801:12759590/0:3629566:12760075:3629657:12759879;r,옥천휴게소,3629790,12759582,0:3629976:12759218:3629790:12759582/0:3629790:12759582:3629648:12759872;r,옥천휴게소,3629801,12759590,0:3629657:12759879:3629801:12759590/0:3629801:12759590:3629959:12759276;r,용인휴게소,3724575,12724688,8:3724657:12724217:3724575:12724688/8:3724575:12724688:3724550:12724862;r,용인휴게소,3724829,12723219,8:3724669:12724220:3724829:12723219/8:3724829:12723219:3724841:12723155;r,음성휴게소,3702531,12748279,4:3702685:12748250:3702531:12748279/4:3702531:12748279:3702246:12748207/4:3702531:12748279:3702004:12748248;r,음성휴게소,3702532,12748292,4:3702002:12748262:3702532:12748292/4:3702532:12748292:3702686:12748264/4:3702348:12748531:3702532:12748292;r,의왕청계휴게소,3739282,12702453,6:3739282:12702453:3739353:12703147/6:3739213:12701386:3739282:12702453;r,의왕청계휴게소,3739305,12702453,6:3739368:12703142:3739305:12702453/6:3739305:12702453:3739229:12701378;r,의정부휴게소,3773318,12711631,5:3773934:12711868:3773318:12711631/5:3773318:12711631:3773128:12711583;r,이서(논산방향)휴게소,3580384,12702504,2:3580384:12702504:3580638:12702565/2:3580328:12702512:3580384:12702504/2:3580203:12702465:3580384:12702504;r,이서(순천방향)휴게소,3580198,12702454,2:3580557:12702532:3580198:12702454/2:3580198:12702454:3579999:12702403;r,이서(순천방향)휴게소,3580557,12702532,2:3580557:12702532:3580198:12702454/2:3580644:12702557:3580557:12702532;r,이서(천안방향)휴게소,3580034,12702426,2:3580034:12702426:3580328:12702512/2:3580034:12702426:3580203:12702465/2:3579997:12702412:3580034:12702426;r,이인휴게소,3635553,12706881,1:3635553:12706881:3636060:12707016/1:3635463:12706857:3635553:12706881;r,이천휴게소,3726409,12740543,4:3726775:12740154:3726409:12740543/4:3726409:12740543:3726190:12740775;r,입장거봉포도(서울방향)휴게소,3693997,12718948,0:3693751:12718941:3693997:12718948/0:3693997:12718948:3694434:12718955;r,입장거봉포도(서울방향)휴게소,3694498,12718946,0:3694498:12718946:3694779:12718815/0:3694434:12718955:3694498:12718946;r,입장휴게소,3694434,12718955,0:3693997:12718948:3694434:12718955/0:3694434:12718955:3694498:12718946;r,전주(새만금방향)휴게소,3577622,12708407,10:3577555:12708602:3577622:12708407/10:3577622:12708407:3577839:12707850;r,전주(새만금방향)휴게소,3577839,12707850,10:3577839:12707850:3577930:12707665/10:3577622:12708407:3577839:12707850;r,전주(완주방향)휴게소,3577922,12707658,10:3577922:12707658:3577545:12708598/10:3578241:12707150:3577922:12707658;r,전주(완주방향)휴게소,3578241,12707150,10:3578330:12707024:3578241:12707150/10:3578241:12707150:3577922:12707658;r,정안알밤휴게소,3656738,12711267,1:3656925:12711329:3656738:12711267/1:3656738:12711267:3656487:12711184;r,정안휴게소,3657370,12711418,1:3656922:12711344:3657370:12711418/1:3657370:12711418:3657771:12711437;r,정읍휴게소,3559910,12686054,2:3559939:12686098:3559910:12686054/2:3559910:12686054:3559628:12685584;r,정읍휴게소,3560264,12686603,2:3560264:12686603:3560628:12687143/2:3559931:12686106:3560264:12686603;r,주암휴게소,3507181,12726704,2:3507181:12726704:3506918:12726930/2:3507429:12726562:3507181:12726704;r,주암휴게소,3508011,12726404,2:3507432:12726571:3508011:12726404/2:3508011:12726404:3508056:12726392;r,죽암(부산방향)휴게소,3648416,12743043,0:3648972:12743004:3648416:12743043/0:3648416:12743043:3648351:12743048;r,죽암(부산방향)휴게소,3648972,12743004,0:3648972:12743004:3648416:12743043/0:3649028:12743000:3648972:12743004;r,죽암휴게소,3648183,12743062,0:3648183:12743062:3647683:12742985/0:3648351:12743048:3648183:12743062;r,죽암휴게소,3649955,12742947,0:3649955:12742947:3650180:12742930/0:3649415:12742986:3649955:12742947;r,죽암휴게소부산방향,3649028,12743000,0:3649266:12742985:3649028:12743000/0:3649028:12743000:3648972:12743004;r,죽암휴게소부산방향,3649029,12743012,0:3648352:12743059:3649029:12743012/0:3649029:12743012:3649266:12742996;r,죽전휴게소,3733060,12710362,0:3732910:12710364:3733060:12710362/0:3733060:12710362:3733156:12710419/0:3733060:12710362:3733437:12710362;r,죽전휴게소,3733561,12710362,0:3733561:12710362:3733950:12710357/0:3733437:12710362:3733561:12710362;r,처인휴게소,3734102,12722031,5:3734405:12722056:3734102:12722031/5:3734102:12722031:3733894:12722014;r,처인휴게소,3734102,12722052,5:3734102:12722052:3734404:12722076/5:3733895:12722035:3734102:12722052;r,천안삼거리휴게소,3678603,12717343,0:3678541:12717379:3678603:12717343/0:3678603:12717343:3678892:12717184;r,천안삼거리휴게소,3678955,12717149,0:3678892:12717184:3678955:12717149/0:3678955:12717149:3679396:12716901;r,천안휴게소,3673142,12726788,0:3673142:12726788:3673200:12727135/0:3673279:12725947:3673142:12726788;r,청원휴게소,3671843,12733883,0:3671829:12733936:3671843:12733883/0:3671843:12733883:3672069:12733053;r,청주(서울방향)휴게소,3671188,12734923,0:3671188:12734923:3671605:12734658/0:3671048:12734906:3671188:12734923;r,청주(서울방향)휴게소,3671725,12734387,0:3671725:12734387:3671760:12734228/0:3671645:12734620:3671725:12734387;r,탄천휴게소,3631650,12707139,1:3631650:12707139:3631062:12707035/1:3632262:12707191:3631650:12707139;r,평택호휴게소,3692309,12691862,13:3692309:12691862:3692340:12691915/13:3691781:12691297:3692309:12691862;r,평택호휴게소,3692316,12691858,13:3692316:12691858:3692451:12691499/13:3692348:12691908:3692316:12691858;r,평택호휴게소,3692408,12691972,13:3692408:12691972:3692351:12692042/13:3692340:12691915:3692408:12691972;r,평택호휴게소,3692412,12691959,13:3692412:12691959:3692348:12691908;r,평택호휴게소,3692418,12691976,13:3692418:12691976:3692508:12691948/13:3692359:12692042:3692418:12691976;r,평택호휴게소,3692422,12691964,13:3692499:12691940:3692422:12691964;r,평택호휴게소,3692539,12691718,13:3692145:12691469:3692539:12691718/13:3692539:12691718:3692499:12691940;r,평택호휴게소,3692548,12691716,13:3692508:12691948:3692548:12691716/13:3692548:12691716:3692154:12691489;r,함평천지휴게소,3506642,12647947,7:3507264:12647950:3506642:12647947/7:3506642:12647947:3506513:12647956;r,함평휴게소,3513520,12648109,7:3513520:12648109:3513876:12648114/7:3513338:12648110:3513520:12648109;r,행담도휴게소,3694279,12680944,7:3694279:12680944:3694312:12681796/7:3694294:12679929:3694279:12680944;r,행담도휴게소,3694300,12680875,7:3694329:12681793:3694300:12680875/7:3694300:12680875:3694311:12679930;r,홍성휴게소,3655018,12658093,7:3655018:12658093:3654728:12658115/7:3655592:12658027:3655018:12658093;r,홍성휴게소,3655611,12658032,7:3654729:12658129:3655611:12658032/7:3655611:12658032:3656148:12657835;r,화성휴게소,3714080,12688032,7:3713420:12688010:3714080:12688032/7:3714080:12688032:3714758:12688003;r,화성휴게소,3714082,12687989,7:3714082:12687989:3713420:12687976/7:3714751:12687965:3714082:12687989;r,화성휴게소,3714751,12687965,7:3714751:12687965:3714082:12687989/7:3715227:12687809:3714751:12687965;r,화성휴게소,3714758,12688003,7:3714758:12688003:3715235:12687843/7:3714080:12688032:3714758:12688003;s,남사졸음쉼터,3709557,12712092,0:3709557:12712092:3709474:12712130/0:3709712:12712022:3709557:12712092;s,남사졸음쉼터,3709712,12712022,0:3709743:12712009:3709712:12712022/0:3709712:12712022:3709557:12712092;s,내장산졸음쉼터,3548581,12679346,2:3547837:12679305:3548581:12679346/2:3548581:12679346:3549266:12679714;s,내장산졸음쉼터,3548586,12679334,2:3548586:12679334:3547831:12679294/2:3549268:12679706:3548586:12679334;s,신탄진졸음쉼터,3642404,12741723,0:3642669:12741694:3642404:12741723/0:3642404:12741723:3642055:12741909;s,신탄진졸음쉼터,3642669,12741694,0:3642669:12741694:3642404:12741723/0:3642881:12741709:3642669:12741694;s,아산선장졸음쉼터(익산방향),3677935,12687800,13:3677935:12687800:3677854:12687678/13:3677963:12687843:3677935:12687800;s,아산선장졸음쉼터(익산방향),3678066,12687995,13:3678066:12687995:3677963:12687843/13:3678480:12688563:3678066:12687995;s,아산선장졸음쉼터(평택방향),3677846,12687686,13:3677846:12687686:3677926:12687808/13:3677512:12687186:3677846:12687686;s,아산선장졸음쉼터(평택방향),3677955,12687851,13:3677926:12687808:3677955:12687851/13:3677955:12687851:3678057:12688004;s,양지졸음쉼터,3724148,12725178,5:3724326:12725123:3724148:12725178/5:3724148:12725178:3723874:12725305;s,양지졸음쉼터,3724153,12725197,5:3723968:12725276:3724153:12725197/5:3724153:12725197:3724330:12725143;s,연곡졸음쉼터,3695338,12718344,0:3695338:12718344:3695232:12718435/0:3695510:12718204:3695338:12718344;s,연곡졸음쉼터,3695510,12718204,0:3695613:12718120:3695510:12718204/0:3695510:12718204:3695338:12718344;s,영광졸음쉼터,3525098,12651932,7:3525001:12651822:3525098:12651932/7:3525098:12651932:3525192:12652026/7:3525098:12651932:3525103:12651996;s,영광졸음쉼터,3525192,12652026,7:3525098:12651932:3525192:12652026/7:3525192:12652026:3525244:12652069/7:3525109:12652041:3525192:12652026;s,오가졸음쉼터익산방향,3669473,12678368,13:3669473:12678368:3668711:12678286/13:3669636:12678412:3669473:12678368;s,오가졸음쉼터익산방향,3669636,12678412,13:3669636:12678412:3669473:12678368/13:3670383:12678752:3669636:12678412;s,오가졸음쉼터평택방향,3669471,12678382,13:3668712:12678299:3669471:12678382/13:3669471:12678382:3669633:12678425;s,오가졸음쉼터평택방향,3669633,12678425,13:3669633:12678425:3670378:12678764/13:3669471:12678382:3669633:12678425;s,오산졸음쉼터,3715540,12708632,0:3715708:12708717:3715540:12708632/0:3715540:12708632:3715474:12708602;s,오산졸음쉼터,3715671,12708707,0:3715671:12708707:3715763:12708756/0:3715471:12708613:3715671:12708707;s,오산졸음쉼터,3715708,12708717,0:3715791:12708758:3715708:12708717/0:3715708:12708717:3715540:12708632;s,옥천졸음쉼터,3632739,12754188,0:3632937:12753877:3632739:12754188/0:3632739:12754188:3632563:12754458;s,옥천졸음쉼터,3632937,12753877,0:3632937:12753877:3632739:12754188/0:3633003:12753774:3632937:12753877;s,옥천졸음쉼터,3633685,12752752,0:3633432:12753130:3633685:12752752/0:3633685:12752752:3633868:12752581;s,은산졸음쉼터(익산방향),3629690,12683100,13:3629690:12683100:3628873:12683397/13:3629922:12682986:3629690:12683100;s,은산졸음쉼터(익산방향),3629980,12682972,13:3629980:12682972:3630185:12682873/13:3629926:12682998:3629980:12682972;s,은산졸음쉼터(평택방향),3629922,12682986,13:3629922:12682986:3629690:12683100/13:3629976:12682960:3629922:12682986;s,은산졸음쉼터(평택방향),3630185,12682873,13:3630185:12682873:3630867:12682563/13:3629980:12682972:3630185:12682873;s,이서졸음쉼터,3582252,12700317,10:3582252:12700317:3582288:12700144/10:3582165:12700576:3582252:12700317;s,이서졸음쉼터,3582260,12700225,10:3582260:12700225:3582097:12700694/10:3582291:12700022:3582260:12700225;s,이서졸음쉼터,3582288,12700144,10:3582252:12700317:3582288:12700144/10:3582288:12700144:3582314:12699718;s,이서졸음쉼터,3582291,12700022,10:3582302:12699824:3582291:12700022/10:3582291:12700022:3582260:12700225;s,입장졸음쉼터,3691314,12718889,0:3691546:12718887:3691314:12718889/0:3691314:12718889:3691205:12718890;s,입장졸음쉼터,3691546,12718887,0:3691632:12718887:3691546:12718887/0:3691546:12718887:3691314:12718889;s,진봉졸음쉼터,3585232,12678203,10:3585232:12678203:3585316:12677943/10:3585135:12678446:3585232:12678203;s,진봉졸음쉼터,3585316,12677943,10:3585232:12678203:3585316:12677943/10:3585316:12677943:3585358:12677777;s,진봉졸음쉼터,3585338,12677808,10:3585338:12677808:3585124:12678442/10:3585345:12677777:3585338:12677808;s,진봉졸음쉼터,3585404,12677473,10:3585436:12677220:3585404:12677473/10:3585404:12677473:3585355:12677736;s,청성졸음쉼터,3627107,12774253,0:3627107:12774253:3627208:12773877/0:3627069:12774420:3627107:12774253;s,청성졸음쉼터,3627208,12773877,0:3627107:12774253:3627208:12773877/0:3627208:12773877:3627294:12773617;s,청양졸음쉼터(익산방향),3646364,12677631,13:3646583:12677579:3646364:12677631/13:3646364:12677631:3646255:12677640;s,청양졸음쉼터(익산방향),3646583,12677579,13:3647407:12677163:3646583:12677579/13:3646583:12677579:3646364:12677631;s,청양졸음쉼터(평택방향),3646024,12677655,13:3645789:12677639:3646024:12677655/13:3646024:12677655:3646256:12677657;s,청양졸음쉼터(평택방향),3646256,12677657,13:3646024:12677655:3646256:12677657/13:3646256:12677657:3646366:12677646';

  // 제가 IC 몇 개로 그려 둔 경로선을 실제 도로 모양으로 바꿈. 실제 선이 원래 경로에서 3km 넘게 벗어나면(순환도로 반대쪽 등) 원래 선 유지
  function cutLine(line, a, b) {
    const pts = line.map(([y, x]) => [x * KX, y]);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = d => { d = Math.max(0, Math.min(cum[cum.length - 1], d)); let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1e-9); return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * t, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * t]; };
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const out = [at(lo)]; for (let i = 0; i < line.length; i++) if (cum[i] > lo && cum[i] < hi) out.push(line[i]); out.push(at(hi));
    return a <= b ? out : out.reverse();
  }
  function refineRoutes() {
    const done = new Set();
    for (const r of [...ROUTES, ...EV_ROUTES]) for (const s of r.segs) {
      if (done.has(s)) continue; done.add(s);
      const line = s.line ? SEG_LINES[s.line] : ROAD_LINES[s.road]; if (!line || s.path.length < 2) continue;
      const p0 = s.path[0], p1 = s.path[s.path.length - 1];
      const a = placeOnPath(line, { y: p0[0], x: p0[1] }), b = placeOnPath(line, { y: p1[0], x: p1[1] });
      if (a.d > 0.1 || b.d > 0.1) continue; // 제 경유점은 대략 좌표라 몇 km 어긋날 수 있음
      const cut = cutLine(line, a.along, b.along);
      const ratio = pathLen(cut) / (pathLen(s.path) || 1e-9); // 순환도로 반대쪽으로 돌면 훨씬 길어짐
      if (cut.length >= 2 && ratio > 0.6 && ratio < 1.8 && s.path.every(p => placeOnPath(cut, { y: p[0], x: p[1] }).d < 0.1)) { s.path = cut; s.real = true; } // real: 실제 도로 본선 좌표로 바뀜
    }
  }
  refineRoutes();
  // ===== 광주 하행 끝 (2026-12-05): 호남선 산월IC에서 나와 제2순환도로 → 풍암IC → 엠플러스광주(자동차매매단지) =====
  // 상행은 그대로 (고서JC에서 출발). 제2순환도로 모양: © OpenStreetMap 기여자(ODbL), 두 방향 차로를 1도 간격으로 평균 낸 가운데 선.
  // 산월IC(서북) → 서창 → 풍암 → 효덕 → 소태 → 두암 → 문흥(동북) 순서. 북쪽은 호남고속도로가 이어 줌
  const GJ_RING = [[35.2011,126.8374],[35.2003,126.8366],[35.1991,126.8356],[35.1980,126.8348],[35.1972,126.8342],[35.1959,126.8336],[35.1949,126.8331],[35.1937,126.8327],[35.1923,126.8325],[35.1908,126.8324],[35.1902,126.8323],[35.1870,126.8325],[35.1859,126.8325],[35.1825,126.8327],[35.1806,126.8327],[35.1792,126.8328],[35.1768,126.8329],[35.1760,126.8329],[35.1740,126.8329],[35.1730,126.8330],[35.1717,126.8331],[35.1711,126.8331],[35.1704,126.8329],[35.1696,126.8327],[35.1688,126.8324],[35.1682,126.8320],[35.1672,126.8310],[35.1668,126.8309],[35.1655,126.8299],[35.1642,126.8289],[35.1637,126.8286],[35.1629,126.8281],[35.1621,126.8278],[35.1613,126.8275],[35.1605,126.8273],[35.1597,126.8271],[35.1588,126.8270],[35.1579,126.8271],[35.1571,126.8271],[35.1561,126.8273],[35.1555,126.8275],[35.1546,126.8278],[35.1535,126.8282],[35.1519,126.8289],[35.1514,126.8291],[35.1505,126.8295],[35.1497,126.8300],[35.1489,126.8306],[35.1481,126.8312],[35.1475,126.8318],[35.1466,126.8325],[35.1458,126.8329],[35.1452,126.8331],[35.1445,126.8331],[35.1436,126.8331],[35.1428,126.8330],[35.1424,126.8327],[35.1406,126.8320],[35.1397,126.8316],[35.1383,126.8311],[35.1376,126.8309],[35.1368,126.8308],[35.1362,126.8308],[35.1348,126.8308],[35.1339,126.8308],[35.1333,126.8309],[35.1326,126.8311],[35.1318,126.8314],[35.1311,126.8320],[35.1304,126.8326],[35.1299,126.8332],[35.1293,126.8344],[35.1289,126.8356],[35.1287,126.8367],[35.1284,126.8383],[35.1282,126.8398],[35.1279,126.8418],[35.1278,126.8422],[35.1276,126.8433],[35.1273,126.8447],[35.1271,126.8458],[35.1269,126.8467],[35.1266,126.8476],[35.1262,126.8489],[35.1257,126.8505],[35.1254,126.8512],[35.1250,126.8521],[35.1248,126.8526],[35.1246,126.8529],[35.1242,126.8537],[35.1236,126.8549],[35.1234,126.8553],[35.1216,126.8588],[35.1215,126.8588],[35.1204,126.8609],[35.1199,126.8617],[35.1197,126.8621],[35.1193,126.8628],[35.1188,126.8635],[35.1184,126.8640],[35.1179,126.8648],[35.1175,126.8653],[35.1172,126.8660],[35.1167,126.8666],[35.1165,126.8673],[35.1162,126.8679],[35.1156,126.8701],[35.1153,126.8708],[35.1153,126.8717],[35.1153,126.8727],[35.1152,126.8732],[35.1152,126.8750],[35.1152,126.8767],[35.1152,126.8774],[35.1150,126.8780],[35.1150,126.8787],[35.1149,126.8794],[35.1147,126.8802],[35.1145,126.8808],[35.1120,126.8874],[35.1119,126.8879],[35.1119,126.8887],[35.1119,126.8896],[35.1120,126.8900],[35.1121,126.8911],[35.1121,126.8921],[35.1122,126.8929],[35.1121,126.8937],[35.1120,126.8945],[35.1118,126.8953],[35.1114,126.8969],[35.1111,126.8984],[35.1110,126.8992],[35.1109,126.9001],[35.1110,126.9010],[35.1110,126.9019],[35.1112,126.9027],[35.1116,126.9039],[35.1118,126.9044],[35.1124,126.9059],[35.1126,126.9067],[35.1129,126.9076],[35.1135,126.9094],[35.1138,126.9103],[35.1140,126.9110],[35.1142,126.9119],[35.1144,126.9132],[35.1146,126.9136],[35.1149,126.9155],[35.1152,126.9169],[35.1154,126.9179],[35.1155,126.9184],[35.1157,126.9192],[35.1160,126.9201],[35.1166,126.9215],[35.1168,126.9220],[35.1171,126.9231],[35.1172,126.9244],[35.1171,126.9260],[35.1165,126.9283],[35.1160,126.9302],[35.1160,126.9321],[35.1161,126.9332],[35.1165,126.9348],[35.1170,126.9358],[35.1175,126.9365],[35.1182,126.9374],[35.1191,126.9381],[35.1200,126.9387],[35.1206,126.9389],[35.1219,126.9391],[35.1238,126.9392],[35.1248,126.9392],[35.1258,126.9394],[35.1266,126.9395],[35.1276,126.9395],[35.1286,126.9394],[35.1299,126.9395],[35.1315,126.9394],[35.1324,126.9394],[35.1333,126.9394],[35.1348,126.9393],[35.1358,126.9395],[35.1368,126.9395],[35.1377,126.9393],[35.1387,126.9395],[35.1451,126.9399],[35.1460,126.9400],[35.1462,126.9400],[35.1469,126.9402],[35.1479,126.9401],[35.1488,126.9400],[35.1495,126.9400],[35.1549,126.9393],[35.1559,126.9391],[35.1568,126.9391],[35.1571,126.9391],[35.1581,126.9391],[35.1587,126.9390],[35.1600,126.9391],[35.1616,126.9391],[35.1619,126.9390],[35.1632,126.9390],[35.1642,126.9390],[35.1649,126.9391],[35.1656,126.9391],[35.1665,126.9392],[35.1676,126.9392],[35.1683,126.9393],[35.1694,126.9394],[35.1715,126.9394],[35.1723,126.9394],[35.1733,126.9396],[35.1745,126.9400],[35.1758,126.9405],[35.1771,126.9410],[35.1782,126.9413],[35.1795,126.9414],[35.1804,126.9412],[35.1832,126.9408],[35.1850,126.9404],[35.1858,126.9403],[35.1871,126.9401],[35.1884,126.9397],[35.1894,126.9394],[35.1906,126.9387],[35.1912,126.9381],[35.1920,126.9371],[35.1925,126.9359],[35.1928,126.9347],[35.1929,126.9336],[35.1931,126.9323]];
  const GJ_SANWOL = [35.2027, 126.8398], GJ_PUNGAM = [35.1207, 126.8600], GJ_CARLOT = [35.11343, 126.85447];
  // 경로 CCTV 목록에 넣을 순환도로 CCTV (광주교통정보센터). 산월IC는 호남선 산월(고속도로) 다음에 광주 쪽 산월IC로 한 번 더
  const GJ_ROUTE_CAMS = ['산월IC', '서창IC', '서광주역교차로', '풍암IC'];
  const GJ_RING_SEG = (() => {
    let k = 0, best = Infinity;
    GJ_RING.forEach((p, i) => { const d = (p[0] - GJ_PUNGAM[0]) ** 2 + ((p[1] - GJ_PUNGAM[1]) * KX) ** 2; if (d < best) { best = d; k = i; } });
    return { road: '제2순환도로', key: 'gr', gj: true, real: true, path: [GJ_SANWOL, ...GJ_RING.slice(0, k + 1), GJ_CARLOT] };
  })();
  // 하행 경로 구간: 마지막 호남선 구간을 산월IC에서 자르고 순환도로 구간을 붙임 (경로마다 같은 호남선 구간이면 같은 잘린 구간을 씀)
  const hnCut = new Map();
  function hnToSanwol(s) {
    if (hnCut.has(s)) return hnCut.get(s);
    const p = placeOnPath(s.path, { y: GJ_SANWOL[0], x: GJ_SANWOL[1] });
    // cutEnd: 산월IC에서 나가므로 끝 너머(동림 쪽) CCTV는 넣지 않음
    const out = p.d < 0.02 && p.along > 0 ? { ...s, path: cutLine(s.path, 0, p.along), cutEnd: true } : null;
    hnCut.set(s, out); return out;
  }
  for (const r of EV_ROUTES) {
    const last = r.segs[r.segs.length - 1], cut = last && last.road === '호남' ? hnToSanwol(last) : null;
    if (cut) r.downSegs = [...r.segs.slice(0, -1), cut, GJ_RING_SEG];
  }
  // 방향별 경로 구간: 하행은 산월IC → 순환도로 → 엠플러스광주, 상행은 원래 구간 (지금은 CCTV 경로 목록에서만 씀. 지도 경로선은 원래 구간)
  const segsOf = (r, dir) => (dir === 'down' && r.downSegs) || r.segs;
  const routeOffsets = r => { const o = []; let acc = 0; r.segs.forEach(s => { o.push(acc); acc += pathLen(s.path); }); return o; };
  // 경로 위 IC·JC (경로선에서 약 900m 안), 경로 순서대로
  const segMarksCache = new Map();
  function segMarks(s) { // 이 노선 구간 위 IC·JC, 구간 시작점에서의 위치 순서
    if (segMarksCache.has(s)) return segMarksCache.get(s);
    const list = [];
    for (const [nm, y, x] of TR_MARKS) {
      if (!/(IC|JC|분기점|나들목)$/.test(nm)) continue;
      const p = placeOnPath(s.path, { x, y });
      if (p.d <= 0.008 && p.along >= -EDGE && p.along <= p.total + EDGE) list.push({ nm, along: p.along });
    }
    list.sort((a, b) => a.along - b.along);
    const out = []; // 양방향 이름표가 따로 있어서 같은 이름이 연달아 나오면 하나로
    for (const m of list) { const prev = out.find(o => o.nm === m.nm); if (prev && Math.abs(prev.along - m.along) < 0.03) continue; out.push(m); }
    segMarksCache.set(s, out);
    return out;
  }
  // 구간 안 위치의 앞뒤 IC: a = 방금 지난 IC, b = 다음 IC (진행 방향 기준)
  function segBounds(s, along, dir) {
    const ms = segMarks(s);
    let before = null; for (const m of ms) { if (m.along <= along) before = m; else break; }
    const after = ms.find(m => m.along > along) || null;
    return dir === 'up' ? { a: after && after.nm, b: before && before.nm } : { a: before && before.nm, b: after && after.nm };
  }
  // 경로 안에서: 이 노선 구간 끝을 넘어가면 이웃 노선 구간의 첫 IC를 씀 (예: 천안논산 끝 → 경부 천안JC)
  // segs: 방향별 구간을 쓸 때만 (CCTV 경로 목록 하행). 없으면 경로 원래 구간
  function routeBounds(r, i, along, dir, segs = r.segs) {
    const bd = segBounds(segs[i], along, dir);
    const edge = (j, first) => { const ms = segs[j] && segMarks(segs[j]); return ms && ms.length ? (first ? ms[0] : ms[ms.length - 1]).nm : null; };
    if (!bd.b) bd.b = dir === 'up' ? edge(i - 1, false) : edge(i + 1, true);
    if (!bd.a) bd.a = dir === 'up' ? edge(i + 1, true) : edge(i - 1, false);
    return bd;
  }
  // "안성IC ~ 천안IC" (CCTV 구간 소제목)
  function routeSection(r, i, along, dir, segs) {
    const { a, b } = routeBounds(r, i, along, dir, segs);
    return a && b && a !== b ? `${a} ~ ${b}` : b ? `~ ${b}` : a ? `${a} ~` : '';
  }
  // "안성IC → 안성JC 구간" (사고·정체 위치). 한쪽만 알면 "안성IC 부근"
  const boundsLabel = (a, b) => a && b && a !== b ? `${a} → ${b}` : (a || b) ? `${a || b} 부근` : '';
  const sinceText = ms => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? '방금' : m < 60 ? `${m}분 전` : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''} 전`; };
  const hhmm = ms => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const agoText = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? '방금' : `${m}분 전`; };
  // ITS 응답 공통 검사: HTTP 상태, JSON, header.resultCode, body.items
  function parseItsList(res, text, what) {
    // ITS는 한도 초과 등도 HTTP 401과 함께 JSON 머리말(resultCode)로 알려 주므로 머리말을 먼저 봄
    let j = null; try { j = JSON.parse(text); } catch {}
    const h0 = j && (j.header || (j.response && j.response.header));
    if (h0 && h0.resultCode != null && String(h0.resultCode) !== '0') {
      const code = String(h0.resultCode);
      const e = new Error(code === '4001' ? 'ITS 월간 호출 한도를 넘었어요 (국가교통정보센터에서 한도 증설 필요)' : (h0.resultMsg || `ITS 오류 ${code}`)); e.code = code; throw e;
    }
    if (!res.ok) throw new Error(`ITS 서버 오류 (HTTP ${res.status})`);
    if (!j) throw new Error(`${what} 응답을 읽지 못했어요`);
    const h = j && (j.header || (j.response && j.response.header));
    if (!h || h.resultCode == null) throw new Error(`${what} 응답 형식이 달라요`);
    if (String(h.resultCode) !== '0') { const e = new Error(h.resultMsg || `ITS 오류 ${h.resultCode}`); e.code = String(h.resultCode); throw e; }
    const body = j.body || (j.response && j.response.body);
    if (!body || body.items == null) throw new Error(`${what} 응답에 목록이 없어요`);
    let items = body.items; if (items === '') return []; items = items.item || items;
    return isArr(items) ? items : [items];
  }

  // =====================================================================
  // 🚨 사고 (ITS 돌발상황정보: 고속도로 사고·공사) — 광주까지 전체 경로
  // =====================================================================
  const INC_API = 'https://openapi.its.go.kr:9443/eventInfo';
  const INC_TTL = 5 * 60 * 1000; // 5분 안에 받은 자료는 그대로 씀 (ITS 자료도 5분 단위)
  const inc = { list: null, okAt: 0, err: '', open: new Set(), corOpen: false, player: null, loading: false };
  // 사고·정체 화면이 같이 쓰는 방향: 처음엔 하행, 앱을 켜 둔 동안은 마지막에 고른 방향 기억
  let listDir = 'down';
  function dirSegPaint(el, n) { // n: { down, up } 건수 (모르면 null)
    const b = d => `<button class="${listDir === d ? 'on' : ''}" data-dir="${d}">${d === 'down' ? '하행 <small>→광주</small>' : '상행 <small>광주→</small>'}`
      + (n ? `<span class="n ${n[d] ? '' : 'zero'}">${n[d]}</span>` : '') + '</button>';
    el.innerHTML = b('down') + b('up');
  }
  // 받은 지 10분 넘은 사고 목록은 보여 주지 않음 (앱을 한참 뒤에 다시 열었을 때 예전 사고가 먼저 보이지 않게).
  // 새로 받기에 실패했을 때만 예전 목록을 '갱신 실패' 경고와 함께 보여 줌
  const INC_OLD = 10 * 60 * 1000;
  const incUsable = () => inc.list && (Date.now() - inc.okAt < INC_OLD || (inc.err && !inc.loading)) ? inc.list : null;
  // 종류: acc 교통사고 / brk 고장·장애물 / wx 기상·재난 / cor 공사(안 보여 줌) / etc 차량증가·정체, 이벤트 등(안 보여 줌)
  const incKind = e => /사고/.test(e.eventType || '') ? 'acc' : /고장|장애물/.test(e.eventDetailType || '') ? 'brk'
    : /기상|재난/.test(e.eventType || '') ? 'wx' : /공사|작업/.test(e.eventType || '') ? 'cor' : 'etc';
  function incLoad({ force = false, signal } = {}) {
    if (!force && !inc.err && inc.list && Date.now() - inc.okAt < INC_TTL) return Promise.resolve(inc.list);
    return shared('inc', async sig => {
      if (!state.key) throw new Error('ITS 인증키가 없어요');
      const p = new URLSearchParams({ apiKey: state.key, type: 'ex', eventType: 'all', getType: 'json' });
      inc.loading = true; incAgeText();
      try {
        const { res, text } = await getText(`${INC_API}?${p}`, { timeout: 20000, signal: sig });
        const rows = parseItsList(res, text, '사고정보');
        const now = Date.now();
        inc.list = rows.filter(r => r && finite(r.coordX) && finite(r.coordY))
          .filter(r => { const end = ymdToMs(r.endDate); return !end || end > now; }) // 이미 끝난 것은 뺌
          .map((r, i) => ({ id: `${r.linkId || ''}|${r.startDate || ''}|${(+r.coordX).toFixed(5)}|${(+r.coordY).toFixed(5)}|${i}`,
            linkId: String(r.linkId || ''), x: +r.coordX, y: +r.coordY, road: String(r.roadName || '').trim(), type: String(r.eventType || ''),
            detail: String(r.eventDetailType || ''), dir: String(r.roadDrcType || ''), lanes: String(r.lanesBlocked || '').trim(),
            block: String(r.lanesBlockType || '').trim(), msg: String(r.message || '').trim(), start: String(r.startDate || ''), end: String(r.endDate || ''), kind: incKind(r) }));
        inc.okAt = now; inc.err = '';
        return inc.list;
      } catch (e) { if (!isAbort(e)) inc.err = e.message; throw e; }
      finally { inc.loading = false; incAgeText(); }
    }, signal);
  }
  const roadBase = s => norm(s).replace(/\(.*\)$/, '');
  function incRoadOk(e, s) {
    const rn = roadBase(e.road); if (!rn) return null;
    if ((s.exact || []).map(roadBase).includes(rn)) return true;
    const keys = [s.road, ...(s.alt || [])].map(norm), nots = (s.not || []).map(norm);
    return keys.some(k => rn.includes(k)) && !nots.some(k => rn.includes(k));
  }
  // ITS 사고 방향(roadDrcType)은 실제로 '기점'·'종점'으로 옴. 고속도로 기점은 남북 노선은 남쪽 끝, 동서 노선(영동·새만금포항)은 서쪽 끝
  // (2026-12-02 자료에서 링크 방향으로 확인: 경부·서해안·중부·호남 기점=남쪽, 영동 기점=서쪽). 순환선은 둥글어서 판단하지 않음
  const KIJEOM_WEST = new Set(['영동', '새만금포항']), RING_ROADS = new Set(['수도권제1순환']);
  function kijeomDir(s) { // 이 구간을 광주 쪽으로 따라갈 때 기점 쪽으로 가면 'down'(기점=하행), 아니면 'up'
    if (RING_ROADS.has(s.road) || !s.path || s.path.length < 2) return null;
    const a = s.path[0], b = s.path[s.path.length - 1];
    const toward = KIJEOM_WEST.has(s.road) ? b[1] < a[1] : b[0] < a[0];
    return toward ? 'down' : 'up';
  }
  function incDir(e, s) { // 링크로 못 찾을 때만 쓰는 방식: 방향 글자로 판단
    const t = e.dir.replace(/\s/g, ''), d = segDirs(s);
    if (!t || /양방향/.test(t)) return 'both';
    if (/상행/.test(t)) return 'up'; if (/하행/.test(t)) return 'down';
    if (/^(기점|종점)/.test(t)) { const k = kijeomDir(s); return !k ? 'both' : t.startsWith('기점') ? k : (k === 'down' ? 'up' : 'down'); }
    if (!d) return 'both';
    const back = d.fwdAbs === 'up' ? 'down' : 'up', found = new Set();
    t.split(/[,·/]/).map(w => w.replace(/방향$/, '')).forEach(w => { if (d.fwd.some(k => w.includes(k))) found.add(d.fwdAbs); else if (d.back.some(k => w.includes(k))) found.add(back); });
    return found.size === 1 ? [...found][0] : 'both';
  }
  // 링크의 시작점→끝점이 경로선 위에서 광주 쪽으로 가면 'down'(하행), 반대면 'up'(상행)
  function linkDir(s, g) { return placeOnPath(s.path, { x: g.tx, y: g.ty }).along > placeOnPath(s.path, { x: g.fx, y: g.fy }).along ? 'down' : 'up'; }
  // 경로별 링크 표 (내장 자료라 한 번만 계산): 링크ID → { si 노선구간 번호, along, pos 경로 위 위치, d, dir 상행·하행 }
  const TR_BY_ROAD = new Map();
  for (const [id, g] of TR_LINKS) { if (!TR_BY_ROAD.has(g.road)) TR_BY_ROAD.set(g.road, []); TR_BY_ROAD.get(g.road).push([id, g]); }
  const linkTables = new Map();
  // ITS '범위 안 모든 도로' 자료로 링크를 만든 노선 (2026-12-02 추가분): 본선 말고 진출입로·연결로 링크도 같은 노선 이름으로 들어 있음
  const RAMP_ROADS = new Set(['서부내륙', '서천공주', '당진영덕', '수원광명', '평택화성']), MAIN_NEAR = 0.0009; // 본선에서 약 100m 안
  function routeLinks(r) {
    let t = linkTables.get(r); if (t) return t;
    t = new Map();
    const offs = routeOffsets(r);
    r.segs.forEach((s, i) => {
      for (const [id, g] of TR_BY_ROAD.get(s.road) || []) {
        const p = placeOnPath(s.path, g);
        if (p.d > 0.03 || p.along < -EDGE || p.along > p.total + EDGE) continue;
        // 진출입로가 섞인 노선: 링크 양 끝이 모두 본선(실제 도로 좌표 경로선) 가까이에 있을 때만 본선 구간으로 봄.
        // 휴게소 하이패스IC·분기점 연결로는 속도가 늘 5~20km/h라, 넣으면 본선이 정체인 것처럼 계산됨
        if (s.real && RAMP_ROADS.has(s.road) && Math.max(placeOnPath(s.path, { x: g.fx, y: g.fy }).d, placeOnPath(s.path, { x: g.tx, y: g.ty }).d) > MAIN_NEAR) continue;
        const old = t.get(id); if (old && old.d <= p.d) continue; // 같은 노선이 두 번 나오는 경로는 더 가까운 쪽 하나만
        t.set(id, { si: i, along: p.along, pos: offs[i] + p.along, d: p.d, dir: linkDir(s, g) });
      }
    });
    linkTables.set(r, t);
    return t;
  }
  // 파일을 연 뒤 한가할 때 경로마다 하나씩 미리 계산 (한꺼번에 하면 여는 순간 멈출 수 있어서)
  (function prebuildLinks() {
    const idle = window.requestIdleCallback || (f => setTimeout(f, 100));
    const todo = [...EV_ROUTES];
    const step = dl => { do { routeLinks(todo.shift()); } while (todo.length && dl && dl.timeRemaining && dl.timeRemaining() > 8); if (todo.length) idle(step); };
    idle(step);
  })();
  // 경로 위 사고·공사: 링크 ID가 구간 표에 있으면 정확한 노선·방향으로, 없으면(진출입로 등) 좌표·방향 글자로
  // 지금 보여 줄 것만: 교통사고 2시간, 고장·장애물 1시간. 기상·재난은 뺌.
  // 공사(미리 준비해서 정체가 거의 없음), 차량증가/정체(정체 화면에서 실시간 속도로 보여 줌), 이벤트·홍보는 빼기
  const HOUR = 3600 * 1000;
  function incShow(e) {
    if (/^<[^>]*>\s*::/.test(e.msg) || /국민참여단/.test(e.msg)) return false; // "<사고>::…" 국민참여단 도로 보수 요청 글은 실제 사고가 아님
    const st = ymdToMs(e.start), age = st ? Date.now() - st : 0;
    // 갓길에서만 처리 중(차로 막힘 없음)인 교통사고·고장·장애물은 뺌 (사고 화면·지도 모두). "(3차로,갓길)"처럼 차로도 막으면 남김
    const shoulderOnly = () => { const t = `${e.msg} ${e.lanes} ${e.block}`; return /갓길/.test(t) && !/\d\s*차로|전면\s*차단/.test(t); };
    if (e.kind === 'acc') return !shoulderOnly() && age < 2 * HOUR;
    if (e.kind === 'brk') return !shoulderOnly() && age < HOUR;
    // 기상·재난(빗길·노면습기·안개·강설 등)은 뺌: 날씨만 궂으면 수십 건씩 떠서 사고가 묻힘 (날씨는 날씨 화면·기상특보로)
    return false;
  }
  function incForRoute(r, list) {
    list = (list || []).filter(incShow);
    const offs = routeOffsets(r), out = [], table = routeLinks(r);
    for (const e of list || []) {
      const g = e.linkId && TR_LINKS.get(e.linkId);
      let hit = null;
      if (g) {
        const L = table.get(e.linkId); // 미리 계산해 둔 표에서 위치·방향
        if (L) hit = { s: r.segs[L.si], i: L.si, p: { along: L.along, d: L.d }, abs: e.dir.includes('양방향') ? 'both' : L.dir };
      } else {
        r.segs.forEach((s, i) => {
          const ok = incRoadOk(e, s); if (ok === false) return;
          const p = placeOnPath(s.path, e);
          if (p.d > (ok === null ? 0.012 : 0.05) || p.along < -EDGE || p.along > p.total + EDGE) return;
          if (!hit || p.d < hit.p.d) hit = { s, i, p, abs: incDir(e, s) };
        });
      }
      if (!hit) continue;
      const pos = offs[hit.i] + hit.p.along, bd = routeBounds(r, hit.i, hit.p.along, hit.abs === 'up' ? 'up' : 'down');
      out.push({ e, road: hit.s.road, pos, abs: hit.abs, where: hit.abs === 'both' ? boundsLabel(bd.a, bd.b).replace('→', '~') : boundsLabel(bd.a, bd.b) });
    }
    return out.sort((a, b) => a.pos - b.pos);
  }
  const meters = (a, b) => Math.hypot((a.y - b.y) * 111000, (a.x - b.x) * 111000 * Math.cos(a.y * Math.PI / 180));
  function nearestCam(e) {
    const all = indexList('ex'); if (!all) return null;
    const rn = roadBase(e.road);
    let best = null;
    for (const c of all) {
      const m = meters(e, c); if (m > 5000) continue;
      const score = m - (rn && roadBase(splitName(c.name).road) === rn ? 2000 : 0);
      if (!best || score < best.score) best = { c, m, score };
    }
    return best;
  }
  const fmtDist = m => m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
  function fmtTime(s) {
    const ms = ymdToMs(s); if (!ms) return '';
    const d = new Date(ms), now = new Date(), hm = hhmm(ms);
    return d.toDateString() === now.toDateString() ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  }
  const incCount = items => { const c = { acc: 0, brk: 0, wx: 0 }; items.forEach(it => { if (it.e.kind in c) c[it.e.kind]++; }); return c; };
  function cntHtml(c, unit = '') {
    if (!c.acc && !c.brk && !c.wx) return '<span class="ok">등록 사고 없음</span>';
    return [c.acc ? `<span class="acc">사고 ${c.acc}${unit}</span>` : '', c.brk ? `<span class="cor">고장·장애물 ${c.brk}${unit}</span>` : '', c.wx ? `<span class="etc">기상·재난 ${c.wx}${unit}</span>` : ''].filter(Boolean).join(' ');
  }
  function incCardHtml(it) {
    const e = it.e, near = nearestCam(e);
    const kindName = e.kind === 'acc' ? '교통사고' : e.kind === 'brk' ? (e.detail || '고장·장애물') : e.type || '돌발';
    const title = `${e.road || '고속도로'} ${kindName}${e.kind !== 'brk' && e.detail && e.detail !== e.type ? ` · ${e.detail}` : ''}`;
    const where = [it.where, e.dir, e.lanes, e.block].filter(Boolean).join(' · ');
    // 카드 색: 교통사고 빨강, 고장·장애물 주황, 기상·재난 기본
    return `<div class="inc-card ${e.kind === 'acc' ? 'acc' : e.kind === 'brk' ? 'cor' : 'etc'}" data-incid="${esc(e.id)}">
      <div class="ic-title">${e.kind === 'acc' ? '⚠' : e.kind === 'brk' ? '🔧' : '🌧'} ${esc(title)}</div>
      ${where ? `<div class="ic-where">${esc(where)}</div>` : ''}
      ${e.msg ? `<div class="ic-msg">${esc(e.msg)}</div>` : ''}
      <div class="ic-time">발생 ${esc(fmtTime(e.start) || '-')}${ymdToMs(e.start) ? ' · ' + esc(sinceText(ymdToMs(e.start))) : ''}</div>
      ${near ? `<button class="ic-cctv" data-inccam="${esc(near.c.id)}">📹 ${e.kind === 'acc' ? '사고' : e.kind === 'brk' ? '현장' : '인근'} 인근 CCTV · ${esc(splitName(near.c.name).place)} · ${fmtDist(near.m)}<span>▶</span></button>` : ''}
      <div class="ic-player"></div>
    </div>`;
  }
  // 받는 중은 빨간 깜빡임, 다 받은 최신 정보(10분 안)는 초록 굵게, 실패는 주황
  function incAgeText() {
    // 5분 안 자료가 있으면 초록 그대로 (뒤에서 갱신 중이면 회색 '갱신 중'), 자료가 없거나 5분 넘었을 때만 빨간 '받는 중'
    const failed = !!(inc.err && inc.okAt), recent = !!inc.okAt && Date.now() - inc.okAt < INC_TTL, fresh = recent && !inc.err;
    const base = failed ? `⚠ 갱신 실패 · 마지막 정상 수신 ${hhmm(inc.okAt)}` : inc.okAt && incUsable() ? `${agoText(inc.okAt)} 수신` : '';
    const html = `<span class="${fresh ? 'fresh' : ''}">${esc(base)}</span>` + (inc.loading ? (base ? ' · ' : '') + (recent ? '<span class="loading">갱신 중</span>' : '<span class="loading">받는 중</span>') : ''); // 받는 동안은 빨간 깜빡임 (충전 화면과 같게)
    $$('.inc-age').forEach(el => { el.innerHTML = html; el.classList.toggle('warn', failed); });
  }
  function incStopPlayer() { if (inc.player) { inc.player.handle.destroy(); inc.player.box.innerHTML = ''; inc.player = null; } }
  function incPaint() {
    subSegPaint(); // 위 [정체 | 사고] 건수
    $('#incInfo').innerHTML = `<b>🚨 고속도로 사고</b> · 광주까지 전체 경로<br><span class="inc-age"></span>`;
    incAgeText();
    const list = incUsable();
    if (!list) { incStopPlayer(); dirSegPaint($('#incDirSeg'), null); $('#incList').innerHTML = `<div class="empty">${inc.err && !inc.loading ? '⚠ ' + esc(inc.err) : '사고정보 받는 중…'}</div>`; return; }
    if (inc.player) return; // 영상을 보는 중이면 다시 그리지 않음
    // 방향별 건수: 여러 경로에 겹치는 같은 사고는 한 번만
    const byRoute = new Map(EV_ROUTES.map(r => [r.id, incForRoute(r, list)])), ids = { down: new Set(), up: new Set() };
    for (const items of byRoute.values()) for (const it of items) for (const d of ['down', 'up']) if (it.abs === d || it.abs === 'both') ids[d].add(it.e.id);
    dirSegPaint($('#incDirSeg'), { down: ids.down.size, up: ids.up.size });
    const html = [], d = listDir;
    for (const o of ORIGINS) {
      html.push(`<div class="inc-sec">${d === 'up' ? `광주 → ${o}` : `${o} → 광주`} <small>${d === 'up' ? '상행' : '하행'}</small></div>`);
      for (const r of EV_ROUTES.filter(x => x.from === o)) {
        const items = byRoute.get(r.id).filter(it => it.abs === d || it.abs === 'both');
        if (d === 'up') items.reverse();
        const key = `${d}|${r.id}`, open = inc.open.has(key);
        const label = (d === 'up' ? r.label.split('→').reverse() : r.label.split('→')).join(' → ');
        html.push(`<div class="inc-row ${open ? 'open' : ''}" data-inckey="${key}"><span class="lbl">${r.area ? `<span class="from">${esc(r.area)}</span>` : ''}${esc(label)}</span><span class="cnt">${cntHtml(incCount(items))}</span></div>`);
        if (open) html.push(`<div class="inc-detail">${items.length ? items.map(incCardHtml).join('') : '<div class="none">등록된 사고가 없어요</div>'}</div>`);
      }
    }
    $('#incList').innerHTML = html.join('');
  }
  function incOpen() { incPaint(); trafficTick(false); } // 미리 받아 둔 자료로 바로 그리고, 오래됐으면 새로 받음
  $('#incRefresh').addEventListener('click', () => { trafficTick(true); });
  $('#incDirSeg').addEventListener('click', e => { const b = e.target.closest('[data-dir]'); if (!b || b.dataset.dir === listDir) return; listDir = b.dataset.dir; if (window.MapView && window.MapView.setDir) window.MapView.setDir(listDir); incStopPlayer(); incPaint(); });
  // 카드 안 📹: 그 자리에서 재생 (한 번에 하나). 사고·정체 화면이 같이 씀
  function inlinePlay(holder, b, repaint) {
    const card = b.closest('.inc-card'), box = $('.ic-player', card);
    const was = holder.player && holder.player.box === box;
    if (holder.player) { holder.player.handle.destroy(); holder.player.box.innerHTML = ''; holder.player = null; }
    if (was) { repaint(); return; }
    const cam = (indexList('ex') || []).find(c => c.id === b.dataset.inccam); if (!cam) return;
    box.innerHTML = `<div class="screen"><video muted playsinline preload="none"></video><div class="msg">연결 중…</div>
      <div class="ov tl"><span class="pill"><span class="live st-connecting">연결 중</span><span class="sep">·</span><span class="place">${esc(splitName(cam.name).place)}</span></span></div>
      <div class="ov tr"><button class="obtn flip" data-flipbtn title="좌우 반전">↔</button><button class="obtn" data-fs title="크게 보기">⛶</button><button class="obtn vx" data-inccam="${esc(cam.id)}" title="닫기">✕</button></div><div class="ov bl">${esc(splitName(cam.name).road)}</div></div>`;
    holder.player ={ box, handle: playInto($('.screen', box), cam) };
  }
  $('#incList').addEventListener('click', e => {
    const row = e.target.closest('[data-inckey]');
    if (row) { incStopPlayer(); const k = row.dataset.inckey; inc.open.has(k) ? inc.open.delete(k) : inc.open.add(k); incPaint(); return; }
    const b = e.target.closest('[data-inccam]'); if (b) inlinePlay(inc, b, incPaint);
  });

  // ---------- CCTV 경로 화면 안의 사고 요약 줄 + 사고 카드 ----------
  let incCams = [];
  function paintRouteIncidents(r) {
    const box = $('#incWrap'); if (!box || !r) return;
    const evr = EV_ROUTES.find(x => x.id === r.id) || r; // 사고는 광주까지 전체
    const list = incUsable();
    if (!list) { box.innerHTML = inc.err && !inc.loading ? `<div class="incbar"><span class="muted">⚠ 사고정보: ${esc(inc.err)}</span></div>` : '<div class="incbar"><span class="inc-age"></span></div>'; incAgeText(); return; }
    const items = incForRoute(evr, list).filter(it => it.abs === cctvDir || it.abs === 'both');
    if (cctvDir === 'up') items.reverse();
    box.innerHTML = `<div class="incbar">${cntHtml(incCount(items), '건')}<span class="inc-age"></span></div>` + items.map(incCardHtml).join('');
    incAgeText();
  }
  function renderRouteIncidents(r) { paintRouteIncidents(r); trafficTick(false); }
  function stopRouteIncidents() {}
  $('#incWrap').addEventListener('click', e => {
    const b = e.target.closest('[data-inccam]'); if (!b) return;
    const id = b.dataset.inccam;
    if (routeCams.some(c => c.id === id)) playOne('route', id);
    else { const cam = (indexList('ex') || []).find(c => c.id === id); if (!cam) return; incCams = [cam]; playOne('inc', id); }
    $('#player').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // =====================================================================
  // 🚦 정체 (ITS 교통소통정보: 고속도로 구간 속도) — 광주까지 전체 경로
  // =====================================================================
  const TR_API = 'https://openapi.its.go.kr:9443/trafficInfo';
  // ITS 노선 번호 (고창담양선은 ITS 소통정보에 없음). 중부선 0352·호남지선 2510은 남양주·하남 출발 중부→호남지선 경로용 (2026-12-03 다시 넣음)
  // 서부내륙 경로용(2026-12-02): 수원광명·평택화성 0170, 서천공주 1510, 당진영덕 0301.
  // 서부내륙고속도로는 ITS '고속도로' 자료에 없고 '전체' 자료에만 있어서 'all:'로 표시 → 길을 따라 좁은 범위 몇 개로 나눠 받음 (일반도로가 섞여 와서)
  const TR_CODES = { '경부': '0010', '천안논산': '0252', '호남': '0251', '서울세종': '0290',
    '수도권제1순환': '1000', '서해안': '0150', '영동': '0500', '평택시흥': '0153', '새만금포항': '0202',
    '수원광명': '0170', '평택화성': '0170', '서천공주': '1510', '당진영덕': '0301', '서부내륙': 'all:0170', '중부': '0352', '호남지선': '2510' };
  // 노선마다 앱 경로가 실제로 지나는 범위(좌표 사각형 + 약 5km 여유)만 받음. 예: 경부선은 서울~부산 전체 대신 서울~천안만 → 응답이 작고 빠름
  const jamBoxes = {};
  const boxOf = (pts, M) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [y, x] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return x0 === Infinity ? null : { minX: (x0 - M).toFixed(3), maxX: (x1 + M).toFixed(3), minY: (y0 - M).toFixed(3), maxY: (y1 + M).toFixed(3) }; };
  function jamBox(road) {
    if (jamBoxes[road] !== undefined) return jamBoxes[road];
    const pts = []; for (const r of EV_ROUTES) for (const s of r.segs) if (s.road === road) pts.push(...s.path);
    return (jamBoxes[road] = boxOf(pts, 0.05));
  }
  // '전체' 자료로 받는 노선: 길을 따라 약 12km씩 잘라 작은 범위(약 1.5km 여유) 여러 개로 → 일반도로가 덜 섞임
  function jamBoxList(road) {
    const key = road + '|list'; if (jamBoxes[key]) return jamBoxes[key];
    const paths = []; for (const r of EV_ROUTES) for (const s of r.segs) if (s.road === road && !paths.includes(s.path)) paths.push(s.path);
    paths.sort((a, b) => b.length - a.length); // 가장 긴 구간부터. 다른 구간(포승JC 갈래 등)은 앞 범위에 안 들어간 점만 더 받음
    const out = [], inBoxes = ([y, x]) => out.some(b => x >= +b.minX && x <= +b.maxX && y >= +b.minY && y <= +b.maxY);
    for (const path of paths) {
      let cur = [];
      for (const p of path) {
        if (out.length && path !== paths[0] && inBoxes(p)) { if (cur.length > 1) out.push(boxOf(cur, 0.015)); cur = []; continue; }
        cur.push(p); const b = boxOf(cur, 0); if (b && (b.maxY - b.minY > 0.11 || b.maxX - b.minX > 0.13)) { out.push(boxOf(cur, 0.015)); cur = [p]; }
      }
      if (cur.length > 1 || (cur.length === 1 && path !== paths[0])) out.push(boxOf(cur, 0.015));
    }
    return (jamBoxes[key] = out);
  }
  const JAM_TTL = 5 * 60 * 1000, JAM_POLL = 5 * 60 * 1000, JAM_OLD = 10 * 60 * 1000; // ITS 정체 자료가 5분 단위로 만들어져서 5분마다
  const JAM_MIN_DELAY = 20; // 경로 전체 지연(+분)이 이보다 작으면 정체 목록에서 뺌
  const JAM_SPEED = { jam: 30, slow: 30 }, FREE_SPEED = 100; // 정체는 30km/h 미만만 (서행은 보지 않음), 평소 100km/h 기준으로 지연 계산
  // 노선 14개를 한꺼번에 요청 (크롬은 같은 서버에 보통 6개씩 보내고 나머지는 자리가 나는 대로).
  // 한 번에 3개 넘게 실패하면 서버가 버거운 것으로 보고 하루 동안 4개씩으로 돌아감
  const JAM_PAR = 16, JAM_PAR_SAFE = 4; // 노선 수(중부·호남지선 다시 넣어서 16개)
  const jamParOff = store.get('jam.par', null, v => isObj(v) && finite(v.until));
  let jamPar = jamParOff && jamParOff.until > Date.now() ? JAM_PAR_SAFE : JAM_PAR;
  let jamQueue = makeLimiter(jamPar);
  // 노선마다 실제 응답 시간(ms)을 휴대폰에 기억해서 받는 순서를 정함 (최근 값에 1/3 비중). 처음엔 응답 크기로 짐작한 값
  const JAM_RT0 = { '경부': 30000, '새만금포항': 9000, '수도권제1순환': 7000, '서해안': 6500, '호남': 6000, '평택시흥': 5500, '영동': 5000, '중부': 4000, '호남지선': 2500, '서울세종': 2200, '천안논산': 2000,
    '서부내륙': 8000, '당진영덕': 8000, '서천공주': 4500, '수원광명': 4000, '평택화성': 4000 };
  const jamRt = Object.assign({}, JAM_RT0, store.get('jam.rt', {}, v => isObj(v)));
  function jamRtSave(road, ms) { jamRt[road] = Math.round(finite(jamRt[road]) ? jamRt[road] * 2 / 3 + ms / 3 : ms); store.set('jam.rt', jamRt); }
  // 받는 순서: (지도에서 보는 지역 노선) → 가장 느린 노선(전체 끝나는 시간이 늦어지지 않게 먼저 시작) → 나머지는 빠른 것부터
  function jamOrder(first = []) {
    const rest = Object.keys(TR_CODES).filter(rd => !first.includes(rd)).sort((a, b) => (jamRt[a] || 5000) - (jamRt[b] || 5000));
    const slow = rest.pop();
    return [...first, ...(slow ? [slow] : []), ...rest];
  }
  // 노선마다: items, 마지막 요청 시각(reqAt), 마지막 정상 수신(okAt), 교통정보 수집 시각(dataAt). 실패 이유는 jam.err
  const jam = { roads: {}, reqAt: {}, err: {}, open: new Set(), player: null, loading: false, quotaUntil: 0, ver: 0, shown: new Set(), part: {} }; // ver: 속도 자료가 바뀔 때마다 +1, part: 지도용 지역만 먼저 받은 자료

  function jamParse(rows, road) { // road: 그 노선 구간만 (같은 번호를 쓰는 노선·'전체' 자료의 다른 길 빼기)
    const items = []; let dataAt = 0;
    for (const it of rows) {
      if (!it || it.linkId == null) continue;
      const id = String(it.linkId), sp = Number(it.speed), tt = Number(it.travelTime), g = TR_LINKS.get(id);
      if (!g || (road && g.road !== road) || !Number.isFinite(sp) || sp < 0) continue;
      items.push({ id, speed: sp, tt: Number.isFinite(tt) && tt > 0 ? tt : 0 }); // 속도 0 = 정보 없음(정체·원활 어느 쪽에도 안 넣음)
      dataAt = Math.max(dataAt, ymdToMs(it.createdDate));
    }
    return { items, dataAt };
  }
  function jamLoadRoad(road, { force = false, signal } = {}) {
    const code = TR_CODES[road]; if (!code) return Promise.resolve(null);
    const mem = jam.roads[road];
    if (!force && !jam.err[road] && mem && Date.now() - mem.okAt < JAM_TTL) return Promise.resolve(mem);
    return shared(`tr:${code}:${road}`, sig => jamQueue.run(async () => {
      if (!state.key) throw new Error('ITS 인증키가 없어요');
      jam.reqAt[road] = Date.now();
      try {
        const t0 = performance.now();
        let items = [], dataAt = 0;
        if (code.startsWith('all:')) { // '전체' 자료: 길을 따라 나눈 범위들을 차례로 받아 합침
          for (const b of jamBoxList(road)) {
            const p = new URLSearchParams({ apiKey: state.key, type: 'all', routeNo: code.slice(4), drcType: 'all', ...b, getType: 'json' });
            const { res, text } = await getText(`${TR_API}?${p}`, { timeout: 30000, signal: sig });
            const r = jamParse(parseItsList(res, text, '정체'), road); items.push(...r.items); dataAt = Math.max(dataAt, r.dataAt);
          }
        } else {
          const p = new URLSearchParams({ apiKey: state.key, type: 'ex', routeNo: code, drcType: 'all', ...(jamBox(road) || {}), getType: 'json' });
          const { res, text } = await getText(`${TR_API}?${p}`, { timeout: 60000, signal: sig }); // 경부선처럼 큰 노선은 20~45초
          ({ items, dataAt } = jamParse(parseItsList(res, text, '정체'), road));
        }
        if (!items.length) throw new Error('정체 응답에 쓸 수 있는 구간이 없어요');
        jamRtSave(road, performance.now() - t0);
        const out = { items, okAt: Date.now(), dataAt };
        jam.roads[road] = out; delete jam.err[road]; jam.ver++;
        return out;
      } catch (e) {
        if (!isAbort(e)) { jam.err[road] = e.message; if (e.code === '4001') jam.quotaUntil = Date.now() + 3 * 3600 * 1000; } // 월간 한도 초과: 3시간 동안 정체 요청을 쉼
        throw e;
      }
    }, sig), signal);
  }
  // 경로 위 정체·서행. 링크마다 시작점→끝점이 경로선 위에서 광주 쪽으로 가면 하행, 반대면 상행
  // 속도 자료가 바뀌지 않았으면 계산 결과를 그대로 씀 (경로 줄 펼치기·접기는 화면만 다시 그림)
  // 받은 지 10분 넘은 노선 자료는 쓰지 않음 (앱을 한참 뒤에 다시 열었을 때 예전 정체가 먼저 보이지 않게).
  // 새로 받기에 실패했을 때만 예전 자료를 '⚠ 12:30 자료' 경고와 함께 씀
  const jamData = rd => { const d = jam.roads[rd]; return d && (Date.now() - d.okAt < JAM_OLD || (jam.err[rd] && !jam.loading)) ? d : null; };
  const jamCache = new Map();
  function jamForRoute(r, dir) {
    const key = `${r.id}|${dir}`, hitC = jamCache.get(key);
    const use = r.segs.map(s => jamData(s.road) ? 1 : 0).join(''); // 쓸 수 있는 노선이 바뀌면 다시 계산
    const core = hitC && hitC.ver === jam.ver && hitC.use === use ? hitC.core : jamCore(r, dir);
    if (!hitC || hitC.core !== core) jamCache.set(key, { ver: jam.ver, use, core });
    // 갱신 실패·오래된 자료 표시는 시간이 지나면 바뀌므로 매번
    const used = [...new Set(r.segs.map(s => s.road))].filter(jamData);
    const stale = used.filter(rd => jam.err[rd]).map(rd => `${roadName(rd)} ${hhmm(jam.roads[rd].dataAt || jam.roads[rd].okAt)} 자료`);
    const old = used.some(rd => jam.roads[rd].dataAt && Date.now() - jam.roads[rd].dataAt > JAM_OLD);
    return { ...core, stale, old };
  }
  function jamCore(r, dir) {
    const table = routeLinks(r), pts = [], missing = new Set(), noSource = new Set(), seen = new Set();
    r.segs.forEach(s => {
      if (!TR_CODES[s.road]) { noSource.add(s.road); return; }
      const data = jamData(s.road);
      if (!data) { missing.add(s.road); return; }
      if (seen.has(s.road)) return; seen.add(s.road);
      for (const it of data.items) {
        const L = table.get(it.id); if (!L || L.dir !== dir) continue; // 표에서 찾기만 (위치·방향은 미리 계산됨)
        const g = TR_LINKS.get(it.id);
        pts.push({ pos: L.pos, along: L.along, si: L.si, speed: it.speed, tt: it.tt, len: g.len, g, road: s.road });
      }
    });
    pts.sort((a, b) => a.pos - b.pos);
    if (dir === 'up') pts.reverse();
    const known = pts.filter(p => p.speed > 0);
    // 이어진 정체(30km/h 미만) 링크를 한 구간으로 (1km 안쪽 끊김은 이어 봄, 속도 0(정보 없음)은 건너뜀)
    let runs = []; let cur = null;
    known.forEach((p, i) => {
      if (p.speed >= JAM_SPEED.slow) { cur = null; return; }
      if (cur && Math.abs(p.pos - cur.lastPos) < 0.012) { cur.links.push(p); cur.lastPos = p.pos; cur.last = i; return; }
      cur = { links: [p], lastPos: p.pos, first: i, last: i }; runs.push(cur);
    });
    // 외딴 초저속 구간 걸러내기: 짧은(1km 이하) 구간만 10km/h 이하인데 바로 앞뒤(1.3km 안)가 시속 60km 이상이면
    // 실제 정체가 아니라 측정값이 빈 구간(예: 용봉IC 옆 오치육교 1km/h, 영동선 동군포 5km/h — CCTV로는 원활)으로 보고 정체로 세지 않음
    runs = runs.filter(rn => {
      const len = rn.links.reduce((a, l) => a + (l.len || 0), 0), min = Math.min(...rn.links.map(l => l.speed));
      if (len > 1000 || min > 10) return true;
      const nb = [known[rn.first - 1], known[rn.last + 1]].filter(n => n && Math.min(Math.abs(n.pos - rn.links[0].pos), Math.abs(n.pos - rn.lastPos)) < 0.012);
      return !(nb.length && nb.every(n => n.speed >= 60));
    });
    const sum = { jamKm: 0, slowKm: 0, delay: 0 };
    runs.forEach(rn => {
      // 통과시간 기준 평균속도: ITS 통행시간이 있으면 그것과 ITS 속도로 거리를 계산(짝이 맞게), 없으면 표준노드링크 길이로
      let hours = 0, km = 0, jamKm = 0;
      // 1~5km/h 링크는 정체로 세지만, 시간은 5km/h로 계산 (외딴 1km/h 링크 하나가 지연을 수십 분 늘리지 않게)
      for (const l of rn.links) {
        const k = l.tt ? l.speed * l.tt / 3600 : l.len / 1000, h = k / Math.max(l.speed, 5);
        hours += h; km += k; if (l.speed < JAM_SPEED.jam) jamKm += k;
      }
      rn.km = km; rn.minutes = hours * 60; rn.speed = hours ? km / hours : 0;
      rn.delay = Math.max(0, rn.minutes - km / FREE_SPEED * 60);
      rn.min = Math.min(...rn.links.map(x => x.speed));
      rn.cls = rn.min < JAM_SPEED.jam ? 'jam' : 'slow';
      rn.mid = rn.links[Math.floor(rn.links.length / 2)].g; rn.road = rn.links[0].road;
      const f = rn.links[0], l = rn.links[rn.links.length - 1];
      rn.label = boundsLabel(routeBounds(r, f.si, f.along, dir).a, routeBounds(r, l.si, l.along, dir).b) || `${roadName(rn.road)} 구간`;
      sum.jamKm += jamKm; sum.slowKm += km - jamKm; sum.delay += rn.delay;
    });
    return { runs, sum, missing: [...missing], noSource: [...noSource], total: known.length };
  }
  const delayCls = m => m >= 15 ? 'red' : m >= 5 ? 'orange' : 'green';
  function jamCardHtml(rn) {
    const near = nearestCam({ x: rn.mid.x, y: rn.mid.y, road: roadName(rn.road) });
    return `<div class="inc-card ${rn.cls === 'jam' ? 'acc' : 'cor'}">
      <div class="ic-title">${rn.cls === 'jam' ? '🔴 정체' : '🟠 서행'} · ${esc(rn.label)}<span class="ic-delay ${delayCls(rn.delay)}">+${Math.round(rn.delay)}분</span></div>
      <div class="ic-where">${rn.km >= 0.1 ? rn.km.toFixed(1) + 'km' : '0.1km 미만'} · 평균 ${Math.round(rn.speed)}km/h · 약 ${Math.max(1, Math.round(rn.minutes))}분${rn.links.length > 1 && Math.round(rn.min) < Math.round(rn.speed) ? ` · 최저 ${Math.round(rn.min)}km/h` : ''}</div>
      <div class="ic-time">${esc(roadName(rn.road))}</div>
      ${near ? `<button class="ic-cctv" data-inccam="${esc(near.c.id)}">📹 구간 CCTV · ${esc(splitName(near.c.name).place)} · ${fmtDist(near.m)}<span>▶</span></button>` : ''}
      <div class="ic-player"></div>
    </div>`;
  }
  function jamRowHtml(r, d, res, open) {
    const key = `${d}|${r.id}`;
    const label = (d === 'up' ? r.label.split('→').reverse() : r.label.split('→')).join(' → ');
    const j = res.runs.filter(x => x.cls === 'jam').length, s = res.runs.length - j;
    // 받지 못한 노선(잠시 뒤 다시 받으면 사라짐)과 ITS가 소통정보를 주지 않는 노선(늘 비어 있음)을 따로 표시
    const gap = res.missing.length > 0, noSrc = res.noSource.length ? `${res.noSource.map(roadName).join('·')} 구간 정보 없음` : '';
    let km, cnt, delay;
    if (!res.total) { km = `<span class="etc">${jam.loading ? '받는 중…' : '정보 없음'}</span>`; cnt = ''; delay = ''; }
    else {
      km = (res.sum.jamKm >= 0.05 ? `<span class="acc">정체 ${res.sum.jamKm.toFixed(1)}km</span>` : '<span class="ok">정체 없음</span>')
        + (res.sum.slowKm >= 0.05 ? ` <span class="cor">서행 ${res.sum.slowKm.toFixed(1)}km</span>` : '');
      cnt = (j || s) ? [j ? `정체 ${j}구간` : '', s ? `서행 ${s}구간` : ''].filter(Boolean).join(' · ') : '원활';
      delay = `<span class="delay ${delayCls(res.sum.delay)}">+${Math.round(res.sum.delay)}분</span>`;
    }
    const notes = [gap ? '<span class="etc">일부 정보 받지 못함</span>' : '', noSrc ? `<span class="etc">${esc(noSrc)}</span>` : '', res.stale.length ? `<span class="warn">⚠ ${esc(res.stale.join(', '))}</span>` : '', res.old ? '<span class="warn">오래된 자료</span>' : ''].filter(Boolean).join(' ');
    return `<div class="inc-row jam-row ${open ? 'open' : ''}" data-jamkey="${key}">
      <div class="jr-main"><div class="lbl">${r.area ? `<span class="from">${esc(r.area)}</span>` : ''}${esc(label)}</div>
        <div class="jr-km">${km}</div>${cnt || notes ? `<div class="jr-cnt">${cnt}${cnt && notes ? ' · ' : ''}${notes}</div>` : ''}</div>
      ${delay}</div>`;
  }
  function jamInfoHtml() {
    const roads = Object.keys(TR_CODES), have = roads.filter(jamData);
    const failed = roads.filter(rd => jam.err[rd]);
    let line, recent = false;
    // 5분 안에 받은 자료가 있으면 초록색 그대로 (뒤에서 갱신 중이면 회색 '갱신 중'만), 자료가 없거나 5분 넘었을 때만 빨간 '받는 중'
    if (!have.length) line = failed.length ? `<span class="warn">⚠ 정체 정보를 받지 못했어요 (${esc(jam.err[failed[0]])})</span>` : jam.loading ? '' : '정체 정보 받는 중…';
    else {
      const dataAt = Math.min(...have.map(rd => jam.roads[rd].dataAt || jam.roads[rd].okAt));
      const okAt = Math.max(...have.map(rd => jam.roads[rd].okAt));
      recent = Date.now() - Math.min(...have.map(rd => jam.roads[rd].okAt)) < JAM_TTL;
      const fresh = recent && !failed.length && Date.now() - dataAt < JAM_OLD;
      line = failed.length === roads.length ? `<span class="warn">⚠ 갱신 실패 · 마지막 정상 수신 ${hhmm(okAt)}</span>`
        : `<span class="${fresh ? 'fresh' : ''}">교통정보 ${hhmm(dataAt)} 기준 · ${agoText(okAt)} 수신</span>`;
      if (failed.length && failed.length < roads.length) line += ` · <span class="warn">⚠ ${failed.length <= 3 ? esc(failed.map(roadName).join(', ')) : failed.length + '개 노선'} 갱신 실패</span>`;
    }
    // 받는 동안은 빨간 깜빡임 (충전 화면과 같게). 5분 안 자료가 있으면 그 자료는 초록 그대로 두고 '갱신 중 n/11'
    if (jam.loading) {
      const done = roads.filter(rd => jam.roads[rd] && !jam.err[rd] && jam.roads[rd].okAt >= (jam.cycleAt || 0)).length;
      line += (line ? ' · ' : '') + `<span class="loading">${recent ? '갱신 중' : '받는 중'} ${done}/${roads.length}</span>`;
    }
    if (jam.quotaUntil > Date.now()) line += ` · <span class="warn">ITS 월간 호출 한도 초과 · ${hhmm(jam.quotaUntil)}에 다시 시도</span>`;
    return `<b>🚦 고속도로 정체</b> · 광주까지 전체 경로<br><span class="muted">정체 30km/h 미만 · 경로 전체 지연 20분 이상만 · 지연은 100km/h 기준</span><br>${line}`;
  }
  function jamStopPlayer() { if (jam.player) { jam.player.handle.destroy(); jam.player.box.innerHTML = ''; jam.player = null; } }
  // 노선 응답이 몇 초 안에 여러 개 오면 한 번만 다시 그림 (정체 화면·지도)
  let jamPaintTimer = null;
  function jamPaintSoon() {
    if ((state.mode !== 'jam' && !mapOn()) || jamPaintTimer) return;
    jamPaintTimer = setTimeout(() => { jamPaintTimer = null; if (state.mode === 'jam') jamPaint(); mapTrafficPaint(); }, 400);
  }
  // 🗺 지도 위 경로 색칠: 앱 경로(서울·인천·수원 ↔ 광주)가 지나는 ITS 구간을 속도별 색으로. 정체 화면과 같은 자료라 호출이 늘지 않음
  const MAP_SPEED = { jam: 30, slow: 60 }; // 30km/h 미만 정체(빨강), 60km/h 미만 서행(주황), 그 위 원활(초록)
  const mapLinkSets = {};
  // 방향별로 한 번만: 노선 구간마다 실제 도로 모양을 링크 순서대로 잘라 둠. 링크 사이 빈 곳은 앞뒤 링크가 반씩 나눠 맡고,
  // 구간 처음·끝은 가장 가까운 링크가 맡아서 선이 끊기지 않게 함 (ITS 소통정보가 아예 없는 노선만 회색 한 줄)
  // 지도용 도로 모양: 내장 도로 모양 점(0.5~3km 간격)에 실제 도로 위 지점을 더 넣어 촘촘하게.
  // 같은 노선 이름의 CCTV 위치와 ITS 구간 시작·끝 지점을 경로 순서대로 끼워 넣고, 좌우 차로 차이(수십 m)는 이웃 점과 평균내 다듬음
  const mapShapes = new Map();
  function mapShape(s) {
    const cams = indexList('ex'), hit = mapShapes.get(s);
    if (hit && (hit.cams || !cams)) return hit.pts;
    const path = s.path, NEAR = 0.012; // 경로선에서 약 1.3km 안
    const pts = path.map(p => ({ p, a: placeOnPath(path, { x: p[1], y: p[0] }).along }));
    const total = pts[pts.length - 1].a;
    const add = (lat, lng) => { const q = placeOnPath(path, { x: lng, y: lat }); if (q.d < NEAR && q.along > 0.002 && q.along < total - 0.002) pts.push({ p: [lat, lng], a: q.along, x: 1 }); };
    // 경로선이 이미 실제 본선 좌표(s.real)면 그대로 씀: ITS 구간 끝점·CCTV 위치에는 진출입로·분기 쪽 지점이 섞여 있어 넣으면 선이 그쪽으로 끌려감.
    // 대략 그린 경로선일 때만 이 지점들을 끼워 넣어 실제 도로에 가깝게 맞춤
    if (!s.real) {
      if (TR_CODES[s.road]) for (const [, g] of TR_BY_ROAD.get(s.road) || []) { add(g.fy, g.fx); add(g.ty, g.tx); }
      for (const c of cams || []) if (incRoadOk({ road: splitName(c.name).road }, s) === true) add(c.y, c.x);
    }
    pts.sort((u, v) => u.a - v.a);
    // 매끄럽게: km 평면에서 200m 간격으로 고르게 다시 찍고, 앞뒤 약 1km를 가우스 평균 (상행·하행 차로를 오가는 출렁임이 없어짐).
    // 끝 쪽은 평균 범위를 좌우 같게 줄여서 처음·끝 점이 그대로 남음 (다음 구간과 맞물리게). 그다음 10m 기준으로 점을 줄임
    const KXm = 88.2, KYm = 111, STEP = 0.2;
    const q = pts.map(u => [u.p[1] * KXm, u.p[0] * KYm]);
    const R = [q[0]]; let need = STEP;
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = 0;
      while (L - t >= need) { t += need; R.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); need = STEP; }
      need -= L - t;
    }
    const end = q[q.length - 1], lastR = R[R.length - 1];
    if (Math.hypot(end[0] - lastR[0], end[1] - lastR[1]) > 0.02) R.push(end); else R[R.length - 1] = end;
    const W = 6, SIG2 = 2 * 2.5 * 2.5;
    const G0 = R.map((p, i) => {
      const h = Math.min(W, i, R.length - 1 - i); if (!h) return p;
      let sx = 0, sy = 0, sw = 0;
      for (let j = -h; j <= h; j++) { const w = Math.exp(-(j * j) / SIG2); sx += w * R[i + j][0]; sy += w * R[i + j][1]; sw += w; }
      return [sx / sw, sy / sw];
    });
    // 굽은 곳은 평균을 낼수록 선이 안쪽으로 당겨짐(급한 굽이에서 100~200m) → 다듬기 전 자리에서 30m 넘게 벗어나지 않게 묶고,
    // 묶인 곳에 남는 잔 출렁임만 앞뒤 200m로 한 번 더 가볍게 다듬음 (지도의 선이 실제 도로·내 위치와 어긋나지 않게)
    const MAXD = 0.03;
    const C = G0.map((g, i) => { const dx = g[0] - R[i][0], dy = g[1] - R[i][1], d = Math.hypot(dx, dy); return d <= MAXD ? g : [R[i][0] + dx * MAXD / d, R[i][1] + dy * MAXD / d]; });
    const G = C.map((p, i) => i === 0 || i === C.length - 1 ? p : [(C[i - 1][0] + 2 * p[0] + C[i + 1][0]) / 4, (C[i - 1][1] + 2 * p[1] + C[i + 1][1]) / 4]);
    const keep = new Uint8Array(G.length); keep[0] = keep[G.length - 1] = 1; // 더글러스-포커로 점 줄이기 (10m)
    const st = [[0, G.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); let md = 0, mi = -1;
      const ax = G[a][0], ay = G[a][1], dx = G[b][0] - ax, dy = G[b][1] - ay, LL = dx * dx + dy * dy || 1e-12;
      for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((G[i][0] - ax) * dx + (G[i][1] - ay) * dy) / LL)); const d = Math.hypot(ax + t * dx - G[i][0], ay + t * dy - G[i][1]); if (d > md) { md = d; mi = i; } }
      if (mi > 0 && md > 0.01) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    const sm = G.filter((_, i) => keep[i]).map(([x, y]) => [y / KYm, x / KXm]);
    sm[0] = path[0]; sm[sm.length - 1] = path[path.length - 1];
    mapShapes.set(s, { pts: sm, cams: !!cams });
    return sm;
  }
  function mapLinkPieces(dir) {
    const runs = [], base = [], seen = new Set(), joins = new Set(), segLast = new Map(); // segLast: 구간 끝(광주 쪽) 링크
    for (const r of EV_ROUTES) {
      const table = routeLinks(r), bySeg = new Map();
      for (const [id, L] of table) if (L.dir === dir) { if (!bySeg.has(L.si)) bySeg.set(L.si, []); bySeg.get(L.si).push(id); }
      // 지도 경로선은 하행·상행 모두 원래 구간 (호남선 고서JC까지, 정체 색 그대로). 제2순환도로는 mapTraffic이 고리 전체를 따로 그림
      const segs = r.segs;
      segs.forEach((s, i) => {
        const P = mapShape(s), ids = TR_CODES[s.road] ? bySeg.get(i) || [] : [];
        if (!seen.has(s.path)) {
          seen.add(s.path);
          if (!ids.length) base.push(P);
          else {
            const out = mapSegIntervals(P, ids);
            runs.push(out.map(v => [v.id, cutLine(P, v.lo, v.hi)]));
            segLast.set(s.path, out[out.length - 1].id);
          }
        }
        // 분기점: 앞 구간 끝과 이 구간 시작을 이어서 틈을 없앰 (색은 앞 구간 끝 링크를 따라감)
        if (i > 0) {
          const prev = segs[i - 1], A = mapShape(prev), a = A[A.length - 1], b = P[0], key = `${a}|${b}`;
          if (!joins.has(key) && (a[0] !== b[0] || a[1] !== b[1])) { joins.add(key); runs.push([[segLast.get(prev.path) || null, [a, b]]]); }
        }
      });
    }
    return { runs, base, cams: !!indexList('ex') };
  }
  // 링크마다 도로 모양 위 구간 [lo, hi]: 빈 곳은 앞뒤 링크가 반씩, 처음·끝은 가까운 링크가 맡음.
  // 단, 빈 곳이 약 3km를 넘으면 (그 구간 소통정보 자료가 앱에 없음. 예: 서울세종 구리~안성) 양쪽 링크는 1km씩만 맡고
  // 가운데는 id 없는 구간 = 회색 '정보 없음'으로 둠 (멀리 있는 링크 하나의 색이 수십 km에 칠해지지 않게)
  function mapSegIntervals(P, ids) {
    const ivs = ids.map(id => {
      const g = TR_LINKS.get(id), a = placeOnPath(P, { x: g.fx, y: g.fy }).along, b = placeOnPath(P, { x: g.tx, y: g.ty }).along;
      return { id, lo: Math.min(a, b), hi: Math.max(a, b) };
    }).filter(v => v.lo < pathLen(P) - 0.001) // 짧게 자른 구간(하행 호남선 산월IC까지) 끝 너머 링크는 뺌
      .sort((p, q) => p.lo - q.lo);
    if (!ivs.length) return [{ id: null, lo: 0, hi: pathLen(P) }];
    const GAP = 0.03, PAD = 0.01, out = [];
    for (const v of ivs) {
      const p = out[out.length - 1];
      if (p && v.hi <= p.hi) continue; // 앞 링크 안에 다 들어가는 링크는 뺌
      if (p) {
        if (v.lo - p.hi > GAP) { p.hi += PAD; v.lo -= PAD; out.push({ id: null, lo: p.hi, hi: v.lo }); }
        else if (v.lo > p.hi) { const m = (p.hi + v.lo) / 2; p.hi = m; v.lo = m; } else v.lo = p.hi;
      }
      out.push(v);
    }
    const total = pathLen(P), first = out[0], last = out[out.length - 1];
    if (first.lo > GAP) { first.lo -= PAD; out.unshift({ id: null, lo: 0, hi: first.lo }); } else first.lo = 0;
    if (total - last.hi > GAP) { last.hi += PAD; out.push({ id: null, lo: last.hi, hi: total }); } else last.hi = total;
    return out.filter((v, k) => v.hi - v.lo > 1e-7 || k === out.length - 1);
  }
  // 지도 방향 화살표를 놓을 선: 모든 경로 구간(점 순서 = 광주 쪽 = 하행, 지도에 그린 모양 그대로) + 광주 제2순환도로(광주 지도만, GJ_RING 순서 = 하행)
  // 긴 구간부터 넣음 (여러 경로가 같은 도로를 지나면 map.js가 먼저 넣은 선의 화살표만 둠)
  function mapArrowLines() {
    const out = [], seen = new Set();
    for (const r of EV_ROUTES) for (const s of r.segs) if (!seen.has(s.path)) { seen.add(s.path); out.push({ pts: mapShape(s) }); }
    out.sort((a, b) => pathLen(b.pts) - pathLen(a.pts));
    out.push({ pts: GJ_RING, layers: ['gwangju'] });
    return out;
  }
  function mapTraffic(dir) {
    // CCTV 목록이 오면 도로 모양을 CCTV 위치에 맞춰 다시 계산
    if (!mapLinkSets[dir] || (!mapLinkSets[dir].cams && indexList('ex'))) mapLinkSets[dir] = mapLinkPieces(dir);
    const roads = Object.keys(TR_CODES), have = roads.filter(jamData), speed = new Map();
    for (const rd of roads) { const p = jam.part[rd]; if (p && Date.now() - p.okAt < JAM_OLD) for (const it of p.items) speed.set(it.id, it.speed); } // 지역만 먼저 받은 자료
    for (const rd of have) for (const it of jam.roads[rd].items) speed.set(it.id, it.speed); // 노선 전체 자료가 오면 그것으로
    const segs = { none: [], ok: [], slow: [], jam: [] };
    for (const run of mapLinkSets[dir].runs) { // 같은 색이 이어지는 링크는 한 줄로 합침 (이음매 없이 부드럽게)
      let cur = null;
      for (const [id, pts] of run) {
        const v = speed.get(id), c = !(v > 0) ? 'none' : v < MAP_SPEED.jam ? 'jam' : v < MAP_SPEED.slow ? 'slow' : 'ok';
        if (cur && cur.c === c) { for (let k = 1; k < pts.length; k++) cur.pts.push(pts[k]); }
        else { cur = { c, pts: pts.slice() }; segs[c].push(cur.pts); }
      }
    }
    let text = have.length ? `${hhmm(Math.min(...have.map(rd => jam.roads[rd].dataAt || jam.roads[rd].okAt)))} 기준` : '';
    if (jam.loading) {
      const done = roads.filter(rd => jam.roads[rd] && !jam.err[rd] && jam.roads[rd].okAt >= (jam.cycleAt || 0)).length;
      text += (text ? ' · ' : '') + `${have.length ? '갱신 중' : '받는 중'} ${done}/${roads.length}`;
    } else if (!have.length) text = roads.some(rd => jam.err[rd]) ? '⚠ 정체 정보를 받지 못했어요' : '';
    else if (roads.some(rd => jam.err[rd])) text += ' · ⚠ 일부 실패';
    // 제2순환도로: ITS 실시간 속도로 칠함 (하행 = 산월IC → 서창 → 풍암 방향, 상행 = 반대 방향). 자료가 없는 곳은 회색
    for (const [c, pts] of ringPieces(dir)) segs[c].push(pts);
    return { segs, base: mapLinkSets[dir].base, info: { text, loading: jam.loading } };
  }
  // ===== 제2순환도로 정체 (국가교통정보센터 ITS 실시간 소통정보, 5분 단위) =====
  // GJ_RING_LINKS: 방향마다 ITS 링크가 순환도로 모양(GJ_RING) 위 어디인지 [링크 ID, 시작, 끝] (GJ_RING 전체 길이 대비 0~1).
  // 2026-12-05 ITS에 순환도로를 따라 작은 범위(약 160m)로 232번 물어서 만든 표. 본선 링크만 (IC 연결로 뺌).
  // 링크 사이 짧은 틈(약 300m 두 곳 포함)은 앞뒤 링크가 반씩 맡음
  const GJ_RING_LINKS = {
    down: [['1790225501',0.0042,0.0369],['1790680500',0.0369,0.0612],['1790225504',0.0612,0.1041],['1790225900',0.1041,0.1138],['1790226100',0.1138,0.1179],['1760182500',0.1179,0.1584],['1760183600',0.1584,0.1619],['1760184200',0.1619,0.1732],['1760183800',0.1732,0.1854],['1760184400',0.1854,0.2277],['1760393700',0.2277,0.2513],['1760393100',0.2513,0.2701],['1760392700',0.2701,0.3178],['1760392100',0.3178,0.3535],['1760391700',0.3535,0.3908],['1760391500',0.3908,0.4167],['1760391300',0.4167,0.4292],['1760390700',0.4292,0.4342],['1770018901',0.4342,0.4504],['1770017700',0.4504,0.4784],['1770017300',0.4784,0.5045],['1770017000',0.5045,0.5143],['1770015900',0.5143,0.5482],['1770016200',0.5482,0.6074],['1750062700',0.6074,0.623],['1750007000',0.623,0.6455],['1750006700',0.6455,0.6677],['1750007500',0.6677,0.6885],['1750008300',0.6885,0.6951],['1750008900',0.6951,0.7027],['1750010100',0.7027,0.7202],['1750011800',0.7202,0.7534],['1750014300',0.7534,0.7633],['1750014500',0.7633,0.7891],['1750016400',0.7891,0.8006],['1750018300',0.8006,0.8057],['1750019900',0.8057,0.8311],['1750026401',0.8311,0.8432],['1750026402',0.8432,0.8497],['1780431600',0.8497,0.8529],['1780431500',0.8529,0.8805],['1780267600',0.8805,0.9036],['1780267900',0.9036,0.9142],['1780268700',0.9142,0.9242],['1780269000',0.9242,0.9389],['1780268400',0.9389,0.952],['1780268200',0.952,0.9552],['1780268000',0.9552,0.9605],['1780267300',0.9605,0.9833],['1780265800',0.9833,0.9919],['1780264700',0.9919,1]],
    up: [['1790225300',0,0.0101],['1790225604',0.0101,0.0369],['1790680400',0.0369,0.0612],['1790225601',0.0612,0.1041],['1790222400',0.1041,0.1138],['1790226400',0.1138,0.1179],['1760182600',0.1179,0.1584],['1760184100',0.1584,0.1648],['1760184000',0.1648,0.1715],['1760183900',0.1715,0.1854],['1760178500',0.1854,0.2277],['1760393600',0.2277,0.2551],['1760393000',0.2551,0.2701],['1760392600',0.2701,0.3178],['1760392000',0.3178,0.3535],['1760391600',0.3535,0.3908],['1760391400',0.3908,0.4167],['1760391200',0.4167,0.4292],['1760390600',0.4292,0.4342],['1770019001',0.4342,0.4504],['1770017800',0.4504,0.4784],['1770017200',0.4784,0.5045],['1770017100',0.5045,0.5143],['1770016000',0.5143,0.5482],['1770016100',0.5482,0.6057],['1750062800',0.6057,0.623],['1750007100',0.623,0.6455],['1750006900',0.6455,0.6677],['1750007600',0.6677,0.6885],['1750008400',0.6885,0.6951],['1750009000',0.6951,0.7027],['1750010200',0.7027,0.7202],['1750012000',0.7202,0.7534],['1750014400',0.7534,0.7633],['1750014600',0.7633,0.7891],['1750016300',0.7891,0.8006],['1750018400',0.8006,0.8057],['1750020000',0.8057,0.8311],['1750026301',0.8311,0.8432],['1750026302',0.8432,0.8497],['1780431900',0.8497,0.8529],['1780434600',0.8529,0.8805],['1780267500',0.8805,0.9036],['1780267700',0.9036,0.9142],['1780268500',0.9142,0.9242],['1780268900',0.9242,0.9389],['1780268300',0.9389,0.952],['1780268100',0.952,0.9552],['1780267800',0.9552,0.9605],['1780267100',0.9605,0.9833],['1780266100',0.9833,0.9877],['1780265500',0.9877,0.9919],['1780264800',0.9919,1]] };
  // 순환도로는 신호·IC가 있는 도시 도로라 고속도로보다 낮은 기준: 30km/h 미만 정체, 50km/h 미만 서행
  const RING_SPEED = { jam: 30, slow: 50 };
  const RING_BOX = { minX: 126.80, maxX: 126.95, minY: 35.10, maxY: 35.215 };
  const ringJam = { speed: new Map(), okAt: 0, dataAt: 0, err: '' };
  const ringLinkIds = new Set([...GJ_RING_LINKS.down, ...GJ_RING_LINKS.up].map(x => x[0]));
  // 광주 지도의 교통 화면을 보는 동안만 받음 (5분마다. 광주 범위 한 번에 약 1MB)
  function ringJamLoad(force) {
    if (state.mode !== 'map' || !mapRegion || mapRegion.name !== 'gwangju' || !state.key || document.hidden || jam.quotaUntil > Date.now()) return;
    if (!force && Date.now() - ringJam.okAt < JAM_TTL) return;
    shared('ringjam', async sig => {
      const q = new URLSearchParams({ apiKey: state.key, type: 'all', drcType: 'all', ...RING_BOX, getType: 'json' });
      const { res, text } = await getText(`${TR_API}?${q}`, { timeout: 40000, signal: sig });
      const speed = new Map(); let dataAt = 0;
      for (const it of parseItsList(res, text, '순환도로 정체')) {
        if (!it || !ringLinkIds.has(String(it.linkId))) continue;
        const v = Number(it.speed); if (!Number.isFinite(v) || v < 0) continue;
        speed.set(String(it.linkId), v); dataAt = Math.max(dataAt, ymdToMs(it.createdDate));
      }
      Object.assign(ringJam, { speed, okAt: Date.now(), dataAt, err: '' });
      mapTrafficPaint();
    }).catch(e => { if (!isAbort(e)) ringJam.err = e.message; });
  }
  // 이 방향 순환도로를 색깔별 조각으로: [색, 좌표들]. 같은 색이 이어지면 한 줄로. 10분 넘은 자료는 회색
  function ringPieces(dir) {
    const list = GJ_RING_LINKS[dir === 'up' ? 'up' : 'down'], total = pathLen(GJ_RING), fresh = Date.now() - ringJam.okAt < JAM_OLD;
    const colorOf = id => { const v = fresh ? ringJam.speed.get(id) : undefined; return !(v > 0) ? 'none' : v < RING_SPEED.jam ? 'jam' : v < RING_SPEED.slow ? 'slow' : 'ok'; };
    const out = []; let at = 0, cur = null;
    const put = (c, lo, hi) => {
      if (hi - lo < 1e-6) return;
      if (cur && cur.c === c && Math.abs(cur.hi - lo) < 1e-6) { cur.hi = hi; return; }
      cur = { c, lo, hi }; out.push(cur);
    };
    for (const [id, lo, hi] of list) { if (lo > at) put('none', at, lo); put(colorOf(id), Math.max(lo, at), hi); at = Math.max(at, hi); }
    if (at < 1) put('none', at, 1);
    return out.map(p => [p.c, cutLine(GJ_RING, p.lo * total, p.hi * total)]);
  }
  // 지도 노선 이름표용: 노선마다 그려진 경로선(정체 색칠과 같은 모양). 한 경로에서 같은 노선이 이어지는 구간은 한 줄로
  function mapRoadLines() {
    const out = [], seen = new Set();
    for (const r of EV_ROUTES) {
      let cur = null;
      for (const s of r.segs) {
        const key = s.road + '|' + s.path.map(p => p.join(',')).join(';'); // 경로마다 따로 만든 같은 구간(장성JC~광주 등)은 한 번만
        if (seen.has(key)) { cur = null; continue; }
        seen.add(key);
        const P = mapShape(s);
        if (cur && cur.road === s.road) for (let k = 1; k < P.length; k++) cur.pts.push(P[k]);
        else { cur = { road: s.road, pts: P.slice() }; out.push(cur); }
      }
    }
    out.push({ road: '제2순환도로', pts: GJ_RING });
    return out.map(c => ({ name: roadName(c.road), pts: c.pts }));
  }
  function mapTrafficPaint() { if (mapOn() && window.MapView && window.MapView.traffic) window.MapView.traffic(); }
  // 지금 보고 있는 지도 지역: 그 지역을 지나는 노선을 먼저 받음. 노선 전체(경부선은 20~45초)를 기다리지 않게
  // 자료가 없거나 10분 넘었을 때만 지역 범위(좌표 사각형)로 좁혀 먼저 받아 칠하고(광주 호남선 약 5초), 노선 전체는 뒤에서 이어 받음
  let mapRegion = null; // { name, box: [서경, 남위, 동경, 북위] }
  const mapRegionRoadsCache = new Map(), quickQueue = makeLimiter(3);
  function mapRegionRoads() {
    if (!mapRegion || mapRegion.name === 'korea') return [];
    if (mapRegionRoadsCache.has(mapRegion.name)) return mapRegionRoadsCache.get(mapRegion.name);
    const [x0, y0, x1, y1] = mapRegion.box, set = new Set();
    for (const r of EV_ROUTES) for (const s of r.segs) if (TR_CODES[s.road] && s.path.some(([y, x]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) set.add(s.road);
    const list = Object.keys(TR_CODES).filter(rd => set.has(rd)); // 원래 순서(긴 노선 먼저) 유지
    mapRegionRoadsCache.set(mapRegion.name, list); return list;
  }
  // 지도 🚦 정체 버튼: 끈 동안은 지도 지역만 따로 빨리 받는 정체(mapQuick)를 쉼 (사고·정체 화면용 미리 받기는 그대로)
  let mapTfOn = true; try { mapTfOn = localStorage.getItem('map.tf.off') !== '1'; } catch {}
  function mapQuick() {
    if (!mapOn() || !mapTfOn || !state.key || document.hidden || jam.quotaUntil > Date.now()) return;
    ringJamLoad(); // 광주 지도면 제2순환도로도
    const reg = mapRegion; if (!reg) return;
    for (const rd of mapRegionRoads()) {
      if (TR_CODES[rd].startsWith('all:')) continue; // '전체' 자료 노선은 지역 범위로 받으면 일반도로가 너무 많이 섞여서 노선 받기에 맡김
      if (jamData(rd) && Date.now() - jam.roads[rd].okAt < JAM_OLD) continue; // 노선 전체 자료가 있으면 필요 없음
      const p = jam.part[rd]; if (p && p.reg === reg.name && Date.now() - p.okAt < JAM_TTL) continue;
      const [x0, y0, x1, y1] = reg.box;
      shared(`trq:${TR_CODES[rd]}:${rd}:${reg.name}`, sig => quickQueue.run(async () => {
        const q = new URLSearchParams({ apiKey: state.key, type: 'ex', routeNo: TR_CODES[rd], drcType: 'all', minX: x0, maxX: x1, minY: y0, maxY: y1, getType: 'json' });
        const { res, text } = await getText(`${TR_API}?${q}`, { timeout: 30000, signal: sig });
        const { items, dataAt } = jamParse(parseItsList(res, text, '정체'), rd);
        if (items.length) { jam.part[rd] = { items, okAt: Date.now(), dataAt, reg: reg.name }; mapTrafficPaint(); }
      }, sig), quickCtl.signal).catch(() => {}); // 실패해도 노선 전체 받기가 이어서 채움
    }
  }
  let quickCtl = new AbortController();
  function mapRegionSet(name, box) {
    if (mapRegion && mapRegion.name !== name) { quickCtl.abort(); quickCtl = new AbortController(); quickQueue.clear(); } // 이전 지역 요청은 끊고 새 지역부터
    mapRegion = { name, box }; mapQuick();
    if (wx.on) wxLoad(name); // 날씨를 켜 두었으면 이 지도 도시 날씨도
  }
  function jamPaint() {
    subSegPaint(); // 위 [정체 | 사고] 건수
    $('#jamInfo').innerHTML = jamInfoHtml();
    if (jam.player) return; // 영상을 보는 중이면 목록을 다시 그리지 않음
    // 정체가 있는 경로만 보여 줌 ('정체 없음'인 경로와 비어 버린 묶음 제목은 목록에서 뺌)
    const html = []; let shown = 0, pop = 0;
    // 방향별로 20분 넘게 늦어지는 경로 수 (위 하행·상행 버튼에 표시)
    const all = {}, n = { down: 0, up: 0 }, hit = x => x.runs.length && Math.round(x.sum.delay) >= JAM_MIN_DELAY;
    for (const d of ['down', 'up']) for (const r of EV_ROUTES) { const x = jamForRoute(r, d); all[`${d}|${r.id}`] = x; if (hit(x)) n[d]++; }
    dirSegPaint($('#jamDirSeg'), Object.keys(TR_CODES).some(jamData) ? n : null);
    const d = listDir;
    for (const o of ORIGINS) {
      const rows = [];
      for (const r of EV_ROUTES.filter(x => x.from === o)) {
        const res = all[`${d}|${r.id}`]; if (!hit(res)) continue; // 경로 전체 지연이 20분 미만이면 보여 주지 않음
        const key = `${d}|${r.id}`, open = jam.open.has(key);
        // 처음 나타나는 줄은 하나씩 차례로 떠오르게 (이미 보이던 줄은 그대로)
        const isNew = !jam.shown.has(key); jam.shown.add(key);
        rows.push(jamRowHtml(r, d, res, open).replace('class="inc-row jam-row', `${isNew ? `style="--d:${pop++ * 70}ms" ` : ''}class="inc-row jam-row${isNew ? ' pop' : ''}`));
        if (open) rows.push(`<div class="inc-detail">${res.runs.map(jamCardHtml).join('')}`
          + (res.missing.length ? `<div class="none">정보를 받지 못한 노선: ${res.missing.map(x => esc(roadName(x))).join(', ')}</div>` : '')
          + (res.noSource.length ? `<div class="none">ITS 소통정보가 없는 노선: ${res.noSource.map(x => esc(roadName(x))).join(', ')}</div>` : '') + '</div>');
        shown++;
      }
      if (rows.length) html.push(`<div class="inc-sec">${d === 'up' ? `광주 → ${o}` : `${o} → 광주`} <small>${d === 'up' ? '상행' : '하행'}</small></div>`, ...rows);
    }
    // 지금 목록에 없는 줄은 '보인 적 없음'으로 돌려서, 다시 정체가 생기면 또 떠오르게
    for (const k of [...jam.shown]) if (!html.some(h => h.includes(`data-jamkey="${k}"`))) jam.shown.delete(k);
    if (!shown) html.push(`<div class="empty">${jam.loading ? '정체 정보를 받는 중이에요…' : Object.keys(TR_CODES).some(jamData) ? `지금 ${d === 'up' ? '상행' : '하행'}에 20분 넘게 늦어지는 경로가 없어요` : '아직 정체 정보가 없어요'}</div>`);
    $('#jamList').innerHTML = html.join('');
  }
  // 정체 화면을 열 때마다 빈 목록에서 시작해 정체 경로가 하나씩 제자리에 나타나게
  function jamOpen() { jam.shown.clear(); jamPaint(); trafficTick(false); } // 미리 받아 둔 자료로 바로 그리고, 오래됐으면 새로 받음
  function jamStop() { jamStopPlayer(); }
  $('#jamRefresh').addEventListener('click', () => trafficTick(true));
  $('#jamDirSeg').addEventListener('click', e => { const b = e.target.closest('[data-dir]'); if (!b || b.dataset.dir === listDir) return; listDir = b.dataset.dir; if (window.MapView && window.MapView.setDir) window.MapView.setDir(listDir); jamStopPlayer(); jamPaint(); });
  $('#jamList').addEventListener('click', e => {
    const row = e.target.closest('[data-jamkey]');
    if (row) { jamStopPlayer(); const k = row.dataset.jamkey; jam.open.has(k) ? jam.open.delete(k) : jam.open.add(k); jamPaint(); return; }
    const b = e.target.closest('[data-inccam]'); if (b) inlinePlay(jam, b, jamPaint);
  });

  // =====================================================================
  // 🔄 사고·정체 미리 받기: 파일을 열면 바로 뒤에서 받기 시작, 열어 둔 동안 3분마다 (휴대폰에 저장하지 않음)
  // =====================================================================
  const traffic = { timer: null, retry: 0, running: false };
  function trafficRepaint() {
    if (state.mode === 'jam') jamPaint();
    if (state.mode === 'inc') incPaint();
    mapTrafficPaint();
    if (state.mode === 'cctv' && !isMenuView() && !isHome() && route()) paintRouteIncidents(route());
  }
  function trafficTick(force) {
    if (document.hidden || !state.key || state.mode === 'bb') return; // 블박 중엔 쉼 (나오면 bbClose가 다시 깨움)
    if (traffic.running) { trafficRepaint(); return; } // 이미 받는 중이면(↻ 포함) 끝나길 기다림
    clearTimeout(traffic.timer);
    if (jam.quotaUntil > Date.now()) { trafficRepaint(); traffic.timer = setTimeout(() => trafficTick(false), jam.quotaUntil - Date.now()); return; }
    const { n, signal } = begin('traffic');
    traffic.running = true; jam.loading = true; jam.cycleAt = force ? Date.now() : Date.now() - JAM_TTL; trafficRepaint(); // 이번 갱신에서 받은 노선 수 세기용
    // 지도를 보고 있으면 그 지역을 지나는 노선부터 받음 (나머지는 뒤에서)
    const roads = jamOrder(mapOn() ? mapRegionRoads() : []);
    ringJamLoad(force); // 광주 지도의 교통 화면이면 제2순환도로도 5분마다
    // CCTV 목록이 늦게 와도 받는 즉시 카드의 '인근 CCTV' 버튼을 채움
    loadIndex('ex', { signal }).then(() => { if (current('traffic', n)) trafficRepaint(); }).catch(() => {});
    const jobs = [incLoad({ force, signal }).then(trafficRepaint, trafficRepaint),
      ...roads.map(rd => jamLoadRoad(rd, { force, signal }).then(jamPaintSoon, jamPaintSoon))];
    Promise.allSettled(jobs).then(() => {
      if (!current('traffic', n)) return;
      traffic.running = false; jam.loading = false; trafficRepaint();
      const failed = roads.some(rd => jam.err[rd]) || !!inc.err;
      // 한꺼번에 받다가 3개 넘게 실패하면 (한도 초과 제외) 하루 동안 4개씩 받기로
      if (jamPar > JAM_PAR_SAFE && roads.filter(rd => jam.err[rd]).length >= 3 && !(jam.quotaUntil > Date.now())) {
        jamPar = JAM_PAR_SAFE; jamQueue = makeLimiter(jamPar); store.set('jam.par', { until: Date.now() + 24 * 3600 * 1000 });
      }
      if (failed && traffic.retry < 2 && !(jam.quotaUntil > Date.now())) { traffic.retry++; traffic.timer = setTimeout(() => trafficTick(false), 10000); } // 실패한 것만 10초 뒤 다시
      else { traffic.retry = 0; traffic.timer = setTimeout(() => trafficTick(true), JAM_POLL); }
    });
  }
  function trafficStop() { cancel('traffic'); jamQueue.clear(); clearTimeout(traffic.timer); traffic.running = false; jam.loading = false; }

  // =====================================================================
  // 🍜 맛집 (한국도로공사 고속도로 공공데이터: 휴게소 위치·메뉴·편의시설) — 경로 위 휴게소를 지나는 순서대로
  // =====================================================================
  const FOOD_API = 'https://data.ex.co.kr/openapi/';
  // 공개 시험용 키. 막히면 고속도로 공공데이터 포털(data.ex.co.kr)에서 받은 키로 여기를 바꿈
  const FOOD_KEY = () => 'test';
  const FOOD_REST_TTL = 7 * 24 * 3600 * 1000, FOOD_MENU_TTL = 24 * 3600 * 1000;
  // 언론·블로그 조사(2026-11) + 공식 메뉴로 확인한 맛집. [휴게소 이름 앞부분, 메뉴 이름에 들어가는 말, 근거, 출처, 등급 hot/good]
  const FOOD_PICKS = [
    // 출처가 3년 넘은 것(2018 인사이트, 2023-02 다음 기사)은 뺌 — 2026-11-30 확인
    ['죽전(서울)', '성산한돈뼈해장국', '2025 휴게소 음식 FESTA 대상', 'https://www.kukinews.com/article/view/kuk202507150167', 'hot'],
    ['망향(부산)', '망향등심돈가스', '대전·충남 휴게소 판매 1위 (2025)', 'https://www.asiae.co.kr/en/article/2025072415292105956', 'hot'],
    ['서산(서울)', '어리굴젓백반', '언론 소개 (2026)', 'https://www.wikitree.co.kr/articles/1159884', 'hot'],
    ['서산(목포)', '어리굴젓', '언론 소개 (2026)', 'https://www.wikitree.co.kr/articles/1159884', 'hot'],
    ['서울만남(부산)', '말죽거리소고기국밥', '공식 대표·추천 메뉴', '', 'good'],
    ['이서(천안)', '철판불고기비빔밥', '블로그 후기 추천 (2026)', 'https://brunch.co.kr/@dasauto/46', 'good'],
    ['고창고인돌', '청보리비빔밥', '공식 대표 메뉴 (언론의 돌솥비빔밥)', 'https://www.wikitree.co.kr/articles/1159884', 'good'],
  ];
  // 편의시설: [자료 이름, 표시, 중요도(1=시간 함께 표시), 거르기 묶음]
  // (수유실·편의점은 거의 모든 휴게소에 있어서 표시하지 않음)
  const FOOD_FAC = [['약국', '💊 약국', 1, 'pharm'], ['휴게소의원', '🏥 의원', 1, ''], ['경정비', '🔧 경정비', 1, 'car'], ['세차장', '🧽 세차', 1, 'wash'],
    ['샤워실', '🚿 샤워', 2, 'rest'], ['수면실', '🛏 수면실', 2, 'rest'], ['세탁실', '🧺 세탁', 2, 'rest'], ['ex-화물차라운지', '🚚 화물차라운지', 3, ''],
    ['버스환승', '🚌 버스환승', 3, ''], ['ATM', '🏧 ATM', 4, 'atm']];
  const food = {
    trip: store.str('food.trip', '서울|down'), lastRoute: store.get('food.lastRoute', {}, isObj), filter: 'all', q: '',
    noAd: store.str('food.noAd') === '1', // ⛽ 알뜰 제외 (다른 거르기와 함께 씀, 껐다 켤 때까지 기억)
    rests: null, conv: null, menus: store.get('food.menus', {}, isObj), open: new Set(), err: '', busy: 0, okAt: 0, fail: {}, menuBusy: new Set(),
  };
  if (!/^(서울|인천|수원)\|(up|down)$/.test(food.trip)) food.trip = '서울|down';
  // 휴게소 즐겨찾기 (충전 즐겨찾기와는 따로): [{ code, name, road }]. favView: ⭐ 즐겨찾기 화면을 보고 있음
  food.favs = store.get('food.favs', [], isArr).filter(f => isObj(f) && typeof f.code === 'string' && typeof f.name === 'string');
  // 기흥복합(000408)을 기흥(부산)(000005) 카드로 합쳐서 즐겨찾기도 옮김
  if (food.favs.some(f => f.code === '000408')) {
    const has = food.favs.some(f => f.code === '000005');
    food.favs = food.favs.flatMap(f => f.code !== '000408' ? [f] : has ? [] : [{ ...f, code: '000005', name: '기흥(부산)휴게소', road: '경부선' }]);
    store.set('food.favs', food.favs);
  }
  food.favView = store.str('food.favView', '') === '1';
  const isFoodFav = code => food.favs.some(f => f.code === code);
  function toggleFoodFav(rest) {
    if (isFoodFav(rest.code)) food.favs = food.favs.filter(f => f.code !== rest.code);
    else food.favs.push({ code: rest.code, name: rest.name, road: rest.road || '', ...(isPrivCode(rest.code) ? { x: rest.x, y: rest.y } : {}) }); // 민자는 위치도 (즐겨찾기 화면 ⚡ 표시용)
    store.set('food.favs', food.favs); mapFavPaint();
  }
  // 즐겨찾기 카드: 넣은 순서대로. 휴게소 목록을 아직 못 받았으면 저장해 둔 이름·노선으로
  const foodFavCards = () => food.favs.map((f, i) => { const rest = (food.rests || []).find(r => r.code === f.code) || { code: f.code, name: f.name, road: f.road, ...(finite(f.x) && finite(f.y) ? { x: f.x, y: f.y } : {}) }; return { rest, pos: i, road: roadKeyOf(rest.road) }; });
  const foodQueue = makeLimiter(4);
  const foodOrigin = () => food.trip.split('|')[0], foodDir = () => food.trip.split('|')[1];
  const foodRoute = () => { const o = foodOrigin(); return EV_ROUTES.find(r => r.id === food.lastRoute[o] && r.from === o) || EV_ROUTES.find(r => r.from === o); };
  // 휴게소·충전소는 같은 경로를 봄: 한쪽에서 경로(⭐ 즐겨찾기 포함)를 고르면 다른 쪽도 같게
  function tripShare(fromEv) {
    if (fromEv) { food.trip = lastTrip; food.favView = isEvFavView(); Object.assign(food.lastRoute, ev.lastRoute); }
    else { lastTrip = food.trip; ev.trip = food.favView ? 'fav' : food.trip; Object.assign(ev.lastRoute, food.lastRoute); }
    store.set('food.trip', food.trip); store.set('food.favView', food.favView ? '1' : ''); store.set('food.lastRoute', food.lastRoute);
    store.set('ev.trip', ev.trip); store.set('ev.lastRoute', ev.lastRoute);
  }
  // 예전에 따로 골라 둔 것은 충전소 쪽에 맞춤
  tripShare(true);

  async function foodGet(path, params, signal) {
    const p = new URLSearchParams({ key: FOOD_KEY(), type: 'json', numOfRows: 99, pageNo: 1, ...params });
    const { res, text } = await getText(`${FOOD_API}${path}?${p}`, { timeout: 20000, signal });
    let j = null; try { j = JSON.parse(text); } catch {}
    if (!res.ok || !j) throw new Error(`휴게소 자료 서버 오류${res.ok ? '' : ` (HTTP ${res.status})`}`);
    if (j.code && j.code !== 'SUCCESS') throw new Error(j.message || `휴게소 자료 오류 ${j.code}`);
    return j;
  }
  // 여러 쪽으로 나뉜 목록 전체 (한 번에 99개까지)
  async function foodGetAll(path, signal) {
    const first = await foodGet(path, {}, signal), list = [...(first.list || [])];
    const pages = Math.ceil((+first.count || 0) / 99);
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => foodQueue.run(() => foodGet(path, { pageNo: i + 2 }, signal), signal)));
    rest.forEach(j => list.push(...(j.list || [])));
    return list;
  }
  const foodBusy = async (fn) => { food.busy++; foodInfo(); try { return await fn(); } finally { food.busy--; setTimeout(foodInfo); } };
  // 휴게소 설정 파일(rest-info.js)에서 읽는 표. 파일을 못 받았으면 빈 표 (도로공사 자료만으로 동작)
  //   고치는 법은 rest-info.js 맨 위에 있음. '업데이트.bat'이 이 파일을 새로 만듦
  const RI = (o => o && typeof o === 'object' ? o : {})(window.REST_INFO);
  const riArr = v => Array.isArray(v) ? v : [], riObj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  // 도로공사 '휴게소 위치 목록'에 빠진 휴게소 [휴게소 코드, 이름, 노선, 경도, 위도]
  const REST_EXTRA = riArr(RI.extra).filter(a => Array.isArray(a) && typeof a[0] === 'string' && typeof a[1] === 'string' && finite(a[3]) && finite(a[4]));
  // 문 닫은 것으로 보이는 휴게소 (경로 카드에서 뺌)
  const REST_CLOSED = new Set(riArr(RI.closed).map(String));
  // 같은 자리 휴게소를 카드 하나로: { 남길 코드: [합칠 코드] }. 메뉴는 합침
  const REST_MERGE = Object.fromEntries(Object.entries(riObj(RI.merge)).map(([k, v]) => [k, riArr(v).map(String)]));
  const REST_MERGED = new Set(Object.values(REST_MERGE).flat());
  // 받은 목록에 빠진 것만 덧붙임 (나중에 도로공사 목록에 생기면 코드나 이름이 같아 저절로 빠짐)
  function withRestExtra(list) {
    const nk = n => String(n || '').replace(/\s/g, '').replace(/휴게소$/, '');
    list = list.filter(r => !REST_CLOSED.has(r.code) && !REST_MERGED.has(r.code));
    const codes = new Set(list.map(r => r.code)), names = new Set(list.map(r => nk(r.name)));
    return list.concat(REST_EXTRA.filter(([code, name]) => !codes.has(code) && !names.has(nk(name))).map(([code, name, road, x, y]) => ({ code, name, road, x, y })));
  }
  // 휴게소 위치(203곳)와 편의시설: 일주일에 한 번 받아 휴대폰에 저장
  // 저장 한 줄: [코드, 이름, 노선, 경도, 위도] + 빠진 적이 있으면 [.., 연속으로 빠진 횟수, 마지막으로 빠진 날]
  const restRow = r => r.miss ? [r.code, r.name, r.road, r.x, r.y, r.miss, r.md] : [r.code, r.name, r.road, r.x, r.y];
  function restsSaved() {
    const c = store.get('food.rests', null, v => isObj(v) && finite(v.t) && isArr(v.list)); if (!c) return null;
    return { t: c.t, rej: +c.rej || 0, list: c.list.filter(isArr).map(([code, name, road, x, y, miss, md]) => ({ code, name, road, x, y, ...(miss > 0 ? { miss: +miss, md: +md || 0 } : {}) })) };
  }
  function foodLoadRests(signal, force) {
    const c = !force && restsSaved();
    if (c && Date.now() - c.t < FOOD_REST_TTL) { food.rests = withRestExtra(c.list); food.okAt = Math.max(food.okAt, c.t); return Promise.resolve(food.rests); }
    return shared('food:rests', sig => foodBusy(async () => {
      const fresh = (await foodGetAll('locationinfo/locationinfoRest', sig))
        .filter(r => r && r.stdRestCd && finite(r.xValue) && finite(r.yValue))
        .map(r => ({ code: String(r.stdRestCd), name: String(r.unitName || ''), road: String(r.routeName || ''), x: +r.xValue, y: +r.yValue }));
      if (!fresh.length) throw new Error('휴게소 목록이 비어 있어요');
      // 안전장치: 10% 넘게 줄었으면 원래 목록(1시간 뒤 다시), 빠진 휴게소는 3번 연속 빠질 때까지 남김 (listGuard)
      const prev = restsSaved(), now = Date.now(), g = listGuard(prev && prev.list, fresh, r => r.code, prev ? prev.rej : 0);
      if (g.reject) {
        store.set('food.rests', { t: now - FOOD_REST_TTL + 3600 * 1000, rej: g.rej, list: prev.list.map(restRow) });
        food.rests = withRestExtra(prev.list); food.okAt = now;
        return food.rests;
      }
      food.rests = withRestExtra(g.list); food.okAt = now;
      // 저장은 받은 그대로 + 남겨 둔 것 (rest-info.js의 빠진 휴게소는 읽을 때마다 덧붙임)
      store.set('food.rests', { t: now, rej: 0, list: g.list.map(restRow) });
      return food.rests;
    }), signal);
  }
  // 편의시설 자료 4가지를 따로 받고 따로 저장 (하나가 실패해도 나머지는 그대로 씀)
  //   conv 휴게소 편의시설 / oil 주유소 편의시설(세차·정비·공기주입기) / lpg LPG 충전소 / share 양방향 공용 휴게소
  const facRow = r => [String(r.psName), String(r.stime || ''), String(r.etime || ''), String(r.psDesc || '').slice(0, 120)];
  const FAC_PARTS = {
    conv: { label: '휴게소 편의시설', path: 'restinfo/restConvList', build: rows => { const m = {}; for (const r of rows) if (r && r.stdRestCd && r.psName) (m[r.stdRestCd] = m[r.stdRestCd] || []).push(facRow(r)); return m; } },
    oil: { label: '주유소 편의시설', path: 'restinfo/restOilList', build: rows => { const m = {}; for (const r of rows) if (r && r.stdRestNm && r.psName) { const k = facKey(r.stdRestNm); (m[k] = m[k] || []).push(facRow(r)); } return m; } },
    lpg: { label: 'LPG', path: 'business/lpgServiceAreaInfo', build: rows => { const m = {}; for (const r of rows) if (r && r.serviceAreaName) m[facKey(r.serviceAreaName)] = String(r.oilCompany || '').trim(); return m; } },
    // 같은 휴게소 코드가 두 방향 이상으로 나오면 양방향 공용 휴게소 (행담도·덕평 등)
    share: { label: '공용 휴게소 정보', path: 'business/serviceAreaRoute', build: rows => {
      const by = {}; for (const r of rows) if (r && r.serviceAreaCode2 && r.serviceAreaName) (by[r.serviceAreaCode2] = by[r.serviceAreaCode2] || { k: facKey(r.serviceAreaName), d: new Set() }).d.add(String(r.direction || ''));
      const m = {}; for (const v of Object.values(by)) if (v.d.size >= 2) m[v.k] = 1; return m; } },
    // 휴게소 주유소 정유사·기름값: { 이름: [회사 코드, 휘발유, 경유, LPG(없으면 0)] }
    // 가격을 보이게 켜 두면 하루에 한 번, 아니면 다른 자료처럼 일주일에 한 번 받음
    fuel: { label: '주유소 정보', path: 'business/curStateStation', ttl: () => fuelPrice ? FOOD_MENU_TTL : FOOD_REST_TTL, build: rows => {
      const m = {}; for (const r of rows) if (r && r.serviceAreaName) m[facKey(r.serviceAreaName)] = [String(r.oilCompany || '').trim(), wonNum(r.gasolinePrice), wonNum(r.diselPrice), r.lpgYn === 'Y' ? wonNum(r.lpgPrice) : 0];
      return m; } },
  };
  // 설정 '⛽ 주유소 가격 정보 표시' (처음에는 꺼짐)
  let fuelPrice = store.str('ui.fuelPrice') === '1';
  const facTtl = p => FAC_PARTS[p].ttl ? FAC_PARTS[p].ttl() : FOOD_REST_TTL;
  const FAC_RETRY = 3600 * 1000; // 실패한 자료는 1시간 뒤 다시
  store.del('food.conv'); // 예전에 한 덩어리로 저장하던 자료
  food.fac = {};
  for (const p of Object.keys(FAC_PARTS)) { const c = store.get('food.fac.' + p, null, v => isObj(v) && finite(v.t) && isObj(v.data)); if (c) food.fac[p] = { t: c.t, data: c.data }; }
  // 'ok' 7일 안에 받음 / 'old' 7일 넘었는데 새로 받지 못함(갱신 필요) / 'none' 한 번도 받지 못함(확인 불가)
  const facState = p => { const s = food.fac[p]; return !s || !s.data ? 'none' : Date.now() - s.t > FOOD_REST_TTL ? 'old' : 'ok'; };
  function facLoadPart(p, signal, force) {
    const s = food.fac[p] || (food.fac[p] = {});
    if (!force && s.data && Date.now() - s.t < facTtl(p)) return Promise.resolve(s.data);
    if (!force && s.err && Date.now() < (s.tryAt || 0)) return Promise.reject(new Error(s.err)); // 실패 후 1시간 안에는 다시 받지 않음
    return shared('food:fac:' + p, sig => foodBusy(async () => {
      try {
        const data = FAC_PARTS[p].build(await foodGetAll(FAC_PARTS[p].path, sig));
        Object.assign(s, { t: Date.now(), data, err: '', tryAt: 0 });
        store.set('food.fac.' + p, { t: s.t, data });
        return data;
      } catch (e) { if (!isAbort(e)) Object.assign(s, { err: e.message, tryAt: Date.now() + FAC_RETRY }); throw e; }
    }), signal);
  }
  // 네 가지를 따로 받음: 하나가 실패해도 성공한 것은 저장하고 씀
  const foodLoadFac = (signal, force) => Promise.allSettled(Object.keys(FAC_PARTS).map(p => facLoadPart(p, signal, force)));
  // 메뉴: 휴게소마다 따로, 하루 동안 저장. [이름, 가격, 표시(B대표 R추천 P프리미엄), 설명]
  // 메뉴 상태: 받는 중(food.menuBusy) / 실패(food.fail에 시각, 어디서 받다 실패해도 기록) / 받음(food.menus)
  function foodMenuState(code) {
    const m = food.menus[code];
    if (m) return m.items.length ? 'ok' : 'empty';
    return food.fail[code] && !food.menuBusy.has(code) ? 'fail' : 'load';
  }
  function foodLoadMenu(code, signal, force) {
    const m = food.menus[code];
    if (!force && m && Date.now() - m.t < FOOD_MENU_TTL && (!REST_MERGE[code] || m.mg)) return Promise.resolve(m);
    food.menuBusy.add(code);
    return foodLoadMenu1(code, signal).then(out => { food.menuBusy.delete(code); delete food.fail[code]; return out; },
      e => { food.menuBusy.delete(code); if (!isAbort(e)) food.fail[code] = Date.now(); throw e; });
  }
  function foodLoadMenu1(code, signal) {
    return shared(`food:menu:${code}`, sig => foodQueue.run(() => foodBusy(async () => {
      // 합친 휴게소(기흥)는 두 곳 메뉴를 함께 받음 (같은 이름 메뉴는 한 번만)
      const lists = await Promise.all([code, ...(REST_MERGE[code] || [])].map(c => foodGet('restinfo/restBestfoodList', { stdRestCd: c }, sig)));
      const seenNm = new Set();
      const items = lists.flatMap(j => j.list || []).filter(x => x && x.foodNm && !seenNm.has(String(x.foodNm).trim()) && seenNm.add(String(x.foodNm).trim())).map(x => [String(x.foodNm).trim(), +x.foodCost || 0,
        (x.bestfoodyn === 'Y' ? 'B' : '') + (x.recommendyn === 'Y' ? 'R' : '') + (x.premiumyn === 'Y' ? 'P' : ''), String(x.etc || '').replace(/\s+/g, ' ').trim().slice(0, 120)]);
      // mg: 합친 메뉴라는 표시 (합치기 전에 저장한 기흥 메뉴는 새로 받게)
      const out = { t: Date.now(), items, ...(REST_MERGE[code] ? { mg: 1 } : {}) };
      food.menus[code] = out;
      // 저장 공간 아끼기: 하루 지난 휴게소 메뉴는 지움
      for (const k of Object.keys(food.menus)) if (Date.now() - food.menus[k].t > FOOD_MENU_TTL) delete food.menus[k];
      store.set('food.menus', food.menus);
      return out;
    }), sig), signal);
  }

  const roadKeyOf = n => String(n || '').replace(/\s/g, '').replace(/고속도로$/, '').replace(/선$/, '');
  function foodRoadOk(rest, s) {
    const k = roadKeyOf(rest.road);
    return k === s.road || (s.exact || []).map(roadKeyOf).includes(k) || (s.alt || []).includes(k);
  }
  // 경로 위 휴게소: 같은 노선 + 경로선 5km 안 + 진행 방향 쪽 (충전 화면과 같은 방법)
  function foodCardsFor(r, dir) {
    const offs = routeOffsets(r), out = [];
    for (const rest of food.rests || []) {
      if (!/휴게소/.test(rest.name)) continue; // 하이패스센터 쉼터 등은 빼고 휴게소만
      let hit = null;
      r.segs.forEach((s, i) => {
        if (!foodRoadOk(rest, s)) return;
        const p = placeOnPath(s.path, rest);
        if (p.d > 0.045 || p.along < -EDGE || p.along > p.total + EDGE) return;
        const nd = nameDir(rest.name, segDirs(s)); if (nd === 'none') return;
        if ((dir === 'down' && nd === 'back') || (dir === 'up' && nd === 'fwd')) return;
        if (!hit || p.d < hit.d) hit = { d: p.d, pos: offs[i] + p.along, road: s.road };
      });
      if (hit) out.push({ rest, pos: hit.pos, road: hit.road });
    }
    out.sort((a, b) => a.pos - b.pos);
    return dir === 'up' ? out.reverse() : out;
  }
  // 휴게소 화면 경로 목록: 도로공사 휴게소 + 도로공사 자료에 없는 민자 휴게소(표준 노드링크 위치)를 경로 순서대로
  function foodRouteCards(r, dir) {
    const out = foodCardsFor(r, dir);
    if (!food.rests) return out;
    const offs = routeOffsets(r);
    for (const o of mapRests()) {
      if (o.kind !== 'r' || o.dir !== dir || restFood(o)) continue;
      let hit = null;
      r.segs.forEach((s, i) => {
        if (o.road && s.road !== o.road) return;
        const p = placeOnPath(s.path, { x: o.lng, y: o.lat });
        if (p.d > 0.02 || p.along < -EDGE || p.along > p.total + EDGE) return;
        if (!hit || p.d < hit.d) hit = { d: p.d, pos: offs[i] + p.along, road: s.road };
      });
      if (hit) out.push({ rest: privRest(o), pos: hit.pos, road: hit.road });
    }
    out.sort((a, b) => a.pos - b.pos);
    return dir === 'up' ? out.reverse() : out;
  }
  // 휴게소 근처 충전소 (지도와 같은 묶음). dir을 모르면 양쪽 중 가까운 것
  function restEvNear(lat, lng, dir) {
    let best = null;
    for (const d of dir ? [dir] : ['down', 'up']) { const c = restEvCard({ kind: 'r', dir: d, lat, lng }); if (c && (!best || sq([c.lat, c.lng], [lat, lng]) < sq([best.lat, best.lng], [lat, lng]))) best = c; }
    return best;
  }
  const foodPick = rest => FOOD_PICKS.find(p => rest.name.startsWith(p[0]));
  const won = n => n ? n.toLocaleString() + '원' : '';
  const hmNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const hmOf = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
  function facOpen(st, et) {
    const a = hmOf(st), b = hmOf(et); if (a == null || b == null) return null;
    const n = hmNow(); return b > a ? n >= a && n < b : n >= a || n < b; // 자정 넘는 시간도
  }
  // 휴게소·주유소 이름 맞추기: "안성(부산)주유소" ↔ "안성(부산)휴게소" → "안성(부산)"
  const facKey = n => String(n || '').replace(/\s/g, '').replace(/(휴게소|주유소|충전소)$/, '');
  // 주유소 짝짓기: 이름+방향이 같은 주유소만. 방향 없는 이름은 양방향 공용 휴게소(행담도·덕평 등)로 확인된 곳만 양쪽 주유소를 합침
  const isShared = rest => !!(((food.fac.share || {}).data || {})[facKey(rest.name)]);
  function stationKeys(rest, table) {
    const k = facKey(rest.name);
    if (k in table) return [k];
    if (!k.includes('(') && isShared(rest)) return Object.keys(table).filter(x => x.replace(/\(.*\)/, '') === k);
    return [];
  }
  // 이 휴게소의 편의시설 전체: [시설 이름, 시작, 끝, 설명, 출처(conv/oil)]
  function facList(rest) {
    const list = ((((food.fac.conv || {}).data) || {})[rest.code] || []).map(x => [...x, 'conv']);
    const oil = (food.fac.oil || {}).data || {};
    for (const k of stationKeys(rest, oil)) list.push(...oil[k].map(x => [...x, 'oil']));
    return list;
  }
  // 주유소·LPG 짝짓기: 휴게소와 주유소 이름이 다른 곳 (도로공사 자료끼리 이름이 다름)
  //   (rest-info.js의 fuelAlias: { 휴게소 이름: 주유소 이름 })
  const FUEL_ALIAS = riObj(RI.fuelAlias);
  // 주유소 정보(정유사·가격·LPG)만: 방향 없는 이름(양방향 휴게소)은 같은 이름의 주유소를 방향과 상관없이 찾음
  function fuelKeys(rest, table) {
    const ks = stationKeys(rest, table); if (ks.length) return ks;
    let k = facKey(rest.name); if (FUEL_ALIAS[k]) k = FUEL_ALIAS[k];
    if (k in table) return [k];
    return k.includes('(') ? [] : Object.keys(table).filter(x => x.replace(/\(.*\)/, '') === k);
  }
  function lpgOf(rest) { const lpg = (food.fac.lpg || {}).data || {}, ks = fuelKeys(rest, lpg); return ks.length ? (lpg[ks[0]] || 'LPG') : null; }
  // "1,813원" → 1813 (없거나 이상하면 0)
  function wonNum(s) { const n = +String(s || '').replace(/[^\d]/g, ''); return n > 0 && n < 10000 ? n : 0; }
  // 주유소 정유사 코드 → 보여 줄 이름 (AD는 도로공사 알뜰주유소 ex-OIL)
  //   (rest-info.js의 oilCo가 있으면 그것을 씀)
  const OIL_CO = { AD: '알뜰', SK: 'SK에너지', HD: 'HD현대오일뱅크', S: 'S-OIL', GS: 'GS칼텍스', ...riObj(RI.oilCo) };
  function fuelOf(rest) { const t = (food.fac.fuel || {}).data || {}, ks = fuelKeys(rest, t); return ks.length ? t[ks[0]] : null; }
  // 가격 옆 날짜: 오늘 받은 자료가 아니면 (12/3) 처럼
  function fuelDay() { const s = food.fac.fuel; if (!s || !s.t) return ''; const d = new Date(s.t); return d.toDateString() === new Date().toDateString() ? '' : ` (${d.getMonth() + 1}/${d.getDate()})`; }
  const AIR_RE = /공기\s*(압|주입)|자동공기|에어건|에어\s*주입|타이어\s*공기/, VAC_RE = /진공\s*청소|매트\s*청소/;
  // 차량정비 장비: 도로공사 '휴게소 차량정비 시설 현황' (rest-info.js의 care, 업데이트.bat이 1년에 한 번 새로 받음)
  //   { "휴게소 이름(방향)": [공기압 점검기, 진공청소기, 매트청소기, 에어건] 대수 }
  const CARE_RI = riObj(RI.care), CARE = Object.fromEntries(Object.entries(riObj(CARE_RI.list)).filter(([, v]) => Array.isArray(v) && v.length >= 4).map(([k, v]) => [k, v.map(n => +n || 0)]));
  const careBase = k => k.replace(/\(.*\)/, '');
  // 이름 짝짓기: 그대로 → fuelAlias 이름 → (방향 없는 이름이면) 같은 이름의 양방향 → 이름이 더 긴 것(옥천만남 → 옥천만남의광장)
  function careKeys(rest) {
    let k = facKey(rest.name); if (k in CARE) return [k];
    if (FUEL_ALIAS[k] in CARE) return [FUEL_ALIAS[k]];
    if (k.includes('(')) return [];
    const same = Object.keys(CARE).filter(x => careBase(x) === k); if (same.length) return same;
    return k.length >= 3 ? Object.keys(CARE).filter(x => careBase(x).startsWith(k)) : [];
  }
  // 이 휴게소의 장비 대수 [공기압, 진공, 매트, 에어건]. 여러 곳이면 많은 쪽. 자료에 없으면 null
  function careOf(rest) {
    const ks = careKeys(rest); if (!ks.length) return null;
    return [0, 1, 2, 3].map(i => Math.max(...ks.map(k => CARE[k][i])));
  }
  const careAir = c => !!c && (c[0] > 0 || c[3] > 0), careVac = c => !!c && (c[1] > 0 || c[2] > 0);
  const careDay = () => { const v = String(CARE_RI.ver || ''); return /^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6)}` : ''; };
  // 거르기 묶음별 자료 출처: 이 자료를 모두 받아야 '미설치'라고 말할 수 있음
  const FAC_SRC = { pharm: ['conv'], wash: ['conv', 'oil'], car: ['conv', 'oil'], air: ['oil'], lpg: ['lpg'], rest: ['conv', 'oil'], atm: ['conv', 'oil'] };
  // 상태: yes 이용 가능 / no 미설치 확인 / unknown 확인 불가.  old: 오래된 자료로 판단(갱신 필요)
  function facStatus(rest, g) {
    const list = facList(rest), srcs = FAC_SRC[g] || [], states = srcs.map(facState);
    // 공기주입기: 차량정비 자료에 있는 휴게소는 그 자료로 '있음/없음'을 바로 판단
    if (g === 'air') {
      const c = careOf(rest);
      if (c) return { s: careAir(c) || list.some(x => AIR_RE.test(x[3] || '')) ? 'yes' : 'no', old: false };
    }
    const yes = g === 'air' ? list.some(x => AIR_RE.test(x[3] || '')) : g === 'lpg' ? lpgOf(rest) != null : FOOD_FAC.some(([nm, , , gg]) => gg === g && list.some(x => x[0] === nm));
    // 방향 없는 이름인데 공용 휴게소인지 모르면 주유소 쪽은 판단할 수 없음
    const shareUnknown = !facKey(rest.name).includes('(') && facState('share') === 'none' && srcs.some(s => s === 'oil' || s === 'lpg');
    const old = states.includes('old');
    if (yes) return { s: 'yes', old };
    if (states.includes('none') || shareUnknown) return { s: 'unknown', old };
    return { s: 'no', old };
  }
  const facHas = (rest, g) => facStatus(rest, g).s === 'yes';
  const fdot = src => `<i class="fdot ${facState(src) === 'old' ? 'old' : 'ok'}" title="${facState(src) === 'old' ? '갱신 필요 (오래된 자료)' : '이용 가능'}"></i>`;
  function facHtml(rest) {
    const list = facList(rest), items = [];
    // 시설 칸: { g 거르기 묶음, cls, html }. 거르기를 고르면 그 시설만 초록 테두리로 강조하고 맨 앞으로
    // 일반 주유소: 정유사 (설정에서 켜면 휘발유·경유 값도)
    const fu = fuelOf(rest);
    if (fu) {
      const co = OIL_CO[fu[0]] || fu[0] || '주유소', pr = fuelPrice && (fu[1] || fu[2]) ? `${fu[1] ? ` · 휘 ${fu[1].toLocaleString()}` : ''}${fu[2] ? ` · 경 ${fu[2].toLocaleString()}` : ''}${fuelDay()}` : '';
      items.push({ g: '', cls: 'l1', title: `${co} 주유소${fu[1] ? ` 휘발유 ${fu[1].toLocaleString()}원` : ''}${fu[2] ? ` 경유 ${fu[2].toLocaleString()}원` : ''}`, html: `${fdot('fuel')}⛽ 주유 ${esc(co)}${pr}` });
    }
    // LPG: 업체 (가격 표시를 켜면 주유소 자료의 LPG 값도)
    const lpg = lpgOf(rest), lp = fuelPrice && fu && fu[3] ? ` · ${fu[3].toLocaleString()}${fuelDay()}` : '';
    if (lpg != null) items.push({ g: 'lpg', cls: 'l1', html: `${fdot('lpg')}⛽ LPG${lpg && lpg !== 'LPG' ? ' ' + esc(lpg) : ''}${lp}` });
    for (const [nm, label, lvl, g] of FOOD_FAC) {
      const f = list.find(x => x[0] === nm); if (!f) continue;
      const allDay = f[1] === '00:00' && /^24:00|^23:59/.test(f[2]);
      const open = allDay ? true : facOpen(f[1], f[2]);
      const time = lvl === 1 && !allDay && f[1] ? ` ${f[1]}~${f[2]}` : '';
      items.push({ g, cls: `l${lvl} ${open === false ? 'closed' : ''}`, title: `${nm} ${f[1]}~${f[2]} ${f[3] || ''}`, html: `${fdot(f[4])}${label}${time}${open === false ? ' · 마감' : ''}` });
    }
    // 공기주입기·진공청소기: 차량정비 자료(care)가 먼저, 없으면 주유소 설명 글에서 찾음
    const care = careOf(rest), cday = careDay(), csrc = `도로공사 차량정비 시설 현황${cday ? ` (${cday} 기준)` : ''}`;
    if (careAir(care)) items.push({ g: 'air', cls: 'l1', title: `공기압 점검기 ${care[0]}대 · 에어건 ${care[3]}대 — ${csrc}`, html: `<i class="fdot ok"></i>💨 공기주입기${care[3] > 0 ? ' · 에어건' : ''}` });
    else if (list.some(x => AIR_RE.test(x[3] || ''))) items.push({ g: 'air', cls: 'l1', html: `${fdot('oil')}💨 공기주입기` });
    if (careVac(care)) items.push({ g: '', cls: 'l2', title: `진공청소기 ${care[1]}대 · 매트청소기 ${care[2]}대 — ${csrc}`, html: `<i class="fdot ok"></i>🌀 진공청소기${care[2] > 0 ? ' · 매트' : ''}` });
    else if (list.some(x => VAC_RE.test(x[3] || ''))) items.push({ g: '', cls: 'l2', html: `${fdot('oil')}🌀 진공청소기` });
    // 편의시설 자료가 빈 휴게소에 카카오맵에서 찾아 넣은 편의점 (메뉴는 있어서 보통 카드로 나올 때)
    const kx = privInfo(rest); if (kx && kx.cvs) items.push({ g: '', cls: 'l1', title: '카카오맵 정보', html: `<i class="fdot ok"></i>🏪 ${esc(kx.cvs)}` });
    const fsel = food.filter !== 'all' && food.filter !== 'pick' ? food.filter : '';
    if (fsel) items.sort((a, b) => (b.g === fsel) - (a.g === fsel));
    const chips = items.map(it => `<span class="fac ${it.cls} ${fsel ? (it.g === fsel ? 'match' : 'dim') : ''}"${it.title ? ` title="${esc(it.title)}"` : ''}>${it.html}</span>`);
    // 받지 못한 자료는 '없음'이 아니라 '확인 불가'
    const unk = ['conv', 'oil', 'lpg'].filter(p => facState(p) === 'none');
    if (!facKey(rest.name).includes('(') && facState('share') === 'none' && !unk.includes('oil')) unk.push('oil');
    if (unk.length) chips.push(`<span class="fac unk">● ${[...new Set(unk)].map(p => FAC_PARTS[p].label).join('·')} 확인 불가</span>`);
    if (isShared(rest)) chips.push('<span class="fac l3">↔ 양방향 공용</span>');
    return chips.join('');
  }
  const flagTags = f => (f.includes('B') ? '<span class="ft b">대표</span>' : '') + (f.includes('R') ? '<span class="ft r">추천</span>' : '') + (f.includes('P') ? '<span class="ft p">프리미엄</span>' : '');
  function menuRow(it, pick) {
    const [nm, cost, f, desc] = it, hot = pick && nm.replace(/\s/g, '').includes(pick[1]);
    return `<div class="fm ${hot ? 'hot' : ''}"><div class="fm-top"><span class="fm-nm">${hot ? (pick[4] === 'hot' ? '🔥 ' : '👍 ') : ''}${esc(nm)}</span>${flagTags(f)}<span class="fm-cost">${won(cost)}</span></div>${desc ? `<div class="fm-desc">${esc(desc)}</div>` : ''}</div>`;
  }
  // 정보를 주지 않는 휴게소: 한 줄 카드 + 회색 '정보 제공 안 함' (시설 거르기 중이면 흐리게 '정보 없음'). 충전소가 있으면 ⚡
  function foodNoInfoHtml(c, k, ni) {
    const { rest } = c, rn = restName(rest.name), fsel = food.filter !== 'all' && food.filter !== 'pick';
    const pd = isPrivCode(rest.code) ? rest.code.split(':')[2] : '', dtag = rn.dir || (pd === 'up' ? '상행' : pd === 'down' ? '하행' : '');
    const lat = rest.y != null ? rest.y : null, lng = rest.x;
    const evc = lat != null ? restEvNear(lat, lng, pd || (!food.favView ? foodDir() : '')) : null, es = evc && cardStats(evc, { noFilter: true });
    const evTxt = es ? `<span class="ni-ev">⚡${es.hasData && !es.stale ? ` ${es.free}/${es.all}` : ' 충전'}</span>` : '';
    // 카카오맵에서 찾아 넣은 민자 휴게소 정보가 있으면 주유·LPG·편의점·매장을 보여 줌
    const info = privInfo(rest), sel = food.filter !== 'all' && food.filter !== 'pick' ? food.filter : '';
    const tag = info ? '<span class="noinfo-tag kk">카카오맵 정보</span>' : `<span class="noinfo-tag">${fsel ? '정보 없음' : '정보 제공 안 함'}</span>`;
    return `<div class="rest food-card noinfo ${info ? 'pinfo' : fsel ? 'fdim' : ''}" data-code="${esc(rest.code)}">
      <div class="top-row">${k != null ? `<span class="seq">${k + 1}</span>` : ''}
        <div class="who"><div class="name">${esc(rn.base)}${dtag ? `<small>${esc(dtag)}</small>` : ''}</div>
          <div class="ni-sub">${privTag(rest)}${tag}</div></div>
        <div class="side">${evTxt}<span class="road">${c.road ? esc(roadName(c.road)) : ''}</span></div>
        <button class="star ${isFoodFav(rest.code) ? 'on' : ''}" data-foodfav="${esc(rest.code)}" title="즐겨찾기">${isFoodFav(rest.code) ? '★' : '☆'}</button></div>
      ${info ? privFacHtml(info, sel) : ''}
    </div>`;
  }
  // 카드에 메뉴를 펼쳐 보여 줄지: 🔥 맛집 거르기, 음식 이름 검색 중, 🍴 메뉴 보기를 누른 카드만
  const foodMenuShown = code => food.filter === 'pick' || !!food.q.trim() || food.open.has(code);
  function foodCardHtml(c, k) {
    const ni = restNoInfo(c.rest); if (ni) return foodNoInfoHtml(c, k, ni);
    const { rest } = c, rn = restName(rest.name), pick = foodPick(rest), m = food.menus[rest.code];
    const open = food.open.has(rest.code), q = food.q.trim();
    let body;
    const ms = foodMenuState(rest.code), code = esc(rest.code);
    const fold = `<button class="fm-more" data-foodopen="${code}">접기 ▲</button>`;
    if (!foodMenuShown(rest.code)) body = `<button class="fm-show" data-foodopen="${code}">🍴 메뉴 보기</button>`; // 맛집 거르기·검색이 아니면 메뉴는 숨기고 버튼만
    else if (ms === 'load') body = '<div class="none">메뉴 불러오는 중…</div>' + (open ? fold : '');
    else if (ms === 'fail') body = '<div class="none">메뉴 정보를 받지 못했어요</div>' + (open ? fold : '');
    else if (ms === 'empty') body = '<div class="none">등록된 메뉴가 없어요</div>' + (open ? fold : '');
    else {
      const items = m.items.slice();
      // 맛집 메뉴 → 대표 → 추천 → 프리미엄 순으로 위에. 검색어가 있으면 그 메뉴 먼저
      const score = it => (q && it[0].includes(q) ? 100 : 0) + (pick && it[0].replace(/\s/g, '').includes(pick[1]) ? 50 : 0) + (it[2].includes('B') ? 8 : 0) + (it[2].includes('R') ? 4 : 0) + (it[2].includes('P') ? 2 : 0);
      items.sort((a, b) => score(b) - score(a) || b[1] - a[1]);
      const top = q ? items.filter(it => it[0].includes(q)) : items.filter(it => score(it) > 0).slice(0, 4); // 검색 중에는 찾은 메뉴만
      const shown = open ? items : (top.length ? top : items.slice(0, 3));
      body = shown.map(it => menuRow(it, pick)).join('') + (items.length > shown.length || open ? `<button class="fm-more" data-foodopen="${code}">${open ? '접기 ▲' : `메뉴 ${items.length}개 전체 보기 ▼`}</button>` : '');
    }
    return `<div class="rest food-card" data-code="${esc(rest.code)}">
      <div class="top-row">${k != null ? `<span class="seq">${k + 1}</span>` : ''}
        <div class="who"><div class="name">${esc(rn.base)}${rn.dir ? `<small>${esc(rn.dir)}</small>` : ''}</div>
          ${pick ? `<div class="pick ${pick[4]}">${pick[4] === 'hot' ? '🔥 맛집' : '👍 추천'} · ${esc(pick[2])}${pick[3] ? ` <a href="${esc(pick[3])}" target="_blank" rel="noopener">출처</a>` : ''}</div>` : ''}</div>
        <div class="side"><span class="road">${c.road ? esc(roadName(c.road)) : ''}</span></div>
        <button class="star ${isFoodFav(rest.code) ? 'on' : ''}" data-foodfav="${esc(rest.code)}" title="즐겨찾기">${isFoodFav(rest.code) ? '★' : '☆'}</button></div>
      ${(fh => fh ? `<div class="facs">${fh}</div>` : '')(facHtml(rest))}
      <div class="fms">${body}</div>
    </div>`;
  }
  // 거르기: 전체 / 맛집 / 약국 / 세차 / 정비 / 공기주입기 / LPG / 샤워·수면 / ATM
  const FOOD_FILTERS = [['all', '전체'], ['pick', '🔥 맛집'], ['pharm', '💊 약국'], ['wash', '🧽 세차'], ['car', '🔧 정비'], ['air', '💨 공기주입기'], ['lpg', '⛽ LPG'], ['rest', '🚿 샤워·수면'], ['atm', '🏧 ATM']];
  // 주유소가 도로공사 알뜰주유소(ex-OIL)인 휴게소 (민자 휴게소는 카카오맵 정보의 주유소 이름으로)
  function restIsAd(rest) {
    const fu = fuelOf(rest); if (fu) return fu[0] === 'AD';
    const info = privInfo(rest); return !!(info && info.oil && /알뜰|ex-?oil/i.test(info.oil));
  }
  function foodPass(c) {
    const f = food.filter;
    // ⛽ 알뜰 제외: 다른 거르기보다 먼저 (주유소가 없거나 정보가 없는 휴게소는 그대로 보임)
    if (food.noAd && restIsAd(c.rest)) { foodHiddenAd++; return false; }
    if (f === 'pick' && !foodPick(c.rest)) return false;
    const ni = restNoInfo(c.rest); // 정보를 주지 않는 휴게소(민자 포함)는 '전체'에서만 '정보 제공 안 함' 카드로 보이고, 시설 거르기에서는 숨김
    // 미설치로 확인된 곳도 숨김. 확인 불가(자료를 못 받음)인 곳은 숨기지 않고 '확인 불가'로 보여 줌
    if (f !== 'all' && f !== 'pick') {
      // 민자 휴게소도 카카오맵 정보로 LPG가 있다고 알면 LPG 거르기에 남김
      if (f === 'lpg' && (privInfo(c.rest) || {}).lpg) return true;
      if (ni) { foodHiddenNi++; return false; }
      if (facStatus(c.rest, f).s === 'no') { foodHiddenNo++; return false; }
    }
    const q = food.q.trim();
    if (q) { if (ni) return false; const m = food.menus[c.rest.code]; if (m && !m.items.some(it => it[0].includes(q))) return false; }
    return true;
  }
  function foodInfo() {
    const el = $('#foodInfo'); if (!el) return;
    const r = foodRoute(), d = foodDir(), place = `${r.from}${r.area ? ' ' + r.area : ''}`;
    const head = food.favView ? `<b>⭐ 즐겨찾기 휴게소</b> · ${food.favs.length}곳` : null;
    const roads = (d === 'down' ? r.segs : [...r.segs].reverse()).map(s => roadName(s.road)).join(' → ');
    const loading = food.busy > 0;
    // 편의시설 자료별 상태: 확인 불가(한 번도 못 받음) / 갱신 필요(7일 넘은 자료)
    const parts = Object.keys(FAC_PARTS).filter(p => p !== 'share' || facState('share') !== 'ok');
    const unk = parts.filter(p => facState(p) === 'none' && (food.fac[p] || {}).err).map(p => FAC_PARTS[p].label);
    const old = parts.filter(p => facState(p) === 'old').map(p => `${FAC_PARTS[p].label} ${new Date(food.fac[p].t).getMonth() + 1}/${new Date(food.fac[p].t).getDate()} 자료`);
    const facNote = (unk.length ? ` · <span class="warn">● ${esc(unk.join('·'))} 확인 불가</span>` : '') + (old.length ? ` · <span class="stale">● ${esc(old.join('·'))}(갱신 필요)</span>` : '');
    const status = food.err ? `<span class="warn">⚠ ${esc(food.err)}</span>` : loading ? '<span class="loading">받는 중</span>' : food.okAt ? '<span class="fresh">메뉴·편의시설 자료 받음</span>' : '';
    el.innerHTML = `${head || `<b>${esc(d === 'down' ? place + ' → 광주' : '광주 → ' + place)}</b> · ${esc(roads)}`}<br><span class="muted">자료: 한국도로공사 고속도로 공공데이터</span>${status ? ' · ' + status : ''}${facNote}`;
  }
  function renderFoodMenus() {
    const trip = (o, d) => `<button class="chip ${!food.favView && food.trip === o + '|' + d ? 'on' : ''}" data-ftrip="${o}|${d}">${d === 'up' ? `광주<span class="arrow">→</span>${o}` : `${o}<span class="arrow">→</span>광주`} <small>${d === 'up' ? '상행' : '하행'}</small></button>`;
    const favChip = `<button class="chip fav-chip ${food.favView ? 'on' : ''}" data-ftrip="fav">⭐ 즐겨찾기<small>${food.favs.length || ''}</small></button>`;
    $('#foodTrips').innerHTML = favChip + '<span class="gap"></span>' + ORIGINS.map(o => trip(o, 'down')).join('') + '<span class="gap"></span>' + ORIGINS.map(o => trip(o, 'up')).join('');
    const cur = foodRoute(), d = foodDir();
    $('#foodRoutes').hidden = food.favView || state.mode !== 'food'; // 즐겨찾기 화면에는 경로 고르기가 필요 없음
    $('#foodRoutes').innerHTML = EV_ROUTES.filter(r => r.from === foodOrigin()).map(r => {
      const label = d === 'up' ? r.label.split('→').reverse().join('→') : r.label;
      return `<button class="chip ${r === cur ? 'on' : ''}" data-froute="${r.id}">${r.area ? `<span class="from">${esc(r.area)}</span>` : ''}${esc(label)}</button>`;
    }).join('');
    // 맨 앞: ⛽ 알뜰 제외 (켜고 끄는 버튼, 뒤의 거르기 하나와 함께 씀)
    $('#foodFilters').innerHTML = `<button class="fchip noad ${food.noAd ? 'on' : ''}" data-noad>🚫 알뜰 제외</button><span class="fsep"></span>` + FOOD_FILTERS.map(([k, l]) => `<button class="fchip ${food.filter === k ? 'on' : ''}" data-ff="${k}">${l}</button>`).join('');
    const on = $('#foodTrips .chip.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    flwInfoPaint(); // ⭐ 즐겨찾기 화면이면 🧭 안내 숨김
  }
  let foodShown = [], foodHiddenNo = 0, foodHiddenNi = 0, foodHiddenAd = 0;
  function foodPaint() {
    foodInfo();
    const box = $('#foodList');
    const fav = food.favView;
    if (!food.rests && !(fav && food.favs.length)) { box.innerHTML = `<div class="empty">${food.err ? '⚠ ' + esc(food.err) : '휴게소 목록 불러오는 중…'}</div>`; return; }
    const r = foodRoute(), full = fav ? foodFavCards() : foodRouteCards(r, foodDir());
    // 🧭 따라가는 중: 앞에 있는 곳만 목록에, 지나친 곳은 맨 아래 접어서
    const sp = fav ? null : flwSplit(full, r, foodDir(), c => c.rest.code);
    const all = sp ? sp.ahead : full;
    foodShown = full;
    foodHiddenNo = 0; foodHiddenNi = 0; foodHiddenAd = 0;
    const cards = all.filter(foodPass);
    const fLabel = (FOOD_FILTERS.find(x => x[0] === food.filter) || [])[1] || '';
    const note = (foodHiddenAd ? `<div class="none">주유소가 알뜰주유소인 휴게소 ${foodHiddenAd}곳은 숨겼어요. (🚫 알뜰 제외를 다시 누르면 보여요)</div>` : '') + (foodHiddenNo ? `<div class="none">${esc(fLabel.replace(/^\S+\s/, ''))} 미설치로 확인된 휴게소 ${foodHiddenNo}곳은 숨겼어요.</div>` : '')
      + (foodHiddenNi ? `<div class="none">편의시설 정보를 주지 않는 휴게소 ${foodHiddenNi}곳도 숨겼어요.</div>` : '');
    // 실패한 편의시설 자료는 1시간 지나면 다시 받기
    if (Object.keys(FAC_PARTS).some(p => (food.fac[p] || {}).err && Date.now() >= (food.fac[p].tryAt || 0))) foodLoadFac().then(foodPaintSoon);
    const passed = sp ? sp.passed.filter(foodPass) : [], passedShown = flw.showPassed ? passed : [];
    box.innerHTML = (cards.length ? cards.map(c => flwKmPut(foodCardHtml(c, all.indexOf(c)), c.flwKm)).join('') : `<div class="empty">${sp && !all.length && sp.passed.length ? '🧭 이 경로에 앞으로 남은 휴게소가 없어요' : all.length ? '조건에 맞는 휴게소가 없어요' : fav ? '즐겨찾기한 휴게소가 없어요.<br>휴게소 카드의 ☆를 누르거나, 위 🔍로 검색해서 추가하세요.' : '이 경로에서 찾은 휴게소가 없어요'}</div>`) + note
      + (passed.length ? flwPassedHtml(passed.length) + (passedShown.length ? `<div class="near-passed">${passedShown.map(c => foodCardHtml(c, null)).join('')}</div>` : '') : '');
    // 휴게소 메뉴 받기 (하루 저장): 메뉴를 펼쳐 보여 주는 카드만 (맛집 거르기·메뉴 보기 누름).
    // 음식 이름으로 찾는 중에는 아직 메뉴를 모르는 곳에 그 음식이 있을 수 있어 전체
    const { signal } = areas.food && areas.food.ctl ? areas.food.ctl : { signal: undefined };
    for (const c of food.q.trim() ? all.concat(passedShown) : cards.concat(passedShown).filter(c => foodMenuShown(c.rest.code))) {
      const code = c.rest.code;
      if (isPrivCode(code)) continue; // 민자 휴게소는 도로공사 메뉴 자료가 없음
      if ((food.menus[code] && Date.now() - food.menus[code].t < FOOD_MENU_TTL && (!REST_MERGE[code] || food.menus[code].mg)) || Date.now() - (food.fail[code] || 0) < 60000) continue; // 실패한 곳은 1분 뒤에 다시
      foodLoadMenu(code, signal).then(foodPaintSoon, e => { if (!isAbort(e)) { food.err = '메뉴: ' + e.message; foodPaintSoon(); } });
    }
  }
  let foodPaintTimer = null;
  function foodPaintSoon() { if (state.mode !== 'food' || foodPaintTimer) return; foodPaintTimer = setTimeout(() => { foodPaintTimer = null; if (state.mode === 'food') foodPaint(); }, 250); }
  async function foodOpen(force) {
    const { n, signal } = begin('food');
    food.err = '';
    if (flwLive()) flwUpdate(); // 🧭 따라가는 중이면 지금 달리는 경로로 먼저
    renderFoodMenus(); foodPaint();
    const fac = foodLoadFac(signal, force).then(() => { if (current('food', n)) foodPaintSoon(); }); // 편의시설은 따로따로, 실패해도 목록은 그림
    try { await foodLoadRests(signal, force); }
    catch (e) { if (isAbort(e) || !current('food', n)) return; food.err = e.message; }
    if (!current('food', n)) return;
    if (force) Object.keys(food.menus).forEach(k => { food.menus[k].t = 0; });
    foodPaint();
  }
  $('#foodTrips').addEventListener('click', e => {
    const c = e.target.closest('[data-ftrip]'); if (!c) return;
    food.favView = c.dataset.ftrip === 'fav'; store.set('food.favView', food.favView ? '1' : '');
    if (!food.favView) { food.trip = c.dataset.ftrip; store.set('food.trip', food.trip); }
    tripShare(false); food.open.clear(); renderFoodMenus(); foodPaint(); window.scrollTo(0, 0);
  });
  $('#foodRoutes').addEventListener('click', e => {
    const c = e.target.closest('[data-froute]'); if (!c) return;
    food.lastRoute[foodOrigin()] = c.dataset.froute; store.set('food.lastRoute', food.lastRoute); tripShare(false); food.open.clear(); renderFoodMenus(); foodPaint(); window.scrollTo(0, 0);
  });
  $('#foodFilters').addEventListener('click', e => {
    // 🚫 알뜰 제외: 켜고 끄기 (고른 시설 거르기는 그대로). 켤 때 주유소 자료가 없거나 오래됐으면 받기
    if (e.target.closest('[data-noad]')) {
      food.noAd = !food.noAd; store.set('food.noAd', food.noAd ? '1' : '0'); renderFoodMenus(); foodPaint();
      if (food.noAd) facLoadPart('fuel').then(foodPaintSoon, () => {});
      return;
    }
    const b = e.target.closest('[data-ff]'); if (!b) return; food.filter = b.dataset.ff; renderFoodMenus(); foodPaint();
  });
  $('#foodQ').addEventListener('input', debounce(() => { food.q = $('#foodQ').value; foodPaint(); }, 250));
  $('#foodList').addEventListener('click', e => {
    const st = e.target.closest('[data-foodfav]');
    if (st) {
      const rest = foodShown.map(c => c.rest).find(r => r.code === st.dataset.foodfav); if (!rest) return;
      toggleFoodFav(rest); renderFoodMenus();
      if (food.favView) foodPaint(); // 즐겨찾기 화면에서는 뺀 카드가 바로 사라짐
      else { const on = isFoodFav(rest.code); st.classList.toggle('on', on); st.textContent = on ? '★' : '☆'; }
      return;
    }
    const b = e.target.closest('[data-foodopen]'); if (!b) return;
    const k = b.dataset.foodopen; food.open.has(k) ? food.open.delete(k) : food.open.add(k); foodPaint();
  });

  // =====================================================================
  // 검색 화면 (CCTV: 즐겨찾기·메뉴 추가 / 전기차: 휴게소 즐겨찾기)
  // =====================================================================
  // ---------- 🎤 말로 입력 (검색 칸·네비 주소 칸) ----------
  //   크롬의 음성 인식(구글 서버에서 글자로 바꿈). 카톡 안 브라우저 같은 앱 속 브라우저(WebView)는 지원하지 않아 버튼을 숨김
  //   → 거기서는 휴대폰 키보드의 🎤로
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const VOICE_OK = !!SpeechRec && !/KAKAOTALK|; wv\)/i.test(navigator.userAgent);
  let voiceNow = null; // { rec, btn, inp }
  // btn: 누른 🎤, inp: 글자를 넣을 칸, done(글자): 다 말한 뒤 할 일, clean(글자): 넣기 전에 다듬기
  function voiceListen(btn, inp, done, clean = s => s) {
    // 듣는 중에 같은 🎤를 다시 누르면: 거기까지 들은 말로 끝냄. 다른 🎤면 앞의 것은 취소하고 새로
    if (voiceNow) {
      if (voiceNow.btn === btn) { try { voiceNow.rec.stop(); } catch {} return; }
      voiceCancel();
    }
    const rec = new SpeechRec();
    rec.lang = 'ko-KR'; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
    const ph = inp.placeholder, old = inp.value;
    voiceNow = { rec, btn, inp, ph, old };
    btn.classList.add('on'); inp.value = ''; inp.placeholder = '듣고 있어요… 말해 주세요';
    let final = '', alts = [];
    rec.onresult = e => {
      let t = ''; for (const r of e.results) { t += r[0].transcript; if (r.isFinal) final = t; }
      // 한 번에 말한 경우(결과 하나): 크롬이 준 다른 후보들도 챙김 (네비 주소 칸에서 같이 찾기)
      const r0 = e.results[0];
      if (e.results.length === 1 && r0 && r0.isFinal) alts = Array.from(r0).slice(1).map(a => clean(a.transcript).trim()).filter(Boolean);
      inp.value = clean(t); // 말하는 동안 글자가 바로 보임
    };
    rec.onerror = e => {
      const msg = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? '⚠ 마이크 권한을 허용해 주세요 (크롬 설정)'
        : e.error === 'no-speech' ? '말소리를 못 들었어요. 🎤를 다시 눌러 주세요' : e.error === 'aborted' ? '' : e.error === 'network' ? '⚠ 음성 인식 연결 오류예요' : '⚠ 음성 인식이 안 됐어요';
      if (msg && voiceNow && voiceNow.rec === rec) voiceNow.err = msg;
    };
    rec.onend = () => {
      const v = voiceNow && voiceNow.rec === rec ? voiceNow : null; if (!v) return;
      const text = clean(final || inp.value).trim();
      voiceEnd();
      if (text) { inp.value = text; done(text, alts.filter(a => a !== text)); }
      // 못 알아들음: 칸을 비우고 칸 안에 이유를 잠깐 보여 줌 (글자가 있으면 안내가 안 보여서)
      else if (v.err) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.placeholder = v.err; setTimeout(() => { if (inp.placeholder === v.err) inp.placeholder = ph; }, 3500); }
      else inp.value = old;
    };
    try { rec.start(); } catch { voiceEnd(); }
  }
  function voiceEnd() {
    if (!voiceNow) return;
    voiceNow.btn.classList.remove('on'); voiceNow.inp.placeholder = voiceNow.ph; voiceNow = null;
  }
  // 취소 (검색 창을 닫거나 다른 🎤를 누름): 칸은 원래 글자로
  function voiceCancel() {
    if (!voiceNow) return;
    const v = voiceNow; voiceEnd(); v.inp.value = v.old;
    try { v.rec.abort(); } catch {}
  }
  // 검색용으로 다듬기: 끝 문장부호와 '휴게소·충전소·찾아 줘' 같은 말은 뺌 (이름에 다 들어 있어서 남기면 오히려 안 찾아짐)
  const voiceSearchClean = s => s.replace(/[.,?!。]/g, ' ').replace(/휴게소|충전소|씨씨티비|cctv|찾아\s*줘|찾아\s*봐|검색(해\s*줘)?|보여\s*줘|알려\s*줘/gi, ' ').replace(/\s+/g, ' ').trim();
  // 주소용: 끝 문장부호만
  const voiceAddrClean = s => s.replace(/[.?!。]+$/g, '').trim();
  // 소리가 같은 다른 글자: 말로는 구별이 안 돼서 음성 인식이 흔한 쪽으로만 적음 (삼능아파트 → '삼릉아파트')
  //   ㅁ·ㅇ·ㄱ·ㅂ 받침 뒤 ㄹ ↔ ㄴ (삼릉=삼능, 종로=종노, 석릉=석능), ㄴ·ㄹ 받침 + ㄹ (신라=실라), ㄹ 받침 + ㄴ ↔ ㄹ (설날=설랄)
  //   한 군데씩 바꾼 것 + 전부 바꾼 것, 원래 글자 빼고 3개까지
  function soundAlikes(s) {
    const H = 0xAC00, isH = c => c >= H && c <= 0xD7A3;
    const cs = [...s].map(ch => ch.charCodeAt(0)), spots = [];
    // 초성 번호: ㄴ 2, ㄹ 5 / 받침 번호: ㄱ 1, ㄴ 4, ㄹ 8, ㅁ 16, ㅂ 17, ㅇ 21
    for (let i = 1; i < cs.length; i++) {
      if (!isH(cs[i - 1]) || !isH(cs[i])) continue;
      const fin = (cs[i - 1] - H) % 28, ini = Math.floor((cs[i] - H) / 588);
      if ([1, 16, 17, 21].includes(fin) && (ini === 5 || ini === 2)) spots.push(c => { c[i] += (ini === 5 ? -3 : 3) * 588; }); // 뒤 글자 ㄹ ↔ ㄴ
      else if (fin === 4 && ini === 5) spots.push(c => { c[i - 1] += 4; }); // 신라 → 실라
      else if (fin === 8 && ini === 5) spots.push(c => { c[i - 1] -= 4; }); // 실라 → 신라
      else if (fin === 8 && ini === 2) spots.push(c => { c[i] += 3 * 588; }); // 설날 → 설랄
    }
    if (!spots.length) return [];
    const make = fs => { const c = cs.slice(); fs.forEach(f => f(c)); return String.fromCharCode(...c); };
    const out = new Set(spots.map(f => make([f])));
    if (spots.length > 1) out.add(make(spots));
    out.delete(s);
    return [...out].slice(0, 3);
  }
  if (VOICE_OK) {
    $('#qMic').hidden = false; $('.q-wrap').classList.add('has-mic');
    $('#qMic').addEventListener('click', () => voiceListen($('#qMic'), $('#q'), () => renderResults(), voiceSearchClean));
  }
  let sheetMode = 'star';
  const inTarget =id => sheetMode === 'star' ? isStar(id) : menu().items.some(f => f.id === id);
  let evSearchCards = [], foodSearchPriv = []; // 휴게소 검색에 넣은 '도로공사 자료에 없는 휴게소' (☆ 누를 때 찾기용)
  // 휴게소·충전소 검색 결과 카드 (☆·메뉴 보기·↻를 누를 때 찾기용)
  let searchFoodCards = [], searchEvCards = [], searchFacAsked = false;
  const searchZAsked = new Set(); // 이 검색 창에서 받아 본 충전소 지역
  const SEARCH_CARDS = 20;
  const searchMore = total => total > SEARCH_CARDS ? `<div class="hint">결과가 많아요 — ${SEARCH_CARDS}곳까지만 보여요. 검색어를 더 입력해 보세요 (${total}곳)</div>` : '';
  // ---------- 📍 내 주변 (검색 창): 내 위치 반경 20·30·50km 안을 하행·상행 탭으로, 가까운 순서 ----------
  // km 고른 반경(0 = 꺼짐) / lat·lng·acc·t 마지막 GPS / st 'load' 찾는 중, '⚠…' 실패 / tab 'down'·'up'·'none' (tabUser 직접 누름)
  // at: 🎤 '수원역 주변 CCTV'처럼 장소 기준이면 그 이름 (그동안은 내 위치로 바꾸지 않음)
  const near = { km: 0, lat: null, lng: null, acc: 0, t: 0, st: '', tab: '', tabUser: false, run: 0, at: '' };
  // 탭마다 보여 줄 수: 휴게소·충전소 카드 / CCTV 줄
  const NEAR_CARDS = 20, NEAR_ROWS = 80;
  // 두 점 사이 직선거리 (km)
  function kmBetween(la1, ln1, la2, ln2) {
    const r = Math.PI / 180, dLa = (la2 - la1) * r, dLn = (ln2 - ln1) * r;
    const a = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLn / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(a));
  }
  const kmText = d => d < 10 ? d.toFixed(1) + 'km' : Math.round(d) + 'km';
  // ⚡ 도심 충전소 카드(🎤 내 주변 충전소)를 보는 동안: 위 고정 줄이 [⚡ 도심 10km·20km·30km] (스크롤해도 늘 보임)
  const cityBar = () => sheetMode === 'ev' && !!srCity;
  const nearBarPaint = () => { const k = cityBar() ? srCity.km : near.km; $$('#nearBar [data-km]').forEach(b => b.classList.toggle('on', +b.dataset.km === k)); };
  // 광주시내·국도 CCTV: 하행·상행 탭 없이 가까운 순 한 목록, 전국검색 칸 없음 (광주시내는 늘 광주 전체, 국도는 늘 전국)
  const NEAR_ALL = 1000; // 광주시내 '전체' (광주 시내 CCTV 모두)
  const cctvSheet = () => sheetMode !== 'food' && sheetMode !== 'ev';
  const nearFlat = () => cctvSheet() && (state.searchType === 'gj' || state.searchType === 'its' || state.searchType === 'all');
  // 반경 버튼: 광주시내는 5km·10km·전체 (광주 시내는 20km면 전체와 같음), 나머지는 20·30·50km
  // 광주시내 '전체'를 고른 상태 (위치 없이 가나다순)
  const gjAll = () => near.km === NEAR_ALL && cctvSheet() && state.searchType === 'gj';
  // [전체]는 시내·고속도로 CCTV가 다 있어 5·10·30km
  const nearKms = () => cityBar() ? SRCITY_KMS : !cctvSheet() ? [20, 30, 50] : state.searchType === 'gj' ? [5, 10, NEAR_ALL] : state.searchType === 'all' ? [5, 10, 30] : [20, 30, 50];
  function nearBarSet() {
    const bar = $('#nearBar'), kms = nearKms();
    if (bar.dataset.kms !== kms.join()) {
      bar.dataset.kms = kms.join();
      $$('[data-km]', bar).forEach(b => b.remove());
      $('.lbl', bar).insertAdjacentHTML('afterend', kms.map(k => `<button data-km="${k}">${k === NEAR_ALL ? '전체' : k + 'km'}</button>`).join(''));
    }
    $('.lbl', bar).textContent = cityBar() ? '⚡ 도심' : '📍 내 주변';
    $('.near-all', bar).hidden = nearFlat() || cityBar();
    nearBarPaint();
  }
  function nearReset() { near.km = 0; near.st = ''; near.tab = ''; near.tabUser = false; near.at = ''; near.run++; nearBarPaint(); }
  // 버튼: 같은 버튼을 다시 누르면 끔 (실패했을 때는 다시 찾기)
  //   위치: 앱이 쌓아 둔 위치가 1분 안이면 그것, 아니면 버튼으로 받은 위치를 2분 동안, 둘 다 없으면 GPS를 새로 받음
  function nearPick(km) {
    srCity = null; // 🎤 도심 충전소 카드는 끄고 원래 📍 내 주변으로
    if (near.km === km && !near.st.startsWith('⚠')) { nearReset(); renderResults(); return; }
    near.km = km; near.tab = ''; near.tabUser = false; nearBarPaint(); $('#results').scrollTop = 0;
    if (near.at) { near.st = ''; near.run++; renderResults(); return; } // 장소 기준: 반경만 바꿈
    // 광주시내 '전체'는 내 위치가 필요 없음: 찾지 않고 바로 가나다순
    if (gjAll()) { near.st = ''; near.run++; renderResults(); return; }
    const P = trk.pts[trk.pts.length - 1];
    if (P && Date.now() - P.t < 60000) { Object.assign(near, { lat: P.lat, lng: P.lng, acc: P.acc, t: P.t, st: '' }); renderResults(); return; }
    if (near.lat != null && Date.now() - near.t < 120000) { near.st = ''; renderResults(); return; }
    if (!navigator.geolocation) { near.st = '⚠ 이 기기에서는 위치를 쓸 수 없어요'; renderResults(); return; }
    near.st = 'load'; renderResults(); const run = ++near.run;
    const shown = () => run === near.run && $('#sheet').classList.contains('show');
    navigator.geolocation.getCurrentPosition(pos => {
      // 권한을 다시 허용했으면 계속 받기도 다시 시작
      if (trk.denied) { trk.denied = false; trkStart(); }
      trkPush(pos.coords);
      if (!shown()) return;
      const c = pos.coords; Object.assign(near, { lat: c.latitude, lng: c.longitude, acc: c.accuracy || 0, t: Date.now(), st: '' });
      renderResults();
    }, e => {
      if (!shown()) return;
      near.st = e.code === 1 ? '⚠ 위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '⚠ 위치를 못 찾았어요. 버튼을 다시 눌러 주세요';
      renderResults();
    }, { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
  }
  $('#nearBar').addEventListener('click', e => {
    const b = e.target.closest('[data-km]'); if (!b) return;
    if (cityBar()) { if (srCity.km !== +b.dataset.km) { srCity.km = +b.dataset.km; nearBarPaint(); $('#results').scrollTop = 0; renderResults(); } return; }
    nearPick(+b.dataset.km);
  });
  // ☑ 전국검색: 휴게소·충전소·CCTV 검색(이름·📍 내 주변 모두)을 전국으로. 기본은 꺼짐(정해 둔 경로 위만)
  //   앱을 켜 둔 동안만 기억 (다시 켜면 꺼짐)
  let srAll = false;
  $('#srAll').addEventListener('change', e => { srAll = e.target.checked; near.tab = ''; $('#results').scrollTop = 0; renderResults(); });
  const srWhere = () => srAll ? '전국' : '경로 위';
  // ---------- 🚗 가는 방향: 앱을 켜 둔 동안 위치를 쌓아 두고 상행·하행을 판단 ----------
  // pts 최근 10분 위치 { lat, lng, acc, t } / dir 'down'·'up' (at 판단한 시각, 10분 동안 씀) / road 노선
  // seg·mv 판단에 쓴 경로 구간과 그 위에서 움직인 쪽(+ 구간 끝 쪽) / vec·vecAt 마지막 1km 이상 움직인 방향 (지나친 곳 판단용)
  const trk = { pts: [], watch: null, denied: false, dir: null, road: '', at: 0, seg: null, mv: 0, vec: null, vecAt: 0 };
  const TRK_KEEP = 600000;
  function trkStart() {
    if (!navigator.geolocation || trk.watch != null || trk.denied || document.hidden || state.mode === 'bb') return; // 블박 중엔 쉼 (블박이 따로 GPS를 씀)
    trk.watch = navigator.geolocation.watchPosition(p => trkPush(p.coords), e => {
      // 권한을 거절하면 그만 받음 (📍 내 주변 버튼에서 다시 허용하면 다시 시작)
      if (e.code === 1) { trk.denied = true; trkStop(); }
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
  }
  function trkStop() { if (trk.watch != null) { navigator.geolocation.clearWatch(trk.watch); trk.watch = null; } }
  // 화면을 끄거나 다른 앱으로 가면 멈추고, 돌아오면 다시
  document.addEventListener('visibilitychange', () => document.hidden ? trkStop() : trkStart());
  // 경로(서울·인천·수원 ↔ 광주)의 구간들 (같은 구간은 한 번만)
  let trkSegList = null;
  const trkSegs = () => trkSegList || (trkSegList = [...new Set(EV_ROUTES.flatMap(r => r.segs))].filter(s => EV_ENDS[s.road]));
  function trkPush(c) {
    // 오차가 큰 위치는 버림
    if (!c || (c.accuracy || 0) > 150) return;
    const t = Date.now(), last = trk.pts[trk.pts.length - 1];
    // 너무 자주 오는 위치는 3초에 하나만
    if (last && t - last.t < 3000) return;
    const P = { lat: c.latitude, lng: c.longitude, acc: c.accuracy || 0, t };
    trk.pts.push(P);
    while (trk.pts.length && trk.pts[0].t < t - TRK_KEEP) trk.pts.shift();
    trkJudge();
    // 📍 내 주변 목록을 보는 중이면 500m 움직일 때마다 거리·지나친 곳을 새로
    if (near.km && near.lat != null && !near.st && !near.at && $('#sheet').classList.contains('show') && kmBetween(near.lat, near.lng, P.lat, P.lng) >= 0.5) {
      Object.assign(near, { lat: P.lat, lng: P.lng, acc: P.acc, t: P.t }); renderResultsSoon();
    }
    // 🧭 휴게소·충전소 따라가기
    flwTick();
  }
  // 지금 위치와 1km 이상 떨어진 가장 최근 위치를 비교: 두 점이 같은 경로 구간 위(약 1km 안)면 그 노선의 하행 끝 쪽으로 가는지로 판단
  //   (서 있거나 정체로 1km를 못 가면 판단하지 않음 → 마지막 판단을 10분 동안 씀)
  function trkJudge() {
    const pts = trk.pts, P = pts[pts.length - 1];
    // Q 1km 이상 떨어진 가장 최근 위치 (방향 판단) / Q3 3km 이상 (움직인 방향: 굽은 길에서 덜 흔들리게, 없으면 Q)
    let Q = null, Q3 = null;
    for (let i = pts.length - 2; i >= 0; i--) {
      const k = kmBetween(pts[i].lat, pts[i].lng, P.lat, P.lng);
      if (!Q && k >= 1) Q = pts[i];
      if (k >= 3) { Q3 = pts[i]; break; }
    }
    if (!Q) return;
    const V = Q3 || Q;
    trk.vec = [(P.lng - V.lng) * KX, P.lat - V.lat]; trk.vecAt = P.t;
    let best = null;
    for (const s of trkSegs()) {
      const a = placeOnPath(s.path, { x: P.lng, y: P.lat }), b = placeOnPath(s.path, { x: Q.lng, y: Q.lat });
      if (a.d > 0.01 || b.d > 0.01 || a.along < -EDGE || a.along > a.total + EDGE) continue;
      if (!best || a.d + b.d < best.sc) best = { sc: a.d + b.d, s, mv: a.along - b.along };
    }
    if (!best || Math.abs(best.mv) < 0.004) return;
    const d = segDirs(best.s); if (!d) return;
    Object.assign(trk, { dir: best.mv > 0 ? d.fwdAbs : d.fwdAbs === 'down' ? 'up' : 'down', road: best.s.road, at: P.t, seg: best.s, mv: best.mv });
  }
  const trkDir = () => trk.dir && Date.now() - trk.at < TRK_KEEP ? trk.dir : null;
  // 이 곳이 가는 쪽 앞에 있는지 (true 앞 / false 지나침 / null 모름). 300m 안쪽은 앞으로 침
  //   판단한 경로 구간 위에 있으면 구간을 따라 비교 (굽은 길도 맞게), 아니면 움직인 방향으로 비교
  function trkAhead(lat, lng) {
    if (!trk.vec || Date.now() - trk.vecAt > TRK_KEEP || near.lat == null) return null;
    const s = trk.seg;
    if (s && trkDir()) {
      const me = placeOnPath(s.path, { x: near.lng, y: near.lat }), it = placeOnPath(s.path, { x: lng, y: lat });
      const on = p => p.d < 0.02 && p.along >= -EDGE && p.along <= p.total + EDGE;
      if (on(me) && on(it)) return (it.along - me.along) * Math.sign(trk.mv) > -0.003;
    }
    const v = trk.vec, len = Math.hypot(v[0], v[1]) || 1;
    return (((lng - near.lng) * KX) * v[0] + (lat - near.lat) * v[1]) / len > -0.003;
  }
  // 가는 방향 탭(과 방향 모름 탭)에서만: 앞에 있는 곳 / 지나친 곳으로 나눔. pos(it) → [위도, 경도]
  function nearSplit(list, pos) {
    if (!trkDir() || (near.tab !== trkDir() && near.tab !== 'none')) return { ahead: list, passed: [] };
    const ahead = [], passed = [];
    for (const it of list) (trkAhead(...pos(it)) === false ? passed : ahead).push(it);
    return { ahead, passed };
  }
  const NEAR_PASSED = 5;
  const nearPassedHead = n => `<div class="near-sec">지나친 곳 ${n}곳${n > NEAR_PASSED ? ` <small>(가까운 ${NEAR_PASSED}곳만)</small>` : ''}</div>`;
  trkStart();
  // ---------- 🧭 따라가기 (휴게소·충전소 경로 목록) ----------
  //   쌓아 둔 GPS로 경로 위 내 위치를 찾아 지나친 곳은 아래로 빼고, 다른 경로·방향으로 달리면 그 경로로 바꿈
  //   on 켜고 끄기 (기억, 기본 켜짐) / until 직접 드래그하거나 경로를 고르면 30초 멈춤 / cur 마지막으로 찾은 내 위치 { r, dir, pos, road }
  //   st 'on' 따라가는 중 · 'wait' 아직 모름 · 'off' 경로 밖 · 'denied' 위치 권한 없음
  //   dir·dirAt 경로를 따라 움직인 쪽 ('down' 출발지→광주, 'up' 광주→출발지), 30분 동안 기억 (휴게소에 서 있어도 그대로)
  //   key 마지막으로 그린 상태 / first 맨 위 카드 (바뀌면 맨 위로 올림) / showPassed 지나친 곳 펼침
  const flw = { on: store.str('ui.follow', '1') !== '0', until: 0, cur: null, st: '', dir: null, dirAt: 0, key: '', first: null, showPassed: false, timer: null };
  // FLW_NEAR 경로선에서 약 3km 안이면 경로 위 (경로선은 IC·JC를 이은 선이라 실제 도로와 조금 떨어짐)
  // FLW_PASS 약 500m 넘게 지나면 지나친 곳 (휴게소에 들어가 서 있는 동안은 그대로 앞에)
  const FLW_PAUSE = 30000, FLW_NEAR = 0.03, FLW_PASS = 0.005, FLW_DIR_KEEP = 1800000;
  const flwScreen = () => (state.mode === 'food' && !food.favView) || (state.mode === 'ev' && !isEvFavView());
  const flwPaused = () => Date.now() < flw.until;
  const flwLive = () => flw.on && flwScreen() && !flwPaused();
  // 이 경로 위 위치: 경로 출발지에서의 거리 pos (경로선 밖이면 null)
  function flwPlace(r, lat, lng) {
    const offs = routeOffsets(r); let best = null;
    r.segs.forEach((s, i) => {
      const p = placeOnPath(s.path, { x: lng, y: lat });
      if (p.d > FLW_NEAR || p.along < -EDGE || p.along > p.total + EDGE) return;
      if (!best || p.d < best.d) best = { d: p.d, pos: offs[i] + p.along, road: s.road };
    });
    return best;
  }
  // 지금 위치가 어느 경로의 어디인지
  //   지금 고른 경로 위면 그대로 (여러 경로가 같은 길을 지남), 아니면 같은 출발지 경로 먼저
  //   다른 경로로 바꾸는 건 시속 30km 넘게 달려서 가는 쪽을 알 때만 (시내·정체·휴게소에서는 그대로)
  function flwLocate() {
    if (trk.denied) return { st: 'denied' };
    const pts = trk.pts, P = pts[pts.length - 1];
    if (!P || Date.now() - P.t > 60000) return { st: 'wait' };
    let Q = null;
    for (let i = pts.length - 2; i >= 0; i--) if (kmBetween(pts[i].lat, pts[i].lng, P.lat, P.lng) >= 1) { Q = pts[i]; break; }
    const fast = Q && kmBetween(Q.lat, Q.lng, P.lat, P.lng) / ((P.t - Q.t) / 3600000) >= 30;
    const cands = [];
    for (const r of EV_ROUTES) {
      const a = flwPlace(r, P.lat, P.lng); if (!a) continue;
      const b = fast ? flwPlace(r, Q.lat, Q.lng) : null, mv = b ? a.pos - b.pos : 0;
      cands.push({ r, a, dir: Math.abs(mv) >= 0.004 ? (mv > 0 ? 'down' : 'up') : null });
    }
    if (!cands.length) return { st: 'off' };
    // 거의 같은 거리(500m 안)의 경로들 중에서: 지금 경로 → 같은 출발지 → 나머지 (나란히 가는 다른 고속도로와 헷갈리지 않게)
    const bestD = Math.min(...cands.map(c => c.a.d)), ok = cands.filter(c => c.a.d <= bestD + 0.005);
    const cur = foodRoute(), o = foodOrigin();
    const pick = ok.find(c => c.r === cur) || ok.find(c => c.r.from === o && c.dir) || ok.find(c => c.dir);
    if (!pick) return { st: 'wait' };
    if (pick.dir) { flw.dir = pick.dir; flw.dirAt = P.t; }
    else if (!flw.dir || P.t - flw.dirAt > FLW_DIR_KEEP) return { st: 'wait' };
    return { st: 'on', r: pick.r, dir: pick.dir || flw.dir, pos: pick.a.pos, road: pick.a.road };
  }
  // 내 위치를 새로 찾고, 다른 경로·방향이면 휴게소·충전소 화면 경로를 바꿈 (바꿨으면 true)
  //   GPS가 잠깐 끊기면(터널 등) 마지막 위치 그대로
  function flwUpdate() {
    const f = flwLocate(); flw.st = f.st;
    if (f.st === 'on') flw.cur = f; else if (f.st === 'off' || f.st === 'denied') flw.cur = null;
    if (f.st !== 'on' || (f.r === foodRoute() && f.dir === foodDir())) return false;
    food.trip = `${f.r.from}|${f.dir}`; food.lastRoute[f.r.from] = f.r.id; food.favView = false;
    tripShare(false); food.open.clear();
    return true;
  }
  // 목록 카드를 앞 / 지나친 곳으로 나눔 (지나친 곳은 가까운 순서). 따라가는 중이 아니면 null
  //   cards[].pos 경로 출발지에서의 거리, id(card) 카드 이름표
  function flwSplit(cards, r, dir, id) {
    const c = flw.cur;
    if (!flw.on || !c || c.r !== r || c.dir !== dir) { flw.first = null; return null; }
    const sg = dir === 'down' ? 1 : -1, ahead = [], passed = [];
    // 앞에 있는 곳만 남은 거리 (경로선 위 거리, 1 = 약 111km)
    for (const x of cards) { const k = (x.pos - c.pos) * sg; if (k > -FLW_PASS) ahead.push({ ...x, flwKm: Math.max(0, k) * 111 }); else passed.push(x); }
    passed.reverse();
    flw.first = ahead.length ? id(ahead[0]) : '';
    return { ahead, passed };
  }
  const flwKmHtml = km => `<span class="near-km">앞 ${kmText(km)}</span>`;
  const flwKmPut = (html, km) => km == null ? html : html.replace('<div class="side">', '<div class="side">' + flwKmHtml(km));
  const flwPassedHtml = n => `<button type="button" class="flw-passed" data-flwpassed>지나친 곳 ${n}곳 ${flw.showPassed ? '접기 ▲' : '보기 ▼'}</button>`;
  const flwRepaint = () => { if (state.mode === 'food') foodPaint(); else if (state.mode === 'ev') evPaint(); };
  // 새 위치가 올 때마다 (3초에 한 번): 경로가 바뀌면 화면을 다시 열고, 500m 움직일 때마다 거리·지나친 곳을 새로
  //   맨 위 카드가 바뀌면(휴게소를 지나침) 목록 맨 위로
  function flwTick() {
    if (!flwLive() || document.hidden) { flwInfoPaint(); return; }
    if (flwUpdate()) { flw.key = ''; if (state.mode === 'food') foodOpen(); else evOpen(); window.scrollTo(0, 0); return; }
    const c = flw.cur, key = c ? `${c.r.id}|${c.dir}|${Math.round(c.pos * 111 / 0.5)}` : flw.st;
    if (key === flw.key) { flwInfoPaint(); return; }
    const was = flw.first;
    flw.key = key; flwRepaint(); flwInfoPaint();
    if (flw.first !== was && was != null) window.scrollTo(0, 0);
  }
  const flwBtnHtml = () => {
    const p = flw.on && flwPaused();
    return `<button type="button" class="flw-btn ${flw.on ? 'fon' : ''} ${p ? 'paused' : ''}" data-flw title="따라가기 켜기·끄기">${!flw.on ? '🧭 꺼짐' : p ? '⏸ 잠시 멈춤' : '🧭 따라가기 중'}</button>`;
  };
  // 탭 옆 버튼 (따라가기 중 · 잠시 멈춤 · 꺼짐). 그 아래 한 줄 안내는 뺌 (버튼으로 충분)
  function flwInfoPaint() {
    const b = $('#subSeg [data-flw]'); if (b) b.outerHTML = flwBtnHtml();
    $('#flwInfo').hidden = true;
  }
  // 직접 드래그하거나 경로를 고르면 30초 멈춤 (1초마다 남은 시간, 끝나면 다시 따라감)
  function flwPause() {
    if (!flw.on || !flwScreen()) return;
    flw.until = Date.now() + FLW_PAUSE; flwInfoPaint();
    if (!flw.timer) flw.timer = setInterval(() => {
      if (flwPaused()) { flwInfoPaint(); return; }
      clearInterval(flw.timer); flw.timer = null; flw.key = ''; flwTick();
    }, 1000);
  }
  function flwResume() { flw.until = 0; if (flw.timer) { clearInterval(flw.timer); flw.timer = null; } flw.key = ''; flwTick(); }
  // 🧭 버튼: 켜짐 → 끔 / 꺼짐 → 켬 / 멈춘 동안 → 바로 다시 따라감
  function flwToggle() {
    if (flw.on && flwPaused()) { flwResume(); return; }
    flw.on = !flw.on; store.set('ui.follow', flw.on ? '1' : '0');
    if (flw.on) flwResume();
    else { flw.until = 0; flwRepaint(); flwInfoPaint(); }
  }
  // 🧭 버튼 줄과 검색 창 안에서 움직인 건 빼고
  const flwDrag = e => { if (!(e.target && e.target.closest && e.target.closest('#subSeg, #sheet'))) flwPause(); };
  window.addEventListener('touchmove', flwDrag, { passive: true });
  window.addEventListener('wheel', flwDrag, { passive: true });
  // 경로·방향 칩을 직접 누름 (그 칩 처리보다 먼저)
  ['#foodTrips', '#foodRoutes', '#evTrips', '#evRoutes'].forEach(s => $(s).addEventListener('click', e => {
    if (e.target.closest('[data-ftrip], [data-froute], [data-trip], [data-route]')) flwPause();
  }, true));
  document.addEventListener('click', e => { if (e.target.closest('[data-flwpassed]')) { flw.showPassed = !flw.showPassed; flwRepaint(); } });
  // 도로공사 노선 이름 → 방향 표의 노선 ('경부선' → '경부', '호남지선' → '호남지선')
  //   괄호 구간 이름은 뺌 ('서부내륙선(평택부여)' → '서부내륙'), 당진청주선은 당진영덕선의 한 구간
  const NEAR_ALIAS = { '당진청주': '당진영덕', '당진대전': '당진영덕', '청주영덕': '당진영덕' };
  const nearKey = road => {
    const r = String(road || '').replace(/\s/g, '').replace(/[(（][^)）]*[)）]/g, ''), k = roadKeyOf(r);
    return [NEAR_ALIAS[k], roadOfHint(k), roadOfHint(r)].find(x => x && EV_ENDS[x]) || '';
  };
  const nearEnds = road => EV_ENDS[nearKey(road)] || null;
  // 📍 내 주변은 앱에 정해 둔 경로(서울·인천·수원 ↔ 광주) 위에 있는 곳만: 경로 밖이면 null, 경로 위면 방향
  // 휴게소: 휴게소 화면 경로 목록에 나오는 곳 (하행·상행 목록 중 한쪽에만 있으면 그 방향, 양쪽이면 이름으로)
  //   지도 자료의 휴게소(도로공사 자료에 없는 민자 등)는 모두 경로 위라서 그 방향 그대로
  let nearDirMemo = { rests: null, m: null };
  function nearFoodRoute(rest) {
    if (rest.priv) return rest.priv.dir;
    if (nearDirMemo.rests !== food.rests) {
      const m = new Map();
      for (const r of EV_ROUTES) for (const d of ['down', 'up']) for (const c of foodCardsFor(r, d)) { const x = m.get(c.rest.code); m.set(c.rest.code, x && x !== d ? 'none' : d); }
      nearDirMemo = { rests: food.rests, m };
    }
    const r = nearDirMemo.m.get(rest.code); if (!r) return null;
    // 방향 이름을 모르는 노선은 이름으로 짐작하지 않음 ('?'는 표에 없는 노선)
    return r !== 'none' ? r : absDirOf(rest.name, nearKey(rest.road) || '?');
  }
  // 충전소: 충전소 화면 경로 목록에 같은 휴게소(2km 안)가 있는 곳. 방향은 이름으로, 모르면 경로 목록에서 (양쪽이면 모름)
  function nearEvRoute(c) {
    let best = null, bd = 0.02 ** 2;
    for (const m of mapEvCards()) { if (m.bk !== c.bk) continue; const d = sq([m.lat, m.lng], [c.lat, c.lng]); if (d < bd) { bd = d; best = m; } }
    if (!best) return null;
    return c.abs !== 'none' ? c.abs : best.dirs.size === 1 ? [...best.dirs][0] : 'none';
  }
  // CCTV 방향: 카메라는 양쪽 차로를 다 비춤 → 내 위치에서 그 노선의 하행 끝(부산·광주·목포 쪽)으로 가는 쪽에 있으면 하행, 반대면 상행
  function nearCamDir(cam) {
    const t = (cam.name || '').replace(/\s/g, '');
    if (/상행/.test(t)) return 'up'; if (/하행/.test(t)) return 'down';
    const e = nearEnds(splitName(cam.name).road); if (!e) return 'none';
    return sq([cam.y, cam.x], e[3]) < sq([near.lat, near.lng], e[3]) ? 'down' : 'up';
  }
  // items [{ d 거리, dir }] → { down, up, none } 가까운 순서
  //   처음 고른 탭: 🚗 가는 방향을 알면 그 방향, 모르면 하행 (하행이 없고 상행만 있으면 상행)
  function nearGroups(items) {
    const g = { down: [], up: [], none: [] };
    for (const it of items) g[it.dir].push(it);
    for (const k in g) g[k].sort((a, b) => a.d - b.d);
    if (!near.tab || (near.tab === 'none' && !g.none.length)) near.tab = trkDir() || (g.down.length || !g.up.length ? 'down' : 'up');
    // 목록을 보는 중에 가는 방향이 바뀌거나 새로 알게 되면 그 탭으로 (직접 탭을 누른 뒤에는 그대로)
    else if (!near.tabUser && trkDir()) near.tab = trkDir();
    return g;
  }
  function nearHead(g, what) {
    const my = trkDir();
    const b = (k, label) => `<button class="${near.tab === k ? 'on' : ''}" data-ntab="${k}">${my === k ? '🚗 ' : ''}${label}<span class="n ${g[k].length ? '' : 'zero'}">${g[k].length}</span></button>`;
    const all = g.down.length + g.up.length + g.none.length;
    const go = my ? `🚗 지금 <b>${my === 'down' ? '하행' : '상행'}</b> 중 · ${esc(roadName(trk.road))}`
      : trk.denied ? '🚗 위치 권한이 없어 가는 방향을 몰라요' : '🚗 가는 방향은 아직 몰라요 <span class="muted">(1km쯤 달리면 알아요)</span>';
    return `<div class="near-info">📍 내 위치 반경 <b>${near.km}km</b> · ${srWhere()} ${what} ${all}${what === 'CCTV' ? '개' : '곳'} <span class="muted">· 직선거리${near.acc > 300 ? ` · GPS 오차 약 ${Math.round(near.acc)}m` : ''}</span><div class="near-go">${go}</div></div>`
      + `<div class="dirseg near-tabs">${b('down', '하행')}${b('up', '상행')}${g.none.length ? b('none', '방향 모름') : ''}</div>`;
  }
  const nearMore = (total, max) => total > max ? `<div class="hint">가까운 ${max}${max === NEAR_ROWS ? '개' : '곳'}까지만 보여요 (이 방향 ${total}${max === NEAR_ROWS ? '개' : '곳'}). 반경을 줄이거나 검색어를 넣어 보세요</div>` : '';
  const nearEmpty = q => `<div class="hint">${q ? `"${esc(q)}" — ` : ''}이 방향에는 반경 ${near.km}km 안${srAll ? '에' : ' 경로 위에'} 없어요</div>`;
  // 이름 검색 결과가 없을 때: 경로 위에는 없지만 전국에는 있으면 알려 줌
  const srNone = (q, wide) => `<div class="hint">"${esc(q)}" ${!srAll && wide ? `— 경로 위에는 없어요.<br>☑ <b>전국검색</b>을 켜면 ${wide}${sheetMode === 'food' || sheetMode === 'ev' ? '곳' : '개'} 나와요` : '검색 결과가 없어요'}</div>`;
  // 카드 오른쪽(노선 이름 위)에 거리
  // 🎤 내 주변 도심 충전소 카드 (srCity = { lat, lng, km }). 검색 창을 열거나 📍 20·30·50km를 누르면 꺼짐
  let srCity = null; const srCityAsked = new Set(), SRCITY_MAX = 15, SRCITY_KMS = [10, 20, 30];
  // 카드마다 충전기 상태 받기 (3분 안에 받은 것·이번에 이미 물어본 것은 빼고) → 받는 대로 다시 그림
  function srCityLoad(sts) {
    for (const st of sts) {
      const v = evc.live.get(st.id);
      if ((v && Date.now() - v.t < EVC_LIVE_TTL) || srCityAsked.has(st.id)) continue;
      srCityAsked.add(st.id);
      evcFetch(st).catch(() => {}).then(() => { if (srCity && sheetMode === 'ev' && $('#sheet').classList.contains('show')) renderResultsSoon(); });
    }
  }
  const withKm = (html, d) => html.replace('<div class="side">', `<div class="side"><span class="near-km">${kmText(d)}</span>`);
  // 충전소 검색 카드들 지역의 충전기 자료가 없으면 받고 다시 그림
  //   (못 받은 지역은 이 검색 창에서 한 번만 다시 시도. 그다음은 카드 ↻로)
  function evSearchLoad(cards) {
    const need = evZonesOf(cards).filter(z => !ev.regions[z] && !searchZAsked.has(z));
    need.forEach(z => searchZAsked.add(z));
    //   검색어를 더 쳐도 받기는 끝까지 (끝나면 그때 보이는 결과를 다시 그림)
    if (need.length) Promise.allSettled(need.map(z => evLoadRegion(z).then(() => { delete ev.regionErr[z]; }, err => { if (!isAbort(err)) ev.regionErr[z] = err.message; throw err; })))
      .then(() => { if (sheetMode === 'ev' && $('#sheet').classList.contains('show')) renderResultsSoon(); });
  }
  async function renderResultsRun() {
    const { n, signal } = begin('search');
    const box = $('#results');
    const q = $('#q').value.trim().toLowerCase();
    // 광주시내 '전체'는 내 위치 없이 바로 가나다순
    const allList = gjAll();
    // 📍 내 주변: 위치를 찾는 중이거나 못 찾았으면 그 안내만
    if (near.km && !allList && (near.st || near.lat == null)) { box.innerHTML = `<div class="hint">${near.st.startsWith('⚠') ? esc(near.st) : '📍 내 위치 찾는 중…'}</div>`; return; }
    if (sheetMode === 'food') {
      // 휴게소 즐겨찾기: 이름·노선으로 찾기 (기본은 경로 위, ☑ 전국검색이면 도로공사 휴게소 전체)
      if (!food.rests) {
        box.innerHTML = `<div class="hint">휴게소 목록 불러오는 중…</div>`;
        try { await foodLoadRests(signal); }
        catch (e) { if (isAbort(e) || !current('search', n)) return; box.innerHTML = `<div class="hint">⚠ ${esc(e.message)}</div>`; return; }
        if (!current('search', n)) return;
      }
      const ex = food.rests.filter(r => /휴게소/.test(r.name));
      // 도로공사 자료에 없는 휴게소(민자 포함): 지도에 있는 휴게소 중 도로공사 휴게소와 짝이 없는 곳. 방향별로 따로
      const seen = new Set(), priv = [];
      for (const o of mapRests()) if (o.kind === 'r' && !restFood(o)) { const r = privRest(o); if (!seen.has(r.code)) { seen.add(r.code); priv.push(r); } }
      foodSearchPriv = priv;
      const wide = ex.concat(priv);
      // 전국검색을 끄면 정해 둔 경로 위 휴게소만
      const all = srAll ? wide : wide.filter(r => nearFoodRoute(r));
      if (!q && !near.km) { box.innerHTML = `<div class="hint">${srAll ? '전국 고속도로' : '경로 위'} 휴게소 ${all.length}곳 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>안성</b>, <b>정읍</b>, <b>호남선</b><br><br><span class="muted">${srAll ? '' : '다른 지역 휴게소는 ☑ 전국검색을 켜 주세요.<br>'}도로공사 자료에 없는 휴게소(민자 구간 등)는 '정보 제공 안 함'으로 나와요.</span></div>`; return; }
      const words = q ? q.split(/\s+/) : [];
      const text = r => (r.name + ' ' + r.road + (r.priv ? ' ' + roadName(r.road) : '')).toLowerCase();
      const match = r => { const t = text(r); return words.every(w => t.includes(w)); };
      if (near.km) {
        // 방향: 경로 위면 경로 목록 기준, 전국검색으로 나온 경로 밖 휴게소는 이름으로 (모르면 방향 모름)
        const dirOf = r => nearFoodRoute(r) || absDirOf(r.name, nearKey(r.road) || '?');
        const g = nearGroups(all.filter(match).map(r => ({ r, d: kmBetween(near.lat, near.lng, r.y, r.x) })).filter(it => it.d <= near.km).map(it => ({ ...it, dir: dirOf(it.r) })));
        const list = g[near.tab], sp = nearSplit(list, it => [it.r.y, it.r.x]);
        const toCard = (it, i) => ({ rest: it.r, pos: i, road: it.r.priv ? it.r.road : roadKeyOf(it.r.road), d: it.d });
        const front = sp.ahead.slice(0, NEAR_CARDS).map(toCard), back = sp.passed.slice(0, NEAR_PASSED).map(toCard);
        searchFoodCards = front.concat(back);
        const keep = [food.q, food.filter]; food.q = ''; food.filter = 'all';
        const html = cs => cs.map((c, k) => withKm(foodCardHtml(c, k), c.d)).join('');
        try {
          box.innerHTML = nearHead(g, '휴게소') + (!list.length ? nearEmpty(q)
            : (front.length ? `<div class="sr-cards">${html(front)}</div>` + nearMore(sp.ahead.length, NEAR_CARDS) : '<div class="hint">앞쪽에는 반경 안에 없어요</div>')
            + (back.length ? nearPassedHead(sp.passed.length) + `<div class="sr-cards near-passed">${html(back)}</div>` : ''));
        }
        finally { [food.q, food.filter] = keep; }
        if (!searchFacAsked) { searchFacAsked = true; foodLoadFac().then(() => { if (sheetMode === 'food' && $('#sheet').classList.contains('show')) renderResultsSoon(); }); }
        return;
      }
      const rows = all.filter(match).sort((a, b) => a.name.localeCompare(b.name, 'ko') || (a.priv ? a.priv.dir : '').localeCompare(b.priv ? b.priv.dir : ''));
      if (!rows.length) { box.innerHTML = srNone(q, wide.filter(match).length); return; }
      // 휴게소 화면과 같은 카드로 (편의시설·🍴 메뉴 보기·☆). 많으면 20곳까지만
      searchFoodCards = rows.slice(0, SEARCH_CARDS).map((r, i) => ({ rest: r, pos: i, road: r.priv ? r.road : roadKeyOf(r.road) }));
      // 휴게소 화면의 맛집 거르기·음식 검색과 상관없이: 메뉴는 🍴 메뉴 보기를 누른 카드만
      const keep = [food.q, food.filter]; food.q = ''; food.filter = 'all';
      try { box.innerHTML = `<div class="sr-cards">${searchFoodCards.map((c, k) => foodCardHtml(c, k)).join('')}</div>` + searchMore(rows.length); }
      finally { [food.q, food.filter] = keep; }
      // 편의시설 자료가 아직 없으면 받고 다시 그림 (한 번만)
      if (!searchFacAsked) { searchFacAsked = true; foodLoadFac().then(() => { if (sheetMode === 'food' && $('#sheet').classList.contains('show')) renderResultsSoon(); }); }
      return;
    }
    if (sheetMode === 'ev') {
      if (!ev.key) { box.innerHTML = `<div class="hint">⚠ 전기차충전 인증키 오류예요.</div>`; return; }
      // 🎤 '내 주변 충전소' (고속도로가 아닐 때): 내 위치 10km 안 도심 급속 충전소 카드, 가까운 순 (검색어를 치면 이름·주소로 거름)
      if (srCity) {
        const words = q ? q.split(/\s+/) : [];
        const hits = (mapEvCity() || []).map(st => ({ st, d: kmBetween(srCity.lat, srCity.lng, st.lat, st.lng) }))
          .filter(it => it.d <= srCity.km && words.every(w => `${it.st.name} ${it.st.addr}`.toLowerCase().includes(w))).sort((a, b) => a.d - b.d);
        const cards = searchEvCards = hits.slice(0, SRCITY_MAX).map(it => ({ ...evcCard(it.st), d: it.d }));
        // 반경 [10km][20km][30km]는 위 고정 줄 (처음 10km, 🎤로 거리를 말하면 그 거리)
        nearBarSet();
        box.innerHTML = `<div class="near-info">📍 ${srCity.at ? esc(srCity.at) : '내 위치'} 반경 <b>${srCity.km}km</b> · 도심 급속 충전소 ${hits.length}곳 <span class="muted">· 가까운 순 · 직선거리</span></div>`
          + (cards.length ? `<div class="sr-cards">${cards.map(c => withKm(restCardHtml(c, null), c.d)).join('')}</div>` + (hits.length > SRCITY_MAX ? `<div class="hint">가까운 ${SRCITY_MAX}곳까지만 보여요</div>` : '')
            : `<div class="hint">${q ? `"${esc(q)}" — ` : ''}반경 ${srCity.km}km 안에 도심 급속 충전소가 없어요</div>`);
        srCityLoad(hits.slice(0, SRCITY_MAX).map(it => it.st));
        return;
      }
      const wide = allCards();
      // 전국검색을 끄면 정해 둔 경로 위 충전소만
      evSearchCards = srAll ? wide : wide.filter(c => nearEvRoute(c));
      if (!q && !near.km) { box.innerHTML = `<div class="hint">${srAll ? '전국 고속도로' : '경로 위'} 휴게소 충전소 ${evSearchCards.length}곳 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>안성</b>, <b>행담도</b>, <b>백양사</b>${srAll ? '' : '<br><br><span class="muted">다른 지역 충전소는 ☑ 전국검색을 켜 주세요.</span>'}</div>`; return; }
      const words = q ? q.split(/\s+/) : [];
      const match = c => { const t = (c.base + ' ' + c.dir + ' ' + (c.road || '') + ' ' + c.stations.map(s => s.name).join(' ')).toLowerCase(); return words.every(w => t.includes(w)); };
      if (near.km) {
        // 방향: 경로 위면 경로 목록 기준, 경로 밖은 이름으로 (모르면 방향 모름)
        const dirOf = c => nearEvRoute(c) || c.abs || 'none';
        const g = nearGroups(evSearchCards.filter(match).map(c => ({ c, d: kmBetween(near.lat, near.lng, c.lat, c.lng) })).filter(it => it.d <= near.km).map(it => ({ ...it, dir: dirOf(it.c) })));
        const list = g[near.tab], sp = nearSplit(list, it => [it.c.lat, it.c.lng]);
        const toCard = it => ({ ...it.c, fav: true, d: it.d });
        const front = sp.ahead.slice(0, NEAR_CARDS).map(toCard), back = sp.passed.slice(0, NEAR_PASSED).map(toCard);
        const cards = searchEvCards = front.concat(back);
        const html = cs => cs.map(c => withKm(restCardHtml(c, null), c.d)).join('');
        box.innerHTML = nearHead(g, '충전소') + (!list.length ? nearEmpty(q)
          : (front.length ? `<div class="sr-cards">${html(front)}</div>` + nearMore(sp.ahead.length, NEAR_CARDS) : '<div class="hint">앞쪽에는 반경 안에 없어요</div>')
          + (back.length ? nearPassedHead(sp.passed.length) + `<div class="sr-cards near-passed">${html(back)}</div>` : ''));
        evSearchLoad(cards);
        return;
      }
      const rows = evSearchCards.filter(match)
        .sort((a, b) => a.base.localeCompare(b.base, 'ko') || a.abs.localeCompare(b.abs));
      if (!rows.length) { box.innerHTML = srNone(q, wide.filter(match).length); return; }
      // 전기차 화면과 같은 카드로 (출력별 사용 가능 대수·↻·☆). 많으면 20곳까지만
      //   방향 표시는 즐겨찾기 카드처럼 (검색은 노선과 상관없어서 상행·하행을 꼭 보여 줌)
      const cards = rows.slice(0, SEARCH_CARDS).map(c => ({ ...c, fav: true }));
      searchEvCards = cards;
      box.innerHTML = `<div class="sr-cards">${cards.map(c => restCardHtml(c, null)).join('')}</div>` + searchMore(rows.length);
      evSearchLoad(cards);
      return;
    }
    const type = state.searchType;
    // 고속도로: 전국검색을 끄면 정해 둔 경로 위 CCTV만 (지도에 나오는 경로선 약 600m 안)
    // 국도는 정해 둔 경로가 없어서 늘 전국, 광주시내(광주교통정보센터)는 늘 광주 시내 CCTV 전체
    if (!indexList(type)) {
      box.innerHTML = `<div class="hint">목록 불러오는 중…</div>`;
      try { await loadIndex(type, { signal }); }
      catch (e) { if (isAbort(e) || !current('search', n)) return; box.innerHTML = `<div class="hint">⚠ ${esc(e.message)}</div>`; return; }
      if (!current('search', n)) return;
    }
    const wide = indexList(type);
    const gjType = type === 'gj';
    const onRoute = type === 'ex' && !srAll ? new Set((mapCams() || []).map(c => c.id)) : null;
    const all = onRoute ? wide.filter(c => onRoute.has(c.id)) : wide;
    if (!q && !near.km) {
      box.innerHTML = type === 'all'
        ? `<div class="hint">고속도로 · 국도 · 광주시내 CCTV <b>전체</b> ${all.length.toLocaleString()}개 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>풍암</b>, <b>서광주</b>, <b>너릿재</b><br><br><span class="muted">줄마다 고속 · 국도 · 시내 표시가 있어요</span></div>`
        : gjType
        ?`<div class="hint">광주 시내 CCTV ${all.length.toLocaleString()}개 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>효덕</b>, <b>풍암</b>, <b>제2순환도로</b><br><br><span class="muted">영상: ${GJ_SRC}</span></div>`
        : type === 'its'
        ? `<div class="hint">전국 국도 CCTV ${all.length.toLocaleString()}개 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>너릿재</b>, <b>터널</b>, <b>교차로</b></div>`
        : `<div class="hint">${srAll ? '전국 고속도로' : '경로 위 고속도로'} CCTV ${all.length.toLocaleString()}개 중에서<br>이름으로 검색하거나 📍 내 주변을 눌러 보세요.<br><br>예: <b>판교</b>, <b>호남선 산월</b>, <b>터널</b>${srAll ? '' : '<br><br><span class="muted">다른 지역 고속도로 CCTV는 ☑ 전국검색을 켜 주세요.<br>국도 CCTV는 위 국도 탭에서 찾아요.</span>'}</div>`;
      return;
    }
    const words = q ? q.split(/\s+/) : [];
    const match = c => { const nm = (c.name || '').toLowerCase(); return words.every(w => nm.includes(w)); };
    // CCTV 한 줄 (d: 내 주변이면 거리)
    const camRow = (c, d) => {
      const nm = splitName(c.name), on = inTarget(c.id);
      return `<div class="row ${on ? 'on' : ''}" data-id="${esc(c.id)}"><div class="title"><div class="place">${esc(nm.place)}</div>${nm.road || type === 'all' ? `<div class="road">${type === 'all' ? `<span class="cam-t t-${esc(c.type)}">${SR_TS[c.type] || ''}</span>` : ''}${esc(nm.road || '')}</div>` : ''}</div>
        ${d != null ? `<span class="near-km">${kmText(d)}</span>` : ''}<button type="button" class="check" data-camtog title="${sheetMode === 'star' ? '즐겨찾기' : sheetMode === 'pick' ? '이것으로 고르기' : '메뉴에 넣기·빼기'}">${sheetMode === 'star' ? (on ? '★' : '☆') : '✓'}</button></div>`;
    };
    // 광주시내·국도: 방향 탭 없이 가까운 순 한 목록 (광주시내는 124개라 다 보여 줌)
    if (allList) {
      const list = all.filter(match).sort((a, b) => splitName(a.name).place.localeCompare(splitName(b.name).place, 'ko'));
      const head = `<div class="near-info">광주 시내 CCTV <b>전체</b> ${list.length}개 <span class="muted">· 가나다순</span></div>`;
      srPut(head + (list.length ? list.map(c => camRow(c)).join('') : `<div class="hint">"${esc(q)}" 광주 시내 CCTV가 없어요</div>`));
      return;
    }
    if (near.km && nearFlat()) {
      const list = all.filter(match).map(c => ({ c, d: kmBetween(near.lat, near.lng, c.y, c.x) })).filter(it => it.d <= near.km).sort((a, b) => a.d - b.d);
      const max = gjType ? list.length : NEAR_ROWS, what = gjType ? '광주 시내' : type === 'all' ? '전체' : '국도';
      const head = `<div class="near-info">📍 ${near.at ? esc(near.at) : '내 위치'}${near.km === NEAR_ALL ? '에서' : ` 반경 <b>${near.km}km</b> ·`} ${what} CCTV ${list.length}개 <span class="muted">· 가까운 순 · 직선거리${!near.at && near.acc > 300 ? ` · GPS 오차 약 ${Math.round(near.acc)}m` : ''}</span></div>`;
      const more = list.length > max ? `<div class="hint">가까운 ${max}개까지만 보여요 (${list.length}개). 반경을 줄이거나 검색어를 넣어 보세요</div>` : '';
      const none = `<div class="hint">${q ? `"${esc(q)}" — ` : ''}반경 ${near.km}km 안에 ${what} CCTV가 없어요</div>`;
      srPut(head + (list.length ? list.slice(0, max).map(it => camRow(it.c, it.d)).join('') + more : none));
      return;
    }
    if (near.km) {
      const g = nearGroups(all.filter(match).map(c => ({ c, d: kmBetween(near.lat, near.lng, c.y, c.x) })).filter(it => it.d <= near.km).map(it => ({ ...it, dir: nearCamDir(it.c) })));
      const list = g[near.tab];
      srPut(nearHead(g, 'CCTV') + (list.length ? list.slice(0, NEAR_ROWS).map(it => camRow(it.c, it.d)).join('') + nearMore(list.length, NEAR_ROWS) : nearEmpty(q)));
      return;
    }
    const rows = all.filter(match).sort(type === 'all' ? (a, b) => splitName(a.name).place.localeCompare(splitName(b.name).place, 'ko') : (a, b) => (a.name || '').localeCompare(b.name || '', 'ko'));
    // 전국 목록에도 없으면: 저장해 둔 목록이 10분 넘었으면 한 번 새로 받아 다시 찾음 (ITS가 잠깐 빠뜨렸던 목록일 수 있음)
    if (!rows.length && q && !gjType && !wide.some(match) && state.index[type] && Date.now() - state.index[type].t > 10 * 60 * 1000) {
      box.innerHTML = `<div class="hint">목록을 새로 받는 중…</div>`;
      try { await loadIndex(type, { force: true, signal }); } catch (e) { if (isAbort(e) || !current('search', n)) return; }
      if (!current('search', n)) return;
      if (Date.now() - state.index[type].t < 60 * 1000) return renderResultsRun();
    }
    if (!rows.length) { box.innerHTML = srNone(q, wide.filter(match).length); return; }
    srPut(rows.slice(0, 80).map(c => camRow(c)).join('') + (rows.length > 80 ? `<div class="hint">결과가 많아요 — 검색어를 더 입력해 보세요 (${rows.length}개)</div>` : ''));
  }
  // 목록을 다시 그린 뒤 영상 칸이 없어졌으면(검색어를 바꿔 그 CCTV가 빠짐 등) 재생도 멈춤
  async function renderResults() {
    try { await renderResultsRun(); }
    finally { if (srPlay.id && !$('#results .sr-play')) srStop(); srAutoPlay(); }
  }
  // CCTV 검색 결과를 바로 재생 ("서광주" · 🎤 "광주영업소 CCTV")
  //   결과가 하나뿐이면 그것 / 여러 개면 이름이 똑같은 것 (광주영업소 ≠ 동광주영업소, 띄어쓰기·대소문자 무시)
  //   🎤로 찾았으면 똑같은 이름이 없어도 가장 비슷한 것 (쳐서 찾는 중에는 글자마다 영상이 바뀌지 않게 똑같은 이름만)
  //   같은 검색어·같은 CCTV는 한 번만 (✕로 접은 뒤 목록을 다시 그려도 또 켜지 않음)
  let srAuto = '', srVoiceQ = '', srProbe = false;
  const srNorm = s => String(s || '').toLowerCase().replace(/\s+|cctv|씨씨티비/g, '');
  // 비슷한 정도: 이름이 똑같음 > 이름으로 시작 > 이름 안에 들어 있음(앞쪽일수록) > 말한 것 안에 이름이 들어 있음. 길이가 비슷할수록 위
  function srSim(qn, c) {
    const p = srNorm(splitName(c.name).place), f = srNorm(c.name), d = Math.abs(p.length - qn.length);
    if (!p) return 0;
    if (p === qn) return 1000;
    if (f === qn) return 900;
    if (p.startsWith(qn)) return 800 - d;
    if (p.includes(qn)) return 600 - d - p.indexOf(qn);
    if (qn.includes(p)) return 500 - d;
    if (f.includes(qn)) return 400 - d;
    return 0;
  }
  function srAutoPlay() {
    if (srProbe || !$('#sheet').classList.contains('show') || sheetMode === 'food' || sheetMode === 'ev') return;
    const q = $('#q').value.trim(); if (!q) { srAuto = ''; return; }
    const rows = $$('#results .row[data-id]'); if (!rows.length) return;
    const list = indexList(state.searchType) || [], camOf = r => list.find(x => x.id === r.dataset.id);
    let pick = rows.length === 1 ? rows[0] : null;
    if (!pick) {
      const qn = srNorm(q), voice = !!srVoiceQ && srVoiceQ === qn;
      let best = 0;
      for (const r of rows) { const c = camOf(r); const sc = c ? srSim(qn, c) : 0; if (sc > best) { best = sc; pick = r; } }
      if (!(best >= 1000 || (voice && best > 0))) pick = null;
    }
    if (!pick) return;
    const id = pick.dataset.id, key = `${state.searchType}|${q}|${id}`;
    if (srAuto === key || srPlay.id === id) { srAuto = key; return; }
    const c = camOf(pick); if (!c) return;
    srAuto = key; srToggle(pick, c);
  }
  const renderResultsSoon = debounce(renderResults, 200);
  // ---------- CCTV 검색 목록: 줄을 누르면 그 아래에서 영상 (한 번에 하나, 다시 누르면 접기) ----------
  const srPlay = { id: null, handle: null };
  function srStop() {
    if (srPlay.handle) { srPlay.handle.destroy(); srPlay.handle = null; }
    srPlay.id = null;
    $$('#results .sr-play').forEach(x => x.remove());
    $$('#results .row.playing').forEach(r => r.classList.remove('playing'));
  }
  function srToggle(row, c) {
    const same = srPlay.id === c.id; srStop(); if (same) return;
    const nm = splitName(c.name), box = document.createElement('div');
    box.className = 'sr-play';
    box.innerHTML = `<div class="screen"><video muted playsinline preload="none"></video><div class="msg">연결 중…</div>
      <div class="ov tl"><span class="pill"><span class="live st-connecting">연결 중</span><span class="sep">·</span><span class="place">${esc(nm.place)}</span></span></div>
      <div class="ov tr"><button class="obtn flip" data-flipbtn title="좌우 반전">↔</button><button class="obtn" data-fs title="크게 보기">⛶</button><button class="obtn vx" data-srx title="닫기">✕</button></div>${nm.road ?`<div class="ov bl">${esc(nm.road)}</div>` : ''}</div>`;
    row.after(box); row.classList.add('playing');
    srPlay.id = c.id; srPlay.handle = playInto($('.screen', box), c);
    box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  // 목록 그리기 (재생 중인 CCTV가 새 목록에도 있으면 영상 칸을 그 줄 아래로 옮겨 계속 재생)
  function srPut(html) {
    const box = $('#results'), keep = srPlay.id ? $('.sr-play', box) : null;
    box.innerHTML = html;
    const row = keep && $$('.row[data-id]', box).find(r => r.dataset.id === srPlay.id);
    if (!row) return;
    row.after(keep); row.classList.add('playing');
    const v = $('video', keep); if (v && v.paused) v.play().catch(() => {});
  }
  $('#results').addEventListener('click', e => {
    // 📍 내 주변 하행·상행·방향 모름 탭
    const nt = e.target.closest('[data-ntab]');
    if (nt) { near.tabUser = true; if (nt.dataset.ntab !== near.tab) { near.tab = nt.dataset.ntab; $('#results').scrollTop = 0; renderResults(); } return; }
    // 휴게소 카드 ☆: 즐겨찾기 넣고 빼기
    const ff = e.target.closest('[data-foodfav]');
    if (ff) {
      const c = searchFoodCards.find(x => x.rest.code === ff.dataset.foodfav); if (!c) return;
      toggleFoodFav(c.rest); const on = isFoodFav(c.rest.code); ff.classList.toggle('on', on); ff.textContent = on ? '★' : '☆'; return;
    }
    // 휴게소 카드 🍴 메뉴 보기 / 전체 보기 / 접기: 메뉴가 없으면 받아서 다시 그림
    const fo = e.target.closest('[data-foodopen]');
    if (fo) {
      const k = fo.dataset.foodopen; food.open.has(k) ? food.open.delete(k) : food.open.add(k);
      if (food.open.has(k) && !isPrivCode(k)) foodLoadMenu(k).then(renderResultsSoon, renderResultsSoon);
      renderResults(); return;
    }
    // 충전소 카드 ☆
    const es = e.target.closest('[data-evstar]');
    if (es) {
      const c = searchEvCards.find(x => x.key === es.dataset.evstar); if (!c) return;
      if (c.city) { const st = evcById(c.id); if (st) toggleEvcFav(st); } else toggleEvFav(c); // 도심 급속 카드(🎤 내 주변 충전소)
      const on = cardFav(c); es.classList.toggle('on', on); es.textContent = on ? '★' : '☆'; return;
    }
    // 충전소 카드 ↻: 이 휴게소가 있는 지역만 새로 받기
    const er = e.target.closest('[data-evref]');
    if (er) {
      if (er.classList.contains('spin')) return;
      const c = searchEvCards.find(x => x.key === er.dataset.evref); if (!c) return;
      er.classList.add('spin');
      if (c.city) { // 도심 급속: 이 충전소만 새로 받기
        const st = evcById(c.id); if (!st) return;
        evc.err.delete(st.id);
        evcFetch(st, { force: true }).catch(() => {}).then(() => { if (sheetMode === 'ev' && $('#sheet').classList.contains('show')) renderResults(); });
        return;
      }
      Promise.allSettled(evZonesOf([c]).map(z => (ev.regions[z] ? evPollRegion(z) : evLoadRegion(z))
        .then(() => { delete ev.regionErr[z]; }, err => { if (!isAbort(err)) ev.regionErr[z] = err.message; })))
        .then(() => { if (sheetMode === 'ev' && $('#sheet').classList.contains('show')) renderResults(); });
      return;
    }
    // 영상 칸 안(⛶ 전체화면 등)은 그 칸이 처리
    if (e.target.closest('.sr-play')) { if (e.target.closest('[data-srx]')) srStop(); return; } // ✕: 영상 칸 접기
    const row = e.target.closest('.row[data-id]'); if (!row) return;
    const id = row.dataset.id;
    const c = (indexList(state.searchType) || []).find(x => x.id === id); if (!c) return;
    // 줄을 누르면 재생(다시 누르면 접기). 즐겨찾기·메뉴 넣기·고르기는 오른쪽 버튼으로만
    if (!e.target.closest('[data-camtog]')) { srToggle(row, c); return; }
    if (sheetMode === 'star') { toggleStar(c); const on = isStar(id); row.classList.toggle('on', on); $('.check', row).textContent = on ? '★' : '☆'; return; }
    const items = menu().items;
    if (sheetMode === 'pick') { items[pickFor] = slim(c); pickFor = null; saveMenus(); closeSheet(false); return; }
    if (items.some(f => f.id === id)) menu().items = items.filter(f => f.id !== id); else items.push(slim(c));
    saveMenus(); row.classList.toggle('on', inTarget(id));
  });
  $('#q').addEventListener('input', () => {
    // ⚡ 도심 충전소를 보다가 휴게소 이름을 치면 원래 휴게소 충전소 검색으로 (위 줄도 📍 내 주변 20·30·50km로)
    if (cityBar() && $('#q').value.trim()) { srCity = null; nearBarSet(); }
    renderResultsSoon();
  });
  // CCTV 검색 탭 [고속도로 | 국도 | 광주시내] 바꾸기 (손으로 누름 · 🎤 CCTV 검색)
  function srSetType(t) {
    state.searchType = t;
    $$('#roadType button').forEach(x => x.classList.toggle('on', x.dataset.type === t));
    // 고른 반경이 이 탭에 없으면(예: 30km → 광주시내) 반경은 끄고 시작
    if (near.km && !nearKms().includes(near.km)) nearReset();
    near.tab = ''; nearBarSet();
    return renderResults();
  }
  $('#roadType').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    srSetType(b.dataset.type);
  });
  function openSheet(mode, prefill) {
    const side = mode === 'ev' || mode === 'food'; // CCTV가 아닌 검색 (ITS 인증키·영상과 상관없음)
    if (!side && !state.key) { openSettings(); return; }
    // 📍 내 주변은 열 때마다 꺼진 채로
    sheetMode = mode; searchZAsked.clear(); nearReset(); srAuto = ''; srCity = null; srCityAsked.clear(); // 다시 열면 결과 하나 바로 재생도 다시
    if (!side) { stopFeed(); if (player.handle) { player.handle.destroy(); player.handle = null; } }
    $('#sheetTitle').textContent = mode === 'food' ? '🍴 휴게소 즐겨찾기' : mode === 'ev' ? '⚡ 충전소 즐겨찾기' : mode === 'star' ? '⭐ CCTV 즐겨찾기' : mode === 'pick' ? `'${menu().items[pickFor].find}' 대신 고르기` : `'${menu().name}'에 추가`;
    $('#roadType').hidden = side;
    nearBarSet();
    $('#q').placeholder = mode === 'food' ? '휴게소 이름 (예: 안성, 정읍, 호남선)' : mode === 'ev' ? '휴게소 이름 (예: 안성, 행담도, 백양사)' : '이름 검색 (예: 판교, 호남선 산월, 터널)';
    $('#sheet').classList.add('show'); $('#q').value = prefill || ''; renderResults();
    histOverlay();
  }
  function closeSheet(fromHistory) {
    if (!$('#sheet').classList.contains('show')) return;
    // 찾던 위치(📍 내 주변)는 버림
    $('#sheet').classList.remove('show'); pickFor = null; cancel('search'); near.run++; srStop(); srVoiceQ = '';
    if (voiceNow && voiceNow.inp === $('#q')) voiceCancel(); // 듣는 중에 닫으면 그만
    if (sheetMode === 'ev') { if (state.mode === 'ev') evOpen(); }
    else if (sheetMode === 'food') { food.open.clear(); if (state.mode === 'food') { renderFoodMenus(); foodPaint(); } } // 바뀐 즐겨찾기(★·개수)를 화면에 (검색에서 펼친 메뉴는 접음)
    else {
      renderFavs();
      if (isMenuView()) renderFeed(); else refreshStars();
      if (player.cam) { if (listItems(player.list).some(c => c.id === player.id) || player.list !== 'favs') playOne(player.list, player.id); else { updatePlayerHead(); playOne(player.list, player.id); } }
    }
    if (!fromHistory) histOverlayClosed();
  }
  $('#openSearch').addEventListener('click', () => { if (mapOn()) { mapSheetClose(true); oshOpenMap(); return; } openSheet(state.mode === 'ev' ? 'ev' : state.mode === 'food' ? 'food' : 'star'); });
  $('#closeSheet').addEventListener('click', () => closeSheet(false));
  $('#backSheet').addEventListener('click', () => closeSheet(false));
  // ---------- 휴대폰 뒤로 가기 ----------
  // 열린 창(검색 창·지도 아래 창) 닫기 → 메인 화면으로 → 그다음에 앱이 닫힘.
  // 방법: 앱 안에서 되돌아갈 것이 있는 동안만 기록에 '덫' 한 칸을 올려 둠. 뒤로 가기가 그 칸을 지나가면 앱이 한 단계 되돌리고,
  // 아직 되돌아갈 것이 남았으면 덫을 다시 올림. 메인 화면이고 열린 창이 없으면 덫을 치워서 다음 뒤로 가기에 바로 앱이 닫힘.
  // (스스로 기록을 되돌리는 것은 한 번에 하나만: 끝난 뒤에 다시 상태를 맞춤 → 빠르게 눌러도 기록이 꼬이지 않음)
  let trapBack = false; // 앱이 덫을 치우려고 스스로 되돌리는 중
  let bigEl = null, bigWatch = null; // ⛶ 크게 보기 중인 영상 칸 (bigOpen·bigClose는 아래 ⛶ 부분)
  const atHome = () => state.mode === 'cctv' && isHome();
  const overlayOpen = () => !!bigEl || !!(document.getElementById('bbMag') && !document.getElementById('bbMag').hidden) ||$('#vcOv').classList.contains('show') || $('#sheet').classList.contains('show') || $('#oshSheet').classList.contains('show') || !!mapSheet.el || !!(window.MapView && MapView.rvOpen && MapView.rvOpen());
  function histSync() {
    if (trapBack) return; // 되돌리기가 끝나면(popstate) 다시 맞춤
    const want = !atHome() || overlayOpen(), has = !!(history.state && history.state.trap);
    if (want && !has) history.pushState({ trap: 1 }, '');
    else if (!want && has) { trapBack = true; history.back(); }
  }
  const histOverlay = histSync, histOverlayClosed = histSync; // 창이 열릴 때·화면에서 직접 닫았을 때
  window.addEventListener('popstate', () => {
    if (trapBack) { trapBack = false; histSync(); return; } // 앱이 스스로 되돌린 것
    // 블박 녹화 중 뒤로 가기: 바로 나가지 않고 물어봄 (실수로 녹화가 멈추지 않게)
    if (state.mode === 'bb' && bbRecording() && !overlayOpen()) {
      histSync();
      bbLeaveOk().then(y => { if (y) { state.mode = 'cctv'; state.view = 'home'; render(); histSync(); } });
      return;
    }
    // ⛶ 크게 보기 → 🎤 듣는 창 → …
    if (mag.on) magClose(true); // 🔍 돋보기
    else if (bigEl) bigClose(true);
    else if (vcShown()) vcClose(true);
    else if (window.MapView && MapView.rvBack && MapView.rvBack()) {} // 👁 로드뷰 (🚏 정류장 번호로 연 것도)
    else if ($('#oshSheet').classList.contains('show')) oshClose(true); // 네비 주소 검색 창
    else if ($('#sheet').classList.contains('show')) closeSheet(true);
    else if (state.mode === 'map' && window.MapView && MapView.back && MapView.back()) {} // 지도 위 노선도 창·카카오 지도
    else if (mapSheet.el) { if (!mapSheetBack()) mapSheetClose(true); } // 레이더 창은 연 창으로 돌아감
    else if (!atHome()) { state.mode = 'cctv'; state.view = 'home'; render(); } // 메인 화면으로
    histSync(); // 아직 되돌아갈 것이 있으면 덫을 다시 올림
  });

  // =====================================================================
  // 🎤 말로 조작 (맨 위 🎤): 말하면 그 화면을 열고 한 문장으로 짧게 소리 내어 대답
  //   "광주 날씨" · "여기 날씨" · "정읍 휴게소" · "행담도 충전소" · "판교 CCTV" · "근처 휴게소 30킬로"
  //   "내 반경 50km" · "내 위치 전송" · "네비" · "지도" · "교통" · "도구" · "사고" · "정체" · "CCTV" · "설정"
  // =====================================================================
  const VC_EX = ['광주 날씨', '정읍 휴게소', '근처 충전소', '근처 CCTV', '호남고속도로', '순환도로', '서광주 CCTV', '광주까지 남은 시간', '삼화온천까지 네비로', '집으로 가자', '주변 화장실', '맛집', '내 위치', '내 위치 전송', '블박 녹화', '녹화 중지', '거울', '돋보기', '글자 읽기', 'adb', '광주 송정역'];
  const VC_TN = { food: '휴게소', ev: '충전소', cctv: 'CCTV' };
  const vc = { rec: null, run: 0 };
  // 설정 '🔊 음성 명령 대답' (처음엔 꺼짐. 켜기를 누른 폰만 켜짐)
  let vcSayOn = store.str('ui.vcSay', '0') === '1';
  const paintVcSay = () => $$('#vcSaySeg button').forEach(b => b.classList.toggle('on', (b.dataset.vcsay === '1') === vcSayOn));
  paintVcSay();
  $('#vcSaySeg').addEventListener('click', e => {
    const b = e.target.closest('[data-vcsay]'); if (!b) return;
    vcSayOn = b.dataset.vcsay === '1'; store.set('ui.vcSay', vcSayOn ? '1' : '0'); paintVcSay();
    if (!vcSayOn) vcHush();
  });
  // 소리 내어 대답 (하던 말·날씨 브리핑 읽기는 멈추고)
  // vcSayForce: 이번 대답 하나는 '🔊 음성 명령 대답'이 꺼져 있어도 읽음 (⏱ 남은 시간)
  let vcSayForce = false;
  function vcSay(text) {
    const ss = window.speechSynthesis, force = vcSayForce; vcSayForce = false;
    if ((!vcSayOn && !force) || !text || !ss || !window.SpeechSynthesisUtterance) return;
    vcHush();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.05;
    const v = (ss.getVoices() || []).find(x => /^ko/i.test(x.lang)); if (v) u.voice = v;
    ss.speak(u);
  }
  function vcHush() {
    const ss = window.speechSynthesis; if (!ss) return;
    if (brfSpeaking) { brfRun++; brfSpeaking = false; brfUi(); }
    ss.cancel();
  }
  const vcBuzz = bad => { try { if (navigator.vibrate) navigator.vibrate(bad ? [40, 60, 40] : 30); } catch {} };
  // 창을 닫은 뒤 생긴 문제는 화면 아래에 잠깐
  function vcToast(msg) {
    let t = $('.vc-toast'); if (!t) { t = document.createElement('div'); t.className = 'vc-toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(vc.tt); vc.tt = setTimeout(() => t.classList.remove('show'), 3000);
  }

  // ---------- 듣는 창 ----------
  const vcShown = () => $('#vcOv').classList.contains('show');
  // cls: listen 듣는 중 / ok 알아들음 / err 못 알아들음. txt가 null이면 글자는 그대로
  function vcState(cls, st, txt) {
    const o = $('#vcOv'); o.classList.remove('listen', 'ok', 'err'); if (cls) o.classList.add(cls);
    $('#vcSt').textContent = st; if (txt != null) $('#vcTxt').textContent = txt;
  }
  function vcOpen() {
    vcHush(); voiceCancel();
    $('#vcEx').innerHTML = VC_EX.map(x => `<button data-vcx="${esc(x)}">${esc(x)}</button>`).join('');
    $('#vcOv').classList.add('show'); $('#vcBtn').classList.add('on'); histOverlay();
    vcListen();
  }
  function vcClose(fromHist) {
    if (!vcShown()) return;
    vc.run++; vcStopRec();
    $('#vcOv').classList.remove('show', 'listen', 'ok', 'err'); $('#vcBtn').classList.remove('on');
    if (!fromHist) histOverlayClosed();
  }
  function vcStopRec() { const r = vc.rec; vc.rec = null; if (r) try { r.abort(); } catch {} }
  function vcListen() {
    vcStopRec(); vcHush();
    const run = ++vc.run, rec = new SpeechRec(); vc.rec = rec;
    rec.lang = 'ko-KR'; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
    let final = '', alts = [], err = '';
    vcState('listen', '듣고 있어요… 말해 주세요', '');
    rec.onresult = e => {
      if (run !== vc.run) return;
      let t = ''; for (const r of e.results) { t += r[0].transcript; if (r.isFinal) final = t; }
      // 한 번에 말한 경우: 크롬이 준 다른 후보도 챙김 (첫 후보를 못 알아들으면 다음 후보로)
      const r0 = e.results[0]; if (e.results.length === 1 && r0 && r0.isFinal) alts = Array.from(r0).slice(1).map(a => a.transcript);
      $('#vcTxt').textContent = t;
    };
    rec.onerror = e => { if (run === vc.run) err = e.error; };
    rec.onend = () => {
      if (run !== vc.run || vc.rec !== rec) return;
      vc.rec = null;
      const text = (final || $('#vcTxt').textContent).trim();
      if (text) { vcDo(text, alts); return; }
      if (err === 'aborted') return;
      const msg = err === 'not-allowed' || err === 'service-not-allowed' ? '⚠ 마이크 권한을 허용해 주세요 (크롬 설정)'
        : err === 'network' ? '⚠ 음성 인식 연결 오류예요' : '말소리를 못 들었어요. 🎤를 눌러 다시 말해 주세요';
      vcState('err', msg, ''); vcBuzz(true);
    };
    try { rec.start(); } catch { vcState('err', '⚠ 음성 인식을 시작하지 못했어요', ''); }
  }
  // 알아들으면: 창에 ✅ 할 일 → 잠깐 뒤 창을 닫고 실행 → 끝나면 한 문장 대답
  function vcDo(text, alts) {
    const run = ++vc.run;
    let cmd = vcParse(text);
    if (!cmd) for (const a of alts || []) if ((cmd = vcParse(a))) { text = a; break; }
    // 메뉴(블박·날씨·휴게소·네비…)가 아닌 말은 지도 🔍 장소·주소 검색으로 ("광주 송정역" → 지도 검색 창에 후보)
    //   단, 아는 CCTV 이름이면("서광주", "산월IC") CCTV 검색 (CCTV 인증키가 있을 때)
    if (!cmd) {
      const q = vcPlaceQ(text);
      if (q.length >= 2 && state.key && vcCamHit(q)) cmd = { label: `'${q}' CCTV를 검색할게요`, run: () => vcSearch('cctv', q) };
      else if (q.length >= 2) cmd = { label: `'${q}' 지도에서 찾을게요`, run: () => vcPlace(q, alts) };
    }
    $('#vcTxt').textContent = text;
    if (!cmd) { vcState('err', '잘 못 알아들었어요. 아래처럼 말해 보세요', null); vcBuzz(true); vcSay('잘 못 들었어요'); return; }
    vcState('ok', '✅ ' + cmd.label, null); vcBuzz(false);
    setTimeout(() => {
      if (run !== vc.run) return;
      vcClose();
      // 대답: 소리(설정에서 켰을 때) + 화면 아래 글자 ("경로에 사고 2건 있어요" · "삼화온천까지 차로 약 11분이에요")
      Promise.resolve().then(cmd.run).then(s => { if (s) { vcSay(s); vcToast('🎤 ' + s); } }, e => { const m = (e && e.message) || '하지 못했어요'; vcToast('⚠ ' + m); vcSay(m); });
    }, 650);
  }
  if (VOICE_OK) {
    $('#vcBtn').hidden = false;
    $('#vcBtn').addEventListener('click', () => vcShown() ? vcClose() : vcOpen());
  }
  $('#vcX').addEventListener('click', () => vcClose());
  $('#vcOv').addEventListener('click', e => {
    // 바깥(어두운 곳)을 누르면 닫기, 예시를 누르면 그 말로 실행
    if (e.target === e.currentTarget) { vcClose(); return; }
    const x = e.target.closest('[data-vcx]'); if (x) { vcStopRec(); vcDo(x.dataset.vcx, []); }
  });
  // 큰 🎤: 듣는 중이면 거기까지 들은 말로 끝, 아니면 다시 듣기
  $('#vcMic').addEventListener('click', () => { if (vc.rec) { try { vc.rec.stop(); } catch {} } else vcListen(); });

  // ---------- 말 알아듣기 ----------
  const VC_KM = '(?:km|㎞|킬로미터|킬로|키로미터|키로|케이엠)';
  const VC_D = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
  // 말로 한 숫자 + 킬로 → 숫자 ("오십 킬로" → "50킬로"). 뒤에 킬로가 없으면 그대로 ('백양사'·'이십'이 든 이름은 안 바뀜)
  const vcNum = s => s.replace(new RegExp(`(?:([일이삼사오육칠팔구])?십([일이삼사오육칠팔구])?|(백))\\s*(?=${VC_KM})`, 'g'),
    (m, a, b, h) => h ? '100' : String((a ? VC_D[a] : 1) * 10 + (b ? VC_D[b] : 0)));
  // 검색어만 남기기: 휴게소·충전소·CCTV·찾아 줘 같은 말과 '근처·검색·좀' 같은 낱말은 뺌
  const VC_STOP = new Set(['좀', '검색', '찾기', '어디', '어디야', '어디있어', '열어', '보기', '가자', '시시티비', '카메라', '씨씨tv', '근처', '주변', '근처에', '주변에']);
  const vcName = t => voiceSearchClean(t).split(' ').filter(w => w && !VC_STOP.has(w)).join(' ').trim();
  // 말 속 날씨 도시 (날씨 지점 중 가장 긴 이름). 도 이름('강원도'·'경남')이면 그 도청 도시, 소리가 같은 글자도
  function vcCity(T) {
    const prov = [[/강원/, '춘천'], [/충북|충청북도/, '청주'], [/경북|경상북도/, '안동'], [/경남|경상남도/, '창원'], [/제주/, '제주']].find(([re]) => re.test(T));
    return Object.keys(WC).filter(n => T.includes(n)).sort((a, b) => b.length - a.length)[0] || (prov && prov[1])
      || Object.keys(WC).find(n => soundAlikes(T).some(s => s.includes(n))) || '';
  }
  // 길 안내·남은 시간에서 목적지가 될 수 없는 말 ('따라 갈까' → '따라' 장소 찾기 X)
  const VC_NOT_PLACE = /^(내|나|여기|저기|거기|지금|현재|내위치|남은|따라|어디|이제|빨리|얼른|언능|그럼|자|좀|같이|함께|다시|또|한번|일단|우리|어서|그냥)$/;
  // 말 → { label 창에 보일 할 일, run 실행 (대답할 한 문장을 돌려줌) }. 모르는 말이면 null
  function vcParse(raw) {
    const t = vcNum(String(raw || '').toLowerCase()).replace(/[.,?!~]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    const T = t.replace(/\s/g, ''), num = +((T.match(/(\d{1,3})/) || [])[1] || 0);
    const type = /휴게소|휴계소|휴개소/.test(T) ? 'food' : /충전/.test(T) ? 'ev' : /cctv|씨씨티비|시시티비|씨씨tv|카메라/.test(T) ? 'cctv' : '';
    const km = d => Math.min(100, Math.max(5, num || d));
    // 1. 내 위치 보내기
    if (/위치/.test(T) && /전송|보내|공유/.test(T)) return { label: '내 위치 보내기를 열게요', run: vcSendMe };
    // 지도 🧭 따라가기 (내 위치를 따라 지도가 움직임): "따라가기" · "따라가 줘" / "따라가기 꺼" · "따라가기 그만" ('따라가자'가 길 안내로 가지 않게 먼저)
    // '따라갈까' · '따라 간다' · '따라올래'도 (길 안내 '○○ 갈까'로 가서 '따라'를 장소로 찾지 않게)
    if (/따라(가|갈|간|와|올|오)|팔로우/.test(T)) {
      const off = /꺼|끄|중지|그만|멈춰|멈춤|끝|해제|취소/.test(T);
      return { label: off ? '따라가기를 끌게요' : '지도 따라가기를 켤게요', run: () => vcFollow(!off) };
    }
    // ⏱ 남은 시간: "매곡동까지 남은 시간" · "광주까지 얼마나 걸려" · "광주 몇 시 도착" → 카카오 길찾기(실시간 교통) 시간·거리·도착 시각을 늘 소리로
    //   ('광주'는 광주 자동차매매단지. 도보·대중교통 말이 있으면 아래 길 안내로)
    if (!/도보|걸어|대중교통|버스|지하철|전철/.test(T)) {
      const em = t.match(/^(.+?)\s*(?:까지|에|으로|로)?\s*(?:(?:남은|걸리는|도착)\s*시간|시간\s*(?:얼마|알려|남았|몇)|얼마나\s*(?:걸려|걸리|걸릴|남았|남음|더\s*가야|가야)|몇\s*(?:분|시간)|몇\s*시(?:에)?\s*도착|언제\s*도착|도착\s*(?:예정|언제))/);
      const dest = em ? vcPlaceQ(em[1]).replace(/\s*(까지|으로|에서|에|로)$/, '').trim() : '';
      if ((dest.length >= 2 || dest === '집') && !VC_NOT_PLACE.test(dest.replace(/\s/g, '')))
        return { label: `${dest}까지 남은 시간을 볼게요`, run: () => { vcSayForce = true; return vcRoute(dest, 'eta'); } };
    }
    // 🚗 그냥 "가자" · "출발" · "출발하자" · "고고" · "스타트" · "가볼까": 30분 안에 말한 목적지, 없으면 광주(자동차매매단지)
    // 🍚 "밥 먹으러 가자" · "점심 먹자" · "배고파" → 카카오 지도 내 주변 식당 / 🍺 "술 먹으러 가자" · "한잔하러 가자" → 내 주변 술집 / ☕ "커피 마시러 가자" → 카페
    if (/(^|\s)(밥|식사|점심|저녁|아침|끼니)\s*(먹|하러|하자|하고)|배\s*고파|배\s*고프|밥\s*먹자/.test(t)) return { label: '내 주변 식당을 찾을게요', run: () => vcNearPlace('FD6', '식당') };
    if (/(^|\s)(술|맥주|소주|막걸리|한\s*잔|한잔)\s*(먹|마시|하러|하자|하고|땡|가자|할까)/.test(t)) return { label: '내 주변 술집을 찾을게요', run: () => vcNearPlace('Q:술집', '술집') };
    if (/(^|\s)(커피|카페)\s*(마시|먹|가자|하러|한\s*잔)/.test(t)) return { label: '내 주변 카페를 찾을게요', run: () => vcNearPlace('CE7', '카페') };
    if (/^(자|이제|언능|얼른|빨리|어서|그럼|그만)?(가자|가자구|가자고|가즈아|가보자|가보자꾸나|가볼까|갈까|간다|가요|갑시다|고고|고고씽|스타트|렛츠고|레츠고|출발|출발하자|출발해|출발할까|출발합시다)$/.test(T)) {
      const dest = vcLastDest && Date.now() - vcLastDest.t < 30 * 60000 ? vcLastDest.dest : '광주';
      return { label: `${dest}까지 차로 가는 길을 찾을게요`, run: () => vcRoute(dest, 'car') };
    }
    // 길 안내: "삼화온천까지 도보로 알려줘" · "삼화온천 대중교통" · "삼화온천까지 네비로" · "삼화온천 가는 길" · "삼화온천까지 가자"
    //   (방법 말 뒤에는 '로·알려 줘·가자' 같은 끝말만 → '광주 버스터미널'은 장소 검색으로)
    const HOW = '(도보|걸어서|걸어|대중교통|버스|지하철|전철|네비|내비|차로|자동차|운전|길\\s*안내|길\\s*찾기|가는\\s*길)';
    const END = '(?:로|으로)?\\s*(?:가는\\s*(?:길|방법))?\\s*(?:좀\\s*)?(?:알려\\s*줘|안내\\s*(?:해\\s*줘)?|가자|가기|찾아\\s*줘|보여\\s*줘|해\\s*줘|얼마나\\s*걸려)?\\s*$';
    const rm = t.match(new RegExp(`^(.+?)\\s*(?:까지|으로|로|에|쪽으로)?\\s*${HOW}${END}`)) || t.match(/^(.+?)\s*까지\s*(?:가자|가\s*줘|가는\s*길|알려\s*줘|안내\s*(?:해\s*줘)?|얼마나\s*걸려)?$/)
      || t.match(/^(.+?)\s*(?:으로|로|까지)?\s*(?:가자(?:\s*구|\s*고)?|가\s*줘|가는\s*길(?:\s*알려\s*줘)?|안내\s*해\s*줘|출발(?:\s*하자|\s*해|\s*할까|\s*합시다)?|고고(?:씽)?|가\s*볼까|가\s*보자(?:\s*꾸나)?|갈까|간다|갑시다|스타트|렛츠\s*고|레츠\s*고)$/); // "집으로 가자" · "광주송정역 가는 길" · "광주 출발" · "광주 고고"
    if (rm) {
      const dest = vcPlaceQ(rm[1]).replace(/\s*(까지|으로|에서|에)$/, '').trim(), m2 = rm[2] || '';
      if ((dest.length >= 2 || dest === '집') && !VC_NOT_PLACE.test(dest.replace(/\s/g, ''))) {
        const how = /도보|걸어/.test(m2) ? 'walk' : /대중|버스|지하철|전철/.test(m2) ? 'bus' : 'car';
        return { label: `${dest}까지 ${{ walk: '걸어가는', bus: '대중교통', car: '차로 가는' }[how]} 길을 찾을게요`, run: () => vcRoute(dest, how) };
      }
    }
    // 새 기능: 🪞 거울 · 🔍 돋보기(블박 화면에서 카메라를 켠 뒤) · 🔤 글자 읽기(OCR) · 🔧 adb ('블박 돋보기'도 블박보다 먼저)
    if (/거울|셀카|얼굴/.test(T)) return { label: '거울을 열게요', run: () => vcMag('mir') };
    if (/돋보기|돋보끼|확대경/.test(T)) return { label: '돋보기를 열게요', run: () => vcMag('bb') };
    if (/ocr|오씨알|오시알|글자읽|글씨읽|문자인식|글자인식|사진글자/.test(T)) return { label: '글자 읽기(OCR)를 열게요', run: () => { vcClean(); ocrOpen(); return '글자 읽기 열었어요'; } };
    if (/adb|에이디비|에이디피|무선디버깅|디버깅|7777|칠칠칠칠/.test(T)) return { label: 'adb 7777을 열게요', run: () => { vcClean(); adbOpen(); return 'adb 열었어요'; } };
    // 블박 녹화 중지 · 녹화 목록 · 화면 보호 ('녹화'가 든 말이라 아래 블박 녹화 시작보다 먼저)
    if (/(녹화|블박|촬영).*(중지|정지|멈춰|멈춤|그만|끝내|꺼|종료|스톱)/.test(T)) return { label: '녹화를 멈출게요', run: vcBbStop };
    if (/녹화목록|녹화파일|녹화영상|녹화본|녹화한거|녹화된거|블박영상|블박목록/.test(T)) return { label: '녹화 목록을 열게요', run: vcBbList };
    if (/화면보호|화면꺼|화면끄|화면검게|화면어둡게/.test(T)) return { label: '화면 보호를 켤게요', run: vcBbDim };
    // 경로 날씨 브리핑 읽기 ("날씨 브리핑", "브리핑 읽어 줘")
    if (/브리핑|브리팅/.test(T)) return { label: '경로 날씨 브리핑을 읽을게요', run: vcBrief };
    // 블박: '블박·블랙박스'는 화면만, '… 녹화'면 열고 바로 녹화 ('카메라'가 들어 있어도 CCTV보다 먼저)
    if (/블박|불박|블팍|블랙박스|블렉박스|블래박스|블랙박/.test(T)) {
      const rec = /녹화|촬영|시작|켜/.test(T);
      return { label: rec ? '블박을 열고 녹화를 시작할게요' : '블박을 열게요', run: () => vcBb(rec) };
    }
    // 2. 반경·근처: 휴게소·충전소·CCTV면 검색 창 📍 내 주변, 아니고 '반경'이면 지도 도구 📡
    // '주변·근처'가 없어도 '내 위치 충전소' · '여기 CCTV' · '현재 위치 휴게소'면 내 주변으로
    if (/반경|근처|주변|가까운|가까이/.test(T) || (type && /내위치|나의위치|현위치|현재위치|지금위치|현재|여기|이근처/.test(T))) {
      if (type === 'ev') {
        const k = km(30);
        // "수원역 주변 충전소" · "광주송정역 근처 충전소 20킬로" → 그 장소 가운데 도심 충전소 / "내 주변 충전소" → 내 위치
        const pl = t.replace(new RegExp(`\\d+\\s*${VC_KM}?`, 'g'), ' ').replace(/(반경|근처|주변|가까운|가까이|에\s*있는|있는)/g, ' ')
          .replace(/(전기차|급속|완속)?\s*충전\S*/g, ' ').split(/\s+/).map(w => w.replace(/(에서|기준|으로|중심|의|에)$/, ''))
          .filter(w => w && !/^(내|나|나의|여기|지금|현재|위치|내위치|나의위치|현위치|현재위치|지금위치|이|곳|좀|줘|찾아|찾아줘|검색|검색해줘|보여줘|알려줘|어디|어디야|있어|있나)$/.test(w) && !new RegExp(`^${VC_KM}$`).test(w)).join(' ').trim();
        if (pl.length >= 2) return { label: `${pl} 주변 충전소를 찾을게요`, run: () => vcEvPlace(pl, k, !!num) };
        return { label: '내 주변 충전소를 찾을게요', run: () => vcEvNear(k, !!num) };
      }
      if (type === 'cctv') {
        // "수원역 주변 CCTV" · "안양역 근처 cctv 20킬로" → 그 장소 가운데 [전체] 탭 / "내 주변 CCTV" → 내 위치
        const pl = t.replace(new RegExp(`\\d+\\s*${VC_KM}?`, 'g'), ' ').replace(/(반경|근처|주변|가까운|가까이|에\s*있는|있는)/g, ' ')
          .replace(/(cctv|씨씨티비|시시티비|씨씨tv|카메라)\S*/g, ' ').split(/\s+/).map(w => w.replace(/(에서|기준|으로|중심|의|에)$/, ''))
          .filter(w => w && !/^(내|나|나의|여기|지금|현재|위치|내위치|나의위치|현위치|현재위치|지금위치|이|곳|좀|줘|찾아|찾아줘|검색|검색해줘|보여줘|알려줘|어디|어디야|있어|있나|영상|화면)$/.test(w) && !new RegExp(`^${VC_KM}$`).test(w)).join(' ').trim();
        if (pl.length >= 2) return { label: `${pl} 주변 CCTV를 찾을게요`, run: () => vcCctvPlace(pl, num) };
        return { label: '내 주변 CCTV를 찾을게요', run: () => vcCctvNear(num) };
      }
      if (type) { const k = km(30); return { label: `내 주변 ${k}km ${VC_TN[type]}를 찾을게요`, run: () => vcNear(type, k) }; }
      if (/반경/.test(T)) {
        const k = km(50);
        // "안양역 반경 50km" · "경복궁에서 반경 30킬로" → 그 장소 가운데 / "내 반경 50km" · "반경 50km" → 내 위치 가운데
        const pl = t.replace(new RegExp(`\\d+\\s*${VC_KM}?`, 'g'), ' ').replace(/반경/g, ' ').split(' ').map(w => w.replace(/(에서|기준|으로|중심)$/, ''))
          .filter(w => w && !/^(내|나|여기|지금|현재|위치|내위치|그려|그려줘|보여줘|표시|표시해줘|줘|좀)$/.test(w) && !new RegExp(`^${VC_KM}$`).test(w)).join(' ').trim();
        if (pl.length >= 2) return { label: `${pl} 반경 ${k}km를 그릴게요`, run: () => vcRadarPlace(pl, k) };
        return { label: `내 위치 반경 ${k}km를 그릴게요`, run: () => vcRadar(k) };
      }
    }
    // 3. 날씨: 도시 이름(날씨 지점 중 가장 긴 이름)이 있으면 그 도시 창, '여기·내 위치'면 가장 가까운 도시
    // 📡 레이더영상: "광주 레이더" → 광주 날씨 창 + 레이더 (닫으면 광주 창으로) / "레이더" → 경로 레이더 / "여기 레이더" → 가까운 도시
    if (/레이더|레이다|래이더|비구름/.test(T)) {
      const city = vcCity(T);
      if (city) return { label: `${wxFavLabel(city)} 레이더영상을 열게요`, run: () => vcRdr(city) };
      if (/여기|내위치|현재|지금위치|이근처|근처|주변/.test(T)) return { label: '내 위치 레이더영상을 열게요', run: () => vcRdr('here') };
      return { label: '경로 레이더영상을 열게요', run: () => vcRdr(null) };
    }
    if (/날씨|기온|온도|비와|비오|눈와|눈오|우산/.test(T)) {
      const city = vcCity(T);
      if (city) return { label: `${wxFavLabel(city)} 날씨를 열게요`, run: () => vcWeather(city) };
      if (/여기|내위치|현재|지금위치|이근처|근처|주변/.test(T)) return { label: '내 위치 날씨를 열게요', run: vcWeatherHere };
      const rest = T.replace(/날씨|기온|온도|어때|알려줘|보여줘|오늘|내일|지금/g, '');
      return { label: '날씨 화면을 열게요', run: () => vcWeatherView(rest.length >= 2 ? `${rest}는 날씨 지점에 없어요` : '날씨 화면이에요') };
    }
    // 🍽 맛집: 지도의 맛집 버튼(네이버 지도 맛집 목록). '휴게소 맛집'이면 아래 휴게소 🔥 맛집 칩
    if (/맛집|맛있는/.test(T) && type !== 'food') return { label: '맛집 목록을 열게요', run: vcMj };
    // 휴게소 거르기: "휴게소 맛집" · "휴게소 세차" · "LPG 휴게소" · "휴게소 약국" → 휴게소 화면 + 그 칩
    const ff = [[/맛집|맛있는/, 'pick', '맛집'], [/세차/, 'wash', '세차'], [/정비|카센터/, 'car', '정비'], [/공기주입|타이어공기/, 'air', '공기주입기'], [/lpg|엘피지|엘피쥐/, 'lpg', 'LPG'], [/샤워|수면실/, 'rest', '샤워·수면'], [/atm|에이티엠|현금인출/, 'atm', 'ATM']].find(([re]) => re.test(T))
      || (type === 'food' && /약국/.test(T) ? [0, 'pharm', '약국'] : null);
    if (ff && (!type || type === 'food')) return { label: `휴게소 ${vcJo(ff[2], '을', '를')} 보여 줄게요`, run: () => vcFood(ff[1], ff[2]) };
    // CCTV 위 버튼 [호남고속도로 | 순환도로 | 하행 | 상행] · 직접 만든 메뉴 이름 ("호남고속도로", "순환도로 CCTV", "서울 하행", "출근길")
    if (!type || type === 'cctv') {
      const T2 = T.replace(/cctv|씨씨티비|시시티비|씨씨tv|카메라|메뉴|보여줘|열어줘|열어|화면/g, '');
      const hi = honamMenu(), ri = ringMenu();
      if (hi >= 0 && /호남/.test(T2)) return { label: '호남고속도로 CCTV를 열게요', run: () => vcMenu('m' + hi, '호남고속도로예요') };
      if (ri >= 0 && /순환/.test(T2)) return { label: '순환도로 CCTV를 열게요', run: () => vcMenu('m' + ri, '순환도로예요') };
      const dm = T2.match(/^(서울|인천|수원)?(하행|상행)$/);
      if (dm) { const d = dm[2] === '상행' ? 'up' : 'down'; return { label: `${dm[1] ? dm[1] + ' ' : ''}${dm[2]} CCTV를 열게요`, run: () => vcCdir(d, dm[1]) }; }
      const mi = state.menus.findIndex((m, i) => i !== hi && i !== ri && T2 && m.name.replace(/\s/g, '').toLowerCase() === T2);
      if (mi >= 0) return { label: `${state.menus[mi].name} 메뉴를 열게요`, run: () => vcMenu('m' + mi, `${state.menus[mi].name}예요`) };
    }
    // 4. 휴게소·충전소·CCTV + 이름 → 그 검색 창에서 검색. 이름이 없으면 그 화면으로
    if (type) {
      const name = vcName(t);
      if (name) return { label: `'${name}' ${VC_TN[type]}를 검색할게요`, run: () => vcSearch(type, name) };
      return type === 'cctv' ? { label: 'CCTV 화면을 열게요', run: () => vcGo('cctv', 'CCTV 열었어요') }
        : { label: `${VC_TN[type]} 화면을 열게요`, run: () => vcGo(type, `${VC_TN[type]} 열었어요`) };
    }
    // 지도 내 주변: 화장실·편의점·약국·주유소·주차장 → 내 위치로 카카오 지도 + 가까운 순 핀
    const nb = [[/화장실|화장질/, 'WC', '화장실을'], [/편의점/, 'CS2', '편의점을'], [/약국/, 'PM9', '약국을'], [/주유소/, 'OL7', '주유소를'], [/주차장/, 'PK6', '주차장을']].find(([re]) => re.test(T));
    if (nb) return { label: `내 주변 ${nb[2]} 찾을게요`, run: () => vcNearPlace(nb[1], nb[2].slice(0, -1)) };
    // 내 위치: 지도에서 지금 있는 곳 카드 ("내 위치", "여기 어디야", "현재 위치")
    if (/내위치|나의위치|현재위치|지금위치|여기어디|내가어디|^위치$|^여기$/.test(T)) return { label: '내 위치를 보여 줄게요', run: vcMeHere };
    // 5. 화면 이동
    if (/네비|내비|길찾기|오더/.test(T)) return { label: '네비를 열게요', run: () => vcGo('ord', '네비 열었어요') };
    // 사고·정체: 화면을 열고 친구 경로(서울·인천·수원 ↔ 광주)에 몇 건인지 대답 ("사고 있나 확인해 줘")
    if (/사고/.test(T)) return { label: '경로 사고를 확인할게요', run: () => vcRoad('inc') };
    if (/정체|막히|밀리/.test(T)) return { label: '경로 정체를 확인할게요', run: () => vcRoad('jam') };
    if (/교통/.test(T)) return { label: '지도 교통을 열게요', run: () => vcMapOpen('traffic', '교통 지도예요') };
    if (/도구/.test(T)) return { label: '지도 도구를 열게요', run: () => vcMapOpen('tool', '도구 열었어요') };
    if (/지도/.test(T)) {
      // "수도권 지도" · "서울 지도" · "광주 지도" · "전국 지도" → 지도 탭의 그 지역 지도로
      const rg = [['수도권', 'sudo'], ['서울', 'seoul'], ['인천', 'incheon'], ['수원', 'suwon'], ['광주', 'gwangju'], ['전국', 'korea']].find(([k]) => T.includes(k)) || (/전체|한국/.test(T) ? ['전국', 'korea'] : null);
      if (rg) return { label: `${rg[0]} 지도를 열게요`, run: () => vcRegion(rg[1], rg[0]) };
      return { label: '지도를 열게요', run: () => vcGo('map', '지도 열었어요') };
    }
    if (/도로/.test(T)) return { label: '도로 화면을 열게요', run: () => vcGo('road', '도로 정보예요') };
    if (/설정/.test(T)) return { label: '설정을 열게요', run: () => { vcClean(); openSettings(); return '설정 열었어요'; } };
    if (/메인|처음|홈/.test(T)) return { label: '메인 화면으로 갈게요', run: () => vcGo('cctv', '메인 화면이에요') };
    return null;
  }

  // ---------- 실행 ----------
  // ok()가 값을 줄 때까지 기다림 (ms 넘으면 실패)
  const vcWait = (ok, ms = 15000, step = 150) => new Promise((res, rej) => {
    const t0 = Date.now();
    (function f() { let v; try { v = ok(); } catch {} if (v) res(v); else if (Date.now() - t0 > ms) rej(new Error('시간이 너무 걸려요. 다시 해 주세요')); else setTimeout(f, step); })();
  });
  // 열린 창(검색·네비 주소·설정)은 닫고 시작
  function vcClean() {
    if ($('#oshSheet').classList.contains('show')) oshClose();
    if ($('#sheet').classList.contains('show')) closeSheet(false);
    if (dlg.open) dlg.close();
  }
  function vcBb(rec) {
    vcClean();
    if (rec) bb.want = true; // 블박 화면이 카메라를 켜면 바로 녹화 (bbOpen)
    if (state.mode === 'bb' && bb.open) { if (rec && !bb.seg) bbRecStart(); }
    else { setMode('bb'); window.scrollTo(0, 0); }
    return rec ? '' : '블박 열었어요'; // 녹화는 시작될 때 '녹화를 시작합니다'라고 말함
  }
  // 지도 🍽 맛집 버튼을 대신 누름. 말한 뒤 시간이 지나 크롬이 네이버 지도 앱 열기를 막으면 버튼이 반짝 → 손으로 한 번
  async function vcMj() {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true);
    const b = $('#mapBox [data-l="mj"]');
    if (!b) throw new Error('맛집 버튼을 찾지 못했어요');
    b.classList.remove('vc-flash'); void b.offsetWidth; b.classList.add('vc-flash');
    b.click();
    vcToast('🍽 네이버 지도가 안 열리면 반짝이는 맛집 버튼을 눌러 주세요');
    return '';
  }
  // 사고·정체 화면 + 경로 위 건수 (자료가 12초 안에 안 오면 '열었어요'만)
  async function vcRoad(m) {
    vcGo(m, '');
    let n = null; try { n = (await vcWait(() => { const c = roadCounts(); return c[m] != null ? c : null; }, 12000, 300))[m]; } catch {}
    if (n == null) return m === 'inc' ? '사고 화면 열었어요' : '정체 화면 열었어요';
    return m === 'inc' ? (n ? `경로에 사고·통제 ${n}건 있어요` : '지금 경로에 사고 소식은 없어요') : (n ? `경로에 정체 ${n}곳 있어요` : '지금 경로에 큰 정체는 없어요');
  }
  // 🎤 내 주변 충전소: 고속도로 위(고속도로 CCTV 800m 안 또는 휴게소·쉼터 1.2km 안)면 예전처럼 휴게소 충전소 📍 30km,
  //   아니면 내 위치 10km 안 도심 급속 충전소 카드 (서울·인천·수원·광주 자료라 그 밖이거나 0곳이면 휴게소 충전소로)
  //   "내 주변 충전소 20킬로"처럼 거리를 말하면 시내에서는 그 반경 도심 충전소 (5~50km), 고속도로 위면 그 거리로 휴게소 충전소
  async function vcEvNear(km, saidKm) {
    const p = await vcPos();
    const hw = camsNear(p.lat, p.lng, 800, 1).length > 0 || (mapRests() || []).some(o => kmBetween(p.lat, p.lng, o.lat, o.lng) <= 1.2);
    if (hw) return vcNear('ev', km);
    const ck = saidKm ? Math.min(50, Math.max(5, km)) : 10;
    try { await evcLoad(); } catch {}
    const n = (mapEvCity() || []).filter(st => kmBetween(p.lat, p.lng, st.lat, st.lng) <= ck).length;
    if (!n) return vcNear('ev', km);
    vcSheet('ev'); openSheet('ev');
    srCity = { lat: p.lat, lng: p.lng, km: ck }; $('#results').scrollTop = 0; renderResults();
    return `내 주변 ${ck}킬로 도심 충전소 ${n}곳이에요`;
  }
  // 🎤 "수원역 주변 충전소": 카카오에서 그곳을 찾아(첫 후보) 그 자리 10km(말한 거리, 5~50km) 안 도심 급속 충전소 카드
  //   (도심 자료는 서울·인천·수원·광주뿐이라 0곳이면 그 자리 기준 휴게소 충전소 대신 안내만)
  async function vcEvPlace(name, km, saidKm) {
    let list = []; try { list = await kkSuggestMany([name, ...soundAlikes(name)].slice(0, 3)); } catch {}
    if (!list.length) throw new Error(`'${name}'을 찾지 못했어요`);
    const p = list[0], lat = +p.lat, lng = +p.lng, ck = saidKm ? Math.min(50, Math.max(5, km)) : 10;
    try { await evcLoad(); } catch {}
    const n = (mapEvCity() || []).filter(st => kmBetween(lat, lng, st.lat, st.lng) <= ck).length;
    vcSheet('ev'); openSheet('ev');
    srCity = { lat, lng, km: ck, at: p.q }; $('#results').scrollTop = 0; renderResults();
    return n ? `${p.q} 주변 ${ck}킬로 도심 충전소 ${n}곳이에요` : `${p.q} 주변 ${ck}킬로 안에는 도심 충전소가 없어요`;
  }
  // 받침에 맞는 조사 ('세차를'·'맛집을', 영어는 '를')
  const vcJo = (w, a, b) => { const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); };
  function vcFood(f, nm) {
    vcClean(); setMode('food'); window.scrollTo(0, 0);
    food.filter = f; renderFoodMenus(); foodPaint();
    return `휴게소 ${vcJo(nm, '이에요', '예요')}`;
  }
  async function vcBbStop() {
    vcClean();
    if (!bb.seg) return '지금은 녹화 중이 아니에요';
    bbSay('녹화를 중지합니다'); await bbRecStop(); return '';
  }
  async function vcBbList() {
    vcClean();
    if (bb.seg) throw new Error('녹화 중에는 목록을 열 수 없어요. 녹화를 멈춘 뒤 말해 주세요');
    if (state.mode !== 'bb') { setMode('bb'); window.scrollTo(0, 0); }
    await vcWait(() => bb.open, 15000, 200);
    await bbListOpen(); return '녹화 목록이에요';
  }
  function vcBbDim() {
    vcClean();
    if (state.mode !== 'bb' || !bb.seg) throw new Error('화면 보호는 블박 녹화 중에만 돼요');
    bbDimOn(true); return '';
  }
  async function vcBrief() {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    brfRouteOpen();
    await brfLoad('route');
    if (!brfSpeaking) brfSay(brfBuild('route').say);
    return ''; // 브리핑을 바로 읽음 (대답은 안 함)
  }
  // CCTV 메뉴 화면 (호남고속도로·순환도로·내 메뉴)
  function vcMenu(v, say) { vcClean(); setMode('cctv'); setView(v); window.scrollTo(0, 0); return say; }
  // CCTV [하행 | 상행]: 말한 출발지(없으면 마지막에 본 출발지)의 마지막 경로
  function vcCdir(d, org) {
    vcClean(); setMode('cctv');
    cctvDir = d; store.set('cctv.dir', d);
    const cur = !isMenuView() && !isHome() ? route() : null;
    const o = org || (cur ? cur.from : ORIGINS.includes(store.str('cctv.org')) ? store.str('cctv.org') : ORIGINS[0]);
    const id = EV_ROUTES.some(r => r.id === lastRoute[o] && r.from === o) ? lastRoute[o] : EV_ROUTES.find(r => r.from === o).id;
    setView('r:' + id); window.scrollTo(0, 0);
    return `${o} ${d === 'up' ? '상행' : '하행'}이에요`;
  }
  // 지도 내 주변 화장실·편의점·약국·주유소·주차장
  async function vcNearPlace(code, nm) {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true); MapView.near(code);
    return vcJo(`가까운 ${nm}`, '이에요', '예요');
  }
  async function vcMeHere() {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true); if (MapView.meHere) MapView.meHere();
    return '내 위치예요';
  }
  // 길 안내: 카카오에서 그곳을 찾아(첫 후보) 지도 장소 카드를 열고
  //   car: 🚗 예상 시간을 말하고 [카카오·네이버·티맵] 버튼 반짝 / bus: 🚌 대중교통 바로조회까지 / walk: 도보 버튼 반짝
  //   (다른 앱은 손으로 눌러야 열림: 크롬이 말로 한 뒤 몇 초 지나 다른 앱을 여는 것을 막음)
  async function vcRoute(dest, how) {
    // ⏱ 남은 시간 대답은 '🔊 음성 명령 대답'이 꺼져 있어도 소리로 (매매단지·집 길 안내도: 아래)
    if (how === 'eta') vcSayForce = true;
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true);
    // '집'·'매매단지'는 검색 창 맨 위 🏠 집 · 🚗 엠플러스광주 자리 그대로. 그냥 '광주'도 광주 자동차매매단지 (탁송 기준)
    const hk = dest.replace(/\s/g, '');
    let p = /^(집|우리집|자택)$/.test(hk) ? HOME : /매매단지|엠플러스|^광주$/.test(hk) ? CARLOT : null;
    if (!p) {
      const qs = [dest, ...soundAlikes(dest)].slice(0, 4);
      let list = []; try { list = await kkSuggestMany(qs); } catch {}
      if (!list.length) return vcPlace(dest, []); // 못 찾으면 검색 창에 넣어 둠
      p = list[0];
      store.set(OSH_RECENT, [slimPlace(p), ...placeList(OSH_RECENT).filter(r => placeKey(r) !== placeKey(p))].slice(0, OSH_MAX));
    }
    vcLastDest = { dest, t: Date.now() }; // "출발" · "가자"만 말하면 이곳으로
    if (how === 'car' && (p === CARLOT || p === HOME)) vcSayForce = true; // 🚗 매매단지·집 길 안내만 늘 소리로 (다른 곳은 설정을 따름)
    // 🚗 차 시간: 앱이 받은 내 위치로 카카오 길찾기(실시간 교통)를 바로 (지도가 아직 내 위치를 못 받아 카드에 시간이 없어도)
    let me0 = null, meErr = null; try { me0 = await vcPos(); } catch (e) { meErr = e; }
    if (me0 && MapView.useMe) MapView.useMe(+me0.lat, +me0.lng, me0.acc);
    const carP = how === 'car' || how === 'eta' ? (me0 ? ordCar({ lat: +me0.lat, lng: +me0.lng }, { lat: +p.lat, lng: +p.lng }) : Promise.reject(meErr || new Error('내 위치를 못 찾았어요'))) : null;
    if (carP) carP.catch(() => {});
    MapView.search({ ...p, lat: +p.lat, lng: +p.lng });
    const card = () => [...document.querySelectorAll('.pc-go')].map(g => g.parentElement).find(e => !e.hidden && e.offsetParent);
    const flash = sel => setTimeout(() => { const c = card(); if (c) c.querySelectorAll(sel).forEach(a => { a.classList.remove('vc-flash'); void a.offsetWidth; a.classList.add('vc-flash'); }); }, 150);
    // 7초 안에 카드가 안 열리면(간략 지도에 머묾) 한 번 더 열어 봄
    let c = null; try { c = await vcWait(card, 7000, 200); } catch {}
    if (!c) { MapView.search({ ...p, lat: +p.lat, lng: +p.lng }); try { c = await vcWait(card, 9000, 200); } catch { if (!carP) return `${p.q} 장소 카드를 못 열었어요`; } }
    if (how === 'bus') {
      const b = (card() || c).querySelector('[data-pcb=bus]');
      if (!b) { flash('.ord-a.pub'); return `${p.q} 대중교통 버튼을 눌러 주세요`; }
      b.click();
      try { await vcWait(() => { const e = card(); return e && !/대중교통 찾는 중/.test(e.textContent) && e.querySelector('.kb, .ln.err, .ln') && !e.querySelector('[data-pcb=bus]') ? e : null; }, 15000, 300); } catch {}
      const e = card(), t = e ? e.textContent : '';
      return /걸어갈 만큼/.test(t) ? `${p.q}는 걸어갈 만큼 가까워요` : e && e.querySelector('.kb') ? `${p.q}까지 대중교통 경로예요` : `${p.q} 대중교통을 못 찾았어요`;
    }
    if (how === 'walk') { flash('.pc-go .ord-a.wk, .pc-go .sb-w a'); return `${p.q} 찾았어요. 도보 버튼을 눌러 주세요`; }
    flash('.pc-go .ord-a:not(.wk):not(.pub)');
    // 🚗 / ⏱ 남은 시간: "엠플러스광주까지 차로 약 3시간 10분, 285킬로예요. 오후 4시 20분쯤 도착해요"
    let r; try { r = await carP; } catch (e) { return `${p.q}까지 시간을 계산하지 못했어요. ${(e && e.message) || ''}`.trim(); }
    const at = new Date(Date.now() + r.min * 60000), now = new Date();
    const day = at.toDateString() === now.toDateString() ? '' : '내일 ';
    const hh = at.getHours(), clock = `${day}${hh < 12 ? '오전' : '오후'} ${hh % 12 || 12}시${at.getMinutes() ? ' ' + at.getMinutes() + '분' : ''}`;
    const kmv = r.km < 10 ? r.km.toFixed(1) : Math.round(r.km);
    return `${p.q}까지 차로 약 ${fmtMin(r.min)}, ${kmv}킬로예요. ${clock}쯤 도착해요`;
  }
  let vcLastDest = null; // 마지막으로 말한 목적지 { dest, t } (30분 동안 "출발"·"가자"의 목적지)
  // 말한 이름이 아는 CCTV 이름에 들어 있으면 (서광주·산월IC…) 지도 대신 CCTV 검색
  function vcCamHit(q) {
    const k = q.replace(/\s/g, '').toLowerCase(); if (k.length < 2) return false;
    const names = [...state.stars.map(s => s.name), ...state.menus.flatMap(m => m.items.map(it => it.find || it.name)), ...(indexList('ex') || []).map(c => c.name)];
    return names.some(n => String(n || '').replace(/\s/g, '').toLowerCase().includes(k));
  }
  // 🪞 거울·🔍 돋보기: 블박 화면을 열고 카메라가 켜지면 그 화면으로 (녹화 중이면 magOpen이 멈출지 물어봄)
  async function vcMag(mode) {
    vcClean();
    if (mag.on) return '';
    if (state.mode !== 'bb') { setMode('bb'); window.scrollTo(0, 0); }
    await vcWait(() => bb.open, 15000, 200);
    await magOpen(mode);
    return mode === 'mir' ? '거울 열었어요' : '돋보기 열었어요';
  }
  function vcGo(m, say) {
    vcClean(); setMode(m);
    if (m === 'cctv' && state.view !== 'home') setView('home');
    window.scrollTo(0, 0); return say;
  }
  // 날씨면 날씨 탭, 교통·도구면 지도 탭의 그 화면 (지도가 처음이면 다 뜰 때까지 기다림)
  //   quiet(기본): 교통 화면이어도 내 위치 지도로 옮기지 않음 (말한 지역·장소로 가는 명령이 GPS가 늦게 와서 되돌려지지 않게)
  //   "교통"이라고만 말하면 교통 버튼을 누른 것처럼 내 위치로 (quiet=false)
  async function vcMap(view, quiet = true) {
    vcClean(); setMode(view === 'weather' ? 'wx' : 'map'); window.scrollTo(0, 0);
    await vcWait(() => window.MapView && window.MapView.view && window.MapView.view(view, quiet), 25000, 200);
  }
  async function vcMapOpen(view, say) { await vcMap(view, false); return say; }
  // 지도 검색용: 끝 문장부호와 '찾아 줘·가자·어디야' 같은 끝말은 뺌
  const vcPlaceQ = s => voiceAddrClean(String(s || '')).replace(/[.,?!~]/g, ' ').replace(/\s*(찾아\s*줘|찾아\s*봐|검색\s*(해\s*줘)?|가\s*자|가\s*줘|어디\s*(야|있어|에\s*있어)?|알려\s*줘|보여\s*줘)\s*$/, '').replace(/\s+/g, ' ').trim();
  // 지도 탭을 열고 🔍 검색 창에 그 말을 넣어 카카오 후보를 보여 줌 (고르면 지도가 그곳으로) → "광주 송정역 후보 5곳이에요"
  async function vcPlace(q, alts) {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true); oshOpenMap();
    $('#oshQ').value = q; $('#oshQ').blur(); // 키보드는 안 띄움 (후보가 다 보이게)
    const qs = [q, ...soundAlikes(q)];
    for (const a0 of alts || []) { const a = vcPlaceQ(a0); if (a.length >= 2 && qs.length < 5 && !qs.includes(a)) qs.push(a); }
    osh.vq = { text: q, qs }; oshSearch(true);
    try { await vcWait(() => !oshShown() || osh.list !== null, 10000); } catch {}
    const n = osh.list ? osh.list.length : 0;
    return n ? `${q} 후보 ${n}곳이에요` : `${q}는 못 찾았어요`;
  }
  async function vcWeatherView(say) { await vcMap('weather'); return say; }
  // 도시 날씨 창 + "광주 지금 3도, 앞으로 6시간 동안 비나 눈 소식은 없어요" (자료가 8초 안에 안 오면 '열었어요'만)
  async function vcWeather(city) {
    await vcMap('weather');
    wxCityOpen(city);
    const c = WC[city], g = wxGrid(c[0], c[1]);
    let n = null; try { n = await vcWait(() => { const x = wxNow(g, 0); return x && x.temp != null ? x : null; }, 8000, 300); } catch {}
    if (!n) return `${city} 날씨 열었어요`;
    const us = wxUltraSummary(wxUltraHours(g));
    const tmp = n.temp < 0 ? `영하 ${-n.temp}도` : `${n.temp}도`;
    // 짧게: 비·눈 양(1시간에 ○밀리)은 빼고, 소식이 없으면 '비 소식 없어요'
    const rain = us && us.say ? us.say.replace(/, 1시간에 [^.]*/, '').replace('앞으로 6시간 동안 비나 눈 소식은 없어요', '비 소식 없어요') : '';
    return `${city} 지금 ${tmp}${rain ? ', ' + rain : ''}`;
  }
  // 내 위치: 앱이 쌓아 둔 위치가 2분 안이면 그것, 아니면 GPS를 새로
  function vcPos() {
    const P = trk.pts[trk.pts.length - 1];
    if (P && Date.now() - P.t < 120000) return Promise.resolve(P);
    return new Promise((ok, no) => {
      if (!navigator.geolocation) { no(new Error('이 기기에서는 위치를 쓸 수 없어요')); return; }
      navigator.geolocation.getCurrentPosition(p => { trkPush(p.coords); ok({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        e => no(new Error(e.code === 1 ? '위치 권한이 꺼져 있어요' : '위치를 못 찾았어요')), { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
    });
  }
  // 🧭 따라가기: 지도의 따라가기 버튼을 대신 누름 (잠시 멈춤이면 켤 때는 바로 다시, 끌 때는 다시 켠 뒤 끔)
  async function vcFollow(on) {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true);
    const b = $('#mapBox [data-l="follow"]');
    if (!b) throw new Error('이 기기에서는 따라가기를 쓸 수 없어요');
    const st = () => b.classList.contains('on') ? (/멈춤/.test(b.textContent) ? 'pause' : 'on') : 'off';
    if (on) { if (st() !== 'on') b.click(); return '따라가기 시작해요'; }
    for (let i = 0; i < 2 && st() !== 'off'; i++) b.click();
    return '따라가기를 껐어요';
  }
  // 지역 지도: 지도 탭(교통·도구 중 보던 것)을 열고 카카오 지도·로드뷰가 열려 있으면 닫은 뒤 그 지역 지도로
  async function vcRegion(n, nm) {
    await vcMap(mapTabView && mapTabView !== 'weather' ? mapTabView : 'traffic');
    mapSheetClose(true);
    for (let i = 0; i < 3 && MapView.back && MapView.back(); i++);
    if (MapView.region) MapView.region(n);
    return `${nm} 지도예요`;
  }
  // 📡 레이더: 도시면 그 도시 날씨 창을 열고 그 창의 📡 레이더영상을 누른 것처럼 (✕ 닫으면 도시 창으로), 아니면 레이더만
  async function vcRdr(city) {
    await vcMap('weather');
    if (city === 'here') { const p = await vcPos(), d = n => kmBetween(p.lat, p.lng, WC[n][0], WC[n][1]); city = Object.keys(WC).reduce((a, b) => d(b) < d(a) ? b : a); }
    if (city) { wxCityOpen(city); rdrOpen({ wx: city, cs: wx.cs, brf: false }); return `${city} 레이더영상이에요`; }
    rdrOpen(null); return '경로 레이더영상이에요';
  }
  async function vcWeatherHere() {
    const p = await vcPos(), d = n => kmBetween(p.lat, p.lng, WC[n][0], WC[n][1]);
    return vcWeather(Object.keys(WC).reduce((a, b) => d(b) < d(a) ? b : a));
  }
  // 검색 창을 열고 이름으로 검색 → "정읍 휴게소 2곳이에요"
  const VC_SEL = { food: '#results .food-card', ev: '#results .rest', cctv: '#results .row' };
  function vcSheet(type) {
    vcClean();
    if (type === 'cctv' && !state.key) { openSettings(); throw new Error('CCTV는 인증키가 있어야 해요'); }
    setMode(type); window.scrollTo(0, 0);
  }
  // 🎤 CCTV 검색: 고속도로 → 광주시내 → 국도 탭 순서로 찾아 가장 비슷한 CCTV가 있는 탭에서 바로 재생
  //   이름이 똑같은 게 있으면 그 탭에서 바로 멈춤 (고속도로가 먼저). 고속도로·광주시내 둘 다 없을 때만 국도 (목록이 커서)
  //   찾는 동안(srProbe)은 탭마다 재생하지 않고, 고른 탭에서 한 번만
  const SR_TN = { ex: '고속도로', gj: '광주시내', its: '국도' };
  async function vcCctvSearch(name) {
    vcSheet('cctv');
    const qn = srNorm(name); srVoiceQ = qn; srProbe = true;
    openSheet('star', name);
    const res = []; let pick = null;
    try {
      for (const t of ['ex', 'gj', 'its']) {
        if (t === 'its' && res.some(r => r.best > 0)) break;
        if (!$('#sheet').classList.contains('show')) return '';
        await srSetType(t);
        const list = indexList(t) || [], rows = $$('#results .row[data-id]');
        let best = 0; for (const r of rows) { const c = list.find(x => x.id === r.dataset.id); if (c) best = Math.max(best, srSim(qn, c)); }
        res.push({ t, best, n: rows.length });
        if (best >= 1000) { pick = res[res.length - 1]; break; }
      }
      if (!pick) pick = res.reduce((a, b) => b.best > a.best ? b : a, res[0]);
    } finally { srProbe = false; }
    if (!$('#sheet').classList.contains('show')) return '';
    if (state.searchType !== pick.t) await srSetType(pick.t); else srAutoPlay();
    await new Promise(r => setTimeout(r, 200));
    const pr = $('#results .row.playing .place'), tn = pick.t === 'ex' ? '' : SR_TN[pick.t] + ' ';
    if (pr) return `${tn}${pr.textContent} CCTV 재생해요`;
    return pick.n ? `${name} CCTV ${pick.n}개예요` : `${name} CCTV는 못 찾았어요`;
  }
  async function vcSearch(type, name) {
    if (type === 'cctv') return vcCctvSearch(name);
    vcSheet(type);
    srVoiceQ = type === 'cctv' ? srNorm(name) : ''; // 🎤로 찾은 CCTV: 결과가 여러 개여도 가장 비슷한 것을 바로 재생 (srAutoPlay)
    openSheet(type === 'cctv' ? 'star' : type, name);
    let n = 0;
    try { await vcWait(() => !/불러오는 중/.test($('#results').textContent) && ($('#results .hint') || $(VC_SEL[type])), 12000); n = $$(VC_SEL[type]).length; } catch {}
    if (type === 'cctv' && n) {
      await new Promise(r => setTimeout(r, 200));
      const pr = $('#results .row.playing .place');
      if (pr) return n === 1 ? `${name} CCTV 재생해요` : `${pr.textContent} CCTV 재생해요`;
    }
    return n ? `${name} ${VC_TN[type]} ${n}${type === 'cctv' ? '개예요' : '곳이에요'}` : `${name} ${VC_TN[type]}는 못 찾았어요`;
  }
  // 검색 창 📍 내 주변 → "하행 앞쪽 안성휴게소, 1.8킬로예요"
  // 🎤 내 주변 CCTV: 고속도로 위(고속도로 CCTV 800m 안 또는 휴게소·쉼터 1.2km 안)면 [고속도로] 탭 하행·상행 30km,
  //   아니면 [전체] 탭(고속도로·국도·광주시내 섞어서 가까운 순) 10km. 거리를 말하면 그 거리 (5~100km)
  async function vcCctvNear(num) {
    const p = await vcPos();
    const hw = camsNear(p.lat, p.lng, 800, 1).length > 0 || (mapRests() || []).some(o => kmBetween(p.lat, p.lng, o.lat, o.lng) <= 1.2);
    const k = Math.min(100, Math.max(5, num || (hw ? 30 : 10)));
    return vcNear('cctv', k, hw ? 'ex' : 'all');
  }
  // 🎤 "수원역 주변 CCTV": 카카오에서 그곳을 찾아(첫 후보) 그 자리 가운데 [전체] 탭 10km (말한 거리면 그 거리, 5~100km)
  async function vcCctvPlace(name, num) {
    let list = []; try { list = await kkSuggestMany([name, ...soundAlikes(name)].slice(0, 3)); } catch {}
    if (!list.length) throw new Error(`'${name}'을 찾지 못했어요`);
    const p = list[0], k = Math.min(100, Math.max(5, num || 10));
    vcSheet('cctv'); openSheet('star');
    if (!$('#sheet').classList.contains('show')) return '';
    if (state.searchType !== 'all') { srProbe = true; try { await srSetType('all'); } finally { srProbe = false; } }
    Object.assign(near, { km: k, lat: +p.lat, lng: +p.lng, acc: 0, t: Date.now(), st: '', tab: '', tabUser: false, at: p.q }); near.run++;
    nearBarPaint(); $('#results').scrollTop = 0;
    await renderResults();
    const card = $('#results .row[data-id]');
    if (!card) return `${p.q} 주변 ${k}킬로 안에 CCTV가 없어요`;
    const c = (indexList('all') || []).find(x => x.id === card.dataset.id) || {};
    const nm = (c.type && c.type !== 'ex' ? SR_TN[c.type] + ' ' : '') + $('.place', card).textContent.trim();
    const d = (($('.near-km', card) || {}).textContent || '').replace('km', '킬로');
    return `${p.q} 주변 가장 가까운 곳은 ${nm}, ${d}예요`;
  }
  async function vcNear(type, km, st) {
    vcSheet(type); openSheet(type === 'cctv' ? 'star' : type);
    if (st && state.searchType !== st) { srProbe = true; try { await srSetType(st); } finally { srProbe = false; } }
    nearPick(km);
    await vcWait(() => near.st.startsWith('⚠') || $('#results .near-info'), 25000);
    if (near.st.startsWith('⚠')) return near.st.replace(/^⚠\s*/, '');
    const card = $('#results .sr-cards:not(.near-passed) .rest, #results .sr-cards:not(.near-passed) .food-card, #results .row');
    if (!card) return `반경 ${km}킬로 안에 없어요`;
    // [전체] 탭이면 어디 CCTV인지도 ("가장 가까운 곳은 광주시내 풍암IC")
    const ct = type === 'cctv' && state.searchType === 'all' ? ((indexList('all') || []).find(x => x.id === card.dataset.id) || {}).type : '';
    const nm = type === 'cctv' ? (ct && ct !== 'ex' ? SR_TN[ct] + ' ' : '') + $('.place', card).textContent : $('.name', card).firstChild.textContent;
    const d = ($('.near-km', card) || {}).textContent || '', dir = near.tab === 'down' ? '하행' : near.tab === 'up' ? '상행' : '';
    return `${dir} ${trkDir() === near.tab ? '앞쪽' : '가장 가까운 곳은'} ${nm.trim()}, ${d.replace('km', '킬로')}예요`.trim();
  }
  // 지도 도구 📡 내 위치 가운데 반경
  async function vcRadar(km) {
    const p = await vcPos();
    await vcMap('tool');
    if (!(window.MapView.radarAt && window.MapView.radarAt(p.lat, p.lng, km, '내 위치'))) throw new Error('반경을 그리지 못했어요');
    return `반경 ${km}킬로 그렸어요`;
  }
  // 장소 반경: 카카오에서 그곳을 찾아(첫 후보) 도구 화면에 반경 원 ("안양역 반경 50km")
  async function vcRadarPlace(name, km) {
    let list = []; try { list = await kkSuggestMany([name, ...soundAlikes(name)].slice(0, 3)); } catch {}
    if (!list.length) throw new Error(`'${name}'을 찾지 못했어요`);
    const p = list[0];
    await vcMap('tool');
    if (!(window.MapView.radarAt && window.MapView.radarAt(+p.lat, +p.lng, km, p.q))) throw new Error('반경을 그리지 못했어요');
    return `${p.q} 반경 ${km}킬로 그렸어요`;
  }
  // 지도 도구 📤 위치 보내기 (지도가 위치를 받아 보내기 창을 엶)
  async function vcSendMe() { await vcMap('tool'); window.MapView.sendMe(); return '위치 보내기 열었어요'; }

  // =====================================================================
  // 설정
  // =====================================================================
  const dlg = $('#settings');

  // ---------- 화면 테마 (자동 / 다크 / 라이트 / 크림 / 민트 / 파스텔 / 판타스틱) ----------
  //   크림·민트·파스텔·판타스틱은 라이트 위에 색만 덮어씀 (data-theme='light' + data-skin). 값은 상단 표시줄 색
  const SKINS = { cream: '#f5eedf', mint: '#e8f6f2', pastel: '#f7eefa', fantastic: '#ff3cac' };
  const THEMES = ['auto', 'dark', 'light', ...Object.keys(SKINS)];
  let uiTheme = THEMES.includes(store.str('ui.theme')) ? store.str('ui.theme') : 'auto';
  const lightMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function applyTheme() {
    const skin = SKINS[uiTheme], root = document.documentElement;
    root.dataset.theme = skin ? 'light' : uiTheme;
    if (skin) root.dataset.skin = uiTheme; else delete root.dataset.skin;
    const light = !!skin || uiTheme === 'light' || (uiTheme === 'auto' && lightMQ && lightMQ.matches); // 시작 화면도 테마를 따름
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = skin || (light ? '#f1f3f6' : '#0f1216'); // 휴대폰 상단 표시줄 색
    $$('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.theme === uiTheme));
  }
  if (lightMQ) (lightMQ.addEventListener ? lightMQ.addEventListener('change', applyTheme) : lightMQ.addListener(applyTheme));
  $('#themeSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-theme]'); if (!b) return;
    uiTheme = b.dataset.theme; store.set('ui.theme', uiTheme); applyTheme(); // 누르는 즉시 적용
  });

  // ---------- 지도 글자 크기 (보통 / 크게): 누르는 즉시 적용, 휴대폰에 저장 ----------
  let mapBig = store.str('ui.mapBig') === '1';
  const paintBig = () => $$('#bigSeg button').forEach(b => b.classList.toggle('on', (b.dataset.big === '1') === mapBig));
  $('#bigSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-big]'); if (!b) return;
    mapBig = b.dataset.big === '1'; store.set('ui.mapBig', mapBig ? '1' : '0'); paintBig();
    if (window.MapView && window.MapView.setBig) window.MapView.setBig(mapBig);
  });
  paintBig();

  // ---------- 화면 꺼짐 방지: 앱이 보이는 동안 늘 (설정 없음) ----------
  // 다른 앱으로 가거나 화면을 끄면 휴대폰이 알아서 풀고, 돌아오면 다시 켬. 안 되는 휴대폰이면 그냥 지나감
  let wakeLk = null, wakeBusy = false;
  async function wakeOn() {
    if (!('wakeLock' in navigator) || document.hidden || wakeLk || wakeBusy) return;
    wakeBusy = true;
    try { wakeLk = await navigator.wakeLock.request('screen'); wakeLk.addEventListener('release', () => { wakeLk = null; }); }
    catch {}
    finally { wakeBusy = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeOn(); });
  // 처음에 거절되는 휴대폰도 있어서 화면을 누를 때도 한 번 더 (이미 켜져 있으면 아무것도 안 함)
  document.addEventListener('pointerdown', wakeOn, { passive: true });
  wakeOn();

  // ---------- 🧭 길찾기 버튼 (네비 오더): 켜 둔 앱만 보임. 묶음(자동차·대중교통·도보)마다 하나는 남김 ----------
  const NAV_GROUPS = [['kakao', 'naver', 'tmap'], ['kakaobus', 'naverbus'], ['kakaowalk', 'naverwalk']];
  // 처음 켜 둘 것: 모두 (도보만 네이버도보 하나, 카카오도보는 설정에서 켬)
  const NAV_DEF = NAV_GROUPS.flat().filter(k => k !== 'kakaowalk');
  const navApps = new Set(store.get('ui.navApps', NAV_DEF, v => Array.isArray(v)));
  // 휴대폰마다 한 번만: 도보 묶음이 처음 생길 때 카카오도보도 저절로 켜졌던 것을 끄고 네이버도보만 (그 뒤로는 설정에서 고른 대로)
  //   (store.get은 '1'을 숫자 1로 읽어서 글자 그대로 읽는 store.str로 비교)
  if (store.str('ui.navWalk.v2') !== '1') {
    navApps.delete('kakaowalk'); navApps.add('naverwalk');
    store.set('ui.navApps', [...navApps]); store.set('ui.navWalk.v2', '1');
  }
  // 저장값이 이상해서 한 묶음이 다 꺼져 있으면 그 묶음은 처음 값으로 (도보는 네이버도보)
  NAV_GROUPS.forEach(g => { if (!g.some(k => navApps.has(k))) g.filter(k => NAV_DEF.includes(k)).forEach(k => navApps.add(k)); });
  const navOn = k => navApps.has(k);
  const paintNav = () => $$('#navSet [data-nav]').forEach(b => b.classList.toggle('on', navOn(b.dataset.nav)));
  $('#navSet').addEventListener('click', e => {
    const b = e.target.closest('[data-nav]'); if (!b) return;
    const k = b.dataset.nav, g = NAV_GROUPS.find(x => x.includes(k));
    if (navOn(k)) {
      // 묶음의 마지막 하나는 못 끔
      // 안내 글을 잠깐 흔들어 노랗게 (1.5초 뒤 원래대로)
      if (g.filter(navOn).length <= 1) { const n = $('#navNote'); n.classList.remove('warn'); void n.offsetWidth; n.classList.add('warn'); clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('warn'), 1500); return; }
      navApps.delete(k);
    } else navApps.add(k);
    store.set('ui.navApps', [...navApps]); paintNav(); ordPaintSoon(); // 누르는 즉시 적용
  });
  paintNav();

  // ---------- ⛽ 주유소 가격 정보 표시 (끄기 / 켜기): 누르는 즉시 적용 ----------
  const paintFuel = () => $$('#fuelSeg button').forEach(b => b.classList.toggle('on', (b.dataset.fuel === '1') === fuelPrice));
  $('#fuelSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-fuel]'); if (!b) return;
    fuelPrice = b.dataset.fuel === '1'; store.set('ui.fuelPrice', fuelPrice ? '1' : '0'); paintFuel();
    // 켰는데 하루 지난 값이면 새로 받기
    if (fuelPrice) facLoadPart('fuel').then(foodPaintSoon, () => {});
    foodPaintSoon();
  });
  paintFuel();

  // ⋯ 메뉴 밖을 누르면 닫기
  document.addEventListener('click', e => {
    if (!e.target.closest('.moremenu') && !e.target.closest('[data-act="more"]')) $$('.moremenu').forEach(x => { x.hidden = true; });
  });
  // ⛶ 크게 보기: 크롬 전체 화면은 하단에 크롬 안내 팝업이 떠서 안 씀. 그 영상 칸을 화면 가득 (세로 화면이면 CSS로 90도 돌림)
  // 닫기: ✕ · 영상 아무 데나 누르기 · 휴대폰 뒤로 가기. ◀ ▶ ☆ '다시 연결' 같은 버튼은 크게 보기 중에도 그대로 동작
  function bigOpen(sc) {
    if (!sc) return;
    if (bigEl) bigClose();
    bigEl = sc; sc.classList.add('big'); document.documentElement.classList.add('bigOn');
    const x = document.createElement('button'); x.className = 'obtn bigx'; x.dataset.bigx = ''; x.title = '닫기'; x.textContent = '✕';
    ($('.ov.tr', sc) || sc).appendChild(x);
    const h = document.createElement('div'); h.className = 'bighint'; h.textContent = '화면을 누르면 닫혀요'; sc.appendChild(h);
    // 영상 칸이 다른 이유로 사라지면(목록을 새로 그림 등) 크게 보기도 끝냄
    bigWatch = setInterval(() => { if (bigEl && !bigEl.isConnected) bigClose(); }, 1000);
    histOverlay();
  }
  function bigClose(fromHistory) {
    if (!bigEl) return;
    const sc = bigEl; bigEl = null; clearInterval(bigWatch);
    sc.classList.remove('big'); document.documentElement.classList.remove('bigOn');
    $$('.bigx, .bighint', sc).forEach(x => x.remove());
    if (!fromHistory) histOverlayClosed();
  }
  // 먼저 받아서(capture) 크게 보기 중 영상을 누른 것은 다른 곳(카드 다시 재생 등)으로 가지 않게
  document.addEventListener('click', e => {
    if (bigEl && bigEl.contains(e.target)) {
      if (e.target.closest('[data-bigx]') || !e.target.closest('button, .moremenu')) { e.stopPropagation(); bigClose(); }
      return;
    }
    const b = e.target.closest('[data-fs]'); if (!b) return;
    e.stopPropagation(); bigOpen(b.closest('.screen'));
  }, true);
  // (예전의 '설치 앱은 세로로 고정'은 뺐음: 블박은 가로가 기본. 화면 방향은 휴대폰 자동 회전 설정을 따름)

  // =====================================================================
  // 🎥 블박: 뒤쪽 카메라를 가로 전체 화면으로 실시간으로 보면서, 10분 단위 영상으로 폰 안(앱 저장공간)에 반복 저장
  //   · mp4로 저장 (폰이 mp4 녹화를 못 하면 webm)
  //   · 정한 개수(설정, 기본 36개 = 6시간)를 넘으면 가장 오래된 파일부터 지움. 저장공간이 모자라면 그 전에도 지움
  //   · 🖼 갤러리로 이동 = 다운로드 폴더로 꺼냄 (갤러리에서 보이고, 반복 녹화로 지워지지 않음)
  //   · 이 화면이 켜져 있고 앱이 앞에 있을 때만 녹화 (브라우저가 뒤에서 카메라 쓰는 것을 막음)
  // =====================================================================
  const BB_SEG_MS = 10 * 60 * 1000, BB_KEEPS = [6, 12, 24, 36], BB_RE = /^bb-(\d{8})-(\d{6})\.(mp4|webm)$/;
  // want: 녹화를 켜 둔 상태 (앱을 내렸다 돌아오면 다시 녹화), active: 아직 쓰는 중인 파일 이름
  const bb = { open: false, stream: null, seg: null, want: false, busy: false, timer: null, tick: null, t0: 0, wake: null, ext: '', noMic: false,
    mic: store.str('bb.mic', '1') !== '0', active: new Set(), kept: new Set(store.get('bb.kept', [], Array.isArray)), playUrl: null, msgT: null,
    gps: null, gpsW: null, gpsDenied: false, locked: false, ui: null, dim: false, dimRec: false, dimMoved: 0, touch: 0, introT: null, saveErr: false, failAt: 0,
    sent: store.get('bb.sent', {}, v => v && typeof v === 'object' && !Array.isArray(v)), saving: false, sentT: null, // sent: 갤러리로 보낸 때 {파일 이름: 시각}
    lock: new Set(store.get('bb.lock', [], Array.isArray)) }; // 🔒 보호한 영상: 자동·전체·선택·지난 영상 지우기에서 모두 빠짐
  // 🔍 돋보기 상태 (z: 고른 배율, hw: 카메라가 직접 키운 배율, css: 화면에서 더 키운 배율, pz: 멈춘 화면을 손가락으로 키우고 옮긴 것)
  //   ic: 고화질 사진 찍기(ImageCapture), dev: 고른 렌즈(없으면 기본 뒤 카메라), devs: 뒤 카메라 목록
  const mag = { on: false, busy: false, grabbing: false, stream: null, track: null, ic: null, z: [2, 4, 6, 8, 10].includes(+store.str('mag.z', '2')) ? +store.str('mag.z', '2') : 2, hw: 1, css: 2, fz: 2,
    dev: store.str('mag.dev', ''), devs: [], mode: 'bb', capRes: null, capOut: null, // mode: 'bb' 블박 돋보기 / 'cap' adb·OCR 사진 찍기 / 'mir' 🪞 거울
    light: store.str('mag.light', '0') === '1', bright: store.str('mag.bright', '0') === '1', // 🪞 거울: 💡 화면 조명 · ☀ 밝게
    torch: false, frozen: false, sharp: store.str('mag.sharp', '0') === '1', pz: { s: 1, x: 0, y: 0 }, msgT: null, hintT: null, afT: null, ringT: null };
  const BB_SENT_MS = 30 * 60000; // 갤러리로 보낸 영상의 앱 안 원본은 30분 뒤 지움 (그 사이 갤러리에 들어왔는지 확인할 수 있게)
  // 화면 보호 자동: 0 = 끄기(기본), 60 = 1분, 180 = 3분 동안 안 만지면
  const bbDimAuto = () => { const v = +store.str('bb.dim', '0'); return [0, 60, 180].includes(v) ? v : 0; };
  const bbKeep = () => { const n = +store.str('bb.keep', '36'); return BB_KEEPS.includes(n) ? n : 36; };
  // 영상 글자: 늘 날짜·시간·속도·위치 좌표 (블랙박스 증거로 꼭 필요해서 끄는 설정은 없앰. 예전 값 0·1 = 안 넣음·위치 빼고, 지금은 늘 2)
  const bbOv = () => 2;
  // 화질: 1080 (기본, 약 3Mbps → 10분 약 230MB) / 720 (약 1.3Mbps → 10분 약 100MB)
  const bbRes = () => store.str('bb.res', '1080') === '720' ? 720 : 1080;
  const bbSegMB = () => bbRes() === 1080 ? 230 : 100;
  const bb2 = n => String(n).padStart(2, '0');
  const bbStamp = d => `${d.getFullYear()}${bb2(d.getMonth() + 1)}${bb2(d.getDate())}-${bb2(d.getHours())}${bb2(d.getMinutes())}${bb2(d.getSeconds())}`;
  const bbStart = name => { const m = BB_RE.exec(name); return m ? new Date(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6), +m[2].slice(0, 2), +m[2].slice(2, 4), +m[2].slice(4)).getTime() : 0; };
  const bbHM = t => { const d = new Date(t); return `${bb2(d.getHours())}:${bb2(d.getMinutes())}`; };
  const bbSize = b => !b ? '0MB' : b >= 1e9 ? (b / 1e9).toFixed(1) + 'GB' : Math.max(1, Math.round(b / 1e6)) + 'MB';
  const bbClock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + bb2(Math.floor(s / 60) % 60) + ':' + bb2(s % 60); };
  let bbDirP = null;
  const bbDir = () => bbDirP || (bbDirP = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('bb', { create: true })).catch(e => { bbDirP = null; throw e; }));
  function bbErrText(e) {
    const n = e && e.name;
    if (n === 'NotAllowedError') return '카메라 권한이 꺼져 있어요.\n주소창 왼쪽 자물쇠(또는 휴대폰 설정 → 앱 → 크롬 → 권한)에서 카메라·마이크를 허용해 주세요.';
    if (n === 'NotReadableError') return '다른 앱이 카메라를 쓰고 있어요.\n그 앱을 닫고 다시 눌러 주세요.';
    if (n === 'NotFoundError') return '카메라를 찾지 못했어요.';
    const t = (e && e.message) || String(e);
    if (n === 'QuotaExceededError' || /quota|space|NoModificationAllowed|disk/i.test(t)) return '저장공간이 부족해요.'; // 저장공간 부족 (영어 오류를 알아듣게)
    return t;
  }
  function bbMsg(t, ms) {
    const el = $('#bbMsg'); clearTimeout(bb.msgT);
    if (t && t.startsWith('⚠')) bbDimOff(); // 문제가 생기면 화면 보호를 풀어 바로 보이게
    el.textContent = t || ''; el.hidden = !t;
    if (t && ms) bb.msgT = setTimeout(() => { el.hidden = true; }, ms);
  }
  // 녹화 형식: mp4(H.264) 먼저. 소리 트랙이 없으면 영상 코덱만
  function bbMime(stream) {
    const MR = window.MediaRecorder; if (!MR) return null;
    const au = stream.getAudioTracks().length > 0;
    const list = au ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const t = list.find(x => { try { return MR.isTypeSupported(x); } catch { return false; } });
    return t ? { type: t, ext: t.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
  }
  // 파일 쓰기: 작업 스레드(worker)에서 바로 쓰기 → 쓰는 즉시 파일에 들어가서 앱이 갑자기 꺼져도 그때까지 영상이 남음
  // (못 쓰는 브라우저면 보통 쓰기: 파일을 닫을 때 한꺼번에 저장됨)
  let bbWkUrl = null;
  const BB_WK = `let h=null,at=0;onmessage=async e=>{const m=e.data;try{if(m.op==='open'){const r=await navigator.storage.getDirectory();const d=await r.getDirectoryHandle('bb',{create:true});const f=await d.getFileHandle(m.name,{create:true});h=await f.createSyncAccessHandle();at=h.getSize();}else if(m.op==='write'){at+=h.write(new Uint8Array(m.buf),{at});h.flush();}else if(m.op==='close'){if(h){h.flush();h.close();h=null;}}postMessage({id:m.id});}catch(err){postMessage({id:m.id,err:String(err&&err.message||err)});}};`;
  async function bbWriter(name) {
    let w = null;
    try {
      if (!bbWkUrl) bbWkUrl = URL.createObjectURL(new Blob([BB_WK], { type: 'text/javascript' }));
      w = new Worker(bbWkUrl);
      let id = 0; const wait = new Map();
      w.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); if (e.data.err) p[1](new Error(e.data.err)); else p[0](); };
      const call = (m, tr) => new Promise((ok, no) => { m.id = ++id; wait.set(m.id, [ok, no]); w.postMessage(m, tr || []); });
      await call({ op: 'open', name });
      const wk = w;
      return { write: async blob => { const buf = await blob.arrayBuffer(); await call({ op: 'write', buf }, [buf]); }, close: async () => { try { await call({ op: 'close' }); } finally { wk.terminate(); } } };
    } catch { if (w) w.terminate(); }
    const fh = await (await bbDir()).getFileHandle(name, { create: true });
    const ws = await fh.createWritable();
    return { write: blob => ws.write(blob), close: () => ws.close() };
  }
  // 카메라: 뒤쪽 카메라 1280×720 (가로). 마이크 권한이 없으면 영상만
  function bbCam() {
    if (bb.camP) return bb.camP; // 켜는 중이면 그것을 같이 기다림
    const p = bb.camP = bbCam0().finally(() => { if (bb.camP === p) bb.camP = null; });
    return p;
  }
  async function bbCam0() {
    if (mag.on) return null; // 🔍 돋보기가 카메라를 쓰는 중
    if (bb.stream && bb.stream.getVideoTracks().some(t => t.readyState === 'live')) return bb.stream;
    bbCamStop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 브라우저에서는 카메라를 쓸 수 없어요.\n크롬이나 설치한 앱으로 열어 주세요.');
    const r = bbRes(), video = { facingMode: { ideal: 'environment' }, width: { ideal: r === 1080 ? 1920 : 1280 }, height: { ideal: r }, frameRate: { ideal: 30 } };
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ video, audio: true }); bb.noMic = false; }
    catch (e) {
      if (!e || !['NotAllowedError', 'NotFoundError', 'NotReadableError', 'OverconstrainedError'].includes(e.name)) throw e;
      s = await navigator.mediaDevices.getUserMedia({ video }); bb.noMic = true;
    }
    if (!bb.open || mag.on) { s.getTracks().forEach(t => t.stop()); return null; } // 기다리는 사이 화면을 나감 (또는 🔍 돋보기를 엶)
    bb.stream = s; bbMicApply();
    const v = $('#bbVid'); v.srcObject = s; v.play().catch(() => {});
    // 영상 크기를 알아야 글자 넣을 그림판 크기를 정함
    if (!v.videoWidth) await new Promise(r => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
    return s;
  }
  // GPS: 블박 화면이 열려 있는 동안만
  //   속도: 폰이 주는 GPS 속도(가장 정확). 없으면 3초 이상 떨어진 정확한 두 위치 사이 거리 ÷ 시간
  //   (1초 간격으로 재면 위치가 몇 m만 튀어도 속도가 수십 km/h씩 튐) → 최근 2.5초 평균으로 보여 줌
  function bbGpsOn() {
    if (bb.gpsW != null || !navigator.geolocation || !bbOv()) return;
    bb.gpsH = []; bb.spdH = [];
    bb.gpsW = navigator.geolocation.watchPosition(p => {
      const c = p.coords, pt = p.timestamp || Date.now(), acc = c.accuracy || 0, lat = c.latitude, lng = c.longitude;
      const H = bb.gpsH, S = bb.spdH;
      H.push({ lat, lng, pt, acc }); while (H.length && pt - H[0].pt > 8000) H.shift();
      let v = c.speed != null && isFinite(c.speed) && c.speed >= 0 ? c.speed * 3.6 : null;
      if (v == null && acc <= 25) {
        let o = null; for (let k = H.length - 1; k >= 0; k--) if (pt - H[k].pt >= 3000 && H[k].acc <= 25) { o = H[k]; break; } // 3초 이상 전 정확한 위치 중 가장 최근 것 (멈추면 빨리 0으로)
        if (o) { const m = kmBetween(o.lat, o.lng, lat, lng) * 1000; v = m < (o.acc + acc) / 2 ? 0 : m / 1000 / ((pt - o.pt) / 3600000); } // 오차보다 덜 움직였으면 멈춘 것
      }
      if (v != null) S.push({ pt, v });
      while (S.length && pt - S[0].pt > 2500) S.shift();
      const spd = S.length ? S.reduce((a, s) => a + s.v, 0) / S.length : null;
      bb.gps = { lat, lng, spd, pt, t: Date.now() }; bb.gpsDenied = false;
    }, e => { if (e.code === 1) { bb.gpsDenied = true; bbGpsOff(); } }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  }
  function bbGpsOff() { if (bb.gpsW != null) { navigator.geolocation.clearWatch(bb.gpsW); bb.gpsW = null; } bb.gpsH = []; bb.spdH = []; }
  // GPS 속도 보정 (설정 🎥 블박, 기본 90%): 블박 화면과 영상 글자의 속도에만 곱함
  const bbSpdK = () => { const v = Math.round(+store.str('bb.spdk', '90')); return v >= 50 && v <= 150 ? v : 90; };
  const bbSpd = () => !bbGpsFresh() || bb.gps.spd == null ? null : bb.gps.spd < 4 ? 0 : Math.round(bb.gps.spd * bbSpdK() / 100); // 4km/h 미만은 멈춘 것으로 (위치 흔들림)
  const bbGpsFresh = () => bb.gps && Date.now() - bb.gps.t < 10000;
  // 영상 아래에 새길 글자: 2026-12-05 21:30:15   87 km/h   N35.15950 E126.85260
  function bbOvText() {
    const d = new Date(), g = bb.gps;
    const parts = [`${d.getFullYear()}-${bb2(d.getMonth() + 1)}-${bb2(d.getDate())} ${bb2(d.getHours())}:${bb2(d.getMinutes())}:${bb2(d.getSeconds())}`,
      bbSpd() != null ? `${bbSpd()} km/h` : '-- km/h'];
    if (bbOv() === 2) parts.push(g ? `${g.lat >= 0 ? 'N' : 'S'}${Math.abs(g.lat).toFixed(5)} ${g.lng >= 0 ? 'E' : 'W'}${Math.abs(g.lng).toFixed(5)}` : bb.gpsDenied ? '위치 권한 없음' : 'GPS 찾는 중');
    return parts.join('   ');
  }
  // 카메라 화면을 그림판에 옮겨 그리고 아래에 글자를 새긴 뒤, 그 그림판을 녹화 (소리는 카메라 것 그대로)
  //   크기는 파일 하나 동안 고정. 중간에 카메라 크기가 바뀌면 검은 여백을 두고 맞춰 그림
  function bbComp(cam) {
    const v = $('#bbVid'), w = v.videoWidth, h = v.videoHeight;
    if (!w || !h || !HTMLCanvasElement.prototype.captureStream) return null;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { alpha: false });
    const sh = Math.round(Math.min(w, h) * 0.065), pad = Math.round(sh * 0.4);
    const font = s => `bold ${s}px ui-monospace, "Roboto Mono", "Droid Sans Mono", monospace`;
    let fs = Math.round(sh * 0.62); g.font = font(fs);
    const wide = g.measureText('2026-12-05 21:30:15   188 km/h   N35.15950 E126.85260').width;
    if (wide > w - pad * 2) fs = Math.max(10, Math.floor(fs * (w - pad * 2) / wide));
    let on = true, txt = '', txtAt = 0;
    const next = () => { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw); };
    function draw() {
      if (!on) return;
      const vw = v.videoWidth, vh = v.videoHeight;
      if (vw === w && vh === h) g.drawImage(v, 0, 0, w, h);
      else if (vw && vh) { const k = Math.min(w / vw, h / vh), dw = vw * k, dh = vh * k; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(v, (w - dw) / 2, (h - dh) / 2, dw, dh); }
      const now = Date.now(); if (now - txtAt > 250) { txt = bbOvText(); txtAt = now; }
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, h - sh, w, sh);
      g.font = font(fs); g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(txt, pad, h - sh / 2);
      next();
    }
    draw();
    const out = cv.captureStream(30);
    cam.getAudioTracks().forEach(t => out.addTrack(t));
    return { stream: out, cv, stop() { on = false; out.getVideoTracks().forEach(t => t.stop()); } };
  }
  function bbCamStop() {
    if (bb.stream) bb.stream.getTracks().forEach(t => t.stop());
    bb.stream = null; const v = $('#bbVid'); if (v) v.srcObject = null;
  }
  const bbMicApply = () => { if (bb.stream) bb.stream.getAudioTracks().forEach(t => { t.enabled = bb.mic; }); };
  // 10분짜리 파일 하나 시작
  async function bbSegStart() {
    const s = bb.stream; if (!s) throw new Error('카메라가 꺼져 있어요');
    const m = bbMime(s); if (!m) throw new Error('이 브라우저는 영상 녹화를 지원하지 않아요.');
    bb.ext = m.ext;
    const name = `bb-${bbStamp(new Date())}.${m.ext}`;
    bb.active.add(name);
    let out;
    try { out = await bbWriter(name); } catch (e) { bb.active.delete(name); throw e; }
    // 글자 넣기를 켰으면 글자를 새긴 그림판을 녹화 (못 하면 카메라 그대로)
    let ov = null, rec;
    try {
      ov = bbOv() ? bbComp(s) : null;
      // 1080p 약 3Mbps (10분 약 230MB) / 720p 약 1.3Mbps (10분 약 100MB) + 소리 64kbps
      rec = new MediaRecorder(ov ? ov.stream : s, { mimeType: m.type, videoBitsPerSecond: bbRes() === 1080 ? 3000000 : 1300000, audioBitsPerSecond: 64000 });
    } catch (e) { if (ov) ov.stop(); bb.active.delete(name); out.close().catch(() => {}); throw e; }
    const seg = { name, rec, ov: !!ov, q: Promise.resolve(), t0: Date.now() };
    // 한 번이라도 못 쓰면 그 파일은 더 쓰지 않고 bbSaveFail이 처리 (중간이 빠진 mp4는 그 뒤로 재생이 안 됨)
    rec.ondataavailable = e => { if (e.data && e.data.size) seg.q = seg.q.then(() => { if (!seg.err) return out.write(e.data); }).catch(err => { if (seg.err) return; seg.err = err; bbSaveFail(seg, err); }); };
    seg.done = new Promise(res => { rec.onstop = () => { if (ov) ov.stop(); seg.q = seg.q.then(() => out.close()).catch(() => {}).then(() => { bb.active.delete(name); res(); }); }; });
    rec.start(1000); // 받는 대로 파일에 씀 (webm은 1초마다, mp4는 브라우저가 약 5초마다 내줌 → 앱이 갑자기 꺼져도 마지막 몇 초만 잃음)
    bb.seg = seg;
    // 미리보기 사진: 녹화 3초 뒤 화면 한 장을 작게 저장 (글자 새긴 그림판이 있으면 그것, 없으면 카메라 화면)
    setTimeout(() => { if (bb.active.has(name)) bbThBlob(ov ? ov.cv : $('#bbVid')).then(b => bbThPut(name, b)).catch(() => {}); }, 3000);
    clearTimeout(bb.timer); bb.timer = setTimeout(bbRotate, BB_SEG_MS);
    bbPrune();
    return seg;
  }
  // 10분마다: 새 파일을 먼저 시작하고 나서 이전 파일을 닫음 (끊기는 틈 없이)
  async function bbRotate() {
    const old = bb.seg; if (!old) return;
    try { await bbSegStart(); }
    catch (e) { bbMsg('⚠ 새 파일을 만들지 못했어요. 10초 뒤 다시 해요.\n' + bbErrText(e), 8000); bb.timer = setTimeout(bbRotate, 10000); return; }
    if (old.rec.state !== 'inactive') old.rec.stop();
    old.done.then(() => bbPrune());
  }
  async function bbRecStart() {
    if (bb.seg || bb.busy) return;
    bb.busy = true; bbPaint();
    try {
      if (!(await bbCam())) return;
      await bbSegStart();
      bb.want = true; bb.t0 = Date.now(); bb.touch = Date.now(); bb.saveErr = false;
      clearInterval(bb.tick); bb.tick = setInterval(bbPaint, 1000);
      bbMsg('');
      bbSay('녹화를 시작합니다');
    } catch (e) { bbMsg('⚠ ' + bbErrText(e)); }
    finally { bb.busy = false; bbPaint(); }
  }
  // 저장 실패: 그 파일은 바로 멈춤 → 상태를 '⚠ 저장 실패'로, 소리로 알림 → 오래된 영상을 더 지워 자리를 만들고 새 파일로 한 번 다시
  //   다시 해도 안 되면(또는 1분 안에 또 실패하면) 녹화를 끄고 알림. 갤러리로 옮긴 영상은 앱 밖이라 지워지지 않음
  async function bbSaveFail(seg, err) {
    if (bb.seg !== seg) return; // 10분마다 바꾸며 닫는 이전 파일: 지금 녹화는 새 파일이라 그대로
    const why = bbErrText(err), again = Date.now() - bb.failAt < 60000;
    bb.failAt = Date.now();
    clearTimeout(bb.timer); bb.timer = null;
    bb.seg = null; bb.saveErr = true; bb.busy = true; // 다시 하는 동안 녹화 버튼은 잠깐 막음
    if (seg.rec.state !== 'inactive') seg.rec.stop();
    bbPaint();
    try {
      if (again) throw err;
      bbSay('저장에 실패했어요. 공간을 비우고 다시 녹화합니다');
      bbMsg('⚠ 영상을 저장하지 못했어요\n' + why + '\n오래된 영상을 지우고 새 파일로 다시 녹화해요…');
      await seg.done; await bbPrune(); await bbPrune(4); // 평소(10분 영상 2개)보다 넉넉히 4개만큼 빈자리
      if (!bb.open || !bb.want || bb.seg || document.hidden) return; // 그사이 나갔거나 앱을 내림 (돌아오면 bbOpen이 다시 녹화)
      await bbSegStart();
      bb.saveErr = false;
      bbMsg('✓ 새 파일로 다시 녹화하고 있어요', 6000);
      bbSay('다시 녹화합니다');
    } catch (e) {
      if (bb.seg || !bb.open) return;
      clearInterval(bb.tick); bb.tick = null; bb.want = false; bb.saveErr = true;
      bbSay('저장할 수 없어 녹화를 멈췄습니다');
      bbMsg('⚠ 저장할 수 없어 녹화를 멈췄어요\n' + bbErrText(e || err) + '\n휴대폰 저장공간을 비우거나, 설정 🎥 블박에서 보관 기간을 줄인 뒤 다시 녹화해 주세요.');
    } finally { bb.busy = false; bbPaint(); }
  }
  // 소리로 알려 줌 (설정의 '음성 명령 대답'과 상관없이 늘)
  function bbSay(text) {
    const ss = window.speechSynthesis; if (!ss || !window.SpeechSynthesisUtterance) return;
    try { vcHush(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ko-KR'; u.rate = 1.05; const v = (ss.getVoices() || []).find(x => /^ko/i.test(x.lang)); if (v) u.voice = v; ss.speak(u); } catch {}
  }
  // keepWant: 앱을 내려서 잠깐 멈추는 것 (돌아오면 다시 녹화)
  async function bbRecStop(keepWant) {
    clearTimeout(bb.timer); bb.timer = null; clearInterval(bb.tick); bb.tick = null;
    if (!keepWant) bb.want = false;
    const seg = bb.seg; bb.seg = null;
    bbPaint();
    if (!seg) return;
    if (seg.rec.state !== 'inactive') seg.rec.stop();
    await seg.done; bbPrune();
  }
  // 오래된 파일 지우기: 정한 개수를 넘는 것 + 저장공간이 300MB보다 적게 남으면 더
  let bbPruning = null;
  function bbPrune(segs = 2) { // segs: 남겨 둘 빈자리 (10분 영상 몇 개만큼)
    if (bbPruning) return bbPruning;
    return bbPruning = (async () => {
      try {
        // 녹화 시작 몇 초 만에 앱이 꺼져 영상 없이 머리말만 남은 파일(8KB 미만)은 볼 수 없으니 지움
        //   🔒 보호한 영상은 아예 빼고 셈 (보관 개수에도 안 들어감)
        const all = (await bbFiles()).filter(f => !bb.active.has(f.name)), mine = all.filter(f => !bb.lock.has(f.name)), junk = mine.filter(f => f.size < 8000), files = mine.filter(f => f.size >= 8000);
        // 갤러리로 보낸 지 30분 지난 원본은 지움. 공간이 모자랄 때도 갤러리로 보낸 것부터 (안 보낸 영상을 지키려고)
        const now = Date.now(), sentAt = n => bb.sent[n] || 0, due = files.filter(f => sentAt(f.name) && now - sentAt(f.name) >= BB_SENT_MS), live = files.filter(f => !due.includes(f));
        const room = Math.max(0, bbKeep() - bb.active.size);
        const del = junk.concat(due, live.slice(0, Math.max(0, live.length - room))), keepL = live.slice(Math.max(0, live.length - room));
        const rest = keepL.filter(f => sentAt(f.name)).concat(keepL.filter(f => !sentAt(f.name)));
        try { const est = await navigator.storage.estimate(); let free = est.quota - est.usage; while (free < bbSegMB() * segs * 1e6 && rest.length) { const f = rest.shift(); del.push(f); free += f.size; } } catch {}
        const dir = await bbDir();
        for (const f of del) await dir.removeEntry(f.name).then(() => { delete bb.sent[f.name]; bb.kept.delete(f.name); bbThDrop(f.name); }).catch(() => {});
        // 영상이 없어진 미리보기 사진도 지움
        try { const td = await bbThDir(), gone = []; for await (const [n] of td.entries()) { const v = n.replace(/\.jpg$/, ''); if (!all.some(f => f.name === v) && !bb.active.has(v)) gone.push(n); } for (const n of gone) await td.removeEntry(n).catch(() => {}); } catch {}
        for (const n of Object.keys(bb.sent)) if (!all.some(f => f.name === n) && !bb.active.has(n)) delete bb.sent[n]; // 이미 없는 파일
        for (const n of [...bb.lock]) if (!all.some(f => f.name === n) && !bb.active.has(n)) bb.lock.delete(n);
        store.set('bb.sent', bb.sent); store.set('bb.kept', [...bb.kept].slice(-200)); store.set('bb.lock', [...bb.lock]);
      } catch {} finally { bbPruning = null; bbSentSched(); }
    })();
  }
  // ---------- 미리보기 사진 (앱 저장공간의 bbth 폴더에 '영상이름.jpg') ----------
  let bbThDirP = null, bbThBusy = false, bbThAgain = false;
  const bbThDir = () => bbThDirP || (bbThDirP = navigator.storage.getDirectory().then(r => r.getDirectoryHandle('bbth', { create: true })).catch(e => { bbThDirP = null; throw e; }));
  const bbTh = new Map(), bbThFail = new Set(); // 영상 이름 → 사진 주소 / 사진을 못 만든 영상 (다시 시도 안 함)
  // 화면(영상·그림판)을 긴 쪽 240px 사진으로
  function bbThBlob(src) {
    const w = src && (src.videoWidth || src.width), h = src && (src.videoHeight || src.height);
    if (!w || !h) return Promise.reject(new Error('no frame'));
    const k = Math.min(1, 240 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('no image')), 'image/jpeg', 0.7));
  }
  async function bbThPut(name, blob) {
    try { const fh = await (await bbThDir()).getFileHandle(name + '.jpg', { create: true }), ws = await fh.createWritable(); await ws.write(blob); await ws.close(); } catch {}
    bbThShow(name, blob);
  }
  // 목록이 열려 있으면 그 줄의 사진 칸에 바로 넣음
  function bbThShow(name, blob) {
    if (bbTh.has(name)) URL.revokeObjectURL(bbTh.get(name));
    const url = URL.createObjectURL(blob); bbTh.set(name, url);
    const el = [...document.querySelectorAll('#bbList .bb-th')].find(x => x.dataset.th === name); if (!el) return;
    const im = $('img', el); if (im) im.src = url; else el.insertAdjacentHTML('afterbegin', `<img src="${url}" alt="">`);
  }
  function bbThDrop(name) {
    if (bbTh.has(name)) { URL.revokeObjectURL(bbTh.get(name)); bbTh.delete(name); }
    bbThDir().then(d => d.removeEntry(name + '.jpg')).catch(() => {});
  }
  // 사진이 없는 예전 영상: 1초 장면(못 넘기면 첫 장면)으로 만듦. 8초 안에 안 되면 포기
  function bbThFromFile(f) {
    return new Promise(res => {
      const v = document.createElement('video'), url = URL.createObjectURL(f);
      let done = false, fb = 0;
      const fin = b => { if (done) return; done = true; clearTimeout(t); clearTimeout(fb); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); res(b); };
      const grab = () => bbThBlob(v).then(fin, () => fin(null));
      const t = setTimeout(() => fin(null), 8000);
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = () => { fb = setTimeout(grab, 2500); try { v.currentTime = 1; } catch { grab(); } };
      v.onseeked = grab; v.onerror = () => fin(null);
      v.src = url;
    });
  }
  // 목록을 그릴 때: 저장된 사진을 불러오고, 없으면 하나씩 만듦 (목록을 닫으면 멈춤)
  async function bbThLoad() {
    if (bbThBusy) { bbThAgain = true; return; }
    bbThBusy = true;
    try {
      const dir = await bbThDir();
      for (const f of bb.listFiles || []) {
        if ($('#bbList').hidden) break;
        if (bbTh.has(f.name)) continue;
        let blob = null;
        try { blob = await (await dir.getFileHandle(f.name + '.jpg')).getFile(); } catch {}
        if (blob) { bbThShow(f.name, blob); continue; }
        if (bb.active.has(f.name) || f.size < 8000 || bbThFail.has(f.name)) continue;
        blob = await bbThFromFile(await bbFileOf(f.name)).catch(() => null);
        if (blob) await bbThPut(f.name, blob); else bbThFail.add(f.name);
      }
    } catch {} finally { bbThBusy = false; if (bbThAgain) { bbThAgain = false; bbThLoad(); } }
  }
  // 저장된 파일 목록 (오래된 것부터). 쓰는 중인 파일은 크기를 못 읽을 수 있음
  async function bbFiles() {
    const dir = await bbDir(), out = [];
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== 'file' || !BB_RE.test(name)) continue;
      let f = null; try { f = await h.getFile(); } catch {}
      out.push({ name, size: f ? f.size : 0, end: f ? f.lastModified : 0, start: bbStart(name) });
    }
    return out.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
  }
  // 카메라가 실제로 주는 화질 (가로·세로 중 짧은 쪽). 카메라가 꺼져 있으면 설정값
  const bbResNow = () => { const v = $('#bbVid'), s = v && Math.min(v.videoWidth, v.videoHeight); return s && bb.stream ? s : bbRes(); };
  // 블박 상태 칸 둘째 줄: "2026.12.07 (월) 13:05:09"
  function bbNowText() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} (${'일월화수목금토'[d.getDay()]}) ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
  function bbPaint() {
    if (!$('#bb')) return;
    const on = !!bb.seg, r = $('#bbRec');
    r.classList.toggle('on', on); r.disabled = bb.busy; r.title = on ? '녹화 정지' : '녹화 시작';
    // 녹화 중이면 버튼 아래 글자도 '녹화 정지' (빨강)
    $('#bbRecL').textContent = on ? '녹화 정지' : '녹화 시작'; $('#bbRecL').classList.toggle('on', on);
    $('#bb').classList.toggle('recing', on); // 녹화 중: 🎤 음성 · ⏺ 녹화 · 🌙 화면 보호만 (녹화 목록·돋보기·거울 숨김)
    const mic = $('#bbMic');
    mic.textContent = bb.mic && !bb.noMic ? '🎤' : '🔇'; mic.classList.toggle('off', !bb.mic || bb.noMic); mic.disabled = bb.noMic;
    $('#bbMicL').textContent = bb.noMic ? '음성 없음' : bb.mic ? '음성 포함' : '음성 제외'; // 버튼 아래 글자
    mic.title = bb.noMic ? '마이크 권한이 없어 소리 없이 녹화해요' : bb.mic ? '소리 녹음 켜짐 (누르면 끔)' : '소리 녹음 꺼짐 (누르면 켬)';

    const fmt = bb.ext ? bb.ext.toUpperCase() : '', snd = bb.noMic ? '소리 없음' : bb.mic ? '음성 포함' : '음성 제외', ov = bbOv();
    const ovT = ov === 2 ? ' · 시간·속도·위치 기록 중' : ov === 1 ? ' · 시간·속도 기록 중' : '';
    const gpsT = !ov ? '' : bbGpsFresh() ? ` · GPS ${bbSpd() != null ? bbSpd() + ' km/h' : '잡힘'}` : bb.gpsDenied ? ' · 위치 권한 없음' : ' · GPS 찾는 중';
    $('#bbSt').innerHTML = (on ? `<b class="rec">녹화 중 ${bbClock(Date.now() - bb.t0)}</b>` : bb.saveErr ? (bb.busy ? '<b class="err">⚠ 저장 실패 · 다시 하는 중</b>' : '<b class="err">⚠ 저장 실패 · 녹화 멈춤</b>') : '<b class="idle">⏸ 녹화 대기</b>')
      + `<span class="bb-now">${bbNowText()}</span>` // 지금 날짜·시간 (1초마다)
      + `<small>${fmt ? fmt + ' · ' : ''}${bbResNow()}p · ${snd}${ovT}${gpsT}</small>`;
    // 화면 보호: 녹화 중에 켰는데 녹화가 멈추면 풀어서 알림 / 설정한 시간 동안 안 만지면 저절로 켬
    if (bb.dim) { if (bb.dimRec && !on && !bb.busy) bbDimOff(); else bbDimPaint(); }
    else { const a = bbDimAuto(); if (a && on && Date.now() - bb.touch > a * 1000 && $('#bbList').hidden && $('#bbPlay').hidden && $('#bbIntro').hidden) bbDimOn(); }
  }
  // pop: 🌙 버튼으로 켰을 때만 안내 팝업 (5-4-3-2-1 세고 사라짐). 저절로 켜질 때는 안 띄움
  function bbDimOn(pop) {
    if (bb.dim) return;
    bb.dim = true; bb.dimRec = !!bb.seg; bb.dimMoved = 0;
    $('#bbDim').hidden = false; bbDimPaint();
    if (pop) bbDimPop(true);
  }
  // 안내 팝업 (5-4-3-2-1 세고 사라짐). on: 화면 보호를 켰음 / 아니면 녹화 전이라 못 켬
  function bbDimPop(on) {
    const p = $('#bbDimPop'); if (!p) return;
    clearInterval(bb.dimPopT);
    $('#bbDimPopT').textContent = on ? '🌙 화면 보호 실행 중입니다' : '🌙 화면 보호는 녹화 중에만 실행됩니다';
    $('#bbDimPopR').textContent = on ? '녹화는 정상 진행됩니다' : '녹화 시작 후 실행해 주세요'; $('#bbDimPopR').classList.toggle('ok', on);
    $('#bbDimPopH').hidden = !on;
    let n = 5; $('#bbDimPopN').textContent = n; p.hidden = false;
    bb.dimPopT = setInterval(() => { n--; if (n > 0) $('#bbDimPopN').textContent = n; else { clearInterval(bb.dimPopT); bb.dimPopT = null; p.hidden = true; } }, 1000);
  }
  function bbDimOff() {
    bb.dim = false; bb.touch = Date.now();
    clearInterval(bb.dimPopT); bb.dimPopT = null;
    const el = $('#bbDim'); if (el) el.hidden = true;
    const p = $('#bbDimPop'); if (p) p.hidden = true;
  }
  function bbDimPaint() {
    const t = $('#bbDimT'), on = !!bb.seg;
    t.textContent = on ? `● REC ${bbClock(Date.now() - bb.t0)}` : '⏸ 녹화 대기'; t.classList.toggle('rec', on);
    // 1분마다 자리를 조금씩 옮김 (오래 같은 자리에 있으면 화면에 자국이 남을 수 있어서)
    if (Date.now() - bb.dimMoved > 60000) { bb.dimMoved = Date.now(); t.style.left = (6 + Math.random() * 70) + '%'; t.style.top = (6 + Math.random() * 80) + '%'; }
  }
  // 인트로 (처음 들어갈 때만, 약 2초): 그동안 뒤에서 카메라가 켜짐. 누르면 건너뜀
  //   폰의 '애니메이션 줄이기'가 켜져 있어도 보여줌. 화면이 가로로 도는 동안은 검은 화면으로 멈춰 있다가 다 돌면 시작
  function bbIntro(turning) {
    const el = $('#bbIntro');
    $('#bbIntroSub').textContent = `● REC READY · ${bbRes()}p`;
    el.classList.add('wait'); el.hidden = false; // 숨겨 있다가 보이면 애니메이션이 처음부터 다시 돌아감
    clearTimeout(bb.introT); bb.introT = setTimeout(bbIntroEnd, 3500); // 혹시 못 넘어가도 끝나게
    const go = () => { if (el.hidden || !el.classList.contains('wait')) return; el.classList.remove('wait'); clearTimeout(bb.introT); bb.introT = setTimeout(bbIntroEnd, 2100); };
    Promise.race([turning, new Promise(r => setTimeout(r, 900))]).then(() => requestAnimationFrame(() => requestAnimationFrame(go)));
  }
  function bbIntroEnd() { clearTimeout(bb.introT); bb.introT = null; const el = $('#bbIntro'); if (el) el.hidden = true; }
  // 세로로 열었으면 '가로로 사용하시길 추천드려요' (인트로가 끝난 뒤, 5-4-3-2-1 세고 사라짐)
  //   화면을 누르거나 폰을 가로로 돌리면 바로 사라짐. 녹화는 막지 않음
  const bbPortrait = window.matchMedia ? matchMedia('(orientation: portrait)') : null;
  function bbRotHint(turning) {
    clearTimeout(bb.rotW);
    const wait = () => {
      if (!bb.open) return;
      if (!$('#bbIntro').hidden) { bb.rotW = setTimeout(wait, 200); return; } // 인트로가 끝날 때까지
      if (bbPortrait && bbPortrait.matches) bbRotOn();
    };
    Promise.resolve(turning).then(() => { bb.rotW = setTimeout(wait, 400); });
  }
  function bbRotOn() {
    const p = $('#bbRot'); if (!p) return;
    clearInterval(bb.rotT);
    let n = 5; $('#bbRotN').textContent = n; p.hidden = false;
    bb.rotT = setInterval(() => { n--; if (n > 0) $('#bbRotN').textContent = n; else bbRotOff(); }, 1000);
  }
  function bbRotOff() {
    clearTimeout(bb.rotW); clearInterval(bb.rotT); bb.rotT = null;
    const p = $('#bbRot'); if (p) p.hidden = true;
  }
  if (bbPortrait) (bbPortrait.addEventListener ? bbPortrait.addEventListener('change', e => { if (!e.matches) bbRotOff(); }) : bbPortrait.addListener(e => { if (!e.matches) bbRotOff(); }));
  // 화면 켜 둠 (녹화 중 화면이 꺼지면 녹화도 멈추므로)
  async function bbWakeOn() { try { if (!bb.wake && 'wakeLock' in navigator && !document.hidden) { const w = await navigator.wakeLock.request('screen'); bb.wake = w; w.addEventListener('release', () => { if (bb.wake === w) bb.wake = null; }); } } catch {} }
  function bbWakeOff() { const w = bb.wake; bb.wake = null; if (w) w.release().catch(() => {}); }
  // 블박을 열 때 가로 고정만 해 봄 (설치 앱이면 됨, 크롬 탭이면 안 됨 → 폰을 돌리는 대로)
  //   ⛶ 전체 화면 버튼은 없앰 (블박은 이미 화면 가득이라)
  async function bbLand() {
    try { if (screen.orientation && screen.orientation.lock && !document.fullscreenElement) { await screen.orientation.lock('landscape'); bb.locked = true; } } catch {}
  }
  function bbUnfull() {
    bb.locked = false;
    try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  document.addEventListener('fullscreenchange', () => { if (bb.open) bbPaint(); });
  // 블박 화면 열기 (render가 부름. 여러 번 불려도 됨)
  async function bbOpen() {
    if (!bb.open) {
      bb.open = true; const turning = bbLand(); bb.touch = Date.now();
      if (!bb.want) bbIntro(turning); // 음성 '블박 녹화'·다시 돌아올 때는 인트로 없이 바로
      bbRotHint(turning);
      // 블박 중엔 뒤에서 하던 일(사고·정체·충전소 받기, 위치 따라가기)을 모두 쉼 → 배터리·열·데이터 아낌
      trafficStop(); evBgStop(); trkStop();
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // 브라우저가 공간이 모자랄 때 멋대로 지우지 않게
    }
    bbWakeOn(); bbGpsOn(); bbPaint();
    clearInterval(bb.ui); bb.ui = setInterval(bbPaint, 1000); // GPS 상태 등 1초마다 새로
    try { if (!(await bbCam())) return; if (!bb.seg && !bb.want) bbMsg(''); }
    catch (e) { bbMsg('⚠ ' + bbErrText(e)); return; }
    if (bb.want && !bb.seg) bbRecStart(); // 앱을 내렸다 돌아오면 이어서 녹화
  }
  function bbClose() {
    if (!bb.open) return;
    bb.open = false; bb.want = false; bb.saveErr = false;
    if (bb.seg) bbSay('녹화를 중지합니다'); // 녹화 중에 블박을 나가도 알려 줌
    bbRecStop().then(bbCamStop); bbCamStop();
    magClose(true);
    bbWakeOff(); bbUnfull(); bbPlayClose(); $('#bbList').hidden = true; bb.sel = null; bbMsg(''); bbDimOff(); bbIntroEnd(); bbRotOff();
    bbGpsOff(); clearInterval(bb.ui); bb.ui = null;
    // 쉬던 일 다시 시작 (충전소는 render가 evBgKick으로 깨움)
    trkStart(); setTimeout(() => trafficTick(false), 0);
  }
  // 앱을 내리면: 지금 파일을 닫아 두고 카메라·GPS 끔 (돌아오면 새 파일로 이어서)
  function bbHidden() { if (!bb.open) return; magClose(true); bbRecStop(true); bbCamStop(); bbGpsOff(); clearInterval(bb.ui); bb.ui = null; bbDimOff(); bbIntroEnd(); }
  const bbRecording = () => !!bb.seg;
  // 녹화 중에 다른 화면으로 가려고 하면 물어봄
  const bbLeaveOk = () => !bbRecording() ? Promise.resolve(true)
    : appAsk({ icon: '⏹', title: '녹화를 멈출까요?', text: '다른 화면으로 가면 블박 녹화가 멈춰요.', yes: '멈추고 이동', no: '계속 녹화' });
  // 녹화 목록
  // 녹화 목록 (최신이 위). bb.sel: 고르는 중이면 고른 파일 이름들
  const bbLH = (info, tools, free = '') => `<div class="bb-lh"><b>📂 녹화 목록</b>${info ? `<small>${info}</small>` : ''}${free}<span class="bb-lt">${tools || ''}</span><button class="bb-sm" data-bb="listx" title="닫기">✕</button></div>`;
  async function bbListOpen() {
    const box = $('#bbList'); box.hidden = false;
    if (!bb.listFiles) box.innerHTML = bbLH() + '<div class="bb-none">불러오는 중…</div>';
    try { const est = await navigator.storage.estimate(); bb.listFree = Math.max(0, est.quota - est.usage); } catch { bb.listFree = null; } // 남은 공간 (모르면 안 보여 줌)
    try { bb.listFiles = (await bbFiles()).reverse(); } catch (e) { box.innerHTML = bbLH() + `<div class="bb-none">⚠ 저장공간을 열지 못했어요 (${esc(bbErrText(e))})</div>`; return; }
    if (box.hidden) return;
    if (bb.sel) bb.sel = new Set([...bb.sel].filter(n => bb.listFiles.some(f => f.name === n)));
    bbListRender();
  }
  const bbSpan = f => { const now = bb.active.has(f.name), end = now ? Date.now() : (f.end || f.start), d = new Date(f.start); return { now, end, txt: `${d.getMonth() + 1}/${d.getDate()} ${bbHM(f.start)} ~ ${now ? '지금' : bbHM(end)}` }; };
  function bbListRender() {
    const box = $('#bbList'), files = bb.listFiles || [], sel = bb.sel, keep = bbKeep();
    const total = files.reduce((s, f) => s + f.size, 0), can = files.filter(f => !bb.active.has(f.name)).length;
    const dis = n => n && !bb.saving ? '' : ' disabled';
    const tools = sel ? `<button class="bb-tb" data-bb="locksel"${dis(sel.size)}>🔒 선택 보호 (${sel.size})</button><button class="bb-tb" data-bb="savesel"${dis(sel.size)}>🖼 선택 이동 (${sel.size})</button><button class="bb-tb danger" data-bb="delsel"${dis(sel.size)}>🗑 선택 삭제 (${sel.size})</button><button class="bb-tb" data-bb="selx">취소</button>`
      : can ? `<button class="bb-tb" data-bb="sel"${dis(1)}>☑ 선택</button><button class="bb-tb" data-bb="saveall"${dis(1)}>🖼 전체 이동</button><button class="bb-tb danger" data-bb="delall"${dis(1)}>🗑 전체 삭제</button>` : '';
    const rows = files.map(f => {
      // 길이: 1분 안 되면 초로 (9초짜리가 '0분'으로 나오던 것), 그 위로는 분
      const s = bbSpan(f), sec = Math.max(0, Math.round((s.end - f.start) / 1000)), len = sec < 60 ? `${sec}초` : `${Math.round(sec / 60)}분`, on = sel && sel.has(f.name);
      const info = `<div class="t"><b>${s.txt}</b><small>${len}${f.size ? ' · ' + bbSize(f.size) : ''} · ${f.name.endsWith('.mp4') ? 'MP4' : 'WEBM'}</small></div>`;
      // 미리보기 사진: 누르면 재생 (녹화 중·고르는 중에는 사진만)
      const im = bbTh.has(f.name) ? `<img src="${bbTh.get(f.name)}" alt="">` : '', thA = `class="bb-th" data-th="${esc(f.name)}"`;
      const th = s.now || sel ? `<span ${thA}>${im}</span>` : `<button ${thA} data-bb="play" title="재생">${im}<i>▶</i></button>`;
      const lk = bb.lock.has(f.name), lkBtn = `<button data-bb="lock" class="lk${lk ? ' on' : ''}" title="${lk ? '보호 풀기' : '보호 (지워지지 않게)'}">${lk ? '🔒 보호 중' : '🔓 보호'}</button>`;
      if (s.now) return `<div class="bb-row${lk ? ' locked' : ''}" data-name="${esc(f.name)}">${sel ? '<span class="bb-ck off"></span>' : ''}${th}${info}<span class="now">● 녹화 중</span>${sel ? '' : lkBtn}</div>`; // 녹화 중인 파일도 보호 가능 (사고 났을 때)
      if (sel) return `<div class="bb-row pick${on ? ' on' : ''}${lk ? ' locked' : ''}" data-bb="pick" data-name="${esc(f.name)}"><span class="bb-ck">✓</span>${th}${info}${lk ? '<span class="lkb">🔒</span>' : ''}</div>`;
      // 보낸 영상: 흐리게 + 몇 분 뒤 앱에서 지워지는지 (누르면 다시 보냄)
      const kept = bb.kept.has(f.name), at = bb.sent[f.name], left = at ? Math.max(1, Math.ceil((at + BB_SENT_MS - Date.now()) / 60000)) : 0;
      const sv = at ? `✓ 보냄 · ${left}분 뒤 앱에서 지움` : kept ? '✓ 갤러리에 있음' : '🖼 갤러리로 이동';
      return `<div class="bb-row${at && !lk ? ' sent' : ''}${lk ? ' locked' : ''}" data-name="${esc(f.name)}">${th}${info}${lkBtn}<button data-bb="save" class="${kept ? 'kept' : ''}"${bb.saving ? ' disabled' : ''}>${lk && at ? '✓ 갤러리로 보냄' : sv}</button><button data-bb="delone" class="del" title="${lk ? '보호 중이라 지울 수 없어요' : '지우기'}"${lk ? ' disabled' : ''}>🗑</button></div>`;
    });
    // 남은 공간: 지금 화질의 10분 영상이 몇 개 더 들어가는지. 5개보다 적으면 주황색 (곧 오래된 영상부터 지워짐)
    const fr = bb.listFree, segB = bbSegMB() * 1e6, more = fr == null ? 0 : Math.floor(fr / segB);
    const free = sel || fr == null ? '' : `<small class="bb-free${more < 5 ? ' low' : ''}">남은 공간 약 ${bbSize(fr)} · ${bbRes()}p 10분 영상 약 ${more}개 더${more < 5 ? ' · 공간이 모자라면 오래된 영상부터 지워져요' : ''}</small>`;
    const lkF = files.filter(f => bb.lock.has(f.name)), lkT = lkF.length ? ` · 🔒 보호 ${lkF.length}개(${bbSize(lkF.reduce((t, f) => t + f.size, 0))})` : '';
    box.innerHTML = bbLH(sel ? '영상을 눌러 고르세요' : `${files.length}개 · ${bbSize(total)} · 최근 ${keep}개(${keep / 6}시간)까지${lkT}`, tools, free)
      + (rows.length ? rows.join('') : '<div class="bb-none">아직 녹화한 영상이 없어요.<br>빨간 버튼을 누르면 녹화를 시작해요.</div>');
    bbThLoad();
  }
  // 지우기 (녹화 중인 파일은 빼고). kind: one 하나 / sel 고른 것 / all 전체
  async function bbDelete(names, kind) {
    const pick = (bb.listFiles || []).filter(f => names.includes(f.name) && !bb.active.has(f.name));
    const fs = pick.filter(f => !bb.lock.has(f.name)), locked = pick.length - fs.length; // 🔒 보호한 영상은 지우지 않음
    if (!fs.length) { if (locked) bbMsg(`🔒 보호한 영상은 지우지 않아요.\n지우려면 🔒을 눌러 보호를 먼저 풀어 주세요.`, 3500); return; }
    const size = bbSize(fs.reduce((s, f) => s + f.size, 0)), busy = bb.seg ? '\n지금 녹화 중인 영상은 지우지 않아요.' : '';
    const title = kind === 'one' ? '이 영상을 지울까요?' : kind === 'all' ? `녹화 영상 전체 ${fs.length}개를 지울까요?` : `고른 영상 ${fs.length}개를 지울까요?`;
    const text = (kind === 'one' ? `${bbSpan(fs[0]).txt} · ${size} 영상이에요.` : `약 ${size}이에요.`) + ' 지우면 되돌릴 수 없어요.' + (kind === 'all' ? busy : '') + (locked ? `\n🔒 보호한 영상 ${locked}개는 빼고 지워요.` : '') + '\n(갤러리로 이동한 영상은 갤러리에 그대로 남아요)';
    if (!(await appAsk({ icon: '🗑️', danger: true, title, text, yes: '지우기', no: '취소' }))) return;
    bbPlayClose();
    const dir = await bbDir(); let n = 0;
    for (const f of fs) { try { await dir.removeEntry(f.name); n++; bb.kept.delete(f.name); delete bb.sent[f.name]; bbThDrop(f.name); } catch {} }
    store.set('bb.kept', [...bb.kept].slice(-200)); store.set('bb.sent', bb.sent);
    bb.sel = null; await bbListOpen();
    bbMsg(`🗑️ ${n}개를 지웠어요`, 2000);
  }
  // 🔒 보호 켜기·끄기 (names 여러 개면 모두 켬)
  function bbLock(names, on) {
    names.forEach(n => on ? bb.lock.add(n) : bb.lock.delete(n));
    store.set('bb.lock', [...bb.lock]);
    bbMsg(on ? `🔒 ${names.length > 1 ? names.length + '개를 ' : ''}보호했어요\n자동으로도, 전체 삭제로도 지워지지 않아요` : '🔓 보호를 풀었어요', 2500);
    bbListRender();
  }
  async function bbFileOf(name) { return (await (await bbDir()).getFileHandle(name)).getFile(); }
  async function bbPlayOpen(name) {
    try {
      const f = await bbFileOf(name); bbPlayClose();
      bb.playUrl = URL.createObjectURL(f);
      const box = $('#bbPlay'), v = $('video', box); v.src = bb.playUrl; box.hidden = false; v.play().catch(() => {});
    } catch (e) { bbMsg('⚠ 영상을 열지 못했어요: ' + bbErrText(e), 5000); }
  }
  function bbPlayClose() {
    const box = $('#bbPlay'), v = box && $('video', box);
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    if (box) box.hidden = true;
    if (bb.playUrl) { URL.revokeObjectURL(bb.playUrl); bb.playUrl = null; }
  }
  // 🖼 갤러리로 이동: 다운로드 폴더로 내보냄 → 갤러리에서 보임 (이름: 블박_20261205_213000.mp4)
  //   앱 안의 원본은 30분 뒤 지움 (크롬은 다운로드가 끝났는지 알려 주지 않아서, 바로 지우면 실패했을 때 영상이 사라질 수 있음)
  async function bbSave(name, many) {
    try {
      const f = await bbFileOf(name), url = URL.createObjectURL(f);
      const a = document.createElement('a'); a.href = url; a.download = name.replace(BB_RE, '블박_$1_$2.$3');
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      bb.kept.add(name); store.set('bb.kept', [...bb.kept].slice(-200));
      bb.sent[name] = Date.now(); store.set('bb.sent', bb.sent); bbSentSched();
      if (!many) { bbListRender(); bbMsg('🖼 갤러리로 보냈어요 (다운로드 폴더)\n앱 안의 원본은 30분 뒤 지워져요', 4000); }
      return true;
    } catch (e) { if (!many) bbMsg('⚠ 갤러리로 보내지 못했어요: ' + bbErrText(e), 5000); return false; }
  }
  // 선택 이동 · 전체 이동: 하나씩 차례로 (한꺼번에 보내면 크롬이 막을 수 있음)
  async function bbSaveMany(names, kind) {
    if (bb.saving) return;
    const fs = (bb.listFiles || []).filter(f => names.includes(f.name) && !bb.active.has(f.name) && (kind === 'sel' || !bb.kept.has(f.name)));
    if (!fs.length) { bbMsg(kind === 'all' ? '보낼 영상이 없어요 (모두 갤러리로 보냈어요)' : '보낼 영상을 골라 주세요', 2500); return; }
    const size = bbSize(fs.reduce((t, f) => t + f.size, 0));
    if (!(await appAsk({ icon: '🖼', title: `영상 ${fs.length}개를 갤러리로 보낼까요?`, yes: '보내기', no: '취소',
      text: `약 ${size}이에요. 하나씩 차례로 보내요.${fs.length > 1 ? '\n크롬이 "여러 파일 다운로드"를 물으면 [허용]을 눌러 주세요.' : ''}\n보낸 영상은 30분 뒤 앱 안에서 지워져요. 그 전에 갤러리에 들어왔는지 확인해 주세요.` }))) return;
    bb.saving = true; bb.sel = null; bbListRender();
    let ok = 0;
    try {
      for (let i = 0; i < fs.length; i++) {
        bbMsg(`🖼 갤러리로 보내는 중 ${i + 1}/${fs.length}…`);
        if (await bbSave(fs[i].name, true)) ok++;
        if (i < fs.length - 1) await new Promise(r => setTimeout(r, 1200));
      }
    } finally { bb.saving = false; bbListRender(); }
    bbMsg(ok === fs.length ? `🖼 ${ok}개를 갤러리로 보냈어요 (다운로드 폴더)\n앱 안의 원본은 30분 뒤 지워져요` : `⚠ ${fs.length}개 중 ${ok}개만 보냈어요. 나머지는 다시 보내 주세요`, 5000);
  }
  // 보낸 지 30분이 되는 때에 맞춰 원본 지우기 예약 (앱을 껐다 켜도 이어서)
  function bbSentSched() {
    clearTimeout(bb.sentT); bb.sentT = null;
    const ts = Object.values(bb.sent).filter(t => typeof t === 'number'); if (!ts.length) return;
    const wait = Math.max(5000, Math.min(...ts) + BB_SENT_MS - Date.now() + 1000);
    bb.sentT = setTimeout(async () => { bb.sentT = null; await bbPrune(); if (!$('#bbList').hidden && !bb.saving) bbListOpen(); }, Math.min(wait, 2 ** 31 - 1));
  }
  bbSentSched();
  $('#bb').addEventListener('click', async e => {
    const b = e.target.closest('[data-bb]'); if (!b) return;
    const a = b.dataset.bb, row = b.closest('.bb-row'), name = row && row.dataset.name;
    if (a === 'rec') { if (bb.seg) { bbRecStop(); bbSay('녹화를 중지합니다'); } else bbRecStart(); }
    else if (a === 'mic') { if (bb.noMic) return; bb.mic = !bb.mic; store.set('bb.mic', bb.mic ? '1' : '0'); bbMicApply(); bbPaint(); bbMsg(bb.mic ? '🎤 음성도 저장해요' : '🔇 음성은 저장하지 않아요', 1500); }
    else if (a === 'list') bbListOpen();
    else if (a === 'listx') { $('#bbList').hidden = true; bb.sel = null; }
    else if (a === 'sel') { bb.sel = new Set(); bbListRender(); }
    else if (a === 'selx') { bb.sel = null; bbListRender(); }
    else if (a === 'pick' && name && bb.sel) { if (bb.sel.has(name)) bb.sel.delete(name); else bb.sel.add(name); bbListRender(); }
    else if (a === 'delone' && name) bbDelete([name], 'one');
    else if (a === 'delsel' && bb.sel) bbDelete([...bb.sel], 'sel');
    else if (a === 'delall') bbDelete((bb.listFiles || []).map(f => f.name), 'all');

    else if (a === 'dim') { if (bb.seg) bbDimOn(true); else bbDimPop(false); } // 화면 보호는 녹화 중에만
    else if (a === 'mag') magOpen('bb');
    else if (a === 'mir') magOpen('mir');
    else if (a === 'play' && name) bbPlayOpen(name);
    else if (a === 'playx') bbPlayClose();
    else if (a === 'save' && name) bbSave(name);

    else if (a === 'savesel' && bb.sel) bbSaveMany([...bb.sel], 'sel');
    else if (a === 'lock' && name) bbLock([name], !bb.lock.has(name));
    else if (a === 'locksel' && bb.sel && bb.sel.size) { const ns = [...bb.sel]; bb.sel = null; bbLock(ns, true); }
    else if (a === 'saveall') bbSaveMany((bb.listFiles || []).map(f => f.name), 'all');
    else if (a === 'exit') { if (await bbLeaveOk()) { state.view = 'home'; setMode('cctv'); window.scrollTo(0, 0); } } // 닫기: 늘 메인 화면으로 (전에 보던 CCTV 노선 화면 말고)
  });
  // 화면 보호·인트로: 누르면 그것만 닫힘 (아래 버튼이 같이 눌리지 않게)
  $('#bbDim').addEventListener('click', e => { e.stopPropagation(); bbDimOff(); bbPaint(); });
  // 가로 추천 창: 블박 화면 어디를 눌러도 닫힘 (누른 버튼은 그대로 눌림)
  $('#bb').addEventListener('pointerdown', () => { if (bb.rotT) bbRotOff(); }, true);
  // 팝업을 눌러도: 화면 보호 중이면 풀고, 아니면 팝업만 닫음
  $('#bbDimPop').addEventListener('click', e => { e.stopPropagation(); if (bb.dim) { bbDimOff(); bbPaint(); } else { clearInterval(bb.dimPopT); bb.dimPopT = null; $('#bbDimPop').hidden = true; } });
  $('#bbIntro').addEventListener('click', e => { e.stopPropagation(); bbIntroEnd(); });
  $('#bb').addEventListener('pointerdown', () => { bb.touch = Date.now(); }, true); // 마지막으로 만진 때 (자동 화면 보호)

  // ---------- 🔍 돋보기: 뒤 카메라로 작은 글씨를 2·4·6·8·10배로 크게 ----------
  //   블박과 카메라를 같이 쓸 수 없어서 여는 동안 블박 카메라는 끔 (녹화 중이면 먼저 물어봄). 닫으면 블박 카메라를 다시 켬
  //   영상은 4K로 받음(안 되면 폰이 되는 가장 큰 크기). 배율: 폰 카메라가 직접 키울 수 있으면 그걸로(더 선명), 모자라면 화면에서 더 키움
  //   ⏸ 멈춤·📷 사진: 카메라로 초점을 맞춰 실제 사진을 찍어 씀(영상 한 장면보다 훨씬 또렷). 안 되는 폰이면 영상 한 장면
  //   🔄 렌즈: 뒤 카메라(기본·광각·망원 등)를 골라 씀. 고른 렌즈는 기억
  //   화면을 누르면 그 자리에 초점 · 💡 손전등 · ◐ 글씨 진하게 · 위에 이 폰에서 되는 기능 표시
  const MAG_FX = 'grayscale(1) contrast(1.8) brightness(1.08)';
  const magVid = () => $('#magVid');
  const magCaps = () => { try { return mag.track && mag.track.getCapabilities ? mag.track.getCapabilities() || {} : {}; } catch { return {}; } };
  const magSet = () => { try { return mag.track && mag.track.getSettings ? mag.track.getSettings() || {} : {}; } catch { return {}; } };
  function magMsg(t, ms) {
    const m = $('#magMsg'); clearTimeout(mag.msgT);
    m.textContent = t || ''; m.hidden = !t;
    if (t && ms) mag.msgT = setTimeout(() => { m.hidden = true; }, ms);
  }
  function magHint() {
    const h = $('#magHint'); h.classList.remove('off');
    clearTimeout(mag.hintT); mag.hintT = setTimeout(() => h.classList.add('off'), 5000);
  }
  function magPaint() {
    const el = $('#bbMag'); if (!el || el.hidden) return;
    const ez = mag.frozen ? Math.round(mag.fz * mag.pz.s) : Math.round(mag.z * mag.pz.s * 10) / 10; // 🪞 거울은 손가락으로 키우면 버튼 불이 꺼짐
    $$('#bbMag [data-z]').forEach(b => b.classList.toggle('on', +b.dataset.z === ez));
    const t = $('#magTorch'); t.hidden = !!mag.track && !magCaps().torch; t.classList.toggle('on', mag.torch);
    const f = $('#magFreeze'); f.classList.toggle('on', mag.frozen);
    $('span', f).textContent = mag.frozen ? '▶' : '⏸'; $('b', f).textContent = mag.frozen ? '다시 보기' : '멈춤';
    const cap = mag.mode === 'cap', mir = mag.mode === 'mir'; // cap: adb·OCR 📷 사진 찍기(찍기 → 이 사진으로 읽기 / 다시 찍기) · mir: 🪞 거울
    $('#magSharp').classList.toggle('on', mag.sharp); el.classList.toggle('sharp', mag.sharp && mag.mode === 'bb');
    $('#magSharp').hidden = f.hidden = $('#magShotBtn').hidden = cap || mir;
    if (mir) t.hidden = true;
    $('#magCapBtn').hidden = !cap || mag.frozen; $('#magRetake').hidden = $('#magUse').hidden = !cap || !mag.frozen;
    $('#magLight').hidden = $('#magBright').hidden = !mir;
    $('#magLight').classList.toggle('on', mag.light); $('#magBright').classList.toggle('on', mag.bright);
    el.classList.toggle('light', mir && mag.light); el.classList.toggle('bright', mir && mag.bright);
    const ln = $('#magLensBtn'), i = magDevIdx();
    ln.hidden = mir || mag.devs.length < 2; $('b', ln).textContent = i >= 0 ? `렌즈 ${i + 1}` : '렌즈';
    ln.classList.toggle('on', !$('#magLens').hidden);
  }
  // 이 폰에서 되는 기능 (작은 글씨): 해상도 · 카메라 확대 · 자동 초점 · 손전등 · 고화질 사진
  function magCapPaint() {
    const c = magCaps(), s = magSet(), ok = b => b ? '○' : '×', fm = c.focusMode || [];
    const zm = c.zoom && c.zoom.max > 1 ? `카메라 확대 ○ (최대 ${Math.round(c.zoom.max * 10) / 10}배)` : '카메라 확대 ×';
    const af = `자동 초점 ${ok(fm.includes('continuous') || fm.includes('single-shot'))}`;
    $('#magCap').textContent = !mag.track ? '' : mag.mode === 'mir' ? `🪞 앞 카메라 · ${s.width || '?'}×${s.height || '?'} · ${af}`
      : `${s.width || '?'}×${s.height || '?'} · ${zm} · ${af} · 손전등 ${ok(c.torch)} · 고화질 사진 ${ok(mag.ic)}`;
  }
  // 화면에 보이는 크기: 영상은 화면을 꽉 채우고(cover) → css배 → 멈춘 화면이면 손가락 배율·이동
  function magXf() {
    const r = $('#magView').getBoundingClientRect(), S = mag.css * mag.pz.s;
    const mx = r.width * (S - 1) / 2, my = r.height * (S - 1) / 2; // 화면 밖으로 너무 밀려 나가지 않게
    mag.pz.x = Math.max(-mx, Math.min(mx, mag.pz.x)); mag.pz.y = Math.max(-my, Math.min(my, mag.pz.y));
    const t = `translate(${mag.pz.x}px, ${mag.pz.y}px) scale(${S})${mag.mode === 'mir' ? ' scaleX(-1)' : ''}`; // 🪞 거울: 좌우 뒤집기
    magVid().style.transform = t; $('#magCv').style.transform = t;
  }
  // 뒤 카메라 목록 (권한을 받은 뒤라 이름이 보임). 이름으로 앞·뒤를 못 가리면 앞(front) 아닌 것 모두
  async function magDevs() {
    try {
      const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput' && d.deviceId);
      let back = all.filter(d => /back|rear|environment|후면/i.test(d.label));
      if (!back.length) back = all.filter(d => !/front|user|전면|셀카/i.test(d.label));
      mag.devs = back;
    } catch { mag.devs = []; }
  }
  const magDevIdx = () => { const id = magSet().deviceId; return id ? mag.devs.findIndex(d => d.deviceId === id) : -1; };
  // 기본 렌즈: 초광각이 아닌 '기본 카메라' (가까운 글씨가 또렷함)
  //   1) 이름이 'camera2 0' 또는 'camera 0'인 렌즈 (삼성 폰의 기본 카메라. 노트20: camera 0 = 기본, camera 2 = 초광각)
  //   2) 없으면 렌즈 2  3) 그것도 없으면 null → 폰이 고르는 뒤 카메라
  const magDefDev = () => mag.devs.find(d => /camera2? 0(?!\d)/i.test(d.label)) || (mag.devs.length >= 2 ? mag.devs[1] : null);
  const magDevName = d => String(d && d.label || '').replace(/,?\s*facing (back|front)/i, '').trim();
  function magStop() {
    if (mag.stream) mag.stream.getTracks().forEach(t => t.stop());
    mag.stream = null; mag.track = null; mag.ic = null;
    const v = magVid(); if (v) v.srcObject = null;
  }
  // 카메라 켜기 (고른 렌즈가 있으면 그것, 없으면 폰의 기본 뒤 카메라). 4K로 달라고 함
  async function magStart() {
    magStop(); mag.torch = false; mag.devFail = null;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 브라우저에서는 카메라를 쓸 수 없어요.');
    const gum = c => navigator.mediaDevices.getUserMedia({ video: c });
    const size = { width: { ideal: 3840 }, height: { ideal: 2160 } }, dflt = { ...size, facingMode: { ideal: 'environment' } };
    // 🪞 거울: 앞 카메라 (하나뿐이라 렌즈 고르기 없음, 1080p면 충분)
    // 그 밖: 직접 고른 렌즈 → 없으면 기본 카메라(magDefDev: camera2 0 → 렌즈 2) → 뒤 카메라가 하나뿐이면 폰의 기본
    const mir = mag.mode === 'mir';
    let devId = mir ? '' : mag.dev;
    if (!devId && !mir) { await magDevs(); const d = magDefDev(); if (d) devId = d.deviceId; }
    const want = mir ? { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: { ideal: 'user' } } : devId ? { ...size, deviceId: { exact: devId } } : dflt;
    let s;
    try { s = await gum({ ...want, zoom: true }); } // zoom: true → 폰 카메라 확대를 쓸 수 있게
    catch (e) {
      if (e && e.name === 'NotAllowedError') throw e;
      try { s = await gum(want); }
      catch (e2) { // 고른 렌즈(또는 렌즈 2)를 못 쓰면 폰의 기본 뒤 카메라로
        if (!devId || (e2 && e2.name === 'NotAllowedError')) throw e2;
        if (mag.dev) { mag.dev = ''; store.set('mag.dev', ''); }
        mag.devFail = devId; s = await gum(dflt);
      }
    }
    if (!mag.on) { s.getTracks().forEach(t => t.stop()); return false; } // 기다리는 사이 닫음
    mag.stream = s; mag.track = s.getVideoTracks()[0];
    try { mag.ic = window.ImageCapture ? new ImageCapture(mag.track) : null; } catch { mag.ic = null; }
    const v = magVid(); v.srcObject = s; v.play().catch(() => {});
    if (!v.videoWidth) await new Promise(r => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 3000); });
    const fm = magCaps().focusMode || [];
    if (fm.includes('continuous')) await mag.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    await magDevs();
    await magZoom(mag.z);
    magCapPaint();
    return true;
  }
  // 블박에서 열기. mode: 'bb' 🔍 돋보기 / 'mir' 🪞 거울
  async function magOpen(mode = 'bb') {
    if (mag.on || mag.busy) return;
    if (bb.seg) {
      const [ic, nm] = mode === 'mir' ? ['🪞', '거울'] : ['🔍', '돋보기'];
      if (!(await appAsk({ icon: ic, title: `녹화를 멈추고 ${nm}을 열까요?`, yes: '멈추고 열기', no: '계속 녹화',
        text: `${nm}을 쓰는 동안은 카메라를 같이 쓸 수 없어서 블박 녹화가 멈춰요.\n${nm}을 닫은 뒤 녹화 시작을 다시 눌러 주세요.` }))) return;
      bbSay('녹화를 중지합니다'); await bbRecStop();
    }
    if (!bb.open || mag.on) return;
    mag.busy = true;
    try {
      try { await bb.camP; } catch {}
      bbCamStop(); bbDimOff();
      magShow(mode);
      await magStart();
    } catch (e) { magMsg('⚠ 카메라를 켜지 못했어요\n' + bbErrText(e), 6000); }
    finally { mag.busy = false; magPaint(); }
  }
  // 화면 띄우기. mode: 'bb' 블박 돋보기 / 'cap' adb·OCR 사진 찍기 (배율은 따로 기억, 둘 다 처음 2x)
  //   찍기: 1x는 너무 가까이 대야 해서 초점이 잘 안 잡힘 → 처음 2x ('mag.zc2': 예전에 1x로 기억된 값은 버림)
  //   🪞 거울: 1x·1.5x·2x·3x (처음 1x, 'mag.zm')
  const MAG_ZS = { bb: [2, 4, 6, 8, 10], cap: [1, 2, 4, 6, 8, 10], mir: [1, 1.5, 2, 3] };
  const magZKey = () => mag.mode === 'cap' ? 'mag.zc2' : mag.mode === 'mir' ? 'mag.zm' : 'mag.z';
  function magShow(mode) {
    mag.mode = mode;
    const z0 = mode === 'mir' ? 1 : 2, z = +store.str(magZKey(), String(z0)); mag.z = MAG_ZS[mode].includes(z) ? z : z0;
    mag.on = true; mag.frozen = false; mag.torch = false; mag.track = null; mag.pz = { s: 1, x: 0, y: 0 }; mag.hw = 1; mag.css = mag.z;
    const el = $('#bbMag'); el.hidden = false; el.classList.toggle('cap', mode === 'cap'); el.classList.toggle('mir', mode === 'mir');
    $('.mag-zm', el).innerHTML = MAG_ZS[mode].map(v => `<button data-mag="z" data-z="${v}">${v}x</button>`).join('');
    $('[data-mag="close"]', el).title = mode === 'mir' ? '거울 닫기' : '돋보기 닫기';
    $('#magLens').hidden = true; $('#magCap').textContent = '';
    $('#magHint').innerHTML = mode === 'cap' ? '읽을 글자가 화면에 <b>다 들어오게</b> 맞추고 <b>📷 찍기</b><br>화면을 누르면 그 자리에 초점을 맞춰요'
      : mode === 'mir' ? '🪞 <b>거울</b> · 두 손가락으로 더 키울 수 있어요<br>💡 조명: 화면 가장자리를 밝혀 얼굴을 비춰요'
      : '글씨에서 <b>15cm</b>쯤 떨어져서 보세요<br>화면을 누르면 그 자리에 초점을 맞춰요';
    $('#magCv').hidden = true; magVid().hidden = false;
    magXf(); magHint(); magMsg(''); magPaint(); histSync();
  }
  function magClose(fromHistory) {
    if (!mag.on) return;
    mag.on = false; mag.frozen = false; mag.torch = false;
    clearTimeout(mag.afT); clearTimeout(mag.hintT); clearTimeout(mag.msgT); clearTimeout(mag.ringT);
    magStop();
    const el = $('#bbMag'); if (el) el.hidden = true;
    if (!fromHistory) histSync();
    if (mag.mode === 'cap') { const r = mag.capRes; mag.capRes = null; if (r) r(mag.capOut || null); mag.capOut = null; return; }
    if (bb.open && !document.hidden) bbCam().then(() => { bbMsg(''); bbPaint(); }).catch(e => bbMsg('⚠ ' + bbErrText(e)));
  }
  // 📷 adb·OCR 사진 찍기: 돋보기 카메라로 찍어 화면에 보이는 부분을 그림 파일(Blob)로 돌려줌
  //   닫거나 뒤로 가면 null, 카메라를 못 켜면 'nocam' (그때는 폰 카메라 앱으로)
  function magCapture() {
    if (mag.on || mag.busy) return Promise.resolve(null);
    return new Promise(async res => {
      mag.capRes = res; mag.capOut = null; mag.busy = true;
      try { magShow('cap'); await magStart(); }
      catch (e) { console.warn('magCapture', e); mag.capOut = 'nocam'; magClose(); }
      finally { mag.busy = false; if (mag.on) magPaint(); }
    });
  }
  // ✅ 이 사진으로 읽기: 멈춘 고화질 사진에서 화면에 보이는 부분만 잘라서
  function magUse() {
    const src = $('#magCv'); if (!mag.frozen || !src.width) return;
    const cv = magCrop(src, false);
    cv.toBlob(b => { cv.width = cv.height = 0; mag.capOut = b || null; magClose(); }, 'image/jpeg', 0.95);
  }
  async function magZoom(z) {
    mag.z = z; store.set(magZKey(), String(z));
    const c = magCaps(); let hw = 1;
    if (mag.track && c.zoom && c.zoom.max > 1) {
      hw = Math.max(c.zoom.min || 1, Math.min(z, c.zoom.max));
      try { await mag.track.applyConstraints({ advanced: [{ zoom: hw }] }); } catch { hw = 1; }
    }
    mag.hw = hw; mag.css = z / hw; mag.pz = { s: 1, x: 0, y: 0 };
    magXf(); magPaint();
  }
  // 배율 버튼: 멈춘 화면에서는 멈춘 사진을 더 키움 (멈춘 배율보다 작게는 안 됨)
  function magSetZ(z) {
    if (mag.frozen) { mag.pz.s = Math.max(1, z / mag.fz); magXf(); magPaint(); return; }
    magZoom(z);
  }
  // 🔄 렌즈 고르기 창
  function magLensOpen() {
    const p = $('#magLens');
    if (!p.hidden) { p.hidden = true; magPaint(); return; }
    const cur = magDevIdx(), def = mag.devs.indexOf(magDefDev());
    // 렌즈 이름(폰이 알려 주는 실제 이름)도 같이: 예) 렌즈 2 (기본) · camera2 0
    $('#magLensL').innerHTML = mag.devs.map((d, i) => `<button data-mag="dev" data-dev="${esc(d.deviceId)}" class="${i === cur ? 'on' : ''}">렌즈 ${i + 1}${i === def ? ' <small>(기본)</small>' : ''}${magDevName(d) ? ` <small>· ${esc(magDevName(d))}</small>` : ''}</button>`).join('');
    p.hidden = false; magPaint();
  }
  async function magLensPick(id) {
    $('#magLens').hidden = true;
    if (mag.busy || id === magSet().deviceId) { magPaint(); return; }
    if (mag.frozen) magUnfreeze();
    mag.dev = id; store.set('mag.dev', id);
    mag.busy = true; magMsg('🔄 렌즈를 바꾸는 중…');
    try {
      if (await magStart()) {
        const i = magDevIdx();
        magMsg(mag.devFail === id ? '⚠ 그 렌즈는 쓸 수 없어서 폰의 기본 렌즈로 돌아왔어요' : `🔄 렌즈 ${i + 1}로 바꿨어요\n글씨가 가장 또렷한 렌즈를 쓰세요`, 3000);
      }
    }
    catch (e) { magMsg('⚠ 렌즈를 바꾸지 못했어요\n' + bbErrText(e), 5000); }
    finally { mag.busy = false; magPaint(); }
  }
  // 화면을 누른 곳에 초점: 그 자리로 한 번 맞추고(single-shot), 3초 뒤 그 자리 기준으로 다시 자동 초점
  function magFocus(cx, cy) {
    const r = $('#magView').getBoundingClientRect(), ring = $('#magRing');
    ring.style.left = (cx - r.left) + 'px'; ring.style.top = (cy - r.top) + 'px';
    ring.hidden = true; void ring.offsetWidth; ring.hidden = false; // 애니메이션 처음부터
    clearTimeout(mag.ringT); mag.ringT = setTimeout(() => { ring.hidden = true; }, 900);
    const tr = mag.track, v = magVid(), vw = v.videoWidth, vh = v.videoHeight; if (!tr || !vw) return;
    const k = Math.max(r.width / vw, r.height / vh) * mag.css * mag.pz.s;
    let nx = Math.min(1, Math.max(0, 0.5 + (cx - r.left - r.width / 2 - mag.pz.x) / (k * vw))); const ny = Math.min(1, Math.max(0, 0.5 + (cy - r.top - r.height / 2 - mag.pz.y) / (k * vh)));
    if (mag.mode === 'mir') nx = 1 - nx; // 🪞 거울은 좌우가 뒤집혀 보임
    const fm = magCaps().focusMode || [], poi = { pointsOfInterest: [{ x: nx, y: ny }] };
    const one = fm.includes('single-shot') ? 'single-shot' : fm.includes('continuous') ? 'continuous' : null;
    tr.applyConstraints({ advanced: [one ? { ...poi, focusMode: one } : poi] })
      .catch(() => one ? tr.applyConstraints({ advanced: [{ focusMode: one }] }) : null).catch(() => {});
    clearTimeout(mag.afT);
    if (one === 'single-shot' && fm.includes('continuous'))
      mag.afT = setTimeout(() => { if (mag.track === tr) tr.applyConstraints({ advanced: [{ ...poi, focusMode: 'continuous' }] }).catch(() => tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] })).catch(() => {}); }, 3000);
  }
  async function magTorch() {
    if (!mag.track || !magCaps().torch) { magMsg('이 폰에서는 손전등을 켤 수 없어요', 2500); return; }
    mag.torch = !mag.torch;
    try { await mag.track.applyConstraints({ advanced: [{ torch: mag.torch }] }); }
    catch { mag.torch = false; magMsg('손전등을 켜지 못했어요', 2500); }
    magPaint();
  }
  // 작은 흑백 그림 (두 그림이 같은 장면인지 견줄 때)
  function magTiny(src, sx, sy, sw, sh) {
    const c = document.createElement('canvas'); c.width = 48; c.height = Math.max(8, Math.round(48 * sh / sw));
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, o = new Float32Array(c.width * c.height);
    let m = 0; for (let i = 0; i < o.length; i++) { o[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; m += o[i]; }
    m /= o.length; for (let i = 0; i < o.length; i++) o[i] -= m; // 밝기 차이는 빼고 모양만
    return o;
  }
  const magDiff = (a, b) => { const n = Math.min(a.length, b.length); let s = 0; for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]); return s / n; };
  // 고화질 한 장: 카메라로 실제 사진(초점 맞춰)을 찍어 영상과 같은 비율·같은 범위로 잘라 그림판에. 안 되면 영상 한 장면
  async function magGrab() {
    const v = magVid(), vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) return null;
    const out = document.createElement('canvas');
    if (mag.ic && mag.track) {
      let bmp = null;
      try {
        const ps = {};
        try { const pc = await mag.ic.getPhotoCapabilities(); const W = pc && pc.imageWidth; if (W && W.max) ps.imageWidth = Math.max(W.min || 0, Math.min(W.max, 4032)); } catch {} // 너무 큰 사진은 폰 메모리가 모자람
        const blob = await within(mag.ic.takePhoto(ps), 8000, '사진 찍기가 오래 걸려요');
        if (mag.torch && mag.track) mag.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {}); // 찍고 나면 손전등이 꺼지는 폰이 있음
        bmp = await createImageBitmap(blob);
        const pw = bmp.width, ph = bmp.height;
        if (pw && ph && (pw >= ph) === (vw >= vh)) { // 사진이 영상과 같은 방향일 때만 (돌아가 있으면 영상 한 장면으로)
          const va = vw / vh; let cw = pw, ch = ph;
          if (pw / ph > va) cw = ph * va; else ch = pw / va; // 영상과 같은 비율로 가운데
          const cands = [[(pw - cw) / 2, (ph - ch) / 2, cw, ch]];
          // 카메라 확대가 사진에도 들어갔는지 모르는 폰: 확대 안 된 경우(가운데를 더 잘라야 함)도 견줘 봄
          if (mag.hw > 1.2) cands.push([(pw - cw / mag.hw) / 2, (ph - ch / mag.hw) / 2, cw / mag.hw, ch / mag.hw]);
          let best = cands[0];
          if (cands.length > 1) {
            const ref = magTiny(v, 0, 0, vw, vh);
            best = cands.map(c => [c, magDiff(ref, magTiny(bmp, ...c))]).sort((a, b) => a[1] - b[1])[0][0];
          }
          if (best[2] >= vw * 0.9) { // 영상과 비슷하거나 더 크면 사진을 씀 (같은 크기여도 사진이 초점·화질이 더 좋음)
            const k = Math.min(1, 4096 / Math.max(best[2], best[3]));
            out.width = Math.round(best[2] * k); out.height = Math.round(best[3] * k);
            const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
            g.drawImage(bmp, best[0], best[1], best[2], best[3], 0, 0, out.width, out.height);
            return { cv: out, hq: true };
          }
        }
      } catch (e) { console.warn('takePhoto', e); if (mag.torch && mag.track) mag.track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {}); }
      finally { if (bmp) bmp.close(); }
    }
    out.width = vw; out.height = vh; out.getContext('2d').drawImage(v, 0, 0);
    return { cv: out, hq: false };
  }
  function magUnfreeze() {
    mag.frozen = false; $('#magCv').hidden = true; magVid().hidden = false;
    mag.pz = { s: 1, x: 0, y: 0 }; magXf(); magPaint();
  }
  async function magFreeze() {
    if (mag.frozen) { magUnfreeze(); magMsg(''); return; }
    if (mag.grabbing) return;
    if (!magVid().videoWidth) { magMsg('카메라가 켜지면 멈출 수 있어요', 2000); return; }
    mag.grabbing = true; magMsg('📷 또렷하게 찍는 중…');
    try {
      const r = await magGrab(); if (!r || !mag.on) return;
      const cv = $('#magCv'); cv.width = r.cv.width; cv.height = r.cv.height; cv.getContext('2d').drawImage(r.cv, 0, 0);
      r.cv.width = r.cv.height = 0;
      mag.frozen = true; mag.fz = mag.z; cv.hidden = false; magVid().hidden = true;
      mag.pz = { s: 1, x: 0, y: 0 }; magXf(); magPaint();
      magMsg(mag.mode === 'cap' ? '글씨가 또렷하면 ✅ 이 사진으로 읽기\n흐리면 ↺ 다시 찍기'
        : (r.hq ? '⏸ 고화질 사진으로 멈췄어요' : '⏸ 화면을 멈췄어요') + '\n두 손가락으로 더 키울 수 있어요', 2500);
    } finally { mag.grabbing = false; }
  }
  // 지금 화면에 보이는 부분만 잘라 새 그림판으로 (작게 잘렸으면 보기 좋게 키움). fx: ◐ 글씨 진하게도 넣을지
  function magCrop(src, fx) {
    const sw = src.width, sh = src.height;
    const r = $('#magView').getBoundingClientRect(), k = Math.max(r.width / sw, r.height / sh) * mag.css * mag.pz.s;
    const w = r.width / k, h = r.height / k, x = sw / 2 + (-r.width / 2 - mag.pz.x) / k, y = sh / 2 + (-r.height / 2 - mag.pz.y) / k;
    const up = Math.min(3, Math.max(1, 1600 / Math.max(w, h)));
    const cv = document.createElement('canvas'); cv.width = Math.round(w * up); cv.height = Math.round(h * up);
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
    if (fx) g.filter = MAG_FX;
    g.drawImage(src, x, y, w, h, 0, 0, cv.width, cv.height);
    return cv;
  }
  // 📷 사진: 지금 화면에 보이는 그대로(키운 부분만) 잘라서 다운로드 폴더로 → 갤러리에서 보임
  //   멈춘 화면이면 그 사진에서, 아니면 지금 고화질로 한 장 찍어서
  async function magShot() {
    if (mag.grabbing) return;
    let src = null, tmp = null;
    if (mag.frozen) src = $('#magCv');
    else {
      if (!magVid().videoWidth) { magMsg('카메라가 켜지면 찍을 수 있어요', 2000); return; }
      mag.grabbing = true; magMsg('📷 찍는 중…');
      try { const r = await magGrab(); if (r) src = tmp = r.cv; } finally { mag.grabbing = false; }
      if (!src || !mag.on) return;
    }
    const cv = magCrop(src, mag.sharp);
    if (tmp) tmp.width = tmp.height = 0;
    const fl = $('#magFlash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const name = `돋보기_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
    cv.toBlob(b => {
      cv.width = cv.height = 0;
      if (!b) { magMsg('⚠ 사진을 만들지 못했어요', 2500); return; }
      const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      magMsg('📷 사진을 저장했어요\n갤러리 → 다운로드 폴더', 2500);
    }, 'image/jpeg', 0.93);
  }
  $('#bbMag').addEventListener('click', e => {
    e.stopPropagation();
    const b = e.target.closest('[data-mag]'); if (!b) return;
    const a = b.dataset.mag;
    if (a === 'close') magClose();
    else if (a === 'z') magSetZ(+b.dataset.z);
    else if (a === 'torch') magTorch();
    else if (a === 'freeze') magFreeze();
    else if (a === 'shot') magShot();
    else if (a === 'cap') { if (!mag.frozen) magFreeze(); }
    else if (a === 'retake') { magUnfreeze(); magMsg(''); }
    else if (a === 'use') magUse();
    else if (a === 'lens') magLensOpen();
    else if (a === 'dev') magLensPick(b.dataset.dev);
    else if (a === 'lensx') { $('#magLens').hidden = true; magPaint(); }
    else if (a === 'light') { mag.light = !mag.light; store.set('mag.light', mag.light ? '1' : '0'); magPaint(); requestAnimationFrame(magXf); }
    else if (a === 'bright') { mag.bright = !mag.bright; store.set('mag.bright', mag.bright ? '1' : '0'); magPaint(); magMsg(mag.bright ? '☀ 화면을 밝게 보여줘요' : '☀ 원래 밝기로 보여줘요', 1500); }
    else if (a === 'sharp') { mag.sharp = !mag.sharp; store.set('mag.sharp', mag.sharp ? '1' : '0'); magPaint(); magMsg(mag.sharp ? '◐ 글씨를 진하게 보여줘요' : '◐ 원래 색으로 보여줘요', 1500); }
  });
  // 손가락: 한 번 톡 → 초점 / 멈춘 화면에서 두 손가락 → 키우기, 한 손가락 → 옮기기
  {
    const view = $('#magView'), pts = new Map(); let base = null, tap = null;
    const ctr = () => { const r = view.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    const rebase = () => {
      const ps = [...pts.values()]; if (!ps.length) { base = null; return; }
      const c = ctr(), m = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } : ps[0];
      base = { s: mag.pz.s, x: mag.pz.x, y: mag.pz.y, m: { x: m.x - c.x, y: m.y - c.y }, d: ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0, n: ps.length };
    };
    view.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { view.setPointerCapture(e.pointerId); } catch {}
      tap = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: Date.now() } : null;
      rebase();
    });
    view.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) tap = null;
      if (!(mag.frozen || mag.mode === 'mir') || !base) return; // 🪞 거울은 움직이는 화면에서도 손가락으로 키우기
      const ps = [...pts.values()], c = ctr();
      const m = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2 - c.x, y: (ps[0].y + ps[1].y) / 2 - c.y } : { x: ps[0].x - c.x, y: ps[0].y - c.y };
      let s = base.s;
      if (ps.length > 1 && base.d) s = Math.max(1, Math.min(6, base.s * Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) / base.d));
      // 손가락 사이(가운데)에 있던 곳이 손가락을 따라오게
      const S0 = mag.css * base.s, S1 = mag.css * s;
      mag.pz.s = s; mag.pz.x = m.x - S1 * (base.m.x - base.x) / S0; mag.pz.y = m.y - S1 * (base.m.y - base.y) / S0;
      magXf(); magPaint();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (e.type === 'pointerup' && tap && !pts.size && Date.now() - tap.t < 600 && !mag.frozen) magFocus(tap.x, tap.y);
      if (!pts.size) tap = null;
      rebase();
    };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    window.addEventListener('resize', () => { if (mag.on) magXf(); });
  }
  // 설정 → 🎥 블박: 저장 용량 · 지난 영상 지우기
  let bbDelDays = 3; // 지난 영상 지우기: 기본 3일보다 오래된 것
  function bbSetPaint() {
    $$('#bbResSeg button').forEach(b => b.classList.toggle('on', +b.dataset.bbres === bbRes()));
    $$('#bbDimSeg button').forEach(b => b.classList.toggle('on', +b.dataset.bbdim === bbDimAuto()));

    if (document.activeElement !== $('#bbSpdK')) $('#bbSpdK').value = bbSpdK();
    // 저장 용량 설명: 고른 화질에 맞춘 GB
    const gb = BB_KEEPS.map(k => (k * bbSegMB() / 1000).toFixed(1)).join('·');
    $('#bbKeepTxt').textContent = `10분짜리 영상을 6·12·24·36개(${bbRes()}p로 약 ${gb}GB)까지 남기고, 넘으면 가장 오래된 것부터 지워요. 휴대폰 저장공간이 모자라면 그 전에 오래된 것부터 지워요. 목록에서 🖼 갤러리로 이동한 영상은 다운로드 폴더(갤러리)에 따로 있어서 지워지지 않아요. (앱 안의 원본은 보낸 지 30분 뒤 지워요)`;
    $$('#bbKeepSeg button').forEach(b => b.classList.toggle('on', +b.dataset.bbkeep === bbKeep()));
    $$('#bbDelSeg button').forEach(b => b.classList.toggle('on', +b.dataset.bbdel === bbDelDays));
    if (!navigator.storage || !navigator.storage.getDirectory) return;
    bbFiles().then(fs => { $('#bbUse').textContent = `지금 저장된 블박 영상 ${fs.length}개 · ${bbSize(fs.reduce((s, f) => s + f.size, 0))}. 고른 기간보다 오래된 영상을 바로 지워요. 지금 녹화 중인 영상은 지우지 않아요.`; }).catch(() => {});
  }
  $('#bbKeepSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-bbkeep]'); if (!b) return;
    store.set('bb.keep', b.dataset.bbkeep); bbSetPaint(); bbPaint(); bbPrune().then(bbSetPaint);
  });
  $('#bbDimSeg').addEventListener('click', e => { const b = e.target.closest('[data-bbdim]'); if (!b) return; store.set('bb.dim', b.dataset.bbdim); bbSetPaint(); });
  $('#bbResSeg').addEventListener('click', e => { const b = e.target.closest('[data-bbres]'); if (!b) return; store.set('bb.res', b.dataset.bbres); bbSetPaint(); });

  // 속도 보정 %: 직접 입력 (50~150, 벗어나면 끝값으로. 비우거나 숫자가 아니면 원래 값으로)
  $('#bbSpdK').addEventListener('change', e => {
    const n = Math.round(parseFloat(e.target.value));
    if (isFinite(n)) store.set('bb.spdk', String(Math.min(150, Math.max(50, n))));
    e.target.value = bbSpdK(); bbPaint();
  });
  $('#bbSpdK').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  $('#bbDelSeg').addEventListener('click', e => { const b = e.target.closest('[data-bbdel]'); if (!b) return; bbDelDays = +b.dataset.bbdel; bbSetPaint(); });
  $('#bbDelGo').addEventListener('click', async () => {
    let files;
    try { files = (await bbFiles()).filter(f => !bb.active.has(f.name) && !bb.lock.has(f.name)); } catch (e) { $('#bbUse').textContent = '⚠ ' + bbErrText(e); return; } // 🔒 보호한 영상은 빼고
    const lim = Date.now() - bbDelDays * 864e5, del = bbDelDays ? files.filter(f => (f.end || f.start) < lim) : files;
    const what = bbDelDays ? `${bbDelDays}일 지난 블박 영상` : '블박 영상 전체';
    if (!del.length) { $('#bbUse').textContent = `${what}이 없어요.`; return; }
    const y = await appAsk({ icon: '🗑️', danger: true, title: `${what} ${del.length}개를 지울까요?`, text: `약 ${bbSize(del.reduce((s, f) => s + f.size, 0))}이에요. 지우면 되돌릴 수 없어요.${bb.lock.size ? '\n🔒 보호한 영상은 빼고 지워요.' : ''}\n(갤러리로 이동한 영상은 갤러리에 그대로 남아요)`, yes: '지우기', no: '취소' });
    if (!y) return;
    const dir = await bbDir(); let n = 0;
    for (const f of del) { try { await dir.removeEntry(f.name); n++; bbThDrop(f.name); } catch {} }
    bbSetPaint();
    setTimeout(() => { $('#bbUse').textContent = `🗑️ ${n}개를 지웠어요. ` + $('#bbUse').textContent; }, 300);
  });

  function openSettings() {
    bbSetPaint();
    $('#toolOut').textContent = diag.segDur ? `CCTV 영상 조각 길이: ${diag.segDur}초 (실시간과 약 ${diag.segDur * 3}초 차이)` : '';
    dlg.showModal();
  }

  $('#openSettings').addEventListener('click', openSettings);
  $('#cancelKey').addEventListener('click', () => dlg.close());
  // 📖 앱 설명 · 사용법: 설정 위에 겹쳐 열림 (닫으면 설정으로 돌아감). 열 때마다 모두 접고 맨 위부터
  $('#guideOpen').addEventListener('click', () => {
    const g = $('#guide'); $$('#guide details').forEach(d => { d.open = false; });
    g.showModal(); g.scrollTop = 0;
  });
  $('#guideX').addEventListener('click', () => $('#guide').close());
  // 펼친 메뉴가 화면 위로 오게
  $$('#guide details').forEach(d => d.addEventListener('toggle', () => { if (d.open) setTimeout(() => d.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30); }));
  $('#saveKey').addEventListener('click', () => {

    dlg.close(); render();
  });
  const toolOut = t => { $('#toolOut').textContent = t; };
  $('#toolIndex').addEventListener('click', async () => {
    toolOut('CCTV 목록 받는 중…');
    try {
      const list = await loadIndex('ex', { force: true }); // 영상 주소도 같이 새로 받으므로 지우지 않음
      // 광주 메뉴: '못 찾음' 표시를 풀고, 기본 항목 중 새 목록에 없는 CCTV는 이름으로 다시 찾기
      const ids = new Set(list.map(c => c.id));
      let again = 0;
      state.menus.forEach(m => m.items.forEach(it => {
        if (it.missing) { delete it.missing; again++; }
        if (it.find && it.id && (it.type || 'ex') === 'ex' && !ids.has(it.id)) { ['id', 'name', 'x', 'y', 'type'].forEach(k => delete it[k]); again++; }
      }));
      saveMenus();
      toolOut(`완료: 고속도로 CCTV ${list.length.toLocaleString()}개` + (again ? ` · 광주 메뉴 ${again}개 다시 찾기` : ''));
      repaintAfterReload();
    } catch (e) { toolOut('⚠ ' + e.message); }
  });
  // 목록을 새로 받은 뒤 지금 화면에 반영 (경로 화면은 영상을 끊지 않고 버튼만 다시 그림)
  function repaintAfterReload() {
    if (state.mode === 'ev') { evPaint(); evAgeText(); return; }
    if (state.mode === 'inc' || state.mode === 'jam') { trafficRepaint(); return; }
    renderFavs();
    if (isMenuView()) renderFeed();
    else if (!isHome() && route()) renderRoute();
  }
  $('#toolEv').addEventListener('click', async () => {
    toolOut('충전소 목록 받는 중…');
    const res = await Promise.allSettled(EV_ZONES.map(z => evLoadRegion(z, { force: true })));
    const ok = res.filter(r => r.status === 'fulfilled');
    const n = ok.reduce((a, r) => a + r.value.stations.size, 0);
    const bad = res.map((r, i) => r.status === 'rejected' ? `${EV_ZONES[i]}: ${r.reason.message}` : '').filter(Boolean);
    toolOut(`완료: ${ok.length}/${EV_ZONES.length}개 지역, 휴게소 충전소 ${n}곳` + (bad.length ? `\n⚠ ${bad.join('\n⚠ ')}` : ''));
    if (ok.length) ev.lastOk = Date.now();
    repaintAfterReload();
  });
  $('#toolRoads').addEventListener('click', async () => {
    toolOut('불러오는 중…');
    try {
      const all = await loadIndex('ex'); const count = {};
      all.forEach(c => { const r = splitName(c.name).road || '(노선 없음)'; count[r] = (count[r] || 0) + 1; });
      toolOut(Object.entries(count).sort((a, b) => a[0].localeCompare(b[0], 'ko')).map(([r, n]) => `${r} (${n})`).join('\n'));
    } catch (e) { toolOut('⚠ ' + e.message); }
  });

  // =====================================================================
  // 🧾 오더 길찾기: 오더(출·도 주소)마다 🚗 자동차 시간, 오더 사이(앞 오더 도 → 다음 오더 출)는 🚌 대중교통 경로
  // 예상 도착 시각은 안 보여 줌 (출발 시간이 보통 1~2시간씩 바뀌어서 소요시간만)
  // =====================================================================
  // 카카오 지도 SDK(주소 검색): map.js의 📍 장소 검색과 같이 씀 (같은 스크립트를 두 번 넣지 않게 여기 하나로)
  const KAKAO_JS_KEY = 'a918d69793bdf8e11438ac7045b4e1a9';
  let kkSdkP = null;
  window.kkSdk = function () {
    if (kkSdkP) return kkSdkP;
    kkSdkP = new Promise((ok, no) => {
      const k = window.kakao;
      if (k && k.maps && k.maps.services) return ok(k.maps.services);
      const s = document.createElement('script');
      s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_JS_KEY}&libraries=services&autoload=false`;
      s.onload = () => { try { window.kakao.maps.load(() => ok(window.kakao.maps.services)); } catch (e) { no(e); } };
      s.onerror = () => no(new Error('카카오 주소 검색을 불러오지 못했어요'));
      document.head.appendChild(s);
      setTimeout(() => no(new Error('카카오 주소 검색 응답이 없어요')), 15000);
    });
    kkSdkP.catch(() => { kkSdkP = null; });
    return kkSdkP;
  };
  const ORD_LS = 'order.list';
  // 앱을 껐다 켜도 마지막 화면 그대로: 펼친 다른 길, 바로조회한 구간, 대중교통 정렬, 마지막으로 쓴 저장칸
  const ORD_UI = 'order.ui';
  const ordUi0 = store.get(ORD_UI, {}, v => v && typeof v === 'object');
  const ord = {
    list: store.get(ORD_LS, [], v => Array.isArray(v)),
    // 구간 계산 결과: 'car|…' / 'bus|…' → { st: 'load' | 'ok' | 'err' | 'nokey', data, err, t }
    legs: new Map(),
    more: new Set(ordUi0.more || []), // 다른 경로까지 펼친 구간
    busAsk: new Set(), // [🚌 대중교통 바로조회]를 방금 누른 구간 (조회하면 바로 지움. ODsay는 누를 때와 오더를 막 넣었을 때만 부름)
    busAuto: false, // 캡처·붙여넣기로 오더를 막 넣었음: 이번 계산에서 대중교통 구간을 버튼 없이 바로 조회
    moreY: new Map(), // [다른 길 ▾]을 펼칠 때 그 버튼의 화면 높이 (접으면 그 화면으로 돌아감)
    slot: Number.isInteger(ordUi0.slot) ? ordUi0.slot : -1, // 마지막으로 저장하거나 불러온 저장칸 (파랗게)
    dirty: false,
  };
  let ordSeq = Date.now();
  // dep: 'now'면 예약 시각이 있어도 지금 출발 기준으로
  // off: 예약 출발 시각을 옮긴 분, gap: 다음 오더까지 'car'면 차량
  // hide: 감춘 오더 (한 줄로 접히고, 사이 대중교통은 앞뒤 남은 오더끼리 이음)
  const ordKeep = o => ({ id: o.id, date: o.date || '', time: o.time || '', dep: o.dep || '', off: o.off || 0, gap: o.gap || '', hide: o.hide ? 1 : 0, from: o.from, to: o.to });
  // 감추지 않은 오더만 [오더, ord.list 안 번호]로
  const ordVis = () => ord.list.map((o, i) => [o, i]).filter(([o]) => !o.hide);
  const ordSave = () => store.set(ORD_LS, ord.list.map(ordKeep));
  const ordUiSave = () => store.set(ORD_UI, { more: [...ord.more].slice(-30), busSort, busSortK: Object.fromEntries([...busSortK].slice(-30)), slot: ord.slot, src: ord.start, meMode: ord.meMode });
  // 자동차 시간도 휴대폰에 저장: 다시 켜면 바로 보이고, 20분 지난 것만 새로 받음
  const CAR_LS = 'order.car', CAR_KEEP = 12 * 3600000;
  function carCacheSet(k, data) {
    const c = store.get(CAR_LS, {}); c[k] = { t: Date.now(), data };
    const ks = Object.keys(c).filter(x => Date.now() - c[x].t < CAR_KEEP).sort((a, b) => c[b].t - c[a].t).slice(0, 40);
    store.set(CAR_LS, Object.fromEntries(ks.map(x => [x, c[x]])));
  }
  { const c = store.get(CAR_LS, {}); for (const k in c) if (c[k] && c[k].data && Date.now() - c[k].t < CAR_KEEP) ord.legs.set(k, { st: 'ok', data: c[k].data, t: c[k].t }); }
  // 예약 날짜 'YYYY-MM-DD' (캡처에서 읽음). 없으면 오늘로 봄
  const ymdDash = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ordDay = o => o.date || ymdDash(new Date());
  // 두 오더 모두 날짜를 읽었고 서로 다르면 '날짜가 바뀜'
  const dayChange = (a, b) => !!(a.date && b.date && a.date !== b.date);
  function dayLabel(ds) {
    const [y, m, d] = ds.split('-').map(Number), t = new Date(y, m - 1, d), now = new Date();
    const diff = Math.round((t - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
    const md = `${m}/${d} (${'일월화수목금토'[t.getDay()]})`;
    return diff === 0 ? '오늘 ' + md : diff === 1 ? '내일 ' + md : diff === 2 ? '모레 ' + md : md;
  }
  // q: 칸에 보이는 글자(상호 또는 주소), addr: 후보에서 고른 곳의 주소(상호일 때 칸 아래 작게)
  const ordPt = q => ({ q: (q || '').trim(), lat: null, lng: null, st: '' });
  const ordNew = () => ({ id: 'o' + (ordSeq++), time: '', from: ordPt(''), to: ordPt('') });
  const ordBlank = o => !o.from.q && !o.to.q;
  // 오더 칸은 늘 하나 이상 (처음 들어오면 빈 칸에 바로 주소를 칠 수 있게)
  const ordEnsure = () => { if (!ord.list.length) ord.list.push(ordNew()); };
  // 앱을 열 때 위치를 못 찾았던 주소는 다시 찾음 (ordPt 아래에 있어야 함: 저장된 오더가 있을 때 앱이 멈추지 않게)
  ord.list.forEach(o => ['from', 'to'].forEach(w => { const p = o[w] = { ...ordPt(''), ...(o[w] || {}) }; if (p.st !== 'ok') p.st = ''; }));
  // ODsay 키는 기본으로 들어 있음 (ODsay에 등록한 도메인에서만 쓸 수 있는 웹 키). 🔑 칸에 새 키를 넣으면 그 키로
  const DEFAULT_ODSAY_KEY = '6xjyfBlgJvxIB5CfXE0Y/4RuB/R3pOx8PQ/Dlq++Dqw';
  // 카카오 REST API 키(탁송지도 앱)도 기본으로 (자동차 시간: 카카오모빌리티 길찾기)
  const DEFAULT_KAKAO_REST_KEY = '5d2333bb0c188b9f3b365651a14a3afe';
  // 키 칸은 없앰: 늘 기본 키. 예전에 칸에 넣어 저장해 둔 키는 지움
  store.del('ord.kakao'); store.del('ord.odsay');
  const ordKey = k => k === 'odsay' ? DEFAULT_ODSAY_KEY : k === 'kakao' ? DEFAULT_KAKAO_REST_KEY : '';
  // ODsay 무료 한도가 하루 30번이라 아껴 씀: 받은 경로는 하루 동안 휴대폰에 저장, 오늘 몇 번 불렀는지 셈
  const ODSAY_DAY = 30;
  // 오더를 넣자마자 저절로 하는 조회는 여기까지 (나머지는 [바로조회] 버튼으로 직접)
  const BUS_AUTO_MAX = 25;
  const odsayToday = () => { const v = store.get('order.odsayN', null); return v && v.d === ymdOf(new Date()) ? v.n : 0; };
  const odsayCount = () => store.set('order.odsayN', { d: ymdOf(new Date()), n: odsayToday() + 1 });
  const BUS_LS = 'order.bus', BUS_KEEP = 24 * 3600000;
  function busCacheGet(k) { const c = store.get(BUS_LS, {}); const v = c[k]; return v && Date.now() - v.t < BUS_KEEP ? v : null; }
  function busCacheSet(k, data) {
    const c = store.get(BUS_LS, {}); c[k] = { t: Date.now(), data };
    // 오래된 것부터 지워서 40개까지만
    const ks = Object.keys(c).filter(x => Date.now() - c[x].t < BUS_KEEP).sort((a, b) => c[b].t - c[a].t).slice(0, 40);
    store.set(BUS_LS, Object.fromEntries(ks.map(x => [x, c[x]])));
  }
  const ordMsg = (t, err) => { const m = $('#ordMsg'); m.hidden = !t; m.innerHTML = t || ''; m.classList.toggle('err', !!err); };
  // 진행 막대: pc는 0~1, 없으면(null) 흐르는 막대. sub는 아래 작은 글. 막대는 한 번 만들고 고쳐 씀 (부드럽게 차오르게)
  // progSel: 막대를 그릴 곳 (🔧 adb 창에서 읽을 때는 그 창 안)
  let progSel = '#ordMsg';
  function ordProg(t, pc, sub) {
    const m = $(progSel);
    let p = m.querySelector('.ocr-prog');
    if (!p) {
      m.hidden = false; m.classList.remove('err');
      m.innerHTML = '<div class="ocr-prog"><div class="op-top"><span class="op-t"></span><b class="op-pc"></b></div><div class="op-bar"><i></i></div><small class="op-sub"></small></div>';
      p = m.querySelector('.ocr-prog');
    }
    const busy = pc == null, v = busy ? 0 : Math.max(0, Math.min(1, pc));
    p.classList.toggle('busy', busy);
    p.querySelector('.op-t').innerHTML = t;
    p.querySelector('.op-pc').textContent = busy ? '' : Math.round(v * 100) + '%';
    p.querySelector('.op-bar i').style.width = busy ? '' : (v * 100).toFixed(1) + '%';
    const s = p.querySelector('.op-sub'); s.innerHTML = sub || ''; s.hidden = !sub;
  }
  const fmtMin = m => { m = Math.max(1, Math.round(m)); return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : m + '분'; };
  // 길찾기에 쓰는 주소: 쉼표 뒤(층·상호·동)는 뺌
  const ordClean = q => String(q || '').replace(/\s+/g, ' ').split(/[,，]/)[0].replace(/\s*\(.*$/, '').trim();
  // 화면에 보일 짧은 이름: 시·도 빼고, 끝의 번지 숫자도 뺌 (서울 강서구 양천로53길 30 → 강서구 양천로53길)
  function ordShort(q) {
    const t = ordClean(q).split(' ');
    if (t.length > 2 && /(시|도|특별시|광역시|특별자치시|특별자치도)$|^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)$/.test(t[0])) t.shift();
    if (t.length > 1 && /^[\d-]+$/.test(t[t.length - 1])) t.pop();
    return t.join(' ') || q;
  }
  // 오더 화면 글자 → 오더 목록. '예약 … 11:00' 줄이 새 오더의 시작, [출]·[도] 줄이 주소 (캡처 글자 인식이 괄호·글자를 조금 틀려도 되게)
  function ordParseA(text) {
    const out = []; let cur = null;
    const lines = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const tidy = s => s.replace(/^[\s:：.,]+|[\s,，.]+$/g, '').trim();
    for (const l of lines) {
      // 예약 줄: 날짜·(오늘)을 빼고 남은 '시:분'
      // 글자 인식이 ':'를 숫자로 읽은 다섯 자리('11000'·'11500')는 앞 두 자리·뒤 두 자리로 (가운데 네 자리 10:00·15:00이 아니게)
      if (/예\s*약/.test(l)) {
        const rem = l.replace(/\d{4}\s*[-./]\s*\d{1,2}\s*[-./]\s*\d{1,2}/, ' ').replace(/\([^)]*\)/g, ' ');
        const tm = rem.match(/(\d{1,2})\s*[:;：]\s*(\d{2})/) || rem.match(/(?<!\d)(\d{2})\d(\d{2})(?!\d)/) || rem.match(/(?<!\d)(\d{2})\D?(\d{2})(?!\d)/);
        const ok = tm && +tm[1] < 24 && +tm[2] < 60;
        // 날짜: '2026-12-05' 그대로, 없으면 (오늘)·(내일)·(모레)로
        const dm = l.match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/), wd = l.match(/오늘|내일|모레/);
        let date = '';
        if (dm && +dm[2] >= 1 && +dm[2] <= 12 && +dm[3] >= 1 && +dm[3] <= 31) date = `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}`;
        else if (wd) { const t = new Date(); t.setDate(t.getDate() + ['오늘', '내일', '모레'].indexOf(wd[0])); date = ymdDash(t); }
        cur = { date, time: ok ? tm[1].padStart(2, '0') + ':' + tm[2] : '' }; out.push(cur); continue;
      }
      const f = l.match(/^[[(\{|Il1]?\s*[출줄춤촐]\s*[\])}|Il1:：]\s*(.+)$/);
      if (f) { if (!cur || cur.from) { cur = {}; out.push(cur); } cur.from = tidy(f[1]); continue; }
      const d = l.match(/^[[(\{|Il1]?\s*[도두]\s*[\])}|Il1:：]\s*(.+)$/);
      if (d) { if (!cur || cur.to) { cur = {}; out.push(cur); } cur.to = tidy(d[1]); continue; }
    }
    return out.filter(o => o.from || o.to);
  }
  // 두 번째 형식: '탁송 예약 확정' 화면. '11.30 (월) 오전 10:00' 줄 + 주소 줄들 아래 '출발지' / '도착지' 글자
  function ordParseB(text) {
    const out = []; let cur = null, buf = [];
    const lines = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    // 주소가 아닌 줄 (운행거리·걸리는 시간·안내 글 등)
    const junk = /운행\s*거리|km|^\d+$|^[약분]$|예\s*약|확\s*정|취\s*소|발주처|요청\s*사항|탁송\s*시작|^[^가-힣]*$/;
    // 줄 앞에 붙은 동그라미·네모 아이콘이 글자로 읽힌 것('_ ', '그 ', ': ', '0 ')은 뗌
    const tidy = s => s.replace(/^[0Oo]\s+(?=\S)/, '').replace(/^[^가-힣\d]+/, '').replace(/^[가-힣ㄱ-ㅎ]\s+(?=\S{2,})/, '').replace(/[\s,，.ㅁ]+$/, '').trim();
    for (const l of lines) {
      // 시각의 ':'를 숫자로 읽은 다섯 자리('10500')는 '10:00'으로 보고 날짜 줄을 찾음 (날짜 줄 찾기에만 씀)
      const dt = l.replace(/(?<!\d)(\d{2})\d(\d{2})(?!\d)/, '$1:$2').match(/(\d{1,2})\s*[.\/]\s*(\d{1,2})\s*(?:\([^)]{0,3}\))?\s*(오전|오후)?\s*(\d{1,2})\s*[:;：]\s*(\d{2})/);
      if (dt && +dt[1] >= 1 && +dt[1] <= 12 && +dt[2] >= 1 && +dt[2] <= 31) {
        // 연도가 없으니 올해로 보고, 두 달 넘게 지난 날짜면 다음 해 (1월에 보는 12월 오더 등)
        const now = new Date(); let y = now.getFullYear();
        if (new Date(y, +dt[1] - 1, +dt[2]) < new Date(now.getFullYear(), now.getMonth() - 2, now.getDate())) y++;
        let h = +dt[4]; if (dt[3] === '오후' && h < 12) h += 12; if (dt[3] === '오전' && h === 12) h = 0;
        cur = { date: `${y}-${dt[1].padStart(2, '0')}-${dt[2].padStart(2, '0')}`, time: h < 24 && +dt[5] < 60 ? `${String(h).padStart(2, '0')}:${dt[5]}` : '' };
        out.push(cur); buf = []; continue;
      }
      const isFrom = /출\s*발\s*지/.test(l), isTo = /도\s*착\s*지/.test(l);
      if (isFrom || isTo) {
        const w = isFrom ? 'from' : 'to';
        if (!cur || cur[w]) { cur = {}; out.push(cur); }
        cur[w] = buf.map(tidy).filter(Boolean).join(' '); buf = []; continue;
      }
      if (!junk.test(l)) buf.push(l);
    }
    return out.filter(o => o.from || o.to);
  }
  // 세 번째: 처음 보는 업체 화면. 출발·도착 표시(출·출발·출발지·상차 / 도·도착·도착지·하차)와 시각만 보고 읽음
  // 주소는 표시 줄 뒤 → 표시 위에 남은 주소 → 표시 아래 주소 순으로 찾음. 출발·도착이 다 있는 오더만 냄
  // 주소처럼 생긴 줄: 시·군·구 낱말, 또는 로·길·동·읍·면·리 뒤에 번지
  const ordIsAddr = s => /[가-힣]/.test(s) && !/\d\s*[:：]\s*\d{2}/.test(s)
    && (/[가-힣]+(?:시|군|구)(?:\s+[가-힣]|$)/.test(s) || /[가-힣\d]+(?:로|길)\s*\d/.test(s) || /[가-힣]+(?:동|읍|면|리)\s+\d/.test(s));
  // 줄에서 날짜·시각 찾기 ('12.05 오후 2:30', '2026-12-05 11:00', '12월 5일 10시 30분', '(내일) 09:00')
  function ordWhen(l) {
    // 글자 인식이 날짜와 시각을 붙여 읽은 것('12/0709:00')은 띄움
    l = l.replace(/(\d{1,2}\s*[.\/]\s*\d{2})(?=\d{1,2}\s*[:;：]\s*\d{2})/, '$1 ');
    const ymd = l.match(/(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
    let rem = ymd ? l.replace(ymd[0], ' ') : l;
    const md = ymd ? null : rem.match(/(?<![\d.])(\d{1,2})\s*(?:[.\/]|월)\s*(\d{1,2})\s*일?(?!\d|\s*km)/);
    if (md) rem = rem.replace(md[0], ' ');
    rem = rem.replace(/\([^)]{0,3}\)/g, ' ');
    // '3시간'(걸리는 시간)은 시각이 아님
    const tm = rem.match(/(오전|오후)?\s*(\d{1,2})\s*[:;：]\s*(\d{2})(?!\d)/) || rem.match(/(오전|오후)?\s*(\d{1,2})\s*시(?!간)\s*(?:(\d{1,2})\s*분)?/);
    if (!tm) return null;
    let h = +tm[2]; const mi = +(tm[3] || 0);
    if (tm[1] === '오후' && h < 12) h += 12; if (tm[1] === '오전' && h === 12) h = 0;
    if (h > 23 || mi > 59) return null;
    let date = '';
    const now = new Date(), wd = l.match(/오늘|내일|모레/);
    if (ymd && +ymd[2] >= 1 && +ymd[2] <= 12 && +ymd[3] >= 1 && +ymd[3] <= 31) date = `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    else if (md && +md[1] >= 1 && +md[1] <= 12 && +md[2] >= 1 && +md[2] <= 31) {
      // 연도가 없으면 올해, 두 달 넘게 지난 날짜면 다음 해
      let y = now.getFullYear();
      if (new Date(y, +md[1] - 1, +md[2]) < new Date(y, now.getMonth() - 2, now.getDate())) y++;
      date = `${y}-${md[1].padStart(2, '0')}-${md[2].padStart(2, '0')}`;
    } else if (wd) { const t = new Date(); t.setDate(t.getDate() + ['오늘', '내일', '모레'].indexOf(wd[0])); date = ymdDash(t); }
    return { date, time: String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0') };
  }
  function ordParseC(text) {
    // '출발: … 도착: …'처럼 한 줄에 둘 다 있으면 두 줄로 나눔
    const lines = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
      .flatMap(l => l.split(/\s+(?=(?:도\s*착\s*지?|하\s*차\s*지?)\s*[:：])/));
    // 주소가 아닌 줄 (안내 글·요금·전화 등)
    const junk = /요청\s*사항|인수증|입금|송금|고객님|운행\s*거리|km|탁송\s*시작|전화|연락처|010-|요금|운임|금액|메모|발주처|\d원/;
    const tidy = s => s.replace(/^[^가-힣\d]+/, '').replace(/^(?:주소|정보)\s*[:：]?\s*/, '').replace(/[\s,，.ㅁ]+$/, '').trim();
    // 표시: 두 글자 넘는 것(출발·도착지·상차…)은 띄어쓰기로도, 한 글자(출·도)는 괄호나 ':'가 있을 때만 ('경기도'·'도로' 등과 헷갈리지 않게)
    const lab = l => {
      let m = l.match(/^[^가-힣\d]{0,3}(출\s*발\s*지?|상\s*차\s*지?|도\s*착\s*지?|하\s*차\s*지?)(?:\s*[\])}>|:：ㅁ]|\s|$)\s*(.*)$/);
      if (m) return { w: /^[출상]/.test(m[1]) ? 'from' : 'to', rest: m[2] };
      m = l.match(/^[^가-힣\d]{0,2}[[(\{<]\s*([출도])\s*[\])}>]\s*(.*)$/) || l.match(/^([출도])\s*[:：]\s*(.*)$/);
      return m ? { w: m[1] === '출' ? 'from' : 'to', rest: m[2] } : null;
    };
    const it = lines.map((l, i) => {
      const L = lab(l);
      if (L) {
        const rest = tidy(L.rest);
        if (ordIsAddr(rest)) return { k: 'lab', w: L.w, a: rest };
        // '출발 10:00'·'도착 예정 13:00'은 시각 줄 (도착 시각은 오더 시각으로 안 씀)
        const t = ordWhen(l); if (t) return { k: 'time', ...t, skip: L.w === 'to' };
        return { k: 'lab', w: L.w, a: '' };
      }
      const t = ordWhen(l);
      // 맨 윗줄 '12:12 …'은 휴대폰 시계
      if (t && !ordIsAddr(l)) return { k: 'time', ...t, skip: (i === 0 && /^\d{1,2}:\d{2}/.test(l)) || /도\s*착|하\s*차/.test(l) };
      if (junk.test(l)) return { k: '' };
      if (ordIsAddr(l)) return { k: 'addr', a: tidy(l) };
      // 줄이 넘어가 번지·상호만 남은 줄 ('71 서아 성능장', '26-5')
      if (/^\d[\d-]*(?:\s|$)/.test(l) && l.length <= 25 && !/[:：]/.test(l)) return { k: 'cont', a: l };
      return { k: '' };
    });
    const out = []; let cur = null, open = null, want = null, last = null;
    const put = (w, a, s, i, below) => {
      if (!cur || cur[w]) { cur = { s, e: s }; out.push(cur); }
      cur[w] = a; cur.e = Math.max(cur.e, i); last = { o: cur, w, i, below };
    };
    it.forEach((x, i) => {
      if (x.k === 'time') { open = want = last = null; return; }
      if (x.k === 'lab') {
        if (x.a) { put(x.w, x.a, i, i, false); open = want = null; }
        else if (open) { put(x.w, open.a.join(' '), i, i, false); open = want = null; }
        else { want = { w: x.w, i }; last = null; }
        return;
      }
      if (x.k === 'addr' || x.k === 'cont') {
        // 바로 윗줄에 이어서 (주소가 두 줄로 넘어간 것)
        if (last && last.i === i - 1 && (last.below || x.k === 'cont')) { last.o[last.w] += ' ' + x.a; last.i = i; last.o.e = i; return; }
        if (open && open.i === i - 1) { open.a.push(x.a); open.i = i; return; }
        if (x.k === 'cont') return;
        if (want) { put(want.w, x.a, want.i, i, true); want = null; open = null; return; }
        open = { a: [x.a], i };
      }
    });
    // 시각: 오더 바로 위(앞 오더 뒤)에 있는 것, 또는 오더 바로 아래(다음 오더 앞)에 있는 것
    // 한 화면은 모양이 같으므로 첫 오더를 보고 정함: 위에 시각이 없고 아래에 있으면 모든 오더를 아래 시각으로
    const times = it.map((x, i) => x.k === 'time' && !x.skip ? { i, date: x.date, time: x.time } : null).filter(Boolean), used = new Set();
    const above = k => times.filter(t => t.i > (k ? out[k - 1].e : -1) && t.i < out[k].s).pop();
    const below = k => times.find(t => t.i > out[k].e && t.i < (k < out.length - 1 ? out[k + 1].s : Infinity));
    const down = out.length && !above(0) && !!below(0);
    const take = (o, t) => { if (t && !used.has(t)) { o.date = t.date; o.time = t.time; used.add(t); } };
    out.forEach((o, k) => take(o, down ? below(k) : above(k)));
    out.forEach((o, k) => { if (!o.time) take(o, down ? above(k) : below(k)); });
    return out.filter(o => o.from && o.to).map(o => ({ date: o.date || '', time: o.time || '', from: o.from, to: o.to }));
  }
  // 캡처 글자 인식이 손글씨 같은 글꼴에서 자주 틀리는 것 (번실→번길, 수원ㄴ1·특별41→시)
  // (시 고치기는 앞 두 낱말(시·도, 시·군)에만: '대남대로41' 같은 번지는 건드리지 않게)
  // 주소 앞에 붙은 아이콘 찌꺼기 글자 한 개('볼 전남…', '그 경기…')도 뺌
  const ocrFix = s => String(s || '').trim()
    .replace(/^[가-힣ㄱ-ㅎ]\s+(?=(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주))/, '')
    .replace(/번\s*[실긴깋갈]/g, '번길').split(' ')
    .map((t, i) => i < 2 ? t.replace(/([가-힣])(?:ㄴ1|ㄴl|41|시1|ㅅ1|사1)$/, '$1시') : t).join(' ');
  // 세 형식([출]/[도] 오더 목록, 탁송 예약 확정, 처음 보는 업체)으로 다 읽어 보고
  // 출발·도착이 다 찬 오더가 가장 많은 쪽을 씀 (같으면 앞 형식). 다 찬 게 없으면 조금이라도 읽은 쪽
  function ordParse(text) {
    const c = ordParseC(text), all = [ordParseA(text), ordParseB(text), c];
    const full = x => x.filter(o => o.from && o.to).length;
    let r = all.reduce((best, x) => full(x) > full(best) ? x : best);
    if (!r.length) r = all.find(x => x.length) || [];
    // 시각을 못 찾은 오더는 세 번째 방식이 같은 오더에서 찾은 시각으로 채움
    if (r !== c) r = r.map(o => { if (o.time) return o; const m = c.find(x => x.from === o.from && x.to === o.to && x.time); return m ? { ...o, date: m.date, time: m.time } : o; });
    return r.map(o => ({ ...o, from: ocrFix(o.from), to: ocrFix(o.to) }));
  }
  // 같은 오더인지: 출·도가 같고, 시각이 같거나 한쪽이 시각을 모를 때 (같은 길을 다른 시각에 두 번 가는 오더는 따로)
  const sameTime = (x, o) => !x.time || !o.time || (x.time === o.time && ordDay(x) === ordDay(o));
  // 읽은 오더를 목록에 더함 (같은 오더는 한 번만). 예약 시각이 있으면 시각 순으로
  function ordImport(found) {
    let n = 0;
    ord.list = ord.list.filter(o => !ordBlank(o)); // 비어 있는 칸은 치우고 읽은 오더로 채움
    for (const o of found) {
      if (ord.list.some(x => ordClean(x.from.q) === ordClean(o.from) && ordClean(x.to.q) === ordClean(o.to) && sameTime(x, o))) continue;
      ord.list.push({ id: 'o' + (ordSeq++), date: o.date || '', time: o.time || '', from: ordPt(o.from), to: ordPt(o.to) }); n++;
    }
    // 캡처·붙여넣기로 넣었으면 대중교통도 바로 조회 (오늘 받아 둔 경로는 한도를 안 씀)
    if (found.length) ord.busAuto = true;
    ordEnsure(); ordSort(); ordSave(); ordPaint(); ordRun();
    return n;
  }
  // 날짜 → 시각 순 (여러 장을 올려도 하나로 합쳐 정렬). 시각을 모르는 오더는 그 날짜의 맨 뒤('99:99'), 그 안에서는 넣은 순서
  const ordSort = () => {
    const key = o => ordDay(o) + ' ' + (o.time || '99:99');
    ord.list = ord.list.map((o, i) => [o, i]).sort((a, b) => key(a[0]).localeCompare(key(b[0])) || a[1] - b[1]).map(x => x[0]);
  };

  // ---------- 📷 캡처 글자 읽기: 휴대폰 안에서 (Tesseract 한글). 고객 주소가 외부 AI 서버로 가지 않음 ----------
  // 스크립트 받기: 30초 안에 안 오면 그 받기를 정리하고 오류 (다음 업로드 때 멈춘 받기를 또 기다리지 않고 새로 받게)
  // 정리한 뒤에 늦게 도착해도 window에 남으므로 다음에 바로 씀
  function scriptLoad(src, name, msgLoad, msgNet) {
    return new Promise((ok, no) => {
      if (window[name]) return ok(window[name]);
      const s = document.createElement('script');
      const t = setTimeout(() => { s.onload = s.onerror = null; s.remove(); no(new Error(OCR_SLOW)); }, 30000);
      s.src = src;
      s.onload = () => { clearTimeout(t); window[name] ? ok(window[name]) : no(new Error(msgLoad)); };
      s.onerror = () => { clearTimeout(t); s.remove(); no(new Error(msgNet)); };
      document.head.appendChild(s);
    });
  }
  let tessP = null;
  function tessLoad() {
    if (tessP) return tessP;
    tessP = scriptLoad('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'Tesseract', '글자 읽기 도구를 불러오지 못했어요', '글자 읽기 도구를 받지 못했어요 (인터넷 확인)');
    tessP.catch(() => { tessP = null; });
    return tessP;
  }
  // 글자 인식 전에 1.5배로 키우고 흑백으로 (파란 칸 안의 흰 숫자 '11:00'이 '1:00'으로 읽히던 것이 맞게 읽힘)
  async function ordPrep(file) {
    let bmp = null;
    try {
      bmp = await createImageBitmap(file);
      const s = Math.min(1.5, 3200 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
      // 캔버스로 옮겼으니 원본 그림은 바로 닫음 (여러 장 올릴 때 메모리 쌓이지 않게)
      bmp.close(); bmp = null;
      const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; p[i] = p[i + 1] = p[i + 2] = g; }
      x.putImageData(d, 0, 0); return c;
    } catch { if (bmp) bmp.close(); return file; }
  }
  // 시간 안에 안 끝나면 오류 (인터넷이 불안정해서 '읽는 중…'이 계속 남지 않게)
  const within = (p, ms, msg) => { let t = 0; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(msg)), ms); })]).finally(() => clearTimeout(t)); };
  const OCR_SLOW = '글자 읽기 도구를 받는 데 너무 오래 걸려요. 인터넷을 확인하고 다시 해 주세요.';
  // 읽는 동안 📂 업로드 버튼을 막음 (글자 읽기 작업이 여러 개 돌면 휴대폰 메모리·발열)
  let ocrBusy = false;
  function ocrBusySet(on) {
    ocrBusy = on;
    const b = $('#ordShotBtn'); b.disabled = on; b.textContent = on ? '📂 읽는 중…' : '📂 업로드';
  }
  // 예전 방식 (Tesseract): PaddleOCR 자료를 못 받았을 때만
  // 여러 장일 때 몇 번째 장인지 (한 장이면 안 붙임)
  const shotNo = (n, len) => len > 1 ? ` (${n + 1}/${len}장)` : '';
  // title: 막대 위 글 ('예전 방식으로 읽는 중' 등), sub: 막대 아래 작은 글 (넘어온 이유)
  // base·of: 올린 사진 중 몇 번째부터인지와 전체 장 수 (PaddleOCR이 앞 사진을 읽고 뒤 사진만 넘겼을 때 '3/4장'처럼)
  // 돌려줌: { found: 오더들, failed: 못 읽은 사진 번호(1부터) }. 한 장이 안 돼도 나머지는 계속, 모두 안 될 때만 오류
  async function tessReadShots(files, title = '📂 예전 방식으로 읽는 중', sub = '', base = 0, of = files.length) {
    let worker = null, idx = 0;
    try {
      ordProg(title, null, sub);
      // 도구 받기 30초, 한글 자료 받기·준비 90초 (처음 한 번은 자료가 커서 넉넉히)
      const T = await within(tessLoad(), 30000, OCR_SLOW);
      // 진행률은 이번에 읽을 장 수로 나눠 한 막대로 (장마다 0%로 돌아가지 않게)
      const lbl = () => title + shotNo(base + idx, of);
      const wp = T.createWorker('kor', 1, { logger: m => { if (m.status === 'recognizing text') ordProg(lbl(), (idx + (m.progress || 0)) / files.length, sub); } });
      // 시간이 지나 그만뒀는데 뒤늦게 준비된 작업은 바로 끔
      try { worker = await within(wp, 90000, OCR_SLOW); } catch (e) { wp.then(w => w.terminate()).catch(() => {}); throw e; }
      // 사진마다 따로 읽음 (형식이 다른 캡처를 섞어 올려도 각각 맞는 형식으로). 다 읽은 그림은 크기를 0으로 줄여 메모리 돌려줌
      const found = [], failed = [];
      let lastErr = null;
      for (const f of files) {
        ordProg(lbl(), idx / files.length, sub);
        let img = null;
        try { img = await ordPrep(f); const { data } = await worker.recognize(img); found.push(...ordParse(data.text)); }
        catch (e) { console.warn('Tesseract', base + idx + 1, e); failed.push(base + idx + 1); lastErr = e; }
        finally { if (img instanceof HTMLCanvasElement) img.width = img.height = 0; }
        idx++;
      }
      if (failed.length === files.length) throw lastErr || new Error('캡처를 읽지 못했어요');
      ordProg(title, 1, sub);
      return { found, failed };
    } finally { if (worker) worker.terminate().catch(() => {}); }
  }

  // ---------- 📂 캡처 글자 읽기: PaddleOCR (한글 전용 모델, Tesseract보다 훨씬 정확). 휴대폰 안에서만 읽음 ----------
  // 자료(모델 2개 + 사전, 약 18MB)는 처음 한 번 받아서 휴대폰(캐시 저장소)에 둠. 다음부터는 바로 시작
  // 받는 곳: 이 앱과 같은 곳의 ocr 폴더 → 없으면 같은 파일이 있는 허깅페이스
  const PAD_CACHE = 'ocr-v1';
  const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  const PAD_HF = 'https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main/';
  const PAD_FILES = [
    ['ocr/det.onnx', PAD_HF + 'detection/PP-OCRv5_mobile_det_infer.onnx', 4748769],
    ['ocr/rec-ko.onnx', PAD_HF + 'recognition/multi/korean/v5/korean_PP-OCRv5_mobile_rec_infer.onnx', 13443278],
    ['ocr/dict-ko.txt', PAD_HF + 'recognition/multi/korean/v5/ppocrv5_korean_dict.txt', 47452],
  ];
  // 받기: 30초 동안 한 바이트도 안 오면 그만둠. onGot(받은 바이트)
  async function padFetch(url, onGot) {
    const ac = new AbortController();
    let t = setTimeout(() => ac.abort(), 30000);
    const poke = () => { clearTimeout(t); t = setTimeout(() => ac.abort(), 30000); };
    try {
      const r = await fetch(url, { signal: ac.signal });
      if (!r.ok) throw new Error('자료 받기 실패 ' + r.status);
      if (!r.body) { const b = await r.arrayBuffer(); onGot(b.byteLength); return b; }
      const rd = r.body.getReader(), parts = [];
      let n = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        parts.push(value); n += value.length; onGot(n); poke();
      }
      const out = new Uint8Array(n); let o = 0;
      for (const p of parts) { out.set(p, o); o += p.length; }
      return out.buffer;
    } catch (e) { throw new Error(e.name === 'AbortError' ? '자료 받기가 멈췄어요 (인터넷 확인)' : e instanceof TypeError ? '자료를 받지 못했어요 (인터넷 확인)' : e.message); }
    finally { clearTimeout(t); }
  }
  const padCache = () => caches.open(PAD_CACHE).catch(() => null);
  // 휴대폰에 저장해 둔 것 → 없으면 받음. 크기가 정확히 맞아야 씀 (받다 끊긴 파일·오류 안내 쪽은 버림)
  // fresh: 저장분은 안 보고 새로 받음. 저장은 여기서 안 하고 모델 준비가 성공한 뒤에 (padKeep)
  async function padGet([own, alt, size], onGot, fresh) {
    const cache = fresh ? null : await padCache();
    if (cache) {
      const hit = await cache.match(own).catch(() => null);
      if (hit) {
        const b = await hit.arrayBuffer();
        if (b.byteLength === size) { onGot(b.byteLength, true); return { buf: b, kept: true }; }
        cache.delete(own).catch(() => {});
      }
    }
    let err = null;
    for (const u of [own, alt]) {
      try {
        const b = await padFetch(u, onGot);
        if (b.byteLength !== size) throw new Error('자료 파일이 이상해요');
        return { buf: b, kept: false };
      } catch (e) { err = e; onGot(0); }
    }
    throw err;
  }
  // 모델 준비가 성공한 뒤에만 휴대폰에 저장 (새로 받은 것만)
  async function padKeep(got) {
    const cache = await padCache(); if (!cache) return;
    got.forEach((g, i) => { if (!g.kept) cache.put(PAD_FILES[i][0], new Response(g.buf)).catch(() => {}); });
  }
  let ortP = null;
  function ortLoad() {
    if (ortP) return ortP;
    ortP = scriptLoad(ORT_URL + 'ort.min.js', 'ort', '글자 읽기 엔진을 불러오지 못했어요', '글자 읽기 엔진을 받지 못했어요 (인터넷 확인)')
      .then(ort => { ort.env.wasm.wasmPaths = ORT_URL; ort.env.wasm.numThreads = 1; return ort; });
    ortP.catch(() => { ortP = null; });
    return ortP;
  }
  const PAD_SLOW = '글자 읽기 준비가 너무 오래 걸려요';
  // 자료 3개 (처음에는 받는 동안 진행률)
  // have: 지난번 시도에서 이미 받은 것 (다시 받지 않음). 하나라도 못 받으면 오류에 받은 것(e.got)을 실어 보냄
  async function padFiles(fresh, have = [], title = '📥 글자 읽기 자료 받는 중') {
    const total = PAD_FILES.reduce((a, f) => a + f[2], 0), got = PAD_FILES.map(() => 0);
    let shown = -1, net = false;
    // 휴대폰에 저장해 둔 것(hit)만 쓸 때는 막대를 안 보임 (받는 게 있을 때만)
    const prog = i => (n, hit) => {
      got[i] = n; if (!hit) net = true;
      const pc = Math.min(99, Math.floor(got.reduce((a, b) => a + b, 0) / total * 100));
      if (net && pc !== shown) { shown = pc; ordProg(title, pc / 100, `처음 한 번만 받아요 (약 ${Math.round(total / 1e6)}MB) · 다음부터는 바로 시작`); }
    };
    const res = await Promise.allSettled(PAD_FILES.map((f, i) => {
      if (have[i]) { prog(i)(f[2], true); return have[i]; }
      return padGet(f, prog(i), fresh);
    }));
    const bad = res.find(r => r.status === 'rejected');
    if (bad) {
      const e = bad.reason instanceof Error ? bad.reason : new Error(String(bad.reason));
      e.net = true; e.got = res.map(r => r.status === 'fulfilled' ? r.value : null);
      throw e;
    }
    return res.map(r => r.value);
  }
  // 모델 2개 준비: 90초 제한 (처음에는 엔진 본체도 이때 받음). 시간이 지나 그만뒀는데 뒤늦게 준비된 모델은 바로 정리
  async function padSessions(ort, d, r) {
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const job = (async () => {
      const det = await ort.InferenceSession.create(d, opt);
      try { return { det, rec: await ort.InferenceSession.create(r, opt) }; }
      catch (e) { det.release().catch(() => {}); throw e; }
    })();
    try { return await within(job, 90000, PAD_SLOW); }
    catch (e) { job.then(s => { s.det.release().catch(() => {}); s.rec.release().catch(() => {}); }).catch(() => {}); throw e; }
  }
  // 엔진 + 모델 2개 + 사전 준비
  // 저장해 둔 자료로 모델 준비가 실패하면(파일이 상했을 수 있음) 저장분을 지우고 한 번만 새로 받아서 다시
  // 인터넷 탓으로 실패하면(엔진·자료를 못 받음, 받다 멈춤) 3초 쉬고 한 번만 더. 이미 받은 자료는 다시 받지 않음
  // 모델 준비 시간 초과(PAD_SLOW)는 휴대폰이 느린 것이라 다시 하지 않음 (또 90초를 기다리게 되므로)
  async function padOpen() {
    let have = [];
    for (let n = 0; ; n++) {
      try { return await padOpenOnce(have, n > 0); }
      catch (e) {
        if (n || !e.net) throw e;
        console.warn('PaddleOCR 다시 시도', e);
        if (e.got) have = e.got;
        ordProg('📥 다시 받아 보는 중', null, '인터넷이 잠깐 끊긴 것 같아요');
        await new Promise(r => setTimeout(r, 3000));
      }
    }
  }
  async function padOpenOnce(have, retry) {
    let ort;
    try { ort = await within(ortLoad(), 30000, OCR_SLOW); } catch (e) { e.net = true; throw e; }
    for (let again = false; ; again = true) {
      // 상한 저장분을 지우고 새로 받을 때(again)는 지난번 받은 것도 안 씀
      const got = await padFiles(again, again ? [] : have, retry ? '📥 다시 받아 보는 중' : undefined);
      ordProg('📂 읽을 준비 중', null);
      let s;
      try { s = await padSessions(ort, got[0].buf, got[1].buf); }
      catch (e) {
        // 시간 초과는 파일 탓이 아니라서 다시 받지 않음
        if (!again && e.message !== PAD_SLOW && got.some(g => g.kept)) { await caches.delete(PAD_CACHE).catch(() => {}); continue; }
        throw e;
      }
      padKeep(got);
      // 사전: 모델 출력 번호 = 줄 번호 (파일 첫 줄이 비어 있어서 0번 = 빈칸), 맨 끝에 띄어쓰기
      const dict = new TextDecoder().decode(got[2].buf).split(/\r?\n/);
      if (dict[dict.length - 1] === '') dict.pop();
      dict.push(' ');
      return { ort, ...s, dict };
    }
  }
  // 그림 → 모델 입력 (BGR 순서, mean/std로 맞춤)
  function padTensor(ort, ctx, w, h, mean, std) {
    const p = ctx.getImageData(0, 0, w, h).data, n = w * h, f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      f[i] = (p[i * 4 + 2] / 255 - mean[0]) / std[0];
      f[n + i] = (p[i * 4 + 1] / 255 - mean[1]) / std[1];
      f[2 * n + i] = (p[i * 4] / 255 - mean[2]) / std[2];
    }
    return new ort.Tensor('float32', f, [1, 3, h, w]);
  }
  // 1) 글자가 있는 곳 찾기: 글자일 확률 지도 → 이어진 덩어리마다 네모 (조금 넓혀서)
  async function padDetect(P, img) {
    const W0 = img.width, H0 = img.height, s = Math.min(1, 2560 / Math.max(W0, H0));
    const w = Math.max(32, Math.round(W0 * s / 32) * 32), h = Math.max(32, Math.round(H0 * s / 32) * 32);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
    const input = padTensor(P.ort, x, w, h, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]);
    c.width = c.height = 0;
    const out = await P.det.run({ [P.det.inputNames[0]]: input });
    const prob = out[P.det.outputNames[0]].data, lab = new Uint8Array(w * h), st = new Int32Array(w * h), boxes = [];
    for (let i = 0; i < w * h; i++) {
      if (prob[i] <= 0.3 || lab[i]) continue;
      let sp = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, sum = 0, cnt = 0;
      st[sp++] = i; lab[i] = 1;
      while (sp) {
        const k = st[--sp], kx = k % w, ky = (k - kx) / w;
        sum += prob[k]; cnt++;
        if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky;
        if (kx > 0 && !lab[k - 1] && prob[k - 1] > 0.3) { lab[k - 1] = 1; st[sp++] = k - 1; }
        if (kx < w - 1 && !lab[k + 1] && prob[k + 1] > 0.3) { lab[k + 1] = 1; st[sp++] = k + 1; }
        if (ky > 0 && !lab[k - w] && prob[k - w] > 0.3) { lab[k - w] = 1; st[sp++] = k - w; }
        if (ky < h - 1 && !lab[k + w] && prob[k + w] > 0.3) { lab[k + w] = 1; st[sp++] = k + w; }
      }
      // 너무 작거나 확률이 낮은 덩어리는 버림
      if (cnt < 10 || sum / cnt < 0.6) continue;
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, d = bw * bh * 1.5 / (2 * (bw + bh));
      boxes.push({
        x0: Math.max(0, (x0 - d) * W0 / w), x1: Math.min(W0, (x1 + 1 + d) * W0 / w),
        y0: Math.max(0, (y0 - d) * H0 / h), y1: Math.min(H0, (y1 + 1 + d) * H0 / h),
      });
    }
    return boxes.filter(b => b.y1 - b.y0 >= 6 && b.x1 - b.x0 >= 4);
  }
  // 2) 네모 하나 글자 읽기: 높이 48로 맞춰 모델에 → 칸마다 가장 높은 글자, 같은 글자 연속·빈칸은 뺌
  async function padRecog(P, img, b) {
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0, H = 48, W = Math.max(16, Math.min(3200, Math.ceil(H * bw / bh)));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, b.x0, b.y0, bw, bh, 0, 0, W, H);
    const input = padTensor(P.ort, x, W, H, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]);
    const out = await P.rec.run({ [P.rec.inputNames[0]]: input });
    const o = out[P.rec.outputNames[0]], T = o.dims[1], C = o.dims[2], d = o.data;
    let s = '', prev = -1;
    for (let t = 0; t < T; t++) {
      let m = -Infinity, mi = 0;
      for (let k = 0; k < C; k++) { const v = d[t * C + k]; if (v > m) { m = v; mi = k; } }
      if (mi !== 0 && mi !== prev) s += P.dict[mi] || '';
      prev = mi;
    }
    return s;
  }
  // 캡처 한 장 → 글자 (위에서 아래로 줄마다, 줄 안에서는 왼쪽부터)
  // end: 이 시각이 지나면 다음 글자 덩어리로 넘어가지 않고 그 자리에서 멈춤 (뒤에서 계속 돌지 않게)
  async function padRead(P, file, onPc, end) {
    const stop = () => { if (Date.now() > end) throw new Error('글자 읽기가 너무 오래 걸려요'); };
    const img = await createImageBitmap(file);
    try {
      const boxes = await padDetect(P, img), items = [];
      for (let i = 0; i < boxes.length; i++) { stop(); items.push({ ...boxes[i], t: await padRecog(P, img, boxes[i]) }); onPc((i + 1) / boxes.length); }
      items.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
      const lines = [];
      for (const it of items) {
        const cy = (it.y0 + it.y1) / 2, L = lines.find(l => Math.abs(l.cy - cy) < (it.y1 - it.y0) * 0.5);
        if (L) L.items.push(it); else lines.push({ cy, items: [it] });
      }
      return lines.map(l => l.items.sort((a, b) => a.x0 - b.x0).map(i => i.t).join(' ')).join('\n');
    } finally { img.close(); }
  }
  // 중간 사진에서 오류가 나면 앞에서 읽은 오더(e.found)와 다 읽은 장 수(e.done)를 오류에 실어 보냄
  // → 뒤 사진만 예전 방식으로 읽음 (앞 사진을 다시 읽지 않게)
  async function padReadShots(files) {
    const P = await padOpen();
    const found = [];
    let n = 0;
    try {
      // 막대는 전체 장 수로 나눠 하나로 (2장이면 첫 장을 다 읽었을 때 50%)
      const len = files.length, t = k => '📂 캡처 읽는 중' + shotNo(k, len);
      for (; n < len; n++) {
        ordProg(t(n), n / len);
        // 한 장에 3분까지 (경주가 아니라 읽는 쪽이 스스로 멈추므로, 멈춘 뒤에 모델을 정리함)
        const text = await padRead(P, files[n], f => ordProg(t(n), (n + f) / len), Date.now() + 180000);
        found.push(...ordParse(text));
      }
      ordProg(t(len - 1), 1);
      return found;
    } catch (e) { const er = e instanceof Error ? e : new Error(String(e)); er.found = found; er.done = n; throw er; }
    finally { P.det.release().catch(() => {}); P.rec.release().catch(() => {}); }
  }

  async function ordReadShots(files) {
    if (!files.length || ocrBusy) return;
    ocrBusySet(true);
    ordProg('📂 읽을 준비 중', null);
    try {
      // PaddleOCR → 안 되면(자료를 못 받음·시간 초과 등) 예전 방식 Tesseract
      // 중간 사진에서 안 되면 앞 사진 결과는 그대로 두고, 남은 사진만 Tesseract로 (done = PaddleOCR이 다 읽은 장 수)
      let found = [], done = 0, why = '', failed = [];
      try { found = await padReadShots(files); done = files.length; }
      catch (e) { console.warn('PaddleOCR', e); why = e.message || '새 글자 읽기를 못 씀'; found = e.found || []; done = e.done || 0; }
      if (done < files.length) {
        const rest = files.slice(done);
        try { const t = await tessReadShots(rest, '📂 예전 방식으로 읽는 중', esc(why), done, files.length); found = [...found, ...t.found]; failed = t.failed; }
        catch (e) {
          // 앞 사진을 읽어 둔 게 있으면 그건 살리고, 남은 사진은 못 읽었다고만 알림
          if (!done) throw e;
          console.warn('Tesseract', e); failed = rest.map((_, i) => done + i + 1);
        }
      }
      // PaddleOCR이 읽은 사진에서 오더를 하나도 못 찾았으면 그 사진들을 Tesseract로 한 번 더 (이때 Tesseract 오류는 '못 찾음'으로)
      if (!found.length && done) {
        const t = await tessReadShots(files.slice(0, done), '📂 다른 방식으로 한 번 더 읽는 중', '오더를 못 찾아서 다시 읽어 봐요', 0, files.length)
          .catch(e => { console.warn('Tesseract', e); return { found: [] }; });
        found = t.found;
      }
      const miss = failed.length ? `<br>⚠ ${failed.join('·')}번째 사진은 읽지 못했어요. 그 사진만 다시 올려 주세요.` : '';
      if (!found.length) { ordMsg('⚠ 캡처에서 출발·도착 주소를 찾지 못했어요. 오더 목록이나 탁송 예약 확정 화면을 캡처했는지 확인하거나 📋 붙여넣기를 써 주세요.' + miss, true); return; }
      // 업로드 버튼을 누를 때 '아니오'(바꾸기)를 골랐으면 지금 오더를 지우고 새로 읽은 것으로 (파일을 읽은 뒤에만 바꿈)
      if (ord.upMode === 'replace') { ord.list = []; ord.more.clear(); ord.busAsk.clear(); ord.slot = -1; ordUiSave(); slotPaint(); }
      const n = ordImport(found);
      ordMsg((n ? `✅ 오더 ${n}개를 읽었어요. 주소가 틀리게 읽혔으면 칸을 눌러 고쳐 주세요.` : '이미 들어 있는 오더예요.') + miss);
    } catch (e) { ordMsg('⚠ ' + esc(e.message || '캡처를 읽지 못했어요'), true); }
    finally { ocrBusySet(false); }
  }

  // ---------- 주소 → 위치 (카카오 주소 검색, 안 나오면 장소 이름 검색) ----------
  // 카카오 REST API 키로 바로 부름: 지도 SDK(JavaScript 키)는 카카오에 등록한 주소에서만 돼서,
  // 다른 곳에서 열면 검색이 막혀도 '못 찾음'처럼 보였음. 막힌 것(키·연결 오류)은 오류로 알려 줌
  async function kkLocal(kind, q) {
    const { r, j } = await fetchJson(`https://dapi.kakao.com/v2/local/search/${kind}.json?size=1&query=${encodeURIComponent(q)}`, { headers: { Authorization: 'KakaoAK ' + ordKey('kakao') } });
    if (!r.ok) throw new Error(r.status === 401 ? '카카오 REST API 키가 맞지 않아요' : `카카오 주소 검색 오류 ${r.status}${j && (j.message || j.msg) ? ': ' + (j.message || j.msg) : ''}`);
    // 좌표 + 카카오가 실제로 찾은 주소 (addr: 보여 줄 주소, all: 도로명·지번 모두 = 시·군·구 맞춰 보기용)
    return ((j && j.documents) || []).map(d => {
      const road = (d.road_address && d.road_address.address_name) || d.road_address_name || '';
      const jibun = (d.address && d.address.address_name) || d.address_name || '';
      return { y: d.y, x: d.x, addr: road || jibun, all: [road, jibun].filter(Boolean).join(' ') };
    });
  }
  // 주소 글자의 시·군·구 이름 (수원시·권선구·강서구 … / 서울특별시·광역시·통합특별시 같은 큰 이름은 뺌)
  const regionToks = q => String(q).replace(/[(),，]/g, ' ').split(/\s+/).filter(w => /^[가-힣]{1,6}[시군구]$/.test(w) && !/(특별|광역|자치)시$/.test(w));
  // 시·도 이름 → 카카오가 주소에 쓰는 짧은 이름 (서울특별시·서울 → 서울, 경기도 → 경기 …). 통합특별시는 광주·전남 둘 다
  const SIDO = [[/^서울/, ['서울']], [/^부산/, ['부산']], [/^대구/, ['대구']], [/^인천/, ['인천']], [/^대전/, ['대전']], [/^울산/, ['울산']], [/^세종/, ['세종특별자치시', '세종']],
    [/^(전남광주|광주전남)/, ['광주', '전남']], [/^광주(광역시|특별시)?$/, ['광주']], [/^경기(도)?$/, ['경기']], [/^강원/, ['강원특별자치도', '강원']],
    [/^(충북|충청북도)$/, ['충북']], [/^(충남|충청남도)$/, ['충남']], [/^(전북|전라북도|전북특별자치도)$/, ['전북특별자치도', '전북']], [/^(전남|전라남도)$/, ['전남']],
    [/^(경북|경상북도)$/, ['경북']], [/^(경남|경상남도)$/, ['경남']], [/^제주/, ['제주특별자치도', '제주']]];
  const sidoOf = w => (SIDO.find(([re]) => re.test(w)) || [, null])[1];
  // 찾은 주소가 입력한 곳과 같은지: 시·군·구가 모두 같아야 하고(낱말 단위: '서구'가 '강서구'에 걸리지 않게),
  // 입력에 시·도가 있으면 그것도 같아야 함 ('서울 강서구'를 '부산 강서구'로 잡지 않게)
  const regionOk = (q, found) => {
    const t = regionToks(q), ws = new Set(String(found).split(/\s+/));
    if (!t.length || !t.every(x => ws.has(x))) return false;
    // 시·도는 주소 맨 앞(첫 시·군·구 앞, 두 낱말까지)에서만 찾음 ('서울로'·'부산로' 같은 도로명에 걸리지 않게)
    const words = String(q).replace(/[(),，]/g, ' ').trim().split(/\s+/), i = words.findIndex(w => t.includes(w));
    const want = words.slice(0, Math.min(2, i < 0 ? 2 : i)).map(sidoOf).find(Boolean);
    return !want || want.some(s => ws.has(s));
  };
  // 주소 칸 후보: 카카오 주소 검색(주소로 칠 때) + 장소 검색(상호로 칠 때)
  async function kkSuggest(q) {
    const get = async kind => {
      const { r, j } = await fetchJson(`https://dapi.kakao.com/v2/local/search/${kind}.json?size=${kind === 'address' ? 3 : 8}&query=${encodeURIComponent(q)}`, { headers: { Authorization: 'KakaoAK ' + ordKey('kakao') } }, 8000);
      if (!r.ok) throw new Error(`카카오 검색 오류 ${r.status}`);
      return (j && j.documents) || [];
    };
    const [ad, kw] = await Promise.allSettled([get('address'), get('keyword')]);
    if (ad.status === 'rejected' && kw.status === 'rejected') throw ad.reason;
    const out = [];
    for (const d of ad.value || []) {
      const road = d.road_address && d.road_address.address_name, addr = road || d.address_name;
      out.push({ q: addr, addr: road && d.address && d.address.address_name !== road ? '지번 ' + d.address.address_name : '', lat: +d.y, lng: +d.x, road: road || '', jib: (d.address && d.address.address_name) || d.address_name || '' });
    }
    // 상호: 지도 🔍 검색 카드에 쓸 상세(전화·분류 전체·도로명/지번·카카오 장소 번호)도 같이
    for (const d of kw.value || []) out.push({ q: d.place_name, addr: d.road_address_name || d.address_name || '', cat: (d.category_name || '').split(' > ').pop(), lat: +d.y, lng: +d.x,
      tel: d.phone || '', url: d.place_url || '', kid: d.id || '', cats: d.category_name || '', road: d.road_address_name || '', jib: d.address_name || '' });
    return out;
  }
  // 여러 글자로 한꺼번에 (🎤: 소리가 같은 글자·크롬의 다른 후보): 각 글자의 1등부터 번갈아 한 목록에, 같은 곳은 한 번만
  async function kkSuggestMany(qs) {
    const rs = await Promise.allSettled(qs.map(t => kkSuggest(t)));
    if (rs.every(r => r.status === 'rejected')) throw rs[0].reason;
    const ls = rs.map(r => r.status === 'fulfilled' ? r.value : []), seen = new Set(), list = [];
    for (let k = 0; k < Math.max(...ls.map(l => l.length)); k++) for (const l of ls) {
      const s = l[k]; if (!s) continue;
      const key = `${s.q}|${s.lat.toFixed(4)}|${s.lng.toFixed(4)}`; if (seen.has(key)) continue;
      seen.add(key); list.push(s);
    }
    return list.slice(0, 15);
  }
  async function ordGeocode(q) {
    const ask = async (kind, t) => kkLocal(kind, t);
    const base = ordClean(ocrFix(q));
    const tries = [base];
    // 2026.7.1 광주·전남 통합: 카카오가 새 이름을 모르면 옛 이름(구는 광주, 시·군은 전남)으로
    const m = base.match(/^(전남광주통합특별시|광주전남통합특별시|전남광주특별시|광주특별시)\s+(\S+)(.*)$/);
    if (m) tries.push((/구$/.test(m[2]) ? '광주 ' : '전남 ') + m[2] + m[3]);
    // 도로명 + 번호만 (캡처 글자 인식이 시·구 이름을 틀렸거나 끝에 상호가 붙어 있어도 찾게: '매송고색로804번길 71')
    const rn = [...base.matchAll(/([가-힣]+(?:\d+번?)?(?:로|길)(?:\d+번?길)?)\s+(\d+(?:-\d+)?)(?!\d)/g)].pop();
    if (rn && rn[0] !== base) tries.push(rn[1] + ' ' + rn[2]);
    // 주소 그대로(통합 전 이름 포함)로 찾으면 확정. 도로명+번호만·상호 이름으로 찾았으면
    // 입력한 시·군·구가 찾은 주소에 있을 때만 확정, 아니면 chk(⚠ 확인 필요): 엉뚱한 지역의 같은 도로명을 정상으로 잡지 않게
    const full = m ? 2 : 1;
    const got = (d, sure) => ({ lat: +d.y, lng: +d.x, addr: d.addr, chk: !sure && !regionOk(base, d.all) });
    for (let i = 0; i < tries.length; i++) {
      const a = await ask('address', tries[i]);
      if (a.length) return got(a[0], i < full);
    }
    for (const t of [...new Set([...tries.slice(1), base, String(q).replace(/[,，]/g, ' ')])]) {
      const b = await ask('keyword', t);
      if (b.length) return got(b[0], false);
    }
    return null;
  }

  // ---------- 🚗 자동차 시간: 카카오모빌리티 길찾기 (지금 교통 기준) ----------
  async function fetchJson(url, opt = {}, ms = 15000) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await fetch(url, { ...opt, signal: ac.signal });
      const j = await r.json().catch(() => null);
      return { r, j };
    } catch (e) { throw new Error(e.name === 'AbortError' ? '응답이 없어요' : '인터넷 연결을 확인해 주세요'); }
    finally { clearTimeout(t); }
  }
  // 다른 길(alternatives)까지 한 번에 받음. 길마다 주로 타는 고속도로 이름 (길게 탄 것부터 3개를 탄 순서대로)
  function carRoads(rt) {
    const seen = new Map(), order = [];
    for (const sc of rt.sections || []) for (const rd of sc.roads || []) {
      const n = (rd.name || '').trim(); if (!n) continue;
      if (!seen.has(n)) { seen.set(n, 0); order.push(n); }
      seen.set(n, seen.get(n) + (rd.distance || 0));
    }
    const total = (rt.summary && rt.summary.distance) || 1;
    const hw = order.filter(n => /고속|순환|국도|자동차전용/.test(n) || seen.get(n) > total * 0.15);
    const top = new Set([...hw].sort((x, y) => seen.get(y) - seen.get(x)).slice(0, 3));
    // 익산평택고속도로(평택-부여) → 익산평택선
    const nice = n => n.replace(/\s*\(.*\)\s*$/, '').replace(/고속도로$/, '선');
    // dist: 3km 넘게 탄 도로별 거리(m) → 다른 길이 추천 길과 어디가 다른지 보여 줄 때 씀
    const dist = {};
    for (const n of order) if (seen.get(n) >= 3000) { const k = nice(n); dist[k] = (dist[k] || 0) + seen.get(n); }
    return { main: order.filter(n => top.has(n)).map(nice), dist };
  }
  // 다른 길이 추천 길과 다른 곳: 추천 길에서는 거의 안 탄 도로 (길게 탄 것부터 3개)
  const carDiff = (x, best) => Object.keys(x.dist || {}).filter(n => !((best.dist || {})[n] > x.dist[n] * 0.5)).sort((p, q) => x.dist[q] - x.dist[p]).slice(0, 3);
  // 추천 길(+카카오가 주는 다른 길) · 최소시간 · 최단거리를 한꺼번에 물어보고 같은 길은 하나로.
  // 먼 거리는 카카오가 다른 길을 잘 안 줘서 최소시간·최단거리로 비교할 길을 채움
  // dep 'YYYYMMDDHHMM'을 주면 그 시각에 출발할 때의 예상 교통으로 (카카오 미래 운행 정보 길찾기)
  async function ordCar(a, b, dep) {
    const key = ordKey('kakao');
    const api = dep ? `future/directions?departure_time=${dep}&` : 'directions?';
    const ask = async pr => {
      const { r, j } = await fetchJson(`https://apis-navi.kakaomobility.com/v1/${api}origin=${a.lng},${a.lat}&destination=${b.lng},${b.lat}&priority=${pr}${pr === 'RECOMMEND' ? '&alternatives=true' : ''}&summary=false`, { headers: { Authorization: 'KakaoAK ' + key } }, 20000);
      if (!r.ok) throw new Error(r.status === 401 ? '카카오 REST API 키가 맞지 않아요' : (j && (j.msg || j.message)) || '카카오 길찾기 오류 ' + r.status);
      const rts = ((j && j.routes) || []).filter(rt => rt.result_code === 0 && rt.summary);
      if (!rts.length) { const rt = j && j.routes && j.routes[0]; throw new Error((rt && rt.result_msg) || '자동차 경로를 찾지 못했어요'); }
      return rts.map((rt, i) => ({ tag: pr === 'TIME' ? '최소시간' : pr === 'DISTANCE' ? '최단거리' : i ? '다른 길' : '추천', min: rt.summary.duration / 60, km: rt.summary.distance / 1000, toll: (rt.summary.fare && rt.summary.fare.toll) || 0, ...(({ main, dist }) => ({ roads: main, dist }))(carRoads(rt)) }));
    };
    const [rec, ...more] = await Promise.allSettled(['RECOMMEND', 'TIME', 'DISTANCE'].map(ask));
    if (rec.status === 'rejected') throw rec.reason;
    const alts = [...rec.value];
    for (const m of more) if (m.status === 'fulfilled') for (const x of m.value)
      if (!alts.some(y => Math.abs(y.min - x.min) < 1 && Math.abs(y.km - x.km) < 1)) alts.push(x);
    return { ...alts[0], alts };
  }

  // ---------- 🚌 대중교통 경로: ODsay (버스 번호·지하철 호선·타고 내리는 곳·환승·도보·요금, 먼 거리는 KTX·고속버스) ----------
  const ODSAY_ERR = { '-98': '두 곳이 700m 안이에요. 걸어가면 돼요', '-99': '대중교통 경로가 없어요', '3': '출발지 근처에 정류장이 없어요', '4': '도착지 근처에 정류장이 없어요', '5': '출발·도착지 근처에 정류장이 없어요', '6': '출발지와 도착지가 너무 가까워요' };
  async function ordBus(a, b) {
    const key = ordKey('odsay');
    if (key === DEFAULT_ODSAY_KEY && odsayToday() >= ODSAY_DAY) throw new Error(`오늘 대중교통 조회 ${ODSAY_DAY}번을 다 썼어요. 카카오맵 버튼으로 봐 주세요`);
    if (key === DEFAULT_ODSAY_KEY) odsayCount();
    const { r, j } = await fetchJson(`https://api.odsay.com/v1/api/searchPubTransPathT?lang=0&SX=${a.lng}&SY=${a.lat}&EX=${b.lng}&EY=${b.lat}&apiKey=${encodeURIComponent(key)}`);
    const er = j && j.error && (Array.isArray(j.error) ? j.error[0] : j.error);
    if (er) {
      const code = String(er.code ?? ''), msg = er.msg || er.message || '';
      if (code === '-98') return { near: true };
      throw new Error(ODSAY_ERR[code] || (/apikey|auth|key/i.test(msg + code) ? 'ODsay 키가 맞지 않거나 이 주소(도메인)가 등록되지 않았어요' : 'ODsay 오류: ' + (msg || code)));
    }
    if (!r.ok || !j || !j.result) throw new Error('ODsay 응답이 이상해요 (' + r.status + ')');
    // 정렬(최소시간·최소환승·최소걷기)로 고를 수 있게 넉넉히 10개까지
    const paths = (j.result.path || []).slice(0, 10).map(p => {
      const steps = (p.subPath || []).map(s => ({
        t: s.trafficType, min: s.sectionTime || 0, m: s.distance || 0, from: s.startName || '', to: s.endName || '', n: s.stationCount || 0, way: s.way || '',
        // 타는 곳 위치 (걷는 줄의 [네이버 도보] 목적지)
        ...(isFinite(+s.startX) && isFinite(+s.startY) && s.startX ? { x: +(+s.startX).toFixed(6), y: +(+s.startY).toFixed(6) } : {}),
        // 방향: 탄 곳 바로 다음 역·정류장 (지나가는 목록의 두 번째), 버스는 정류장 번호(안내판의 5자리)도
        nx: (st => st && st[1] && st[1].stationName || '')(s.passStopList && s.passStopList.stations),
        ars: s.trafficType === 2 && s.startArsID && !/^[0\-\s]*$/.test(String(s.startArsID)) ? String(s.startArsID) : '',
        // 지하철: 들어가는 출구(ex)·나가는 출구(en) 번호와 위치, 빠른 환승 위치(door). ODsay가 안 줄 때도 있음
        ...(s.trafficType === 1 ? (() => {
          const no = v => v != null && /\d/.test(String(v)) ? String(v).trim() : '';
          const xy = (x, y) => isFinite(+x) && isFinite(+y) && +x && +y ? { x: +(+x).toFixed(6), y: +(+y).toFixed(6) } : null;
          return { ex: no(s.startExitNo), exP: no(s.startExitNo) ? xy(s.startExitX, s.startExitY) : null, en: no(s.endExitNo), enP: no(s.endExitNo) ? xy(s.endExitX, s.endExitY) : null, door: no(s.door) };
        })() : {}),
        lanes: [...new Set((s.lane || []).map(l => l.busNo || l.name).filter(Boolean))],
      })).filter(s => s.t !== 3 || s.min > 0);
      const rides = steps.filter(s => s.t !== 3).length, info = p.info || {};
      return { min: info.totalTime || steps.reduce((x, s) => x + s.min, 0), pay: info.payment || 0, tr: Math.max(0, rides - 1), walk: steps.filter(s => s.t === 3).reduce((x, s) => x + s.min, 0), steps, far: p.pathType >= 11 };
    });
    if (!paths.length) throw new Error('대중교통 경로가 없어요');
    return { paths };
  }

  // ---------- 구간 계산: 오더마다 🚗 출→도, 오더 사이 🚌 앞 도 → 다음 출 ----------
  const legKey = (kind, a, b) => `${kind}|${a.lat.toFixed(5)},${a.lng.toFixed(5)}|${b.lat.toFixed(5)},${b.lng.toFixed(5)}`;
  const LEG_TTL = { car: 20 * 60000, bus: BUS_KEEP }; // 자동차는 교통 따라 바뀌니 20분, 대중교통은 하루
  const CAR_FUTURE_TTL = 60 * 60000; // 예약 시각 출발 예상은 천천히 바뀌니 1시간
  // 예약 시각 출발: 오더에 날짜·시각이 있고 아직 5분 넘게 남았으면 'YYYYMMDDHHMM' (o.dep === 'now'면 지금 출발)
  // 예약 시각 (Date). o.off: [−30분][+30분]으로 옮긴 분 (원래 예약 시각에서)
  function rsvBase(o) {
    if (!o.time) return null;
    const [y, m, d] = ordDay(o).split('-').map(Number), [hh, mm] = o.time.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm);
  }
  const rsvAt = (o, off = o.off || 0) => { const b = rsvBase(o); return b ? new Date(+b + off * 60000) : null; };
  const RSV_MIN = 5 * 60000; // 지금보다 5분 넘게 남아야 예약 출발로 계산
  function rsvDep(o) {
    const t = rsvAt(o);
    if (!t || !(t - Date.now() > RSV_MIN)) return '';
    const p = n => String(n).padStart(2, '0');
    return `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}${p(t.getHours())}${p(t.getMinutes())}`;
  }
  // 옮긴 만큼: +30분 / +1시간 / −1시간 30분
  const offTxt = m => (m > 0 ? '+' : '−') + (a => (a >= 60 ? Math.floor(a / 60) + '시간' : '') + (a % 60 ? (a >= 60 ? ' ' : '') + a % 60 + '분' : ''))(Math.abs(m));
  const carDep = o => o.dep === 'now' ? '' : rsvDep(o);
  // 자동차 구간 키: 예약 시각 출발이면 뒤에 '@시각'
  const carKey = (o, dep = carDep(o)) => legKey('car', o.from, o.to) + (dep ? '@' + dep : '');
  function ordLegs() {
    const legs = [];
    // 📍 내 위치 → 오더1 출발지 (버튼을 눌러 위치를 받았을 때만)
    // 사이 구간은 [🚌 대중교통 | 🚗 차량] 고른 쪽만 (차량은 지금 출발 기준)
    // 감춘 오더는 빼고 남은 오더끼리 이음 (nx = 다음 오더의 ord.list 안 번호)
    const vis = ordVis(), f = vis[0];
    const sp = startPt(); if (sp && f && isGwangju(f[0].from)) legs.push({ kind: ord.meMode === 'car' ? 'car' : 'bus', a: sp, b: f[0].from, i: -1, nx: f[1], gap: true });
    vis.forEach(([o, i], k) => {
      legs.push({ kind: 'car', a: o.from, b: o.to, i, dep: carDep(o) });
      const n = vis[k + 1];
      if (n && !dayChange(o, n[0])) legs.push({ kind: o.gap === 'car' ? 'car' : 'bus', a: o.to, b: n[0].from, i, nx: n[1], gap: true }); // 날짜가 바뀌면 사이 구간은 필요 없음
    });
    return legs;
  }
  // 같은 오더 합치기: 주소 글자가 달라도(오더 목록 캡처 + 예약 확정 캡처) 출발·도착 위치가 같고 시각이 맞으면 하나로
  const samePt = (a, b) => a.st === 'ok' && b.st === 'ok' && Math.abs(a.lat - b.lat) < 5e-4 && Math.abs(a.lng - b.lng) < 5e-4;
  function ordMerge() {
    let n = 0;
    for (let i = 0; i < ord.list.length; i++) {
      const x = ord.list[i];
      for (let j = ord.list.length - 1; j > i; j--) {
        const o = ord.list[j];
        if (!samePt(x.from, o.from) || !samePt(x.to, o.to) || !sameTime(x, o)) continue;
        if (!x.time && o.time) { x.time = o.time; x.date = o.date; }
        if (!x.date && o.date) x.date = o.date;
        ord.list.splice(j, 1); n++;
      }
    }
    if (!n) return;
    ordSort(); ordSave(); ordPaintSoon();
    // 방금 띄운 '오더 n개를 읽었어요' 안내 밑에 덧붙임
    const m = $('#ordMsg'), prev = !m.hidden && !m.classList.contains('err') ? m.innerHTML + '<br>' : '';
    ordMsg(prev + `🔗 같은 오더 ${n}개는 위치가 같아서 하나로 합쳤어요.`);
  }
  let ordRunning = false;
  async function ordRun() {
    if (ordRunning) { ord.again = true; return; }
    ordRunning = true;
    let autoCut = false;
    try {
      do {
        ord.again = false;
        // 1) 주소 → 위치
        const pts = ord.list.flatMap(o => [o.from, o.to]).filter(p => p.q && !p.st);
        for (const p of pts) {
          p.st = 'load'; ordPaintSoon();
          // gaddr: 카카오가 찾은 주소 (상호만 쓴 칸도 어느 지역인지 알 수 있게)
          // chk: 찾긴 했는데 다른 지역일 수 있음 (⚠ 확인 필요, [맞아요]를 누르면 풀림)
          try { const g = await ordGeocode(p.q); if (g) { p.lat = g.lat; p.lng = g.lng; p.gaddr = g.addr || ''; p.chk = !!g.chk; p.st = 'ok'; } else p.st = 'none'; }
          catch (e) { p.st = 'err'; p.err = e.message; }
          ordSave(); ordPaintSoon();
        }
        if (pts.length) ordMerge();
        // 방금 찾은 주소 중 확인이 필요한 것: '오더 n개를 읽었어요' 안내 밑에 덧붙임
        const nChk = pts.filter(p => p.st === 'ok' && p.chk).length;
        if (nChk) {
          const m = $('#ordMsg'), prev = !m.hidden && !m.classList.contains('err') ? m.innerHTML + '<br>' : '';
          ordMsg(prev + `⚠ 확인이 필요한 주소 ${nChk}개가 있어요. ⚠ 표시된 칸을 확인해 주세요.`);
        }
        // 2) 구간 시간
        const jobs = [];
        for (const L of ordLegs()) {
          if (L.a.st !== 'ok' || L.b.st !== 'ok') continue;
          if (L.gap && Math.abs(L.a.lat - L.b.lat) < 1e-5 && Math.abs(L.a.lng - L.b.lng) < 1e-5) continue;
          const k = L.kind === 'car' ? legKey('car', L.a, L.b) + (L.dep ? '@' + L.dep : '') : legKey(L.kind, L.a, L.b), old = ord.legs.get(k);
          const ttl = L.kind === 'car' && L.dep ? CAR_FUTURE_TTL : LEG_TTL[L.kind];
          if (old && (old.st === 'load' || ((old.st === 'ok' || old.st === 'nokey') && Date.now() - old.t < ttl))) continue;
          // 오류: 자동차는 1분 뒤 다시, 대중교통은 한도가 적어서 '다시'를 누를 때만
          if (old && old.st === 'err' && (L.kind === 'bus' || Date.now() - old.t < 60000)) continue;
          if (L.kind === 'bus') {
            // 대중교통은 [바로조회]를 누른 구간만 (받아 둔 경로가 있어도 누르기 전에는 펼치지 않음)
            // 캡처·붙여넣기로 오더를 막 넣었을 때는 오늘·앞날 오더 사이 구간을 저절로 (지난 날짜는 한도만 써서 뺌)
            const asked = ord.busAsk.has(k), auto = !asked && ord.busAuto && ordDay(ord.list[L.nx] || {}) >= ymdDash(new Date());
            if (!asked && !auto) continue;
            // 누른 기록은 이번 한 번만 씀: 하루 지나 저절로 다시 조회되지 않게
            ord.busAsk.delete(k);
            // 오늘 받아 둔 경로가 있으면 그걸 보여 줌 (ODsay를 다시 부르지 않아 한도가 줄지 않음)
            const kept = busCacheGet(k);
            if (kept) { ord.legs.set(k, { st: 'ok', data: kept.data, t: kept.t }); continue; }
            // 저절로 조회는 오늘 25번까지: 남은 5번은 직접 누를 수 있게 버튼으로 남김
            if (auto && ordKey('odsay') === DEFAULT_ODSAY_KEY && odsayToday() >= BUS_AUTO_MAX) { autoCut = true; continue; }
          }
          // 새로 받는 동안 예전 시간은 그대로 보여 줌 (prev)
          const rec = { st: 'load', t: Date.now(), prev: old && old.data && old.st === 'ok' ? { data: old.data, t: old.t } : null }; ord.legs.set(k, rec);
          jobs.push((L.kind === 'car' ? ordCar(L.a, L.b, L.dep) : ordBus(L.a, L.b))
            .then(d => { rec.st = d.nokey ? 'nokey' : 'ok'; rec.data = d; if (!d.nokey) (L.kind === 'bus' ? busCacheSet : carCacheSet)(k, d); }, e => { rec.st = 'err'; rec.err = e.message; })
            .finally(() => { rec.t = Date.now(); ordPaintSoon(); }));
        }
        ordPaintSoon();
        await Promise.all(jobs);
      } while (ord.again);
      // 저절로 조회는 오더를 넣은 직후 한 번만 (뒤에 주소를 고치거나 순서를 바꾸면 버튼으로)
      ord.busAuto = false;
      if (autoCut) {
        const m = $('#ordMsg'), prev = !m.hidden && !m.classList.contains('err') ? m.innerHTML + '<br>' : '';
        ordMsg(prev + `🚌 오늘 대중교통 조회가 ${BUS_AUTO_MAX}번을 넘어서 나머지는 [바로조회] 버튼으로 조회해 주세요.`);
      }
    } finally { ordRunning = false; }
  }

  // ---------- 화면 ----------
  const kakaoLink = (kind, a, b) => `https://map.kakao.com/link/by/${kind === 'car' ? 'car' : 'traffic'}/${encodeURIComponent(ordShort(a.q).replace(/[,/]/g, ' '))},${a.lat},${a.lng}/${encodeURIComponent(ordShort(b.q).replace(/[,/]/g, ' '))},${b.lat},${b.lng}`;
  // 네이버지도 앱으로 길찾기 (자동차 car / 대중교통 public / 도보 walk). 안드로이드는 앱이 없으면 플레이스토어로
  // a가 없으면 출발지를 비워서 네이버 앱이 지금 내 위치에서 출발하게 함
  function naverLink(kind, a, b) {
    const s = a ? `slat=${a.lat}&slng=${a.lng}&sname=${encodeURIComponent(ordShort(a.q))}&` : '';
    const q = `route/${kind === 'car' ? 'car' : kind === 'walk' ? 'walk' : 'public'}?${s}dlat=${b.lat}&dlng=${b.lng}&dname=${encodeURIComponent(ordShort(b.q))}&appname=io.github.kjselfstudio`;
    return /Android/i.test(navigator.userAgent)
      ? `intent://${q}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end`
      : `nmap://${q}`;
  }
  // 카카오맵 앱 도보 길찾기: kakaomap://route?sp=출발&ep=도착&by=FOOT (카카오 공식 앱 주소). 안드로이드는 앱이 없으면 플레이스토어로
  //   a가 없으면 출발지(sp)를 비움 → 카카오맵이 지금 내 위치에서 출발 (2026-12 휴대폰에서 확인)
  function kakaoWalkLink(a, b) {
    const q = `route?${a ? `sp=${a.lat},${a.lng}&` : ''}ep=${b.lat},${b.lng}&by=FOOT`;
    return /Android/i.test(navigator.userAgent)
      ? `intent://${q}#Intent;scheme=kakaomap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=net.daum.android.map;end`
      : `kakaomap://${q}`;
  }
  // 티맵 앱 길안내: start·goal 방식 (휴대폰에서 출발지까지 잘 넘어가는 것 확인). 안드로이드는 앱이 없으면 플레이스토어로
  function tmapLink(a, b) {
    const n = p => encodeURIComponent(ordShort(p.q));
    const q = `route?startname=${n(a)}&startx=${a.lng}&starty=${a.lat}&goalname=${n(b)}&goalx=${b.lng}&goaly=${b.lat}`;
    return /Android/i.test(navigator.userAgent)
      ? `intent://${q}#Intent;scheme=tmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.skt.tmap.ku;end`
      : `tmap://${q}`;
  }
  // 목적지만 주는 길찾기 [카카오][네이버][티맵]: 충전소·휴게소 창 (출발 = 지금 내 위치. 카카오·네이버는 앱이 내 위치에서 출발,
  //   티맵은 지도가 아는 내 위치가 있으면 그 자리를 출발로). ⚙ '🧭 길찾기 버튼'에서 켜 둔 자동차 앱만 (다 꺼 두었으면 셋 다)
  function destLinksHtml(b) {
    const andr = /Android/i.test(navigator.userAgent);
    const it = (scheme, pkg, q) => andr ? `intent://${q}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${pkg};end` : `${scheme}://${q}`;
    const me = window.MapView && MapView.myPos ? MapView.myPos() : null;
    const tm = me ? tmapLink({ q: '내 위치', ...me }, b) : it('tmap', 'com.skt.tmap.ku', `route?goalname=${encodeURIComponent(ordShort(b.q))}&goalx=${b.lng}&goaly=${b.lat}`);
    const all = [['kakao', '카카오', '', it('kakaomap', 'net.daum.android.map', `route?ep=${b.lat},${b.lng}&by=CAR`)], ['naver', '네이버', 'nv', naverLink('car', null, b)], ['tmap', '티맵', 'tm', tm]];
    let on = all.filter(x => navOn(x[0])); if (!on.length) on = all;
    return `<div class="ord-as rs-go"><span class="rs-gol">🧭 길찾기</span>${on.map(x => `<a class="ord-a ${x[2]}" href="${esc(x[3])}">${x[1]}</a>`).join('')}</div>`;
  }
  // ---------- 💊 약국 영업시간: 국립중앙의료원 '전국 약국 정보 조회 서비스' (공공데이터포털, 날씨와 같은 인증키) ----------
  //   공공데이터포털에서 이 서비스 활용신청을 해야 받아짐 (안 되어 있으면 'noauth' → 카드에 안내). 답은 XML
  const PHARM_API = 'https://apis.data.go.kr/B552657/ErmctInsttInfoInqireService/';
  async function pharmGet(op, params) {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 9000);
    let r;
    try { r = await fetch(PHARM_API + op + '?' + new URLSearchParams({ serviceKey: wxKey(), pageNo: 1, ...params }), { signal: ac.signal }); }
    finally { clearTimeout(to); }
    if (r.status === 401 || r.status === 403) throw new Error('noauth');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text();
    if (/SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|Unauthorized|등록되지 않은/i.test(t)) throw new Error('noauth');
    const doc = new DOMParser().parseFromString(t, 'text/xml');
    return [...doc.getElementsByTagName('item')].map(it => Object.fromEntries([...it.children].map(c => [c.tagName, c.textContent.trim()])));
  }
  // 그 자리에서 가까운 약국 50곳: { name, lat, lng, tel, addr, hpid, start, end(오늘 영업시간 '0900'·'2100') }. 같은 곳은 10분 기억
  const pharmMem = new Map();
  async function pharmNear(lat, lng) {
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`, m = pharmMem.get(key);
    if (m && Date.now() - m.t < 600000) return m.v;
    const items = await pharmGet('getParmacyLcinfoInqire', { WGS84_LON: lng.toFixed(6), WGS84_LAT: lat.toFixed(6), numOfRows: 50 });
    const v = items.map(i => ({ name: i.dutyName || '', lat: +i.latitude, lng: +i.longitude, tel: i.dutyTel1 || '', addr: i.dutyAddr || '', hpid: i.hpid || '', start: i.startTime || '', end: i.endTime || '' }))
      .filter(x => x.name && finite(x.lat) && finite(x.lng));
    pharmMem.set(key, { t: Date.now(), v });
    return v;
  }
  // 요일별 영업시간 [월, 화, 수, 목, 금, 토, 일, 공휴일] → [시작, 끝] 또는 null(휴무)
  async function pharmWeek(hpid) {
    const it = (await pharmGet('getParmacyBassInfoInqire', { HPID: hpid, numOfRows: 1 }))[0];
    if (!it) throw new Error('none');
    return [1, 2, 3, 4, 5, 6, 7, 8].map(d => it[`dutyTime${d}s`] && it[`dutyTime${d}c`] ? [it[`dutyTime${d}s`], it[`dutyTime${d}c`]] : null);
  }
  // ---------- 📅 공휴일 (약국 '지금 영업 중' 판단: 공휴일이면 공휴일 영업시간) ----------
  //   한국천문연구원 '특일 정보' (공공데이터포털, 날씨와 같은 인증키 · 활용신청 필요). 해마다 30일 기억
  //   신청 전이거나 못 받으면 앱에 넣은 2026년 관공서 공휴일(대체공휴일 · 6/3 지방선거 포함)만
  const HOL_BUILTIN = new Set(['20260101', '20260216', '20260217', '20260218', '20260301', '20260302', '20260505', '20260524', '20260525',
    '20260603', '20260606', '20260815', '20260817', '20260924', '20260925', '20260926', '20261003', '20261005', '20261009', '20261225']);
  const holGot = new Map(); // 해 → Set('YYYYMMDD') (특일 정보에서 받은 것)
  let holNoAuth = false;
  const holKey = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  function holIs(d) {
    const k = holKey(d), got = holGot.get(d.getFullYear());
    return got ? got.has(k) : HOL_BUILTIN.has(k);
  }
  async function holYear(y) {
    if (holGot.has(y) || holNoAuth) return;
    const c = store.get(`hol.${y}`, null, v => isObj(v) && isArr(v.days));
    if (c && Array.isArray(c.days) && Date.now() - c.t < 30 * 864e5) { holGot.set(y, new Set(c.days)); return; }
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 9000);
    let r;
    try { r = await fetch('https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo?' + new URLSearchParams({ serviceKey: wxKey(), solYear: y, numOfRows: 100, pageNo: 1 }), { signal: ac.signal }); }
    finally { clearTimeout(to); }
    const t = await r.text();
    if (r.status === 401 || r.status === 403 || /SERVICE_KEY_IS_NOT_REGISTERED|SERVICE_ACCESS_DENIED|Unauthorized|등록되지 않은/i.test(t)) { holNoAuth = true; return; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const doc = new DOMParser().parseFromString(t, 'text/xml');
    const days = [...doc.getElementsByTagName('item')].filter(it => (it.getElementsByTagName('isHoliday')[0] || {}).textContent === 'Y')
      .map(it => ((it.getElementsByTagName('locdate')[0] || {}).textContent || '').trim()).filter(s => /^\d{8}$/.test(s));
    if (!days.length && !doc.getElementsByTagName('totalCount').length) throw new Error('bad'); // 이상한 답이면 기억하지 않음
    holGot.set(y, new Set(days)); store.set(`hol.${y}`, { t: Date.now(), days });
  }
  let holP = null;
  function holLoad() {
    const now = new Date(), ys = [...new Set([now.getFullYear(), new Date(now.getTime() - 864e5).getFullYear()])];
    if (!holP) holP = Promise.allSettled(ys.map(holYear)).finally(() => { holP = null; });
    return holP;
  }
  // 카드 아래 한 줄: 🚗 [카카오][네이버][티맵]  (띄고) [네이버대중교통] / 🚌 [카카오]  (띄고) [네이버대중교통]
  // 대중교통 구간의 카카오 버튼은 '카카오대중교통' (네이버대중교통과 이름을 맞춤)
  // 길찾기 버튼: ⚙ 설정 '🧭 길찾기 버튼'에서 켜 둔 앱만
  const mapLinks = (kind, a, b) => {
    const car = kind === 'car', h = [];
    if (navOn(car ? 'kakao' : 'kakaobus')) h.push(`<a class="ord-a" href="${kakaoLink(kind, a, b)}" target="_blank" rel="noopener">${car ? '카카오' : '카카오대중교통'}</a>`);
    if (car && navOn('naver')) h.push(`<a class="ord-a nv" href="${esc(naverLink('car', a, b))}">네이버</a>`);
    if (car && navOn('tmap')) h.push(`<a class="ord-a tm" href="${esc(tmapLink(a, b))}">티맵</a>`);
    if (navOn('naverbus')) h.push(`<a class="ord-a nv pub" href="${esc(naverLink('bus', a, b))}">네이버대중교통</a>`);
    return `<div class="ord-as">${h.join('')}</div>`;
  };
  // 지도(카카오 지도 이어보기)에서 고른 곳 카드에 쓰는 네비 길찾기 도구: 내 위치(a) → 그곳(b) { lat, lng, q: 이름 }
  // 🚗 예상 시간(카카오 길찾기), 🚌 대중교통(ODsay, 하루 한도 그대로), 길찾기 앱 버튼(⚙ '🧭 길찾기 버튼'에서 켜 둔 것만 + 도보)
  window.navKit = {
    toast: m => vcToast(m), histSync: () => histSync(), // 지도 밖에서 연 👁 로드뷰의 알림·뒤로 가기
    car: (a, b) => ordCar(a, b),
    bus: (a, b) => ordBus(a, b),
    fmtMin,
    links(a, b) {
      const h = mapLinks('car', a, b), w = [];
      if (navOn('kakaowalk')) w.push(`<a class="ord-a wk" href="${esc(kakaoWalkLink(a, b))}">카카오 도보</a>`);
      if (navOn('naverwalk')) w.push(`<a class="ord-a nv wk" href="${esc(naverLink('walk', a, b))}">네이버 도보</a>`);
      return w.length ? h.replace(/<\/div>$/, w.join('') + '</div>') : h;
    },
    // 🚌 받은 대중교통 경로를 네비 사이 구간과 똑같은 모양으로: [추천|최소시간|최소환승|최소걷기] + 시간·환승·요금·도보 + 색 막대 + 단계(정류장 번호·출구·도보 버튼) + 다른 경로
    // v = { paths, so: 정렬, open: 다른 경로 펼침 }, dest = { name, pt }. 누르는 버튼: data-ksort="time" / data-kmore
    busHtml(v, dest) {
      const ps = busSorted(v.paths, v.so);
      const sort = ps.length > 1 ? `<div class="ord-sort">${BUS_SORTS.map(([s, l]) => `<button class="${v.so === s ? 'on' : ''}" data-ksort="${s}">${l}</button>`).join('')}</div>` : '';
      return sort + routeHtml(ps[0], 0, dest) + (v.open ? ps.slice(1).map((p, i) => routeHtml(p, i + 1, dest)).join('') : '')
        + (ps.length > 1 ? `<button class="ord-more" data-kmore>${v.open ? '접기 ▴' : `다른 경로 ${ps.length - 1}개 ▾`}</button>` : '');
    },
    // 💊 약국 영업시간 (map.js 카카오 지도 💊 약국 찾기에서 부름)
    pharmNear: (lat, lng) => pharmNear(lat, lng),
    pharmWeek: hpid => pharmWeek(hpid),
    isHoliday: d => holIs(d), // 그날이 공휴일인지 (받아 둔 것 + 앱에 넣은 2026년 목록)
    holLoad: () => holLoad(),  // 올해·어제의 해 공휴일 받기 (한 번 받으면 30일 기억)
    busSort: () => busSort, // 네비에서 고른 정렬 (처음 값)
    odsayTxt: () => ordKey('odsay') === DEFAULT_ODSAY_KEY ? `오늘 조회 ${odsayToday()}/${ODSAY_DAY}` : '',
    fit: box => barsFit(box), // 한 줄에 안 들어가는 색 막대는 작게
  };
  function ptRow(o, which, label) {
    const p = o[which];
    const chk = p.st === 'ok' && p.chk;
    const st = chk ? '<span class="st bad" title="확인 필요">⚠</span>' : p.st === 'ok' ? '<span class="st" title="위치 찾음">📍</span>' : p.st === 'load' ? '<span class="st">…</span>' : p.st === 'none' || p.st === 'err' ? '<span class="st bad">⚠</span>' : '<span class="st"></span>';
    // ⚠ 확인 필요: 도로명만·상호로 찾았는데 시·군·구가 다르거나 알 수 없음 → 잡힌 주소를 보여 주고 [맞아요] / 틀리면 후보에서 고르기
    const note = chk ? `<div class="ord-note ord-chk">⚠ <b>확인 필요</b>: ${esc(p.gaddr || '?')} 로 잡혔어요. 맞으면 <button type="button" class="btn small" data-ok="${which}">맞아요</button>, 틀리면 칸을 눌러 후보에서 골라 주세요.</div>`
      : p.st === 'none' ? '<div class="ord-note">이 주소의 위치를 못 찾았어요. 칸을 눌러 후보 목록에서 골라 주세요.</div>' : p.st === 'err' ? `<div class="ord-note">${esc(p.err || '주소 검색 오류')}</div>` : '';
    // 주소 칸 아래 작게: 후보에서 고른 주소, 없으면 카카오가 찾은 주소 (확인 필요일 때는 안내에 나오니 뺌)
    const sa = p.addr || (p.gaddr && p.gaddr !== p.q ? p.gaddr : '');
    const sub = sa && p.st === 'ok' && !chk ? `<div class="ord-addr">${esc(sa)}</div>` : '';
    // ✕: 칸 비우기 (글자가 있을 때만 보임)
    return `<div class="ord-pt"><b>${label}</b><input data-pt="${which}" value="${esc(p.q)}" placeholder="${which === 'from' ? '출발: 상호나 주소' : '도착: 상호나 주소'}" readonly inputmode="none" autocomplete="off"><button type="button" class="ord-x" data-x="${which}" aria-label="지우기" ${p.q ? '' : 'hidden'}>✕</button>${VOICE_OK ? `<button type="button" class="mic ord-mic" data-mic="${which}" title="말로 입력" ${p.q ? 'hidden' : ''}>🎤</button>` : ''}${st}</div>${sub}${note}`;
  }
  function legState(kind, a, b, key) {
    if (!a.q || !b.q) return { msg: '' };
    if (a.st !== 'ok' || b.st !== 'ok') return { msg: a.st === 'load' || b.st === 'load' || !a.st || !b.st ? '위치 찾는 중…' : '위치를 못 찾은 주소가 있어요' };
    const k = key || legKey(kind, a, b);
    // 대중교통은 [바로조회]를 누른 구간만 (하루 저장해 둔 것은 바로)
    return ord.legs.get(k) || (kind === 'bus' && !ord.busAsk.has(k) ? { st: 'ask' } : { st: 'load' });
  }
  const retryBtn = k => ` <button class="btn small" data-retry="${esc(k)}">다시</button>`;
  const kmTxt = km => km.toFixed(km < 10 ? 1 : 0) + 'km';
  // 🚗 다른 길 한 줄: 추천 길보다 몇 분 더/덜 걸리는지
  function altHtml(x, best, i) {
    const df = Math.round(x.min) - Math.round(best.min);
    return `<div class="ord-alt"><small>${esc(x.tag || '다른 길 ' + (i + 1))}</small> <b>${fmtMin(x.min)}</b> ${df ? `<span class="${df > 0 ? 'up' : 'dn'}">(${df > 0 ? '+' : '−'}${fmtMin(Math.abs(df))})</span>` : '(같음)'} · ${kmTxt(x.km)}${x.toll ? ` · 통행료 ${x.toll.toLocaleString()}원` : ''}${x.roads && x.roads.length ? `<br>${esc(x.roads.join(' → '))}` : ''}${(d => d.length ? `<br><small>추천 길과 다른 곳: ${esc(d.join(', '))}</small>` : '')(carDiff(x, best))}</div>`;
  }
  // 받은 지 얼마나 됐는지: 방금 / 5분 전 / 1시간 전
  const agoTxt = t => { const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? '방금' : m < 60 ? m + '분 전' : Math.floor(m / 60) + '시간 전'; };
  function carHtml(o) {
    if (!o.from.q || !o.to.q) return ''; // 출·도가 다 들어가야 시간 줄이 보임
    const dep = carDep(o), rsv = rsvDep(o);
    const k = o.from.st === 'ok' && o.to.st === 'ok' ? carKey(o, dep) : '';
    // 출발 시각 표시: 오늘이면 '10:00', 다른 날이면 '12/5 10:00' (−30/+30으로 옮긴 시각)
    const t = rsvAt(o), off = o.off || 0, p2 = n => String(n).padStart(2, '0');
    const rl = t ? (ymdDash(t) !== ymdDash(new Date()) ? `${t.getMonth() + 1}/${t.getDate()} ` : '') + `${p2(t.getHours())}:${p2(t.getMinutes())}` : '';
    // [지금 출발 | 예약 시각 출발] [−30분][+30분]: 예약 시각이 아직 안 지났을 때만
    // 옮겼으면 '16:50 출발 (예약 +30분)', 지금보다 앞으로는 못 옮김
    const canDn = (x => x && x - Date.now() > RSV_MIN)(rsvAt(o, off - 30));
    const depSeg = rsv && k ? `<div class="car-dep"><span class="ord-seg"><span class="${dep ? '' : 'on'}" data-dep="now">지금 출발</span><span class="${dep ? 'on' : ''}" data-dep="rsv">${off ? `${esc(rl)} 출발 <small>(예약 ${offTxt(off)})</small>` : `예약 ${esc(rl)} 출발`}</span></span>`
      + `<span class="dep-adj"><button data-off="-30" ${canDn ? '' : 'disabled'}>−30분</button><button data-off="30">+30분</button></span></div>` : '';
    // 출·도 중 확인 필요 주소가 있으면 이 시간을 믿지 않게 알림
    const warn = o.from.chk || o.to.chk ? '<div class="ord-note ord-chk" style="margin:8px 0 0">⚠ 주소 확인 필요 · 아래 시간은 확인 전 위치 기준이에요</div>' : '';
    return depSeg + warn + carBody(o.from, o.to, k, dep ? `${off ? '' : '예약 '}${esc(rl)} 출발 기준` : '');
  }
  // 🚗 시간 줄 (오더 안 / 오더 사이 / 내 위치→오더 1 출발지 같이 씀). depTxt: 예약 출발이면 '… 출발 기준'
  function carBody(a, b, k, depTxt) {
    const s = legState('car', a, b, k);
    // 새로 받는 동안에는 예전 시간을 그대로 (받는 중 표시)
    const shown = s.st === 'ok' ? s : s.st === 'load' && s.prev ? { data: s.prev.data, t: s.prev.t, busy: true } : null;
    let v, more = '';
    if (s.msg) v = esc(s.msg);
    else if (s.st === 'err') v = `<span class="err">⚠ ${esc(s.err)}</span>${retryBtn(k)}`;
    else if (!shown) v = depTxt ? `${depTxt}으로 계산 중…` : '자동차 시간 계산 중…';
    else {
      const d = shown.data, alts = d.alts || [d];
      // 시간 바로 뒤: 언제 기준인지 + ↻ (이 구간만 새로)
      const age = shown.busy ? '새로 받는 중…' : depTxt || (x => x === '방금' ? '지금 기준' : x + ' 기준')(agoTxt(shown.t));
      v = `<b>${fmtMin(d.min)}</b> <span class="age">${age}</span>${shown.busy ? '' : `<button class="car-re" data-carre="${esc(k)}" aria-label="이 구간 새로고침">↻</button>`}`
        + `<span class="rd">${kmTxt(d.km)}${d.toll ? ` · 통행료 ${d.toll.toLocaleString()}원` : ''}</span>${d.roads && d.roads.length ? `<span class="rd">${esc(d.roads.join(' → '))}</span>` : ''}`;
      if (alts.length > 1) {
        const open = ord.more.has(k);
        more = (open ? alts.slice(1).map((x, i) => altHtml(x, d, i)).join('') : '') + `<button class="ord-more" data-more="${esc(k)}">${open ? '접기 ▴' : `다른 길 ${alts.length - 1}개 ▾`}</button>`;
      }
    }
    return `<div class="ord-leg"><span class="car-ic">🚗</span><div class="v">${v}</div>${k ? mapLinks('car', a, b) : ''}</div>${more}`;
  }
  const lineName = s => s.replace(/^수도권\s*/, '');
  // 지하철 노선 색 (모르는 노선은 파랑). 위에서부터 먼저 맞는 것: 신분당선은 '분당'보다 먼저 봐야 수인분당선 색이 안 됨
  const SUBWAY_COLOR = [
    [/광주.*1호선|광주도시철도/, '#009088'], [/인천\s*1호선/, '#7CA8D5'], [/인천\s*2호선/, '#ED8B00'],
    [/신분당/, '#D4003B'], [/수인|분당/, '#F5A200'], [/경의|중앙/, '#77C4A3'], [/공항/, '#0090D2'], [/서해/, '#8FC31F'], [/GTX/, '#9A6292'], [/경춘/, '#0C8E72'],
    // 경전철·경강선
    [/우이|신설/, '#B0CE18'], [/신림/, '#6789CA'], [/의정부/, '#FDA600'], [/에버|용인/, '#509F22'], [/김포|골드/, '#A17800'], [/경강/, '#0054A6'],
    [/^1호선/, '#0052A4'], [/^2호선/, '#00A84D'], [/^3호선/, '#EF7C1C'], [/^4호선/, '#00A5DE'], [/^5호선/, '#996CAC'],
    [/^6호선/, '#CD7C2F'], [/^7호선/, '#747F00'], [/^8호선/, '#E6186C'], [/^9호선/, '#BDB092'],
  ];
  const subwayColor = n => (SUBWAY_COLOR.find(([re]) => re.test(n)) || [, '#2f7bff'])[1];
  // 종류별 색: 버스 초록, 열차 남색, 고속·시외버스 보라, 비행기 하늘색
  const KIND_COLOR = { 2: '#2F9E44', 4: '#1D3E8A', 5: '#7B4BD1', 6: '#7B4BD1', 7: '#0EA5E9' };
  const STEP_ICON = { 1: '🚇', 2: '🚌', 4: '🚆', 5: '🚍', 6: '🚌', 7: '✈️' };
  const STEP_KIND = { 4: '열차', 5: '고속버스', 6: '시외버스', 7: '항공' };
  // 탈 것 이름: 163번 / 9호선 / 고속버스 …
  const stepName = s => { const lanes = s.lanes.map(lineName); return s.t === 2 ? lanes.map(n => /\d$/.test(n) ? n + '번' : n).join(', ') : s.t === 1 ? lanes.join(', ') : STEP_KIND[s.t] + (lanes.length ? ' ' + lanes.join(', ') : ''); };
  // 지하철역 이름 뒤에 '역' (서울역처럼 이미 '역'으로 끝나면 그대로)
  const stnName = n => n + (/역$/.test(n) ? '' : '역');
  // 받침이 있으면 '으로', 없거나 ㄹ이면 '로'
  const ro = w => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 && c % 28 !== 8 ? '으로' : '로'; };
  // 밝은 노선 색(9호선 금색 등)은 글자를 검정으로
  const inkOn = hex => { const v = parseInt(hex.slice(1), 16), L = 0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255); return L >= 160 ? '#1a1a1a' : '#fff'; };
  // 걷는 줄: 어디까지 걷는지 + [네이버 도보] (지금 내 위치 → 다음에 탈 곳, 마지막은 다음 오더 출발지)
  // dest = { name: '오더 2 출발지', pt } (이 구간 도착지)
  // 버스 정류장 번호 배지 (안내판의 번호: 길 건너 같은 이름 정류장과 구별)
  //   정류장 위치(x·y)가 있으면 누르면 그 정류장 👁 로드뷰 (길 건너 같은 이름 정류장과 헷갈리지 않게 미리 보기)
  const arsTag = s => !(s && s.t === 2 && s.ars) ? '' : s.x && s.y
    ? `<button type="button" class="ars rvs" title="정류장 로드뷰" data-rvx="${s.x}" data-rvy="${s.y}" data-rvq="${esc(s.from)} 정류장 ${esc(s.ars)}"><i>🚏</i>${esc(s.ars)}<i class="rvh">👁</i></button>`
    : `<span class="ars" title="정류장 번호"><i>🚏</i>${esc(s.ars)}</span>`;
  // 🚏 정류장 번호를 누르면: 지도 파일이 아직 없으면 받아서 → 그 정류장 로드뷰 (화면 전체 위, 뒤로 가기로 닫힘)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-rvx]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const p = { q: b.dataset.rvq, lat: +b.dataset.rvy, lng: +b.dataset.rvx };
    const go = () => window.MapView && MapView.roadview ? Promise.resolve(MapView.roadview(p)).then(histSync) : vcToast('로드뷰를 열지 못했어요 · 잠시 뒤 다시 눌러 주세요');
    if (window.MapView) go(); else { vcToast('👁 로드뷰 준비 중…'); loadMapFiles().then(go, go); }
  }, true);
  // 지하철 출구 번호 배지 ('3' → 3번 출구)
  const exitTag = n => n ? `<span class="ars" title="지하철 출구"><i>🚇</i>${esc(n)}${/번/.test(n) ? '' : '번'} 출구</span>` : '';
  function walkHtml(s, prev, next, dest) {
    const dist = s.m ? ` · ${s.m >= 1000 ? (s.m / 1000).toFixed(1) + 'km' : s.m + 'm'}` : '';
    let txt, to = null, from = null;
    // 지하철에서 내려 걷기 시작: 몇 번 출구로 나오는지 (네이버 도보도 그 출구에서 출발)
    const outOf = prev && prev.t === 1 && prev.en ? `${esc(stnName(prev.to))}${exitTag(prev.en)}로 나와서 ` : '';
    if (prev && prev.t === 1 && prev.en && prev.enP) from = { q: `${stnName(prev.to)} ${prev.en}번 출구`, lat: prev.enP.y, lng: prev.enP.x };
    if (next) {
      const nm = stepName(next).split(', ')[0];
      if (prev && prev.t === 1 && next.t === 1 && prev.to === next.from) { txt = `${esc(stnName(prev.to))}에서 ${esc(nm)}${ro(nm)} 갈아타기 · ${s.min}분`; from = null; }
      else {
        // 지하철 타러 갈 때: 들어갈 출구까지 (네이버 도보 목적지도 역 가운데 대신 그 출구)
        const tag = next.t === 1 ? exitTag(next.ex) : arsTag(next);
        txt = `${outOf}${esc(next.t === 1 ? stnName(next.from) : next.t === 2 ? next.from + ' 정류장' : next.from)}${tag}까지 걸어서 ${s.min}분${dist}`;
        if (next.t === 1 && next.ex && next.exP) to = { q: `${stnName(next.from)} ${next.ex}번 출구`, lat: next.exP.y, lng: next.exP.x };
        else if (next.x) to = { q: next.t === 1 ? stnName(next.from) : next.from, lat: next.y, lng: next.x };
      }
    } else {
      txt = `${outOf}${esc(dest ? dest.name : '도착지')}까지 걸어서 ${s.min}분${dist}`;
      if (dest && dest.pt && dest.pt.st === 'ok') to = dest.pt;
    }
    // ⚙ 설정 '🧭 길찾기 버튼' 도보 줄에서 켜 둔 것만: [카카오 도보] [네이버 도보]
    const btns = !to ? '' : (navOn('kakaowalk') ? `<a class="ord-a wk" href="${esc(kakaoWalkLink(from, to))}">카카오 도보</a>` : '')
      + (navOn('naverwalk') ? `<a class="ord-a nv wk" href="${esc(naverLink('walk', from, to))}">네이버 도보</a>` : '');
    return `<li class="walk"><span class="si" style="background:var(--panel2)">🚶</span><span>${txt}</span>${btns ? `<span class="wkbs">${btns}</span>` : ''}</li>`;
  }
  // 탈 것 색: 지하철은 노선 색, 나머지는 종류별 색
  const stepColor = s => s.t === 1 ? subwayColor(lineName(s.lanes[0] || '')) : KIND_COLOR[s.t] || '#2F9E44';
  // 경로 맨 위 시간 막대 (네이버 대중교통처럼): 칸 길이 = 걸리는 시간
  // 탈 것: 노선 색 칸 + 흰 동그라미 아이콘 + 시간 / 걷기: 점선 위에 시간 (첫 걷기만 🚶)
  function barHtml(steps) {
    const ss = steps.filter(s => s.min > 0);
    if (!ss.length) return '';
    let walked = false;
    const seg = ss.map(s => {
      if (s.t === 3) {
        const first = !walked;
        walked = true;
        return `<span class="w${first ? ' f' : ''}" style="flex-grow:${s.min}"><b>${first ? '🚶' : ''}${s.min}분</b></span>`;
      }
      const c = stepColor(s);
      return `<span class="r" style="flex-grow:${s.min};background:${c};color:${inkOn(c)}"><i>${STEP_ICON[s.t] || '🚌'}</i>${s.min}분</span>`;
    }).join('');
    return `<div class="ord-bar">${seg}</div>`;
  }
  // 그린 뒤 한 줄에 안 들어가는 막대는 작은 모양으로 (아이콘 빼고 글자 작게)
  const barsFit = box => $$('.ord-bar', box).forEach(b => { if (b.clientWidth && b.scrollWidth > b.clientWidth) b.classList.add('sm'); });
  function stepHtml(s, j, steps, dest) {
    if (s.t === 3) return walkHtml(s, steps[j - 1], steps[j + 1], dest);
    const name = stepName(s);
    const color = stepColor(s);
    // 버스는 타는 정류장 이름 바로 옆에 정류장 번호 배지. 바로 앞 걷기 줄('○○ 정류장 [번호]까지 걸어서')에 이미 나왔으면 빼고 이름만
    const walkedTo = steps[j - 1] && steps[j - 1].t === 3;
    const where = s.t === 1 ? `${esc(stnName(s.from))} → ${esc(stnName(s.to))}` : `${esc(s.from)}${walkedTo ? '' : arsTag(s)} → ${esc(s.to)}`;
    const cnt = s.n ? (s.t === 1 ? ` · ${s.n}개 역` : s.t === 2 ? ` · ${s.n}정거장` : '') : '';
    // 방향: '다음 역·정류장' (ODsay의 way 값은 내릴 역과 같은 때가 있어 안 씀)
    let dirTxt = s.nx ? `다음 ${s.t === 1 ? '역' : '정류장'}: <b>${esc(s.nx)}</b> · ` : '';
    // 지하철: 빠른 환승 위치 (뒤에 갈아탈 것이 있을 때만), 내린 뒤 걷는 줄이 없으면 나갈 출구도 여기에
    if (s.t === 1) {
      if (s.door && steps.slice(j + 1).some(x => x.t !== 3)) dirTxt += `빠른 환승 <b>${esc(s.door)}</b> · `;
      if (s.en && !(steps[j + 1] && steps[j + 1].t === 3)) dirTxt += `나가는 출구 <b>${esc(s.en)}${/번/.test(s.en) ? '' : '번'}</b> · `;
    }
    // 색 동그라미 아이콘 + 같은 색 알약 모양 노선 이름
    return `<li><span class="si" style="background:${color}">${STEP_ICON[s.t] || '🚌'}</span><span><span class="lp" style="background:${color};color:${inkOn(color)}">${esc(name || '')}</span> ${where}<br><small>${dirTxt}${s.min}분${cnt}</small></span></li>`;
  }
  function routeHtml(p, i, dest) {
    return `<div class="ord-rt"><div class="hd">${i ? `<small>경로 ${i + 1}</small> ` : ''}<b>${fmtMin(p.min)}</b> · ${p.tr ? `환승 ${p.tr}번` : '환승 없음'}${p.pay ? ` · ${p.pay.toLocaleString()}원` : ''}${p.walk ? ` · 도보 ${p.walk}분` : ''}${p.far ? ' · 시외' : ''}</div>${barHtml(p.steps)}<ol>${p.steps.map((s, j) => stepHtml(s, j, p.steps, dest)).join('')}</ol></div>`;
  }
  // 🚌 정렬: 받은 경로 안에서 순서만 바꿈 (다시 조회하지 않음). 처음은 최소시간, 앱을 켜 둔 동안 기억
  const BUS_SORTS = [['rec', '추천'], ['time', '최소시간'], ['tr', '최소환승'], ['walk', '최소걷기']];
  //   구간마다 따로 기억 (한 구간에서 바꾸면 그 구간만). busSort는 아직 안 고른 구간의 기본값
  let busSort = typeof ordUi0.busSort === 'string' ? ordUi0.busSort : 'time';
  const busSortK = new Map(Object.entries(ordUi0.busSortK && typeof ordUi0.busSortK === 'object' ? ordUi0.busSortK : {}).filter(([, v]) => BUS_SORTS.some(([s]) => s === v)));
  const busSortOf = k => (k && busSortK.get(k)) || busSort;
  // 비행기 경로는 공항까지 가는 시간이 빠진 비행 시간만이라 정렬하면 맨 뒤로 (그것만 있으면 그대로)
  const isAir = p => p.steps.some(s => s.t === 7);
  const busSorted = (ps, so = busSort) => so === 'rec' ? ps : [...ps].sort((x, y) => isAir(x) - isAir(y) || (
    so === 'time' ? (x, y) => x.min - y.min || x.tr - y.tr
      : so === 'tr' ? (x, y) => x.tr - y.tr || x.min - y.min
        : (x, y) => x.walk - y.walk || x.min - y.min)(x, y));
  // 사이 구간 맨 위 [🚌 대중교통 | 🚗 차량] (gi: 앞 오더 id, 내 위치 줄은 'me')
  const gapSeg = (gi, car) => `<span class="ord-seg gm"><span class="${car ? '' : 'on'}" data-gm="bus" data-gi="${esc(gi)}">🚌 대중교통</span><span class="${car ? 'on' : ''}" data-gm="car" data-gi="${esc(gi)}">🚗 차량</span></span>`;
  const samePlace = (a, b) => a.st === 'ok' && b.st === 'ok' && Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5;
  const odsayCnt = car => !car && ordKey('odsay') === DEFAULT_ODSAY_KEY ? ` <small>· 오늘 조회 ${odsayToday()}/${ODSAY_DAY}</small>` : '';
  function busHtml(o, nx) {
    const a = o.to, b = nx.from;
    if (!a.q || !b.q) return ''; // 주소가 다 들어가야 보임
    const car = o.gap === 'car';
    if (samePlace(a, b)) return `<div class="ord-gap"><div class="ttl">${esc(ordShort(a.q) || '?')} → ${esc(ordShort(b.q) || '?')}</div><div class="ord-leg"><div class="v">같은 곳이에요</div></div></div>`;
    const ttl = `<div class="ttl">${gapSeg(o.id, car)} ${esc(ordShort(a.q) || '?')} → ${esc(ordShort(b.q) || '?')}${odsayCnt(car)}</div>`;
    return `<div class="ord-gap">${ttl}${gapBody(a, b, car, `오더 ${ord.list.indexOf(nx) + 1} 출발지`)}</div>`;
  }
  // 사이 구간 아래 내용 (오더 사이 / 내 위치·집 → 오더 1 출발지 같이 씀). dname: 마지막 걷는 줄에 쓸 도착지 이름
  function gapBody(a, b, car, dname) {
    // 🚗 차량: 지금 출발 기준 자동차 시간 (카카오, 누르면 바로)
    if (car) return carBody(a, b, a.st === 'ok' && b.st === 'ok' ? legKey('car', a, b) : '', '');
    const s = legState('bus', a, b), k = a.st === 'ok' && b.st === 'ok' ? legKey('bus', a, b) : '';
    const link = k ? mapLinks('bus', a, b) : '';
    let body;
    if (s.msg) body = `<div class="ord-leg"><div class="v">${esc(s.msg)}</div></div>`;
    else if (s.st === 'ask') body = `<div class="ord-leg"><div class="v ord-ask"><button class="btn small" data-bus="${esc(k)}">🚌 대중교통 바로조회</button></div>${link}</div>`;
    else if (s.st === 'load') body = `<div class="ord-leg"><div class="v">대중교통 경로 찾는 중…</div>${link}</div>`;
    else if (s.st === 'err') body = `<div class="ord-leg"><div class="v"><span class="err">⚠ ${esc(s.err)}</span>${retryBtn(k)}</div>${link}</div>`;
    else if (s.data.near) body = `<div class="ord-leg"><span>🚶</span><div class="v">700m 안이에요. 걸어가면 돼요</div>${link}</div>`;
    else {
      const so = busSortOf(k), ps = busSorted(s.data.paths, so), open = ord.more.has(k);
      const sort = ps.length > 1 ? `<div class="ord-sort">${BUS_SORTS.map(([v, l]) => `<button class="${so === v ? 'on' : ''}" data-bsort="${v}" data-bk="${esc(k)}">${l}</button>`).join('')}</div>` : '';
      const dest = { name: dname, pt: b };
      // 업데이트 전에 저장된 경로(역·정류장 위치, 다음 역이 없음)에만: 그 구간만 새로 조회하는 버튼
      const oldFmt = ps.some(p => p.steps.some(x => x.t !== 3 && !('nx' in x)));
      const re = oldFmt ? `<button class="btn small ord-busre" data-busre="${esc(k)}">↻ 새 정보로 다시 조회${ordKey('odsay') === DEFAULT_ODSAY_KEY ? ` (오늘 ${odsayToday()}/${ODSAY_DAY})` : ''}</button>` : '';
      body = re + sort + routeHtml(ps[0], 0, dest) + (open ? ps.slice(1).map((p, i) => routeHtml(p, i + 1, dest)).join('') : '')
        + (ps.length > 1 ? `<button class="ord-more" data-more="${esc(k)}">${open ? '접기 ▴' : `다른 경로 ${ps.length - 1}개 ▾`}</button>` : '')
        + `<div class="ord-links">${link}</div>`;
    }
    return body;
  }
  // ---------- 📍 내 위치 → 오더1 출발지 대중교통 ----------
  // 누를 때만 위치를 받음: 위치 권한 창이 갑자기 뜨지 않고, 대중교통 조회(하루 30번)도 아낌
  ord.me = null; ord.meBusy = false; ord.meErr = '';
  function ordMeGet() {
    if (!navigator.geolocation) { ord.meErr = '이 휴대폰에서는 위치를 받을 수 없어요'; ordPaint(); return; }
    ord.meBusy = true; ord.meErr = ''; ordPaint();
    navigator.geolocation.getCurrentPosition(p => {
      // 200m쯤 단위로 맞춤: 조금 움직여 다시 눌러도 받아 둔 경로를 그대로 씀
      const r = v => Math.round(v * 500) / 500;
      ord.me = { q: '내 위치', lat: r(p.coords.latitude), lng: r(p.coords.longitude), st: 'ok' };
      // 바로보기를 누른 것이니 바로 조회
      // (차량을 고른 때는 대중교통 조회 안 함)
      const fv = ordVis()[0], f = fv && fv[0].from; if (f && f.st === 'ok' && ord.meMode !== 'car') ord.busAsk.add(legKey('bus', ord.me, f));
      ord.meBusy = false; ordPaint(); ordRun();
    }, e => { ord.meBusy = false; ord.meErr = e.code === 1 ? '위치 권한을 허용해 주세요' : '위치를 받지 못했어요'; ordPaint(); },
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  }
  // 🏠 집: 지도(광주)의 HOME 자리 (삼능아파트). [📍 내 위치 | 🏠 집]으로 번갈아 고름, 고른 쪽은 기억
  // 광산구 신창로 20 삼능아파트 102동 (지도 HOME과 같은 자리)
  const HOME = { q: '집', addr: '광산구 신창로 20 삼능아파트 102동', lat: 35.186936, lng: 126.838014, st: 'ok' };
  // 처음은 🏠 집, 고른 쪽은 기억 (예전 'start' 값은 그때 기본이 내 위치였어서 안 씀)
  ord.start = ordUi0.src === 'me' ? 'me' : 'home';
  // 내 위치/집 → 오더 1 출발지: 'bus' 대중교통 / 'car' 차량 (기억)
  ord.meMode = ordUi0.meMode === 'car' ? 'car' : 'bus';
  const startPt = () => ord.start === 'home' ? HOME : ord.me;
  // 오더 1 출발지가 광주일 때만 [내 위치|집] 줄: 주소 칸 글자 + 카카오가 찾은 주소로 판단 (경기도 광주시는 뺌)
  const isGwangju = p => {
    const s = [p.q, p.addr, p.gaddr].filter(Boolean).join(' ');
    return /광주/.test(s.replace(/경기(?:도)?\s*광주(?:시)?/g, ''));
  };
  function meHtml() {
    // 첫 오더: 감춘 오더는 건너뜀 (오더 1을 감추면 집 → 오더 2)
    const fv = ordVis()[0], first = fv && fv[0]; if (!first || !first.from.q || !isGwangju(first.from)) return '';
    const fname = `오더 ${fv[1] + 1} 출발지`;
    const home = ord.start === 'home';
    // 문장 맨 앞 [📍 내 위치 | 🏠 집]: 둘 다 보이고 고른 쪽만 파랗게. 누르는 쪽으로 왔다 갔다
    const seg = `<span class="ord-seg"><span class="${home ? 'on' : ''}" data-src="home">🏠 집</span><span class="${home ? '' : 'on'}" data-src="me">📍 내 위치</span></span>`;
    const car = ord.meMode === 'car', f = first.from, sp = startPt();
    const err = ord.meErr && !home ? `<div class="ord-note" style="margin-left:0">⚠ ${esc(ord.meErr)}</div>` : '';
    // 대중교통·차량 모두 같은 모양: 맨 위 [🚌 대중교통 | 🚗 차량] / 그 밑 [📍 내 위치 | 🏠 집]에서 오더 1 출발지까지 / 그 아래 내용만 바뀜
    const top = `<div class="ttl">${gapSeg('me', car)}${odsayCnt(car)}</div><div class="ord-mehd">${seg}에서 ${fname}까지</div>`;
    let body;
    if (!sp) {
      // 내 위치를 아직 안 받음: 누르면 위치를 받아서 바로 조회
      // [네이버대중교통]은 출발지를 비워 두면 네이버 앱이 지금 위치에서 출발
      const go = `<button class="btn small" data-me ${ord.meBusy ? 'disabled' : ''}>${ord.meBusy ? '📍 위치 받는 중…' : car ? '📍 내 위치 받기' : '🚌 대중교통 바로조회'}</button>`;
      const nv = !car && f.st === 'ok' && navOn('naverbus') ? `<div class="ord-as"><a class="ord-a nv" href="${esc(naverLink('bus', null, f))}">네이버대중교통</a></div>` : '';
      body = `<div class="ord-leg"><div class="v ord-ask">${go}</div>${nv}</div>`;
    } else if (samePlace(sp, f)) body = '<div class="ord-leg"><div class="v">같은 곳이에요</div></div>';
    else body = gapBody(sp, f, car, fname);
    // 내 위치를 받은 뒤에는 맨 아래 [📍 지금 위치로 다시]
    const again = !home && ord.me ? `<button class="ord-more" data-me ${ord.meBusy ? 'disabled' : ''}>${ord.meBusy ? '📍 위치 받는 중…' : '📍 지금 위치로 다시'}</button>` : '';
    return `<div class="ord-gap">${top}${body}${again}${err}</div>`;
  }
  function ordPaint() {
    const box = $('#ordList'); if (!box) return;
    // 칸에 글자를 쓰는 중이면 다 쓰고(칸을 벗어나면) 다시 그림
    if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') { ord.dirty = true; return; }
    ord.dirty = false;
    ordEnsure();
    const today = ymdDash(new Date());
    // 첫 오더가 오늘이 아니면 맨 위에도 날짜 줄
    const top = ord.list[0] && ord.list[0].date && ord.list[0].date !== today ? `<div class="ord-day">📅 ${esc(dayLabel(ord.list[0].date))}</div>` : '';
    // 사이 구간은 감춘 오더를 건너뛰고 앞뒤 남은 오더끼리: 다음 오더 카드 바로 위에 (감춘 오더 줄 아래)
    let pv = null;
    box.innerHTML = meHtml() + top + ord.list.map((o, i) => {
      const nx = ord.list[i + 1];
      if (o.hide) {
        const rt = [ordShort(o.from.q), ordShort(o.to.q)].filter(Boolean).join(' → ');
        return `<div class="ord-card ord-hid" data-id="${esc(o.id)}"><span class="hn">오더 ${i + 1} 감춰짐</span><small>${esc(rt)}</small><button data-act="show">되살리기</button></div>`;
      }
      // 날짜가 바뀌는 사이에는 대중교통 대신 날짜 구분 줄
      const gap = !pv ? '' : dayChange(pv, o) ? `<div class="ord-day">📅 ${esc(dayLabel(o.date))}</div>` : busHtml(pv, o);
      pv = o;
      const dt = o.date && o.date !== today ? `<span class="dt">${esc(dayLabel(o.date).replace(/ \(.\)$/, '').replace(/ .*$/, ''))}</span>` : '';
      return `${gap}<div class="ord-card" data-id="${esc(o.id)}">
        <div class="ord-h">오더 ${i + 1}${dt}<input class="tm" data-tm value="${esc(o.time || '')}" placeholder="시각" inputmode="numeric"><span class="sp"></span>
          <button class="hd" data-act="hide" title="이 오더 감추기 (사이 대중교통은 앞뒤 오더끼리)">감추기</button><button data-act="up" title="위로" ${i ? '' : 'disabled'}>▲</button><button data-act="down" title="아래로" ${nx ? '' : 'disabled'}>▼</button><button data-act="del" title="이 오더 지우기">✕</button></div>
        <div class="ord-pts"><div class="c">${ptRow(o, 'from', '[출]')}${ptRow(o, 'to', '[도]')}</div><button class="ord-sw" data-act="swap" title="출·도 바꾸기">⇅</button></div>
        ${carHtml(o)}</div>`;
    }).join('') + '<button class="ord-add" data-add>＋ 오더 추가</button>';
    barsFit(box);
  }
  let ordPaintT = 0;
  const ordPaintSoon = () => { if (ordPaintT) return; ordPaintT = setTimeout(() => { ordPaintT = 0; if (state.mode === 'ord') ordPaint(); }, 60); };
  function ordOpen() { ordEnsure(); ordPaint(); ordRun(); }
  // 버튼들
  // 파일 업로드: 오더가 있으면 먼저 '합칠까요?' → 답을 누르면 바로 파일 고르는 창 (비어 있으면 바로 창)
  // 팝업 바깥을 누르면 업로드 취소
  ord.upMode = 'merge';
  $('#ordShotBtn').addEventListener('click', async () => {
    if (ocrBusy) return; // 글자 읽는 중
    const cur = ordFilled();
    if (!cur.length) { ord.upMode = 'merge'; $('#ordShot').click(); return; }
    const y = await appAsk({ icon: '📂', title: '현재 내용과 합칠까요?', text: `지금 오더 ${cur.length}개가 있어요.\n아니오를 누르면 새로 읽은 오더로 바꿔요.`, outside: null });
    if (y == null) return;
    ord.upMode = y ? 'merge' : 'replace';
    $('#ordShot').click();
  });
  $('#ordShot').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; ordReadShots(fs); });
  $('#ordPasteBtn').addEventListener('click', () => { const p = $('#ordPaste'); p.hidden = !p.hidden; if (!p.hidden) $('#ordPasteTx').focus(); });
  $('#ordPasteNo').addEventListener('click', () => { $('#ordPaste').hidden = true; });
  $('#ordPasteGo').addEventListener('click', () => {
    const found = ordParse($('#ordPasteTx').value);
    if (!found.length) { ordMsg('⚠ 출발·도착 주소를 찾지 못했어요. "출발지: 주소", "도착지: 주소"나 "[출] 주소", "[도] 주소" 줄이 있는지 확인해 주세요.', true); return; }
    const n = ordImport(found); $('#ordPasteTx').value = ''; $('#ordPaste').hidden = true;
    ordMsg(n ? `✅ 오더 ${n}개를 넣었어요.` : '이미 들어 있는 오더예요.');
  });
  const legsDrop = kind => { for (const k of [...ord.legs.keys()]) if (k.startsWith(kind + '|')) ord.legs.delete(k); };
  // ↻: 자동차 시간과 못 찾은 주소만 다시 (대중교통은 하루 한도가 적어서 받아 둔 것 그대로, 오류는 '다시'로)
  $('#ordRe').addEventListener('click', () => {
    legsDrop('car'); ord.list.forEach(o => [o.from, o.to].forEach(p => { if (p.st !== 'ok') p.st = ''; }));
    ordMsg(''); ordPaint(); ordRun();
  });
  $('#ordClear').addEventListener('click', async () => {
    if (!ord.list.some(o => !ordBlank(o)) || !(await appAsk({ icon: '🗑️', danger: true, title: '화면의 오더를 모두 지울까요?', text: '저장칸에 저장한 것은 그대로 남아요.' }))) return;
    ord.list = []; ord.legs.clear(); ord.more.clear(); ord.busAsk.clear(); ord.slot = -1;
    ordEnsure(); ordSave(); ordUiSave(); ordMsg(''); ordPaint(); slotPaint();
  });
  // ---------- 저장칸 5개 ----------
  // 저장칸 3개 + 4번 자리는 🔤 OCR (1206-63), 5번 자리는 🔧 adb 버튼 (1206-47).
  // 예전 4·5번 칸에 저장된 오더는 빈 칸으로 옮김 (빈 칸이 없으면 따로 보관 → 칸을 ✕로 비우면 그 자리로 돌아옴)
  const SLOT_LS = 'order.slots', SLOT_N = 3, SLOT_OLD = 'order.slots.old';
  {
    const v = store.get(SLOT_LS, [], a => Array.isArray(a));
    if (v.length > SLOT_N) {
      const extra = v.slice(SLOT_N).filter(x => x && Array.isArray(x.list) && x.list.length), keep = v.slice(0, SLOT_N);
      for (const x of extra) {
        const i = Array.from({ length: SLOT_N }, (_, k) => k).find(k => !(keep[k] && Array.isArray(keep[k].list)));
        if (i === undefined) store.set(SLOT_OLD, [...store.get(SLOT_OLD, [], a => Array.isArray(a)), x]); else keep[i] = x;
      }
      store.set(SLOT_LS, keep);
    }
  }
  const slotsGet = () => { const v = store.get(SLOT_LS, [], a => Array.isArray(a)); return Array.from({ length: SLOT_N }, (_, i) => v[i] && Array.isArray(v[i].list) ? v[i] : null); };
  const ordFilled = () => ord.list.filter(o => !ordBlank(o));
  // 저장해 둔 것과 같은 오더인지 (불러올 때 '지금 것이 사라져요' 물을지 정하려고)
  const ordSig = list => JSON.stringify(list.map(o => [o.date || '', o.time || '', o.from.q, o.to.q]));
  // 폴더 그림 (저장된 칸은 노랑, 빈 칸은 점선)
  const FOLDER = full => `<svg viewBox="0 0 44 34" aria-hidden="true"><path d="M2.5 6.5a3 3 0 0 1 3-3h10l3.5 4h19.5a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3h-33a3 3 0 0 1-3-3z" ${full ? 'fill="#FAC775" stroke="#BA7517"' : 'fill="none" stroke="currentColor" stroke-dasharray="3 2.5" opacity=".55"'} stroke-width="1.5"/></svg>`;
  function slotPaint() {
    const s = slotsGet();
    if (ord.slot >= SLOT_N) ord.slot = -1; // 예전 4번 칸을 보던 중이었으면
    $('#ordSlots').innerHTML = s.map((v, i) => {
      if (!v) return `<div class="slot free"><button class="nm" data-slot="${i}" title="빈 칸"><span class="fd">${FOLDER(false)}<b>${i + 1}</b></span><small>비어 있음</small></button></div>`;
      const d = v.list.find(o => o.date), md = d ? d.date.slice(5).replace(/^0/, '').replace('-0', '-').replace('-', '/') : '';
      return `<div class="slot${i === ord.slot ? ' cur' : ''}"><button class="nm" data-slot="${i}" title="저장${i + 1} 불러오기"><span class="fd">${FOLDER(true)}<b>${i + 1}</b></span><small>${esc(md ? md + '·' : '')}${v.list.length}건</small></button><button class="x" data-slotx="${i}" title="저장${i + 1} 지우기">✕</button></div>`;
    }).join('') + `<div class="slot adb ocr"><button class="nm" data-ocr title="사진 속 글자 읽기 (OCR)"><span class="fd"><i>🔤</i></span><small>OCR</small></button></div>`
      + `<div class="slot adb"><button class="nm" data-adb title="adb 7777 명령어 만들기"><span class="fd"><i>🔧</i></span><small>adb</small></button></div>`;
  }
  function slotSave(i) {
    const list = ordFilled();
    if (!list.length) { ordMsg('저장할 오더가 없어요. 주소를 넣은 뒤에 저장해 주세요.', true); return; }
    const s = slotsGet(); s[i] = { t: Date.now(), list: JSON.parse(JSON.stringify(list.map(ordKeep))) };
    store.set(SLOT_LS, s); ord.slot = i; ordUiSave(); slotPaint();
    ordMsg(`💾 저장${i + 1}에 오더 ${list.length}개를 저장했어요.`);
  }
  async function slotLoad(i) {
    const v = slotsGet()[i]; if (!v) return;
    const cur = ordFilled();
    // 지금 화면의 오더가 어느 저장칸에도 없으면 사라진다고 알려 줌
    if (cur.length && ordSig(cur) !== ordSig(v.list) && !slotsGet().some(x => x && ordSig(x.list) === ordSig(cur))
      && !(await appAsk({ icon: '📂', title: `${i + 1}번을 불러올까요?`, text: `지금 화면의 오더 ${cur.length}개는 저장돼 있지 않아서 사라져요.` }))) return;
    ord.list = JSON.parse(JSON.stringify(v.list));
    ord.list.forEach(o => ['from', 'to'].forEach(w => { const p = o[w] = { ...ordPt(''), ...(o[w] || {}) }; if (p.st !== 'ok') p.st = ''; }));
    ord.slot = i; ordEnsure(); ordSort(); ordSave(); ordUiSave();
    ordMsg(`📂 저장${i + 1}을 불러왔어요.`); ordPaint(); slotPaint(); ordRun();
  }
  $('#ordSaveBtn').addEventListener('click', () => {
    const i = slotsGet().findIndex(v => !v);
    if (i < 0) { ordMsg(`저장칸 ${SLOT_N}개가 다 찼어요.` + ' 안 쓰는 칸의 ✕를 눌러 지운 뒤 저장해 주세요.', true); return; }
    slotSave(i);
  });
  $('#ordSlots').addEventListener('click', async e => {
    if (e.target.closest('[data-adb]')) { adbOpen(); return; }
    if (e.target.closest('[data-ocr]')) { ocrOpen(); return; }
    const x = e.target.closest('[data-slotx]');
    if (x) {
      const i = +x.dataset.slotx, n = (slotsGet()[i] || { list: [] }).list.length;
      if (!(await appAsk({ icon: '🗑️', danger: true, title: `${i + 1}번 저장칸을 지울까요?`, text: `저장된 오더 ${n}개가 지워져요.` }))) return;
      const s = slotsGet(); s[i] = null;
      // 칸이 모자라 따로 보관해 둔 예전 오더가 있으면 비운 칸으로 돌려놓음
      const old = store.get(SLOT_OLD, [], a => Array.isArray(a)).filter(v => v && Array.isArray(v.list) && v.list.length);
      const back = old.shift();
      if (back) { s[i] = back; store.set(SLOT_OLD, old); }
      store.set(SLOT_LS, s);
      if (ord.slot === i) { ord.slot = -1; ordUiSave(); }
      slotPaint();
      if (back) ordMsg(`📂 따로 보관해 둔 예전 저장 오더 ${back.list.length}개를 ${i + 1}번 칸에 넣었어요.`);
      return;
    }
    const b = e.target.closest('[data-slot]'); if (!b) return;
    const i = +b.dataset.slot;
    // 저장칸은 불러오기·지우기만. 저장은 💾 저장 버튼으로
    if (slotsGet()[i]) slotLoad(i); else ordMsg(`${i + 1}번 칸은 비어 있어요. 저장은 파란 💾 저장 버튼으로 해 주세요.`);
  });
  slotPaint();

  // ---------- 🔧 adb 7777: 다른 폰 무선 디버깅 화면 사진 → 글자 읽기 → Termux 명령어 ----------
  // 이 폰의 Termux가 사진 속 폰과 페어링·연결하고 그 폰에 tcpip 7777 (두 폰은 같은 와이파이)
  // ① 화면 위쪽 IP:포트(연결) ② 팝업 6자리 코드 ③ 팝업 아래쪽 IP:포트(페어링)
  const adbDlg = $('#adbDlg');
  // 🔧 adb: 창을 먼저 열고(안내·준비), 그 안의 📷 사진 찍기 = 카메라 바로 (capture), 🖼 사진 고르기 = 갤러리
  // 열 때마다 처음 상태로 (지난번 숫자·명령어·안내 지움). 사진을 읽는 중이면 그 진행 막대는 그대로 두고, 끝나면 결과가 채워짐
  function adbOpen() {
    if (!ocrBusy) {
      ['adbConn', 'adbCode', 'adbPair'].forEach(id => { $('#' + id).value = ''; });
      adbBuild();
      adbMsg('📷 <b>사진 찍기</b>를 눌러 설정할 폰의 무선 디버깅 화면을 찍으세요.');
    }
    $('#adbNote').innerHTML = '';
    adbDlg.querySelectorAll('details').forEach(d => { d.open = false; });
    if (!adbDlg.open) adbDlg.showModal();
    adbDlg.scrollTop = 0;
  }
  function adbPick(gal) { if (ocrBusy) return; $(gal ? '#adbFileG' : '#adbFile').click(); }
  ['#adbFile', '#adbFileG'].forEach(s => $(s).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) adbRead(f); }));
  // 📷 사진 찍기(adb·OCR): 돋보기 카메라로 (기본 카메라가 기본, 🔄 렌즈 고르기, 초점 맞춘 고화질 사진)
  //   창을 잠깐 닫고 카메라 화면 → ✅ 이 사진으로 읽기면 그 사진을, 닫기·뒤로 가기면 null. 창은 다시 열림
  //   카메라를 못 켜는 폰이면 폰 카메라 앱으로 (그다음부터는 바로 카메라 앱)
  let camApp = false;
  async function camShoot(dlg, inputSel) {
    if (camApp) { $(inputSel).click(); return null; }
    dlg.close();
    const r = await magCapture();
    if (!dlg.open) dlg.showModal();
    if (r === 'nocam') { camApp = true; $(inputSel).click(); return null; }
    return r instanceof Blob ? new File([r], 'photo.jpg', { type: 'image/jpeg' }) : null;
  }
  $('#adbAgain').addEventListener('click', async () => { if (ocrBusy) return; const f = await camShoot(adbDlg, '#adbFile'); if (f) adbRead(f); });
  $('#adbGal').addEventListener('click', () => adbPick(true));
  // 처음 한 번: Termux 준비 스크립트 (~/bin/termux-url-opener). 공유로 받은 주소가 이 앱 모양(숫자만)일 때만 실행
  const ADB_PREP = String.raw`mkdir -p ~/bin && cat > ~/bin/termux-url-opener <<'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# 고속도로 앱 🔧 adb 에서 공유로 보낸 것만 실행 (다른 주소는 거부)
u="$1"
if [[ ! "$u" =~ ^http://127\.0\.0\.1/adb7777/([0-9]{1,3}(\.[0-9]{1,3}){3})/([0-9]{2,5})(/([0-9]{6})/([0-9]{2,5}))?$ ]]; then
  echo "❌ 모르는 주소예요: $u"; read -p "Enter를 누르면 닫혀요"; exit 1
fi
ip=${'$'}{BASH_REMATCH[1]}; cp=${'$'}{BASH_REMATCH[3]}; code=${'$'}{BASH_REMATCH[5]}; pp=${'$'}{BASH_REMATCH[6]}
A="$ip:$cp"
[ -n "$code" ] && { echo "== 페어링 =="; adb pair "$ip:$pp" "$code"; }
echo "== 연결 =="; adb connect "$A"
if adb -s "$A" tcpip 7777; then echo "✅ 완료! 7777이 켜졌어요"; sleep 2; exit 0; fi
echo "❌ 실패: 같은 와이파이인지, 팝업을 띄운 화면으로 다시 찍었는지 확인하세요"
read -p "Enter를 누르면 닫혀요"
EOF
chmod +x ~/bin/termux-url-opener && echo "설치 완료!"`;
  $('#adbPrep').textContent = ADB_PREP;
  // 아래 안내 칸: 글을 바꾸고 화면을 거기까지 내려서 보이게 (창 맨 아래라 안 보이던 것)
  const adbNoteSet = h => { const n = $('#adbNote'); n.innerHTML = h; requestAnimationFrame(() => n.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); };
  // 버튼 글자를 2초 동안 '✅ 복사됐어요' / '⚠ 복사 안 됨'으로 (눌렀는지 바로 알게)
  function adbFlash(btn, ok) {
    if (!btn) return;
    if (!btn.dataset.t) btn.dataset.t = btn.textContent;
    clearTimeout(btn._ft);
    btn.textContent = ok ? '✅ 복사됐어요' : '⚠ 복사 안 됨';
    btn.classList.toggle('cp-ok', ok); btn.classList.toggle('cp-bad', !ok);
    btn._ft = setTimeout(() => { btn.textContent = btn.dataset.t; btn.classList.remove('cp-ok', 'cp-bad'); }, 2000);
  }
  // 복사: 안 되면 글자를 골라 둠 (길게 눌러 복사)
  async function adbCopy(text, el, okMsg, btn) {
    try { await navigator.clipboard.writeText(text); adbFlash(btn, true); adbNoteSet(okMsg); return true; }
    catch {
      const d = el.closest('details'); if (d) d.open = true;
      const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      adbFlash(btn, false); adbNoteSet('⚠ 자동 복사가 안 됐어요. 골라 둔 글자를 길게 눌러 복사하세요.'); return false;
    }
  }
  $('#adbPrepCp').addEventListener('click', e => adbCopy(ADB_PREP, $('#adbPrep'), '📋 준비 스크립트를 복사했어요. <b>Termux</b>를 열고 길게 눌러 <b>Paste</b> → <b>Enter</b>. <b>설치 완료!</b>가 나오면 끝이에요. (폰마다 한 번만)', e.currentTarget));
  $('#adbX').addEventListener('click', () => adbDlg.close());
  const adbMsg = (t, err) => { const m = $('#adbMsg'); m.hidden = !t; m.innerHTML = t || ''; m.classList.toggle('err', !!err); };
  // 사진 속 글자 → ①②③. 무선 디버깅 화면은 형식이 늘 같음:
  //   ① 화면 위쪽 'IP:포트(5자리)'  ② 팝업의 '코드(6자리)'  ③ 팝업 아래 'IP:포트(5자리)' (①과 같은 IP)
  //   사진이 기울거나 어긋나 글자를 조금 잘못 읽어도 되게:
  //   · 숫자가 섞인 곳에서는 숫자와 닮은 글자를 숫자로 (O→0, l→1, S→5, B→8, G→6 …), ':' 자리의 ;·：·. 도 ':'로
  //   · 한 줄이 둘로 갈라져 읽혀도(IP는 윗줄, :포트는 아랫줄) 이어서 찾음
  //   · 포트는 꼭 5자리, 코드는 꼭 6자리, IP는 0~255 숫자 4개일 때만 인정
  const ADB_CONF = { O: '0', o: '0', D: '0', Q: '0', U: '0', I: '1', l: '1', '|': '1', '!': '1', i: '1', L: '1', Z: '2', z: '2', S: '5', s: '5', b: '6', G: '6', T: '7', B: '8', g: '9', q: '9' };
  // 숫자가 3개 이상 섞인 덩어리만 고침 (낱말 '코드', 'Wi-Fi' 같은 글자는 그대로)
  const adbNum = l => l.replace(/[0-9OoDQUIl|!iLZzSsbGTBgq.,:;：·\s]{4,}/g, run => (run.match(/\d/g) || []).length >= 3
    ? run.replace(/[OoDQUIl|!iLZzSsbGTBgq]/g, c => ADB_CONF[c]).replace(/[,·]/g, '.').replace(/[;：]/g, ':') : run);
  const ADB_OCT = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
  const adbPortOk = p => /^\d{5}$/.test(p) && +p >= 10000 && +p <= 65535;
  function adbParse(text) {
    const lines = String(text || '').split(/\r?\n/).map(adbNum), S = lines.join('\n');
    const lineAt = pos => S.slice(0, pos).split('\n').length - 1;
    const used = []; // IP:포트로 쓴 자리 (그 안의 숫자를 코드로 또 쓰지 않게)
    const ips = [];
    // 1) 'IP:포트' (줄이 갈라져도: 사이 빈칸·줄바꿈 허용). ':'를 못 읽었으면 '.'이나 빈칸이어도 (2차)
    const scan = sep => {
      const re = new RegExp(`(?<![\\d.])${ADB_OCT}\\s*\\.\\s*${ADB_OCT}\\s*\\.\\s*${ADB_OCT}\\s*\\.\\s*${ADB_OCT}\\s*${sep}\\s*(\\d{5})(?!\\d)`, 'g');
      let m;
      while ((m = re.exec(S))) {
        const a = m.index, b = a + m[0].length;
        if (used.some(([x, y]) => a < y && b > x)) continue;
        if (!adbPortOk(m[5])) continue;
        used.push([a, b]); ips.push({ pos: a, i: lineAt(a), ip: m.slice(1, 5).join('.'), port: m[5] });
      }
    };
    scan(':'); scan('[.\\s]?');
    ips.sort((x, y) => x.pos - y.pos);
    // 2) 6자리 코드 (IP:포트 밖에서, 앞뒤에 다른 숫자·점·콜론이 없는 것). '036 610'처럼 가운데가 띄어 읽혀도
    const codes = [], ports = [];
    const free = (a, b) => !used.some(([x, y]) => a < y && b > x);
    for (const m of S.matchAll(/(?<![\d.:])(\d{3})[ ]?(\d{3})(?![\d.:])/g)) {
      if (!free(m.index, m.index + m[0].length)) continue;
      const i = lineAt(m.index), near = /코드|code|페어|pair/i.test([lines[i - 2], lines[i - 1], lines[i]].join(' '));
      codes.push({ pos: m.index, i, v: m[1] + m[2], near });
    }
    // 3) 홀로 있는 5자리 숫자 (IP를 못 읽었을 때 포트만이라도)
    for (const m of S.matchAll(/(?<![\d.])(\d{5})(?![\d.])/g)) if (free(m.index, m.index + 5) && adbPortOk(m[1])) ports.push({ pos: m.index, v: m[1] });
    // 코드: '페어링 코드' 글자 근처 → IP:포트 바로 위(3줄 안) → 첫 번째
    const code = codes.find(c => c.near) || codes.find(c => ips.some(x => x.pos > c.pos && x.i <= c.i + 3)) || codes[0] || null;
    let conn = null, pair = null;
    if (code) {
      pair = ips.find(x => x.pos > code.pos) || null;
      conn = [...ips].reverse().find(x => x.pos < code.pos) || ips.find(x => x !== pair && (!pair || x.port !== pair.port)) || null;
    } else { conn = ips[0] || null; pair = ips.find(x => x !== conn && x.port !== (conn && conn.port)) || null; }
    // 빠진 칸 채우기: IP는 ①·③이 같으니 있는 쪽 IP + 홀로 읽힌 5자리 포트
    const ipAny = (conn || pair || ips[0] || {}).ip || '';
    if (ipAny && code) {
      if (!pair) { const p = ports.find(x => x.pos > code.pos && (!conn || x.v !== conn.port)); if (p) pair = { ip: ipAny, port: p.v, guess: true }; }
      if (!conn) { const p = [...ports].reverse().find(x => x.pos < code.pos && (!pair || x.v !== pair.port)); if (p) conn = { ip: ipAny, port: p.v, guess: true }; }
    }
    const f = x => x ? x.ip + ':' + x.port : '';
    return { conn: f(conn), code: code ? code.v : '', pair: f(pair), ipAll: ips.map(x => x.ip), popup: !!code || !!pair };
  }
  // 여러 번 읽은 결과 합치기: 칸마다 가장 많이 나온 값 (같으면 먼저 읽은 것)
  //   ①과 ③은 같은 폰이라 IP가 같아야 함 → 가장 많이 읽힌 IP로 맞추고 포트만 따로 고름
  function adbMerge(rs) {
    const vote = vals => { const c = new Map(); vals.filter(Boolean).forEach((v, k) => { const o = c.get(v) || { n: 0, k }; o.n++; c.set(v, o); }); return [...c].sort((a, b) => b[1].n - a[1].n || a[1].k - b[1].k).map(x => x[0])[0] || ''; };
    const ip = vote(rs.flatMap(x => [...x.ipAll, x.conn.split(':')[0], x.pair.split(':')[0]]));
    const cp = vote(rs.map(x => x.conn.split(':')[1])), pp = vote(rs.map(x => x.pair.split(':')[1]).filter(p => p !== cp));
    return { conn: ip && cp ? ip + ':' + cp : '', code: vote(rs.map(x => x.code)), pair: ip && pp ? ip + ':' + pp : '', popup: rs.some(x => x.popup) };
  }
  // 다 읽었는지: ①이 있고, 팝업이 보였으면 ②③까지 (팝업 없는 사진이면 ①만으로 끝)
  const adbDone = m => !!m.conn && (m.popup ? !!(m.code && m.pair) : true);
  // 어둡게 깔린 화면(팝업 뒤쪽 글자)·흐린 사진도 읽히게: 흑백 + 밝기 범위를 끝까지 늘림
  async function adbBoost(file) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, h = new Uint32Array(256);
    for (let i = 0; i < p.length; i += 4) { const g = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) | 0; p[i] = g; h[g]++; }
    const n = p.length / 4; let lo = 0, hi = 255, a = 0;
    while (lo < 254 && (a += h[lo]) < n * 0.02) lo++;
    a = 0; while (hi > lo + 1 && (a += h[hi]) < n * 0.005) hi--;
    for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, Math.min(255, (p[i] - lo) * 255 / (hi - lo))); p[i] = p[i + 1] = p[i + 2] = Math.round(255 * Math.pow(v / 255, 0.8)); }
    x.putImageData(d, 0, 0); return c;
  }
  // 사진 읽기: PaddleOCR → ①②③이 형식대로 다 안 나오면 밝게 해서 한 번 더 → 그래도 모자라면 Tesseract로 한 번 더 (읽은 것을 모두 모아 칸마다 가장 많이 나온 값)
  async function adbOcr(file) {
    const rs = [], done = () => adbDone(adbMerge(rs));
    try {
      const P = await padOpen();
      try {
        rs.push(adbParse(await padRead(P, file, f => ordProg('📷 사진 읽는 중', f), Date.now() + 180000)));
        if (!done()) {
          const c = await adbBoost(file);
          try { rs.push(adbParse(await padRead(P, c, f => ordProg('📷 밝게 해서 한 번 더 읽는 중', f), Date.now() + 180000))); }
          finally { c.width = c.height = 0; }
        }
      } finally { P.det.release().catch(() => {}); P.rec.release().catch(() => {}); }
      if (done()) return adbMerge(rs);
    } catch (e) { console.warn('PaddleOCR adb', e); }
    let w = null, img = null;
    try {
      ordProg('📷 다른 방식으로 한 번 더 읽는 중', null);
      const T = await within(tessLoad(), 30000, OCR_SLOW);
      w = await within(T.createWorker('kor+eng'), 90000, OCR_SLOW);
      img = await adbBoost(file);
      const { data } = await w.recognize(img);
      rs.push(adbParse(data.text));
      if (!done()) { const r2 = await w.recognize(file); rs.push(adbParse(r2.data.text)); } // 밝게 하지 않은 원본으로도
    } catch (e) { console.warn('Tesseract adb', e); if (!rs.length) throw e; }
    finally { if (w) w.terminate().catch(() => {}); if (img) img.width = img.height = 0; }
    return adbMerge(rs);
  }
  async function adbRead(file) {
    if (ocrBusy) return;
    ['adbConn', 'adbCode', 'adbPair'].forEach(id => { $('#' + id).value = ''; });
    adbBuild();
    if (!adbDlg.open) adbDlg.showModal();
    ocrBusySet(true); progSel = '#adbMsg'; $('#adbAgain').disabled = $('#adbGal').disabled = true; $('#adbNote').innerHTML = '';
    ordProg('📷 읽을 준비 중', null);
    try {
      const r = await adbOcr(file);
      $('#adbConn').value = r.conn; $('#adbCode').value = r.code; $('#adbPair').value = r.pair;
      adbMsg(!r.conn ? '⚠ 사진에서 IP 주소를 찾지 못했어요. 무선 디버깅 화면이 잘 보이게 다시 찍거나, 아래 칸에 직접 적어 주세요.'
        : r.code && r.pair ? '✅ 숫자를 읽었어요. <b>사진 속 숫자와 같은지</b> 꼭 확인하세요. 틀리면 칸을 눌러 고쳐요.'
        : r.popup ? '⚠ 팝업의 ' + [!r.code && '② 코드', !r.pair && '③ 포트'].filter(Boolean).join('·') + '를 못 읽었어요. 팝업이 화면 가운데에 크게 나오게 다시 찍거나, 칸에 직접 적어 주세요.'
        : '✅ 연결 주소를 읽었어요. 팝업이 없는 사진이라 <b>연결만</b> 해요. 숫자가 맞는지 확인하세요.', !r.conn);
    } catch (e) { adbMsg('⚠ ' + esc(e.message || '사진을 읽지 못했어요') + '<br>아래 칸에 직접 적어도 돼요.', true); }
    finally { progSel = '#ordMsg'; ocrBusySet(false); $('#adbAgain').disabled = $('#adbGal').disabled = false; adbBuild(); }
  }
  // 칸 → 명령어. 포트만 적으면 다른 칸의 IP를 씀 (사진 속 폰의 IP라서 localhost는 안 됨)
  // adbLine: Termux에 붙여넣을 명령어, adbUrl: 공유로 Termux(termux-url-opener)에 보낼 주소 (숫자만)
  let adbLine = '', adbUrl = '';
  function adbBuild() {
    const v = id => $('#' + id).value.replace(/\s+/g, '').replace(/[;：,]/g, ':');
    const split = s => { const m = s.match(/^(\d{1,3}(?:\.\d{1,3}){3}):(\d{2,5})$/); return m ? { ip: m[1], port: m[2] } : /^\d{2,5}$/.test(s) ? { port: s } : s ? { bad: true } : null; };
    const c = split(v('adbConn')), p = split(v('adbPair')), code = v('adbCode').replace(/\D/g, '');
    const ip = (c && c.ip) || (p && p.ip) || '';
    const err = [];
    if (c && c.bad) err.push('① 칸은 192.168.0.33:46701처럼 적어 주세요.');
    if (p && p.bad) err.push('③ 칸은 192.168.0.33:35201처럼 적어 주세요.');
    if (code && code.length !== 6) err.push('② 코드는 숫자 6자리예요.');
    if ((c && c.port || p && p.port) && !ip) err.push('IP 주소(192.168.…)까지 적어 주세요.');
    if (c && p && c.port && c.port === p.port) err.push('①과 ③의 포트가 같아요. ①은 팝업 밖 화면 위쪽 숫자예요.');
    const A = c && c.port && ip && !err.length ? (c.ip || ip) + ':' + c.port : '';
    const pairOk = A && p && p.port && code.length === 6;
    adbLine = !A ? '' : (pairOk ? `adb pair ${p.ip || ip}:${p.port} ${code} ; ` : '') + `adb connect ${A} && adb -s ${A} tcpip 7777 && exit`;
    $('#adbCmd').innerHTML = adbLine ? '<span class="pr">$ </span>' + esc(adbLine) : `<span class="dim">${err.length ? esc(err.join(' ')) : '① 칸을 채우면 여기에 명령어가 나와요'}</span>`;
    // 공유 주소: 두 칸이 같은 폰이라 IP는 ①의 것 하나로 (스크립트가 같은 IP에 페어링·연결)
    adbUrl = !A ? '' : `http://127.0.0.1/adb7777/${A.split(':')[0]}/${A.split(':')[1]}` + (pairOk ? `/${code}/${p.port}` : '');
    $('#adbGo').disabled = $('#adbCp').disabled = !adbLine;
    // 칸마다 형식 표시: ✅ 맞음 / 빨강 '5자리여야 해요' (비어 있으면 표시 없음)
    const mark = (id, val, ok, bad) => { const k = $('#' + id + 'Ck'), inp = $('#' + id); if (!k) return; k.className = 'adb-ck' + (!val ? '' : ok ? ' ok' : ' bad'); k.textContent = !val ? '' : ok ? '✅' : '⚠ ' + bad; inp.classList.toggle('bad', !!val && !ok); };
    const ipPortOk = (x, needIp) => !!x && !x.bad && adbPortOk(x.port || '') && (!needIp || !!x.ip);
    mark('adbConn', v('adbConn'), ipPortOk(c, true), c && c.port && !adbPortOk(c.port) ? '포트는 5자리예요' : '192.168.0.33:46701 모양으로');
    mark('adbCode', v('adbCode'), code.length === 6, '숫자 6자리예요');
    mark('adbPair', v('adbPair'), ipPortOk(p, false), p && p.port && !adbPortOk(p.port) ? '포트는 5자리예요' : '192.168.0.33:35201 모양으로');
    // 무선 디버깅 포트는 보통 5자리: 4자리 이하면 한 자리를 못 읽었을 수 있음 (막지는 않고 알림)
    const short = [c && c.port && c.port.length < 5 ? '①' : '', pairOk && p.port.length < 5 ? '③' : ''].filter(Boolean);
    $('#adbWhat').innerHTML = !adbLine ? '' : (pairOk ? '페어링 → 연결 → 7777 켜기' : '연결 → 7777 켜기 (팝업이 없어서 페어링은 안 함)')
      + (short.length ? `<br><b class="warn">⚠ ${short.join('·')} 포트가 5자리가 아니에요. 사진 속 숫자와 같은지 확인하세요.</b>` : '');
  }
  ['adbConn', 'adbCode', 'adbPair'].forEach(id => $('#' + id).addEventListener('input', adbBuild));
  // ▶ Termux로 실행: 안드로이드 공유 → Termux를 고르면 준비 스크립트(termux-url-opener)가 받아서 실행
  // (크롬은 웹 앱에서 Termux를 바로 열 수 없어서 공유로 넘김)
  $('#adbGo').addEventListener('click', async () => {
    if (!adbUrl) return;
    if (!navigator.share) { $('#adbNote').innerHTML = '⚠ 이 브라우저는 공유를 못 해요. <b>📋 복사만</b>을 눌러 Termux에 붙여넣으세요.'; return; }
    try {
      await navigator.share({ text: adbUrl });
      adbNoteSet('▶ Termux로 보냈어요. Termux에 <b>✅ 완료</b>가 나오면 끝이에요.<br>• <b>모르는 주소</b>·<b>termux-url-opener</b> 오류가 나오면 위 <b>처음 한 번만: Termux 준비</b>를 먼저 하세요.<br>• <b>connect</b> 실패면 두 폰이 같은 와이파이인지, 팝업을 띄운 화면으로 다시 찍었는지 확인하세요.');
    } catch (e) {
      if (e && e.name === 'AbortError') return; // 공유 창을 그냥 닫음
      $('#adbNote').innerHTML = '⚠ 공유를 못 했어요. <b>📋 복사만</b>을 눌러 Termux에 붙여넣으세요.';
    }
  });
  $('#adbCp').addEventListener('click', e => { if (adbLine) adbCopy(adbLine, $('#adbCmd'), '📋 복사했어요. <b>Termux 앱을 열고</b> 빈 곳을 길게 눌러 <b>Paste</b> → <b>Enter</b>. 성공하면 Termux가 저절로 닫혀요.', e.currentTarget); });
  // ---------- 🔤 OCR: 사진 속 글자 읽기 → 고치기·복사 (네비 저장칸 4번 자리) ----------
  // 글자 읽기는 📂 업로드·🔧 adb와 같은 PaddleOCR(휴대폰 안에서만). 안 되면 Tesseract로 한 번 더
  // 마지막에 읽은 결과는 앱을 끄기 전까지 창에 남아 있음 (다시 열어도 그대로)
  const ocrDlg = $('#ocrDlg');
  let ocrUrl = null;
  const ocrMsgSet = (t, err) => { const m = $('#ocrMsg'); m.hidden = !t; m.innerHTML = t || ''; m.classList.toggle('err', !!err); };
  function ocrOpen() {
    if (!ocrDlg.open) ocrDlg.showModal();
    if (!ocrBusy && !$('#ocrTx').value) ocrMsgSet('📷 <b>사진 찍기</b>나 🖼 <b>사진 고르기</b>를 눌러 주세요.');
    ocrDlg.scrollTop = 0;
  }
  const ocrPick = gal => { if (!ocrBusy) $(gal ? '#ocrFileG' : '#ocrFile').click(); };
  $('#ocrCam').addEventListener('click', async () => { if (ocrBusy) return; const f = await camShoot(ocrDlg, '#ocrFile'); if (f) ocrRead(f); });
  $('#ocrGal').addEventListener('click', () => ocrPick(true));
  $('#ocrX').addEventListener('click', () => ocrDlg.close());
  ['#ocrFile', '#ocrFileG'].forEach(s => $(s).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) ocrRead(f); }));
  // 읽은 글 정리: 줄 끝 빈칸, 빈 줄 여러 개
  const ocrClean = t => String(t || '').split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  async function ocrText(file) {
    let txt = '', padErr = null;
    try {
      const P = await padOpen();
      try {
        txt = ocrClean(await padRead(P, file, f => ordProg('📷 사진 읽는 중', f), Date.now() + 180000));
        if (!txt) { // 어둡거나 흐린 사진: 밝게 해서 한 번 더
          const c = await adbBoost(file);
          try { txt = ocrClean(await padRead(P, c, f => ordProg('📷 밝게 해서 한 번 더 읽는 중', f), Date.now() + 180000)); }
          finally { c.width = c.height = 0; }
        }
      } finally { P.det.release().catch(() => {}); P.rec.release().catch(() => {}); }
      if (txt) return txt;
    } catch (e) { console.warn('PaddleOCR ocr', e); padErr = e; }
    let w = null, img = null;
    try {
      ordProg('📷 다른 방식으로 한 번 더 읽는 중', null);
      const T = await within(tessLoad(), 30000, OCR_SLOW);
      w = await within(T.createWorker('kor+eng'), 90000, OCR_SLOW);
      img = await adbBoost(file);
      const { data } = await w.recognize(img);
      return ocrClean(data.text);
    } catch (e) { console.warn('Tesseract ocr', e); if (!padErr) return ''; throw e; } // PaddleOCR은 돌았는데 글자가 없었으면 '못 찾음'
    finally { if (w) w.terminate().catch(() => {}); if (img) img.width = img.height = 0; }
  }
  async function ocrRead(file) {
    if (ocrBusy) return;
    if (!ocrDlg.open) ocrDlg.showModal();
    if (ocrUrl) URL.revokeObjectURL(ocrUrl);
    ocrUrl = URL.createObjectURL(file); const im = $('#ocrImg'); im.src = ocrUrl; im.hidden = false;
    $('#ocrRes').hidden = true; $('#ocrTx').value = ''; ocrLines();
    ocrBusySet(true); progSel = '#ocrMsg'; $('#ocrCam').disabled = $('#ocrGal').disabled = true;
    ordProg('📷 읽을 준비 중', null);
    try {
      const t = await ocrText(file);
      $('#ocrTx').value = t; ocrLines();
      $('#ocrRes').hidden = !t;
      ocrMsgSet(t ? `✅ 글자 ${t.split('\n').length}줄을 읽었어요. 사진과 같은지 확인하고, 틀린 곳은 눌러서 고쳐요.` : '⚠ 사진에서 글자를 찾지 못했어요. 글자가 크고 또렷하게 나오게 다시 찍어 주세요.', !t);
    } catch (e) { ocrMsgSet('⚠ ' + esc(e.message || '사진을 읽지 못했어요') + '<br>잠시 뒤 다시 해 주세요.', true); }
    finally { progSel = '#ordMsg'; ocrBusySet(false); $('#ocrCam').disabled = $('#ocrGal').disabled = false; }
  }
  // 줄마다 복사 버튼 (글을 고치면 같이 바뀜)
  function ocrLines() {
    const ls = $('#ocrTx').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    $('#ocrLines').innerHTML = ls.map((l, i) => `<button data-ln="${i}"><span>${esc(l)}</span><i>📋</i></button>`).join('');
    $('.ocr-lh', ocrDlg).hidden = !ls.length;
  }
  $('#ocrTx').addEventListener('input', ocrLines);
  // 복사: 안 되면 글 칸을 골라 둠 (길게 눌러 복사)
  async function ocrCopy(text, btn, isLine) {
    try {
      await navigator.clipboard.writeText(text);
      if (isLine) { btn.classList.add('cp-ok'); $('i', btn).textContent = '✅ 복사됨'; clearTimeout(btn._ft); btn._ft = setTimeout(() => { btn.classList.remove('cp-ok'); $('i', btn).textContent = '📋'; }, 2000); }
      else adbFlash(btn, true);
    } catch {
      const ta = $('#ocrTx'); ta.focus(); ta.select();
      if (!isLine) adbFlash(btn, false);
      ocrMsgSet('⚠ 자동 복사가 안 됐어요. 글 칸을 길게 눌러 복사해 주세요.', true);
    }
  }
  $('#ocrCp').addEventListener('click', e => { const t = $('#ocrTx').value.trim(); if (t) ocrCopy(t, e.currentTarget); });
  $('#ocrLines').addEventListener('click', e => { const b = e.target.closest('[data-ln]'); if (b) ocrCopy($('span', b).textContent, b, true); });
  // ↗ 보내기: 문자·카톡·메모 등 다른 앱으로 (공유가 안 되면 복사)
  $('#ocrShare').addEventListener('click', async e => {
    const t = $('#ocrTx').value.trim(); if (!t) return;
    if (!navigator.share) { ocrCopy(t, $('#ocrCp')); return; }
    try { await navigator.share({ text: t }); } catch (er) { if (!er || er.name !== 'AbortError') ocrCopy(t, $('#ocrCp')); }
  });
  // 네비 화면을 보고 있는 동안 1분마다: '5분 전 기준' 글자를 고치고, 20분 지난 자동차 시간은 저절로 새로
  setInterval(() => { if (state.mode === 'ord' && !document.hidden) { ordRun(); ordPaintSoon(); } }, 60000);
  const ordList = $('#ordList');
  // ---------- 주소 칸에 치면 카카오 후보 목록 (상호·주소) ----------
  let sugT = 0, sugSeq = 0;
  const sugClose = () => { clearTimeout(sugT); sugSeq++; $$('#ordList .ord-sug').forEach(x => x.remove()); };
  ordList.addEventListener('input', e => {
    const inp = e.target; if (!inp.dataset || !inp.dataset.pt) return;
    const xb = inp.parentElement.querySelector('.ord-x'); if (xb) xb.hidden = !inp.value; // 글자가 있을 때만 ✕
    const mb = inp.parentElement.querySelector('.ord-mic'); if (mb && !mb.classList.contains('on')) mb.hidden = !!inp.value; // 빈 칸일 때만 🎤
    clearTimeout(sugT); const q = inp.value.trim(), n = ++sugSeq;
    $$('#ordList .ord-sug').forEach(x => x.remove());
    if (q.length < 2) return;
    sugT = setTimeout(async () => {
      let list = [], err = '';
      try { list = await kkSuggestMany([q]); } catch (x) { err = x.message; }
      if (n !== sugSeq || document.activeElement !== inp) return; // 그사이 더 쳤거나 칸을 벗어남
      ord.sug = list;
      const box = document.createElement('div'); box.className = 'ord-sug';
      box.innerHTML = err ? `<div class="none">⚠ ${esc(err)}</div>` : list.length
        ? list.map((s, i) => `<button type="button" data-sug="${i}">${esc(s.q)}${s.cat ? ` <span class="cat">· ${esc(s.cat)}</span>` : ''}${s.addr ? `<small>${esc(s.addr)}</small>` : ''}</button>`).join('')
        : '<div class="none">찾은 곳이 없어요</div>';
      inp.closest('.ord-pt').appendChild(box);
    }, 300);
  });
  // 후보를 누르는 동안 칸에서 포커스가 빠지지 않게 (빠지면 목록이 먼저 사라짐)
  ordList.addEventListener('mousedown', e => { if (e.target.closest('.ord-sug, .ord-x, .ord-mic')) e.preventDefault(); });
  function sugPick(btn) {
    const s = ord.sug && ord.sug[+btn.dataset.sug], card = btn.closest('.ord-card'), inp = btn.closest('.ord-pt').querySelector('input[data-pt]');
    const o = card && ord.list.find(x => x.id === card.dataset.id); if (!s || !o || !inp) return;
    const w = inp.dataset.pt;
    o[w] = { q: s.q, addr: s.addr && s.addr !== s.q ? s.addr : '', lat: s.lat, lng: s.lng, st: 'ok' };
    inp.value = s.q; sugClose(); ordSave();
    // 출을 골랐는데 도가 비어 있으면 도 칸으로 (아니면 키보드 내림)
    const next = w === 'from' && !o.to.q ? card.querySelector('input[data-pt="to"]') : null;
    if (next) next.focus(); else inp.blur();
    ord.dirty = true; ordPaint(); ordRun();
  }
  // ---------- 주소 칸을 누르면: 주소 검색 창 ----------
  //   맨 위 📍 내 위치(주소를 찾아 바로 검색) · ⭐ 즐겨찾기(🏠 집 + 5개) · 🕘 최근 검색 5개 (✕로 하나씩 지움)
  //   글자를 치거나 🎤로 말하면 카카오 후보. 고르면 그 칸에 넣고 닫힘. 즐겨찾기·최근은 이 휴대폰에만 저장
  const OSH_FAV = 'ord.favPlaces', OSH_RECENT = 'ord.recentPlaces', OSH_MAX = 5;
  const placeList = k => store.get(k, [], v => Array.isArray(v)).filter(p => p && p.q && finite(+p.lat) && finite(+p.lng));
  const placeKey = p => `${p.q}|${(+p.lat).toFixed(4)}|${(+p.lng).toFixed(4)}`;
  // (지도 🔍 검색 카드용 상세가 있으면 그것도 같이 저장: 최근·즐겨찾기에서 다시 골라도 전화·상세가 바로)
  const slimPlace = p => { const o = { q: p.q, addr: p.addr || '', cat: p.cat || '', lat: +p.lat, lng: +p.lng }; for (const k of ['tel', 'url', 'kid', 'cats', 'road', 'jib']) if (p[k]) o[k] = String(p[k]); return o; };
  const isOshFav = p => placeList(OSH_FAV).some(f => placeKey(f) === placeKey(p));
  // 🚗 엠플러스광주: 지도(광주)의 🚗 자동차매매단지 자리 (서구 회재유통길 78). 🏠 집처럼 늘 있는 줄 (즐겨찾기 5개에 안 셈)
  const CARLOT = { q: '엠플러스광주', addr: '서구 회재유통길 78', lat: 35.11343, lng: 126.85447, st: 'ok' };
  // 잠깐 즐겨찾기로 넣었던 '광주 자동차매매단지'는 빼고 표시도 지움 (위 줄로 바뀜)
  if (store.str('ord.favSeed') === '1') {
    store.set(OSH_FAV, placeList(OSH_FAV).filter(f => f.q !== '광주 자동차매매단지'));
    store.del('ord.favSeed');
  }
  const osh = { id: null, w: null, items: [], list: null, err: '', run: 0, t: 0, vq: null, me: null, meSt: '', meRun: 0, msg: '', msgT: 0 };
  const oshShown = () => $('#oshSheet').classList.contains('show');
  function oshOpen(id, w, listen) {
    const o = ord.list.find(x => x.id === id); if (!o) return;
    const v = ordVis().find(x => x[0] === o);
    Object.assign(osh, { id, w, map: false, list: null, err: '', vq: null, me: null, meSt: '', msg: '' }); osh.run++; osh.meRun++;
    $('#oshTitle').textContent = `오더 ${v ? v[1] + 1 : ''} · ${w === 'from' ? '출발지' : '도착지'}`;
    $('#oshQ').value = o[w].q || '';
    $('#oshSheet').classList.add('show'); $('#oshList').scrollTop = 0; histOverlay();
    oshSearch(true);
    // 칸의 🎤로 열었으면 바로 듣기. 아니면 키보드를 띄우지 않고 즐겨찾기·최근이 다 보이게
    if (listen && VOICE_OK) $('#oshMic').click();
  }
  // 지도 🔍: 같은 검색 창(글자·🎤·즐겨찾기·최근·카카오 후보). 고르면 지도가 그곳으로 가서 카카오 지도로 열고 장소 카드
  function oshOpenMap() {
    Object.assign(osh, { id: null, w: null, map: true, list: null, err: '', vq: null, me: null, meSt: '', msg: '' }); osh.run++; osh.meRun++;
    $('#oshTitle').textContent = '🔍 지도에서 장소 찾기';
    $('#oshQ').value = '';
    $('#oshSheet').classList.add('show'); $('#oshList').scrollTop = 0; histOverlay();
    oshSearch(true);
    $('#oshQ').focus(); // 바로 칠 수 있게 키보드
  }
  function oshClose(fromHist) {
    if (!oshShown()) return;
    if (voiceNow && voiceNow.inp === $('#oshQ')) voiceCancel();
    clearTimeout(osh.t); osh.run++; osh.meRun++;
    $('#oshSheet').classList.remove('show'); $('#oshQ').blur();
    if (!fromHist) histOverlayClosed();
  }
  // 글자로 후보 찾기 (치는 동안은 0.3초 쉬었다가). 🎤로 넣은 글자 그대로면 소리가 같은 글자도 같이
  function oshSearch(now) {
    clearTimeout(osh.t);
    const q = $('#oshQ').value.trim(), run = ++osh.run;
    if (q.length < 2) { osh.list = null; osh.err = ''; oshPaint(); return; }
    if (now) { osh.list = null; oshPaint(); }
    osh.t = setTimeout(async () => {
      const qs = osh.vq && osh.vq.text === q ? osh.vq.qs : [q];
      let list = [], err = '';
      try { list = await kkSuggestMany(qs); } catch (e) { err = e.message; }
      if (run !== osh.run || !oshShown()) return;
      osh.list = list; osh.err = err; oshPaint();
    }, now ? 0 : 300);
  }
  function oshPaint() {
    const q = $('#oshQ').value.trim(), items = [], favs = placeList(OSH_FAV), recent = placeList(OSH_RECENT);
    const add = (p, kind) => { items.push({ p, kind }); return items.length - 1; };
    const row = (k, ic, name, sub, btn = '', cls = '') => `<div class="osh-row ${cls}" data-k="${k}"><span class="ic">${ic}</span><div class="t"><b>${name}</b>${sub ? `<small class="${/^⚠/.test(sub) ? 'warn' : ''}">${sub}</small>` : ''}</div>${btn}</div>`;
    const star = (k, p) => { const on = isOshFav(p); return `<button data-ofav="${k}" class="${on ? 'on' : ''}" title="즐겨찾기">${on ? '★' : '☆'}</button>`; };
    const nm = p => `${esc(p.q)}${p.cat ? ` <span class="cat">· ${esc(p.cat)}</span>` : ''}`;
    let h = osh.msg ? `<div class="osh-none" style="color:var(--warn)">${esc(osh.msg)}</div>` : '';
    // 📍 내 위치: 찾은 뒤(검색 칸 글자가 그 주소 그대로)면 그 자리를 고르는 줄, 아니면 찾기 줄
    // 지도·날씨 🔍: 누르면 내 위치로 가서 내 위치 지도카드 (날씨 화면이면 내 위치 날씨)
    if (osh.map) h += row('me', '📍', '내 위치', state.mode === 'wx' || osh.wx ? '지금 있는 곳 날씨 보기' : '지금 있는 곳으로 가서 내 위치 카드 보기', '', 'me');
    // 지도 🔍: 내 주변 🚻 화장실 · 🏪 편의점 · 💊 약국 → 내 위치로 카카오 지도를 열고 가까운 순 핀
    if (osh.map && !(state.mode === 'wx' || osh.wx)) h += '<div class="osh-near"><span>내 주변</span><button data-near="WC">🚻 화장실</button><button data-near="CS2">🏪 편의점</button><button data-near="PM9">💊 약국</button></div>';
    else if (osh.me && q === osh.me.q) { const k = add(osh.me, 'me'); h += row(k, '📍', `지금 위치 · ${esc(osh.me.q)}`, esc(osh.me.addr), star(k, osh.me), 'me'); }
    else h += row('me', '📍', '내 위치', osh.meSt === 'load' ? '위치 찾는 중…' : osh.meSt ? esc(osh.meSt) : '지금 있는 곳의 주소로 찾기', '', 'me');
    if (q.length < 2) {
      h += `<div class="osh-h">⭐ 즐겨찾기 ${favs.length}/${OSH_MAX}</div>`;
      h += row(add(HOME, 'home'), '🏠', '집', esc(HOME.addr));
      h += row(add(CARLOT, 'home'), '🚗', esc(CARLOT.q), '자동차매매단지 · ' + esc(CARLOT.addr));
      favs.forEach(f => { const k = add(f, 'fav'); h += row(k, '★', nm(f), esc(f.addr), `<button data-odel="${k}" title="즐겨찾기에서 빼기">✕</button>`); });
      if (!favs.length) h += '<div class="osh-none">검색한 후보 오른쪽 ☆를 누르면 여기에 넣어져요 (5개까지).</div>';
      if (recent.length) {
        h += '<div class="osh-h">🕘 최근 검색</div>';
        // ☆ 즐겨찾기 + ✕ 최근 검색에서 지우기 (지도 🔍와 네비 주소 칸이 같은 목록을 씀)
        recent.forEach(r => { const k = add(r, 'recent'); h += row(k, '🕘', nm(r), esc(r.addr), star(k, r) + `<button data-rdel="${k}" title="최근 검색에서 지우기">✕</button>`); });
      }
    } else {
      if (osh.list === null) h += '<div class="osh-none">찾는 중…</div>';
      else if (osh.err) h += `<div class="osh-none">⚠ ${esc(osh.err)}</div>`;
      else if (!osh.list.length) h += '<div class="osh-none">찾은 곳이 없어요</div>';
      else osh.list.forEach(s => { const k = add(s, 'sug'); h += row(k, '📌', nm(s), esc(s.addr), star(k, s)); });
      // 후보에 없으면: 친 글자 그대로 넣고 주소로 찾게 (예전처럼)
      h += osh.map ? row('raw', '✏️', `'${esc(q)}' 주소로 찾기`, '후보에 없으면 주소로 위치를 찾아봐요') : row('raw', '✏️', `'${esc(q)}' 그대로 넣기`, '주소로 위치를 찾아봐요');
    }
    osh.items = items; $('#oshList').innerHTML = h;
  }
  function oshMsg(t) { osh.msg = t; oshPaint(); clearTimeout(osh.msgT); osh.msgT = setTimeout(() => { osh.msg = ''; if (oshShown()) oshPaint(); }, 3500); }
  // 고르기: 그 칸에 넣고 닫음. 후보·즐겨찾기·최근에서 고른 곳은 최근 목록 맨 앞으로
  function oshPick(p, kind) {
    if (osh.map) {
      if (kind !== 'me' && kind !== 'home') store.set(OSH_RECENT, [slimPlace(p), ...placeList(OSH_RECENT).filter(r => placeKey(r) !== placeKey(p))].slice(0, OSH_MAX));
      oshClose();
      if (window.MapView && MapView.search) MapView.search({ ...p, lat: +p.lat, lng: +p.lng });
      return;
    }
    const o = ord.list.find(x => x.id === osh.id); if (!o) { oshClose(); return; }
    o[osh.w] = { q: p.q, addr: kind !== 'me' && p.addr && p.addr !== p.q ? p.addr : '', lat: +p.lat, lng: +p.lng, st: 'ok' };
    if (kind !== 'me' && kind !== 'home') store.set(OSH_RECENT, [slimPlace(p), ...placeList(OSH_RECENT).filter(r => placeKey(r) !== placeKey(p))].slice(0, OSH_MAX));
    ordSave(); oshClose(); ordPaint(); ordRun();
  }
  // 📍 내 위치: GPS → 카카오 주소 → 그 주소로 바로 검색 (맨 위 '지금 위치'를 고르면 GPS 좌표 그대로)
  function oshMe() {
    if (osh.meSt === 'load') return;
    if (!navigator.geolocation) { osh.meSt = '⚠ 이 기기에서는 위치를 쓸 수 없어요'; oshPaint(); return; }
    osh.meSt = 'load'; oshPaint(); const run = ++osh.meRun;
    navigator.geolocation.getCurrentPosition(async pos => {
      const c = pos.coords, lat = c.latitude, lng = c.longitude;
      let a = null; try { a = await sendAddr(lat, lng); } catch {}
      if (run !== osh.meRun || !oshShown()) return;
      const q = a && a.main ? a.main : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      osh.me = { q, addr: `GPS 정확도 약 ${Math.round(c.accuracy || 0)}m${a && a.road && a.jib ? ' · 지번 ' + a.jib : ''}`, lat, lng };
      osh.meSt = ''; osh.vq = null; $('#oshQ').value = q; oshSearch(true);
    }, e => { if (run !== osh.meRun) return; osh.meSt = e.code === 1 ? '⚠ 위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '⚠ 위치를 못 찾았어요'; oshPaint(); },
    { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
  }
  $('#oshBack').addEventListener('click', () => oshClose());
  $('#oshQ').addEventListener('input', () => oshSearch());
  $('#oshQ').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return; e.preventDefault();
    const q = $('#oshQ').value.trim(); if (!q) return;
    const first = osh.items.find(x => x.kind === 'sug');
    if (first) oshPick(first.p, 'sug'); else $('#oshList [data-k="raw"]') && $('#oshList [data-k="raw"]').click();
  });
  if (VOICE_OK) {
    $('#oshMic').hidden = false; $('#oshMic').parentElement.classList.add('has-mic');
    $('#oshMic').addEventListener('click', () => voiceListen($('#oshMic'), $('#oshQ'), (text, alts) => {
      const qs = [text, ...soundAlikes(text)];
      for (const a of alts) if (qs.length < 5 && !qs.includes(a)) qs.push(a);
      osh.vq = { text, qs }; oshSearch(true);
    }, voiceAddrClean));
  }
  $('#oshList').addEventListener('click', e => {
    const fb = e.target.closest('[data-ofav]');
    if (fb) {
      const it = osh.items[+fb.dataset.ofav]; if (!it) return;
      const favs = placeList(OSH_FAV), p = it.p;
      if (isOshFav(p)) store.set(OSH_FAV, favs.filter(f => placeKey(f) !== placeKey(p)));
      else if (favs.length >= OSH_MAX) { oshMsg('⚠ 즐겨찾기는 5개까지예요. 하나를 빼고 넣어 주세요'); return; }
      else store.set(OSH_FAV, [...favs, slimPlace(p)]);
      oshPaint(); return;
    }
    const db = e.target.closest('[data-odel]');
    if (db) { const it = osh.items[+db.dataset.odel]; if (it) store.set(OSH_FAV, placeList(OSH_FAV).filter(f => placeKey(f) !== placeKey(it.p))); oshPaint(); return; }
    const rb = e.target.closest('[data-rdel]');
    if (rb) { const it = osh.items[+rb.dataset.rdel]; if (it) store.set(OSH_RECENT, placeList(OSH_RECENT).filter(f => placeKey(f) !== placeKey(it.p))); oshPaint(); return; }
    const nb = e.target.closest('[data-near]');
    if (nb) { oshClose(); if (window.MapView && MapView.near) MapView.near(nb.dataset.near); return; }
    const r = e.target.closest('.osh-row'); if (!r) return;
    const k = r.dataset.k;
    if (k === 'me' && osh.map) { oshClose(); if (window.MapView && MapView.meHere) MapView.meHere(); return; }
    if (k === 'me') { oshMe(); return; }
    if (k === 'raw' && osh.map) {
      // 지도 🔍: 친 글자를 주소로 찾아서 그곳으로
      const q = $('#oshQ').value.trim(); if (!q) return;
      oshMsg('주소로 찾는 중…');
      ordGeocode(q).then(g => { if (!oshShown() || !osh.map) return; if (g) oshPick({ q, addr: g.addr || '', lat: g.lat, lng: g.lng }, 'raw'); else oshMsg('⚠ 이 주소의 위치를 못 찾았어요'); },
        e => { if (oshShown()) oshMsg('⚠ ' + (e.message || '주소 검색 오류')); });
      return;
    }
    if (k === 'raw') {
      const o = ord.list.find(x => x.id === osh.id), q = $('#oshQ').value.trim(); if (!o || !q) return;
      o[osh.w] = ordPt(q); ordSave(); oshClose(); ordPaint(); ordRun(); return;
    }
    const it = osh.items[+k]; if (it) oshPick(it.p, it.kind);
  });
  ordList.addEventListener('change', e => {
    const card = e.target.closest('.ord-card'), o = card && ord.list.find(x => x.id === card.dataset.id); if (!o) return;
    if (e.target.dataset.pt) {
      const p = o[e.target.dataset.pt], q = e.target.value.trim();
      if (q !== p.q) { o[e.target.dataset.pt] = ordPt(q); ordSave(); ordRun(); }
    } else if ('tm' in e.target.dataset) {
      const m = e.target.value.match(/(\d{1,2})\D?(\d{2})/); o.time = m ? m[1].padStart(2, '0') + ':' + m[2] : '';
      // 예약 시각을 새로 쓰면 옮긴 것(±30분)은 처음부터
      o.off = 0; ordSort(); ordSave(); ordPaintSoon();
    }
  });
  // 칸을 벗어나면 후보 목록 닫고 미뤄 둔 화면 다시 그림 (후보를 누르는 틈을 조금 둠)
  ordList.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (!(a && a.dataset && a.dataset.pt && ordList.contains(a))) sugClose();
    if (ord.dirty) ordPaint();
  }, 200));
  // Enter: 후보가 떠 있으면 맨 위 후보로, 아니면 키보드 내림
  ordList.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    const first = e.target.dataset.pt && e.target.closest('.ord-pt').querySelector('.ord-sug [data-sug]');
    e.preventDefault();
    if (first) sugPick(first); else e.target.blur();
  });
  ordList.addEventListener('click', e => {
    const sg = e.target.closest('[data-sug]'); if (sg) { sugPick(sg); return; }
    // ↻ 자동차 시간: 이 구간만 바로 새로 (받는 동안 예전 시간은 그대로)
    const cr = e.target.closest('[data-carre]'); if (cr) { const r = ord.legs.get(cr.dataset.carre); if (r && r.st !== 'load') r.t = 0; ordRun(); return; }
    // [지금 출발 | 예약 시각 출발]
    const dp = e.target.closest('[data-dep]'); if (dp) {
      const card = dp.closest('.ord-card'), o = card && ord.list.find(x => x.id === card.dataset.id); if (!o) return;
      // 예약 쪽이 이미 골라져 있을 때 다시 누르면 원래 예약 시각으로
      if (dp.dataset.dep === 'now') o.dep = 'now'; else if (o.dep === 'now') o.dep = ''; else o.off = 0;
      ordSave(); ordPaint(); ordRun(); return;
    }
    // [−30분][+30분]: 예약 출발 시각 옮기기 (지금 출발이 골라져 있으면 예약 쪽으로 바꾸면서)
    const df = e.target.closest('[data-off]'); if (df) {
      const card = df.closest('.ord-card'), o = card && ord.list.find(x => x.id === card.dataset.id); if (!o) return;
      const n = (o.off || 0) + +df.dataset.off, t = rsvAt(o, n);
      if (!t || !(t - Date.now() > RSV_MIN)) return;
      o.off = n; o.dep = ''; ordSave(); ordPaint(); ordRun(); return;
    }
    // 사이 구간 [🚌 대중교통 | 🚗 차량]
    const gm = e.target.closest('[data-gm]'); if (gm) {
      const car = gm.dataset.gm === 'car';
      if (gm.dataset.gi === 'me') {
        ord.meMode = car ? 'car' : 'bus'; ordUiSave();
        // 내 위치 차량: 위치를 아직 안 받았으면 바로 받음
        if (car && ord.start === 'me' && !ord.me && !ord.meBusy) { ordMeGet(); return; }
      } else {
        const o = ord.list.find(x => x.id === gm.dataset.gi); if (!o) return;
        o.gap = car ? 'car' : ''; ordSave();
      }
      ordPaint(); ordRun(); return;
    }
    // [맞아요]: 확인 필요 주소를 확정 (📍)
    const okb = e.target.closest('[data-ok]'); if (okb) {
      const card = okb.closest('.ord-card'), o = card && ord.list.find(x => x.id === card.dataset.id); if (!o) return;
      o[okb.dataset.ok].chk = false; ordSave(); ordPaint(); return;
    }
    const sr = e.target.closest('[data-src]'); if (sr) { ord.start = sr.dataset.src; ordUiSave(); ordPaint(); ordRun(); return; }
    if (e.target.closest('[data-me]')) {
      if (ord.start === 'home') {
        // 집 → 오더1 출발지: 위치를 받을 필요 없이 바로 조회
        const fv = ordVis()[0], f = fv && fv[0].from;
        if (!f || f.st !== 'ok') { ordMsg(`오더 ${fv ? fv[1] + 1 : 1} 출발지 위치를 아직 못 찾았어요.`, true); return; }
        ord.busAsk.add(legKey('bus', HOME, f)); ordUiSave(); ordPaint(); ordRun(); return;
      }
      if (!ord.meBusy) ordMeGet(); return;
    }
    // ↻ 새 정보로 다시 조회: 저장해 둔 경로를 지우고 이 구간만 다시 (하루 30번 중 1번)
    const br = e.target.closest('[data-busre]'); if (br) {
      const k = br.dataset.busre, c = store.get(BUS_LS, {}); delete c[k]; store.set(BUS_LS, c);
      ord.legs.delete(k); ord.busAsk.add(k); ordPaint(); ordRun(); return;
    }
    const bq = e.target.closest('[data-bus]'); if (bq) { ord.busAsk.add(bq.dataset.bus); ordUiSave(); ordPaint(); ordRun(); return; }
    // ✕: 그 칸 비우고 바로 다시 칠 수 있게
    const x = e.target.closest('[data-x]');
    if (x) {
      const card = x.closest('.ord-card'), o = card && ord.list.find(y => y.id === card.dataset.id); if (!o) return;
      o[x.dataset.x] = ordPt(''); ordSave(); sugClose();
      // 칸은 누르면 검색 창이 뜨는 칸이라 포커스는 주지 않고 바로 다시 그림
      ordPaint(); ordRun();
      return;
    }
    // 주소 칸을 누르면 검색 창 / 칸의 🎤: 검색 창을 열고 바로 듣기
    const pi = e.target.closest('input[data-pt]'), mc = e.target.closest('[data-mic]');
    if (pi || mc) {
      const card = (pi || mc).closest('.ord-card'); if (!card) return;
      if (pi) pi.blur();
      oshOpen(card.dataset.id, pi ? pi.dataset.pt : mc.dataset.mic, !!mc);
      return;
    }
    if (e.target.closest('[data-add]')) {
      ord.list.push(ordNew()); ordSave(); ordPaint();
      const inp = $$('#ordList .ord-card').pop().querySelector('input[data-pt="from"]'); if (inp) inp.focus();
      return;
    }
    // 누른 구간만 바꿈 (다른 구간은 그대로)
    const bs = e.target.closest('[data-bsort]'); if (bs) { const k = bs.dataset.bk; if (k) { busSortK.delete(k); busSortK.set(k, bs.dataset.bsort); } else busSort = bs.dataset.bsort; ordUiSave(); ordPaint(); return; }
    // 다시: 대중교통은 [바로조회]를 누른 것처럼 다시 조회
    const r = e.target.closest('[data-retry]'); if (r) { const k = r.dataset.retry; ord.legs.delete(k); if (k.startsWith('bus|')) ord.busAsk.add(k); ordPaint(); ordRun(); return; }
    const m = e.target.closest('[data-more]'); if (m) {
      const k = m.dataset.more, closing = ord.more.has(k), y0 = m.getBoundingClientRect().top;
      if (closing) ord.more.delete(k); else { ord.more.add(k); ord.moreY.set(k, y0); }
      ordUiSave(); ordPaint();
      // 접기: 펼치기 전 화면 그대로 돌아감 ([다른 길 ▾] 버튼이 펼칠 때 누른 그 자리에. 펼친 채 내려 봤어도)
      // 앱을 다시 켜서 펼칠 때 자리를 모르면 [접기] 누른 자리에 (펼치기는 아래로 늘어나서 그대로 둠)
      const nb = closing && [...ordList.querySelectorAll('[data-more]')].find(x => x.dataset.more === k);
      if (nb) {
        const want = Math.min(Math.max(ord.moreY.has(k) ? ord.moreY.get(k) : y0, 60), innerHeight - 60); ord.moreY.delete(k);
        let sc = nb.parentElement;
        while (sc && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
        (sc || document.scrollingElement).scrollTop += nb.getBoundingClientRect().top - want;
      }
      return;
    }
    const b = e.target.closest('[data-act]'), card = e.target.closest('.ord-card'); if (!b || !card) return;
    const i = ord.list.findIndex(x => x.id === card.dataset.id); if (i < 0) return;
    const o = ord.list[i];
    // 감추기·되살리기: 사이 대중교통이 앞뒤 남은 오더끼리 다시 이어짐 (새 구간은 [바로조회]로)
    if (b.dataset.act === 'hide' || b.dataset.act === 'show') o.hide = b.dataset.act === 'hide' ? 1 : 0;
    // ⇅ 출·도 바꾸기: 찾아 둔 위치도 같이 (시간만 새로)
    else if (b.dataset.act === 'swap') [o.from, o.to] = [o.to, o.from];
    else if (b.dataset.act === 'del') {
      if (!ordBlank(o)) {
        // 주소가 들어 있는 오더는 팝업으로 한 번 물어봄
        appAsk({ icon: '🗑️', danger: true, title: `오더 ${i + 1}을 지울까요?`, text: [ordShort(o.from.q), ordShort(o.to.q)].filter(Boolean).join(' → ') }).then(y => {
          const k = ord.list.indexOf(o); if (!y || k < 0) return;
          ord.list.splice(k, 1); ordEnsure(); ordSave(); ordPaint(); ordRun();
        });
        return;
      }
      ord.list.splice(i, 1); ordEnsure();
    }
    else { const j = b.dataset.act === 'up' ? i - 1 : i + 1; if (j < 0 || j >= ord.list.length) return; [ord.list[i], ord.list[j]] = [ord.list[j], ord.list[i]]; }
    ordSave(); ordPaint(); ordRun();
  });

  // =====================================================================
  // 화면 전환 · 시작
  // =====================================================================
  // 맨 위 메뉴 묶음: 휴게소(휴게소·충전소), 도로(정체·사고). 안쪽 화면은 그대로 food·ev, jam·inc
  const SUBS = { rest: [['food', '휴게소'], ['ev', '충전소']], road: [['jam', '정체'], ['inc', '사고']] };
  const groupOf = m => Object.keys(SUBS).find(g => SUBS[g].some(s => s[0] === m)) || m;
  // 묶음마다 마지막에 본 안쪽 화면 (처음엔 휴게소·정체, 앱을 켜 둔 동안만 기억)
  const subLast = { rest: 'food', road: 'jam' };
  // 도로 안쪽 버튼의 건수: 정체는 20분 넘게 늦어지는 경로 수(하행+상행), 사고는 경로 위 사고 수(겹치면 한 번). 모르면 null
  function roadCounts() {
    const out = { jam: null, inc: null }, list = incUsable();
    if (list) {
      const ids = new Set();
      for (const r of EV_ROUTES) for (const it of incForRoute(r, list)) if (it.abs === 'down' || it.abs === 'up' || it.abs === 'both') ids.add(it.e.id);
      out.inc = ids.size;
    }
    if (Object.keys(TR_CODES).some(jamData)) {
      let n = 0;
      for (const d of ['down', 'up']) for (const r of EV_ROUTES) { const x = jamForRoute(r, d); if (x.runs.length && Math.round(x.sum.delay) >= JAM_MIN_DELAY) n++; }
      out.jam = n;
    }
    return out;
  }
  // 날씨 탭(wx)과 지도 탭(map)은 같은 지도(map.js)를 씀. 날씨 탭 = 지도의 날씨 화면, 지도 탭 = [교통 | 도구]
  function mapOn() { return state.mode === 'map' || state.mode === 'wx'; }
  // 지도 탭 버튼. 지금 화면은 지도(map.js)가 알려 줌
  const MAP_VIEWS = [['traffic', '교통'], ['tool', '도구']];
  let mapView = null;
  // 지도 탭에서 마지막에 본 화면 (날씨 탭에 다녀와도 그대로). 앱을 다시 켜면 교통
  let mapTabView = 'traffic';
  function subSegPaint() {
    const g = groupOf(state.mode), el = $('#subSeg');
    el.hidden = !SUBS[g] && g !== 'map' && g !== 'cctv';
    $('#flwInfo').hidden = true; // 🧭 안내 줄은 뺌 (탭 옆 버튼만)
    // CCTV: [호남고속도로 | 순환도로 | 하행 | 상행]. 호남고속도로 = 광주영업소·산월·동림 등이 든 광주 CCTV 화면,
    // 순환도로 = 산월IC·서창IC·서광주역교차로·풍암IC (광주교통정보센터 영상). 처음(메인)은 모두 꺼짐
    if (g === 'cctv') {
      const hi = honamMenu(), ri = ringMenu();
      const on = !isMenuView() && !isHome() && route() ? cctvDir : hi >= 0 && state.view === 'm' + hi ? 'honam' : ri >= 0 && state.view === 'm' + ri ? 'ring' : '';
      el.innerHTML = (hi >= 0 ? [['honam', '호남고속도로']] : []).concat(ri >= 0 ? [['ring', '순환도로']] : [], [['down', '하행 <small>→광주</small>'], ['up', '상행 <small>광주→</small>']])
        .map(([d, l]) => `<button class="${on === d ? 'on' : ''}" data-cdir="${d}">${l}</button>`).join('');
      return;
    }
    if (g === 'map') {
      const now = mapView === 'tool' ? 'tool' : 'traffic';
      el.innerHTML = MAP_VIEWS.map(([v, l]) => `<button class="${now === v ? 'on' : ''}" data-mv="${v}">${l}</button>`).join('');
      return;
    }
    if (!SUBS[g]) { el.innerHTML = ''; return; }
    const c = g === 'road' ? roadCounts() : {};
    el.innerHTML = SUBS[g].map(([m, l]) => {
      const n = c[m];
      return `<button class="${state.mode === m ? 'on' : ''}${m === 'inc' && n ? ' hot' : ''}" data-sub="${m}">${l}${n == null ? '' : `<span class="n ${n ? '' : 'zero'}">${n}</span>`}</button>`;
    }).join('') + (g === 'rest' ? flwBtnHtml() : ''); // 휴게소·충전소: 옆에 🧭 따라가기
    flwInfoPaint();
  }
  $('#subSeg').addEventListener('click', e => {
    const cd = e.target.closest('[data-cdir]');
    if (cd) {
      const d = cd.dataset.cdir, cur = !isMenuView() && !isHome() ? route() : null;
      // 켜진 쪽을 다시 누르면 메인 화면으로
      if (cd.classList.contains('on')) { setView('home'); window.scrollTo(0, 0); return; }
      if (d === 'honam') { setView('m' + honamMenu()); window.scrollTo(0, 0); return; }
      if (d === 'ring') { setView('m' + ringMenu()); window.scrollTo(0, 0); return; }
      cctvDir = d; store.set('cctv.dir', d);
      // 보던 출발지 그대로 (메인에서 누르면 마지막에 본 출발지), 그 출발지의 마지막 경로
      const o = cur ? cur.from : ORIGINS.includes(store.str('cctv.org')) ? store.str('cctv.org') : ORIGINS[0];
      const id = EV_ROUTES.some(r => r.id === lastRoute[o] && r.from === o) ? lastRoute[o] : EV_ROUTES.find(r => r.from === o).id;
      setView('r:' + id); window.scrollTo(0, 0); return;
    }
    const v = e.target.closest('[data-mv]');
    if (v) {
      // 지도 탭 [교통 | 도구]. 지도가 아직 안 떴으면 아무것도 안 함 (처음엔 교통, 도구는 지도가 뜬 뒤에)
      if (window.MapView && window.MapView.view && window.MapView.view(v.dataset.mv)) mapTabView = v.dataset.mv;
      return;
    }
    if (e.target.closest('[data-flw]')) { flwToggle(); return; }
    const b = e.target.closest('[data-sub]'); if (b) { setMode(b.dataset.sub); window.scrollTo(0, 0); }
  });
  function setMode(m) {
    if (SUBS[m]) m = subLast[m]; // 묶음 버튼: 그 안에서 마지막에 본 화면으로
    if (SUBS[groupOf(m)]) subLast[groupOf(m)] = m;
    if (state.mode === m) { if (m === 'cctv') setView('home'); return; }
    const btns = $$('.mode');
    const before = btns.map(b => b.getBoundingClientRect());
    state.mode = m;
    render();
    histSync(); // 뒤로 가기 기록 맞추기
    // 버튼 순서는 그대로. 고른 버튼이 메뉴 줄 밖에 걸쳐 있으면 그만큼만 밀어서 보이게
    const row = $('#modes'), on = $('.mode.on');
    if (row && on) {
      const r = row.getBoundingClientRect(), o = on.getBoundingClientRect();
      if (o.left < r.left) row.scrollLeft -= r.left - o.left + 4;
      else if (o.right > r.right) row.scrollLeft += o.right - r.right + 4;
    }
    btns.forEach((b, i) => {
      const dx = before[i].left - b.getBoundingClientRect().left;
      if (b.animate) b.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  $('#modes').addEventListener('click', async e => {
    const b = e.target.closest('.mode'); if (!b) return;
    // 블박 녹화 중에 다른 메뉴를 누르면 먼저 물어봄
    if (state.mode === 'bb' && b.dataset.mode !== 'bb' && !(await bbLeaveOk())) return;
    // 위 메뉴의 날씨: 전국 지도부터 (메인 화면 날씨 카드로 들어올 때는 그 카드가 고른 지도 그대로)
    //   지도 ↔ 날씨를 오갈 때는 보던 화면(지역·확대·위치) 그대로
    if (b.dataset.mode === 'wx' && state.mode !== 'wx' && state.mode !== 'map' && !mapPendingRegion) mapPendingRegion = 'korea';
    // 지도 ↔ 날씨: 지도 탭에만 있는 '교통 | 도구' 줄 때문에 지도 칸이 위아래로 밀림 → 밀린 만큼 되돌려 보던 화면 그대로
    const mvBox = ['map', 'wx'].includes(state.mode) && ['map', 'wx'].includes(b.dataset.mode) && b.dataset.mode !== state.mode ? $('.mv') : null;
    const mvTop = mvBox ? mvBox.getBoundingClientRect().top : 0;
    setMode(b.dataset.mode);
    // 보던 자리를 기억해 두고, 지도 칸이 움직이면(조금 늦게 움직임) 그만큼 되돌림. 1.5초 동안 지켜봄
    if (mvBox && window.MapView && window.MapView.shift) {
      let last = mvTop, n = 0;
      const fix = () => {
        const t = mvBox.getBoundingClientRect().top;
        if (Math.abs(t - last) > 0.5) { window.MapView.shift(0, last - t); last = t; }
        if (++n < 90) requestAnimationFrame(fix);
      };
      requestAnimationFrame(fix);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      bbHidden(); // 블박: 지금 파일을 닫고 카메라 끔 (돌아오면 이어서 녹화)
      if (mag.on && mag.mode === 'cap') magClose(); // adb·OCR 사진 찍기 카메라도 끔 (원래 창으로)
      // 네비: 치다 만 주소·시각 칸도 저장되게 (칸에서 빠져나가면 저장됨)
      const ae = document.activeElement; if (ae && ae.tagName === 'INPUT' && $('#ordList').contains(ae)) ae.blur();
      stopFeed(); if (player.handle) { player.handle.destroy(); player.handle = null; }
      evStop(); evBgStop(); incStopPlayer(); jamStop(); mapSheetClose(); trafficStop(); cancel('route'); cancel('search');
      if (window.MapView && window.MapView.locStop) window.MapView.locStop(); // 앱을 내리면 위치 받기 끔
      return;
    }
    trafficTick(false); // 사고·정체: 돌아오면 바로 다시 받기 (3분 지났으면 새로)
    if (state.mode === 'bb') { bbOpen(); return; } // 블박: 카메라 다시 켜고, 녹화 중이었으면 새 파일로 이어서
    if (state.mode === 'ev') { evOpen(); return; }
    evBgKick(); // 전기차충전도 돌아오면 바로
    if (mapOn() && window.MapView && window.MapView.locStart) { window.MapView.locStart(); mapQuick(); wxLoad(mapRegion ? mapRegion.name : 'sudo'); wxSchedule(); } // 지도로 돌아오면 위치·날씨 다시
    if (state.mode === 'ord') { ordRun(); return; } // 오더: 돌아오면 오래된 자동차 시간만 새로
    if (state.mode === 'inc' || state.mode === 'jam' || mapOn() || state.mode === 'food') return;
    // 오래 열어둔 탭으로 돌아오면 목록 유효기간 확인
    const mem = state.index.ex;
    if (mem && Date.now() - mem.t > INDEX_TTL && !isMenuView() && !isHome()) renderRoute();
    if (player.cam) playOne(player.list, player.id); else observeFeed();
  });

  // 🗺 지도: 처음 열 때 그리는 코드(map.js)와 처음 볼 지도 자료(map-data-<지도>.js) 하나만 받고, 나머지 지도는 그 뒤에 하나씩 받음
  const MAP_VER = '1206-85'; // 지도 파일(map.js·map-data-*.js) 버전 (ev-city.js·rest-info.js는 1시간마다 새로 확인)
  let mapLoading = null;
  // ordered(async = false): 여러 파일을 동시에 받되, 실행은 넣은 순서대로. 처음 지도 열 때의 지도 자료 → map.js만 이렇게 함.
  // 나머지(다른 지역 지도·충전소 목록)는 받는 대로 각자 실행 (앞 파일이 멈춰도 뒤 파일이 실행을 기다리지 않게)
  const loadScript = (src, ordered = false) => { const s = document.createElement('script'); s.src = src; s.async = !ordered; s.dataset.map = '1';
    // 실패한 요소는 지움 (다시 받을 때 쌓이지 않게)
    const p = new Promise((ok, fail) => { s.onload = ok; s.onerror = () => { s.remove(); fail(new Error(src + '를 불러오지 못했어요')); }; }); document.head.appendChild(s); p.el = s; return p; };
  // 파일 하나를 시간 제한을 두고 받기. 시간이 지나도 그 다운로드는 계속 받는 중일 수 있어서,
  // 다시 부를 때 같은 파일을 또 요청하지 않고 받는 중인 것을 다시 기다림 (중복으로 두 번 받지 않게).
  // 두 번(약 50초) 기다려도 안 오면 멈춘 것으로 보고 옛 요소를 지운 뒤 새로 요청.
  // after: 받은 뒤 할 일 (다운로드마다 한 번. 시간 제한이 지난 뒤 늦게 와도 실행됨)
  let loadingFiles = {};
  function loadFileOnce(key, src, ordered, max, after) {
    let f = loadingFiles[key];
    if (f && f.waits >= 2) { f.el.remove(); f = null; }
    if (!f) {
      const p = loadScript(src, ordered), cur = { el: p.el, waits: 0, done: p.then(after) };
      const clear = () => { if (loadingFiles[key] === cur) delete loadingFiles[key]; };
      cur.done.then(clear, clear); // 끝나면(성공·실패) 기억에서 지움
      f = loadingFiles[key] = cur;
    }
    f.waits++;
    let t; const limit = new Promise((_, fail) => { t = setTimeout(() => fail(new Error(`${max / 1000}초 안에 받지 못했어요`)), max); });
    return Promise.race([f.done, limit]).finally(() => clearTimeout(t));
  }
  // 지도 파일 받기: 한 번만 (미리 받기와 지도 열기가 같은 요청을 씀).
  // 둘 다 받은 뒤 지도 자료(MAP_DATA)·지도 기능(MapView)이 실제로 생겼는지 확인 (받기는 됐는데 실행 중 오류가 나도 onload는 옴).
  // 실패하면 넣은 스크립트를 지우고 기억도 비워서, 다음에 지도를 열 때 처음부터 다시 받음
  // 30초 안에 준비되지 않으면 실패로 보고 다시 받을 수 있게 함 (통신이 아주 느릴 때 '불러오는 중'이 끝없이 남지 않게).
  // 시간이 지난 뒤 늦게 도착한 파일이 실행돼도 괜찮음: map.js는 지도 기능이 이미 있으면 다시 만들지 않고, 여기서는 '실제로 준비됐는지'만 봄
  const MAP_LOAD_MAX = 30000;
  let mapGen = 0;
  // 뒤에서 받는 순서: 전국을 먼저 (다른 지도로 날아갈 때 바닥에 까는 지도라서)
  const MAP_LAYERS = ['sudo', 'korea', 'gwangju', 'seoul', 'incheon', 'suwon'];
  const MAP_LAYER_MAX = 25000; // 지도 파일 하나당 시간 제한: 넘으면 실패로 보고 다음 파일로 (하나가 멈춰 뒤 파일이 모두 기다리지 않게)
  let mapLayerP = {}; // 지도별 자료 받기 (한 번만. 실패하면 지워서 다음에 다시)
  function loadMapLayer(n, ordered = false) {
    if (window.MAP_DATA && window.MAP_DATA[n]) return Promise.resolve();
    if (!mapLayerP[n]) {
      // 시간이 지난 뒤 늦게 도착해도 그 자료는 씀 (지도에 알려서 한가할 때 미리 그림)
      mapLayerP[n] = loadFileOnce('map-' + n, `map-data-${n}.js?v=${MAP_VER}`, ordered, MAP_LAYER_MAX, () => {
        if (!(window.MAP_DATA && window.MAP_DATA[n])) throw new Error('지도 자료가 비어 있어요');
        if (window.MapView && window.MapView.dataReady) window.MapView.dataReady(n);
      }).catch(e => { delete mapLayerP[n]; throw e; });
    }
    return mapLayerP[n];
  }
  // 나머지 지도 자료: 하나씩 차례로 (다른 정보 받기와 한꺼번에 몰리지 않게)
  function loadMapRest() { MAP_LAYERS.reduce((p, n) => p.then(() => loadMapLayer(n).catch(() => {})), Promise.resolve()); }
  function loadMapFiles(first = 'sudo') {
    if (!mapLoading) {
      window.MAP_VER = MAP_VER; // 버전을 붙여서 부름: map.js를 고쳐 올리면 이 숫자도 바꿔야 휴대폰·설치 앱이 예전 파일을 쓰지 않음
      const gen = ++mapGen;
      const both = Promise.allSettled([loadMapLayer(first, true), loadScript(`map.js?v=${MAP_VER}`, true)]); // 이 둘만 순서대로 (map.js가 실행될 때 지도 자료가 있어야 함)
      let lateT; const late = new Promise(ok => { lateT = setTimeout(() => ok('timeout'), MAP_LOAD_MAX); });
      mapLoading = Promise.race([both, late]).then(res => {
        clearTimeout(lateT); // 먼저 끝났으면 시간 제한 타이머는 치움
        if (window.MAP_DATA && window.MapView) { loadMapRest(); return; } // 준비됨 → 나머지 지도는 뒤에서
        if (gen === mapGen) { $$('script[data-map]').forEach(s => s.remove()); delete window.MapView; delete window.MAP_DATA; mapLayerP = {}; loadingFiles = {}; mapLoading = null; } // 처음부터 다시 받게 정리
        if (res === 'timeout') throw new Error('30초 안에 받지 못했어요');
        const bad = res.find(x => x.status === 'rejected');
        throw new Error(bad ? bad.reason.message : '지도를 준비하지 못했어요');
      });
    }
    return mapLoading;
  }
  // 앱을 켜고 4초 뒤 한가할 때 지도 파일을 미리 받아 둠 → 지도 버튼을 누르면 바로 열림 (데이터 절약 모드면 하지 않음)
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 1)))(() => {
    if (!(navigator.connection && navigator.connection.saveData) && navigator.onLine !== false) loadMapFiles().catch(() => {});
  }, { timeout: 6000 }), 4000);
  // ---------- 지도: 경로 위 CCTV 아이콘 + IC·JC나 아이콘을 누르면 아래 창에서 영상 ----------
  let mapCamList = null;
  function mapCams() { // 앱 경로(광주까지 전체)에서 약 600m 안의 고속도로 CCTV. CCTV 목록이 온 뒤 한 번만 계산
    if (mapCamList) return mapCamList;
    const all = indexList('ex'); if (!all) return null;
    const paths = [], seen = new Set();
    for (const r of EV_ROUTES) for (const s of r.segs) {
      if (seen.has(s.path)) continue; seen.add(s.path);
      const ys = s.path.map(p => p[0]), xs = s.path.map(p => p[1]);
      paths.push({ path: s.path, x0: Math.min(...xs) - 0.01, x1: Math.max(...xs) + 0.01, y0: Math.min(...ys) - 0.01, y1: Math.max(...ys) + 0.01 });
    }
    mapCamList = all.filter(c => paths.some(p => c.x >= p.x0 && c.x <= p.x1 && c.y >= p.y0 && c.y <= p.y1 && placeOnPath(p.path, c).d < 0.006))
      .map(c => ({ id: c.id, n: splitName(c.name).place, lat: c.y, lng: c.x }));
    return mapCamList;
  }
  // 지도 CCTV 아이콘: 경로 위 고속도로 CCTV + 제2순환도로 나들목 CCTV 11곳(광주교통정보센터) + 즐겨찾기한 CCTV 모두
  // 순환도로 CCTV는 이름으로 고름 (선에서 가까운 것으로 고르면 옆 교차로 CCTV까지 섞임). 값: 지도에 쓸 짧은 이름
  const GJ_MAP_CAMS = { '산월IC': '산월IC', '무진대로(유덕교~유덕IC)': '유덕IC', '서창IC': '서창IC', '서광주역교차로': '서광주역교차로', '풍암IC': '풍암IC',
    '송암고가IC': '송암고가IC', '효덕IC': '효덕IC', '용산IC': '용산IC', '소태IC': '소태IC', '학운IC': '학운IC', '두암IC': '두암IC' };
  let gjRingCams = null, gjMapAsk = false;
  function mapCamsAll() {
    const base = mapCams(); if (!base) return null;
    const out = base.slice(), ids = new Set(out.map(c => c.id));
    const add = (c, n) => { if (ids.has(c.id)) return; ids.add(c.id); out.push({ id: c.id, n: n || splitName(c.name).place, lat: c.y, lng: c.x }); };
    const gj = indexList('gj');
    if (gj) {
      if (!gjRingCams) gjRingCams = gj.filter(c => GJ_MAP_CAMS[splitName(c.name).place]);
      gjRingCams.forEach(c => add(c, GJ_MAP_CAMS[splitName(c.name).place]));
    } else if (!gjMapAsk) { gjMapAsk = true; loadIndex('gj').then(() => mapCamsPaint(), () => {}); } // 목록이 오면(휴대폰에 저장된 것 포함) 아이콘 다시
    // forEach(add)로 넘기면 순번(0,1,2…)이 이름 자리(n)로 들어가 두 번째 즐겨찾기부터 이름이 '1','2'가 됐음 → 하나씩 넘김
    state.stars.forEach(c => add(c));
    // 즐겨찾기한 CCTV는 표시(fav): 지도에서 다른 CCTV보다 먼저 자리를 잡아 이름까지 나오게 (원래 목록은 그대로 두고 복사본에 표시)
    const favIds = new Set(state.stars.map(s => s.id));
    return out.map(c => favIds.has(c.id) ? Object.assign({}, c, { fav: true }) : c);
  }
  // 지도 CCTV 아이콘 다시 그리기 (순환도로 CCTV 목록이 왔을 때, 즐겨찾기를 바꿨을 때)
  function mapCamsPaint() { gjRingCams = null; if (window.MapView && window.MapView.cams) window.MapView.cams(); }
  // 지도에서 누른 CCTV 찾기: 고속도로·광주 시내·국도 목록, 없으면 즐겨찾기에 저장한 것
  function camById(id) {
    for (const t of ['ex', 'gj', 'its']) { const c = (indexList(t) || []).find(x => x.id === id); if (c) return c; }
    return state.stars.find(s => s.id === id) || null;
  }
  const mapSheet = { el: null, handle: null, list: [] };
  function mapSheetClose(keepHist) { // keepHist === true: 뒤로 가기로 닫혔거나 곧 다른 창을 열 것이라 기록은 그대로 둠
    const had = !!mapSheet.el;
    if (mapSheet.handle) { mapSheet.handle.destroy(); mapSheet.handle = null; }
    if (mapSheet.el) { mapSheet.el.remove(); mapSheet.el = null; }
    mapSheet.wx = null; mapSheet.rest = null; mapSheet.playing = null; mapSheet.brf = false; mapSheet.snd = false; mapSheet.me = false; mapSheet.rdr = false; mapSheet.rdrBack = null;
    if (had && keepHist !== true) histOverlayClosed();
  }
  const camsNear = (lat, lng, maxM, n) => (indexList('ex') || []).map(c => ({ c, m: meters({ x: lng, y: lat }, c) })).filter(x => x.m <= maxM).sort((a, b) => a.m - b.m).slice(0, n);
  function mapSheetPlay(id) {
    const x = mapSheet.list.find(x => x.c.id === id); if (!x || !mapSheet.el) return;
    if (mapSheet.handle) { mapSheet.handle.destroy(); mapSheet.handle = null; }
    const cam = x.c, box = $('.ms-screen', mapSheet.el);
    box.innerHTML = `<div class="screen"><video muted playsinline preload="none"></video><div class="msg">연결 중…</div>
      <div class="ov tl"><span class="pill"><span class="live st-connecting">연결 중</span><span class="sep">·</span><span class="place">${esc(splitName(cam.name).place)}</span></span></div>
      <div class="ov tr"><button class="obtn flip" data-flipbtn title="좌우 반전">↔</button><button class="obtn" data-fs title="크게 보기">⛶</button></div><div class="ov bl">${esc(splitName(cam.name).road)}</div></div>`;
    mapSheet.handle = playInto($('.screen', box), cam);
    mapSheet.playing = id;
    $$('[data-mscam]', mapSheet.el).forEach(b => b.classList.toggle('on', b.dataset.mscam === id));
    mapSheetStars();
  }
  // CCTV 창 ☆: 재생 중인 CCTV를 CCTV 즐겨찾기에 넣고 뺌. 목록에서 즐겨찾기한 CCTV는 이름 앞에 ★
  function mapSheetStars() {
    const el = mapSheet.el; if (!el) return;
    const st = $('[data-msstar]', el); if (st) { const on = !!mapSheet.playing && isStar(mapSheet.playing); st.classList.toggle('on', on); st.textContent = on ? '★' : '☆'; st.title = on ? '즐겨찾기에서 빼기' : '즐겨찾기에 추가'; }
    $$('[data-mscam]', el).forEach(b => { const f = $('.fs', b); if (f) f.textContent = isStar(b.dataset.mscam) ? '★ ' : ''; });
  }
  let mapToastT = 0;
  function mapToast(msg) {
    let t = $('#mapBox .map-toast');
    if (!t) { t = document.createElement('div'); t.className = 'map-toast hide'; $('#mapBox').appendChild(t); }
    t.textContent = msg; void t.offsetWidth; t.classList.remove('hide');
    clearTimeout(mapToastT); mapToastT = setTimeout(() => t.classList.add('hide'), 2200);
  }
  const favToast = on => mapToast(on ? '⭐ 즐겨찾기에 추가했어요' : '즐겨찾기에서 뺐어요');

  // =====================================================================
  // 📤 내 위치 보내기 (지도 도구 화면): 확인 창 → [카카오톡으로 보내기] → 카톡 위치 카드
  //   카드: 제목(시각) + 고속도로 줄 + 주소 + 안내, 버튼 '정확 위치'(우리 앱 주소 ?pin= → 카카오맵 앱, 없으면 웹 지도) + '위치 보기'(카카오가 주소로 찾음)
  //   카톡은 누른 손가락으로 바로 열어야 해서(휴대폰 브라우저 규칙) 위치·주소를 다 받은 뒤 한 번 더 누르게 함
  //   위치는 저장하지 않음. 주소 바꾸기에만 카카오로 좌표를 보냄
  // =====================================================================
  const KSHARE_SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js';
  let kShareP = null;
  function kShareSdk() {
    if (window.Kakao && window.Kakao.Share) { try { if (!Kakao.isInitialized()) Kakao.init(KAKAO_JS_KEY); } catch {} return Promise.resolve(window.Kakao); }
    if (!kShareP) kShareP = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = KSHARE_SDK; s.crossOrigin = 'anonymous';
      s.onload = () => { try { if (!Kakao.isInitialized()) Kakao.init(KAKAO_JS_KEY); ok(window.Kakao); } catch (e) { kShareP = null; no(e); } };
      s.onerror = () => { kShareP = null; s.remove(); no(new Error('카카오톡 공유를 불러오지 못했어요')); };
      document.head.appendChild(s);
    });
    return kShareP;
  }
  // 좌표 → 주소 (도로명이 있으면 도로명, 없으면 지번)
  async function sendAddr(lat, lng) {
    const { r, j } = await fetchJson(`https://dapi.kakao.com/v2/local/geo/coord2address.json?x=${lng}&y=${lat}`, { headers: { Authorization: 'KakaoAK ' + ordKey('kakao') } }, 8000);
    if (!r.ok) throw new Error(r.status === 401 ? '카카오 REST API 키가 맞지 않아요' : `카카오 주소 오류 ${r.status}`);
    const d = j && j.documents && j.documents[0]; if (!d) return null;
    const road = d.road_address && d.road_address.address_name, jib = d.address && d.address.address_name;
    return { road: road || '', jib: jib || '', main: road || jib || '' };
  }
  // 고속도로 위인지: 노선 모양(ROAD_LINES)에서 350m 안이면 그 노선. 달리는 중(초속 5m 넘게)이면 진행 방향으로 하행·상행
  //   하행 = 서울에서 멀어지는 쪽 (영동·서해안 등 모든 노선에 같은 규칙). IC·JC·휴게소(TR_MARKS)로 '○○IC 지나 3.2km · 다음 ○○IC 4.1km'
  const SEOUL = [37.5665, 126.978];
  const roadKo = r => r === '호남지선' ? '호남고속도로 지선' : r + '고속도로';
  // 노선 위 가장 가까운 곳 (placeOnPath와 같은 단위). 다만 노선 양 끝 너머로 늘이지 않음
  //   (placeOnPath는 끝 구간을 무한히 늘여 계산해서, 노선이 끝난 먼 곳도 '노선 위'로 잡힘)
  function sendOnPath(path, c) {
    const qx = c.x * KX, qy = c.y; let best = null, cum = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const ax = path[i][1] * KX, ay = path[i][0], bx = path[i + 1][1] * KX, by = path[i + 1][0];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
      const t = Math.max(0, Math.min(1, ((qx - ax) * dx + (qy - ay) * dy) / (len * len)));
      const d = Math.hypot(qx - (ax + t * dx), qy - (ay + t * dy));
      if (!best || d < best.d) best = { d, along: cum + t * len };
      cum += len;
    }
    return best;
  }
  function sendRoad(p) {
    const c = { x: p.lng, y: p.lat };
    let best = null;
    for (const [road, path] of Object.entries(ROAD_LINES)) { if (!path || path.length < 2) continue; const o = sendOnPath(path, c); if (!best || o.d < best.d) best = { road, path, d: o.d, along: o.along }; }
    if (!best || best.d * 111 > 0.35) return null;
    const path = best.path, n = path.length;
    // 진행 방향: 휴대폰이 준 방향(heading)과 가장 가까운 점 앞뒤로 잇는 선의 방향을 비교 → 점 번호가 늘어나는 쪽(+1)인지
    let s = 0;
    if (p.speed >= 5 && p.heading != null && !isNaN(p.heading)) {
      let i = 0, dm = Infinity; path.forEach(([y, x], k) => { const dd = (y - p.lat) ** 2 + ((x - p.lng) * KX) ** 2; if (dd < dm) { dm = dd; i = k; } });
      const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)];
      const brg = (Math.atan2((b[1] - a[1]) * KX, b[0] - a[0]) * 180 / Math.PI + 360) % 360;
      const diff = Math.abs(((p.heading - brg) % 360 + 540) % 360 - 180);
      s = diff < 90 ? 1 : -1;
    }
    const dS = q => Math.hypot(q[0] - SEOUL[0], (q[1] - SEOUL[1]) * KX);
    const downSign = dS(path[n - 1]) > dS(path[0]) ? 1 : -1; // 점 번호가 늘어나는 쪽이 서울에서 멀어지면 하행
    // IC·JC·휴게소: 노선에서 1km 안 표시만, 같은 이름(진출입로마다 여러 점)은 평균 자리로
    const by = new Map();
    for (const [name, y, x] of TR_MARKS) {
      const o = sendOnPath(path, { x, y }); if (o.d * 111 > 1) continue;
      const g = by.get(name) || { name, sum: 0, cnt: 0 }; g.sum += o.along; g.cnt++; by.set(name, g);
    }
    const marks = [...by.values()].map(g => ({ name: g.name, km: (g.sum / g.cnt - best.along) * 111 }));
    const km = v => `${Math.abs(v) < 10 ? Math.abs(v).toFixed(1) : Math.round(Math.abs(v))}km`;
    const near = marks.filter(m => Math.abs(m.km) < 0.5).sort((a, b) => Math.abs(a.km) - Math.abs(b.km))[0];
    const head = `${roadKo(best.road)}${s ? (s === downSign ? ' 하행' : ' 상행') : ''}`;
    let where = '';
    if (near) where = `${near.name} 부근`;
    else if (s) {
      const back = marks.filter(m => m.km * s < 0).sort((a, b) => Math.abs(a.km) - Math.abs(b.km))[0];
      const next = marks.filter(m => m.km * s > 0).sort((a, b) => Math.abs(a.km) - Math.abs(b.km))[0];
      where = [back ? `${back.name} 지나 ${km(back.km)}` : '', next ? `다음 ${next.name} ${km(next.km)}` : ''].filter(Boolean).join(' · ');
    } else {
      const a = marks.filter(m => m.km < 0).sort((x, y) => y.km - x.km)[0], b = marks.filter(m => m.km > 0).sort((x, y) => x.km - y.km)[0];
      const c0 = [a, b].filter(Boolean).sort((x, y) => Math.abs(x.km) - Math.abs(y.km))[0];
      where = a && b ? `${a.name}와 ${b.name} 사이 (${c0.name}에서 ${km(c0.km)})` : c0 ? `${c0.name}에서 ${km(c0.km)}` : '';
    }
    return { road: best.road, line: [head, where].filter(Boolean).join(' · ') };
  }
  // 카톡 카드 버튼: 카카오가 [우리 버튼 | 위치 보기] 순서로 붙임. 우리 버튼 = GPS 좌표 그대로 찍은 핀
  //   위치 보기는 주소로 찾아서 고속도로 위에서는 떨어질 수 있어 설명 끝에 안내 한 줄
  const SND_BTN = '정확 위치', SND_TIP = '※ 고속도로는 정확 위치가 더 정확해요.';
  // ?pin= 주소 (카톡 카드 '정확 위치'). 맨 위 스크립트가 카카오맵 앱으로 엶 (안 열리면 웹 지도)
  const pinUrl = (lat, lng) => `${location.origin}${location.pathname}?pin=${lat.toFixed(5)},${lng.toFixed(5)}`;
  const snd = { p: null, addr: null, road: null, err: '', run: 0 };
  function sendText() {
    const p = snd.p; if (!p) return '';
    return [`📍 지금 제 위치 (${hhmm(p.t)})`, snd.road && snd.road.line, snd.addr && snd.addr.main, `지도: https://map.kakao.com/link/map/${encodeURIComponent('보낸 위치')},${p.lat.toFixed(5)},${p.lng.toFixed(5)}`].filter(Boolean).join('\n');
  }
  function sendHtml() {
    const p = snd.p, ready = snd.addr !== undefined;
    return `<div class="ms-head"><b>📤 내 위치 보내기</b><button class="ms-x" title="닫기">✕</button></div>
      <div class="snd-body">
        <div class="snd-card">
          <div class="snd-img"><img src="share-pin.png" alt="카톡 카드 그림" onerror="this.parentNode.classList.add('miss')"><span class="snd-imgmiss">⚠ 카드 그림(share-pin.png)을 찾지 못했어요. GitHub에 index.html과 같은 폴더로 올렸는지 확인해 주세요. 그림 없이도 보낼 수는 있어요.</span></div>
          <div class="snd-t">📍 지금 제 위치 (${hhmm(p.t)})</div>
          ${snd.road ? `<div class="snd-road">🛣 ${esc(snd.road.line)}</div>` : ''}
          <div class="snd-addr">${!ready ? '주소 찾는 중…' : snd.addr ? esc(snd.addr.main) : `⚠ 주소를 찾지 못했어요${snd.err ? ` (${esc(snd.err)})` : ''} · 좌표로 보내요`}</div>
          <div class="snd-tip">${esc(SND_TIP)}</div>
          <div class="snd-btns"><span>${esc(SND_BTN)}</span>${snd.addr && snd.addr.main ? '<span>위치 보기</span>' : ''}</div></div>
        <div class="snd-acc">↑ 카톡으로 가는 카드 모양 · GPS 정확도 약 ${p.acc < 1000 ? Math.round(p.acc) + 'm' : (p.acc / 1000).toFixed(1) + 'km'}${p.acc > 200 ? ' · ⚠ 오차가 커요. 하늘이 트인 곳에서 다시 눌러 보세요' : ''}</div>
        <button class="snd-go" data-sgo ${ready ? '' : 'disabled'}>💬 카카오톡으로 보내기</button>
        <button class="snd-copy" data-scopy ${ready ? '' : 'disabled'}>📋 글로 복사 (문자 등에 붙여 넣기)</button>
        <div class="snd-note">카카오톡이 열리면 받을 친구나 채팅방을 고르세요. 위치는 앱에 저장하지 않아요.</div>
      </div>`;
  }
  function sendPaint() { if (mapSheet.snd && mapSheet.el) mapSheet.el.innerHTML = sendHtml(); }
  // map.js 📤 버튼 → 위치를 받은 뒤 여기로
  function sendMeOpen(p) {
    mapSheetClose(true);
    const run = ++snd.run;
    snd.p = p; snd.addr = undefined; snd.err = ''; snd.road = sendRoad(p);
    const el = document.createElement('div'); el.className = 'map-sheet snd-sheet';
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.snd = true; histOverlay();
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-sgo]')) { sendKakao(); return; }
      if (e.target.closest('[data-scopy]')) {
        const t = sendText();
        (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => mapToast('복사했어요. 문자나 카톡에 붙여 넣으세요'), () => mapToast('복사하지 못했어요'));
      }
    });
    sendPaint();
    kShareSdk().catch(() => {}); // 미리 받아 둠 (보내기 버튼을 누를 때 바로 열리게)
    sendAddr(p.lat, p.lng).then(a => { if (run === snd.run) { snd.addr = a; sendPaint(); } }, e => { if (run === snd.run) { snd.addr = null; snd.err = e.message; sendPaint(); } });
  }
  // 💬 카카오톡으로 보내기: 위치 카드 (주소가 없으면 일반 카드로 좌표·지도 링크)
  function sendKakao() {
    const p = snd.p; if (!p) return;
    const K = window.Kakao;
    if (!K || !K.Share) { mapToast('카카오톡 공유를 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요'); kShareSdk().catch(e => mapToast('⚠ ' + e.message)); return; }
    const url = pinUrl(p.lat, p.lng), link = { mobileWebUrl: url, webUrl: url };
    const title = `📍 지금 제 위치 (${hhmm(p.t)})`;
    const desc = [snd.road && snd.road.line, (snd.addr && snd.addr.main) || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`, SND_TIP].filter(Boolean).join('\n');
    const imageUrl = new URL('share-pin.png', location.href).href;
    try {
      if (snd.addr && snd.addr.main) {
        K.Share.sendDefault({ objectType: 'location', address: snd.addr.main, addressTitle: '보낸 위치', content: { title, description: desc, imageUrl, imageWidth: 800, imageHeight: 400, link }, buttons: [{ title: SND_BTN, link }] });
      } else {
        K.Share.sendDefault({ objectType: 'feed', content: { title, description: desc, imageUrl, imageWidth: 800, imageHeight: 400, link }, buttons: [{ title: SND_BTN, link }] });
      }
    } catch (e) { mapToast('⚠ 카카오톡을 열지 못했어요: ' + (e.message || e)); }
  }
  // =====================================================================
  // 🔵 내 위치 카드 (지도의 파란 점을 누르면): 시각·정확도 + 고속도로 줄 + 주소 + 좌표
  //   [주소 복사] [좌표 복사] [📤 위치 보내기 (카톡)] — 보내기는 도구 화면 📤 위치 보내기와 같음 (GPS 새로 받아 보내기 창)
  //   주소는 누를 때 카카오에 한 번 물어봄. 같은 자리(약 10m 안)면 앞서 받은 주소를 그대로 씀
  // =====================================================================
  const meCard = { p: null, addr: undefined, err: '', road: null, run: 0, key: '', cache: null };
  const meCoord = p => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
  const accText = a => a < 1000 ? `±${Math.round(a)}m` : `±${(a / 1000).toFixed(1)}km`;
  function meCardHtml() {
    const p = meCard.p, a = meCard.addr;
    return `<div class="ms-head"><b>🔵 내 위치 <small>· ${hhmm(p.t)} · 정확도 ${accText(p.acc)}</small></b><button class="ms-x" title="닫기">✕</button></div>
      <div class="me-body">
        ${meCard.road ? `<div class="snd-road">🛣 ${esc(meCard.road.line)}</div>` : ''}
        <div class="me-addr">${a === undefined ? '주소 찾는 중…' : a ? esc(a.main) + (a.road && a.jib ? `<small>지번 ${esc(a.jib)}</small>` : '') : `⚠ 주소를 찾지 못했어요${meCard.err ? ` (${esc(meCard.err)})` : ''}`}</div>
        <div class="me-xy">${meCoord(p)}</div>
        <div class="me-btns"><button class="snd-copy" data-mecopy="addr" ${a === undefined ? 'disabled' : ''}>📋 주소 복사</button><button class="snd-copy" data-mecopy="xy">📋 좌표 복사</button></div>
        <button class="snd-go" data-mesend>📤 위치 보내기 (카톡)</button>
      </div>`;
  }
  function meCardPaint() { if (mapSheet.me && mapSheet.el) mapSheet.el.innerHTML = meCardHtml(); }
  function meCardCopy(t, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => mapToast(msg), () => mapToast('복사하지 못했어요'));
  }
  function mapOnMe(p) {
    mapSheetClose(true);
    const run = ++meCard.run;
    meCard.p = p; meCard.road = sendRoad(p); meCard.err = '';
    // 약 10m 안에서 다시 누르면 주소를 또 묻지 않음
    const key = `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
    meCard.addr = meCard.key === key ? meCard.cache : undefined;
    const el = document.createElement('div'); el.className = 'map-sheet me-sheet';
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.me = true; histOverlay();
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-mesend]')) { if (window.MapView && window.MapView.sendMe) window.MapView.sendMe(); return; }
      const c = e.target.closest('[data-mecopy]'); if (!c) return;
      const a = meCard.addr, xy = meCoord(meCard.p);
      if (c.dataset.mecopy === 'xy') meCardCopy(xy, '좌표를 복사했어요');
      else if (a && a.main) meCardCopy(a.main, '주소를 복사했어요');
      else meCardCopy(xy, '주소가 없어 좌표를 복사했어요');
    });
    meCardPaint();
    if (meCard.addr !== undefined) return;
    sendAddr(p.lat, p.lng).then(a => { if (run !== meCard.run) return; meCard.addr = a; meCard.key = key; meCard.cache = a; meCardPaint(); },
      e => { if (run !== meCard.run) return; meCard.addr = null; meCard.err = e.message; meCardPaint(); });
  }
  function mapSheetOpen(title, list, none, info = '') { // info: 제목 아래에 넣을 안내 (사고 내용 등, 이미 안전하게 만든 HTML)
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet';
    el.innerHTML = `<div class="ms-head"><b>${esc(title)}</b>${list.length ? '<button class="ms-star" data-msstar>☆</button>' : ''}<button class="ms-x" title="닫기">✕</button></div>` + info
      + (list.length ? `<div class="ms-screen"></div><div class="ms-list">${list.map(x => `<button data-mscam="${esc(x.c.id)}"><span><span class="fs"></span>${esc(splitName(x.c.name).place)}</span><small>${esc(roadName(splitName(x.c.name).road || (x.c.type === 'its' ? '국도' : '고속도로')))} · ${x.m < 50 ? '여기' : fmtDist(x.m)}</small></button>`).join('')}</div>`
        : `<div class="ms-none">${esc(none || 'CCTV가 없어요')}</div>`);
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-msstar]')) {
        const x = mapSheet.list.find(x => x.c.id === mapSheet.playing); if (!x) return;
        toggleStar(x.c); mapSheetStars(); favToast(isStar(x.c.id)); return;
      }
      const b = e.target.closest('[data-mscam]'); if (b && !b.classList.contains('on')) mapSheetPlay(b.dataset.mscam);
    });
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = list; histOverlay();
    if (list.length) mapSheetPlay(list[0].c.id);
  }
  function mapOnCam(id) { // CCTV 아이콘: 그 영상 + 가까운 CCTV 2개 (5km 안, 같은 종류: 고속도로끼리·광주 시내끼리)
    const cam = camById(id); if (!cam) return;
    const pool = cam.type === 'gj' ? (indexList('gj') || []) : cam.type === 'ex' ? null : [];
    const near = pool ? pool.map(c => ({ c, m: meters({ x: cam.x, y: cam.y }, c) })).filter(x => x.m <= 5000).sort((a, b) => a.m - b.m) : camsNear(cam.y, cam.x, 5000, 4);
    mapSheetOpen(splitName(cam.name).place, [{ c: cam, m: 0 }, ...near.filter(x => x.c.id !== id).slice(0, 2)], '', cam.type === 'gj' ? `<div class="ms-info src">영상: ${GJ_SRC}</div>` : '');
  }
  function mapOnIc(name, lat, lng) { // IC·JC: 3km 안 CCTV 3개, 가까운 순
    if (!indexList('ex')) { loadIndex('ex').then(() => { if (mapOn()) mapOnIc(name, lat, lng); }).catch(() => {}); return; }
    mapSheetOpen(`${name} 근처 CCTV`, camsNear(lat, lng, 3000, 3), '3km 안에 고속도로 CCTV가 없어요');
  }
  // ---------- 지도: 경로 위 사고 마크 (하행/상행 따로) ----------
  // 사고 화면과 같은 자료·같은 방향 판단(사고가 난 링크의 진행 방향). 교통사고만 빨간 마크 (고장·장애물·기상·재난은 지도에 표시 안 함).
  // 방향을 모르는 사고('both')는 양쪽에 다 보임. jam: 사고 난 링크가 정체·서행 중 (마크가 깜빡임)
  const mapIncCache = { key: '', items: new Map() };
  function incOnJam(e) {
    const g = e.linkId && TR_LINKS.get(e.linkId); if (!g || !jamData(g.road)) return false;
    const it = jam.roads[g.road].items.find(x => x.id === e.linkId);
    return !!it && it.speed > 0 && it.speed < MAP_SPEED.slow;
  }
  function mapIncidents(dir) {
    const list = incUsable(); if (!list) return [];
    const key = `${inc.okAt}|${list.length}`;
    if (mapIncCache.key !== key) { // 사고 목록이 바뀔 때만 경로에 맞춰 봄
      const m = new Map();
      for (const r of EV_ROUTES) for (const it of incForRoute(r, list)) if (it.e.kind === 'acc' && !m.has(it.e.id)) m.set(it.e.id, it); // 지도에는 교통사고만 (고장·장애물은 사고 화면에서)
      mapIncCache.key = key; mapIncCache.items = m;
    }
    return [...mapIncCache.items.values()].filter(it => it.abs === dir || it.abs === 'both')
      .map(it => ({ id: it.e.id, kind: it.e.kind, lat: it.e.y, lng: it.e.x, jam: incOnJam(it.e) }));
  }
  function mapOnInc(id) { // 사고 마크: 사고 내용 + 가장 가까운 CCTV(같은 노선 먼저) 영상, 근처 CCTV 2개 더
    const it = mapIncCache.items.get(id); if (!it) return;
    const e = it.e, acc = e.kind === 'acc';
    const kindName = acc ? '교통사고' : e.detail || '고장·장애물', dirName = it.abs === 'up' ? '상행' : it.abs === 'down' ? '하행' : '방향 정보 없음';
    const lines = [[it.where, dirName, e.lanes, e.block].filter(Boolean).join(' · '), e.msg,
      `발생 ${fmtTime(e.start) || '-'}${ymdToMs(e.start) ? ' · ' + sinceText(ymdToMs(e.start)) : ''}`].filter(Boolean);
    const info = `<div class="ms-info ${acc ? 'acc' : 'brk'}">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>`;
    const title = `${acc ? '⚠' : '🔧'} ${roadName(it.road)} ${kindName}`;
    const open = () => {
      const near = nearestCam(e), cams = near ? [{ c: near.c, m: near.m }] : [];
      for (const x of camsNear(e.y, e.x, 5000, 5)) if (cams.length < 3 && !cams.some(q => q.c.id === x.c.id)) cams.push(x);
      mapSheetOpen(title, cams, '5km 안에 고속도로 CCTV가 없어요', info);
    };
    if (indexList('ex')) return open();
    // CCTV 목록이 아직 없으면: 사고 내용부터 바로 보여 주고, 목록을 받으면 영상을 채움. 받지 못해도 사고 내용은 그대로
    mapSheetOpen(title, [], 'CCTV 불러오는 중…', info);
    const el = mapSheet.el;
    loadIndex('ex').then(() => { if (mapSheet.el === el && mapOn()) open(); },
      () => { const n = mapSheet.el === el && $('.ms-none', el); if (n) n.textContent = 'CCTV를 불러오지 못했어요'; });
  }
  // ---------- 지도: 경로 위 휴게소·졸음쉼터 (하행/상행 따로) ----------
  // 노드에 붙은 링크(시작→끝)가 같은 노선 경로선 위에서 광주 쪽으로 가면 하행 (정체 색칠과 같은 방법). 같은 이름·방향은 2km 안이면 한 곳으로
  let mapRestList = null;
  function mapRests() {
    if (mapRestList) return mapRestList;
    const segs = new Map(); // 노선 → 경로 구간들 (같은 구간은 한 번만)
    for (const r of EV_ROUTES) for (const s of r.segs) { const a = segs.get(s.road) || []; if (!a.includes(s)) a.push(s); segs.set(s.road, a); }
    const pts = [];
    for (const row of REST_NODES.split(';')) {
      const [kind, name, la, ln, lk] = row.split(','), lat = la / 1e5, lng = ln / 1e5, dirs = new Set();
      let road = '';
      for (const l of (lk || '').split('/')) {
        const [ri, fy, fx, ty, tx] = l.split(':').map(Number), rd = TR_ROADS[ri], g = { fy: fy / 1e5, fx: fx / 1e5, ty: ty / 1e5, tx: tx / 1e5 };
        for (const s of segs.get(rd) || []) {
          const p = placeOnPath(s.path, { x: lng, y: lat });
          if (p.d > 0.02 || p.along < -EDGE || p.along > p.total + EDGE) continue; // 경로선 약 2km 안
          dirs.add(linkDir(s, g)); road = road || rd;
        }
      }
      // 화면 이름: "입장거봉포도(서울방향)휴게소" → "입장거봉포도", "오가졸음쉼터익산방향" → "오가" (휴게소·쉼터는 아이콘으로 구분)
      const base = name.replace(/[(（][^)）]*[)）]/g, '').replace(/[가-힣]+방향$/, '');
      const label = base.replace(/(졸음쉼터|휴게소)$/, '');
      for (const d of dirs) pts.push({ kind, base, name: label, lat, lng, dir: d, road });
    }
    const out = [];
    for (const p of pts) {
      const o = out.find(o => o.base === p.base && o.dir === p.dir && sq([o.lat, o.lng], [p.lat, p.lng]) < 0.02 ** 2);
      if (o) { o.n++; o.sl += p.lat; o.sn += p.lng; o.lat = o.sl / o.n; o.lng = o.sn / o.n; } else out.push({ ...p, n: 1, sl: p.lat, sn: p.lng });
    }
    out.forEach((o, i) => { o.id = o.kind + i; });
    return mapRestList = out;
  }
  // 이 휴게소의 전기차 충전 카드 (충전 화면과 같은 묶음, 같은 방향 2km 안). 20초 동안 다시 계산하지 않음
  const mapEvCache = { t: 0, cards: null };
  function mapEvCards() {
    if (mapEvCache.cards && Date.now() - mapEvCache.t < 20000) return mapEvCache.cards;
    const m = new Map();
    for (const r of EV_ROUTES) for (const d of ['down', 'up']) for (const c of evCardsFor(r, d)) { const x = m.get(c.key); if (x) x.dirs.add(d); else m.set(c.key, { ...c, dirs: new Set([d]) }); }
    mapEvCache.t = Date.now(); mapEvCache.cards = [...m.values()];
    return mapEvCache.cards;
  }
  function restEvCard(o) {
    if (!o || o.kind !== 'r') return null;
    let best = null, bd = 0.02 ** 2;
    for (const c of mapEvCards()) { if (!c.dirs.has(o.dir)) continue; const d = sq([c.lat, c.lng], [o.lat, o.lng]); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function mapRestEv(id) { // 지도 이름표 옆 ⚡ (사용 가능 대수, 확인 중이면 ⚡만)
    const card = restEvCard((mapRestList || []).find(x => x.id === id)); if (!card) return null;
    const s = cardStats(card, { noFilter: true }); // 지도 숫자는 충전 메뉴 필터와 상관없이
    return !s.hasData || s.stale ? { txt: '⚡', zero: false } : { txt: `⚡${s.free}`, zero: !s.free, dim: s.quiet };
  }
  function mapRestEvPaint() { mapEvCache.t = 0; if (mapOn() && window.MapView && window.MapView.restEv) window.MapView.restEv(); }
  // 이 휴게소의 도로공사 자료(메뉴·편의시설): 같은 방향 경로 휴게소 중 3km 안 가장 가까운 곳 (민자 구간은 없음)
  // (지도 휴게소마다 부르므로 휴게소 목록이 바뀔 때까지 결과를 기억)
  let restFoodMemo = { rests: null, cards: null, m: new Map(), alt: new Set() }; // alt: 반대 방향 자료로 짝지은 지도 휴게소
  function restFood(o) {
    if (restFoodMemo.rests !== food.rests) restFoodMemo = { rests: food.rests, cards: null, m: new Map(), alt: new Set() };
    const M = restFoodMemo, key = o.id || `${o.lat},${o.lng},${o.dir}`;
    if (M.m.has(key)) return M.m.get(key);
    if (!M.cards) { M.cards = { down: [], up: [] }; for (const r of EV_ROUTES) for (const d of ['down', 'up']) M.cards[d].push(...foodCardsFor(r, d)); }
    let best = null, bd = 0.03 ** 2;
    for (const c of M.cards[o.dir] || []) { const d = sq([c.rest.y, c.rest.x], [o.lat, o.lng]); if (d < bd) { bd = d; best = c; } }
    // 같은 방향에 없으면: 1.5km 안 반대 방향의 같은 이름 휴게소 (망향·서울만남의광장처럼 한쪽 자료만 있는 곳)
    if (!best && o.name) {
      const nm = String(o.name).replace(/\s/g, '').slice(0, 2); bd = 0.015 ** 2;
      for (const c of M.cards[o.dir === 'up' ? 'down' : 'up'] || []) { const d = sq([c.rest.y, c.rest.x], [o.lat, o.lng]); if (d < bd && c.rest.name.replace(/\s/g, '').startsWith(nm)) { bd = d; best = c; } }
      if (best) M.alt.add(key);
    }
    M.m.set(key, best);
    return best;
  }
  // 정보를 주지 않는 휴게소: 'priv' 민자(도로공사 목록에 없음) / 'none' 목록에는 있는데 편의시설·메뉴가 비어 있음(신풍·면천·상주 등) / null 정보 있음
  // 편의시설이 비어 있어도 메뉴가 있는 곳(기흥복합 등)이 있어서, 편의시설이 비면 메뉴를 한 번 받아 보고 정함
  const isPrivCode = code => String(code || '').startsWith('p:');
  // 도로공사 자료에 없는 휴게소 중 민자 노선에 있는 곳만 '민자 휴게소'라고 씀 (새로 생긴 도로공사 휴게소를 민자로 잘못 부르지 않게)
  const PRIV_ROADS = new Set(['천안논산', '평택시흥', '서부내륙', '수원광명', '인천대교', '수도권제1순환', '인천공항', '서울춘천', '용인서울']);
  const privTag = rest => isPrivCode(rest.code) && PRIV_ROADS.has(roadKeyOf(rest.road)) ? '민자 휴게소 · ' : '';
  // 민자 휴게소·편의시설 자료가 빈 휴게소의 카카오맵 정보 (rest-info.js의 kakao)
  // 열쇠: 'p:이름:방향' (방향마다 다름) 또는 'p:이름' (양방향 같음), 'c:휴게소 코드' (도로공사 휴게소)
  //   oil 주유소 브랜드('' = 주유소는 있는데 브랜드 모름) / lpg LPG 충전소 브랜드 / cvs 편의점 / shops 매장
  const PRIV_INFO = Object.fromEntries(Object.entries(riObj(RI.kakao)).filter(([, v]) => v && typeof v === 'object'));
  function privInfo(rest) {
    if (!rest) return null;
    if (!isPrivCode(rest.code)) return PRIV_INFO['c:' + rest.code] || null;
    return PRIV_INFO[rest.code] || PRIV_INFO[rest.code.split(':').slice(0, 2).join(':')] || null;
  }
  // 민자 휴게소 칸: 주유·LPG·편의점 (LPG 거르기면 LPG 칸 강조) + 매장 한 줄
  function privFacHtml(info, fsel) {
    const chip = (g, html) => `<span class="fac l1 ${fsel ? (g === fsel ? 'match' : 'dim') : ''}"><i class="fdot ok"></i>${html}</span>`;
    const chips = [];
    if (info.oil != null) chips.push(chip('', `⛽ 주유${info.oil ? ' ' + esc(info.oil) : ''}`));
    if (info.lpg) chips.push(chip('lpg', `⛽ LPG ${esc(info.lpg)}`));
    if (info.cvs) chips.push(chip('', `🏪 ${esc(info.cvs)}`));
    if (fsel) chips.sort((a, b) => b.includes(' match') - a.includes(' match'));
    return `<div class="facs">${chips.join('')}</div>${info.shops ? `<div class="priv-shops">🍴 ${esc(info.shops)}</div>` : ''}`;
  }
  function restNoInfo(rest) {
    if (!rest) return null;
    if (isPrivCode(rest.code)) return 'priv';
    if (facState('conv') === 'none' || (((food.fac.conv || {}).data || {})[rest.code] || []).length) return null;
    const m = food.menus[rest.code];
    if (!m) { if (!restNoInfo.asked.has(rest.code)) { restNoInfo.asked.add(rest.code); const rep = () => { foodPaintSoon(); mapFacPaint(); }; foodLoadMenu(rest.code).then(rep, rep); } return null; }
    return m.items.length ? null : 'none';
  }
  restNoInfo.asked = new Set();
  // 민자 휴게소(도로공사 자료 없음)를 휴게소 카드처럼 쓰는 모양: code 'p:이름:방향'
  const privRest = o => ({ code: `p:${o.base}:${o.dir}`, name: o.base + (/휴게소$/.test(o.base) ? '' : '휴게소'), road: o.road || '', x: o.lng, y: o.lat, priv: o });
  const mapRestById = id => (mapRestList || []).find(x => x.id === id);
  // 지도 휴게소 → 도로공사 휴게소(없으면 민자로 봄). 휴게소 목록을 아직 못 받았으면 null
  const mapRestRest = o => !food.rests ? null : (fc => fc ? fc.rest : privRest(o))(restFood(o));
  function mapRestInfo(id) { const o = mapRestById(id); return o && o.kind === 'r' ? restNoInfo(mapRestRest(o)) : null; }
  // 지도 시설 고르기: { s: yes 있음 / no 없음 / unknown 확인 불가 / load 받는 중 / none 정보 제공 안 함, closed 운영 시간이 지남 }
  function mapRestFac(id, g) {
    const o = mapRestById(id); if (!o || o.kind !== 'r') return null;
    if (!food.rests) return { s: food.busy > 0 || !food.err ? 'load' : 'unknown' };
    const rest = mapRestRest(o), ni = restNoInfo(rest);
    // 민자 휴게소는 카카오맵 정보로 LPG만 알 수 있음
    if (ni === 'priv' && g === 'lpg' && (privInfo(rest) || {}).lpg) return { s: 'yes' };
    if (ni) return { s: 'none' };
    const st = facStatus(rest, g);
    if (st.s === 'unknown' && food.busy > 0) return { s: 'load' };
    let closed = false;
    if (st.s === 'yes') { // 약국·정비·세차처럼 운영 시간이 있는 시설: 모두 문을 닫았으면 '마감'
      const names = FOOD_FAC.filter(f => f[3] === g && f[2] === 1).map(f => f[0]), fs = facList(rest).filter(x => names.includes(x[0]));
      closed = fs.length > 0 && fs.every(x => facOpen(x[1], x[2]) === false);
    }
    return { s: st.s, closed };
  }
  function mapFacLoad() { // 휴게소 목록·편의시설 (일주일 저장이라 보통은 바로 끝남)
    mapFacPaint();
    Promise.allSettled([foodLoadRests(), foodLoadFac()]).then(mapFacPaint);
  }
  function mapFacPaint() { if (mapOn() && window.MapView && window.MapView.facData) window.MapView.facData(); }
  // 지도 ⭐즐겨찾기: CCTV 즐겨찾기(고속도로·국도), 경로 위 휴게소 중 휴게소·충전 즐겨찾기 (둘 다면 하나로)
  // 교통 지도용 즐겨찾기 표시: 즐겨찾기한 휴게소(먹거리 ☆ 또는 충전 ☆)·도심 충전소 id
  // 충전기 상태·충전소 짝짓기는 하지 않고 저장한 위치만 봄 (가볍게. 충전 ☆ 휴게소는 저장한 충전소 위치에서 약 1km 안)
  function mapFavIds() {
    const rest = new Set(), evcIds = new Set(evc.favs.map(f => f.id));
    for (const o of mapRestList || []) {
      if (o.kind !== 'r') continue;
      const r = mapRestRest(o);
      const ff = r ? isFoodFav(r.code) : food.favs.some(f => f.name === o.name);
      const ef = ev.favs.some(f => finite(f.lat) && finite(f.lng) && sq([+f.lat, +f.lng], [o.lat, o.lng]) < 0.01 ** 2);
      if (ff || ef) rest.add(o.id);
    }
    return { rest, evc: evcIds };
  }
  function mapFavs() {
    const out = [];
    for (const s of state.stars) if (finite(s.x) && finite(s.y)) out.push({ kind: 'cam', id: s.id, name: splitName(s.name).place, lat: +s.y, lng: +s.x });
    for (const o of mapRestList || []) {
      if (o.kind !== 'r') continue;
      const rest = mapRestRest(o), rf = !!rest && isFoodFav(rest.code);
      const card = restEvCard(o), ef = !!card && isEvFav(card);
      if (rf || ef) out.push({ kind: 'rest', id: o.id, name: o.name, lat: o.lat, lng: o.lng, dir: o.dir, rest: rf, ev: ef ? mapRestEv(o.id) : null, ni: rf && restNoInfo(rest), code: rf ? rest.code : '', alt: restFoodMemo.alt.has(o.id) });
    }
    // 도심 급속 충전소 즐겨찾기 (서울·인천·수원·광주)
    for (const f of evc.favs) out.push({ kind: 'evc', id: f.id, name: f.name, lat: f.lat, lng: f.lng, ev: evcText(f) });
    // ⭐ 화면에 충전 즐겨찾기 휴게소가 있으면 그 숫자를 채우게 충전기 상태를 받음
    if (out.some(f => f.kind === 'rest' && f.ev)) evNeed();
    // 반대 방향 자료로 짝지은 휴게소가 같은 휴게소 즐겨찾기로 한 번 더 잡히면 빼기 (충전 즐겨찾기가 따로 있으면 남김)
    return out.filter(f => !(f.alt && f.rest && !f.ev && out.some(g => g !== f && g.code === f.code && !g.alt)));
  }
  // 도심 급속 충전소 창: 이름·주소·운영기관, 급속 충전기 사용 가능 수(누를 때 받음), ☆ 즐겨찾기, ↻
  function evcSheetHtml(st) {
    const card = evcCard(st), s = cardStats(card, { noFilter: true }), fav = isEvcFav(st.id), v = evc.live.get(st.id), err = evc.err.get(st.id);
    const info = [st.addr, st.busi ? `운영 ${st.busi}` : '', st.park ? '무료주차' : ''].filter(Boolean).map(esc).join(' · ');
    const use = st.use || (v && v.useTime) || '', conn = evcConnText(st);
    const info2 = [conn ? `🔌 ${conn}` : '', use ? `🕘 ${use}` : ''].filter(Boolean).map(esc).join(' · '); // 상태를 받기 전에도 보임
    const tiers = s.hasData ? tiersHtml(s) : err ? `<span class="none">⚠ ${esc(err)}</span>` : '<span class="none">상태 받는 중…</span>';
    const ex = [evcNote(st), s.hasData ? extraHtml(s) : ''].filter(Boolean).join('<br>');
    return `<div class="ms-head"><b>⚡ ${esc(st.name)}</b><button class="ms-star" data-evcref title="새로고침">↻</button><button class="ms-star ${fav ? 'on' : ''}" data-evcfav title="충전소 즐겨찾기">${fav ? '★' : '☆'}</button><button class="ms-x" title="닫기">✕</button></div>
      <div class="rs-body"><div class="rs-sec"><div class="rs-h">급속 충전 ${s.hasData && s.all ? `<span class="rs-free ${s.free || s.stale ? '' : 'zero'}">사용 가능 ${fv(s, s.free)} / ${s.all}</span>` : ''}<small>${esc(cardAge(card))}</small></div>
      <div class="tiers rs-tiers">${tiers}</div>${ex ? `<div class="rs-note">${ex}</div>` : ''}${s.hasData ? `<div class="rs-note">${footHtml(s, card)}</div>` : ''}${err && s.hasData ? `<div class="rs-note">⚠ 갱신하지 못했어요 (${esc(err)})</div>` : ''}</div>
      ${info2 ? `<div class="rs-note">${info2}</div>` : ''}<div class="rs-note">${info}</div>${finite(+st.lat) && finite(+st.lng) ? destLinksHtml({ q: st.name, lat: +st.lat, lng: +st.lng }) : ''}</div>`;
  }
  function mapOnEvc(id) {
    const st = evcById(id); if (!st) return;
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet wx-sheet rest-sheet';
    const paint = () => { if (mapSheet.el === el) el.innerHTML = evcSheetHtml(st); };
    const load = force => evcFetch(st, { force }).then(() => { paint(); mapEvcPaint(); if (isEvcFav(st.id)) mapFavPaint(); }, paint);
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-evcfav]')) { toggleEvcFav(st); paint(); favToast(isEvcFav(st.id)); return; }
      if (e.target.closest('[data-evcref]')) { evc.err.delete(st.id); load(true); }
    });
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.rest = paint; histOverlay();
    paint(); load(false);
  }
  function mapOnFav(f) {
    if (f.kind === 'rest') return mapOnRest(f.id);
    if (f.kind === 'evc') return mapOnEvc(f.id);
    const s = state.stars.find(x => x.id === f.id); if (!s) return;
    const near = s.type === 'ex' ? camsNear(s.y, s.x, 5000, 4).filter(x => x.c.id !== s.id).slice(0, 2) : [];
    mapSheetOpen(splitName(s.name).place, [{ c: s, m: 0 }, ...near]);
  }
  // 즐겨찾기를 넣거나 빼면 지도 ⭐ 표시도 다시
  // 즐겨찾기를 바꾸면: ⭐ 화면 다시 그리기 + 평소 CCTV 아이콘에도 즐겨찾기 CCTV 넣고 빼기
  const mapFavPaint = () => { if (mapOn() && window.MapView && window.MapView.favs) window.MapView.favs(); mapCamsPaint(); };
  function restSheetHtml(o) {
    const dtag = o.dir === 'up' ? '상행' : '하행', parts = [];
    const card = restEvCard(o), star = on => `${on ? '★' : '☆'}`;
    if (card) {
      const s = cardStats(card, { noFilter: true }), ef = isEvFav(card);
      parts.push(`<div class="rs-sec"><div class="rs-h">⚡ 전기차 충전 ${s.hasData ? `<span class="rs-free ${s.free || s.stale ? '' : 'zero'}">사용 가능 ${fv(s, s.free)} / ${s.all}</span>` : ''}<small>${esc(cardAge(card))}</small><button class="ms-star ${ef ? 'on' : ''}" data-rsev title="충전소 즐겨찾기">${star(ef)}</button></div>
        <div class="tiers rs-tiers">${tiersHtml(s)}</div>${(x => x ? `<div class="rs-note">${x}</div>` : '')(extraHtml(s))}</div>`);
    }
    const rr = mapRestRest(o), ni = restNoInfo(rr);
    if (!food.rests) parts.push('<div class="rs-none">휴게소 정보 불러오는 중…</div>');
    else {
      const fc = restFood(o), pi = ni && privInfo(rr);
      // 민자 휴게소·편의시설 자료가 빈 휴게소: 카카오맵에서 찾아 넣은 주유·LPG·편의점·매장
      if (pi) parts.push(`<div class="rs-facs">${privFacHtml(pi, '')}</div><div class="rs-note">${privTag(rr)}<b class="noinfo-tag kk">카카오맵 정보</b> ${ni === 'priv' ? '도로공사 자료에 없는 휴게소라 메뉴·가격은 알 수 없어요.' : '도로공사 자료에 이 휴게소의 메뉴·편의시설이 비어 있어요.'}</div>`);
      else if (!fc || ni) parts.push(`<div class="rs-none">${privTag(rr)}<b class="noinfo-tag">정보 제공 안 함</b><br>${ni === 'priv' ? '도로공사 자료에 없는 휴게소라 메뉴·편의시설을 알 수 없어요.' : '도로공사 자료에 이 휴게소의 메뉴·편의시설이 비어 있어요.'}</div>`);
      else {
        const rest = fc.rest, pick = foodPick(rest), m = food.menus[rest.code], fh = facHtml(rest);
        if (pick) parts.push(`<div class="rs-pick ${pick[4]}">${pick[4] === 'hot' ? '🔥 맛집' : '👍 추천'} · ${esc(pick[2])}</div>`);
        if (fh) parts.push(`<div class="rs-facs">${fh}</div>`);
        const ms = foodMenuState(rest.code);
        if (ms === 'load') parts.push('<div class="rs-none">메뉴 불러오는 중…</div>');
        else if (ms === 'fail') parts.push('<div class="rs-none">메뉴 정보를 받지 못했어요</div>');
        else if (ms === 'empty') parts.push('<div class="rs-none">등록된 메뉴가 없어요</div>');
        else {
          const score = it => (pick && it[0].replace(/\s/g, '').includes(pick[1]) ? 50 : 0) + (it[2].includes('B') ? 8 : 0) + (it[2].includes('R') ? 4 : 0) + (it[2].includes('P') ? 2 : 0);
          const items = m.items.slice().sort((a, b) => score(b) - score(a) || b[1] - a[1]).slice(0, 4);
          parts.push(`<div class="fms rs-menus">${items.map(it => menuRow(it, pick)).join('')}</div>`);
        }
      }
    }
    const rf = !!rr && isFoodFav(rr.code);
    // 🧭 길찾기 [카카오][네이버][티맵]: 이 방향 휴게소(충전소) 자리로
    if (finite(+o.lat) && finite(+o.lng)) parts.push(destLinksHtml({ q: `${o.base}(${dtag})`, lat: +o.lat, lng: +o.lng }));
    return `<div class="ms-head"><b>${esc(o.base)} <small class="rs-dir">${dtag}</small></b>${rr ? `<button class="ms-star ${rf ? 'on' : ''}" data-rsfav title="휴게소 즐겨찾기">${star(rf)}</button>` : ''}<button class="ms-x" title="닫기">✕</button></div><div class="rs-body">${parts.join('')}</div>`;
  }
  function mapOnRest(id) {
    const o = (mapRestList || []).find(x => x.id === id); if (!o) return;
    if (o.kind === 's') { // 졸음쉼터: 가까운 CCTV
      if (!indexList('ex')) { loadIndex('ex').then(() => { if (mapOn()) mapOnRest(id); }).catch(() => {}); return; }
      mapSheetOpen(`${o.base} (${o.dir === 'up' ? '상행' : '하행'}) 근처 CCTV`, camsNear(o.lat, o.lng, 3000, 3), '3km 안에 고속도로 CCTV가 없어요');
      return;
    }
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet wx-sheet rest-sheet';
    const paint = () => { if (mapSheet.el === el) el.innerHTML = restSheetHtml(o); };
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-rsfav]')) { // 휴게소 즐겨찾기 (민자 휴게소도)
        const rr = mapRestRest(o); if (!rr) return;
        toggleFoodFav(rr); paint(); favToast(isFoodFav(rr.code)); if (state.mode === 'food') renderFoodMenus(); return;
      }
      if (e.target.closest('[data-rsev]')) { // 충전소 즐겨찾기
        const card = restEvCard(o); if (!card) return;
        toggleEvFav(card); paint(); favToast(isEvFav(card)); return;
      }
    });
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.rest = paint; histOverlay();
    paint();
    // 충전소가 있는 휴게소면 충전기 상태를 받기 시작 (받으면 evBgTick이 이 창을 다시 그림)
    if (restEvCard(o)) evNeed();
    // 휴게소 목록·편의시설·메뉴가 없으면 받아서 다시 그림 (일주일·하루 저장)
    Promise.allSettled([foodLoadRests(), foodLoadFac()]).then(() => {
      paint();
      const fc = food.rests && restFood(o);
      if (fc && !isPrivCode(fc.rest.code)) foodLoadMenu(fc.rest.code).then(paint, paint); // 실패해도 다시 그려서 '받지 못했어요'로
    });
  }
  // =====================================================================
  // 🌤 지도 날씨 (기상청 공공데이터: 초단기예보 = 지금~6시간, 단기예보 = 오늘~모레 1시간 간격, 중기예보 = 4~10일, 기상특보)
  // 지도에서 날씨를 켜 둔 동안만 받음. 요청에는 미리 정한 도시·경로 좌표(5km 격자)만 보냄 (내 위치는 보내지 않음)
  // =====================================================================
  const WX_API = 'https://apis.data.go.kr/1360000/';
  const DEFAULT_WX_KEY = 'f52be3b0e502e99c69aeb7b7db55d9ff7b8f9a35eb046e4d3aa94089e7ff79cd';
  const wxKey = () => DEFAULT_WX_KEY; // 앱 안의 키만
  const p2 = n => String(n).padStart(2, '0');
  const ymdOf = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  const dayAfter = n => { const d = new Date(); d.setDate(d.getDate() + n); return ymdOf(d); };
  // 위경도 → 기상청 격자(5km) 번호 (기상청 단기예보 안내서의 람베르트 정각원추 도법)
  function wxGrid(lat, lng) {
    const RE = 6371.00877 / 5.0, DEG = Math.PI / 180, s1 = 30 * DEG, s2 = 60 * DEG, olon = 126 * DEG, olat = 38 * DEG;
    let sn = Math.tan(Math.PI / 4 + s2 / 2) / Math.tan(Math.PI / 4 + s1 / 2); sn = Math.log(Math.cos(s1) / Math.cos(s2)) / Math.log(sn);
    let sf = Math.tan(Math.PI / 4 + s1 / 2); sf = Math.pow(sf, sn) * Math.cos(s1) / sn;
    const ro = RE * sf / Math.pow(Math.tan(Math.PI / 4 + olat / 2), sn), ra = RE * sf / Math.pow(Math.tan(Math.PI / 4 + lat * DEG / 2), sn);
    let th = lng * DEG - olon; if (th > Math.PI) th -= 2 * Math.PI; if (th < -Math.PI) th += 2 * Math.PI; th *= sn;
    return { nx: Math.floor(ra * Math.sin(th) + 43 + 0.5), ny: Math.floor(ro - ra * Math.cos(th) + 136 + 0.5) };
  }
  // 지도별 날씨 도시 [이름, 위도, 경도, 중기기온 지역번호, 중기육상 지역]
  // gw 강원영서 · cb 충북 · gb 대구경북 · gn 부산울산경남 · jj 제주 (전국 지도에 도마다 날씨 하나씩)
  const WX_LAND = { sudo: '11B00000', cn: '11C20000', jb: '11F10000', gj: '11F20000', gw: '11D10000', cb: '11C10000', gb: '11H10000', gn: '11H20000', jj: '11G00000' };
  const WC = { 서울: [37.5665, 126.978, '11B10101', 'sudo'], 인천: [37.4563, 126.7052, '11B20201', 'sudo'], 수원: [37.2636, 127.0286, '11B20601', 'sudo'], 평택: [36.9921, 127.1129, '11B20606', 'sudo'],
    고양: [37.6584, 126.832, '11B20302', 'sudo'], 성남: [37.4201, 127.1267, '11B20605', 'sudo'], 천안: [36.8151, 127.1139, '11C20301', 'cn'], 당진: [36.8898, 126.6459, '11C20104', 'cn'],
    서산: [36.7848, 126.4503, '11C20101', 'cn'], 보령: [36.3334, 126.6128, '11C20201', 'cn'], 대전: [36.3504, 127.3845, '11C20401', 'cn'], 논산: [36.1871, 127.0987, '11C20602', 'cn'],
    군산: [35.9676, 126.7366, '21F10501', 'jb'], 전주: [35.8242, 127.148, '11F10201', 'jb'], 정읍: [35.5699, 126.8559, '21F10601', 'jb'], 광주: [35.1595, 126.8526, '11F20501', 'gj'],
    나주: [35.0159, 126.7108, '11F20503', 'gj'], 장성: [35.3018, 126.7848, '11F20502', 'gj'], 담양: [35.3211, 126.9882, '11F20501', 'gj'], 광산: [35.1395, 126.7937, '11F20501', 'gj'],
    종로: [37.5735, 126.979, '11B10101', 'sudo'], 마포: [37.5663, 126.9019, '11B10101', 'sudo'], 구로: [37.4954, 126.8874, '11B10101', 'sudo'], 강남: [37.5172, 127.0473, '11B10101', 'sudo'],
    송파: [37.5145, 127.1059, '11B10101', 'sudo'], 노원: [37.6542, 127.0568, '11B10101', 'sudo'],
    // 인천 지도: 구청 자리 (중구는 이름표가 영종도에 있어서 영종). 수원 지도: 4개 구청
    영종: [37.4925, 126.5300, '11B20201', 'sudo'], 서구: [37.5454, 126.6760, '11B20201', 'sudo'], 계양: [37.5372, 126.7376, '11B20201', 'sudo'],
    부평: [37.5070, 126.7219, '11B20201', 'sudo'], 남동: [37.4473, 126.7314, '11B20201', 'sudo'], 연수: [37.4101, 126.6783, '11B20201', 'sudo'],
    장안: [37.3040, 127.0101, '11B20601', 'sudo'], 권선: [37.2577, 126.9717, '11B20601', 'sudo'], 팔달: [37.2827, 127.0196, '11B20601', 'sudo'], 영통: [37.2596, 127.0464, '11B20601', 'sudo'],
    // 다른 도: 도청이 있는 도시 하나씩 (전국 지도를 줄이거나 옮기면 보임)
    춘천: [37.8813, 127.7298, '11D10301', 'gw'], 청주: [36.6424, 127.4890, '11C10301', 'cb'], 안동: [36.5684, 128.7294, '11H10501', 'gb'],
    창원: [35.2280, 128.6811, '11H20301', 'gn'], 제주: [33.4996, 126.5312, '11G00201', 'jj'] };
  const WX_CITIES = { korea: ['서울', '인천', '수원', '평택', '천안', '당진', '서산', '보령', '대전', '논산', '군산', '전주', '정읍', '광주', '춘천', '청주', '안동', '창원', '제주'],
    sudo: ['서울', '인천', '수원', '고양', '성남', '평택'],
    // 서울·인천·수원 지도에도 광주처럼 시청 자리 메인 지점 (이름표 없이 '서울'·'인천'·'수원'으로)
    seoul: ['서울', '종로', '마포', '구로', '강남', '송파', '노원'],
    incheon: ['인천', '영종', '서구', '계양', '부평', '남동', '연수'], suwon: ['수원', '장안', '권선', '팔달', '영통'], gwangju: ['광주', '광산', '나주', '장성', '담양'] };
  // 날씨 표를 붙일 지도 이름표 (지도에 원래 있는 지역 이름 옆에 날씨만)
  const WX_ANCHOR = { sudo: { 서울: '서울특별시', 인천: '인천광역시', 수원: '수원시', 고양: '고양시', 성남: '성남시', 평택: '평택시' },
    seoul: { 종로: '종로구', 마포: '마포구', 구로: '구로구', 강남: '강남구', 송파: '송파구', 노원: '노원구' },
    incheon: { 영종: '중구', 서구: '서구', 계양: '계양구', 부평: '부평구', 남동: '남동구', 연수: '연수구' },
    suwon: { 장안: '장안구', 권선: '권선구', 팔달: '팔달구', 영통: '영통구' },
    gwangju: { 광주: '서구', 광산: '광산구', 나주: '나주시', 장성: '장성군', 담양: '담양군' } };
  // 날씨 즐겨찾기: 지도 날씨 화면 ⭐ 줄에 보임 (휴대폰에 저장, 도시 창의 ☆로 넣고 뺌). 처음엔 광주·서울·인천·수원
  const WX_FAV_KEY = 'wx.favs', WX_FAV_DEF = ['광주', '서울', '인천', '수원'];
  let wxFavs = store.get(WX_FAV_KEY, WX_FAV_DEF, v => Array.isArray(v)).filter(n => WC[n]);
  // 휴대폰마다 한 번만: 예전 기본(광산구·인천 서구·수원 권선구)을 빼고 광주·서울·인천·수원을 앞에. 직접 넣은 곳은 뒤에 그대로
  //   (store.get은 '1'을 숫자 1로 읽어 매번 다시 정리됐음 → 글자 그대로 읽는 store.str로 비교, 2026-12 고침)
  if (store.str('wx.favs.v2') !== '1') {
    wxFavs = [...WX_FAV_DEF, ...wxFavs.filter(n => !WX_FAV_DEF.includes(n) && !['광산', '서구', '권선'].includes(n))];
    store.set(WX_FAV_KEY, wxFavs); store.set('wx.favs.v2', '1');
  }
  const WX_CITY_OF = { seoul: '서울', incheon: '인천', suwon: '수원' };
  // 이 도시를 가장 자세히 보여 주는 지도 (구 지도 → 수도권 → 전국)
  const wxFavMap = n => ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo', 'korea'].find(m => (WX_CITIES[m] || []).includes(n)) || 'korea';
  // 즐겨찾기 이름: 서구 → 인천 서구, 권선 → 수원 권선구, 광산 → 광산구
  // 다른 도의 날씨 지점: 카드 제목·⭐ 이름은 도 이름으로 (자료는 그 도청 도시 기준, 제목 옆에 작게 'OO 기준').
  // 전국 지도에는 도시 이름 없이 날씨 표만. 청주는 자주 가는 곳이라 그냥 도시('청주 날씨', 지도에 이름도)
  const WX_PROV_OF = { 춘천: '강원도', 안동: '경상북도', 창원: '경상남도', 제주: '제주도' };
  const wxBase = n => WX_PROV_OF[n] ? ` <small style="font-size:12.5px;font-weight:700;color:var(--muted)">${esc(n)} 기준</small>` : '';
  function wxFavLabel(n) {
    if (WX_PROV_OF[n]) return WX_PROV_OF[n];
    const m = wxFavMap(n), a = (WX_ANCHOR[m] || {})[n];
    if (WX_CITY_OF[m] && a) return WX_CITY_OF[m] + ' ' + a;
    if (m === 'gwangju' && a && a.endsWith('구') && n !== '광주') return a;
    return n;
  }
  function wxFavToggle(n) {
    wxFavs = wxFavs.includes(n) ? wxFavs.filter(x => x !== n) : [...wxFavs, n];
    store.set(WX_FAV_KEY, wxFavs);
  }
  const wxFavBtn = name => `<button class="ms-star wx-fav${wxFavs.includes(name) ? ' on' : ''}" title="날씨 즐겨찾기">${wxFavs.includes(name) ? '★' : '☆'}</button>`;
  const WX_TIMES = [['now', '지금'], ['h3', '3시간 뒤'], ['d1am', '내일 오전'], ['d1pm', '내일 오후'], ['d2am', '모레 오전'], ['d2pm', '모레 오후']];
  // 지도는 앱을 열 때마다 날씨 화면부터 (쓰는 동안 교통·도구로 바꾼 건 앱을 닫을 때까지만)
  const wx = { on: true, time: 'now', ultra: new Map(), vil: new Map(), mid: new Map(), warn: null, warnAt: 0, err: '', busy: 0, timer: null, city: null };
  const wxQueue = makeLimiter(6);
  async function wxGet(path, params, signal) {
    const p = new URLSearchParams({ serviceKey: wxKey(), pageNo: 1, dataType: 'JSON', ...params });
    const { res, text } = await getText(`${WX_API}${path}?${p}`, { timeout: 20000, signal });
    let j = null; try { j = JSON.parse(text); } catch {}
    // fatal: 인증키·호출 한도 오류는 다시 물어봐도 같으니 이전 발표로 넘어가며 계속 묻지 않음
    const fail = (msg, fatal) => { const e = new Error(msg); e.fatal = !!fatal; return e; };
    if (!j) {
      if (/LIMITED_NUMBER|EXCEEDS/i.test(text)) throw fail('오늘 날씨 호출 한도를 넘었어요', true);
      if (/SERVICE.?KEY/i.test(text)) throw fail('날씨 인증키가 아직 승인되지 않았어요', true);
      throw fail(`날씨 서버 오류${res.ok ? '' : ` (HTTP ${res.status})`}`, res.status === 401 || res.status === 403);
    }
    const h = j.response && j.response.header;
    if (h && h.resultCode === '03') return []; // 자료 없음
    if (!h || h.resultCode !== '00') throw fail((h && h.resultMsg) || '날씨 응답을 읽지 못했어요', h && ['20', '22', '30', '31', '32', '33'].includes(h.resultCode));
    let items = j.response.body && j.response.body.items; items = items && (items.item || items);
    return isArr(items) ? items : items ? [items] : [];
  }
  const wxBusy = async fn => { wx.busy++; try { return await fn(); } finally { wx.busy--; mapWeatherPaint(); } };
  // 발표 시각: 초단기예보는 매시 30분 발표(45분부터 받음), 단기예보는 02·05·08·11·14·17·20·23시(10분 뒤부터)
  const ultraBase = () => { const d = new Date(Date.now() - 46 * 60000); return { base_date: ymdOf(d), base_time: p2(d.getHours()) + '30' }; };
  const vilBase = () => { const d = new Date(Date.now() - 15 * 60000); let b = [23, 20, 17, 14, 11, 8, 5, 2].find(x => x <= d.getHours()); if (b == null) { d.setDate(d.getDate() - 1); b = 23; } return { base_date: ymdOf(d), base_time: p2(b) + '00' }; };
  const gkey = g => `${g.nx},${g.ny}`;
  // 시간별로 묶기: { 'YYYYMMDDHHMM': { 항목: 값 } } → 시간 순 배열
  const wxHours = items => { const m = new Map(); for (const it of items) { const k = it.fcstDate + it.fcstTime; if (!m.has(k)) m.set(k, { date: it.fcstDate, time: it.fcstTime }); m.get(k)[it.category] = it.fcstValue; } return [...m.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)); };
  // 바로 전 발표 시각: 초단기 1시간 전, 단기 3시간 전
  const baseShift = (b, h, mm) => { const d = new Date(+b.base_date.slice(0, 4), +b.base_date.slice(4, 6) - 1, +b.base_date.slice(6, 8), +b.base_time.slice(0, 2) - h, mm); return { base_date: ymdOf(d), base_time: p2(d.getHours()) + p2(mm) }; };
  const WX_RETRY = 10 * 60000;
  // 이번 발표가 아직 비어 있거나 받지 못하면: 바로 전 발표 → 그래도 없으면 갖고 있던 자료. 이렇게 대신 쓴 자료는 10분 뒤 최신 발표를 다시 받아 봄.
  // 빈 자료는 저장하지 않음 (다음 발표 때까지 날씨가 비어 있지 않게). 인증키·호출 한도 오류는 바로 알림
  // prune: 이전 발표 자료에서 지난 시간 빼기, usable: 갖고 있던 자료를 아직 써도 되는지 (오래된 예보를 '지금'으로 쓰지 않게)
  async function wxFetchBase(base, prevBase, get, old, make, { prune = h => h, usable = () => true } = {}) {
    let lastErr = null;
    for (const [b, fallback] of [[base, false], [prevBase, true]]) {
      try {
        let hours = await get(b);
        if (fallback) hours = prune(hours);
        if (hours.length) return make(b, hours, fallback ? { fallback: true, retryAt: Date.now() + WX_RETRY } : {});
      } catch (e) { if (isAbort(e) || e.fatal) throw e; lastErr = e; }
    }
    if (old && old.hours && old.hours.length && usable(old)) { old.fallback = true; old.retryAt = Date.now() + WX_RETRY; return old; }
    throw lastErr || new Error('예보 자료가 아직 없어요');
  }
  // 이번 발표 자료면 그대로. 이전 발표로 대신 쓰는 중이면 10분 재시도 전까지 그대로 쓰되, 그 사이 쓸 수 없게 되면(지금 줄이 없음·24시간 지남) 바로 새로 받음
  const wxFresh = (c, want, usable = () => true) => !!c && (c.base === want || (c.fallback && Date.now() < c.retryAt && usable(c)));
  // 발표 시각 'YYYYMMDDHHMM' → ms, 'HH:MM'
  const baseMs = b => new Date(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8), +b.slice(8, 10), +b.slice(10, 12)).getTime();
  const baseHM = b => `${b.slice(8, 10)}:${b.slice(10, 12)}`;
  const hourKey = d => ymdOf(d) + p2(d.getHours()) + '00';
  // 대신 쓴 이전 발표 초단기예보는 지난 시간을 빼고 (첫 줄이 '지금'이 되게). 모두 지났으면 빈 목록 = 자료 없음
  const dropPast = hours => { const key = hourKey(new Date()), i = hours.findIndex(h => h.date + h.time >= key); return i < 0 ? [] : hours.slice(i); };
  // 초단기예보에서 지금(+ahead시간) 줄: 그 시각 줄(없으면 바로 다음 1시간 안 줄)만. 지난 예보뿐이면 null
  function ultraRow(u, ahead = 0) {
    if (!u || !u.hours || !u.hours.length) return null;
    const t = Date.now() + ahead * 3600000, k1 = hourKey(new Date(t)), k2 = hourKey(new Date(t + 3600000));
    const h = u.hours.find(x => x.date + x.time >= k1);
    return h && h.date + h.time <= k2 ? h : null;
  }
  // 단기예보는 발표 24시간 안 자료만 씀 (서버 장애가 길어도 이틀 전 예보를 보여 주지 않게)
  const VIL_MAX_AGE = 24 * 3600000;
  const vilUsable = v => !!v && Date.now() - baseMs(v.base) < VIL_MAX_AGE;
  function wxUltra(g) { // 지금~6시간 (기온 T1H, 1시간 강수 RN1, 하늘 SKY, 강수형태 PTY, 습도 REH, 풍속 WSD)
    const k = gkey(g), c = wx.ultra.get(k), base = ultraBase(), want = base.base_date + base.base_time;
    if (wxFresh(c, want, o => !!ultraRow(o))) return Promise.resolve(c);
    return shared(`wxu:${k}:${want}`, sig => wxQueue.run(() => wxBusy(() => wxFetchBase(base, baseShift(base, 1, 30),
      b => wxGet('VilageFcstInfoService_2.0/getUltraSrtFcst', { numOfRows: 60, ...b, nx: g.nx, ny: g.ny }, sig).then(wxHours), c,
      (b, hours, extra) => { const out = { base: b.base_date + b.base_time, hours, ...extra }; wx.ultra.set(k, out); return out; },
      { prune: dropPast, usable: o => !!ultraRow(o) })), sig));
  }
  // 초단기실황: 정시에 실제로 관측한 값 (주변 관측소로 5km 격자마다 계산). 기온 T1H, 1시간 강수 RN1, 강수형태 PTY, 습도 REH, 풍속 WSD
  //   정시 자료가 10분쯤 뒤부터 나오고 그 뒤로도 고쳐질 수 있어서, 10분마다 다시 받음. 이번 정시가 아직 없으면 1시간 전 정시
  const NCST_TTL = 10 * 60000;
  const ncstBase = () => { const d = new Date(Date.now() - 10 * 60000); return { base_date: ymdOf(d), base_time: p2(d.getHours()) + '00' }; };
  wx.ncst = new Map();
  function wxNcst(g) {
    const k = gkey(g), c = wx.ncst.get(k), base = ncstBase(), want = base.base_date + base.base_time;
    if (c && Date.now() - c.t < NCST_TTL && (c.base === want || Date.now() < c.retryAt)) return Promise.resolve(c);
    return shared(`wxn:${k}:${want}`, sig => wxQueue.run(() => wxBusy(async () => {
      let lastErr = null;
      for (const b of [base, baseShift(base, 1, 0)]) {
        try {
          const items = await wxGet('VilageFcstInfoService_2.0/getUltraSrtNcst', { numOfRows: 10, ...b, nx: g.nx, ny: g.ny }, sig);
          if (!items.length) continue;
          const obs = {}; for (const it of items) obs[it.category] = it.obsrValue;
          const out = { base: b.base_date + b.base_time, obs, t: Date.now(), retryAt: b === base ? 0 : Date.now() + NCST_TTL };
          wx.ncst.set(k, out); return out;
        } catch (e) { if (isAbort(e) || e.fatal) throw e; lastErr = e; }
      }
      // 받지 못하면 갖고 있던 실황 (3시간 안 것만)
      if (c && Date.now() - baseMs(c.base) < 3 * 3600000) return c;
      throw lastErr || new Error('실황 자료가 아직 없어요');
    }), sig));
  }
  // 띠 맨 앞 '지금 실측' 칸: 3시간 넘은 실황은 쓰지 않음. 하늘(구름)은 실황에 없어서 이번 시각 예보의 하늘로 그림
  function wxNcstCell(g) {
    const n = wx.ncst.get(gkey(g)); if (!n || n.obs.T1H == null || Date.now() - baseMs(n.base) >= 3 * 3600000) return '';
    const o = n.obs, k = ptyKind(o.PTY), hh = +n.base.slice(8, 10), u = ultraRow(wx.ultra.get(gkey(g)), 0);
    const a = amtText(wxAmt(o.RN1), 0), mark = +o.WSD >= WX_WIND ? '💨' : '';
    return `<div class="wx-h wx-obs${k ? ' wet' : ''}" data-wxd="o"><small>실측 ${hh}시</small><span class="ic">${wxIcon(k, u ? u.SKY : 1, hh)}</span><b>${Math.round(+o.T1H * 10) / 10}°</b><small>${a || '&nbsp;'}${mark ? ' ' + mark : ''}</small></div>`;
  }
  function wxVil(g) { // 오늘~모레 1시간 간격 (기온 TMP, 강수확률 POP, 강수형태 PTY, 1시간 강수량 PCP, 1시간 적설 SNO, 하늘 SKY, 풍속 WSD, 습도 REH)
    const k = gkey(g), c = wx.vil.get(k), base = vilBase(), want = base.base_date + base.base_time;
    if (wxFresh(c, want, vilUsable)) return Promise.resolve(c);
    return shared(`wxv:${k}:${want}`, sig => wxQueue.run(() => wxBusy(() => wxFetchBase(base, baseShift(base, 3, 0),
      b => wxGet('VilageFcstInfoService_2.0/getVilageFcst', { numOfRows: 1600, ...b, nx: g.nx, ny: g.ny }, sig).then(wxHours), c, // 17·20·23시 발표는 그글피까지 약 1,020줄 (4일째부터 3시간 간격), 여유 있게
      (b, hours, extra) => { const out = { base: b.base_date + b.base_time, baseTime: b.base_time, hours, ...extra }; wx.vil.set(k, out); return out; },
      { usable: vilUsable })), sig));
  }
  // 중기예보(4~10일): 가장 최근에 나온 발표(06시·18시)를 찾아 씀. 발표 직후엔 자료가 늦게 열려서 이전 발표로
  function wxMid(code, land) {
    const k = code + '|' + land, c = wx.mid.get(k); if (c && Date.now() - c.t < 3 * 3600000) return Promise.resolve(c);
    return shared(`wxm:${k}`, sig => wxBusy(async () => {
      const now = new Date(), cands = [];
      for (let back = 0; back < 3; back++) { const d = new Date(now); d.setDate(d.getDate() - back); for (const hh of ['18', '06']) { const t = new Date(d); t.setHours(+hh, 30, 0, 0); if (t <= now) cands.push(ymdOf(d) + hh + '00'); } }
      // 발표 시각마다 따로: 서버 오류·지연이면 다음(이전) 발표로. 인증키·호출 한도 오류와 취소는 바로 멈춤
      let lastErr = null;
      for (const tmFc of cands) {
        let ta;
        try { [ta] = await wxGet('MidFcstInfoService/getMidTa', { numOfRows: 1, regId: code, tmFc }, sig); }
        catch (e) { if (isAbort(e) || e.fatal) throw e; lastErr = e; continue; }
        if (!ta) continue;
        let ld = null;
        try { [ld] = await wxGet('MidFcstInfoService/getMidLandFcst', { numOfRows: 1, regId: WX_LAND[land], tmFc }, sig); }
        catch (e) { if (isAbort(e) || e.fatal) throw e; } // 날씨(하늘·강수확률)만 못 받으면 기온만 쓰고 30분 뒤 다시
        const out = { t: ld ? Date.now() : Date.now() - 2.5 * 3600000, tmFc, ta, ld: ld || {} }; wx.mid.set(k, out); return out;
      }
      throw lastErr || new Error('중기예보를 찾지 못했어요');
    }));
  }
  function wxWarn() { // 기상특보 현황 (30분마다)
    if (wx.warn && Date.now() - wx.warnAt < 30 * 60000) return Promise.resolve(wx.warn);
    return shared('wxw', sig => wxBusy(async () => {
      const [it] = await wxGet('WthrWrnInfoService/getPwnStatus', { numOfRows: 1 }, sig);
      const raw = String((it && it.t6) || '').split(/\r?\n/).map(s => s.replace(/^\s*o\s*/, '').trim()).filter(s => s && !/^없음/.test(s));
      const FIX = { 강원도: '강원특별자치도', 전라북도: '전북특별자치도', 제주도: '제주특별자치도' };
      // 앱 경로가 지나는 시·도만 (강원·경북·제주 등과 바다 특보는 뺌)
      const ROUTE_PROV = ['서울특별시', '인천광역시', '경기도', '충청남도', '전북특별자치도', '광주광역시', '전라남도'];
      const provinces = new Set(), subs = new Set(), lines = [];
      for (const l of raw) {
        const i = l.indexOf(':'); if (i < 0) continue;
        const head = l.slice(0, i).trim(), kept = [];
        for (const m of l.slice(i + 1).matchAll(/([가-힣]+(?:특별자치시|특별자치도|특별시|광역시|도))(?:\(([^)]*)\))?/g)) {
          // 2026.7.1 광주·전남 통합: 특보가 '전남광주통합특별시' 같은 새 이름으로 와도 광주·전남 둘 다로 알아들음
          const provs = /^(전남광주|광주전남)/.test(m[1]) ? ['광주광역시', '전라남도'] : [FIX[m[1]] || m[1]];
          if (!provs.some(p => ROUTE_PROV.includes(p))) continue;
          kept.push(m[0]); provs.forEach(p => provinces.add(p));
          if (m[2]) m[2].split(',').map(s => s.trim().replace(/(평지|산지|남부|북부|동부|서부|중부|내륙|해안|서해안|동해안)$/g, '')).filter(Boolean).forEach(s => subs.add(s));
        }
        if (kept.length) lines.push(`${head} : ${kept.join(', ')}`);
      }
      wx.warn = { lines, provinces: [...provinces], subs: [...subs], tm: it && it.tmFc }; wx.warnAt = Date.now(); return wx.warn;
    }));
  }
  // ---------- 날씨 브리핑: 기상청이 쓴 글 (기상개황·육상예보·예비특보·기상속보·중기 전망) ----------
  // 도시 창: 그 도시를 맡은 지방청 글 + 그 도시 육상예보 / 메인 화면: 경로 전체(전국 개황 + 수도권·충청·전북·광주)
  // 같은 글은 30분 동안 다시 받지 않음 (발표는 하루 몇 번뿐)
  const BRF_STN = { sudo: 109, cn: 133, jb: 146, gj: 156, gw: 105, cb: 131, gb: 143, gn: 159, jj: 184 }; // 수도권·대전(충청)·전주(전북)·광주·강원·청주·대구·부산·제주 지방청
  const BRF_NAME = { sudo: '수도권', cn: '충청', jb: '전북', gj: '광주·전남', gw: '강원', cb: '충북', gb: '대구·경북', gn: '부산·경남', jj: '제주' };
  // 예비특보·속보에서 이 지역 줄만 고를 때 쓰는 시·도 이름
  const BRF_PROV = { sudo: /서울|인천|경기/, cn: /충청|충남|충북|대전|세종/, jb: /전북|전라북도/, gj: /광주|전남|전라남도/,
    gw: /강원/, cb: /충북|충청북도/, gb: /경북|경상북도|대구/, gn: /경남|경상남도|부산|울산/, jj: /제주/ };
  const BRF_ROUTE = [['sudo', '서울'], ['cn', '천안'], ['jb', '전주'], ['gj', '광주']];
  const BRF_TTL = 30 * 60000;
  wx.brf = new Map(); wx.brfOpen = null; wx.brfErr = '';
  function brfGet(key, fn) {
    const c = wx.brf.get(key); if (c && Date.now() - c.t < BRF_TTL) return Promise.resolve(c.v);
    return shared('brf:' + key, sig => fn(sig).then(v => { wx.brf.set(key, { t: Date.now(), v }); return v; }));
  }
  const brfVal = key => { const c = wx.brf.get(key); return c ? c.v : undefined; };
  const brfSit = stn => brfGet('sit' + stn, sig => wxGet('VilageFcstMsgService/getWthrSituation', { numOfRows: 1, stnId: stn }, sig).then(([it]) => it ? { tm: String(it.tmFc || ''), text: String(it.wfSv1 || '') } : null));
  const brfLand = reg => brfGet('land' + reg, sig => wxGet('VilageFcstMsgService/getLandFcst', { numOfRows: 10, regId: reg }, sig));
  const brfPwn = () => brfGet('pwn', sig => wxGet('WthrWrnInfoService/getWthrPwn', { numOfRows: 1, stnId: 108 }, sig).then(([it]) => it ? { tm: String(it.tmFc || ''), text: String(it.pwn || '') } : null));
  const brfNews = () => brfGet('news', sig => wxGet('WthrWrnInfoService/getWthrBrkNews', { numOfRows: 5, stnId: 108 }, sig));
  // 중기 전망 글: 가장 최근 발표(06시·18시)부터 찾아 봄
  const brfMid = () => brfGet('mid', async sig => {
    const now = new Date();
    for (let back = 0; back < 2; back++) for (const hh of ['18', '06']) {
      const d = new Date(now); d.setDate(d.getDate() - back); d.setHours(+hh, 30, 0, 0); if (d > now) continue;
      try { const [it] = await wxGet('MidFcstInfoService/getMidFcst', { numOfRows: 1, stnId: 108, tmFc: ymdOf(d) + hh + '00' }, sig); if (it && it.wfSv) return String(it.wfSv); }
      catch (e) { if (isAbort(e) || e.fatal) throw e; }
    }
    return '';
  });
  // 받기: kind = 'route'(경로 전체) 또는 도시 이름. 다 오면(실패해도) 창을 다시 그림
  function brfLoad(kind) {
    const jobs = [brfPwn(), brfNews(), brfMid()];
    if (kind === 'route') { jobs.push(brfSit(108)); for (const [, c] of BRF_ROUTE) jobs.push(brfLand(WC[c][2])); }
    else { const c = WC[kind]; jobs.push(brfSit(BRF_STN[c[3]] || 108), brfLand(c[2])); }
    return Promise.allSettled(jobs).then(rs => {
      const bad = rs.find(r => r.status === 'rejected' && !isAbort(r.reason));
      wx.brfErr = bad && rs.every(r => r.status === 'rejected') ? bad.reason.message : '';
      mapWeatherPaint();
    });
  }
  // 발표 시각 'YYYYMMDDHHMM' → '17시 발표'
  const brfTm = tm => tm && tm.length >= 10 ? `${+tm.slice(8, 10)}시 발표` : '';
  // 기상개황 글 → 줄: (종합)·오늘·내일·모레 줄과 예상 강수량
  function brfSitLines(text, re) {
    const out = []; let rainBlock = false;
    for (let l of String(text || '').split(/\r?\n/)) {
      l = l.trim(); if (!l) continue;
      if (/^□/.test(l)) { out.push({ k: 'sum', t: l.replace(/^□\s*/, '').replace(/^\(종합\)\s*/, '') }); rainBlock = false; continue; }
      if (/^○/.test(l)) { out.push({ k: 'day', t: l.replace(/^○\s*/, '') }); rainBlock = false; continue; }
      if (/^\*\s*예상\s*(강수량|적설)/.test(l)) { out.push({ k: 'amt', t: l.replace(/^\*\s*/, '') }); rainBlock = true; continue; }
      if (rainBlock && /^-/.test(l)) { out.push({ k: 'amt2', t: l.replace(/^-+\s*/, '') }); continue; }
      // 줄이 이어지는 글(앞 줄 끝에 쉼표 등)은 앞 줄에 붙임
      if (out.length && !rainBlock && out[out.length - 1].k !== 'amt') out[out.length - 1].t += ' ' + l;
    }
    // 글피 뒤 줄은 너무 길어서 4줄(종합·오늘·내일·모레)까지 + 강수량은 이 지역(경로) 줄만
    const days = out.filter(x => x.k === 'day').slice(0, 3);
    const amt2 = out.filter(x => x.k === 'amt2' && (!re || re.test(x.t.split(':')[0])));
    const amts = amt2.length ? [...out.filter(x => x.k === 'amt').slice(0, 1), ...amt2] : [];
    return [...out.filter(x => x.k === 'sum'), ...days, ...amts];
  }
  // 육상예보 → [{ when: '내일 오전', wf, rn, ta }] (발표 시각에 따라 첫 칸이 오늘 오전·오후·밤)
  function brfLandRows(items) {
    if (!items || !items.length) return [];
    const tm = String(items[0].announceTime || ''); if (tm.length < 10) return [];
    const h = +tm.slice(8, 10), ann = new Date(+tm.slice(0, 4), +tm.slice(4, 6) - 1, +tm.slice(6, 8));
    const slots = h < 11 ? [[0, '오전'], [0, '오후']] : h < 17 ? [[0, '오후']] : [[0, '밤']];
    for (let d = 1; d <= 4; d++) slots.push([d, '오전'], [d, '오후']);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const shift = Math.round((today - ann) / 86400000), DAY = ['오늘', '내일', '모레', '글피'];
    return items.slice().sort((a, b) => +a.numEf - +b.numEf).map(it => {
      const s = slots[+it.numEf]; if (!s) return null;
      const d = s[0] - shift; if (d < 0 || d > 3) return null; // 이미 지난 칸은 뺌
      return { when: `${DAY[d]} ${s[1]}`, wf: String(it.wf || ''), rn: it.rnSt === '' || it.rnSt == null ? null : +it.rnSt, ta: it.ta === '' || it.ta == null ? null : +it.ta };
    }).filter(Boolean).slice(0, 5);
  }
  // 예비특보 글 → 이 지역 줄만: ['강풍 예비특보 · 5일 오후 · 충청남도(태안, 당진…)']
  function brfPwnLines(text, re) {
    const out = []; let head = '';
    for (const raw of String(text || '').split(/\r?\n/)) {
      const l = raw.trim(); if (!l) continue;
      const hm = l.match(/^\(\d+\)\s*(.+)$/); if (hm) { head = hm[1].trim(); continue; }
      const m = l.match(/^o\s*(.+?)\s*:\s*(.+)$/); if (!m) continue;
      // 바깥 쉼표로만 나눔 (괄호 안에 괄호가 또 있음: '충청남도(태안, 보령(도서제외), …)')
      const parts = []; let depth = 0, cur = '';
      for (const ch of m[2]) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; } else cur += ch; }
      if (cur.trim()) parts.push(cur.trim());
      // 시·도 이름만 보고 고르고, 안쪽 지역은 5곳까지만 (전남은 20곳이 넘을 때가 있음)
      const areas = parts.filter(a => re.test(a.split('(')[0])).map(a => {
        const i = a.indexOf('('); if (i < 0) return a;
        const subs = []; let d = 0, s = '';
        for (const ch of a.slice(i + 1, -1)) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { subs.push(s.trim()); s = ''; } else s += ch; }
        if (s.trim()) subs.push(s.trim());
        const short = subs.map(x => x.replace(/\(.*\)$/, ''));
        return `${a.slice(0, i)}(${short.slice(0, 5).join(', ')}${short.length > 5 ? ` 외 ${short.length - 5}곳` : ''})`;
      });
      if (areas.length) out.push(`${head} · ${m[1].replace(/^\d+월\s*0?/, '').replace(/\(\d+시~\d+시\)/, '')} · ${areas.join(', ')}`);
    }
    return out;
  }
  // 기상속보(안개·폭염 등): 12시간 안의 것 중 이 지역 이름이 들어간 것만 → [{ title, lines }]
  //   (같은 제목은 가장 최근 것 하나만. 안개 속보는 새벽에 나와 그날 오전까지라 6시간 지난 것은 뺌)
  function brfNewsItems(items, re) {
    const out = [], since = Date.now() - 6 * 3600000, seen = new Set();
    const list = (items || []).slice().sort((a, b) => String(b.tmFc || '').localeCompare(String(a.tmFc || '')));
    for (const it of list) {
      const tm = String(it.tmFc || ''); if (tm.length < 12 || baseMs(tm) < since) continue;
      const text = String(it.ann || ''); if (!re.test(text)) continue;
      const title = (text.match(/<([^>]+)>/) || [])[1] || '기상속보';
      if (seen.has(title)) continue; seen.add(title);
      // (전망) 줄과 그 뒤 '- 특히 …' 줄
      const lines = text.split(/\r?\n/).map(s => s.trim()).filter(s => /^○\s*\(전망\)/.test(s) || /^-\s*특히/.test(s)).map(s => s.replace(/^○\s*\(전망\)\s*/, '').replace(/^-\s*/, ''));
      out.push({ title, lines: lines.length ? lines : [] });
      if (out.length >= 2) break;
    }
    return out;
  }
  const brfLandText = r => `${r.wf}${r.rn ? ` ${r.rn}%` : ''}${r.ta != null ? ` · ${r.ta}°` : ''}`;
  // 브리핑 내용 (화면용 html, 읽기용 글)
  function brfBuild(kind) {
    const route = kind === 'route', c = route ? null : WC[kind];
    const key = route ? null : c[3], re = route ? /서울|인천|경기|충청|충남|충북|대전|세종|전북|전라북도|광주|전남|전라남도/ : (BRF_PROV[key] || /./);
    const sit = brfVal('sit' + (route ? 108 : (BRF_STN[key] || 108))), pwn = brfVal('pwn'), news = brfVal('news'), mid = brfVal('mid');
    const lands = route ? BRF_ROUTE.map(([, city]) => [city, brfLandRows(brfVal('land' + WC[city][2]))]) : [[wxFavLabel(kind), brfLandRows(brfVal('land' + c[2]))]];
    const sitL = sit ? brfSitLines(sit.text, route ? re : null) : [], pwnL = pwn ? brfPwnLines(pwn.text, re) : [], newsL = brfNewsItems(news, re);
    const warnL = wx.warn ? wx.warn.lines.filter(l => re.test(l)) : [];
    const office = route ? '기상청' : `${BRF_NAME[key] || ''} 기상청`;
    let h = '', say = [];
    // 0. 듣기 맨 앞: 이 도시 초단기예보 앞으로 6시간 요약 (화면에는 창 위쪽 띠에 이미 있음)
    if (!route) { const us = wxUltraSummary(wxUltraHours(wxGrid(c[0], c[1]))); if (us) say.push(`${wxFavLabel(kind)}, ${us.say}`); }
    // 1. 기상청 해설
    if (sitL.length) {
      h += `<div class="brf-sec"><div class="brf-h">📋 ${esc(office)} 해설 <small>${esc(brfTm(sit.tm))}</small></div>` + sitL.map(x => `<div class="brf-l ${x.k}">${esc(x.t)}</div>`).join('') + '</div>';
      say.push(...sitL.map(x => x.t));
    } else if (sit === undefined) h += '<div class="brf-sec muted">기상청 해설 받는 중…</div>';
    // 2. 지역 예보 (육상예보)
    const landRows = lands.filter(([, rows]) => rows.length);
    if (landRows.length) {
      h += `<div class="brf-sec"><div class="brf-h">🗺 ${route ? '경로 지역 예보' : esc(wxFavLabel(kind)) + ' 예보'}</div>` + landRows.map(([n, rows]) => route
        ? `<div class="brf-land"><b>${esc(n)}</b><span>${rows.slice(0, 3).map(r => `${esc(r.when)} ${esc(brfLandText(r))}`).join(' → ')}</span></div>`
        : rows.map(r => `<div class="brf-land"><b>${esc(r.when)}</b><span>${esc(brfLandText(r))}</span></div>`).join('')).join('') + '</div>';
      for (const [n, rows] of landRows) say.push(`${n}, ${rows.slice(0, route ? 3 : 4).map(r => `${r.when} ${r.wf}${r.rn ? ', 강수확률 ' + r.rn + '퍼센트' : ''}`).join('. ')}`);
    }
    // 3. 특보·예비특보
    if (warnL.length || pwnL.length) {
      h += '<div class="brf-sec warn"><div class="brf-h">⚠ 특보</div>' + warnL.map(l => `<div class="brf-l">${esc(l)}</div>`).join('') + pwnL.map(l => `<div class="brf-l">${esc(l)}</div>`).join('') + '</div>';
      say.push(...warnL.map(l => '발효 중, ' + l), ...pwnL);
    }
    // 4. 기상속보 (안개 등)
    if (newsL.length) {
      h += '<div class="brf-sec"><div class="brf-h">🌫 기상속보</div>' + newsL.map(n => `<div class="brf-l"><b>${esc(n.title)}</b>${n.lines.map(l => ' ' + esc(l)).join('')}</div>`).join('') + '</div>';
      say.push(...newsL.map(n => `${n.title}. ${n.lines.join(' ')}`));
    }
    // 5. 이번 주 전망 (화면에만, 읽기는 길어서 뺌)
    if (mid) h += '<div class="brf-sec"><div class="brf-h">📅 이번 주 전망</div>' + mid.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(s => `<div class="brf-l">${esc(s.replace(/^○\s*/, ''))}</div>`).join('') + '</div>';
    if (!h) h = `<div class="brf-sec muted">${wx.brfErr ? '⚠ ' + esc(wx.brfErr) : '기상청 브리핑 받는 중…'}</div>`;
    return { html: h, say: say.filter(Boolean) };
  }
  // 읽기용으로 다듬기: 기호·괄호 시간 빼고, 단위는 말로
  function brfSpeakText(lines) {
    return lines.map(t => String(t)
      .replace(/[□○*]/g, '').replace(/\((종합|오늘|내일|모레|글피|그글피)[^)]*\)/g, '$1,')
      .replace(/\(\d{1,2}~\d{1,2}시\)/g, '').replace(/\([^)]*\)/g, '')
      .replace(/(\d+)\s*~\s*(\d+)\s*mm/g, '$1에서 $2밀리').replace(/(\d+)\s*mm/g, '$1밀리').replace(/(\d+)\s*cm/g, '$1센티')
      .replace(/(-?\d+)\s*~\s*(-?\d+)\s*℃/g, '$1에서 $2도').replace(/℃/g, '도').replace(/~/g, '에서 ')
      .replace(/([가-힣])\.([가-힣])/g, '$1, $2').replace(/\//g, ', ').replace(/·/g, ', ').replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  }
  // 🔊 읽기: 휴대폰에 있는 한국어 목소리로. 다시 누르면 멈춤
  // brfRun: 읽기 회차 번호 (멈춘 뒤 새로 읽을 때, 이전 회차의 '끝남' 알림이 새 읽기 표시를 끄지 않게)
  let brfSpeaking = false, brfRun = 0;
  const brfHomeLabel = () => brfSpeaking ? '⏹ 브리핑 읽기 그만' : '📋 기상청 경로 브리핑';
  // 읽는 중 표시: 지도 창 버튼 + 메인 화면 카드 버튼
  function brfUi() { mapWeatherPaint(); $$('.hw-brf').forEach(b => { b.textContent = brfHomeLabel(); b.classList.toggle('on', brfSpeaking); }); }
  function brfSay(lines) {
    const ss = window.speechSynthesis; if (!ss || !window.SpeechSynthesisUtterance) { mapToast('이 휴대폰은 읽어 주기를 지원하지 않아요'); return; }
    if (brfSpeaking || ss.speaking) { brfRun++; ss.cancel(); brfSpeaking = false; brfUi(); return; }
    const parts = brfSpeakText(lines); if (!parts.length) { mapToast('읽을 브리핑이 아직 없어요'); return; }
    const voice = (ss.getVoices() || []).find(v => /^ko/i.test(v.lang)), run = ++brfRun;
    brfSpeaking = true;
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p); u.lang = 'ko-KR'; if (voice) u.voice = voice; u.rate = 1;
      if (i === parts.length - 1) u.onend = u.onerror = () => { if (run !== brfRun) return; brfSpeaking = false; brfUi(); };
      ss.speak(u);
    });
    brfUi();
  }
  // [📋 기상청 브리핑 | 🔊 듣기]는 한 묶음(붙은 버튼), [📡 레이더영상]은 따로
  const brfBar = (open) => `<div class="wx-brf-bar"><div class="brf-grp"><button data-brf class="${open ? 'on' : ''}">📋 기상청 브리핑</button><button data-say class="${brfSpeaking ? 'on' : ''}">${brfSpeaking ? '⏹ 그만' : '🔊 듣기'}</button></div><button data-rdr>📡 레이더영상</button></div>`;
  // 경로 전체 브리핑 창 (메인 화면 날씨 카드에서): 지도 아래 창으로
  function brfRouteOpen() {
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet wx-sheet';
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.brf = true; histOverlay();
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      if (e.target.closest('[data-rdr]')) { rdrOpen({ route: true }); return; }
      if (e.target.closest('[data-say]')) { if (brfSpeaking) { brfSay([]); return; } brfLoad('route').then(() => brfSay(brfBuild('route').say)); }
    });
    el.innerHTML = brfRouteHtml();
    wxWarn().then(() => mapWeatherPaint(), () => {});
    brfLoad('route');
  }
  const brfRouteHtml = () => `<div class="ms-head"><b>📋 경로 날씨 브리핑 <small>수도권 → 충청 → 전북 → 광주</small></b><button class="ms-x" title="닫기">✕</button></div>
    <div class="wx-brf-bar"><button data-say class="${brfSpeaking ? 'on' : ''}">${brfSpeaking ? '⏹ 그만' : '🔊 듣기'}</button><button data-rdr>📡 레이더영상</button></div><div class="wx-body"><div class="wx-brf">${brfBuild('route').html}</div><div class="wx-src">기상청 기상개황·육상예보·기상특보·기상속보·중기예보</div></div>`;
  // ---------- 📡 비구름 레이더 (기상청 레이더 합성영상, 5분마다 한 장) ----------
  // 지난 1시간을 10분 간격 7장으로 돌려 봄 (비구름이 어느 쪽으로 가는지). 그림 주소 목록만 기상청 API로 받고, 그림은 기상청 누리집에서 바로 (https)
  // 창을 열 때만 받음 (한 장 약 30KB, 7장). 처음엔 '경로 확대'(서해 ~ 서울 ~ 광주를 크게), [전국]으로 바꿀 수 있음 (고른 쪽 기억)
  const RDR_TTL = 5 * 60000, RDR_N = 7, RDR_STEP = 10;
  // 그림 위 도시 점: 그림(635×620 픽셀) 안의 x·y. 기상청 격자와 같은 람베르트 도법이라 제주·울릉도 자리로 맞춰 계산함 (1km ≈ 0.578픽셀)
  //   'l': 이름표를 점 오른쪽(기본) 대신 왼쪽에 (서울과 겹치지 않게). 경로 확대 범위는 CSS .rdr-pic.crop 쪽에
  const RDR_MK = [['서울', 309.4, 197.0], ['인천', 296.0, 204.0, 'l'], ['수원', 312.2, 215.9], ['천안', 316.9, 244.0], ['전주', 319.5, 306.3], ['광주', 304.8, 348.3]];
  wx.rdr = null; // { t: 받은 때, frames: [{ url, time: 'YYYYMMDDHHMM' }] }
  let rdrView = store.str('wx.rdrView') === 'all' ? 'all' : 'route', rdrIdx = 0, rdrPlay = true, rdrTimer = null;
  const rdrKey = ms => { const d = new Date(ms); return ymdOf(d) + p2(d.getHours()) + p2(d.getMinutes()); };
  const rdrHM = t => `${t.slice(8, 10)}:${t.slice(10, 12)}`;
  // 응답의 그림 주소 목록이 배열이든 '[a, b]' 글자든 주소만 뽑음
  const rdrUrls = items => [...new Set(JSON.stringify(items).match(/https?:[^"\\\]\s,]+?RDR_CMP_WRC_\d{12}\.png/g) || [])];
  function rdrLoad() {
    if (wx.rdr && Date.now() - wx.rdr.t < RDR_TTL) return Promise.resolve(wx.rdr);
    return shared('rdr', sig => (async () => {
      const now = new Date(), get = ymd => wxGet('RadarImgInfoService/getCmpImg', { numOfRows: 10, data: 'CMP_WRC', time: ymd }, sig).then(rdrUrls);
      let urls = await get(ymdOf(now));
      // 자정 막 지나면 오늘 그림이 모자라서 어제 것도
      if (now.getHours() < 2) urls = [...(await get(dayAfter(-1)).catch(() => [])), ...urls];
      const all = urls.map(u => ({ url: u.replace(/^http:/, 'https:'), time: u.match(/(\d{12})\.png/)[1] })).sort((a, b) => a.time.localeCompare(b.time));
      if (!all.length) throw new Error('레이더 그림이 아직 없어요');
      // 가장 최근 그림부터 10분씩 거슬러 7장 (빠진 시각은 건너뜀)
      const byT = new Map(all.map(f => [f.time, f])), lt = baseMs(all[all.length - 1].time), frames = [];
      for (let i = RDR_N - 1; i >= 0; i--) { const f = byT.get(rdrKey(lt - i * RDR_STEP * 60000)); if (f) frames.push(f); }
      wx.rdr = { t: Date.now(), frames }; return wx.rdr;
    })());
  }
  function rdrHtml(frames, err) {
    // 제목 옆: 실제로 받은 범위와 장 수 (기상청 쪽에 빠진 시각이 있으면 7장보다 적고 범위도 짧음)
    const span = frames && frames.length ? ` · ${frames.length > 1 ? rdrHM(frames[0].time) + '~' : ''}${rdrHM(frames[frames.length - 1].time)} · ${frames.length}장` : '';
    const head = `<div class="ms-head"><b>📡 레이더영상 <small>기상청${span}</small></b><button class="ms-x" title="닫기">✕</button></div>`
      + `<div class="wx-srcs"><button data-rview="route" class="${rdrView === 'route' ? 'on' : ''}">경로 확대</button><button data-rview="all" class="${rdrView === 'all' ? 'on' : ''}">전국</button></div>`;
    if (!frames) return `${head}<div class="wx-body"><div class="muted">${err ? '⚠ ' + esc(err) : '레이더 그림 받는 중…'}</div></div>`;
    // 가장 최근 그림(base)은 늘 밑에 깔아 둠: 아직 못 받은 장면 차례에도 빈칸이 되지 않게
    const imgs = frames.map((f, i) => `<img src="${esc(f.url)}" data-i="${i}" class="${i === frames.length - 1 ? 'base' : ''}" alt="">`).join('');
    const mks = RDR_MK.map(([n, x, y, side]) => `<span class="rdr-mk${side ? ' ' + side : ''}" style="left:${(x / 635 * 100).toFixed(2)}%;top:${(y / 620 * 100).toFixed(2)}%"><i></i>${n}</span>`).join('');
    return `${head}<div class="wx-body"><div class="rdr-pic${rdrView === 'route' ? ' crop' : ''}"><div class="rdr-layer">${imgs}${mks}</div><span class="rdr-time"></span></div>
      <div class="rdr-ctl"><button data-rplay></button><input class="rdr-range" type="range" min="0" max="${frames.length - 1}" step="1"><span class="rdr-ago"></span></div>
      <div class="rdr-leg"><span><i style="background:#00b4ff"></i>~1</span><span><i style="background:#00c800"></i>1~5</span><span><i style="background:#ffd200"></i>5~10</span><span><i style="background:#ee0000"></i>10~30</span><span><i style="background:#9a00ff"></i>30~</span><small>mm/시간</small></div>
      <div class="wx-src">기상청 레이더 합성영상 · 10분 간격 · 비·눈이 오는 곳만 색으로 보여요 (구름만 낀 곳은 안 보임)</div></div>`;
  }
  // 다 받은 그림인지 (받는 중이거나 받지 못한 그림은 false)
  const rdrOk = im => !!im && im.complete && im.naturalWidth > 0;
  // 고른 장면만 보이게 + 시각·몇 분 전·재생 버튼·막대
  //   고른 그림을 아직 못 받았으면 밑에 깐 최근 그림도 가림 (다른 시각 그림이 그 시각인 척 보이지 않게) + '받는 중…'
  function rdrPaint(el) {
    const fr = wx.rdr && wx.rdr.frames, pic = $('.rdr-pic', el); if (!fr || !fr.length || !pic) return;
    const f = fr[rdrIdx] || fr[fr.length - 1], ago = Math.round((Date.now() - baseMs(f.time)) / 60000);
    const im = $(`img[data-i="${rdrIdx}"]`, pic), ok = rdrOk(im);
    $$('img', pic).forEach(x => x.classList.toggle('on', +x.dataset.i === rdrIdx));
    pic.classList.toggle('wait', !ok);
    $('.rdr-time', el).textContent = rdrHM(f.time) + (ok ? '' : im && im.dataset.bad ? ' 못 받음' : ' 받는 중…');
    $('.rdr-ago', el).textContent = rdrIdx === fr.length - 1 ? `가장 최근 · ${ago}분 전` : `${ago}분 전`;
    $('.rdr-range', el).value = rdrIdx;
    $('[data-rplay]', el).textContent = rdrPlay ? '⏸' : '▶';
  }
  // 0.7초마다 다음 장, 가장 최근 장에서는 1.8초 멈춤. 다 받은 그림만 (받는 중·실패한 그림은 건너뜀, 받는 대로 끼워 넣음)
  //   다른 장을 하나도 못 받았으면 지금 장에 머묾. 창을 닫으면 멈춤
  function rdrTick(el) {
    clearTimeout(rdrTimer);
    const fr = wx.rdr && wx.rdr.frames; if (!rdrPlay || mapSheet.el !== el || !fr || fr.length < 2) return;
    const last = fr.length - 1;
    rdrTimer = setTimeout(() => {
      if (mapSheet.el !== el || !rdrPlay) return;
      let i = rdrIdx;
      for (let n = 0; n < last; n++) { const j = i >= last ? 0 : i + 1; i = j; if (rdrOk($(`img[data-i="${j}"]`, el))) break; }
      if (rdrOk($(`img[data-i="${i}"]`, el))) rdrIdx = i;
      rdrPaint(el); rdrTick(el);
    }, rdrIdx === last ? 1800 : 700);
  }
  // back: 레이더를 연 창 (✕·뒤로 가기 때 그 창으로 돌아감). { wx: 도시, cs: 출처, brf: 브리핑 펼침 } / { route: true } / 없음(메인 화면에서) = 그냥 닫힘
  function rdrOpen(back) {
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet wx-sheet';
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.rdr = true; mapSheet.rdrBack = back || null; histOverlay();
    rdrPlay = true;
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { if (!mapSheetBack()) mapSheetClose(); return; }
      const v = e.target.closest('[data-rview]');
      if (v) {
        rdrView = v.dataset.rview; store.set('wx.rdrView', rdrView);
        $$('[data-rview]', el).forEach(b => b.classList.toggle('on', b === v));
        const pic = $('.rdr-pic', el); if (pic) pic.classList.toggle('crop', rdrView === 'route');
        return;
      }
      if (e.target.closest('[data-rplay]')) { rdrPlay = !rdrPlay; rdrPaint(el); rdrTick(el); }
    });
    // 막대를 움직이면 멈추고 그 장면
    el.addEventListener('input', e => { if (e.target.classList.contains('rdr-range')) { rdrPlay = false; rdrIdx = +e.target.value; rdrPaint(el); rdrTick(el); } });
    // 그림이 다 오거나 실패하면: 지금 고른 장이면 '받는 중…'을 바로 바꿈
    el.addEventListener('error', e => { if (e.target.tagName === 'IMG') { e.target.dataset.bad = '1'; if (+e.target.dataset.i === rdrIdx) rdrPaint(el); } }, true);
    el.addEventListener('load', e => { if (e.target.tagName === 'IMG' && +e.target.dataset.i === rdrIdx) rdrPaint(el); }, true);
    el.innerHTML = rdrHtml(null);
    rdrLoad().then(r => {
      if (mapSheet.el !== el) return;
      rdrIdx = r.frames.length - 1; el.innerHTML = rdrHtml(r.frames); rdrPaint(el); rdrTick(el);
    }, e => { if (!isAbort(e) && mapSheet.el === el) el.innerHTML = rdrHtml(null, e.message); });
  }
  // 레이더 창을 닫고 연 창으로 돌아감 (도시 날씨 창은 고른 출처·브리핑 펼침도 그대로). 돌아갈 창이 없으면 false
  function mapSheetBack() {
    const b = mapSheet.rdr && mapSheet.rdrBack; if (!b) return false;
    if (b.route) { brfRouteOpen(); return true; }
    if (b.wx && WC[b.wx]) {
      wxCityOpen(b.wx);
      if (b.cs && b.cs !== 'kma') wxCitySrc(b.wx, b.cs);
      if (b.brf) { wx.brfOpen = b.wx; mapWeatherPaint(); }
      return true;
    }
    return false;
  }
  // 🔊 날씨 브리핑 자동 읽기 (설정, 기본 끔): 하루 중 처음 화면을 누를 때 경로 브리핑을 읽음
  //   (휴대폰 브라우저는 화면을 한 번 누르기 전에는 소리를 낼 수 없어서 '처음 누를 때')
  let brfAuto = store.str('ui.brfAuto') === '1';
  const paintBrfAuto = () => $$('#brfSeg button').forEach(b => b.classList.toggle('on', (b.dataset.brfauto === '1') === brfAuto));
  $('#brfSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-brfauto]'); if (!b) return;
    brfAuto = b.dataset.brfauto === '1'; store.set('ui.brfAuto', brfAuto ? '1' : '0'); paintBrfAuto();
    // 켤 때는 오늘 이미 지나간 것으로 (설정을 누른 손가락에 바로 읽기 시작하지 않게, 내일 처음 누를 때부터)
    if (brfAuto) store.set('brf.autoDay', ymdOf(new Date()));
  });
  paintBrfAuto();
  document.addEventListener('pointerdown', e => {
    if (!brfAuto || !navigator.onLine || brfSpeaking || state.mode === 'bb' || (e.target.closest && e.target.closest('#brfSeg, [data-brfgo], [data-say]'))) return;
    const today = ymdOf(new Date()); if (store.str('brf.autoDay') === today) return;
    store.set('brf.autoDay', today);
    brfLoad('route').then(() => { const s = brfBuild('route').say; if (s.length && !brfSpeaking) brfSay(s); });
  }, { capture: true });

  // 값 읽기
  const wxAmt = s => { s = String(s == null ? '' : s); if (!s || /없음/.test(s)) return 0; const m = /[\d.]+/.exec(s); return !m ? 0 : /미만/.test(s) ? 0.5 : +m[0]; };
  const WX_RANK = { rain: 1, mix: 2, snow: 3 };
  const ptyKind = v => ({ 1: 'rain', 2: 'mix', 3: 'snow', 4: 'rain', 5: 'rain', 6: 'mix', 7: 'snow' })[+v] || '';
  function wxIcon(kind, sky, hour) {
    if (kind === 'rain') return '🌧️'; if (kind === 'mix') return '🌨️'; if (kind === 'snow') return '❄️';
    const night = hour < 6 || hour >= 19;
    return +sky === 4 ? '☁️' : +sky === 3 ? (night ? '☁️' : '⛅') : (night ? '🌙' : '☀️');
  }
  const wfIcon = wf => /눈/.test(wf || '') ? (/비/.test(wf) ? '🌨️' : '❄️') : /비|소나기/.test(wf || '') ? '🌧️' : /흐림/.test(wf || '') ? '☁️' : /구름/.test(wf || '') ? '⛅' : '☀️';
  const amtText = (rain, snow) => [rain > 0 ? `${rain < 1 ? '1mm 미만' : Math.round(rain * 10) / 10 + 'mm'}` : '', snow > 0 ? `❄${snow < 1 ? '1cm 미만' : Math.round(snow * 10) / 10 + 'cm'}` : ''].filter(Boolean).join(' ');
  // 오전(0~12시)·오후(12~24시) 요약: 가장 나쁜 강수 형태, 최고 강수확률, 강수량·적설 합계, 기온 범위
  function wxPeriod(hours, date, pm) {
    const hs = (hours || []).filter(h => h.date === date && (pm ? +h.time >= 1200 : +h.time < 1200)); if (!hs.length) return null;
    let kind = '', pop = null, rain = 0, snow = 0, tmin = Infinity, tmax = -Infinity; const skies = {}; // pop: 강수확률이 없는 자료(일본 모델)면 null → '–'
    for (const h of hs) {
      const k = ptyKind(h.PTY); if (k && (!kind || WX_RANK[k] > WX_RANK[kind])) kind = k;
      if (h.POP != null && h.POP !== '') pop = Math.max(pop || 0, +h.POP || 0); rain += wxAmt(h.PCP); snow += wxAmt(h.SNO);
      if (h.TMP != null) { tmin = Math.min(tmin, +h.TMP); tmax = Math.max(tmax, +h.TMP); }
      skies[h.SKY] = (skies[h.SKY] || 0) + 1;
    }
    const sky = Object.keys(skies).sort((a, b) => skies[b] - skies[a])[0];
    return { kind, pop, rain, snow, tmin, tmax, icon: wxIcon(kind, sky, pm ? 14 : 9) };
  }
  // 지금(또는 3시간 뒤) 한 시간: 초단기예보
  function wxNow(g, ahead = 0) {
    const h = ultraRow(wx.ultra.get(gkey(g)), ahead); if (!h) return null; // 그 시각 예보가 없으면(지난 예보뿐) 비워 둠
    const kind = ptyKind(h.PTY), rain = wxAmt(h.RN1);
    return { kind, rain, snow: 0, temp: h.T1H != null ? Math.round(+h.T1H) : null, icon: wxIcon(kind, h.SKY, +String(h.time).slice(0, 2)), reh: h.REH, wsd: h.WSD };
  }
  // ---------- 초단기예보 앞으로 6시간 (1시간 간격): 도시 창 띠 + 한 줄 요약 ----------
  // 지금 시각 줄부터 (지난 시간은 뺌). 기온(T1H)이 있는 줄만
  function wxUltraHours(g) {
    const u = wx.ultra.get(gkey(g)); if (!u || !u.hours) return [];
    const key = hourKey(new Date());
    return u.hours.filter(h => h.date + h.time >= key && h.T1H != null).slice(0, 6);
  }
  // 바람 9m/s 넘으면 💨 (화물차·SUV가 흔들리는 정도), 낙뢰(LGT)가 있으면 ⚡
  const WX_WIND = 9;
  const uHour = h => +String(h.time).slice(0, 2);
  // 한 줄 요약: { html: 화면용(아이콘 포함), say: 읽기용 } / 자료가 없으면 null
  function wxUltraSummary(hrs) {
    if (!hrs.length) return null;
    const kinds = hrs.map(h => ptyKind(h.PTY)), wetAmt = hrs.filter((h, i) => kinds[i]).map(h => wxAmt(h.RN1));
    const maxAmt = wetAmt.length ? Math.max(...wetAmt) : 0;
    const amt = maxAmt > 0 ? ` · 1시간 ${maxAmt < 1 ? '1mm 미만' : Math.round(maxAmt * 10) / 10 + 'mm'}` : '';
    const amtSay = maxAmt > 0 ? `, 1시간에 ${maxAmt < 1 ? '1밀리 미만' : Math.round(maxAmt * 10) / 10 + '밀리'}` : '';
    let icon, text, say;
    if (kinds[0]) {
      // 지금 오는 중: 그치는 시각 또는 계속
      const k = kinds[0], i = kinds.findIndex(x => !x);
      if (i > 0) { icon = '☂'; text = `${josa(KNAME[k], '은', '는')} ${uHour(hrs[i])}시쯤 그쳐요${amt}`; say = `${josa(KNAME[k], '은', '는')} ${uHour(hrs[i])}시쯤 그쳐요${amtSay}`; }
      else { icon = k === 'snow' ? '❄' : '🌧'; text = `앞으로 6시간 계속 ${KNAME[k]}${amt}`; say = `앞으로 6시간 동안 계속 ${josa(KNAME[k], '이', '가')} 와요${amtSay}`; }
    } else {
      const i = kinds.findIndex(x => x);
      if (i > 0) { const k = kinds[i]; icon = k === 'snow' ? '❄' : '🌧'; text = `${i}시간 뒤(${uHour(hrs[i])}시)부터 ${KNAME[k]}${amt}`; say = `${i}시간 뒤, ${uHour(hrs[i])}시부터 ${KNAME[k]}${amtSay}`; }
      else { icon = '🌤'; text = '앞으로 6시간 비·눈 소식 없어요'; say = '앞으로 6시간 동안 비나 눈 소식은 없어요'; }
    }
    // 낙뢰·강풍은 뒤에 덧붙임
    const lg = hrs.find(h => +h.LGT > 0), wmax = Math.max(...hrs.map(h => +h.WSD || 0));
    if (lg) { text += ` · ⚡ 낙뢰 ${uHour(lg)}시`; say += `. ${uHour(lg)}시쯤 낙뢰`; }
    if (wmax >= WX_WIND) { text += ` · 💨 바람 ${Math.round(wmax)}m/s`; say += `. 바람 초속 ${Math.round(wmax)}미터`; }
    const wet = kinds.some(Boolean) || !!lg || wmax >= WX_WIND;
    return { html: `<div class="wx-usum${wet ? ' wet' : ''}">${icon} ${esc(text)}</div>`, say };
  }
  // 띠 한 칸: 시각, 아이콘, 기온, 1시간 강수량(없으면 비움), ⚡·💨
  //   obs: 맨 앞에 '실측' 칸이 있으면 첫 예보 칸도 '지금' 대신 시각으로 (지금 = 실측과 헷갈리지 않게)
  const wxUltraStrip = (hrs, obs) => hrs.map((h, i) => {
    const k = ptyKind(h.PTY), a = amtText(wxAmt(h.RN1), 0), mark = (+h.LGT > 0 ? '⚡' : '') + (+h.WSD >= WX_WIND ? '💨' : '');
    return `<div class="wx-h${k ? ' wet' : ''}" data-wxd="u:${h.date + h.time}"><small>${i === 0 && !obs ? '지금' : uHour(h) + '시'}</small><span class="ic">${wxIcon(k, h.SKY, uHour(h))}</span><b>${Math.round(+h.T1H)}°</b><small>${a || '&nbsp;'}${mark ? ' ' + mark : ''}</small></div>`;
  }).join('');
  // ---------- 도시 창 시간별 칸을 누르면: 그 칸 줄 아래에 자세히 (실측 · 초단기예보 · 단기예보/다른 나라 모델) ----------
  //   wx.det = { city, k } — k: 'o' 실측, 'u:날짜시각' 초단기예보, 'v:날짜시각' 단기예보(다른 출처면 그 모델)
  //   이미 받은 자료로만 그림 (기상청을 더 부르지 않음). 같은 칸을 다시 누르면 접힘
  wx.det = null;
  const PTY_NAME = { 1: '비', 2: '비/눈', 3: '눈', 4: '소나기', 5: '빗방울', 6: '빗방울·눈날림', 7: '눈날림' };
  const SKY_NAME = { 1: '맑음', 3: '구름많음', 4: '흐림' };
  const DIR16 = ['북', '북북동', '북동', '동북동', '동', '동남동', '남동', '남남동', '남', '남남서', '남서', '서남서', '서', '서북서', '북서', '북북서'];
  // 바람이 불어오는 방향 (기상청 VEC: 북 0°, 시계 방향) → '북서풍'
  const windDir = v => v == null || v === '' || isNaN(+v) ? '' : DIR16[Math.round(+v / 22.5) % 16] + '풍';
  // 기상청 겨울철 체감온도: 기온 10° 이하, 바람 1.3m/s 이상일 때만 (그 밖엔 기온과 거의 같음)
  function feelsLike(t, w) {
    t = +t; w = +w; if (isNaN(t) || isNaN(w) || t > 10 || w < 1.3) return null;
    const v = Math.pow(w * 3.6, 0.16);
    return Math.round((13.12 + 0.6215 * t - 11.37 * v + 0.3965 * t * v) * 10) / 10;
  }
  const num1 = x => Math.round(+x * 10) / 10;
  // 자세히 상자 HTML. 자료가 없으면 ''
  function wxDetHtml(name, k) {
    const c = WC[name]; if (!c) return '';
    if (k.startsWith('p:')) return wxPerDetHtml(name, k.slice(2, 10), k.endsWith(':pm'));
    if (k.startsWith('m:')) return wxMidDetHtml(name, k.slice(2));
    const g = wxGrid(c[0], c[1]), kma = wx.cs === 'kma';
    let h = null, title = '', temp, rain = 0, snow = 0, note = '';
    if (k === 'o') {
      const n = kma && wx.ncst.get(gkey(g)); if (!n) return '';
      h = n.obs; temp = h.T1H; rain = wxAmt(h.RN1);
      title = `🟢 실측 ${+n.base.slice(8, 10)}시 관측 <small>기상청 초단기실황</small>`;
      note = '※ 근처 관측소 값을 5km 격자로 계산한 값이라 실제 그 자리와 조금 다를 수 있어요';
    } else if (k.startsWith('u:')) {
      const u = kma && wx.ultra.get(gkey(g)); h = u && u.hours.find(x => x.date + x.time === k.slice(2)); if (!h) return '';
      temp = h.T1H; rain = wxAmt(h.RN1);
      title = `🕐 ${uHour(h)}시 예보 <small>기상청 초단기예보 · ${baseHM(u.base)} 발표</small>`;
    } else if (k.startsWith('v:')) {
      const hs = kma ? (v => vilUsable(v) ? v.hours : null)(wx.vil.get(gkey(g))) : omRows(name, wx.cs);
      h = hs && hs.find(x => x.date + x.time === k.slice(2)); if (!h) return '';
      temp = h.TMP; rain = wxAmt(h.PCP); snow = wxAmt(h.SNO);
      const v = kma && wx.vil.get(gkey(g));
      title = `🕐 ${dateLabel(h.date)} ${+h.time.slice(0, 2)}시 예보 <small>${kma ? `기상청 단기예보 · ${+v.baseTime.slice(0, 2)}시 발표` : esc(OM_MODEL[wx.cs][1]) + ' 모델'}</small>`;
    } else return '';
    const rows = [];
    const fl = feelsLike(temp, h.WSD);
    if (temp != null && temp !== '') rows.push(['기온', `<b>${num1(temp)}°</b>${fl != null ? ` <span class="wxd-sub">체감 ${fl}°</span>` : ''}`]);
    // 날씨: 하늘(예보만) + 비·눈 + 양
    const pty = PTY_NAME[+h.PTY] || '', amt = amtText(rain, snow);
    const sky = k !== 'o' && SKY_NAME[+h.SKY] ? SKY_NAME[+h.SKY] : '';
    const wet = pty ? `${pty}${amt ? ` (${k.startsWith('v:') ? '' : '1시간 '}${amt})` : ''}` : '강수 없음';
    rows.push(['날씨', [sky, wet].filter(Boolean).join(' · ')]);
    if (h.POP != null && h.POP !== '') rows.push(['강수확률', `${h.POP}%`]);
    if (h.WSD != null && h.WSD !== '') rows.push(['바람', `${[windDir(h.VEC), num1(h.WSD) + 'm/s'].filter(Boolean).join(' ')}${+h.WSD >= WX_WIND ? ' 💨 강한 바람' : ''}`]);
    if (h.REH != null && h.REH !== '') rows.push(['습도', `${h.REH}%`]);
    const lgt = +h.LGT > 0 ? '<div class="wxd-warn">⚡ 낙뢰 가능성 있어요</div>' : '';
    return `<div class="wx-det"><div class="wxd-t">${title}</div>${rows.map(([a, b]) => `<div class="wxd-r"><span>${a}</span><span>${b}</span></div>`).join('')}${lgt}${note ? `<div class="wxd-note">${note}</div>` : ''}</div>`;
  }
  // ---------- 오늘·내일… 오전/오후 칸 자세히: 그 반나절의 1시간(뒤 날은 3시간) 자료로 ----------
  const DAY_WORD = ['오늘', '내일', '모레', '글피', '그글피'];
  const dayWord = ymd => { const i = [0, 1, 2, 3, 4].find(n => dayAfter(n) === ymd); return i != null ? `${DAY_WORD[i]} ${dateLabel(ymd)}` : dateLabel(ymd); };
  const hMs = h => new Date(+h.date.slice(0, 4), +h.date.slice(4, 6) - 1, +h.date.slice(6, 8), +h.time.slice(0, 2)).getTime();
  // 시각 글자: 끝 시각이 0시면 '자정' (22시~자정), 시작이면 0시
  const hLbl = (ms, end) => { const d = new Date(ms); return end && d.getHours() === 0 ? '자정' : d.getHours() + '시'; };
  // 이어지는 시간끼리 묶기: [{ a: 첫 시각 ms, b: 끝 시각 ms(마지막 칸 + 간격), hs }]
  function hourSpans(hs, test) {
    const out = []; let cur = null;
    hs.forEach((h, i) => {
      if (!test(h, i)) { cur = null; return; }
      const step = (hs[i + 1] ? hMs(hs[i + 1]) - hMs(h) : i ? hMs(h) - hMs(hs[i - 1]) : 3600000) || 3600000;
      if (!cur) { cur = { a: hMs(h), b: 0, hs: [] }; out.push(cur); }
      cur.hs.push(h); cur.b = hMs(h) + step;
    });
    return out;
  }
  const spanText = s => `${hLbl(s.a)}~${hLbl(s.b, true)}`;
  // 가장 큰 값과 그 시각
  const peakOf = (hs, f) => hs.reduce((best, h) => { const v = f(h); return v != null && !isNaN(v) && (!best || v > best.v) ? { v, h } : best; }, null);
  function wxPerDetHtml(name, ymd, pm) {
    const c = WC[name], g = wxGrid(c[0], c[1]), kma = wx.cs === 'kma', v = kma && wx.vil.get(gkey(g));
    const all = kma ? (vilUsable(v) ? v.hours : null) : omRows(name, wx.cs); if (!all) return '';
    const full = all.filter(h => h.TMP != null && h.TMP !== '');
    const hs = full.filter(h => h.date === ymd && (pm ? +h.time >= 1200 : +h.time < 1200)); if (!hs.length) return '';
    const T = h => +h.TMP, rows = [];
    // 기온: 낮은 → 높은 (그 시각), 겨울 바람이면 체감 최저
    const lo = hs.reduce((a, h) => T(h) < T(a) ? h : a), hi = hs.reduce((a, h) => T(h) > T(a) ? h : a);
    const fls = hs.map(h => feelsLike(h.TMP, h.WSD)).filter(x => x != null), fmin = fls.length ? Math.min(...fls) : null;
    rows.push(['기온', lo === hi ? `<b>${num1(T(lo))}°</b>` : `최저 <b>${num1(T(lo))}°</b> (${hLbl(hMs(lo))}) · 최고 <b>${num1(T(hi))}°</b> (${hLbl(hMs(hi))})${fmin != null && fmin < T(lo) - 0.5 ? `<br><span class="wxd-sub" style="margin-left:0">체감 최저 ${fmin}°</span>` : ''}`]);
    // 비·눈: 오는 시간대 + 합계
    const wetS = hourSpans(hs, h => ptyKind(h.PTY));
    const rain = hs.reduce((a, h) => a + wxAmt(h.PCP), 0), snow = hs.reduce((a, h) => a + wxAmt(h.SNO), 0), amt = amtText(rain, snow);
    rows.push(['비·눈', wetS.length ? `☔ ${wetS.map(s => `${spanText(s)} ${KNAME[worstKind(s.hs)]}`).join(', ')}${amt ? ` · 합계 약 ${amt}` : ''}` : '없음']);
    const pop = peakOf(hs, h => h.POP === '' || h.POP == null ? null : +h.POP);
    if (pop) rows.push(['강수확률', `최고 ${pop.v}%${pop.v > 0 ? ` (${hLbl(hMs(pop.h))})` : ''}`]);
    const wind = peakOf(hs, h => h.WSD === '' || h.WSD == null ? null : +h.WSD);
    if (wind) rows.push(['바람', `${[windDir(wind.h.VEC), `최대 ${num1(wind.v)}m/s`].filter(Boolean).join(' ')} (${hLbl(hMs(wind.h))})${wind.v >= WX_WIND ? ' 💨 강한 바람' : ''}`]);
    const rh = hs.map(h => +h.REH).filter(x => !isNaN(x) && x > 0);
    if (rh.length) rows.push(['습도', Math.min(...rh) === Math.max(...rh) ? `${rh[0]}%` : `${Math.min(...rh)}~${Math.max(...rh)}%`]);
    // 하늘 흐름: 바뀌는 시각만 (세 번까지)
    const sk = []; for (const h of hs) { const n = SKY_NAME[+h.SKY]; if (n && (!sk.length || sk[sk.length - 1].n !== n)) sk.push({ n, h }); }
    if (sk.length) rows.push(['하늘', sk.slice(0, 3).map((s, i) => i ? `${hLbl(hMs(s.h))}부터 ${s.n}` : s.n).join(' → ')]);
    // 도로 결빙: 0° 이하인데 그 시간이나 3시간 안에 비·눈이 온 때
    const wetMs = full.filter(h => ptyKind(h.PTY)).map(hMs);
    const ice = hourSpans(hs, h => T(h) <= 0 && wetMs.some(t => t <= hMs(h) && hMs(h) - t <= 3 * 3600000));
    const snowy = ice.some(s => s.hs.some(h => ptyKind(h.PTY) === 'snow' || ptyKind(h.PTY) === 'mix'));
    const warn = ice.length ? `<div class="wxd-warn">❄ ${ice.map(spanText).join(', ')} 0° 이하 + ${snowy ? '눈·' : ''}젖은 노면 → 도로 결빙 주의</div>` : '';
    const src = kma ? `기상청 단기예보 · ${+v.baseTime.slice(0, 2)}시 발표` : `${esc(OM_MODEL[wx.cs][1])} 모델`;
    const note = ice.length ? '<div class="wxd-note">※ 결빙 주의는 기온과 비·눈 예보로 앱이 판단한 안내예요</div>' : '';
    return `<div class="wx-det"><div class="wxd-t">📅 ${dayWord(ymd)} ${pm ? '오후' : '오전'} <small>${src}</small></div>${rows.map(([a, b]) => `<div class="wxd-r"><span>${a}</span><span>${b}</span></div>`).join('')}${warn}${note}</div>`;
  }
  // ---------- 4~10일 줄 자세히: 중기예보 오전·오후 + 기온 범위 + 지방청 중기 전망 글 ----------
  //   전망 글(getMidFcst)은 줄을 누를 때 지역마다 한 번 받음 (06시·18시 발표, 30분 동안 다시 받지 않음)
  wx.msvErr = {};
  const MSV_NAME = { 109: '서울·인천·경기', 133: '대전·세종·충남', 146: '전북', 156: '광주·전남' };
  const midSvStn = name => BRF_STN[WC[name][3]] || 108;
  const midSv = stn => brfGet('msv' + stn, async sig => {
    const now = new Date();
    for (let back = 0; back < 2; back++) for (const hh of ['18', '06']) {
      const d = new Date(now); d.setDate(d.getDate() - back); d.setHours(+hh, 30, 0, 0); if (d > now) continue;
      const tm = ymdOf(d) + hh + '00';
      try { const [it] = await wxGet('MidFcstInfoService/getMidFcst', { numOfRows: 1, stnId: stn, tmFc: tm }, sig); if (it && it.wfSv) return { tm, text: String(it.wfSv) }; }
      catch (e) { if (isAbort(e) || e.fatal) throw e; }
    }
    return { tm: '', text: '' };
  });
  function wxMidDetHtml(name, ymd) {
    const c = WC[name], m = wx.cs === 'kma' && wx.mid.get(c[2] + '|' + c[3]); if (!m) return '';
    const base = new Date(+m.tmFc.slice(0, 4), +m.tmFc.slice(4, 6) - 1, +m.tmFc.slice(6, 8));
    const n = Math.round((new Date(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)) - base) / 86400000);
    const L = m.ld, A = m.ta; if (A['taMin' + n] == null) return '';
    const wfL = (wf, rn) => `${wf ? esc(wf) : '-'}${rn != null && rn !== '' ? ` · 강수확률 ${rn}%` : ''}`;
    const rows = [];
    if (L['wf' + n + 'Am'] || L['rnSt' + n + 'Am'] != null) { rows.push(['오전', wfL(L['wf' + n + 'Am'], L['rnSt' + n + 'Am'])]); rows.push(['오후', wfL(L['wf' + n + 'Pm'], L['rnSt' + n + 'Pm'])]); }
    else rows.push(['날씨', wfL(L['wf' + n], L['rnSt' + n])]);
    // 기온: 기상청이 함께 주는 범위(예상 폭)가 있으면 괄호로
    //   Low·High는 기온 그 자체(예: 4° → 3~5°). 8일 뒤부터는 비어 0으로 와서 7일 뒤까지만, 값을 감싸는 범위일 때만
    const rng = (k, v) => { const a = +A[k + 'Low'], b = +A[k + 'High']; v = +v; return n <= 7 && !isNaN(a) && !isNaN(b) && a <= v && v <= b && a < b ? ` (${a}~${b}°)` : ''; };
    rows.push(['기온', `최저 <b>${A['taMin' + n]}°</b>${rng('taMin' + n, A['taMin' + n])} · 최고 <b>${A['taMax' + n]}°</b>${rng('taMax' + n, A['taMax' + n])}`]);
    // 전망 글: 이 날짜가 나오는 줄만 (없으면 글 전체)
    const stn = midSvStn(name), sv = brfVal('msv' + stn);
    let out = '';
    if (sv === undefined) out = wx.msvErr[stn] ? `⚠ 전망 글을 받지 못했어요 (${esc(wx.msvErr[stn])})` : '전망 글 받는 중…';
    else if (!sv.text) out = '전망 글이 아직 없어요';
    else {
      const lines = sv.text.split(/\r?\n|(?=○)/).map(s => s.trim()).filter(Boolean);
      // 이 날짜가 나오는 줄 + 날짜 없이 기간 전체를 말하는 줄 (다른 날짜만 말하는 줄은 뺌)
      const day = +ymd.slice(6, 8), re = new RegExp(`(^|[^\\d])${day}일`);
      const hit = lines.filter(l => re.test(l) || !/\d+일/.test(l));
      out = (hit.length ? hit : lines).map(l => `<div${re.test(l) ? ' class="wxd-hit"' : ''}>${esc(l)}</div>`).join('') + (hit.length ? '' : '<div class="wxd-note">(이 날짜만 따로 나온 줄이 없어 전체 글)</div>');
    }
    return `<div class="wx-det"><div class="wxd-t">📅 ${dateLabel(ymd)} <small>기상청 중기예보 · ${+m.tmFc.slice(8, 10)}시 발표</small></div>${rows.map(([a, b]) => `<div class="wxd-r"><span>${a}</span><span>${b}</span></div>`).join('')}
      <div class="wxd-sv"><div class="wxd-svt">📝 중기 전망 · ${MSV_NAME[stn] || '전국'}${sv && sv.tm ? ` <small>${brfTm(sv.tm)}</small>` : ''}</div>${out}</div></div>`;
  }
  // 중기 줄을 누르면 전망 글을 받고, 오면 상자만 다시
  function wxMidSvLoad(el, name) {
    const stn = midSvStn(name); delete wx.msvErr[stn];
    midSv(stn).then(() => {}, e => { if (!isAbort(e)) wx.msvErr[stn] = e.message || '오류'; })
      .then(() => { if (mapSheet.el === el && mapSheet.wx === name && wx.det && wx.det.k.startsWith('m:')) wxDetPlace(el, name); });
  }
  // 도시 창 다시 그리기: 시간별 띠의 옆으로 넘긴 자리·창 스크롤은 그대로, 고른 칸이 있으면 그 줄 아래에 자세히
  function wxCityRender(el, name) {
    const strips = [...el.querySelectorAll('.wx-hours')].map(s => s.scrollLeft), top = el.scrollTop;
    el.innerHTML = wxCityHtml(name, wxGrid(WC[name][0], WC[name][1]));
    wxDetPlace(el, name);
    el.querySelectorAll('.wx-hours').forEach((s, i) => { if (strips[i]) s.scrollLeft = strips[i]; });
    // 출처를 바꾸면 띠 모양이 달라 자리가 안 맞을 수 있음: 고른 칸이 띠 밖이면 보이게 옆으로 넘김
    const sel = el.querySelector('.wx-h.sel'), row = sel && sel.parentNode;
    if (row) { const a = sel.getBoundingClientRect(), b = row.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) row.scrollLeft += a.left - b.left - (b.width - a.width) / 2; }
    el.scrollTop = top;
  }
  function wxDetPlace(el, name) {
    const old = el.querySelector('.wx-det'); if (old) old.remove();
    el.querySelectorAll('[data-wxd].sel').forEach(x => x.classList.remove('sel'));
    const d = wx.det; if (!d || d.city !== name) return;
    const cell = el.querySelector(`[data-wxd="${d.k}"]`), html = cell && wxDetHtml(name, d.k);
    if (!html) { wx.det = null; return; } // 그 시간이 지나 칸이 없어지면 접음
    cell.classList.add('sel');
    // 시간별 칸은 그 띠 아래, 오전·오후 칸과 4~10일 줄은 그 표 아래
    cell.closest('.wx-hours, table').insertAdjacentHTML('afterend', html);
  }
  // 경로 띠·도시 표에 쓸 그 시간 날씨
  function wxAt(g, time) {
    if (time === 'now' || time === 'h3') return wxNow(g, time === 'h3' ? 3 : 0);
    const v = wx.vil.get(gkey(g)); if (!vilUsable(v)) return null;
    return wxPeriod(v.hours, dayAfter(time[1] === '1' ? 1 : 2), time.endsWith('pm'));
  }
  // ---------- 날씨 출처: 기상청(공식 예보) / 유럽·미국·일본 (Open-Meteo의 각 나라 예보 모델) ----------
  // 지도 날씨에서만 고름. 날씨 화면을 열 때마다 기상청부터 (기억하지 않음). 메인 화면·기상특보는 늘 기상청.
  // 다른 출처 자료는 기상청 단기예보와 같은 모양(TMP·POP·PTY·PCP·SNO·SKY·WSD·REH)으로 바꿔서 같은 화면에 그림.
  // 요청에는 미리 정한 도시 좌표만 (내 위치는 보내지 않음). 키 없이 브라우저에서 바로 받음
  const WX_SRCS = [['kma', '기상청'], ['ecmwf', '유럽'], ['gfs', '미국'], ['jma', '일본']];
  const OM_MODEL = { ecmwf: ['ecmwf_ifs025', '유럽 ECMWF'], gfs: ['gfs_seamless', '미국 GFS'], jma: ['jma_seamless', '일본 JMA'] };
  const OM_TTL = 30 * 60000; // 모델은 6시간마다 새로 나오지만 30분마다 확인
  wx.src = 'kma'; wx.om = new Map(); // 'src|도시' → { t, hours }
  wx.cs = 'kma'; wx.cerr = ''; // 도시 창 출처·오류 (지도 위 표·출처 메뉴와 따로, 창을 열 때마다 기상청부터)
  const omKey = (src, n) => src + '|' + n;
  // 날씨 코드(WMO)·구름양 → 기상청 강수형태(PTY)·하늘(SKY)
  const OM_SNOW = new Set([71, 73, 75, 77, 85, 86]);
  function omHours(h) {
    const out = [];
    for (let i = 0; i < h.time.length; i++) {
      const T = h.temperature_2m[i]; if (T == null) continue;
      const pr = h.precipitation[i] || 0, sn = h.snowfall[i] || 0, rn = h.rain[i] != null ? h.rain[i] : Math.max(0, pr - sn * 0.7), wc = h.weather_code[i], cc = h.cloud_cover[i];
      const snowy = sn > 0 || OM_SNOW.has(wc), rainy = rn >= 0.1 || (wc >= 51 && wc <= 67) || (wc >= 80 && wc <= 82) || wc >= 95;
      const pty = snowy && rainy ? 2 : snowy ? 3 : rainy ? 1 : 0;
      const t = h.time[i]; // 'YYYY-MM-DDTHH:MM' (서울 시각)
      out.push({ date: t.slice(0, 10).replace(/-/g, ''), time: t.slice(11, 13) + '00', TMP: Math.round(T * 10) / 10, REH: h.relative_humidity_2m[i], POP: h.precipitation_probability[i],
        PTY: pty, PCP: Math.round(rn * 10) / 10, SNO: Math.round(sn * 10) / 10, SKY: cc == null ? 1 : cc <= 50 ? 1 : cc <= 85 ? 3 : 4, WSD: h.wind_speed_10m[i] != null ? Math.round(h.wind_speed_10m[i] * 10) / 10 : null });
    }
    return out;
  }
  // 여러 도시를 한 번에 (지도 하나 = 요청 하나)
  function omFetch(src, names) {
    const need = names.filter(n => WC[n] && (c => !c || Date.now() - c.t > OM_TTL)(wx.om.get(omKey(src, n))));
    if (!need.length || !OM_MODEL[src]) return Promise.resolve();
    return shared(`om:${src}:${need.join(',')}`, sig => wxBusy(async () => {
      const p = new URLSearchParams({ latitude: need.map(n => WC[n][0]).join(','), longitude: need.map(n => WC[n][1]).join(','), models: OM_MODEL[src][0],
        hourly: 'temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m', timezone: 'Asia/Seoul', forecast_days: 10, wind_speed_unit: 'ms' });
      const { res, text } = await getText(`https://api.open-meteo.com/v1/forecast?${p}`, { timeout: 20000, signal: sig });
      let j = null; try { j = JSON.parse(text); } catch {}
      if (!res.ok || !j || j.error) throw new Error(`${OM_MODEL[src][1]} 예보를 받지 못했어요${res.ok ? '' : ` (HTTP ${res.status})`}`);
      const arr = isArr(j) ? j : [j];
      need.forEach((n, i) => { const h = arr[i] && arr[i].hourly; if (h && h.time) wx.om.set(omKey(src, n), { t: Date.now(), hours: omHours(h) }); });
    }));
  }
  const omRows = (n, src = wx.src) => { const c = wx.om.get(omKey(src, n)); return c && c.hours.length ? c.hours : null; };
  function omNow(n, ahead = 0, src = wx.src) {
    const hs = omRows(n, src); if (!hs) return null;
    const k = hourKey(new Date(Date.now() + ahead * 3600000)), h = hs.find(x => x.date + x.time === k); if (!h) return null;
    const kind = ptyKind(h.PTY);
    return { kind, rain: wxAmt(h.PCP), snow: wxAmt(h.SNO), temp: Math.round(+h.TMP), icon: wxIcon(kind, h.SKY, +h.time.slice(0, 2)), reh: h.REH, wsd: h.WSD };
  }
  // 도시 이름으로 그 시간 날씨 (고른 출처)
  function wxAtCity(n, time) {
    if (wx.src === 'kma') { const c = WC[n]; return wxAt(wxGrid(c[0], c[1]), time); }
    if (time === 'now' || time === 'h3') return omNow(n, time === 'h3' ? 3 : 0);
    const hs = omRows(n); return hs && wxPeriod(hs, dayAfter(time[1] === '1' ? 1 : 2), time.endsWith('pm'));
  }
  // 지금 보는 지도에 필요한 자료 받기 (켜 둔 동안만)
  function wxLoad(layer) {
    if (!wx.on || !mapOn() || document.hidden) return;
    wx.err = '';
    const fail = e => { if (!isAbort(e)) { wx.err = e.message; mapWeatherPaint(); } };
    wxWarn().then(mapWeatherPaint, fail); // 기상특보는 어느 출처를 골라도 기상청
    if (wx.src !== 'kma') { omFetch(wx.src, WX_CITIES[layer] || []).then(mapWeatherPaint, fail); return; }
    const grids = new Map();
    for (const n of WX_CITIES[layer] || []) { const c = WC[n]; const g = wxGrid(c[0], c[1]); grids.set(gkey(g), g); } // 도시만 (경로 비·눈 띠는 뺐음)
    const daily = wx.time.startsWith('d');
    for (const g of grids.values()) (daily ? wxVil(g) : wxUltra(g)).then(mapWeatherPaint, fail);
    if (!daily) for (const n of WX_CITIES[layer] || []) { const c = WC[n]; wxUltra(wxGrid(c[0], c[1])).catch(() => {}); }
  }
  function wxSchedule() { // 켜 둔 동안 10분마다 확인 (발표가 바뀌었을 때만 새로 받음)
    clearTimeout(wx.timer);
    if (!wx.on || !mapOn()) return;
    wx.timer = setTimeout(() => { wxLoad(mapRegion ? mapRegion.name : 'sudo'); wxSchedule(); }, 10 * 60000);
  }
  let wxPaintT = 0; // 자료가 여러 개 연달아 오면 한 번만 다시 그림
  function mapWeatherPaint() {
    clearTimeout(wxPaintT);
    wxPaintT = setTimeout(() => {
      if (mapOn() && window.MapView && window.MapView.weather) window.MapView.weather();
      const el = mapSheet.wx && mapSheet.el;
      if (el && WC[mapSheet.wx] && !(el.classList.contains('wxswap') && wxCityPending(mapSheet.wx))) { // 출처를 바꾼 뒤 아직 자료가 없으면 이전 내용 그대로
        wxCityRender(el, mapSheet.wx);
        el.classList.remove('wxswap'); el.style.minHeight = '';
      }
      // 경로 브리핑 창
      if (mapSheet.brf && mapSheet.el) mapSheet.el.innerHTML = brfRouteHtml();
    }, 250);
  }
  // 지도에 넘기는 날씨: 도시 표, 특보, 이전 발표 자료로 대신 보여 주는 중이면 그 발표 시각
  function mapWeather(layer) {
    const cities = [], old = new Set(), daily = wx.time.startsWith('d');
    if (wx.on) for (const n of WX_CITIES[layer] || []) {
      const c = WC[n], g = wxGrid(c[0], c[1]), w = wxAtCity(n, wx.time);
      const temp = !w ? null : w.temp != null ? `${w.temp}°` : isFinite(w.tmin) ? `${Math.round(w.tmin)}~${Math.round(w.tmax)}°` : null;
      cities.push({ id: n, name: WX_PROV_OF[n] ? '' : n, anchor: (WX_ANCHOR[layer] || {})[n] || n, lat: c[0], lng: c[1], icon: w ? w.icon : '…', temp, amt: w ? amtText(w.rain, w.snow) : '' });
      const src = wx.src === 'kma' && (daily ? wx.vil : wx.ultra).get(gkey(g)); if (w && src && src.fallback) old.add(src.base);
    }
    const note = old.size ? `${baseHM([...old].sort()[0])} 발표 자료` : '';
    return { on: wx.on, time: wx.time, times: WX_TIMES, loading: wx.busy > 0, err: wx.err, note, cities, warn: wx.on ? wx.warn : null, srcs: WX_SRCS, src: wx.src,
      favs: wxFavs.map(n => [n, wxFavLabel(n), wxFavMap(n)]) };
  }
  function wxSet(o) {
    if ('on' in o) { wx.on = !!o.on; store.set('wx.on', wx.on ? '1' : '0'); wx.src = 'kma'; if (!wx.on) { clearTimeout(wx.timer); if (mapSheet.wx) mapSheetClose(); } } // 날씨를 켤 때마다 기상청부터
    if (o.src && WX_SRCS.some(s => s[0] === o.src) && o.src !== wx.src) {
      wx.src = o.src; wx.err = ''; // 지도 위 표만 (열린 도시 창은 그대로)
    }
    mapWeatherPaint(); wxLoad(mapRegion ? mapRegion.name : 'sudo'); wxSchedule();
    if (o.city) wxCityOpen(o.city);
  }
  // 날씨 화면 [내 위치]: 지금 지도에 나오는 날씨 지점 중 가장 가까운 곳의 날씨 창
  // src: 지도 🔍로 찾은 곳 { q } → 창 맨 위에 '🔍 ○○ 근처 · △△ 날씨 (약 2km)'
  let wxNearNext = null;
  function wxNearOpen(lat, lng, layer, src) {
    const list = (WX_CITIES[layer] || Object.keys(WC)).filter(n => WC[n]), cos = Math.cos(lat * Math.PI / 180);
    const d = n => (WC[n][0] - lat) ** 2 + ((WC[n][1] - lng) * cos) ** 2;
    const n = list.reduce((a, b) => d(b) < d(a) ? b : a, list[0]);
    if (!n) return;
    if (src) { const km = Math.hypot((WC[n][1] - lng) * 88.2, (WC[n][0] - lat) * 111.32); wxNearNext = { name: n, q: src.q, km, ic: src.ic || '' }; }
    wxCityOpen(n);
  }
  const wxNearLine = name => { const s = wx.near; if (!s || s.name !== name) return ''; const d = s.km < 1 ? Math.round(s.km * 1000) + 'm' : (s.km < 10 ? s.km.toFixed(1) : Math.round(s.km)) + 'km';
    return `<div class="wx-near" style="margin:-2px 0 8px;font-size:12.5px;font-weight:700;color:var(--muted)">${s.ic ? esc(s.ic) : '🔍'} ${esc(s.q)} 근처 · ${esc(wxFavLabel(name))} 날씨 (약 ${d})</div>`; };
  // 도시를 누르면: 지금 실황 + 오늘·내일·모레 오전/오후 + 3시간 간격 + 4~10일 (아래 창)
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dateLabel = ymd => { const d = new Date(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8)); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; };
  function wxCityOpen(name) {
    const c = WC[name]; if (!c) return;
    wx.near = wxNearNext && wxNearNext.name === name ? wxNearNext : null; wxNearNext = null; // 🔍로 연 창만 '○○ 근처' 줄
    const g = wxGrid(c[0], c[1]);
    mapSheetClose(true);
    const el = document.createElement('div'); el.className = 'map-sheet wx-sheet';
    $('#mapBox').appendChild(el); mapSheet.el = el; mapSheet.list = []; mapSheet.wx = name; histOverlay();
    el.addEventListener('click', e => {
      if (e.target.closest('.ms-x')) { mapSheetClose(); return; }
      const f = e.target.closest('.wx-fav');
      if (f) { wxFavToggle(name); const on = wxFavs.includes(name); f.classList.toggle('on', on); f.textContent = on ? '★' : '☆'; mapWeatherPaint(); return; }
      const s = e.target.closest('[data-wsrc]'); if (s) { wxCitySrc(name, s.dataset.wsrc); return; } // 기상청 | 유럽 | 미국 | 일본 (이 창만 바뀜)
      // 시간별 칸: 그 줄 아래에 자세히 (같은 칸을 다시 누르면 접기). 창 전체를 다시 그리지 않고 상자만
      const hc = e.target.closest('[data-wxd]');
      if (hc) {
        const k = hc.dataset.wxd; wx.det = wx.det && wx.det.city === name && wx.det.k === k ? null : { city: name, k }; wxDetPlace(el, name);
        if (wx.det && k.startsWith('m:')) wxMidSvLoad(el, name); // 중기 전망 글은 누를 때 받음 (30분 안에 받은 글이면 그대로)
        return;
      }
      // 📋 기상청 브리핑: 펼치고 접기 (펼칠 때 받음) / 🔊 듣기: 받은 뒤 읽기
      if (e.target.closest('[data-rdr]')) { rdrOpen({ wx: name, cs: wx.cs, brf: wx.brfOpen === name }); return; }
      if (e.target.closest('[data-brf]')) { wx.brfOpen = wx.brfOpen === name ? null : name; mapWeatherPaint(); if (wx.brfOpen) brfLoad(name); return; }
      if (e.target.closest('[data-say]')) { if (brfSpeaking) { brfSay([]); return; } brfLoad(name).then(() => { if (mapSheet.wx === name) brfSay(brfBuild(name).say); }); }
    });
    wx.cs = 'kma'; wx.cerr = ''; wx.brfOpen = null; wx.det = null; // 열 때마다 기상청부터, 브리핑·자세히는 접은 채로
    el.innerHTML = wxCityHtml(name, g);
    wxCityLoad(name);
  }
  // 도시 창 출처 바꾸기: 새 출처 자료가 올 때까지 이전 내용을 흐리게 두고 높이도 그대로 (받는 중 한 줄로 줄었다가 다시 커지면 창이 사라졌다 나타나 보임)
  function wxCitySrc(name, src) {
    const el = mapSheet.el;
    if (!el || mapSheet.wx !== name || src === wx.cs || !WX_SRCS.some(s => s[0] === src)) return;
    wx.cs = src; wx.cerr = '';
    el.querySelectorAll('[data-wsrc]').forEach(b => b.classList.toggle('on', b.dataset.wsrc === src));
    if (wxCityPending(name)) { el.style.minHeight = el.offsetHeight + 'px'; el.classList.add('wxswap'); }
    mapWeatherPaint(); wxCityLoad(name);
  }
  // 도시 창 자료 받기 (창에서 고른 출처). 다 오면 mapWeatherPaint가 창을 다시 그림
  function wxCityLoad(name) {
    const c = WC[name], g = wxGrid(c[0], c[1]);
    const done = () => mapWeatherPaint();
    const src = wx.cs;
    if (src === 'kma') Promise.allSettled([wxUltra(g), wxNcst(g), wxVil(g), wxMid(c[2], c[3])]).then(done);
    else omFetch(src, [name]).then(done, e => { if (!isAbort(e) && wx.cs === src && mapSheet.wx === name) { wx.cerr = e.message; done(); } });
    wxWarn().then(done, () => {});
  }
  // 고른 출처의 도시 자료가 아직 없고 오류도 없음 (받는 중)
  function wxCityPending(name) {
    if (wx.cerr) return false;
    if (wx.cs !== 'kma') return !omRows(name, wx.cs);
    const c = WC[name], g = wxGrid(c[0], c[1]); return !vilUsable(wx.vil.get(gkey(g))) && !wxNow(g, 0);
  }
  // 도시 창 브리핑: 버튼 줄 + 펼쳤으면 그 도시 지방청 글
  const brfCity = name => brfBar(wx.brfOpen === name) + (wx.brfOpen === name ? `<div class="wx-brf">${brfBuild(name).html}<div class="wx-src">기상청 ${esc(BRF_NAME[WC[name][3]] || '')} 기상개황·육상예보·예비특보·기상속보</div></div>` : '');
  const wxSrcTabs = () => `<div class="wx-srcs">${WX_SRCS.map(([k, l]) => `<button data-wsrc="${k}" class="${wx.cs === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const PROV = { sudo: ['서울', '인천', '경기'], cn: ['충청남도', '대전', '세종'], jb: ['전라북도', '전북'], gj: ['광주', '전라남도'],
    gw: ['강원'], cb: ['충청북도', '충북'], gb: ['경상북도', '경북'], gn: ['경상남도', '경남'], jj: ['제주'] }; // 이 도시가 속한 시·도 특보만
  const wxWarnLine = name => { const c = WC[name], warn = wx.warn && wx.warn.lines.filter(l => l.includes(name) || (PROV[c[3]] || []).some(p => l.includes(p))); return warn && warn.length ? `<div class="wx-warnline">⚠ ${esc(warn.join(' / '))}</div>` : ''; };
  const wxPopText = p => p.pop == null ? '–' : p.pop + '%';
  // k: 누르면 자세히 볼 칸 이름 ('p:날짜:am|pm')
  const wxCell = (p, k) => !p ? '<td class="none">-</td>' : `<td${k ? ` data-wxd="${k}"` : ''}><span class="ic">${p.icon}</span><b>${isFinite(p.tmin) ? (p.tmin === p.tmax ? Math.round(p.tmin) : Math.round(p.tmin) + '~' + Math.round(p.tmax)) + '°' : ''}</b><small>${wxPopText(p)}${amtText(p.rain, p.snow) ? ' · ' + amtText(p.rain, p.snow) : ''}</small></td>`;
  const wxHourStrip = hours => hours.filter(h => +h.time % 300 === 0 && h.TMP != null && (h.date + h.time) >= ymdOf(new Date()) + p2(new Date().getHours()) + '00').slice(0, 30).map(h => {
    const k = ptyKind(h.PTY), a = amtText(wxAmt(h.PCP), wxAmt(h.SNO));
    return `<div class="wx-h" data-wxd="v:${h.date + h.time}"><small>${h.time === '0000' ? dateLabel(h.date).replace(/\(.\)/, '') : +h.time.slice(0, 2) + '시'}</small><span class="ic">${wxIcon(k, h.SKY, +h.time.slice(0, 2))}</span><b>${Math.round(+h.TMP)}°</b><small>${a || (h.POP ? h.POP + '%' : '')}</small></div>`;
  }).join('');
  const wxNowLine = u => u ? `<div class="wx-now"><span class="ic big">${u.icon}</span><b>${u.temp}°</b><span>지금 · 1시간 강수 ${u.rain || u.snow ? amtText(u.rain, u.snow) : '0mm'} · 습도 ${u.reh ?? '-'}% · 바람 ${u.wsd ?? '-'}m/s</span></div>` : '<div class="wx-now muted">지금 날씨 받는 중…</div>';
  // 유럽·미국·일본: 시간별 자료 하나로 지금 / 오늘~10일 오전·오후 / 3시간 간격을 모두 (기상청 중기예보 자리도 같은 표로)
  function omCityHtml(name) {
    const src = wx.cs, hs = omRows(name, src), M = OM_MODEL[src], c = wx.om.get(omKey(src, name));
    const head = `<div class="ms-head"><b>${esc(wxFavLabel(name))} 날씨${wxBase(name)}</b>${wxFavBtn(name)}<button class="ms-x" title="닫기">✕</button></div>${wxNearLine(name)}${wxSrcTabs()}${brfCity(name)}`;
    if (!hs) return `${head}<div class="wx-body"><div class="muted">${wx.cerr ? '⚠ ' + esc(wx.cerr) : esc(M[1]) + ' 예보 받는 중…'}</div>${wxWarnLine(name)}</div>`;
    const NAMES = ['오늘', '내일', '모레', '글피'];
    const days = [];
    for (let n = 0; n < 10; n++) {
      const d = dayAfter(n); if (hs.filter(h => h.date === d).length < (n ? 20 : 1)) continue; // 오늘은 남은 시간만 있어도
      days.push(`<tr><th>${n < 4 ? `${NAMES[n]}<small>${dateLabel(d)}</small>` : dateLabel(d)}</th>${wxCell(wxPeriod(hs, d, false), `p:${d}:am`)}${wxCell(wxPeriod(hs, d, true), `p:${d}:pm`)}</tr>`);
    }
    const hrs = wxHourStrip(hs), at = new Date(c.t);
    return `${head}<div class="wx-body">${wxNowLine(omNow(name, 0, src))}
      <table class="wx-days"><tr><th></th><th>오전</th><th>오후</th></tr>${days.join('')}</table>
      ${hrs ? `<div class="wx-hours">${hrs}</div>` : ''}
      ${wxWarnLine(name)}
      <div class="wx-src">${esc(M[1])} 예보 모델 (Open-Meteo) · ${p2(at.getHours())}:${p2(at.getMinutes())} 받음 · 기상특보는 기상청${wx.cerr ? ` · ⚠ ${esc(wx.cerr)}` : ''}</div></div>`;
  }
  function wxCityHtml(name, g) {
    if (wx.cs !== 'kma') return omCityHtml(name);
    // 단기예보는 지도와 같은 검사 (발표 24시간 넘은 자료는 쓰지 않음)
    const c = WC[name], u = wxNow(g, 0), v0 = wx.vil.get(gkey(g)), v = vilUsable(v0) ? v0 : null, m = wx.mid.get(c[2] + '|' + c[3]);
    const cell = wxCell;
    // 단기예보가 하루 종일 있는 날까지 오전/오후로 (발표 시각에 따라 글피 또는 그글피까지), 그 뒤는 중기예보
    //   기상청 단기예보는 앞 3일은 1시간 간격, 그 뒤 날은 3시간 간격(하루 8줄)이라 '새벽 3시 전 줄과 밤 21시 줄이 다 있으면' 하루 종일로 봄
    //   (18시 중기예보는 5일 뒤부터라서, 그글피(4일 뒤)는 단기예보로 채워야 빠지지 않음)
    const fullDay = d => { if (!v) return false; const hs = v.hours.filter(h => h.date === d && h.TMP != null); return hs.length >= 8 && hs.some(h => +h.time <= 300) && hs.some(h => +h.time >= 2100); };
    const dayN = [0, 1, 2, 3, 4].filter(n => n < 3 || fullDay(dayAfter(n)));
    const lastShort = dayAfter(dayN[dayN.length - 1]);
    const days = dayN.map(n => { const d = dayAfter(n); return `<tr><th>${['오늘', '내일', '모레', '글피', '그글피'][n]}<small>${dateLabel(d)}</small></th>${cell(v && wxPeriod(v.hours, d, false), `p:${d}:am`)}${cell(v && wxPeriod(v.hours, d, true), `p:${d}:pm`)}</tr>`; }).join('');
    // 초단기예보 앞으로 6시간(1시간 간격). 3시간 간격 띠는 그 뒤부터 (겹치지 않게)
    const uh = wxUltraHours(g), usum = wxUltraSummary(uh), obs = uh.length ? wxNcstCell(g) : '', nc = obs && wx.ncst.get(gkey(g));
    const after3 = uh.length ? uh[uh.length - 1].date + uh[uh.length - 1].time : '';
    const hrs = v ? v.hours.filter(h => +h.time % 300 === 0 && h.TMP != null && (h.date + h.time) >= ymdOf(new Date()) + p2(new Date().getHours()) + '00' && (h.date + h.time) > after3).slice(0, 30).map(h => {
      const k = ptyKind(h.PTY), a = amtText(wxAmt(h.PCP), wxAmt(h.SNO));
      return `<div class="wx-h" data-wxd="v:${h.date + h.time}"><small>${h.time === '0000' ? dateLabel(h.date).replace(/\(.\)/, '') : +h.time.slice(0, 2) + '시'}</small><span class="ic">${wxIcon(k, h.SKY, +h.time.slice(0, 2))}</span><b>${h.TMP}°</b><small>${a || (h.POP ? h.POP + '%' : '')}</small></div>`;
    }).join('') : '';
    let mid = '';
    if (m) {
      const base = new Date(+m.tmFc.slice(0, 4), +m.tmFc.slice(4, 6) - 1, +m.tmFc.slice(6, 8)), last = lastShort;
      for (let n = 3; n <= 10; n++) {
        const d = new Date(base); d.setDate(d.getDate() + n); const ymd = ymdOf(d);
        if (ymd <= last || m.ta['taMin' + n] == null) continue;
        const L = m.ld, am = L['wf' + n + 'Am'] || L['wf' + n], pm = L['wf' + n + 'Pm'] || L['wf' + n], ra = L['rnSt' + n + 'Am'] ?? L['rnSt' + n], rp = L['rnSt' + n + 'Pm'] ?? L['rnSt' + n];
        mid += `<tr data-wxd="m:${ymd}"><th>${dateLabel(ymd)}</th><td><span class="ic">${wfIcon(am)}</span><small>${am || ''} ${ra != null ? ra + '%' : ''}</small></td><td><span class="ic">${wfIcon(pm)}</span><small>${pm || ''} ${rp != null ? rp + '%' : ''}</small></td><td><b>${m.ta['taMin' + n]}~${m.ta['taMax' + n]}°</b></td></tr>`;
      }
    }
    return `<div class="ms-head"><b>${esc(wxFavLabel(name))} 날씨${wxBase(name)}</b>${wxFavBtn(name)}<button class="ms-x" title="닫기">✕</button></div>${wxNearLine(name)}${wxSrcTabs()}${brfCity(name)}<div class="wx-body">
      ${wxNowLine(u)}
      ${uh.length ? `<div class="wx-ublock"><div class="wx-utitle">앞으로 6시간 <small>1시간 간격 · 초단기예보${obs ? ' · 맨 앞은 실측' : ''}</small></div>${usum ? usum.html : ''}<div class="wx-hours wx-u">${obs}${wxUltraStrip(uh, !!obs)}</div></div>` : ''}
      <table class="wx-days"><tr><th></th><th>오전</th><th>오후</th></tr>${days}</table>
      ${hrs ? `<div class="wx-hours">${hrs}</div>` : v ? '' : '<div class="muted">시간별 예보 받는 중…</div>'}
      ${mid ? `<table class="wx-days wx-mid"><tr><th></th><th>오전</th><th>오후</th><th>기온</th></tr>${mid}</table>` : m ? '' : '<div class="muted">4~10일 예보 받는 중…</div>'}
      ${wxWarnLine(name)}
      <div class="wx-src">기상청 ${[nc ? `초단기실황 ${+nc.base.slice(8, 10)}시 관측` : '', uh.length && wx.ultra.get(gkey(g)) ? `초단기예보 ${baseHM(wx.ultra.get(gkey(g)).base)} 발표` : '', v ? `단기예보 ${+v.baseTime.slice(0, 2)}시 발표${v.fallback ? '(최신 발표 대신)' : ''}` : '', m ? `중기예보 ${+m.tmFc.slice(8, 10)}시 발표` : '', wx.cerr ? `⚠ ${esc(wx.cerr)}` : ''].filter(Boolean).join(' · ')}</div></div>`;
  }
  // ---------- 메인 화면 날씨: 위 = 수도권(서울), 아래 = 광주. 충청(천안)·전북(전주)은 비·눈이 올 때만 한 줄 ----------
  // 저장해 둔 요약으로 바로 그리고, 1시간 넘었으면 뒤에서 새로 받음 (4곳 동시에 약 0.5초)
  wx.hvil = new Map();
  const HW = [['수도권', '서울'], ['충청', '천안'], ['전북', '전주'], ['광주', '광주']];
  function hwVil(g) { // 오늘~내일만 가볍게 (약 450줄)
    const k = gkey(g), base = vilBase(), want = base.base_date + base.base_time, c = wx.hvil.get(k), full = wx.vil.get(k);
    if (full && full.base === want) return Promise.resolve(full); // 지도에서 받아 둔 게 있으면 그것
    if (wxFresh(c, want, vilUsable)) return Promise.resolve(c);
    return shared(`wxh:${k}:${want}`, sig => wxFetchBase(base, baseShift(base, 3, 0),
      b => wxGet('VilageFcstInfoService_2.0/getVilageFcst', { numOfRows: 450, ...b, nx: g.nx, ny: g.ny }, sig).then(wxHours), c || full,
      (b, hours, extra) => { const out = { base: b.base_date + b.base_time, hours, ...extra }; wx.hvil.set(k, out); return out; },
      { usable: vilUsable }));
  }
  const KNAME = { rain: '비', mix: '비나 눈', snow: '눈' };
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); }; // 받침 있으면 a
  const whenWord = h => h < 6 ? '새벽' : h < 12 ? '오전' : h < 18 ? '오후' : '저녁';
  const worstKind = arr => arr.reduce((k, h) => { const x = ptyKind(h.PTY); return x && (!k || WX_RANK[x] > WX_RANK[k]) ? x : k; }, '');
  // 자료가 없으면 null (맑음으로 지어내지 않음 → 저장해 둔 이전 화면을 그대로 두거나 원래 그림)
  function hwRegion(v, u, now) {
    if (!vilUsable(v)) v = null; // 발표 24시간 넘은 단기예보는 쓰지 않음
    const hours = (v && v.hours) || [], today = ymdOf(now), hNow = now.getHours(), nowKey = today + p2(hNow) + '00';
    const after = hours.filter(h => h.date + h.time >= nowKey), rest = after.filter(h => h.date === today), soon = after.slice(0, 6);
    const wetRest = rest.filter(h => ptyKind(h.PTY)), h0 = ultraRow(u, 0); // 지금 시각 줄만 (지난 예보는 '지금'으로 쓰지 않음)
    if (!h0 && !after.length) return null;
    const nowKind = h0 ? ptyKind(h0.PTY) : (after[0] ? ptyKind(after[0].PTY) : '');
    const skyNow = h0 ? +h0.SKY : after[0] ? +after[0].SKY : 1;
    const temp = h0 && h0.T1H != null ? Math.round(+h0.T1H) : after[0] && after[0].TMP != null ? +after[0].TMP : null;
    const restKind = worstKind(rest), rain = wetRest.reduce((a, h) => a + wxAmt(h.PCP), 0) + (h0 ? wxAmt(h0.RN1) : 0), snow = wetRest.reduce((a, h) => a + wxAmt(h.SNO), 0);
    const skies = {}; rest.forEach(h => { skies[h.SKY] = (skies[h.SKY] || 0) + 1; });
    const sky = +(Object.keys(skies).sort((a, b) => skies[b] - skies[a])[0] || skyNow);
    // 단기예보 없이 초단기예보(지금 날씨)만 받았으면 하루 전체 이야기는 하지 않고 지금 날씨만
    const nowOnly = !after.length;
    let desc;
    if (nowKind) desc = `지금 ${josa(KNAME[nowKind], '이', '가')} 와요`;
    else if (nowOnly) desc = skyNow === 1 ? '지금 맑아요' : skyNow === 3 ? '지금 구름이 많아요' : '지금 흐려요';
    else if (restKind) desc = `${whenWord(+wetRest[0].time.slice(0, 2))}에 ${josa(KNAME[restKind], '이', '가')} 와요`;
    else if (hNow >= 18) desc = sky === 1 ? '맑은 저녁이에요' : '구름 낀 저녁이에요';
    else desc = sky === 1 ? '하루 종일 화창해요' : sky === 3 ? '구름이 많은 하루예요' : '흐린 하루예요';
    const amt = amtText(rain, snow); if ((nowKind || restKind) && amt) desc += ` · 약 ${amt}`;
    // 지금도 오늘 남은 시간도 비·눈이 없는데 자정 넘어 6시간 안에 예보가 있으면: 배경은 그대로 두고 글로만 알림
    const soonWet = !nowKind && !restKind ? soon.find(h => ptyKind(h.PTY)) : null;
    if (soonWet) desc += ` · ${whenWord(+soonWet.time.slice(0, 2))}에 ${KNAME[ptyKind(soonWet.PTY)]} 소식`;
    const tmr =hours.filter(h => h.date === dayAfter(1)), tmrKind = worstKind(tmr), tmrWet = tmr.find(h => ptyKind(h.PTY));
    // 이전 발표 자료로 대신 보여 주면 그 발표 시각 (화면에 'HH:MM 발표 자료'로)
    const fb = h0 && u.fallback ? baseHM(u.base) : v && v.fallback ? baseHM(v.base) : '';
    // 배경(kind)은 글과 같은 기준: 지금 → 오늘 남은 시간 → 하늘 상태. (예전에는 '6시간 안'을 봐서 글은 맑음인데 배경만 비가 되는 일이 있었음)
    // 그림 세기용: 지금·오늘 남은 시간 중 가장 센 시간당 강수량(mm)·적설(cm)
    const rainH = Math.max(h0 ? wxAmt(h0.RN1) : 0, ...wetRest.map(h => wxAmt(h.PCP))), snowH = Math.max(0, ...wetRest.map(h => wxAmt(h.SNO)));
    return { fb, nowOnly, temp, icon: wxIcon(nowKind, skyNow, hNow), desc, rainH, snowH, kind: nowKind || restKind || (skyNow === 1 ? 'sun' : 'cloud'),
      restKind: nowKind || restKind, firstWet: nowKind ? hNow : wetRest[0] ? +wetRest[0].time.slice(0, 2) : null, tmrKind, tmrFirst: tmrWet ? +tmrWet.time.slice(0, 2) : null };
  }
  function hwBuild(R) {
    const n = R['수도권'], s = R['광주'], now = new Date();
    const mids = ['충청', '전북'].filter(k => R[k] && R[k].restKind);
    let mid = '';
    if (mids.length) {
      const k = mids.map(x => R[x].restKind).reduce((a, b) => WX_RANK[b] > WX_RANK[a] ? b : a), first = Math.min(...mids.map(x => R[x].firstWet));
      mid = `${josa(mids.join('·'), '은', '는')} ${first === now.getHours() ? '지금' : whenWord(first) + '부터'} ${KNAME[k]} 소식이 있어요`;
    }
    let tmr = '';
    if (!n.restKind && !s.restKind) { // 오늘 남은 시간이 맑으면 내일 소식 (충청·전북은 비·눈일 때만이라 같은 기준)
      const wet = HW.map(x => x[0]).filter(k => R[k] && R[k].tmrKind);
      if (wet.length) {
        const k = wet.map(x => R[x].tmrKind).reduce((a, b) => WX_RANK[b] > WX_RANK[a] ? b : a), first = Math.min(...wet.map(x => R[x].tmrFirst));
        tmr = `내일 ${whenWord(first)}엔 ${wet.length === 4 ? '전 구간' : wet.join('·')}에 ${KNAME[k]} 소식이 있어요`;
      }
    }
    const worst = ['수도권', '충청', '전북', '광주'].map(k => R[k] && R[k].restKind).filter(Boolean).reduce((a, b) => !a || WX_RANK[b] > WX_RANK[a] ? b : a, '');
    const h = now.getHours();
    const tip = worst === 'snow' || worst === 'mix' ? '눈길엔 차간 거리를 두 배로 두세요' : worst === 'rain' ? '빗길엔 평소보다 20% 천천히'
      : h >= 19 || h < 6 ? '밤길엔 졸음운전 조심하세요' : n.kind === 'sun' && s.kind === 'sun' && !n.nowOnly && !s.nowOnly ? '화창한 날, 졸음운전 조심하세요' : '오늘도 졸음운전 조심하세요';
    const warn = wx.warn && wx.warn.lines.length ? wx.warn.lines[0] : '';
    n.art = hwArtKind(n, ['서울특별시', '인천광역시', '경기도']); s.art = hwArtKind(s, ['광주광역시', '전남광주', '광주전남']);
    return { v: HW_VER, t: Date.now(), n, s, mid, mids, tmr, tip, warn };
  }
  // 하늘 그림 종류: 배경과 같은 기준(지금 → 오늘 남은 시간)의 비·눈 + 시간당 양 + 그 지역 호우·대설 특보
  function hwArtKind(r, provs) {
    const k = r && r.restKind; if (!k) return '';
    const heads = wx.warn ? wx.warn.lines.filter(l => provs.some(p => l.includes(p))).map(l => l.split(':')[0]) : [];
    const has = re => heads.some(h => re.test(h.replace(/\s/g, '')));
    if (k === 'rain') return r.rainH >= 30 || has(/호우경보/) ? 'flood' : r.rainH >= 15 || has(/호우주의보/) ? 'rain2' : 'rain';
    if (k === 'snow') return has(/대설경보/) ? 'avalanche' : r.snowH >= 1 || has(/대설주의보/) ? 'snow2' : 'snow';
    return 'mix';
  }
  // 그림 (앱 안에서 그리는 SVG, 110px). 빗방울·눈송이·우산·물결이 가볍게 움직임 ('애니메이션 줄이기'면 멈춤)
  function hwArtSvg(kind) {
    const D = [[14, 6, 0], [34, 20, .35], [52, 2, .7], [74, 14, .2], [92, 4, .55], [108, 22, .85], [24, 34, .5], [86, 30, .1], [62, 26, .45], [4, 20, .65]];
    const F = [[12, 4, 0, 2.4], [30, 18, 1.2, 1.9], [50, 0, .6, 2.6], [70, 12, 2, 1.7], [90, 2, .3, 2.3], [108, 16, 1.6, 1.9], [22, 34, 2.4, 1.6], [98, 36, .9, 1.8], [60, 30, 2.8, 2.1], [4, 24, 1.9, 1.7]];
    const drops = (n, big) => D.slice(0, n).map(([x, y, d]) => `<line class="hwa-drop${big ? ' big' : ''}" x1="${x}" y1="${y}" x2="${x - 2}" y2="${y + (big ? 13 : 8)}" style="animation-delay:-${d}s"/>`).join('');
    const flakes = n => F.slice(0, n).map(([x, y, d, r]) => `<circle class="hwa-flake" cx="${x}" cy="${y}" r="${r}" style="animation-delay:-${d}s"/>`).join('');
    const umb = (tx, ty, s) => `<g transform="translate(${tx} ${ty}) scale(${s})"><g class="hwa-sway">
      <path d="M10 50 Q50 0 90 50 Q80 44 70 50 Q60 44 50 50 Q40 44 30 50 Q20 44 10 50Z" fill="#ff6f61"/>
      <path d="M50 13 Q40 30 30 50 M50 13 Q60 30 70 50" fill="none" stroke="#d94f43" stroke-width="2"/>
      <path d="M28 22 Q38 14 48 13" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="3" stroke-linecap="round"/>
      <path d="M50 9 V86 q0 8 -7 8 q-6 0 -6 -6" fill="none" stroke="#5b4636" stroke-width="3.2" stroke-linecap="round"/></g></g>`;
    const car = (x, y, c = '#e5383b') => `<g transform="translate(${x} ${y})"><path d="M6 20 h76 q4 0 4 -4 v-6 q0 -4 -4 -5 l-14 -3 l-10 -11 q-3 -3 -7 -3 h-22 q-4 0 -7 3 l-9 11 h-5 q-4 0 -5 4 v10 q0 4 3 4z" fill="${c}"/>
      <path d="M27 -9 h20 v10 h-28z M51 -9 h4 q3 0 5 2 l7 8 h-16z" fill="#cfe6ff"/><circle cx="22" cy="21" r="8" fill="#2b2f36"/><circle cx="68" cy="21" r="8" fill="#2b2f36"/></g>`;
    const snowman = (tx, ty, s) => `<g transform="translate(${tx} ${ty}) scale(${s})">
      <path d="M28 64 L10 50 M10 50 l-5 -4 M10 50 l-2 -6 M72 64 L90 50 M90 50 l5 -4 M90 50 l2 -6" stroke="#6b4f3a" stroke-width="2.6" stroke-linecap="round" fill="none"/>
      <circle cx="50" cy="88" r="24" fill="#f7fbff" stroke="#c9d7e8" stroke-width="2"/><circle cx="50" cy="50" r="17" fill="#f7fbff" stroke="#c9d7e8" stroke-width="2"/>
      <path d="M34 62 q16 8 32 0 v6 q-16 8 -32 0z M58 66 h7 v14 h-7z" fill="#e5383b"/>
      <circle cx="44" cy="46" r="2.2" fill="#2b2f36"/><circle cx="56" cy="46" r="2.2" fill="#2b2f36"/><path d="M50 51 l12 3 l-12 2z" fill="#ff8c1a"/>
      <circle cx="50" cy="82" r="2" fill="#2b2f36"/><circle cx="50" cy="92" r="2" fill="#2b2f36"/>
      <path d="M36 36 h28 v-4 h-5 v-14 h-18 v14 h-5z" fill="#2b2f36"/></g>`;
    const ground = '<ellipse cx="55" cy="112" rx="52" ry="7" fill="#eef4fb"/>';
    const svg = b => `<svg viewBox="0 0 120 120">${b}</svg>`;
    switch (kind) {
      case 'rain': return svg(drops(8) + umb(8, 6, 1.05));
      case 'rain2': return svg(drops(10, true) + '<ellipse cx="74" cy="112" rx="34" ry="6" fill="rgba(150,195,255,.55)"/><ellipse class="hwa-ripple" cx="62" cy="112" rx="14" ry="3" fill="none" stroke="rgba(230,242,255,.9)" stroke-width="1.5"/>'
        + umb(-6, 0, .8) + '<g fill="#ffc83d" stroke="#d99a00" stroke-width="1.5"><path d="M70 82 h12 v16 h8 q4 0 4 4 v6 h-24z"/><path d="M90 86 h12 v14 h8 q4 0 4 4 v4 h-24z"/></g>');
      case 'flood': return svg(drops(10, true) + `<g class="hwa-bob">${car(14, 64)}</g>`
        + '<g class="hwa-wave"><path d="M-30 86 q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V124 H-30Z" fill="rgba(70,130,210,.88)"/><path d="M-30 96 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" fill="none" stroke="rgba(220,236,255,.6)" stroke-width="2"/></g>');
      case 'snow': return svg(flakes(7) + ground + snowman(10, 4, 1));
      case 'snow2': return svg(flakes(10) + ground + snowman(18, 4, .92) + '<path d="M-4 118 Q14 84 40 118Z M74 118 Q98 80 126 118Z" fill="#f7fbff" stroke="#d3dfee" stroke-width="1.5"/>');
      case 'avalanche': return svg(flakes(10) + '<path d="M28 120 L96 14 L124 120Z" fill="#8fa3ba"/><path d="M96 14 L80 40 l8 -5 l7 8 l7 -8 l8 6z" fill="#fff"/>'
        + [[0, 0], [.7, 6], [1.4, -4], [1.9, 3]].map(([d, o]) => `<g class="hwa-slide" style="animation-delay:-${d}s"><circle cx="${92 + o}" cy="${34 + o}" r="7" fill="#fff"/><circle cx="${100 + o}" cy="${40 + o}" r="5" fill="#f2f7fd"/></g>`).join('')
        + car(-6, 88, '#2f7bff') + '<path d="M-14 124 Q2 86 30 96 Q52 80 84 124Z" fill="#f7fbff" stroke="#d3dfee" stroke-width="1.5"/>');
      case 'mix': return svg(drops(6) + flakes(6) + umb(8, 6, 1.05));
    }
    return '';
  }
  // status: '' 보통 / 'updating' 새로 받는 중(빛 점 + 깜빡임) / 'failed' 받지 못함 / fresh: 막 받은 자료라 부드럽게 나타남
  function hwRender(d, status = '', fresh = false) {
    const el = $('#homeWx'); if (!el || !d || !d.n || !d.s) return;
    const h = new Date().getHours(), night = h < 6 || h >= 19;
    // 받지 못했을 때: 저장한 지 6시간이 넘었으면 이전 날씨임을 눈에 띄게 (24시간이 넘은 것은 homeWx가 아예 보여 주지 않음)
    const ageH = Math.floor((Date.now() - d.t) / 3600000);
    const note = status === 'updating' ? ' <span class="upd">↻ 새로 받는 중</span>'
      : status === 'failed' ? (ageH >= HW_OLD_H ? ` <span class="old">⚠ ${ageH}시간 전 날씨</span>` : ' · 연결되면 다시 받아요') : '';
    for (const [k, r, name] of [['n', d.n, '수도권'], ['s', d.s, '광주']]) {
      $('.hw-' + k, el).className = `hw-sky hw-${k} k-${r.kind || 'sun'}${night ? ' night' : ''}`;
      const t = $('.hw-' + k + 't', el);
      t.innerHTML = `<div class="w1">${name} · ${r.fb ? `${r.fb} 발표 자료` : `${hhmm(d.t)} 기준`}${note}</div><div class="w2"><span class="ic">${r.icon}</span><b>${r.temp ?? '-'}°</b></div><div class="w3">${esc(r.desc)}</div>`;
      t.classList.toggle('fresh', fresh);
      // 하늘 오른쪽 그림: 바뀔 때만 다시 그림 (움직임이 처음부터 다시 시작하지 않게)
      const a = $('.hw-a' + k, el), art = r.art || '';
      if (a.dataset.k !== art) { a.dataset.k = art; a.innerHTML = hwArtSvg(art); }
      a.classList.toggle('night', night); t.classList.toggle('art', !!art);
    }
    const card = $('.hw-card', el);
    card.innerHTML = `<div class="c1">당신을 지켜보는 수많은 사람들을 위해</div><div class="c2">오늘도, 안전운전.</div><div class="c3">${esc(d.tip)}</div>`
      + (d.mid ? `<div class="cm">${esc(d.mid)}</div>` : '') + (d.tmr ? `<div class="cm">${esc(d.tmr)}</div>` : '') + (d.warn ? `<div class="cw">⚠ ${esc(d.warn)}</div>` : '')
      + `<div class="hw-btns"><button class="hw-brf${brfSpeaking ? ' on' : ''}" data-brfgo>${brfHomeLabel()}</button><button class="hw-rdr" data-rdrgo>📡 레이더영상</button></div>`;
    card.classList.toggle('fresh', fresh);
    $$('.hw-dot[data-r]', el).forEach(x => x.classList.toggle('wet', (d.mids || []).includes(x.dataset.r)));
    el.classList.toggle('loading', status === 'updating');
    $('.hw-car', el).classList.toggle('night', night); $('.hw-dd', el).classList.toggle('night', night); // 밤: 차 미등이 은은하게, 건물은 조금 어둡게
    el.hidden = false; $('#bg').classList.add('wx');
  }
  // 처음이라 저장된 날씨가 없을 때: 회청색 하늘 + 글자 자리 반짝임 + 경로를 따라 내려가는 빛 점
  function hwSkeleton() {
    const el = $('#homeWx'); if (!el) return;
    for (const [k, name] of [['n', '수도권'], ['s', '광주']]) {
      $('.hw-' + k, el).className = `hw-sky hw-${k} k-cloud`;
      $('.hw-' + k + 't', el).innerHTML = `<div class="w1">${name}</div><div class="hw-skel s1"></div><div class="hw-skel s2"></div>`;
      $('.hw-' + k + 't', el).classList.remove('art'); const a = $('.hw-a' + k, el); a.dataset.k = ''; a.innerHTML = '';
    }
    $('.hw-card', el).innerHTML = '<div class="c1">당신을 지켜보는 수많은 사람들을 위해</div><div class="c2">오늘도, 안전운전.</div><div class="c3">길 위의 날씨를 살피는 중…</div>';
    $$('.hw-dot[data-r]', el).forEach(x => x.classList.remove('wet'));
    el.classList.add('loading'); el.hidden = false; $('#bg').classList.add('wx');
  }
  function hwOff() { const el = $('#homeWx'); if (el) { el.hidden = true; el.classList.remove('loading'); } $('#bg').classList.remove('wx'); } // 원래 그림·문구로
  let hwBusy = false;
  // 저장해 둔 메인 날씨: 1시간 안 = 그대로 / 그 뒤 = 보여 주면서 새로 받기 / 6시간 넘게 못 받음 = '몇 시간 전 날씨' 표시 / 24시간 넘음 = 보여 주지 않음
  // HW_VER: 계산 기준이 바뀌면 올림 → 예전 기준으로 저장해 둔 화면은 버리고 새로 받음
  const HW_OLD_H = 6, HW_MAX_AGE = 24 * 3600000, HW_VER = 2;
  function homeWx() {
    let saved = store.get('wx.home', null, v => isObj(v) && finite(v.t) && isObj(v.n) && isObj(v.s));
    if (saved && saved.v !== HW_VER) saved = null; // 예전 기준으로 만든 화면 (고장 난 자료가 아니라서 조용히 버림)
    if (saved && Date.now() - saved.t > HW_MAX_AGE) saved = null; // 하루 넘은 날씨는 쓰지 않음 (못 받으면 원래 그림으로)
    const fresh = saved && Date.now() - saved.t < 3600000; // 1시간 안이면 그대로
    if (hwBusy) return;
    if (fresh) { hwRender(saved); return; }
    if (document.hidden || !navigator.onLine) { if (saved) hwRender(saved, 'failed'); else hwOff(); return; }
    if (saved) hwRender(saved, 'updating'); else hwSkeleton();
    hwBusy = true;
    const now = new Date();
    const jobs = HW.map(([, c]) => { const g = wxGrid(WC[c][0], WC[c][1]); return Promise.all([hwVil(g).catch(() => null), wxUltra(g).catch(() => null)]); }); // 하나만 받아도 보여 줌 (초단기예보만이면 지금 날씨만)
    let ok = false;
    Promise.all([Promise.allSettled(jobs), wxWarn().catch(() => null)]).then(([res]) => {
      const R = {}; HW.forEach(([name], i) => { if (res[i].status === 'fulfilled') { const r = hwRegion(res[i].value[0], res[i].value[1], now); if (r) R[name] = r; } });
      if (!R['수도권'] || !R['광주']) return; // 둘 중 하나라도 못 받으면 예전 화면 그대로
      const d = hwBuild(R); store.set('wx.home', d); ok = true;
      if (isHome()) hwRender(d, '', true);
    }).catch(() => {}).finally(() => {
      hwBusy = false;
      if (!ok && isHome()) { if (saved) hwRender(saved, 'failed'); else hwOff(); } // 받지 못함: 저장된 것은 그대로 + 안내, 없으면 원래 그림
    });
  }
  // 메인 화면 차: 모양(5가지)·색(6가지)은 메인 화면에 올 때마다 무작위 (탁송은 매번 다른 차). 뒷유리(트럭은 짐칸 문) 스티커 문구도 무작위:
  // 누르면 다른 문구 + 비상등 두 번 깜빡('고맙습니다' 인사), 가만히 두면 20초마다 비상등과 함께 저절로 바뀜
  const CAR_STK = [['나는 관대하다.', '먼저 가시오'], ['양보는', '나의 힘'], ['급할수록', '돌아가는 중'], ['딴짓 금지', '폰은 잠깐 내려놓고']];
  // [차체, 테두리, 범퍼]: 흰색·검정·은색·진회색·빨강·파랑
  const CAR_COLORS = [['#f6f7f9', '#b6c0cb', '#dfe4ea'], ['#262a31', '#0c0e11', '#16181c'], ['#cdd2d9', '#8f98a3', '#b3bac3'], ['#5b616a', '#363b42', '#474c54'], ['#d7263d', '#93182a', '#b51f33'], ['#2f6fdb', '#1c4795', '#2559b8']];
  const cTire = (x, y, w, h) => `<rect class="car-tire" x="${x}" y="${y}" width="${w}" height="${h}" rx="6"/>`;
  const cBox = (c, x, y, w, h, r) => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  // 모양마다: under(바퀴·거울, 흔들리지 않음) / top(지붕·유리) / body(차체·등) / stk(스티커 x,y,폭,높이) / plate(번호판 x,y) / bump(범퍼). 그림 칸 200×150, 땅은 y 141
  const CAR_SHAPES = [
    { name: '세단', under: cTire(18, 110, 30, 30) + cTire(152, 110, 30, 30) + cBox('car-body', 4, 62, 20, 11, 4) + cBox('car-body', 176, 62, 20, 11, 4),
      top: '<path class="car-body" d="M38 72 L52 24 Q56 13 68 13 L132 13 Q144 13 148 24 L162 72 Z"/><path class="car-glass" d="M47 68 L59 28 Q62 20 71 20 L129 20 Q138 20 141 28 L153 68 Z"/><path class="car-glare" d="M66 24 L80 24 L62 64 L54 64 Z"/>',
      body: cBox('car-body', 10, 64, 180, 56, 16) + '<path class="car-ln" d="M28 82 H172"/>' + cBox('car-tl', 15, 72, 36, 16, 6) + cBox('car-tl', 149, 72, 36, 16, 6) + cBox('car-hz', 18, 75, 12, 10, 3) + cBox('car-hz', 170, 75, 12, 10, 3),
      stk: [58, 31, 84, 31], plate: [74, 92], bump: cBox('car-bp', 14, 110, 172, 10, 5) },
    { name: 'SUV', under: cTire(16, 110, 34, 30) + cTire(150, 110, 34, 30) + cBox('car-body', 2, 56, 20, 12, 4) + cBox('car-body', 178, 56, 20, 12, 4),
      top: cBox('car-rail', 46, 1, 108, 5, 2) + '<path class="car-body" d="M30 72 L37 14 Q39 6 49 6 L151 6 Q161 6 163 14 L170 72 Z"/><path class="car-glass" d="M40 66 L46 18 Q48 12 56 12 L144 12 Q152 12 154 18 L160 66 Z"/><path class="car-glare" d="M60 15 L74 15 L58 62 L50 62 Z"/>',
      body: cBox('car-body', 8, 64, 184, 58, 12) + '<path class="car-ln" d="M24 84 H176"/>' + cBox('car-tl', 12, 68, 22, 30, 5) + cBox('car-tl', 166, 68, 22, 30, 5) + cBox('car-hz', 15, 71, 12, 9, 3) + cBox('car-hz', 173, 71, 12, 9, 3),
      stk: [58, 22, 84, 31], plate: [74, 94], bump: cBox('car-bp', 12, 112, 176, 10, 4) },
    { name: '경차', under: cTire(36, 110, 30, 30) + cTire(134, 110, 30, 30) + cBox('car-body', 20, 58, 16, 11, 4) + cBox('car-body', 164, 58, 16, 11, 4),
      top: '<path class="car-body" d="M42 72 L48 16 Q50 7 61 7 L139 7 Q150 7 152 16 L158 72 Z"/><path class="car-glass" d="M51 66 L56 20 Q58 13 66 13 L134 13 Q142 13 144 20 L149 66 Z"/><path class="car-glare" d="M68 16 L80 16 L64 62 L57 62 Z"/>',
      body: cBox('car-body', 28, 64, 144, 56, 20) + '<path class="car-ln" d="M44 84 H156"/>' + cBox('car-tl', 32, 68, 16, 28, 6) + cBox('car-tl', 152, 68, 16, 28, 6) + cBox('car-hz', 34, 71, 12, 9, 3) + cBox('car-hz', 154, 71, 12, 9, 3),
      stk: [60, 24, 80, 31], plate: [74, 94], bump: cBox('car-bp', 32, 110, 136, 10, 5) },
    { name: '스포츠카', under: cTire(20, 114, 32, 26) + cTire(148, 114, 32, 26) + cBox('car-body', 8, 70, 18, 9, 4) + cBox('car-body', 174, 70, 18, 9, 4),
      top: '<path class="car-body" d="M46 82 L62 44 Q67 36 78 36 L122 36 Q133 36 138 44 L154 82 Z"/><path class="car-glass" d="M55 78 L68 49 Q71 43 79 43 L121 43 Q129 43 132 49 L145 78 Z"/><path class="car-glare" d="M82 46 L92 46 L78 74 L70 74 Z"/>',
      body: cBox('car-body', 6, 78, 188, 44, 18) + cBox('car-rail', 24, 74, 152, 5, 2.5) + cBox('car-tl', 16, 88, 168, 7, 3.5) + cBox('car-hz', 18, 88.5, 16, 6, 3) + cBox('car-hz', 166, 88.5, 16, 6, 3),
      stk: [63, 49, 74, 25], plate: [74, 99], bump: cBox('car-rail', 30, 117, 140, 6, 3) },
    { name: '1톤 트럭', under: cTire(20, 112, 34, 28) + cTire(146, 112, 34, 28) + cBox('car-rail', 0, 34, 8, 22, 2) + cBox('car-rail', 192, 34, 8, 22, 2),
      top: '',
      body: cBox('car-body', 10, 6, 180, 96, 4) + '<path class="car-ln" d="M100 10 V98 M56 10 V98 M144 10 V98"/>' + cBox('car-rail', 92, 70, 5, 14, 2) + cBox('car-rail', 103, 70, 5, 14, 2)
        + cBox('car-rail', 14, 100, 172, 12, 2) + cBox('car-tl', 16, 102, 26, 9, 2) + cBox('car-tl', 158, 102, 26, 9, 2) + cBox('car-hz', 18, 103, 9, 7, 2) + cBox('car-hz', 173, 103, 9, 7, 2),
      stk: [52, 26, 96, 34], plate: [74, 104], bump: cBox('car-bp', 24, 122, 152, 5, 2) },
  ];
  const carEl = $('#homeWx .hw-car'), ddEl = $('#homeWx .hw-dd');
  let carShape = -1, carColor = -1, carI = -1;
  const carPick = (n, prev) => { let i; do i = Math.floor(Math.random() * n); while (n > 1 && i === prev); return i; }; // 바로 전과 같은 것은 피함
  function carStk() {
    const t = carEl.querySelectorAll('.car-stk text'), r = carEl.querySelector('.car-stk rect'); if (t.length < 2 || !r) return;
    const [a, b] = CAR_STK[carI], w = +r.getAttribute('width'), h = +r.getAttribute('height'), y = +r.getAttribute('y');
    const n = Math.max(...[a, b].map(s => [...s].reduce((v, c) => v + (/[ .,]/.test(c) ? .35 : 1), 0))); // 스티커 폭에 맞춰 글자 크기
    const fs = Math.min(10.5, (w - 7) / n), gap = fs * 1.2, y1 = y + (h - fs * 0.8 - gap) / 2 + fs * 0.8;
    t[0].textContent = a; t[1].textContent = b;
    t.forEach((x, i) => { x.setAttribute('font-size', fs.toFixed(1)); x.setAttribute('y', (y1 + gap * i).toFixed(1)); });
  }
  function carDraw() {
    const s = CAR_SHAPES[carShape], [cb, cs, cbp] = CAR_COLORS[carColor], [x, y, w, h] = s.stk, [px, py] = s.plate;
    carEl.style.setProperty('--cb', cb); carEl.style.setProperty('--cs', cs); carEl.style.setProperty('--cbp', cbp);
    carEl.querySelector('svg').innerHTML = '<defs><linearGradient id="carGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b5170"/><stop offset="1" stop-color="#1b2636"/></linearGradient></defs>'
      + '<ellipse class="car-sh" cx="100" cy="141" rx="84" ry="8"/>' + s.under
      + `<g class="car-bob">${s.top}${s.body}<g class="car-stk"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><text x="${x + w / 2}"></text><text x="${x + w / 2}"></text></g>`
      + `<rect class="car-pl" x="${px}" y="${py}" width="52" height="17" rx="3"/><text class="car-plate" x="${px + 26}" y="${py + 12.5}">탁송 1004</text>${s.bump}</g>`;
    carEl.setAttribute('aria-label', `${s.name} 스티커 문구 바꾸기`);
    carStk();
  }
  // 메인 화면에 올 때마다(render) 새 차. 처음 render가 이 코드보다 먼저 불려도 괜찮게 ready가 선 뒤에만
  function carNew() {
    carShape = carPick(CAR_SHAPES.length, carShape); carColor = carPick(CAR_COLORS.length, carColor); carI = carPick(CAR_STK.length, carI);
    carDraw(); carEl.classList.remove('fresh'); void carEl.offsetWidth; carEl.classList.add('fresh');
    // 메인에 오면 2초 뒤 도드람으로 (그 뒤는 carTrip이 10초마다 다시 예약)
    clearTimeout(carNew.t); carNew.t = setTimeout(carTrip, 2000);
  }
  const homeShown = () => isHome() && !document.hidden && !$('#homeWx').hidden;
  // 도드람 돼지가 살아남: 건물이 흔들리고 코가 꿀꿀 들썩, 귀가 쏙, 말풍선 (2.6초). 15초마다, 누를 때, 차가 도착할 때
  // 돼지가 하는 말: 살아날 때마다 무작위 (바로 전과 다른 것)
  const DD_SAY = ['빨리 집에 가서 밥 먹자 🍚', '오늘은 한돈이다! 🐷', '오늘은 술이 땡기네 🍺', '삼겹살에 소주 한잔? 🥓', '광주까지 1시간! 💪',
    '거의 다 왔다 🏁', '오늘도 수고 많았어 👍', '퇴근각이다 😎', '집밥이 최고지 🏠', '목살? 삼겹살? 🤔', '졸리면 쉬었다 가요 😴',
    '조금만 더 힘내! 🔥', '오늘 저녁은 김치찌개 🍲', '배고파… 꼬르륵 🐷'];
  const ddSay = () => DD_SAY[ddSay.i = carPick(DD_SAY.length, ddSay.i)];
  // el: 메인 화면 건물(기본) 또는 전국 지도에 놓인 같은 건물
  function ddAlive(msg = ddSay(), el = ddEl) {
    const b = $('.dd-oink', el); b.textContent = msg;
    el.classList.remove('wig', 'alive'); void el.offsetWidth;
    // 말풍선이 화면 오른쪽 밖으로 나가면 왼쪽으로 당김. 꼬리는 돼지 코 쪽에 그대로
    const r = el.getBoundingClientRect(), bw = b.offsetWidth, sc = r.width / (el.offsetWidth || r.width || 1);
    const sh = Math.min(0, (document.documentElement.clientWidth - 6 - r.left) / sc - 4 - bw);
    b.style.left = (4 + sh) + 'px'; b.style.setProperty('--tail', Math.min(26 - sh, bw - 16) + 'px');
    el.classList.add('wig', 'alive');
    clearTimeout(el.ddT); el.ddT = setTimeout(() => el.classList.remove('alive', 'wig'), 2700);
  }
  // 전국 지도에 놓을 도드람 건물 (메인 화면 것을 복사). 그라데이션 id는 바꿈: 메인 화면이 숨어 있으면 같은 id를 찾아가 색이 안 나옴
  function ddClone() {
    const c = ddEl.cloneNode(true);
    c.classList.remove('alive', 'wig', 'night'); $('.dd-oink', c).removeAttribute('style');
    c.querySelectorAll('[id]').forEach(n => { n.id += 'M'; });
    c.querySelectorAll('[fill^="url(#"]').forEach(n => n.setAttribute('fill', n.getAttribute('fill').replace(')', 'M)')));
    return c;
  }
  // 차가 도드람까지 달려감 (메인에 온 지 2초 뒤, 그 뒤 10초마다): 작아지며 건물 앞에 도착 → 돼지가 반김 → 사라졌다가 제자리로 (5.2초)
  function carTrip() {
    // 다음 출발 예약 (메인이 안 보일 때도 계속 돌다가, 보이면 그때 출발)
    clearTimeout(carNew.t); carNew.t = setTimeout(carTrip, 10000);
    if (carTrip.on || !homeShown()) return;
    const svg = carEl.querySelector('svg'), c = svg.getBoundingClientRect(), d = ddEl.getBoundingClientRect(); if (!c.width || !d.width) return;
    const ox = c.left + c.width / 2, oy = c.top + c.height * 0.94; // 바퀴가 땅에 닿는 곳
    // 건물 왼쪽 앞에 섬 (간판·이정표를 가리지 않게)
    const dx = d.left + d.width * 0.04 - ox, dy = d.top + d.height * 0.97 - oy, to = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(.42)`;
    carTrip.on = true; carEl.classList.add('trip'); svg.style.transformOrigin = '50% 94%';
    const an = svg.animate([
      { transform: 'none', opacity: 1, easing: 'ease-in-out' },
      { transform: to, opacity: 1, offset: .5 },
      { transform: to, opacity: 1, offset: .74 },
      { transform: to, opacity: 0, offset: .82 },
      { transform: 'translateY(-26px) scale(.9)', opacity: 0, offset: .83, easing: 'ease-out' },
      { transform: 'none', opacity: 1 }], { duration: 5200 });
    setTimeout(() => ddAlive(), 2500);
    an.onfinish = an.oncancel = () => { carTrip.on = false; carEl.classList.remove('trip'); svg.style.transformOrigin = ''; };
  }
  function carNext() { // 다른 문구로: 스티커가 뒤집히며 바뀜
    if (carI < 0) return;
    carI = carPick(CAR_STK.length, carI);
    const s = carEl.querySelector('.car-stk'); if (!s) return;
    s.classList.remove('flip'); void s.getBoundingClientRect(); s.classList.add('flip'); setTimeout(carStk, 175);
  }
  carNew.ready = true;
  carEl.addEventListener('click', e => { e.stopPropagation(); carNext(); carEl.classList.remove('bump'); void carEl.offsetWidth; carEl.classList.add('bump'); });
  carEl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); carEl.click(); } });
  setInterval(() => { if (homeShown() && !carTrip.on) carNext(); }, 20000);
  setInterval(() => { if (homeShown() && !carTrip.on) ddAlive(); }, 15000);
  ddEl.addEventListener('click', e => { e.stopPropagation(); ddAlive(); });
  // 메인 화면 날씨를 누르면: 날씨 탭으로 (위 = 수도권, 아래 = 광주, 가운데 카드 = 전국)
  //   카드의 [📋 기상청 경로 브리핑]: 전국 지도 + 경로 브리핑 창
  //   카드의 [📡 레이더영상]: 전국 지도 + 레이더 창
  let mapPendingRegion = null, mapPendingBrf = false, mapPendingRdr = false;
  $('#homeWx').addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    mapPendingBrf = !!e.target.closest('[data-brfgo]');
    mapPendingRdr = !!e.target.closest('[data-rdrgo]');
    // 자동 읽기 중이면 이 버튼은 '그만'
    if (mapPendingBrf && brfSpeaking) { mapPendingBrf = false; brfSay([]); return; }
    mapPendingRegion = b.dataset.go;
    $('[data-mode=wx]').click();
  });
  const mapCtx = { needLayer: loadMapLayer, roads: ROAD_LINES, marks: TR_MARKS, traffic: mapTraffic, roadLines: mapRoadLines,
    arrowLines: mapArrowLines, arrowKey: () => indexList('ex') ? 'cams' : 'nocams', // 방향 화살표 (CCTV 목록이 오면 도로 모양이 바뀌어 다시 만듦)
    cams: mapCamsAll, onCam: mapOnCam, onIc: mapOnIc, onTap: mapSheetClose, onRegion: mapRegionSet,
    weather: mapWeather, onWx: wxSet, onWxMe: wxNearOpen, onView: v => { if (state.mode === 'map' && v !== 'weather') mapTabView = v; if (mapView !== v) { mapView = v; if (mapOn()) subSegPaint(); } },
    dir: () => listDir, onDir: d => { listDir = d; }, // 지도 하행/상행(손으로·자동)을 사고·정체 화면도 같이 씀
    rests: mapRests, restEv: mapRestEv, onRest: mapOnRest, incidents: mapIncidents, onInc: mapOnInc, big: () => mapBig,
    // 지도 ⚡충전 버튼: 켜 둔 동안만 충전기 상태를 받음
    onShow: (k, on) => { if (k === 'ev') { evMapOn = on; if (on) evNeed(); } else if (k === 'tf') { mapTfOn = on; if (on) { mapTrafficPaint(); mapQuick(); } } },
    restInfo: mapRestInfo, restFac: mapRestFac, facLoad: mapFacLoad, favs: mapFavs, favIds: mapFavIds, onFav: mapOnFav,
    evCity: mapEvCity, evcText, onEvc: mapOnEvc, // 도심 급속 충전소
    onSendMe: sendMeOpen, // 도구 화면 📤 위치 보내기
    onSearch: () => oshOpenMap(), // 지도 🔍 장소 검색 (네비 주소 검색 창을 같이 씀)
    onWxSearch: (p, layer) => wxNearOpen(p.lat, p.lng, layer, p), // 날씨 화면 🔍: 그곳에서 가장 가까운 도시 날씨 창
    // 지도의 파란 점(내 위치)을 누르면 map.js가 내 위치 지도카드를 띄움. 거기 넣을 고속도로 줄('경부선 하행 ○○ 부근')
    meRoad: p => { const r = sendRoad(p); return r ? r.line : ''; },
    dd: { make: ddClone, poke: el => ddAlive(undefined, el) } }; // 전국 지도의 도드람 건물
  // 도심 급속 충전소 목록(ev-city.js)은 지도를 열 때 받음. 즐겨찾기한 곳은 상태도 받아 ⭐ 아이콘 숫자를 채움. 실패해도 지도는 그대로
  function mapEvcStart() {
    evcLoad().then(() => {
      if (!mapOn()) return;
      mapEvcPaint();
      if (evc.favs.length) Promise.allSettled(evc.favs.map(f => evcFetch(f))).then(() => { if (mapOn()) { mapEvcPaint(); mapFavPaint(); } });
    }, () => {});
  }
  function mapOpen() {
    const box = $('#mapBox');
    wx.src = 'kma'; wx.err = ''; // 지도에 들어올 때마다 날씨는 기상청부터
    // 날씨 탭이면 날씨 화면, 지도 탭이면 날씨는 끔 (교통·도구)
    wx.on = state.mode === 'wx';
    trafficTick(false); // 경로 정체 색칠용: 5분 넘은 자료면 새로 받음 (정체 화면과 같은 자료)
    // 탭에 맞는 화면으로: 날씨 탭 = 날씨, 지도 탭 = 마지막에 본 교통·도구.
    // 탭을 오갈 때 보던 지역은 그대로 (교통으로 바뀌어도 내 위치로 옮기지 않음)
    const tab = () => { if (window.MapView.view) window.MapView.view(state.mode === 'wx' ? 'weather' : mapTabView, true); };
    const pend = () => {
      if (mapPendingRegion && window.MapView.region) { window.MapView.region(mapPendingRegion); mapPendingRegion = null; }
      window.MapView.weather && window.MapView.weather();
      if (mapPendingBrf) { mapPendingBrf = false; brfRouteOpen(); }
      if (mapPendingRdr) { mapPendingRdr = false; rdrOpen(); }
    };
    // 안내 글(불러오는 중·실패)만 지움: 이미 그려 둔 지도는 건드리지 않음
    const clearMsg = () => $$('.map-msg', box).forEach(x => x.remove());
    if (window.MapView) { clearMsg(); window.MapView.open(box, mapCtx); tab(); pend(); mapTrafficPaint(); mapQuick(); wxLoad(mapRegion ? mapRegion.name : 'sudo'); wxSchedule(); mapFacLoad(); mapEvcStart(); return; }
    clearMsg(); box.insertAdjacentHTML('beforeend', '<div class="map-msg">지도 불러오는 중…</div>');
    // 메인 화면 날씨로 들어오면 그 지도부터 받음
    loadMapFiles(MAP_LAYERS.includes(mapPendingRegion) ? mapPendingRegion : 'sudo').then(() => { clearMsg(); if (mapOn()) { wx.on = state.mode === 'wx'; window.MapView.open(box, mapCtx); tab(); pend(); wxLoad(mapRegion ? mapRegion.name : 'sudo'); wxSchedule(); mapFacLoad(); mapEvcStart(); } },
      e => { clearMsg(); if (mapOn() && !window.MapView) box.insertAdjacentHTML('beforeend', `<div class="map-msg">⚠ 지도를 불러오지 못했어요 (${esc(e.message)})<br>지도 버튼을 다시 누르면 다시 받아요.</div>`); });
  }
  // 지도 화면을 여는 동안은 화면 전체 확대를 1배로 되돌리고 막음.
  // 메인 화면을 두 손가락으로 키운 채 지도를 열면 지도가 커진 채로 보이는데, 지도는 손가락 확대·축소를 지도 자체가 받아서 되돌릴 수 없었음.
  // 지도에서 나가면 다시 화면 확대 가능
  function pageZoomLock(on) {
    const m = document.querySelector('meta[name=viewport]'); if (!m) return;
    if (m.dataset.base == null) m.dataset.base = m.content; // 원래 설정 (처음 한 번 기억)
    const want = on ? m.dataset.base + ', maximum-scale=1, user-scalable=no' : m.dataset.base;
    if (m.content !== want) m.content = want;
  }
  function render() {
    const evMode = state.mode === 'ev', incMode = state.mode === 'inc', jamMode = state.mode === 'jam', mapMode = mapOn(), foodMode = state.mode === 'food', ordMode = state.mode === 'ord', bbMode = state.mode === 'bb';
    if (!bbMode) bbClose(); // 블박을 떠나면 녹화·카메라·전체 화면 끔
    document.body.classList.toggle('bb-mode', bbMode);
    $('#bb').hidden = !bbMode;
    $$('.mode').forEach(b => b.classList.toggle('on', b.dataset.mode === groupOf(state.mode)));
    subSegPaint();
    document.body.classList.toggle('ev-mode', evMode);
    document.body.classList.toggle('inc-mode', incMode);
    document.body.classList.toggle('jam-mode', jamMode);
    document.body.classList.toggle('map-mode', mapMode);
    pageZoomLock(mapMode);
    document.body.classList.toggle('food-mode', foodMode);
    document.body.classList.toggle('ord-mode', ordMode);
    $('#ord').hidden = !ordMode;
    $('#menus').hidden = evMode || incMode || jamMode || mapMode || foodMode || ordMode || bbMode;
    // 지도·날씨에서도 맨 위 🔍 (그 화면에서는 장소 검색 → 지도가 그곳으로)
    $('#openSearch').hidden = incMode || jamMode || ordMode || bbMode;
    $('#openSearch').title = mapMode ? '장소 검색' : '검색해서 즐겨찾기';
    $('#foodTrips').hidden = !foodMode; $('#foodRoutes').hidden = !foodMode; $('#food').hidden = !foodMode;
    $('#map').hidden = !mapMode;
    $('#evTrips').hidden = !evMode;
    $('#evRoutes').hidden = !evMode;
    $('#ev').hidden = !evMode;
    $('#inc').hidden = !incMode;
    $('#jam').hidden = !jamMode;
    if (!incMode) incStopPlayer();
    if (!jamMode) jamStop();
    if (!mapMode) { mapSheetClose(); clearTimeout(wx.timer); if (window.MapView && window.MapView.locStop) window.MapView.locStop(); } // 지도를 떠나면 위치·날씨 받기도 끔
    if (evMode || incMode || jamMode || mapMode || foodMode || ordMode || bbMode) {
      $('#routeChips').hidden = true;
      showBanner('');
      stopFeed(); stopOne(true); cancel('route'); cancel('feed'); stopRouteIncidents();
      document.body.classList.remove('home', 'favview'); applyTheme();
      if (evMode) evOpen(); else { evStop(); evBgKick(); if (incMode) incOpen(); else if (jamMode) jamOpen(); else if (foodMode) foodOpen(); else if (ordMode) ordOpen(); else if (bbMode) bbOpen(); else mapOpen(); }
      return;
    }
    evStop(); evBgKick(); // 전기차충전은 다른 화면에서도 뒤에서 3분마다
    showBanner('');
    renderMenus();
    const menuMode = isMenuView(), home = isHome();
    document.body.classList.toggle('home', home); applyTheme();
    // ⭐ 즐겨찾기 화면: 위 즐겨찾기 줄은 숨김 (아래 카드에 다 있으므로)
    document.body.classList.toggle('favview', state.view === 'fav');
    if (home) homeWx(); // 메인 화면 날씨 (저장된 것으로 바로, 오래됐으면 새로)
    if (home && carNew.ready && !carNew.home) carNew(); carNew.home = home; // 메인 화면에 들어올 때마다 새 차
    stopOne(true);
    $('#player').hidden = true; // 영상 칸은 CCTV를 골랐을 때만 (playOne이 보여 줌). 고르기 전에는 빈 '대기 중' 칸을 안 띄움
    $('#feed').hidden = !menuMode;
    $('#menuTools').hidden = !menuMode;
    $('#route').hidden = menuMode || home;
    renderFavs();
    if (home) { stopFeed(); cancel('route'); cancel('feed'); stopRouteIncidents(); }
    else if (menuMode) { cancel('route'); stopRouteIncidents(); renderMenuTools(); renderFeed(); }
    else { stopFeed(); cancel('feed'); renderRoute(); }
  }
  render();
  trafficTick(false); // 사고·정체는 어느 화면에서든 바로 뒤에서 받기 시작 (경부선 먼저, 휴대폰에 저장하지 않음)
  if (broken.length) {
    const names = { 'cctv.stars': 'CCTV 즐겨찾기', 'cctv.menus': '광주 메뉴', 'ev.favs': '충전소 즐겨찾기', 'food.favs': '휴게소 즐겨찾기', 'cctv.lastRoute': '마지막 경로', 'ev.lastRoute': '마지막 충전 경로' };
    showBanner(`저장된 ${[...new Set(broken.map(k => names[k] || '설정'))].join(', ')}을(를) 읽지 못해 초기화했어요.`);
    setTimeout(() => { if (state.key) showBanner(''); }, 6000);
  }
})();
