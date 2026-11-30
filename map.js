// 🗺 지도 (수도권 / 서울) — 확대·축소·이동, 고속도로·IC·신도시 표시
// 자료: map-data.js (통계청 2018 시군구 경계, 한강 © OpenStreetMap). index.html이 지도 화면을 열 때 불러옴
(function () {
  'use strict';
  const D = window.MAP_DATA;
  const NS = 'http://www.w3.org/2000/svg';
  const P = D.proj;
  const px = lng => (lng - P.lng0) * P.kx, py = lat => (P.lat0 - lat) * P.ky;

  // 신도시 대표 지점 [이름, 위도, 경도] (도시 중심부 기준, 오차 1km 안팎)
  const TOWNS = [
    ['운정', 37.7175, 126.7530], ['일산', 37.6760, 126.7690], ['김포한강', 37.6440, 126.6640], ['검단', 37.5945, 126.6705],
    ['청라', 37.5340, 126.6460], ['영종', 37.4895, 126.5570], ['송도', 37.3900, 126.6470], ['중동', 37.5040, 126.7630],
    ['배곧', 37.3720, 126.7260], ['평촌', 37.3940, 126.9630], ['산본', 37.3600, 126.9320], ['광교', 37.2870, 127.0480],
    ['송산', 37.2230, 126.7200], ['동탄', 37.2000, 127.0850], ['고덕', 37.0480, 127.0400], ['위례', 37.4780, 127.1420],
    ['판교', 37.3947, 127.1112], ['분당', 37.3780, 127.1180], ['별내', 37.6460, 127.1190], ['다산', 37.6190, 127.1580],
    ['미사', 37.5630, 127.1930],
  ];

  const css = `
  .mv { position: absolute; inset: 0; overflow: hidden; background: var(--mv-sea2); touch-action: none; user-select: none; -webkit-user-select: none; }
  .mv svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  .mv .sea { fill: url(#mvSea); }
  .mv .nb { fill: var(--mv-nb); }
  .mv .rg { fill: var(--mv-t0); stroke: var(--mv-t0); stroke-width: .6px; vector-effect: non-scaling-stroke; }
  .mv .rg.t1 { fill: var(--mv-t1); stroke: var(--mv-t1); } .mv .rg.t2 { fill: var(--mv-t2); stroke: var(--mv-t2); }
  .mv .rg.t3 { fill: var(--mv-t3); stroke: var(--mv-t3); } .mv .rg.t4 { fill: var(--mv-t4); stroke: var(--mv-t4); }
  .mv .rg.seoul { fill: var(--mv-seoul); stroke: var(--mv-seoul); }
  .mv .rg.incheon { fill: var(--mv-inch); stroke: var(--mv-inch); }
  .mv .nb { stroke: var(--mv-nb); stroke-width: .6px; vector-effect: non-scaling-stroke; }
  .mv .land { filter: url(#mvLift); }
  .mv.moving .land, .mv.moving .glow { filter: none; }
  .mv .river { fill: var(--mv-river); stroke: var(--mv-riverln); stroke-width: .8px; vector-effect: non-scaling-stroke; }
  .mv path.bin, .mv path.bnb, .mv path.bedge, .mv path.coast, .mv .rd { fill: none; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
  .mv .bin { stroke: var(--mv-bin); stroke-width: .9px; }
  .mv .bnb { stroke: var(--mv-bnb); stroke-width: .7px; stroke-dasharray: 3 3; }
  .mv .bedge { stroke: var(--mv-bedge); stroke-width: 1.3px; }
  .mv .coast { stroke: var(--mv-coast); stroke-width: 1.1px; }
  .mv .lyr-seoul .bedge, .mv .bcity { stroke: var(--mv-accent); stroke-width: 1.6px; }
  .mv .rg.county { fill: var(--mv-county); stroke: var(--mv-county); }
  .mv .riverln { fill: none; stroke: var(--mv-riverln); stroke-width: 2px; vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; opacity: .9; stroke-width: 2.6px; }
  .mv .riverln.minor { stroke-width: 1.3px; opacity: .7; }
  .mv .lbl.poi rect { fill: var(--mv-glass); stroke: var(--mv-accent); stroke-width: 1px; }
  .mv .lbl.poi text { font-size: 11px; font-weight: 800; fill: var(--mv-text); stroke: none; }
  .mv .lbl.poi circle.dot { fill: var(--mv-accent); } .mv .lbl.poi circle.halo { fill: var(--mv-accent); opacity: .3; }
  .mv.lyr-on-gwangju .lg-sudo { display: none; }
  .mv .rd.case { stroke: var(--mv-rdcase); stroke-width: 5px; }
  .mv .rd.line { stroke: var(--mv-road); stroke-width: 2.2px; }
  .mv .lyr { transition: opacity .35s; }
  .mv .lbl text { font-family: inherit; paint-order: stroke; stroke: var(--mv-halo); stroke-width: 3px; stroke-linejoin: round; fill: var(--mv-text); text-anchor: middle; dominant-baseline: central; }
  .mv .lbl.city text { font-size: 13.5px; font-weight: 800; letter-spacing: -.3px; fill: var(--mv-citytx); stroke-width: 3.5px; }
  .mv .lbl.big text { font-size: 17px; font-weight: 900; fill: var(--mv-accent); stroke-width: 4px; }
  .mv .lbl.inch text { font-size: 17px; font-weight: 900; fill: var(--mv-inchtx); stroke-width: 4px; }
  .mv .lbl.gu text { font-size: 13px; font-weight: 800; fill: var(--mv-citytx); }
  .mv.lblsm .lbl.gu text { font-size: 11px; stroke-width: 3px; } .mv.lblsm .lbl.city text { font-size: 12px; stroke-width: 3px; } .mv.lblsm .lbl.city.tiny text { font-size: 10.5px; }
  .mv.lblsm .lbl.big text, .mv.lblsm .lbl.inch text { font-size: 15px; }
  .mv .lbl.nbl text { font-size: 11px; font-weight: 500; fill: var(--mv-muted); }
  .mv .lbl.ic text { font-size: 10px; font-weight: 600; fill: var(--mv-ictx); text-anchor: start; }
  .mv .lbl.ic circle { fill: var(--mv-halo); stroke: var(--mv-road); stroke-width: 1.6px; }
  .mv .lbl.town rect { fill: var(--mv-townbg); stroke: var(--mv-townln); stroke-width: .8px; opacity: .8; }
  .mv .lbl.town text { font-size: 9.5px; font-weight: 500; fill: var(--mv-towntx); stroke: none; opacity: .9; }
  .mv .lbl.town circle.dot { fill: var(--mv-town); } .mv .lbl.town circle.dot { r: 2.6px; }
  .mv .lbl.town circle.halo { fill: var(--mv-town); opacity: .28; }
  .mv .lbl.shield rect { fill: var(--mv-road); }
  .mv .lbl.shield text { font-size: 9.5px; font-weight: 800; fill: #1b1206; stroke: none; }
  .mv .lbl.off { display: none; }
  .mv-ui { position: absolute; pointer-events: none; inset: 0; }
  .mv-ui > * { pointer-events: auto; }
  .mv-seg { position: absolute; left: 12px; top: 12px; display: flex; padding: 3px; border-radius: 999px; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-seg button { border: 0; background: none; color: var(--mv-muted); font-weight: 700; font-size: 13px; padding: 7px 14px; border-radius: 999px; }
  .mv-seg button.on { background: var(--mv-accent); color: #111; }
  .mv-zoom { position: absolute; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; border-radius: 12px; overflow: hidden; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-zoom button { width: 42px; height: 42px; border: 0; background: none; color: var(--mv-text); font-size: 20px; line-height: 1; }
  .mv-zoom button + button { border-top: 1px solid var(--mv-glassln); }
  .mv-north { position: absolute; right: 12px; top: 12px; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); color: var(--mv-text); font-size: 11px; font-weight: 800; pointer-events: none; }
  .mv-north::before { content: ""; position: absolute; top: 4px; border: 4px solid transparent; border-bottom: 7px solid var(--mv-accent); border-top: 0; }
  .mv-north span { margin-top: 6px; }
  .mv-foot { position: absolute; left: 12px; bottom: calc(14px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 6px; pointer-events: none; }
  .mv-legend { display: flex; gap: 10px; font-size: 10.5px; color: var(--mv-muted); padding: 5px 9px; border-radius: 8px; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-legend i { display: inline-block; vertical-align: middle; margin-right: 4px; }
  .mv-legend .l-rd { width: 14px; height: 3px; border-radius: 2px; background: var(--mv-road); }
  .mv-legend .l-ic { width: 7px; height: 7px; border-radius: 50%; border: 1.6px solid var(--mv-road); }
  .mv-legend .l-tw { width: 7px; height: 7px; border-radius: 50%; background: var(--mv-town); box-shadow: 0 0 6px var(--mv-town); }
  .mv-scale { font-size: 10px; color: var(--mv-muted); }
  .mv-scale b { display: block; height: 5px; margin-top: 2px; border: 1.5px solid var(--mv-muted); border-top: 0; }
  .mv-attr { position: absolute; right: 62px; bottom: calc(16px + env(safe-area-inset-bottom)); font-size: 9px; color: var(--mv-muted2); pointer-events: none; text-align: right; line-height: 1.3; }
  /* 밤 지도 (다크) */
  :root, :root[data-theme="dark"] {
    --mv-sea1: #0d2233; --mv-sea2: #081320; --mv-nb: #121821; --mv-t0: #1b2431; --mv-t1: #1e2836; --mv-t2: #19212d; --mv-t3: #202a39; --mv-t4: #1c2633;
    --mv-seoul: #3a3115; --mv-inch: #262038; --mv-inchtx: #c9b6ff; --mv-river: #10324a; --mv-riverln: #1d5878;
    --mv-bin: rgba(160,180,210,.22); --mv-bnb: rgba(140,160,190,.13); --mv-bedge: rgba(190,205,230,.42); --mv-coast: rgba(90,180,220,.55);
    --mv-road: #ff9f43; --mv-rdcase: rgba(10,8,4,.75); --mv-text: #e6e9ee; --mv-muted: #8b94a3; --mv-muted2: #59606b; --mv-halo: #0b1119;
    --mv-citytx: #f4f6f9; --mv-county: #1c2a27; --mv-accent: #f5b301; --mv-ictx: #ffcf9a; --mv-town: #5ad1e6; --mv-townbg: rgba(10,30,40,.82); --mv-townln: rgba(90,209,230,.55); --mv-towntx: #bff3fb;
    --mv-glass: rgba(15,18,22,.72); --mv-glassln: rgba(255,255,255,.08); --mv-shadow: rgba(0,0,0,.55);
  }
  :root[data-theme="light"] {
    --mv-sea1: #d6e8f3; --mv-sea2: #c4dbea; --mv-nb: #eceef1; --mv-t0: #ffffff; --mv-t1: #f6f8fb; --mv-t2: #fbfcfd; --mv-t3: #f2f5f9; --mv-t4: #f8f9fb;
    --mv-seoul: #fff1c2; --mv-inch: #efe8ff; --mv-inchtx: #5b3fb5; --mv-river: #b9d8ea; --mv-riverln: #8fbfdb;
    --mv-bin: rgba(70,90,120,.28); --mv-bnb: rgba(70,90,120,.15); --mv-bedge: rgba(60,80,110,.5); --mv-coast: rgba(60,130,180,.55);
    --mv-road: #f08a24; --mv-rdcase: rgba(255,255,255,.9); --mv-text: #1d232b; --mv-muted: #5d6673; --mv-muted2: #8b94a3; --mv-halo: #ffffff;
    --mv-citytx: #0f141a; --mv-county: #eef5ee; --mv-accent: #c98f00; --mv-ictx: #8a4a08; --mv-town: #0f9fb8; --mv-townbg: rgba(255,255,255,.9); --mv-townln: rgba(15,159,184,.5); --mv-towntx: #0b6f80;
    --mv-glass: rgba(255,255,255,.8); --mv-glassln: rgba(0,0,0,.08); --mv-shadow: rgba(40,60,90,.22);
  }
  @media (prefers-color-scheme: light) { :root[data-theme="auto"] {
    --mv-sea1: #d6e8f3; --mv-sea2: #c4dbea; --mv-nb: #eceef1; --mv-t0: #ffffff; --mv-t1: #f6f8fb; --mv-t2: #fbfcfd; --mv-t3: #f2f5f9; --mv-t4: #f8f9fb;
    --mv-seoul: #fff1c2; --mv-inch: #efe8ff; --mv-inchtx: #5b3fb5; --mv-river: #b9d8ea; --mv-riverln: #8fbfdb;
    --mv-bin: rgba(70,90,120,.28); --mv-bnb: rgba(70,90,120,.15); --mv-bedge: rgba(60,80,110,.5); --mv-coast: rgba(60,130,180,.55);
    --mv-road: #f08a24; --mv-rdcase: rgba(255,255,255,.9); --mv-text: #1d232b; --mv-muted: #5d6673; --mv-muted2: #8b94a3; --mv-halo: #ffffff;
    --mv-citytx: #0f141a; --mv-county: #eef5ee; --mv-accent: #c98f00; --mv-ictx: #8a4a08; --mv-town: #0f9fb8; --mv-townbg: rgba(255,255,255,.9); --mv-townln: rgba(15,159,184,.5); --mv-towntx: #0b6f80;
    --mv-glass: rgba(255,255,255,.8); --mv-glassln: rgba(0,0,0,.08); --mv-shadow: rgba(40,60,90,.22);
  } }`;

  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  const short = n => n.replace(/^~/, '').replace(/특별시$|광역시$/, '');

  let box, root, svg, world, labelG, scaleEl, segEl, ctx = {}, cur = 'sudo';
  const LAYERS = ['sudo', 'seoul', 'gwangju'].filter(n => D[n]);
  const GJ_GU = new Set(['동구', '서구', '남구', '북구', '광산구']);
  // 광주 지도 표시 지점 [이름, 위도, 경도, 아이콘]
  const GJ_POI = [['광주시청', 35.1601, 126.8515, '🏛'], ['삼능아파트', 35.18663, 126.83777, '🏠'], ['자동차매매단지', 35.1139, 126.8545, '🚗']]; // 자동차매매단지: 회재유통길 78
  const layers = {}, fits = {}, bounds = {};
  let labels = [];
  const cam = { k: 1, tx: 0, ty: 0 };
  let W = 0, H = 0, raf = 0, anim = null, built = false;

  function build() {
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div'); root.className = 'mv'; box.appendChild(root);
    svg = el('svg', { 'aria-label': '지도' }, root);
    const defs = el('defs', {}, svg);
    const rg = el('radialGradient', { id: 'mvSea', cx: '35%', cy: '45%', r: '80%' }, defs);
    el('stop', { offset: '0%', 'stop-color': 'var(--mv-sea1)' }, rg); el('stop', { offset: '100%', 'stop-color': 'var(--mv-sea2)' }, rg);
    const f = el('filter', { id: 'mvLift', x: '-5%', y: '-5%', width: '110%', height: '110%' }, defs);
    el('feDropShadow', { dx: '0', dy: '1.2', stdDeviation: '1.6', 'flood-color': 'var(--mv-shadow)', 'flood-opacity': '1' }, f);
    el('rect', { class: 'sea', x: 0, y: 0, width: '100%', height: '100%' }, svg);
    world = el('g', {}, svg);
    for (const name of LAYERS) { layers[name] = buildLayer(name); world.appendChild(layers[name]); }
    // 고속도로 선·노선 표지는 지도를 가려서 그리지 않음 (IC·JC 점과 이름만 확대했을 때 표시)
    labelG = el('g', { class: 'labels' }, svg);
    buildLabels();
    // 화면 위 도구
    const ui = document.createElement('div'); ui.className = 'mv-ui'; root.appendChild(ui);
    ui.innerHTML = `<div class="mv-seg"><button data-m="sudo">수도권</button><button data-m="seoul">서울</button>${D.gwangju ? '<button data-m="gwangju">광주</button>' : ''}</div>
      <div class="mv-north"><span>N</span></div>
      <div class="mv-foot"><div class="mv-legend"><span><i class="l-ic"></i>IC·JC</span><span class="lg-sudo"><i class="l-tw"></i>신도시</span></div><div class="mv-scale"><span></span><b></b></div></div>
      <div class="mv-attr">경계 통계청(2018)<br>강·위치 © OpenStreetMap<br><span class="mv-ver"></span></div>
      <div class="mv-zoom"><button data-z="in" title="확대">＋</button><button data-z="out" title="축소">−</button><button data-z="fit" title="처음 크기로">⟲</button></div>`;
    segEl = ui.querySelector('.mv-seg'); scaleEl = ui.querySelector('.mv-scale');
    segEl.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) show(b.dataset.m, true); });
    ui.querySelector('.mv-zoom').addEventListener('click', e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      if (b.dataset.z === 'fit') return flyTo(fits[cur]);
      zoomAt(W / 2, H / 2, b.dataset.z === 'in' ? 2 : 0.5, true);
    });
    gestures();
    new ResizeObserver(() => { const r = root.getBoundingClientRect(); if (!r.width || !r.height) return; const first = !W; W = r.width; H = r.height; computeFits();
      // 휴대폰이 새 지도 파일을 쓰는지·화면 폭이 얼마인지 확인용
      root.querySelector('.mv-ver').textContent = `지도 v${window.MAP_VER || '?'} · 화면 ${Math.round(W)}px · 글자 ${Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize))}px`; if (first) setCam(fits[cur]); else { clampCam(); draw(); layout(); } }).observe(root);
    built = true;
  }

  function buildLayer(name) {
    const L = D[name], g = el('g', { class: 'lyr lyr-' + name });
    const land = el('g', { class: 'land' }, g);
    const sorted = L.regions.slice().sort((a, b) => (a.n.startsWith('~') ? 0 : 1) - (b.n.startsWith('~') ? 0 : 1));
    for (const r of sorted) {
      const nb = r.n.startsWith('~');
      const cls = nb ? 'nb' : name === 'sudo' && r.n === '서울특별시' ? 'rg seoul' : name === 'sudo' && r.n === '인천광역시' ? 'rg incheon' : name === 'gwangju' && !GJ_GU.has(r.n) ? 'rg county' : 'rg t' + (hash(r.n) % 5);
      const p = el('path', { d: r.d, class: cls }, land); p.dataset.n = r.n;
    }
    el('path', { d: L.river, class: 'river' }, g);
    for (const b of L.borders) {
      const two = b.p.split('|'), nbCount = two.filter(x => x.startsWith('~')).length;
      // 광주 지도: 광주(5개 구)와 바깥의 경계는 강조색
      const cityEdge = name === 'gwangju' && two.filter(x => GJ_GU.has(x)).length === 1;
      el('path', { d: b.d, class: cityEdge ? 'bedge bcity' : nbCount === 2 ? 'bnb' : nbCount === 1 ? 'bedge' : 'bin' }, g);
    }
    el('path', { d: L.coast, class: 'coast' }, g);
    return g;
  }

  // 이름표는 화면 좌표에 그려서 확대해도 글자 크기가 그대로
  function addLabel(o) { labels.push(o); o.g = el('g', { class: 'lbl ' + o.cls }, labelG); return o; }
  function buildLabels() {
    // 이름표 자리를 직접 정한 곳 (섬이 많은 인천은 본토 쪽, 서울은 한강 위 중앙)
    // 서울·광주 지도: 주요 지역과 맞닿은 주변 시·군 이름만
    const touches = {}; for (const name of LAYERS) touches[name] = new Set(D[name].borders.map(b => b.p.split('|')).filter(p => p.some(x => !x.startsWith('~'))).flat().filter(x => x.startsWith('~')));
    const AT = { sudo: { '인천광역시': [37.455, 126.700], '서울특별시': [37.585, 126.985], '화성시': [37.160, 126.900], '군포시': [37.322, 126.918], '의왕시': [37.352, 127.000] } };
    for (const name of LAYERS) for (const r0 of D[name].regions) {
      const at = AT[name] && AT[name][r0.n], r = at ? { ...r0, x: px(at[1]), y: py(at[0]) } : r0;
      const nb = r.n.startsWith('~');
      if (nb && name === 'sudo') continue; // 수도권 지도에서는 주변 시·군 이름 생략
      if (nb && !touches[name].has(r.n)) continue; // 서울·광주 지도: 맞닿은 시·군만
      const cls = nb ? 'nbl' : name === 'seoul' || (name === 'gwangju' && GJ_GU.has(r.n)) ? 'gu' : r.n === '서울특별시' ? 'big' : r.n === '인천광역시' ? 'inch' : 'city';
      const tiny = cls === 'city' && r.a < 100; // 과천·군포·의왕·구리·광명·오산 같은 작은 시
      const o = addLabel({ layer: name, x: r.x, y: r.y, cls: cls + (tiny ? ' tiny' : ''), pri: nb ? 1 : cls === 'big' || cls === 'inch' ? 10 : 7 + Math.min(2, r.a / 300), minK: 0, always: !nb, n: r.n, sf: tiny ? 10.5 / 13.5 : null });
      el('text', {}, o.g).textContent = nb || name === 'seoul' ? short(r.n) : r.n === '서울특별시' || r.n === '인천광역시' ? r.n : r.n;
      o.w = (o.g.firstChild.textContent.length * (cls === 'big' || cls === 'inch' ? 17 : cls === 'city' ? 13.5 : cls === 'gu' ? 13 : 11)) + 6; o.h = cls === 'big' || cls === 'inch' ? 22 : 18;
    }
    // 서울 지도: 주변 시 이름은 서울 둘레에 오도록 서울 쪽으로 당김
    labels.filter(o => o.layer === 'seoul' && o.cls === 'nbl').forEach(o => {
      const len = Math.hypot(o.x, o.y) || 1, R = Math.min(len, 17);
      o.x = o.x / len * R; o.y = o.y / len * R;
    });
    // 신도시
    // 신도시: 점은 항상, 이름표는 오른쪽 → 안 되면 왼쪽 → 그래도 겹치면 이름표만 숨김(확대하면 나타남)
    for (const [n, lat, lng] of TOWNS) {
      const o = addLabel({ layer: 'sudo', x: px(lng), y: py(lat), cls: 'town', pri: 6, minK: 0 });
      el('circle', { class: 'halo', r: 7 }, o.g); el('circle', { class: 'dot', r: 3 }, o.g);
      const w = n.length * 10 + 10; // 신도시 이름표는 시 이름보다 작게
      o.pill = el('g', {}, o.g);
      el('rect', { x: 6, y: -8, width: w, height: 16, rx: 8 }, o.pill);
      const t = el('text', { x: 6 + w / 2, y: 0.5 }, o.pill); t.textContent = n;
      o.w = w; o.h = 18; o.pw = w;
    }
    // IC·JC (같은 이름은 평균 위치로 하나)
    const seen = new Map();
    for (const [n, lat, lng] of ctx.marks || []) {
      if (!/(IC|JC)$/.test(n)) continue;
      const s = seen.get(n) || { n, lat: 0, lng: 0, c: 0 }; s.lat += lat; s.lng += lng; s.c++; seen.set(n, s);
    }
    for (const s of seen.values()) {
      const x = px(s.lng / s.c), y = py(s.lat / s.c);
      if ((x < -75 || x > 75 || y < -55 || y > 65) && !(y > 200 && y < 300 && x > -60 && x < 30)) continue; // 수도권 일대 + 광주 일대
      for (const layer of LAYERS) {
        const o = addLabel({ layer, x, y, cls: 'ic', pri: /JC$/.test(s.n) ? 3 : 2, minK: layer === 'sudo' ? 2.4 : 1.3 });
        el('circle', { r: 3.2 }, o.g); const t = el('text', { x: 6, y: 0.5 }, o.g); t.textContent = s.n;
        o.w = s.n.length * 9 + 10; o.h = 14; o.ox = o.w / 2 - 4;
      }
    }
    // 광주 지도: 광주시청·삼능아파트 (항상 표시)
    for (const [n, lat, lng, icon] of GJ_POI) {
      const o = addLabel({ layer: 'gwangju', x: px(lng), y: py(lat), cls: 'poi', pri: 20, minK: 0, always: true });
      el('circle', { class: 'halo', r: 8 }, o.g); el('circle', { class: 'dot', r: 3.6 }, o.g);
      const w = n.length * 11 + 26; el('rect', { x: 8, y: -10, width: w, height: 20, rx: 10 }, o.g);
      el('text', { x: 8 + w / 2, y: 0.5 }, o.g).textContent = icon + ' ' + n;
      o.w = w + 10; o.h = 20; o.ox = w / 2 + 8;
    }
    labels.sort((a, b) => b.pri - a.pri);
  }

  // 화면 맞춤: 지역(주변 제외) 전체가 보이게
  function computeFits() {
    // 처음 보이는 범위 [서경, 남위, 동경, 북위]: 수도권은 파주~평택·안성, 김포·인천~이천 / 서울은 25개 구
    const BOX = { sudo: [126.60, 36.95, 127.55, 37.93], seoul: [126.77, 37.43, 127.19, 37.70], gwangju: [126.60, 34.98, 127.10, 35.38] };
    for (const name of LAYERS) {
      if (!bounds[name]) { const b = BOX[name]; bounds[name] = { x0: px(b[0]), x1: px(b[2]), y0: py(b[3]), y1: py(b[1]) }; }
      const b = bounds[name], padT = 60, padB = 70, padX = 14;
      const k = Math.min((W - padX * 2) / (b.x1 - b.x0), (H - padT - padB) / (b.y1 - b.y0));
      fits[name] = { k, tx: W / 2 - (b.x0 + b.x1) / 2 * k, ty: padT + (H - padT - padB) / 2 - (b.y0 + b.y1) / 2 * k };
    }
  }
  const rel = () => cam.k / fits[cur].k; // 처음 크기 대비 배율
  function clampCam() {
    const f = fits[cur], b = bounds[cur];
    cam.k = Math.max(f.k * 0.8, Math.min(f.k * 14, cam.k));
    const x0 = b.x0 * cam.k + cam.tx, x1 = b.x1 * cam.k + cam.tx, y0 = b.y0 * cam.k + cam.ty, y1 = b.y1 * cam.k + cam.ty;
    if (x0 > W * 0.6) cam.tx -= x0 - W * 0.6; if (x1 < W * 0.4) cam.tx += W * 0.4 - x1;
    if (y0 > H * 0.6) cam.ty -= y0 - H * 0.6; if (y1 < H * 0.4) cam.ty += H * 0.4 - y1;
  }
  function setCam(c) { cam.k = c.k; cam.tx = c.tx; cam.ty = c.ty; clampCam(); draw(); layout(); }
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      world.setAttribute('transform', `translate(${cam.tx.toFixed(2)} ${cam.ty.toFixed(2)}) scale(${cam.k.toFixed(5)})`);
      for (const o of labels) if (o.vis) o.g.setAttribute('transform', `translate(${(o.x * cam.k + cam.tx + (o.dx || 0)).toFixed(1)} ${(o.y * cam.k + cam.ty + (o.dy || 0)).toFixed(1)})`);
      // 축척 막대: 70px 안에 들어가는 깔끔한 거리
      const km = 70 / cam.k, nice = [0.2, 0.5, 1, 2, 5, 10, 20, 50].filter(v => v <= km).pop() || 0.2;
      scaleEl.firstChild.textContent = nice < 1 ? `${nice * 1000}m` : `${nice}km`;
      scaleEl.lastChild.style.width = `${nice * cam.k}px`;
    });
  }
  // 이름표 배치: 보이는 층·배율 조건 + 겹치면 중요도 낮은 쪽을 숨김 (움직임이 멈췄을 때)
  function layout() {
    const placed = [], r = rel();
    // 처음 크기 근처에서는 시·구 이름을 조금 작게 (휴대폰 폭에 다 들어가게). 확대하면 원래 크기
    const small = r < 1.6; root.classList.toggle('lblsm', small);
    const SF = { gu: 11 / 13, city: 12 / 13.5, big: 15 / 17, inch: 15 / 17 };
    for (const o of labels) {
      o.dx = 0; o.dy = 0;
      let ok = o.layer === cur && r >= o.minK;
      const sx = o.x * cam.k + cam.tx, sy = o.y * cam.k + cam.ty;
      if (ok && (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20)) ok = false;
      const hit = b => placed.some(p => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0);
      if (ok && o.pill) { // 신도시
        const R = { x0: sx + 6, x1: sx + 8 + o.pw, y0: sy - 8, y1: sy + 8 }, L = { x0: sx - 8 - o.pw, x1: sx - 6, y0: sy - 8, y1: sy + 8 };
        const dot = { x0: sx - 4, x1: sx + 4, y0: sy - 4, y1: sy + 4 };
        if (hit(dot)) ok = false; // 점이 시·구 이름 위에 찍히면 신도시 전체를 숨김 (확대하면 나타남)
        else {
          const side = !hit(R) ? R : !hit(L) ? L : null;
          placed.push(dot); if (side) placed.push(side);
          o.pill.style.display = side ? '' : 'none';
          o.pill.setAttribute('transform', side === L ? `translate(${-(o.pw + 12)} 0)` : '');
        }
      } else if (ok) {
        const f = small ? (o.sf || SF[o.cls.split(' ')[0]] || 1) : 1, w = o.w * f, h = o.h * f;
        const box = (dx, dy) => { const cx = sx + (o.ox || 0) + dx, cy = sy + dy; return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, dx, dy }; };
        if (o.always) {
          // 시·구 이름은 항상 보여 줌: 겹치면 위·아래·옆으로 살짝 비켜 봄 (그래도 안 되면 제자리)
          const tries = [[0, 0], [0, -h * .85], [0, h * .85], [-w * .35, 0], [w * .35, 0], [-w * .3, -h * .8], [w * .3, -h * .8], [-w * .3, h * .8], [w * .3, h * .8], [0, -h * 1.6], [0, h * 1.6]];
          const b = tries.map(([dx, dy]) => box(dx, dy)).find(b => !hit(b)) || box(0, 0);
          o.dx = b.dx; o.dy = b.dy; placed.push(b);
        } else { const b = box(0, 0); if (hit(b)) ok = false; else placed.push(b); }
      }
      o.vis = ok; o.g.classList.toggle('off', !ok);
    }
    draw();
  }

  function zoomAt(sx, sy, f, smooth) {
    const k = Math.max(fits[cur].k * 0.8, Math.min(fits[cur].k * 14, cam.k * f)); f = k / cam.k;
    const target = { k, tx: sx - (sx - cam.tx) * f, ty: sy - (sy - cam.ty) * f };
    if (smooth) flyTo(target); else { cam.k = target.k; cam.tx = target.tx; cam.ty = target.ty; clampCam(); draw(); }
  }
  function flyTo(t, ms = 380, onEnd) {
    cancelAnimationFrame(anim && anim.id);
    const s = { ...cam }, t0 = performance.now(); root.classList.add('moving');
    const step = now => {
      const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      // 배율은 로그로 보간해야 자연스러움
      cam.k = Math.exp(Math.log(s.k) + (Math.log(t.k) - Math.log(s.k)) * e);
      cam.tx = s.tx + (t.tx - s.tx) * e; cam.ty = s.ty + (t.ty - s.ty) * e;
      draw();
      if (p < 1) anim = { id: requestAnimationFrame(step) };
      else { anim = null; clampCam(); root.classList.remove('moving'); layout(); onEnd && onEnd(); }
    };
    anim = { id: requestAnimationFrame(step) };
  }

  function gestures() {
    const pts = new Map(); let last = null, moved = false, downAt = 0, lastTap = null, idle;
    const pos = e => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const state = () => { const a = [...pts.values()]; if (a.length === 1) return { x: a[0].x, y: a[0].y, d: 0 }; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
    svg.addEventListener('pointerdown', e => {
      svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
      if (anim) { cancelAnimationFrame(anim.id); anim = null; }
      last = state(); if (pts.size === 1) { moved = false; downAt = performance.now(); }
      root.classList.add('moving');
    });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, pos(e)); const s = state();
      if (pts.size >= 2 && last.d && s.d) { const f = s.d / last.d; const k = Math.max(fits[cur].k * 0.8, Math.min(fits[cur].k * 14, cam.k * f)); const ff = k / cam.k; cam.tx = s.x - (last.x - cam.tx) * ff; cam.ty = s.y - (last.y - cam.ty) * ff; cam.k = k; }
      else { cam.tx += s.x - last.x; cam.ty += s.y - last.y; }
      if (Math.hypot(s.x - last.x, s.y - last.y) > 0.5 || pts.size > 1) moved = moved || Math.hypot(s.x - last.x, s.y - last.y) > 3 || pts.size > 1;
      last = s; clampCam(); draw();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e); pts.delete(e.pointerId); last = pts.size ? state() : null;
      if (pts.size) return;
      root.classList.remove('moving'); layout();
      // 두 번 탭: 그 자리 확대
      if (!moved && performance.now() - downAt < 300) {
        if (lastTap && performance.now() - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) { zoomAt(p.x, p.y, 2, true); lastTap = null; }
        else lastTap = { t: performance.now(), x: p.x, y: p.y };
      }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', e => {
      e.preventDefault(); const p = pos(e);
      root.classList.add('moving'); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0018), false);
      clearTimeout(idle); idle = setTimeout(() => { root.classList.remove('moving'); layout(); }, 160);
    }, { passive: false });
  }

  // 수도권 ↔ 서울: 같은 좌표계라 카메라를 날려 보내면서 층을 바꿈
  function show(name, smooth) {
    cur = name;
    segEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === name));
    root.classList.toggle('lyr-on-gwangju', name === 'gwangju'); // 광주 지도에는 신도시 범례 숨김
    // 바뀌는 동안만 두 층을 겹쳐 보여 주고, 끝나면 안 보이는 층은 그리지 않음 (휴대폰 부담 줄이기)
    for (const n in layers) { layers[n].style.display = ''; layers[n].style.opacity = n === name ? 1 : 0; }
    clearTimeout(show.t); show.t = setTimeout(() => { for (const n in layers) if (n !== cur) layers[n].style.display = 'none'; }, 420);
    labels.forEach(o => { if (o.layer !== name) { o.vis = false; o.g.classList.add('off'); } });
    if (!W) return;
    if (smooth) flyTo(fits[name]); else setCam(fits[name]);
  }

  window.MapView = {
    open(container, context) {
      if (!built) { box = container; ctx = context || {}; build(); show(cur, false); }
      else if (W) layout();
    },
  };
})();
