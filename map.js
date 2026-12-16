// 🗺 지도 (수도권 / 서울 / 광주) — 확대·축소·이동, 앱 경로의 고속도로 정체 색칠·IC·신도시 표시
// 자료: map-data-<지도>.js (통계청 2018 시군구 경계, 한강 © OpenStreetMap). index.html이 처음 볼 지도만 먼저 불러오고 나머지는 뒤에서 받음
(function () {
  'use strict';
  if (window.MapView) return; // 이미 준비됨 (시간 초과 뒤 늦게 도착한 파일이 다시 실행돼도 지도를 새로 만들지 않음)
  const D = window.MAP_DATA;
  if (!D || !D.proj) return; // 지도 자료(map-data-*.js)를 받지 못했으면 오류 없이 멈춤 → index.html이 알아채고 다시 받음
  const NS = 'http://www.w3.org/2000/svg';
  const P = D.proj;
  const px = lng => (lng - P.lng0) * P.kx, py = lat => (P.lat0 - lat) * P.ky;
  // 🚇 지하철 노선 자료: map.js와 같은 버전으로 처음 쓸 때 받음
  const SUB_SRC = (() => { const c = document.currentScript, m = c && /\?v=([^&]+)/.exec(c.src); return 'subway-data.js' + (m ? '?v=' + m[1] : ''); })();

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
  .mv > svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; } /* 지도 화면만 (버튼 아이콘 svg는 제외) */
  .mv .sea { fill: url(#mvSea); }
  .mv .nb { fill: var(--mv-nb); }
  .mv .rg { fill: var(--mv-t0); stroke: var(--mv-t0); stroke-width: .6px; vector-effect: non-scaling-stroke; }
  .mv .rg.t1 { fill: var(--mv-t1); stroke: var(--mv-t1); } .mv .rg.t2 { fill: var(--mv-t2); stroke: var(--mv-t2); }
  .mv .rg.t3 { fill: var(--mv-t3); stroke: var(--mv-t3); } .mv .rg.t4 { fill: var(--mv-t4); stroke: var(--mv-t4); }
  .mv .rg.seoul { fill: var(--mv-seoul); stroke: var(--mv-seoul); }
  .mv .rg.incheon { fill: var(--mv-inch); stroke: var(--mv-inch); }
  /* 전국 지도: 앱의 출발·도착 도시 네 곳을 색으로 구분 (서울 노랑·인천 보라·수원 주황·광주 초록) */
  .mv .rg.suwon { fill: var(--mv-suwon); stroke: var(--mv-suwon); } .mv .rg.gj { fill: var(--mv-gj); stroke: var(--mv-gj); }
  .mv .nb { stroke: var(--mv-nb); stroke-width: .6px; vector-effect: non-scaling-stroke; }
  /* 땅 그림자는 뺌: 확대할수록 큰 그림으로 그려져서 휴대폰이 느려지고 메모리가 모자람(Out of Memory) */
  /* 움직이는 동안(밀기·확대)은 가볍게: 선 테두리를 잠깐 숨기고 선은 빠른 방식으로. 화면에 보이던 CCTV·IC는 그대로 따라 움직이고,
     새로 들어오거나 새로 나올 배율이 된 것은 손을 떼면 나타남 (움직이는 매 순간 겹침 검사를 하면 느려져서) */
  .mv.moving .tf.case { display: none; }
  .mv.moving .tf, .mv.moving path.bin, .mv.moving path.bnb, .mv.moving path.bedge, .mv.moving path.coast { shape-rendering: optimizeSpeed; }
  .mv .river { fill: var(--mv-river); stroke: var(--mv-riverln); stroke-width: .8px; vector-effect: non-scaling-stroke; }
  .mv path.bin, .mv path.bnb, .mv path.bedge, .mv path.coast, .mv .rd { fill: none; vector-effect: non-scaling-stroke; stroke-linejoin: round; stroke-linecap: round; }
  .mv .bin { stroke: var(--mv-bin); stroke-width: .9px; }
  .mv .bnb { stroke: var(--mv-bnb); stroke-width: .7px; stroke-dasharray: 3 3; }
  .mv .bedge { stroke: var(--mv-bedge); stroke-width: 1.3px; }
  .mv .coast { stroke: var(--mv-coast); stroke-width: 1.1px; }
  /* 시 바깥 경계: 금색이 서행(주황) 정체 색과 헷갈려서 보라 실선으로 (1206-208 요청 · 점선은 싫다고 하심) */
  .mv .lyr-seoul .bedge, .mv .lyr-incheon .bedge, .mv .lyr-suwon .bedge, .mv .bcity { stroke: var(--mv-cityedge); stroke-width: 1.6px; }
  .mv .rg.county { fill: var(--mv-county); stroke: var(--mv-county); }
  .mv .riverln { fill: none; stroke: var(--mv-riverln); stroke-width: 2px; vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; opacity: .9; stroke-width: 2.6px; }
  .mv .riverln.minor { stroke-width: 1.3px; opacity: .7; }
  .mv .lbl.poi rect { fill: var(--mv-glass); stroke: var(--mv-accent); stroke-width: 1px; }
  .mv .lbl.poi text { font-size: 11px; font-weight: 800; fill: var(--mv-text); stroke: none; }
  .mv .lbl.poi circle.dot { fill: var(--mv-accent); } .mv .lbl.poi circle.halo { fill: var(--mv-accent); opacity: .3; }
  .mv.lyr-on-gwangju .lg-sudo, .mv.lyr-on-korea .lg-sudo { display: none; }
  .mv .lyr-korea .bin { stroke: var(--mv-bedge); stroke-width: 1.1px; }
  /* 전국 도 이름: 도시 이름과 헷갈리지 않게 크고 연하게, 글자 사이를 띄워 넓은 지역 느낌 */
  .mv .lbl.prov text { font-size: 19px; font-weight: 600; fill: var(--mv-muted); fill-opacity: .55; stroke-opacity: .5; letter-spacing: 3px; }
  .mv .lbl.kcity text { font-size: 12px; font-weight: 800; fill: var(--mv-citytx); text-anchor: start; }
  .mv .lbl.kcity circle { fill: var(--mv-halo); stroke: var(--mv-text); stroke-width: 1.8px; }
  .mv .lbl.kcity.end circle { fill: var(--mv-accent); stroke: var(--mv-halo); }
  .mv .lbl.cam circle { fill: #2f7bff; stroke: var(--mv-halo); stroke-width: 1.6px; }
  .mv .lbl.cam path { fill: #fff; }
  /* 날씨 */
  /* 2줄: 왼쪽 = 교통이면 하행/상행, 날씨면 시간 고르기 / 오른쪽 = 교통 | 날씨 */
  .mv-mode { position: absolute; right: 12px; top: 58px; display: flex; padding: 3px; border-radius: 999px; background: var(--mv-glass); border: 1px solid var(--mv-glassln);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-mode button { border: 0; background: none; color: var(--mv-muted); font-weight: 800; font-size: 12.5px; padding: 6px 13px; border-radius: 999px; }
  .mv-mode button.on { background: var(--mv-text); color: var(--mv-halo); }
  .mv-mode button[data-v="weather"].on { background: #2f7bff; color: #fff; }
  /* 날씨 출처: 기상청 | 유럽 | 미국 | 일본 (왼쪽 2줄 자리). 상태 알약·특보 띠는 그 아래로 */
  .mv-wsrc { position: absolute; left: 12px; top: 58px; display: flex; padding: 3px; border-radius: 999px; background: var(--mv-glass); border: 1px solid var(--mv-glassln);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-wsrc[hidden] { display: none; }
  .mv-wsrc button { border: 0; background: none; color: var(--mv-muted); font-weight: 800; font-size: 12.5px; padding: 6px 9px; border-radius: 999px; }
  .mv-wsrc button.on { background: #2f7bff; color: #fff; }
  .mv.wxst .mv-warn { top: 140px; }
  /* 날씨 즐겨찾기: 출처 줄 아래 ⭐, 누르면 옆으로 장소가 쭉 펼쳐짐 (상태 알약·특보 띠는 그만큼 아래로) */
  .mv-wfav { position: absolute; left: 12px; right: 12px; top: 98px; display: flex; align-items: center; gap: 6px; pointer-events: none; }
  .mv-wfav[hidden] { display: none; }
  .mv-wfav > * { pointer-events: auto; }
  .mv-wfav .wf-star { flex: none; width: 36px; height: 36px; border-radius: 50%; padding: 0; font-size: 17px; line-height: 1; background: var(--mv-glass); border: 1px solid var(--mv-glassln);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-wfav.open .wf-star { background: #f5b301; border-color: #f5b301; }
  .mv-wfav .wf-me { flex: none; display: inline-flex; align-items: center; gap: 4px; height: 34px; padding: 0 12px 0 9px; border-radius: 999px; font-size: 13px; font-weight: 800; line-height: 1;
    white-space: nowrap; color: #2f7bff; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-wfav .wf-me svg { width: 17px; height: 17px; flex: none; }
  .mv-wfav .wf-list { display: none; gap: 6px; overflow-x: auto; scrollbar-width: none; min-width: 0; }
  .mv-wfav .wf-list::-webkit-scrollbar { display: none; }
  .mv-wfav.open .wf-list { display: flex; animation: mvWfIn .22s ease-out; } @keyframes mvWfIn { from { opacity: 0; transform: translateX(-12px); } }
  .mv-wfav .wf-list button { flex: none; height: 34px; padding: 0 13px; border-radius: 999px; font-size: 13px; font-weight: 800; color: var(--mv-text); white-space: nowrap;
    background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-wfav .wf-none { font-size: 12px; color: var(--mv-muted); padding: 0 6px; white-space: nowrap; align-self: center; }
  .mv.wffav .mv-wxbar { top: 142px; } .mv.wffav .mv-warn { top: 142px; } .mv.wffav.wxst .mv-warn { top: 182px; }
  .mv-wxbar { position: absolute; left: 12px; max-width: calc(100% - 24px); top: 100px; padding: 5px 4px; border-radius: 999px; background: var(--mv-glass); border: 1px solid var(--mv-glassln);
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); overflow: hidden; }
  .mv-wxbar[hidden], .mv-warn[hidden] { display: none; }
  .mv-wxbar .st { display: block; font-size: 11px; color: var(--mv-muted); padding: 0 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mv-wxbar .st.err { color: #e5383b; }
  .mv-warn { position: absolute; left: 12px; right: 12px; top: 100px; padding: 6px 12px; border-radius: 12px; background: rgba(245,158,11,.92); color: #1b1206; font-size: 12px; font-weight: 800;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mv-warn.open { white-space: normal; }
  .mv-wxbar .st.old { color: #d97706; font-weight: 700; }
  /* 날씨를 켜면 날씨만: 경로·정체 선, 정체 범례, 하행/상행, CCTV 아이콘 숨김 (정체 자료는 뒤에서 계속 받음) */
  .mv.wxon .traffic, .mv.wxon .mv-dir, .mv.wxon .mv-legend.tf, .mv.wxon .mv-legend:not(.tf) { display: none; } /* IC·JC·신도시 범례도 */
  .mv .rg.wxwarn { fill: var(--mv-wxwarn) !important; stroke: var(--mv-wxwarn) !important; }
  :root { --mv-wxwarn: rgba(245,158,11,.28); }
  .mv .lbl.wx rect { fill: var(--mv-halo); fill-opacity: .96; stroke: #2f7bff; stroke-width: 1.4px; }
  .mv .lbl.wx text { stroke: none; font-size: 15px; font-weight: 900; fill: var(--mv-text); text-anchor: middle; dominant-baseline: central; letter-spacing: -.2px; }
  .mv .lbl.wx text.amt { font-size: 11px; font-weight: 800; fill: #2f7bff; }
  .mv .lbl.wx text.nm { font-size: 12px; font-weight: 900; fill: var(--mv-text); paint-order: stroke; stroke: var(--mv-halo); stroke-width: 3px; stroke-linejoin: round; }
  /* 내 위치 */
  .mv .me { pointer-events: none; }
  .mv .me .acc { fill: rgba(47,123,255,.13); stroke: rgba(47,123,255,.45); stroke-width: 1px; }
  .mv .me .halo { fill: rgba(47,123,255,.28); animation: mvPulse 2s ease-out infinite; transform-origin: 0 0; }
  .mv .me .dot { fill: #2f7bff; stroke: #fff; stroke-width: 2.5px; }
  .mv .me rect { fill: #2f7bff; }
  .mv .me text { font-size: 11px; font-weight: 800; fill: #fff; text-anchor: middle; dominant-baseline: central; }
  @keyframes mvPulse { 0% { transform: scale(.6); opacity: 1; } 100% { transform: scale(1.8); opacity: 0; } }
  .mv-zoom button[data-z="me"] { font-size: 18px; color: #2f7bff; }
  .mv-zoom button[data-z="me"].on { background: rgba(47,123,255,.15); }
  /* 하행/상행 아래 2줄 (교통 화면만): 휴게소·쉼터·CCTV 켜기/끄기 / 내 위치·따라가기. 아이콘 + 글자 알약 */
  .mv-tog, .mv-loc { position: absolute; left: 12px; display: flex; gap: 6px; }
  /* 시설 줄은 🔧 시설 버튼을 눌렀을 때만 (fcopen). 닫혀 있으면 아래 두 줄이 그 자리로 올라감 */
  .mv-tog { top: 98px; } .mv-loc { top: 134px; }
  .mv.fcopen .mv-tog { top: 140px; } .mv.fcopen .mv-loc { top: 176px; }
  .mv:not(.fcopen) .mv-fac, .mv:not(.fcopen) .mv-facst { display: none; }
  /* 버튼이 화면 폭보다 많으면 옆으로 밀어서 봄 */
  .mv-tog { right: 0; padding-right: 12px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .mv-tog::-webkit-scrollbar { display: none; }
  .mv-tog button { flex: 0 0 auto; }
  /* 시설·즐겨찾기 고르기 (한 줄, 옆으로 밀어서 넘김). 하나만 고르고 다시 누르면 끔 */
  .mv-fac { position: absolute; left: 0; right: 0; top: 98px; display: flex; gap: 6px; padding: 2px 12px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
  .mv-fac::-webkit-scrollbar { display: none; }
  .mv-fac button { flex: 0 0 auto; height: 30px; padding: 0 11px; border-radius: 999px; font-size: 12px; font-weight: 800; line-height: 1; white-space: nowrap; color: var(--mv-text);
    border: 1px solid var(--mv-glassln); background: var(--mv-glass); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-fac button.on { background: #16a34a; border-color: #16a34a; color: #fff; }
  .mv-fac button[data-fc="fav"].on { background: #f5b301; border-color: #f5b301; color: #1b1206; }
  .mv.facon .mv-tog button { opacity: .35; pointer-events: none; }
  .mv-facst { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(196px + env(safe-area-inset-bottom)); max-width: 88%; padding: 7px 13px; border-radius: 14px; font-size: 12.5px; font-weight: 700;
    text-align: center; background: var(--mv-glass); border: 1px solid var(--mv-glassln); color: var(--mv-text); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); pointer-events: none; }
  .mv-facst[hidden] { display: none; }
  .mv-facst small { display: block; font-size: 11px; font-weight: 600; color: var(--mv-muted); margin-top: 2px; }
  .mv.wxon .mv-fac, .mv.wxon .mv-facst { display: none; }
  .mv-tog button, .mv-loc button { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 11px 0 8px; border-radius: 999px; font-size: 12px; font-weight: 800; line-height: 1;
    border: 1px solid var(--mv-glassln); background: var(--mv-glass); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); white-space: nowrap; }
  .mv-tog svg, .mv-loc svg { width: 16px; height: 16px; flex: none; }
  .mv-tog button { color: var(--mv-muted); }
  .mv-tog button:not(.on) span { text-decoration: line-through; opacity: .75; }
  .mv-tog button.on { color: var(--fg); background: var(--tint); border-color: var(--line); }
  .mv-tog [data-tg="rest"] { --fg: #7c4dff; --tint: rgba(139,92,246,.16); --line: rgba(139,92,246,.55); }
  .mv-tog [data-tg="sh"] { --fg: var(--mv-text); --tint: rgba(100,116,139,.2); --line: rgba(100,116,139,.6); }
  .mv-tog [data-tg="cam"] { --fg: #2f7bff; --tint: rgba(47,123,255,.15); --line: rgba(47,123,255,.55); }
  .mv-tog [data-tg="tf"] { --fg: #d32f2f; --tint: rgba(229,56,59,.12); --line: rgba(229,56,59,.5); }
  /* 🚦 정체 끔: 경로선(정체 색)·방향 화살표·노선 이름·정체 범례·갱신 시각 숨김 (사고 점과 범례의 '사고'는 그대로) */
  .mv.rtoff .traffic, .mv.tfoff .mv-tfinfo, .mv.tfoff .mv-legend.tf span:has(.l-tf), .mv.tfoff .mv-legend.tf:not(:has(.l-inc)) { display: none; }
  .mv-tog [data-tg="ev"] { --fg: #16a34a; --tint: rgba(22,163,74,.15); --line: rgba(22,163,74,.55); }
  /* 반경 도구 버튼 (📡 반경 → 📡 20km…) + 켰을 때만 ✕. 켜면 CCTV·휴게소·쉼터·충전 버튼과 시설 줄은 숨김 */
  .mv-tog [data-tg="rad"] { --fg: #0f9a50; --tint: rgba(63,220,138,.2); --line: rgba(63,220,138,.7); }
  .mv-tog [data-tg="rad"]:not(.on) span { text-decoration: none; opacity: 1; }
  .mv-tog button[hidden] { display: none; }
  .mv-tog .rdx { padding: 0 11px; color: var(--mv-text); }
  .mv.rdon .mv-tog button:not([data-tg="rad"]):not([data-tg="dst"]):not([data-tg="sub"]):not(.rdx), .mv.rdon .mv-fac, .mv.rdon .mv-facst { display: none; }
  /* 📏 거리 버튼 (📏 거리 → 📏 123km) + 켰을 때만 ✕. 도구 화면에서만 */
  .mv-tog [data-tg="dst"] { --fg: #7c3aed; --tint: rgba(124,58,237,.16); --line: rgba(124,58,237,.6); }
  .mv-tog [data-tg="dst"]:not(.on) span { text-decoration: none; opacity: 1; }
  .mv.facon .mv-tog [data-tg="rad"], .mv.facon .mv-tog [data-tg="fc"] { opacity: 1; pointer-events: auto; }
  .mv-tog [data-tg="fc"] { --fg: #ea580c; --tint: rgba(234,88,12,.15); --line: rgba(234,88,12,.55); }
  /* 🚇 지하철 버튼 (🚇 지하철 → 🚇 도시 선택 → 🚇 수도권) + 켰을 때만 ✕. 도구 화면에서만 */
  .mv-tog [data-tg="sub"] { --fg: #0052A4; --tint: rgba(0,82,164,.14); --line: rgba(0,82,164,.55); }
  .mv-tog [data-tg="sub"]:not(.on) span { text-decoration: none; opacity: 1; }
  .mv:not(.tlon) .mv-tog [data-tg="sub"], .mv:not(.tlon) .mv-tog .sbx { display: none; }
  /* 노선 선(굵기는 확대해도 그대로, 넓게 볼 때는 가늘게)·역 점(sbxd: 갈아타는 역만, sbdot: 모든 역)·역 이름 */
  .mv .mv-sub path { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; }
  .mv .mv-sub .cs { stroke: var(--mv-halo); stroke-width: 6.5px; opacity: .9; }
  .mv .mv-sub .ln { stroke-width: 3.6px; }
  .mv.sbon:not(.sbxd) .mv-sub .cs { stroke-width: 4.6px; } .mv.sbon:not(.sbxd) .mv-sub .ln { stroke-width: 2.4px; }
  .mv .mv-sub .dr, .mv .mv-sub .dw { display: none; }
  .mv .mv-sub .dr { stroke: var(--mv-text); stroke-width: 8px; } .mv .mv-sub .dr.x { stroke-width: 11.5px; }
  .mv .mv-sub .dw { stroke: var(--mv-halo); stroke-width: 5px; } .mv .mv-sub .dw.x { stroke-width: 8px; }
  .mv.sbxd .mv-sub .x, .mv.sbdot .mv-sub .dr, .mv.sbdot .mv-sub .dw { display: inline; }
  .mv .mv-sbn text { font-size: 11.5px; font-weight: 800; fill: var(--mv-text); paint-order: stroke; stroke: var(--mv-halo); stroke-width: 3px; stroke-linejoin: round; dominant-baseline: central; }
  .mv .mv-sbn text.x { font-size: 12.5px; font-weight: 900; }
  .mv.big .mv-sbn text { font-size: 15px; } .mv.big .mv-sbn text.x { font-size: 16px; }
  /* 역을 눌렀을 때 카드: 역 이름 + 갈아타는 노선 */
  .mv-pc.sb { border-color: #0052A4; padding-right: 52px; }
  .mv-pc .sb-ln { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 7px; }
  .mv-pc .sb-ln i { padding: 3px 9px; border-radius: 999px; font-style: normal; font-size: 12.5px; font-weight: 800; }
  .mv-pc .sb-x { position: absolute; top: 9px; right: 9px; width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--mv-glassln); background: var(--mv-glass); color: var(--mv-text); font-size: 14px; font-weight: 800; }
  .mv-pc .sb-w { display: flex; gap: 8px; margin: 10px -40px 0 0; }
  .mv-pc .sb-w a { flex: 1; display: flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border-radius: 10px; font-size: 14px; font-weight: 800; text-decoration: none; }
  .mv-pc .sb-w a i { font-style: normal; display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 6px; font-size: 12px; font-weight: 900; }
  .mv-pc .sb-w .nv { background: #03C75A; color: #fff; } .mv-pc .sb-w .nv i { background: #fff; color: #03C75A; }
  .mv-pc .sb-w .kk { background: #FEE500; color: #191919; } .mv-pc .sb-w .kk i { background: #191919; color: #FEE500; }
  /* 🚇 역 카드 = 카카오 장소 카드와 같은 내용: 아래까지 내려 넓게, 길면 카드 안에서 밀어 보기 */
  .mv-pc.sb { bottom: calc(12px + env(safe-area-inset-bottom)); max-height: 58%; overflow-y: auto; overscroll-behavior: contain; z-index: 4; }
  .mv-pc.sb.big { max-height: 70%; }
  .mv-pc.sb .ad { display: block; margin-top: 2px; font-size: 12.5px; color: var(--mv-muted); } .mv-pc.sb .ad.ra { color: var(--mv-text); font-weight: 600; } .mv-pc.sb .ad.ja { margin-top: 0; font-size: 11.5px; }
  .mv-pc.sb .ln { margin-top: 8px; font-size: 14px; font-weight: 800; } .mv-pc.sb .ln.err { color: #ef4444; font-weight: 700; font-size: 13px; }
  .mv-pc.sb .ln small, .mv-pc.sb .bus small { display: inline; margin: 0 0 0 4px; font-weight: 600; font-size: 12.5px; color: var(--mv-muted); }
  .mv-pc.sb .ord-as { margin: 8px -40px 0 0; }
  .mv-pc.sb .ord-a.kk { color: #3c1e1e; background: #fee500; border-color: #f0d800; } .mv-pc.sb .ord-a.tel { color: var(--mv-text); }
  .mv-pc.sb .sb-kk { display: block; width: calc(100% + 40px); margin-top: 8px; height: 38px; border-radius: 10px; border: 1px solid #f0d800; background: #fee500; color: #3c1e1e; font-size: 13.5px; font-weight: 800; }
  .mv-pc.sb .bus { display: block; margin-top: 8px; height: 36px; padding: 0 12px; border-radius: 9px; border: 1px solid #c9d3e0; background: #eef4ff; color: #1f4fbf; font-size: 13px; font-weight: 800; }
  .mv-pc.sb .kb { margin: 10px -40px 0 0; padding-top: 8px; border-top: 1px solid var(--mv-glassln); } .mv-pc.sb .kb > .ln { margin: 0 0 8px; }
  .mv-pc.sb .kb b, .mv-pc.sb .kb small { display: inline; margin-top: 0; }  /* 🗺 노선도 버튼 (지하철을 켰을 때 오른쪽, 확대 버튼 위) */
  .mv-lmb { position: absolute; right: 12px; bottom: calc(196px + env(safe-area-inset-bottom)); pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px;
    width: 52px; height: 52px; border-radius: 14px; border: 2px solid #0052A4; background: var(--mv-halo); color: #0052A4; font-size: 19px; line-height: 1; box-shadow: 0 3px 12px rgba(0,0,0,.25); }
  .mv-lmb span { font-size: 11px; font-weight: 900; }
  .mv:not(.sbon) .mv-lmb, .mv:not(.tlon) .mv-lmb { display: none; }
  /* 노선도 창: 화면 가득, 두 손가락 확대·축소, 끌기, 두 번 탭 확대 */
  .lm-ov { position: fixed; inset: 0; z-index: 9000; display: flex; flex-direction: column; background: #fff; touch-action: none; }
  .lm-ov[hidden] { display: none; }
  .lm-ov .lm-h { flex: none; display: flex; align-items: center; gap: 8px; padding: calc(8px + env(safe-area-inset-top)) 8px 8px 16px; border-bottom: 1px solid #e3e6ea; background: #fff; color: #1b1f24; }
  .lm-ov .lm-h b { flex: 1; font-size: 16px; font-weight: 900; }
  .lm-ov .lm-h button { width: 44px; height: 44px; border: 1px solid #d5d9df; border-radius: 12px; background: #f4f6f8; color: #1b1f24; font-size: 18px; font-weight: 800; }
  .lm-ov .lm-v { position: relative; flex: 1; overflow: hidden; background: #fff; }
  .lm-ov .lm-v img { position: absolute; left: 0; top: 0; transform-origin: 0 0; max-width: none; user-select: none; -webkit-user-drag: none; pointer-events: none; }
  .lm-ov .lm-z { position: absolute; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; border-radius: 12px; overflow: hidden; border: 1px solid #d5d9df; background: rgba(255,255,255,.95); }
  .lm-ov .lm-z button { width: 44px; height: 44px; border: 0; background: none; color: #1b1f24; font-size: 20px; }
  .lm-ov .lm-z button + button { border-top: 1px solid #d5d9df; }
  .lm-ov .lm-src { position: absolute; left: 10px; bottom: calc(8px + env(safe-area-inset-bottom)); font-size: 10.5px; color: #8a929c; pointer-events: none; }
  /* 📍 노선도 위 내 위치: 역 자리에 파란 점 + 퍼지는 물결, 그 위에 파란 핀 (확대·축소해도 크기 그대로) */
  .lm-ov .lm-me { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; z-index: 2; --lift: 6px; }
  .lm-ov .lm-me[hidden] { display: none; }
  .lm-ov .lm-me::before { content: ''; position: absolute; left: -24px; top: -24px; width: 48px; height: 48px; border-radius: 50%; background: rgba(30,110,240,.16); border: 2px solid rgba(30,110,240,.45); box-sizing: border-box; } /* 늘 보이는 연한 원 */
  .lm-ov .lm-me-ring { position: absolute; left: -34px; top: -34px; width: 68px; height: 68px; border-radius: 50%; background: rgba(30,110,240,.32); border: 3px solid rgba(30,110,240,.7); box-sizing: border-box; animation: lmMeRing 1.8s ease-out infinite; }
  .lm-ov .lm-me-dot { position: absolute; left: -8px; top: -8px; width: 16px; height: 16px; border-radius: 50%; background: #1e6ef0; border: 3px solid #fff; box-shadow: 0 1px 6px rgba(0,0,0,.35); box-sizing: border-box; }
  .lm-ov .lm-me-pin { position: absolute; left: -21px; top: calc(-55px - var(--lift)); filter: drop-shadow(0 3px 4px rgba(0,0,0,.35)); animation: lmMeBob 1.8s ease-in-out infinite; transform-origin: 50% 100%; }
  .lm-ov .lm-me.lbl .lm-me-dot { display: none; }
  @keyframes lmMeRing { 0% { transform: scale(.35); opacity: 1; } 100% { transform: scale(1.25); opacity: 0; } }
  @keyframes lmMeBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
  .lm-ov .lm-mec { position: absolute; left: 10px; top: 10px; z-index: 3; display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 14px 0 10px; border-radius: 19px; border: 0;
    background: #1557d6; color: #fff; font-size: 13.5px; font-weight: 700; box-shadow: 0 3px 12px rgba(21,87,214,.4); }
  .lm-ov .lm-mec[hidden] { display: none; }
  .lm-ov .lm-mec i { width: 12px; height: 12px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(255,255,255,.35); }
  .lm-ov .lm-mec b { font-weight: 900; }
  .lm-ov .lm-msg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; font-size: 14px; font-weight: 700; color: #6b7280; }
  /* 화면 세 가지: 교통(정체·CCTV·사고·휴게소·시설·따라가기) / 날씨 / 도구(tlon: 📡 반경만. 경로선 없음) */
  .mv-mode button[data-v="tool"].on { background: #0f9a50; color: #fff; }
  .mv:not(.tlon) .mv-tog [data-tg="rad"], .mv:not(.tlon) .mv-tog [data-tg="dst"], .mv:not(.tlon) .mv-tog .rdx { display: none; }
  .mv.tlon .mv-tog button:not([data-tg="rad"]):not([data-tg="dst"]):not([data-tg="sub"]):not(.rdx),.mv.tlon .mv-fac, .mv.tlon .mv-facst, .mv.tlon .mv-dir { display: none; }
  .mv.tlon .mv-loc [data-l="follow"], .mv.tlon .mv-legend.tf, .mv.tlon .mv-legend span:has(.l-rest) { display: none; }
  /* 도구 화면에는 하행·상행 줄이 없으니 그 빈자리로 한 줄 올림 (장소·거리 창도 같이) */
  .mv.tlon .mv-tog { top: 58px; } .mv.tlon .mv-loc { top: 94px; }
  .mv.tlon .mv-pl { top: 72px; } .mv.tlon .mv-ds { top: 96px; }
  /* 도구 화면: 날씨처럼 경로선(정체 색) 자체를 숨김 */
  .mv.tlon .traffic { display: none; }
  .mv-loc button { color: #2f7bff; }
  .mv-loc button.on { background: #2f7bff; border-color: #2f7bff; color: #fff; }
  /* 📍 내 장소: 버튼(내 위치 줄 끝)·검색 창·지도 핀·핀을 눌렀을 때 카드 */
  .mv-loc button.plb { color: #db2777; }
  .mv-loc button.plb.on { background: #db2777; border-color: #db2777; color: #fff; }
  /* 📤 위치 보내기: 도구 화면에서만 (카카오톡 노란색) */
  .mv-loc button.sndb { color: #3c1e1e; background: #fee500; border-color: #e6cf00; }
  .mv:not(.tlon) .mv-loc button.sndb { display: none; }
  /* 🍽 맛집: 네이버 지도 즐겨찾기 폴더(공유 링크)를 엶. 폰에서는 네이버 지도 앱, 컴퓨터에서는 목록 웹페이지 */
  .mv-loc button.mjb { color: #03a94d; }
  /* 끝까지 확대 → '상세지도로 전환할까요?' (카카오 지도) (아래 가운데, 확대 버튼 왼쪽) */
  .mv-kkask { position: absolute; left: 12px; right: 76px; bottom: 96px; z-index: 6; display: flex; flex-direction: column; gap: 10px; padding: 14px 14px 12px; border-radius: 16px;
    background: var(--mv-halo); border: 1px solid var(--mv-glassln); box-shadow: 0 8px 28px rgba(0, 0, 0, .35); color: var(--mv-text); }
  .mv-kkask[hidden] { display: none; }
  .mv-kkask b { font-size: 15px; font-weight: 900; }
  .mv-kkask div { display: flex; gap: 8px; }
  .mv-kkask button { flex: 1; height: 44px; border-radius: 12px; border: 1px solid var(--mv-glassln); background: transparent; color: var(--mv-text); font-size: 15px; font-weight: 800; }
  .mv-kkask button.y { background: #2f7bff; border-color: #2f7bff; color: #fff; }
  .mv-pl { position: absolute; left: 10px; right: 10px; top: 112px; max-height: calc(100% - 250px); display: flex; flex-direction: column; border-radius: 16px; overflow: hidden;
    background: var(--mv-halo); border: 1px solid var(--mv-glassln); box-shadow: 0 8px 28px rgba(0, 0, 0, .45); color: var(--mv-text); touch-action: pan-y; }
  .mv-pl[hidden], .mv-pc[hidden] { display: none; }
  .mv-pl .pl-h { display: flex; align-items: center; justify-content: space-between; padding: 10px 10px 4px 14px; font-size: 14px; }
  .mv-pl button { font: inherit; color: inherit; cursor: pointer; }
  .mv-pl .pl-h button { border: 0; background: none; font-size: 18px; width: 36px; height: 32px; color: var(--mv-muted); }
  .mv-pl form { display: flex; gap: 6px; padding: 4px 10px 8px; }
  .mv-pl input { flex: 1; min-width: 0; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--mv-glassln); background: var(--mv-glass); color: var(--mv-text); font-size: 15px; }
  .mv-pl form button { flex: none; height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: #db2777; color: #fff; font-weight: 800; font-size: 14px; }
  .mv-pl .pl-bd { overflow-y: auto; padding: 0 6px 8px; -webkit-overflow-scrolling: touch; }
  .mv-pl .pl-sub { padding: 8px 8px 4px; font-size: 11.5px; font-weight: 800; color: var(--mv-muted); }
  .mv-pl .pl-row { display: flex; align-items: stretch; gap: 4px; border-top: 1px solid var(--mv-glassln); }
  .mv-pl .pl-it { flex: 1; min-width: 0; display: block; text-align: left; border: 0; background: none; padding: 9px 8px; }
  .mv-pl .pl-it b { display: block; font-size: 14px; font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mv-pl .pl-it small { display: block; margin-top: 2px; font-size: 11.5px; color: var(--mv-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mv-pl .pl-it i { font-style: normal; font-weight: 700; color: #db2777; }
  .mv-pl .pl-row.out .pl-it { opacity: .5; }
  .mv-pl .pl-ic { flex: none; width: 42px; border: 0; background: none; font-size: 17px; }
  .mv-pl .pl-msg { padding: 14px 10px; font-size: 13px; line-height: 1.5; color: var(--mv-muted); text-align: center; }
  .mv-pl .pl-msg.err { color: #ef4444; }
  /* 📏 거리 창: 📍 내 장소 창과 같은 모양 (A·B 검색 칸 두 줄 + 빠른 선택 + 최근 검색) */
  .mv-ds { top: 136px; }
  .mv-ds form { align-items: center; padding: 2px 10px 6px; }
  .mv-ds form button { background: #7c3aed; }
  .mv-ds .ds-k { flex: none; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #7c3aed; color: #fff; font-size: 13px; font-weight: 900; }
  .mv-ds input.set { border-color: #7c3aed; box-shadow: inset 0 0 0 1px #7c3aed; font-weight: 800; }
  .mv-ds .ds-q { display: flex; align-items: center; gap: 8px; padding: 4px 8px 6px; font-size: 11.5px; font-weight: 800; color: var(--mv-muted); }
  .mv-ds .ds-q button { height: 32px; padding: 0 12px; border-radius: 10px; border: 1.5px solid #2f7bff; background: none; color: #2f7bff; font-size: 13px; font-weight: 800; }
  .mv-pc { position: absolute; left: 12px; right: 12px; bottom: calc(196px + env(safe-area-inset-bottom)); padding: 11px 12px 10px; border-radius: 16px; background: var(--mv-halo);
    border: 1px solid rgba(219, 39, 119, .6); box-shadow: 0 8px 24px rgba(0, 0, 0, .45); color: var(--mv-text); }
  .mv-pc b { display: block; font-size: 15px; font-weight: 900; } .mv-pc small { display: block; margin-top: 2px; font-size: 12px; color: var(--mv-muted); }
  .mv-pc em { display: block; margin-top: 5px; font-style: normal; font-size: 13px; font-weight: 800; color: #0f9a50; } .mv-pc em.out { color: #ef4444; }
  .mv-pc .pc-b { display: flex; gap: 6px; margin-top: 9px; }
  .mv-pc .pc-b button { height: 36px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--mv-glassln); background: var(--mv-glass); color: var(--mv-text); font-size: 13px; font-weight: 800; }
  .mv-pc .pc-b button[data-c="rad"] { flex: 1; background: #ef4444; border-color: #ef4444; color: #fff; }
  .mv .lbl.pl circle.pd { fill: #db2777; stroke: #fff; stroke-width: 2.2px; } .mv .lbl.pl circle.pi { fill: #fff; }
  .mv .lbl.pl text.nm { font-size: 11.5px; font-weight: 800; fill: var(--mv-text); text-anchor: start; stroke-width: 3px; }
  .mv.wxon .mv-tog, .mv.wxon .mv-loc { display: none; }
  .mv-toast { position: absolute; left: 50%; bottom: calc(150px + env(safe-area-inset-bottom)); transform: translateX(-50%); padding: 8px 14px; border-radius: 999px; font-size: 13px; font-weight: 700;
    background: var(--mv-glass); border: 1px solid var(--mv-glassln); color: var(--mv-text); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); white-space: nowrap; pointer-events: none; transition: opacity .3s; }
  .mv-toast[hidden] { display: block; opacity: 0; }
  /* 멀리 가는 지도 바꾸기(수도권·서울·인천·수원 ↔ 광주) 연출: 구름·비행기·그림자·경로·안내·착륙 파동. 지도 위에 얹기만 하고 손가락은 지도로 통과 */
  .mv-fly { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
  .mv-fly > * { position: absolute; }
  .mv-fly .vig { inset: 0; background: radial-gradient(ellipse at 50% 50%, transparent 38%, rgba(0,8,22,.62) 100%); opacity: 0; }
  .mv-fly svg.route { inset: 0; width: 100%; height: 100%; overflow: visible; }
  .mv-fly .route line { stroke: #fff; stroke-width: 2.2px; stroke-linecap: round; }
  .mv-fly .route line.done { opacity: .35; }
  .mv-fly .route line.todo { stroke-dasharray: 1 9; stroke-width: 3px; opacity: .9; }
  .mv-fly .route circle.o { fill: #fff; opacity: .65; }
  .mv-fly .route circle.d { fill: var(--mv-accent); stroke: #fff; stroke-width: 2px; }
  .mv-fly .cloud { left: 0; top: 0; will-change: transform, opacity; opacity: 0;
    background: radial-gradient(closest-side at 32% 58%, rgba(255,255,255,.95), rgba(255,255,255,0)), radial-gradient(closest-side at 60% 42%, rgba(255,255,255,.92), rgba(255,255,255,0)),
      radial-gradient(closest-side at 52% 66%, rgba(236,242,250,.9), rgba(236,242,250,0)), radial-gradient(closest-side at 50% 80%, rgba(110,130,160,.22), rgba(110,130,160,0)); }
  .mv-fly .plane, .mv-fly .shadow { left: 50%; top: 50%; width: 40px; height: 40px; margin: -20px 0 0 -20px; will-change: transform; }
  .mv-fly svg.pl { width: 100%; height: 100%; display: block; }
  .mv-fly .plane svg.pl { fill: #fff; stroke: rgba(0,0,0,.5); stroke-width: .7px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.45)); }
  .mv-fly .plane svg.pl .wing { fill: var(--mv-accent); }
  .mv-fly .shadow svg.pl { fill: rgba(0,0,0,.6); }
  .mv-fly .pill { left: 50%; top: calc(50% + 44px); transform: translateX(-50%); padding: 7px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; white-space: nowrap; opacity: 0;
    background: var(--mv-glass); border: 1px solid var(--mv-glassln); color: var(--mv-text); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-fly .ring { left: 50%; top: 50%; width: 26px; height: 26px; margin: -13px 0 0 -13px; border-radius: 50%; border: 3px solid var(--mv-accent); animation: mvRing .85s ease-out forwards; }
  .mv-fly .ring.r2 { animation-delay: .18s; opacity: 0; }
  @keyframes mvRing { from { transform: scale(.4); opacity: 1; } to { transform: scale(7); opacity: 0; } }
  .mv-fly.out > :not(.ring) { opacity: 0 !important; transition: opacity .35s; }
  .mv .lbl.cam text { font-size: 10.5px; font-weight: 700; fill: var(--mv-text); text-anchor: start; stroke-width: 3px; }
  .mv .lbl.cam text.l, .mv .lbl.rest text.nm.l, .mv .lbl.evc text.nm.l { text-anchor: end; }
  /* 사고 마크: 교통사고 큰 빨강, 고장·장애물 작은 주황. 사고 난 구간이 정체·서행 중이면 둘레가 퍼짐 */
  .mv .lbl.inc .dot { fill: #e5383b; stroke: #fff; stroke-width: 2.5px; }
  .mv .lbl.inc.brk .dot { fill: #f08c00; }
  .mv .lbl.inc text { font-size: 12px; font-weight: 900; fill: #fff; stroke: none; letter-spacing: -.5px; }
  .mv .lbl.inc.brk text { font-size: 9.5px; }
  .mv .lbl.inc .halo { fill: rgba(229,56,59,.45); animation: mvPulse 1.4s ease-out infinite; transform-origin: 0 0; }
  .mv .lbl.inc.brk .halo { fill: rgba(240,140,0,.45); }
  .mv-legend .l-inc { width: 12px; height: 12px; border-radius: 50%; background: #e5383b; border: 1.5px solid #fff; box-sizing: border-box; }
  @media (prefers-reduced-motion: reduce) { .mv .lbl.inc .halo { animation: none; } }
  /* 휴게소(보라 네모 + 포크·나이프)·졸음쉼터(회색 동그라미 + Zz). 고른 하행/상행 쪽만 */
  .mv .lbl.rest rect.ic { fill: #8b5cf6; stroke: var(--mv-halo); stroke-width: 1.6px; }
  .mv .lbl.rest.sh rect.ic { fill: #5f6b7d; }
  .mv .lbl.rest .gl { fill: none; stroke: #fff; stroke-width: 2.6px; stroke-linecap: round; stroke-linejoin: round; }
  .mv .lbl.rest text.nm { font-size: 10.5px; font-weight: 800; fill: var(--mv-text); text-anchor: start; stroke-width: 3px; }
  .mv .lbl.rest tspan.ev { fill: #16a34a; } .mv .lbl.rest tspan.ev.zero { fill: #e5383b; }
  /* 휴게소 버튼을 꺼도 충전소가 있으면 초록 ⚡ 아이콘으로 남김 */
  .mv .lbl.rest .evic { display: none; } .mv .lbl.rest.evonly .evic { display: inline; }
  .mv .lbl.rest.evonly rect.ic, .mv .lbl.rest.evonly .gl { display: none; }
  .mv .lbl.rest .evic rect { fill: #16a34a; stroke: var(--mv-halo); stroke-width: 1.6px; } .mv .lbl.rest .evic path { fill: #fff; }
  /* 정보를 주지 않는 휴게소(신풍 등·민자): 회색 아이콘 */
  .mv .lbl.rest.noinfo rect.ic { fill: #9aa3af; }
  /* 시설 고르기: 시설 표시는 초록, 마감은 빨강. 확인 불가·정보 없음은 흐리게 */
  .mv .lbl.rest tspan.fc { fill: #16a34a; } .mv .lbl.rest tspan.fc.closed { fill: #e5383b; } .mv .lbl.rest tspan.fc.unk { fill: var(--mv-muted); font-weight: 600; }
  .mv .lbl.rest.dim { opacity: .45; }
  /* 즐겨찾기 표시: 노란 별 + 종류 아이콘 + 이름 (하행/상행 작게) */
  .mv .lbl.favl circle.st { fill: #f5b301; stroke: var(--mv-halo); stroke-width: 1.6px; } .mv .lbl.favl path.st { fill: #fff; }
  .mv .lbl.favl circle.bc { fill: #2f7bff; stroke: var(--mv-halo); stroke-width: 1.4px; } .mv .lbl.favl path.bc { fill: #fff; }
  .mv .lbl.favl rect.br { fill: #8b5cf6; stroke: var(--mv-halo); stroke-width: 1.4px; } .mv .lbl.favl rect.br.noinfo { fill: #9aa3af; }
  .mv .lbl.favl rect.be { fill: #16a34a; stroke: var(--mv-halo); stroke-width: 1.4px; } .mv .lbl.favl path.be { fill: #fff; } .mv .lbl.favl rect.be.bec { fill: #0891b2; }
  /* 도심 급속 충전소(서울·인천·수원·광주): 청록 ⚡ 네모 (휴게소 충전 초록과 구분). 상태를 아직 안 받았으면 대수만 회색 */
  .mv .lbl.evc rect.ic { fill: #0891b2; stroke: var(--mv-halo); stroke-width: 1.6px; } .mv .lbl.evc path { fill: #fff; }
  .mv .lbl.evc text.nm { font-size: 10.5px; font-weight: 800; fill: var(--mv-text); text-anchor: start; stroke-width: 3px; }
  .mv .lbl.evc tspan.ev { fill: #0e7490; } .mv .lbl.evc tspan.ev.zero { fill: #e5383b; } .mv .lbl.evc tspan.ev.unk { fill: var(--mv-muted); }
  /* 택시·버스 차고지·전시장 등 이용이 어려울 수 있는 곳: 아이콘을 흐리게 */
  .mv .lbl.evc.cau rect.ic, .mv .lbl.evc.cau path { opacity: .5; }
  /* 휴게소·즐겨찾기 ⚡: 하루 넘게 상태 변화가 없거나 아직 상태를 모르면 회색 */
  .mv .lbl.rest tspan.ev.unk, .mv .lbl.favl tspan.ev.unk { fill: var(--mv-muted); }
  .mv .lbl.favl .gl { fill: none; stroke: #fff; stroke-width: 2.8px; stroke-linecap: round; stroke-linejoin: round; }
  .mv .lbl.favl text.nm { font-size: 11px; font-weight: 800; fill: var(--mv-text); text-anchor: start; stroke-width: 3px; }
  .mv .lbl.favl tspan.ev { fill: #16a34a; } .mv .lbl.favl tspan.ev.zero { fill: #e5383b; } .mv .lbl.favl tspan.dt { font-size: 9px; font-weight: 600; fill: var(--mv-muted); }
  .mv-legend .l-rest { width: 13px; height: 13px; border-radius: 3px; background: #8b5cf6; color: #fff; display: inline-grid; place-items: center; }
  .mv-legend .l-rest.sh { border-radius: 50%; background: #5f6b7d; }
  .mv-legend .l-rest svg { width: 9px; height: 9px; stroke-width: 3; }
  .mv .rd.case { stroke: var(--mv-rdcase); stroke-width: 5px; }
  .mv .rd.line { stroke: var(--mv-road); stroke-width: 2.2px; }
  .mv .lyr { transition: opacity .35s; }
  .mv .labels.pop { animation: mvPop .45s ease-out; } /* 다른 지도에 도착하면 이름표가 부드럽게 나타남 */
  @keyframes mvPop { from { opacity: 0; } }
  /* 경로 정체 색칠 (정체 화면과 같은 ITS 자료) */
  .mv .tf { fill: none; vector-effect: non-scaling-stroke; stroke-linecap: round; stroke-linejoin: round; }
  .mv .tf.case { stroke: var(--mv-rdcase); stroke-width: 8px; }
  .mv .tf.none { stroke: var(--mv-tfnone); stroke-width: 4.5px; }
  .mv .tf.ok { stroke: var(--mv-tfok); stroke-width: 4.5px; }
  .mv .tf.slow { stroke: var(--mv-tfslow); stroke-width: 4.5px; }
  .mv .tf.jam { stroke: var(--mv-tfjam); stroke-width: 5px; }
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
  .mv .lbl.road text { font-size: 11px; font-weight: 800; fill: var(--mv-ictx); letter-spacing: -.2px; stroke-width: 3.5px; }
  /* 방향 화살표: 흰색 + 어두운 테두리 (초록·주황·빨강 정체 선 위에서도 보이게), 누를 수 없음 */
  .mv .lbl.arw { pointer-events: none; }
  .mv .lbl.arw path { fill: #fff; stroke: rgba(10,14,22,.8); stroke-width: 1.6px; stroke-linejoin: round; paint-order: stroke; }
  .mv .lbl.off { display: none; }
  .mv .lbl.ddp circle.dot { fill: #e14a32; stroke: #fff; stroke-width: 1.6px; } .mv .lbl.ddp circle.halo { fill: #e14a32; opacity: .3; }
  .mv .lbl.ddp path { fill: none; stroke: #e14a32; stroke-width: 1.6px; stroke-dasharray: 3 2.5; }
  .mv .lbl.lm text { stroke: none; font-size: 11px; font-weight: 800; letter-spacing: -.3px; }
  .mv .lbl.lm .pc { stroke: #fff; stroke-width: 2px; } .mv .lbl.lm text.pi { font-size: 10px; }
  .mv .lbl.lm .lm-b { transform-box: fill-box; transform-origin: 50% 100%; }
  .mv .lbl.lm.alive .lm-b { animation: mvLmWig .5s ease-in-out 2; } @keyframes mvLmWig { 30% { transform: rotate(-5deg); } 65% { transform: rotate(4deg); } }
  /* 레이더: 초록 원 + 10km 고리, 빔은 네 바퀴 돌고 사라짐 (계속 돌면 휴대폰 부담). 가운데 점은 몇 번 깜빡 */
  .mv .mv-radar { pointer-events: none; }
  .mv .mv-radar .rr { animation: mvRadarIn .5s ease-out; } @keyframes mvRadarIn { from { opacity: 0; } }
  .mv .mv-radar .disk { fill: rgba(63, 220, 138, .07); stroke: #3fdc8a; stroke-width: 2px; }
  .mv .mv-radar .ring { fill: none; stroke: rgba(63, 220, 138, .45); stroke-width: 1px; stroke-dasharray: 3 4; }
  .mv .mv-radar .beam { stroke: #8af5bd; stroke-width: 2px; }
  .mv .mv-radar .sw { animation: mvRadarSw 2.4s linear 4, mvRadarOff .8s ease-out 9.6s forwards; } @keyframes mvRadarSw { to { transform: rotate(360deg); } } @keyframes mvRadarOff { to { opacity: 0; } }
  /* 가운데 점: 빨간 큰 점 + 흰 테두리 + 가운데 흰 점 (지도 위에서 잘 보이게) */
  .mv .mv-radar .chh { fill: none; stroke: rgba(10,14,22,.85); stroke-width: 5.5px; stroke-linecap: round; }
  .mv .mv-radar .chl { fill: none; stroke: #3fdc8a; stroke-width: 2.8px; stroke-linecap: round; }
  .mv .mv-radar .dotc { fill: #3fdc8a; stroke: rgba(10,14,22,.85); stroke-width: 1.5px; }
  .mv .mv-radar .ping { fill: none; stroke: #3fdc8a; stroke-width: 3px; transform-box: fill-box; transform-origin: 50% 50%; opacity: 0; animation: mvPing 1.6s ease-out 6; } @keyframes mvPing { from { transform: scale(.4); opacity: 1; } to { transform: scale(2.4); opacity: 0; } }
  .mv .mv-radar .ml { stroke: #fff; stroke-width: 2px; stroke-dasharray: 5 4; }
  .mv .mv-radar .mp { fill: #3fdc8a; stroke: #fff; stroke-width: 2px; } .mv .mv-radar .mp.out { fill: #ef4444; }
  /* 📏 거리: 흰 테두리 보라 점선 + A·B 핀(이름) + 가운데 '직선 ○○km' */
  .mv .mv-dist { pointer-events: none; }
  .mv .mv-dist .dlh { stroke: #fff; stroke-width: 6px; stroke-linecap: round; opacity: .85; }
  .mv .mv-dist .dl { stroke: #7c3aed; stroke-width: 3px; stroke-dasharray: 9 6; stroke-linecap: round; }
  .mv .mv-dist .dp circle { fill: #7c3aed; stroke: #fff; stroke-width: 2.5px; }
  .mv .mv-dist .dp .k { font-size: 12px; font-weight: 900; fill: #fff; text-anchor: middle; dominant-baseline: central; }
  .mv .mv-dist .dp .nm { font-size: 12.5px; font-weight: 800; fill: var(--mv-text); dominant-baseline: central; paint-order: stroke; stroke: var(--mv-halo); stroke-width: 4px; stroke-linejoin: round; }
  .mv .mv-dist .dt { font-size: 16px; font-weight: 900; fill: #fff; text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke: #7c3aed; stroke-width: 7px; stroke-linejoin: round; }
  .mv .mv-radar .mt { font-size: 13px; font-weight: 900; text-anchor: middle; fill: #8af5bd; paint-order: stroke; stroke: rgba(0, 0, 0, .7); stroke-width: 4px; } .mv .mv-radar .mt.out { fill: #ff8a8a; }
  .mv .mv-radar .rt { font-size: 10px; font-weight: 800; fill: #8af5bd; paint-order: stroke; stroke: rgba(0, 0, 0, .55); stroke-width: 3px; }
  /* 옛집(강아지)은 건물을 흔들지 않고 강아지 꼬리만 살랑살랑 */
  .mv .lbl.lm.alive.calm .lm-b { animation: none; }
  .mv .lbl.lm.alive .lm-tail { animation: mvLmTail .3s ease-in-out 8 alternate; } @keyframes mvLmTail { from { transform: rotate(-18deg); } to { transform: rotate(22deg); } }
  /* 강아지: 집 앞마당을 왼쪽으로 달려갔다가 돌아서 제자리로 (리본에 가리지 않게 아래로는 4px까지만) */
  .mv .lbl.lm .lm-dog { transform-box: fill-box; transform-origin: 50% 100%; }
  .mv .lbl.lm.alive .lm-dog { animation: mvDogRun 2.4s ease-in-out; }
  @keyframes mvDogRun { 0% { transform: translate(0, 0); } 12% { transform: translate(-7px, 3px); } 38% { transform: translate(-32px, 4px); }
    48% { transform: translate(-46px, 2px); } 52% { transform: translate(-46px, 2px) scaleX(-1); } 78% { transform: translate(-20px, 4px) scaleX(-1); }
    94% { transform: translate(0, 0) scaleX(-1); } 100% { transform: translate(0, 0); } }
  .mv .lbl.lm.alive .lm-hop { animation: mvDogHop .15s ease-in-out 14 alternate; } @keyframes mvDogHop { to { transform: translateY(-2.5px); } }
  .mv .lbl.lm .lm-wh { animation: mvLmWh 9s linear infinite; } @keyframes mvLmWh { to { transform: rotate(360deg); } }
  .mv .lbl.lm.alive .lm-wh { animation-duration: 1.1s; }
  .mv .lbl.lm .lm-sp { animation: mvSpHop 3.4s ease-in-out infinite; } @keyframes mvSpHop { 0%, 70%, 86%, 100% { transform: translateY(0); } 78% { transform: translateY(-3px); } 92% { transform: translateY(-1.8px); } }
  .mv .lbl.lm.alive .lm-sp { animation: mvSpHop2 .42s ease-in-out 6; } @keyframes mvSpHop2 { 50% { transform: translateY(-4px); } }
  .mv .lbl.lm .lm-bub { opacity: 0; pointer-events: none; } .mv .lbl.lm .lm-bub text { font-size: 12px; }
  .mv .lbl.lm.alive .lm-bub { animation: mvLmBub 2.6s ease-out forwards; } @keyframes mvLmBub { 0% { opacity: 0; } 12%, 80% { opacity: 1; } 100% { opacity: 0; } }
  .mv-ddw { position: absolute; left: 0; top: 0; width: 0; height: 0; transform-origin: 0 0; pointer-events: none; animation: mvDdIn .35s ease-out; }
  @keyframes mvDdIn { from { opacity: 0; } }
  .mv .mv-ddw .hw-dd { position: absolute; left: 40px; top: -8px; right: auto; bottom: auto; width: 84px; pointer-events: none; transition: none; }
  .mv-ui { position: absolute; pointer-events: none; inset: 0; }
  .mv-ui > * { pointer-events: auto; }
  /* 큰 글자 (설정): 버튼·범례를 통째로 1.2배 (상자 크기는 그대로, 안의 것만 커짐). 범례는 오른쪽 확대 버튼을 피해서 줄바꿈 */
  .mv.big .mv-ui { zoom: 1.2; }
  .mv.big .mv-foot { right: 62px; }
  .mv.big .mv-legend, .mv.big .mv-legend.tf { max-width: 100%; }
  .mv.big .mv-toast { max-width: 86%; white-space: normal; text-align: center; }
  .mv-seg, .mv-dir { position: absolute; left: 12px; top: 12px; display: flex; padding: 3px; border-radius: 999px; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-dir { top: 58px; }
  .mv-seg button, .mv-dir button { border: 0; background: none; color: var(--mv-muted); font-weight: 700; font-size: 13px; padding: 7px 14px; border-radius: 999px; }
  .mv-seg button.on { background: var(--mv-accent); color: #111; }
  /* 지도 6개(수도권·서울·인천·수원·광주·전국)가 오른쪽 위 N 표시와 겹치지 않고 한 줄에 들어가게 */
  .mv-seg button { font-size: 12.5px; padding: 7px 10px; white-space: nowrap; flex: none; }
  .mv-seg { max-width: calc(100% - 64px); overflow-x: auto; scrollbar-width: none; } .mv-seg::-webkit-scrollbar { display: none; } /* 아주 좁은 휴대폰·큰 글자: N과 겹치지 않고 옆으로 밀림 */
  .mv.big .mv-seg button { font-size: 12px; padding: 7px 7px; }
  .mv-dir button { font-size: 12px; padding: 6px 12px; }
  .mv-dir button.on { background: var(--mv-text); color: var(--mv-halo); }
  .mv-legend .l-tf { width: 14px; height: 4px; border-radius: 2px; }
  .mv-legend .l-tf.jam { background: var(--mv-tfjam); } .mv-legend .l-tf.slow { background: var(--mv-tfslow); } .mv-legend .l-tf.ok { background: var(--mv-tfok); } .mv-legend .l-tf.none { background: var(--mv-tfnone); }
  .mv-legend, .mv-legend.tf { flex-wrap: wrap; row-gap: 3px; max-width: calc(100vw - 90px); }
  /* 정체 자료 시각("17:10 기준"): 축척 옆 작은 알약 (범례는 한 줄로 맨 아래). 날씨·도구 화면에서는 숨김 */
  .mv-frow { display: flex; align-items: flex-end; gap: 10px; }
  .mv-tfinfo { font-size: 10.5px; color: var(--mv-muted); padding: 2px 7px; border-radius: 6px; background: var(--mv-glass); border: 1px solid var(--mv-glassln); white-space: nowrap; }
  .mv.wxon .mv-tfinfo, .mv.tlon .mv-tfinfo { display: none; }
  .mv-tfinfo:empty { display: none; }
  .mv-tfinfo.loading { color: var(--mv-tfjam); font-weight: 800; animation: mvBlink 1s ease-in-out infinite; }
  @keyframes mvBlink { 50% { opacity: .35; } }
  .mv-zoom { position: absolute; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; border-radius: 12px; overflow: hidden; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-zoom button { width: 42px; height: 42px; border: 0; background: none; color: var(--mv-text); font-size: 20px; line-height: 1; }
  .mv-kk { position: absolute; inset: 0; background: #f2f1ee; opacity: 1; transition: opacity .22s; touch-action: none; }
  .mv-kk[hidden] { display: none; }
  .mv-kk.out { opacity: 0; pointer-events: none; }
  .mv-kk .kk-map { position: absolute !important; inset: 0; } /* (1210-418) 네이버 지도는 칸에 position:relative를 넣음 → 자리 지킴 */
  .mv-kk .kk-map .nk-co { white-space: nowrap; }
  .mv-kk .kk-bar { position: absolute; z-index: 5; top: 10px; left: 10px; right: 10px; display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 14px; border-radius: 14px; background: rgba(255,255,255,.95); color: #1b1f24; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .mv-kk .kk-bar b { font-size: 15px; white-space: nowrap; }
  .mv-kk .kk-bar small { flex: 1; min-width: 0; font-size: 12px; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mv-kk .kk-bar button { flex: none; height: 38px; padding: 0 14px; border: 0; border-radius: 10px; background: #1f6feb; color: #fff; font-size: 14px; font-weight: 800; }
  /* 카카오 지도 도구 줄: 🛰 스카이뷰 · 🚦 교통 | 🚇 역 · 🅿 주차 · ⛽ 주유 · 🏪 편의점 (옆으로 밀어 봄) */
  .mv-kk .kk-redo { position: absolute; z-index: 7; left: 50%; transform: translateX(-50%); top: 150px; padding: 9px 16px; border: 0; border-radius: 999px;
    background: #1d4ed8; color: #fff; font-size: 14px; font-weight: 800; white-space: nowrap; box-shadow: 0 4px 14px rgba(0,0,0,.28); animation: kkRedoIn .2s ease-out; }
  .mv-kk .kk-redo[hidden] { display: none; }
  /* (1210-423) 지도 안 큰 돋보기 = 위 🔍 장소 검색 (친구: 위 돋보기가 작아 누르기 힘듦) · 도구 줄 바로 아래 오른쪽, 줄 높이 따라 오르내림 */
  .mv-kk .kk-sch { position: absolute; z-index: 6; right: 10px; top: 150px; width: 72px; height: 72px; padding: 0; border: 3px solid #fff; border-radius: 50%; background: #1f6feb; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(0,0,0,.32); transition: top .18s ease-out; }
  .mv-kk .kk-sch:active { transform: scale(.94); background: #1a5fd0; }
  .mv-kk .kk-sch svg { width: 38px; height: 38px; }
  .mv-kk.rtfol .kk-sch { display: none; }
  /* (1210-438) [지도] 탭: 큰 돋보기 아래 별 버튼 = 즐겨찾기한 곳을 지도에 (노란 별 + 이름) */
  .mv-kk .kk-fvb { position: absolute; z-index: 6; right: 20px; top: 230px; width: 52px; height: 52px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #fff; color: #8a93a3; display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 10px rgba(0,0,0,.3); transition: top .18s ease-out; }
  .mv-kk .kk-fvb[hidden], .mv-kk.rtfol .kk-fvb { display: none; }
  .mv-kk .kk-fvb svg { width: 30px; height: 30px; }
  .mv-kk .kk-fvb.on { background: #f5b400; color: #fff; }
  .mv-kk .kk-fvb:active { transform: scale(.94); }
  .kk-fv { position: absolute; left: -17px; top: -17px; height: 34px; display: flex; align-items: center; gap: 2px; white-space: nowrap; cursor: pointer; }
  .kk-fv svg { flex: none; width: 34px; height: 34px; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
  .kk-fv b { padding: 3px 8px; border-radius: 9px; background: #fff; color: #1b1f24; font-size: 13px; font-weight: 800; box-shadow: 0 1px 5px rgba(0,0,0,.3); }
  .kk-fv.dot b { display: none; }
  @keyframes kkRedoIn { from { opacity: 0; transform: translate(-50%, -6px); } }
  .mv-kk .kk-tools { position: absolute; z-index: 5; top: 64px; left: 10px; right: 10px; display: flex; flex-direction: column; gap: 4px; pointer-events: none; }
  .mv-kk .kk-row { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 0 0 4px; pointer-events: auto; }
  .mv-kk .kk-row[hidden], .mv-kk .kk-q[hidden] { display: none; }
  .mv-kk .kk-row::-webkit-scrollbar { display: none; }
  .mv-kk .kk-q { display: flex; gap: 6px; padding: 6px; border-radius: 14px; background: rgba(255,255,255,.96); box-shadow: 0 2px 10px rgba(0,0,0,.18); pointer-events: auto; }
  .mv-kk .kk-q input { flex: 1; min-width: 0; height: 38px; padding: 0 12px; border-radius: 10px; border: 1px solid #d5d9df; background: #fff; color: #1b1f24; font-size: 15px; }
  .mv-kk .kk-tools .kk-q button { flex: none; box-shadow: none; height: 38px; padding: 0 14px; border: 0; border-radius: 10px; background: #db2777; color: #fff; font-size: 14px; font-weight: 800; }
  .mv-kk .kk-tools .kk-q button.qx { padding: 0 12px; background: #f4f6f8; color: #1b1f24; border: 1px solid #d5d9df; }
  .mv-kk .kk-tools button { flex: none; height: 36px; padding: 0 11px; border-radius: 18px; border: 1px solid rgba(0,0,0,.14); background: rgba(255,255,255,.96); color: #1b1f24; font-size: 13px; font-weight: 800; white-space: nowrap; box-shadow: 0 1px 6px rgba(0,0,0,.16); }
  .mv-kk .kk-tools button.on { background: #1f6feb; border-color: #1f6feb; color: #fff; }
  .mv-kk .kk-tools i { flex: none; width: 1px; margin: 7px 1px; background: rgba(0,0,0,.25); }
  /* 주변 찾기 핀: 아이콘 + 이름 + 가운데에서 거리, 아래 꼬리 */
  .kk-nb { position: relative; display: flex; align-items: center; gap: 4px; margin-bottom: 7px; padding: 3px 8px 3px 3px; border-radius: 14px; background: #fff; border: 2px solid var(--c); color: #1b1f24; font-size: 12px; font-weight: 800; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,.28); cursor: pointer; }
  .kk-nb span { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--c); font-size: 11px; }
  .kk-nb small { color: #6b7280; font-weight: 700; font-size: 11px; }
  .kk-nb b { font-weight: 800; }
  .kk-nb.dot { padding: 2px; gap: 0; }
  .kk-nb.dot b, .kk-nb.dot small { display: none; }
  .kk-nb.shut { opacity: .62; } .kk-nb.shut small { color: #b91c1c; } /* 💊 지금 영업이 끝난 약국은 흐리게 */
  .kk-nb.late { border-color: #6d28d9; } .kk-nb.late small { color: #6d28d9; font-weight: 900; } /* 🕛 24시간 · 🌙 심야로 지금 여는 약국 */
  .ph-late { color: #6d28d9; font-weight: 800; }
  /* ⛽ 주유소 핀: 브랜드 마크(흰 동그라미) · 알뜰 글자 · 가장 싼 곳은 가격을 초록 굵게 */
  .kk-nb span.lg { width: auto; height: 20px; padding: 0 4px; border-radius: 5px; background: #fff; box-shadow: inset 0 0 0 1px #d0d4da; }
  .kk-nb span.lg img { display: block; width: auto; height: 15px; max-width: 58px; object-fit: contain; }
  .kk-nb span.ab { width: auto; min-width: 20px; padding: 0 5px; border-radius: 5px; background: #0a8f3c; color: #fff; font-size: 9.5px; font-weight: 900; }
  .kk-nb.low small { color: #0a8f3c; font-weight: 900; }
  .oil-pr { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 6px 0 4px; }
  .oil-pr span { padding: 4px 9px; border-radius: 9px; background: rgba(232,89,12,.12); color: #c2410c; font-size: 15px; font-weight: 900; font-variant-numeric: tabular-nums; }
  .oil-pr span b { margin-right: 5px; font-size: 12px; font-weight: 800; color: inherit; opacity: .75; }
  .oil-pr span.no { background: rgba(127,127,127,.15); color: inherit; font-size: 13px; }
  .oil-pr .oil-lg { height: 22px; width: auto; max-width: 64px; padding: 3px 5px; border-radius: 6px; background: #fff; box-shadow: inset 0 0 0 1px #e5e7eb; object-fit: contain; }
  .oil-pr .oil-ab { padding: 3px 7px; border-radius: 6px; background: #0a8f3c; color: #fff; font-style: normal; font-size: 12px; font-weight: 900; }
  /* 💊 영업시간 · 🚻 개방시간 줄 + 요일별 영업시간 */
  .mv-kk .kk-pc .ad.ph { color: #111827; font-weight: 700; } .mv-kk .kk-pc .ad.wc-src { font-size: 11px; color: #9ca3af; }
  .mv-kk .kk-pc .ph-wk { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px 8px; margin: 4px 0 2px; font-size: 11.5px; color: #4b5563; }
  .mv-kk .kk-pc .ph-wk span { white-space: nowrap; } .mv-kk .kk-pc .ph-wk b { margin-right: 3px; color: #111827; } .mv-kk .kk-pc .ph-wk .on { color: #059669; font-weight: 800; }
  .mv-kk .kk-pc .ph-wk span:last-child { grid-column: span 2; }
  .kk-nb::after { content: ''; position: absolute; left: 50%; bottom: -8px; margin-left: -6px; border: 6px solid transparent; border-top-color: var(--c); border-bottom: 0; }
  /* 이름표가 위로 가면 옆 핀을 가릴 때: 핀 아래 오른쪽(sr)·왼쪽(sl)에 붙이고 꼬리는 위로 (길 건너 같은 이름 정류장 둘) */
  /*   핀 자리 = 크기 없는 틀(.kk-nbw)의 왼쪽 위. 이름표가 아이콘만(dot)으로 줄어도 핀 자리에서 안 밀림 */
  .kk-nbw { position: relative; width: 0; height: 0; }
  .kk-nbw > .kk-nb { position: absolute; left: 0; bottom: 0; transform: translateX(-50%); }
  .kk-nbw > .kk-nb.sr { top: 8px; bottom: auto; left: -15px; margin: 0; transform: none; }
  .kk-nbw > .kk-nb.sl { top: 8px; bottom: auto; left: auto; right: -15px; margin: 0; transform: none; }
  .kk-nbw > .kk-nb.ur { left: -15px; transform: none; } .kk-nbw > .kk-nb.ul { left: auto; right: -15px; transform: none; } /* 위 오른쪽·왼쪽 (꼬리는 아래) */
  .kk-nb.ur::after { left: 15px; } .kk-nb.ul::after { left: auto; right: 15px; margin-left: 0; margin-right: -6px; }
  .kk-nb.sr::after, .kk-nb.sl::after { bottom: auto; top: -8px; border: 6px solid transparent; border-bottom-color: var(--c); border-top: 0; }
  .kk-nb.sr::after { left: 15px; } .kk-nb.sl::after { left: auto; right: 15px; margin-left: 0; margin-right: -6px; }
  /* 👁 로드뷰: 화면 가득 */
  .mv-rv { position: absolute; inset: 0; z-index: 40; background: #111; touch-action: none; }
  .mv-rv.fix { position: fixed; z-index: 10050; } /* 지도 화면 밖에서 연 로드뷰 (🚏 정류장 번호): 화면 전체 위 */
  .mv-rv[hidden], .mv-rv .rv-tip[hidden] { display: none; }
  .mv-rv .rv-map, .mv-rv .rv-nmap { position: absolute !important; inset: 0; }
  .mv-rv.nv .rv-map, .mv-rv:not(.nv) .rv-nmap { display: none; } /* (1210-418) 네이버 거리뷰 칸 · 카카오 로드뷰 칸 중 하나만 */
  .mv-rv .rv-nmap { z-index: 0; contain: paint; isolation: isolate; } /* (1210-420) 네이버 거리뷰 3D 그림이 위 막대 위로 그려지지 않게 */
  .mv-rv .rv-bar { transform: translateZ(0); } .mv-rv .rv-tip { transform: translateX(-50%) translateZ(0); }
  .mv-rv .rv-bar { position: absolute; z-index: 5; top: 10px; left: 10px; right: 10px; display: flex; align-items: center; gap: 6px; padding: 6px 6px 6px 14px; border-radius: 14px; background: rgba(255,255,255,.95); color: #1b1f24; box-shadow: 0 2px 10px rgba(0,0,0,.3); }
  .mv-rv .rv-bar b { font-size: 15px; white-space: nowrap; }
  .mv-rv .rv-bar small { flex: 1; min-width: 0; font-size: 12px; color: #6b7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .mv-rv .rv-bar button { flex: none; height: 38px; padding: 0 12px; border: 0; border-radius: 10px; background: #1f6feb; color: #fff; font-size: 14px; font-weight: 800; }
  .mv-rv .rv-bar button.aim { background: #eef4ff; color: #1f4fbf; border: 1px solid #c9d3e0; }
  .mv-rv .rv-bar button.sw { background: #fff; color: #1b1f24; border: 1px solid #c9d3e0; } /* (1210-421) 카카오 ↔ 네이버 전환 */
  @media (max-width: 440px) { .mv-rv .rv-bar b { display: none; } .mv-rv .rv-bar { padding-left: 10px; gap: 5px; } .mv-rv .rv-bar button { padding: 0 9px; font-size: 13px; } } /* 좁은 폰: 제목은 빼고 장소 이름·버튼만 */
  .mv-rv .rv-tip { position: absolute; z-index: 5; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom)); transform: translateX(-50%); padding: 8px 12px; border-radius: 12px; background: rgba(0,0,0,.62); color: #fff; font-size: 12.5px; white-space: nowrap; pointer-events: none; }
  .ord-a.rv, .ord-a.sk { font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; }
  .mv-pc .ord-a.sk, .mv-kk .ord-a.sk { color: #0b4f7a; background: #bfe6ff; border-color: #8fd0fb; }
  .mv-pc.sb .ord-as.kd2, .mv-kk .kk-pc .ord-as.kd2 { margin-top: 6px; }
  /* 장소 카드 아래 '가는 길' 구역: 카드 끝까지 닿는 옅은 색 띠 + 위 구분선 */
  .mv-pc.sb .pc-go { margin: 12px -52px -10px -12px; padding: 8px 12px 12px 12px; border-top: 1px solid var(--mv-glassln); border-radius: 0 0 15px 15px; background: color-mix(in srgb, #2f7bff 9%, transparent); }
  .mv-kk .kk-pc .pc-go { margin: 12px -50px -12px -14px; padding: 8px 14px 12px 14px; border-top: 1px solid #dfe5ec; border-radius: 0 0 14px 14px; background: #eef4fb; }
  /* [경로 안내] (2026-12-10): 가는 길 칸에 이 버튼 하나 (빙구네비 안내 중이면 [빙구네비]) */
  .pc-go .pc-rt { width: 100%; height: 46px; margin: 2px 0 0; border-radius: 12px; border: 0; background: #1f6feb; color: #fff; font: inherit; font-size: 16px; font-weight: 900; display: flex; align-items: center; justify-content: center; gap: 7px; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .pc-go .pc-rt svg { width: 22px; height: 22px; flex: none; }
  .pc-go .pc-rt:active, .pc-go > button.ord-a.hj:active { filter: brightness(.88); }
  .pc-go > button.ord-a.hj { display: block; width: 100%; height: 46px; margin: 2px 0 0; border-radius: 12px; font-size: 16px; font-weight: 900; }
  .pc-go .pc-gorow.two { display: flex; gap: 8px; } .pc-go .pc-gorow.two .pc-rt { flex: 1 1 55%; }
  .pc-go .pc-gorow > button.ord-a.kv { flex: 1 1 45%; height: 46px; margin: 2px 0 0; border-radius: 12px; border: 0; font-size: 15px; font-weight: 900; }
  .pc-go > button.ord-a.kv { height: 46px; margin: 2px 0 0; border-radius: 12px; font-size: 15px; font-weight: 900; }
  .pc-go .pc-gh { font-size: 11.5px; font-weight: 800; letter-spacing: .2px; color: var(--mv-muted, #6b7280); }
  .mv-kk .kk-pc .pc-go .pc-gh { color: #5b6b7f; }
  .pc-go > .ln:first-of-type { margin-top: 4px; }
  /* 자동차 경로 비교 (빙구네비 경로 고르기와 같은 모양: 3사 그림 · 추천·최단 시간·최단 거리·무료 도로 · +분) */
  .pc-cars { display: grid; gap: 5px; margin: 6px 0 8px; }
  .pc-car { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; padding: 7px 10px; border-radius: 11px; background: rgba(255,255,255,.7); border: 1px solid rgba(0,0,0,.07); }
  .mv-pc.sb .pc-car { background: color-mix(in srgb, var(--mv-text, #fff) 6%, transparent); border-color: var(--mv-glassln); }
  .pc-car .t { font-size: 16px; font-weight: 900; font-variant-numeric: tabular-nums; color: var(--mv-text, #111); white-space: nowrap; }
  .mv-kk .kk-pc .pc-car .t { color: #111; }
  .pc-car .t em { margin-left: 5px; font-style: normal; font-size: 12px; font-weight: 800; color: #e67700; }
  .pc-car .tg { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 3px; }
  .pc-car .tg i { font-style: normal; font-size: 11px; font-weight: 800; padding: 2px 6px; border-radius: 6px; background: #1f6feb; color: #fff; white-space: nowrap; }
  .pc-car .tg i.o { background: rgba(127,127,127,.18); color: inherit; }
  .pc-car .src-ics { display: inline-flex; gap: 2px; }
  .pc-car .src-ic { width: 16px; height: 16px; display: block; }
  .pc-car .m { grid-column: 1 / -1; font-size: 12px; font-weight: 600; color: var(--mv-muted, #5b6b7f); word-break: keep-all; line-height: 1.35; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
  .mv-kk .kk-pc .pc-car .m { color: #5b6b7f; }
  .pc-car .tg i.rc { background: #ffd166; color: #3a2a00; }
  .kk-rt .rt-tb i.rc { font-style: normal; font-size: 10.5px; font-weight: 800; padding: 0 5px; border-radius: 5px; background: #ffd166; color: #3a2a00; }
  .kk-rt .pc-more { margin-top: 8px; }
  /* 🚗 길찾기 자동차 경로 세로 목록 (2026-12-10): 누르면 그 경로 · 고른 줄은 파란 테두리 */
  .kk-rt .rt-cars { margin: 10px 0 6px; }
  .kk-rt button.pc-car { width: 100%; text-align: left; font: inherit; color: #1b1f24; background: #fff; border: 1px solid #d5d9df; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .kk-rt button.pc-car.on { border: 2px solid #1f6feb; padding: 6px 9px; background: #eef4ff; }
  /* 🚗 [더 보기] (장소 카드 · 지도 길찾기) */
  .pc-more { display: block; width: 100%; padding: 7px 10px; border-radius: 11px; border: 1.5px dashed rgba(127,127,127,.45); background: transparent; color: inherit; font: inherit; font-size: 13.5px; font-weight: 800; text-align: center; cursor: pointer; }
  .pc-basis { font-size: 11.5px; font-weight: 700; opacity: .65; text-align: right; margin-top: -1px; }
  .pc-more small { display: block; margin-top: 1px; font-size: 11.5px; font-weight: 600; opacity: .75; }
  .pc-more.wait { font-size: 12.5px; font-weight: 700; opacity: .8; cursor: default; }
  /* [도보 바로안내]: 우리 도보 길찾기 (도보 선 색 주황) */
  .ord-a.wkme { font: inherit; font-size: 12.5px; font-weight: 800; cursor: pointer; color: #fff !important; background: #ff6a00 !important; border-color: #ff6a00 !important; }
  .mv-pc.sb > b small { font-size: 12px; font-weight: 700; color: var(--mv-muted); margin-left: 4px; }
  .ord-a.cp { font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; color: var(--mv-text); }
  .mv-pc.sb .bus.snd { width: calc(100% + 40px); background: #fee500; border-color: #f0d800; color: #3c1e1e; }
.mv-kk .kk-pc .pc-go .ord-as.mcp { margin-right: 0; }
.mv-kk .kk-pc .pc-go .bus.snd { width: 100%; height: 40px; margin-top: 8px; background: #fee500; border-color: #f0d800; color: #3c1e1e; }
  .mv-kk .mv-zoom { z-index: 5; background: rgba(255,255,255,.95); border-color: rgba(0,0,0,.12); }
  .mv-kk .mv-zoom button { color: #1b1f24; }
  .mv-kk .mv-zoom button[data-k="me"] { font-size: 18px; color: #2f7bff; }
  .mv-kk .mv-zoom button[data-k="kr"] { display: flex; align-items: center; justify-content: center; padding: 0; color: #2b5fb8; border-bottom: 1px solid rgba(0,0,0,.1); }
  .mv-kk .mv-zoom button[data-k="kr"][hidden] { display: none; }
  .mv-kk .mv-zoom button[data-k="kr"].on { background: rgba(47,123,255,.2); }
  .mv-kk .kk-me { width: 15px; height: 15px; border-radius: 50%; background: #2f7bff; border: 3px solid #fff; box-shadow: 0 0 0 7px rgba(47,123,255,.22), 0 1px 4px rgba(0,0,0,.35); }
  .mv-kk { z-index: 20; }
  /* 🚶 도보 따라가기 (2026-12-10): 진행 방향 위로 지도판 돌림 · 스카이뷰 고정(위 줄 🛰 숨김) · 내 점에 보는 방향 부채꼴 · 출발/도착 표는 똑바로 */
  .mv-kk.rot { overflow: hidden; }
  .mv-kk.rtfol .kk-tools [data-kt="sky"] { display: none; }
  .mv-kk .kk-me { position: relative; }
  .mv-kk .kk-me .cone { display: none; position: absolute; left: 50%; top: 50%; width: 70px; height: 70px; margin: -35px 0 0 -35px; transform: rotate(var(--hd, 0deg)); background: radial-gradient(circle at 50% 50%, rgba(47,123,255,.6) 0, rgba(47,123,255,.25) 45%, rgba(47,123,255,0) 70%); clip-path: polygon(50% 50%, 20% 0, 80% 0); pointer-events: none; z-index: -1; }
  .mv-kk.rtfol .kk-me.hd .cone { display: block; }
  .mv-kk.rot .rt-pin { transform: rotate(var(--rtr, 0deg)); }
  .kk-rt .rt-fh > button.rt-up b { font-size: 15px; font-weight: 900; }
  .mv.kkon .mv-ui { z-index: 21; }
  .mv.kkon .mv-ui > :not(.mv-toast) { visibility: hidden; }
  /* 카카오 지도에서 누른 곳 카드: 이름·주소, 🚗 예상 시간, 🚌 대중교통, 길찾기 앱 버튼 (네비와 같은 버튼) */
  .mv-kk .kk-pc { position: absolute; z-index: 6; left: 10px; right: 10px; bottom: calc(12px + env(safe-area-inset-bottom)); padding: 12px 50px 12px 14px; border-radius: 16px;
    background: #fff; color: #1b1f24; border: 2px solid #1f6feb; box-shadow: 0 6px 22px rgba(0,0,0,.28); max-height: 55%; overflow-y: auto; }
  .mv-kk .kk-pc[hidden] { display: none; }
  .mv-kk.pcon .mv-zoom { bottom: calc(12px + var(--kkpc, 0px) + 10px + env(safe-area-inset-bottom)); }
  .mv-kk .kk-pc > b { display: block; font-size: 16px; font-weight: 900; line-height: 1.3; }
  /* (1210-305) 제목 줄: 이름(두 줄까지) + 오른쪽 [카카오앱][네이버앱] */
  .mv .pc-hd { display: flex; align-items: center; gap: 6px; }
  .mv .pc-hd > b { flex: 1; min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; word-break: keep-all; overflow-wrap: anywhere; line-height: 1.3; }
  .mv-kk .kk-pc .pc-hd > b { font-size: 16px; font-weight: 900; }
  .mv-pc.sb .pc-hd > b small { font-size: 12px; font-weight: 700; color: var(--mv-muted); margin-left: 4px; display: inline; }
  .mv .pc-hd .pc-ap { flex: none; display: flex; gap: 5px; }
  .mv .pc-hd .hj-plk { height: 30px; padding: 0 8px; font-size: 12.5px; }
  .mv-kk .kk-pc .ad { display: block; margin-top: 2px; font-size: 12.5px; color: #6b7280; }
  .mv-kk .kk-pc .x { position: absolute; top: 9px; right: 9px; width: 36px; height: 36px; border-radius: 10px; border: 1px solid #d5d9df; background: #f4f6f8; color: #1b1f24; font-size: 14px; font-weight: 800; }
  .mv-kk .kk-pc .ln { margin-top: 8px; font-size: 14px; font-weight: 800; }
  .mv-kk .kk-pc .ln small { font-weight: 600; color: #6b7280; font-size: 12.5px; }
  .mv-kk .kk-pc .ln.err { color: #c62828; font-weight: 700; font-size: 13px; }
  .mv-kk .kk-pc .bus { margin-top: 6px; height: 34px; padding: 0 12px; border-radius: 9px; border: 1px solid #c9d3e0; background: #eef4ff; color: #1f4fbf; font-size: 13px; font-weight: 800; }
  .mv-kk .kk-pc .ord-as { margin-top: 10px; margin-right: -38px; }
  .mv-kk .kk-pc .ord-a { background: #fff; border-color: #d5d9df; color: #1f6feb; } .mv-kk .kk-pc .ord-a.nv { color: #03a64a; } .mv-kk .kk-pc .ord-a.tm { color: #ef4b7d; }
  .mv-kk .kk-pc button.ord-a.kv, .pc-go button.ord-a.kv { background: #fee500; border: 1px solid #e6cf00; color: #1a1a1a; } /* 카카오 실시간: 다른 곳처럼 카카오 노랑 (1210-273) */
  /* 길찾기 버튼은 회사 색 바탕 (2026-12-10): 카카오 노랑 · 네이버 초록 · 티맵 빨강 · 빙구네비 검정 (앱 ↗ · 대중교통 · 도보 버튼도 같은 색) */
  .mv-pc .ord-a.ka, .mv-kk .kk-pc .ord-a.ka, .mv-kk .ord-a.ka, .mv-pc .ord-a.kk, .mv-kk .kk-pc .ord-a.kk { color: #3c1e1e; background: #fee500; border-color: #f0d800; }
  .mv-pc .ord-a.nv, .mv-kk .kk-pc .ord-a.nv, .mv-kk .ord-a.nv { color: #fff; background: #03c75a; border-color: #03c75a; }
  .mv-pc .ord-a.tm, .mv-kk .kk-pc .ord-a.tm, .mv-kk .ord-a.tm { color: #fff; background: #e8344e; border-color: #e8344e; }
  .mv-pc .ord-a.hj, .mv-kk .kk-pc .ord-a.hj, .mv-kk .ord-a.hj { color: #fff; background: #111; border-color: #111; }
  :root .mv-kk .kk-pc button.ord-a.hj, :root .mv-kk .kk-rt button.ord-a.hj { border-color: #111; } /* 카카오 지도 카드·길찾기는 늘 흰 바탕: 어두운 화면의 밝은 테두리 대신 검정 */
  /* 🚌 대중교통 결과 (네비와 같은 모양): 카드는 흰 바탕이라 앱 테마와 상관없이 밝은 색으로, 카드를 크게(안에서 밀어 보기) */
  .mv-kk .kk-pc { --panel: #fff; --panel2: #eef1f5; --line: #e1e5ea; --text: #1b1f24; --muted: #6b7280; --bg: #fff; --accent: #e0a100; }
  .mv-kk .kk-pc.big { max-height: 68%; overscroll-behavior: contain; }
  .mv-kk .kk-pc .kb { margin: 10px -38px 0 0; padding-top: 8px; border-top: 1px solid #e1e5ea; }
  .mv-kk .kk-pc .kb > .ln { margin: 0 0 8px; }
  .mv-kk .kk-pc .ad.ra { color: #374151; font-weight: 600; } .mv-kk .kk-pc .ad.ja { margin-top: 0; font-size: 11.5px; }
  .mv-kk .kk-pc .ord-as.kd { margin-top: 8px; }
  .mv-kk .kk-pc .ord-a.tel { color: #1b1f24; } .mv-kk .kk-pc .ord-a.kk { color: #3c1e1e; background: #fee500; border-color: #f0d800; }  .mv-kk .kk-pc .bus small { font-weight: 600; color: #6b7280; font-size: 11.5px; margin-left: 4px; }
  /* 🧭 길찾기 화면 (1206-210): 출발·도착 · [자동차|대중교통|도보] · 경로 탭 · 시간 · 버튼 / 🚶 따라가기 줄 */
  .mv-kk .kk-rt { padding: 10px 12px 12px; }
  .mv-kk .kk-rt.big { max-height: 62%; }
/* (1210-386) 전체 화면: 위(출발·도착 · 탭)는 고정, 아래만 밀어서 봄 */
.mv-kk .kk-rt.full { position: fixed; inset: 0; bottom: var(--hjb, 0px); z-index: 60; max-height: none; padding: 0; border: 0; border-radius: 0; box-shadow: none; overflow: hidden; display: flex; flex-direction: column; background: #f3f5f8; }
.mv-kk .kk-rt.full[hidden] { display: none; }
.kk-rt.full .rt-top { flex: none; padding: calc(10px + env(safe-area-inset-top)) 12px 10px; background: #fff; border-bottom: 1px solid #dde2e8; box-shadow: 0 2px 8px rgba(20,40,70,.07); z-index: 2; }
.kk-rt .rt-mp { transition: opacity .2s, transform .2s; } .kk-rt.full .rt-mp.dn { opacity: 0; transform: translate(-50%, 70px); pointer-events: none; } .kk-rt.full .rt-sc { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 12px calc(84px + env(safe-area-inset-bottom)); }
.kk-rt.full.nomp .rt-sc { padding-bottom: calc(20px + env(safe-area-inset-bottom)); } .kk-rt .ln.nr b { font-weight: 900; }
.kk-rt.full .rt-tp { inset: auto 12px 24px; border: 1px solid #d5d9df; border-radius: 18px; box-shadow: 0 8px 30px rgba(0,0,0,.3); padding: 16px; }
.kk-rt .rt-mp { display: none; } .kk-rt.full .rt-mp { position: absolute; z-index: 3; left: 50%; bottom: calc(16px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 7px; height: 48px; padding: 0 20px; border: 0; border-radius: 24px; background: #1b1f24; color: #fff; font: inherit; font-size: 15.5px; font-weight: 900; box-shadow: 0 4px 14px rgba(0,0,0,.35); cursor: pointer; white-space: nowrap; } .kk-rt.full .rt-mp svg { width: 21px; height: 21px; }
.kk-rt:not(.full) .rt-md button { font-size: 13.5px; white-space: nowrap; padding: 0 4px; } .kk-rt:not(.full) .rt-md button svg { display: none; } .kk-rt:not(.full) .rt-md button.ls { flex: 1.15; background: #1b1f24; border-color: #1b1f24; color: #fff; }
  .mv-kk .kk-rt .ord-as, .mv-kk .kk-rt .kb { margin-right: 0; }
  .kk-rt .rt-hd, .kk-rt .rt-fh { display: flex; align-items: center; gap: 6px; }
  .kk-rt .rt-ab { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
  .kk-rt .rt-ab span { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 14px; font-weight: 800; }
  .kk-rt .rt-ab em { font-style: normal; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .kk-rt .rt-ab i { flex: none; font-style: normal; font-size: 11px; font-weight: 800; padding: 2px 6px; border-radius: 6px; color: #fff; background: #12a150; }
  .kk-rt .rt-ab i.b { background: #e5484d; }
  .kk-rt .rt-hd > button, .kk-rt .rt-fh > button, .kk-rt .rt-nx > button { flex: none; height: 38px; min-width: 38px; padding: 0 9px; border-radius: 10px; border: 1px solid #d5d9df; background: #f4f6f8; color: #1b1f24; font: inherit; font-size: 13px; font-weight: 800; display: grid; place-items: center; cursor: pointer; }
  .kk-rt .rt-hd > button svg { width: 20px; height: 20px; }
  .kk-rt .rt-fh > button.on { background: #1f6feb; border-color: #1f6feb; color: #fff; }
  .kk-rt .rt-md { display: flex; gap: 6px; margin-top: 10px; }
  .kk-rt .rt-md button { flex: 1; min-width: 0; height: 42px; border-radius: 11px; border: 1px solid #d5d9df; background: #fff; color: #374151; font: inherit; font-size: 14px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 5px; cursor: pointer; }
  .kk-rt .rt-md button svg { flex: none; width: 20px; height: 20px; }
  .kk-rt .rt-md button.on { background: #1f6feb; border-color: #1f6feb; color: #fff; }
  /* (1210-283) 🚗 출발 시각: [지금] [+30분] [+1시간] [+2시간] [시각] → 카카오 미래 교통 */
  .kk-rt .rt-dep { display: flex; gap: 5px; margin: 8px 0 2px; align-items: center; }
  .kk-rt .rt-dep button { flex: 1 1 0; min-width: 0; height: 34px; border-radius: 9px; border: 1px solid #d5d9df; background: #fff; color: #374151; font: inherit; font-size: 12.5px; font-weight: 800; display: flex; align-items: center; justify-content: center; white-space: nowrap; cursor: pointer; padding: 0 2px; }
  .kk-rt .rt-dep .on { background: #1b1f24; border-color: #1b1f24; color: #fff; }
  .kk-rt .rt-dep [data-rdep="t"] { flex-grow: 1.4; }
  /* (1210-284) [시각] 창: 날짜 하루씩 · 시각 30분씩 */
  .mv-kk .kk-rt.tpon { min-height: 250px; overflow: hidden !important; }
  .kk-rt .rt-tp { position: absolute; inset: 0; z-index: 8; background: #fff; border-radius: inherit; display: flex; flex-direction: column; justify-content: center; gap: 10px; padding: 14px 16px; }
  .kk-rt .rt-tp h4 { margin: 0 0 2px; font-size: 15px; font-weight: 900; color: #1b1f24; }
  .kk-rt .rt-tp .row { display: flex; align-items: center; gap: 10px; }
  .kk-rt .rt-tp .row > span { width: 34px; font-size: 13px; font-weight: 800; color: #6b7280; }
  .kk-rt .rt-tp .row > b { flex: 1; text-align: center; font-size: 22px; font-weight: 900; color: #1b1f24; font-variant-numeric: tabular-nums; }
  .kk-rt .rt-tp .row > button { width: 54px; height: 44px; border-radius: 11px; border: 1px solid #d5d9df; background: #f4f6f8; color: #1b1f24; font: inherit; font-size: 24px; font-weight: 900; line-height: 1; cursor: pointer; }
  .kk-rt .rt-tp .row > button:disabled { opacity: .3; cursor: default; }
  .kk-rt .rt-tp .row > button:not(:disabled):active { filter: brightness(.9); }
  .kk-rt .rt-tp .act { display: flex; gap: 8px; margin-top: 2px; }
  .kk-rt .rt-tp .act button { flex: 1; height: 44px; border-radius: 11px; border: 1px solid #d5d9df; background: #fff; color: #374151; font: inherit; font-size: 14.5px; font-weight: 900; cursor: pointer; }
  .kk-rt .rt-tp .act button.go { flex: 1.6; background: #1f6feb; border-color: #1f6feb; color: #fff; }
  .kk-rt .rt-bd > .ln:first-child { margin-top: 12px; }
  .kk-rt .rt-tb { display: flex; gap: 6px; margin-top: 10px; overflow-x: auto; scrollbar-width: none; }
  .kk-rt .rt-tb button { flex: 1 0 auto; min-width: 70px; padding: 6px 4px; border-radius: 10px; border: 1px solid #d5d9df; background: #fff; color: #1b1f24; font: inherit; display: flex; flex-direction: column; align-items: center; gap: 1px; cursor: pointer; }
  .kk-rt .rt-tb button b { font-size: 12px; font-weight: 800; color: #6b7280; }
  .kk-rt .rt-tb button span { font-size: 15px; font-weight: 900; }
  .kk-rt .rt-tb button small { font-size: 11px; color: #6b7280; }
  .kk-rt .rt-tb button.on { border: 2px solid #1f6feb; padding: 5px 3px; background: #eef4ff; }
  .kk-rt .rt-tb button.on b { color: #1f6feb; }
  .kk-rt .ad { margin-top: 4px; }
  .kk-rt .rt-fl { width: 100%; height: 46px; margin-top: 10px; border-radius: 12px; border: 0; background: #ff6a00; color: #fff; font: inherit; font-size: 15.5px; font-weight: 900; display: flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; }
  .kk-rt .rt-fl svg { width: 22px; height: 22px; }
  .kk-rt .rt-st { margin: 12px 0 0; padding: 0; list-style: none; border-top: 1px solid #e1e5ea; }
  .kk-rt .rt-st li { display: flex; gap: 8px; align-items: flex-start; padding: 8px 2px; border-bottom: 1px solid #eef1f5; font-size: 13.5px; line-height: 1.35; cursor: pointer; }
  .kk-rt .rt-st li i { flex: none; width: 20px; height: 20px; border-radius: 50%; background: #ff6a00; color: #fff; font-style: normal; font-size: 11px; font-weight: 800; display: grid; place-items: center; }
  .kk-rt .rt-st li span { flex: 1; min-width: 0; }
  .kk-rt .rt-st li small { flex: none; color: #6b7280; font-weight: 700; }
  .kk-rt .rt-wk { width: 17px; height: 17px; vertical-align: -3px; margin-right: 5px; }
  .kk-rt .rt-tb .src-ics { margin-right: 3px; vertical-align: -2px; }
  .kk-rt .rt-tb .src-ic { width: 13px; height: 13px; }
  .mv-kk .kk-rt.fol { padding: 10px 12px; }
  .kk-rt .rt-fh b { font-size: 17px; font-weight: 900; white-space: nowrap; }
  .kk-rt .rt-fh small { flex: 1; min-width: 0; color: #6b7280; font-size: 13px; font-weight: 700; white-space: nowrap; }
  .kk-rt .rt-nx { display: flex; align-items: center; gap: 8px; margin-top: 8px; padding: 8px 10px; border-radius: 10px; background: #fff4eb; color: #5c2600; font-size: 14.5px; font-weight: 800; line-height: 1.35; }
  .kk-rt .rt-nx .gw { display: block; font-style: normal; font-size: 12.5px; color: #6b7280; margin-bottom: 2px; }
  .mv-kk .kk-me.weak { opacity: .45; filter: grayscale(1); }
  .kk-rt .rt-nx span { flex: 1; min-width: 0; } .kk-rt .rt-nx em { font-style: normal; color: #ff6a00; margin-right: 4px; } .kk-rt .rt-nx .err { color: #c62828; }
  .mv-kk .rt-pin { padding: 3px 8px; border-radius: 9px; border: 2px solid #fff; background: #12a150; color: #fff; font-size: 12px; font-weight: 900; white-space: nowrap; box-shadow: 0 1px 5px rgba(0,0,0,.4); }
  .mv-kk .rt-pin.b { background: #e5484d; }
  .mv-zoom button + button { border-top: 1px solid var(--mv-glassln); }
  .mv-north { position: absolute; right: 12px; top: 12px; width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); color: var(--mv-text); font-size: 11px; font-weight: 800; pointer-events: none; }
  .mv-north::before { content: ""; position: absolute; top: 4px; border: 4px solid transparent; border-bottom: 7px solid var(--mv-accent); border-top: 0; }
  .mv-north span { margin-top: 6px; }
  .mv-foot { position: absolute; left: 12px; bottom: calc(6px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: flex-start; gap: 5px; pointer-events: none; }
  .mv-legend { display: flex; gap: 10px; font-size: 10.5px; color: var(--mv-muted); padding: 5px 9px; border-radius: 8px; background: var(--mv-glass); border: 1px solid var(--mv-glassln); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .mv-legend i { display: inline-block; vertical-align: middle; margin-right: 4px; }
  .mv-legend .l-rd { width: 14px; height: 3px; border-radius: 2px; background: var(--mv-road); }
  .mv-legend .l-ic { width: 7px; height: 7px; border-radius: 50%; border: 1.6px solid var(--mv-road); }
  .mv-legend .l-tw { width: 7px; height: 7px; border-radius: 50%; background: var(--mv-town); box-shadow: 0 0 6px var(--mv-town); }
  .mv-scale { font-size: 10px; color: var(--mv-muted); }
  .mv-scale b { display: block; height: 5px; margin-top: 2px; border: 1.5px solid var(--mv-muted); border-top: 0; }
  /* 출처·지도 버전: 오른쪽 위 N 표시 아래 네 줄 (아래쪽은 범례가 맨 아래 한 줄을 씀). 날씨 화면의 출처 줄(기상청~일본)에 닿지 않게 줄을 짧게 */
  /* 🔍 날씨 화면에서 고른 곳 표시 (잠깐) */
  .mv-srpin { position: absolute; left: 0; top: 0; z-index: 2; pointer-events: none; }
  .mv-srpin[hidden], .mv:not(.wxon) .mv-srpin { display: none; }
  .mv-srpin > div { position: absolute; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; }
  .mv-srpin span { padding: 3px 9px; border-radius: 999px; background: #db2777; color: #fff; font-size: 12.5px; font-weight: 800; white-space: nowrap; box-shadow: 0 2px 6px rgba(0,0,0,.3); }
  .mv-srpin b { font-size: 26px; line-height: 1; margin-top: -2px; }
  /* 출처·지도 버전: 왼쪽 아래 축척 위 (오른쪽 위에 있을 때 도구 줄 ✕·지하철 버튼과 겹쳤음 · 2026-12-09) */
  .mv-attr .mv-ver { white-space: pre-line; } .mv-attr { display: none !important; } /* 아래 저작권·버전 글자: 지도 글자와 겹쳐서 안 보이게 (버전은 설정에서) */
  /* 큰 글자: 이 글자는 키우지 않음 (키우면 옆 버튼 줄에 닿음) */
  .mv.big .mv-attr { zoom: .8333; }  /* 밤 지도 (다크) */
  :root, :root[data-theme="dark"] {
    --mv-sea1: #0d2233; --mv-sea2: #081320; --mv-nb: #121821; --mv-t0: #1b2431; --mv-t1: #1e2836; --mv-t2: #19212d; --mv-t3: #202a39; --mv-t4: #1c2633;
    --mv-seoul: #3a3115; --mv-inch: #262038; --mv-suwon: #3d2414; --mv-gj: #163322; --mv-inchtx: #c9b6ff; --mv-river: #10324a; --mv-riverln: #1d5878;
    --mv-bin: rgba(160,180,210,.22); --mv-bnb: rgba(140,160,190,.13); --mv-bedge: rgba(190,205,230,.42); --mv-coast: rgba(90,180,220,.55);
    --mv-road: #ff9f43; --mv-rdcase: rgba(10,8,4,.75); --mv-text: #e6e9ee; --mv-muted: #8b94a3; --mv-muted2: #59606b; --mv-halo: #0b1119;
    --mv-citytx: #f4f6f9; --mv-county: #1c2a27; --mv-accent: #f5b301; --mv-cityedge: #b4a6ff; --mv-ictx: #ffcf9a; --mv-town: #5ad1e6; --mv-townbg: rgba(10,30,40,.82); --mv-townln: rgba(90,209,230,.55); --mv-towntx: #bff3fb;
    --mv-glass: rgba(15,18,22,.72); --mv-glassln: rgba(255,255,255,.08); --mv-shadow: rgba(0,0,0,.55);
    --mv-tfok: #2ecc71; --mv-tfslow: #ffa726; --mv-tfjam: #ff4d4f; --mv-tfnone: #4a5361;
  }
  :root[data-theme="light"] {
    --mv-sea1: #d6e8f3; --mv-sea2: #c4dbea; --mv-nb: #eceef1; --mv-t0: #ffffff; --mv-t1: #f6f8fb; --mv-t2: #fbfcfd; --mv-t3: #f2f5f9; --mv-t4: #f8f9fb;
    --mv-seoul: #fff1c2; --mv-inch: #efe8ff; --mv-suwon: #ffd6b8; --mv-gj: #c9ecd3; --mv-inchtx: #5b3fb5; --mv-river: #b9d8ea; --mv-riverln: #8fbfdb;
    --mv-bin: rgba(70,90,120,.28); --mv-bnb: rgba(70,90,120,.15); --mv-bedge: rgba(60,80,110,.5); --mv-coast: rgba(60,130,180,.55);
    --mv-road: #f08a24; --mv-rdcase: rgba(255,255,255,.9); --mv-text: #1d232b; --mv-muted: #5d6673; --mv-muted2: #8b94a3; --mv-halo: #ffffff;
    --mv-citytx: #0f141a; --mv-county: #eef5ee; --mv-accent: #c98f00; --mv-cityedge: #7a5fd6; --mv-ictx: #8a4a08; --mv-town: #0f9fb8; --mv-townbg: rgba(255,255,255,.9); --mv-townln: rgba(15,159,184,.5); --mv-towntx: #0b6f80;
    --mv-glass: rgba(255,255,255,.8); --mv-glassln: rgba(0,0,0,.08); --mv-shadow: rgba(40,60,90,.22);
    --mv-tfok: #1fa85a; --mv-tfslow: #f08c00; --mv-tfjam: #e5383b; --mv-tfnone: #b4bcc7;
  }
  @media (prefers-color-scheme: light) { :root[data-theme="auto"] {
    --mv-sea1: #d6e8f3; --mv-sea2: #c4dbea; --mv-nb: #eceef1; --mv-t0: #ffffff; --mv-t1: #f6f8fb; --mv-t2: #fbfcfd; --mv-t3: #f2f5f9; --mv-t4: #f8f9fb;
    --mv-seoul: #fff1c2; --mv-inch: #efe8ff; --mv-suwon: #ffd6b8; --mv-gj: #c9ecd3; --mv-inchtx: #5b3fb5; --mv-river: #b9d8ea; --mv-riverln: #8fbfdb;
    --mv-bin: rgba(70,90,120,.28); --mv-bnb: rgba(70,90,120,.15); --mv-bedge: rgba(60,80,110,.5); --mv-coast: rgba(60,130,180,.55);
    --mv-road: #f08a24; --mv-rdcase: rgba(255,255,255,.9); --mv-text: #1d232b; --mv-muted: #5d6673; --mv-muted2: #8b94a3; --mv-halo: #ffffff;
    --mv-citytx: #0f141a; --mv-county: #eef5ee; --mv-accent: #c98f00; --mv-cityedge: #7a5fd6; --mv-ictx: #8a4a08; --mv-town: #0f9fb8; --mv-townbg: rgba(255,255,255,.9); --mv-townln: rgba(15,159,184,.5); --mv-towntx: #0b6f80;
    --mv-glass: rgba(255,255,255,.8); --mv-glassln: rgba(0,0,0,.08); --mv-shadow: rgba(40,60,90,.22);
    --mv-tfok: #1fa85a; --mv-tfslow: #f08c00; --mv-tfjam: #e5383b; --mv-tfnone: #b4bcc7;
  } }`;

  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  const short = n => n.replace(/^~/, '').replace(/특별시$|광역시$/, '');

  let box, root, svg, world, labelG, scaleEl, segEl, ctx = {}, cur = 'korea'; // 처음 보는 지도: 전국 (1206-208 · 카카오 정체가 빨라져서 전국 경로를 한눈에)
  let trafG = null, dirEl = null, tfInfo = null, dir = 'down'; // 경로 정체 색칠: 하행(광주 방향) / 상행
  // CCTV·휴게소·졸음쉼터·⚡충전 켜기/끄기. 앱을 열면 나머지는 꺼 둠. CCTV는 마지막 상태를 폰에 기억 (처음은 켬)
  let togEl = null; const showOn = { rest: false, sh: false, cam: true, ev: false };
  const CAM_KEY = 'map.cam.off';
  try { showOn.cam = localStorage.getItem(CAM_KEY) !== '1'; } catch {}
  // 🚦 정체 표시 (교통 화면 경로선): 앱을 열면 늘 켬 (카카오 자료로 몇 초면 나와서, 1206-206) · 끄면 앱을 닫을 때까지만 꺼짐
  //   예전에 폰에 기억해 둔 '꺼짐'(map.tf.off)은 지움
  let tfOn = true; try { localStorage.removeItem('map.tf.off'); } catch {}
  // 경로선: 🚦 정체·CCTV·휴게소·쉼터·⚡충전 중 하나라도 켜 두면 보임 (정체를 끄면 회색). 모두 끄면 경로선·방향 화살표·노선 이름도 숨김
  const rtOn = () => tfOn || showOn.cam || showOn.rest || showOn.sh || showOn.ev;
  function rtSync() { if (root) root.classList.toggle('rtoff', !rtOn()); }
  function tfSet(on) {
    tfOn = on;
    root.classList.toggle('tfoff', !on); rtSync();
    const b = togEl && togEl.querySelector('[data-tg="tf"]'); if (b) b.classList.toggle('on', on);
    drawTraffic(); // 켜면 정체 색으로, 끄면 회색 경로선으로 다시
    if (ctx.onShow) ctx.onShow('tf', on); // 켜면 앱이 지도 지역 정체를 바로 받음
    toast(`🚦 정체 ${on ? '보이기' : rtOn() ? '숨기기 (경로선은 회색으로)' : '숨기기'}`);
    if (W) layout(); // 방향 화살표·노선 이름
  }
  // 시설·즐겨찾기 고르기: null(고르지 않음) / 'fav' 즐겨찾기 / 시설 묶음(index.html 휴게소 거르기와 같은 이름)
  let facEl = null, facStEl = null, facSel = null;
  const FACS = [['fav', '⭐', '즐겨찾기'], ['lpg', '⛽', 'LPG'], ['car', '🔧', '정비'], ['air', '💨', '공기주입기'], ['pharm', '💊', '약국'], ['wash', '🧽', '세차'], ['atm', '🏧', 'ATM']];
  const FAC_EMO = Object.fromEntries(FACS.map(f => [f[0], f[1]]));
  // 이름표 너비 어림: 한글 1, 그림 글자 1.2, 나머지 0.62 (글자 10.5px 기준 칸 수)
  const tw = s => [...(s || '')].reduce((a, c) => a + (/[가-힣]/.test(c) ? 1 : /\p{Extended_Pictographic}/u.test(c) ? 1.2 : 0.62), 0);
  const STAR = (() => { let d = ''; for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * Math.PI / 180, r = i % 2 ? 2.5 : 5.8; d += (i ? 'L' : 'M') + (r * Math.cos(a)).toFixed(2) + ' ' + (r * Math.sin(a)).toFixed(2); } return d + 'Z'; })();
  const BOLT = 'M1.2 -6.2L-4 1h3.4l-1 5.2L4 -1H0.6z';
  // 버튼·지도 표시 아이콘 (선으로 그린 24×24 아이콘)
  const ICON = {
    rest: '<path d="M19 3v12h-5c0-3.7.2-7.4 5-12zm0 12v6h-1v-3M8 4v17M5 4v3a3 3 0 0 0 6 0V4"/>', // 포크·나이프
    zzz: '<path d="M4 12h6l-6 8h6M14 4h6l-6 8h6"/>',
    cam: '<path d="M15 10l4.55-2.28A1 1 0 0 1 21 8.62v6.76a1 1 0 0 1-1.45.9L15 14v-4z"/><rect x="3" y="6" width="12" height="12" rx="2"/>',
    me: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M20 12h2M2 12h2"/>', // 조준점
    nav: '<path d="M12 3l7 17-7-4-7 4z"/>',
    bolt: '<path d="M13 2L4.5 13.5h6.5l-1 8.5 8.5-11.5H12z"/>',
  };
  const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
  // 큰 글자 (설정): 이름표·아이콘은 LS배로 키우고(자리·겹침·누르기 계산도 같은 배율), 지도 위 버튼·범례는 CSS로 1.2배
  let LS = 1;
  function setBig(v) {
    LS = v ? 1.3 : 1;
    if (!root) return;
    root.classList.toggle('big', !!v);
    for (const o of labels) if (o.wx) o.side = null; // 날씨 표 자리는 새 크기로 다시 정함
    if (W) { computeFits(); wxSides(); layout(); } // 처음 자리 여백도 글자 크기에 맞춰 다시
  }
  let locEl = null, follow = false, followK = 0, manualAt = 0; // 따라가기, 손으로 방향을 고른 때 (10분 동안 자동 맞춤 안 함)
  // 따라가기 잠시 멈춤 (지도를 끌었을 때), 다시 켤 타이머, 지금 지도에 닿아 있는 손가락 수
  let followPaused = false, followPauseT = 0, touching = 0;
  const LAYERS = ['sudo', 'seoul', 'incheon', 'suwon', 'gwangju', 'korea']; // 자료(D[이름])는 지도마다 따로 와서 처음엔 일부만 있을 수 있음
  // 지도 고르는 줄에 보이는 순서 (날씨·교통·도구 화면 모두): 전국 → 수도권 → 서울 → 인천 → 수원 → 광주
  const SEG_ORDER = ['korea', 'sudo', 'seoul', 'incheon', 'suwon', 'gwangju'];
  // 처음 보이는 범위 [서경, 남위, 동경, 북위]: 수도권은 파주~평택·안성, 김포·인천~이천 / 서울은 25개 구 / 인천은 8개 구(영종도 포함, 강화·옹진 제외) /
  // 수원은 4개 구 / 전국은 인천~광주 경로 전체
  const BOX = { sudo: [126.60, 36.95, 127.55, 37.93], seoul: [126.77, 37.43, 127.19, 37.70], incheon: [126.38, 37.36, 126.80, 37.63], suwon: [126.92, 37.21, 127.09, 37.35],
    gwangju: [126.60, 34.98, 127.10, 35.38], korea: [126.25, 34.95, 127.65, 37.70] };
  const LNAME = { sudo: '수도권', seoul: '서울', incheon: '인천', suwon: '수원', gwangju: '광주', korea: '전국' };
  const GU_MAP = new Set(['seoul', 'incheon', 'suwon']); // 구 단위 지도 (구 이름 글자, 주변 시 경계 강조)
  const inBox = (n, lat, lng, m = 0.15) => { const b = BOX[n]; return lng >= b[0] - m && lng <= b[2] + m && lat >= b[1] - m && lat <= b[3] + m; };
  // 전국 지도: 경로 옆 주요 도시 [이름, 위도, 경도]
  const KCITY = [['서울', 37.5665, 126.978], ['인천', 37.4563, 126.7052], ['수원', 37.2636, 127.0286], ['평택', 36.9921, 127.1129], ['천안', 36.8151, 127.1139],
    ['당진', 36.8898, 126.6459], ['서산', 36.7848, 126.4503], ['보령', 36.3334, 126.6128], ['세종', 36.4800, 127.2890], ['대전', 36.3504, 127.3845],
    ['논산', 36.1871, 127.0987], ['군산', 35.9676, 126.7366], ['익산', 35.9483, 126.9577], ['전주', 35.8242, 127.1480], ['정읍', 35.5699, 126.8559], ['광주', 35.1595, 126.8526],
    // 청주(자주 가는 곳, 날씨도)·아산(지명만, 날씨 없음). 강원·경북·경남·제주 날씨(춘천·안동·창원·제주 자리)는 점·이름 없이 날씨 표만 (카드 제목이 도 이름)
    ['청주', 36.6424, 127.4890], ['아산', 36.7898, 127.0018]];
  const KCITY_L = new Set(['아산']); // 이름을 점 왼쪽에 쓰는 도시
  // 전국 지도: 처음 화면은 서울~광주 길(BOX.korea) 그대로, 줄이거나 옮기면 남한 전체까지 (제주·경북·경남 날씨를 보려고)
  const PAN_BOX = { korea: [125.9, 33.1, 129.7, 38.7] };
  // 처음 크기의 K_FAR배보다 더 줄이면(남한 전체를 볼 때) 길 옆 작은 도시 점·날씨와 도드람·방앗간 건물은 숨기고 큰 도시만 (겹쳐서 안 보이므로)
  const K_FAR = 0.8, KFAR = new Set(['서울', '대전', '전주', '광주', '춘천', '청주', '안동', '창원', '제주']);
  // CCTV 아이콘·IC는 이 배율(처음 크기 대비) 이상 확대했을 때만
  const CAM_K = { sudo: 2.4, seoul: 1.6, incheon: 1.6, suwon: 1.3, gwangju: 0, korea: 7 }; // 광주는 좁아서 처음 화면부터
  const IC_K = { sudo: 2.4, seoul: 1.3, incheon: 1.3, suwon: 1.1, gwangju: 1.3, korea: 7 };
  const GJ_GU = new Set(['동구', '서구', '남구', '북구', '광산구']);
  // 도드람 (정읍시 태인면 태인공단2길 29, 태인IC 옆): 전국 지도에 메인 화면 건물 그림을 크게.
  // 건물은 점의 오른쪽에 점선으로 이어서 (위 전주, 아래 정읍·광주 이름을 가리지 않게). DD_BOX = 건물 자리(점 기준 화면 px)
  const DD_AT = [35.664, 126.932], DD_BOX = { x0: 38, x1: 126, y0: -12, y1: 68 };
  let ddLbl = null, ddWrap = null, ddShown = false;
  // 반경 도구 (레이더): radar = { x, y, km, name } (켜져 있을 때). 지도를 바꿔도 같은 자리에 남음 (지도들 좌표가 같음). rMeas = 거리를 잰 곳
  let radar = null, rMeas = null, radarG = null, rPos = null, rSc = null, rRings = null, rTxtG = null, rTxt = [], rMl = null, rMp = null, rMt = null;
  // 가운데 조준점은 따로 이름표·랜드마크보다 위층에 (rTop)
  let rTopG = null, rTop = null;
  // 📏 거리: dsA·dsB = 고른 두 곳 { name, addr, lat, lng }, dsOn = 지도에 그리는 중, dsSlot = 다음에 넣을 칸('a'|'b', 칸을 눌렀을 때)
  // dsResSlot = 지금 보이는 검색 결과를 검색한 칸
  let dsA = null, dsB = null, dsOn = false, dsSlot = null, dsRes = null, dsResSlot = null, dsMsg = '', dsBusy = false, dsEl = null;
  let dsG = null, dsLh = null, dsL = null, dsT = null, dsPA = null, dsPB = null;
  // 광주 지도 표시 지점 [이름, 위도, 경도, 아이콘] (집·자동차매매단지는 아래 랜드마크로)
  const GJ_POI = [['광주시청', 35.1601, 126.8515, '🏛']];
  // 랜드마크: 친구가 자주 가는 곳·추억의 장소. 도드람처럼 입체 건물(그보다 작게) + 이름 리본, 누르면 흔들리며 한마디.
  // k = 건물 모양 (LM_KIND), on = 넣을 지도. 수도권 지도에는 넣지 않음 (넓은 지도에 다 모이면 복잡해서)
  // 전국 지도는 도드람과 방앗간 두 곳만. 방앗간은 도드람처럼 점에서 점선을 빼고 건물은 옆 빈 곳(서해 쪽)에:
  //   off = 점에서 건물(앞 모서리 바닥)까지 화면 px, lead = 점선 끝. ddLike = 시설 화면에서는 도드람처럼 숨김 (날씨 화면에서는 보임)
  // pinK: 그 지도에서 1km가 pinK px보다 작게 보일 때(멀리 볼 때)는 작은 핀, 확대하면 입체 건물
  // grp: 600m밖에 안 떨어진 엠파크·테크베이 M2는 멀리 볼 때 whole(합친 이름) 하나만, 두 건물이 겹치지 않을 만큼 확대하면 둘로
  const LM = [
    { n: '엠파크 · 테크베이 M2', at: [37.49249, 126.66334], k: 'car', on: ['incheon'], grp: 'gajwa', whole: true },
    { n: '엠파크', at: [37.48974, 126.66262], k: 'car', on: ['incheon'], grp: 'gajwa' }, // 인천 서해구 봉수대로 158
    { n: '테크베이 M2', at: [37.49523, 126.66405], k: 'car', on: ['incheon'], grp: 'gajwa' }, // 헤이딜러 테크베이 M2, 가좌동 173-418
    { n: '김포 물류단지', at: [37.59329, 126.79306], k: 'wh', on: ['incheon'] }, // 김포시 고촌읍 아라육로 36 (서울 지도에서는 왼쪽 끝에 잘려서 뺌)
    { n: '수출단지', at: [37.42161, 126.64430], k: 'port', on: ['incheon'] }, // 연수구 중고차수출단지(능허대로 208)와 수출1단지 사이
    { n: '수원 오토컬렉션', at: [37.26060, 126.98792], k: 'car', on: ['suwon'] }, // 권선구 권선로 341
    { n: '고마운 병원', at: [37.54253, 126.83997], k: 'hosp', on: ['seoul'] }, // 강서구 강서로 178
    { n: '추억의 응암동', at: [37.59633, 126.92411], k: 'house', on: ['seoul'] }, // 은평구 응암동 가운데
    // card: 누르면 🚇 역 카드처럼 아래에 장소 카드 (q = 카카오에서 찾을 이름. 없으면 주소만)
    // HOME: 광산구 신창로 20 삼능아파트 102동 (카카오 '삼능아파트 102동' 자리). 카드 제목은 title
    { n: 'HOME', at: [35.186936, 126.838014], k: 'home', on: ['gwangju'], card: { q: '삼능아파트 102동', title: '🏠 집 · 삼능아파트 102동' } },
    { n: '자동차매매단지', at: [35.1139, 126.8545], k: 'car', on: ['gwangju'], pinK: { gwangju: 12 }, card: { q: '엠플러스광주' } }, // 회재유통길 78. 집과 8km라 처음 화면에선 핀
    // 방앗간 ("참새가 방앗간을 그냥 지나치랴": 지날 때마다 꼭 들러 볼일 보고 씻고 가는 졸음쉼터)
    // 장성졸음쉼터: 호남고속도로 장성읍 유탕리 (천안·순천 방향 같은 자리). 건물은 왼쪽 아래 (영광·고창 쪽 빈 땅)
    // 광주 지도에도 (광주 지도 북쪽 장성읍. 건물을 옆으로 빼 두어 고속도로 위 CCTV 아이콘을 가리지 않음)
    { n: '장성 방앗간', at: [35.3157, 126.7936], k: 'mill', on: ['korea', 'gwangju'], off: [-60, 22], lead: [-30, 12], ddLike: true, card: { q: '장성졸음쉼터' } },
    // 서김제졸음쉼터: 서해안고속도로 김제시 청하면 (서울·목포 방향 가운데). 건물은 왼쪽 위 (새만금 바다 위, 군산 이름 왼쪽)
    { n: '서김제 방앗간', at: [35.8724, 126.8422], k: 'giwa', on: ['korea'], off: [-74, -16], lead: [-34, -14], ddLike: true, card: { q: '서김제졸음쉼터' } }
  ];
  // 모양별 [리본 색, 글자 색, 누르면 하는 말, 핀 아이콘, 건물 높이(px, 말풍선 자리)]
  const LM_KIND = { car: ['#EF9F27', '#412402', '오늘은 몇 대? 🚗', '🚗', 70], wh: ['#888780', '#fff', '오늘도 물류 풀가동 🚚', '🚚', 50],
    port: ['#378ADD', '#fff', '바다 건너 잘 가라 🚢', '🚢', 54], hosp: ['#1D9E75', '#fff', '허리 튼튼, 감사합니다 💪', '🏥', 62],
    stn: ['#0052A4', '#fff', '여기서 반경 50km 📡', '🚉', 46],
    home: ['#D4537E', '#fff', '오늘도 수고했어요 🏡', '🏠', 84],
    mill: ['#EF9F27', '#412402', ['참새가 방앗간을 그냥 지나칠쏘냐 🐦', '아~ 시원하다 😌', '볼일 보고 세수하고, 다시 출발! 🚗'], '🐦', 50],
    giwa: ['#5F5E5A', '#fff', ['참새가 방앗간을 그냥 지나칠쏘냐 🐦', '시원하게 씻고 가요 💦', '짹짹! 쉬었다 가요 😴'], '🐦', 52],
    house: ['#FAC775', '#633806', ['그 시절 그 골목 🌳', '보고 싶다, 우리 강아지 🐾', '거기선 아프지 말고 뛰어놀아 🐶'], '🏡', 50] };
  const LM_3D = 8;
  const layers = {}, fits = {}, bounds = {}, pans = {}; // pans = 옮길 수 있는 범위가 처음 화면보다 넓은 지도 (전국)
  let labels = [];
  const cam = { k: 1, tx: 0, ty: 0 };
  let W = 0, H = 0, raf = 0, anim = null, built = false;

  // 지도 css는 한 번만 (지도를 열기 전에 🚏 정류장 번호로 로드뷰를 열 때도)
  let cssIn = false;
  function cssAdd() { if (cssIn) return; cssIn = true; const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
  function build() {
    cssAdd();
    root = document.createElement('div'); root.className = 'mv'; box.appendChild(root);
    root.classList.toggle('tfoff', !tfOn); // 🚦 정체를 꺼 둔 폰
    rtSync();
    if (ctx.big && ctx.big()) { LS = 1.3; root.classList.add('big'); }
    svg = el('svg', { 'aria-label': '지도' }, root);
    const defs = el('defs', {}, svg);
    const rg = el('radialGradient', { id: 'mvSea', cx: '35%', cy: '45%', r: '80%' }, defs);
    el('stop', { offset: '0%', 'stop-color': 'var(--mv-sea1)' }, rg); el('stop', { offset: '100%', 'stop-color': 'var(--mv-sea2)' }, rg);
    el('rect', { class: 'sea', x: 0, y: 0, width: '100%', height: '100%' }, svg);
    world = el('g', {}, svg);
    // 지도 층은 처음 보일 때(또는 한가할 때) 하나씩 그림 (ensureLayer) → 지도 여는 시간 줄이기
    // 고속도로는 앱 경로(서울·인천·수원 ↔ 광주)가 지나는 구간만 정체 색으로 그림 (이름표 아래에 깔려서 글자를 가리지 않음)
    trafG = el('g', { class: 'traffic' }, world);
    subG = el('g', { class: 'mv-sub', style: 'display:none' }, world); // 🚇 지하철 노선 (지도 위, 이름표 아래)
    radarBuild();
    labelG = el('g', { class: 'labels' }, svg);
    subNmG = el('g', { class: 'mv-sbn' }, svg); // 🚇 역 이름 (이름표와 안 겹치게 layout에서 자리)
    buildLabels();
    placeSync(); // 📍 내 장소 핀 (폰에 저장해 둔 것)
    radarTopBuild();
    dsBuild(); // 📏 거리 선·핀 (이름표 위)
    // 내 위치 (이름표들보다 위, 화면 좌표)
    meG = el('g', { class: 'me', style: 'display:none' }, svg);
    meAcc = el('circle', { class: 'acc', r: 0 }, meG); el('circle', { class: 'halo', r: 11 }, meG); el('circle', { class: 'dot', r: 6.5 }, meG);
    el('rect', { x: -26, y: -33, width: 52, height: 20, rx: 10 }, meG); el('text', { x: 0, y: -23 }, meG).textContent = '내 위치';
    // 화면 위 도구
    kkBuild(); // 🗺 끝까지 확대하면 이어서 보는 카카오 지도 (도구 줄 아래, 알림 글 위는 .kkon CSS로)
    const ui = document.createElement('div'); ui.className = 'mv-ui'; root.appendChild(ui);
    ui.innerHTML = `<div class="mv-seg">${SEG_ORDER.map(n => `<button data-m="${n}">${LNAME[n]}</button>`).join('')}</div>
      ${ctx.traffic ? `<div class="mv-dir"><button data-d="down" class="${dir === 'down' ? 'on' : ''}">하행</button><button data-d="up" class="${dir === 'up' ? 'on' : ''}">상행</button></div>` : ''}
      ${ctx.traffic ? `<div class="mv-tog"><button data-tg="tf" class="${tfOn ? 'on' : ''}">🚦<span>정체</span></button><button data-tg="cam" class="${showOn.cam ? 'on' : ''}">${icon('cam')}<span>CCTV</span></button>${ctx.rests ? `<button data-tg="rest" class="${showOn.rest ? 'on' : ''}">${icon('rest')}<span>휴게소</span></button><button data-tg="sh" class="${showOn.sh ? 'on' : ''}">${icon('zzz')}<span>쉼터</span></button>` : ''}${ctx.restEv ? `<button data-tg="ev" class="${showOn.ev ? 'on' : ''}">${icon('bolt')}<span>충전</span></button>` : ''}${ctx.restFac ? '<button data-tg="fc">🔧<span>시설</span></button>' : ''}<button data-tg="rad">📡<span>반경</span></button><button data-tg="radx" class="rdx" hidden aria-label="반경 끄기">✕</button><button data-tg="dst">📏<span>거리</span></button><button data-tg="dstx" class="rdx dsx" hidden aria-label="거리 끄기">✕</button><button data-tg="sub">🚇<span>지하철</span></button><button data-tg="subx" class="rdx sbx" hidden aria-label="지하철 노선 끄기">✕</button></div>` : ''}
      ${ctx.traffic ? '<button class="mv-lmb" data-lm="open" title="전철 노선도 (광주 근처면 광주)">🗺<span>노선도</span></button>' : ''}
      ${ctx.traffic && ctx.restFac ? `<div class="mv-fac">${FACS.map(([k, e, t]) => `<button data-fc="${k}">${e} ${t}</button>`).join('')}</div><div class="mv-facst" hidden></div>` : ''}
      ${ctx.traffic ? `<div class="mv-loc">${navigator.geolocation ? `<button data-l="me">${icon('me')}<span>내 위치</span></button><button data-l="follow">${icon('nav')}<span>따라가기</span></button>` : ''}<button data-l="pl" class="plb">📍<span>장소</span></button></div>` : ''}
      ${/* (1210-314) 🍽 맛집 · 📤 위치 보내기 버튼은 위 메뉴 [기타]로 옮김 (mjOpen · sendMe는 MapView로 그대로 부름) */ ''}
      <div class="mv-pl" hidden><div class="pl-h"><b>📍 내 장소</b><button type="button" data-p="x" aria-label="닫기">✕</button></div>
        <form><input type="search" placeholder="주소나 장소 이름 (예: 안양역)" autocomplete="off" enterkeyhint="search"><button>검색</button></form><div class="pl-bd"></div></div>
      ${ctx.traffic ? `<div class="mv-pl mv-ds" hidden><div class="pl-h"><b>📏 두 곳 사이 직선거리</b><button type="button" data-q="x" aria-label="닫기">✕</button></div>
        <form data-s="a"><span class="ds-k">A</span><input type="search" placeholder="출발: 주소나 장소 이름" autocomplete="off" enterkeyhint="search"><button>검색</button></form>
        <form data-s="b"><span class="ds-k">B</span><input type="search" placeholder="도착: 주소나 장소 이름" autocomplete="off" enterkeyhint="search"><button>검색</button></form><div class="pl-bd"></div></div>` : ''}
      <div class="mv-pc" hidden></div>
      <div class="mv-north"><span>N</span></div>
      ${ctx.weather ? '<div class="mv-mode"' + (ctx.onView ? ' hidden' : '') + '><button data-v="traffic">교통</button><button data-v="weather">날씨</button><button data-v="tool">도구</button></div><div class="mv-wsrc" hidden></div><div class="mv-wfav" hidden><button class="wf-star" title="날씨 즐겨찾기">⭐</button>' + (navigator.geolocation ? '<button class="wf-me" title="내 위치 날씨">' + icon('me') + '<span>내 위치</span></button>' : '') + '<div class="wf-list"></div></div><div class="mv-wxbar" hidden></div><div class="mv-warn" hidden></div>' : ''}
      <div class="mv-foot"><div class="mv-attr">경계 통계청(2018) · 강·위치·지하철 © OpenStreetMap<br><span class="mv-ver"></span></div><div class="mv-frow"><div class="mv-scale"><span></span><b></b></div>${ctx.traffic ? '<span class="mv-tfinfo"></span>' : ''}</div>${ctx.traffic ? '<div class="mv-legend tf"><span><i class="l-tf jam"></i>정체</span><span><i class="l-tf slow"></i>서행</span><span><i class="l-tf ok"></i>원활</span><span><i class="l-tf none"></i>정보 없음</span>' + (ctx.incidents ? '<span><i class="l-inc"></i>사고</span>' : '') + '</div>' : ''}</div>
     <div class="mv-toast" hidden></div>
      <div class="mv-zoom">${navigator.geolocation ? '<button data-z="me" title="내 위치">◎</button>' : ''}<button data-z="in" title="확대">＋</button><button data-z="out" title="축소">−</button><button data-z="fit" title="처음 크기로">⟲</button></div>`;
    // 위쪽 메뉴(지도·방향·보이기·시설·즐겨찾기·교통/날씨·출처)를 누르면 아래 상세 창은 닫음. 확대·축소·내 위치·따라가기는 창을 보면서 쓰니까 그대로
    ui.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.closest('.mv-zoom, .mv-loc') && ctx.onTap) ctx.onTap(); }, true);
    segEl = ui.querySelector('.mv-seg'); scaleEl = ui.querySelector('.mv-scale');
    segEl.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { stopFollow(); show(b.dataset.m, true); } });
    dirEl = ui.querySelector('.mv-dir'); tfInfo = ui.querySelector('.mv-tfinfo');
    if (dirEl) dirEl.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) setDir(b.dataset.d, 'manual'); });
    togEl = ui.querySelector('.mv-tog');
    if (togEl) togEl.addEventListener('click', e => {
      const b = e.target.closest('[data-tg]'); if (!b) return;
      const k = b.dataset.tg;
      // 반경 도구·🔧 시설 줄 열기는 언제나. 나머지는 시설·즐겨찾기를 고른 동안·반경을 켠 동안 동작 안 함
      if (k === 'rad' || k === 'radx') { radarBtn(k); return; }
      if (k === 'dst' || k === 'dstx') { dsBtn(k); return; }
      if (k === 'sub' || k === 'subx') { subBtn(k); return; }
      if (k === 'tf') { tfSet(!tfOn); return; }
      if (k === 'fc') { facOpen(!root.classList.contains('fcopen')); return; }
      if (facSel || radar) return;
      showOn[k] = !showOn[k]; b.classList.toggle('on', showOn[k]);
      if (k === 'cam') try { localStorage.setItem(CAM_KEY, showOn.cam ? '0' : '1'); } catch {}
      rtSync();
      toast(`${{ rest: '휴게소', sh: '졸음쉼터', cam: 'CCTV', ev: '⚡ 충전 표시' }[k]} ${showOn[k] ? '보이기' : '숨기기'}`);
      // ⚡충전: 켤 때 앱에 알려서 충전기 상태를 받기 시작하고(끄면 그만 받음), 휴게소마다 충전 숫자를 다시 물어봄
      if (k === 'ev') { if (ctx.onShow) ctx.onShow('ev', showOn.ev); for (const o of labels) if (o.rest) restText(o); }
      else if (k === 'rest') restAll();
      if (W) layout();
    });
    facEl = ui.querySelector('.mv-fac'); facStEl = ui.querySelector('.mv-facst');
    if (facEl) facEl.addEventListener('click', e => { const b = e.target.closest('[data-fc]'); if (b) setFac(facSel === b.dataset.fc ? null : b.dataset.fc); });
    locEl = ui.querySelector('.mv-loc');
    if (locEl) locEl.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; if (b.dataset.l === 'pl') plOpen(plEl.hidden); else if (b.dataset.l === 'mj') mjOpen(); else if (b.dataset.l === 'me') goMe(); else if (b.dataset.l === 'send') sendMe(); else toggleFollow(); });
    plUi(ui); dsUi(ui);
    const lmb = ui.querySelector('.mv-lmb'); if (lmb) lmb.addEventListener('click', () => lmOpen());
    if (pcEl) pcEl.addEventListener('click', e => { if (pcEl.classList.contains('sb')) cClick(sbC, e); }); // 🚇 역 카드 안 버튼
    drawTraffic();
    if (ctx.weather) {
      wxBtn = ui.querySelector('.mv-mode'); wxBar = ui.querySelector('.mv-wxbar'); wxWarnEl = ui.querySelector('.mv-warn'); wxSrcEl = ui.querySelector('.mv-wsrc');
      wxBtn.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setMode(b.dataset.v); }); // 교통 | 날씨 | 도구
      wxSrcEl.addEventListener('click', e => { const b = e.target.closest('[data-ws]'); if (b) ctx.onWx({ src: b.dataset.ws }); }); // 기상청 | 유럽 | 미국 | 일본
      wxWarnEl.addEventListener('click', () => wxWarnEl.classList.toggle('open'));
      // 날씨 즐겨찾기: ⭐ = 펼치기/접기(휴대폰에 기억), 장소 = 그 지도로 가서 날씨 창 열기
      wxFavEl = ui.querySelector('.mv-wfav');
      let wfOpen = true; try { wfOpen = localStorage.getItem('map.wxfav.open') !== '0'; } catch {}
      wxFavEl.classList.toggle('open', wfOpen);
      wxFavEl.addEventListener('click', e => {
        if (e.target.closest('.wf-star')) {
          const on = wxFavEl.classList.toggle('open');
          try { localStorage.setItem('map.wxfav.open', on ? '1' : '0'); } catch {}
          return;
        }
        // 내 위치: 맞는 지도로 가서 가장 가까운 날씨 창 열기
        if (e.target.closest('.wf-me')) return goMe(layer => { if (me && ctx.onWxMe) ctx.onWxMe(me.lat, me.lng, layer); });
        const b = e.target.closest('[data-wf]'); if (!b) return;
        if (b.dataset.wm && b.dataset.wm !== cur) show(b.dataset.wm, true);
        ctx.onWx({ city: b.dataset.wf });
      });
      drawWeather();
    }
    ui.querySelector('.mv-zoom').addEventListener('click', e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      if (b.dataset.z === 'me') return goMe(null);
      if (b.dataset.z === 'fit') { stopFollow(); return flyTo(fits[cur]); }
      if (b.dataset.z === 'in' && kkAtMax(follow ? followK : cam.k)) return kkAsk(W / 2, H / 2); // 더 확대할 수 없으면 카카오 지도로 갈지 물어봄
      if (follow) return followZoom(b.dataset.z === 'in' ? 2 : 0.5); // 따라가기 중에는 내 위치를 중심으로 확대·축소
      zoomAt(W / 2, H / 2, b.dataset.z === 'in' ? 2 : 0.5, true);
    });
    gestures();
    new ResizeObserver(() => { const r = root.getBoundingClientRect(); if (!r.width || !r.height) return; const first = !W; W = r.width; H = r.height; computeFits(); if (kk.map && kk.on) kk.map.relayout();
      // 휴대폰이 새 지도 파일을 쓰는지·화면 폭이 얼마인지 확인용
      root.querySelector('.mv-ver').textContent = `지도 v${window.MAP_VER || '?'}\n화면 ${Math.round(W)}px · 글자${Math.round(parseFloat(getComputedStyle(document.documentElement).fontSize))}px`; if (first) setCam(fits[cur]); else { clampCam(); draw(); layout(); } }).observe(root);
    built = true;
  }

  // 모든 점을 지나는 부드러운 곡선 (Catmull-Rom → 3차 베지어). 처음·끝 점은 그대로라 색이 바뀌는 곳·분기점도 딱 맞물림.
  // 크게 확대했을 때 화면 근처만 그리도록 약 30점(몇 km)씩 조각으로 나눠 둠 (조각 끝에서도 앞뒤 점으로 곡선 방향을 이어서 매끄럽게)
  let curveCache = new Map(), tfSig = '';
  // 좌표 전체 숫자 해시 (FNV-1a 두 개 = 64비트 정도, 약 1m 단위). 곡선 계산보다 훨씬 가벼움
  function hashPts(p) {
    let h1 = 2166136261, h2 = 5381;
    for (const [a, b] of p) {
      const x = Math.round(a * 1e5), y = Math.round(b * 1e5);
      h1 = Math.imul(h1 ^ x, 16777619); h1 = Math.imul(h1 ^ y, 16777619);
      h2 = Math.imul(h2, 33) ^ x; h2 = Math.imul(h2, 33) ^ y;
    }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
  }
  function curveParts(c, p) {
    const f = v => v.toFixed(2), out = [];
    const q = []; for (const [lat, lng] of p) { const x = px(lng), y = py(lat), l = q[q.length - 1]; if (!l || Math.abs(l[0] - x) + Math.abs(l[1] - y) > 0.02) q.push([x, y]); }
    if (q.length < 2) return out;
    for (let a = 0; a < q.length - 1; a += 30) {
      const b = Math.min(q.length - 1, a + 30);
      let s = `M${f(q[a][0])} ${f(q[a][1])}`, x0 = q[a][0], x1 = x0, y0 = q[a][1], y1 = y0;
      for (let i = a; i < b; i++) {
        const p0 = q[i - 1] || q[i], p1 = q[i], p2 = q[i + 1], p3 = q[i + 2] || p2;
        s += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
        x0 = Math.min(x0, p2[0]); x1 = Math.max(x1, p2[0]); y0 = Math.min(y0, p2[1]); y1 = Math.max(y1, p2[1]);
      }
      out.push({ c, d: s, x0, x1, y0, y1 });
    }
    return out;
  }
  // 경로 정체 색칠: index.html이 구간 목록(정체·서행·원활·정보 없음)을 넘겨줌. 색마다 경로 하나로 그려서 휴대폰 부담을 줄임
  function drawTraffic() {
    if (!trafG || !ctx.traffic) return;
    // 🚦 정체를 끄면 경로선은 정체 색 없이 회색(정보 없음 색)으로만. 켜고 끌 때 tfSet이 다시 부름
    {
    const t = ctx.traffic(dir), tc = c => tfOn ? c : 'none';
    // 색 조각마다 곡선을 한 번 계산해 저장해 두고, 다음에 같은 조각(같은 색·같은 점)이 오면 그대로 씀. 정체 경계가 바뀐 조각만 새로 계산
    const parts = [], keys = [], used = new Map();
    const add = (c, p) => {
      if (p.length < 2) return;
      const key = `${c}|${p.length}|${hashPts(p)}`; // 모든 좌표로 만든 키 (다른 조각과 겹치지 않게)
      const ps = used.get(key) || curveCache.get(key) || curveParts(c, p);
      used.set(key, ps); keys.push(key); for (const x of ps) parts.push(x);
    };
    t.base.forEach(p => add('none', p)); // ITS 소통정보가 없는 노선 (회색)
    for (const c of ['none', 'ok', 'slow', 'jam']) t.segs[c].forEach(p => add(tc(c), p));
    curveCache = used; // 이번에 쓰지 않은 조각은 버림
    if (tfInfo) { tfInfo.textContent = t.info.text || ''; tfInfo.classList.toggle('loading', !!t.info.loading); }
    if (!tfEls) { trafG.textContent = ''; tfEls = {}; for (const c of ['case', 'none', 'ok', 'slow', 'jam']) tfEls[c] = el('path', { class: 'tf ' + c }, trafG); } // 나쁜 색이 위로
    const sig = keys.join(';');
    if (sig !== tfSig) { tfSig = sig; tfParts = parts; tfKey = ''; tfRender(); } // 색이 그대로면 선은 다시 그리지 않음 (안내 글만 바뀜)
    }
    if (!camsDone && ctx.cams) { const list = ctx.cams(); if (list) { camsDone = true; addCamLabels(list); } } // CCTV 목록은 늦게 올 수 있음
    if (!restsDone && ctx.rests) { restsDone = true; addRestLabels(ctx.rests() || []); }
    if (!roadsDone && ctx.roadLines) { roadsDone = true; addRoadLabels(ctx.roadLines() || []); }
    // 방향 화살표: 처음 한 번, 그리고 도로 모양이 다시 계산되면(CCTV 목록이 와서) 새로
    if (ctx.arrowLines) { const ak = ctx.arrowKey ? ctx.arrowKey() : 1; if (ak !== arrowsKey) { arrowsKey = ak; clearArrows(); addArrowLabels(ctx.arrowLines() || []); } }
    syncIncidents();
  }
  // ---------- 노선 이름(호남선·경부선…): 확대했을 때만, 경로선을 따라 기울여서. 가장 낮은 순위라 다른 이름표와 겹치면 숨김, 누를 수 없음 ----------
  // 노선 위에 가장 촘촘한 간격(RD_STEP km)으로 자리를 찍어 두고, 자리마다 '그 자리를 쓰는 가장 넓은 간격'을 정함.
  // 간격 S km인 자리는 화면에서 RD_GAP px 넘게 벌어질 만큼(배율 k ≥ RD_GAP/S) 확대했을 때 나옴 → 어느 배율에서나 이름 사이가 약 220~440px
  let roadsDone = false;
  const RD_R = { korea: 3, sudo: 2, seoul: 2, incheon: 2, suwon: 2, gwangju: 2 }; // 처음 크기 대비 이 배율부터
  const RD_STEP = { korea: 8, sudo: 2, seoul: 1, incheon: 1, suwon: 1, gwangju: 1 };
  const RD_GAP = 220;
  const RD_TRY = [0, 45, -45, 90, -90]; // 자리가 막히면 선을 따라 화면에서 이만큼(px) 비켜 봄 (광주처럼 CCTV 아이콘이 선 위에 많은 곳)
  function makeRoad(o) { el('text', { transform: `rotate(${o.ang.toFixed(1)})` }, o.g).textContent = o.rd; o.angSet = o.ang; }
  // 노선 위 s km 자리의 기울기(도)와 글자를 감싸는 상자 크기
  function roadAt(o, s) {
    const ln = o.ln, [x, y] = ln.at(s), [ax, ay] = ln.at(s - o.hw), [bx, by] = ln.at(s + o.hw);
    let ang = Math.atan2(by - ay, bx - ax) * 180 / Math.PI; if (ang > 90) ang -= 180; else if (ang < -90) ang += 180; // 글자가 뒤집히지 않게
    const c = Math.abs(Math.cos(ang * Math.PI / 180)), sn = Math.abs(Math.sin(ang * Math.PI / 180));
    return { x, y, ang, w: o.tw * c + o.th * sn, h: o.tw * sn + o.th * c };
  }
  function addRoadLabels(list) {
    for (const { name, pts } of list) {
      const q = []; for (const [lat, lng] of pts) { const x = px(lng), y = py(lat), l = q[q.length - 1]; if (!l || Math.abs(l[0] - x) + Math.abs(l[1] - y) > 0.01) q.push([x, y]); }
      if (q.length < 2) continue;
      const cum = [0]; for (let i = 1; i < q.length; i++) cum.push(cum[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      const L = cum[cum.length - 1];
      const at = s => {
        s = Math.max(0, Math.min(L, s)); let lo = 1, hi = q.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < s) lo = mid + 1; else hi = mid; }
        const i = lo, t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * t, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * t];
      };
      const ln = { at, L };
      for (const layer of LAYERS) {
        const S = RD_STEP[layer], b = BOX[layer], m0 = 0.1, x0 = px(b[0] - m0), x1 = px(b[2] + m0), y0 = py(b[3] + m0), y1 = py(b[1] - m0);
        for (let m = 0, s0 = Math.min(L / 2, S / 2); s0 + m * S <= L; m++) {
          const s = s0 + m * S, [x, y] = at(s);
          if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          let lv = 0; while (lv < 7 && m % (2 << lv) === 0) lv++; // m이 2^lv로 나뉠수록 넓은 간격의 자리 (0번은 가장 넓음)
          const o = addLabel({ layer, x, y, cls: 'road', pri: 0.5, minK: RD_R[layer], kAbs: RD_GAP / (S * (1 << lv)), rd: name, make: makeRoad });
          o.ln = ln; o.s = s; o.hw = S * 0.3; o.tw = name.length * 11 + 4; o.th = 14;
          const p = roadAt(o, s); o.ang = o.ang0 = p.ang; o.w = o.w0 = p.w; o.h = o.h0 = p.h;
        }
      }
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (W) layout();
  }
  // ---------- 방향 화살표 (모든 경로선 + 광주 제2순환도로): 고른 하행/상행 쪽을 가리킴 ----------
  // 선을 따라 지도마다 가장 촘촘한 간격(AR_STEP km)으로 자리를 찍고, 노선 이름처럼 확대할수록 촘촘하게 (화면에서 약 AR_GAP px 간격).
  // 가장 낮은 순위라 CCTV·IC 등과 겹치면 숨김, 누를 수 없음. 하행/상행을 바꾸면 layout에서 뒤집음.
  // 선 목록(ctx.arrowLines)의 점 순서 = 하행(광주 쪽). 도로 모양이 다시 계산되면(ctx.arrowKey가 바뀌면) 화살표도 다시 만듦
  let arrowsKey = null;
  const AR_STEP = { korea: 2.5, sudo: 0.7, seoul: 0.35, incheon: 0.35, suwon: 0.35, gwangju: 0.25 }, AR_GAP = 70;
  // 막혔을 때 비켜 보는 거리 (화면 px, 선을 따라)
  const AR_TRY = [0, 14, -14, 28, -28, 42, -42];
  function makeArrow(o) { el('path', { d: 'M-5,-5L5,0L-5,5L-2.2,0Z', transform: `rotate(${o.ang.toFixed(1)})` }, o.g); o.angSet = o.ang; }
  function clearArrows() {
    for (const o of labels) if (o.arw && o.g) o.g.remove();
    labels = labels.filter(o => !o.arw);
  }
  function addArrowLabels(list) {
    // 여러 경로가 같은 도로를 지나면(서해안선 등) 먼저 넣은 선의 화살표만: 지도마다 반 칸 안에 이미 화살표 자리가 있으면 건너뜀
    const grids = {};
    const taken = (layer, x, y, S) => {
      const g = grids[layer] || (grids[layer] = new Map()), gx = Math.floor(x / S), gy = Math.floor(y / S);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [qx, qy] of g.get((gx + i) * 100003 + gy + j) || []) if (Math.hypot(qx - x, qy - y) < S * 0.5) return true;
      return false;
    };
    const mark = (layer, x, y, S) => { const g = grids[layer], k = Math.floor(x / S) * 100003 + Math.floor(y / S); if (g.has(k)) g.get(k).push([x, y]); else g.set(k, [[x, y]]); };
    for (const { pts, layers: only } of list) {
      const q = []; for (const [lat, lng] of pts) { const x = px(lng), y = py(lat), l = q[q.length - 1]; if (!l || Math.abs(l[0] - x) + Math.abs(l[1] - y) > 0.01) q.push([x, y]); }
      if (q.length < 2) continue;
      const cum = [0]; for (let i = 1; i < q.length; i++) cum.push(cum[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      const L = cum[cum.length - 1];
      const at = s => {
        s = Math.max(0, Math.min(L, s)); let lo = 1, hi = q.length - 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < s) lo = mid + 1; else hi = mid; }
        const i = lo, t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * t, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * t];
      };
      for (const layer of only || LAYERS) {
        // 그 지도 범위(조금 넉넉히) 밖의 자리는 만들지 않음 (전국은 모두)
        const S = AR_STEP[layer], b = BOX[layer], m0 = 0.1, x0 = px(b[0] - m0), x1 = px(b[2] + m0), y0 = py(b[3] + m0), y1 = py(b[1] - m0);
        for (let m = 0, s0 = S; s0 + m * S < L - S / 2; m++) {
          const s = s0 + m * S, [x, y] = at(s);
          if (x < x0 || x > x1 || y < y0 || y > y1 || taken(layer, x, y, S)) continue;
          mark(layer, x, y, S);
          const [ax, ay] = at(s - 0.15), [bx, by] = at(s + 0.15);
          let lv = 0; while (lv < 7 && m % (2 << lv) === 0) lv++; // m이 2^lv로 나뉠수록 넓은 간격의 자리 (0번은 가장 넓음)
          // ang0: 선을 그린 순서(하행) 쪽. 상행이면 180도 돌림
          const o = addLabel({ layer, x, y, cls: 'arw', pri: 0.4, minK: 0, kAbs: AR_GAP / (S * (1 << lv)), arw: true, make: makeArrow });
          o.ang0 = Math.atan2(by - ay, bx - ax) * 180 / Math.PI; o.ang = o.ang0; o.w = 14; o.h = 14;
          // 제자리가 CCTV 등에 막히면 선을 따라 조금씩 비켜 볼 때 씀
          o.at = at; o.s = s; o.L = L;
        }
      }
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (W) layout();
  }
  // 크게 확대(2.5배 넘게)했을 때는 화면과 그 둘레 한 화면씩 안의 선 조각만 그림 (휴대폰이 경로 전체를 매번 다시 그리지 않게).
  // 움직임이 멈출 때(layout) 다시 고름
  let tfParts = null, tfEls = null, tfKey = '';
  function tfRender(all) {
    if (!tfParts || !tfEls) return;
    let v = null;
    if (!all && W && fits[cur] && rel() > 2.5) { const k = cam.k, w = W / k, h = H / k; v = [-cam.tx / k - w, -cam.ty / k - h, (W - cam.tx) / k + w, (H - cam.ty) / k + h]; }
    const key = v ? cur + v.map(Math.round).join(',') : 'all';
    if (key === tfKey) return; tfKey = key;
    const by = { none: [], ok: [], slow: [], jam: [] };
    for (const p of tfParts) if (!v || (p.x1 >= v[0] && p.x0 <= v[2] && p.y1 >= v[1] && p.y0 <= v[3])) by[p.c].push(p.d);
    tfEls.case.setAttribute('d', by.none.join('') + by.ok.join('') + by.slow.join('') + by.jam.join(''));
    for (const c of ['none', 'ok', 'slow', 'jam']) tfEls[c].setAttribute('d', by[c].join(''));
  }
  // ---------- 날씨: 도시 표(아이콘·기온·강수/적설), 기상특보(시·도 칠하기 + 위쪽 띠) ----------
  let wxBtn = null, wxBar = null, wxWarnEl = null, wxSrcEl = null, wxBarKey = '', wxCityKey = null, wxSrcKey = '', wxFavEl = null, wxFavKey = '';
  function drawWeather() {
    if (!ctx.weather || !wxBtn) return;
    const w = ctx.weather(cur);
    if (w.on) stopFollow(); // 날씨 화면에서는 따라가기 안 함
    root.classList.toggle('wxon', w.on);
    modeUi();
    // 날씨는 늘 '지금'. 상태(오류 / 받는 중 / 이전 발표 자료)가 있을 때만 작은 알약
    const st = w.err ? `<span class="st err">⚠ ${w.err}</span>` : w.loading ? '<span class="st">받는 중…</span>' : w.note ? `<span class="st old">⚠ ${w.note}</span>` : '';
    wxBar.hidden = !w.on || !st;
    root.classList.toggle('wxst', !wxBar.hidden); // 상태 알약이 있으면 특보 띠는 그 아래
    if (w.on && st !== wxBarKey) { wxBarKey = st; wxBar.innerHTML = st; }
    // 날씨 출처 (기본은 늘 기상청)
    if (wxSrcEl) {
      wxSrcEl.hidden = !w.on || !w.srcs;
      const sk = w.srcs ? w.src + '|' + w.srcs.map(s => s[0]).join() : '';
      if (w.on && w.srcs && sk !== wxSrcKey) { wxSrcKey = sk; wxSrcEl.innerHTML = w.srcs.map(([k, l]) => `<button data-ws="${k}" class="${k === w.src ? 'on' : ''}">${l}</button>`).join(''); }
    }
    // 날씨 즐겨찾기 줄 (⭐ 누르면 펼침)
    if (wxFavEl) {
      const show = !!(w.on && w.favs);
      wxFavEl.hidden = !show; root.classList.toggle('wffav', show);
      const fk = show ? JSON.stringify(w.favs) : '';
      if (show && fk !== wxFavKey) {
        wxFavKey = fk;
        wxFavEl.querySelector('.wf-list').innerHTML = w.favs.length
          ? w.favs.map(([k, l, m]) => `<button data-wf="${escH(k)}" data-wm="${escH(m)}">${escH(l)}</button>`).join('')
          : '<span class="wf-none">도시 날씨 창의 ☆를 누르면 여기에 추가돼요</span>';
      }
    }
    // 도시 표: 지도·도시·아이콘·기온·강수가 지난번과 같으면 그대로 둠. 하나라도 바뀌면 예전 것을 지우고 다시
    const cityKey = cur + '|' + w.cities.map(c => [c.id, c.icon, c.temp, c.amt, c.anchor, c.name].join(',')).join(';');
    if (cityKey !== wxCityKey) {
    wxCityKey = cityKey;
    labels = labels.filter(o => { if (o.wx) { if (o.g) o.g.remove(); return false; } return true; });
    for (const c of w.cities) {
      // 지도에 원래 있는 지역 이름표(수원시·종로구·전국 도시 점 등) 옆에 날씨만 붙임 (자리는 layout에서 이름표 오른쪽 → 왼쪽 → 아래 순)
      const anchor = labels.find(o => o.layer === cur && !o.wx && o.n === c.anchor) || null;
      // 크기: 아이콘 + 기온(15px 굵게), 강수·적설은 아래 줄 (이모지는 글자 수로 세면 실제보다 길게 나와서 따로)
      const main = `${c.icon} ${c.temp || ''}`.trim(), h = c.amt ? 36 : 24;
      const wid = Math.round(Math.max(48, 20 + 4 + (c.temp || '').length * 8.8 + 14, (c.amt || '').replace(/❄/g, 'xx').length * 6.6 + 14));
      // 이름표 없이 놓는 표(서울·인천·수원 지도의 메인 지점)는 구 이름보다 먼저 자리 잡기
      const o = addLabel({ layer: cur, x: px(c.lng), y: py(c.lat), cls: 'wx', pri: anchor ? 6.8 : 7.5, minK: cur === 'korea' && !KFAR.has(c.id) ? K_FAR : 0, tap: { wx: c.id }, anchor }); o.wx = true;
      // 이름을 위에 얹는 표는 이름까지 합쳐 가운데가 맞게 조금 내림 (겹침 검사 상자에 이름도 들어가게)
      const nm = !anchor && c.name, oy = nm ? 7 : 0; // 전국 지도의 다른 도(강원·경북·경남·제주) 표는 이름 없이 날씨만
      el('rect', { x: -wid / 2, y: -h / 2 + oy, width: wid, height: h, rx: 10 }, o.g);
      el('text', { x: 0, y: (c.amt ? -7 : 0.5) + oy }, o.g).textContent = main;
      if (c.amt) el('text', { x: 0, y: 9.5 + oy, class: 'amt' }, o.g).textContent = c.amt;
      if (nm) el('text', { x: 0, y: -h / 2 - 7 + oy, class: 'nm' }, o.g).textContent = c.name; // 이름표를 못 찾았을 때만 이름
      o.w = wid; o.h = h + (nm ? 14 : 0);
    }
    labels.sort((a, b) => b.pri - a.pri);
    wxSides(); // 날씨 표 자리 고정 (처음 크기 기준)
    }
    // 기상특보: 위쪽 띠 + 해당 시·도(시·군) 칠하기
    const warn = w.on && w.warn && w.warn.lines.length ? w.warn : null;
    wxWarnEl.hidden = !warn; if (warn) wxWarnEl.textContent = '⚠ ' + warn.lines.join(' / ');
    const L = layers[cur];
    if (L) L.querySelectorAll('.rg').forEach(p => {
      const n = p.dataset.n || '', s = short(n).replace(/(시|군|구)$/, '');
      const hit = !!warn && (warn.provinces.includes(n) || warn.subs.some(x => x && (x === s || n.startsWith(x)))
        || (cur === 'seoul' && warn.provinces.includes('서울특별시')) || (cur === 'gwangju' && GJ_GU.has(n) && warn.provinces.includes('광주광역시'))
        || (cur === 'incheon' && !n.startsWith('~') && warn.provinces.includes('인천광역시')) || (cur === 'suwon' && !n.startsWith('~') && warn.subs.includes('수원')));
      p.classList.toggle('wxwarn', hit);
    });
    if (W) layout();
  }
  // 사고 마크: 지금 고른 하행/상행의 교통사고(큰 빨강 '사고')·고장·장애물(작은 주황 '고장'). 확대하지 않아도 보이고 다른 이름표보다 먼저 자리를 잡음.
  // 사고 난 구간이 정체·서행 중이면 둘레가 퍼지며 깜빡임. 누르면 사고 내용과 가까운 CCTV
  let incKey = null;
  function syncIncidents() {
    if (!ctx.incidents) return;
    const list = ctx.incidents(dir) || [], key = dir + '|' + list.map(c => `${c.id}:${c.lat}:${c.lng}:${c.kind}:${c.jam ? 1 : 0}`).join(';'); // 같은 사고의 종류·위치가 바뀌어도 다시 그림
    if (key === incKey) return; incKey = key;
    labels = labels.filter(o => { if (o.inc) { if (o.g) o.g.remove(); return false; } return true; });
    for (const c of list) for (const layer of LAYERS) {
      if (!inBox(layer, c.lat, c.lng, 0.05)) continue;
      const acc = c.kind === 'acc', R = acc ? 14 : 11;
      const o = addLabel({ layer, x: px(c.lng), y: py(c.lat), cls: 'inc ' + (acc ? 'acc' : 'brk') + (c.jam ? ' jam' : ''), pri: acc ? 31 : 30, minK: 0, tap: { inc: c.id } });
      o.inc = true;
      if (c.jam) el('circle', { class: 'halo', r: R + 3 }, o.g);
      el('circle', { class: 'dot', r: R }, o.g);
      el('text', { x: 0, y: 0.5 }, o.g).textContent = acc ? '사고' : '고장';
      o.w = R * 2 + 2; o.h = R * 2 + 2;
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (W) layout();
  }
  // 경로 위 휴게소·졸음쉼터 (IC가 나오는 배율부터). 휴게소는 이름+⚡충전 가능 대수, 졸음쉼터는 더 확대하면 이름
  let restsDone = false;
  function addRestLabels(list) {
    for (const c of list) for (const layer of LAYERS) {
      if (!inBox(layer, c.lat, c.lng, 0.05)) continue;
      const sh = c.kind === 's', minK = IC_K[layer] || 1.3;
      const o = addLabel({ layer, x: px(c.lng), y: py(c.lat), cls: 'rest' + (sh ? ' sh' : ''), pri: sh ? 4.5 : 5, minK, tap: { rest: c.id }, make: makeRest });
      o.rest = c; o.rdir = c.dir;
      o.nameK = sh ? Math.max(minK * 1.6, minK + 0.6) : minK;
      o.w = 20; o.h = 20; restText(o);
    }
    labels.sort((a, b) => b.pri - a.pri);
    favMark();
    if (W) layout();
  }
  function makeRest(o) {
    const sh = o.rest.kind === 's';
    el('rect', { class: 'ic', x: -9, y: -9, width: 18, height: 18, rx: sh ? 9 : 5 }, o.g);
    el('g', { class: 'gl', transform: 'translate(-6 -6) scale(.5)' }, o.g).innerHTML = ICON[sh ? 'zzz' : 'rest']; // 버튼과 같은 아이콘
    if (!sh) { const g = el('g', { class: 'evic' }, o.g); el('rect', { x: -9, y: -9, width: 18, height: 18, rx: 5 }, g); el('path', { d: BOLT }, g); }
    // 이름 자리(오른쪽/왼쪽)는 layout이 정해 둔 o.nmL을 따름
    o.nx = 13; o.nameEl = el('text', { class: 'nm' + (o.nmL ? ' l' : ''), x: o.nmL ? -o.nx : o.nx, y: 0.5 }, o.g); o.domKey = null; restDom(o); restFlags(o);
  }
  // 이름 뒤에 붙는 글자 [글자, 모양]: 시설을 고르면 그 시설 표시(마감·?·정보 없음), 아니면 ⚡ 충전 가능 대수(⚡충전을 켰을 때)
  function restSuffix(o) {
    if (facSel && facSel !== 'fav') {
      const f = o.fs || {};
      return f.s === 'yes' ? [' ' + FAC_EMO[facSel] + (f.closed ? ' 마감' : ''), 'fc' + (f.closed ? ' closed' : '')] : f.s === 'none' ? [' 정보 없음', 'fc unk'] : [' ?', 'fc unk'];
    }
    return showOn.ev && o.ev ? [' ' + o.ev.txt, 'ev' + (o.ev.zero ? ' zero' : '') + (o.ev.dim ? ' unk' : '')] : null; // dim: 하루 넘게 상태 변화 없음
  }
  // ⚡ 숫자·정보 없음 여부는 자료에서 바로 계산해 두고(겹침 검사용 너비), 화면에 만든 이름표만 글자를 바꿈
  function restText(o) {
    // 충전 숫자는 ⚡충전을 켰을 때만 물어봄 (꺼 둔 동안은 충전소 위치 계산도, 충전기 상태 받기도 하지 않음)
    o.ev = ctx.restEv && showOn.ev ? ctx.restEv(o.rest.id) : null;
    o.ni = o.rest.kind === 'r' && ctx.restInfo ? ctx.restInfo(o.rest.id) : null; // 'none' 정보 제공 안 함 / 'priv' 민자
    restWn(o);
  }
  function restWn(o) {
    const sf = o.sfx = restSuffix(o);
    o.wn = (tw(o.rest.name) + (sf ? tw(sf[0]) : 0)) * 10.5 + 24;
    if (o.nameEl) restDom(o);
    restFlags(o);
  }
  function restDom(o) {
    const k = o.rest.name + '|' + (o.sfx ? o.sfx[0] + '|' + o.sfx[1] : '');
    if (o.domKey === k) return; o.domKey = k; // 글자·색이 그대로면 다시 만들지 않음
    o.nameEl.textContent = o.rest.name;
    if (o.sfx) { const t = el('tspan', { class: o.sfx[1] }, o.nameEl); t.textContent = o.sfx[0]; }
  }
  function restFlags(o) {
    if (!o.g) return;
    o.g.classList.toggle('evonly', !facSel && !showOn.rest && showOn.ev && !!o.ev);
    o.g.classList.toggle('dim', !!facSel && facSel !== 'fav' && !!o.fs && o.fs.s !== 'yes');
    o.g.classList.toggle('noinfo', !!o.ni);
  }
  const restAll = () => { for (const o of labels) if (o.rest) restWn(o); };
  // 교통 화면의 즐겨찾기 휴게소·도심 충전소(o.mfav): 다른 휴게소·CCTV보다 먼저 자리 잡고(pri 5.6), 처음 화면부터 이름, 숨지 않음
  // (시설을 고른 동안의 순서는 facSync가 정함)
  function favPri(o) {
    if (o.pri0 == null) o.pri0 = o.pri;
    return o.fs && o.fs.s === 'yes' ? 25 : o.fs ? 12 : o.mfav ? 5.6 : o.pri0;
  }
  function favMark() {
    const F = ctx.favIds ? ctx.favIds() : null;
    let ch = false;
    for (const o of labels) {
      if (!o.rest && !o.evc) continue;
      const on = !!F && (o.rest ? F.rest.has(o.rest.id) : F.evc.has(o.evc.id));
      if (!!o.mfav === on) continue;
      o.mfav = on; ch = true;
      if (o.nameK0 == null) o.nameK0 = o.nameK;
      o.nameK = on ? 0 : o.nameK0;
      o.pri = favPri(o);
    }
    if (ch) labels.sort((a, b) => b.pri - a.pri);
    return ch;
  }
  // 시설·즐겨찾기 고르기. 고른 동안은 CCTV·졸음쉼터·IC·사고 마크와 그 시설이 없는 휴게소를 숨기고, 휴게소·쉼터·CCTV·충전 버튼은 흐리게
  function setFac(k, quiet) {
    facSel = k;
    facEl.querySelectorAll('[data-fc]').forEach(b => b.classList.toggle('on', b.dataset.fc === k));
    root.classList.toggle('facon', !!k);
    const b = k && facEl.querySelector(`[data-fc="${k}"]`); if (b) b.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    if (k && k !== 'fav' && ctx.facLoad) ctx.facLoad(); // 편의시설 자료가 없으면 받기 (오면 MapView.facData)
    if (!k && !quiet) toast('모두 보기');
    facSync(); favSync(); if (W) layout();
  }
  // 🔧 시설: 시설·즐겨찾기 줄 열기/닫기 (닫으면 고른 시설도 풀림)
  function facOpen(on) {
    root.classList.toggle('fcopen', on);
    const b = togEl && togEl.querySelector('[data-tg="fc"]'); if (b) b.classList.toggle('on', on);
    if (!on && facSel) setFac(null); else if (W) layout();
  }
  // ---------- 화면: 교통 / 날씨 / 도구 ----------
  // 날씨는 index.html이 켜고 끔(ctx.onWx → drawWeather). 도구는 지도 안에서만 (앱을 다시 열면 교통)
  let tool = false;
  function modeUi() {
    const wxOn = root.classList.contains('wxon');
    if (wxOn) tool = false;
    root.classList.toggle('tlon', tool);
    const v = wxOn ? 'weather' : tool ? 'tool' : 'traffic';
    if (wxBtn) wxBtn.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    // 날씨 | 교통 | 도구 버튼이 앱 위 메뉴 줄에 있으면(index.html) 그쪽에 알림
    if (ctx.onView) ctx.onView(v);
    if (!tool && radar) radarOff(); // 반경은 도구 화면에서만
    // 📏 거리도 도구 화면에서만
    if (!tool) { if (dsOn) dsOff(true); dsOpen(false); }
    if (!tool) subOff(true); // 🚇 지하철도 도구 화면에서만
    if (tool) stopFollow(); // 따라가기는 교통 화면에서만
    if (tool && facSel) setFac(null, true); // 도구 화면에는 시설·즐겨찾기 없음 (고른 것은 풀어 둠)
  }
  // quiet: 앱 위 날씨 탭 ↔ 지도 탭을 오갈 때. 보던 지역 그대로 (내 위치로 옮기지 않음)
  function setMode(m, quiet) {
    const wxOn = root.classList.contains('wxon'), want = m === 'weather';
    if (kk.on) kkClose(); // 교통·날씨·도구를 고르면 우리 지도로
    tool = m === 'tool';
    // 날씨를 켜고 끄는 건 index.html에 맡기되, 버튼·화면은 바로 바꿈 (날씨 자료는 뒤에 옴)
    if (want !== wxOn) { root.classList.toggle('wxon', want); if (ctx.onWx) ctx.onWx({ on: want }); }
    modeUi(); if (W) layout();
    // 교통을 누르면 내 위치에 맞는 지도(서울·인천·수원·수도권·광주, 밖이면 전국)로 가서 내 위치로
    if (m === 'traffic' && !quiet && navigator.geolocation) goMe(null, true);
  }
  function facSync() {
    const g = facSel && facSel !== 'fav' ? facSel : null;
    let load = false, yes = 0;
    for (const o of labels) if (o.rest) {
      o.fs = g && o.rest.kind === 'r' && ctx.restFac ? ctx.restFac(o.rest.id, g) : null;
      if (o.fs && o.fs.s === 'load') load = true;
      if (o.fs && o.fs.s === 'yes' && o.rdir === dir) yes++;
      // 시설이 있는 휴게소는 도시 이름표보다 먼저 자리를 잡음 (처음 화면에서 이름표에 밀려 사라지지 않게)
      o.pri = favPri(o);
      restWn(o);
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (g) facNote(load ? `${FAC_EMO[g]} 편의시설 확인 중…` : yes ? '' : `${dir === 'down' ? '하행' : '상행'} 경로에 ${FACS.find(f => f[0] === g)[2]} 있는 휴게소가 없어요`);
    else if (facSel !== 'fav') facNote('');
  }
  function facNote(html) { if (!facStEl) return; facStEl.hidden = !html; facStEl.innerHTML = html; }
  // 즐겨찾기: CCTV(국도 포함)·휴게소·충전소 즐겨찾기를 실제 위치에 (하행/상행 상관없이, 처음 화면부터 이름까지)
  function favSync() {
    labels = labels.filter(o => { if (o.fav) { if (o.g) o.g.remove(); return false; } return true; });
    if (facSel !== 'fav') return;
    const list = (ctx.favs && ctx.favs()) || [];
    for (const f of list) for (const layer of LAYERS) {
      if (!inBox(layer, f.lat, f.lng, 0.05)) continue;
      const o = addLabel({ layer, x: px(f.lng), y: py(f.lat), cls: 'favl', pri: 20, minK: 0, tap: { fav: f }, make: makeFav });
      o.fav = f; o.nameK = 0;
      o.wn = 43 + (tw(f.name) + (f.ev ? tw(' ' + f.ev.txt) : 0) + (f.dir ? tw(' (하행)') * 0.85 : 0)) * 10.5;
      o.w = 20; o.h = 20;
    }
    labels.sort((a, b) => b.pri - a.pri);
    facNote(list.length ? '' : '즐겨찾기한 곳이 없어요<small>CCTV·휴게소·충전소 창의 ☆로 추가하세요</small>');
  }
  function makeFav(o) {
    const f = o.fav;
    el('circle', { class: 'st', r: 9 }, o.g); el('path', { class: 'st', d: STAR }, o.g);
    if (f.kind === 'cam') {
      el('circle', { class: 'bc', r: 8.5, cx: 21 }, o.g);
      el('path', { class: 'bc', d: 'M-4.8 -3h5.6a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-5.6a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM2.4 -0.9l2.8 -1.9v5.6l-2.8 -1.9z', transform: 'translate(21 0)' }, o.g);
    } else if (f.rest) {
      el('rect', { class: 'br' + (f.ni ? ' noinfo' : ''), x: 12, y: -9, width: 18, height: 18, rx: 5 }, o.g);
      el('g', { class: 'gl', transform: 'translate(15 -6) scale(.5)' }, o.g).innerHTML = ICON.rest;
    } else {
      el('rect', { class: 'be' + (f.kind === 'evc' ? ' bec' : ''), x: 12, y: -9, width: 18, height: 18, rx: 5 }, o.g); // 도심 충전소는 청록
      el('path', { class: 'be', d: BOLT, transform: 'translate(21 0)' }, o.g);
    }
    const t = o.nameEl = el('text', { class: 'nm', x: 34, y: 0.5 }, o.g);
    t.textContent = f.name;
    if (f.ev) el('tspan', { class: 'ev' + (f.ev.zero ? ' zero' : '') + (f.ev.dim || f.ev.known === false ? ' unk' : '') }, t).textContent = ' ' + f.ev.txt;
    if (f.dir) el('tspan', { class: 'dt' }, t).textContent = f.dir === 'up' ? ' (상행)' : ' (하행)';
  }
  // ---------- 📍 내 장소: 카카오에서 주소·장소 이름을 검색해 여러 곳 저장 (폰에 저장). 모든 지도에 분홍 핀, 넓은 지도(전국·수도권)는 확대하면 이름 ----------
  // 카카오 JavaScript 키: 카카오 개발자 사이트에 등록한 주소(GitHub Pages 등)에서만 동작해서 코드에 있어도 남이 못 씀
  const KAKAO_KEY = 'a918d69793bdf8e11438ac7045b4e1a9';
  const PL_KEY = 'map.places';
  const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let places = (() => { try { const a = JSON.parse(localStorage.getItem(PL_KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && isFinite(p.lat) && isFinite(p.lng)) : []; } catch { return []; } })();
  let plEl = null, pcEl = null, plRes = null, plMsg = '', plBusy = false, pcPlace = null;
  const plSave = () => { try { localStorage.setItem(PL_KEY, JSON.stringify(places)); } catch {} };
  // 처음부터 넣어 두는 장소: 폰마다 한 번만 넣음 (지우거나 이름을 바꿔도 다시 생기지 않음). rad = 📡 누르면 이 반경(km)으로
  const PL_SEED = [
    { id: 's-anyang', name: '안양역', addr: '경기 안양시 만안구 만안로 244', lat: 37.401857, lng: 126.922644, rad: 50 },
    { id: 's-jowon', name: '조원고', addr: '경기 수원시 장안구 수일로233번길 15', lat: 37.307028, lng: 127.015878 },
  ];
  (() => {
    let done = [];
    try { done = JSON.parse(localStorage.getItem(PL_KEY + '.seeded') || '[]'); } catch {}
    const add = PL_SEED.filter(s => !done.includes(s.id));
    if (!add.length) return;
    for (const s of add) if (!places.some(p => p.id === s.id)) places.push({ ...s });
    plSave();
    try { localStorage.setItem(PL_KEY + '.seeded', JSON.stringify(done.concat(add.map(s => s.id)))); } catch {}
  })();
  function placeSync() {
    labels = labels.filter(o => { if (o.place) { if (o.g) o.g.remove(); return false; } return true; });
    for (const p of places) for (const layer of LAYERS) {
      if (!inBox(layer, p.lat, p.lng, 0.05)) continue;
      const o = addLabel({ layer, x: px(p.lng), y: py(p.lat), cls: 'pl', pri: 22, minK: 0, tap: { pl: p }, make: makePlace });
      // 전국·수도권은 핀만, 이만큼 확대하면 이름까지. 나머지 지도는 처음부터 이름
      o.place = p; o.n = p.name; o.nameK = layer === 'korea' ? 2.5 : layer === 'sudo' ? 1.6 : 0;
      o.wn = 36 + tw(p.name) * 11.5; o.w = 20; o.h = 20;
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (W) layout();
  }
  function makePlace(o) {
    el('circle', { class: 'pd', r: 9 }, o.g); el('circle', { class: 'pi', r: 3.2 }, o.g);
    o.nameEl = el('text', { class: 'nm', x: 13, y: 0.5 }, o.g); o.nameEl.textContent = o.place.name;
    plSide(o);
  }
  // 이름을 핀 오른쪽(기본) 또는 왼쪽(오른쪽이 막혔을 때)에
  function plSide(o) {
    const t = o.nameEl; if (!t || t.sideL === !!o.nameL) return;
    t.sideL = !!o.nameL; t.setAttribute('x', o.nameL ? -13 : 13); t.style.textAnchor = o.nameL ? 'end' : 'start';
  }
  // 카카오 지도 SDK(검색 기능만)는 📍 검색을 처음 할 때 받음
  let kkP = null;
  function kkLoad() {
    // index.html의 오더 길찾기와 같은 SDK를 씀 (스크립트를 두 번 넣지 않게)
    if (window.kkSdk) return window.kkSdk();
    if (kkP) return kkP;
    kkP = new Promise((ok, no) => {
      const k = window.kakao;
      if (k && k.maps && k.maps.services) return ok(k.maps.services);
      const s = document.createElement('script');
      s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_KEY}&libraries=services&autoload=false`;
      s.onload = () => { try { window.kakao.maps.load(() => ok(window.kakao.maps.services)); } catch (e) { no(e); } };
      s.onerror = () => no(new Error('load'));
      document.head.appendChild(s);
      setTimeout(() => no(new Error('timeout')), 15000);
    });
    kkP.catch(() => { kkP = null; });
    return kkP;
  }
  // (1210-418) 설정 [지도 · 로드뷰]: 'kk' 카카오(처음) · 'nv' 네이버. 지도·로드뷰를 열 때마다 봄 (장소 찾기·주소는 늘 카카오)
  //   (1210-421) 처음 값: 지도 카카오 · 로드뷰 네이버 거리뷰 (사용자: 써 보니 그게 좋음)
  const mvDef = k => k === 'mv.rv' ? 'nv' : 'kk';
  const mvProv = k => { try { const v = localStorage.getItem(k); return v === 'nv' || v === 'kk' ? v : mvDef(k); } catch { return mvDef(k); } };
  // 네이버 지도 파일: 바로안내(busnav.js)와 같이 씀 → 한 번만 받음 (GL 지도 + 거리뷰)
  const NV_ID = '4uiplnsawv';
  const nvLoad = () => window.__nvP || (window.__nvP = new Promise((ok, no) => {
    window.navermap_authFailure = () => { window.__nvBad = true; };
    const s = document.createElement('script'); s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NV_ID}&submodules=gl,panorama`; s.onload = () => ok(); s.onerror = () => { window.__nvP = null; s.remove(); no(new Error('nv')); }; document.head.appendChild(s);
  }));
  // 파일이 온 뒤 f()가 참이 될 때까지 (거리뷰 부분은 따로 옴)
  const nvReady = (f, ms) => nvLoad().then(() => new Promise((ok, no) => {
    if (f()) return ok(); const t0 = Date.now(), t = setInterval(() => { if (f()) { clearInterval(t); ok(); } else if (window.__nvBad || Date.now() - t0 > ms) { clearInterval(t); no(new Error('nv')); } }, 100);
  }));
  // 주소 검색(도로명·지번) + 장소 이름 검색을 같이 해서 주소 결과를 먼저
  async function plSearch(q) {
    const sv = await kkLoad();
    const ask = f => new Promise(r => { try { f((d, st) => r(st === sv.Status.OK ? d : st === sv.Status.ZERO_RESULT ? [] : null)); } catch { r(null); } });
    // 두 검색을 같이 보내되, 12초 안에 답이 없으면 '검색이 안 돼요' (계속 '검색 중…'으로 남지 않게)
    let to = 0;
    const late = new Promise((_, no) => { to = setTimeout(() => no(new Error('timeout')), 12000); });
    const [a, b] = await Promise.race([Promise.all([ask(cb => new sv.Geocoder().addressSearch(q, cb, { size: 5 })), ask(cb => new sv.Places().keywordSearch(q, cb, { size: 15 }))]), late]).finally(() => clearTimeout(to));
    if (a == null && b == null) throw new Error('search');
    const out = [];
    for (const d of a || []) { const ra = d.road_address; out.push({ name: (ra && ra.building_name) || d.address_name, addr: ra ? ra.address_name : d.address_name, lat: +d.y, lng: +d.x }); }
    for (const d of b || []) out.push({ name: d.place_name, addr: d.road_address_name || d.address_name, lat: +d.y, lng: +d.x, cat: d.category_group_name || '' });
    // 주소 검색과 이름 검색에 같은 곳(이름·주소가 같음)이 둘 다 나오면 하나만
    const seen = new Set();
    return out.filter(r => { const k = r.name + '|' + r.addr; if (!isFinite(r.lat) || !isFinite(r.lng) || seen.has(k)) return false; seen.add(k); return true; });
  }
  // 🍽 맛집: 네이버 지도 즐겨찾기 공유 폴더. 링크를 그대로 열어서 네이버에서 고친 목록이 늘 최신으로 보임
  // (네이버가 프레임 안에 넣는 걸 막아서 지도 안에는 못 띄움)
  // 폰(안드로이드): naver.me 짧은 링크는 'Chrome / NAVER 중 열기' 창이 떠서, 폴더 주소를 네이버 지도 앱으로 바로 엶 (앱이 없으면 웹 목록)
  const MJ_URL = 'https://map.naver.com/p/favorite/sharedPlace/folder/8486d909a303456c82f5b713f0c738d7';
  // (1210-304) 폰: 네이버 지도 앱 주소(nmap://bookmark/share)로 바로. 예전엔 웹 주소를 넘겨서 앱이 안 받고 브라우저를 한 번 거쳐 갔음
  //   (네이버 웹 페이지가 앱을 열 때 쓰는 주소와 같은 모양 · 앱이 없으면 웹 목록)
  //   (1210-304) 장소명순으로: sortOrder=name (네이버 웹 목록이 주소에서 읽는 값 · 최신순 lastUseTime / 별명순 nickname / 장소명순 name / 거리순 distance)
  //   앱도 같은 값을 받는지는 모름 → 앱 주소와 웹 주소 둘 다에 붙임 (앱이 무시하면 예전처럼 최신순)
  const MJ_ID = MJ_URL.split('/').pop(), MJ_SORT = 'sortOrder=name', MJ_WEB = `https://pages.map.naver.com/save-pages/web/detail-list/${MJ_ID}?${MJ_SORT}`;
  function mjOpen() {
    if (andr) { location.href = `intent://bookmark/share?version=2&id=${MJ_ID}&appSchemeName=nmap&${MJ_SORT}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(MJ_WEB)};end`; return; }
    const a = document.createElement('a'); a.href = MJ_URL; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  }
  function plUi(ui) {
    plEl = ui.querySelector('.mv-pl'); pcEl = ui.querySelector('.mv-pc');
    const inp = plEl.querySelector('input');
    plEl.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const q = inp.value.trim(); if (!q || plBusy) return;
      inp.blur(); plBusy = true; plRes = null; plMsg = '검색 중…'; plRender();
      try { plRes = await plSearch(q); plMsg = plRes.length ? '' : `"${escH(q)}" 검색 결과가 없어요`; }
      catch { plRes = null; plMsg = 'ERR검색이 안 돼요. 인터넷 연결을 확인하거나 잠시 뒤 다시 해 보세요.<br><small>(계속 안 되면 카카오 개발자 사이트에 이 앱 주소가 등록됐는지 확인)</small>'; }
      plBusy = false; plRender();
    });
    inp.addEventListener('input', () => { if (!inp.value.trim() && (plRes || plMsg)) { plRes = null; plMsg = ''; plRender(); } });
    plEl.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.p === 'x') return plOpen(false);
      if (d.r != null) return plAdd(plRes[+d.r]);
      const p = places.find(q => q.id === (d.g || d.e || d.d)); if (!p) return;
      if (d.g) goPlace(p); else if (d.e) plRename(p); else if (d.d) plDel(p);
    });
    pcEl.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b || !pcPlace) return;
      const p = pcPlace, c = b.dataset.c;
      if (c === 'x') return plCard(null);
      if (c === 'del') return plDel(p);
      // 반경은 도구 화면에서만: 교통·날씨에서 누르면 도구 화면으로 바꾼 뒤
      if (c === 'rad') { plCard(null); if (!tool) setMode('tool'); radarSet(px(p.lng), py(p.lat), radar ? radar.km : p.rad || RAD_KM[0], p.name); }
    });
  }
  function plOpen(on) {
    if (!plEl) return;
    plEl.hidden = !on;
    const b = locEl && locEl.querySelector('[data-l="pl"]'); if (b) b.classList.toggle('on', on);
    if (on) { dsOpen(false); plCard(null); plRender(); if (!places.length) plEl.querySelector('input').focus(); }
    else plEl.querySelector('input').blur();
  }
  function plRender() {
    if (!plEl) return;
    let h = '';
    if (plMsg) h += `<div class="pl-msg${plMsg.startsWith('ERR') ? ' err' : ''}">${plMsg.replace(/^ERR/, '')}</div>`;
    // 전국 지도(서울·인천·수원~광주 구간) 밖은 흐리게 (넣어도 지도에 안 보이므로 못 넣음)
    if (plRes && plRes.length) h += `<div class="pl-sub">검색 결과 · 눌러서 추가</div>` + plRes.map((r, i) => { const out = !plIn(r); return `<div class="pl-row${out ? ' out' : ''}"><button class="pl-it" data-r="${i}"><b>${out ? '' : '＋ '}${escH(r.name)}</b><small>${out ? '<i>지도 범위 밖</i> · ' : r.cat ? `<i>${escH(r.cat)}</i> · ` : ''}${escH(r.addr)}</small></button></div>`; }).join('');
    h += `<div class="pl-sub">저장한 장소 ${places.length}곳${places.length ? ' · 누르면 지도에서 보기' : ''}</div>`;
    h += places.length ? places.map(p => `<div class="pl-row"><button class="pl-it" data-g="${p.id}"><b>📍 ${escH(p.name)}</b><small>${escH(p.addr)}</small></button><button class="pl-ic" data-e="${p.id}" aria-label="이름 바꾸기">✏️</button><button class="pl-ic" data-d="${p.id}" aria-label="지우기">🗑</button></div>`).join('')
      : `<div class="pl-msg">아직 저장한 장소가 없어요.<br>위에 주소나 장소 이름을 검색해서 추가하세요.</div>`;
    plEl.querySelector('.pl-bd').innerHTML = h;
  }
  const plIn = r => inBox('korea', r.lat, r.lng, 0);
  // 확인 창: 앱 안 팝업(index.html의 appAsk)으로. 없으면 휴대폰 기본 창
  const ask = o => window.appAsk ? window.appAsk(o) : Promise.resolve(o.input != null ? prompt(o.title, o.input) : confirm(o.title));
  async function plAdd(r) {
    if (!r) return;
    if (!plIn(r)) return toast('지도에 없는 곳이에요 (서울·인천·수원 ~ 광주 구간만)');
    let name = await ask({ icon: '📍', title: '지도에 보일 이름', input: r.name });
    if (name == null) return;
    name = name.trim().slice(0, 30) || r.name;
    const p = { id: 'p' + Date.now().toString(36), name, addr: r.addr, lat: +r.lat.toFixed(6), lng: +r.lng.toFixed(6) };
    places.push(p); plSave(); placeSync();
    plRes = null; plMsg = ''; plEl.querySelector('input').value = ''; plRender();
    toast(`📍 ${name} 추가했어요`);
  }
  async function plRename(p) {
    const name = await ask({ icon: '✏️', title: '이름 바꾸기', input: p.name });
    if (name == null || !name.trim()) return;
    p.name = name.trim().slice(0, 30); plSave(); placeSync(); plRender();
    if (pcPlace === p) plCard(p);
  }
  async function plDel(p) {
    if (!(await ask({ icon: '🗑️', danger: true, title: `"${p.name}"을(를) 지울까요?` }))) return;
    places = places.filter(q => q !== p); plSave(); placeSync(); plRender();
    if (pcPlace === p) plCard(null);
    toast(`📍 ${p.name} 지웠어요`);
  }
  // 그 장소가 들어가는 가장 작은 지도로 가서 가운데에 놓고 카드 보이기
  function goPlace(p) {
    const L = ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo'].find(n => inBox(n, p.lat, p.lng, 0)) || 'korea';
    if (!ensureLayer(L)) {
      if (ctx.needLayer) { toast(`${LNAME[L]} 지도 받는 중…`); ctx.needLayer(L).then(() => { if (ensureLayer(L)) goPlace(p); }, () => toast(`${LNAME[L]} 지도를 받지 못했어요`)); }
      return;
    }
    plOpen(false); stopFollow();
    if (L !== cur) show(L, false, 'keep');
    const x = px(p.lng), y = py(p.lat), k = Math.min(kMax(L), fits[L].k * (L === 'korea' ? 5 : L === 'sudo' ? 2.5 : 1.8));
    flyTo({ k, tx: W / 2 - x * k, ty: H / 2 - 20 - y * k }, 600, () => { autoSwitch(); plCard(p); });
  }
  // 핀을 눌렀을 때 카드: 이름·주소, 반경이 켜져 있으면 가운데에서 직선거리, 📡 여기 중심으로·🗑 지우기
  function plCard(p) {
    if (!pcEl) return;
    pcPlace = p || null; pcEl.classList.remove('sb', 'big'); sbC.n++; sbC.pl = null; // 🚇 역 카드였으면 그 표시도 지움 (늦게 온 역 정보가 덮어쓰지 않게)
    if (!p) { pcEl.hidden = true; return; }
    let dist = '';
    if (radar) { const d = geoKm(radar, { x: px(p.lng), y: py(p.lat) }), inside = d <= radar.km; dist = `<em class="${inside ? '' : 'out'}">📡 ${radar.name ? escH(radar.name) + '에서' : '반경 가운데에서'} 직선 ${fmtKm(d)}km · ${radar.km}km ${inside ? '안 ✅' : '밖 ❌'}</em>`; }
    pcEl.innerHTML = `<b>📍 ${escH(p.name)}</b><small>${escH(p.addr)}</small>${dist}<div class="pc-b"><button data-c="rad">📡 ${radar ? '여기를 가운데로' : `여기 중심 반경 ${p.rad || RAD_KM[0]}km`}</button><button data-c="del">🗑 지우기</button><button data-c="x" aria-label="닫기">✕</button></div>`;
    pcEl.hidden = false;
  }
  // 경로 위 CCTV 아이콘 (확대했을 때만, 누르면 아래 창에서 영상)
  let camsDone = false;
  function makeCam(o) {
    el('circle', { r: 8.5 }, o.g);
    el('path', { d: 'M-4.8 -3h5.6a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-5.6a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1zM2.4 -0.9l2.8 -1.9v5.6l-2.8 -1.9z' }, o.g);
    // 이름 자리(오른쪽/왼쪽)는 layout이 정해 둔 o.nmL을 따름
    o.nx = 12; o.nameEl = el('text', { x: o.nmL ? -o.nx : o.nx, y: 0.5, class: o.nmL ? 'l' : '' }, o.g); o.nameEl.textContent = o.cn;
  }
  function addCamLabels(list) {
    for (const c of list) for (const layer of LAYERS) {
      if (!inBox(layer, c.lat, c.lng, 0.05)) continue;
      const minK = CAM_K[layer] || 0;
      // 광주 시내(광주교통정보센터) CCTV = 지도에서는 제2순환도로 나들목 CCTV: 고속도로 CCTV보다 먼저 자리 잡음 (가까이 겹치면 순환도로 쪽이 제자리)
      // 즐겨찾기한 CCTV(c.fav)는 그보다 먼저 (pri 5): 내가 고른 곳은 이름까지 나오게. 광주 시내 CCTV(gj|)는 건물 그림에도 가리지 않음
      const ring = String(c.id).startsWith('gj|');
      const o = addLabel({ layer, x: px(c.lng), y: py(c.lat), cls: 'cam', pri: c.fav ? 5 : ring ? 4.5 : 4, minK, tap: { cam: c.id }, cn: c.n || '', make: makeCam });
      // o.fav는 ⭐즐겨찾기 화면 표시용이라 CCTV 즐겨찾기는 o.cfav
      o.ring = ring; o.cfav = !!c.fav;
      // 이름표: 아이콘이 나오는 배율보다 조금 더 확대하면 오른쪽에
      // 즐겨찾기한 CCTV는 처음 화면부터 이름까지
      o.nameK = c.fav ? 0 : minK ? Math.max(minK * 1.6, minK + 0.6) : 1.5; o.wn = (c.n || '').length * 10.5 + 24;
      o.w = 20; o.h = 20;
    }
    labels.sort((a, b) => b.pri - a.pri);
    if (W) layout();
  }
  // CCTV 아이콘을 지우고 새 목록으로 다시 (아직 한 번도 안 그렸으면 drawTraffic이 처음 그릴 때까지 둠)
  function camsRefresh() {
    if (!camsDone || !ctx.cams) return;
    const list = ctx.cams(); if (!list) return;
    labels = labels.filter(o => { if (o.cls === 'cam') { if (o.g) o.g.remove(); return false; } return true; });
    addCamLabels(list);
  }
  // 도심 급속 충전소 (서울·인천·수원·광주 지도만): 청록 ⚡ 네모. 더 확대하면 이름 + ⚡사용 가능/전체(받았을 때) 또는 ⚡급속 대수
  const EVC_LAYERS = ['seoul', 'incheon', 'suwon', 'gwangju'];
  const EVC_K = { seoul: 1.6, incheon: 1.3, suwon: 1.1, gwangju: 1.1 }; // 100kW 넘는 곳만이라 조금만 확대해도 나옴 (충전소가 많은 곳일수록 조금 더)
  let evcDone = false;
  function evcWn(o) {
    o.ev = ctx.evcText ? ctx.evcText(o.evc) : null;
    o.wn = (tw(o.evc.name) + (o.ev ? tw(' ' + o.ev.txt) : 0)) * 10.5 + 24;
    if (o.nameEl) evcDom(o);
  }
  function evcDom(o) {
    const k = o.evc.name + '|' + (o.ev ? o.ev.txt + (o.ev.zero ? 'z' : '') + (o.ev.known ? '' : 'u') : '');
    if (o.domKey === k) return; o.domKey = k; // 글자·색이 그대로면 다시 만들지 않음
    o.nameEl.textContent = o.evc.name;
    if (o.ev) el('tspan', { class: 'ev' + (o.ev.zero ? ' zero' : '') + (o.ev.known ? '' : ' unk') }, o.nameEl).textContent = ' ' + o.ev.txt;
  }
  function makeEvc(o) {
    el('rect', { class: 'ic', x: -8, y: -8, width: 16, height: 16, rx: 4 }, o.g); el('path', { d: BOLT }, o.g);
    // 이름 자리(오른쪽/왼쪽)는 layout이 정해 둔 o.nmL을 따름
    o.nx = 12; o.nameEl = el('text', { class: 'nm' + (o.nmL ? ' l' : ''), x: o.nmL ? -o.nx : o.nx, y: 0.5 }, o.g); o.domKey = null; evcDom(o);
  }
  function addEvcLabels(list) {
    for (const s of list) for (const layer of EVC_LAYERS) {
      if (!inBox(layer, s.lat, s.lng, 0)) continue;
      const minK = EVC_K[layer];
      const o = addLabel({ layer, x: px(s.lng), y: py(s.lat), cls: 'evc' + (s.cau ? ' cau' : ''), pri: 3.5, minK, tap: { evc: s.id }, make: makeEvc });
      o.evc = s; o.nameK = minK * 1.5; o.w = 20; o.h = 20; evcWn(o);
    }
    labels.sort((a, b) => b.pri - a.pri);
    favMark();
    if (W) layout();
  }
  // ---------- 내 위치: 지도를 보는 동안만 GPS를 받고, 지금 보는 지도 지역 안에 있을 때만 파란 점 ----------
  // 위치는 화면에 점을 찍는 데만 쓰고 어디에도 보내거나 저장하지 않음
  let meG = null, meAcc = null, me = null, watchId = null, toastT = 0, meAt = 0, watchAt = 0;
  const ringsCache = {};
  // 지역 경계(map-data의 'M x y l dx dy … z' 경로)를 점 목록으로
  const parseRings = d => {
    const rs = []; let r = null, x = 0, y = 0, mode = '', buf = [];
    for (const t of d.match(/[MlzZ]|-?\d*\.?\d+/g) || []) {
      if (t === 'M' || t === 'l') { mode = t; buf = []; continue; }
      if (t === 'z' || t === 'Z') continue;
      buf.push(+t); if (buf.length < 2) continue;
      const [a, b] = buf; buf = [];
      if (mode === 'M') { x = a; y = b; r = [[x, y]]; rs.push(r); mode = 'l'; } else { x += a; y += b; r.push([x, y]); }
    }
    return rs;
  };
  // 이 지도의 주요 지역 안인지: 서울 지도는 서울 25개 구, 수도권은 서울·인천·경기 25개 시, 광주는 광주와 맞닿은 시·군, 전국은 전국
  // 점(지도 좌표)이 경계 고리들 안인지
  const inRings = (rings, x, y) => {
    let c = false;
    for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  function inRegion(layer, lat, lng) {
    if (!D[layer]) return false;
    // 전국은 국내 어디든 (전국 지도 자료는 작은 구·섬을 줄여 빼서 경계로 판단하면 서울 도심 등이 빠짐)
    if (layer === 'korea') return lat >= 33 && lat <= 38.7 && lng >= 124.5 && lng <= 131;
    if (!ringsCache[layer]) ringsCache[layer] = D[layer].regions.filter(r => !r.n.startsWith('~')).map(r => parseRings(r.d));
    const x = px(lng), y = py(lat);
    return ringsCache[layer].some(rings => {
      let c = false;
      for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[i], b = ring[j];
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
      }
      return c;
    });
  }
  function drawMe() {
    if (!meG) return;
    const key = me && `${cur}|${me.lat}|${me.lng}`;
    if (me && drawMe.key !== key) { drawMe.key = key; drawMe.inside = inRegion(cur, me.lat, me.lng); } // 위치·지도가 바뀔 때만 다시 판단
    if (!me || !drawMe.inside) { meG.style.display = 'none'; return; }
    meG.style.display = '';
    meG.setAttribute('transform', `translate(${(px(me.lng) * cam.k + cam.tx).toFixed(1)} ${(py(me.lat) * cam.k + cam.ty).toFixed(1)})`);
    meAcc.setAttribute('r', Math.min(400, me.acc / 1000 * cam.k).toFixed(1)); // 정확도 범위 (km 좌표 × 배율)
  }
  // 누른 곳이 파란 점·'내 위치' 이름표 근처면 점까지 거리(px, 0보다 큼), 아니면 0
  // 손가락으로 누르기 쉽게 점 둘레 넉넉히 (좌우 28px, 위로 이름표까지 38px, 아래 18px)
  function meTap(p) {
    if (!me || !meG || meG.style.display === 'none') return 0;
    const dx = p.x - (px(me.lng) * cam.k + cam.tx), dy = p.y - (py(me.lat) * cam.k + cam.ty);
    if (Math.abs(dx) > 28 || dy < -38 || dy > 18) return 0;
    return Math.max(0.1, Math.hypot(dx, dy));
  }
  function toast(msg) {
    const t = root && root.querySelector('.mv-toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
  }
  const GEO = { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 };
  // (1210-383) 기억한 내 위치가 지금 것인가: 위치를 받는 중이면 받기 시작한 뒤에 온 것, 아니면 20초 안 것만. 예전: 지도를 떠난 뒤의 옛 자리를 맛집 · 로또 · 길찾기가 그대로 썼음
  const meOk = () => !!me && (Date.now() - meAt < 20000 || watchId != null && meAt >= watchAt);
  const setMe = p => { meAt = Date.now();
    me = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 0, t: p.timestamp || Date.now() }; drawMe(); kkMe();
    if (lm.el && !lm.el.hidden) lmMeUpdate(); // 노선도를 보고 있으면 📍도
    autoDir(p); if (follow) followGo(false);
  };
  function locStart() {
    if (!navigator.geolocation || watchId != null) return;
    watchAt = Date.now();
    watchId = navigator.geolocation.watchPosition(setMe, e => { if (e.code === 1) { locStop(); stopFollow(); } }, GEO); // 거절하면 그만 받음
  }
  // ---------- 하행/상행: 손으로 고르거나(manual), 사고·정체 화면에서 고르거나(ext), 달리는 방향으로 자동(auto) ----------
  function setDir(d, how) {
    if (how !== 'auto' && how !== 'sync') manualAt = Date.now(); // 손으로 고르면 10분 동안 자동으로 안 바꿈
    if (d === dir) return;
    dir = d;
    if (dirEl) dirEl.querySelectorAll('[data-d]').forEach(x => x.classList.toggle('on', x.dataset.d === d));
    if (facSel && facSel !== 'fav') facSync(); // '이 방향에 없어요' 안내도 새 방향으로
    drawTraffic(); if (W) layout(); // 휴게소·졸음쉼터도 그 방향 것으로
    if (how === 'manual' || how === 'auto') { if (ctx.onDir) ctx.onDir(d); } // 사고·정체 화면도 같은 방향으로
    if (follow) followGo(true); // 내 위치를 둘 높이가 바뀜
  }
  // 모든 경로가 수도권 ↔ 광주라서, 광주까지 거리가 줄면 하행·늘면 상행.
  // 시속 30km 이상일 때만 세고, 1km씩 두 번 연달아 같은 쪽으로 바뀌어야 (모두 2km) 바꿈 (휴게소·신호 대기·순환도로 옆걸음은 무시)
  const GJ = [35.1595, 126.8526];
  const kmBetween = (a, b, c, d) => Math.hypot((a - c) * 111, (b - d) * 111 * Math.cos(a * Math.PI / 180));
  let trk = null, lastFix = null;
  function autoDir(p) {
    if (!ctx.traffic || !me || me.acc > 150) return;
    const t = p.timestamp || Date.now(), prev = lastFix; lastFix = { lat: me.lat, lng: me.lng, t };
    let v = p.coords.speed; // m/s (휴대폰이 안 주면 앞 위치로 계산)
    if ((v == null || isNaN(v)) && prev && t - prev.t > 500) v = kmBetween(me.lat, me.lng, prev.lat, prev.lng) * 1000 / ((t - prev.t) / 1000);
    if (prev && t - prev.t > 5 * 60000) trk = null; // 오래 끊겼으면 처음부터
    if (!(v >= 30 / 3.6)) return;
    const g = kmBetween(me.lat, me.lng, GJ[0], GJ[1]);
    if (!trk) { trk = { g, want: null, n: 0 }; return; }
    const dd = g - trk.g; if (Math.abs(dd) < 1) return;
    const want = dd < 0 ? 'down' : 'up';
    trk = { g, want, n: trk.want === want ? trk.n + 1 : 1 };
    if (trk.n >= 2 && want !== dir && Date.now() - manualAt > 10 * 60000) {
      setDir(want, 'auto'); toast(`달리는 방향에 맞춰 ${want === 'down' ? '하행' : '상행'}으로 바꿨어요`);
    }
  }
  // ---------- 따라가기: 내 위치를 중심으로 화면 폭 약 20km, 가는 쪽(하행=아래, 상행=위)이 더 보이게 ----------
  function layerFor() {
    const inR = n => LAYERS.includes(n) && inRegion(n, me.lat, me.lng);
    if (cur === 'korea') return inR('gwangju') ? 'gwangju' : 'korea'; // 전국 → 광주 범위에 들어서면 광주
    if (inR(cur)) return cur; // 수도권에서 서울로 들어가도 수도권 그대로
    return inR('sudo') ? 'sudo' : inR('gwangju') ? 'gwangju' : 'korea'; // 서울·인천·수원 → 수도권, 수도권·광주 → 전국
  }
  function followGo(first) {
    if (!follow || !me || !W || kk.on) return; // 카카오 지도를 보는 동안은 그쪽에서 따라감
    const want = layerFor();
    if (want !== cur) { show(want, false); toast(`${LNAME[want]} 지도로 바꿨어요`); first = true; }
    const f = fits[cur]; if (!f) return;
    const k = Math.max(f.lo, Math.min(kMax(cur), followK || W / 20)); followK = k;
    const t = { k, tx: W / 2 - px(me.lng) * k, ty: H * (dir === 'down' ? 0.36 : 0.64) - py(me.lat) * k };
    if (!first && Math.abs(t.tx - cam.tx) + Math.abs(t.ty - cam.ty) < 10) return; // 10px 넘게 벗어났을 때만 옮김 (휴대폰 부담 줄이기)
    flyTo(t, first ? 450 : 700);
  }
  function followZoom(f) { if (f > 1 && kkAtMax(followK || cam.k)) return kkAsk(W / 2, H / 2); followK = (followK || cam.k) * f; followGo(true); kkHint(followK); }
  function followBtn() { const b = locEl && locEl.querySelector('[data-l="follow"]'); if (b) { b.classList.toggle('on', follow || followPaused); b.querySelector('span').textContent = followPaused ? '⏸ 잠시 멈춤' : follow ? '따라가는 중' : '따라가기'; } }
  // 따라가기 중에 지도를 끌면 끄지 않고 잠시 멈춤 → 5초 동안 아무 동작이 없으면 다시 내 위치로 따라감
  // (멈춘 동안 follow는 false라서 확대·축소·끌기는 보통 지도처럼. 화면 켜 두기는 그대로)
  const FOLLOW_IDLE = 5000;
  function pauseFollow() {
    if (!follow) return;
    follow = false; followPaused = true; followBtn(); bumpFollow();
  }
  // 동작이 있을 때마다 5초를 처음부터 다시 셈 (손가락이 닿아 있는 동안은 기다림)
  function bumpFollow() {
    if (!followPaused) return;
    clearTimeout(followPauseT);
    followPauseT = setTimeout(() => { if (touching) bumpFollow(); else resumeFollow(); }, FOLLOW_IDLE);
  }
  function resumeFollow() {
    if (!followPaused) return;
    clearTimeout(followPauseT); followPaused = false; follow = true; followBtn(); wakeSync();
    if (me) followGo(true);
  }
  // 따라가기를 켠 동안은 휴대폰 화면이 꺼지지 않게 (지도를 떠나거나 앱을 내리면 풀림, 돌아오면 다시 잡음)
  // wakePending: 요청을 보내고 답을 기다리는 중 (그동안은 또 보내지 않음). wakeAsk: 방금 따라가기를 켜서 결과를 알려 줘야 함
  let wake = null, wakePending = false, wakeAsk = false, mapShown = true;
  const wakeWant = () => (follow || followPaused || rt.fol) && mapShown && !document.hidden; // 🚶 따라가기 중에도 화면 켜 둠
  function wakeSync() {
    const want = wakeWant();
    if (want && !wake && !wakePending && navigator.wakeLock) {
      wakePending = true;
      navigator.wakeLock.request('screen').then(w => {
        wakePending = false;
        // 답이 오는 사이에 따라가기를 껐거나 지도를 떠났거나 앱을 내렸으면 바로 풂. 다시 필요해졌으면 한 번 더 맞춤
        //   (1210-281) 위 want와 같은 조건으로 봄: 예전엔 여기서 🚶 도보 따라가기(rt.fol)를 빠뜨려서, 앱(화면 켜 두기 허용)에서
        //   잡자마자 풀고 다시 잡기를 끝없이 되풀이 → 화면이 안 열리고 멈췄음
        if (!wakeWant() || wake) { w.release().catch(() => {}); if (!wake) wakeSync(); return; }
        wake = w; w.addEventListener('release', () => { if (wake === w) wake = null; });
        if (wakeAsk) { wakeAsk = false; toast('따라가기 켬 · 화면이 꺼지지 않아요'); } // 실제로 잡힌 뒤에만 안내 (바로 앞의 '따라가기를 켰어요'를 대신함)
      }, () => {
        // 배터리 절약 모드 등으로 휴대폰이 거절함: 다시 조르지 않고(따라가기를 새로 켜거나 화면에 돌아올 때만 다시 시도) 사실대로 알림
        wakePending = false;
        try { window.hjErrLog && window.hjErrLog('지도 화면 켜 두기를 휴대폰이 거절함'); } catch {} // (1210-281) 기타 기록
        if (wakeAsk) { wakeAsk = false; toast('화면 켜 두기는 휴대폰이 허용하지 않았어요'); }
      });
    } else if (!want && wake) { const w = wake; wake = null; w.release().catch(() => {}); }
  }
  document.addEventListener('visibilitychange', wakeSync);
  function stopFollow(msg) { if (!follow && !followPaused) return; follow = false; followPaused = false; clearTimeout(followPauseT); wakeAsk = false; followBtn(); wakeSync(); if (msg) toast('따라가기를 껐어요'); }
  function toggleFollow() {
    if (followPaused) return resumeFollow(); // 잠시 멈춤: 5초 기다리지 않고 바로 다시 따라가기
    if (follow) return stopFollow(true);
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 쓸 수 없어요');
    follow = true; followK = W / 20; followBtn(); locStart(); toast('따라가기를 켰어요'); wakeAsk = true; wakeSync();
    if (me) return followGo(true);
    navigator.geolocation.getCurrentPosition(setMe, e => { stopFollow(); toast(e.code === 1 ? '위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '위치를 찾지 못했어요'); }, GEO);
  }
  function locStop() { if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } }
  // 📤 위치 보내기 (도구 화면): 지금 위치를 새로 한 번 받아(30초 안 것은 그대로) 지도에 내 위치를 보여 주고 앱에 넘김
  //   넘기는 것: 위도·경도·정확도, 달리는 중이면 속도(m/s)·진행 방향(북쪽 0°, 시계 방향)
  function sendMe() {
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 쓸 수 없어요');
    toast('내 위치 찾는 중…');
    navigator.geolocation.getCurrentPosition(p => {
      // ◎ 내 위치와 같이: 내 위치가 있는 지역 지도로 바꿔 그 자리로
      setMe(p); goMe(null, true);
      const c = p.coords;
      ctx.onSendMe({ lat: c.latitude, lng: c.longitude, acc: c.accuracy || 0, speed: c.speed, heading: c.heading, dir, t: p.timestamp || Date.now() });
    }, e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '위치를 찾지 못했어요'), { enableHighAccuracy: true, maximumAge: 30000, timeout: 20000 });
  }
  // ◎ 버튼: 서울 안 → 서울, 수도권 → 수도권, 광주 일대 → 광주, 그 밖 → 전국 지도로 바꾸고 내 위치로
  // after(layer): 지도를 옮긴 뒤 할 일 (날씨 화면의 내 위치 → 가까운 날씨 창)
  // region: 전국 지도를 보고 있어도 내 위치에 맞는 지역 지도로 (교통 버튼)
  function goMe(after, region) {
    const go = () => {
      // 전국 지도를 보고 있으면 전국 지도 그대로 (내 위치로만 이동)
      const layer = cur === 'korea' && !region ? 'korea' : ['seoul', 'incheon', 'suwon', 'sudo', 'gwangju'].find(n => inRegion(n, me.lat, me.lng)) || 'korea';
      if (!W) return;
      if (layer !== cur) show(layer, false);
      const k = fits[layer].k * ({ seoul: 1.6, incheon: 1.6, suwon: 1.3, sudo: 2.4, gwangju: 1.6, korea: 3 }[layer]);
      flyTo({ k: Math.max(k, layer === cur ? cam.k : 0), tx: W / 2 - px(me.lng) * Math.max(k, cam.k), ty: H / 2 - py(me.lat) * Math.max(k, cam.k) });
      if (after) after(layer);
    };
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 쓸 수 없어요');
    // 따라가기 중이면 따라가기 화면으로 바로
    if (follow && me) { followGo(true); if (after) after(cur); return; }
    if (me) { go(); locStart(); return; }
    toast('내 위치 찾는 중…');
    navigator.geolocation.getCurrentPosition(p => { setMe(p); go(); locStart(); },
      e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '위치를 찾지 못했어요'), GEO);
  }
  // 누른 자리의 CCTV 아이콘(우선) 또는 IC·JC (점과 이름 둘레를 넉넉히)
  function tapTarget(p) {
    let best = null, bd = Infinity;
    for (const o of labels) {
      if (!o.vis || !o.tap) continue;
      const sx = o.x * cam.k + cam.tx + (o.dx || 0), sy = o.y * cam.k + cam.ty + (o.dy || 0);
      let d;
      if (o.tap.wx) { const cy = sy + (o.oy || 0); if (Math.abs(p.x - sx) > o.w * LS / 2 + 6 || Math.abs(p.y - cy) > o.h * LS / 2 + 6) continue; d = 50; }
      else if (o.tap.inc) { d = Math.hypot(p.x - sx, p.y - sy); if (d > 26 * LS) continue; d -= 40 * LS; } // 사고 마크가 CCTV·IC보다 먼저 눌림
      else if (o.tap.cam) { d = Math.hypot(p.x - sx, p.y - sy); if (d > 22 * LS) continue; }
      else if (o.tap.dd || o.tap.lm) { const B = o.tap.dd ? DD_BOX : o.bx; if (p.x < sx + B.x0 * LS || p.x > sx + B.x1 * LS || p.y < sy + B.y0 * LS || p.y > sy + B.y1 * LS) continue; d = 60; }
      // 📍 이름이 왼쪽에 붙은 내 장소는 왼쪽으로 누르는 자리
      else if (o.nameL) { if (p.x > sx + 14 * LS || p.x < sx - (o.w - 6) * LS || Math.abs(p.y - sy) > 14 * LS) continue; d = 100 + Math.abs(p.x - sx); }
      else { if (p.x < sx - 14 * LS || p.x > sx + (o.w + 4) * LS || Math.abs(p.y - sy) > 14 * LS) continue; d = 100 + Math.abs(p.x - sx); }
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  // 지도 층을 처음 필요할 때 그림 (자료가 아직 없으면 false). 이름표(시·구 이름)도 이때 만듦
  function ensureLayer(name) {
    if (layers[name]) return true;
    if (!D[name] || !world) return false;
    const g = layers[name] = buildLayer(name);
    if (name !== cur) g.style.display = 'none';
    world.insertBefore(g, name === 'korea' ? world.firstChild : trafG); // 전국 지도는 맨 아래: 다른 지도로 날아갈 때 바닥에 깔림. 정체 선·이름표는 늘 위
    if (name === 'sudo') korSuwon();
    const n0 = labels.length;
    regionLabels(name);
    if (name !== cur) for (const o of labels.slice(n0)) { o.vis = false; if (o.g) { o.g.classList.add('off'); o.offSet = true; } }
    labels.sort((a, b) => b.pri - a.pri);
    return true;
  }
  // 한가할 때 아직 안 그린 지도(자료가 온 것)를 하나씩 그려 둠 → 나중에 바꿀 때 바로 보임. 움직이는 중에는 미룸
  function idleBuild() {
    clearTimeout(idleBuild.t);
    idleBuild.t = setTimeout(() => (window.requestIdleCallback || (f => f()))(() => {
      if (anim) return idleBuild();
      const n = ['korea', ...LAYERS].find(x => D[x] && !layers[x]); if (!n) return; // 전국 먼저 (날아갈 때 바닥에 깔 지도)
      ensureLayer(n); idleBuild();
    }, { timeout: 3000 }), 800);
  }
  // 전국 지도에 수원시 칠하기: 수도권 지도 자료가 전국보다 늦게 와도 그 뒤에 더함
  function korSuwon() {
    const land = layers.korea && layers.korea.querySelector('.land'), sw = D.sudo && D.sudo.regions.find(r => r.n === '수원시');
    if (!land || !sw || land.querySelector('.rg.suwon')) return;
    const p = el('path', { d: sw.d, class: 'rg suwon' }, land); p.dataset.n = '수원시';
    if (geo.korea) geo.korea.push({ el: p, d0: sw.d, closed: true, rings: null });
  }
  function buildLayer(name) {
    const L = D[name], g = el('g', { class: 'lyr lyr-' + name });
    const land = el('g', { class: 'land' }, g);
    const sorted = L.regions.slice().sort((a, b) => (a.n.startsWith('~') ? 0 : 1) - (b.n.startsWith('~') ? 0 : 1));
    for (const r of sorted) {
      const nb = r.n.startsWith('~');
      const cls = nb ? 'nb' : name === 'korea' && r.n === '서울특별시' ? 'rg seoul' : name === 'korea' && r.n === '광주광역시' ? 'rg gj' : name === 'korea' && r.n === '인천광역시' ? 'rg incheon' : name === 'sudo' && r.n === '서울특별시' ? 'rg seoul' : name === 'sudo' && r.n === '인천광역시' ? 'rg incheon' : name === 'sudo' && r.n === '수원시' ? 'rg suwon' : name === 'gwangju' && !GJ_GU.has(r.n) ? 'rg county' : 'rg t' + (hash(r.n) % 5);
      const p = el('path', { d: r.d, class: cls }, land); p.dataset.n = r.n;
    }
    // 전국 지도에는 시·도 경계만 있어서 수원시는 수도권 지도 자료의 경계를 가져와 경기도 위에 칠함 (좌표 기준이 같음)
    if (name === 'korea' && D.sudo) { const sw = D.sudo.regions.find(r => r.n === '수원시'); if (sw) { const p = el('path', { d: sw.d, class: 'rg suwon' }, land); p.dataset.n = '수원시'; } }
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
  // make가 있는 이름표(CCTV·휴게소·IC, 수천 개)는 처음 보여야 할 때 SVG를 만들고, 다른 지도로 바꾸면 지움 (휴대폰 메모리·지도 여는 시간 줄이기)
  function addLabel(o) { labels.push(o); if (!o.make) o.g = el('g', { class: 'lbl ' + o.cls }, labelG); return o; }
  function ensureG(o) {
    if (o.g) return;
    o.g = el('g', { class: 'lbl ' + o.cls }, labelG); o.make(o); o.offSet = false;
    if (o.lm) labelG.insertBefore(o.g, labelG.firstChild); // 랜드마크 건물은 맨 아래층: 시·구 이름이 겹쳐도 글자가 위에 보임
    if (o.nameEl) o.nameEl.style.display = o.named ? '' : 'none';
  }
  function dropG(o) { if (!o.g || !o.make) return; o.g.remove(); o.g = null; o.nameEl = null; o.offSet = undefined; }
  // 이름표 자리를 직접 정한 곳 (섬이 많은 인천은 본토 쪽, 서울은 한강 위 중앙)
  const AT = { sudo: { '인천광역시': [37.455, 126.700], '서울특별시': [37.585, 126.985], '화성시': [37.160, 126.900], '군포시': [37.322, 126.918], '의왕시': [37.352, 127.000] } };
  // 바뀐 시·도 이름 (경계 자료 이름 → 지금 이름)
  const PROV_NOW = { '전라남도': '전남광주통합특별시' };
  // 시·구 이름표: 그 지도 층을 그릴 때 만듦 (ensureLayer)
  function regionLabels(name) {
    // 서울·광주 지도: 주요 지역과 맞닿은 주변 시·군 이름만
    const touches = new Set(D[name].borders.map(b => b.p.split('|')).filter(p => p.some(x => !x.startsWith('~'))).flat().filter(x => x.startsWith('~')));
    for (const r0 of D[name].regions) {
      if (name === 'korea') { // 전국: 도 이름만 (특별시·광역시는 아래 도시 점으로)
        if (/(특별시|광역시|특별자치시)$/.test(r0.n)) continue;
        const o = addLabel({ layer: name, x: r0.x, y: r0.y, cls: 'prov', pri: 7, minK: 0, always: true });
        o.rd0 = r0.d; // 도 경계 (이름표가 비켜날 때 자기 도 밖으로 나가지 않게)
        // 지도 경계 자료는 예전 이름 그대로라 보이는 이름만 바꿈 (2026.7.1 광주·전남 통합)
        const nm = PROV_NOW[r0.n] || r0.n;
        el('text', {}, o.g).textContent = nm; o.w = nm.length * 22 + 6; o.h = 24;
        continue;
      }
      const at = AT[name] && AT[name][r0.n], r = at ? { ...r0, x: px(at[1]), y: py(at[0]) } : r0;
      const nb = r.n.startsWith('~');
      if (nb && name === 'sudo') continue; // 수도권 지도에서는 주변 시·군 이름 생략
      if (nb && !touches.has(r.n)) continue; // 서울·광주 지도: 맞닿은 시·군만
      const cls = nb ? 'nbl' : GU_MAP.has(name) || (name === 'gwangju' && GJ_GU.has(r.n)) ? 'gu' : r.n === '서울특별시' ? 'big' : r.n === '인천광역시' ? 'inch' : 'city';
      const tiny = cls === 'city' && r.a < 100; // 과천·군포·의왕·구리·광명·오산 같은 작은 시
      const o = addLabel({ layer: name, x: r.x, y: r.y, cls: cls + (tiny ? ' tiny' : ''), pri: nb ? 1 : cls === 'big' || cls === 'inch' ? 10 : 7 + Math.min(2, r.a / 300), minK: 0, always: !nb, n: r.n, sf: tiny ? 10.5 / 13.5 : null });
      el('text', {}, o.g).textContent = nb || name === 'seoul' ? short(r.n) : r.n === '서울특별시' || r.n === '인천광역시' ? r.n : r.n;
      o.w = (o.g.firstChild.textContent.length * (cls === 'big' || cls === 'inch' ? 17 : cls === 'city' ? 13.5 : cls === 'gu' ? 13 : 11)) + 6; o.h = cls === 'big' || cls === 'inch' ? 22 : 18;
      if (name === 'seoul' && cls === 'nbl') { const len = Math.hypot(o.x, o.y) || 1, R = Math.min(len, 17); o.x = o.x / len * R; o.y = o.y / len * R; } // 서울 지도: 주변 시 이름은 서울 둘레에 오도록 서울 쪽으로 당김
    }
    // 전국: 경로 옆 주요 도시 (서울·광주는 강조)
    if (name === 'korea') for (const [n, lat, lng] of KCITY) {
      const o = addLabel({ layer: 'korea', x: px(lng), y: py(lat), cls: 'kcity' + (n === '서울' || n === '광주' ? ' end' : ''), pri: 9, minK: KFAR.has(n) ? 0 : K_FAR, n });
      // 아산은 천안 바로 왼쪽이라 이름을 점 왼쪽에 (오른쪽에 두면 천안 이름과 겹쳐 숨음)
      const L = KCITY_L.has(n);
      el('circle', { r: n === '서울' || n === '광주' ? 4.6 : 3.4 }, o.g); el('text', L ? { x: -7, y: 0.5, style: 'text-anchor:end' } : { x: 7, y: 0.5 }, o.g).textContent = n;
      o.w = n.length * 12 + 12; o.h = 16; o.ox = (o.w / 2 - 5) * (L ? -1 : 1);
    }
    // 전국: 도드람 건물 (점·점선은 지도 그림, 건물은 그 위에 얹은 HTML: 메인 화면과 같은 돼지 움직임·말풍선)
    if (name === 'korea' && ctx.dd && !ddLbl) {
      const o = ddLbl = addLabel({ layer: 'korea', x: px(DD_AT[1]), y: py(DD_AT[0]), cls: 'ddp', pri: 30, minK: 0, dd: true, tap: { dd: true } });
      el('path', { d: 'M0 0 L44 26' }, o.g); el('circle', { class: 'halo', r: 8 }, o.g); el('circle', { class: 'dot', r: 4 }, o.g);
      ddWrap = document.createElement('div'); ddWrap.className = 'mv-ddw'; ddWrap.style.display = 'none';
      ddWrap.append(ctx.dd.make()); svg.after(ddWrap);
    }
  }
  // ---------- 랜드마크 입체 건물 그림 (도드람처럼 비스듬히 본 상자: 오른쪽 면·왼쪽 면·지붕). 기준점(0,0) = 건물 앞 모서리 바닥 ----------
  const lmPoly = (g, fill, ...p) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += p[i].toFixed(1) + ',' + p[i + 1].toFixed(1) + ' '; return el('polygon', { points: s, fill }, g); };
  const lmPath = (g, d, stroke, sw, extra) => el('path', { d, stroke, 'stroke-width': sw, fill: 'none', ...extra }, g);
  function lmBox(g, x, y, a, b, h, R, L, T) { // a = 오른쪽 면 폭, b = 왼쪽 면 폭, h = 높이
    lmPoly(g, R, x, y, x + a, y - a / 2, x + a, y - a / 2 - h, x, y - h);
    lmPoly(g, L, x, y, x - b, y - b / 2, x - b, y - b / 2 - h, x, y - h);
    if (T) lmPoly(g, T, x, y - h, x + a, y - a / 2 - h, x + a - b, y - a / 2 - b / 2 - h, x - b, y - b / 2 - h);
  }
  // 창문 줄: 오른쪽 면(r)·왼쪽 면(l)에 바닥에서 ts 높이마다 한 줄씩
  const lmRows = (x, a, b, ts) => ts.map(t => `M${x + 3} ${-1.5 - t}L${x + a - 3} ${-a / 2 + 1.5 - t}M${x - 3} ${-1.5 - t}L${x - b + 3} ${-b / 2 + 1.5 - t}`).join('');
  const LM_DRAW = {
    car: g => { // 중고차 빌딩: 흰 건물 + 주황 띠 + 파란 유리창 + 앞에 빨간 차
      const x = -3, a = 28, b = 22, h = 44;
      lmBox(g, x, 0, a, b, h, '#e9edf2', '#c3cad3', '#f5f7fa');
      lmPoly(g, '#EF9F27', x, 7 - h, x + a, 7 - a / 2 - h, x + a, -a / 2 - h, x, -h); lmPoly(g, '#BA7517', x, 7 - h, x - b, 7 - b / 2 - h, x - b, -b / 2 - h, x, -h);
      lmPath(g, lmRows(x, a, b, [11, 20, 29]), '#85B7EB', 3);
      el('rect', { x: x + 6, y: -7, width: 18, height: 7, rx: 2.5, fill: '#E24B4A' }, g);
      el('circle', { cx: x + 10, cy: 0.5, r: 2.2, fill: '#222' }, g); el('circle', { cx: x + 20, cy: 0.5, r: 2.2, fill: '#222' }, g);
    },
    wh: g => { // 물류창고: 낮고 넓은 회색 창고 + 셔터 + 앞에 파란 트럭
      const x = -2, a = 36, b = 24, h = 18;
      lmBox(g, x, 0, a, b, h, '#d3d1c7', '#a8a69e', '#e8e6df');
      for (const t of [0.12, 0.42, 0.72]) { const x0 = x + a * t, y0 = -a * t / 2; lmPoly(g, '#5F5E5A', x0, y0 - 1, x0 + 7, y0 - 4.5, x0 + 7, y0 - 14.5, x0, y0 - 11); }
      el('rect', { x: -32, y: -8, width: 16, height: 8, rx: 1.5, fill: '#378ADD' }, g); el('rect', { x: -16, y: -6, width: 6, height: 6, rx: 1.5, fill: '#185FA5' }, g);
      el('circle', { cx: -28, cy: 0.5, r: 2.2, fill: '#222' }, g); el('circle', { cx: -14, cy: 0.5, r: 2.2, fill: '#222' }, g);
    },
    port: g => { // 수출단지: 빨강·파랑 컨테이너 두 단 + 노란 크레인
      const x = -8, a = 32, b = 12;
      lmBox(g, x, 0, a, b, 11, '#E24B4A', '#A32D2D', '#F09595'); lmBox(g, x, -11, a, b, 11, '#378ADD', '#185FA5', '#85B7EB');
      lmPath(g, [8, 16, 24].map(t => `M${x + t} ${-t / 2 - 1.5}V${-t / 2 - 9.5}M${x + t} ${-t / 2 - 12.5}V${-t / 2 - 20.5}`).join(''), '#fff', 1, { opacity: 0.45 });
      lmPath(g, 'M29 0V-52M4 -50H35', '#FAC775', 2.5); lmPath(g, 'M12 -50V-36', '#FAC775', 1.2);
    },
    hosp: g => { // 병원: 흰 건물 + 초록 십자
      const x = -2, a = 24, b = 20, h = 40, cx = x + 12, cy = -26;
      lmBox(g, x, 0, a, b, h, '#f2f4f7', '#c9ced6', '#ffffff');
      lmPoly(g, '#1D9E75', cx - 2, cy - 5, cx + 2, cy - 7, cx + 2, cy + 5, cx - 2, cy + 7); lmPoly(g, '#1D9E75', cx - 7, cy + 1.5, cx + 7, cy - 5.5, cx + 7, cy - 1.5, cx - 7, cy + 5.5);
      lmPath(g, [10, 20, 30].map(t => `M${x - 3} ${-1.5 - t}L${x - b + 3} ${-b / 2 + 1.5 - t}`).join(''), '#85B7EB', 3);
    },
    stn: g => {
      // 역: 낮고 넓은 역사 + 위에 1호선 파란 띠 + 유리창 두 줄 + 시계, 앞에 선로 위 파란 전철
      const x = -2, a = 30, b = 16, h = 26;
      lmBox(g, x, 0, a, b, h, '#e9edf2', '#c3cad3', '#f5f7fa');
      lmPoly(g, '#0052A4', x, 7 - h, x + a, 7 - a / 2 - h, x + a, -a / 2 - h, x, -h); lmPoly(g, '#003B78', x, 7 - h, x - b, 7 - b / 2 - h, x - b, -b / 2 - h, x, -h);
      lmPath(g, lmRows(x, a, b, [6, 12]), '#85B7EB', 3);
      el('circle', { cx: x + a / 2, cy: 3.5 - a / 4 - h, r: 2.2, fill: '#fff' }, g);
      lmPath(g, 'M-36 1.5H-4', '#888780', 1.2);
      el('rect', { x: -34, y: -8.5, width: 26, height: 8.5, rx: 2.5, fill: '#0052A4' }, g);
      el('rect', { x: -34, y: -4.2, width: 26, height: 1.4, fill: '#fff', opacity: 0.85 }, g);
      for (const wx of [-31, -25, -19, -13]) el('rect', { x: wx, y: -7.4, width: 3.6, height: 2.4, rx: 0.6, fill: '#B5D4F4' }, g);
      for (const cx of [-30, -26, -16, -12]) el('circle', { cx, cy: 0.4, r: 1.5, fill: '#222' }, g);
    },
    home: g => {
      // 집: 판상형 아파트 단지. 뒤에 낮은 동 + 앞 동(층마다 베란다 유리·난간 줄, 꼭대기 분홍 띠, 옥상 승강기탑) + 나무 두 그루
      const X = -6, bx0 = X - 16, by0 = -6, ba = 26, a = 34;
      const rows = (x0, y0, w, ts, d) => ts.map(t => `M${x0 + 2} ${y0 - 1 - t - d}L${x0 + w - 2} ${y0 - (w - 2) / 2 - t - d}`).join('');
      lmBox(g, bx0, by0, ba, 8, 42, '#e9e3e6', '#d98aa6', '#f6f2f4');
      lmPath(g, rows(bx0, by0, ba, [7, 13, 19, 25, 31, 37], 0), '#9fb9d6', 2);
      lmBox(g, X, 0, a, 9, 60, '#fbf8f9', '#ED93B1', '#ffffff');
      const fl = [6, 12, 18, 24, 30, 36, 42, 48];
      lmPath(g, rows(X, 0, a, fl, 0), '#85B7EB', 2.4); lmPath(g, rows(X, 0, a, fl, 2.6), '#ffffff', 1);
      lmPoly(g, '#D4537E', X, -55, X + a, -55 - a / 2, X + a, -60 - a / 2, X, -60);
      lmBox(g, X + 12, -66, 6, 4, 7, '#f3eef1', '#ED93B1', '#ffffff');
      lmPath(g, `M${X - 17} -2V-8`, '#854F0B', 1.6); el('circle', { cx: X - 17, cy: -11, r: 5, fill: '#639922' }, g);
      lmPath(g, `M${X + 40} -14V-19`, '#854F0B', 1.6); el('circle', { cx: X + 40, cy: -22, r: 4, fill: '#3B6D11' }, g);
    },
    house: g => {
      // 옛집: 박공지붕 + 문·창 + 옆에 나무, 나무 아래 앉아 있는 흰 강아지 (누르면 집 앞마당을 한 바퀴 뛰고 돌아와 앉음)
      const x = -6, a = 26, b = 20, h = 18, pkx = x - b / 2, pky = -b / 4 - h - 12;
      lmBox(g, x, 0, a, b, h, '#FAEEDA', '#FAC775');
      lmPoly(g, '#FAC775', x, -h, x - b, -b / 2 - h, pkx, pky); lmPoly(g, '#D85A30', x, -h, x + a, -a / 2 - h, x + a - b / 2, -a / 2 - b / 4 - h - 12, pkx, pky);
      lmPoly(g, '#993C1D', x + 5, -2.5, x + 10, -5, x + 10, -14, x + 5, -11.5); lmPoly(g, '#85B7EB', x + 15, -11.5, x + 21, -14.5, x + 21, -20.5, x + 15, -17.5);
      lmPath(g, `M${x + a + 6} -9V-19`, '#854F0B', 2.5); el('circle', { cx: x + a + 6, cy: -23, r: 8, fill: '#639922' }, g);
      // 강아지: lm-dog(마당 한 바퀴) 안에 lm-hop(뛸 때 통통)
      const W0 = '#f8f6f2', dog = el('g', { class: 'lm-dog' }, g), d = el('g', { class: 'lm-hop' }, dog);
      el('ellipse', { cx: 35, cy: 0.5, rx: 6.5, ry: 1.4, fill: 'rgba(0,0,0,.25)' }, d);
      const tail = el('g', { transform: 'translate(40.5 -4.5)' }, d);
      el('path', { class: 'lm-tail', d: 'M0 0Q3.5 -2 3 -6.5', stroke: W0, 'stroke-width': 1.8, 'stroke-linecap': 'round', fill: 'none' }, tail);
      el('ellipse', { cx: 36, cy: -3.8, rx: 5, ry: 4, fill: W0 }, d);
      el('rect', { x: 31.6, y: -4.5, width: 2.2, height: 4.5, rx: 1, fill: W0 }, d);
      el('circle', { cx: 31, cy: -10, r: 3.7, fill: W0 }, d);
      el('ellipse', { cx: 28.3, cy: -9.3, rx: 1.7, ry: 1.25, fill: W0 }, d);
      el('ellipse', { cx: 32.8, cy: -10.2, rx: 1.4, ry: 2.7, fill: '#C98A4B' }, d);
      el('circle', { cx: 29.9, cy: -10.7, r: 0.65, fill: '#2C2C2A' }, d);
      el('circle', { cx: 26.9, cy: -9.4, r: 0.75, fill: '#2C2C2A' }, d);
    },
    mill: g => {
      // 장성 방앗간: 초가집 (둥글게 부푼 볏짚 지붕) + 왼쪽 벽 옆에 도는 물레방아 + 지붕 위 참새
      // (물레방아를 왼쪽에 둬서 오른쪽으로 오는 점선과 겹치지 않게)
      const a = 26, b = 18, h = 16;
      lmBox(g, 0, 0, a, b, h, '#FBF1DD', '#E6CFA2');
      // 문·창 (오른쪽 면), 작은 창 (왼쪽 면)
      lmPoly(g, '#8A5A1E', 5, -2.5, 11, -5.5, 11, -15, 5, -12);
      lmPoly(g, '#B5D4F4', 15, -10.5, 22, -14, 22, -20, 15, -16.5).setAttribute('stroke', '#8A5A1E');
      lmPoly(g, '#B5D4F4', -5, -7.5, -12, -11, -12, -16, -5, -12.5).setAttribute('stroke', '#8A5A1E');
      lmRoof(g, a, b, h, 14, 1.3, 0.2, ['#A8742A', '#C9923A', '#E8B44F'], 0.14);
      // 볏짚 결 (앞 지붕) + 용마름 (꼭대기 새끼줄)
      const R = lmRoof.last;
      for (const t of [0.35, 0.65]) lmPath(g, `M${lerp2(R.F, R.R1, t)}Q${lerp2(lerp2(R.F, R.Rt, 0.5), lerp2(R.R1, R.R2, 0.5), t)} ${lerp2(R.Rt, R.R2, t)}`, '#C48A2E', 0.9);
      lmPath(g, `M${R.R1}L${R.R2}`, '#8A5A1E', 2.4, { 'stroke-linecap': 'round' });
      // 물레방아: 왼쪽 면과 같은 비스듬한 면에 세운 바퀴 (뒤 테두리를 살짝 비켜 그려 두께), 안쪽 바퀴만 돎
      // 위에서 물이 들어오는 나무 홈통, 아래 물웅덩이
      el('path', { d: 'M-46 -1Q-40 -9 -28 -8Q-20 -4 -24 1Q-34 5 -46 -1Z', fill: '#85B7EB' }, g);
      const wheel = (cx, cy, back) => {
        const p = el('g', { transform: `matrix(1 0.5 0 1 ${cx} ${cy})` }, g), w = back ? p : el('g', { class: 'lm-wh' }, p), c = back ? '#5A3A12' : '#7A4E1A';
        el('circle', { r: 11, fill: 'none', stroke: c, 'stroke-width': 2.6 }, w);
        if (back) return;
        el('circle', { r: 6.5, fill: 'none', stroke: '#A8722C', 'stroke-width': 1.2 }, w);
        let d = ''; for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, cs = Math.cos(q), sn = Math.sin(q); d += `M${(2.5 * cs).toFixed(1)} ${(2.5 * sn).toFixed(1)}L${(12.5 * cs).toFixed(1)} ${(12.5 * sn).toFixed(1)}`; }
        lmPath(w, d, '#7A4E1A', 1.6, { 'stroke-linecap': 'round' });
        el('circle', { r: 2.4, fill: '#5A3A12' }, w);
      };
      wheel(-31.5, -16.5, true); wheel(-34, -15.5);
      lmPath(g, 'M-48 -40L-38 -31', '#7A4E1A', 3, { 'stroke-linecap': 'round' });
      lmSparrow(g, lerp2(R.R1, R.R2, 0.45, true), false, 0);
    },
    giwa: g => {
      // 서김제 방앗간: 돌 기단 위 기와집 (처마 끝이 살짝 들린 지붕) + 앞에 쌀가마니 + 용마루 위 참새 두 마리
      const a = 28, b = 18;
      lmBox(g, 0, 0, a, b, 3, '#B4B2A9', '#888780');
      lmBox(g, 0, -3, a, b, 13, '#FBF3E4', '#E3D3B5');
      // 기둥 (나무색 세로줄)
      lmPath(g, `M1 -4V-16M${a - 1} ${-a / 2 - 3.5}V${-a / 2 - 15.5}M-17 -12V-24`, '#8A5A1E', 1.4);
      // 두 짝 나무문 + 창살 창
      lmPoly(g, '#8A5A1E', 6, -6, 14, -10, 14, -18.5, 6, -14.5);
      lmPath(g, 'M10 -8V-16.5', '#5A3A12', 0.8);
      lmPoly(g, '#F1E6CF', 17.5, -11.5, 24, -14.7, 24, -20.5, 17.5, -17.3).setAttribute('stroke', '#8A5A1E');
      lmPath(g, 'M20.7 -13.1V-18.9M17.5 -14.4L24 -17.6', '#8A5A1E', 0.6);
      lmPoly(g, '#F1E6CF', -5, -9.5, -12, -13, -12, -18, -5, -14.5).setAttribute('stroke', '#8A5A1E');
      lmRoof(g, a, b, 16, 13, 1.35, 0.22, ['#3F3E3B', '#55544F', '#6B6A66'], -0.08);
      // 기왓골 (앞 지붕) + 처마선 + 용마루 (양 끝이 살짝 들림)
      const R = lmRoof.last;
      let d = ''; for (let t = 0.12; t < 0.95; t += 0.11) d += `M${lerp2(R.F, R.Rt, t)}L${lerp2(R.R1, R.R2, t)}`;
      lmPath(g, d, '#4A4946', 0.9);
      lmPath(g, `M${R.F}Q${lerp2(R.F, R.Rt, 0.5, true).map((v, i) => i ? v + 3 : v).join(' ')} ${R.Rt}`, '#9A9993', 1.2);
      const [x1, y1] = R.R1.split(' ').map(Number), [x2, y2] = R.R2.split(' ').map(Number);
      lmPath(g, `M${x1 - 3} ${y1 - 3}Q${x1} ${y1 + 0.5} ${x1 + 3} ${y1 - 1.5}L${x2 - 3} ${y2 + 1.5}Q${x2} ${y2 - 0.5} ${x2 + 3} ${y2 - 4}`, '#2C2C2A', 2.8, { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      // 쌀가마니 셋 (왼쪽 앞, 두 개 위에 하나)
      const sack = (cx, cy) => {
        el('path', { d: `M${cx - 4.5} ${cy}Q${cx - 5.5} ${cy - 7} ${cx - 2.5} ${cy - 8.5}L${cx + 2.5} ${cy - 8.5}Q${cx + 5.5} ${cy - 7} ${cx + 4.5} ${cy}Q${cx} ${cy + 1.6} ${cx - 4.5} ${cy}Z`, fill: '#F1EFE8', stroke: '#B4B2A9', 'stroke-width': 0.7 }, g);
        lmPath(g, `M${cx - 2.6} ${cy - 7}L${cx + 2.6} ${cy - 7}`, '#BA7517', 1);
        el('circle', { cx, cy: cy - 3.5, r: 1.3, fill: '#E24B4A', opacity: 0.8 }, g);
      };
      sack(-24, 4); sack(-15, 5); sack(-19.5, -3);
      // 용마루 양 끝에 한 마리씩 (서로 마주 봄)
      lmSparrow(g, lerp2(R.R1, R.R2, -0.05, true), false, 0);
      lmSparrow(g, lerp2(R.R1, R.R2, 1.05, true), true, 0.7);
    }
  };
  // 두 점 사이 t 자리 ('x y' 글자 또는 arr=true면 [x, y])
  function lerp2(p, q, t, arr) {
    const [px0, py0] = typeof p === 'string' ? p.split(' ').map(Number) : p, [qx, qy] = typeof q === 'string' ? q.split(' ').map(Number) : q;
    const x = px0 + (qx - px0) * t, y = py0 + (qy - py0) * t;
    return arr ? [x, y] : `${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  // 방앗간 지붕: 벽 꼭대기 네 모서리를 ex배 밖으로 넓혀 처마를 만들고, 용마루는 rise만큼 위 (양 끝을 cut만큼 안으로 → 우진각)
  // 색 C = [뒤쪽, 왼쪽 끝 면, 앞 지붕], puff = 면 가장자리를 바깥으로 부풀림(+ 초가) / 안으로 휨(- 기와 처마)
  function lmRoof(g, a, b, h, rise, ex, cut, C, puff) {
    const F = [0, -h], Rt = [a, -a / 2 - h], Bk = [a - b, -a / 2 - b / 2 - h], Lt = [-b, -b / 2 - h];
    const cx = (F[0] + Bk[0]) / 2, cy = (F[1] + Bk[1]) / 2;
    const out = p => [cx + (p[0] - cx) * ex, cy + (p[1] - cy) * ex + 2];
    const f = out(F), rt = out(Rt), bk = out(Bk), lt = out(Lt);
    const m1 = [(f[0] + lt[0]) / 2, (f[1] + lt[1]) / 2 - rise], m2 = [(rt[0] + bk[0]) / 2, (rt[1] + bk[1]) / 2 - rise];
    const r1 = [m1[0] + (m2[0] - m1[0]) * cut, m1[1] + (m2[1] - m1[1]) * cut], r2 = [m1[0] + (m2[0] - m1[0]) * (1 - cut), m1[1] + (m2[1] - m1[1]) * (1 - cut)];
    const face = (pts, fill) => {
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length], hx = (p[0] + q[0]) / 2, hy = (p[1] + q[1]) / 2;
        d += `Q${(hx + (hx - mx) * puff).toFixed(1)} ${(hy + (hy - my) * puff).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
      }
      el('path', { d: d + 'Z', fill }, g);
    };
    face([lt, r1, r2, bk], C[0]); face([bk, r2, rt], C[0]);
    face([lt, f, r1], C[1]); face([f, rt, r2, r1], C[2]);
    const s = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    lmRoof.last = { F: s(f), Rt: s(rt), Lt: s(lt), Bk: s(bk), R1: s(r1), R2: s(r2) };
  }
  // 참새 (발이 [x, y]에 닿게). flip = 왼쪽을 봄, delay = 콩콩 뛰는 박자 늦춤(초)
  function lmSparrow(g, [x, y], flip, delay) {
    const p = el('g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})${flip ? ' scale(-1 1)' : ''}` }, g);
    const s = el('g', { class: 'lm-sp' }, p);
    if (delay) s.style.animationDelay = `${delay}s`;
    el('path', { d: 'M-4 -3.5L-7.5 -5.5L-6.8 -2.6Z', fill: '#7A3E1E' }, s);
    el('ellipse', { cx: 0, cy: -3.6, rx: 4.4, ry: 3.4, fill: '#C2703A' }, s);
    el('ellipse', { cx: 0.8, cy: -2.6, rx: 2.8, ry: 1.9, fill: '#F5D9B8' }, s);
    el('path', { d: 'M-2.6 -4.6Q0 -6 1.8 -4.4', stroke: '#7A3E1E', 'stroke-width': 0.9, fill: 'none' }, s);
    el('circle', { cx: 3.4, cy: -6.6, r: 2.7, fill: '#7A3E1E' }, s);
    el('circle', { cx: 3.9, cy: -5.6, r: 1.1, fill: '#fff' }, s);
    el('circle', { cx: 4.2, cy: -7.2, r: 0.65, fill: '#1a1a1a' }, s);
    el('path', { d: 'M5.8 -6.9L8 -6.3L5.8 -5.6Z', fill: '#EF9F27' }, s);
  }
  // 이름표 그리기 (처음 보일 때). 핀 = 색 동그라미 아이콘 + 오른쪽 이름 리본, 건물 = 그림 + 아래 이름 리본 + (숨은) 말풍선
  function lmDraw(o) {
    const m = o.lm, [bg, fg, , icon, top] = LM_KIND[m.k];
    let g = o.g;
    // 방앗간: 실제 자리에는 점 + 점선, 건물·리본·말풍선은 off만큼 옆 빈 곳에 (도드람처럼)
    if (m.off) {
      lmPath(g, `M0 0L${m.lead[0]} ${m.lead[1]}`, bg, 1.6, { 'stroke-dasharray': '3 2.5' });
      el('circle', { r: 7.5, fill: bg, opacity: 0.3 }, g); el('circle', { r: 3.8, fill: bg, stroke: '#fff', 'stroke-width': 1.6 }, g);
      g = el('g', { transform: `translate(${m.off[0]} ${m.off[1]})` }, g);
    }
    const ribbon = (x, y) => { const rb = el('g', { class: 'lm-rb' }, g); el('rect', { x, y, width: o.w, height: 18, rx: 9, fill: bg, stroke: '#fff', 'stroke-width': 1.5 }, rb); el('text', { x: x + o.w / 2, y: y + 9.5, style: `fill:${fg}` }, rb).textContent = m.n; };
    if (o.pin) { el('circle', { class: 'pc', r: 9.5, fill: bg }, g); el('text', { class: 'pi', y: 0.5 }, g).textContent = icon; ribbon(13, -9); return; }
    const b = el('g', { class: 'lm-b' }, g);
    if (m.k === 'house') g.classList.add('calm');
    el('ellipse', { cx: m.off ? 6 : 2, cy: 1, rx: m.k === 'home' || m.off ? 32 : 26, ry: 4, fill: 'rgba(0,0,0,.28)' }, b);
    LM_DRAW[m.k](b);
    ribbon(-o.w / 2, 5);
    const bub = el('g', { class: 'lm-bub', transform: `translate(0 ${-top - 16})` }, g);
    el('rect', { y: -11, height: 22, rx: 11, fill: '#fff' }, bub); el('path', { fill: '#fff' }, bub); el('text', { y: 0.5, style: 'fill:#d23a2a' }, bub);
  }
  // 누름: 핀이면 그 자리로 확대(입체 건물이 보이게), 건물이면 흔들리며 한마디 (말풍선은 화면 밖으로 나가지 않게 옆으로 비킴)
  function lmTap(o) {
    // 방앗간은 건물이 점에서 off만큼 옆에 있음 (말풍선이 화면 밖으로 나가는지 볼 때)
    const sx = o.x * cam.k + cam.tx + (o.dx || 0) + (o.lm.off ? o.lm.off[0] * LS : 0), sy = o.y * cam.k + cam.ty + (o.dy || 0);
    // 랜드마크 모두: 핀이든 건물이든 장소 카드도 같이 (핀이면 건물이 보이게 확대하면서 카드 위로). 레이더(안양역)만 반경 도구
    // 날씨 화면: 지도카드 대신 그곳에서 가장 가까운 도시 날씨 카드 (핀도 확대하지 않음, 건물은 흔들리며 한마디)
    const wxOn = root.classList.contains('wxon');
    if (wxOn && ctx.onWxSearch) { ctx.onWxSearch({ q: o.lm.n, lat: o.lm.at[0], lng: o.lm.at[1], ic: LM_KIND[o.lm.k][3] }, cur); if (o.pin) return; }
    const card = !wxOn && !o.lm.radar;
    if (card) { lmCard(o.lm); if (o.pin) return lmShow(o); }
    // 레이더 랜드마크(안양역): 핀이든 건물이든 누르면 그 자리 가운데로 반경 도구 켜기 (핀도 확대하지 않음)
    // (반경 도구가 켜져 있을 때 누르면 여기까지 오지 않고 거리 재기)
    if (wxOn) { /* 날씨 카드는 위에서 */ }
    else if (o.lm.radar) { radarSet(o.x, o.y, o.lm.radar, o.lm.n); if (o.pin) return; }
    else if (o.pin) return zoomAt(sx, sy, Math.max(1.5, o.kMax * 1.6 / cam.k), true);
    if (!o.g) return;
    // 한마디가 여럿이면 누를 때마다 차례로
    const says = [].concat(LM_KIND[o.lm.k][2]), msg = says[o.lm.sayI = ((o.lm.sayI ?? -1) + 1) % says.length], bw =tw(msg) * 12.5 + 22, half = bw / 2 * LS;
    const dx = (sx - half < 6 ? 6 - (sx - half) : sx + half > W - 6 ? W - 6 - (sx + half) : 0) / LS;
    const bub = o.g.querySelector('.lm-bub'), r = bub.querySelector('rect');
    bub.setAttribute('transform', `translate(${dx.toFixed(1)} ${-LM_KIND[o.lm.k][4] - 16})`);
    r.setAttribute('x', (-bw / 2).toFixed(1)); r.setAttribute('width', bw.toFixed(1));
    bub.querySelector('path').setAttribute('d', `M${(-dx - 5).toFixed(1)} 10L${(-dx).toFixed(1)} 16L${(-dx + 5).toFixed(1)} 10Z`);
    bub.querySelector('text').textContent = msg;
    // 말풍선이 떠 있는 동안만 맨 위층으로 (다른 건물·이름에 가리지 않게), 끝나면 다시 맨 아래층
    labelG.appendChild(o.g);
    o.g.classList.remove('alive'); void o.g.getBoundingClientRect(); o.g.classList.add('alive');
    clearTimeout(o.aliveT); o.aliveT = setTimeout(() => { if (o.g) { o.g.classList.remove('alive'); labelG.insertBefore(o.g, labelG.firstChild); } }, 2700);
    if (card) lmShow(o);
  }
  // 장소 카드(아래 58%까지)에 건물이 가리지 않게: 점을 지도 높이 42% 조금 위로 옮김 (이미 그 위면 그대로). 핀이면 건물이 보일 만큼 확대도
  function lmShow(o) {
    const Y = Math.round(H * 0.42) - 24;
    if (!o.pin && o.y * cam.k + cam.ty <= Y + 8) return;
    const k = o.pin ? Math.max(fits[cur].lo, Math.min(kMax(cur), Math.max(cam.k * 1.5, o.kMax * 1.6))) : cam.k;
    stopFollow(); flyTo({ k, tx: W / 2 - o.x * k, ty: Y - o.y * k }, 500);
  }
  function buildLabels() {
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
      const lat = s.lat / s.c, lng = s.lng / s.c, x = px(lng), y = py(lat);
      const local = !((x < -75 || x > 75 || y < -55 || y > 65) && !(y > 200 && y < 300 && x > -60 && x < 30)); // 수도권 일대 + 광주 일대
      for (const layer of LAYERS) {
        if (layer === 'korea' ? !inBox('korea', lat, lng) : !local) continue;
        const o = addLabel({ layer, x, y, cls: 'ic', pri: /JC$/.test(s.n) ? 3 : 2, minK: IC_K[layer] || 1.3, tap: { ic: s.n, lat, lng },
          make: q => { el('circle', { r: 3.2 }, q.g); el('text', { x: 6, y: 0.5 }, q.g).textContent = q.tap.ic; } });
        o.w = s.n.length * 9 + 10; o.h = 14; o.ox = o.w / 2 - 4;
      }
    }
    // 랜드마크: 넣을 지도마다 (수도권은 작은 핀 + 입체 건물 두 벌을 배율로 바꿔 보여 줌). 두 곳이 화면에서 sep px 이상 떨어지면 나눔
    for (const m of LM) {
      const mates = m.grp ? LM.filter(q => q.grp === m.grp && !q.whole) : [];
      const dkm = mates.length === 2 ? Math.hypot(px(mates[0].at[1]) - px(mates[1].at[1]), py(mates[0].at[0]) - py(mates[1].at[0])) : 0;
      const w = tw(m.n) * 11.5 + 18, top = LM_KIND[m.k][4];
      for (const layer of m.on) {
        // pk = 이 배율(1km가 pk px)보다 멀리 볼 때는 핀. 수도권은 모두, 다른 지도는 pinK로 정한 곳만
        const pk = layer === 'sudo' ? LM_3D : m.pinK && m.pinK[layer];
        for (const pin of pk ? [true, false] : [false]) {
        // 1km가 몇 px일 때 나눌지 (입체는 건물 키 + 리본만큼 떨어져야 안 겹침)
        const sep = dkm ? (pin ? 130 : 105) / dkm : 0;
        let kMin = !pin && pk ? pk : 0, kMax = pin ? pk : Infinity;
        if (dkm) { if (m.whole) kMax = Math.min(kMax, sep); else kMin = Math.max(kMin, sep); }
        if (kMin >= kMax) continue;
        const half = Math.max(34, w / 2), bx = pin ? { x0: -11, x1: 14 + w, y0: -11, y1: 11 } : { x0: -half, x1: half, y0: -top - 2, y1: 24 };
        // 방앗간: 건물 자리(off만큼 옆, 왼쪽 물레방아·쌀가마니까지)
        if (m.off) Object.assign(bx, { x0: m.off[0] - Math.max(50, w / 2), x1: m.off[0] + Math.max(40, w / 2), y0: m.off[1] - top - 2, y1: m.off[1] + 24 });
        addLabel({ layer, x: px(m.at[1]), y: py(m.at[0]), cls: 'lm', pri: 25, minK: 0, lm: m, pin, kMin, kMax, bx, w, tap: { lm: m }, make: lmDraw });
        }
      }
    }
    // 광주 지도: 광주시청 (항상 표시)
    for (const [n, lat, lng, icon] of GJ_POI) {
      // lmHide: 랜드마크 건물에 겹칠 수밖에 없으면 숨김 (확대하면 나옴)
      const o = addLabel({ layer: 'gwangju', x: px(lng), y: py(lat), cls: 'poi', pri: 20, minK: 0, always: true, lmHide: true });
      el('circle', { class: 'halo', r: 8 }, o.g); el('circle', { class: 'dot', r: 3.6 }, o.g);
      const w = n.length * 11 + 26; el('rect', { x: 8, y: -10, width: w, height: 20, rx: 10 }, o.g);
      el('text', { x: 8 + w / 2, y: 0.5 }, o.g).textContent = icon + ' ' + n;
      o.w = w + 10; o.h = 20; o.ox = w / 2 + 8;
    }
    labels.sort((a, b) => b.pri - a.pri);
  }

  // 화면 맞춤: 지역(주변 제외) 전체가 보이게
  // 지도마다 처음 자리 [위 여백, 아래 여백, 오른쪽으로 밀기]:
  //   위 = 지도 고르기·방향·보이기·내 위치 줄(교통), 출처·즐겨찾기·특보 띠(날씨)까지 약 170px. 아래 = 축척 + 범례 한 줄 약 60px
  //   전국·수도권은 위 메뉴 바로 아래부터 범례 위까지 꽉 채움 (서울이 메뉴에 가리지 않게, 광주 아래 빈 곳을 씀).
  //   수도권은 오른쪽으로 조금 (왼쪽 끝 김포시 이름이 잘리지 않게, 오른쪽 끝 이천시는 그대로 보임).
  //   인천·수원·광주는 크기 그대로 조금만 아래로, 서울은 그대로
  const FIT_PAD = { korea: [172, 60, 0], sudo: [172, 60, 16], incheon: [136, 84, 0], suwon: [136, 84, 0], gwangju: [136, 84, 0], seoul: [100, 120, 0] };
  function computeFits() {
    const z = LS > 1 ? 1.2 : 1; // 큰 글자: 메뉴·범례도 1.2배라 여백도 같이
    for (const name of LAYERS) {
      if (!bounds[name]) { const b = BOX[name]; bounds[name] = { x0: px(b[0]), x1: px(b[2]), y0: py(b[3]), y1: py(b[1]) }; }
      const fp = ctx.traffic ? FIT_PAD[name] : [60, 70, 0];
      const b = bounds[name], padT = fp[0] * z, padB = fp[1] * z, padX = 14;
      const k = Math.min((W - padX * 2) / (b.x1 - b.x0), (H - padT - padB) / (b.y1 - b.y0));
      // lo = 가장 작게 줄일 수 있는 배율 (보통 처음 크기의 0.8배, 전국은 남한 전체가 들어갈 만큼)
      const pb = PAN_BOX[name]; let lo = k * 0.8;
      if (pb) {
        const q = pans[name] || (pans[name] = { x0: px(pb[0]), x1: px(pb[2]), y0: py(pb[3]), y1: py(pb[1]) });
        lo = Math.min(lo, (W - padX * 2) / (q.x1 - q.x0), (H - padT - padB) / (q.y1 - q.y0));
      }
      fits[name] = { k, lo, tx: W / 2 - (b.x0 + b.x1) / 2 * k + fp[2], ty: padT + (H - padT - padB) / 2 - (b.y0 + b.y1) / 2 * k };
    }
  }
  const rel = () => cam.k / fits[cur].k; // 처음 크기 대비 배율
  // 가장 크게 확대할 수 있는 배율: 처음 크기의 14배, 단 1km가 140픽셀(축척 500m)을 넘지 않게 → 수원처럼 작은 지도도 서울보다 더 깊이 들어가지 않음
  const K_ABS = 140;
  const kMax = n => Math.min(fits[n].k * 14, Math.max(fits[n].k * 4, K_ABS));
  // ---------- 크게 확대했을 때: 땅·경계선·해안선을 화면 둘레만 잘라서 그림 ----------
  // 그대로 두면 확대할수록 지역 전체가 수만 픽셀짜리 그림이 되어 휴대폰 메모리가 모자라 멈춤.
  // 처음 크기의 2.5배를 넘으면 화면과 그 둘레 한 화면씩 안만 남기고, 움직임이 멈출 때(layout) 다시 자름. 덜 확대하면 원래 모양으로
  const CLIP_R = 2.5, geo = {}, clipped = new Set();
  let clipKey = '';
  function geoOf(name) {
    if (geo[name]) return geo[name];
    const out = [];
    for (const p of layers[name].querySelectorAll('path')) {
      const d0 = p.getAttribute('d') || ''; if (!d0) continue;
      out.push({ el: p, d0, closed: /^(rg|nb|river)\b/.test(p.getAttribute('class') || ''), rings: null });
    }
    return geo[name] = out;
  }
  // 다각형(땅)을 네모 안으로 자르기 (Sutherland–Hodgman)
  function clipPoly(pts, v) {
    let out = pts;
    for (let e = 0; e < 4 && out.length; e++) {
      const inp = out; out = [];
      const ins = p => e === 0 ? p[0] >= v[0] : e === 1 ? p[0] <= v[2] : e === 2 ? p[1] >= v[1] : p[1] <= v[3];
      const cut = (a, b) => {
        if (e < 2) { const X = v[e === 0 ? 0 : 2], t = (X - a[0]) / (b[0] - a[0]); return [X, a[1] + t * (b[1] - a[1])]; }
        const Y = v[e === 2 ? 1 : 3], t = (Y - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), Y];
      };
      let prev = inp[inp.length - 1], pin = ins(prev);
      for (const p of inp) { const pi = ins(p); if (pi) { if (!pin) out.push(cut(prev, p)); out.push(p); } else if (pin) out.push(cut(prev, p)); prev = p; pin = pi; }
    }
    return out;
  }
  const f3 = n => +n.toFixed(3);
  function clipD(g, v) {
    if (!g.rings) g.rings = parseRings(g.d0).map(r => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return { r, x0, y0, x1, y1 }; });
    let d = '';
    const line = pts => { d += 'M' + pts.map(p => f3(p[0]) + ' ' + f3(p[1])).join('L'); };
    for (const R of g.rings) {
      if (R.x1 < v[0] || R.x0 > v[2] || R.y1 < v[1] || R.y0 > v[3]) continue; // 화면 둘레 밖
      const whole = R.x0 >= v[0] && R.x1 <= v[2] && R.y0 >= v[1] && R.y1 <= v[3];
      if (g.closed) { const c = whole ? R.r : clipPoly(R.r, v); if (c.length > 2) { line(c); d += 'Z'; } continue; }
      if (whole) { line(R.r); continue; }
      // 선(경계·해안선): 둘레 안에 걸치는 마디만 이어서
      let run = null;
      for (let i = 1; i < R.r.length; i++) {
        const a = R.r[i - 1], b = R.r[i];
        if (Math.max(a[0], b[0]) >= v[0] && Math.min(a[0], b[0]) <= v[2] && Math.max(a[1], b[1]) >= v[1] && Math.min(a[1], b[1]) <= v[3]) { if (!run) run = [a]; run.push(b); }
        else if (run) { line(run); run = null; }
      }
      if (run) line(run);
    }
    return d;
  }
  function clipRestore(keep) {
    for (const n of [...clipped]) { if (n === keep) continue; for (const g of geoOf(n)) g.el.setAttribute('d', g.d0); clipped.delete(n); clipKey = ''; }
  }
  function clipRender() {
    if (!W || !fits[cur] || !layers[cur]) return;
    if (rel() <= CLIP_R) { clipRestore(null); return; }
    clipRestore(cur); // 다른 지도는 원래대로
    const k = cam.k, w = W / k, h = H / k, v = [-cam.tx / k - w, -cam.ty / k - h, (W - cam.tx) / k + w, (H - cam.ty) / k + h];
    const key = cur + v.map(x => Math.round(x * 4)).join(',');
    if (key === clipKey) return; clipKey = key;
    for (const g of geoOf(cur)) g.el.setAttribute('d', clipD(g, v));
    clipped.add(cur);
  }
  function clampCam() {
    const f = fits[cur], b = pans[cur] || bounds[cur]; // 전국은 남한 전체 안에서 옮김
    cam.k = Math.max(f.lo, Math.min(kMax(cur), cam.k));
    const x0 = b.x0 * cam.k + cam.tx, x1 = b.x1 * cam.k + cam.tx, y0 = b.y0 * cam.k + cam.ty, y1 = b.y1 * cam.k + cam.ty;
    if (x0 > W * 0.6) cam.tx -= x0 - W * 0.6; if (x1 < W * 0.4) cam.tx += W * 0.4 - x1;
    if (y0 > H * 0.6) cam.ty -= y0 - H * 0.6; if (y1 < H * 0.4) cam.ty += H * 0.4 - y1;
  }
  function setCam(c) { cam.k = c.k; cam.tx = c.tx; cam.ty = c.ty; clampCam(); draw(); layout(); }
  // 레이더: 지도 그림 위·이름표 아래, 화면 좌표. 원·고리·빔은 반지름 1짜리로 그려 두고 scale(반지름 px)로 키움 (선 굵기는 그대로)
  function radarBuild() {
    radarG = el('g', { class: 'mv-radar', style: 'display:none' }, svg);
    rPos = el('g', {}, radarG); rSc = el('g', { class: 'rr' }, rPos);
    const ns = { 'vector-effect': 'non-scaling-stroke' };
    el('circle', { r: 1, class: 'disk', ...ns }, rSc);
    rRings = el('g', {}, rSc); // 10km 고리 (반경에 따라 다시 그림)
    el('path', { d: 'M-1 0H1M0 -1V1', class: 'ring', ...ns }, rSc);
    // 빔: 앞 선(위쪽) + 뒤로 갈수록 옅어지는 부채꼴 8조각. 시계 방향으로 돎
    const sw = el('g', { class: 'sw' }, rSc), A = d => `${Math.cos(d * Math.PI / 180).toFixed(4)} ${Math.sin(d * Math.PI / 180).toFixed(4)}`;
    for (let i = 0; i < 8; i++) el('path', { d: `M0 0L${A(-90 - i * 6)}A1 1 0 0 0 ${A(-90 - (i + 1) * 6)}Z`, fill: '#3fdc8a', opacity: (0.4 * (1 - i / 8)).toFixed(2) }, sw);
    el('path', { d: 'M0 0V-1', class: 'beam', ...ns }, sw);
    // 잰 거리: 가운데 → 누른 곳 점선 + 끝 점 + 거리 글자
    rMl = el('line', { class: 'ml' }, rPos); rMp = el('circle', { r: 5, class: 'mp' }, rPos); rMt = el('text', { class: 'mt' }, rPos);
    rTxtG = el('g', {}, rPos);
  }
  // 가운데 점(퍼지는 고리 + 빨간 점): 이름표 층(labelG) 다음에 만들어서 랜드마크 건물·이름 위에 보이게
  function radarTopBuild() {
    rTopG = el('g', { class: 'mv-radar', style: 'display:none' }, svg); rTop = el('g', {}, rTopG);
    // 초록 조준점 (속 빈 고리 + 십자선): 📍 내 장소 핀(꽉 찬 분홍 원)과 헷갈리지 않게. 어두운 테두리를 먼저 깔고 초록 선을 위에
    const ch = 'M0 -16V-7M0 7V16M-16 0H-7M7 0H16';
    el('circle', { r: 14, class: 'ping' }, rTop);
    el('circle', { r: 9, class: 'chh' }, rTop); el('path', { d: ch, class: 'chh' }, rTop);
    el('circle', { r: 9, class: 'chl' }, rTop); el('path', { d: ch, class: 'chl' }, rTop);
    el('circle', { r: 2.4, class: 'dotc' }, rTop);
  }
  // 고리·숫자를 지금 반경에 맞게 (10km마다)
  function radarRings() {
    rRings.replaceChildren(); rTxtG.replaceChildren();
    rTxt = [];
    for (let km = 10; km <= radar.km; km += 10) {
      if (km < radar.km) el('circle', { r: km / radar.km, class: 'ring', 'vector-effect': 'non-scaling-stroke' }, rRings);
      const t = el('text', { x: 4, class: 'rt' }, rTxtG); t.textContent = km === radar.km ? `${km}km` : String(km); rTxt.push({ t, km });
    }
  }
  // 지도 좌표 → 위도·경도 → 실제 직선거리(km)
  const toLL = q => ({ lat: P.lat0 - q.y / P.ky, lng: q.x / P.kx + P.lng0 });
  function geoKm(a, b) {
    const A = toLL(a), B = toLL(b), r = Math.PI / 180;
    const h = Math.sin((B.lat - A.lat) * r / 2) ** 2 + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin((B.lng - A.lng) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  // 1km가 지도 좌표로 가로·세로 얼마인지 (가운데 위도 기준. 원이 실제 거리와 맞게)
  const kmXY = q => { const lat = toLL(q).lat; return { x: P.kx / (111.32 * Math.cos(lat * Math.PI / 180)), y: P.ky / 110.57 }; };
  const fmtKm = d => d < 10 ? d.toFixed(1) : String(Math.round(d));
  function radarDraw() {
    const f = kmXY(radar), Rx = radar.km * f.x * cam.k, Ry = radar.km * f.y * cam.k;
    const at = `translate(${(radar.x * cam.k + cam.tx).toFixed(1)} ${(radar.y * cam.k + cam.ty).toFixed(1)})`;
    rPos.setAttribute('transform', at); rTop.setAttribute('transform', at);
    rSc.setAttribute('transform', `scale(${Rx.toFixed(2)} ${Ry.toFixed(2)})`);
    // 고리 숫자: 고리 사이가 좁으면 맨 바깥만
    const step = 10 * f.y * cam.k;
    for (const { t, km } of rTxt) { t.setAttribute('y', (-km * f.y * cam.k - 3).toFixed(1)); t.style.display = km === radar.km || step > 22 * LS ? '' : 'none'; }
    const m = rMeas;
    for (const e of [rMl, rMp, rMt]) e.style.display = m ? '' : 'none';
    if (m) {
      const dx = (m.x - radar.x) * cam.k, dy = (m.y - radar.y) * cam.k, d = geoKm(radar, m), inside = d <= radar.km;
      rMl.setAttribute('x2', dx.toFixed(1)); rMl.setAttribute('y2', dy.toFixed(1));
      rMp.setAttribute('cx', dx.toFixed(1)); rMp.setAttribute('cy', dy.toFixed(1));
      rMt.setAttribute('x', (dx / 2).toFixed(1)); rMt.setAttribute('y', (dy / 2 - 6).toFixed(1));
      rMt.textContent = `${fmtKm(d)}km`; rMt.classList.toggle('out', !inside); rMp.classList.toggle('out', !inside);
    }
  }
  // 켜기·반경 바꾸기 (x, y = 가운데 지도 좌표). 빔·깜빡임은 다시 처음부터. 원이 화면에 다 안 들어오면 축소
  function radarSet(x, y, km, name) {
    const was = !!radar;
    // 반경과 📏 거리는 따로: 반경을 켜면 거리는 끔
    if (dsOn) dsOff(true); dsOpen(false);
    radar = { x, y, km, name: name || null };
    if (facSel) setFac(null);
    radarRings();
    for (const g of [radarG, rTopG]) { g.style.display = 'none'; void g.getBoundingClientRect(); g.style.display = ''; }
    radarUI(); radarDraw();
    toast(`${name ? name + ' ' : ''}반경 ${km}km 📡`);
    if (!was) layout(); // CCTV·휴게소 등 숨기기
    radarFit();
  }
  function radarOff() {
    if (!radar) return;
    radar = null; rMeas = null; radarG.style.display = 'none'; rTopG.style.display = 'none';
    radarUI(); layout(); toast('반경 끔');
  }
  // 버튼: 꺼져 있으면 화면 가운데에 20km, 켜져 있으면 다음 반경, 70km 다음은 다시 20km. 끄기는 ✕로만
  const RAD_KM = [20, 50, 60, 70];
  function radarBtn(k) {
    if (k === 'radx') return radarOff();
    if (!radar) return radarSet((W / 2 - cam.tx) / cam.k, (H / 2 - cam.ty) / cam.k, RAD_KM[0]);
    const next = RAD_KM.find(v => v > radar.km) || RAD_KM[0];
    radarSet(radar.x, radar.y, next, radar.name);
  }
  function radarUI() {
    root.classList.toggle('rdon', !!radar);
    if (!togEl) return;
    const b = togEl.querySelector('[data-tg="rad"]'), x = togEl.querySelector('.rdx');
    b.classList.toggle('on', !!radar); b.lastChild.textContent = radar ? `${radar.km}km` : '반경';
    x.hidden = !radar;
  }
  // 원이 화면에 다 안 들어오면 가운데를 맞추고 축소 (서울·인천·수원 지도는 좁아서 수도권 지도로. 수도권은 이 지도에 머무는 배율까지만)
  function radarFit() {
    // 지도 화면이 아직 안 보여서 크기를 모르면 맞추지 않음 (보이면 그때 그려짐)
    if (!W || !fits[cur]) return;
    const top = 200, bot = 90, f = kmXY(radar), R = radar.km * Math.max(f.x, f.y);
    const fit = () => { const sx = radar.x * cam.k + cam.tx, sy = radar.y * cam.k + cam.ty, r = R * cam.k; return sx - r >= 0 && sx + r <= W && sy - r >= top - 20 && sy + r <= H - bot + 20; };
    if (fit()) return;
    if (PARENT[cur] === 'sudo' && fits.sudo) show('sudo', false, 'keep');
    const k = Math.max(fits[cur].k * 0.86, Math.min(kMax(cur), Math.min(W - 16, H - top - bot) / (2 * R + 4)));
    if (k >= cam.k && fit()) return;
    flyTo({ k: Math.min(k, cam.k), tx: W / 2 - radar.x * Math.min(k, cam.k), ty: (top + H - bot) / 2 - radar.y * Math.min(k, cam.k) }, 600);
  }
  // 가운데 옮기기 (화면 좌표 p). 이름표 위면 그 자리·이름으로
  function radarMove(p, hit) {
    const at = hit && (hit.lm || hit.n) ? { x: hit.x, y: hit.y, name: hit.lm ? hit.lm.n : hit.n } : { x: (p.x - cam.tx) / cam.k, y: (p.y - cam.ty) / cam.k, name: null };
    radar.x = at.x; radar.y = at.y; radar.name = at.name;
    if (navigator.vibrate) navigator.vibrate(25);
    radarDraw(); toast(`${at.name ? at.name + '을(를) ' : '여기를 '}가운데로`);
  }
  // 거리 재기: 누른 곳(이름표면 그 자리)까지 직선거리 + 반경 안/밖
  function radarMeasure(p, hit) {
    rMeas = hit && (hit.lm || hit.n) ? { x: hit.x, y: hit.y, name: hit.lm ? hit.lm.n : hit.n } : { x: (p.x - cam.tx) / cam.k, y: (p.y - cam.ty) / cam.k, name: null };
    const d = geoKm(radar, rMeas);
    radarDraw();
    toast(`${rMeas.name ? rMeas.name + ' · ' : ''}직선 ${fmtKm(d)}km · ${radar.km}km ${d <= radar.km ? '안 ✅' : '밖 ❌'}`);
  }
  // ---------- 📏 거리: 두 곳을 검색해 고르면 지도에 A·B 핀 + 점선 + 직선거리 (도구 화면에서만, 반경과 따로) ----------
  // 최근 검색: 검색·최근 목록에서 고른 곳 10개까지 (폰에 저장, ✕로 지움)
  const DS_KEY = 'map.distRecent', DS_MAX = 10;
  let dsRecent = (() => { try { const a = JSON.parse(localStorage.getItem(DS_KEY) || '[]'); return Array.isArray(a) ? a.filter(p => p && isFinite(p.lat) && isFinite(p.lng)).slice(0, DS_MAX) : []; } catch { return []; } })();
  const dsSave = () => { try { localStorage.setItem(DS_KEY, JSON.stringify(dsRecent)); } catch {} };
  // 위도·경도 두 곳 사이 직선거리(km)
  const llKm = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  // 선·핀·글자: 지도 그림과 이름표 위, 화면 좌표 (draw()마다 자리만 옮김)
  function dsBuild() {
    dsG = el('g', { class: 'mv-dist', style: 'display:none' }, svg);
    dsLh = el('line', { class: 'dlh' }, dsG); dsL = el('line', { class: 'dl' }, dsG);
    const pin = t => { const g = el('g', { class: 'dp' }, dsG); el('circle', { r: 11 }, g); el('text', { class: 'k' }, g).textContent = t; g.nm = el('text', { class: 'nm' }, g); return g; };
    dsPA = pin('A'); dsPB = pin('B');
    dsT = el('text', { class: 'dt' }, dsG);
  }
  function dsDraw() {
    if (!dsG || !dsA || !dsB) return;
    const s = p => ({ x: px(p.lng) * cam.k + cam.tx, y: py(p.lat) * cam.k + cam.ty }), a = s(dsA), b = s(dsB);
    for (const l of [dsLh, dsL]) { l.setAttribute('x1', a.x.toFixed(1)); l.setAttribute('y1', a.y.toFixed(1)); l.setAttribute('x2', b.x.toFixed(1)); l.setAttribute('y2', b.y.toFixed(1)); }
    // 이름은 다른 핀 반대쪽에 (선과 겹치지 않게)
    for (const [g, p, o] of [[dsPA, a, b], [dsPB, b, a]]) {
      g.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      const left = p.x < o.x; g.nm.setAttribute('x', left ? -16 : 16); g.nm.style.textAnchor = left ? 'end' : 'start';
    }
    dsT.setAttribute('x', ((a.x + b.x) / 2).toFixed(1)); dsT.setAttribute('y', ((a.y + b.y) / 2 - 16).toFixed(1));
  }
  // 칸에 넣기 (p = null이면 비움)
  function dsPut(s, p) {
    if (s === 'a') dsA = p; else dsB = p;
    const i = dsEl && dsEl.querySelector(`form[data-s="${s}"] input`);
    if (i) { i.value = p ? p.name : ''; i.classList.toggle('set', !!p); }
  }
  // 고르기: 칸을 눌러 뒀으면 그 칸, 아니면 A가 비었으면 A, 차 있으면 B. 둘 다 차면 창을 닫고 지도에
  function dsPick(p, keep) {
    if (!p) return;
    if (!inBox('korea', p.lat, p.lng, 0)) return toast('지도에 없는 곳이에요 (서울·인천·수원 ~ 광주 구간만)');
    const s = dsSlot || (!dsA ? 'a' : 'b');
    const q = { name: p.name, addr: p.addr || '', lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6) };
    dsPut(s, q);
    if (keep) { dsRecent = [q, ...dsRecent.filter(r => !(r.name === q.name && r.addr === q.addr))].slice(0, DS_MAX); dsSave(); }
    dsRes = null; dsResSlot = null; dsMsg = ''; dsSlot = null;
    if (dsA && dsB) { dsOpen(false); dsShow(); } else dsRender();
  }
  // 📍 내 위치: 받아 둔 위치가 없으면 한 번 받음
  function dsMe() {
    const s = dsSlot, put = () => { dsSlot = s; dsPick({ name: '내 위치', addr: '지금 있는 곳', lat: me.lat, lng: me.lng }, false); };
    if (meOk()) return put();
    if (!navigator.geolocation) return toast('이 기기에서는 위치를 쓸 수 없어요');
    toast('내 위치 찾는 중…');
    navigator.geolocation.getCurrentPosition(p => { setMe(p); locStart(); put(); },
      e => toast(e.code === 1 ? '위치 권한이 꺼져 있어요 (크롬 설정에서 허용)' : '위치를 찾지 못했어요'), GEO);
  }
  function dsShow() {
    if (radar) radarOff();
    dsOn = true;
    const d = llKm(dsA, dsB);
    dsPA.nm.textContent = dsA.name; dsPB.nm.textContent = dsB.name; dsT.textContent = `직선 ${fmtKm(d)}km`;
    dsG.style.display = ''; dsBtnUi(); dsDraw(); dsFit();
    toast(`${dsA.name} ↔ ${dsB.name} 직선 ${fmtKm(d)}km`);
  }
  function dsOff(quiet) {
    dsOn = false; dsSlot = null; dsPut('a', null); dsPut('b', null);
    if (dsG) dsG.style.display = 'none';
    dsBtnUi(); if (!quiet) toast('거리 끔');
  }
  // 버튼: 창 열기·닫기 (켜져 있을 때 열면 A·B 그대로 보이고 하나만 바꿀 수 있음). 끄기는 ✕로
  function dsBtn(k) {
    if (k === 'dstx') return dsOff();
    if (dsEl) dsOpen(dsEl.hidden);
  }
  function dsBtnUi() {
    if (!togEl) return;
    const b = togEl.querySelector('[data-tg="dst"]'), x = togEl.querySelector('.dsx'); if (!b) return;
    b.classList.toggle('on', dsOn); b.lastChild.textContent = dsOn && dsA && dsB ? `${fmtKm(llKm(dsA, dsB))}km` : '거리';
    x.hidden = !dsOn;
  }
  function dsOpen(on) {
    if (!dsEl) return;
    if (on) { plOpen(false); plCard(null); dsRes = null; dsResSlot = null; dsMsg = ''; dsSlot = null; dsRender(); }
    else dsEl.querySelectorAll('input').forEach(i => i.blur());
    dsEl.hidden = !on;
  }
  function dsRender() {
    if (!dsEl) return;
    const to = (dsSlot || (!dsA ? 'a' : 'b')).toUpperCase();
    let h = `<div class="ds-q"><span>빠른 선택</span><button type="button" data-dme>📍 내 위치</button></div>`;
    if (dsMsg) h += `<div class="pl-msg${dsMsg.startsWith('ERR') ? ' err' : ''}">${dsMsg.replace(/^ERR/, '')}</div>`;
    if (dsRes && dsRes.length) h += `<div class="pl-sub">검색 결과 · 눌러서 ${(dsResSlot || to).toUpperCase()}에 넣기</div>` + dsRes.map((r, i) => { const out = !plIn(r); return `<div class="pl-row${out ? ' out' : ''}"><button type="button" class="pl-it" data-dr="${i}"><b>${escH(r.name)}</b><small>${out ? '<i>지도 범위 밖</i> · ' : r.cat ? `<i>${escH(r.cat)}</i> · ` : ''}${escH(r.addr)}</small></button></div>`; }).join('');
    h += `<div class="pl-sub">최근 검색${dsRecent.length ? ` · 눌러서 ${to}에 넣기` : ''}</div>`;
    h += dsRecent.length ? dsRecent.map((p, i) => `<div class="pl-row"><button type="button" class="pl-it" data-dh="${i}"><b>${escH(p.name)}</b><small>${escH(p.addr)}</small></button><button type="button" class="pl-ic" data-dhx="${i}" aria-label="지우기">✕</button></div>`).join('')
      : '<div class="pl-msg">아직 없어요.<br>위에서 검색해서 고르면 여기에 남아요.</div>';
    dsEl.querySelector('.pl-bd').innerHTML = h;
  }
  function dsUi(ui) {
    dsEl = ui.querySelector('.mv-ds'); if (!dsEl) return;
    dsEl.querySelectorAll('form').forEach(f => {
      const s = f.dataset.s, inp = f.querySelector('input');
      // 칸을 누르면 그다음 고르는 곳은 이 칸으로
      inp.addEventListener('focus', () => { if (dsSlot !== s) { dsSlot = s; dsRender(); } });
      // 고른 곳 이름을 고치면 그 칸은 다시 골라야 함
      inp.addEventListener('input', () => {
        const p = s === 'a' ? dsA : dsB;
        if (p && inp.value !== p.name) {
          if (s === 'a') dsA = null; else dsB = null;
          inp.classList.remove('set');
          // 지도에 그리던 거리는 숨김 (두 곳이 다시 정해지면 다시 그림). 고치지 않은 칸은 그대로
          if (dsOn) { dsOn = false; if (dsG) dsG.style.display = 'none'; dsBtnUi(); }
        }
        if (!inp.value.trim() && (dsRes || dsMsg)) { dsRes = null; dsResSlot = null; dsMsg = ''; dsRender(); }
      });
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const q = inp.value.trim(); if (!q || dsBusy) return;
        // 검색 결과는 검색한 칸(dsResSlot)에 넣음 (기다리는 동안 다른 칸을 눌러도)
        dsSlot = s; dsResSlot = s; inp.blur(); dsBusy = true; dsRes = null; dsMsg = '검색 중…'; dsRender();
        try { dsRes = await plSearch(q); dsMsg = dsRes.length ? '' : `"${escH(q)}" 검색 결과가 없어요`; }
        catch { dsRes = null; dsMsg = 'ERR검색이 안 돼요. 인터넷 연결을 확인하거나 잠시 뒤 다시 해 보세요.'; }
        dsBusy = false; dsRender();
      });
    });
    dsEl.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.closest('form')) return;
      const d = b.dataset;
      if (d.q === 'x') return dsOpen(false);
      if ('dme' in d) return dsMe();
      if (d.dr != null) { if (dsResSlot) dsSlot = dsResSlot; return dsPick(dsRes && dsRes[+d.dr], true); }
      if (d.dh != null) return dsPick(dsRecent[+d.dh], true);
      if (d.dhx != null) { dsRecent.splice(+d.dhx, 1); dsSave(); dsRender(); }
    });
  }
  // 두 곳이 다 들어가는 가장 작은 지도로 가서, 둘이 화면에 다 보이게 (위 버튼 줄·아래 범례는 피함)
  function dsFit() {
    if (!dsA || !dsB) return;
    const L = ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo'].find(n => inBox(n, dsA.lat, dsA.lng, 0) && inBox(n, dsB.lat, dsB.lng, 0)) || 'korea';
    if (!ensureLayer(L)) {
      if (ctx.needLayer) { toast(`${LNAME[L]} 지도 받는 중…`); ctx.needLayer(L).then(() => { if (dsOn && ensureLayer(L)) dsFit(); }, () => toast(`${LNAME[L]} 지도를 받지 못했어요`)); }
      return;
    }
    if (L !== cur) show(L, false, 'keep');
    const ax = px(dsA.lng), ay = py(dsA.lat), bx = px(dsB.lng), by = py(dsB.lat), top = 190, bot = 110;
    const w = Math.max(Math.abs(ax - bx), 1e-6), h = Math.max(Math.abs(ay - by), 1e-6);
    const k = Math.max(fits[L].k * 0.86, Math.min(kMax(L), (W - 110) / w, (H - top - bot) / h));
    flyTo({ k, tx: W / 2 - (ax + bx) / 2 * k, ty: (top + H - bot) / 2 - (ay + by) / 2 * k }, 600, () => autoSwitch());
  }
  // ---------- 🚇 지하철 노선 (도구 화면): 버튼을 누르면 보던 화면 그대로 수도권·광주 노선을 모두 지도 위에 ----------
  // 자료: subway-data.js (OpenStreetMap, 처음 쓸 때 한 번 받음). 선은 지도와 같이 커지고(굵기는 그대로, 넓게 볼 때는 가늘게)
  // 역 점: 1km가 9px보다 크게 보이면(서울 지도 정도) 갈아타는 역만, 22px부터 모든 역. 역 이름: 15px부터 갈아타는 역, 22px부터 모든 역
  // (다른 이름표·역 점과 겹치면 뺌). 켜 둔 동안은 랜드마크·집·도드람을 숨겨 깔끔하게
  const SUB_X_K = 9, SUB_DOT_K = 22, SUB_XN_K = 15;
  let subNet = null, subP = null, subG = null, subNmG = null, subSt = [], subShown = [];
  const subPool = [];
  const subLoad = () => subP || (subP = new Promise((ok, no) => {
    if (window.SUBWAY_DATA) return ok(window.SUBWAY_DATA);
    const s = document.createElement('script'); s.src = SUB_SRC; s.async = true;
    s.onload = () => window.SUBWAY_DATA ? ok(window.SUBWAY_DATA) : no(new Error('no data'));
    s.onerror = () => { s.remove(); no(new Error('load')); };
    document.head.appendChild(s);
  }).catch(e => { subP = null; throw e; }));
  // 노선 색이 밝으면 글자는 어둡게
  const subInk = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) > 165 ? '#1d232b' : '#fff'; };
  // 모든 노선(수도권 + 광주)을 그림: 흰 테두리 선 → 노선별 색 선 → 역 점(보통·갈아타는 역)
  function subBuild() {
    const L = window.SUBWAY_DATA.L, all = [], ls = [];
    subG.textContent = '';
    for (const k in L) {
      let d = '';
      for (const a of L[k][2]) { let la = 0, lo = 0; for (let i = 0; i < a.length; i += 2) { la += a[i]; lo += a[i + 1]; d += (i ? 'L' : 'M') + px(lo / 1e5).toFixed(3) + ' ' + py(la / 1e5).toFixed(3); } }
      all.push(d); ls.push([d, L[k][1]]);
    }
    el('path', { class: 'cs', d: all.join('') }, subG);
    for (const [d, c] of ls) el('path', { class: 'ln', d, stroke: c }, subG);
    subSt = window.SUBWAY_DATA.S.map(([n, la, lo, ks]) => ({ n, lat: la / 1e5, lng: lo / 1e5, x: px(lo / 1e5), y: py(la / 1e5), k: ks.split(',').filter(k => L[k]) }))
      .filter(s => s.k.length).sort((a, b) => b.k.length - a.k.length);
    // 점: 길이 0인 선 + 둥근 끝 = 확대해도 크기가 같은 동그라미
    const dot = ss => ss.map(s => `M${s.x.toFixed(3)} ${s.y.toFixed(3)}h0`).join('') || 'M0 0';
    const one = subSt.filter(s => s.k.length === 1), many = subSt.filter(s => s.k.length > 1);
    el('path', { class: 'dr', d: dot(one) }, subG); el('path', { class: 'dw', d: dot(one) }, subG);
    el('path', { class: 'dr x', d: dot(many) }, subG); el('path', { class: 'dw x', d: dot(many) }, subG);
  }
  function subUi() {
    root.classList.toggle('sbon', !!subNet);
    if (!togEl) return;
    const b = togEl.querySelector('[data-tg="sub"]'), x = togEl.querySelector('.sbx'); if (!b) return;
    b.classList.toggle('on', !!subNet);
    x.hidden = !subNet;
  }
  // 버튼: 누르면 지금 화면 그대로 노선을 그림 (다시 누르거나 ✕로 끔)
  async function subBtn(k) {
    if (k === 'subx' || subNet) return subOff();
    plCard(null); plOpen(false); dsOpen(false);
    try { await subLoad(); } catch { toast('지하철 노선 자료를 받지 못했어요'); return; }
    if (subNet) return;
    if (!subSt.length) subBuild();
    subNet = 'all'; subG.style.display = ''; subUi();
    toast('🚇 지하철 노선 (수도권 · 광주)');
    if (W) layout();
  }
  function subOff(quiet) {
    if (!subNet) return;
    subNet = null; subShown = [];
    if (subG) subG.style.display = 'none';
    subNames(); subUi(); root.classList.remove('sbdot', 'sbxd');
    cHide(sbC);
    lmClose();
    if (W) layout(); // 숨겼던 랜드마크·집·도드람 다시
    if (!quiet) toast('지하철 노선 끔');
  }
  // 역 이름 자리 (layout에서, 다른 이름표 다음에): 화면 안 역 점 자리를 먼저 막고, 갈아타는 역부터 오른쪽 → 왼쪽 → 위 → 아래
  function subLayout(hit, place) {
    subShown = [];
    root.classList.toggle('sbxd', !!subNet && cam.k >= SUB_X_K);
    root.classList.toggle('sbdot', !!subNet && cam.k >= SUB_DOT_K);
    if (subNet && tool && cam.k >= SUB_XN_K) {
      const all = cam.k >= SUB_DOT_K, vis = [];
      for (const s of subSt) {
        if (!all && s.k.length < 2) continue;
        const sx = s.x * cam.k + cam.tx, sy = s.y * cam.k + cam.ty; if (sx > -30 && sx < W + 30 && sy > -20 && sy < H + 20) vis.push([s, sx, sy]);
      }
      for (const [s, sx, sy] of vis) { const r = (s.k.length > 1 ? 6 : 4.5) * LS; place({ x0: sx - r, x1: sx + r, y0: sy - r, y1: sy + r }); }
      for (const [s, sx, sy] of vis) {
        const big = s.k.length > 1, fs = (big ? 12.5 : 11.5) * LS, w = s.n.length * fs * 0.98 + 4, h = fs + 4, g = (big ? 8.5 : 7) * LS;
        for (const [dx, dy, a] of [[g, 0, 'start'], [-g, 0, 'end'], [0, -(g + h / 2), 'middle'], [0, g + h / 2, 'middle']]) {
          const x0 = a === 'start' ? sx + dx - 2 : a === 'end' ? sx + dx - w + 2 : sx - w / 2, b = { x0, x1: x0 + w, y0: sy + dy - h / 2, y1: sy + dy + h / 2 };
          if (b.x0 < 0 || b.x1 > W || hit(b)) continue;
          place(b); subShown.push({ s, dx, dy, a, big, w, h }); break;
        }
      }
    }
    subNames();
  }
  // 역 이름 글자: 만들어 둔 것을 다시 씀
  function subNames() {
    if (!subNmG) return;
    while (subPool.length < subShown.length) subPool.push(el('text', {}, subNmG));
    subPool.forEach((t, i) => {
      const q = subShown[i]; if (!q) { if (t.style.display !== 'none') t.style.display = 'none'; return; }
      t.style.display = ''; if (t.textContent !== q.s.n) t.textContent = q.s.n;
      t.setAttribute('text-anchor', q.a); t.setAttribute('class', q.big ? 'x' : ''); q.t = t;
    });
    subDraw();
  }
  function subDraw() { for (const q of subShown) { q.t.setAttribute('x', (q.s.x * cam.k + cam.tx + q.dx).toFixed(1)); q.t.setAttribute('y', (q.s.y * cam.k + cam.ty + q.dy).toFixed(1)); } }
  // 누른 곳의 역: 보이는 역 점 16px 안(가장 가까운 것), 아니면 보이는 역 이름 글자 위
  function subNear(p) {
    if (!subNet || cam.k < SUB_X_K) return null;
    const all = cam.k >= SUB_DOT_K;
    let best = null, bd = 16;
    for (const s of subSt) { if (!all && s.k.length < 2) continue; const d = Math.hypot(s.x * cam.k + cam.tx - p.x, s.y * cam.k + cam.ty - p.y); if (d < bd) { bd = d; best = s; } }
    if (best) return best;
    for (const q of subShown) {
      const x = q.s.x * cam.k + cam.tx + q.dx, y = q.s.y * cam.k + cam.ty + q.dy, x0 = q.a === 'start' ? x : q.a === 'end' ? x - q.w : x - q.w / 2;
      if (p.x >= x0 - 4 && p.x <= x0 + q.w + 4 && Math.abs(p.y - y) <= q.h / 2 + 4) return q.s;
    }
    return null;
  }
  // 도보 길찾기 앱 주소 (앱 화면의 오더 길찾기와 같은 방식. 출발지를 비우면 앱이 지금 내 위치에서 출발)
  // 안드로이드는 intent 주소: 앱이 없으면 플레이스토어로
  const andr = /Android/i.test(navigator.userAgent);
  const appUrl = (scheme, pkg, q) => andr ? `intent://${q}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${pkg};end` : `${scheme}://${q}`;
  const nvWalk = s => appUrl('nmap', 'com.nhn.android.nmap', `route/walk?dlat=${s.lat}&dlng=${s.lng}&dname=${encodeURIComponent(s.n.endsWith('역') ? s.n : s.n + '역')}&appname=io.github.kjselfstudio`);
  const kkWalk = s => appUrl('kakaomap', 'net.daum.android.map', `route?ep=${s.lat},${s.lng}&by=FOOT`);
  // 역 카드: 카카오 지도 장소 카드와 같은 내용 (역 이름 + 지나는 노선 색 칩 + 상세 + 🚗 + 길찾기 + 네이버·카카오 도보 + 🗺 카카오 지도 + 🚌). 그리기는 cPaint
  function subCard(s) {
    plCard(null);
    pcEl.classList.add('sb'); sbC.s = s; sbC.lm = null; sbC.me = null;
    cSet(sbC, cPl({ q: s.n.endsWith('역') ? s.n : s.n + '역', lat: s.lat, lng: s.lng, sw: true }));
  }
  // 랜드마크 카드: 역 카드와 같은 자리·같은 모양 (맨 위는 건물 아이콘 + 이름). card.q = 카카오에서 찾을 이름 (없으면 랜드마크 이름, 못 찾으면 주소만)
  function lmCard(m) {
    plCard(null);
    pcEl.classList.add('sb'); sbC.s = null; sbC.lm = m; sbC.me = null;
    cSet(sbC, cPl({ q: (m.card && m.card.q) || m.n, lat: m.at[0], lng: m.at[1] }));
  }
  // 🔵 내 위치 카드 (파란 점을 누르거나 🔍 검색 창의 '내 위치'): 같은 지도카드 모양
  //   위: 주소 · [🗺 상세지도보기] [👁 로드뷰]
  //   아래 띠: 🛣 고속도로 줄 · 좌표 · [📋 주소 복사] [📋 좌표 복사] · [📤 위치 보내기 (카톡)]
  function meCardOpen(p) {
    if (!p) return;
    plCard(null);
    pcEl.classList.add('sb'); sbC.s = null; sbC.lm = null;
    sbC.me = { t: p.t || Date.now(), acc: p.acc || 0, road: ctx.meRoad ? ctx.meRoad(p) : '' };
    cSet(sbC, cPl({ q: '내 위치', lat: p.lat, lng: p.lng }));
  }
  const hm = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const accTxt = a => a < 1000 ? `±${Math.round(a)}m` : `±${(a / 1000).toFixed(1)}km`;
  function cCopy(t, msg) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(msg), () => toast('복사하지 못했어요')); }
  // ---------- 🗺 수도권 전철 노선도 창 (1210-412: subway-map-seoulmetro.svg = 서울교통공사 사이버스테이션 노선도를 저장한 그림 · 예전 subway-linemap.svg는 위키미디어) ----------
  // 화면 가득 띄우고 두 손가락 확대·축소, 한 손가락 끌기, 두 번 탭 확대, 휠. 휴대폰 뒤로 가기로도 닫힘 (index.html → MapView.back)
  const LM_SRC = SUB_SRC.replace('subway-data.js', 'subway-map-seoulmetro.svg');
  const LM_CREDIT = '노선도: 서울교통공사 사이버스테이션';
  const lm = { el: null, img: null, v: null, k: 1, tx: 0, ty: 0, iw: 0, ih: 0, kMin: 0.1, base: 0 }; // base: 그림 자체 크기(전체 보기 배율). 그 위에 transform으로 확대
  function lmBuild() {
    const d = document.createElement('div'); d.className = 'lm-ov'; d.hidden = true;
    d.innerHTML = `<div class="lm-h"><b>🚇 수도권 전철 노선도</b><button data-lz="x" aria-label="닫기">✕</button></div>`
      + `<div class="lm-v"><div class="lm-msg">노선도 받는 중…</div><img alt="수도권 전철 노선도" draggable="false"><div class="lm-z"><button data-lz="in" aria-label="확대">＋</button><button data-lz="out" aria-label="축소">−</button><button data-lz="fit" aria-label="전체 보기">⟲</button></div>`
      + `<div class="lm-me" hidden><span class="lm-me-ring"></span><span class="lm-me-dot"></span><svg class="lm-me-pin" viewBox="0 0 40 52" width="42" height="55" aria-hidden="true"><defs><linearGradient id="lmPinG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5aa9ff"/><stop offset="1" stop-color="#1557d6"/></linearGradient></defs>`
      + `<path d="M20 50C20 50 4.5 31 4.5 19.5a15.5 15.5 0 0 1 31 0C35.5 31 20 50 20 50Z" fill="url(#lmPinG)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="19.5" r="6.5" fill="#fff"/><circle cx="20" cy="19.5" r="3.2" fill="#1557d6"/></svg></div>`
      + `<button class="lm-mec" hidden></button>`
      + `<div class="lm-src">${LM_CREDIT}</div></div>`;
    document.body.appendChild(d);
    lm.el = d; lm.v = d.querySelector('.lm-v'); lm.img = d.querySelector('img');
    const msg = d.querySelector('.lm-msg');
    lm.img.addEventListener('load', () => { msg.hidden = true; lm.iw = lm.img.naturalWidth || 1000; lm.ih = lm.img.naturalHeight || 1000; lm.base = 0; lmFit(); lmMeUpdate(); }); // 노선도가 바뀌면 그림 크기도 다시
    lm.img.addEventListener('error', () => { msg.hidden = false; msg.textContent = '노선도를 받지 못했어요 · 인터넷 연결을 확인하고 다시 열어 주세요'; lm.img.removeAttribute('src'); });
    d.querySelector('.lm-h').addEventListener('click', e => { if (e.target.closest('[data-lz="x"]')) lmClose(); });
    const chip = d.querySelector('.lm-mec');
    chip.addEventListener('pointerdown', e => e.stopPropagation()); // 끌기로 잡히지 않게
    chip.addEventListener('click', lmMeGo);
    d.querySelector('.lm-z').addEventListener('click', e => {
      const b = e.target.closest('[data-lz]'); if (!b) return;
      if (b.dataset.lz === 'fit') return lmFit();
      const r = lm.v.getBoundingClientRect(); lmZoom(r.width / 2, r.height / 2, b.dataset.lz === 'in' ? 2 : 0.5);
    });
    // 손가락: 하나는 끌기, 둘은 확대·축소 + 끌기, 빠르게 두 번 탭하면 그 자리 2배
    const pts = new Map(); let last = null, tapAt = null, downT = 0, moved = false;
    const pos = e => { const r = lm.v.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const st = () => { const a = [...pts.values()]; return a.length === 1 ? { x: a[0].x, y: a[0].y, d: 0 } : { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
    lm.v.addEventListener('pointerdown', e => { lm.v.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); last = st(); if (pts.size === 1) { downT = performance.now(); moved = false; } });
    lm.v.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, pos(e));
      const s = st();
      if (pts.size >= 2 && last.d && s.d) lmZoom(s.x, s.y, s.d / last.d, true);
      lm.tx += s.x - last.x; lm.ty += s.y - last.y;
      if (Math.hypot(s.x - last.x, s.y - last.y) > 3 || pts.size > 1) moved = true;
      last = s; lmApply();
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e); pts.delete(e.pointerId); last = pts.size ? st() : null;
      if (pts.size) return;
      lmApply(true);
      if (moved || performance.now() - downT > 300) return;
      if (tapAt && performance.now() - tapAt.t < 320 && Math.hypot(p.x - tapAt.x, p.y - tapAt.y) < 30) { lmZoom(p.x, p.y, 2); tapAt = null; }
      else tapAt = { t: performance.now(), x: p.x, y: p.y };
    };
    lm.v.addEventListener('pointerup', up); lm.v.addEventListener('pointercancel', up);
    lm.v.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); lmZoom(p.x, p.y, Math.exp(-e.deltaY * 0.0018), true); lmApply(); }, { passive: false });
    new ResizeObserver(() => { if (!d.hidden && lm.iw) lmApply(true); }).observe(lm.v);
  }
  // 전체가 화면에 들어오게
  function lmFit() {
    if (!lm.iw) return;
    const r = lm.v.getBoundingClientRect(), k = Math.min(r.width / lm.iw, r.height / lm.ih) * 0.98;
    if (!lm.base) lm.base = k;
    lm.kMin = k * 0.9; lm.k = k; lm.tx = (r.width - lm.iw * k) / 2; lm.ty = (r.height - lm.ih * k) / 2; lmApply();
  }
  function lmZoom(sx, sy, f, now) {
    const k = Math.max(lm.kMin, Math.min(lm.kMin * 14, lm.k * f)); f = k / lm.k;
    lm.tx = sx - (sx - lm.tx) * f; lm.ty = sy - (sy - lm.ty) * f; lm.k = k;
    if (!now) lmApply(true);
  }
  // 노선도가 화면 밖으로 다 나가지 않게 (가장자리 60px은 남김)
  function lmApply(clamp) {
    if (!lm.iw) return;
    if (clamp) {
      const r = lm.v.getBoundingClientRect(), w = lm.iw * lm.k, h = lm.ih * lm.k, m = 60;
      lm.tx = w < r.width ? (r.width - w) / 2 : Math.min(m, Math.max(r.width - w - m, lm.tx));
      lm.ty = h < r.height ? (r.height - h) / 2 : Math.min(m, Math.max(r.height - h - m, lm.ty));
    }
    lm.img.style.width = (lm.iw * lm.base).toFixed(1) + 'px'; lm.img.style.height = (lm.ih * lm.base).toFixed(1) + 'px';
    lm.img.style.transform = `translate(${lm.tx.toFixed(1)}px,${lm.ty.toFixed(1)}px) scale(${(lm.k / lm.base).toFixed(5)})`;
    lmMePlace();
  }
  // 광주 지도에서는 광주 도시철도 1호선 노선도: 지하철 자료(OpenStreetMap 선로 모양·역 위치)로 직접 그림 (2026-12-08 다시 그림)
  // 실제 선로 모양을 따라가되 자잘한 꺾임은 펴서(300m 안쪽) 부드러운 곡선으로. 위가 북쪽, 가로·세로 같은 비율(실제 지도와 같은 모양)
  // 역 이름: 동서로 달리는 구간은 비스듬히 위·아래 번갈아, 남북으로 달리는 구간(금남로~녹동)은 오른쪽에 가로로
  // 📍 내 위치는 선 위 실제 자리 (lmGjGeo)
  let lmGj = null, lmGjGeo = null;
  const GJ_LAB = { '평동': 'L', '도산': 'R2', '광주송정': 'L', '송정공원': 'u', '공항': 'u', '김대중컨벤션센터': 'd', '상무': 'u', '운천': 'd', '쌍촌': 'u', '화정': 'd', '농성': 'u',
    '돌고개': 'd', '양동시장': 'u', '금남로5가': 'd', '금남로4가': 'R3', '문화전당': 'R', '남광주': 'R', '학동·증심사입구': 'R', '소태': 'R', '녹동': 'R' };
  function lmGjSrc() {
    if (lmGj) return lmGj;
    const SD = window.SUBWAY_DATA, G = SD && SD.L.G1; if (!G) return null;
    const kx = lng => lng * 91.0, ky = lat => lat * 111.32; // km (북위 35도)
    const tracks = G[2].map(a => { const o = []; let la = 0, lo = 0; for (let i = 0; i < a.length; i += 2) { la += a[i]; lo += a[i + 1]; o.push([kx(lo / 1e5), ky(la / 1e5)]); } return o; });
    const raw = tracks.sort((a, b) => b.length - a.length)[0];
    // 1) 자잘한 꺾임 펴기 (더글러스-포이커)
    const simp = (P, tol) => {
      if (P.length < 3) return P.slice();
      const [ax, ay] = P[0], [bx, by] = P[P.length - 1], L = Math.hypot(bx - ax, by - ay) || 1e-9;
      let bi = 0, bd = 0;
      for (let i = 1; i < P.length - 1; i++) { const d = Math.abs((bx - ax) * (ay - P[i][1]) - (ax - P[i][0]) * (by - ay)) / L; if (d > bd) { bd = d; bi = i; } }
      if (bd <= tol) return [P[0], P[P.length - 1]];
      const a = simp(P.slice(0, bi + 1), tol), b = simp(P.slice(bi), tol);
      return a.slice(0, -1).concat(b);
    };
    // 2) 곡선이 지나갈 점: 역(실제 자리)을 선로 순서대로 + 역 사이가 1.5km 넘으면 그 사이 선로 모양 점(꺾임 편 것)
    const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const along = (x, y) => { let bd = Infinity, bt = 0; for (let i = 1; i < raw.length; i++) { const [ax, ay] = raw[i - 1], [bx, by] = raw[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), dd = Math.hypot(ax + t * dx - x, ay + t * dy - y); if (dd < bd) { bd = dd; bt = cum[i - 1] + t * Math.sqrt(L2); } } return bt; };
    let st = SD.S.filter(s => s[3].split(',').includes('G1')).map(s => { const x = kx(s[2] / 1e5), y = ky(s[1] / 1e5); return { n: s[0], x, y, t: along(x, y) }; }).sort((a, b) => a.t - b.t);
    const mids = simp(raw, 0.2).map(p => ({ p, t: along(p[0], p[1]) }));
    const P = [];
    st.forEach((o, i) => {
      o.k = P.length; P.push([o.x, o.y]);
      const nx = st[i + 1]; if (nx && nx.t - o.t > 1.5) for (const q of mids) if (q.t > o.t + 0.5 && q.t < nx.t - 0.5) P.push(q.p);
    });
    // 3) 부드러운 곡선: 점들을 지나는 캣멀롬 곡선 → 3차 베지어. 내 위치 자리 찾기용으로 촘촘한 점도
    const bz = [], dense = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      bz.push([p1, c1, c2, p2]);
      for (let k = i ? 1 : 0; k <= 16; k++) { const t = k / 16, u = 1 - t, f = j => u * u * u * p1[j] + 3 * u * u * t * c1[j] + 3 * u * t * t * c2[j] + t * t * t * p2[j]; dense.push([f(0), f(1)]); }
    }
    const near = (x, y) => { // 곡선 위 가장 가까운 점 { x, y, d(km), i(조각 번호) }
      let b = { x: dense[0][0], y: dense[0][1], d: Infinity, i: 0 };
      for (let i = 1; i < dense.length; i++) {
        const [ax, ay] = dense[i - 1], [bx, by] = dense[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-12;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), qx = ax + t * dx, qy = ay + t * dy, d = Math.hypot(qx - x, qy - y);
        if (d < b.d) b = { x: qx, y: qy, d, i };
      }
      return b;
    };
    // 3) 화면 배치: 그림 폭 640 (약 14.5km) · 위 제목, 오른쪽은 남북 구간 역 이름 자리
    const xs = dense.map(p => p[0]), ys = dense.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const S = 640 / (maxX - minX), PL = 70, PT = 190, PR = 175, PB = 120;
    const sx = x => PL + (x - minX) * S, sy = y => PT + (maxY - y) * S;
    const Wd = Math.round(PL + (maxX - minX) * S + PR), H = Math.round(PT + (maxY - minY) * S + PB), C = G[1];
    const f1 = v => v.toFixed(1);
    const d = bz.map(([a, b, c, e], i) => `${i ? '' : `M${f1(sx(a[0]))} ${f1(sy(a[1]))}`}C${f1(sx(b[0]))} ${f1(sy(b[1]))} ${f1(sx(c[0]))} ${f1(sy(c[1]))} ${f1(sx(e[0]))} ${f1(sy(e[1]))}`).join('');
    // 역: 곡선이 지나는 실제 자리 (선로 순서). 제목은 녹동 ↔ 평동
    const n = st.length, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const ends = st.length && st[st.length - 1].n === '녹동' ? [st[n - 1], st[0]] : [st[0], st[n - 1]];
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${Wd}" height="${H}" viewBox="0 0 ${Wd} ${H}" font-family="sans-serif"><rect width="${Wd}" height="${H}" fill="#fff"/>`
      + `<text x="34" y="62" font-size="30" font-weight="900" fill="#1b1f24">광주 도시철도 1호선</text><text x="34" y="96" font-size="17" font-weight="600" fill="#6b7280">${esc(ends[0] ? ends[0].n : '')} ↔ ${esc(ends[1] ? ends[1].n : '')} · ${n}개 역 · 실제 노선 모양</text>`
      + `<g transform="translate(${Wd - 52} 62)" fill="#9aa3ad" font-size="15" font-weight="800" text-anchor="middle"><path d="M0 -26L9 0L0 -6L-9 0Z" fill="#9aa3ad"/><text y="20">북</text></g>`
      + `<path d="${d}" fill="none" stroke="${C}" stroke-opacity=".16" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<path d="${d}" fill="none" stroke="${C}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`;
    lmGjPos = new Map();
    let side = 0, labels = '';
    st.forEach((o, i) => {
      const x = sx(o.x), y = sy(o.y), end = i === 0 || i === n - 1, ktx = o.n === '광주송정';
      const a = P[Math.max(0, o.k - 1)], b = P[Math.min(P.length - 1, o.k + 1)];
      let ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang <= -90) ang += 180; // 화면에서 선의 기울기 (아래로 갈수록 +)
      const vert = o.x > minX + (maxX - minX) * 0.75 && Math.abs(ang) > 55; // 동쪽 끝에서 남북으로 달리는 구간(금남로~녹동)
      const diag = !vert && Math.abs(ang) >= 22; // 비스듬히 달리는 구간(평동~송정공원): 이름이 선과 나란하면 겹치니 가로로 양옆
      lmGjPos.set(lmNm(o.n), { x, y, top: y - 13 });
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${end ? 12 : 9}" fill="#fff" stroke="${end ? '#1b1f24' : C}" stroke-width="${end ? 5 : 4}"/>`;
      const nm = `${esc(o.n)}${ktx ? '<tspan font-size="13" font-weight="800" fill="#c62828"> KTX·SRT</tspan>' : ''}`, fw = end ? 900 : 700;
      // 1호선 역 이름 자리 (화면을 보고 정함): R 오른쪽 · R2 오른쪽 아래 · R3 오른쪽 조금 위 · L 왼쪽 · u 비스듬히 위 · d 비스듬히 아래. 표에 없는 역은 아래 자동 배치
      const fix = GJ_LAB[o.n], tx = (lx, ly, anc) => `<text x="${f1(lx)}" y="${f1(ly)}"${anc ? ` text-anchor="${anc}"` : ''} font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`;
      if (fix === 'R') labels += tx(x + 20, y + 6);
      else if (fix === 'R2') labels += tx(x + 15, y + 21);
      else if (fix === 'R3') labels += tx(x + 15, y - 4); // 오른쪽 조금 위 (바로 아래 역 이름과 안 붙게)
      else if (fix === 'L') labels += tx(x - 19, y + 6, 'end');
      else if (fix === 'u') labels += `<text transform="translate(${f1(x + 9)} ${f1(y - 15)}) rotate(-38)" font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`;
      else if (fix === 'd') labels += `<text transform="translate(${f1(x - 9)} ${f1(y + 27)}) rotate(-38)" text-anchor="end" font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`;
      else if (vert) labels += tx(x + 20, y + 6);
      else if (diag) {
        const A = side++ % 2 === 0, rise = ang < 0; // rise: 오른쪽 위로 올라가는 선 → 이름은 왼쪽 위 / 오른쪽 아래
        const [lx, ly, anc] = rise ? (A ? [x - 15, y - 6, 'end'] : [x + 15, y + 19, 'start']) : (A ? [x + 15, y - 6, 'start'] : [x - 15, y + 19, 'end']);
        labels += `<text x="${f1(lx)}" y="${f1(ly)}" text-anchor="${anc}" font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`;
      } else {
        const up = side++ % 2 === 0; // 위·아래 번갈아 비스듬히
        labels += up ? `<text transform="translate(${f1(x + 9)} ${f1(y - 15)}) rotate(-38)" font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`
          : `<text transform="translate(${f1(x - 9)} ${f1(y + 27)}) rotate(-38)" text-anchor="end" font-size="18" font-weight="${fw}" fill="#1b1f24">${nm}</text>`;
      }
    });
    s += labels + '</svg>';
    lmGjGeo = (lat, lng) => { const p = near(kx(lng), ky(lat)); return { x: sx(p.x), y: sy(p.y), km: p.d }; };
    return lmGj = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }
  // 어느 노선도: '광주' 탭이면 광주. '전국' 같은 탭이면 지금 보고 있는 화면 가운데가 광주 근처(45km)면 광주,
  //   수도권(80km)이면 수도권, 둘 다 아니면 내 위치가 광주 근처일 때 광주 (2026-12-09)
  let lmAt = null; // (1210-386) 바로안내에서 열 때의 내 자리
  let lmBn = null; // (1210-394) 바로안내가 알려 준 지금 자리 { lat, lng, est } (있으면 지도의 내 위치보다 먼저)
  function lmIsGj() {
    if (lmAt) return Math.hypot((lmAt.lat - 35.16) * 110.57, (lmAt.lng - 126.85) * 91) < 45;
    if (cur === 'gwangju') return true;
    if (/^(sudo|capital|seoul|incheon|suwon)/.test(String(cur))) return false;
    const near = (q, lat, lng, km) => q && Math.hypot((q.lat - lat) * 110.57, (q.lng - lng) * 91) < km;
    const c = kkLL(W / 2, H / 2);
    if (near(c, 35.16, 126.85, 45)) return true;
    if (near(c, 37.55, 126.98, 80)) return false;
    return near(me, 35.16, 126.85, 45);
  }
  function lmOpen() {
    cssAdd(); if (!lm.el) lmBuild();
    const gjSrc = lmIsGj() ? lmGjSrc() : null, src = gjSrc || LM_SRC, title = gjSrc ? '🚇 광주 도시철도 노선도' : '🚇 수도권 전철 노선도';
    lm.el.querySelector('.lm-h b').textContent = title; lm.img.alt = title.slice(3);
    lm.el.querySelector('.lm-src').textContent = gjSrc ? '노선 모양·역 위치 © OpenStreetMap · 2호선은 공사 중이라 빠져 있어요' : LM_CREDIT;
    lm.el.hidden = false;
    if (lm.img.getAttribute('src') !== src) { const m = lm.el.querySelector('.lm-msg'); m.hidden = false; m.textContent = '노선도 받는 중…'; lm.iw = 0; lmMeAt = null; lm.img.style.transform = 'scale(0)'; lm.img.src = src; lmMePlace(); lm.el.querySelector('.lm-mec').hidden = true; }
    else { lmFit(); lmMeUpdate(); }
    if (!me && !lmBn) locStart(); // 내 위치를 아직 모르면 받기 시작 (오면 setMe가 📍를 그림)
  }
  function lmClose() { if (!lm.el || lm.el.hidden) return false; lm.el.hidden = true; lmAt = lmBn = null; if (window.navKit && navKit.histSync) setTimeout(navKit.histSync, 0); return true; }
  // ---------- 📍 노선도 위 내 위치 (2026-12-08) ----------
  // 지금 연 노선도의 역 가운데 내 위치에서 가장 가까운 역이 2km 안이면 그 역에 📍 (광주에 있으면 수도권 노선도엔 표시 안 함)
  // 수도권 노선도: 그림(SVG) 속 역 이름 글자의 자리·기울기로 이름표 상자를 계산 · 광주 노선도: 앱이 그린 역 동그라미 자리
  // 📍는 노선도 그림 밖(위)에 따로 얹어서 확대·축소해도 크기가 그대로
  const LM_ME_KM = 2;
  const lmNm = s => String(s).replace(/\s/g, '').replace(/\(.*?\)/g, '').replace(/[·.]/g, '').replace(/역$/, ''); // (1210-412) 4·19 = 4.19
  let lmLabs = null, lmLabsP = null;
  function lmLabels() { // 수도권 노선도 역 이름표: 이름 → { x, y(가운데), top(위 끝) } (그림 좌표)
    if (lmLabs) return Promise.resolve(lmLabs);
    return lmLabsP || (lmLabsP = fetch(LM_SRC).then(r => r.text()).then(svg => {
      const m = new Map();
      // (1210-412) 서울교통공사 그림: 역 이름 글자마다 data-b="x,y,너비,높이"(저장할 때 잰 글자 상자, 그림 단위) · 그림 크기는 viewBox의 몇 배인지(sc)
      const W = +(/<svg\b[^>]*\bwidth="([\d.]+)/.exec(svg) || [])[1], VB = /<svg\b[^>]*\bviewBox="[\d.\s-]+?\s([\d.]+)\s+[\d.]+"/.exec(svg), sc = W && VB ? W / +VB[1] : 1;
      for (const t of svg.matchAll(/<text\b([^>]*\bdata-b="([^"]+)"[^>]*)>([\s\S]*?)<\/text>/g)) {
        // 두 줄 이름은 아랫줄이 먼저 적혀 있어서("문화공원" "동대문역사") 거꾸로 이은 이름도 같이 · 4·19 = 4.19
        const [x, y, w, h] = t[2].split(',').map(Number); if (!(w > 0)) continue;
        const ps = t[3].includes('<tspan') ? [...t[3].matchAll(/<tspan\b[^>]*>([^<]*)<\/tspan>/g)].map(p => p[1]) : [t[3].replace(/<[^>]+>/g, '')];
        for (const nm of [ps.join(''), [...ps].reverse().join('')].map(s => lmNm(s.replace(/[·.]/g, '')))) if (nm && !m.has(nm)) m.set(nm, { x: (x + w / 2) * sc, y: (y + h / 2) * sc, top: y * sc });
      }
      if (m.size) return (lmLabs = m);
      for (const t of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
        const tm = /matrix\(([^)]+)\)/.exec(t[1]); if (!tm) continue;
        const [a, b, c, d, e, f] = tm[1].trim().split(/[\s,]+/).map(Number);
        const parts = t[2].includes('<tspan') ? [...t[2].matchAll(/<tspan\b([^>]*)>([^<]*)<\/tspan>/g)].map(p => ({ x: +(/\bx="([-\d.]+)"/.exec(p[1]) || [0, 0])[1], y: +(/\by="([-\d.]+)"/.exec(p[1]) || [0, 0])[1], s: p[2].trim() }))
          : [{ x: 0, y: 0, s: t[2].replace(/<[^>]+>/g, '').trim() }];
        const name = lmNm(parts.map(p => p.s).join('')); if (!name || m.has(name)) continue;
        // 글자 상자(글자 크기 20: 한글 1칸, 숫자·영문 0.6칸) → 기울기(matrix) 적용한 네 모서리
        const pts = [];
        for (const p of parts) { const w = [...p.s].reduce((s, ch) => s + (/[가-힣]/.test(ch) ? 20 : 12), 0); for (const [lx, ly] of [[p.x, p.y - 17], [p.x + w, p.y - 17], [p.x, p.y + 4], [p.x + w, p.y + 4]]) pts.push([a * lx + c * ly + e, b * lx + d * ly + f]); }
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        m.set(name, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, top: Math.min(...ys) });
      }
      return (lmLabs = m);
    }).catch(e => { lmLabsP = null; throw e; }));
  }
  let lmGjPos = null; // 광주 노선도 역 동그라미: 이름 → { x, y, top } (lmGjSrc가 채움)
  // 📍 자리 찾기: 이 노선도에 그 역이 있어야 함 (가까운 역부터 2km 안에서)
  async function lmMeFind() {
    const me0 = lmBn || me; if (!me0) return null;
    const gj = lm.img.getAttribute('src') === lmGj;
    let SD; try { SD = await subLoad(); } catch { return null; }
    const pos = gj ? lmGjPos : await lmLabels().catch(() => null); if (!pos) return null;
    const near = SD.S.filter(s => gj ? s[3].split(',').includes('G1') : !s[3].split(',').includes('G1'))
      .map(s => ({ n: s[0], km: kmBetween(me0.lat, me0.lng, s[1] / 1e5, s[2] / 1e5) })).filter(s => s.km <= LM_ME_KM).sort((a, b) => a.km - b.km);
    for (const s of near) {
      const p = pos.get(lmNm(s.n)); if (!p) continue;
      if (gj && lmGjGeo) { const g = lmGjGeo(me0.lat, me0.lng); return { x: g.x, y: g.y, top: g.y - 10, n: s.n, km: s.km }; } // 광주: 선 위 실제 내 자리
      return { ...p, n: s.n, km: s.km };
    }
    return null;
  }
  let lmMeAt = null, lmMeRun = 0;
  async function lmMeUpdate() {
    if (!lm.el || lm.el.hidden) return;
    const run = ++lmMeRun, at = await lmMeFind(); if (run !== lmMeRun) return;
    lmMeAt = at;
    const chip = lm.el.querySelector('.lm-mec');
    chip.hidden = !at;
    if (at) chip.innerHTML = `<i></i>${lmBn && lmBn.est ? '어림한 위치' : '내 위치'} · <b>${String(at.n).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/역$/, '')}역</b> ${lmBn && lmBn.est ? '근처' : at.km < 1 ? Math.round(at.km * 100) * 10 + 'm' : at.km.toFixed(1) + 'km'}`;
    lmMePlace();
  }
  // 그림이 움직일 때마다 📍 자리를 화면 좌표로 (그림 좌표 × 배율 + 이동)
  function lmMePlace() {
    const pin = lm.el && lm.el.querySelector('.lm-me'); if (!pin) return;
    if (!lmMeAt || !lm.iw) { pin.hidden = true; return; }
    const sx = lm.tx + lmMeAt.x * lm.k, sy = lm.ty + lmMeAt.y * lm.k, top = lm.ty + lmMeAt.top * lm.k;
    pin.hidden = false;
    pin.classList.toggle('lbl', lm.img.getAttribute('src') !== lmGj && lm.k > 0.45); // 수도권: 역 이름이 크게 보이면 가운데 점은 빼서 이름을 가리지 않게
    pin.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
    pin.style.setProperty('--lift', `${Math.max(6, sy - top + 4).toFixed(1)}px`); // 핀 끝이 역 이름 바로 위를 가리키게
  }
  // 📍 칩을 누르면 그 역이 화면 가운데 오게 (작으면 읽을 만큼 확대)
  function lmMeGo() {
    if (!lmMeAt || !lm.iw) return;
    // 수도권: 역 이름이 약 16px로 읽힐 만큼(그림 배율 0.8) · 광주: 역 이름이 약 16px (그림 배율 0.9), 적어도 전체 보기의 2배
    const r = lm.v.getBoundingClientRect(), want = lm.img.getAttribute('src') === lmGj ? Math.max(0.9, lm.base * 2) : 0.8;
    const k = Math.max(lm.k, Math.min(lm.kMin * 14, want));
    lm.k = k; lm.tx = r.width / 2 - lmMeAt.x * k; lm.ty = r.height / 2 - lmMeAt.y * k; lmApply(true);
  }
  // ---------- 🗺 카카오 지도 이어보기: 우리 지도를 끝까지 확대한 뒤 더 확대하면 같은 자리를 카카오 지도로 (골목·건물·상호) ----------
  // 들어갈 때: 우리 지도와 같은 배율(Lmax 단계)로 띄운 뒤 누른 곳을 붙잡고 한 단계 더 확대.
  // 카카오에서는 도시가 다 보일 만큼까지는 마음껏 줄이고 늘림. 도 단위가 보일 만큼(KK_BACK_MPP) 줄이거나
  // '↩ 간략 지도'(또는 휴대폰 뒤로 가기)를 누르면, 보던 자리를 가운데로 우리 지도에 돌아옴
  const KK_BACK_MPP = 250; // 카카오에서 이만큼(1px당 m) 줄이면 우리 지도로
  // (1210-303) 전국 버튼: 가운데 자리 · 카카오 13단계(눈금 64km, 휴대폰 화면에 제주~휴전선이 들어옴) / 아이콘 = 우리나라 윤곽 + 제주 (이모티콘 아님)
  const KK_KR = { lat: 36.1, lng: 127.8, lv: 13 };
  const KK_KR_SVG = '<svg viewBox="3.5 0 17 24" width="20" height="28" fill="rgba(47,123,255,.14)" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8.6 4.8 9.8 2.9 12.6 2.7 13.7 1.8 14.5 3.3 16 5.6 17 7.8 17.1 10.1 17.4 11.5 17 13.5 16 15.1 14.5 16 12.6 15.8 11.4 16.6 10.1 17.3 8.3 18.1 7.4 17 7.7 15.1 8 13.2 8.6 11.6 8 10.5 6.9 9 8 7.8 9.1 7.8 8.3 6.1Z"/><ellipse cx="8.3" cy="21.5" rx="1.8" ry=".8"/></svg>';
  const kk = { on: false, busy: false, el: null, map: null, me: null, Lmax: 0, mpp1: 0, follow: false, nv: false };
  // ---------- (1210-418) 네이버 지도: 설정에서 지도를 네이버로 고르면 카카오 지도 대신 ----------
  //   카카오 지도 SDK와 같은 이름·쓰는 법으로 감싸서 아래 코드는 그대로 씀. 좌표(LatLng)·영역(LatLngBounds)·장소 찾기(services)는 늘 카카오 것
  //   KX(): 지금 열린 지도의 SDK (카카오 지도면 카카오 그대로)
  let NK = null;
  const KX = () => kk.nv && NK ? NK : window.kakao.maps;
  function nkMake() {
    const kM = window.kakao.maps, nM = naver.maps, ev = nM.Event;
    const toN = l => new nM.LatLng(l.getLat(), l.getLng()), toK = c => new kM.LatLng(c.y, c.x);
    const ZL = 20; // 네이버 확대 = 20 − 카카오 단계 (카카오 3단계 ≈ 네이버 17: 1px ≈ 1m)
    class Map {
      constructor(el, o) {
        this.el = el; this.L = {};
        this.n = new nM.Map(el, { center: toN(o.center), zoom: ZL - o.level, minZoom: 6, maxZoom: ZL - 1, scaleControl: false, mapDataControl: false, zoomControl: false });
      }
      on(name, f) {
        // 누를 수 있는 덧그림(핀 등)을 누른 것은 지도 누름이 아님 (카카오 clickable: true)
        if (name === 'click') ev.addListener(this.n, 'click', e => { const t = e.pointerEvent && e.pointerEvent.target; if (t && t.closest && t.closest('.nk-clk')) return; f({ latLng: toK(e.coord) }); });
        else ev.addListener(this.n, name, () => f());
      }
      getLevel() { return ZL - this.n.getZoom(); }
      setLevel(l, o) {
        const z = Math.max(6, Math.min(ZL - 1, ZL - l)), z0 = this.n.getZoom(); if (z === z0) return;
        if (o && o.anchor) { // 그 자리를 붙잡고 확대·축소
          const pr = this.n.getProjection(), a = pr.fromCoordToOffset(toN(o.anchor)), s = Math.pow(2, z - z0), cc = pr.fromCoordToOffset(this.n.getCenter()), w = cc.x, h = cc.y; // 같은 기준끼리
          this.n.morph(pr.fromOffsetToCoord(new nM.Point(a.x + (w - a.x) / s, a.y + (h - a.y) / s)), z); return;
        }
        this.n.setZoom(z, !!(o && o.animate));
      }
      getCenter() { return toK(this.n.getCenter()); }
      setCenter(l) { this.n.setCenter(toN(l)); }
      panTo(l) { this.n.panTo(toN(l)); }
      panBy(x, y) { this.n.panBy(new nM.Point(x, y)); }
      relayout() { try { this.n.autoResize(); } catch { try { this.n.setSize(new nM.Size(this.el.clientWidth, this.el.clientHeight)); } catch {} } }
      // 화면(지도 칸) 안 자리: 네이버 offset은 지도 판의 처음 자리 기준이라 멀리 옮긴 뒤엔 화면과 안 맞음 → 지금 가운데와의 차이로 (1210-419: 카드 열고 닫을 때 무안까지 튀던 것)
      cpt(l) { const p = this.n.getProjection(), q = p.fromCoordToOffset(toN(l)), o = p.fromCoordToOffset(this.n.getCenter()), s = this.n.getSize(); return { x: q.x - o.x + s.width / 2, y: q.y - o.y + s.height / 2 }; }
      getProjection() { return { containerPointFromCoords: l => this.cpt(l) }; }
      getBounds() { const b = this.n.getBounds(), s = b.getSW ? b.getSW() : b.getMin(), e = b.getNE ? b.getNE() : b.getMax(); return new kM.LatLngBounds(new kM.LatLng(s.y, s.x), new kM.LatLng(e.y, e.x)); }
      setBounds(b, t = 0, r = 0, bt = 0, l = 0) { this.n.fitBounds(new nM.LatLngBounds(toN(b.getSouthWest()), toN(b.getNorthEast())), { top: t, right: r, bottom: bt, left: l }); }
      setMapTypeId(id) { this.n.setMapTypeId(id === kM.MapTypeId.HYBRID ? nM.MapTypeId.HYBRID : nM.MapTypeId.NORMAL); }
      lay(id) { const k = id === kM.MapTypeId.TRAFFIC ? 'tf' : 'sv'; return this.L[k] || (this.L[k] = k === 'tf' ? new nM.TrafficLayer({ interval: 300000 }) : new nM.StreetLayer()); } // 🚦 교통 · 🛣 거리뷰 길
      addOverlayMapTypeId(id) { this.lay(id).setMap(this.n); }
      removeOverlayMapTypeId(id) { this.lay(id).setMap(null); }
      setDraggable(v) { this.n.setOptions({ draggable: v }); }
      setZoomable(v) { this.n.setOptions({ scrollWheel: v, pinchZoom: v, disableDoubleTapZoom: !v, disableDoubleClickZoom: !v }); }
      destroy() { try { this.n.destroy(); } catch {} }
    }
    // 덧그림 (카카오 CustomOverlay): 내 위치 · 출발/도착 · 주변 찾기 핀 등. 가로 xAnchor · 세로 yAnchor (0~1)
    class Co {
      constructor(o) {
        const w = this.w = document.createElement('div'); w.className = 'nk-co' + (o.clickable ? ' nk-clk' : ''); w.style.cssText = 'position:absolute;left:0;top:0;width:max-content';
        this.xa = o.xAnchor != null ? o.xAnchor : 0.5; this.ya = o.yAnchor != null ? o.yAnchor : 0.5; this.pos = o.position; this.m = null; this.c = o.content;
        if (typeof o.content === 'string') w.innerHTML = o.content; else if (o.content) w.appendChild(o.content);
        this.setZIndex(o.zIndex || 0);
        const v = this.v = new nM.OverlayView(), me = this;
        v.onAdd = function () { this.getPanes().overlayImage.appendChild(w); };
        v.draw = function () { const p = this.getProjection(); if (!p || !me.pos) return; const q = p.fromCoordToOffset(toN(me.pos)); w.style.transform = `translate(${q.x}px,${q.y}px) translate(${-me.xa * 100}%,${-me.ya * 100}%)`; };
        v.onRemove = function () { w.remove(); };
        if (o.map) this.setMap(o.map);
      }
      setMap(m) { this.m = m || null; this.v.setMap(m ? m.n : null); }
      getMap() { return this.m; }
      setPosition(l) { this.pos = l; if (this.m) this.v.draw(); }
      getPosition() { return this.pos; }
      getContent() { return this.c; }
      setZIndex(z) { this.w.style.zIndex = z; }
    }
    // 핀 (카카오 Marker): 네이버 Marker는 GL 부분을 같이 받으면 자리가 두 번 더해져서 우리가 그린 핀으로
    const PIN = '<svg width="28" height="40" viewBox="0 0 28 40" aria-hidden="true"><path d="M14 39C14 39 2 24 2 14a12 12 0 0 1 24 0c0 10-12 25-12 25z" fill="#2f7bff" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#fff"/></svg>';
    class Mk extends Co {
      constructor(o) { const e = document.createElement('div'); e.innerHTML = PIN; e.style.cssText = 'line-height:0;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))'; super({ position: o.position, content: e, xAnchor: 0.5, yAnchor: 1, zIndex: o.zIndex || 0, map: o.map }); }
    }
    class Pl {
      constructor(o) { this.p = new nM.Polyline({ path: o.path.map(toN), strokeWeight: o.strokeWeight || 3, strokeColor: o.strokeColor || '#2f7bff', strokeOpacity: o.strokeOpacity != null ? o.strokeOpacity : 1, strokeStyle: o.strokeStyle || 'solid', strokeLineCap: 'round', strokeLineJoin: 'round', zIndex: o.zIndex || 0, clickable: false }); this.m = null; if (o.map) this.setMap(o.map); }
      on(name, f) { this.p.setOptions({ clickable: true }); ev.addListener(this.p, name, () => f()); }
      setMap(m) { this.m = m || null; this.p.setMap(m ? m.n : null); }
      getMap() { return this.m; }
      setPath(a) { this.p.setPath(a.map(toN)); }
    }
    return { LatLng: kM.LatLng, LatLngBounds: kM.LatLngBounds, MapTypeId: kM.MapTypeId, services: kM.services, Map, CustomOverlay: Co, Marker: Mk, Polyline: Pl, event: { addListener: (t, n, f) => t.on(n, f) } };
  }
  // 설정을 바꿨을 때: 지금 지도와 그 위 표시를 버리고 다음에 새로 만듦 (닫힌 뒤에만 부름)
  function kkReset() {
    kkFavClear();
    try { if (kk.me) kk.me.setMap(null); if (kk.pin) kk.pin.setMap(null); if (rt.dash) rt.dash.setMap(null); } catch {}
    kk.me = kk.pin = rt.dash = null;
    try { if (kk.map.destroy) kk.map.destroy(); } catch {}
    kk.map = null; kk.nv = false;
    const m = kk.el.querySelector('.kk-map'), n = document.createElement('div'); n.className = 'kk-map'; m.replaceWith(n);
  }
  // 🧭 길찾기 화면 (1206-210): a 출발 · b 도착 · mode car/bus/walk · 받은 경로 · 지도에 그린 선(ov)·출발/도착 표시(ends) · fol 🚶 지도로 따라가기
  // mode: 처음 열리는 탭 = 지난번에 누른 탭 (2026-12-10, 처음엔 자동차)
  const rt = { on: false, a: null, b: null, mode: (m => ['car', 'bus', 'walk'].includes(m) ? m : 'car')(localStorage.getItem('mv.rtMode')), car: null, bus: null, walk: null, n: 0, ov: [], ends: [], el: null, fol: false, fs: null, lock0: false, sky0: false, arrived: false };
  rt.mode0 = rt.mode; // 사용자가 누른 탭 (역·정류장처럼 도보로 정해 연 것은 기억하지 않음)
  // 카카오 지도 도구 줄: 🛰 스카이뷰(위성+도로 이름) · 🚦 교통(시내 도로까지 실시간 정체 색). 켜 둔 것은 다음에도
  const KK_OPT_KEY = 'map.kk.opt';
  const KK_STAR = '<path d="M12 2.600l2.900 5.900 6.500.950-4.700 4.580 1.110 6.470L12 17.440 6.190 20.500l1.110-6.470L2.600 9.450l6.500-.950z"/>';
  const kkOpt = { sky: false, tf: false };
  try { Object.assign(kkOpt, JSON.parse(localStorage.getItem(KK_OPT_KEY) || '{}')); } catch {}
  kkOpt.rvl = false; // 🛣 로드뷰 길은 누르는 동작이 바뀌어서 앱을 열 때마다 꺼진 채로
  // 주변 찾기 [카카오 분류 코드, 아이콘, 버튼 글자, 핀 색]
  //   WC 🚻 화장실은 카카오 분류가 없어서 공공데이터(toilet-data.js: 행정안전부 전국공중화장실표준데이터, 경로 지역만)에서 찾음
  //   💊 약국은 카카오에서 찾고, 영업시간은 국립중앙의료원 약국 정보(app.js navKit.pharmNear)에서 같은 약국을 찾아 붙임
  const KK_NB = [['WC', '🚻', '화장실', '#0284c7'], ['CS2', '🏪', '편의점', '#0f9d58'], ['PM9', '💊', '약국', '#059669'], ['SW8', '🚇', '역', '#2f7bff'], ['PK6', '🅿', '주차', '#1d4ed8'], ['OIL', '⛽', '주유', '#e8590c']]; // ⛽ 주유는 오피넷(가격·브랜드)으로 (예전 카카오 OL7로 불러도 같음)
  // ＋ 더보기를 누르면 둘째 줄에 나오는 분류
  const KK_EV = ['EV', '⚡', '충전소', '#0d9488']; // 🧭 네비 검색의 내 주변 · 위 버튼 줄의 ⚡ 충전소
  const KK_NB2 = [['FD6', '🍚', '식당', '#f97316'], ['CE7', '☕', '카페', '#8b5e3c'], ['AD5', '🏨', '숙박', '#7c3aed'], ['HP8', '🏥', '병원', '#dc2626'], ['BK9', '🏦', '은행', '#0e7490']];
  const KK_Q = ['Q', '🔎', '', '#db2777']; // 🔎 이 근처에서 찾기 핀
  const KK_BUS = ['BUS', '🚏', '정류장', '#16a34a']; // 🔍 검색 창의 내 주변 · 위 버튼 줄의 🚏 정류장 (핀을 누르면 앱의 정류장 카드)
  const kkAtMax = k => !!(W && fits[cur] && k >= kMax(cur) * 0.98);
  // 끝까지 확대했을 때 알려 주던 '더 확대하면 카카오 지도로 이어져요'는 뺌 (사용자 요청). 부르는 곳은 그대로 두고 아무것도 안 함
  function kkHint() {}
  const kkLL = (sx, sy) => { const x = (sx - cam.tx) / cam.k, y = (sy - cam.ty) / cam.k; return { lng: x / P.kx + P.lng0, lat: P.lat0 - y / P.ky }; };
  function kkBuild() {
    const d = document.createElement('div'); d.className = 'mv-kk'; d.hidden = true;
    d.innerHTML = `<div class="kk-map"></div><div class="kk-bar"><b>🗺 카카오 지도</b><small></small><button data-k="back">↩ 간략 지도</button></div>`
      // 도구 줄: 🛰 스카이뷰 · 🚦 시내 교통 (켜 둔 것은 기억) | 주변 찾기 (지하철역 · 주차장 · 주유소 · 편의점)
      // 첫 줄: 🔎 이 근처 · 🛰 · 🚦 · 🛣 로드뷰 길 | 🚇 · 🅿 · ⛽ · 🏪 · ＋ 더보기 / 둘째 줄(더보기): 🍚 · ☕ · 🏨 · 🏥 · 💊 · 🏦 / 찾기 칸
      + `<div class="kk-tools"><div class="kk-row"><button data-kx="q">🔎 이 근처</button><button data-kt="sky">🛰 스카이뷰</button><button data-kt="tf">🚦 교통</button><button data-kt="rvl">🛣 로드뷰 길</button><i></i>${[KK_BUS, KK_EV, ...KK_NB].map(([c, e, t]) => `<button data-kn="${c}">${e} ${t}</button>`).join('')}<button data-kx="more">＋ 더보기</button></div>` // 🚏 정류장 · ⚡ 충전소는 로드뷰 길 바로 뒤 (1206-207 요청)
      + `<div class="kk-row" data-r="more" hidden>${KK_NB2.map(([c, e, t]) => `<button data-kn="${c}">${e} ${t}</button>`).join('')}</div>`
      + `<form class="kk-q" hidden><input type="search" placeholder="이 근처에서 찾기 (예: 세차장, 타이어, 정비소)" autocomplete="off" enterkeyhint="search"><button>찾기</button><button type="button" data-kx="qx" class="qx" aria-label="닫기">✕</button></form></div>`
      + `<div class="mv-zoom"><button data-k="kr" title="전국 지도" aria-label="전국 지도" hidden>${KK_KR_SVG}</button>${navigator.geolocation ? '<button data-k="me" title="내 위치">◎</button>' : ''}<button data-k="in" title="확대">＋</button><button data-k="out" title="축소">−</button></div><div class="kk-pc" hidden></div><button type="button" class="kk-redo" hidden>🔄 이 화면에서 다시 찾기</button>`
      + `<button type="button" class="kk-sch" aria-label="장소 검색" title="장소 검색"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></button>`
      + `<button type="button" class="kk-fvb" aria-label="즐겨찾기 보기" title="즐겨찾기 보기" hidden><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${KK_STAR}</svg></button>`;
    root.appendChild(d); kk.el = d;
    // 위 버튼 줄 높이가 바뀌면(＋ 더보기 · 🔎 찾기 칸 · 화면 돌림) 🔄 다시 찾기 버튼도 바로 그 아래로 (지도를 움직일 때까지 가리지 않게)
    if (window.ResizeObserver) new ResizeObserver(() => kkRedoTop()).observe(d.querySelector('.kk-tools'));
    d.querySelector('.kk-q').addEventListener('submit', e => {
      e.preventDefault(); const i = e.target.querySelector('input'), q = i.value.trim();
      if (!q || !kk.on || !kk.map) return; i.blur(); kkFind(q);
    });
    d.addEventListener('click', e => {
      if (e.target.closest('.kk-redo')) { kkRedoGo(); return; } // 🔄 이 화면에서 다시 찾기
      if (e.target.closest('.kk-sch')) { const o = document.getElementById('openSearch'); if (o) o.click(); return; } // (1210-423) 큰 돋보기 = 위 🔍와 같음
      if (e.target.closest('.kk-fvb')) { kkFavTap(); return; } // (1210-438) 별 버튼
      if (cClick(kkC, e)) return; // 장소 카드 안 버튼 (🚌 · 정렬 · ✕)
      const t = e.target.closest('[data-kt]'); if (t && kk.on && kk.map) { kkLayer(t.dataset.kt, !kkOpt[t.dataset.kt]); return; }
      const x = e.target.closest('[data-kx]');
      if (x && kk.on && kk.map) {
        const k = x.dataset.kx, more = d.querySelector('[data-r="more"]'), f = d.querySelector('.kk-q');
        if (k === 'more') { more.hidden = !more.hidden; x.classList.toggle('on', !more.hidden); kkRedoTop(); }
        else if (k === 'q') { f.hidden = !f.hidden; x.classList.toggle('on', !f.hidden); if (!f.hidden) f.querySelector('input').focus(); else if (kkNb.code === 'Q') kkNearClear(); }
        else if (k === 'qx') { f.hidden = true; d.querySelector('[data-kx="q"]').classList.remove('on'); f.querySelector('input').blur(); if (kkNb.code === 'Q') kkNearClear(); }
        return;
      }
      const nb = e.target.closest('[data-kn]'); if (nb && kk.on && kk.map) { kkNear(nb.dataset.kn); return; }
      const b = e.target.closest('[data-k]'); if (!b || !kk.on || !kk.map) return;
      const k = b.dataset.k;
      if (k === 'back') return kkClose();
      if (k === 'kr') return kkKr();
      if (k === 'me') { if (!me) { toast('내 위치를 찾는 중…'); return; } kk.follow = rt.fol || follow || followPaused; kk.map.panTo(new (KX()).LatLng(me.lat, me.lng)); return; }
      kk.map.setLevel(kk.map.getLevel() + (k === 'in' ? -1 : 1), { animate: true });
    });
  }
  // (1210-303) 전국 버튼: 위 메뉴 [지도](카카오 지도에 묶인 화면)의 ◎ 위. 누르면 전국이 한 화면에(카카오 13단계 · 눈금 64km),
  //   한 번 더 누르면 지도를 처음 열 때 화면(내 위치 · 골목이 보이는 배율)으로. 손으로 다시 확대했으면 다음엔 또 전국으로.
  //   다른 화면의 카카오 지도는 그만큼 줄이면 간략 지도로 넘어가므로 버튼을 안 보임 (kk.nav = 묶인 화면 · 길찾기 중에도 숨김)
  // ---------- (1210-438) [지도] 탭: 즐겨찾기한 곳을 노란 별 + 이름으로 ----------
  //   별 버튼을 누르면 켜지고 모두 보이게 맞춤 · 다시 누르면 끔 (켠 것은 기억). 별을 누르면 장소 카드
  //   [지도] 탭에서만 (ctx.favTab): 빙구네비 화면 · 네비 내 주변 · 길찾기 중에는 안 나옴
  const kkFv = { on: false, ov: [], sig: '' };
  try { kkFv.on = localStorage.getItem('map.kk.fav') === '1'; } catch {}
  const kkFavCan = () => !!(kk.on && kk.map && kk.nav && !rt.on && ctx.favPlaces && (!ctx.favTab || ctx.favTab()));
  function kkFavClear() { kkFv.ov.forEach(o => { try { o.setMap(null); } catch {} }); kkFv.ov = []; kkFv.sig = ''; }
  function kkFavPaint() {
    const can = kkFavCan(), b = kk.el && kk.el.querySelector('.kk-fvb');
    if (b) { b.hidden = !can; b.classList.toggle('on', kkFv.on); }
    const L = can && kkFv.on ? ctx.favPlaces() : [], sig = L.map(p => [p.q, p.lat, p.lng].join()).join('|');
    if (sig !== kkFv.sig) {
      kkFavClear(); kkFv.sig = sig; const K = KX();
      kkFv.ov = L.map(p => {
        const w = document.createElement('div'), e = document.createElement('div'); w.className = 'kk-nbw'; e.className = 'kk-fv'; w.appendChild(e);
        e.innerHTML = `<svg viewBox="0 0 24 24" fill="#f5b400" stroke="#fff" stroke-width="1.500" stroke-linejoin="round" aria-hidden="true">${KK_STAR}</svg><b>${escH(p.q)}</b>`;
        e.addEventListener('click', ev => { ev.stopPropagation(); const pl = cPl(p); kk.follow = false; kkPin(pl); cSet(kkC, pl); });
        return new K.CustomOverlay({ position: new K.LatLng(+p.lat, +p.lng), content: w, xAnchor: 0, yAnchor: 0, zIndex: 4, clickable: true, map: kk.map });
      });
    }
    if (kkFv.ov.length) kkFavLay();
  }
  // 이름이 앞 별·이름과 겹치면 별만
  function kkFavLay() {
    const pr = kk.map.getProjection(), P = kkFv.ov.map(o => pr.containerPointFromCoords(o.getPosition())), B = P.map(q => [q.x - 17, q.y - 17, q.x + 17, q.y + 17]);
    kkFv.ov.forEach((o, i) => {
      const e = o.getContent().firstChild; if (!e.dataset.w) { const w = e.querySelector('b').offsetWidth; if (w) e.dataset.w = w; }
      const b = [P[i].x + 17, P[i].y - 13, P[i].x + 21 + (+e.dataset.w || 90), P[i].y + 13], hit = B.some((c, j) => j !== i && b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]);
      e.classList.toggle('dot', hit); if (!hit) B.push(b);
    });
  }
  function kkFavTap() {
    if (!kkFavCan()) return;
    const L = ctx.favPlaces(); if (!L.length) { toast('즐겨찾기한 곳이 없어요 · 검색 창에서 ☆를 누르면 여기에 나와요'); return; }
    kkFv.on = !kkFv.on; try { localStorage.setItem('map.kk.fav', kkFv.on ? '1' : '0'); } catch {}
    kkFavPaint();
    if (!kkFv.on) { toast('즐겨찾기 표시를 껐어요'); return; }
    toast(`즐겨찾기 ${L.length}곳을 지도에 표시해요`);
    const K = KX(); kk.follow = false; kk.kr = null; kkKrBtn(); kkPcHide();
    if (L.length === 1) { kk.map.setLevel(KK_PLACE_L); kk.map.setCenter(new K.LatLng(+L[0].lat, +L[0].lng)); return; }
    const b = new K.LatLngBounds(); L.forEach(p => b.extend(new K.LatLng(+p.lat, +p.lng)));
    const top = Math.round(kk.el.querySelector('.kk-tools').getBoundingClientRect().bottom - kk.el.getBoundingClientRect().top) + 40;
    kk.map.setBounds(b, top, 110, 60, 50); if (kk.map.getLevel() < KK_PLACE_L) kk.map.setLevel(KK_PLACE_L);
  }
  function kkKrBtn() {
    kkFavPaint();
    const b = kk.el && kk.el.querySelector('[data-k="kr"]'); if (!b) return;
    b.hidden = !(kk.nav && !rt.on); b.classList.toggle('on', !!kk.kr);
  }
  function kkKr() {
    if (!kk.on || !kk.map || !window.kakao) return;
    const K = KX();
    if (kk.kr && kk.map.getLevel() >= KK_KR.lv - 1) { // 전국을 보는 중 → 기본 화면
      const v = kk.kr; kk.kr = null;
      if (me) { kk.map.setLevel(KK_PLACE_L); kk.map.setCenter(new K.LatLng(me.lat, me.lng)); kk.follow = follow || followPaused; kkMe(); }
      else { kk.map.setLevel(v.lv); kk.map.setCenter(new K.LatLng(v.lat, v.lng)); toast('내 위치를 찾는 중… · 보던 자리로 돌아왔어요'); } // 내 위치를 아직 모름: 누르기 전 자리로
    } else {
      const c = kk.map.getCenter();
      kk.kr = { lat: c.getLat(), lng: c.getLng(), lv: Math.min(kk.map.getLevel(), KK_KR.lv - 2) };
      kk.follow = false; kkPcHide();
      kk.map.setLevel(KK_KR.lv); kk.map.setCenter(new K.LatLng(KK_KR.lat, KK_KR.lng));
    }
    kkKrBtn();
  }
  // 지금 카카오 배율에서 화면 1px이 몇 m인지 (위도 0.01° = 1113.2m를 화면에 찍어 봄)
  function kkMpp() {
    const K = KX(), pr = kk.map.getProjection(), c = kk.map.getCenter();
    const a = pr.containerPointFromCoords(c), b = pr.containerPointFromCoords(new K.LatLng(c.getLat() + 0.01, c.getLng()));
    return 1113.2 / Math.max(1e-6, Math.abs(b.y - a.y));
  }
  // 끝까지 확대한 뒤 더 확대하면(＋·두 번 탭·두 손가락·휠·따라가기 중 ＋) 바로 넘어가지 않고 먼저 물어봄.
  // [전환] = 카카오 지도로, [아니요] = 그대로 (10초 동안은 다시 묻지 않음). 6초 안에 안 누르면 저절로 닫힘.
  // 🔍 검색·[🗺 카카오 지도에서 보기]처럼 직접 고른 것은 묻지 않고 바로 엶
  const kkAskSt = { el: null, sx: 0, sy: 0, t: 0, no: 0 };
  function kkAsk(sx, sy) {
    if (kk.on || kk.busy || !W || Date.now() - kkAskSt.no < 10000) return;
    const a = kkAskSt;
    if (!a.el) {
      a.el = document.createElement('div'); a.el.className = 'mv-kkask'; a.el.hidden = true;
      a.el.innerHTML = '<b>🗺 상세지도로 전환할까요?</b><div><button data-ka="no">아니요</button><button data-ka="yes" class="y">전환</button></div>';
      a.el.addEventListener('click', e => {
        const b = e.target.closest('[data-ka]'); if (!b) return;
        kkAskHide();
        if (b.dataset.ka === 'yes') kkOpen(a.sx, a.sy); else a.no = Date.now();
      });
      root.appendChild(a.el);
    }
    a.sx = sx; a.sy = sy; a.el.hidden = false;
    clearTimeout(a.t); a.t = setTimeout(kkAskHide, 6000);
  }
  function kkAskHide() { const a = kkAskSt; clearTimeout(a.t); if (a.el) a.el.hidden = true; }
  // place: 🔍 검색으로 고른 곳 { q, lat, lng, … } → 그 자리를 가운데로 열고 거리 이름이 보일 만큼 확대한 뒤 장소 카드
  async function kkOpen(sx, sy, place) {
    kkAskHide();
    if (kk.on || kk.busy || !W) return;
    const fol = !place && (follow || followPaused) && me;
    const c = place ? { lat: place.lat, lng: place.lng } : fol ? { lat: me.lat, lng: me.lng } : kkLL(W / 2, H / 2), at = place || fol ? c : kkLL(sx, sy);
    const ourMpp = 1000 / Math.min(cam.k, kMax(cur));
    kk.busy = true;
    if (!(window.kakao && window.kakao.maps && window.kakao.maps.Map)) toast('카카오 지도 여는 중…');
    try { await kkLoad(); } catch { kk.busy = false; toast('카카오 지도를 열지 못했어요 · 인터넷 연결을 확인해 주세요'); return; }
    // (1210-418) 설정이 네이버면 네이버 지도 (안 오면 카카오로). 설정을 바꿨으면 지도를 새로 만듦
    const wantNv = mvProv('mv.map') === 'nv' && !window.__nvBad;
    if (kk.map && kk.nv !== wantNv) kkReset();
    if (!kk.map) { kk.nv = false; if (wantNv) try { await nvReady(() => naver.maps.Map && naver.maps.OverlayView, 8000); NK = NK || nkMake(); kk.nv = true; } catch { toast('네이버 지도가 안 와서 카카오 지도로 보여 드려요'); } }
    kk.busy = false;
    if (kk.on || !mapShown) return;
    const K = KX(), ll = p => new K.LatLng(p.lat, p.lng);
    stopAnim(); plCard(null);
    const tt = root.querySelector('.mv-toast'); if (tt && /^카카오 지도 여는|^더 확대하면/.test(tt.textContent)) tt.hidden = true;
    kk.el.hidden = false; kk.el.classList.remove('out'); root.classList.add('kkon'); kk.on = true; kk.follow = !!fol;
    if (!kk.map) {
      kk.el.querySelector('.kk-bar b').textContent = kk.nv ? '🗺 네이버 지도' : '🗺 카카오 지도';
      kk.map = new K.Map(kk.el.querySelector('.kk-map'), { center: ll(c), level: 3 });
      kk.mpp1 = kkMpp() / 4; // 1단계 배율 (한 단계마다 2배)
      K.event.addListener(kk.map, 'dragstart', () => { kk.follow = false; }); // 손으로 옮기면 내 위치 따라가기는 멈춤 (◎로 다시)
      // 누른 곳: 핀 + 가장 가까운 장소 카드 (🛣 로드뷰 길을 켠 동안은 그 자리 로드뷰)
      K.event.addListener(kk.map, 'click', e => kkOpt.rvl ? rvAt(e.latLng) : rt.on ? null : kkPick(e.latLng)); // 🧭 길찾기 화면에서는 장소 카드를 띄우지 않음
      // 도 단위가 보일 만큼(1px ≈ 250m 이상, 눈금 20km쯤) 줄이면 우리 지도로 (그보다 가까이는 카카오에서 마음껏)
      K.event.addListener(kk.map, 'zoom_changed', () => { if (kk.kr && kk.map.getLevel() < KK_KR.lv - 1) { kk.kr = null; kkKrBtn(); } if (kk.on && !kk.lock && kk.mpp1 * Math.pow(2, kk.map.getLevel() - 1) >= KK_BACK_MPP) { kkClose(); return; } kkRedoZoom(); });
      kkLayer('sky', kkOpt.sky, true); kkLayer('tf', kkOpt.tf, true); // 켜 두었던 스카이뷰·교통
      K.event.addListener(kk.map, 'idle', () => { kkNbLayout(); kkFavPaint(); if (kk.dragged) { kk.dragged = false; kkRedoCheck(); } }); // 주변 찾기 핀 이름표 다시 (겹치면 아이콘만)
      // 손으로 끈 것만 🔄 다시 찾기 판단 (찾기가 넓힌 것·◎·확대는 아님). idle이 늦거나 먼저 와도 놓치지 않게 dragend 뒤에도 한 번 더
      K.event.addListener(kk.map, 'dragend', () => { kk.dragged = true; setTimeout(kkRedoCheck, 350); });
    } else kk.map.relayout();
    kk.Lmax = Math.max(2, Math.min(13, 1 + Math.round(Math.log2(ourMpp / kk.mpp1))));
    kk.kr = null; kkKrBtn(); // (1210-303) 전국 버튼: 묶인 화면([지도])에서만 보임
    // (1210-292) 위 메뉴 [지도] · 내 주변(내 위치로 여는 것): 넓은 배율(간략 지도와 같은 크기)을 거치지 않고 바로 내 위치 3단계로
    //   예전엔 넓은 배율로 먼저 띄운 뒤 확대해서, 전국이 보이는 지도가 잠깐 보였다가 바뀌었음
    if (place && place.me) { if (kk.map.getLevel() !== KK_PLACE_L) kk.map.setLevel(KK_PLACE_L); kk.map.setCenter(ll(c)); kkMe(); kkPlace(place); return; }
    kk.map.setLevel(kk.Lmax); kk.map.setCenter(ll(c));
    kkMe();
    requestAnimationFrame(() => { if (!kk.on) return; if (place) kkPlace(place); else kk.map.setLevel(kk.Lmax - 1, { animate: true, anchor: ll(at) }); });
  }
  // ---------- 🔍 검색으로 고른 곳 ----------
  // 우리 지도에서 그곳이 들어 있는 지도로 바꾸고 끝까지 확대해 날아간 뒤 카카오 지도로 이어서 열고 📍 핀 + 장소 카드.
  // 카카오 지도가 이미 열려 있으면 거기서 바로 옮김
  const KK_PLACE_L = 3; // 카카오 3단계: 1px ≈ 1m, 골목·상호가 보임
  function srchGo(p) {
    if (!built || !W || !isFinite(p.lat) || !isFinite(p.lng)) return;
    if (kk.on && kk.map) { kkPlace(p); return; }
    if (root.classList.contains('wxon')) { wxGo(p); return; } // 날씨 화면: 그곳 근처 날씨 카드
    lmClose(); plOpen(false); stopFollow();
    const L = ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo'].find(n => inBox(n, p.lat, p.lng, 0)) || 'korea';
    // 그 지도를 아직 못 받았으면 지금 지도에서 그대로 카카오로 (기다리지 않음)
    const L2 = ensureLayer(L) ? L : cur;
    if (L2 !== cur) show(L2, false, 'keep');
    const x = px(p.lng), y = py(p.lat), k = kMax(L2);
    toast(`🔍 ${p.q} 찾아가는 중…`);
    let done = false; const go = () => { if (done) return; done = true; if (mapShown && !kk.on) kkOpen(W / 2, H / 2, p); };
    flyTo({ k, tx: W / 2 - x * k, ty: H / 2 - y * k }, 650, go);
    setTimeout(() => { if (!done && !kk.on) { finishAnim(); go(); } }, 1400); // 손가락이 닿아 날아가기가 끊겨도 열리게
  }
  // ---------- 장소 카드: 카카오 지도 위 카드(kkC)와 우리 지도의 🚇 역 카드(sbC)가 같이 씀 ----------
  // 이름 · 상세(분류·직선거리·도로명/지번·📞·카카오 상세·네이버 상세) · 🚗 예상 시간 · 길찾기 버튼 · 🚌 대중교통(네비와 같은 모양)
  // n: 카드를 새로 열 때마다 +1 (늦게 온 답이 다른 곳 카드에 그려지지 않게)
  const kkC = { n: 0, pl: null, car: null, bus: null };
  const sbC = { n: 0, pl: null, car: null, bus: null, s: null, lm: null }; // s = 🚇 역, lm = 랜드마크(HOME·자동차매매단지)
  // wc: 🚻 공중화장실 자료 한 줄(toilet-data.js) · ph: 💊 약국 영업시간
  const cPl = p => ({ q: p.q, lat: +p.lat, lng: +p.lng, ad: p.ad || (p.addr && !/^지번 /.test(p.addr) ? p.addr : ''), cat: p.cat || '', tel: p.tel || '', url: p.url || '', kid: p.kid || '', cats: p.cats || '', road: p.road || '', jib: p.jib || '', sw: !!p.sw, wc: p.wc || null, ph: p.ph || null });
  // 새 장소: 받아 둔 🚌이 있으면 바로, 🚗 시간 계산, 상세가 모자라면 카카오에서 채움
  // (2026-12-10) 카드를 열 때 경로를 부르지 않음: 가는 길은 [경로 안내] → 길찾기 화면에서
  function cSet(C, pl, mc) {
    const n = ++C.n; C.pl = pl; C.car = null; C.bus = null; if (C === kkC) C.me = mc || null; // mc: 카카오 지도 위의 내 위치 카드 (1210-428)
    cPaint(C); cDetail(C, n);
    return n;
  }
  // 🔍 날씨 화면에서 고른 곳: 그곳이 들어 있는 지도로 옮겨 📍 잠깐 표시(15초) + 가장 가까운 도시 날씨 카드(index.html)
  const srPin = { el: null, x: 0, y: 0, t: 0 };
  function srPinDraw() { if (srPin.el && !srPin.el.hidden) srPin.el.style.transform = `translate(${(srPin.x * cam.k + cam.tx).toFixed(1)}px, ${(srPin.y * cam.k + cam.ty).toFixed(1)}px)`; }
  function wxGo(p) {
    lmClose(); plOpen(false); stopFollow();
    const L = ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo'].find(n => inBox(n, p.lat, p.lng, 0)) || 'korea', L2 = ensureLayer(L) ? L : cur;
    if (L2 !== cur) show(L2, false, 'keep');
    const x = px(p.lng), y = py(p.lat), k = Math.min(kMax(L2), fits[L2].k * (L2 === 'korea' ? 3 : 1.6));
    if (!srPin.el) { const e = document.createElement('div'); e.className = 'mv-srpin'; e.innerHTML = '<div><span></span><b>📍</b></div>'; root.appendChild(e); srPin.el = e; }
    srPin.x = x; srPin.y = y; srPin.el.querySelector('span').textContent = p.q; srPin.el.hidden = false;
    clearTimeout(srPin.t); srPin.t = setTimeout(() => { srPin.el.hidden = true; }, 15000);
    // 아래에서 올라오는 날씨 카드에 가리지 않게 화면 위쪽(32%)에
    let done = false; const go = () => { if (done) return; done = true; srPinDraw(); if (ctx.onWxSearch) ctx.onWxSearch(p, L2); };
    flyTo({ k, tx: W / 2 - x * k, ty: H * 0.32 - y * k }, 650, go);
    setTimeout(() => { if (!done) { finishAnim(); go(); } }, 1400);
  }
  function kkPlace(p) {
    if (p.me && rt.on) return; // 🧭 길찾기 화면을 보는 중: 늦게 온 '내 위치로 카카오 지도'가 경로 화면을 옮기지 않게
    const K = KX(), ll = new K.LatLng(p.lat, p.lng);
    kk.follow = false;
    kk.map.setCenter(ll);
    if (kk.map.getLevel() !== KK_PLACE_L) kk.map.setLevel(KK_PLACE_L, { animate: true });
    if (p.me && !p.mc) { kkPcHide(); return; } // 내 위치 카드의 🗺 상세지도보기: 파란 점 자리로만 (카드 없이)
    const pl = cPl(p); if (p.mc) { if (kk.pin) kk.pin.setMap(null); } else kkPin(pl); // 내 위치는 파란 점이 있어서 핀 없이
    const n = cSet(kkC, pl, p.mc);
    kkC.ext = p.ext ? n : 0; // (2026-12-10) 다른 화면(오더 주소 핀 등)에서 연 카드: ✕·뒤로 가기 → 그 화면으로
    // 장소가 아래 카드에 가리지 않게: 위쪽 바와 카드 사이 가운데로
    setTimeout(() => {
      if (n !== kkC.n || !kk.on) return;
      const pc = kk.el.querySelector('.kk-pc'), top = 64, bot = H - (pc.hidden ? 0 : pc.offsetHeight + 12);
      const want = Math.max(top + 40, (top + bot) / 2), now = kk.map.getProjection().containerPointFromCoords(ll).y;
      if (Math.abs(now - want) > 8) kk.map.panBy(0, Math.round(now - want));
    }, 420);
  }
  // 상세(전화·분류 전체·도로명/지번·카카오 장소 번호)가 없으면 카카오에서 같은 자리의 같은 이름을 찾아 채움 (없으면 주소만)
  // 🚇 역은 이름이 '강남역 2호선'처럼 달라서 지하철역 분류에서 가장 가까운 것
  async function cDetail(C, n) {
    const p = C.pl; if (!p || p.url || p.wc) return; // 🚻 화장실은 공공데이터 주소 그대로 (카카오 장소가 아님)
    try { await kkLoad(); } catch { return; }
    if (n !== C.n) return;
    const K = KX(), S = K.services;
    const fill = d => { if (n !== C.n || !C.pl) return; Object.assign(C.pl, d); cPaint(C); };
    const addr = () => { if (p.road || p.jib) return; new S.Geocoder().coord2Address(p.lng, p.lat, (d, st) => { const a = st === S.Status.OK && d[0]; if (a) fill({ road: a.road_address ? a.road_address.address_name : '', jib: a.address ? a.address.address_name : '' }); else if (C.me) fill({ noad: true }); }); };
    if (C.me) { addr(); return; } // 내 위치: 이름으로 찾지 않고 주소만
    const nm = String(p.q || '').replace(/\s+/g, ''), base = nm.replace(/역$/, '');
    const ok = x => p.sw ? x.place_name.replace(/\s+/g, '').startsWith(base) : x.place_name.replace(/\s+/g, '') === nm && +x.distance < 300;
    new S.Places().keywordSearch(p.sw ? base + '역' : p.q, (d, st) => {
      const b = st === S.Status.OK && d.find(ok);
      if (b) fill({ tel: b.phone || '', url: b.place_url || '', kid: b.id || '', cats: b.category_name || '', road: b.road_address_name || p.road, jib: b.address_name || p.jib });
      else addr();
    }, { location: new K.LatLng(p.lat, p.lng), radius: p.sw ? 700 : 300, sort: S.SortBy.DISTANCE, size: p.sw ? 10 : 5, ...(p.sw ? { category_group_code: 'SW8' } : {}) });
  }
  // 🧭 네비 내 주변: 간략 지도를 거치지 않게 카카오 지도 칸을 먼저 띄워 둠 (카카오 지도가 열리면 그 자리에 그대로)
  function kkPre() { if (!kk.el || kk.on) return; kk.el.hidden = false; kk.el.classList.remove('out'); root.classList.add('kkon'); }
  function kkPreOff() { if (!kk.el || kk.on || kk.el.hidden) return; kk.el.hidden = true; root.classList.remove('kkon'); if (ctx.onKk) ctx.onKk(false); }
  function kkClose() {
    if (!kk.on) return;
    rtClose(); rvClose(); kkNearClear();
    kk.on = false; root.classList.remove('kkon'); kkPcHide(); kkFavPaint();
    if (ctx.onKk) ctx.onKk(false); // 앱: 쉬던 정체 받기를 다시
    kk.el.classList.add('out'); setTimeout(() => { if (!kk.on) kk.el.hidden = true; }, 230);
    const m = kk.map, c = m.getCenter(), lat = c.getLat(), lng = c.getLng(), mpp = kk.mpp1 * Math.pow(2, m.getLevel() - 1);
    // 보던 자리가 들어 있는 가장 좁은 지도로 (카카오에서 멀리 옮겼을 수도 있음)
    // (멀리 줄여서 돌아왔으면 그 배율을 볼 수 있는 지도로: 서울 지도를 처음 크기보다 작게 보이게 하지 않음)
    const kWant = 1000 / mpp;
    let L = ['seoul', 'incheon', 'suwon', 'gwangju', 'sudo'].find(n => (D[n] ? inRegion(n, lat, lng) : inBox(n, lat, lng, 0)) && fits[n] && kWant >= fits[n].k * 0.85) || 'korea';
    if (L !== cur && !ensureLayer(L)) L = cur;
    const k = Math.max(fits[L].lo, Math.min(kMax(L), 1000 / mpp)), x = px(lng), y = py(lat);
    cam.k = k; cam.tx = W / 2 - x * k; cam.ty = H / 2 - y * k;
    if (L !== cur) show(L, false, 'keep'); else { clampCam(); draw(); layout(); }
    kkHint.t = Date.now(); // 돌아오자마자 '더 확대하면…' 안내는 안 띄움
    if (follow) { followK = cam.k; followGo(true); }
  }
  // ---------- 카카오 지도에서 누른 곳: 📍 핀 + 가장 가까운 장소(없으면 건물 이름·주소) 카드 ----------
  // 카카오 지도의 상호 글자 자체는 누를 수 없어서, 누른 자리 둘레(화면 약 30px)에서 카카오 장소 검색으로 가장 가까운 곳을 찾음.
  // (부동산·학원은 빽빽해서 빼고, 역·관광지·문화시설·관공서·병원·마트·학교는 조금 더 먼 것도 먼저 고름)
  const KK_CATS = ['SW8', 'FD6', 'CE7', 'CS2', 'MT1', 'HP8', 'PM9', 'BK9', 'OL7', 'PK6', 'AT4', 'CT1', 'PO3', 'SC4', 'AD5', 'PS3', 'CS1'];
  const KK_BIG = { SW8: 1, AT4: 1, CT1: 1, PO3: 1, HP8: 1, MT1: 1, SC4: 1 };
  // (1210-341) coord2Address 결과 → 키워드 검색어 ('장덕로95번길 46' · 도로명이 없으면 '장덕동 1102'). 시·도 이름은 뺌 (행정구역 이름이 바뀌어도 맞게)
  function kkAdrQ(a) {
    if (!a) return '';
    const r = a.road_address, j = a.address;
    if (r && r.road_name && r.main_building_no) return `${r.region_2depth_name || ''} ${r.road_name} ${r.main_building_no}${r.sub_building_no && r.sub_building_no !== '0' ? '-' + r.sub_building_no : ''}`.trim();
    if (j && j.region_3depth_name && j.main_address_no) return `${j.region_2depth_name || ''} ${j.region_3depth_name} ${j.main_address_no}${j.sub_address_no && j.sub_address_no !== '0' ? '-' + j.sub_address_no : ''}`.trim();
    return '';
  }
  async function kkPick(ll) {
    const K = KX(), S = K.services;
    const at = { lat: ll.getLat(), lng: ll.getLng() };
    const mpp = kk.mpp1 * Math.pow(2, kk.map.getLevel() - 1), rad = Math.round(Math.max(25, Math.min(300, mpp * 32)));
    kkPin(at);
    const n = ++kkC.n; kkC.pl = { lat: at.lat, lng: at.lng, q: '누른 곳', ad: '', cat: '' }; kkC.car = { st: 'load' }; kkC.bus = null; cPaint(kkC);
    // 가장 가까운 장소 (분류마다 반경 안을 거리순으로 물어보고 가장 가까운 것)
    const ps = new S.Places(), gc = new S.Geocoder();
    const cat = c => new Promise(ok => ps.categorySearch(c, (d, st) => ok(st === S.Status.OK ? d : []), { location: ll, radius: rad, sort: S.SortBy.DISTANCE, size: 1 }));
    const adr = new Promise(ok => gc.coord2Address(at.lng, at.lat, (d, st) => ok(st === S.Status.OK && d[0] ? d[0] : null)));
    // (1210-341) 누른 자리 주소로 키워드 검색도: 카카오 분류 코드가 없는 가게(정육점 등 · 예: 광산구 장덕로95번길 46 육류천왕)는 분류 검색으로 못 찾았음
    const kw = adr.then(a => { const q = kkAdrQ(a); return !q ? [] : new Promise(ok => ps.keywordSearch(q, (d, st) => ok(st === S.Status.OK ? d.filter(p => +p.distance <= rad) : []), { location: ll, radius: rad, sort: S.SortBy.DISTANCE, size: 15 })); });
    const [lists, a, kl] = await Promise.all([Promise.all(KK_CATS.map(cat)), adr, kw.catch(() => [])]);
    if (n !== kkC.n || !kk.on) return;
    const sc = p => +p.distance - (KK_BIG[p.category_group_code] ? Math.max(15, rad * 0.4) : 0);
    let best = null; for (const l of [...lists, kl]) for (const p of l) if (!best || sc(p) < sc(best)) best = p;
    let pl = { lat: at.lat, lng: at.lng, q: '누른 곳' };
    if (best) pl = { lat: +best.y, lng: +best.x, q: best.place_name, ad: best.road_address_name || best.address_name || '', cat: (best.category_name || '').split('>').pop().trim(),
      tel: best.phone || '', url: best.place_url || '', kid: best.id || '', cats: best.category_name || '', road: best.road_address_name || '', jib: best.address_name || '' };
    else if (a) { const r = a.road_address, b = r && r.building_name; pl = { lat: at.lat, lng: at.lng, q: b || (r ? r.address_name : a.address.address_name), ad: b ? r.address_name : (r ? a.address.address_name : ''), cat: '', road: r ? r.address_name : '', jib: a.address ? a.address.address_name : '' }; }
    pl = cPl(pl); pl.bo = true; kkPin(pl);
    cSet(kkC, pl);
  }
  function kkPin(p) {
    const K = KX(), ll = new K.LatLng(p.lat, p.lng);
    if (!kk.pin) kk.pin = new K.Marker({ position: ll, zIndex: 4 }); else kk.pin.setPosition(ll);
    kk.pin.setMap(kk.map);
  }
  const kkFrom = () => me ? { lat: me.lat, lng: me.lng, q: '내 위치' } : null;
  // 🚗 장소 카드의 자동차 경로 (2026-12-09): 빙구네비 경로 고르기처럼 카카오 추천·최단 시간·최단 거리·무료 도로 + TMAP·네이버 추천을 같이
  //   (지도 길찾기와 같은 nk.rtCar 한 번 = 카카오 4번 + TMAP 1번 + 네이버 1번). 같은 길은 한 칸으로 묶고 그림·이름을 같이 붙임
  //   카드를 누를 때마다 다시 물으면 TMAP·네이버 한도를 금방 쓰니, 같은 곳(도착지 · 내 위치 약 300m 안)은 10분 동안 받아 둔 것을 씀
  //   (2026-12-09) 무료 도로는 [더 보기]로 (+ TMAP 최소 시간 · 네이버 빠른 길). 3사 추천이 겹치는 길이 맨 위, 나머지는 빠른 순 · 처음엔 3개만
  const CAR_TAG = { 최단시간: '최단 시간', 최단거리: '최단 거리', 무료도로: '무료 도로', TMAP: 'TMAP 추천', 네이버: '네이버 추천', 'TMAP 최소시간': 'TMAP 최소 시간', '네이버 빠른길': '네이버 빠른 길' };
  const CAR_SHOW = 3;
  const carMem = new Map();
  const carKey = (a, b) => `${b.lat.toFixed(4)},${b.lng.toFixed(4)}|${(a.lat * 400 | 0)},${(a.lng * 330 | 0)}`;
  const carRank = x => x.rec.length >= 2 ? x.rec.length : 0;
  // 경로 하나를 칸 목록에 보탬: 같은 길(시간·거리·통행료가 거의 같음)이면 그 칸에 그림·이름만. named: 카카오가 아닌 곳 이름도 붙임(더 보기)
  function carAdd(list, x, named) {
    const same = list.find(y => Math.abs(y.min - x.min) < 0.6 && Math.abs(y.km - x.km) < Math.max(0.3, x.km * 0.01) && y.toll === x.toll);
    const tag = CAR_TAG[x.tag] || x.tag, rec = x.rec || [];
    if (same) {
      if ((named || x.src[0] === 'kakao') && !same.tags.includes(tag)) same.tags.push(tag);
      x.src.forEach(s => { if (!same.src.includes(s)) same.src.push(s); });
      rec.forEach(s => { if (!same.rec.includes(s)) same.rec.push(s); });
    } else list.push({ min: x.min, km: x.km, toll: x.toll, roads: x.roads || [], src: [...x.src], tags: [tag], rec: [...rec], ext: x.src[0] !== 'kakao' });
  }
  const carSort = L => L.sort((x, y) => carRank(y) - carRank(x) || x.min - y.min);
  async function carCmp(nk, a, b) {
    const k = carKey(a, b), m = carMem.get(k);
    if (m && Date.now() - m.t < 10 * 60000) return m.list;
    const raw = await nk.rtCar(a, b), list = [];
    for (const x of raw) carAdd(list, x, false); // 카카오끼리 같은 길(추천 = 최단 시간 등)도 한 칸으로
    carSort(list); list.bt = raw.bt; list.tt = raw.tt; // 시간·통행료 기준 회사 (2026-12-09)
    carMem.set(k, { t: Date.now(), list });
    if (carMem.size > 30) carMem.delete(carMem.keys().next().value);
    return list;
  }
  // [더 보기]: 무료 도로 · TMAP 최소 시간 · 네이버 빠른 길을 받아 보탬 (받은 것은 10분 기억하는 목록에 같이 남음)
  async function cCarMore(C) {
    const c = C.car, nk = window.navKit, a = kkFrom(), n = C.n, L = c && c.list;
    if (!L || L.more === 'load' || L.more === 'done' || !a || !nk || !nk.rtCarX) return;
    L.more = 'load'; cPaint(C);
    try { const xs = await nk.rtCarX(a, C.pl); for (const x of xs) carAdd(L, x, true); carSort(L); L.more = 'done'; }
    catch { L.more = 'err'; }
    if (n === C.n) cPaint(C);
  }
  async function cCar(C, n) {
    const a = kkFrom(), nk = window.navKit;
    if (!nk) { C.car = null; return cPaint(C); }
    if (!a) { C.car = { st: 'err', err: '내 위치를 아직 못 받았어요 · 위치가 잡히면 다시 눌러 주세요' }; return cPaint(C); }
    try {
      if (nk.rtCar) { const list = await carCmp(nk, a, C.pl); if (n !== C.n) return; C.car = { st: 'ok', list }; }
      else { const r = await nk.car(a, C.pl); if (n !== C.n) return; C.car = { st: 'ok', min: r.min, km: r.km, toll: r.toll }; }
    }
    catch (e) { if (n !== C.n) return; C.car = { st: 'err', err: e.message || '예상 시간을 못 받았어요' }; }
    cPaint(C);
  }
  // 경로 칸들: 시간(+더 걸리는 분) · 그림(카카오·TMAP·네이버, 다른 곳 경로가 있을 때만) · 이름 / 거리 · 통행료 · 큰 도로
  function carListHtml(L0, nk, fm) {
    const L = L0.more === 'done' ? L0 : L0.slice(0, CAR_SHOW), hid = L0.length - L.length;
    const rm = m => Math.max(1, Math.round(m)), fast = Math.min(...L.map(x => rm(x.min)));
    const on = L.some(x => x.src.some(s => s !== 'kakao'));
    const rs = n => String(n).replace(/\s*\(.*\)\s*$/, '').replace(/고속도로지선$/, '지선').replace(/고속화도로$/, '고속화').replace(/고속도로$/, '') || n;
    const more = L0.more === 'done' || !nk.rtCarX ? '' : L0.more === 'load' ? '<div class="pc-more wait">더 찾는 중… (무료 도로 · TMAP 최소 시간 · 네이버 빠른 길)</div>'
      : `<button type="button" class="pc-more" data-pcb="cmore">${L0.more === 'err' ? '⚠ 못 받았어요 · 다시 ' : ''}더 보기 <small>무료 도로 · TMAP 최소 시간 · 네이버 빠른 길${hid > 0 ? ` · 숨은 경로 ${hid}개` : ''}</small></button>`;
    return `<div class="pc-cars">${L.map(x => {
      const df = rm(x.min) - fast, rd = x.roads.map(rs).join(' → ');
      return `<div class="pc-car"><span class="t">${escH(fm(x.min))}${df >= 1 ? `<em>+${escH(fm(df))}</em>` : ''}</span>`
        + `<span class="tg">${on && nk.srcIc ? nk.srcIc(x.src) : ''}${carRank(x) ? `<i class="rc">${x.rec.length}사 추천</i>` : ''}${x.tags.map((t, i) => `<i${i || /^(추천|TMAP 추천|네이버 추천)$/.test(t) ? '' : ' class="o"'}>${escH(t)}</i>`).join('')}</span>`
        + `<span class="m">${fmtKm(x.km)}km · ${x.toll ? '통행료 ' + Number(x.toll).toLocaleString() + '원' : '통행료 없음'}${rd ? ' · ' + escH(rd) : ''}</span></div>`;
    }).join('')}${L0.bt && nk.basisTxt ? `<div class="pc-basis">${escH(nk.basisTxt(L0.bt, L0.tt))}</div>` : ''}${more}</div>`;
  }
  // 🚌 받은 대중교통은 앱을 켜 둔 동안 기억: 같은 곳(내 위치 100m쯤 안)을 다시 누르면 조회 횟수를 안 쓰고 바로
  const kkBusMem = new Map();
  const cBusKey = C => { const a = kkFrom(), p = C.pl; return a && p ? `${a.lat.toFixed(3)},${a.lng.toFixed(3)}|${p.lat.toFixed(5)},${p.lng.toFixed(5)}` : ''; };
  const kkBusSo = () => kk.so || (window.navKit && window.navKit.busSort && window.navKit.busSort()) || 'time';
  async function cBus(C) {
    const a = kkFrom(), nk = window.navKit, n = C.n, p = C.pl; if (!a || !nk || !p) return;
    const key = cBusKey(C), keep = kkBusMem.get(key);
    if (keep) { C.bus = { ...keep, so: kkBusSo(), open: false }; return cPaint(C); }
    C.bus = { st: 'load' }; cPaint(C);
    try {
      const r = await nk.bus(a, p); if (n !== C.n) return;
      const v = r.near ? { st: 'near' } : { st: 'ok', paths: r.paths };
      kkBusMem.set(key, v); C.bus = { ...v, so: kkBusSo(), open: false };
    } catch (e) { if (n !== C.n) return; C.bus = { st: 'err', err: e.message || '대중교통을 못 받았어요' }; }
    cPaint(C);
  }
  // 장소 상세: 분류 전체 · 내 위치에서 직선거리 / 도로명 / 지번 / [📞 전화] [카카오 상세] [네이버 상세]
  // (영업시간·메뉴·사진·리뷰는 카카오가 밖으로 주지 않아서 [카카오 상세]·[네이버 상세]로 앱에서 봄)
  const intentUrl = (scheme, pkg, q, fb) => andr ? `intent://${q}#Intent;scheme=${scheme};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=${pkg};${fb ? `S.browser_fallback_url=${encodeURIComponent(fb)};` : ''}end` : `${scheme}://${q}`;
  function kkInfo(p, a, kkBtn, apps) {
    const cats = p.cats ? p.cats.split('>').map(s => s.trim()).filter(Boolean).join(' › ') : p.cat;
    const km = a ? Math.hypot((p.lng - a.lng) * 88.2, (p.lat - a.lat) * 111.32) : null;
    const l1 = [cats, km != null ? `내 위치에서 직선 ${km < 1 ? Math.round(km * 1000) + 'm' : fmtKm(km) + 'km'}` : ''].filter(Boolean).join(' · ');
    const road = p.road || (p.ad && !p.jib ? p.ad : ''), jib = p.jib && p.jib !== road ? p.jib : '';
    let h = l1 ? `<span class="ad">${escH(l1)}</span>` : '';
    if (p.wc) h += wcHtml(p.wc); else if (p.pm) h += phHtml(p.ph); else if (p.oil) h += oilHtml(p.oil); // 🚻 개방시간·칸 수 / 💊 영업시간 / ⛽ 가격
    if (road) h += `<span class="ad ra">${escH(road)}</span>`;
    if (jib) h += `<span class="ad ja">지번 ${escH(jib)}</span>`;
    // (2026-12-10) [카카오앱][네이버앱]은 뺐다가 (1210-304) 다시 넣음: 그 장소를 각 앱에서 바로 엶 (네비 검색 창 장소 카드와 같은 버튼 · 길안내 아님)
    //   (1210-305) 장소 카드는 제목 줄 오른쪽에 넣음(cPaint) → 여기는 apps를 준 곳만
    // 📞 전화 · 🗺 상세지도보기(우리 지도 카드만) · 👁 로드뷰 (앱 안에서) · ⭐ 즐겨찾기
    const nk = window.navKit, ap = apps && nk && nk.plcApps ? nk.plcApps(p) : '';
    h += `<div class="ord-as kd">${p.tel ? `<a class="ord-a tel" href="tel:${escH(p.tel.replace(/[^\d+]/g, ''))}">📞 ${escH(p.tel)}</a>` : ''}${kkBtn ? '<button type="button" class="ord-a sk" data-pcb="kk">🗺 상세지도보기</button>' : ''}<button type="button" class="ord-a rv" data-pcb="rv">👁 로드뷰</button>${ctx.onFavPlace ? '<button type="button" class="ord-a fv" data-pcb="fav">⭐ 즐겨찾기</button>' : ''}${ap}</div>`;
    return h;
  }
  // (1210-352) 이 건물 가게: 주소를 알면 같은 주소의 상호들을 받아 카드에 목록으로 (앱이 준 navKit.bld). p.bo = 펼침 (지도를 눌러 연 카드는 펼친 채로)
  function cBld(C) {
    const p = C.pl, nk = window.navKit; if (C !== kkC || !p || p.bld || p.bldJ || p.wc || !(p.road || p.jib) || !nk || !nk.bld) return;
    p.bldJ = 1; nk.bld(p, l => { if (C.pl && C.pl.bld === l) cPaint(C); }).then(l => {
      p.bld = l; if (C.pl !== p) return;
      cPaint(C); if (!p.bo || !kk.on || !kk.map || l.length < 2) return;
      const pc = kk.el.querySelector('.kk-pc'), y = kk.map.getProjection().containerPointFromCoords(new (KX()).LatLng(p.lat, p.lng)).y, bot = H - pc.offsetHeight - 12; // 카드가 길어져 핀을 덮으면 지도를 올림
      if (y > bot - 12) kk.map.panBy(0, Math.round(y - Math.max(104, (64 + bot) / 2)));
    }, () => {});
  }
  // 카드 그리기. 🚇 역 카드는 맨 위에 노선 색 칩, 도보 버튼(네이버·카카오), [🗺 카카오 지도에서 보기]
  function cPaint(C) {
    const p = C.pl; if (!p) return;
    const sb = C === sbC;
    if (sb && !(pcEl && pcEl.classList.contains('sb'))) return; // 그 자리를 다른 카드(📍 내 장소)가 씀
    const pc = sb ? pcEl : kk.el.querySelector('.kk-pc'), nk = window.navKit, fm = nk ? nk.fmtMin : m => Math.round(m) + '분';
    if (C.me) { // 🔵 내 위치 카드 (1210-428: 카카오 지도 위에서도)
      const m = C.me, xy = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
      const wait = !p.road && !p.jib ? `<span class="ad">${p.noad ? '⚠ 주소를 찾지 못했어요' : '주소 찾는 중…'}</span>` : '';
      pc.innerHTML = `<b>🔵 내 위치 <small>${hm(m.t)} · 정확도 ${accTxt(m.acc)}</small></b>${wait}${kkInfo(p, null, false)}`
        + `<div class="pc-go"><div class="pc-gh">🔵 내 위치 정보</div>${m.road ? `<div class="ln">🛣 ${escH(m.road)}</div>` : ''}<span class="ad">좌표 ${xy}</span>`
        + `<div class="ord-as kd mcp"><button type="button" class="ord-a cp" data-pcb="cpa">📋 주소 복사</button><button type="button" class="ord-a cp" data-pcb="cpx">📋 좌표 복사</button></div>`
        + `${ctx.onSendMe ? '<button class="bus snd" data-pcb="snd">📤 위치 보내기 (카톡)</button>' : ''}</div><button class="${sb ? 'sb-x' : 'x'}" data-pcb="x" aria-label="닫기">✕</button>`;
      pc.classList.remove('big'); pc.hidden = false;
      if (!sb) { kk.el.style.setProperty('--kkpc', pc.offsetHeight + 'px'); kk.el.classList.add('pcon'); }
      return;
    }
    const a = kkFrom();
    let head;
    if (sb && !C.s) {
      const m = C.lm;
      head = m.card && m.card.title ? `<b>${escH(m.card.title)}</b>` : `<b>${LM_KIND[m.k][3]} ${escH(m.n)}${p.q !== m.n ? ` <small>${escH(p.q)}</small>` : ''}</b>`;
    } else if (sb) {
      const s = C.s, L = window.SUBWAY_DATA.L;
      head = `<b>🚇 ${escH(p.q)}</b><div class="sb-ln">${s.k.map(k => `<i style="background:${L[k][1]};color:${subInk(L[k][1])}">${escH(L[k][0])}</i>`).join('')}</div>`;
    } else head = `<b>${p.wc ? '🚻' : p.pm ? '💊' : '📍'} ${escH(p.q)}</b>`;
    // 아래 색 띠 (2026-12-10): [경로 안내] 하나 → 길찾기 화면(자동차 · 대중교통 · 도보). 빙구네비 안내 중이면 [빙구네비](그곳으로 바로 안내)
    //   (1210-266) 빙구네비 앱 1.5부터는 [경로 안내] 옆에 [카카오 실시간] (카카오내비 화면으로 바로)
    const kv = nk && nk.kvBtn ? nk.kvBtn(p) : '';
    const go = nk && nk.guiding && nk.guiding() && nk.hjBtn ? nk.hjBtn(p) : `<div class="pc-gorow${kv ? ' two' : ''}"><button type="button" class="pc-rt" data-pcb="route">${RT_GO_IC}<span>경로 안내</span></button>${kv}</div>`;
    // (1210-305) [카카오앱][네이버앱]은 제목 줄 오른쪽에 (✕ 바로 왼쪽 · 긴 이름은 두 줄까지 줄임) → 아래 버튼 줄이 넘쳐 둘째 줄로 떨어지지 않게
    const ap = nk && nk.plcApps ? nk.plcApps(p) : '';
    if (ap) head = head.replace(/^<b>[\s\S]*?<\/b>/, m => `<div class="pc-hd">${m}<span class="pc-ap">${ap}</span></div>`);
    const ol = pc.querySelector('.bl-l'), oy = ol ? ol.scrollTop : 0;
    pc.innerHTML = `${head}${kkInfo(p, a, sb)}${!sb && nk && nk.bldHtml ? nk.bldHtml(p) : ''}<div class="pc-go">${go}</div><button class="${sb ? 'sb-x' : 'x'}" data-pcb="x" aria-label="닫기">✕</button>`;
    pc.classList.remove('big');
    pc.hidden = false;
    if (!sb) { const l = pc.querySelector('.bl-l'); if (l) l.scrollTop = oy; kk.el.style.setProperty('--kkpc', pc.offsetHeight + 'px'); kk.el.classList.add('pcon'); cBld(C); }
  }
  function cHide(C) {
    C.n++; C.pl = null; C.car = C.bus = null;
    if (C === kkC) {
      if (kk.pin) kk.pin.setMap(null);
      if (kk.el) { const pc = kk.el.querySelector('.kk-pc'); if (pc) pc.hidden = true; kk.el.classList.remove('pcon'); }
    } else if (pcEl && pcEl.classList.contains('sb')) { pcEl.hidden = true; pcEl.classList.remove('sb', 'big'); }
  }
  const kkPcHide = () => cHide(kkC);
  // 카드 안 버튼: 🚌 정렬 탭·다른 경로(다시 조회하지 않음, 고른 정렬은 앱을 켜 둔 동안 기억) / 🚌 바로조회 / ✕ / 🗺 카카오 지도에서 보기
  function cClick(C, e) {
    const s = e.target.closest('[data-ksort],[data-kmore]');
    if (s) { if (C.bus && C.bus.st === 'ok') { if (s.dataset.ksort) { C.bus.so = kk.so = s.dataset.ksort; navKit.busRe(C.bus.paths); } else C.bus.open = !C.bus.open; cPaint(C); } return true; }
    const b = e.target.closest('[data-pcb]'); if (!b) return false;
    const k = b.dataset.pcb;
    if (k === 'x') { if (C === kkC && kkC.ext && kkC.ext === kkC.n && ctx.onExtClose) ctx.onExtClose(); else cHide(C); } // 다른 화면에서 연 카드면 그 화면으로
    else if (k === 'bldt' && C.pl) { C.pl.bo = !C.pl.bo; cPaint(C); }
    else if (k === 'bldi' && C.pl && C.pl.bld) { // 이 건물 가게에서 고름 → 그 가게 카드로 (목록은 그대로)
      const x = C.pl.bld[+b.dataset.i]; if (!x) return true;
      const ext = !!(C.ext && C.ext === C.n), pl = Object.assign(cPl({ ...x, ad: x.road || x.jib }), { bld: C.pl.bld, bo: true });
      kkPin(pl); const n = cSet(C, pl); if (ext) C.ext = n;
    }
    else if (k === 'bus') cBus(C);
    else if (k === 'kre') { kkBusMem.delete(cBusKey(C)); C.bus = null; cBus(C); } // 🚏 운행 종료 → 🔀 경로 다시 찾기 (ODsay 1번)
    else if (k === 'rv' && C.pl) rvOpen(C.pl);
    else if (k === 'kk' && C.pl) { const p = { ...C.pl, me: !!C.me }; cHide(C); srchGo(p); }
    else if (k === 'cmore') cCarMore(C); // 🚗 더 보기 (무료 도로 · TMAP 최소 시간 · 네이버 빠른 길)
    else if (k === 'route' && C.pl) { // [경로 안내]: 내 위치 → 그곳 길찾기 화면 (뒤로 가기는 지도로, 검색 창으로 가지 않음)
      const a = kkFrom(); if (!a) { toast('내 위치를 아직 못 받았어요 · 잠시 뒤 다시 눌러 주세요'); return true; }
      const p = C.pl, b = { q: p.q, lat: p.lat, lng: p.lng };
      // 🚇 역은 걸어가는 곳: 5km 안이면 [도보] 탭으로. 나머지는 지난번에 쓴 탭
      // (2026-12-10) 장소·역 카드 모두: 직선 5km 이내면 [도보], 넘으면 [자동차] 탭으로 열림
    const mode = Math.hypot((p.lng - a.lng) * 88.2, (p.lat - a.lat) * 111.32) <= 5 ? 'walk' : 'car';
      const bk = C === kkC ? { pl: { ...C.pl }, ext: !!(kkC.ext && kkC.ext === kkC.n) } : null; // 길찾기를 닫으면 이 카드로 돌아옴
      cHide(C);
      if (window.MapView && MapView.route) { MapView.route({ ...a, me: true }, b, 'card', mode); rt.back = bk; }
    }
    else if (k === 'cpx' && C.pl) cCopy(`${C.pl.lat.toFixed(5)}, ${C.pl.lng.toFixed(5)}`, '좌표를 복사했어요');
    else if (k === 'cpa' && C.pl) { const a = C.pl.road || C.pl.jib; if (a) cCopy(a, '주소를 복사했어요'); else cCopy(`${C.pl.lat.toFixed(5)}, ${C.pl.lng.toFixed(5)}`, '주소가 없어 좌표를 복사했어요'); }
    else if (k === 'fav' && C.pl && ctx.onFavPlace) { const p = C.pl; ctx.onFavPlace({ q: C.me ? '' : p.q, lat: p.lat, lng: p.lng, road: p.road || '', jib: p.jib || '', addr: p.road || p.ad || p.jib || '', cat: p.cat || '', tel: p.tel || '', url: p.url || '', kid: p.kid || '' }); } // ⭐ 즐겨찾기 등록 창 (앱)
    else if (k === 'snd') sendMe(); // 📤 위치 보내기 (도구 화면과 같음: GPS 새로 받아 보내기 창)
    return true;
  }
  // 카카오 지도 위 내 위치 점 (따라가는 중이면 지도도 내 위치로)
  function kkMe() {
    if (!kk.map || !me || !window.kakao) return;
    const K = KX(), p = new K.LatLng(me.lat, me.lng);
    if (!kk.me) { const e = document.createElement('div'); e.className = 'kk-me'; e.innerHTML = '<i class="cone"></i>'; kk.meEl = e; kk.me = new K.CustomOverlay({ position: p, content: e, xAnchor: 0.5, yAnchor: 0.5, zIndex: 3 }); }
    if (!kk.me.getMap()) kk.me.setMap(kk.map);
    // 🚶 따라가기: 남은 거리·다음 안내 + 경로선 가까이면 점을 경로선 위에 붙여서 1초 동안 부드럽게 옮김 (2026-12-10)
    if (rt.fol) { rtTick(); const q = rt.snap || rt.gp || me; rtDotTo(q); if (kk.on && kk.follow) kk.map.panTo(new K.LatLng(q.lat, q.lng)); return; }
    rt.dotA = null; kk.me.setPosition(p);
    if (kk.on && kk.follow) kk.map.panTo(p);
  }
  // =====================================================================
  // 🧭 길찾기 화면 (1206-210): 🔍 검색 창에서 고른 출발지 → 도착지
  //   [자동차 | 대중교통 | 도보] · 자동차: 추천·최단시간·최단거리·무료도로 (카카오 길찾기) + TMAP (카카오 추천과 같으면 추천 칸에 표시만) · 대중교통: 오더와 같은 바로조회(ODsay, 누르지 않아도 바로)
  //   도보: 추천·큰길 우선·최단·계단 없이 (TMAP 보행자) + 단계 안내 (횡단보도·육교·계단 그림) + 🚶 지도로 따라가기 (스카이뷰 · 경로선 · 내 위치 · 남은 거리 · 다음 안내)
  //   고른 경로는 굵은 색 선, 다른 경로는 회색 선(누르면 그 경로로)
  // =====================================================================
  const RT_SV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  const RT_IC = {
    car: RT_SV + '<path d="M5 17H3.6a.6.6 0 0 1-.6-.6V13l2.1-5.1A1.5 1.5 0 0 1 6.5 7h11a1.5 1.5 0 0 1 1.4.9L21 13v3.4a.6.6 0 0 1-.6.6H19"/><path d="M3 13h18M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
    bus: RT_SV + '<rect x="5" y="3" width="14" height="15" rx="2.5"/><path d="M5 7h14M5 12h14M7.5 18v2.5M16.5 18v2.5"/><circle cx="8.5" cy="15" r=".8" fill="currentColor"/><circle cx="15.5" cy="15" r=".8" fill="currentColor"/></svg>',
    walk: RT_SV + '<circle cx="13.5" cy="4.5" r="2"/><path d="M13 8.5 10.5 10l-2 3.5M13 8.5l1.6 3.4 3 1.4M13 8.5l-1.6 6L9 21M11.4 14.5l3.3 2.4.8 4.1"/></svg>',
    sw: RT_SV + '<path d="M7 4v15M3.5 7.5 7 4l3.5 3.5M17 20V5M13.5 16.5 17 20l3.5-3.5"/></svg>',
  };
  const RT_COL = { car: '#1f6feb', walk: '#ff6a00' };
  // [경로 안내] 그림 (길 표지판: 마름모 안 꺾인 화살표)
  const RT_GO_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8 21.2 12 12 21.2 2.8 12z"/><path d="M9.5 15v-3.2h5"/><path d="m12.6 9.2 2.4 2.6-2.4 2.6"/></svg>';
  // 도보 안내 종류 그림 (TMAP): 횡단보도 · 육교 · 지하보도 · 계단 · 경사로 · 엘리베이터
  const rtWk = (b, t) => `<svg class="rt-wk" viewBox="0 0 20 20" aria-label="${t}"><rect width="20" height="20" rx="5" fill="#1b1f24"/>${b}</svg>`;
  const RT_WK = {
    cross: rtWk('<path d="M5 4v12M8.3 4v12M11.7 4v12M15 4v12" stroke="#fff" stroke-width="2"/>', '횡단보도'),
    over: rtWk('<path d="M3 15h14M5 15V8h10v7M5 8 3 5M15 8l2-3" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>', '육교'),
    under: rtWk('<path d="M3 6h14M5 16v-5a5 5 0 0 1 10 0v5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>', '지하보도'),
    stair: rtWk('<path d="M3.5 16H7v-3.5h3.5V9H14V5.5h2.5" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>', '계단'),
    slope: rtWk('<path d="M3.5 16 16.5 7v9z" fill="#fff"/>', '경사로'),
    elev: rtWk('<rect x="5" y="3.5" width="10" height="13" rx="1.5" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M8 8.5 10 6l2 2.5M8 11.5l2 2.5 2-2.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>', '엘리베이터'),
  };
  const rtDist = m => m < 1000 ? `${Math.max(1, Math.round(m))}m` : `${fmtKm(m / 1000)}km`;
  const rtArr = (min, from) => { const t = new Date((from || Date.now()) + min * 60000), d0 = new Date(); return `${t.toDateString() !== d0.toDateString() ? `${t.getMonth() + 1}/${t.getDate()} ` : ''}${t.getHours()}:${String(t.getMinutes()).padStart(2, '0')} 도착`; };
  // (1210-283) 🚗 출발 시각 줄: [지금] [+30분] [+1시간] [+2시간] [시각 고르기]
  const RT_DEPS = [['0', '지금'], ['30', '+30분'], ['60', '+1시간'], ['120', '+2시간']];
  const RT_WD = '일월화수목금토', RT_SLOT = 30 * 60000, RT_DAY = 86400000;
  const rtDayTxt = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}(${RT_WD[d.getDay()]})`; };
  const rtHmTxt = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const rtSlot0 = () => Math.floor(Date.now() / RT_SLOT) * RT_SLOT + RT_SLOT; // 지금 다음 :00·:30 (지나간 시각은 못 고름)
  function rtDepRow() {
    const t = rt.depK === 't' && rt.dep ? rt.dep : 0, today = new Date().toDateString() === new Date(t).toDateString();
    return `<div class="rt-dep">${RT_DEPS.map(([k, s]) => `<button type="button" data-rdep="${k}" class="${rt.depK === k ? 'on' : ''}">${s}</button>`).join('')}`
      + `<button type="button" data-rdep="t" class="${t ? 'on' : ''}" aria-label="출발 시각 고르기">${t ? `${today ? '' : rtDayTxt(t).replace(/\(.\)/, '') + ' '}${rtHmTxt(t)}` : '시각'}</button></div>`;
  }
  // [시각] 창 (1210-284): 지금 기준(다음 :00·:30)으로 열림 · 이미 고른 시각이 있으면 그 시각으로. 날짜 −+ 하루 · 시각 −+ 30분
  function rtTpHtml() {
    const t = rt.tp, min = rtSlot0();
    return `<div class="rt-tp"><h4>출발 시각</h4>`
      + `<div class="row"><span>날짜</span><button type="button" data-rtp="d-" ${t - RT_DAY < min ? 'disabled' : ''} aria-label="하루 앞">−</button><b>${rtDayTxt(t)}</b><button type="button" data-rtp="d+" aria-label="하루 뒤">+</button></div>`
      + `<div class="row"><span>시각</span><button type="button" data-rtp="t-" ${t - RT_SLOT < min ? 'disabled' : ''} aria-label="30분 앞">−</button><b>${rtHmTxt(t)}</b><button type="button" data-rtp="t+" aria-label="30분 뒤">+</button></div>`
      + `<div class="act"><button type="button" data-rtp="x">취소</button><button type="button" class="go" data-rtp="ok">이 시각에 출발</button></div></div>`;
  }
  function rtTpOpen() { rt.tp = Math.max(rtSlot0(), rt.depK === 't' && rt.dep ? rt.dep : 0); if (rt.el) rt.el.scrollTop = 0; rtPaint(); }
  function rtTpStep(k) {
    if (!rt.tp) return;
    const min = rtSlot0();
    if (k === 'x') { rt.tp = 0; rtPaint(); return; }
    if (k === 'ok') { const t = Math.max(min, rt.tp); rt.tp = 0; rtSetDep('t', t); rtPaint(); return; }
    const d = { 'd-': -RT_DAY, 'd+': RT_DAY, 't-': -RT_SLOT, 't+': RT_SLOT }[k] || 0;
    if (rt.tp + d >= min && rt.tp + d < Date.now() + 30 * RT_DAY) rt.tp += d; // 30일 넘게는 안 감
    rtPaint();
  }
  function rtSetDep(k, ms) {
    rt.depK = k; rt.dep = ms || 0; rt.car = null;
    if (rt.mode === 'car') rtLoad('car');
  }
  const rtFm = m => (window.navKit && window.navKit.fmtMin ? window.navKit.fmtMin(m) : Math.max(1, Math.round(m)) + '분');
  function rtEl() {
    if (rt.el) return rt.el;
    const d = document.createElement('div'); d.className = 'kk-pc kk-rt'; d.hidden = true;
    kk.el.appendChild(d); rt.el = d;
    d.addEventListener('click', e => { if (rtClick(e)) e.stopPropagation(); }); // 카카오 지도 칸의 장소 카드 버튼 처리로 넘어가지 않게
    return d;
  }
  function rtOpen(a, b) {
    if (!kk.on || !kk.map) return;
    if (rt.fol) rtFolEnd(true);
    kkPcHide(); kkNearClear();
    if (!rt.on) {
      rt.lock0 = !!kk.lock;
      // (1210-297) 길찾기를 열기 전 지도 모습을 적어 둠 → 닫으면(✕ · 뒤로 가기) 그 모습으로 (경로 전체가 보이게 멀리 줄인 채로 남지 않게)
      try { const c = kk.map.getCenter(); rt.view0 = { lat: c.getLat(), lng: c.getLng(), lv: kk.map.getLevel(), follow: !!kk.follow }; } catch { rt.view0 = null; }
    }
    kk.lock = true; // 먼 길(서울↔광주)을 한눈에 보려고 줄여도 간략 지도로 넘어가지 않게
    Object.assign(rt, { on: true, a, b, car: null, bus: null, walk: null, fs: null, dep: 0, depK: '0', tp: 0, full: true, scy: 0 }); rt.n++; // dep: 출발 시각(ms) · 0이면 지금
    kk.follow = false;
    kk.kr = null; kkKrBtn(); // (1210-303) 길찾기 중에는 전국 버튼 숨김
    rtEl().hidden = false;
    rtEnds();
    rtMode(rt.mode);
  }
  function rtClose() {
    if (!rt.on) return false;
    if (rt.fol) rtFolEnd(true);
    rt.on = false; rt.n++; rtClear(); rt.ends.forEach(o => o.setMap(null)); rt.ends = [];
    if (rt.el) rt.el.hidden = true;
    document.documentElement.classList.remove('rtFull');
    if (kk.el) kk.el.classList.remove('pcon');
    kk.lock = rt.lock0;
    kkKrBtn();
    return true;
  }
  // (1210-297) 길찾기 닫은 뒤: 지도를 열기 전 모습(자리 · 배율 · 내 위치 따라가기)으로. 적어 둔 것이 없으면 내 위치 기본 배율
  function rtViewBack() {
    const v = rt.view0; rt.view0 = null;
    if (!kk.on || !kk.map || !window.kakao) return;
    const K = KX();
    try {
      if (v && v.lv <= 12) { kk.map.setLevel(v.lv); kk.map.setCenter(new K.LatLng(v.lat, v.lng)); kk.follow = v.follow; }
      else if (me) { kk.map.setLevel(4); kk.map.setCenter(new K.LatLng(me.lat, me.lng)); }
      else if (v) { kk.map.setLevel(v.lv); kk.map.setCenter(new K.LatLng(v.lat, v.lng)); }
      if (kk.follow) kkMe();
    } catch {}
  }
  // (2026-12-10) 길찾기 닫기 = 바로 전 화면으로: 다른 화면에서 열었으면(ext) 그 화면 · 장소 카드에서 열었으면 그 카드 · 검색 창에서 열었으면 검색 창
  //   back: 휴대폰 뒤로 가기에서 부를 때 (검색 창은 앱의 뒤로 가기 처리가 엶)
  function rtX(back) {
    if (!rt.on) return false;
    if (back && !rt.full && !rt.fol) { rtFull(true); return true; } // (1210-386) 지도 보기 → 목록
    if (!rt.fol && window.BusNav) window.BusNav.askLeave(); // 대중교통 안내 중이면 같이 끝낼지 물어봄
    if (!back && rt.ext && !rt.fol && ctx.onExtClose) { ctx.onExtClose(); return true; }
    const bk = rt.back, src = rt.src; rt.back = null;
    rtClose();
    rtViewBack();
    if (bk && kk.on && kk.map) kkPlace({ ...bk.pl, ext: bk.ext });
    else if (!back && src === 'search' && ctx.onRtSearch) ctx.onRtSearch();
    return true;
  }
  // 출발·도착 표시 (지도 위 초록 '출발' · 빨강 '도착')
  function rtEnds() {
    const K = KX();
    rt.ends.forEach(o => o.setMap(null));
    rt.ends = [[rt.a, 'a', '출발'], [rt.b, 'b', '도착']].map(([p, c, t]) => {
      const o = new K.CustomOverlay({ position: new K.LatLng(p.lat, p.lng), content: `<div class="rt-pin ${c}">${t}</div>`, xAnchor: 0.5, yAnchor: 1.15, zIndex: 5 });
      o.setMap(kk.map); return o;
    });
  }
  // (1210-386) 전체 화면 ↔ 지도 보기(아래에 작게 · 고른 경로가 지도에)
  function rtFull(on) { rt.full = on; rtPaint(); if (!on) rtDraw(true); }
  function rtMode(m) {
    rt.mode = m; rt.scy = 0; rt.scR = true;
    if (m === 'bus' && rt.bus && rt.bus.paths && rt.bus.opA !== false && window.navKit) navKit.busRe(rt.bus.paths, 60000); // (1210-427) 다른 탭에 갔다 오면 지금 예상시간으로 순서 다시 (손으로 펼친 카드가 있으면 그대로)
    rtPaint(); rtDraw(true);
    rtLoad(m);
  }
  // (1210-425) 대중교통 걷기 시간을 티맵으로 받으면 보고 있는 카드를 다시 그림 (목록을 내려 보던 자리는 그대로)
  //   (1210-427) 예상시간으로 순서를 정했을 때(hjrank)도 · 지도가 보이면 맨 위 경로 선도 다시
  for (const ev of ['hjwalk', 'hjrank']) window.addEventListener(ev, e => { try {
    const P = e.detail;
    if (rt.on && !rt.fol && rt.mode === 'bus' && rt.bus && rt.bus.paths === P) { const S = [...rtEl().querySelectorAll('*')].filter(x => x.scrollTop > 0).map(x => [x.className, x.scrollTop]); rtPaint(); for (const [c, t] of S) { const x = [...rtEl().querySelectorAll('*')].find(y => y.className === c); if (x) x.scrollTop = t; } if (ev === 'hjrank' && !rt.full) rtDraw(true); }
    for (const C of [kkC, sbC]) if (C.pl && C.bus && C.bus.paths === P) cPaint(C);
  } catch {} });
  // 그 방법의 경로를 받음 (이미 받았으면 그대로 · 오류였으면 다시)
  async function rtLoad(m) {
    const nk = window.navKit, n = rt.n; if (!nk || !rt.on) return;
    if (rt[m] && rt[m].st !== 'err') return;
    rt[m] = { st: 'load' }; rtPaint();
    if (m === 'bus') {
      try { const fr = rt.busF; rt.busF = false; const r = await nk.bus(rt.a, rt.b, fr); if (n !== rt.n) return; rt.bus = r.near ? { st: 'near' } : { st: 'ok', paths: r.paths, so: 'rec', open: false, saved: r.saved || 0 }; }
      catch (e) { if (n !== rt.n) return; rt.bus = { st: 'err', err: e.message || '대중교통을 못 받았어요' }; }
      if (rt.mode === 'bus') { rtPaint(); rtDraw(true); } // 결과 칸이 커지니 출발·도착이 그 위에 보이게 다시 맞춤
      return;
    }
    const dep = m === 'car' && rt.dep && nk.rtCarAt ? rt.dep : 0;
    try { const list = await (dep ? nk.rtCarAt(rt.a, rt.b, dep) : (m === 'car' ? nk.rtCar : nk.rtWalk)(rt.a, rt.b)); if (n !== rt.n || (m === 'car' && dep !== (rt.dep || 0))) return; rt[m] = { st: 'ok', list, sel: 0, dep }; if (m === 'car') rtPre(); }
    catch (e) { if (n !== rt.n || (m === 'car' && dep !== (rt.dep || 0))) return; rt[m] = { st: 'err', err: e.message || '경로를 못 받았어요' }; }
    if (rt.mode !== m) return;
    if (rt.fol) { rtPrep(); rtDraw(false); rtTick(); return; }
    rtPaint(); rtDraw(true);
  }
  // 🚗 보이는 경로: 더 보기 전엔 처음 3개 (3사 추천이 겹치는 길 → 빠른 순, 2026-12-09)
  const rtVis = d => rt.mode !== 'car' || d.more === 'done' ? d.list : d.list.slice(0, 3);
  // 🚗 [더 보기]: 무료 도로 · TMAP 최소 시간 · 네이버 빠른 길을 받아 보탬 (고른 경로는 그대로)
  // (1210-306) 다른 길이 실제로 있을 때만 [더 보기]:
  //   직선 3km 안 → 다른 길이 나올 수 없어서 받지 않음(한도 안 씀) · 그보다 멀면 길이 나온 뒤 뒤에서 미리 받아 보고 새 길이 있을 때만 보여 줌
  //   d.pre: short(가까움) · load(받는 중) · new(새 길 있음) · none(같은 길뿐) · err(못 받음 → 예전처럼 버튼으로 다시) / 숨은 경로가 있으면 늘 보여 줌
  const RT_MORE_KM = 3;
  const rtKm = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
  function rtPre() {
    const d = rt.car, nk = window.navKit, n = rt.n;
    if (!d || d.st !== 'ok' || d.dep || d.pre || !nk || !nk.rtCarMore) return;
    if (rtKm(rt.a, rt.b) < RT_MORE_KM) { d.pre = 'short'; return; }
    d.pre = 'load';
    const done = () => { if (rt.mode === 'car' && !rt.fol) { rtPaint(); if (d.more === 'done') rtDraw(false); } };
    nk.rtCarMore(rt.a, rt.b, d.list).then(L => {
      if (n !== rt.n || rt.car !== d) return;
      d.preL = L; d.pre = L.length > d.list.length ? 'new' : 'none';
      if (d.more === 'load') rtMoreUse(d); // 미리 받는 중에 눌렀으면 이어서 펼침
      done();
    }, () => { if (n !== rt.n || rt.car !== d) return; d.pre = 'err'; if (d.more === 'load') d.more = 'err'; done(); });
  }
  function rtMoreUse(d) { const cur = d.list[d.sel], L = d.preL || d.list; d.list = L; d.sel = Math.max(0, L.findIndex(y => y.pts === cur.pts)); d.more = 'done'; }
  async function rtMore() {
    const d = rt.car, nk = window.navKit, n = rt.n;
    if (!d || d.st !== 'ok' || d.more === 'load' || d.more === 'done' || !nk || !nk.rtCarMore) return;
    // (1210-306) 미리 받아 두었거나(new·none) 가까운 길(short)이면 받지 않고 바로 펼침 (숨은 경로만 있으면 그것만)
    if (d.pre === 'new' || d.pre === 'none' || d.pre === 'short') { rtMoreUse(d); if (rt.mode === 'car' && !rt.fol) { rtPaint(); rtDraw(true); } return; }
    if (d.pre === 'load') { d.more = 'load'; rtPaint(); return; } // 미리 받기가 끝나면 rtPre가 펼침
    d.more = 'load'; rtPaint();
    try {
      const cur = d.list[d.sel], L = await nk.rtCarMore(rt.a, rt.b, d.list); if (n !== rt.n || rt.car !== d) return;
      d.list = L; d.sel = Math.max(0, L.findIndex(y => y.pts === cur.pts)); d.more = 'done';
    } catch { if (n !== rt.n || rt.car !== d) return; d.more = 'err'; }
    if (rt.mode === 'car' && !rt.fol) { rtPaint(); rtDraw(true); }
  }
  function rtClear() { rt.ov.forEach(o => o.setMap(null)); rt.ov = []; }
  // 지도에 경로선: 다른 경로는 회색(누르면 그 경로), 고른 경로는 흰 테두리 + 색 선. fit: 보이는 경로가 다 들어오게 (아래 길찾기 화면·위 도구 줄을 피해서)
  function rtDraw(fit) {
    rtClear(); if (!rt.on || !kk.map) return;
    const K = KX(), ll = p => new K.LatLng(p[0], p[1]), d = rt[rt.mode], bd = new K.LatLngBounds();
    bd.extend(new K.LatLng(rt.a.lat, rt.a.lng)); bd.extend(new K.LatLng(rt.b.lat, rt.b.lng));
    if (rt.mode !== 'bus' && d && d.st === 'ok') {
      const add = o => { o.setMap(kk.map); rt.ov.push(o); return o; };
      if (!rt.fol) rtVis(d).forEach((x, i) => {
        if (i === d.sel) return;
        const pa = x.pts.map(ll); pa.forEach(p => bd.extend(p));
        const pl = add(new K.Polyline({ path: pa, strokeWeight: 6, strokeColor: '#8a94a6', strokeOpacity: 0.7, zIndex: 1 }));
        K.event.addListener(pl, 'click', () => rtSel(i));
      });
      const x = d.list[d.sel], path = x.pts.map(ll);
      add(new K.Polyline({ path, strokeWeight: 11, strokeColor: '#ffffff', strokeOpacity: 0.95, zIndex: 2 }));
      add(new K.Polyline({ path, strokeWeight: 7, strokeColor: RT_COL[rt.mode], strokeOpacity: 1, zIndex: 3 }));
      path.forEach(p => bd.extend(p));
      if (rt.mode === 'walk') for (const [q, p] of [[rt.a, x.pts[0]], [rt.b, x.pts[x.pts.length - 1]]]) if (rtKm(q, { lat: p[0], lng: p[1] }) > 0.008) add(new K.Polyline({ path: [new K.LatLng(q.lat, q.lng), ll(p)], strokeWeight: 4, strokeColor: RT_COL.walk, strokeOpacity: 0.65, strokeStyle: 'shortdot', zIndex: 2 })); // (1210-396) 길이 없는 곳은 흐린 점선
    }
    if (rt.mode === 'bus' && d && d.st === 'ok' && !rt.fol && window.navKit && navKit.busLines) navKit.busLines(d, [rt.b.lat, rt.b.lng]).forEach(x => { // (1210-386) 고른 대중교통 경로
      const path = x.pts.map((p, i) => ll(p || [rt.a.lat, rt.a.lng])), add = o => { o.setMap(kk.map); rt.ov.push(o); }; path.forEach(p => bd.extend(p));
      if (!x.w) add(new K.Polyline({ path, strokeWeight: 11, strokeColor: '#ffffff', strokeOpacity: 0.95, zIndex: 2 }));
      add(new K.Polyline({ path, strokeWeight: x.w ? 5 : 7, strokeColor: x.c, strokeOpacity: 1, strokeStyle: x.w ? 'shortdot' : 'solid', zIndex: 3 }));
      if (x.t) add(new K.CustomOverlay({ position: path[Math.floor(path.length / 2)], content: `<div class="rt-pin" style="background:${x.c}">${escH(x.t)}</div>`, yAnchor: 1.3, zIndex: 6 }));
    });
    if (fit && !rt.fol && !rt.full) {
      const top = (kk.el.querySelector('.kk-tools') || {}).offsetHeight || 0, bot = rt.el && !rt.el.hidden ? rt.el.offsetHeight : 0;
      kk.map.setBounds(bd, top + 40, 40, bot + 40, 40);
    }
  }
  function rtSel(i) {
    const d = rt[rt.mode]; if (!d || d.st !== 'ok' || !d.list[i]) return;
    d.sel = i; rtPaint(); rtDraw(false); // 지도는 움직이지 않음 (2026-12-10)
  }
  // 🚗 길찾기 자동차 경로를 세로 목록으로 (2026-12-10 · 장소 카드에 있던 모양): 시간(+더 걸리는 분) · 회사 그림 · N사 추천 · 이름표 / 거리 · 통행료 · 지나는 길
  //   시간·거리·통행료가 거의 같은 경로(카카오 추천 = 최단 시간 등)는 한 줄로 묶고 이름표만 붙임. 줄을 누르면 그 경로(묶인 줄은 첫 경로)
  function rtCarRows(d, vis, sic, nk) {
    const rows = [];
    vis.forEach((y, i) => {
      const tg = (y.tags && y.tags.length ? y.tags : [y.tag]).map(t => CAR_TAG[t] || t);
      const r = rows.find(z => Math.abs(z.x.min - y.min) < 0.6 && Math.abs(z.x.km - y.km) < Math.max(0.3, y.km * 0.01) && z.x.toll === y.toll);
      if (r) { r.ii.push(i); tg.forEach(t => { if (!r.tags.includes(t)) r.tags.push(t); }); (y.src || []).forEach(s => { if (!r.src.includes(s)) r.src.push(s); }); (y.rec || []).forEach(s => { if (!r.rec.includes(s)) r.rec.push(s); }); }
      else rows.push({ i, ii: [i], x: y, tags: tg, src: [...(y.src || [])], rec: [...(y.rec || [])] });
    });
    const rm = m => Math.max(1, Math.round(m)), fast = Math.min(...rows.map(r => rm(r.x.min)));
    const rs = n => String(n).replace(/\s*\(.*\)\s*$/, '').replace(/고속도로지선$/, '지선').replace(/고속화도로$/, '고속화').replace(/고속도로$/, '') || n;
    return `<div class="pc-cars rt-cars">${rows.map(r => {
      const x = r.x, df = rm(x.min) - fast, rd = (x.roads || []).map(rs).join(' → ');
      return `<button type="button" class="pc-car rt-car${r.ii.includes(d.sel) ? ' on' : ''}" data-rs="${r.i}"><span class="t">${escH(rtFm(x.min))}${df >= 1 ? `<em>+${escH(rtFm(df))}</em>` : ''}</span>`
        + `<span class="tg">${sic({ src: r.src })}${r.rec.length >= 2 ? `<i class="rc">${r.rec.length}사 추천</i>` : ''}${r.tags.map((t, i) => `<i${i || /^(추천|TMAP 추천|네이버 추천)$/.test(t) ? '' : ' class="o"'}>${escH(t)}</i>`).join('')}</span>`
        + `<span class="m">${fmtKm(x.km)}km · ${x.toll ? '통행료 ' + Number(x.toll).toLocaleString() + '원' : '통행료 없음'}${rd ? ' · ' + escH(rd) : ''}</span></button>`;
    }).join('')}</div>`;
  }
  function rtPaint() {
    const el = rtEl(); if (!rt.on) { el.hidden = true; return; }
    if (rt.fol) { rtFolPaint(); return; }
    const nk = window.navKit, d = rt[rt.mode];
    const hd = `<div class="rt-hd"><div class="rt-ab"><span><i class="a">출발</i><em>${escH(rt.a.q)}</em></span><span><i class="b">도착</i><em>${escH(rt.b.q)}</em></span></div>`
      + `<button data-rt="sw" title="출발·도착 바꾸기" aria-label="출발·도착 바꾸기">${RT_IC.sw}</button><button data-rt="ed">수정</button><button data-rt="x" aria-label="닫기">✕</button></div>`;
    const md = `<div class="rt-md">${[['car', '자동차'], ['bus', '대중교통'], ['walk', '도보']].map(([k, t]) => `<button data-rm="${k}" class="${rt.mode === k ? 'on' : ''}">${RT_IC[k]}<span>${t}</span></button>`).join('')}${rt.full ? '' : '<button data-rt="full" class="ls">목록 크게</button>'}</div>`;
    let bd = '', big = false;
    if (rt.mode === 'bus') {
      const b = rt.bus, odc = nk && nk.odsayTxt ? nk.odsayTxt() : '';
      big = !!(b && b.st === 'ok' && nk && nk.busHtml);
      bd = !nk ? '' : !b || b.st === 'load' ? '<div class="ln">대중교통 찾는 중…</div>'
        : b.st === 'near' ? '<div class="ln">걸어갈 만큼 가까워요 · 도보를 눌러 보세요</div>'
        : b.st === 'err' ? `<div class="ln err">${escH(b.err)}</div><button class="bus" data-rt="re">다시 찾기</button>`
        : `<div class="kb">${nk.busCards(b, { name: rt.b.q, pt: { q: rt.b.q, lat: rt.b.lat, lng: rt.b.lng, st: 'ok' } })}${b.saved ? `<div class="ln"><small>${new Date(b.saved).getMonth() + 1}월 ${new Date(b.saved).getDate()}일에 찾은 경로예요. 도착 시간은 지금 시간이에요.</small></div><button class="bus" data-rt="rn">새로 찾기</button>` : ''}${odc && !b.saved ? `<div class="ln"><small>${escH(odc)}</small></div>` : ''}</div>`
          + (nk.busLinks ? nk.busLinks(rt.a, rt.b) : ''); // 카카오대중교통 · 네이버대중교통 (⚙ 길찾기 버튼에서 켠 것)
    } else if (!d || d.st === 'load') bd = `<div class="ln">${rt.mode === 'car' ? (rt.dep ? '출발 시각 기준 ' : '') + '자동차' : '도보'} 경로 찾는 중…</div>`;
    else if (d.st === 'err') bd = `<div class="ln err">${escH(d.err)}</div><button class="bus" data-rt="re">다시 찾기</button>`;
    else {
      const x = d.list[d.sel], car = rt.mode === 'car', fut = car && d.dep;
      // 경로 출처 (TMAP이 하나라도 있을 때만): 카카오 · TMAP 그림, 같은 길이면 둘 다
      const sic = car && nk && nk.srcIc && d.list.some(y => (y.src || []).some(s => s !== 'kakao')) ? y => nk.srcIc(y.src) : () => '';
      const vis = rtVis(d), hid = d.list.length - vis.length;
      const rc = y => car && y.rec && y.rec.length >= 2 ? `<i class="rc">${y.rec.length}사 추천</i>` : '';
      // (1210-306) 다른 길이 없으면(가까움 · 같은 길뿐 · 아직 미리 받는 중) 숨은 경로가 없을 때 [더 보기]를 안 보임
      const noNew = d.pre === 'short' || d.pre === 'none' || d.pre === 'load', newN = d.pre === 'new' && d.preL ? d.preL.length - d.list.length : 0;
      const more = !car || fut || d.more === 'done' || !nk || !nk.rtCarMore || (noNew && hid <= 0) ? '' : d.more === 'load' ? '<div class="pc-more wait">더 찾는 중… (무료 도로 · TMAP 최소 시간 · 네이버 빠른 길)</div>'
        : noNew ? `<button type="button" class="pc-more" data-rt="more">더 보기 <small>숨은 경로 ${hid}개</small></button>`
        : `<button type="button" class="pc-more" data-rt="more">${d.more === 'err' ? '⚠ 못 받았어요 · 다시 ' : ''}더 보기 <small>${newN > 0 ? `다른 길 ${newN}개 (무료 도로 · TMAP 최소 시간 · 네이버 빠른 길)` : '무료 도로 · TMAP 최소 시간 · 네이버 빠른 길'}${hid > 0 ? ` · 숨은 경로 ${hid}개` : ''}</small></button>`;
      const tb = `<div class="rt-tb">${vis.map((y, i) => `<button data-rs="${i}" class="${i === d.sel ? 'on' : ''}"><b>${sic(y)}${escH(y.tag)}</b>${rc(y)}<span>${rtFm(y.min)}</span><small>${car ? fmtKm(y.km) + 'km' : rtDist(y.m)}</small></button>`).join('')}</div>`
        + (d.list.note ? `<div class="ln"><small>${escH(d.list.note)}</small></div>` : '')
        + (car && d.list.bt && nk && nk.basisTxt ? `<div class="pc-basis">${escH(nk.basisTxt(d.list.bt, d.list.tt))}</div>` : '') + more;
      // (2026-12-10) 'TMAP 최소시간은 추천과 같은 길 …' 줄은 뺌 (같은 길은 칸의 회사 그림·N사 추천으로 보임)
      if (car) bd = rtCarRows(d, vis, sic, nk)
        + (fut && d.list.note ? `<div class="pc-basis">${escH(d.list.note)}</div>` : '')
        + (d.list.bt && nk && nk.basisTxt ? `<div class="pc-basis">${escH(nk.basisTxt(d.list.bt, d.list.tt))}</div>` : '') + more
        + `<div class="ln">${rtFm(x.min)} <small>· ${fmtKm(x.km)}km · ${x.toll ? `통행료 ${Number(x.toll).toLocaleString()}원` : '통행료 없음'} · ${rtArr(x.min, fut || 0)}</small></div>`
        + (nk && nk.carLinks ? nk.carLinks(rt.a, rt.b) : '');
      else {
        big = true;
        bd = tb + `<div class="ln">${rtFm(x.min)} <small>· ${rtDist(x.m)} · ${rtArr(x.min)}</small></div>`
          + (x.near ? `<div class="ln nr"><small>걷는 길이 목적지 앞까지만 있어요. <b>인근 주소${x.near.q ? `(${escH(x.near.q)})` : ''}로 안내해요</b> · 목적지에서 약 ${rtDist(x.near.m)}</small></div>` : '')
          + `<button class="rt-fl" data-rt="fol">${RT_IC.walk}<span>바로안내 시작</span></button>`; // (2026-12-10) 단계별 경로 목록은 뺌
      }
    }
    el.classList.remove('fol');
    const depOk = rt.mode === 'car' && nk && nk.rtCarAt;
    const full = !!rt.full, o = el.querySelector('.rt-sc'), y = rt.scR ? 0 : (el.classList.contains('full') && o ? o : el).scrollTop; rt.scR = false;
    el.innerHTML = `<div class="rt-top">${hd + md}</div><div class="rt-sc">${depOk ? rtDepRow() : ''}<div class="rt-bd">${bd}</div></div>` + (depOk && rt.tp ? rtTpHtml() : '')
      + (rt.mode === 'bus' ? '' : '<button type="button" class="rt-mp" data-rt="mini"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.500 6.500 5.500-2 6 2 5.500-2v13l-5.500 2-6-2-5.500 2zM9 4.500v13M15 6.500v13"/></svg>지도 보기</button>'); // (1210-396) 대중교통은 카드만 봄 → 버튼 없앰
    el.classList.toggle('full', full); el.classList.toggle('nomp', rt.mode === 'bus'); document.documentElement.classList.toggle('rtFull', full);
    (full ? el.querySelector('.rt-sc') : el).scrollTop = y;
    if (full && rt.mode !== 'bus') { const s = el.querySelector('.rt-sc'), mp = el.querySelector('.rt-mp'); let y0 = s.scrollTop; mp.classList.toggle('dn', !!rt.mpD && y0 > 40); s.addEventListener('scroll', () => { const d = s.scrollTop - y0; if (Math.abs(d) < 8) return; y0 = s.scrollTop; rt.mpD = d > 0 && y0 > 40; mp.classList.toggle('dn', rt.mpD); }, { passive: true }); }
    el.classList.toggle('tpon', !!(depOk && rt.tp));
    el.classList.toggle('big', big); el.hidden = false;
    if (rt.mode === 'bus' && big && nk.fit) nk.fit(el);
    kk.el.style.setProperty('--kkpc', (full ? 0 : el.offsetHeight) + 'px'); kk.el.classList.add('pcon');
  }
  function rtClick(e) {
    if (e.target.closest('a, [data-hjlat]')) return false; // 길찾기 앱 · 빙구네비 버튼은 앱이 처리
    const s = e.target.closest('[data-ksort],[data-kmore]');
    if (s) { const b = rt.bus; if (b && b.st === 'ok') { if (s.dataset.ksort) { b.so = s.dataset.ksort; b.op = null; b.sel = null; navKit.busRe(b.paths); } else b.open = !b.open; rtPaint(); if (!rt.full) rtDraw(true); } return true; }
    const bl = e.target.closest('[data-bl]'); // (1210-386) 경로 카드: 펼치기 · 바로안내 시작 · 계속 안내 · 안내 종료
    if (bl) { const b = rt.bus; if (b && b.st === 'ok' && navKit.busAct(bl.dataset.bl, b, +bl.dataset.i, rt.a, rt.b)) { rtPaint(); if (!rt.full) rtDraw(true); } return true; }
    const kr = e.target.closest('[data-pcb="kre"]'); if (kr) { rt.busF = true; rt.bus = null; rtLoad('bus'); return true; } // 🚏 운행 종료 → 경로 다시 찾기
    const m = e.target.closest('[data-rm]'); if (m) { try { localStorage.setItem('mv.rtMode', m.dataset.rm); } catch {} rt.mode0 = m.dataset.rm; if (m.dataset.rm !== rt.mode) rtMode(m.dataset.rm); return true; }
    const tp = e.target.closest('[data-rtp]'); if (tp) { if (!tp.disabled) rtTpStep(tp.dataset.rtp); return true; }
    if (e.target.closest('.rt-tp')) return true; // 창 빈 곳
    const dp = e.target.closest('[data-rdep]');
    if (dp) { const k = dp.dataset.rdep; if (k === 't') rtTpOpen(); else if (k !== rt.depK) rtSetDep(k, +k ? Date.now() + +k * 60000 : 0); return true; }
    const sb = e.target.closest('[data-rs]'); if (sb) { rtSel(+sb.dataset.rs); return true; }
    const st = e.target.closest('[data-rst]');
    if (st) { const d = rt.walk, s2 = d && d.st === 'ok' && d.list[d.sel].steps[+st.dataset.rst]; if (s2 && isFinite(s2.lat)) { kk.follow = false; kk.map.setLevel(2); kk.map.panTo(new (KX()).LatLng(s2.lat, s2.lng)); } return true; }
    const b = e.target.closest('[data-rt]'); if (!b) return false;
    const k = b.dataset.rt, nk = window.navKit;
    if (k === 'x') rtX();
    else if (k === 'sw') { const a = rt.b, c = rt.a; if (nk && nk.rtSync) nk.rtSync(a, c); rtOpen(a, c); }
    else if (k === 'ed') { if (nk && nk.rtSync) nk.rtSync(rt.a, rt.b); if (nk && nk.rtEdit) nk.rtEdit(); }
    else if (k === 're') { rt[rt.mode] = null; rtLoad(rt.mode); } else if (k === 'rn') { rt.busF = true; rt.bus = null; rtLoad('bus'); } // (1210-387) 저장된 경로 → 새로 찾기
    else if (k === 'more') { if (rt.car && rt.car.more === 'err') rt.car.more = ''; rtMore(); }
    else if (k === 'fol') rtFol();
    else if (k === 'mini') rtFull(false);
    else if (k === 'full') rtFull(true);
    else if (k === 'fx') rtFolEnd();
    else if (k === 'up') { rt.up = !rt.up; try { localStorage.setItem('mv.rtUp', rt.up ? '1' : '0'); } catch {} if (rt.fol) { rtRotBox(rt.up); cmpStart(); kk.follow = true; kkMe(); } rtFolPaint(); }
    else if (k === 'rew') rtReMe();
    else if (k === 'vo') { rt.vo = !rt.vo; try { localStorage.setItem('mv.rtVo', rt.vo ? '1' : '0'); } catch {} rt.vs = { hi: rt.vo ? 1 : 0 }; const nk2 = window.navKit; if (!rt.vo && nk2 && nk2.say) nk2.say('', true); rtTick(); } // 켤 때: '음성 안내를 켰어요' + 지금 할 안내를 한 문장으로
    else return false;
    return true;
  }
  // ---------- 🚶 지도로 따라가기: 스카이뷰 + 고른 도보 경로선 + 내 위치(지도가 따라감) + 남은 거리·시간 + 다음 안내 한 줄 ----------
  //   (2026-12-10) 늘 스카이뷰 (위 [스카이뷰] 켜고 끄기 없음) · N(북쪽 위) ↔ 진행 방향 위 버튼 (기억) · 방향은 휴대폰 나침반, 안 되면 경로선 방향
  //   · 늘 새 GPS 위치 받기(저장된 위치 안 씀) · 경로선 가까이면 내 점을 경로선 위에 붙여 부드럽게
  const RT_UP_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2.5 L20 21 L12 16.5 L4 21 Z" fill="currentColor"/></svg>'; // 진행 방향 위 (빙구네비 화살표 모양)
  function rtFol() {
    const d = rt.walk; if (!d || d.st !== 'ok') return;
    if (window.BusNav) { const q = p => ({ q: p.q, lat: p.lat, lng: p.lng }); window.BusNav.walk(q(rt.a), q(rt.b), d.list[d.sel]); return; } // (1210-386) 브이월드 지도 · 방향 버튼 · 주변 찾기가 있는 새 안내 화면
    document.documentElement.classList.remove('rtFull'); if (rt.el) rt.el.classList.remove('full');
    rt.fol = true; rt.arrived = false; rt.fs = null; rt.snap = null; rt.rhd = null; rt.vs = {}; rt.inL = false;
    rtGpsReset(); rt.folT = Date.now();
    clearInterval(rt.wkI); rt.wkI = setInterval(rtWeakChk, 2000); // 📶 GPS가 안 와도 '신호 약함'을 띄우려고 2초마다 봄
    rt.sky0 = !!kkOpt.sky; if (!kkOpt.sky) kkLayer('sky', true, true);
    kkPcHide(); rtPrep(); rtDraw(false);
    kk.follow = true; kk.el.classList.add('rtfol');
    // 처음 확대: 1단계 (카카오 지도 가장 확대, 2026-12-10 · 예전 2단계)
    if (me) { kk.map.setLevel(1); kk.map.setCenter(new (KX()).LatLng(me.lat, me.lng)); } else { kk.map.setLevel(1); kk.map.setCenter(new (KX()).LatLng(rt.a.lat, rt.a.lng)); }
    GEO.maximumAge = 0; locStop(); locStart(); // 따라가는 동안은 늘 새 위치 (예전엔 10초 전 저장된 위치도 받았음)
    if (rt.up) rtRotBox(true);
    cmpStart(); rtRot.t = 0; if (!rtRot.raf) rtRot.raf = requestAnimationFrame(rtRotLoop);
    wakeSync(); rtTick(); kkMe();
  }
  function rtFolEnd(quiet) {
    if (!rt.fol) return;
    rt.fol = false; rt.fs = null; rt.snap = null; kk.follow = false; kk.el.classList.remove('rtfol');
    if (rt.vo && window.navKit && navKit.say) navKit.say('', true); // 말하던 안내 멈춤
    rtDash(null); rt.inL = false;
    clearInterval(rt.wkI); rt.wkI = 0; rt.wk = false; if (kk.meEl) kk.meEl.classList.remove('weak');
    if (rtRot.on) rtRotBox(false);
    cmpStop(); if (rtRot.raf) { cancelAnimationFrame(rtRot.raf); rtRot.raf = 0; } rt.dotA = null;
    GEO.maximumAge = 10000;
    if (kkOpt.sky !== rt.sky0) kkLayer('sky', rt.sky0, true); // 스카이뷰는 따라가기 전대로
    wakeSync(); kkMe();
    if (!quiet) { rtPaint(); rtDraw(true); }
  }
  // 🧭 진행 방향 위: 카카오 지도는 돌릴 수 없어서 지도판(.kk-map)을 화면 대각선보다 큰 정사각형으로 키워 통째로 돌림.
  //   내 위치(지도 가운데)는 화면 아래쪽(높이의 20%)에 와서 앞쪽 길이 더 보임. 돌아간 동안 손으로 끌기·두 손가락 확대는 막음(방향이 엉킴) → ＋/－ 버튼, N으로 바꾸면 다시 됨
  rt.up = (() => { try { return localStorage.getItem('mv.rtUp') !== '0'; } catch { return true; } })();
  const rtRot = { on: false, cur: null, raf: 0, t: 0 };
  function rtRotBox(on) {
    const m = kk.el.querySelector('.kk-map'), W0 = kk.el.clientWidth, H0 = kk.el.clientHeight, c = kk.map.getCenter();
    if (on) { const D = Math.ceil(2 * Math.hypot(W0 / 2, H0 * 0.7)) + 8; Object.assign(m.style, { inset: 'auto', left: (W0 - D) / 2 + 'px', top: (H0 - D) / 2 + 'px', width: D + 'px', height: D + 'px' }); }
    else { m.style.cssText = ''; }
    rtRot.on = on; kk.el.classList.toggle('rot', on);
    kk.map.relayout(); kk.map.setCenter(c);
    try { kk.map.setDraggable(!on); kk.map.setZoomable(!on); } catch {}
    rtRotApply();
  }
  function rtRotApply() {
    const m = kk.el.querySelector('.kk-map'), deg = rtRot.on && rtRot.cur != null ? rtRot.cur : 0;
    m.style.transform = rtRot.on ? `translate(0px,${Math.round(kk.el.clientHeight * 0.2)}px) rotate(${(-deg).toFixed(1)}deg)` : '';
    kk.el.style.setProperty('--rtr', deg.toFixed(1) + 'deg');
    if (kk.meEl) kk.meEl.style.setProperty('--hd', (rtRot.cur || 0).toFixed(1) + 'deg');
  }
  // 화면마다: 나침반(2초 안에 온 값) → 없으면 경로선 방향으로 지도·내 점의 부채꼴을 부드럽게 돌림
  function rtRotLoop() {
    rtRot.raf = 0; if (!rt.fol) return;
    const now = performance.now(), dt = rtRot.t ? Math.min(200, now - rtRot.t) : 0; rtRot.t = now;
    const h = cmp.h != null && Date.now() - cmp.t < 2000 ? cmp.h : rt.rhd;
    if (h != null) {
      if (rtRot.cur == null) rtRot.cur = h;
      else { const d = ((h - rtRot.cur) % 360 + 540) % 360 - 180; rtRot.cur = (rtRot.cur + d * Math.min(1, dt / 250) + 360) % 360; }
    }
    if (kk.meEl) kk.meEl.classList.toggle('hd', rtRot.cur != null);
    rtRotApply();
    if (!document.hidden) rtRot.raf = requestAnimationFrame(rtRotLoop);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && rt.fol && !rtRot.raf) { rtRot.t = 0; rtRot.raf = requestAnimationFrame(rtRotLoop); } });
  window.addEventListener('resize', () => { if (rtRot.on) setTimeout(() => { if (rtRot.on) rtRotBox(true); }, 150); }); // 세로 ↔ 가로
  // 🧭 휴대폰 나침반: 안드로이드 크롬은 deviceorientationabsolute(북쪽 기준 alpha), 아이폰은 webkitCompassHeading (처음 한 번 허락)
  //   화면을 가로로 돌렸으면 그만큼 더함
  const cmp = { on: false, h: null, t: 0, fn: null };
  function cmpStart() {
    if (cmp.on) return; cmp.on = true;
    cmp.fn = e => {
      let h = e.webkitCompassHeading != null && isFinite(e.webkitCompassHeading) ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null;
      if (h == null || !isFinite(h)) return;
      const so = (screen.orientation && screen.orientation.angle) || +window.orientation || 0;
      cmp.h = ((h + so) % 360 + 360) % 360; cmp.t = Date.now();
    };
    // 늘 들음 (안드로이드는 허락 없이 옴) + 허락을 묻는 브라우저(아이폰)는 물어 둠 → 허락하면 그때부터 옴
    window.addEventListener('deviceorientationabsolute', cmp.fn); window.addEventListener('deviceorientation', cmp.fn);
    const R = window.DeviceOrientationEvent && window.DeviceOrientationEvent.requestPermission;
    if (typeof R === 'function') { try { R.call(window.DeviceOrientationEvent).catch(() => {}); } catch {} }
  }
  function cmpStop() {
    if (!cmp.on) return; cmp.on = false; cmp.h = null;
    window.removeEventListener('deviceorientationabsolute', cmp.fn); window.removeEventListener('deviceorientation', cmp.fn);
  }
  // 내 점을 지금 그려진 자리에서 새 자리로 0.9초 동안 옮김
  function rtDotTo(q) {
    const K = KX(); if (!kk.me) return;
    const from = rt.dotA ? rt.dotA.cur : { lat: q.lat, lng: q.lng };
    rt.dotA = { from, to: { lat: q.lat, lng: q.lng }, cur: from, t0: performance.now() };
    const step = () => {
      const A = rt.dotA; if (!A || !rt.fol) return;
      const k = Math.min(1, (performance.now() - A.t0) / 900);
      A.cur = { lat: A.from.lat + (A.to.lat - A.from.lat) * k, lng: A.from.lng + (A.to.lng - A.from.lng) * k };
      kk.me.setPosition(new K.LatLng(A.cur.lat, A.cur.lng));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
  // 경로선에 들어서기 전: 내 위치 → 선 위 가장 가까운 자리 점선 (q = [lat, lng], null이면 지움)
  function rtDash(q) {
    const p = rt.gp || me;
    if (!q || !p || !kk.map || !rt.fol) { if (rt.dash) { rt.dash.setMap(null); rt.dash = null; } return; }
    const K = KX(), path = [new K.LatLng(p.lat, p.lng), new K.LatLng(q[0], q[1])];
    if (rt.dash) rt.dash.setPath(path);
    else rt.dash = new K.Polyline({ map: kk.map, path, strokeWeight: 5, strokeColor: RT_COL.walk, strokeOpacity: 0.95, strokeStyle: 'shortdash', zIndex: 4 });
  }
  // 고른 경로의 점마다 출발에서부터 거리(m)
  function rtPrep() {
    const d = rt.walk; if (!d || d.st !== 'ok') return;
    const x = d.list[d.sel], P = x.pts, C = [0];
    for (let i = 1; i < P.length; i++) { const cl = Math.cos(P[i][0] * Math.PI / 180); C.push(C[i - 1] + Math.hypot((P[i][1] - P[i - 1][1]) * 111320 * cl, (P[i][0] - P[i - 1][0]) * 110540)); }
    x.cum = C;
  }
  // 내 위치를 경로선에 비춰서: 벗어난 거리(off) · 남은 거리(left) · 다음 안내(nx: 단계 · 거기까지 거리)
  // 📶 (2026-12-10) 지하차도·지하상가처럼 GPS가 약할 때
  //   · 오차 40m 넘는 위치는 버리고 마지막 좋은 위치 그대로 (점·남은 거리·음성이 튀지 않게). 좋은 위치를 20초 넘게 못 받으면 80m까지는 받음
  //   · 좋은 위치가 10초 넘게 안 오면 'GPS 신호 약함 · 마지막 위치' + 내 점 흐리게 (다시 오면 저절로 원래대로)
  //   · '경로에서 벗어났어요'는 오차 30m 안 위치로 두 번 연속 벗어났을 때만
  //   · 경로 위 자리는 지난 자리 근처에서 먼저 찾음 (튀는 위치 하나로 경로 한참 앞·뒤로 건너뛰지 않게)
  const RT_ACC_OK = 40, RT_ACC_LATE = 80, RT_ACC_OFF = 30;
  function rtGpsReset() { rt.gp = null; rt.gpSrc = null; rt.gpT = 0; rt.offN = 0; rt.pd = null; rt.pdT = 0; rt.wk = false; }
  const rtWeak = () => rt.fol && !rt.arrived && Date.now() - (rt.gpT || rt.folT || Date.now()) > 10000;
  function rtWeakChk() {
    if (!rt.fol) return;
    const w = rtWeak(); if (kk.meEl) kk.meEl.classList.toggle('weak', w);
    if (w !== rt.wk) { rt.wk = w; rtFolPaint(); }
  }
  function rtTick() {
    if (!rt.on || !rt.fol) return;
    const d = rt.walk;
    // 새 GPS 위치를 받을지
    let fresh = false;
    if (me && me !== rt.gpSrc) {
      rt.gpSrc = me;
      const a = me.acc || 0, late = Date.now() - (rt.gpT || rt.folT || 0) > 20000;
      if (a <= RT_ACC_OK || !rt.gpT || (late && a <= RT_ACC_LATE)) { rt.gp = me; fresh = true; if (a <= RT_ACC_OK) rt.gpT = Date.now(); }
      rtWeakChk();
      if (!fresh && rt.fs) return; // 버린 위치: 화면은 그대로
    }
    const me0 = rt.gp || me;
    if (!me0 || !d || d.st !== 'ok') { rtFolPaint(); return; }
    const x = d.list[d.sel], P = x.pts; if (!x.cum) rtPrep(); const C = x.cum;
    const cl = Math.cos(me0.lat * Math.PI / 180), X = p => (p[1] - me0.lng) * 111320 * cl, Y = p => (p[0] - me0.lat) * 110540;
    // 지난 자리(pd) 근처: 뒤로 40m ~ 앞으로 (지난 뒤 걸었을 만큼 + 60m)
    const lo = rt.pd != null ? rt.pd - 40 : -Infinity, hi = rt.pd != null ? rt.pd + 60 + Math.min(600, (Date.now() - rt.pdT) / 1000 * 2.5) : Infinity;
    let best = Infinity, bi = 0, bt = 0, bestL = Infinity, li = 0, lt = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const ax = X(P[i]), ay = Y(P[i]), dx = X(P[i + 1]) - ax, dy = Y(P[i + 1]) - ay, L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0, qx = ax + t * dx, qy = ay + t * dy, dd = qx * qx + qy * qy;
      if (dd < best) { best = dd; bi = i; bt = t; }
      if (C[i + 1] >= lo && C[i] <= hi && dd < bestL) { bestL = dd; li = i; lt = t; }
    }
    // 근처 자리가 선에서 멀지 않으면(25m·오차 안) 그쪽 (멀리 떨어진 다른 구간이 조금 더 가까워도)
    if (rt.inL && rt.pd != null && bestL < Infinity && Math.sqrt(bestL) <= Math.max(25, Math.min(me0.acc || 0, 40))) { best = bestL; bi = li; bt = lt; }
    const off = Math.sqrt(best), done = C[bi] + (C[bi + 1] - C[bi]) * bt, total = C[C.length - 1];
    if (fresh || rt.pd == null) { rt.pd = done; rt.pdT = Date.now(); }
    // (2026-12-10) 경로선에 들어서기 전(출발지가 선 밖): 내 점은 GPS 그대로 + 선까지 점선 (빙구네비처럼) · 선 가까이(15~25m) 오면 그때부터 선 위에 붙임
    //   예전엔 처음부터 20~35m 안이면 선에 붙여서, 선 밖에서 출발하면 점이 선 ↔ 실제 자리로 튀었음
    if (!rt.inL && off <= Math.max(15, Math.min(me0.acc || 0, 25))) rt.inL = true;
    const pre = !rt.inL, left = Math.max(0, total - done) + (pre ? off : 0);
    // 경로선 위 가장 가까운 자리: 들어선 뒤 GPS 오차 안(20~35m)이면 내 점을 거기에 그림 · 그 자리에서 12m 앞쪽 방향 = 나침반이 없을 때 지도 방향
    if (P.length > 1) {
      const sp = [P[bi][0] + (P[bi + 1][0] - P[bi][0]) * bt, P[bi][1] + (P[bi + 1][1] - P[bi][1]) * bt];
      rt.snap = !pre && off <= Math.max(20, Math.min(me0.acc || 0, 35)) ? { lat: sp[0], lng: sp[1] } : null;
      if (pre && off > 8) { const dx = (sp[1] - me0.lng) * cl, dy = sp[0] - me0.lat; rt.rhd = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; } // 들어서기 전: 선 쪽이 앞
      else { let j = bi + 1; while (j < P.length - 1 && C[j] - done < 12) j++;
        const q = P[j], dx = (q[1] - sp[1]) * cl, dy = q[0] - sp[0];
        if (Math.abs(dx) + Math.abs(dy) > 1e-7) rt.rhd = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; }
      rtDash(pre ? sp : null);
    }
    const mpm = x.m && x.min ? x.m / x.min : 67; // 1분에 걷는 거리 (경로 예상 시간 기준, 없으면 4km/h)
    const nxI = x.steps.findIndex(s => s.i > bi || (s.i === bi && bt < 0.05 && s.i > 0));
    const nx = nxI >= 0 ? { g: x.steps[nxI].g, k: x.steps[nxI].k || '', m: Math.max(0, C[x.steps[nxI].i] - done) + (pre ? off : 0) } : null;
    const end = Math.hypot(X([rt.b.lat, rt.b.lng]), Y([rt.b.lat, rt.b.lng]));
    if (!(Math.min(end, left) < 25)) rt.nrT = 0; else if (!rt.nrT) rt.nrT = Date.now();
    if (!rt.arrived && (end <= 10 || (!pre && left <= 10) || (rt.nrT && Date.now() - rt.nrT > 12000 && rt.nrD != null && Math.abs(rt.nrD - left) < 1.5))) { rt.arrived = true; rtDash(null); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {} }
    rt.nrD = left;
    // 벗어남: 오차 30m 안 위치로 두 번 연속일 때만 (오차가 큰 위치는 세지도 지우지도 않음)
    const acc = me0.acc || 0, far0 = !rt.arrived && off > (pre ? 150 : Math.max(50, Math.min(100, acc * 1.5)));
    if (fresh) rt.offN = !far0 ? 0 : acc <= RT_ACC_OFF ? (rt.offN || 0) + 1 : rt.offN || 0;
    rt.fs = { off, left, min: left / mpm, nx, acc, pre, far: far0 && rt.offN >= 2 };
    rtVoice(rt.fs, nxI);
    rtFolPaint();
  }
  // 🔊 도보 음성 안내 (2026-12-10): 처음엔 꺼짐, 마지막에 고른 대로 기억 (mv.rtVo)
  //   다음 갈림길 45m 안: "40미터 앞에서 우회전" · 12m 안: "잠시 후 우회전" · 벗어나면 한 번 · 도착하면 한 번
  rt.vo = (() => { try { return localStorage.getItem('mv.rtVo') === '1'; } catch { return false; } })();
  const RT_VO_ON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path d="M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>';
  const RT_VO_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/></svg>';
  const rtSayM = m => `${Math.max(10, Math.round(m / 10) * 10)}미터`;
  function rtVoice(f, nxI) {
    const nk = window.navKit; if (!rt.vo || !f || !nk || !nk.say) return;
    const V = rt.vs || (rt.vs = {}), say = t => { nk.say((V.hi ? '음성 안내를 켰어요. ' : '') + t); V.hi = 0; };
    rtVoice1(f, nxI, V, say);
    if (V.hi) { V.hi = 0; nk.say('음성 안내를 켰어요'); }
  }
  function rtVoice1(f, nxI, V, say) {
    if (rt.arrived) { if (!V.arr) { V.arr = 1; say(`${rt.b.q}에 도착했어요. 도보 안내를 마칠게요`); } return; }
    if (f.pre && f.off <= 150) { if (!V.pre) { V.pre = 1; say(`점선을 따라 ${rtSayM(f.off)} 가면 경로가 시작돼요`); } return; }
    if (f.far) { if (!V.off) { V.off = 1; say('경로에서 벗어났어요. 다시 찾기를 눌러 주세요'); } return; }
    V.off = 0;
    const n = f.nx; if (!n || nxI < 0) return;
    if (n.g === '도착') { if (n.m <= 40 && !V.end) { V.end = 1; say(`${rtSayM(n.m)} 앞이 도착지예요`); } return; }
    const g = String(n.g || '').replace(/\s*·\s*/g, ', ').replace(/\s*이동$/, '').trim(); if (!g) return;
    if (n.m <= 12) { if (!V['n' + nxI]) { V['n' + nxI] = V['f' + nxI] = 1; say(`잠시 후 ${g}`); } }
    else if (n.m <= 45 && !V['f' + nxI]) { V['f' + nxI] = 1; say(/에서\s/.test(g) ? `${rtSayM(n.m)} 앞, ${g}` : `${rtSayM(n.m)} 앞에서 ${g}`); } // '…점에서 우회전'은 '40미터 앞, …점에서 우회전'
  }
  function rtFolPaint() {
    const el = rtEl(), f = rt.fs;
    const top = !f ? '<b>내 위치 찾는 중…</b><small></small>'
      : rt.arrived ? '<b>도착했어요</b><small></small>'
      : `<b>${rtDist(f.left)} · ${rtFm(f.min)}</b><small>${rtArr(f.min)}</small>`;
    // 50m 넘게(GPS 오차보다 크게) 벗어나면 다시 찾기
    const far = f && !rt.arrived && f.far; // 들어서기 전엔 150m 넘게 멀 때만 · 정확한 위치로 두 번 연속일 때만 (rtTick)
    const wk = rt.wk && !rt.arrived ? '<i class="gw">GPS 신호 약함 · 마지막 위치</i>' : ''; // 📶 지하차도 등
    const nx = !f ? `<span>${wk}${escH(rt.b.q)}까지 걸어가요</span>` : rt.arrived ? `<span>${escH(rt.b.q)}</span>`
      : wk ? `<span>${wk}${f.nx ? `<em>${rtDist(f.nx.m)} 앞</em> ${escH(f.nx.g || '이동')}` : ''}</span>`
      : far ? `<span class="err">경로에서 ${Math.round(f.off)}m 벗어났어요</span><button data-rt="rew">다시 찾기</button>`
      : f.pre ? `<span><em>${rtDist(f.off)}</em> 점선을 따라 경로로 가세요</span>`
      : f.nx ? `<span><em>${rtDist(f.nx.m)} 앞</em> ${f.nx.k && RT_WK[f.nx.k] ? RT_WK[f.nx.k] : ''}${escH(f.nx.g || '이동')}</span>` : `<span><em>${rtDist(f.left)} 앞</em> 도착 · ${escH(rt.b.q)}</span>`;
    // 스카이뷰 고정 (켜고 끄기 버튼 뺌, 2026-12-10) · N(북쪽 위) ↔ 진행 방향 위 (지금 모양을 보여 줌)
    const upB = rt.up ? `<button data-rt="up" class="on rt-up" title="진행 방향이 위 (누르면 북쪽 위)" aria-label="진행 방향 위">${RT_UP_SVG}</button>` : '<button data-rt="up" class="rt-up" title="북쪽이 위 (누르면 진행 방향 위)" aria-label="북쪽 위"><b>N</b></button>';
    const voB = `<button data-rt="vo" class="rt-vo${rt.vo ? ' on' : ''}" title="${rt.vo ? '음성 안내 켜짐 (누르면 끔)' : '음성 안내 꺼짐 (누르면 켬)'}" aria-label="${rt.vo ? '음성 안내 끄기' : '음성 안내 켜기'}">${rt.vo ? RT_VO_ON : RT_VO_OFF}</button>`;
    el.innerHTML = `<div class="rt-fh">${top}${voB}${upB}<button data-rt="fx">그만</button></div><div class="rt-nx">${nx}</div>`;
    el.classList.add('fol'); el.classList.remove('big'); el.hidden = false;
    kk.el.style.setProperty('--kkpc', el.offsetHeight + 'px'); kk.el.classList.add('pcon');
  }
  // 벗어났을 때 [다시 찾기]: 지금 내 위치에서 도착지까지 도보 경로를 새로 (고른 방식 그대로 맨 앞으로)
  function rtReMe() {
    if (!me) return;
    const nk = window.navKit, a = { q: '내 위치', lat: me.lat, lng: me.lng, me: true }, keep = rt.walk && rt.walk.list ? rt.walk.list[rt.walk.sel].tag : '';
    rt.a = a; if (nk && nk.rtSync) nk.rtSync(a, rt.b); rtEnds();
    rt.walk = null; rt.n++; rt.fs = null; rt.vs = {}; rt.inL = false; rt.pd = null; rt.offN = 0; rtDash(null); rtClear(); rtFolPaint();
    const n = rt.n;
    rt.walk = { st: 'load' };
    nk.rtWalk(a, rt.b).then(list => {
      if (n !== rt.n) return;
      const i = Math.max(0, list.findIndex(y => y.tag === keep));
      rt.walk = { st: 'ok', list, sel: i }; rt.arrived = false;
      if (rt.fol) { rtPrep(); rtDraw(false); rtTick(); } else { rtPaint(); rtDraw(true); }
    }, e => { if (n !== rt.n) return; rt.walk = { st: 'err', err: e.message || '경로를 못 받았어요' }; rtFolEnd(); });
  }
  // ---------- 🛰 스카이뷰 · 🚦 교통 켜고 끄기 ----------
  function kkLayer(k, on, quiet) {
    const K = KX(); if (!kk.map) return;
    kkOpt[k] = on; try { localStorage.setItem(KK_OPT_KEY, JSON.stringify(kkOpt)); } catch {}
    if (k === 'sky') kk.map.setMapTypeId(on ? K.MapTypeId.HYBRID : K.MapTypeId.ROADMAP);
    else { const id = k === 'rvl' ? K.MapTypeId.ROADVIEW : K.MapTypeId.TRAFFIC; if (on) kk.map.addOverlayMapTypeId(id); else kk.map.removeOverlayMapTypeId(id); }
    const b = kk.el.querySelector(`[data-kt="${k}"]`); if (b) b.classList.toggle('on', on);
    if (!quiet) toast(k === 'sky' ? `🛰 스카이뷰 ${on ? '켜기 · 위성사진으로 봐요' : '끄기'}` : k === 'rvl' ? `🛣 로드뷰 길 ${on ? (kk.nv ? '켜기 · 색칠된 길을 누르면 그 자리 거리뷰' : '켜기 · 파란 길을 누르면 그 자리 로드뷰') : '끄기'}`
      : `🚦 교통 ${on ? '켜기 · 빨강 정체 · 노랑 서행 · 초록 원활' : '끄기'}`);
  }
  // 🛣 로드뷰 길을 켠 동안 지도를 누르면: 그 자리 로드뷰 (이름은 주소로)
  async function rvAt(ll) {
    const at = { lat: ll.getLat(), lng: ll.getLng() }, S = KX().services;
    await rvOpen({ q: '누른 곳', tap: true, ...at }); // 로드뷰가 열린 뒤에 이름을 주소로
    new S.Geocoder().coord2Address(at.lng, at.lat, (d, st) => {
      const a = st === S.Status.OK && d[0]; if (!a || !rv.el || rv.el.hidden || !rv.to || rv.to.lat !== at.lat) return;
      const r = a.road_address; rv.el.querySelector('small').textContent = ((r && (r.building_name || r.address_name)) || a.address.address_name).replace(/^\S+(시|도)\s/, ''); // 시·도는 빼고 짧게
    });
  }
  // ---------- 🔎 주변 찾기: 지금 보는 곳 가운데에서 가까운 순으로 핀 (가까이 없으면 1km → 3km → 10km로 넓힘) ----------
  // 핀을 누르면 그곳 장소 카드(🚗 시간 · 🚌 · 길찾기 · 👁 로드뷰). 같은 버튼을 다시 누르면 핀을 지움
  // c: 찾은 기준(그때 지도 가운데), q: 🔎 이 근처에서 찾은 말 (🔄 다시 찾기용)
  const kkNb = { code: '', pins: [], n: 0, c: null, q: '' };
  function kkNearClear() {
    kkNb.n++; kkNb.pins.forEach(o => o.setMap(null)); kkNb.pins = []; kkNb.code = ''; kkNb.c = null;
    if (kk.el) kk.el.querySelectorAll('[data-kn]').forEach(b => b.classList.remove('on'));
    kkRedo(false);
  }
  // ---------- 🔄 이 화면에서 다시 찾기 ----------
  // 주변 찾기(🚻·🏪·💊·⛽·🅿·🚇·🍚…·🔎) 핀이 있는 동안 손으로 지도를 끌어 옮기면(화면의 1/10 넘게) 위쪽 가운데에 버튼.
  // 누르면 지금 화면 가운데에서 같은 분류를 가까운 순으로 다시. 확대·축소해도 뜸 (핀이 저절로 바뀌지 않게 버튼으로만)
  function kkRedoTop() {
    const b = kk.el && kk.el.querySelector('.kk-redo'), t = kk.el && kk.el.querySelector('.kk-tools'); if (!b || !t) return;
    const y = Math.round(t.getBoundingClientRect().bottom - kk.el.getBoundingClientRect().top + 8);
    b.style.top = y + 'px';
    const v = kk.el.querySelector('.kk-fvb'); if (v && t.offsetHeight) v.style.top = y + 80 + 'px';
    const s = kk.el.querySelector('.kk-sch'); if (s && t.offsetHeight) s.style.top = y + 'px'; // (1210-423) 큰 돋보기도 줄 바로 아래 (이 근처 찾기 칸·더보기 줄이 열리면 그만큼 아래로)
  }
  function kkRedo(on) {
    const b = kk.el && kk.el.querySelector('.kk-redo'); if (!b) return;
    if (on) kkRedoTop();
    if (on) b.textContent = kkNb.code === 'BUS' ? '🔄 이 화면 정류장 새로고침' : '🔄 이 화면에서 다시 찾기';
    b.hidden = !on;
  }
  function kkRedoCheck() {
    if (!kk.on || !kk.map || !kkNb.code || !kkNb.c || !kkNb.pins.length) return;
    const q = kk.map.getProjection().containerPointFromCoords(kkNb.c), vw = kk.el.clientWidth, vh = kk.el.clientHeight;
    if (Math.abs(q.x - vw / 2) > vw / 10 || Math.abs(q.y - vh / 2) > vh / 10) kkRedo(true); // 화면의 1/10(휴대폰 약 40px)만 옮겨도
  }
  // 확대·축소(손가락·＋－ 버튼)도 🔄 다시 찾기 (찾은 직후 1.5초 동안 찾기가 핀에 맞춘 확대·축소는 빼고)
  function kkRedoZoom() {
    if (!kk.on || !kk.map || !kkNb.code || !kkNb.c || !kkNb.pins.length || Date.now() - (kkNb.auto || 0) < 1500) return;
    kkRedo(true);
  }
  function kkRedoGo() {
    kkRedo(false);
    if (!kk.on || !kk.map || !kkNb.code) return;
    if (kkNb.code === 'Q') { if (kkNb.q) kkFind(kkNb.q); return; }
    kkNear(kkNb.code, true, kkNb.code === 'BUS'); // 🚏 정류장은 지금 화면 안에 있는 곳만 다시
  }
  const kkDist = m => m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
  // force: 같은 버튼이 켜져 있어도 지우지 않고 다시 찾기 (🔍 검색 창의 '내 주변' 버튼)
  //   scr: 🚏 정류장 새로고침 = 지금 화면 안의 정류장만, 지도는 그대로 (넓히지 않음)
  async function kkNear(code, force, scr) {
    if (code === 'OL7') code = 'OIL'; // 🎤 "주유소" 등 예전 코드로 불러도 오피넷 주유소
    if (kkNb.code === code && !force) { kkNearClear(); return; }
    kkNearClear();
    const K = KX(), S = K.services, nb = KK_NB.concat(KK_NB2, [KK_EV, KK_BUS]).find(x => x[0] === code), n = kkNb.n;
    kkNb.code = code; kk.el.querySelectorAll(`[data-kn="${code}"]`).forEach(b => b.classList.add('on'));
    const c = kk.map.getCenter();
    let d = [];
    if (code === 'EV') { // ⚡ 충전소: 지도 메뉴의 도심 급속 충전소 · 휴게소 충전소 (app.js evNear). 핀을 누르면 지도와 같은 충전소 카드
      let L = [];
      try { L = ctx.evNear ? await ctx.evNear(c.getLat(), c.getLng()) : []; } catch {}
      if (n !== kkNb.n) return;
      if (!L.length) { toast('⚡ 30km 안에 충전소 자료가 없어요 (서울·인천·수원·광주 도심 급속과 휴게소만 있어요)'); kkNearClear(); return; }
      d = L.map(s => ({ place_name: s.name, x: s.lng, y: s.lat, distance: s.m, _ev: s }));
    } else if (code === 'BUS') { // 🚏 정류장: 앱(app.js stNear · 서울시 · 경기도 · TAGO)에서 가까운 순. 핀을 누르면 정류장 카드(버스별 도착 3줄)
      let L = [], err = '';
      toast('🚏 정류장 찾는 중…');
      try { L = ctx.busNear ? await ctx.busNear(c.getLat(), c.getLng()) : []; } catch (e) { err = (e && e.message) || '정류장 조회에 실패했어요 · 잠시 뒤 다시 눌러 주세요'; }
      if (n !== kkNb.n) return;
      // 못 찾았거나 실패해도 정류장 모드는 그대로 두고 🔄 새로고침 버튼을 보임 (지도를 옮겨서 바로 다시 찾게) (2026-12-09)
      const keep = msg => { toast('🚏 ' + msg); kkNb.c = c; kkRedo(true); };
      if (!L.length) { keep(err || L.note || '1.5km 안에 정류장이 없어요'); return; }
      d = L.map(s => ({ place_name: s.name, x: s.lng, y: s.lat, distance: s.m, _bus: s }));
      if (scr) { const bd = kk.map.getBounds(); d = d.filter(p => bd.contain(new K.LatLng(+p.y, +p.x))); if (!d.length) { keep('이 화면 안에 정류장이 없어요 · 지도를 정류장 쪽으로 옮겨 주세요'); return; } }
    } else if (code === 'OIL') { // ⛽ 주유소: 오피넷(앱 oilNear) 가까운 순 · 브랜드 마크 + 휘발유 가격. 핀을 누르면 주유소 카드(종류별 가격 · 세차 등)
      let L = [], err = '';
      if (!ctx.oilNear) err = '앱을 새로 고쳐 주세요';
      else { toast('⛽ 주유소 가격 받는 중…'); try { L = await ctx.oilNear(c.getLat(), c.getLng()); } catch (e) { err = (e && e.message) || ''; } }
      if (n !== kkNb.n) return;
      if (!L.length) { toast('⛽ ' + (err || '5km 안에 주유소 가격 정보가 없어요')); kkNearClear(); return; }
      d = L.map(s => ({ place_name: s.name, x: s.lng, y: s.lat, distance: s.m, _oil: s }));
    } else if (code === 'WC') { // 🚻 공중화장실: 앱에 넣은 공공데이터에서 가까운 순 (1km → 3km → 10km, 30곳까지)
      if (!window.TOILET_DATA) toast('🚻 화장실 자료 받는 중…');
      let T; try { T = await wcLoad(); } catch { if (n === kkNb.n) { toast('🚻 화장실 자료를 받지 못했어요 · 인터넷 연결을 확인해 주세요'); kkNearClear(); } return; }
      if (n !== kkNb.n) return;
      const lat0 = c.getLat(), lng0 = c.getLng(), kx = 111320 * Math.cos(lat0 * Math.PI / 180), all = [];
      for (const r of T.rows) { const dy = (r[0] - lat0) * 111320, dx = (r[1] - lng0) * kx; if (Math.abs(dy) > 10000 || Math.abs(dx) > 10000) continue; all.push([Math.hypot(dx, dy), r]); }
      all.sort((a, b) => a[0] - b[0]);
      for (const R of [1000, 3000, 10000]) { d = all.filter(x => x[0] <= R).slice(0, 30); if (d.length) break; }
      d = d.map(([m, r]) => ({ place_name: r[2], x: r[1], y: r[0], distance: m, road_address_name: r[3], address_name: '', category_name: r[9] === 1 ? '개방화장실' : '공중화장실', phone: '', place_url: '', id: '', _wc: r }));
      if (!d.length) { toast('🚻 10km 안에 화장실 자료가 없어요 (수도권·충청·전라·광주 자료만 있어요)'); kkNearClear(); return; }
    } else {
      const ps = new S.Places();
      const ask = r => new Promise(ok => ps.categorySearch(code, (d, st) => ok(st === S.Status.OK ? d : []), { location: c, radius: r, sort: S.SortBy.DISTANCE, size: 15 }));
      for (const r of [1000, 3000, 10000]) { d = await ask(r); if (n !== kkNb.n) return; if (d.length) break; }
      if (!d.length) { toast(`${nb[1]} 10km 안에 ${nb[2]} 없어요`); kkNearClear(); return; }
    }
    kkNb.c = c; kkPins(d, nb, c, scr);
    if (code === 'BUS') kkRedo(true); // 🚏 정류장 핀이 있는 동안은 새로고침 버튼을 늘 보임
    toast(scr ? `🚏 이 화면 정류장 ${d.length}곳 새로 받았어요` : `${nb[1]} 가까운 ${nb[2]} ${d.length}곳 · 가까운 순 (가운데 기준 ${kkDist(+d[0].distance)}부터)`);
    if (code === 'PM9') kkPharm(d, c, n); // 💊 영업시간은 받는 대로 핀·카드에
  }
  // 🚻 화장실 자료(toilet-data.js, 약 1.8MB)는 처음 누를 때만 받음. 지도 파일과 같은 버전 번호를 붙여서 새 자료를 올리면 새로 받음
  let wcP = null;
  function wcLoad() {
    if (window.TOILET_DATA) return Promise.resolve(window.TOILET_DATA);
    if (wcP) return wcP;
    wcP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'toilet-data.js?v=' + encodeURIComponent(window.MAP_VER || '');
      s.onload = () => window.TOILET_DATA ? ok(window.TOILET_DATA) : no(new Error('data'));
      s.onerror = () => no(new Error('load'));
      document.head.appendChild(s);
    });
    wcP.catch(() => { wcP = null; });
    return wcP;
  }
  // ---------- 💊 약국 영업시간 (국립중앙의료원 약국 정보: 공공데이터포털 '전국 약국 정보 조회 서비스' 활용신청이 되어 있어야 받아짐) ----------
  //   카카오에서 찾은 약국과 이름이 같고 가까운(150m) 약국, 또는 아주 가까운(30m) 약국을 같은 곳으로 봄
  const phT = s => { s = String(s || '').replace(/\D/g, ''); if (s.length < 3) return ''; s = s.padStart(4, '0'); let h = +s.slice(0, 2); const nx = h >= 24; if (nx) h -= 24; return `${nx ? '다음날 ' : ''}${String(h).padStart(2, '0')}:${s.slice(2)}`; };
  // 요일 칸 번호 [월 0 … 일 6, 공휴일 7] (공휴일은 app.js navKit.isHoliday: 받아 둔 특일 정보 또는 앱에 넣은 2026년 목록)
  const phDay = d => { const nk = window.navKit; return nk && nk.isHoliday && nk.isHoliday(d) ? 7 : (d.getDay() + 6) % 7; };
  // [시작, 끝] → 숫자 [a, b] (끝이 시작보다 작거나 같으면 다음날: 22:00~02:00 → [2200, 2600])
  const phWin = w => {
    if (!w || !w[0] || !w[1]) return null;
    const a = +String(w[0]).replace(/\D/g, ''), b = +String(w[1]).replace(/\D/g, '');
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b <= a ? b + 2400 : b] : null;
  };
  const phHm = n => phT(String(n).padStart(4, '0'));
  // 지금 영업 중인지 → { txt: '오늘 09:00~21:00', open: true/false/null(모름) }
  //   ① 오늘(공휴일이면 공휴일) 영업시간 안이면 영업 중
  //   ② 어제 영업이 자정을 넘겨 아직 안 끝났으면 영업 중 (어제 09:00~다음날 02:00 → 오늘 01:00은 영업 중)
  //   요일별 시간(ph.week, 카드를 열면 받음)이 없고 오늘 시간만 있으면(지도 핀): 어제를 몰라서 새벽 자정 넘김·공휴일은 '모름'
  function phToday(ph) {
    const now = new Date(), yd = new Date(now.getTime() - 864e5), t = now.getHours() * 100 + now.getMinutes();
    const ti = phDay(now), hol = ti === 7, known = !!ph.week, day = `오늘${hol ? '(공휴일)' : ''}`;
    const tw = known ? ph.week[ti] : ph.start && ph.end ? [ph.start, ph.end] : null;
    const yw = known ? ph.week[phDay(yd)] : null;
    if (!known && (!tw || hol)) return { txt: tw ? `${day} 영업시간은 카드에서 확인` : '', open: null };
    const T = phWin(tw), Y = phWin(yw);
    const txt = T ? `${day} ${phHm(T[0])}~${phHm(T[1])}` : `${day} 휴무`; // 22:00~02:00 → '22:00~다음날 02:00'
    if (T && t >= T[0] && t < T[1]) return { txt, open: true };
    if (Y && Y[1] > 2400 && t < Y[1] - 2400) return { txt: `${txt} · 어제 영업이 ${phHm(Y[1] - 2400)}까지`, open: true };
    // 요일별 시간을 모르는데 오늘 시간이 자정을 넘기는 곳: 새벽(오늘 문 열기 전, 어제 영업이 이어졌을 수 있는 시각)은 모름
    if (!known && T && T[1] > 2400 && t < T[1] - 2400) return { txt: `${txt} · 새벽 영업은 카드에서 확인`, open: null };
    return { txt, open: false };
  }
  let phNoAuth = false;
  async function kkPharm(d, c, n) {
    const nk = window.navKit; if (!nk || !nk.pharmNear) return;
    let list;
    try { list = await nk.pharmNear(c.getLat(), c.getLng()); }
    catch (e) {
      if (n !== kkNb.n) return;
      d.forEach(p => { p._ph = { err: e.message === 'noauth' ? 'noauth' : 'err' }; });
      if (e.message === 'noauth' && !phNoAuth) { phNoAuth = true; toast('💊 영업시간은 공공데이터포털에서 \'약국 정보 조회 서비스\' 활용신청을 하면 나와요'); }
      return;
    }
    if (n !== kkNb.n) return;
    if (nk.holLoad) { await nk.holLoad(); if (n !== kkNb.n) return; } // 📅 오늘·어제가 공휴일인지 먼저
    const nm = s => String(s || '').replace(/\s+/g, '').replace(/약국$/, '');
    const dist = (p, q) => Math.hypot((p.lat - q.lat) * 111320, (p.lng - q.lng) * 111320 * Math.cos(p.lat * Math.PI / 180));
    for (const p of d) {
      const at = { lat: +p.y, lng: +p.x };
      let m = list.find(q => nm(q.name) === nm(p.place_name) && dist(at, q) < 150);
      if (!m) { const near = list.map(q => [dist(at, q), q]).sort((a, b) => a[0] - b[0])[0]; if (near && near[0] < 30) m = near[1]; }
      p._ph = m ? { ...m } : { none: true };
      if (m && nk.pharmLate) p._ph.lt = nk.pharmLate(m.start, m.end); // 🕛 24시간 · 🌙 심야 (오늘 영업시간으로)
      const t = m ? phToday(p._ph) : null, sm = p._el && p._el.querySelector('small'), lt = p._ph.lt;
      if (sm && t && t.open != null) {
        const tx = `${kkDist(+p.distance)} · ${t.open ? (lt ? lt.txt : '영업 중') : '영업 끝'}`; sm.textContent = tx;
        p._el.classList.toggle('shut', !t.open); p._el.classList.toggle('late', !!(t.open && lt));
        p._el.dataset.w = 40 + [...(p._el.querySelector('b') || {}).textContent || ''].length * 13 + 10 + [...tx].length * 8; // 글자가 길어졌으니 겹침 계산 폭도
      }
    }
    // 🌙 밤(22~06시)에는 지금 여는 약국 이름표를 먼저 자리 잡게 (닫은 곳은 뒤로 · 자리가 없으면 아이콘만)
    if (nk.nightNow && nk.nightNow()) { const sh = o => o.getContent().firstChild.classList.contains('shut') ? 1 : 0; kkNb.pins = kkNb.pins.map((o, i) => [o, i]).sort((a, b) => sh(a[0]) - sh(b[0]) || a[1] - b[1]).map(x => x[0]); }
    kkNbLayout();
    if (kkC.pl && kkC.pl.phRef) { const p = d.find(x => x === kkC.pl.phRef); if (p) { kkC.pl.ph = p._ph; phWeekGet(kkC.pl); cPaint(kkC); } }
  }
  // 카드를 열면 요일별 영업시간도 (한 번 받은 약국은 기억)
  const phWeekMem = new Map();
  function phWeekGet(pl) {
    const ph = pl.ph, nk = window.navKit; if (!ph || !ph.hpid || ph.week || !nk || !nk.pharmWeek) return;
    if (phWeekMem.has(ph.hpid)) { ph.week = phWeekMem.get(ph.hpid); return; }
    nk.pharmWeek(ph.hpid).then(w => { phWeekMem.set(ph.hpid, w); ph.week = w; if (kkC.pl === pl) cPaint(kkC); }, () => {});
  }
  // 카드 안 약국·화장실 정보 줄
  function phHtml(ph) {
    if (!ph) return '<span class="ad">🕘 영업시간 받는 중…</span>';
    if (ph.err) return `<span class="ad">🕘 ${ph.err === 'noauth' ? '영업시간: 공공데이터포털 \'약국 정보 조회 서비스\' 활용신청 후 나와요' : '영업시간을 받지 못했어요'}</span>`;
    if (ph.none) return '<span class="ad">🕘 영업시간 정보가 없는 약국이에요</span>';
    const t = phToday(ph);
    let h = `<span class="ad ph">${t.open == null ? (t.txt ? `🕘 ${escH(t.txt)}` : '🕘 오늘 영업시간 정보 없음') : `${t.open ? '🟢 지금 영업 중' : '🔴 지금은 영업 끝'} · ${escH(t.txt)}`}</span>`;
    if (ph.lt) h += `<span class="ad ph-late">${ph.lt.k === '24' ? '🕛 24시간 약국' : `🌙 심야 약국 · 오늘 ${escH(ph.lt.txt.replace(/^🌙\s*/, ''))}`}</span>`; // 오늘 영업시간 기준
    if (ph.week) {
      const D = ['월', '화', '수', '목', '금', '토', '일', '공휴일'], today = phDay(new Date()); // 공휴일이면 '공휴일' 칸
      h += `<div class="ph-wk">${D.map((n, i) => { const w = ph.week[i]; return `<span class="${i === today ? 'on' : ''}"><b>${n}</b>${w ? `${phT(w[0])}~${phT(w[1])}` : '휴무'}</span>`; }).join('')}</div>`;
    }
    return h;
  }
  function wcHtml(r) {
    const fl = r[5], tags = [fl & 1 ? '♿ 장애인 화장실' : '', fl & 2 ? '🔔 비상벨' : '', fl & 4 ? '👶 기저귀 교환대' : '', fl & 8 ? '📹 입구 CCTV' : '', fl & 16 ? '남녀 공용' : ''].filter(Boolean);
    const cnt = r[6] + r[7] + r[8] ? `🚹 대변기 ${r[6]} · 소변기 ${r[7]}  🚺 대변기 ${r[8]}` : '';
    return `<span class="ad ph">🕘 ${r[4] ? escH(r[4]) : '개방시간 정보 없음'}</span>${cnt ? `<span class="ad">${cnt}</span>` : ''}${tags.length ? `<span class="ad">${tags.join(' · ')}</span>` : ''}<span class="ad wc-src">공공데이터(행정안전부) 기준이라 실제와 다를 수 있어요</span>`;
  }
  // ⛽ 주유소 핀 아이콘: 브랜드 마크(SK·GS·S-OIL·HD) · 알뜰 · 그 밖은 ⛽
  function oilIc(o) {
    const mk = ctx.oilMark ? ctx.oilMark(o.co) : null;
    if (mk && mk[0]) return `<span class="lg"><img src="${mk[0]}?v=2" alt="${escH(mk[1])}"></span>`;
    if (mk) return `<span class="ab">${escH(mk[2])}</span>`;
    return '<span>⛽</span>';
  }
  // ⛽ 주유소 카드: 종류별 가격 칸 · 셀프·세차·정비·편의점 · 가격 기준 시각
  function oilHtml(O) {
    const s = O.s, d = O.det, P = ctx.oilPrd || {}, pr = d ? d.pr : { B027: s.gas, D047: s.dsl };
    const mk = ctx.oilMark ? ctx.oilMark(s.co) : null;
    const lg = mk && mk[0] ? `<img class="oil-lg" src="${mk[0]}?v=2" alt="">` : mk ? `<em class="oil-ab">${escH(mk[2])}</em>` : '';
    const cells = ['B027', 'D047', 'B034', 'K015'].filter(k => pr[k]).map(k => `<span><b>${P[k] || k}</b>${pr[k].toLocaleString('ko-KR')}원</span>`).join('');
    let h = `<div class="oil-pr">${lg}${cells || '<span class="no">가격 정보 없음</span>'}</div>`;
    const tm = d && d.tm && d.tm.length >= 12 ? `${+d.tm.slice(4, 6)}/${+d.tm.slice(6, 8)} ${d.tm.slice(8, 10)}:${d.tm.slice(10, 12)}` : '';
    const tags = [s.low ? '💰 이 근처에서 휘발유 가장 싼 곳' : '', s.self ? '셀프' : '', d && d.wash ? '🚿 세차' : '', d && d.maint ? '🔧 정비' : '', d && d.cvs ? '🏪 편의점' : '', d && d.lpg ? 'LPG 충전' : '', d && d.kp ? '✅ 품질인증' : ''].filter(Boolean);
    if (tags.length) h += `<span class="ad ph">${escH(tags.join(' · '))}</span>`;
    h += `<span class="ad">${!d && !O.err ? '주소·전화·다른 기름 가격 받는 중…' : O.err ? '⚠ ' + escH(O.err) : ''}</span>`;
    h += `<span class="ad wc-src">오피넷(한국석유공사) 가격${tm ? ` · ${tm} 기준` : ''} · 실제와 다를 수 있어요</span>`;
    return h;
  }
  // 핀이 빽빽하면: 가까운 순으로 이름표를 붙이고 (확대·이동이 끝날 때마다 다시)
  //   이름표는 위 가운데 → 앞 이름표나 다른 핀 자리를 가리면 핀 아래 오른쪽·왼쪽 (옆 핀이 없는 쪽 먼저) → 그래도 겹치면 아이콘만
  function kkNbLayout() {
    if (!kkNb.pins.length || !kk.map) return;
    const pr = kk.map.getProjection(), boxes = [];
    const P = kkNb.pins.map(o => pr.containerPointFromCoords(o.getPosition()));
    const ov = (b, c) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1];
    kkNb.pins.forEach((o, i) => {
      const e = o.getContent().firstChild, q = P[i], w = +e.dataset.w || 120;
      const pts = P.filter((p, j) => j !== i).map(p => [p.x - 12, p.y - 30, p.x + 12, p.y + 2]); // 다른 핀 자리
      let nb = null, nd = 1e9, nbI = -1; P.forEach((p, j) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (j !== i && d < nd) { nd = d; nb = p; nbI = j; } });
      // 옆 핀이 왼쪽이면 아래 오른쪽 → 위 오른쪽 → 아래 왼쪽 → 위 왼쪽 (오른쪽이면 반대). 길 건너 둘이면 오른쪽 핀은 아래 오른쪽, 왼쪽 핀은 왼쪽
      const side = nb && nb.x > q.x ? ['sl', 'ul', 'sr', 'ur'] : ['sr', 'ur', 'sl', 'ul'];
      const box = { up: [q.x - w / 2, q.y - 38, q.x + w / 2, q.y], sr: [q.x - 15, q.y + 6, q.x - 15 + w, q.y + 36], sl: [q.x + 15 - w, q.y + 6, q.x + 15, q.y + 36], ur: [q.x - 15, q.y - 38, q.x - 15 + w, q.y], ul: [q.x + 15 - w, q.y - 38, q.x + 15, q.y] };
      const vw = kk.el.clientWidth, inV = b => b[0] >= 0 && b[2] <= vw; // 옆으로 붙이는 이름표는 화면 안에 들어오는 쪽 먼저
      const free = k => !boxes.some(c => ov(box[k], c)) && !pts.some(c => ov(box[k], c));
      // 🚏 길 건너 같은 이름 정류장 둘: 화면 끝이라 이름표가 조금 잘려도 오른쪽 핀은 오른쪽, 왼쪽 핀은 왼쪽 (어느 쪽 정류장인지 헷갈리지 않게)
      const pair = nb && nd < 150 && e.dataset.nm && kkNb.pins[nbI].getContent().firstChild.dataset.nm === e.dataset.nm;
      //   둘이 바짝 붙어 있으면 짝 정류장 핀 자리는 봐주고, 이름표끼리는 6px까지 겹쳐도 그 쪽에
      const loose = k => { const b = [box[k][0] + 6, box[k][1], box[k][2] - 6, box[k][3]]; return !boxes.some(c => ov(b, c)) && !P.some((p, j) => j !== i && j !== nbI && ov(b, [p.x - 12, p.y - 30, p.x + 12, p.y + 2])); };
      const pick = pair ? [side[0], side[1]].find(free) || [side[0], side[1]].find(loose) || (free('up') ? 'up' : undefined)
        : ['up', ...side].find(k => (k === 'up' || inV(box[k])) && free(k)) || side.find(free);
      e.classList.toggle('dot', !pick); for (const k of ['sr', 'sl', 'ur', 'ul']) e.classList.toggle(k, pick === k);
      o.setZIndex((pick ? 6 : 4) - (e.classList.contains('shut') ? 1 : 0)); // 💊 문 닫은 약국은 여는 약국 밑으로
      if (pick) boxes.push(box[pick]);
    });
  }
  // 🔎 이 근처에서 찾기: 지금 화면 안에서 이름·종류로 (화면 안에 없으면 가운데에서 5km 안)
  async function kkFind(q) {
    kkNearClear();
    const K = KX(), S = K.services, n = kkNb.n; kkNb.code = 'Q';
    const c = kk.map.getCenter(), ps = new S.Places(kk.nv ? undefined : kk.map); // 네이버 지도면 화면 영역을 직접 줌
    const ask = o => new Promise(ok => ps.keywordSearch(q, (d, st) => ok(st === S.Status.OK ? d : []), { location: c, sort: S.SortBy.DISTANCE, size: 15, ...o }));
    toast(`🔎 '${q}' 찾는 중…`);
    let d = await ask(kk.nv ? { bounds: kk.map.getBounds() } : { useMapBounds: true }), wide = false;
    if (n !== kkNb.n) return;
    if (!d.length) { d = await ask({ radius: 5000 }); wide = true; if (n !== kkNb.n) return; }
    if (!d.length) { toast(`🔎 이 근처 5km 안에 '${q}' 없어요`); kkNb.code = ''; return; }
    kkNb.c = c; kkNb.q = q; kkPins(d, KK_Q, c);
    toast(`🔎 '${q}' ${d.length}곳${wide ? ' · 화면 안에 없어서 5km 안에서 찾았어요' : ' · 가까운 순'}`);
  }
  // 찾은 곳 핀 (아이콘 + 이름 + 가운데에서 거리). 누르면 장소 카드
  function kkPins(d, nb, c, keep) { // keep: 지도를 넓히지 않음 (🚏 화면 새로고침)
    kkNb.auto = Date.now(); // 찾기가 핀에 맞춰 넓히는 확대·축소는 🔄 다시 찾기로 치지 않음
    const K = KX(), code = nb[0];
    kkNb.pins = d.map(p => {
      const e = document.createElement('div'); e.className = 'kk-nb'; e.style.setProperty('--c', nb[3]);
      const nm = code === 'SW8' ? p.place_name.replace(/\s+\S*호선$|\s+\S*선$/, '') : p.place_name;
      const w24 = p._wc && /24\s*시/.test(p._wc[4]) ? ' · 24시' : ''; // 🚻 24시간 개방이면 이름표에도
      const o = p._oil; // ⛽ 주유소: 휘발유 가격(없으면 경유) · 💰 이 중 가장 싼 곳
      const evt = o ? (o.gas || o.dsl ? ` · ${(o.gas || o.dsl).toLocaleString('ko-KR')}원${o.gas ? '' : '(경유)'}${o.low ? ' 💰' : ''}` : '')
        : p._ev && p._ev.ev && p._ev.ev.txt && p._ev.ev.txt !== '⚡' ? ' · ' + p._ev.ev.txt : p._bus && p._bus.no ? ' · ' + p._bus.no : ''; // 🚏 정류장 번호 // ⚡ 사용 가능/전체 또는 대수
      e.innerHTML = `${o ? oilIc(o) : `<span>${nb[1]}</span>`}<b>${escH(nm)}</b><small>${kkDist(+p.distance)}${w24}${escH(evt)}</small>`;
      if (o && o.low) e.classList.add('low');
      e.dataset.w = 40 + [...nm].length * 13 + 42 + (w24 ? 30 : 0) + [...evt].length * 8; // 이름표 폭 어림 (겹침 계산용)
      e.dataset.nm = String(nm).replace(/\s+/g, ''); // 길 건너 같은 이름 정류장 찾기용
      p._el = e; // 💊 영업시간을 받으면 이름표 글자를 바꿈
      e.addEventListener('click', ev => {
        ev.stopPropagation();
        if (p._bus) { kk.follow = false; if (ctx.onBusStop) ctx.onBusStop(p._bus); return; } // 🚏 정류장 카드
        if (p._ev) { kk.follow = false; if (p._ev.kind === 'evc') { if (ctx.onEvc) ctx.onEvc(p._ev.id); } else if (ctx.onRest) ctx.onRest(p._ev.id); return; } // ⚡ 지도와 같은 충전소·휴게소 카드
        if (o) { // ⛽ 주유소 카드: 먼저 받은 휘발유·경유 가격, 자세한 정보(주소·전화·고급휘발유·LPG·세차…)는 받는 대로
          const pl = cPl({ q: p.place_name, lat: +p.y, lng: +p.x, ad: '', cat: [o.brn, o.self ? '셀프' : ''].filter(Boolean).join(' '), tel: '', url: '', kid: '', cats: ['주유소', o.brn].filter(Boolean).join(' > '), road: '', jib: '' });
          pl.oil = { s: o, det: null, err: '' };
          kk.follow = false; kkPin(pl); cSet(kkC, pl);
          if (ctx.oilDetail) ctx.oilDetail(o.id).then(dt => { pl.oil.det = dt; pl.road = dt.adr; pl.jib = dt.jib; pl.tel = dt.tel; }, e => { pl.oil.err = (e && e.message) || '자세한 정보를 못 받았어요'; }).then(() => { if (kkC.pl === pl) cPaint(kkC); });
          return;
        }
        const pl = cPl({ q: p.place_name, lat: +p.y, lng: +p.x, ad: p.road_address_name || p.address_name || '', cat: (p.category_name || '').split('>').pop().trim(), tel: p.phone || '', url: p.place_url || '', kid: p.id || '', cats: p.category_name || '', road: p.road_address_name || '', jib: p.address_name || '', wc: p._wc, ph: p._ph });
        if (code === 'PM9') { pl.pm = true; pl.phRef = p; phWeekGet(pl); } // 💊 영업시간 (아직 안 왔으면 오는 대로 카드에)
        kk.follow = false; kkPin(pl); cSet(kkC, pl);
      });
      const wr = document.createElement('div'); wr.className = 'kk-nbw'; wr.appendChild(e); // 크기 없는 틀 = 핀 자리
      return new K.CustomOverlay({ position: new K.LatLng(+p.y, +p.x), content: wr, xAnchor: 0, yAnchor: 0, zIndex: 5, clickable: true, map: kk.map });
    });
    // 가장 가까운 3곳이 화면 밖이면 보이게 넓힘
    kkNbLayout();
    // (위 도구 줄·찾기 칸이나 아래 끝에 가려도 안 보이는 것으로 봄)
    const near = d.slice(0, code === 'EV' ? 6 : 3).map(p => new K.LatLng(+p.y, +p.x)), pr = kk.map.getProjection(); // ⚡ 충전소는 6곳까지 보이게
    const top = Math.round(kk.el.querySelector('.kk-tools').getBoundingClientRect().bottom - kk.el.getBoundingClientRect().top) + 50;
    const vw = kk.el.clientWidth, vh = kk.el.clientHeight;
    const hid = ll => { const q = pr.containerPointFromCoords(ll); return q.y < top || q.y > vh - 120 || q.x < 30 || q.x > vw - 30; };
    if (!keep && near.some(hid)) { const b = new K.LatLngBounds(); b.extend(c); near.forEach(ll => b.extend(ll)); kk.follow = false; kk.map.setBounds(b, top, 40, 140, 40); if (kk.map.getLevel() < 3) kk.map.setLevel(3); }
  }
  // ---------- 👁 로드뷰: 장소 카드의 버튼 → 그 자리에서 가장 가까운 거리 사진을 화면 가득, 그곳을 바라보게 ----------
  const rv = { el: null, v: null, cl: null, mk: null, to: null };
  function rvAim() {
    if (!rv.v || !rv.to) return;
    if (rv.tap) { if (rv.vp0) rv.v.setViewpoint(rv.vp0); return; } // 길을 눌러 연 것: 처음 보던 방향 그대로
    const a = rv.v.getPosition(); if (!a) return;
    const dx = (rv.to.lng - a.getLng()) * Math.cos(a.getLat() * Math.PI / 180), dy = rv.to.lat - a.getLat();
    const pan = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
    rv.v.setViewpoint({ pan, tilt: 0, zoom: 0 });
  }
  async function rvOpen(p) {
    // 지도 화면 밖(오더·네비의 🚏 정류장 번호 등)에서 열면 화면 전체 위에 (지도 글꼴·모양은 지도 css를 그대로 씀)
    const inMap = built && root && root.offsetParent !== null && !p.top; // p.top: 바로안내 화면 위
    const say = m => inMap || !(window.navKit && window.navKit.toast) ? toast(m) : window.navKit.toast(m);
    cssAdd();
    // (1210-421) p.prov: 로드뷰 창의 [카카오로 전환]·[네이버로 전환] (그때만, 설정은 그대로) · p.sw: 전환으로 엶 (사진이 없으면 지금 화면 그대로)
    if ((p.prov || mvProv('mv.rv')) === 'nv' && !window.__nvBad && await rvOpenNv(p, inMap, say)) return; // (1210-418) 네이버 거리뷰 (파일이 안 오면 카카오로)
    try { await kkLoad(); } catch { say('로드뷰를 열지 못했어요 · 인터넷 연결을 확인해 주세요'); return; }
    const K = window.kakao.maps, pos = new K.LatLng(p.lat, p.lng);
    if (!rv.cl) rv.cl = new K.RoadviewClient();
    const find = r => new Promise(ok => rv.cl.getNearestPanoId(pos, r, id => ok(id)));
    say('👁 로드뷰 찾는 중…');
    // 장소: 50 → 150 → 400m 안에서 / 🛣 로드뷰 길에서 누른 곳: 누른 길 바로 옆(30 → 80m)만
    let id = null; for (const r of p.tap ? [30, 80] : [50, 150, 400]) { id = await find(r); if (id) break; }
    if (!id) { say(p.sw ? '카카오는 이 근처 로드뷰 사진이 없어요' : p.tap ? '여기는 로드뷰 사진이 없어요 · 파란 길 위를 눌러 주세요' : '이 근처는 로드뷰 사진이 없어요'); return; } // 전환: 네이버 화면 그대로
    rvBox(inMap, p, false);
    if (!rv.v) {
      rv.v = new K.Roadview(rv.el.querySelector('.rv-map'));
      // 새 곳을 열었을 때만 📍 핀을 옮기고 그쪽을 바라봄 (길 위 화살표로 걸어갈 때는 그대로)
      const ready = () => {
        if (!rv.aim) return; rv.aim = false;
        // 🛣 길을 눌러 연 것은 누른 자리가 곧 사진 자리라 핀·방향 맞추기 없이 길 방향 그대로 (처음 위치용으로 방향만 기억)
        if (rv.tap) { if (rv.mk) rv.mk.setMap(null); if (!rv.vp0) rv.vp0 = rv.v.getViewpoint(); else rv.v.setViewpoint(rv.vp0); return; }
        if (!rv.mk) rv.mk = new K.Marker({ position: pos });
        rv.mk.setPosition(new K.LatLng(rv.to.lat, rv.to.lng)); rv.mk.setMap(rv.v);
        rvAim();
      };
      rv.ready = ready;
      K.event.addListener(rv.v, 'init', ready); K.event.addListener(rv.v, 'panoid_changed', () => setTimeout(ready, 0));
    } else rv.v.relayout();
    const same = rv.v.getPanoId && rv.v.getPanoId() === id;
    rv.home = { id, lat: p.lat, lng: p.lng }; // 🎯 처음 위치: 처음 연 사진 자리로
    rv.v.setPanoId(id, pos);
    if (same) setTimeout(rv.ready, 0); // 같은 사진이면 바뀜 알림이 안 와서 바로 맞춤
  }
  // 로드뷰 창 (카카오 · 네이버 같이 씀): 화면 위에 띄우고 이름 · 처음 방향 준비 · 둘러보기 도움말 5초
  function rvBox(inMap, p, nv) {
    if (!rv.el) {
      const e = document.createElement('div'); e.className = 'mv-rv'; e.hidden = true;
      e.innerHTML = '<div class="rv-map"></div><div class="rv-nmap"></div><div class="rv-bar"><b>👁 로드뷰</b><small></small><button data-rv="sw" class="sw"></button><button data-rv="aim" class="aim">🎯 처음 위치</button><button data-rv="x">닫기</button></div><div class="rv-tip">손가락으로 밀면 둘러봐요 · 길 위 화살표를 누르면 앞으로 가요</div>';
      e.addEventListener('click', ev => {
        const b = ev.target.closest('[data-rv]'); if (!b) return; const k = b.dataset.rv;
        if (k === 'x') rvClose(); else if (k === 'sw') { if (rv.p) rvOpen({ ...rv.p, prov: rv.nvOn ? 'kk' : 'nv', sw: true }); } else rvHome();
      });
      rv.el = e;
    }
    const host = inMap ? root : document.body;
    if (rv.el.parentNode !== host) host.appendChild(rv.el);
    rv.el.classList.toggle('fix', !inMap); rv.el.classList.toggle('nv', nv);
    rv.el.querySelector('.rv-bar b').textContent = nv ? '👁 거리뷰' : '👁 로드뷰';
    rv.el.querySelector('[data-rv="sw"]').textContent = nv ? '카카오로 전환' : '네이버로 전환';
    rv.p = { q: p.q, lat: p.lat, lng: p.lng, tap: !!p.tap, top: !!p.top }; // 전환할 때 같은 자리로
    rv.el.querySelector('small').textContent = p.q || '';
    rv.el.hidden = false; rv.to = { lat: p.lat, lng: p.lng }; rv.aim = true; rv.tap = !!p.tap; rv.vp0 = null; rv.nvOn = nv;
    const t = rv.el.querySelector('.rv-tip'); t.hidden = false; clearTimeout(rv.tt); rv.tt = setTimeout(() => { t.hidden = true; }, 5000);
  }
  // ---------- (1210-418) 👁 네이버 거리뷰: 설정에서 로드뷰를 네이버로 고르면. 같은 창 · 가장 가까운 사진 (장소 400m · 길 누른 곳 80m 안) ----------
  //   거리뷰 파일을 못 받으면 false (→ 카카오 로드뷰로)
  async function rvOpenNv(p, inMap, say) {
    try { await nvReady(() => naver.maps.Panorama, 8000); } catch { return false; }
    const N = naver.maps, at = new N.LatLng(p.lat, p.lng), key = p.lat + ',' + p.lng;
    const back = p.sw && rv.el && !rv.el.hidden && !rv.nvOn ? { h: rv.home } : null; // 카카오에서 전환: 사진이 없으면 카카오 화면으로 돌아감
    rvBox(inMap, p, true);
    const el = rv.el.querySelector('.rv-nmap'), sz = () => new N.Size(el.clientWidth || innerWidth, el.clientHeight || innerHeight);
    // 방금 연 곳을 다시 열면: 찾지 않고 처음 사진으로
    if (rv.n && rv.nvKey === key && rv.nvId) { rv.n.setSize(sz()); rv.home = { id: rv.nvId, nv: true }; if (rv.n.getPanoId() !== rv.nvId) rv.n.setPanoId(rv.nvId); else rvNvReady(); return true; }
    say('👁 거리뷰 찾는 중…'); rv.home = null; rv.nvKey = ''; rv.nvId = '';
    const st = new Promise(ok => { rv.nvOk = ok; setTimeout(() => ok(''), 6000); });
    if (!rv.n) {
      rv.n = new N.Panorama(el, { position: at, pov: { pan: 0, tilt: 0, fov: 100 }, size: sz(), zoomControl: false });
      N.Event.addListener(rv.n, 'pano_status', s => { if (rv.nvOk) { const f = rv.nvOk; rv.nvOk = null; f(s); } });
      N.Event.addListener(rv.n, 'pano_changed', () => setTimeout(rvNvReady, 0));
      rvNvTouch(rv.el);
    } else { rv.n.setSize(sz()); rv.n.setPosition(at); }
    const s = await st; rv.nvOk = null;
    if (rv.el.hidden || !rv.nvOn || !rv.to || rv.to.lat !== p.lat || rv.to.lng !== p.lng) return true; // 그 사이 닫았거나 다른 곳을 엶
    const a = s !== 'ERROR' && rv.n.getPosition(), dm = a ? Math.hypot((a.y - p.lat) * 111320, (a.x - p.lng) * 111320 * Math.cos(p.lat * Math.PI / 180)) : 1e9;
    if (dm > (p.tap ? 80 : 400)) {
      if (back) { rvBox(inMap, p, false); rv.aim = false; rv.home = back.h; say('네이버는 이 근처 거리뷰 사진이 없어요'); return true; }
      rvClose(); say(p.tap ? '여기는 거리뷰 사진이 없어요 · 색칠된 길 위를 눌러 주세요' : '이 근처는 거리뷰 사진이 없어요'); return true;
    }
    rv.nvKey = key; rv.nvId = rv.n.getPanoId(); rv.home = { id: rv.nvId, nv: true };
    rvNvReady();
    return true;
  }
  // (1210-420) 설치 앱(폰)에서 네이버 거리뷰가 손가락에 안 움직임 → 네이버가 스스로 안 돌리면 우리가 돌림
  //   한 손가락: 둘러보기 (손가락을 따라 화면 높이만큼 = 보는 각도만큼) · 두 손가락: 확대·축소
  //   네이버가 스스로 돌리는 기기(PC 등)에서는 처음 한 번 알아채고 손대지 않음 (두 배로 돌지 않게)
  function rvNvTouch(box) {
    if (box._nvt) return; box._nvt = 1;
    let s = null;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = e => {
      s = null; if (!rv.n || !rv.nvOn || rv.nvSelf || e.target.closest('.rv-bar')) return;
      const t = e.touches, p = rv.n.getPov(); if (!p || !t.length) return;
      s = { x: t[0].clientX, y: t[0].clientY, p: { pan: p.pan, tilt: p.tilt, fov: p.fov }, z: rv.n.getZoom(), d: t.length > 1 ? dist(t) : 0, mine: false, t: Date.now(), tg: e.target };
    };
    box.addEventListener('touchstart', start, { passive: true });
    box.addEventListener('touchmove', e => {
      if (!s || !rv.n) return; const t = e.touches, p = rv.n.getPov(); if (!p) return;
      if (!s.mine) {
        if (Math.abs(p.pan - s.p.pan) > 0.3 || Math.abs(p.tilt - s.p.tilt) > 0.3 || rv.n.getZoom() !== s.z) { rv.nvSelf = true; s = null; return; } // 네이버가 스스로 움직임
        if (t.length < 2 && Math.hypot(t[0].clientX - s.x, t[0].clientY - s.y) < 10) return;
        s.mine = true;
      }
      if (t.length > 1) { if (!s.d) { s.d = dist(t); s.z = rv.n.getZoom(); return; } rv.n.setZoom(Math.max(0, Math.min(4, s.z + Math.log2(dist(t) / s.d) * 1.5))); return; }
      if (s.d) return; // 두 손가락에서 한 손가락이 남음: 손을 뗄 때까지 그대로
      const k = s.p.fov / (box.clientHeight || innerHeight) / (1 + s.z * 0.6);
      rv.n.setPov({ pan: ((s.p.pan - (t[0].clientX - s.x) * k) % 360 + 360) % 360, tilt: Math.max(-85, Math.min(85, s.p.tilt + (t[0].clientY - s.y) * k)), fov: s.p.fov });
    }, { passive: true });
    // 살짝 누름: 손가락이 길 위 화살표 자리인데 화살표가 못 받았으면(폰에서 3D 그림이 누름을 못 받음) 그 화살표를 대신 눌러 줌
    box.addEventListener('touchend', e => {
      if (s && !s.mine && !s.d && !e.touches.length && Date.now() - s.t < 450 && !(s.tg && s.tg.closest && s.tg.closest('.arrow_image'))) {
        let a = null, best = 1e9;
        for (const i of box.querySelectorAll('.rv-nmap img.arrow_image')) { const r = i.getBoundingClientRect(); if (!r.width || s.x < r.left || s.x > r.right || s.y < r.top || s.y > r.bottom) continue; const d = Math.hypot(s.x - (r.left + r.right) / 2, s.y - (r.top + r.bottom) / 2); if (d < best) { best = d; a = i; } }
        if (a) a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: s.x, clientY: s.y }));
      }
      if (!e.touches.length) s = null;
    }, { passive: true });
    box.addEventListener('touchcancel', () => { s = null; }, { passive: true });
  }
  // 새 곳을 열었을 때만 그곳을 바라봄 (화살표로 걸어갈 때는 그대로). 길을 눌러 연 것은 처음 방향 그대로 (🎯용으로 기억)
  function rvNvReady() {
    if (!rv.n || !rv.aim || !rv.nvOn || !rv.to) return; const a = rv.n.getPosition(); if (!a) return; rv.aim = false;
    if (rv.tap) { if (!rv.vp0) rv.vp0 = rv.n.getPov(); else rv.n.setPov(rv.vp0); return; }
    const dx = (rv.to.lng - a.x) * Math.cos(a.y * Math.PI / 180), dy = rv.to.lat - a.y;
    rv.n.setPov({ pan: (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360, tilt: 0, fov: 100 });
  }
  // 🎯 처음 위치: 화살표로 걸어갔으면 처음 연 사진 자리로 돌아가고, 그곳을 바라보게
  function rvHome() {
    const h = rv.home;
    if (h && h.nv) { if (!rv.n) return; rv.aim = true; if (rv.n.getPanoId() === h.id) rvNvReady(); else rv.n.setPanoId(h.id); return; } // 네이버 거리뷰
    if (!rv.v || !h) return;
    if (rv.v.getPanoId() === h.id) { rvAim(); return; }
    rv.aim = true; rv.v.setPanoId(h.id, new window.kakao.maps.LatLng(h.lat, h.lng));
  }
  function rvClose() { if (!rv.el || rv.el.hidden) return false; rv.el.hidden = true; if (rv.el.classList.contains('fix') && window.navKit && window.navKit.histSync) window.navKit.histSync(); return true; }
  // 도드람 건물을 점 자리에 맞춤. 전국 지도에서 처음 보일 때(도착할 때) 돼지가 한 번 살아남
  function ddDraw(sc) {
    const on = ddLbl.vis && cur === 'korea';
    if (on !== ddShown) {
      ddShown = on; ddWrap.style.display = on ? '' : 'none';
      clearTimeout(ddDraw.t); if (on) ddDraw.t = setTimeout(() => { if (ddShown && !document.hidden) ctx.dd.poke(ddWrap.firstChild); }, 700);
    }
    if (on) ddWrap.style.transform = `translate(${(ddLbl.x * cam.k + cam.tx).toFixed(1)}px, ${(ddLbl.y * cam.k + cam.ty).toFixed(1)}px)${sc}`;
  }
  function draw() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      world.setAttribute('transform', `translate(${cam.tx.toFixed(2)} ${cam.ty.toFixed(2)}) scale(${cam.k.toFixed(5)})`);
      const sc = LS !== 1 ? ` scale(${LS})` : ''; // 큰 글자: 이름표를 제자리에서 키움
      for (const o of labels) if (o.vis) o.g.setAttribute('transform', `translate(${(o.x * cam.k + cam.tx + (o.dx || 0)).toFixed(1)} ${(o.y * cam.k + cam.ty + (o.dy || 0) + (o.oy || 0)).toFixed(1)})${sc}`);
      if (ddWrap) ddDraw(sc);
      if (radar) radarDraw();
      if (dsOn) dsDraw();
      if (subNet) subDraw();
      if (srPin.el) srPinDraw();
      drawMe();
      // 축척 막대: 70px 안에 들어가는 깔끔한 거리
      const km = 70 / cam.k, nice = [0.2, 0.5, 1, 2, 5, 10, 20, 50].filter(v => v <= km).pop() || 0.2;
      scaleEl.firstChild.textContent = nice < 1 ? `${nice * 1000}m` : `${nice}km`;
      scaleEl.lastChild.style.width = `${nice * cam.k}px`;
    });
  }
  // 이름표 배치: 보이는 층·배율 조건 + 겹치면 중요도 낮은 쪽을 숨김 (움직임이 멈췄을 때)
  // 이름표 상자(A)의 오른쪽(r)·아래(b)·왼쪽(l)에 붙는 날씨 표 상자
  const sideBox = (A, side, w, h) => {
    // 't'(위)는 다른 쪽이 모두 막혔을 때만 씀
    const cx = side === 'l' ? A.x0 - 4 - w / 2 : side === 'b' || side === 't' ? (A.x0 + A.x1) / 2 : A.x1 + 4 + w / 2;
    const cy = side === 'b' ? A.y1 + 3 + h / 2 : side === 't' ? A.y0 - 3 - h / 2 : (A.y0 + A.y1) / 2;
    return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 };
  };
  const boxJoin = (a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });
  // 날씨 표가 붙을 자리: 시·구 이름표, 지점 이름표가 붙어 있으면 둘을 합친 자리 (layout에서 씀)
  // 지점 이름표 오른쪽 끝을 가운데로 한 바로 위 자리 (화면 오른쪽 밖으로 나가지 않게)
  const ptBox = (P, w, h) => { const cx = Math.min(P.x1, W - 4 - w / 2), cy = P.y0 - 3 - h / 2; return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 }; };
  const wxAnchorBox = o =>o.poiJoin && o.poiJoin.vis && o.poiJoin.box ? boxJoin(o.anchor.box, o.poiJoin.box) : o.anchor.box;
  // 날씨 표 자리 정하기: 처음 크기 화면에서 오른쪽 → 아래 → 왼쪽 순으로, 다른 시·구 이름·날씨 표와 안 겹치고 화면 안에 들어가는 쪽
  function wxSides() {
    const f0 = fits[cur]; if (!f0 || !W) return;
    const SF = { gu: 11 / 13, city: 12 / 13.5, big: 15 / 17, inch: 15 / 17 }; // 처음 크기는 작은 글자 모드
    const boxAt = o => { const f = (o.sf || SF[o.cls.split(' ')[0]] || 1) * LS, w = o.w * f, h = o.h * f, cx = o.x * f0.k + f0.tx + (o.ox || 0) * f, cy = o.y * f0.k + f0.ty;
      return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 }; };
    const names = labels.filter(o => o.layer === cur && !o.wx && (o.always || /kcity/.test(o.cls))).map(o => ({ o, b: boxAt(o) }));
    const taken = [], hitAny = (b, skip) => names.some(n => n.o !== skip && b.x0 < n.b.x1 && b.x1 > n.b.x0 && b.y0 < n.b.y1 && b.y1 > n.b.y0) || taken.some(t => b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
    const inside = b => b.x0 >= 4 && b.x1 <= W - 4 && b.y0 >= 100 && b.y1 <= H - 70; // 위 버튼 줄·아래 범례 피함
    // 이름표 없이 놓는 메인 지점(서울·인천·수원 지도): 먼저 자리를 정함. 제자리 → 위·아래·옆 → 대각선 → 조금 더 멀리
    // 구 이름·랜드마크 건물과 안 겹치는 첫 자리. 다른 날씨 표는 그다음에 이 자리를 피함
    const lms = labels.filter(o => o.layer === cur && o.lm && o.bx && f0.k >= o.kMin && f0.k < o.kMax).map(o => {
      const x = o.x * f0.k + f0.tx, y = o.y * f0.k + f0.ty; return { x0: x + o.bx.x0 * LS, x1: x + o.bx.x1 * LS, y0: y + o.bx.y0 * LS, y1: y + o.bx.y1 * LS }; });
    // 전국 지도의 도드람 건물도 랜드마크처럼 피함 (날씨 화면에서도 도드람·방앗간이 보이므로)
    if (cur === 'korea' && ddLbl) { const x = ddLbl.x * f0.k + f0.tx, y = ddLbl.y * f0.k + f0.ty; lms.push({ x0: x + DD_BOX.x0 * LS, x1: x + DD_BOX.x1 * LS, y0: y + DD_BOX.y0 * LS, y1: y + DD_BOX.y1 * LS }); }
    const onLm = b => lms.some(t => b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
    // 시·구 이름에 붙는 날씨 표도 랜드마크 건물 자리를 피해 다른 쪽에 붙게
    taken.push(...lms);
    for (const o of labels) {
      if (!o.wx || o.layer !== cur || o.anchor) continue;
      const ww = o.w * LS, hh = o.h * LS, cx = o.x * f0.k + f0.tx, cy = o.y * f0.k + f0.ty;
      const at = ([dx, dy]) => ({ x0: cx + dx - ww / 2, x1: cx + dx + ww / 2, y0: cy + dy - hh / 2, y1: cy + dy + hh / 2, dx, dy });
      const tries = [[0, 0]];
      for (const k of [0.6, 1.1]) tries.push([0, -hh * k], [0, hh * k], [-ww * k, 0], [ww * k, 0], [-ww * k, -hh * k], [ww * k, -hh * k], [-ww * k, hh * k], [ww * k, hh * k]);
      const b = tries.map(at).find(b => inside(b) && !hitAny(b) && !onLm(b)) || at([0, 0]);
      o.fdx = b.dx; o.fdy = b.dy; taken.push(b);
    }
    // 지점 이름표(광주시청 등)가 시·구 이름에 붙어 있으면, 날씨 표는 그 둘을 합친 자리 옆에 (광주 서구: 광주시청 이름표 오른쪽)
    const pois = labels.filter(o => o.layer === cur && o.cls === 'poi').map(o => ({ o, b: boxAt(o) }));
    for (const o of labels) {
      if (!o.wx || o.layer !== cur || !o.anchor) continue;
      let A = boxAt(o.anchor);
      const pj = pois.find(p => A.x0 < p.b.x1 && A.x1 > p.b.x0 && A.y0 < p.b.y1 && A.y1 > p.b.y0);
      o.poiJoin = pj ? pj.o : null;
      if (pj) A = boxJoin(A, pj.b);
      const ww = o.w * LS, hh = o.h * LS;
      // 'pt' = 지점 이름표 오른쪽 끝 위 (합친 자리일 때만. 왼쪽은 HOME 건물이라 오른쪽으로 치우침)
      const sb = s => s === 'pt' ? ptBox(pj.b, ww, hh) : sideBox(A, s, ww, hh);
      // 깨끗한 쪽이 없으면: 다른 날씨 표·랜드마크와는 안 겹치는 쪽 (작은 시·구 이름은 비켜나거나 숨으면 됨. 날씨 표끼리 겹치면 숫자가 가려짐)
      const hitTaken = b => taken.some(t => b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
      // 지점 이름표와 합친 자리면 오른쪽 다음에 지점 이름표 위를 먼저 봄 (광주 서구: 큰 글자에서는 오른쪽이 화면 밖이고, 아래는 자동차매매단지)
      const order1 = pj ? ['r', 'pt', 'b', 'l'] : ['r', 'b', 'l'], order2 = pj ? ['r', 'pt', 'b', 'l', 't'] : ['r', 'b', 'l', 't'];
      const side = order1.find(s => { const b = sb(s); return inside(b) && !hitAny(b, o.anchor); })
        || order2.find(s => { const b = sb(s); return inside(b) && !hitTaken(b); })
        || ['r', 'b', 'l'].find(s => inside(sb(s))) || 'r';
      o.side = side; taken.push(sb(side));
    }
  }
  // 이 이름표를 지금 숨길지: 다른 지도·아직 나올 배율이 아님·다른 방향·꺼 둔 종류·날씨 화면·시설/즐겨찾기 고르기
  function hiddenBy(o, r, wxOn) {
    if (o.layer !== cur) return true;
    // 날씨 표: 날씨 화면에서만 (날씨를 끄면 표는 0.25초 뒤에 지워지는데, 그사이에도 교통·도구 화면 자리를 차지하지 않게)
    if (o.wx && !wxOn) return true;
    // 반경 도구를 켠 동안: CCTV·휴게소·졸음쉼터·충전소·사고 마크 숨김 (끄면 켜기 전 버튼 상태대로 다시 보임)
    if (radar && (o.rest || o.evc || o.inc || (o.tap && o.tap.cam))) return true;
    // 도구 화면(반경만): CCTV·사고·휴게소·졸음쉼터·충전소 숨김
    if (tool && (o.inc || o.rest || o.evc || (o.tap && o.tap.cam))) return true;
    if (o.rd) return wxOn || tool || !!facSel || !rtOn() || r < o.minK || cam.k < o.kAbs; // 노선 이름: 날씨·도구·시설·즐겨찾기 화면, 경로선을 숨겼을 때(모두 끔)는 숨김
    if (o.arw) return wxOn || tool || !!facSel || !rtOn() || cam.k < o.kAbs; // 방향 화살표도 경로선과 같이
    if (o.fav) return wxOn || facSel !== 'fav';
    if (o.place) return false; // 📍 내 장소: 교통·날씨·반경·시설 화면 모두에서 보임

    if (o.dd) return !!facSel || !!subNet || r < K_FAR; // 도드람: 시설 화면에서는 휴게소를 가리지 않게 숨김 (날씨 화면에서는 보임). 🚇 지하철을 켜면 숨김. 남한 전체로 줄이면 숨김
    // 랜드마크: 날씨 화면에서도 보임 (도드람만 숨김). 배율에 따라 핀↔건물, 합친 이름↔둘
    if (o.lm) return !!subNet || (o.lm.ddLike && (!!facSel || (o.layer === 'korea' && r < K_FAR))) || // 🚇 지하철을 켜면 랜드마크(집 포함) 모두 숨김
 cam.k < o.kMin || cam.k >= o.kMax; // 방앗간은 도드람처럼 시설 화면에서만 숨김 (날씨 화면에서는 보임)
    if (o.evc) return wxOn || !!facSel || !showOn.ev || (r < o.minK && !o.mfav); // 도심 충전소: ⚡충전 버튼으로 켜고 끔
    if (o.rest) {
      if (wxOn || (o.rdir && o.rdir !== dir)) return true;
      const sh = o.rest.kind === 's';
      if (facSel) return facSel === 'fav' || sh || !o.fs || o.fs.s === 'no' || o.fs.s === 'none'; // 시설: 있는 곳 + 확인 못 한 곳(흐리게)만, 처음 화면부터. 정보를 주지 않는 휴게소(민자 포함)는 숨김
      if (r < o.minK && !o.mfav) return true;
      return !(showOn[sh ? 'sh' : 'rest'] || (!sh && showOn.ev && o.ev)); // 휴게소를 꺼도 충전소가 있으면 ⚡로 남김
    }
    if (r < o.minK || (o.rdir && o.rdir !== dir)) return true;
    const camIc = o.tap && (o.tap.cam || o.tap.ic);
    if (facSel && (camIc || o.inc)) return true;
    if (o.tap && o.tap.cam && !showOn.cam) return true;
    return wxOn && (camIc || o.pill || o.inc);
  }
  function layout() {
    if (!fits[cur]) return; // 화면 크기가 정해지기 전
    if (holdLayout) return; // 다른 지도로 날아가는 중: 출발할 때나 도중에 정체 자료 등이 와도 이름표를 미리 깔지 않음 (도착하면 한 번에 나타남)
    // (🚇 역 이름은 맨 끝, 다른 이름표를 다 놓은 뒤 subLayout)
    const r = rel();
    // 놓인 이름표 상자를 64px 칸에 등록하고, 새 상자는 걸치는 칸에 있는 것과만 비교 (이름표가 많아져도 느려지지 않게)
    const CELL = 64, grid = new Map();
    const eachCell = (b, f) => { for (let gx = Math.floor(b.x0 / CELL), gx1 = Math.floor(b.x1 / CELL); gx <= gx1; gx++) for (let gy = Math.floor(b.y0 / CELL), gy1 = Math.floor(b.y1 / CELL); gy <= gy1; gy++) if (f(gx * 4096 + gy)) return true; return false; };
    // skip: 막힌 것으로 치지 않을 자리 (예: 랜드마크 건물 p.lm, CCTV 아이콘 p.cam)
    const hit = (b, skip) => eachCell(b, k => { const a = grid.get(k); return !!a && a.some(p => !(skip && skip(p)) && b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0); });
    const place = b => { eachCell(b, k => { const a = grid.get(k); if (a) a.push(b); else grid.set(k, [b]); }); };
    const rdAt = new Map(); // 노선 이름별로 놓인 화면 자리
    const lmBoxes = [], onLm = b => lmBoxes.some(p => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0); // 도드람·랜드마크 건물 자리
    const wxBoxes = [], onWx = b => wxBoxes.some(p => b.x0 < p.x1 && b.x1 > p.x0 && b.y0 < p.y1 && b.y1 > p.y0); // 이미 놓인 날씨 표 자리
    // 처음 크기 근처에서는 시·구 이름을 조금 작게 (휴대폰 폭에 다 들어가게). 확대하면 원래 크기
    const small = r < 1.6; root.classList.toggle('lblsm', small);
    root.classList.toggle('deep', r > 2.5 || cur === 'korea' && r > 1.5); // 그림자 끄기 (전국은 땅이 넓어서 더 일찍)
    const SF = { gu: 11 / 13, city: 12 / 13.5, big: 15 / 17, inch: 15 / 17 };
    tfRender(); // 크게 확대했으면 화면 근처 선만
    clipRender(); // 땅·경계선·해안선도 화면 근처만
    const wxOn = root.classList.contains('wxon'); // 날씨를 켜면 CCTV 아이콘은 숨김
    // 날씨 화면: 날씨 표가 붙은 시·구 이름 (랜드마크에 밀려도 숨기지 않음. 숨기면 날씨 표도 사라지므로)
    const wxA = wxOn ? new Set(labels.filter(o => o.wx && o.layer === cur && o.anchor).map(o => o.anchor)) : null;
    for (const o of labels) {
      // 다른 지도이거나 아직 나올 배율이 아니면 바로 건너뜀 (CCTV 이름표가 수천 개라 겹침 검사를 줄임). 숨김 상태가 바뀔 때만 화면을 건드림
      // 날씨를 켜면 CCTV·IC·신도시는 숨김 (시·구 이름과 날씨 표만)
      // 휴게소·졸음쉼터는 고른 하행/상행 쪽만, 날씨 화면에서는 숨김
      if (hiddenBy(o, r, wxOn)) { o.vis = false; if (o.g && o.offSet !== true) { o.g.classList.add('off'); o.offSet = true; } continue; }
      o.dx = 0; o.dy = 0;
      if (o.nameK != null) { // CCTV·휴게소: 이름이 보이는 배율이면 이름까지 한 덩어리로 겹침 검사 (시설·즐겨찾기를 고르면 처음 화면부터 이름)
        const named = o.named = (r >= o.nameK || (facSel && o.rest)) && o.wn > 24;
        if (o.nameEl) o.nameEl.style.display = named ? '' : 'none';
        o.w = named ? o.wn : 20; o.ox = named ? o.wn / 2 - 10 : 0;
      }
      let ok = true;
      const sx = o.x * cam.k + cam.tx, sy = o.y * cam.k + cam.ty + (o.oy || 0); // oy: 날씨 표처럼 점 아래에 붙는 이름표
      if (ok && (sx < -40 || sx > W + 40 || sy < -20 || sy > H + 20)) ok = false;
      if (ok && o.pill) { // 신도시
        const R = { x0: sx + 6 * LS, x1: sx + (8 + o.pw) * LS, y0: sy - 8 * LS, y1: sy + 8 * LS }, L = { x0: sx - (8 + o.pw) * LS, x1: sx - 6 * LS, y0: sy - 8 * LS, y1: sy + 8 * LS };
        const dot = { x0: sx - 4 * LS, x1: sx + 4 * LS, y0: sy - 4 * LS, y1: sy + 4 * LS };
        if (hit(dot)) ok = false; // 점이 시·구 이름 위에 찍히면 신도시 전체를 숨김 (확대하면 나타남)
        else {
          const side = !hit(R) ? R : !hit(L) ? L : null;
          place(dot); if (side) place(side);
          o.pill.style.display = side ? '' : 'none';
          o.pill.setAttribute('transform', side === L ? `translate(${-(o.pw + 12)} 0)` : '');
        }
      } else if (ok && o.anchor && o.anchor.vis && o.anchor.box) {
        // 날씨 표: 지도마다 처음 크기에서 한 번 정한 쪽(o.side)에 고정 → 확대·축소해도 자리가 바뀌지 않음. 이름표가 비켜나면 같이 따라감
        if (!o.side) wxSides();
        // 이름표가 비켜난 탓에 정해 둔 쪽이 다른 날씨 표(숫자가 가려짐)나 다른 날씨 표의 이름표를 덮으면, 이번만 다른 쪽에:
        // 아무것도 안 덮는 쪽 → 없으면 날씨 표·그 이름표만이라도 안 덮는 쪽 → 그래도 없으면 정해 둔 쪽
        const pv = o.poiJoin && o.poiJoin.vis && o.poiJoin.box; // 'pt' = 지점 이름표 위 (지점 이름표가 숨었으면 시·구 이름 위)
        const sides = [o.side || 'r', 'r', 'b', 'l', 't'].map(s => s === 'pt' ? ptBox(pv || o.anchor.box, o.w * LS, o.h * LS) : sideBox(wxAnchorBox(o), s, o.w * LS, o.h * LS));
        const inScr = q => q.x0 >= 0 && q.x1 <= W;
        const onAnchor = q => { for (const a of wxA || []) if (a !== o.anchor && a.vis && a.box && q.x0 < a.box.x1 && q.x1 > a.box.x0 && q.y0 < a.box.y1 && q.y1 > a.box.y0) return true; return false; };
        const clean = q => inScr(q) && !onWx(q) && !onAnchor(q);
        // 'pt'(지점 이름표 위)는 지점 이름표가 보이고 아무것도 안 덮을 때만 그대로 씀 (확대하면 건물 이름 등을 덮을 수 있어서)
        const pt = o.side === 'pt', first = pt ? pv && inScr(sides[0]) && !hit(sides[0]) : clean(sides[0]);
        const rest = pt ? sides.slice(1) : sides;
        const b = first ? sides[0] : rest.find(q => inScr(q) && !hit(q)) || rest.find(clean) || rest[0];
        o.dx = (b.x0 + b.x1) / 2 - sx; o.dy = (b.y0 + b.y1) / 2 - sy; place(b); o.box = b; wxBoxes.push(b);
      } else if (ok && (o.dd || o.lm)) {
        // 도드람·랜드마크 건물: 맨 먼저 자리를 잡아 두고(중요도 가장 높음) 그 아래 IC 이름 등은 숨김 (교통·날씨 화면 같음)
        const B = o.dd ? DD_BOX : o.bx, b = { x0: sx + B.x0 * LS, x1: sx + B.x1 * LS, y0: sy + B.y0 * LS, y1: sy + B.y1 * LS };
        // 입체 건물: 건물 그림 자리(b.lm)와 아래 이름 리본 자리를 따로 등록 → 순환도로 CCTV는 건물 그림 위에는 올라가도 되고, 리본 글자는 가리지 않음
        // (핀 모양·방앗간·도드람은 통째로 막힌 자리)
        if (o.lm && !o.pin && !o.lm.off) {
          b.lm = true;
          const hw = Math.max(34, o.w / 2) * LS;
          place({ x0: sx - hw, x1: sx + hw, y0: sy + 2 * LS, y1: sy + 24 * LS });
        }
        place(b); o.box = b; lmBoxes.push(b);
      } else if (ok && o.rd) {
        // 노선 이름: 제자리가 막히면 선을 따라 조금씩 비켜 봄(기울기도 그 자리에 맞춤). 같은 이름이 화면에서 가까이(간격의 0.7배 안) 또 나오지 않게
        const near = (rdAt.get(o.rd) || []), got = RD_TRY.some(d => {
          const s = o.s + d / cam.k; if (d && (s < 0 || s > o.ln.L)) return false;
          const p = d ? roadAt(o, s) : { x: o.x, y: o.y, ang: o.ang0, w: o.w0, h: o.h0 };
          const ex = p.x * cam.k + cam.tx, ey = p.y * cam.k + cam.ty, w = p.w * LS, h = p.h * LS;
          const b = { x0: ex - w / 2, x1: ex + w / 2, y0: ey - h / 2, y1: ey + h / 2 };
          if (b.x0 < 0 || b.x1 > W || hit(b) || near.some(q => Math.hypot(q[0] - ex, q[1] - ey) < RD_GAP * 0.7)) return false;
          place(b); o.box = b; o.dx = ex - sx; o.dy = ey - sy; o.ang = p.ang;
          near.push([ex, ey]); rdAt.set(o.rd, near); return true;
        });
        if (!got) ok = false;
      } else if (ok && o.arw) {
        // 방향 화살표: 제자리가 막히면 선을 따라 앞뒤로 조금씩 비켜 봄 (기울기도 그 자리에 맞춤)
        const got = AR_TRY.some(d => {
          const s = o.s + d / cam.k; if (s < 0.1 || s > o.L - 0.1) return false;
          const [x, y] = o.at(s), ex = x * cam.k + cam.tx, ey = y * cam.k + cam.ty, hw = 7 * LS;
          const b = { x0: ex - hw, x1: ex + hw, y0: ey - hw, y1: ey + hw };
          if (hit(b)) return false;
          const [ax, ay] = o.at(s - 0.15), [bx, by] = o.at(s + 0.15);
          place(b); o.box = b; o.dx = ex - sx; o.dy = ey - sy; o.ang0 = Math.atan2(by - ay, bx - ax) * 180 / Math.PI;
          return true;
        });
        if (!got) ok = false;
      } else if (ok) {
        const f = (small ? (o.sf || SF[o.cls.split(' ')[0]] || 1) : 1) * LS, w = o.w * f, h = o.h * f;
        const box = (dx, dy) => { const cx = sx + (o.ox || 0) * LS + dx, cy = sy + dy; return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, dx, dy }; };
        if (o.place) {
          // 📍 내 장소는 숨기지 않음: 이름은 오른쪽 → 막히면 왼쪽 → 그래도 막히면 핀만. 핀 자리도 없으면 겹쳐도 그대로
          let b = box(0, 0), left = false;
          if (o.named && hit(b)) {
            const L = { x0: sx - (o.wn - 10) * LS, x1: sx + 10 * LS, y0: sy - 10 * LS, y1: sy + 10 * LS };
            if (!hit(L)) { b = L; left = true; }
            else { o.named = false; o.w = 20; o.ox = 0; if (o.nameEl) o.nameEl.style.display = 'none'; b = { x0: sx - 10 * LS, x1: sx + 10 * LS, y0: sy - 10 * LS, y1: sy + 10 * LS }; }
          }
          o.nameL = left; plSide(o);
          place(b); o.box = b;
        } else if (o.always) {
          // 시·구 이름은 항상 보여 줌: 겹치면 위·아래·옆으로 살짝 비켜 봄 (그래도 안 되면 제자리)
          const tries = [[0, 0], [0, -h * .85], [0, h * .85], [-w * .35, 0], [w * .35, 0], [-w * .3, -h * .8], [w * .3, -h * .8], [-w * .3, h * .8], [w * .3, h * .8], [0, -h * 1.6], [0, h * 1.6]];
          // 전국 도 이름은 글자가 커서 더 멀리까지 비켜 봄 (도 안 아무 데나 있어도 되니까)
          if (o.cls === 'prov') for (const k of [2.4, 3.2]) for (const s of [-1, 1]) tries.push([0, s * h * k], [-w * .5, s * h * k], [w * .5, s * h * k]);
          // 비켜 간 자리가 화면 밖으로 잘리면 안 씀 (도 이름이 제자리에서 원래 걸쳐 있는 건 그대로)
          // 도 이름은 비켜 가도 자기 도 안에서만 (글자 가운데와 양쪽이 도 안). 자리가 없으면 숨김 (전북이 경북·충청 쪽으로 가 버리지 않게)
          const prov = o.cls === 'prov';
          if (prov && !o.rings && o.rd0) o.rings = parseRings(o.rd0);
          const inProv = b => { const m = (x, y) => inRings(o.rings, (x - cam.tx) / cam.k, (y - cam.ty) / cam.k), cy = (b.y0 + b.y1) / 2, q = (b.x1 - b.x0) / 4;
            return m((b.x0 + b.x1) / 2, cy) && m(b.x0 + q, cy) && m(b.x1 - q, cy); };
          const free = tries.map(([dx, dy]) => box(dx, dy)).find((b, i) => !hit(b) && (!prov || i === 0 || (b.x0 >= 0 && b.x1 <= W && (!o.rings || inProv(b)))));
          if (prov && !free) ok = false; else
          // 큰 글자에서는 자리가 없는 작은 시·구 이름은 숨김 (겹쳐서 못 읽는 것보다 나음. 확대하면 나옴)
          // 랜드마크 건물에 겹칠 수밖에 없는 작은 구 이름도 숨김 (건물 이름 리본을 가리지 않게. 확대하면 나옴)
          // 날씨 화면에서 날씨 표가 붙은 이름(wxA)은 숨기지 않고 제자리에
          if (!free && !(wxA && wxA.has(o)) && (o.pri < 9 || o.lmHide) && (LS > 1 && !o.lmHide || onLm(box(0, 0)))) ok = false;
          else { const b = free || box(0, 0); o.dx = b.dx; o.dy = b.dy; place(b); o.box = b; }
        } else if (o.wx) {
          // 이름표 없이 놓는 날씨 표: wxSides가 처음 크기에서 정한 자리에 고정 (메인 지점이라 숨기지 않음)
          if (o.fdx == null) wxSides();
          const b = box(o.fdx || 0, o.fdy || 0);
          o.dx = b.dx; o.dy = b.dy; place(b); o.box = b; wxBoxes.push(b);
        } else if (o.tap && (o.tap.cam || o.tap.rest || o.tap.evc)) {
          // CCTV·휴게소·졸음쉼터·도심 충전소 아이콘 (모두 같은 규칙)
          // · 광주 제2순환도로 CCTV(o.ring)는 랜드마크 건물에 가리지 않음 (산월IC·유덕IC·서창IC가 HOME 건물 밑에 있음. 건물은 맨 아래층이라 아이콘이 위에 보임)
          // · 이름은 오른쪽 → 막히면 왼쪽 → 그래도 막히면 아이콘만
          // · 다른 CCTV 아이콘에만 막히면, 확대했을 때(처음 크기의 4배부터) 아이콘을 위·아래·옆으로 조금 비켜 놓음 (이름도 같이 → 안 되면 아이콘만)
          //   (산월: 호남선 CCTV와 순환도로 CCTV가 약 120m 떨어져 있어 둘 다 이름까지 보이게. 처음 크기에서는 지저분해지므로 비키지 않음)
          // 즐겨찾기한 곳도 순환도로 CCTV처럼 건물 그림 위에는 올라가도 됨 (건물 이름 리본은 가리지 않음)
          // 광주 지도는 고속도로 CCTV도 건물 그림 위에 올라가도 됨 (HOME 건물이 호남선 산월~반월 바로 위라 처음 화면에서 다 가려졌음, 2026-12-06)
          const gjCam = !!o.tap.cam && o.layer === 'gwangju';
          const skipLm = o.ring || o.cfav || o.mfav || gjCam ? p => p.lm : null;
          // nm: 이름 같이, left: 이름을 왼쪽에
          const cb = (nm, left, dx, dy) => {
            const ww = (nm ? o.wn : 20) * LS, ox = nm ? (left ? 10 - o.wn / 2 : o.wn / 2 - 10) * LS : 0, cx = sx + ox + dx, cy = sy + dy;
            return { x0: cx - ww / 2, x1: cx + ww / 2, y0: cy - 10 * LS, y1: cy + 10 * LS, dx, dy, nm, left };
          };
          // · 즐겨찾기한 곳(CCTV o.cfav, 휴게소·충전소 o.mfav)은 숨기지 않음: 어느 배율에서든 비켜 보고(19px → 38px), 그래도 자리가 없으면 아이콘만 제자리에 겹쳐서라도
          const fav = o.cfav || o.mfav, isCam = !!o.tap.cam;
          // 왼쪽 이름은 화면 안에 다 들어갈 때만 (화면 왼쪽 끝에서 잘린 이름은 못 읽으므로 그때는 아이콘만)
          const free = q => !hit(q, skipLm) && !(q.nm && q.left && q.x0 < 0);
          const ring8 = s => [[0, -s], [0, s], [s, 0], [-s, 0], [s, -s], [-s, -s], [s, s], [-s, s]];
          const nudge = fav ? ring8(19 * LS).concat(ring8(38 * LS)) : ring8(19 * LS);
          // 즐겨찾기가 아니면 CCTV끼리만 비켜 줌 (휴게소·충전소는 제자리 → 이름 왼쪽 → 아이콘만)
          const canNudge = fav || isCam && r >= 4 && !hit(cb(false, false, 0, 0), p => p.cam || ((o.ring || gjCam) && p.lm));
          const tries = [];
          if (o.named) tries.push(cb(true, false, 0, 0), cb(true, true, 0, 0));
          if (o.named && canNudge) for (const [dx, dy] of nudge) tries.push(cb(true, false, dx, dy), cb(true, true, dx, dy));
          tries.push(cb(false, false, 0, 0));
          if (canNudge) for (const [dx, dy] of nudge) tries.push(cb(false, false, dx, dy));
          const b = tries.find(free) || (fav ? cb(false, false, 0, 0) : null);
          if (!b) ok = false;
          else {
            if (o.named !== b.nm) { o.named = b.nm; if (o.nameEl) o.nameEl.style.display = b.nm ? '' : 'none'; }
            o.w = b.nm ? o.wn : 20; o.ox = b.nm ? (b.left ? 10 - o.wn / 2 : o.wn / 2 - 10) : 0;
            // 왼쪽 이름: 글자를 아이콘 왼쪽 끝에 맞춤 (바뀔 때만 건드림)
            const L = !!(b.nm && b.left);
            if (o.nmL !== L) { o.nmL = L; if (o.nameEl) { o.nameEl.setAttribute('x', L ? -o.nx : o.nx); o.nameEl.classList.toggle('l', L); } }
            o.dx = b.dx; o.dy = b.dy; if (isCam) b.cam = true; place(b); o.box = b;
          }
        } else { const b = box(0, 0); if (hit(b)) ok = false; else { place(b); o.box = b; } }
      }
      o.vis = ok; if (ok) ensureG(o); // 처음 보일 때 SVG 만들기
      if (ok && o.rd && o.angSet !== o.ang) { o.g.firstChild.setAttribute('transform', `rotate(${o.ang.toFixed(1)})`); o.angSet = o.ang; } // 비켜 선 자리의 기울기
      if (ok && o.arw) { o.ang = o.ang0 + (dir === 'up' ? 180 : 0); if (o.angSet !== o.ang) { o.g.firstChild.setAttribute('transform', `rotate(${o.ang.toFixed(1)})`); o.angSet = o.ang; } } // 하행/상행 쪽으로
      if (o.g && o.offSet !== !ok) { o.g.classList.toggle('off', !ok); o.offSet = !ok; }
    }
    subLayout(hit, place); // 🚇 역 이름 (다른 이름표를 다 놓은 뒤)
    draw();
  }

  function zoomAt(sx, sy, f, smooth) {
    if (!fits[cur]) return; // 화면 크기가 정해지기 전
    if (smooth && f > 1 && kkAtMax(cam.k)) return kkAsk(sx, sy); // 버튼·두 번 탭: 이미 끝까지 확대 → 카카오 지도로 갈지 물어봄
    const k = Math.max(fits[cur].lo, Math.min(kMax(cur), cam.k * f)); f = k / cam.k;
    const target = { k, tx: sx - (sx - cam.tx) * f, ty: sy - (sy - cam.ty) * f };
    if (smooth) kkHint(k);
    // 버튼·두 번 탭 확대(smooth): 다 커지면 지도 연계
    if (smooth) flyTo(target, 380, () => autoSwitch()); else { cam.k = target.k; cam.tx = target.tx; cam.ty = target.ty; clampCam(); draw(); }
  }
  // 하던 움직임을 멈춤. 지도 바꾸기 비행이었으면 뒷정리(stop)까지 (손가락을 대서 끊겼을 때 겹쳐 둔 층이 남지 않게)
  let holdLayout = false; // 지도 바꾸기 비행 중에는 이름표 배치를 미룸
  function stopAnim() { holdLayout = false; if (!anim) return; cancelAnimationFrame(anim.id); const a = anim; anim = null; if (a.stop) a.stop(); }
  // 지도 바꾸기 비행: 멀리 갈수록 높이 올라갔다가(축소) 도착지로 내려앉음(확대). 가까우면 거의 그대로 확대·축소.
  // 가장 매끄럽게 느껴지는 길(van Wijk·Nuij의 smooth zoom)을 따라감. 보기 = [가운데 x, 가운데 y, 화면에 들어오는 폭(km)]
  function zoomPath(p0, p1) {
    const RHO = 1.3, R2 = RHO * RHO, R4 = R2 * R2;
    const [x0, y0, w0] = p0, [x1, y1, w1] = p1, dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy;
    if (d2 < 1e-6) { const S = Math.log(w1 / w0) / RHO; return { S: Math.abs(S), at: t => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(RHO * t * S)] }; }
    const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + R4 * d2) / (2 * w0 * R2 * d1), b1 = (w1 * w1 - w0 * w0 - R4 * d2) / (2 * w1 * R2 * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / RHO, c0 = Math.cosh(r0);
    return { S: Math.abs(S), at: t => { const s = t * S, u = w0 / (R2 * d1) * (c0 * Math.tanh(RHO * s + r0) - Math.sinh(r0)); return [x0 + u * dx, y0 + u * dy, w0 * c0 / Math.cosh(RHO * s + r0)]; } };
  }
  // 지도 바꾸기 움직임. nested(한 지도가 다른 지도 안에 들어 있음 → NESTED 표)면 좁은 쪽 가운데(보던 곳)를 붙잡고 그대로 축소·확대:
  // 그 점은 화면에서 곧게, 일정하게 움직이고 배율만 바뀜 → 광주에서 전국으로 가도 광주가 눈앞에 있는 채로 물러남
  // (단순히 위치·배율을 따로 보간하면 광주가 위로 튀었다가 아래로 떨어짐). quick: '애니메이션 줄이기'를 켠 휴대폰 → 짧게
  // 비행 연출 (멀리 가는 지도 바꾸기만): 가운데 비행기가 가는 쪽을 보고, 그림자는 높이 오를수록 떨어지고 작아짐.
  // 구름은 높이 오를수록 짙어지며 가는 반대쪽으로 스쳐 지나감(가까운 구름일수록 빠르고 크게, 일부는 비행기 위로). 점선 경로·'○○로 이동 중' 안내·착륙 파동.
  // 위치·투명도만 바꿔서 지도 그리기에 부담 없음. v0·v1 = 출발·도착 보기 [가운데 x, y(km), 폭]
  const PLANE = '<svg class="pl" viewBox="0 0 24 24"><path d="M12 1.6c.8 0 1.4.9 1.4 2v5.3l8.2 4.7v2.2l-8.2-2.5v4.7l2.3 1.7v1.9L12 20.7l-3.7.9v-1.9l2.3-1.7v-4.7l-8.2 2.5v-2.2l8.2-4.7V3.6c0-1.1.6-2 1.4-2z"/><path class="wing" d="M13.4 8.9l8.2 4.7v2.2l-8.2-2.5zM10.6 8.9l-8.2 4.7v2.2l8.2-2.5z" opacity=".9"/></svg>';
  const toRo = s => { const c = s.charCodeAt(s.length - 1) - 0xAC00, j = c >= 0 && c < 11172 ? c % 28 : 0; return s + (j === 0 || j === 8 ? '로' : '으로'); }; // 광주로·서울로·수도권으로
  let flyFxCur = null;
  function flyFx(v0, v1, to) {
    if (flyFxCur) flyFxCur.end(false); // 앞 비행의 착륙 파동이 남아 있으면 치움
    const dx = v1[0] - v0[0], dy = v1[1] - v0[1], km = Math.hypot(dx, dy) || 1, ux = dx / km, uy = dy / km;
    const ang = Math.atan2(dx, -dy) * 180 / Math.PI; // 비행기 그림은 위를 봄 → 가는 쪽으로 돌림
    const rnd = (a, b) => a + Math.random() * (b - a);
    const clouds = Array.from({ length: 9 }, (_, i) => ({ d: i < 6 ? rnd(0.45, 1) : rnd(1.15, 1.6), x: rnd(-0.2, 1.2), y: rnd(-0.15, 1.15), w: rnd(150, 280) }));
    const wrap = document.createElement('div'); wrap.className = 'mv-fly';
    const cl = c => `<div class="cloud" style="width:${(c.w * c.d).toFixed(0)}px;height:${(c.w * c.d * 0.58).toFixed(0)}px"></div>`;
    wrap.innerHTML = `<div class="vig"></div><svg class="route"><line class="done"/><line class="todo"/><circle class="o" r="4"/><circle class="d" r="6"/></svg>`
      + clouds.filter(c => c.d <= 1).map(cl).join('') + `<div class="shadow">${PLANE}</div><div class="plane">${PLANE}</div>`
      + clouds.filter(c => c.d > 1).map(cl).join('') // 가까운 구름은 비행기 위로 지나감
      + `<div class="pill">${toRo(LNAME[to])} 이동 중 · 약 ${Math.max(10, Math.round(km / 10) * 10)}km</div>`;
    clouds.sort((a, b) => (a.d > 1) - (b.d > 1)); // 그린 순서(먼 구름 → 가까운 구름)와 맞춤
    root.insertBefore(wrap, root.querySelector('.mv-ui'));
    const q = s => wrap.querySelector(s), vig = q('.vig'), plane = q('.plane'), shadow = q('.shadow'), pill = q('.pill');
    const ld = q('line.done'), lt = q('line.todo'), co = q('circle.o'), cd = q('circle.d'), cEls = wrap.querySelectorAll('.cloud');
    const at = (v, attrs) => { for (const k in attrs) v.setAttribute(k, attrs[k].toFixed(1)); };
    let gone = false;
    const fx = {
      frame(p, e) {
        const alt = Math.pow(Math.sin(Math.PI * e), 0.8); // 높이: 출발·도착 0 → 가운데 1
        const sx = v0[0] * cam.k + cam.tx, sy = v0[1] * cam.k + cam.ty, ex = v1[0] * cam.k + cam.tx, ey = v1[1] * cam.k + cam.ty, mx = W / 2, my = H / 2;
        at(ld, { x1: sx, y1: sy, x2: mx, y2: my }); at(lt, { x1: mx, y1: my, x2: ex, y2: ey }); lt.style.strokeDashoffset = (-p * 120).toFixed(1);
        at(co, { cx: sx, cy: sy }); at(cd, { cx: ex, cy: ey });
        const bank = Math.sin(p * Math.PI * 2) * 6; // 살짝 기울었다 돌아옴
        plane.style.transform = `rotate(${(ang + bank).toFixed(1)}deg) scale(${(1 + 0.4 * alt).toFixed(3)})`;
        shadow.style.transform = `translate(${(alt * 30).toFixed(1)}px,${(alt * 42).toFixed(1)}px) rotate(${ang.toFixed(1)}deg) scale(${(1 - 0.35 * alt).toFixed(3)})`;
        shadow.style.opacity = (0.5 - 0.3 * alt).toFixed(3);
        vig.style.opacity = (alt * 0.85).toFixed(3);
        pill.style.opacity = Math.min(1, p * 7, (1 - p) * 7).toFixed(3);
        const m = 300; // 화면 밖 여유 (구름이 한쪽으로 나가면 반대쪽에서 다시 들어옴)
        clouds.forEach((c, i) => {
          const run = p * (W + H) * 1.1 * c.d; // 가는 반대쪽으로 흘러감
          const x = ((c.x * W - ux * run) % (W + 2 * m) + W + 2 * m) % (W + 2 * m) - m, y = ((c.y * H - uy * run) % (H + 2 * m) + H + 2 * m) % (H + 2 * m) - m;
          cEls[i].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${(0.7 + 0.5 * alt * c.d).toFixed(3)})`;
          cEls[i].style.opacity = Math.min(0.9, alt * (c.d > 1 ? 0.75 : 0.6 + 0.3 * c.d)).toFixed(3);
        });
      },
      end(landed) {
        const off = () => { gone = 'all'; wrap.remove(); if (flyFxCur === fx) flyFxCur = null; };
        if (gone === 'all') return;
        if (!landed || gone) return off(); // 끊김, 또는 착륙 파동 중에 다음 비행 시작 → 바로 치움
        gone = true;
        wrap.insertAdjacentHTML('beforeend', '<div class="ring"></div><div class="ring r2"></div>'); wrap.classList.add('out');
        setTimeout(() => { if (gone !== 'all') off(); }, 1100);
      }
    };
    fx.frame(0, 0);
    return flyFxCur = fx;
  }
  function flyArc(t, onEnd, nested, quick, to) {
    stopAnim(); holdLayout = true;
    const view = c => [(W / 2 - c.tx) / c.k, (H / 2 - c.ty) / c.k, W / c.k];
    const s = { ...cam }, v0 = view(s), v1 = view(t), small = v0[2] < v1[2] ? v0 : v1;
    const l0 = Math.log(s.k), l1 = Math.log(t.k), ax = small[0], ay = small[1];
    const a0 = [ax * s.k + s.tx, ay * s.k + s.ty], a1 = [ax * t.k + t.tx, ay * t.k + t.ty]; // 붙잡은 점의 화면 위치: 출발 → 도착
    const path = nested ? null : zoomPath(v0, v1); // 서로 떨어진 지도(수도권·서울 ↔ 광주)는 높이 올라갔다 내려앉는 길
    // 시간: 멀리 가는 비행 약 2초(1.8~2.4초), 안에 든 지도끼리 약 1.2초(0.9~1.4초)
    const ms = quick ? Math.max(280, Math.min(420, 220 + 110 * Math.abs(l1 - l0)))
      : nested ? Math.max(900, Math.min(1400, 550 + 420 * Math.abs(l1 - l0))) : Math.max(1800, Math.min(2400, 700 + 500 * path.S)), t0 = performance.now();
    const fx = !nested && !quick && to ? flyFx(v0, v1, to) : null;
    root.classList.add('moving');
    const step = now => {
      if (anim !== mine) return; // 이미 다른 움직임으로 바뀜
      const p = Math.min(1, (now - t0) / ms), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; // 천천히 출발 → 빠르게 → 천천히 도착
      if (p >= 1) { cam.k = t.k; cam.tx = t.tx; cam.ty = t.ty; }
      else if (nested) { cam.k = Math.exp(l0 + (l1 - l0) * e); cam.tx = a0[0] + (a1[0] - a0[0]) * e - ax * cam.k; cam.ty = a0[1] + (a1[1] - a0[1]) * e - ay * cam.k; }
      else { const v = path.at(e); cam.k = W / v[2]; cam.tx = W / 2 - v[0] * cam.k; cam.ty = H / 2 - v[1] * cam.k; }
      draw();
      if (fx) fx.frame(p, e);
      if (p < 1) mine.id = requestAnimationFrame(step);
      else { anim = null; holdLayout = false; clampCam(); root.classList.remove('moving'); if (fx) fx.end(true); layout(); onEnd && onEnd(); }
    };
    // 손가락을 대거나 지도를 떠나서 끊기면 연출은 바로 치움
    const mine = anim = { id: 0, fly: true, stop: () => { if (fx) fx.end(false); onEnd && onEnd(); }, to: t };
    mine.id = requestAnimationFrame(step);
  }
  function flyTo(t, ms = 380, onEnd) {
    stopAnim();
    const s = { ...cam }, t0 = performance.now(); root.classList.add('moving');
    const step = now => {
      const p = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      // 배율은 로그로 보간해야 자연스러움
      cam.k = Math.exp(Math.log(s.k) + (Math.log(t.k) - Math.log(s.k)) * e);
      cam.tx = s.tx + (t.tx - s.tx) * e; cam.ty = s.ty + (t.ty - s.ty) * e;
      draw();
      if (p < 1) anim = { id: requestAnimationFrame(step), to: t };
      else { anim = null; clampCam(); root.classList.remove('moving'); layout(); onEnd && onEnd(); }
    };
    anim = { id: requestAnimationFrame(step), to: t };
  }
  // 지도를 떠날 때: 하던 움직임을 도착 화면으로 바로 끝냄 (안 보이는 지도를 계속 그리지 않게, 돌아오면 어중간한 곳이 아니라 도착 화면)
  // 겹쳐 둔 전국 지도 걷어 내기 같은 뒷정리(stop)도 함께. 이름표는 다시 들어올 때 open()의 layout()이 그림
  function finishAnim() {
    if (!anim) return;
    const t = anim.to;
    stopAnim();
    if (t) { cam.k = t.k; cam.tx = t.tx; cam.ty = t.ty; clampCam(); draw(); }
    root.classList.remove('moving');
  }

  function gestures() {
    const pts = new Map(); let last = null, moved = false, downAt = 0, lastTap = null, idle, pinched = false, over = 1, wOver = 0;
    // 반경 도구: rdDrag = 가운데 점을 잡고 끄는 중, lpT·lpDone = 길게 눌러 가운데 옮기기
    let rdDrag = false, lpT = 0, lpDone = false;
    const pos = e => { const r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const state = () => { const a = [...pts.values()]; if (a.length === 1) return { x: a[0].x, y: a[0].y, d: 0 }; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; };
    // 따라가기 잠시 멈춤 중: 지도 위 어떤 버튼을 눌러도 5초를 다시 셈
    root.addEventListener('pointerdown', bumpFollow, true);
    svg.addEventListener('pointerdown', e => {
      svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
      touching = pts.size; bumpFollow();
      stopAnim();
      last = state(); if (pts.size === 1) { moved = false; pinched = false; downAt = performance.now(); } else if (pts.size === 2) over = 1;
      root.classList.add('moving');
      clearTimeout(lpT); lpDone = false;
      if (radar && pts.size === 1) {
        const p = pos(e), cx = radar.x * cam.k + cam.tx, cy = radar.y * cam.k + cam.ty;
        rdDrag = Math.hypot(p.x - cx, p.y - cy) < 34;
        // 빈 곳(이름표 위도 됨)을 0.55초 길게 누르면 거기가 가운데
        if (!rdDrag) lpT = setTimeout(() => { if (radar && !moved && pts.size === 1) { lpDone = true; radarMove(p, tapTarget(p)); } }, 550);
      } else rdDrag = false;
    });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !fits[cur]) return;
      pts.set(e.pointerId, pos(e)); bumpFollow();
      // 가운데 점 끌기 (두 손가락이 되면 그만두고 보통 확대·축소)
      if (rdDrag && radar) {
        if (pts.size === 1) { const p = pos(e); radar.x = (p.x - cam.tx) / cam.k; radar.y = (p.y - cam.ty) / cam.k; radar.name = null; moved = true; last = state(); draw(); return; }
        rdDrag = false; last = state();
      }
      const s = state();
      // 끝까지 확대한 채로 두 손가락을 더 벌리면(1.4배) 카카오 지도로 이어짐. 오므리면 다시 셈
      if (pts.size >= 2 && last.d && s.d) {
        const f = s.d / last.d;
        if (f > 1 && kkAtMax(cam.k)) { over *= f; if (over > 1.4) { for (const id of pts.keys()) { try { svg.releasePointerCapture(id); } catch {} } pts.clear(); touching = 0; last = null; root.classList.remove('moving'); kkAsk(s.x, s.y); return; } }
        else if (f < 1) over = Math.max(1, over * f);
      }
      if (pts.size >= 2 && last.d && s.d) { const f = s.d / last.d; const k = Math.max(fits[cur].lo, Math.min(kMax(cur), cam.k * f)); const ff = k / cam.k; cam.tx = s.x - (last.x - cam.tx) * ff; cam.ty = s.y - (last.y - cam.ty) * ff; cam.k = k; }
      else { cam.tx += s.x - last.x; cam.ty += s.y - last.y; }
      if (Math.hypot(s.x - last.x, s.y - last.y) > 0.5 || pts.size > 1) moved = moved || Math.hypot(s.x - last.x, s.y - last.y) > 3 || pts.size > 1;
      if (pts.size > 1) pinched = true;
      else if (follow && !pinched && moved) pauseFollow(); // 한 손가락으로 끌면 따라가기 잠시 멈춤 (5초 가만히 있으면 다시). 두 손가락 확대·축소는 유지
      last = s; clampCam(); draw();
      autoSwitch(true); // 계속 확대·축소하거나 지도 밖으로 끌면 다른 지도로
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e); pts.delete(e.pointerId); last = pts.size ? state() : null;
      touching = pts.size; bumpFollow(); // 손을 뗀 때부터 5초
      if (pts.size) return;
      root.classList.remove('moving'); layout();
      if (pinched) kkHint(cam.k);
      clearTimeout(lpT);
      if (lpDone) { lpDone = false; return; } // 길게 눌러 가운데를 옮김: 탭으로 치지 않음
      if (rdDrag) { rdDrag = false; if (moved) { toast('가운데 옮김'); return; } }
      if (follow && pinched) { followK = cam.k; followGo(true); return; } // 두 손가락으로 바꾼 배율은 그대로, 다시 내 위치로
      // 두 번 탭: 그 자리 확대
      if (!moved && performance.now() - downAt < 300) {
        // 한 번 탭: CCTV 아이콘·IC를 누르면 영상 창, 빈 곳을 누르면 창 닫기
        const hit = tapTarget(p);
        // 🚇 역 점·역 이름을 누르면 역 카드 (갈아타는 노선)
        const sst = subNet && !(hit && hit.place) ? subNear(p) : null;
        if (sst) { lastTap = null; subCard(sst); return; }
        // 반경 도구를 켠 동안: 누른 곳(이름표면 그 자리)까지 거리 재기. 두 번 탭 확대는 그대로
        if (radar) {
          radarMeasure(p, hit);
          if (hit && hit.place) plCard(hit.place); else plCard(null); // 📍 내 장소를 누르면 카드도 (거리 포함)
          if (lastTap && performance.now() - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) { zoomAt(p.x, p.y, 2, true); lastTap = null; }
          else lastTap = { t: performance.now(), x: p.x, y: p.y };
          return;
        }
        // 🔵 내 위치 점(또는 '내 위치' 이름표)을 누르면 내 위치 카드
        // 점 바로 위를 누르면 겹친 아이콘보다 먼저, 조금 떨어진 곳은 다른 아이콘이 없을 때만
        const md = meTap(p);
        if (md && (!hit || md < 15)) { lastTap = null; // 파란 점: 날씨 화면이면 가장 가까운 곳 날씨 카드, 아니면 내 위치 지도카드
          if (root.classList.contains('wxon')) { if (ctx.onWxMe) ctx.onWxMe(me.lat, me.lng, cur); } else meCardOpen({ ...me }); return; }
        plCard(hit && hit.place); // 다른 곳을 누르면 📍 카드 닫기
        if (hit) { lastTap = null; if (hit.place) return; if (hit.tap.dd) { ctx.dd.poke(ddWrap.firstChild); return; } if (hit.tap.lm) { lmTap(hit); return; } if (hit.tap.fav) { if (ctx.onFav) ctx.onFav(hit.tap.fav); } else if (hit.tap.wx) { if (ctx.onWx) ctx.onWx({ city: hit.tap.wx }); } else if (hit.tap.inc) { if (ctx.onInc) ctx.onInc(hit.tap.inc); } else if (hit.tap.rest) { if (ctx.onRest) ctx.onRest(hit.tap.rest); } else if (hit.tap.evc) { if (ctx.onEvc) ctx.onEvc(hit.tap.evc); } else if (hit.tap.cam) { if (ctx.onCam) ctx.onCam(hit.tap.cam); } else if (ctx.onIc) ctx.onIc(hit.tap.ic, hit.tap.lat, hit.tap.lng); return; }
        if (ctx.onTap) ctx.onTap();
        if (lastTap && performance.now() - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) { if (follow) followZoom(2); else zoomAt(p.x, p.y, 2, true); lastTap = null; }
        else lastTap = { t: performance.now(), x: p.x, y: p.y };
      }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('wheel', e => {
      e.preventDefault(); const p = pos(e); bumpFollow();
      stopAnim(); // 지도 바꾸는 중이면 거기서 멈추고 휠로 바꾼 배율을 그대로 (손가락으로 만질 때와 같음)
      // 끝까지 확대한 채로 휠을 더 올리면 카카오 지도로
      if (e.deltaY < 0 && kkAtMax(cam.k)) { wOver -= e.deltaY; if (wOver > 260) { wOver = 0; clearTimeout(idle); root.classList.remove('moving'); return kkAsk(p.x, p.y); } } else wOver = 0;
      root.classList.add('moving'); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0018), false); autoSwitch(true);
      clearTimeout(idle); idle = setTimeout(() => { wOver = 0; root.classList.remove('moving'); layout(); kkHint(cam.k); if (follow) { followK = cam.k; followGo(true); } }, 160);
    }, { passive: false });
  }

  // 지도 바꾸는 방식 (출발·도착 표). 여기 있는 짝은 한 지도가 다른 지도 안에 들어 있어 보던 곳을 붙잡고 곧장 확대·축소,
  // 나머지(수도권·서울 ↔ 광주)는 전국이 보일 만큼 올라갔다 내려앉는 비행
  const NESTED = { korea: ['sudo', 'seoul', 'incheon', 'suwon', 'gwangju'], sudo: ['seoul', 'incheon', 'suwon'] };
  const isNested = (a, b) => (NESTED[a] || []).includes(b) || (NESTED[b] || []).includes(a);
  // 지도 연계: 확대·축소·끌기만으로 지도가 저절로 바뀜. 화면 가운데가 들어 있는 가장 좁은 지도로, 그 지도를 볼 만큼 확대돼 있을 때.
  // 들어가기(그 지도 처음 크기 이상 + 화면 가운데가 지도 안)와 나오기(처음 크기의 85% 아래 또는 가운데가 지도 밖으로 화면에서 30px 넘게)를
  // 다르게 해서 경계에서 왔다 갔다 하지 않게. (끌기는 지도 끝이 화면 40~60%까지만 가므로 30px이면 어느 배율에서도 나갈 수 있음)
  // 네 지도는 좌표가 같아서 카메라는 그대로, 지도층만 서서히 바뀜
  const PARENT = { sudo: 'korea', seoul: 'sudo', incheon: 'sudo', suwon: 'sudo', gwangju: 'korea' }, CHILD = { korea: ['sudo', 'gwangju'], sudo: ['seoul', 'incheon', 'suwon'] };
  function autoSwitch(live) {
    if (follow || anim || !W || !fits[cur]) return; // 내 위치 따라가기 중에는 ◎가 지도를 고름
    const cx = (W / 2 - cam.tx) / cam.k, cy = (H / 2 - cam.ty) / cam.k;
    const inBox = (n, padPx) => { const b = bounds[n]; if (!b) return false; const p = padPx / cam.k; return cx >= b.x0 - p && cx <= b.x1 + p && cy >= b.y0 - p && cy <= b.y1 + p; };
    let to = cur;
    // 위 지도가 이 배율까지 확대할 수 없으면(전국은 처음 크기의 14배까지) 끌어도 넘어가지 않음 (넘어가면 화면이 갑자기 축소되므로)
    while (PARENT[to] && D[PARENT[to]] && cam.k <= kMax(PARENT[to]) && (cam.k < fits[to].k * 0.85 || !inBox(to, 30))) to = PARENT[to];
    for (let go = true; go;) { go = false; for (const c of CHILD[to] || []) if (D[c] && fits[c] && cam.k >= fits[c].k && inBox(c, 0)) { to = c; go = true; break; } }
    if (to === cur) return;
    show(to, false, live ? 'live' : 'keep');
    toast(`${LNAME[to]} 지도`);
  }
  // keep: 지도 연계로 바뀜 → 카메라는 그대로 ('live'는 손가락을 대고 있는 중이라 이름표는 손을 뗀 뒤에)
  let showWant = null; // 자료를 받는 중인 지도 (받으면 그 지도로)
  function show(name, smooth, keep) {
    if (!ensureLayer(name)) { // 이 지도 자료를 아직 받지 못함: index.html에 부탁하고, 오면 바꿈
      showWant = name;
      if (!ctx.needLayer) return;
      toast(`${LNAME[name]} 지도 받는 중…`);
      ctx.needLayer(name).then(() => { if (showWant === name && ensureLayer(name)) { showWant = null; show(name, smooth, keep === 'live' ? 'keep' : keep); } },
        () => { if (showWant === name) { showWant = null; toast(`${LNAME[name]} 지도를 받지 못했어요 · 다시 눌러 보세요`); } });
      return;
    }
    showWant = null;
    const from = cur;
    cur = name;
    segEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === name));
    root.classList.toggle('lyr-on-gwangju', name === 'gwangju' || name === 'incheon' || name === 'suwon'); // 광주·인천·수원·전국 지도에는 신도시 범례 숨김 (신도시는 수도권 지도에만)
    root.classList.toggle('lyr-on-korea', name === 'korea');
    // 다른 지도로 날아가기: 전국 지도를 바닥에 깔아 두 지도 사이가 비어 보이지 않게 하고(수도권 → 광주는 전국이 보일 만큼 올라갔다 내려감),
    // 떠나는 지도는 서서히 사라짐.
    // 휴대폰의 '애니메이션 줄이기'(절전 모드에서 켜지기도 함)와 상관없이 항상 날아감: 직접 누른 지도 바꾸기라서 어디로 가는지 보이는 게 나음
    const change = smooth && W && from !== name;
    const quick = false;
    const nested = change && isNested(from, name);
    const fly = change && (!quick || nested);
    stopAnim(); // 하던 움직임은 여기서 끝 (예전 목적지로 계속 날아가지 않게)
    if (fly) holdLayout = true; // 도착지 이름표는 도착해서 한 번에 (출발할 때 작게 뭉쳐서 먼저 보이지 않게)
    if (ctx.onRegion) ctx.onRegion(name, BOX[name]); // 이 지역을 지나는 노선부터 먼저 받게
    drawWeather(); // 지도마다 날씨 도시가 다름
    // 바뀌는 동안만 층을 겹쳐 보여 주고, 끝나면 안 보이는 층은 그리지 않음 (휴대폰 부담 줄이기)
    const base = fly && !quick && ensureLayer('korea') ? 'korea' : name; // 전국 자료가 왔는데 아직 안 그렸으면 지금 그려서 깔음
    const keepFrom = !quick; // 줄이기 모드는 떠나는 지도를 바로 치움
    for (const n in layers) { layers[n].style.display = n === name || (keepFrom && n === from) || n === base ? '' : 'none'; layers[n].style.opacity = n === name || n === base ? 1 : 0; }
    const gen = show.gen = (show.gen || 0) + 1;
    const hideOthers = keep => { if (gen === show.gen) for (const n in layers) if (n !== cur && n !== keep) layers[n].style.display = 'none'; };
    clearTimeout(show.t); clearTimeout(show.t2);
    show.t = setTimeout(() => hideOthers(fly ? base : ''), 420); // 떠나는 지도는 다 사라지면 그리지 않음
    labels.forEach(o => {
      if (o.layer === name) return;
      o.vis = false;
      if (o.make) dropG(o); // CCTV·휴게소·IC는 이전 지도 것을 지움 (돌아오면 필요한 것만 다시 만듦)
      else if (o.offSet !== true) { o.g.classList.add('off'); o.offSet = true; }
    });
    if (!W) return;
    if (keep) { clampCam(); draw(); if (keep !== 'live') layout(); return; }
    if (fly) {
      tfRender(true); // 날아가는 동안은 정체 선 전체 (확대해 있던 화면 근처 조각만 남아 있지 않게)
      flyArc(fits[name], () => {
        if (gen !== show.gen) return;
        // 도착(또는 손가락을 대서 끊김): 바닥에 깔았던 전국 지도를 서서히 걷어 내고, 이름표는 부드럽게 나타남
        if (base !== cur) { layers[base].style.opacity = 0; show.t2 = setTimeout(() => hideOthers(''), 380); }
        if (!quick) { labelG.classList.remove('pop'); void labelG.getBoundingClientRect(); labelG.classList.add('pop'); }
      }, nested, quick, name);
    } else if (smooth && !change) flyTo(fits[name]); // 같은 지도를 다시 누름: 처음 화면으로
    else setCam(fits[name]);
  }

  // 🏠 집 건물: 설정 👤 사용자의 집 주소로 옮김 (app.js가 window.HJ_HOME = { lat, lng, name } · 바꾸면 MapView.setHome). 매매단지는 그대로
  //   집 주소가 비어 있으면(기타) 건물을 지도 밖으로
  const LM_HOME = LM.find(m => m.n === 'HOME');
  function homeSet(h) {
    if (!LM_HOME) return;
    const ok = h && isFinite(h.lat) && isFinite(h.lng);
    LM_HOME.at = ok ? [+h.lat, +h.lng] : [0, 0];
    LM_HOME.card = { q: ok ? h.name || '' : '', title: ok ? '🏠 집 · ' + (h.name || '') : '🏠 집' };
    if (!built) return;
    for (const o of labels) if (o.lm === LM_HOME) { o.x = px(LM_HOME.at[1]); o.y = py(LM_HOME.at[0]); }
    if (W) layout();
  }
  if ('HJ_HOME' in window) homeSet(window.HJ_HOME);
  window.MapView = {
    setHome: h => homeSet(h),
    favRefresh: () => { if (kk.on) kkFavPaint(); }, // (1210-438)
    mj: () => mjOpen(), // (1210-314) 🍽 맛집: 위 메뉴 [기타]에서 엶
    // 🧭 네비 검색의 내 주변(app.js navNearSet): 카카오 지도를 줄여도 간략 지도로 안 넘어감
    navLock(on) { kk.lock = !!on; kk.nav = !!on; if (!on) kk.kr = null; kkKrBtn(); if (on) kkPre(); else kkPreOff(); },
    open(container, context) {
      if (!built) { box = container; ctx = context || {}; if (ctx.dir) dir = ctx.dir(); if (!D[cur]) cur = LAYERS.find(n => D[n]) || cur; build(); show(cur, false); idleBuild(); }
      else { if (ctx.dir) setDir(ctx.dir(), 'sync'); if (W) layout(); if (kk.on && kk.map) setTimeout(() => kk.map.relayout(), 0); } // 사고·정체 화면에서 고른 방향과 맞춤
      if (ctx.kkFirst && ctx.kkFirst()) kkPre(); // 🧭 네비 내 주변: 간략 지도 대신 처음부터 카카오 지도 칸
      locStart(); // 지도를 보는 동안만 위치 받기 (처음 한 번 권한 창)
      mapShown = true; wakeSync();
    },
    setDir(d) { setDir(d, 'ext'); }, // 사고·정체 화면에서 손으로 고름 (10분 동안 자동 맞춤 안 함)
    locStart() { if (built) locStart(); mapShown = true; wakeSync(); },
    locStop() { locStop(); finishAnim(); mapShown = false; wakeSync(); }, // 지도를 떠나거나 앱을 내림: 위치 받기·화면 켜 두기·지도 움직임 모두 멈춤
    setBig(v) { setBig(v); }, // 설정의 '지도 글자 크게'
    // 휴대폰 뒤로 가기: 노선도 창 → 카카오 지도 순서로 닫음. 닫은 것이 있으면 true
    // 🚏 정류장 번호 등 지도 밖에서: 그 자리 로드뷰 { q, lat, lng } / rvBack: 휴대폰 뒤로 가기로 로드뷰 닫기
    roadview: p => rvOpen(p),
    // (1210-386) 바로안내: 지하철 노선도를 새 창으로 · 내 자리(p)를 표시 · 열린 뒤 그 역이 가운데로
    subwayMe(p) { // (1210-394) 노선도를 보는 동안 안내가 알려 주는 내 자리 (est: 땅속이라 시간으로 어림)
      if (!lmBn || !lm.el || lm.el.hidden || !p || !isFinite(p.lat)) return; const e = !!p.est; if (e === lmBn.est && Math.hypot((p.lat - lmBn.lat) * 110570, (p.lng - lmBn.lng) * 90000) < 30) return; lmBn = { lat: p.lat, lng: p.lng, est: e }; lmMeUpdate(); },
    async subway(p) { if (p && isFinite(p.lat)) { await subLoad().catch(() => {}); lmBn = { lat: p.lat, lng: p.lng, est: !!p.est }; lmAt = { lat: p.lat, lng: p.lng }; lmMeAt = null; } lmOpen(); let n = 0; const go = () => { if (!lm.el || lm.el.hidden || ++n > 40) return; if (lmMeAt && lm.iw) { lmMeGo(); return; } setTimeout(go, 200); }; setTimeout(go, 300); },
    lmBack: () => lmClose(),
    routePaint() { if (built && rt.on && !rt.fol) rtPaint(); }, // 경로 카드의 안내 상태 글자
    routeMini: () => !!(built && rt.on && !rt.fol && !rt.full), // 지도 보기 중 (뒤로 가기 → 목록)
    routeX: () => rtX(),
    rvBack: () => rvClose(),
    rvOpen: () => !!(rv.el && !rv.el.hidden),
    // 🧭 길찾기: 🚶 따라가기 → 길찾기 화면 → 카카오 지도 순서
    back() { if (!built) return false; if (rvClose()) return true; if (lmClose()) return true; if (rt.fol) { rtFolEnd(); return true; } if (rtX(true)) return true; if (kk.on) { kkClose(); return true; } return false; },
    // (2026-12-10) 맨 위가 다른 화면에서 연 길찾기·장소 카드인가 (휴대폰 뒤로 가기 → 그 화면으로)
    extTop: () => !!(built && kk.on && !(rv.el && !rv.el.hidden) && (rt.on ? rt.ext && !rt.fol && rt.full : kkC.pl && kkC.ext && kkC.ext === kkC.n)),
    // 지도 쪽을 모두 닫음 (그 전 화면으로 돌아갈 때)
    closeAll() { if (!built) return; rt.back = null; if (rt.fol) rtFolEnd(true); rtClose(); rvClose(); lmClose(); if (kk.on) kkClose(); else kkPcHide(); },
    routeOn: () => !!(built && rt.on), // 길찾기 화면이 떠 있나 (휴대폰 뒤로 가기: 길찾기 화면 → 지도 검색 창)
    routeFol: () => !!(built && rt.fol), // 🚶 지도로 따라가기 중
    routeSrc: () => rt.src || 'search', // 길찾기 화면을 어디서 열었나
    // 🧭 지도 검색 창의 출발지 a → 도착지 b { q, lat, lng, me }: 카카오 지도를 열고 [자동차 | 대중교통 | 도보] 길찾기 화면
    // src: 'search' 지도 검색 창에서 (뒤로 가기 → 검색 창) / 'card' 장소 카드 [도보 바로안내]에서 (뒤로 가기 → 지도)
    // mode: 'walk'면 [도보] 칸으로 열기 (🚏 정류장 카드의 [도보 바로안내], 2026-12-10)
    route(a, b, src = 'search', mode) {
      if (!built) return;
      rt.src = src; rt.ext = src === 'ext'; rt.back = null; // ext: 다른 화면(오더·정류장 카드 등)의 [경로 안내] → 닫으면 그 화면으로
      // 탭: 정해 주면 그 탭(역·정류장 → 도보), 아니면 지난번에 누른 탭
      rt.mode = mode === 'walk' || mode === 'car' || mode === 'bus' ? mode : rt.mode0 || rt.mode;
      const t0 = Date.now(), more = () => Date.now() - t0 < 8000;
      const go = () => {
        if (!mapShown) { if (more()) setTimeout(go, 250); return; } // 검색 창을 닫는 사이 지도가 잠깐 쉬고 있을 수 있음
        if (kk.on && kk.map) { rtOpen(a, b); return; }
        if (!W || kk.busy) { if (more()) setTimeout(go, 250); return; }
        kkOpen(W / 2, H / 2, { q: a.q, lat: a.lat, lng: a.lng, me: true }).then(() => { if (kk.on && kk.map) setTimeout(() => rtOpen(a, b), 300); });
      };
      go();
    },
    // 🔍 검색 창의 '📍 내 위치': 날씨 화면이면 내 위치 날씨(⭐ 줄의 내 위치와 같음), 아니면 내 위치로 가서 내 위치 지도카드
    //   region: 🎤 "날씨" — 전국 지도를 보고 있어도 내 위치 지역 지도(광주면 광주 지도)로 바꿈
    //   🎤로 지도 탭을 막 열었으면 지도 크기(W)가 아직 0일 수 있어서 8초 동안 기다렸다가
    meHere(region) {
      if (!built) return;
      const t0 = Date.now();
      const go = () => {
        if (!mapShown) return;
        if (!W) { if (Date.now() - t0 < 8000) setTimeout(go, 250); return; }
        if (kk.on) kkClose();
        if (root.classList.contains('wxon')) return goMe(layer => { if (me && ctx.onWxMe) ctx.onWxMe(me.lat, me.lng, layer); }, region);
        goMe(() => { if (me) meCardOpen({ ...me }); }, region);
      };
      go();
    },
    // 🔍 검색 창에서 고른 곳 { q, lat, lng, addr, cat, tel, url, kid, cats, road, jib }
    //   🎤로 지도 탭을 막 열었으면 지도 크기(W)가 아직 0이거나 카카오 지도가 열리는 중일 수 있어서 8초 동안 기다렸다가
    search(p) {
      if (!built) return;
      const t0 = Date.now();
      const go = () => { if (!mapShown) return; if (!W || kk.busy) { if (Date.now() - t0 < 8000) setTimeout(go, 250); return; } srchGo(p); };
      go();
    },
    // 🔍 검색 창의 '내 주변' 🚻 화장실 · 🏪 편의점 · 💊 약국: 내 위치로 카카오 지도를 열고 그 분류를 가까운 순으로
    //   🎤로 지도 탭을 막 열었을 때는 지도 크기(W)가 아직 0이거나 카카오 지도가 열리는 중일 수 있어서,
    //   카카오 지도가 실제로 열릴 때까지 8초 동안 다시 시도 (전에는 한 번에 안 되면 간략 지도에 그대로 머묾)
    near(code, card) { // card: 내 위치 카드도 같이 (지도 검색의 [내 위치])
      if (!built) return;
      const t0 = Date.now(), more = () => mapShown && Date.now() - t0 < 8000;
      let fails = 0;
      // 'Q:술집'처럼 주면 그 말로 🔎 이 근처 찾기 (🎤 "술 먹으러 가자")
      // code가 빈 글자면 🗺 카카오 지도 열기: 내 위치로 카카오 지도만 (전에 찍은 주변 핀은 지움)
      const run = () => { if (kk.on && kk.map) { if (!code) kkNearClear(); else if (code.startsWith('Q:')) kkFind(code.slice(2)); else kkNear(code, true); } };
      const open = () => {
        if (!me || !mapShown) return;
        const p = { q: '내 위치', lat: me.lat, lng: me.lng, me: true, mc: card ? { t: me.t || Date.now(), acc: me.acc || 0, road: ctx.meRoad ? ctx.meRoad({ ...me }) : '' } : null };
        if (kk.on && kk.map) { kkPlace(p); setTimeout(run, 350); return; }
        if (!W || kk.busy) { if (more()) setTimeout(open, 250); else kkPreOff(); return; }
        kkOpen(W / 2, H / 2, p).then(() => {
          if (kk.on && kk.map) { setTimeout(run, 600); return; } // 카카오 지도가 내 위치로 옮겨 간 뒤에 찾기
          if (++fails < 3 && more()) setTimeout(open, 500); else kkPreOff(); // 끝내 못 열면 먼저 띄운 빈 칸을 치움
        });
      };
      const start = () => { if (!W) { if (more()) setTimeout(start, 250); return; } goMe(open); };
      start();
    },
    // 지금 내 위치 (없거나 옛 자리면 null): 충전소·휴게소 창의 길찾기 출발지 · 맛집 · 로또 · 축제 거리
    myPos() { return meOk() ? { lat: me.lat, lng: me.lng } : null; },
    // 🎤 길 안내: 지도가 아직 내 위치를 못 받았으면 앱이 받은 위치를 넣어 줌 (장소 카드의 🚗 시간·길찾기 버튼이 바로 나오게)
    useMe(lat, lng, acc) {
      if (meOk() || !isFinite(lat) || !isFinite(lng)) return;
      setMe({ coords: { latitude: lat, longitude: lng, accuracy: acc || 0, heading: null, speed: null }, timestamp: Date.now() });
      locStart();
    },
    // 내 위치 카드의 📤 위치 보내기: 도구 화면의 위치 보내기와 같음 (GPS 새로 받아 보내기 창)
    sendMe() { if (built) sendMe(); },
    traffic() { drawTraffic(); }, // 정체 자료가 새로 오면 index.html이 부름
    weather() { drawWeather(); }, // 날씨 자료가 오거나 켜고 끌 때
    // 앱 위 메뉴 줄의 날씨 | 교통 | 도구 (지도 안 버튼을 누른 것과 같게 아래 상세 창은 닫음)
    view(m, quiet) { if (!built) return false; if (ctx.onTap) ctx.onTap(); setMode(m, quiet); return true; },
    // 위쪽 줄 높이가 달라 지도 칸이 위아래로 밀렸을 때 보던 자리를 그대로 (지도 ↔ 날씨 오갈 때 index.html이 부름)
    shift(dx, dy) { if (!built || (!dx && !dy)) return; finishAnim(); cam.tx += dx; cam.ty += dy; draw(); if (W) layout(); },
    // 🎤 "내 반경 50km": 도구 화면에서 (위도, 경도) 가운데 반경 km
    radarAt(lat, lng, km, name) {
      if (!built) return false;
      if (ctx.onTap) ctx.onTap();
      if (!tool) setMode('tool');
      // 가운데가 있는 지역 지도로 먼저 (광주에 있으면 광주 지도). 📍 내 위치 버튼과 같은 순서로 고름
      // 지도 자료를 아직 안 받은 지역은 경계 대신 지도 범위(사각형)로 판단
      const layer = ['seoul', 'incheon', 'suwon', 'sudo', 'gwangju'].find(n => D[n] ? inRegion(n, lat, lng) : inBox(n, lat, lng, 0)) || 'korea';
      if (layer !== cur) {
        // 그 지도 자료가 아직 없으면 받은 뒤에 다시 그림
        if (!ensureLayer(layer) && ctx.needLayer) {
          toast(`${LNAME[layer]} 지도 받는 중…`);
          ctx.needLayer(layer).then(() => { if (ensureLayer(layer)) window.MapView.radarAt(lat, lng, km, name); }, () => toast(`${LNAME[layer]} 지도를 받지 못했어요`));
          return true;
        }
        stopFollow(); show(layer, false);
      }
      radarSet(px(lng), py(lat), km, name);
      return true;
    },
    restEv() { for (const o of labels) if (o.rest) restText(o); else if (o.evc) evcWn(o); if (facSel === 'fav') favSync(); if (W) layout(); }, // 충전 상태가 새로 오면 휴게소 ⚡ 숫자 다시 (도심 충전소도 10분 지난 숫자는 대수로)
    // 도심 급속 충전소: 목록이 처음 오면 지도에 올리고, 그 뒤로는 ⚡ 글자만 다시
    evCity() {
      if (!built) return;
      if (!evcDone) { const l = ctx.evCity && ctx.evCity(); if (l) { evcDone = true; addEvcLabels(l); } return; }
      for (const o of labels) if (o.evc) evcWn(o);
      if (facSel === 'fav') favSync();
      if (W) layout();
    },
    // 휴게소 목록·편의시설 자료가 오면: 정보 없음 표시·시설 고르기 결과 다시
    facData() { if (!built) return; favMark(); for (const o of labels) if (o.rest) restText(o); if (facSel && facSel !== 'fav') facSync(); else if (facSel === 'fav') favSync(); if (W) layout(); },
    // 즐겨찾기를 넣거나 빼면: ⭐ 화면 다시, 교통 화면의 즐겨찾기 휴게소·충전소 표시도 다시
    favs() { if (!built) return; const ch = favMark(); if (facSel === 'fav') favSync(); if (W && (ch || facSel === 'fav')) layout(); },
    cams() { if (built) camsRefresh(); }, // CCTV 아이콘 다시 (광주 순환도로 CCTV 목록이 왔을 때·즐겨찾기를 바꿨을 때)
    region(n) { if (built && LAYERS.includes(n) && n !== cur) { stopFollow(); show(n, false); } }, // 메인 화면 날씨를 눌렀을 때 그 지도로
    dataReady() { if (built) idleBuild(); }, // 다른 지도 자료가 뒤에서 도착하면 한가할 때 미리 그려 둠
  };
})();
