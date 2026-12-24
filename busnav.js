// 🚌 대중교통 바로안내 (1210-386): 걷기 → 타기 → 내리기 → 걷기를 도착지까지 이어서 안내
//   app.js의 window.navKit.bn()에서 도착정보·노선·도보 경로 함수를 받아 씀. 이 파일이 없어도 앱은 그대로 돌아감 (바로안내만 안 나옴)
//   화면(#bnav)을 닫아도(뒤로 가기) 안내는 계속 → 다른 화면 맨 아래 안내 띠(#bnBand). 앱(APK 6.8+)은 다른 앱을 열어도 위치를 이 화면으로 보내 줌
(() => {
  'use strict';
  if (window.BusNav) return;
  let K = null; // app.js에서 받은 도구
  const kit = () => K || (K = window.navKit && window.navKit.bn ? window.navKit.bn() : null);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WALK = '#2f7bff';
  const sv = (b, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${b}</svg>`;
  const IC = {
    walk: sv('<circle cx="13.5" cy="4.3" r="2" fill="currentColor" stroke="none"/><path d="M13 8.4 10.4 10l-2 3.5M13 8.4l1.6 3.5 3 1.4M13 8.4l-1.6 6.1L9 21M11.4 14.5l3.3 2.4.8 4.1"/>', 2.2),
    bus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M3.2 5.3h15.6c1.2 0 2.1.7 2.4 1.8l1.1 4.2c.1.4.2.9.2 1.3v3.4c0 .8-.6 1.4-1.4 1.4H2.9c-.8 0-1.4-.6-1.4-1.4V7c0-.9.8-1.7 1.7-1.7zM3.4 7.4V11h3.4V7.4zm4.8 0V11h3.4V7.4zm4.8 0V11h3.4V7.4zm4.8 0V11h2.6l-.8-3.1c-.1-.3-.3-.5-.6-.5z"/><circle cx="6.5" cy="18.3" r="2.3" fill="currentColor"/><circle cx="17.5" cy="18.3" r="2.3" fill="currentColor"/></svg>',
    sub: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12 1.6c3.9 0 6.6 1 6.6 3.6v8.4c0 1.6-1.3 2.9-2.9 2.9H8.3c-1.6 0-2.9-1.3-2.9-2.9V5.2C5.4 2.6 8.1 1.6 12 1.6zM7.6 5.4v4.2h8.8V5.4zM8.9 11.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm6.2 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"/><path d="M8.6 16.5 5.2 22.6M15.4 16.5l3.4 6.1M6.6 20.1h10.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21.500V3.300" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/><path d="M7 3.800h12v10H7z" fill="none" stroke="currentColor" stroke-width="1.300" stroke-linejoin="round"/><path fill="currentColor" d="M7 3.800h4v3.330H7zM15 3.800h4v3.330h-4zM11 7.130h4v3.340h-4zM7 10.470h4v3.330H7zM15 10.470h4v3.330h-4z"/></svg>', // (1210-407) 체크무늬 결승 깃발 (예전 깃발은 P · 주차장처럼 보였음)
    rv: sv('<path d="M12 21.200s-6.600-6-6.600-11.200a6.600 6.600 0 0 1 13.200 0c0 5.200-6.600 11.200-6.600 11.200z"/><path d="M9 10h6"/>', 1.9),
    eye: sv('<path d="M2.500 12S6 5.800 12 5.800 21.500 12 21.500 12 18 18.200 12 18.200 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.700"/>', 2.4), // (1210-408) 번호판 로드뷰
    back: sv('<path d="M14.500 5 7.500 12l7 7"/>', 2.6), x: sv('<path d="M6 6l12 12M18 6 6 18"/>', 2.4), go: sv('<path d="m9 5.500 6.500 6.500L9 18.500"/>', 2.4), dn: sv('<path d="m6 9.500 6 6 6-6"/>', 2.4),
    here: sv('<circle cx="10.500" cy="10.500" r="7.300"/><path d="m16 16 5 5"/><circle cx="10.500" cy="10.500" r="2.500" fill="currentColor" stroke="none"/>', 2.2), // (1210-507) 현위치에서 새로 탐색
    map: sv('<path d="m3.500 6.500 5.500-2 6 2 5.500-2v13l-5.500 2-6-2-5.500 2zM9 4.500v13M15 6.500v13"/>', 2), loc: sv('<circle cx="12" cy="12" r="3.200" fill="currentColor"/><circle cx="12" cy="12" r="7.500"/><path d="M12 1.800v2.700M12 19.500v2.700M1.800 12h2.700M19.500 12h2.700"/>', 2),
    on: sv('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>', 2.1),
    off: sv('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>', 2.1),
    line: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h20" stroke="#2fa84f" stroke-width="3.200"/><path d="M7 2v5a5 5 0 0 0 5 5" stroke="#f08c1c" stroke-width="3.200" fill="none"/><path d="M17 2v20" stroke="#8a4fd0" stroke-width="3.200"/><rect x="9" y="7" width="6" height="10" rx="3" fill="#fff" stroke="#22272e" stroke-width="1.800"/></svg>',
    arw: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4.500 21 12 4 19.500 7.500 12z" fill="currentColor"/></svg>',
  };
  // ---------- 거리·선 계산 ----------
  const R = Math.PI / 180;
  const dist = (a, b) => Math.hypot((a.lat - b.lat) * 110950, (a.lng - b.lng) * 111320 * Math.cos(a.lat * R));
  function mkLine(P) { // P: [[lat, lng], …] (같은 점이 잇달아 있으면 하나로)
    const Q = []; for (const p of P) { const q = Q[Q.length - 1]; if (!q || Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 1e-7) Q.push(p); }
    const C = [0]; for (let i = 1; i < Q.length; i++) C.push(C[i - 1] + dist({ lat: Q[i - 1][0], lng: Q[i - 1][1] }, { lat: Q[i][0], lng: Q[i][1] }));
    return { P: Q, C, len: C[C.length - 1] || 0 };
  }
  // 선에 비춘 자리: { off 벗어난 m, s 처음부터 m, lat, lng, hd }. lo~hi 사이만
  function proj(L, p, lo = -1, hi = 1e12) {
    const cl = Math.cos(p.lat * R) * 111320; let b = null;
    for (let i = 0; i + 1 < L.P.length; i++) {
      if (L.C[i + 1] < lo || L.C[i] > hi) continue;
      const ax = (L.P[i][1] - p.lng) * cl, ay = (L.P[i][0] - p.lat) * 110950, dx = (L.P[i + 1][1] - L.P[i][1]) * cl, dy = (L.P[i + 1][0] - L.P[i][0]) * 110950, d2 = dx * dx + dy * dy;
      const t = d2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / d2)) : 0, off = Math.hypot(ax + t * dx, ay + t * dy);
      if (!b || off < b.off - 1e-6) b = { off, i, t, s: L.C[i] + (L.C[i + 1] - L.C[i]) * t, hd: Math.atan2(dx, dy) / R };
    }
    if (b) { const A = L.P[b.i], B = L.P[b.i + 1]; b.lat = A[0] + (B[0] - A[0]) * b.t; b.lng = A[1] + (B[1] - A[1]) * b.t; }
    return b;
  }
  function at(L, s) { // 처음부터 s m 자리
    let i = 0; while (i + 2 < L.C.length && L.C[i + 1] < s) i++;
    const A = L.P[i], B = L.P[i + 1] || A, w = (L.C[i + 1] || 0) - L.C[i], t = w > 0 ? Math.max(0, Math.min(1, (s - L.C[i]) / w)) : 0;
    return { lat: A[0] + (B[0] - A[0]) * t, lng: A[1] + (B[1] - A[1]) * t, hd: Math.atan2((B[1] - A[1]) * Math.cos(A[0] * R), B[0] - A[0]) / R };
  }
  const part = (L, a, b) => { if (b <= a) return []; const p = at(L, a), q = at(L, b), o = [[p.lat, p.lng]]; L.P.forEach((x, i) => { if (L.C[i] > a && L.C[i] < b) o.push(x); }); o.push([q.lat, q.lng]); return o; };
  const pace = g => { const r = g.rt, v = r && r.st === 'ok' && r.min > 0 ? r.m / r.min : 67; return v > 35 && v < 110 ? v : 67; }; // 1분에 걷는 거리 (받은 길의 예상 시간과 같게)
  const mTxt = m => m >= 1000 ? (m / 1000).toFixed(1) + 'km' : Math.max(10, Math.round(m / 10) * 10) + 'm';
  const mSay = m => m >= 1000 ? (m / 1000).toFixed(1) + '킬로미터' : Math.max(10, Math.round(m / 10) * 10) + '미터';
  const minTxt = m => kit().fmtMin(Math.max(1, Math.round(m)));
  const cpH = (m, c) => { const t = minTxt(m), x = /^(\d+시간)\s+(.+)$/.exec(t); return `<span class="bn-cp ${c}${x ? ' l2' : ''}">${x ? x[1] + '<br>' + x[2] : t}</span>`; }; // (1210-396) 왼쪽 선 위 시간 칸: 1시간이 넘으면 두 줄 (한 줄이면 화면 밖으로 넘치고 글자를 가림)
  const clock = t => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const josa = (w, a, b) => { const c = String(w).replace(/[^가-힣0-9]/g, '').slice(-1), k = c.charCodeAt(0) - 0xAC00; const j = k >= 0 && k < 11172 ? k % 28 > 0 : /[013678]/.test(c); return w + (j ? a : b); };
  // ---------- 상태 ----------
  let S = null; // 안내 하나: { p, a, b, legs, i, ph, pos, … }
  const U = { el: null, map: null, shown: false, mh: 0, ov: [], me: null, bus: [], rows: [], tm: 0, follow: true, fT: 0, as: null, cd: 30 };
  const cur = () => S && S.legs[S.i];
  const ls = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } };
  const lset = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} };
  const app = () => window.__hjApp && typeof window.__hjApp.bn === 'function' ? window.__hjApp : null;
  // (1210-396) 설정: 최소 안내(처음 값 · 내리기 바로 전 한 번만 말함) · 모두 안내 / 휴대폰 위로 뜨는 알림 켜기 · 끄기
  const gdAll = () => ls('bn.gd', 'min') === 'all', ntfOn = () => ls('bn.ntf', '1') !== '0';
  // 지하철 타는 곳: 역마다 지하·지상 몇 층 · 몇 번 승강장 (국가철도공단 승강장 자료 2026). 노선*|층=역,역|… · 층이 -면 지하 · '상행/하행'이 다르면 나눠 적음
  //   * 붙은 노선만 번호를 보여 줌 (상행 1 · 하행 2, 다르면 _상행/하행). 나머지 노선은 한 방향에 승강장이 여럿이라 층만
  const PLF = 'AP|-3=디지털미디어시티,인천공항2터미널|-5=공덕|-7=서울|-4=인천공항1터미널,홍대입구|-2=공항화물청사,마곡나루|2=운서,검암,계양|1=영종,청라국제도시|-3/-4=김포공항;SB*|-2=미금,판교|-5=신논현|-4=강남,양재,신사|-3=양재시민의숲,청계산입구,정자,동천,수지구청,성복,상현,광교중앙,논현|2=광교;EV|3=기흥,지석,어정,동백,초당,시청.용인대,명지대,김량장,용인중앙시장,고진,보평,둔전|4=삼가|2=전대.에버랜드|1=강남대;G1*|2=평동|-1=도산|1=녹동|-2=소태,남광주,농성,쌍촌,상무,김대중컨벤션센터,공항,송정공원,광주송정|-3=학동증심사입구,금남로5가,양동시장,돌고개,화정,운천|-4=문화전당,금남로4가;I1*|2=귤현,계양|-2=송도달빛축제공원,검단호수공원,신검단중앙,아라,국제업무지구,지식정보단지,동춘,선학,인천터미널,부평시장,부평구청,갈산,작전,임학,박촌,센트럴파크,인천대입구,테크노파크,캠퍼스타운,동막,원인재,신연수|-3=예술회관,경인교대입구,계산,문학경기장|-4=인천시청,간석오거리,부평삼거리,동수,부평;I2*|1=운연|3=검단오류,검바위,왕길,인천대공원|-2=남동구청,만수,석천사거리,서부여성회관,석남,가정중앙시장,아시아드경기장,검단사거리|-3=모래내시장,인천시청,석바위시장,시민공원,주안,주안국가산단,가재울,인천가좌,가정,서해구청,독정,완정,마전|4=검암;1|2=제물포,도화,주안,동암,백운,부개,부천,소사,오류동,신길,대방,덕정,지행,서정리,오산,서동탄,당정,도원,금천구청,독산,남영,외대앞,신이문,월계,녹천,방학,도봉,도봉산,망월사,가능,녹양,양주,덕계,온양온천,배방,아산,쌍용|1=간석,부평,송내,중동,역곡,온수,개봉,구일,구로,신도림,영등포,소요산,봉명,천안,두정,직산,성환,평택지제,송탄,진위,오산대,세마,병점,세류,수원,화서,성균관대,의왕,군포,금정,명학,안양,관악,석수,신창,창동,동인천,인천,연천,전곡,청산,가산디지털단지,노량진,용산,회기,석계,광운대|3=동두천중앙,보산,동두천,평택,회룡,의정부|-2=광명,청량리,서울,신설동,동묘앞,동대문,종로5가,종로3가,종각,시청,제기동;3*|-2=주엽,삼송,원당,대곡,마두,정발산,대화,녹번,불광,연신내,구파발,매봉,양재,잠원,신사,압구정,금호,수서|-3=화정,경복궁,독립문,무악재,홍제,경찰병원,일원,대청,남부터미널,교대,고속터미널,약수,동대입구,을지로3가|3=백석|-1=원흥|-4=종로3가,안국,오금,가락시장,대치,도곡,충무로|2=지축|-5=학여울|4=옥수;4*|-2=선바위,범계,인덕원,정부과천청사,과천,대공원,경마공원,혜화,한성대입구,성신여대입구,길음,미아사거리,미아,수유,쌍문,총신대입구,이촌,신용산,삼각지,숙대입구,서울|1=오이도,한대앞,금정|2=정왕,능길,초지,고잔,중앙,상록수,반월,대야미,수리산,노원|3=안산,창동,상계,불암산,동작|4=산본|-3=평촌,동대문역사문화공원,남태령,사당,충무로|-4=동대문,회현,명동;SU|1=청량리,한대앞,안산,능길,오이도,송도,왕십리|-1=사리,정자,수내,수서|2=중앙,고잔,초지,정왕,어천,야목,원인재,남동인더스파크,호구포,월곶,달월,죽전|-2=인천,신포,인하대,숭의,고색,오목천,이매,가천대,영통,미금,오리,야탑,서현,태평,망포,모란,청명|3=연수,인천논현,소래포구|-3=복정,상갈,보정,선릉,기흥,구성,매교,매탄권선|-4=한티,수원,서울숲,수원시청,신갈|-5=강남구청,선정릉,압구정로데오,대모산입구|-6=구룡,도곡|-4/-5=개포동;GC|2=김유정,강촌,백양리,굴봉산,중랑,갈매|1=상봉,춘천,가평,상천,청평,대성리,마석,천마산,평내호평,사릉,퇴계원,회기,청량리,별내,망우,광운대|3=금곡,신내,남춘천;GJ|1=대곡,행신,강매,한국항공대,수색,디지털미디어시티,도심,덕소,양정,도농,양원,망우,상봉,회기,청량리,왕십리,금릉,운정,야당,일산,백마,원덕,신원,응봉,옥수,한남,서빙고,이촌,용산|2=능곡,파주,양수,운길산,팔당,중랑,월롱,탄현,곡산,용문,양평,오빈,아신,국수|-1=홍대입구,풍산|-2=서강대,공덕,구리|3=금촌;GG|-4=판교,이매|2=여주,경기광주,곤지암,이천,부발,세종대왕릉|3=삼동|-1=초월|1=신둔도예촌;SH|-2=부천종합운동장,곡산,원종,김포공항,능곡,대곡,백마,풍산,일산;2|-3=신정네거리,도림천,충정로,역삼,시청|-2=양천구청,아현,이대,신촌,홍대입구,합정,당산,영등포구청,문래,신도림,신림,봉천,서울대입구,낙성대,사당,방배,서초,교대,강남,선릉,삼성,종합운동장,잠실새내,잠실,왕십리,상왕십리,신당,동대문역사문화공원,을지로4가,을지로3가,을지로입구,신설동|2=대림,구로디지털단지,신대방,잠실나루,강변,구의,건대입구,성수,뚝섬,한양대,용답|-1=용두|1=신답|-5/=까치산;5*|-4=청구,광화문,서대문,애오개,여의도,개화산,마천,강동|-5=을지로4가,충정로,종로3가,마포,영등포구청,까치산,여의나루,양평,왕십리,행당,동대문역사문화공원|-4/-5=신길|-3=신정,오목교,김포공항,공덕,송정,올림픽공원,길동,천호,광나루,아차산,군자,장한평,답십리,마장,거여,강일,하남검단산|-6=영등포시장|-2=우장산,마곡,목동,화곡,발산,개롱,오금,방이,둔촌동,고덕,명일,굽은다리,미사,하남풍산,하남시청,방화,상일동|-8=신금호;6*|-3=신내,상월곡,효창공원앞,대흥,상수,월드컵경기장,응암,보문,동묘앞,버티고개,공덕,광흥창,마포구청,디지털미디어시티,월곡,안암,신당,약수|-4=구산,불광,역촌,석계,고려대,삼각지,합정,청구,화랑대,태릉입구,창신,한강진|-6=독바위|-2=봉화산,새절,망원,증산,돌곶이|-5=연신내,이태원,녹사평;7*|-2=산곡,부천종합운동장,삼산체육관,부천시청,춘의,굴포천,상동,신중동,까치울,천왕,철산,대림,보라매,신풍,온수|-5=석남,남구로|-3=부평구청,장승배기,고속터미널,논현,강남구청,어린이대공원,중화,하계,노원,중곡,남성,내방,반포,학동,건대입구,군자,중계,마들,신대방삼거리,상봉,먹골,상도,광명사거리,수락산|2=도봉산|-6=숭실대입구|-4=총신대입구,용마산,태릉입구,가산디지털단지,면목,공릉,사가정,청담|3=자양|1=장암;8*|-2=장자호수공원,동구릉,구리,다산,별내,복정,장지,문정,송파,석촌,천호,수진,암사,암사역사공원,남위례,신흥|-3=가락시장,잠실,몽촌토성,강동구청,단대오거리,남한산성입구,모란|-4=산성;9*|-2=마곡나루,신방화,봉은사,삼성중앙,삼전,석촌고분,석촌,송파나루,한성백제,둔촌오륜,중앙보훈병원,신반포,흑석,노들,노량진,여의도,염창,등촌,가양,양천향교|-4=공항시장,신논현|-3/-4=김포공항|-3=선정릉,사평,올림픽공원,구반포,동작,샛강,국회의사당,당산,선유도,신목동,증미|-5=언주,고속터미널|1=개화|-4/_/=종합운동장;UI|2=범골,회룡,발곡,경전철의정부,의정부시청,흥선,의정부중앙,동오,새말,경기도청북부청사,효자,곤제,어룡,송산,탑석'; let plfM = null;
  function platform(s) {
    const n = String(s.lanes[0] || '').replace(/^수도권\s*/, ''), K = /광주/.test(n) ? 'G1' : /인천\s*1호선/.test(n) ? 'I1' : /인천\s*2호선/.test(n) ? 'I2' : /신분당/.test(n) ? 'SB' : /수인|분당/.test(n) ? 'SU' : /경의|중앙/.test(n) ? 'GJ' : /공항/.test(n) ? 'AP' : /서해/.test(n) ? 'SH' : /경춘/.test(n) ? 'GC' : /경강/.test(n) ? 'GG' : /에버|용인/.test(n) ? 'EV' : /의정부/.test(n) ? 'UI' : (/^([1-9])호선/.exec(n) || [])[1];
    if (!K) return '';
    if (!plfM) { plfM = new Map(); for (const l of PLF.split(';')) { const p = l.split('|'), k = p[0].replace('*', ''), num = p[0].endsWith('*'); for (const g of p.slice(1)) { const [f, N] = g.split('='), [fl, nb] = f.split('_'); for (const q of N.split(',')) plfM.set(k + q, { f: fl.split('/'), n: num ? (nb || '1/2').split('/') : [] }); } } }
    const o = plfM.get(K + String(s.from).replace(/\(.*\)/, '').replace(/\s/g, '').replace(/역$/, '')); if (!o) return '';
    const d = s.wg ? -1 : s.wc === 1 ? 0 : s.wc === 2 ? 1 : -1, /* (1210-600) 카카오 길은 방향 어림이라 빠른 환승 칸을 고르지 않음 */ f = o.f.length < 2 ? o.f[0] : d < 0 ? '' : o.f[d], no = d < 0 ? '' : o.n[d] || '';
    return [f ? `${+f < 0 ? '지하' : '지상'} ${Math.abs(+f)}층` : '', no ? `${no}번 승강장` : ''].filter(Boolean).join(' · ');
  }
  // (1210-394) 물어보기는 앱 창으로 (예전: 크롬 확인창). 창이 떠 있는 동안 또 누르면 안 엶
  let ynB = false;
  const yn = async (title, o) => { if (ynB) return false; ynB = true; try { return window.appAsk ? !!(await window.appAsk({ title, ...o })) : confirm(title); } finally { ynB = false; } };

  // ---------- 경로 → 구간들 ----------
  function mkLegs(p, a, b) {
    const k = kit(), st = p.steps, L = [];
    const stn = (s, end) => s.t === 1 ? k.stnName(end ? s.to : s.from) : end ? s.to : s.from;
    const brd = s => ({ q: stn(s), no: s.t === 2 ? s.ars || '' : '', ex: s.t === 1 ? s.ex || '' : '', t: s.t, ...(s.t === 1 && s.ex && s.exP ? { lat: s.exP.y, lng: s.exP.x } : { lat: s.y, lng: s.x }), slat: s.y, slng: s.x });
    const ali = s => s.t === 2 ? busOff(s) : ({ q: stn(s, 1), no: s.t === 2 ? s.qars || '' : '', ex: s.t === 1 ? s.en || '' : '', t: s.t, ...(s.t === 1 && s.en && s.enP ? { lat: s.enP.y, lng: s.enP.x } : { lat: s.qy, lng: s.qx }), slat: s.qy, slng: s.qx });
    st.forEach((s, j) => {
      const pv = st[j - 1], nx = st[j + 1];
      if (s.t === 3) {
        const xf = !!(pv && nx && pv.t === 1 && nx.t === 1 && pv.to === nx.from);
        L.push({ k: 'walk', ws: s, xf, min: s.min, m: s.m, from: pv ? ali(pv) : a || null, to: nx ? brd(nx) : { q: b.q, lat: b.lat, lng: b.lng, dest: 1 }, last: !nx });
        return;
      }
      if (!pv && s.x) L.push({ k: 'walk', min: 1, m: 0, from: a, to: brd(s), auto: 1 }); // 첫 구간이 걷기가 아니면: 정류장까지 걷기 (이미 정류장이면 바로 넘어감)
      const sp = stopsOf(s);
      const g = { k: 'ride', s, j, t: s.t, min: s.min, color: k.stepColor(s), name: k.stepName(s) || '', board: brd(s), off: ali(s), stops: sp };
      setLine(g, sp.map(x => [x.lat, x.lng])); L.push(g);
      if (!nx) { const d = dist({ lat: s.qy, lng: s.qx }, b); if (d > 40) L.push({ k: 'walk', min: Math.max(1, Math.round(d / 67)), m: Math.round(d * 1.2), from: ali(s), to: { q: b.q, lat: b.lat, lng: b.lng, dest: 1 }, last: true, auto: 1 }); }
    });
    return L;
  }
  const busOff = s => ({ q: s.to, no: s.qars || '', ex: '', t: 2, lat: s.qy, lng: s.qx, slat: s.qy, slng: s.qx });
  function stopsOf(s) { // 타는 곳 ~ 내리는 곳 정류장(역)
    const ps = s.ps || [], pl = s.pl || [];
    return (pl.length > 1 ? pl.map((x, i) => ({ n: ps[i] || '', lat: x[0], lng: x[1], no: x[2] || '' })) : [{ n: s.from, lat: s.y, lng: s.x }, { n: s.to, lat: s.qy, lng: s.qx }]).filter(x => isFinite(x.lat) && isFinite(x.lng));
  }
  function setLine(g, pts) {
    g.line = mkLine(pts); let lo = 0;
    g.at = g.stops.map((x, i) => { if (i === g.stops.length - 1) return g.line.len; const q = proj(g.line, x, lo, 1e12) || { s: lo }; lo = Math.max(lo, q.s); return lo; });
  }
  const nm = g => g.t === 2 ? kit().busLbl(g.s, g.s.lanes[0] || '') : g.t === 1 ? kit().stepName(g.s) || g.name : g.name; /* (1210-499) 지하철은 탈 열차에 맞춰 급행이 붙고 떨어짐 */ // (1210-409) '광역9707' · '마을788'
  const nmSay = g => g.t === 2 ? g.s.lanes.slice(0, 2).map(x => kit().busLbl(g.s, x)).map(x => /\d$/.test(x) ? x + '번' : x).join(', ') : nm(g);
  const unit = g => g.t === 1 || g.t === 4 ? '역' : g.t === 7 ? '공항' : g.t > 3 ? '터미널' : '정류장';
  const isFar = g => g.k === 'ride' && g.t > 3; // (1210-473) 열차 · 고속버스 · 시외버스: 사이 역을 모르므로 '몇 개 남음' 대신 시간으로
  const rIc = g => g.t === 1 || g.t === 4 ? IC.sub : IC.bus;

  // ---------- 시작 ----------
  function start(p, a, b, o = {}) {
    const k = kit(); if (!k || !p || !b) return false;
    const bz = S && !S.fin;
    if (!o.ok && (bz || k.hjOn())) { yn(!bz ? `빙구네비 안내를 끝내고 ${o.walk ? '도보' : '대중교통'} 안내를 시작할까요?` : o.walk ? '지금 안내를 끝내고 이 길을 걸어서 안내할까요?' : '지금 안내를 끝내고 이 경로로 바꿀까요?').then(y => { if (y) start(p, a, b, { ...o, ok: 1 }); }); return false; }
    if (k.hjOn()) k.hjEnd();
    if (S) stop(true);
    const sh = x => x && x.q ? { ...x, q: k.adShort(x.q) } : x; a = sh(a); b = sh(b); // (1210-427) 안내 화면·말에는 시·도·구를 뺀 짧은 주소로
    S = { p, a, b, legs: [], i: 0, ph: 'walk', walk: !!o.walk, sig: o.walk ? '' : k.sig(p), pos: null, v: 0, posT: 0, t0: Date.now(), said: {}, op: new Set(), ban: null, fin: false };
    S.legs = o.walk ? [{ k: 'walk', min: 1, m: 0, from: a, to: { q: b.q, lat: b.lat, lng: b.lng, dest: 1 }, last: true, px: o.px }] : mkLegs(p, a, b);
    if (!S.legs.length) { S = null; return false; }
    U.mq = U.mA = U.tq = U.dl = U.hd = U.ht = null; U.mT = 0;
    S.vo = ls('bn.vo', '1') === '1';
    go(0, true); gpsOn(); show(); lanes(); doors();
    return true;
  }
  function walk(a, b, x) { // x: [도보] 탭에서 고른 길 (있으면 그 길 그대로, 벗어나서 다시 찾을 때부터 새로 받음)
    const t = { q: b.q, lat: +b.lat, lng: +b.lng };
    return start({ steps: [] }, a && isFinite(+a.lat) ? { q: a.q, lat: +a.lat, lng: +a.lng, me: a.me } : null, t, { walk: true, px: x && x.pts && x.pts.length > 1 ? x : null });
  }
  // 버스가 실제로 다니는 길 모양 (1210-411: 카카오 자동차 길 · 지하철은 역을 이은 선 그대로 · ODsay 조회 안 함)
  async function lanes() {
    const s0 = S, rides = S.legs.filter(g => g.k === 'ride' && (g.t === 1 || g.t === 2)); if (!rides.length) return;
    try {
      const G = await kit().laneGeo(S.p.steps.some(s => s.oq) ? '' : S.p.mo || '', S.p); /* (1210-449) 내리는 곳을 바꿨으면 원래 경로의 길 모양을 쓰지 않음 */ if (S !== s0 || !G || G.length !== rides.length) return;
      rides.forEach((g, i) => { if (G[i].length > 2) setLine(g, G[i]); }); if (cur().k === 'ride') cur().lo = null;
      drawMap();
    } catch {}
  }
  function doors() { // 내리는 문 (지하철 내리는 역)
    const s0 = S; S.legs.forEach((g, i) => {
      if (g.k !== 'ride' || g.t !== 1) return; kit().subDoor(g.s.eid, g.s).then(v => { if (S === s0 && v) { g.door = v; paint(); } }, () => {});
      const n = S.legs.slice(i + 1).find(x => x.k === 'ride'); if (n && n.t === 1 && n.board.q === g.off.q) return; // 같은 역에서 지하철로 갈아탐: 빠른 환승
      const w = S.legs[i + 1]; kit().subOut(g.s, w && w.k === 'walk' ? w.to : null).then(v => { if (S !== s0 || !v) return; if (typeof v === 'string') g.qo = v; else if (v.out) { g.qo = v.out; g.qoEx = v.ex; } else if (v.all) g.qoA = v.all; paint(); }, () => {}); // (1210-444) 빠른 하차: 나갈 출구와 가까운 문 · (1210-454) 출구를 모르면 걸어갈 곳에서 가까운 출구, 그것도 모르면 출구 묶음마다
    });
  }
  function stop(quiet) {
    if (!S) return;
    nfX(); gpsOff(); S = null; clearInterval(U.tm); U.tm = 0; lset('bn.res', null); asClose(); wake(); // (1210-413) gpsOff가 S.w를 보고 끄므로 먼저 · (1210-430) 이 설명이 줄 가운데 있어 뒤가 실행되지 않던 것 고침: 끝낸 안내가 다시 열면 또 나오고, 두 번째 안내부터 1초 시계가 안 돌았음
    if (window.navKit && !quiet) navKit.say('', true);
    if (app()) app().bn({ on: false });
    band(); if (!quiet) { hide(); relist(true); }
  }
  // 구간 i로
  function go(i, first) {
    if (!S) return;
    while (S.legs[i] && S.legs[i].xf) i++; // 같은 역 환승 걷기는 다음 열차 기다리기와 같이 보여 줌
    const g = S.legs[i];
    if (!g) { fin(); return; }
    S.i = i; S.ph = g.k === 'walk' ? 'walk' : 'wait'; S.pre = false; /* (1210-595) 내리기 전 표시를 풀어야 걷는 동안 다음 버스를 45초마다 받음 */ S.legT = Date.now(); S.ban = null; S.slow = 0; S.fast = 0; S.miss = false; S.ask = null;
    Object.assign(g, { sw: null, swH: null, swT: 0, atT: 0, ow: 0, noAsk: false, prog: 0, lo: null, dn: false, near: 1e9, onAt: 0, said: {}, exA: 0, outd: 0, nt: 0, ntk: '', skip: 0, wt: Date.now(), auto: 0, nb: 0, hz: null, hv: null, hs: null, hm: null });
    U.follow = true;
    if (g.k === 'walk') { g.rt = null; g.arr = false; loadWalk(g); if (S.pos && dist(S.pos, g.to) < 15) { arrive(); return; } }
    else { arrivals(true); if (!first) sayBoard(g); }
    save(); drawMap(); paint(); scrollCur(); if (!first) gpsRate();
  }
  // 도착 알림 (10m 앞에서): '○○ 정류장에 도착했어요' + 다음에 할 일까지 한 문장으로 (말이 겹쳐 끊기지 않게). 그 뒤 6초는 다른 안내말을 안 함
  const stnTx = p => `${p.q}${p.ex ? ` ${String(p.ex).replace(/번.*$/, '')}번 출구` : p.t === 2 && !/정류장$/.test(p.q) ? ' 정류장' : ''}`;
  const exN = n => String(n).replace(/번.*$/, ''); // 출구 번호만
  // 지하철에서 내려 아직 역을 나가는 중인가 (나가면 tkWalk가 outd를 켬 → 그때부터 다음에 갈 곳의 번호)
  const pOut = g => !!(g.k === 'walk' && !g.xf && g.from && g.from.ex && !g.outd);
  const rideTx = g => g.t === 1 ? `${g.s.nx ? `${kit().stnName(g.s.nx)} 방면 ` : ''}${josa(nmSay(g), '을', '를')} 타세요` : `${josa(nmSay(g), '을', '를')} 타세요`;
  const ARR = 10; // 도착 몇 m 앞에서 끝낼지
  function sayBoard(g) { S.hold = Date.now() + 6000; alertBig(`${nmSay(g)} 타세요`, `${g.board.q}${g.board.no ? ` (${g.board.no})` : ''} 도착`, `${stnTx(g.board)}에 도착했어요. ${rideTx(g)}`, 1); }
  function arrive() { const g = cur(); if (!g) return; g.dn = true; if (S.i >= S.legs.length - 1) fin(); else { const t = Date.now(); go(S.i + 1); if (!g.bk) nfGo(t); } }
  function board(at0) { const g = cur(); if (!g || g.k !== 'ride' || S.ph === 'on') return; S.ph = 'on'; g.auto = at0 ? Date.now() : 0; g.nb = 0; g.onAt = g.lt = at0 || Date.now(); g.lp = g.prog = 0; if (g.t === 1 && kit().subOn) kit().subOn(g.s, g.onAt); g.leftMin = kit().taRide(g.s); g.lv = null; g.lvT = 0; g.tr = isFar(g) && kit().ttOn ? kit().ttOn(g.s, g.onAt) : null; g.sch = null; g.cpK = null; g.cpT = 0; g.endT = 0; schGo(g); S.slow = 0; S.legT = Date.now(); U.follow = true; swGo(g); const n = g.stops.length - 1;
    if (at0) alertBig(`${g.off.q}에서 내려요`, '열차 시각이 지나서 탄 것으로 했어요', `열차 시각이 지나서 탄 것으로 안내할게요. ${g.off.q}까지 ${n}개 역이에요. 아직 안 타셨으면 화면에서 눌러 주세요`, 1);
    else if (isFar(g)) alertBig(`${g.off.q}에서 내려요`, g.tr ? `${clock(g.tr.a)} 도착` : `약 ${minTxt(g.min)}`, g.tr ? `${g.off.q}에 ${clock(g.tr.a).replace(':', '시 ')}분에 도착해요` : `${g.off.q}까지 약 ${minTxt(g.min)} 걸려요`, 0);
    else alertBig(`${g.off.q}에서 내려요`, `${n}개 ${unit(g)} · ${minTxt(g.leftMin)}`, `${g.off.q}까지 ${n}${g.t === 1 ? '개 역' : '개 정류장'}이에요`, 0);
    gpsRate(); save(); drawMap(); paint(); scrollCur(); }
  // [아직 안 탔어요] · 앞 단계로: 타기 전으로 되돌리고 그다음 열차부터 다시 기다림
  function unboard(v) { const g = cur(); if (!g || g.k !== 'ride' || S.ph !== 'on') return; S.ph = 'wait'; S.pre = false; S.ban = null; S.slow = S.fast = 0;
    Object.assign(g, { skip: g.auto ? g.nt + 60000 : Date.now(), nt: 0, ntk: '', auto: 0, nb: 0, prog: 0, lp: 0, onAt: 0, est: false, snap: null, said: {}, near: 1e9, leftN: null, leftMin: null, sch: null, cpK: null, cpT: 0, endT: 0 });
    U.follow = true; arrivals(true); if (v) alertBig(`${nmSay(g)} 타세요`, '다음 열차를 기다릴게요', '다음 열차를 기다릴게요', 0); gpsRate(); save(); drawMap(); paint(); scrollCur(); }
  // (1210-406) 땅속 지하철: 지나는 역마다 시간표로 그 열차가 각 역을 떠나는 시각 → 위치·남은 시간 어림 (시간표가 없는 노선은 지금처럼 걸린 시간으로)
  function schGo(g) {
    const k = kit(); if (!g || g.t !== 1 || !k.subSch || !k.taOk(g.s)) return;
    const tk = g.onAt, h = g.nt && Math.abs(g.nt - tk) < 180000 ? g.nt : tk;
    k.subSch(g.s, h).then(a => { if (S && cur() === g && S.ph === 'on' && g.onAt === tk && a && a.length === g.stops.length) { g.sch = a; paint(); } }).catch(() => {});
  }
  // (1210-407) 흐린 위치(와이파이·기지국)로 지금 역: 한 역이 분명할 때만 (그 역까지 < 앞뒤 역 간격의 30% · 정확도 < 간격의 절반 · 다른 역보다 확실히 가까움). 역 사이처럼 애매하면 null
  function cpStn(g, p) {
    const st = g.stops, n = st.length; if (n < 2) return null;
    const d = st.map(x => dist(p, x)); let k = 0; for (let i = 1; i < n; i++) if (d[i] < d[k]) k = i;
    const gap = Math.min(k > 0 ? g.at[k] - g.at[k - 1] : 1e9, k < n - 1 ? g.at[k + 1] - g.at[k] : 1e9), d2 = Math.min(...d.filter((_, i) => i !== k));
    return gap < 1e8 && d[k] <= gap * 0.3 && (p.acc || 0) <= gap * 0.5 && d2 - d[k] >= gap * 0.4 ? k : null;
  }
  // 두 번 연속 같은 역이면 씀: 타는 역에 그대로 있으면 못 탄 것 · 내리는 역이면 내림 · 시간표와 2역 넘게 어긋나면 그 역에서 다시 맞춤
  //   (1210-413) 마지막 역은 시간표상 마지막 두 역 안쪽이거나, 두 위치가 30초 넘게 떨어져 있을 때만 내림 (지나가는 중에 잘못 내림 처리 안 되게)
  function cpUse(g, k, now, span) {
    const last = g.stops.length - 1, t0 = g.sch && g.sch[0] != null ? g.sch[0] : g.onAt;
    if (k === 0) {
      if (now - t0 < 90000) return false;
      if (g.auto) { unboard(true); return true; } // 저절로 탄 것으로 했는데 열차가 떠나고도 역에 있음 → 다음 열차
      schReset(g, 0, now); return false; // [탔어요]를 눌렀는데 아직 역: 지금부터 오는 열차로
    }
    let sk = 0; for (let i = 1; i <= last; i++) if (g.at[i] <= g.prog + 25) sk = i;
    if (k === last) { if (sk >= last - 2 || span > 30000) { alight(); return true; } return false; }
    if (Math.abs(sk - k) >= 2) schReset(g, k, now);
    return false;
  }
  function schReset(g, k, now) {
    g.prog = g.lp = g.at[k]; g.lt = now; g.sch = null; if (k < g.stops.length - 2) { delete g.said.a1; delete g.said.a2; } // 앞서 나간 '내리세요'는 다시
    const kk = kit(), tk = g.onAt; if (!kk.subSch || !kk.taOk(g.s)) return;
    kk.subSch(g.s, now, k).then(a => { if (S && cur() === g && S.ph === 'on' && g.onAt === tk && a && a.length === g.stops.length) { g.sch = a; paint(); } }).catch(() => {});
  }
  // 지하에서 위치 없이 시간표만으로 끝에 닿았을 때 내린 것으로 할지: 갈아타기(땅속)·마지막이면 바로 · 밖으로 나가는 곳이면 위치·[내렸어요]를 기다림 (10분 지나면 내린 것으로)
  function subOut(g, now) {
    const n = S.legs[S.i + 1]; if (!n || n.xf) return true;
    if (!g.endT) g.endT = now;
    return now - g.endT > 600000;
  }
  // 시간표 시각들 사이에서 지금 자리 (m). 모르면 null
  function schProg(g, now) {
    const a = g.sch; if (!a) return null; let p = null, q = null;
    for (let i = 0; i < a.length; i++) { if (a[i] == null) continue; if (a[i] <= now) p = i; else { q = i; break; } }
    if (p == null) return q != null ? 0 : null;
    if (q == null) return p === a.length - 1 ? g.line.len : null;
    return g.at[p] + (g.at[q] - g.at[p]) * (now - a[p]) / Math.max(1, a[q] - a[p]);
  }
  // 땅속이라 위치가 없을 때 지하철 타기: 내가 탈 수 있는 첫 열차의 시각(실시간 · 시간표)을 따라가다가 그 시각이 지나면 탄 것으로 봄
  function trainTk(g) {
    if (g.t !== 1 || !kit().taOk(g.s)) return false; const now = Date.now(), pv = S.legs[S.i - 1];
    const need = !pv ? 20000 : pv.xf ? Math.max(45000, (pv.min || 0) * 42000) : pv.k === 'ride' ? 45000 : 90000; // 승강장까지 걷는 시간: 그전에 떠나는 열차는 못 탐
    const at = Math.max(g.wt + need, g.skip), a = (kit().subPick && kit().subPick(g.s, at)) || shows(g).find(x => x.k !== 'est' && x.t - (g.t === 2 && kit().taEarly ? kit().taEarly(x) : 0) >= at); // (1210-499) 내릴 역에 먼저 닿는 열차
    if (a && (!g.nt || now < g.nt - 120000 || (g.ntk === 'tt' && a.k === 'real' && now < g.nt) || Math.abs(a.t - g.nt) < 90000 || (a.k === 'real' && a.t > g.nt && a.t - g.nt < 180000 && now < g.nt + 40000))) { g.nt = a.t; g.ntk = a.k; } /* (1210-602) 실시간이 열차를 3분 안으로 늦추면 따라감 (2분 늦을 때 79초 일찍 탄 것으로 했음) */
    if (!g.nt || now < g.nt + 40000) return false;
    const d = S.pos ? dist(S.pos, { lat: g.board.slat, lng: g.board.slng }) : 0;
    const far = S.pos && d > 500 && S.posT > g.wt - 60000, miss = () => { g.skip = g.nt + 60000; g.nt = 0; return false; };
    if (gpsOk()) return now > g.nt + 70000 && (far || S.v < 2) ? miss() : false; // 위치가 아직 역에 멈춰 있으면 그 열차는 안 탄 것 → 다음 열차
    if (S.pos && now - S.posT < 30000) return false; if (far || (S.pos && S.posT > g.nt + 60000)) return miss(); // 역에서 멀리 있었거나 열차가 떠난 뒤에도 역에 있었으면 안 탄 것
    board(g.nt + 30000); return true;
  }
  // 내리는 곳 10m 앞: 이 구간을 끝내고 바로 다음 안내로
  function alight() {
    const g = cur(); if (!g || g.k !== 'ride') return; g.dn = true; S.aliT = Date.now(); S.aliP = { lat: g.off.slat, lng: g.off.slng };
    const at0 = `${g.off.q}${g.t === 2 && !/정류장$/.test(g.off.q) ? ' 정류장' : ''}에 도착했어요.`, last = S.i >= S.legs.length - 1;
    if (last) { fin(at0); return; }
    let j = S.i + 1; while (S.legs[j] && S.legs[j].xf) { S.legs[j].dn = true; j++; } const n = S.legs[j], dr = g.door ? ` 내리는 문은 ${g.door}이에요.` : '';
    go(j, true); nfGo(S ? S.aliT : 0); if (!n || !S || S.fin || S.i !== j) return; S.hold = Date.now() + 7000;
    const ex = pOut(n) ? `${exN(n.from.ex)}번 출구로 나가` : '', to = n.k === 'walk' ? n.to.dest ? '목적지' : stnTx(n.to) : '';
    if (n.k === 'walk') alertBig('도착했어요 · 내리세요', `${ex ? ex + '서 ' : ''}${to}까지 걸어가요`, `${at0}${dr} 내려서 ${ex ? ex + '세요. ' : ''}${to}까지 걸어가세요`, 2);
    else alertBig('도착했어요 · 내리세요', `${nmSay(n)} 환승`, `${at0}${dr} 내려서 ${rideTx(n)}`, 2);
  }
  function fin(pre) {
    S.fin = true; lset('bn.res', null); S.ph = 'fin'; S.ban = null; S.i = S.legs.length - 1; S.legs.forEach(g => { g.dn = true; });
    alertBig('도착했어요', S.b.q, pre ? `${pre} 안내를 마칠게요` : `목적지 ${S.b.q}에 도착했어요. 안내를 마칠게요`, 1); lset('bn.res', null);
    gpsOff(); if (app()) app().bn({ on: false }); wake(); /* (1210-594) 도착하면 화면 켜짐도 바로 풂 */
    paint(); band(); relist(true); if (U.map && U.shown) drawMap(); else rotSync();
  }
  function back1() { // 앞 단계로 (너무 일찍 넘어갔을 때)
    if (!S) return; let i = S.i - 1; if (S.ph === 'on') { unboard(); return; }
    while (i > 0 && S.legs[i].xf) i--; if (i < 0) return;
    const on = S.legs[i].k === 'ride', f0 = S.fin; S.fin = false; S.legs.forEach((g, n) => { if (n >= i) g.dn = false; }); go(i, true); if (f0) gpsOn(); /* (1210-594) 도착 뒤 앞 단계로 돌아가면 위치를 다시 받음 */ if (on) { S.ph = 'on'; cur().onAt = Date.now(); cur().lt = Date.now(); } paint();
  }
  // ---------- 도보 경로 ----------
  async function loadWalk(g) {
    const s0 = S, wq = g.wq = (g.wq || 0) + 1, me = S.pos, f = g.from, /* (1210-595) wq: 다시 찾을 때마다 번호 · 늦게 온 옛 위치 기준 길이 새 길을 덮지 않게 */ near = me && (!f || f.me || f.lat == null || dist(me, f) < (S.i || S.walk ? 400 : 1500)), a = near || !f || f.lat == null ? me : f;
    if (!a) { g.wait = true; paint(); return; } // 위치가 오면 다시
    g.wait = false; g.far = !near && !!me; g.rt = { st: 'load' }; g.arr0 = Date.now();
    try {
      const px = g.px; g.px = null; const L = px && (a === f || proj(mkLine(px.pts), a).off < 60) ? [px] : await kit().walk({ q: '내 위치', lat: a.lat, lng: a.lng }, { q: g.to.q, lat: g.to.lat, lng: g.to.lng }), x = L[0];
      if (S !== s0 || !x || g.wq !== wq) return;
      g.rt = { st: 'ok', line: mkLine(x.pts), steps: x.steps, min: x.min, m: x.m, P: x.pts, near: x.near || null, a0: { lat: a.lat, lng: a.lng } }; /* near: 목적지까지 걷는 길이 없어 바로 옆 길까지 안내 { m 목적지까지 남는 거리, q 주소 } */ const C = [0]; for (let i = 1; i < x.pts.length; i++) C.push(C[i - 1] + dist({ lat: x.pts[i - 1][0], lng: x.pts[i - 1][1] }, { lat: x.pts[i][0], lng: x.pts[i][1] }));
      g.rt.steps = x.steps.map(q => ({ ...q, s: C[q.i] || 0 })); g.pd = null; g.in = false; g.offN = 0; g.said = {};
    } catch (e) { if (S !== s0 || g.wq !== wq) return; g.rt = { st: 'err', err: e.message || '도보 경로를 못 받았어요', t: Date.now() }; }
    if (g.wq !== wq) return;
    if (cur() === g) { drawMap(); if (S.pos) tick(); else paint(); }
  }
  // ---------- 위치 ----------
  function gpsOn() {
    if (app()) { gpsRate(); } else if (navigator.geolocation && S.w == null) S.w = navigator.geolocation.watchPosition(q => onPos({ lat: q.coords.latitude, lng: q.coords.longitude, acc: q.coords.accuracy || 0, v: q.coords.speed, hd: q.coords.heading }), e => { if (e.code === 1) kit().toast('위치 권한을 켜야 안내할 수 있어요'); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
    if (!U.tm) U.tm = setInterval(beat, 1000); wake();
  }
  function gpsOff() { if (S && S.w != null) { navigator.geolocation.clearWatch(S.w); S.w = null; } }
  // 앱: 정류장에서 기다릴 때는 위치를 5초마다만 (배터리) · 알림창 글도 같이
  function gpsRate() { if (!app() || !S || S.fin) return; const [t, s] = status(); S.ntf = t + s; app().bn({ on: true, iv: S.ph === 'wait' ? 4000 : 1000, t, s }); }
  function onPos(p) {
    if (!S || S.fin || !isFinite(p.lat) || !isFinite(p.lng)) return;
    const now = Date.now(), o = S.pos;
    S.cp = { lat: p.lat, lng: p.lng, acc: p.acc || 0, t: now }; // (1210-407) 흐린 위치도 지하철 '어느 역' 판단에는 씀
    if (o && p.acc > 80 && now - S.posT < 20000) return; // 흐린 위치는 20초까지 안 받음
    let v = p.v != null && p.v >= 0 && isFinite(p.v) ? p.v : null;
    if (v == null && o && now - S.posT > 700) v = Math.min(45, dist(o, p) / ((now - S.posT) / 1000));
    if (v != null) S.v = S.posT ? S.v * 0.4 + v * 0.6 : v;
    S.pos = p; S.dtP = o ? Math.min(30, (now - S.posT) / 1000) : 0; S.posT = now; S.fresh = true;
    const g = cur(); if (g && g.k === 'walk' && (g.wait || !g.rt)) loadWalk(g);
    tick();
  }
  const gpsOk = () => S.pos && Date.now() - S.posT < 15000 && !(S.pos.acc > 80);
  function beat() { // 1초마다 (화면이 가려지면 휴대폰이 늦춤 → 앱이 보내 주는 위치·심장박동이 대신함)
    if (!S || S.fin) return;
    const now = Date.now(); if (!S.fresh || now - (S.tk || 0) > 4000) tick();
    if (S.ph === 'wait') { if (U.cd > 0) U.cd--; if (U.cd <= 0) arrivals(); } else if (S.pre) { if (now - (S.arrT || 0) > 30000) arrivals(); } else if (S.ph === 'walk' && now - (S.arrT || 0) > 45000) { S.arrT = now; preNext(); } // 걷는 동안에도 다음에 탈 차 도착정보
    { const o = odOn(); if (o && now - (S.oldT || 0) > 40000) { S.oldT = now; o.legs.slice(o.i).filter(x => x.k === 'ride' && kit().taOk(x.s)).forEach((x, i) => kit().taFetch(x.s, !i).catch(() => {})); } } // 원래 경로의 도착 시각도 새로
    if (U.shown && !document.hidden) { cdPaint(); }
    if (now - (S.savT || 0) > 30000) save();
  }
  function tick() {
    if (!S || S.fin) return;
    S.tk = Date.now(); const g = cur(), fr = S.fresh; S.fresh = false;
    if (g.k === 'walk') { tkWalk(g, fr); if (S && !S.fin && cur() === g) { hurry(g); nfSee(g); } } else if (S.ph === 'wait') tkWait(g, fr); else tkRide(g, fr);
    if (S && !S.fin) { meDraw(); paint(); { const q = cur(), p = smPos(q); if (p && q.t !== 2) kit().subMe(p); } if (app()) { const [t, s] = status(); if (t + s !== S.ntf) gpsRate(); } }
  }
  // 노선도에 찍을 내 자리: 타는 중에 위치가 안 오면(땅속) 걸린 시간으로 어림한 자리
  const smPos = g => S.ph === 'on' && g === cur() && (g.est || !gpsOk()) ? { ...at(g.line, g.prog || 0), est: true } : S.pos || (g.board ? { lat: g.board.slat, lng: g.board.slng } : null);
  const smOk = b => (b.slat > 36.7 && b.slat < 38.2 && b.slng > 126.3 && b.slng < 128) || dist({ lat: b.slat, lng: b.slng }, { lat: 35.16, lng: 126.85 }) < 45000; // 노선도가 있는 곳: 수도권 · 광주
  const smBtn = (i, t) => `<button type="button" data-bn="smap" data-i="${i}">${IC.line}${t}</button>`;
  function tkWalk(g, fr) {
    const p = S.pos; if (!p) return;
    if (missChk(fr)) return;
    const end = dist(p, g.to), r = g.rt; g.left = end; g.nx = null;
    if (pOut(g)) { const d = dist(p, g.from), o = !(p.acc > 40); if (o && d < 30) g.exA = 1; if ((o && ((g.exA && d > 35) || end < 25)) || Date.now() - S.legT > 300000) g.outd = 1; }
    if (r && r.st === 'ok' && r.line.P.length > 1) {
      let q = g.in && g.pd != null ? proj(r.line, p, g.pd - 40, g.pd + 150) : null; const w = proj(r.line, p);
      if (!q || q.off > Math.max(25, Math.min(p.acc || 0, 40))) q = w;
      if (!g.in && q.off <= 25) g.in = true;
      if (fr) { g.pd = q.s; g.offN = q.off > Math.max(50, (p.acc || 0) * 1.5) && g.in ? (g.offN || 0) + 1 : 0; }
      g.snap = q.off <= Math.max(g.snap ? 35 : 20, Math.min(p.acc || 0, 35)) ? q : null; g.off = q.off;
      g.left = Math.max(0, r.line.len - q.s) + (g.in ? 0 : q.off);
      const n = r.steps.find(x => x.s > q.s + 4); if (n) g.nx = { g: n.g, m: Math.max(0, n.s - q.s), i: r.steps.indexOf(n) };
      if (g.offN >= 3 && Date.now() - (g.arr0 || 0) > 20000) { say('길을 벗어나서 다시 찾을게요'); g.from = null; loadWalk(g); return; }
      if (g.in && g.nx && g.nx.g !== '도착' && Date.now() > (S.hold || 0)) { const V = g.said, key = g.nx.i, t = String(g.nx.g).replace(/\s*·\s*/g, ', ').replace(/\s*이동$/, '').trim();
        if (g.nx.m <= 12) { if (!V['n' + key]) { V['n' + key] = V['f' + key] = 1; say(`잠시 후 ${t}`); } } else if (g.nx.m <= 45 && !V['f' + key]) { V['f' + key] = 1; say(`${mSay(g.nx.m)} 앞 ${t}`); } }
    } else if (r && r.st === 'err' && Date.now() - r.t > 60000) loadWalk(g);
    g.near = Math.min(g.near, g.to.slat ? Math.min(end, dist(p, { lat: g.to.slat, lng: g.to.slng })) : end);
    const ok = !(p.acc > 60), nt = S.legs[S.i + 1];
    if (ok && !g.said.e && g.left <= 45 && g.left > ARR + 8 && Date.now() > (S.hold || 0)) { g.said.e = 1; const w = r && r.near ? '안내가 끝나는 곳' : g.to.dest ? '목적지' : stnTx(g.to); say(`${mSay(g.left)} 앞이 ${josa(w, '이에요', '예요')}`); }
    // 10m 앞이면 도착. 위치 오차로 10m 안에 못 들어와도: 30m 안에서 12초 멈춰 있으면 도착 · 지하철역 앞(60m)에서 위치가 30초 끊기면 들어간 것
    if (ok && (end <= ARR || (g.in && r && r.st === 'ok' && g.left <= ARR))) { if (r && r.near && end > 40) kit().toast(`안내할 수 있는 길은 여기까지예요 · 목적지까지 약 ${mTxt(end)}`); arrive(); return; }
    if (ok && Math.min(end, g.left) < 30 && S.v < 0.6) { g.stT = g.stT || Date.now(); if (Date.now() - g.stT > 12000) { arrive(); return; } } else if (fr) g.stT = 0;
    if (nt && nt.t === 1 && g.near < 60 && Date.now() - S.posT > 30000) { arrive(); return; }
    // 정류장 가까이 왔다가 버스 길을 따라 빨리 가면: 이미 탄 것
    const n = S.legs[S.i + 1]; if (n && n.k === 'ride' && g.near < 150 && fr && fastOn(n)) { go(S.i + 1, true); board(); cur().prog = S.fq; }
  }
  function fastOn(g) { // 정류장을 떠나 노선을 따라 차 속도로 가는 중인가
    const p = S.pos; if (!gpsOk()) return false; const q = proj(g.line, p, 0, 4000);
    if (q && q.off < (g.t === 1 ? 150 : 60) && q.s > (g.t === 1 ? 300 : 110) && S.v > 4) S.fast = (S.fast || 0) + 1; else if (S.v < 2 || (q && q.off > 120)) S.fast = 0;
    if (S.fast >= 3 || (S.fast >= 1 && q && q.s > 450)) { S.fq = q.s; S.fast = 0; return true; } return false;
  }
  // ---------- 다른 버스를 탄 것 같으면 물어보기 ([이 버스로 바꾸기]를 안 눌렀을 때) ----------
  //   기다리는 동안 이 정류장에 오는 모든 버스의 예상 시각을 적어 둠 → 정류장을 떠난 때에 온 버스가 고른 버스가 아니고,
  //   그 버스의 지금 자리가 나와 같이 움직이면 "51번 타셨나요?". 확실하지 않으면 안 물어봄
  const noSay = n => /\d$/.test(n) ? n + '번' : n;
  function swLog(g) {
    const n = Date.now(); if (g.t !== 2 || !S.pos || g.left > 200 || n - (g.swT || 0) < 30000 || !kit().taOk(g.s)) return; g.swT = n; const s0 = S, k = kit();
    (async () => { g.stp = g.stp || await k.stopOf(g.s); const L = await k.stArr(g.stp); if (S !== s0) return; const t = Date.now(); g.swH = [...(g.swH || []), ...L.flatMap(r => { const a = r.arr && r.arr[0]; return a && a.k !== 'est' ? [{ r, no: r.no, t: a.t, at: t }] : []; })].filter(x => t - x.at < 480000); })().catch(() => {});
  }
  function swGo(g, off) { if (g.t !== 2 || g.noAsk || S.ask) return; const now = Date.now(); if (g.sw && !(off && !g.sw.off)) return; g.sw = { dep: !off && g.atT && now - g.atT < 180000 ? g.atT : g.sw ? g.sw.dep : g.atT || now, n: 0, nx: now + (off ? 0 : 20000), off: !!off }; }
  function swTick(g) { const w = g.sw; if (w && !w.done && !w.busy && Date.now() >= w.nx && gpsOk()) { w.busy = true; const s0 = S; swRun(g, w, s0).catch(() => {}).then(() => { w.busy = false; w.nx = Date.now() + 30000; if (++w.n >= 4) w.done = true; }); } }
  async function swRun(g, w, s0) {
    const k = kit(), mine = new Set(g.s.lanes.map(k.gjNo)), B = {}; for (const x of g.swH || []) { const d = Math.abs(x.t - w.dep); if (!B[x.no] || d < B[x.no].d) B[x.no] = { ...x, d }; }
    const A = Object.values(B), M = A.filter(x => mine.has(k.gjNo(x.no))).sort((a, b) => a.d - b.d)[0], C = A.filter(x => !mine.has(k.gjNo(x.no)) && x.d < 150000).sort((a, b) => a.d - b.d).slice(0, 4);
    const nr = async x => { try { const L = (await k.posOf(x.r, g.s)).filter(b => b.di == null || (b.di >= -1 && b.di <= 8)); return L.length ? Math.min(...L.map(b => dist(b, S.pos))) : null; } catch { return null; } };
    const [dm, ...D] = await Promise.all([M ? nr(M) : null, ...C.map(nr)]), ok = () => S === s0 && cur() === g && !S.ask && !g.noAsk && !S.miss; if (!ok()) return;
    C.forEach((x, i) => { x.m = D[i]; }); let c = C.filter(x => x.m != null && x.m < 600).sort((a, b) => a.m - b.m)[0];
    // 떠난 때에 고른 버스가 올 시각이었으면(100초 안쪽) 그 버스를 탄 것으로 봄 · 다만 그 버스가 아직 뒤에 있으면 아님
    if (!w.off && M && M.d <= 100000 && !(dm != null && dm > 900 && c)) { w.done = true; return; }
    if (!c && dm != null && dm < 600 && w.n >= 1) { w.done = true; return; } if (c && !M && dm != null && dm < 600) return;
    if (!c && w.n >= 1 && C.length === 1 && C[0].m == null && (!M || M.d > 180000)) c = C[0]; // 자리를 못 받는 버스: 시각만으로 (그때 온 버스가 하나뿐일 때)
    const co = c && g.coN && g.coN.has(k.gjNo(c.no)) && (g.coR || []).find(x => k.gjNo(x.r.no) === k.gjNo(c.no)); // (1210-454) 같이 안내한 버스를 탔으면 묻지 않고 그 버스로
    if (co) { w.done = true; g.noAsk = true; swap(g, co.r, co.min, null); if (S.ph !== 'on') board(); say(`${josa(noSay(c.no), '으로', '로')} 바꿨어요. ${g.off.q}에서 내리세요`); return; }
    if (c) { let me = null; try { me = (await k.sameBus(g.s, [c.r]))[0] || null; } catch {} if (!ok()) return; w.done = true; S.ask = { no: c.no, r: c.r, min: me ? me.min : 0, same: !!me, f: me && me.off }; const n = noSay(c.no); alertBig(`${n} 타셨나요?`, me ? me.off ? `${me.off.m}m 떨어진 ${me.off.to}에서 내려요` : '맞으면 바꿔서 안내해요' : `${g.off.q}에는 안 가는 버스예요`, me ? `${josa(n, '을', '를')} 타셨나요? 맞으면 화면에서 눌러 주세요` : `${josa(n, '을', '를')} 타신 것 같아요. 이 버스는 ${g.off.q}에 안 가요. 다시 찾기를 눌러 주세요`, 1); S.ban = null; paint(); return; }
    if (w.off && w.n >= 1 && ((dm != null && dm > 1000) || dist(S.pos, { lat: g.off.slat, lng: g.off.slng }) > g.near + 500)) { w.done = true; S.ask = { off: true }; alertBig('다른 길로 가고 있어요', '', '다른 길로 가고 있어요. 다른 버스를 타셨으면 다시 찾기를 눌러 주세요', 1); S.ban = null; paint(); }
  }
  function askDo(y) { // [맞아요] · [아니요] · [다시 찾기]
    const q = S && S.ask, g = S && cur(); if (!q) return; S.ask = null; if (!y) { g.noAsk = true; paint(); return; } if (!q.same) { refind(); return; }
    g.noAsk = true; swap(g, q.r, q.min, q.f); if (S.ph !== 'on') board(); say(`${josa(noSay(q.no), '으로', '로')} 바꿨어요. ${g.off.q}에서 내리세요`);
  }
  function tkWait(g, fr) {
    if (missChk(fr)) return;
    g.left = S.pos ? dist(S.pos, { lat: g.board.slat, lng: g.board.slng }) : 0;
    if (isFar(g)) { // 열차 · 고속버스: 역 · 터미널에 있다가 빨리 멀어지면 탄 것
      if (!fr || !gpsOk()) return; const now = Date.now(); if (g.left < 400) g.nrT = now;
      g.fw = g.nrT && now - g.nrT < 1800000 && g.left > 800 && S.v > 12 ? (g.fw || 0) + 1 : 0; if (g.fw >= 5) board(); return;
    }
    swLog(g);
    if (fr && g.left < 60) g.atT = Date.now();
    if (fr && fastOn(g)) { board(); cur().prog = S.fq; return; }
    if (trainTk(g)) return;
    if (fr && g.t === 2 && g.atT && gpsOk()) { if (S.v > 5 && g.left > 250 && proj(g.line, S.pos).off > 120) g.ow = (g.ow || 0) + 1; else if (S.v < 2) g.ow = 0; if (g.ow >= 5) swGo(g, true); } // 기다리다가 다른 쪽으로 차를 타고 감
    swTick(g); coSoon(g);
    const a = first(g); if (a && a.k === 'real' && !a.old) { const m = (a.t - Date.now()) / 60000, key = Math.round(a.t / 300000), cq = 'c' + (a.no || '') + (a.bid ? '@' + a.bid : '') + '_'; if (m <= 1.6 && m > -1 && ![key - 1, key, key + 1].some(z => g.said[cq + z])) { g.said[cq + key] = 1; /* (1210-601) 버스 번호 · 차량마다 따로 (51번 뒤 3분 안에 오는 52번 알림이 빠졌음) */ const n = g.t === 2 ? (/\d$/.test(a.no || '') ? a.no + '번' : a.no || nmSay(g)) : '열차'; alertBig(`${n} 곧 도착`, g.t === 2 ? '앞문으로 탈 준비를 하세요' : `${g.board.q} ${nmSay(g)}`, `${josa(n, '이', '가')} 곧 도착해요`, 1); } }
  }
  // (1210-473) 열차 · 고속버스: 길 모양과 사이 역을 모르므로 내릴 역까지 곧은 거리로 (위치가 안 오면 걸리는 시간으로)
  function tkFar(g, fr) {
    const now = Date.now(), L = g.line.len, ok = gpsOk(), d = ok ? dist(S.pos, { lat: g.off.slat, lng: g.off.slng }) : 1e9, V = g.said;
    if (ok) { g.prog = Math.max(0, Math.min(L, L - d)); g.lp = g.prog; g.lt = now; g.ld = d; g.est = false; }
    else { g.prog = Math.min(L, (g.lp || 0) + (now - (g.lt || g.onAt)) / 1000 * L / Math.max(60, g.min * 60)); g.est = true; }
    g.snap = null; g.nxI = 1; g.leftN = 1; if (g.tr && kit().ttLive && now - (g.lvT || 0) > 60000) { g.lvT = now; kit().ttLive(g.s, g.tr).then(x => { if (x) g.lv = x; }).catch(() => {}); } /* (1210-476) 고속버스: 길 막힘까지 넣은 실제 도착 예정 */ const fa = g.lv && !g.lv.dn ? g.lv.a : g.tr ? g.tr.a : 0;
    g.leftMin = fa > now ? Math.max(0.3, (fa - now) / 60000) : Math.max(0.3, g.min * (1 - g.prog / Math.max(1, L))); // (1210-474) 탄 차의 시간표 도착 시각까지
    if (!V.a1 && L - g.prog < Math.min(L * 0.3, g.t === 4 ? 6000 : 3000)) { V.a1 = now; S.pre = true; alertBig(`곧 ${josa(g.off.q, '이에요', '예요')}`, '내릴 준비를 하세요', `잠시 후 ${josa(g.off.q, '이에요', '예요')}. 내릴 준비를 하세요`, 2, true); preNext(); }
    if (!ok) { if (g.prog >= L - ARR && (g.ld == null || g.ld < 20000)) alight(); return; } // 땅속 역(수서 등)
    if (!fr) return; if (V.a1 && d < 400 && S.v < 2.2) S.slow += S.dtP > 5 ? 1 : S.dtP || 1; /* (1210-602) GPS가 끊긴 동안은 멈춘 시간으로 안 셈 */ else if (S.v > 4) S.slow = 0;
    if (S.slow >= 20) alight();
  }
  function tkRide(g, fr) {
    if (isFar(g)) { tkFar(g, fr); return; }
    const now = Date.now(), p = S.pos, L = g.line, last = g.stops.length - 1, spd = L.len / Math.max(60, (g.t === 1 ? kit().taRide(g.s) : g.min) * 60); // 평균 m/s
    let gps = false, q = null; const ok = gpsOk();
    if (ok) { q = proj(L, p, g.prog - 200, g.prog + Math.max(500, (now - (g.lt || now)) / 1000 * 40)); const w = proj(L, p); if (!q || (q.off > 120 && w.off < 60 && w.s > g.prog)) q = w; gps = q && q.off < (g.t === 1 ? 200 : 120); }
    if (gps) { g.prog = Math.max(g.prog - 30, q.s); g.lp = g.prog; g.lt = now; g.snap = q.off < 60 ? q : null; g.est = false; }
    else if (g.t !== 2) {
      if (g.t === 1 && S.cp && S.cp.t !== g.cpT && now - S.cp.t < 20000) { // (1210-407) 흐린 위치: 두 번 연속 같은 역일 때만
        g.cpT = S.cp.t; const k = cpStn(g, S.cp);
        if (k == null || g.cpK !== k) { g.cpK = k; g.cpT0 = S.cp.t; } else if (cpUse(g, k, now, S.cp.t - (g.cpT0 || S.cp.t))) return;
      }
      const sq = g.t === 1 ? schProg(g, now) : null; g.prog = Math.max(g.prog, Math.min(L.len, sq != null ? sq : (g.lp || 0) + (now - (g.lt || g.onAt)) / 1000 * spd)); g.snap = null; g.est = true; } // 지하(위치 없음): 역마다 시간표로(1210-406) · 없으면 걸리는 시간으로
    else g.snap = null;
    if (g.auto && ok && fr) { // 저절로 탄 것으로 한 뒤 위치가 다시 잡힘: 길을 따라 달리면 맞음 · 아직 역에 멈춰 있으면 안 탄 것
      if (gps && q.s > 300 && S.v > 4) g.auto = 0;
      else if (dist(p, { lat: g.board.slat, lng: g.board.slng }) < 200 && S.v < 1.5 && now - g.onAt > 60000) { if (++g.nb >= 3) { unboard(true); return; } } else g.nb = 0;
    }
    const end = { lat: g.off.slat, lng: g.off.slng }, d = ok ? dist(p, end) : 1e9; g.near = Math.min(g.near, d);
    let nx = g.at.findIndex((s, i) => i > 0 && s > g.prog + 25); if (nx < 0) nx = last; g.nxI = nx; g.leftN = last - nx + 1;
    const sl = g.est && g.sch && g.sch[last]; g.leftMin = Math.max(0.3, sl ? (sl - now) / 60000 : kit().taRide(g.s) * (1 - g.prog / Math.max(1, L.len)));
    if (g.leftN <= 1 && d > 900 && !gps && g.t === 2) g.leftN = 2;
    const gap = L.len - g.at[last - 1], V = g.said, u = unit(g), mn = !gdAll(), // (1210-396) 최소 안내: 내릴 곳 바로 전 정류장(역)을 30m 지난 곳에서 한 번만
      one = g.auto && now - g.auto < 12000 ? false : last <= 1 ? g.prog > (mn ? 30 : 40) || (mn && gps ? false : now - g.onAt > 8000) : g.prog >= g.at[last - 1] + (mn ? Math.min(30, gap * 0.5) : g.t === 1 ? gap * -0.12 : -5);
    const by = !gps && g.t === 2 && ok; // 노선을 벗어나 달리는 버스: 내릴 곳까지 직선 거리로
    if (!V.a1 && (by ? d < 700 : one)) { V.a1 = now; S.pre = true; alertBig(`다음 ${u}에서 내리세요`, g.off.q, `다음 ${u}에서 내리세요. ${josa(g.off.q, '이에요', '예요')}`, 2, true); preNext(); }
    else if (V.a1 && !V.a2 && now - V.a1 > 5000 && (by ? d < 200 : g.prog >= L.len - (g.t === 1 ? Math.min(gap * 0.4, 900) : 150))) { V.a2 = now; alertBig(`이번 ${u}에서 내리세요`, g.off.q + (g.door ? ` · 내리는 문 ${g.door}` : ''), `이번 ${u}에서 내리세요. ${g.off.q}${g.door ? `, 내리는 문은 ${g.door}이에요` : ''}`, 2); }
    // 내리는 곳 10m 앞: 끝내고 다음으로 (위치는 1초마다라 빨리 달릴 땐 1초 갈 거리만큼 먼저 봄) · 지하(위치 없음)는 걸리는 시간이 다 되면
    if (gps && fr ? g.prog > L.len * 0.5 && (L.len - g.prog <= ARR + Math.min(10, S.v * 0.8) || d <= ARR) : !gps && g.t !== 2 && g.prog >= L.len - ARR && (g.t !== 1 || subOut(g, now))) { alight(); return; }
    if (g.t === 1 && V.a2 && ok && !gps && d < 1500 && now - V.a2 > 20000) { alight(); return; } // (1210-407) '이번 역' 뒤 위치가 노선 밖 내릴 역 근처 = 역 밖으로 나옴
    if (!ok || !fr) return;
    if (g.t === 2 && !V.a2) { const w = proj(L, p); if (S.v > 5 && w.off > 300) g.ow = (g.ow || 0) + 1; else if (w.off < 120) g.ow = 0; if (g.ow >= 6) swGo(g, true); swTick(g); }
    const lim = g.t === 1 ? 250 : 55, dt = S.dtP > 5 ? 1 : S.dtP || 1; /* (1210-602) GPS가 5초 넘게 끊겼으면 1초만 (12초 한 번에 하차되던 것) */
    if (V.a2 && S.v < 2.2 && (d < lim || (q && q.off > 25 && d < 160))) S.slow += dt; else if (S.v > 4) S.slow = 0;
    if (S.slow >= (g.t === 1 ? 20 : 10)) { alight(); return; }
    if (V.a2 && !S.miss && g.near < 130 && d > 220 && S.v > 5) missed(g.off.q, u);
  }
  function missed(q, u) { S.miss = true; alertBig(`${u}을 지났어요`.replace('정류장을', '정류장을'), `${q}에서 내려야 했어요`, `내릴 ${u}을 지났어요. 다시 찾기를 눌러 주세요`, 2); paint(); }
  function missChk(fr) { // 내린 줄 알고 넘어갔는데 다시 차 속도로 멀어지면
    if (!fr || !S.aliT || S.miss || Date.now() - S.aliT > 180000 || !gpsOk()) return false;
    if (S.v > 6 && dist(S.pos, S.aliP) > 220 && dist(S.pos, S.aliP) < 3000) { S.mf = (S.mf || 0) + 1; const n = cur(); if (n && n.k === 'ride' && (n.t > 3 || proj(n.line, S.pos).off < 60)) return false; if (S.mf >= 3) { S.mf = 0; S.aliT = 0; const g = S.legs.slice(0, S.i).reverse().find(x => x.k === 'ride'); missed(g ? g.off.q : '내릴 곳', g ? unit(g) : '정류장'); } } else S.mf = 0;
    return false;
  }
  async function refind() { // [여기서 다시 찾기]: 지금 자리 → 도착지 대중교통을 새로 (추천 경로로 이어서)
    if (!S || !S.pos || S.rf) return; const s0 = S, a = { q: '내 위치', lat: S.pos.lat, lng: S.pos.lng, me: true }; S.rf = true; paint();
    try {
      const r = await kit().bus(a, S.b); if (S !== s0) return; const b = S.b;
      if (r.near) { stop(true); walk(a, b); return; }
      const p = await kit().busBest(r.paths); if (S !== s0) return; const w = S.pos; stop(true); start(p, a, b); if (S) onPos(w);
    } catch (e) { if (S === s0) { S.rf = false; kit().toast(e.message || '다시 찾지 못했어요'); paint(); } }
  }
  // (1210-507) [현위치에서 새로 탐색]: 물어보고 안내를 끝낸 뒤, 지금 자리에서 목적지까지 찾은 경로 목록을 보여 줌
  //   땅속 환승역처럼 위치가 안 잡히면: 타고 있으면 지금 지나는 곳 · 기다리면 그 역(정류장) · 갈아타러 걸으면 방금 내린 곳에서 (안내를 끝내기 전에 알아 둠)
  const hereP = () => { if (gpsOk()) return { lat: S.pos.lat, lng: S.pos.lng }; const g = cur(); if (!g) return null; if (g.k === 'ride') { if (S.ph === 'on') { const p = g.line ? smPos(g) : null; return p && isFinite(p.lat) ? { lat: p.lat, lng: p.lng } : null; } return g.board && isFinite(g.board.slat) ? { lat: g.board.slat, lng: g.board.slng, q: g.board.q || g.s.from } : null; } const f = g.from; return S.i && f && isFinite(f.lat) && f.lat != null ? { lat: f.lat, lng: f.lng, q: f.q } : null; };
  const askRe = () => { const s0 = S; return yn('현재 안내를 종료하시겠습니까?', { text: '종료하면 지금 위치에서\n목적지까지 새로 찾아 드려요.', yes: '종료하고 찾기', no: '계속 안내' }).then(y => { if (y && S === s0 && S) { const p = hereP(); window.BusNav.end(true); relist(true); return p || true; } return y; }); };
  async function reHere() { if (!S) return; const b = { q: S.b.q, lat: S.b.lat, lng: S.b.lng }, m = S.walk ? 'walk' : 'bus'; let p = null; if (S.fin) window.BusNav.end(true); else { p = await askRe(); if (!p) return; } kit().here(b, m, p); }
  // ---------- (1210-508) 더 빠른 길 알림 ----------
  //   내림 · 도착(누르거나 저절로)마다 지금 자리에서 카카오로 다시 찾아, 그때 지금 길로 가는 것보다 5분 넘게 먼저 도착하는 길이 있으면 물어봄 (조건은 app.js fsFind). 없으면 아무 말 안 함
  const nfKey = p => p.steps.filter(s => s.t !== 3).map(s => [s.t, (s.lanes || [])[0], s.from, s.to].join('/')).join('>');
  function nfRem(t) { // 남은 길
    const g = cur(), pv = S.legs[S.i - 1], o = { steps: [], at0: t, hr: 0, lead: 0, sub: !!(pv && pv.k === 'ride' && pv.t !== 2 || pv && pv.xf), far: !!(pv && pv.k === 'ride' && pv.t > 3) };
    if (g.k === 'ride') { o.hr = 1; if (pv && pv.xf) { o.lead = pv.min || 0; o.at0 = t + o.lead * 60000; } if (g.t === 1) o.sub = true; }
    S.legs.slice(S.i).forEach(x => o.steps.push(x.k === 'ride' ? x.s : { t: 3, min: x.rt && x.rt.st === 'ok' && x.rt.min > 0 ? x.rt.min : x.min || 1, m: x.m || 0, lanes: [] })); return o;
  }
  // 처음 정류장 · 역까지 걷는 동안: 고른 경로에서 타려던 차(떠날 때 걸어서 닿을 수 있던 첫 차)를 지켜봄 S.fv { t, k, n }. 거기 도착했을 때는 이 차를 놓쳤을 때만 다른 길을 찾음 (예상보다 늦어졌어도 고른 길이므로 안 물어봄)
  const nfHad = () => S.legs.slice(0, S.i).some(x => x.k === 'ride'); // 벌써 한 번이라도 탔는지
  function nfSee(g) {
    if (S.walk || g.xf || nfHad()) return; const n = S.legs.slice(S.i + 1).find(x => x.k === 'ride'); if (!n) return; const V = S.fv;
    if (!V) { const r = S.t0 + (g.min || 0) * 60000, far = n.t > 2, x = far ? { t: kit().ttNext(n.s, r), k: 'tt', n: '' } : huPick(n, huPool(n, r + Math.max(60000, (g.min || 0) * 6000) - 20000)); if (x && x.t && x.k !== 'est') S.fv = { t: x.t, k: x.k, n: x.n }; return; }
    if (n.t > 2) return; const nr = n.t === 1 ? 100000 : 240000, x = huPool(n, V.t - nr).filter(x => x.k !== 'est' && x.n === V.n && Math.abs(x.t - V.t) < nr).sort((p, q) => Math.abs(p.t - V.t) - Math.abs(q.t - V.t))[0]; if (x) { V.t = x.t; V.k = x.k; } // 도착정보가 바뀌어도 같은 차
  }
  async function nfGo(t) {
    const k = kit(); if (!S || S.walk || S.fin || !k.fast || Date.now() - S.t0 < 60000 || S.nfI === S.i && Date.now() - S.nfT < 60000) return; const g = cur(), a0 = hereP() || (g.from && g.from.lat != null ? g.from : null);
    if (!a0 || !S.legs.slice(S.i).some(x => x.k === 'ride') || dist(a0, S.b) < 800) { nfX(); return; } const ms = !nfHad(); if (ms && !(S.fv && S.fv.t < (t || Date.now()) - 15000)) { nfX(); return; } S.nfI = S.i; S.nfT = Date.now();
    const s0 = S, i0 = S.i, R = nfRem(t || Date.now()), live = () => S === s0 && S.i === i0 && S.ph !== 'on' && !S.fin && !S.miss; R.no = p => !!(s0.nfN && s0.nfN.has(nfKey(p)));
    const a = a0.q ? { q: a0.q, lat: a0.lat, lng: a0.lng } : { q: '내 위치', lat: a0.lat, lng: a0.lng, me: true }; let r = null; try { r = await k.fast(a, { q: S.b.q, lat: S.b.lat, lng: S.b.lng }, R, live); } catch {}
    if (!live()) return; nfX(); if (r) { r.at = t; r.ms = ms ? R.steps.find(s => s.t !== 3).t === 2 ? '버스' : '열차' : ''; nfShow(r, a); }
  }
  function nfX() { const n = U.nf; if (!n || !n.el) { U.nf = null; return; } U.nf = null; clearInterval(n.T); n.el.classList.remove('on'); setTimeout(() => { n.el.remove(); kit().histSync(); }, 180); if (S) paint(); }
  function nfRow(L) { // 탈 것 이름표: 7호선 → 103번
    const k = kit(); return L.map(s => { const no = (s.lanes || [])[0] || '', t = s.t === 2 ? k.busLbl(s, no) : s.t === 1 ? k.stepName(s) : k.stepName(s) || no, c = s.t === 2 ? k.busC(s, no) : k.stepColor(s); return `<em style="background:${c};color:${k.inkOn(c)}">${esc(s.t === 2 && /\d$/.test(t) ? t + '번' : t)}</em>`; }).join('→');
  }
  function nfAt(p, s) { // 타는 곳: 방면 · 층 · 승강장 (역 안에서 승강장이 바뀌면 알려 줌)
    const k = kit(); if (s.t > 3) return '<span class="f">타는 곳은 역 전광판에서 확인하세요</span>'; if (s.t !== 1) return '';
    const x = [s.nx ? `${k.stnName(s.nx)} 방면` : '', platform(s)].filter(Boolean).join(' · '); return x || p.mv ? `<span class="f">${p.mv ? '<b class="nf-mv">타는 곳이 달라요</b> ' : ''}${esc(x)}</span>` : '';
  }
  function nfShow(r, a) { // r.L: 새 길 하나나 둘 (점수가 거의 같을 때) · 눌러서 고른 길로 바꿈
    const s0 = S, el = document.createElement('div'), k = kit(); let X = [], sel = null; const ev = () => { X = r.L.map(o => ({ p: o.p, v: o.ev() })).filter(x => x.v.ok); if (!X.some(x => x.p === sel)) sel = X.length ? X[0].p : null; return X.length; }; if (!ev()) return;
    const n = U.nf = { el, g: 0, n: 0, cut: r.cut, T: 0 }, up = () => { n.g = Math.max(...X.map(x => x.v.g)); n.n = X.length; };
    const ti = () => r.cut ? `지금 길은 차가 끊겼어요<br>갈 수 있는 경로를 ${n.n > 1 ? '2개 ' : ''}찾았습니다` : n.n > 1 ? '더 먼저 도착하는<br>경로를 2개 찾았습니다' : `${n.g}분 먼저 도착하는<br>경로를 찾았습니다`;
    const df = v => [v.dt > 0 ? `환승 ${v.dt}번 늘어남` : v.dt < 0 ? `환승 ${-v.dt}번 줄어듦` : '환승 같음', v.dw > 0 ? `도보 ${v.dw}분 늘어남` : v.dw < 0 ? `도보 ${-v.dw}분 줄어듦` : '도보 같음'].join(' · ');
    const one = ({ p, v }, i) => `<button type="button" class="c${p === sel ? ' n' : ''}" data-nf="${r.L.findIndex(o => o.p === p)}" aria-pressed="${p === sel}"><span class="h">새 경로${n.n > 1 ? ' ' + (i + 1) : ''}${n.n > 1 && !r.cut ? ` · ${v.g}분 먼저` : ''}<b>${v.e.est ? '약 ' : ''}${clock(v.t)} 도착</b></span><span class="r">${nfRow(p.steps.filter(s => s.t !== 3))}</span><span class="f">${esc(v.f.t === 1 ? k.stnName(v.f.from) : v.f.from)}에서 ${v.k === 'pos' ? '약 ' : ''}${clock(v.dep)}에 타요</span>${nfAt(p, v.f)}<span class="f d">${df(v)}</span></button>`;
    const body = () => `${r.ms && !r.cut ? `<div class="nf-ms">타려던 ${r.ms}를 놓쳤어요</div>` : ''}<div class="ask-tt">${ti()}</div><div class="nf-t">${X.map(one).join('')}<div class="c"><span class="h">지금 경로<b>${r.cut ? '운행 종료' : (r.est ? '약 ' : '') + clock(r.t0) + ' 도착'}</b></span><span class="r">${nfRow(r.N)}</span></div></div>`;
    up(); el.className = 'ask-bg nf'; el.innerHTML = `<div class="ask-card" role="dialog" aria-modal="true"><div class="nf-b">${body()}</div><div class="ask-bt"><button type="button" class="no">기존 경로대로 안내</button><button type="button" class="yes">바꾸어서 안내</button></div></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on')); const B = el.querySelector('.nf-b'), dr = () => set(B, body());
    el.addEventListener('click', e => {
      if (U.nf !== n) return; const c = e.target.closest('[data-nf]'); if (c) { sel = r.L[+c.dataset.nf].p; dr(); return; }
      if (e.target === el || e.target.closest('.no')) { if (S === s0) { S.nfN = S.nfN || new Set(); r.L.forEach(o => S.nfN.add(nfKey(o.p))); } nfX(); return; }
      if (!e.target.closest('.yes')) return; nfX(); if (S !== s0 || !sel) return; const b = S.b, w = gpsOk() ? S.pos : null, N = S.nfN, g0 = cur(), pv = S.legs[S.i - 1], sn = q => k.stnName(q || '').replace(/역$/, ''), st = g0.k === 'ride' ? g0.t === 1 ? g0.board.q : '' : pv && pv.k === 'ride' && pv.t === 1 ? pv.off.q : ''; stop(true); start(sel, a, b, { ok: 1 });
      if (S) { S.old = r.cut ? null : s0; S.oldT = Date.now(); const [w0, r1] = S.legs; /* 벌써 그 역에 있으면 '역까지 걷기' 없이 바로 열차 기다리기 */ if (st && w0.k === 'walk' && r1 && r1.k === 'ride' && r1.t === 1 && sn(r1.board.q) === sn(st)) { w0.xf = true; w0.dn = true; w0.min = Math.max(1, (w0.min || 1) - Math.round((Date.now() - r.at) / 60000)); go(1, true); } S.nfN = N; if (w) onPos(w); const c = cur(); say(`새 경로로 바꿨어요. ${sel.mv ? '타는 곳이 달라요. ' : ''}${c.k === 'ride' ? rideTx(c) : status()[0]}`, true); }
    });
    // 떠 있는 동안: 새 길의 차가 떠나 이득이 없어지면 뺌(다 없어지면 닫음) · 차에 탔으면 닫음
    n.T = setInterval(() => { if (U.nf !== n) return; if (S !== s0 || S.fin || S.miss || S.ph === 'on') { nfX(); return; } if (!ev()) { nfX(); k.toast('그 사이 차가 떠나서 지금 경로로 계속 안내할게요'); return; } up(); dr(); }, 3000);
    k.histSync(); const h = Math.max(0, (S.hold || 0) - Date.now()); // 내리라는 말이 끝난 뒤에
    setTimeout(() => { if (U.nf !== n || S !== s0) return; const w = n.n > 1 ? '경로를 2개' : '경로를'; alertBig(r.cut ? '갈 수 있는 경로를 찾았어요' : `${n.g}분 먼저 도착하는 경로`, nfKey(sel).split('>').map(x => x.split('/')[1].replace(/^수도권 /, '')).join(' → '), r.cut ? `지금 길은 차가 끊겼어요. 갈 수 있는 다른 ${w} 찾았습니다. 화면에서 골라 주세요` : `${r.ms ? `타려던 ${r.ms}를 놓쳤어요. ` : ''}${n.n > 1 ? '더 먼저' : n.g + '분 먼저'} 도착하는 ${w} 찾았습니다. 바꾸시려면 화면에서 눌러 주세요`, 1, true); S.ban = null; S.hold = Date.now() + 6000; paint(); }, h);
    paint();
  }
  // ---------- (1210-509) 원래 경로로 되돌리기 ----------
  //   더 빠른 길로 바꾼 뒤 새 길의 첫 차를 타기 전까지 [원래 경로로]. S.old = 바꾸기 직전의 안내(단계까지 그대로). 되돌린 길은 이번 안내에서 다시 안 권함
  const odOn = () => S && S.old && !S.fin && S.ph !== 'on' && !nfHad() ? S.old : null;
  const OD_FAR = 150; // 원래 타는 곳에서 이보다 떨어졌으면 돌아가는 걷기부터
  function odBack(o) { const g = o.legs[o.i], p = gpsOk() ? S.pos : null; if (!p || !g) return 0; const d = g.k === 'walk' ? dist(p, g.to) : dist(p, { lat: g.board.slat, lng: g.board.slng }); return g.k === 'walk' || d > OD_FAR ? d * 1.3 : 0; } // 지금 자리에서 걸을 m (0 = 벌써 타는 곳 · 위치 모름)
  function odEta(o) { // 지금 되돌리면 몇 시에 도착하는지 (떠난 차는 빼고)
    const m = odBack(o), n = S, g = o.legs[o.i], l0 = g.left, i0 = o.i, L = o.legs; let t = 0;
    try { if (m && g.k === 'walk') g.left = m; else if (m) o.legs = [...L.slice(0, i0), { k: 'walk', min: m / 67, left: null }, ...L.slice(i0)]; S = o; t = eta(); } finally { S = n; o.legs = L; g.left = l0; } return t;
  }
  function odGo() {
    const o = odOn(); if (!o) return; const m = odBack(o), w = gpsOk() ? S.pos : null, vo = S.vo, N = new Set([...(o.nfN || []), ...(S.nfN || []), nfKey(S.p)]), T = o.legT, g = o.legs[o.i], me = w && { q: '내 위치', lat: w.lat, lng: w.lng, me: true };
    stop(true); S = o; Object.assign(S, { w: null, pos: w, posT: w ? Date.now() : 0, v: 0, vo, nfN: N, nfT: Date.now(), aliT: 0, hold: 0, ntf: '' }); U.mq = U.mA = U.tq = U.dl = U.hd = U.ht = null; U.mT = 0;
    if (m && g.k === 'ride') S.legs.splice(S.i, 0, { k: 'walk', bk: 1, min: Math.max(1, Math.round(m / 67)), m: Math.round(m), from: me, to: g.board, auto: 1 }); else if (g.k === 'walk' && me) g.from = me;
    go(S.i, true); if (!S) return; if (!m && g.k === 'ride') S.legT = T; gpsOn(); show(); const c = cur(); say(`원래 경로로 돌아왔어요. ${c.bk ? `${stnTx(c.to)}까지 걸어가세요` : c.k === 'ride' ? rideTx(c) : status()[0]}`, true);
  }
  // ---------- 도착정보 ----------
  const first = g => { const s = shows(g); return s[0] || null; };
  const xpTg = (g, a) => g.t === 1 && a && a.xp != null ? (a.xp ? '급행' : g.s.xp ? '일반' : '') : ''; // (1210-469) 오는 열차가 급행인지 (급행 경로면 일반도)
  function shows(g) { const k = kit(), rec = k.ta.arr.get(k.taSK(g.s)); if (!rec || rec.err || k.taEnd(rec)) return []; return k.taShow(rec, Date.now(), g.t === 2 ? 0 : rec.iv || g.s.iv || 0).show; } /* (1210-594) 지난 차는 다른 화면처럼 20초까지 (전에는 20초를 두 번 빼서 40초) */ // (1210-427) 버스는 달리는 차만
  // ---------- (1210-506) 걷는 동안: 서두르면 탈 수 있는 차 · 늦으면 탈 차 ----------
  //   여유 = 지금 걸음으로 닿고 1분(걷기의 10%) 넘게 남음 · 아슬아슬 = 30% 빨리 걸어야 탐 · 지하철은 출구에서 승강장까지 1분 반(서두르면 1분)을 더함
  //   g.hz 화면에 띄울 것 { st 'o' 여유 · 't' 아슬아슬 · 'm' 어려움, c 탈 차, d 늦으면 탈 차 } · g.hv 지켜보는 차 · g.hs 이미 말한 차
  function huOld(n) { const k = kit(), r = k && k.ta && k.ta.arr.get(k.taSK(n.s)); return !!(r && (r.stale || (r.arr || []).some(a => a.old))); } /* (1210-602) TAGO 이전 응답(차마다 old)도 */ /* (1210-601) 도착정보를 못 받아 이전 것을 쓰는 중 */
  function huPool(n, from) { // from 뒤에 오는 차 (버스는 같은 곳에 내리는 다른 버스까지)
    const k = kit(), rec = k.ta.arr.get(k.taSK(n.s)); if (!rec || rec.err || k.taEnd(rec) || Date.now() - rec.at > 240000) return [];
    const L = k.taShow(rec, from + 20000, 0).show.map(x => ({ t: x.t, k: x.k, r: x.r, n: n.t === 1 ? (x.xp ? '급행' : '') : noSay(k.busLbl(n.s, x.no || n.s.lanes[0] || '')) }));
    if (n.t === 2) coList(n).forEach(o => k.taShow({ arr: o.r.arr }, from + 20000, 0).show.forEach(x => L.push({ t: x.t, k: x.k, n: o.n })));
    return L.sort((p, q) => p.t - q.t);
  }
  const huPick = (n, L) => { let c = L[0] || null; if (c && n.t === 1) for (const a of L) if (a.r && c.r && a.t + a.r * 60000 < c.t + c.r * 60000 - 30000) c = a; return c; }; // 지하철은 내리는 역에 먼저 닿는 열차
  const huEq = (a, b) => !!(a && b && a.n === b.n && Math.abs(a.t - b.t) < 1000), hmS = t => { const d = new Date(t); return `${d.getHours()}시${d.getMinutes() ? ' ' + d.getMinutes() + '분' : ''}`; };
  const huTm = x => ((x.k === 'pos' && !x.ch) || x.k === 'est' ? '약 ' : '') + clock(x.t), huNm = (n, x) => n.t === 1 ? (x.n ? x.n + ' ' : '') + '열차' : /버스/.test(x.n) ? x.n : x.n + ' 버스';
  function hurry(g) {
    const n = S.legs[S.i + 1], now = Date.now(); g.hz = null;
    if (g.xf || !n || n.k !== 'ride' || n.t > 2 || g.left == null || g.far || !g.rt || g.rt.st !== 'ok' || !S.pos || now - S.posT > 60000 || !kit().taOk(n.s) || huOld(n)) return; /* (1210-601) 이전 정보로는 서두르기 · 놓침을 말하지 않음 */
    const sub = n.t === 1, w = g.left / pace(g) * 60000, fast = now + w * 0.77 + (sub ? 60000 : 10000), slow = now + Math.max(w + (sub ? 90000 : 60000), w * 1.1 + (sub ? 30000 : 0)), nr = sub ? 100000 : 240000; let V = g.hv;
    if (V) { const x = huPool(n, V.t - nr).filter(x => x.n === V.n && Math.abs(x.t - V.t) < nr).sort((p, q) => Math.abs(p.t - V.t) - Math.abs(q.t - V.t))[0]; if (x) { V.t = x.t; V.k = x.k; } } // 도착정보를 새로 받아 시각이 바뀌어도 같은 차
    const tg = V && V.st === 't', c = huPick(n, huPool(n, fast - (tg ? 10000 : 0))), miss = tg && !huEq(V, c) && V.t < fast - 10000;
    if (miss) { (g.hs = g.hs || []).push(V); g.hv = null; g.hm = { x: { ...V }, till: now + 20000, v: V.s1 }; }
    if (!c) { if (g.hm && now < g.hm.till) huMiss(g, n, null); return; }
    if (!huEq(g.hv, c)) { const o = (g.hs || []).find(x => x.n === c.n && Math.abs(x.t - c.t) < nr); V = g.hv = { ...c, s1: o ? o.s1 : 0, t0: 0 }; } else V = g.hv;
    const d = huPick(n, huPool(n, slow + (V.st === 't' ? 30000 : 0)).filter(x => x.t >= c.t)), st = huEq(c, d) ? 'o' : 't'; if (st !== V.st) V.t0 = now; V.st = st;
    const nx = st === 't' ? d || huPick(n, huPool(n, c.t + 1000)) : null;
    if (st === 't') { g.hm = null; g.hz = { st, c, d: nx, n };
      if (!V.s1 && now - V.t0 > 3000 && now > (S.hold || 0) && g.left > 25) { V.s1 = 1; S.hold = now + 7000; const z = huLate(n, c, nx); say(`지금 서둘러 가시면 ${hmS(c.t)} ${josa(huNm(n, c), '을', '를')} 탈 수 있어요. ${z.v}`, true); } return; }
    if (g.hm && now < g.hm.till) { huMiss(g, n, c); return; } g.hz = { st, c, n };
  }
  function huMiss(g, n, c) { const m = g.hm; g.hz = { st: 'm', c: m.x, d: c, n }; if (m.v && Date.now() > (S.hold || 0)) { m.v = 0; S.hold = Date.now() + 5000; say(`${n.t === 1 ? '이번 열차는' : '이번 버스는'} 타기 어려워요.${c ? ` 다음 ${josa(huNm(n, c), '은', '는')} ${hmS(c.t)}에 와요` : ''}`, true); } }
  function huLate(n, c, d) { // 늦으면 탈 차: { t 화면, v 말 }
    if (d) return { t: `늦으면 ${huTm(d)}${d.n !== c.n && (d.n || n.t === 1) ? ' ' + (d.n || '일반') : ''}`, v: `늦으면 ${hmS(d.t)} ${d.n !== c.n ? huNm(n, d) : n.t === 1 ? '열차' : '버스'}를 타야 해요` };
    const k = kit(), rec = k.ta.arr.get(k.taSK(n.s)) || {}, iv = k.ivOf(n.s, rec); if (n.t === 1 && rec.tt) return { t: '이 열차가 막차예요', v: '이 열차가 막차예요' };
    return iv ? { t: `늦으면 배차 ${iv}분`, v: `늦으면 다음 ${n.t === 1 ? '열차' : '버스'}까지 ${iv}분쯤 걸려요` } : { t: '다음 차는 아직 몰라요', v: '' };
  }
  const huTx = z => { const a = `${huTm(z.c)} ${huNm(z.n, z.c).replace(/ 버스$/, '')}`; return z.st === 'o' ? [a, '여유 있어요'] : z.st === 't' ? [`서두르면 ${a}`, huLate(z.n, z.c, z.d).t] : [`${huTm(z.c)} ${z.n.t === 1 ? '열차' : '버스'}는 어려워요`, z.d ? `다음 ${huTm(z.d)}${z.d.n !== z.c.n ? ' ' + (z.d.n || '일반') : ''}` : '']; };
  // ---------- (1210-454) 같은 정류장에 내리는 다른 버스: (기다릴 시간 + 타는 시간)이 탈 버스와 같거나 빠르면 같이 안내 ----------
  //   내리는 정류장이 똑같은 버스만 (몇백 m 떨어진 정류장에 서는 버스는 뺌) · 정류장 도착정보는 1분쯤마다 받고, 견주기는 그릴 때마다 · 같이 안내한 버스를 타면 묻지 않고 그 버스로
  const coKey = r => r.key || r.no;
  function coRun(g) {
    const k = kit(); if (!g || g.k !== 'ride' || g.t !== 2 || g.s.oq || !k.taOk(g.s) || g.coB || Date.now() - (g.coT || 0) < 55000) return;
    g.coB = true; g.coT = Date.now(); const s0 = S;
    (async () => {
      g.stp = g.stp || await k.stopOf(g.s); const R = await k.stArr(g.stp); if (S !== s0) return;
      const mine = new Set(g.s.lanes.map(k.gjNo)), K = g.coK || (g.coK = new Map()), nw = R.filter(r => !mine.has(k.gjNo(r.no)) && !K.has(coKey(r)));
      if (nw.length) { const Q = await k.sameBus(g.s, nw); if (S !== s0) return; nw.forEach(r => K.set(coKey(r), null)); Q.forEach(x => { if (!x.mine && !x.off) K.set(coKey(x.r), x.min); }); }
      g.coR = R.filter(r => K.get(coKey(r))).map(r => ({ r, min: K.get(coKey(r)) }));
    })().catch(() => {}).then(() => { g.coB = false; if (S === s0) { coSay(g); paint(); } });
  }
  function coList(g) { // 같이 안내할 다른 버스 (오는 순서) → [{ n, no, r, min, a, e }]
    const k = kit(); if (!g || g.t !== 2 || !g.coR || !g.coR.length || g.s.oq) return [];
    const now = Date.now(), mine = new Set(g.s.lanes.map(k.gjNo)), a = first(g), me = a ? Math.max(0, (a.t - now) / 60000) + k.taRide(g.s) : Infinity;
    return g.coR.filter(o => !mine.has(k.gjNo(o.r.no))).map(o => { const b = k.taShow({ arr: o.r.arr }, now, 0).show[0]; return b ? { n: noSay(o.r.no), no: o.r.no, r: o.r, min: o.min, a: b, e: Math.max(0, (b.t - now) / 60000) + o.min } : null; })
      .filter(o => o && o.e <= me + 0.5).sort((p, q) => p.a.t - q.a.t).slice(0, 3);
  }
  function coAll(g) { // 탈 버스 + 같이 안내할 버스 (오는 순서 · 탈 버스가 오는 차 정보가 없으면 맨 뒤)
    const k = kit(), a = first(g), me = { n: noSay(k.busLbl(g.s, (a && a.no) || g.s.lanes[0] || '')), a, me: 1 };
    return [me, ...coList(g)].sort((p, q) => (p.a ? p.a.t : 1e15) - (q.a ? q.a.t : 1e15));
  }
  const coMin = a => a.t - Date.now() < 60000 ? '곧 도착' : (a.k === 'est' || (a.k === 'pos' && !a.ch) ? '약 ' : '') + kit().taMin(a.t) + ' 뒤';
  // (1210-472) 도착정보 칸: 버스마다 한 줄 (먼저 오는 순 · 세 대까지, 나머지는 '더보기') = 버스 · 먼저 오는 차 · 같은 버스의 다음 차. C = 같은 곳에 내리는 다른 버스
  //   전에는 다른 버스까지 온 순서대로 '다음 · 그다음'이라 써서 경로 카드의 '다음'(같은 버스의 다음 차)과 뜻이 달랐음
  function busTxt(g, C) {
    const k = kit(), now = Date.now() - 20000, ab = x => (x.k === 'est' || (x.k === 'pos' && !x.ch) ? '약 ' : '') + k.taMin(x.t), nb = v => `<span class="nb">· ${v}</span>`;
    const R = [...k.busGrp(g.s).map(r => ({ n: r.no, A: r.A.filter(a => a.t >= now) })), ...C.map(o => ({ n: o.no, A: k.taShow({ arr: o.r.arr }, now + 20000, 0).show }))].filter(r => r.A.length).sort((p, q) => p.A[0].t - q.A[0].t).slice(0, C.length ? 4 : 3);
    if (!R.length) return '';
    return `<div class="bn-ar">${C.length ? '<div class="a0">같은 곳에 내려요 · 먼저 오는 버스를 타세요</div>' : ''}<div class="bg">${R.map((r, i) => { const a = r.A[0], b = r.A[1]; return `<i>${esc(r.n)}</i><span class="${i ? '' : 'f'}"><b>${a.t - Date.now() < 60000 ? '곧 도착' : ab(a)}</b>${a.left ? ' ' + nb(a.left + '정류장 전') : ''}${a.old ? ' ' + nb('잠시 전 정보') : ''}${a.cg ? ` <span class="nb cg">${esc(a.cg)}</span>` : ''}</span><small>${b ? '다음 ' + ab(b) : ''}</small>`; }).join('')}</div></div>`;
  }

  function coSay(g) { // 같이 안내할 버스가 새로 생기면 한 번 말함
    const C = coList(g); if (!C.length) return; const k = kit(), N = g.coN || (g.coN = new Set()), nw = C.filter(o => !N.has(k.gjNo(o.no))); C.forEach(o => N.add(k.gjNo(o.no))); if (!nw.length) return;
    const A = coAll(g).filter(o => o.a).slice(0, 3); say(`${A.map(o => `${o.n} ${o.a.t - Date.now() < 60000 ? '곧' : k.taMin(o.a.t) + ' 뒤'}`).join(', ')}에 와요. 같은 곳에 내리니 먼저 오는 버스를 타세요`);
  }
  function coSoon(g) { // 같이 안내한 버스도 '곧 도착'을 알림
    for (const o of coList(g)) { if (o.a.k !== 'real' || o.a.old) continue; /* (1210-594) 잠시 전 정보로는 '곧 도착'을 알리지 않음 */ const m = (o.a.t - Date.now()) / 60000, q = 'c' + o.no + '_', key = Math.round(o.a.t / 300000); if (m <= 1.6 && m > -1 && ![key - 1, key, key + 1].some(z => g.said[q + z])) { g.said[q + key] = 1; alertBig(`${o.n} 곧 도착`, '같은 곳에 내리는 버스예요 · 앞문으로 탈 준비를 하세요', `${josa(o.n, '이', '가')} 곧 도착해요. 같은 곳에 내려요`, 1); } }
  }
  function arrivals(force) {
    U.cd = 30; const g = S.pre && S.ph === 'on' ? S.legs.slice(S.i + 1).find(x => x.k === 'ride') : cur(); S.arrT = Date.now();
    if (!g || g.k !== 'ride' || !kit().taOk(g.s)) return; const s0 = S;
    kit().taFetch(g.s, !!force).then(() => { if (S === s0) paint(); }, () => {});
    if (g.t === 2) coRun(g);
    if (g.t === 2 && cur() === g) kit().busAt(g.s).then(B => { if (S === s0 && cur() === g) { g.buses = B; busDraw(); } }, () => {});
  }
  function preNext() { const g = S.legs.slice(S.i + 1).find(x => x.k === 'ride'); if (g && kit().taOk(g.s)) { kit().taFetch(g.s, true).then(() => paint(), () => {}); coRun(g); } }
  // 남은 시간 → 도착 시각
  function eta() {
    if (!S || S.fin) return 0; let t = Date.now(); const k = kit();
    { const g = cur(), w = S.legs[S.i - 1]; if (g.k === 'ride' && S.ph === 'wait' && w && w.xf) t = Math.max(t, (S.legT || 0) + (w.min || 0) * 60000); } // (1210-508) 같은 역 환승: 승강장까지 걷는 시간
    S.legs.forEach((g, i) => {
      if (i < S.i || g.dn) return;
      if (g.k === 'walk') { t += 60000 * (i === S.i && g.left != null && !g.far ? g.left / pace(g) : g.rt && g.rt.st === 'ok' ? g.rt.min : g.min); return; }
      if (i === S.i && S.ph === 'on') { t += 60000 * (g.leftMin || g.min); return; }
      const pw = S.legs[i - 1], mg = i > S.i && pw && pw.k === 'walk' && !pw.xf ? Math.max(60000, (pw.min || 0) * 6000) : 0; // (1210-506) 타는 여유
      const rec = k.ta.arr.get(k.taSK(g.s)), L = rec && !rec.err ? k.taShow(rec, t + mg, g.t === 2 ? 0 : rec.iv || g.s.iv || 0).show : [], iv = g.t === 2 ? k.busWt(g.s, rec) / 30000 : ((rec && rec.iv) || g.s.iv || 0) * 2; // (1210-507) 오는 차를 모르면 배차간격 전부
      const pk = g.t === 1 && k.subPick ? k.subPick(g.s, t + mg) : null; t = pk ? Math.max(t, pk.t) : L.length && L[0].t > t ? L[0].t : t + iv * 30000; t += 60000 * (pk && pk.r || k.taRide(g.s));
    });
    return t;
  }
  // ---------- 알림 ----------
  // must: 최소 안내에서도 알리는 것 (내리기 바로 전 한 번). 나머지는 최소 안내일 때 화면 글자로만
  function say(t, must) { if (S && S.vo && t && window.navKit && (must || gdAll())) navKit.say(t); }
  function alertBig(t, s, v, lv, must) { // lv 0 조용히 · 1 진동 · 2 크게 (내릴 때)
    if (!S) return; S.ban = { t, s, lv, at: Date.now() }; if (!must && !gdAll()) return; if (v) say(v, must);
    try { if (lv && navigator.vibrate) navigator.vibrate(lv > 1 ? [500, 200, 500, 200, 500] : [250, 120, 250]); } catch {}
    const A = app(); if (lv && A && A.bnAl && (ntfOn() || A.bnN)) A.bnAl({ t, s: s || '', lv, n: ntfOn() ? 1 : 0 }); // 알림을 끄면 진동만 (앱 6.9)
  }
  function status() { // [큰 글, 작은 글] : 안내 띠 · 알림창 · 목록 카드
    if (!S) return ['', '']; const g = cur(); if (S.fin) return ['도착했어요', S.b.q]; if (S.miss) return ['내릴 곳을 지났어요', '눌러서 다시 찾기']; if (U.nf && U.nf.el) return [U.nf.cut ? '갈 수 있는 경로가 있어요' : U.nf.n > 1 || !(U.nf.g > 0) ? '더 먼저 도착하는 경로가 있어요' : `${U.nf.g}분 먼저 도착하는 경로`, '화면에서 골라 주세요']; if (S.ask) return [S.ask.off ? '다른 길로 가고 있어요' : `${noSay(S.ask.no)} 타셨나요?`, '눌러서 답하기'];
    if (g.k === 'walk' && g.hz && g.hz.st !== 'o') return [`${g.to.q}까지 걷기`, huTx(g.hz).filter(Boolean).join(' · ')]; // (1210-506)
    if (g.k === 'walk') return [`${g.to.q}까지 걷기`, g.left != null && !g.far ? `${mTxt(g.left)} · ${minTxt(g.left / pace(g))}` : '도보 바로안내'];
    if (S.ph === 'wait' && coList(g).length) { const A = coAll(g).slice(0, 3); return [`${A.map(o => o.n).join(' · ')} 타기 · ${g.board.q}`, A.map(o => `${o.n} ${o.a ? coMin(o.a) : '정보 없음'}`).join(' · ')]; }
    if (S.ph === 'wait' && isFar(g)) { const v = farN(g); return [`${nmSay(g)} 타기 · ${g.board.q}`, v && v.c ? `${clock(v.c.t)} 출발 · ${clock(v.c.a)} 도착` : '예매한 시각에 맞춰 타세요']; }
    if (S.ph === 'wait') { const a = first(g); return [`${nmSay(g)} 타기 · ${g.board.q}`, a ? (a.t - Date.now() < 60000 ? '곧 도착' : `${kit().taMin(a.t)} 뒤 도착`) + (a.left ? ` · ${a.left}${unit(g)} 전` : '') + (a.old ? ' · 잠시 전 정보' : '') : '기다리는 중']; }
    return [`${g.off.q}에서 내리기`, isFar(g) ? `약 ${minTxt(g.leftMin || g.min)} 남음` : g.leftN != null ? `${g.leftN}개 ${unit(g)} 남음 · ${minTxt(g.leftMin || g.min)}` : `${minTxt(g.min)}`];
  }
  // ---------- 저장 · 이어 가기 (앱이 화면을 다시 불러온 경우) ----------
  function save() { if (!S || S.fin) return; S.savT = Date.now(); const g = cur(); lset('bn.res', JSON.stringify({ at: Date.now(), p: S.p, a: S.a, b: S.b, i: S.legs.slice(0, S.i).some(x => x.bk) ? S.i - 1 : S.i, ph: S.ph, w: S.walk, pr: g.prog || 0, on: g.onAt || 0, au: g.auto || 0, nt: g.nt || 0, fv: S.fv || null, no: S.nfN ? [...S.nfN] : [] })); }
  function resume() {
    if (S || !kit()) return; let o; try { o = JSON.parse(ls('bn.res', 'null')); } catch {} lset('bn.res', null);
    if (!o || !o.b || !(Date.now() - o.at < 600000) || kit().hjOn()) return;
    if (o.w) return;
    S = { p: o.p, a: o.a, b: o.b, legs: [], i: 0, ph: 'walk', walk: false, sig: kit().sig(o.p), pos: null, v: 0, posT: 0, t0: Date.now(), said: {}, op: new Set(), ban: null, fin: false, vo: ls('bn.vo', '1') === '1' };
    try { S.legs = mkLegs(o.p, o.a, o.b); for (let n = 0; n < o.i; n++) S.legs[n].dn = true; go(o.i, true); } catch { S = null; return; }
    if (o.ph === 'on' && cur().k === 'ride') { S.ph = 'on'; Object.assign(cur(), { onAt: o.on || Date.now(), prog: o.pr, lp: o.pr, lt: o.at, auto: o.au || 0, nt: o.nt || 0 }); schGo(cur()); }
    S.fv = o.fv || null; if (o.no && o.no.length) S.nfN = new Set(o.no); save(); /* (1210-601) 복원한 탑승 상태를 바로 저장 (go()가 대기로 먼저 저장해 두 번 연달아 꺼지면 탑승 · 진행거리가 사라졌음) */
    gpsOn(); lanes(); doors(); band(); kit().histSync();
  }
  // =====================================================================
  // 화면
  // =====================================================================
  const CSS = `
  #bnav { position: fixed; inset: 0; z-index: 8500; display: flex; flex-direction: column; background: var(--panel); color: var(--text); font-size: 15px; -webkit-tap-highlight-color: transparent; }
  #bnav[hidden] { display: none; }
  #bnav button { font: inherit; color: inherit; cursor: pointer; }
  .bn-top { flex: none; display: flex; align-items: center; gap: 6px; padding: calc(6px + env(safe-area-inset-top)) 8px 6px; border-bottom: 1px solid var(--line); }
  .bn-top > button { flex: none; width: 42px; height: 42px; padding: 0; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 12px; background: var(--panel2); } .bn-top svg { width: 22px; height: 22px; }
  .bn-top > button.mp { width: auto; padding: 0 10px; grid-auto-flow: column; gap: 5px; font-size: 13.5px; font-weight: 800; } .bn-top > button.on { color: #2f7bff; border-color: #2f7bff; }
  .bn-top > button.off { color: #e5484d; border-color: #e5484d; } .bn-volp { z-index: 30; } #bnav .hj-volp button { color: #10263f; } #bnav .hj-volp button.on { color: #fff; }
  .bn-top .tt { flex: 1; min-width: 0; padding-left: 4px; line-height: 1.2; } .bn-top .tt b { display: block; font-size: 18px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .bn-top .tt small { font-size: 12.5px; color: var(--muted); font-weight: 700; white-space: nowrap; }
  .bn-ban { flex: none; display: flex; align-items: center; gap: 10px; padding: 9px 14px; min-height: 58px; box-sizing: border-box; background: #14406f; color: #fff; }
  .bn-ban > i { flex: none; width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; background: rgba(255,255,255,.18); } .bn-ban > i svg { width: 25px; height: 25px; }
  .bn-ban > span { flex: 1; min-width: 0; line-height: 1.25; } .bn-ban b { display: block; font-size: 19px; font-weight: 900; word-break: keep-all; } .bn-ban small { font-size: 13.5px; font-weight: 700; opacity: .88; }
  .bn-ban button { flex: none; height: 42px; padding: 0 13px; border: 0; border-radius: 11px; background: #fff; color: #14406f !important; font-weight: 900 !important; font-size: 14.5px; }
  .bn-ban.al { background: #d9480f; animation: bnFl .55s ease-in-out 6 alternate; } .bn-ban.al b { font-size: 25px; } .bn-ban.al button { color: #a63205 !important; } .bn-ban.ok { background: #12813c; }
  .bn-od { flex: none; display: flex; align-items: center; gap: 10px; padding: 6px 8px 6px 14px; background: var(--panel2); border-bottom: 1px solid var(--line); font-size: 14px; font-weight: 700; color: var(--muted); } .bn-od[hidden] { display: none; } .bn-od span { flex: 1; min-width: 0; } .bn-od b { font-size: 17px; font-weight: 900; color: var(--text); } .bn-od button { flex: none; min-height: 40px; padding: 0 14px; border: 1px solid #2f7bff; border-radius: 12px; background: none; color: var(--text); font: inherit; font-weight: 800; white-space: nowrap; }
  .bn-hr { flex: none; display: flex; align-items: baseline; flex-wrap: wrap; gap: 1px 10px; padding: 7px 14px 8px; background: #12643a; color: #fff; font-size: 14.5px; font-weight: 700; line-height: 1.3; } .bn-hr[hidden] { display: none; } .bn-hr b { font-size: 16.5px; font-weight: 900; } .bn-hr.t { background: #c2410c; } .bn-hr.m { background: #4b5563; }
  .bn-ban.ask { background: #6b3fc4; } .bn-ban .yn { flex: none; display: flex; gap: 6px; } .bn-ban.ask button { padding: 0 11px; color: #fff !important; background: rgba(255,255,255,.2); } .bn-ban.ask button.y { background: #fff; color: #4d2a98 !important; } .bn-ban.ask b { font-size: 17.5px; }
  @keyframes bnFl { to { background: #ff7a2f; } }
  .bn-mid { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
  .bn-mw { flex: none; position: relative; height: var(--mh, 45%); background: #e9ecef; overflow: hidden; } .bn-mw.cl { height: 0 !important; } .bn-map { position: absolute; inset: 0; z-index: 0; isolation: isolate; } .bn-map.nb .bn-pn, .bn-map.nb .bn-tg { display: none; }
  .bn-loc { position: absolute; right: 12px; bottom: 28px; z-index: 5; width: 46px; height: 46px; padding: 0; border-radius: 50%; border: 1px solid #d5d9df; background: #fff; color: #444 !important; display: grid; place-items: center; box-shadow: 0 2px 8px rgba(0,0,0,.25); } .bn-loc svg { width: 25px; height: 25px; } .bn-loc.on { color: #2f7bff !important; }
  .bn-loc.bn-up { bottom: 82px; } .bn-loc.bn-up svg { width: 30px; height: 30px; } .bn-loc[hidden] { display: none; } .bn-loc.bn-up.on { color: #2f7bff !important; }
  .bn-z { position: absolute; left: 12px; bottom: 28px; z-index: 5; border-radius: 13px; overflow: hidden; border: 1px solid #d5d9df; background: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.25); } .bn-z button { display: block; width: 44px; height: 42px; padding: 0; border: 0; background: none; color: #222 !important; font-size: 21px; font-weight: 800; } .bn-z button + button { border-top: 1px solid #d5d9df; }
  .bn-ml { width: 100%; height: 100%; } .bn-mw { background: #2b332b; }
  .bn-lk { position: absolute; left: 12px; bottom: 122px; z-index: 5; width: 46px; height: 34px; padding: 0; border-radius: 12px; border: 1px solid #d5d9df; background: #fff; color: #222 !important; font-size: 13px; font-weight: 900; box-shadow: 0 2px 8px rgba(0,0,0,.25); }
  .bn-nx { position: absolute; left: 10px; top: 8px; z-index: 6; display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #1b1f24; color: #fff !important; box-shadow: 0 1px 5px rgba(0,0,0,.4); } .bn-nx[hidden] { display: none; } .bn-nx svg { width: 18px; height: 18px; } .bn-nx.f { display: flex; align-items: center; gap: 5px; width: auto; padding: 0 13px; border: 1px solid #d5d9df; border-radius: 17px; background: #fff; color: #222 !important; font-size: 13.5px; font-weight: 800; } .bn-nx.f[hidden] { display: none; }
  .bn-nb { position: absolute; left: 50px; right: 0; top: 8px; z-index: 5; display: flex; gap: 6px; padding: 0 10px 0 2px; overflow-x: auto; scrollbar-width: none; } .bn-nb[hidden], .bn-nc[hidden] { display: none; } .bn-nb::-webkit-scrollbar { display: none; } .bn-nb button { flex: none; height: 34px; padding: 0 13px; border-radius: 17px; border: 1px solid #d5d9df; background: #fff; color: #222 !important; font-size: 13.5px; font-weight: 800; box-shadow: 0 1px 5px rgba(0,0,0,.25); } .bn-nb button.on { background: #1f6feb; border-color: #1f6feb; color: #fff !important; }
  .bn-nc { position: absolute; left: 10px; right: 10px; top: 50px; z-index: 6; display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 14px; background: var(--panel); border: 1px solid var(--line); box-shadow: 0 3px 12px rgba(0,0,0,.35); } .bn-nc span { flex: 1; min-width: 0; } .bn-nc b { display: block; font-size: 16px; } .bn-nc small { display: block; font-size: 13px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bn-nc > button { flex: none; width: 40px; height: 40px; padding: 0; display: grid; place-items: center; } .bn-nc > button svg { width: 22px; height: 22px; }
  .bn-np { padding: 4px 9px; border-radius: 11px; background: #ffd84a; color: #1b1f24; border: 2px solid #fff; font-size: 12.5px; font-weight: 800; white-space: nowrap; box-shadow: 0 1px 6px rgba(0,0,0,.45); cursor: pointer; } .bn-np b { display: inline-block; max-width: 110px; margin-right: 5px; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; font-weight: 900; } .bn-np.s { width: 16px; height: 16px; padding: 0; border-radius: 50%; }
  .bn-me { position: relative; } .bn-me .cn { display: none; position: absolute; left: 50%; top: 50%; width: 74px; height: 74px; margin: -37px 0 0 -37px; transform: rotate(var(--hd, 0deg)); background: radial-gradient(circle, rgba(31,111,235,.6) 0, rgba(31,111,235,.25) 45%, rgba(31,111,235,0) 70%); clip-path: polygon(50% 50%, 22% 0, 78% 0); pointer-events: none; } .bn-map.hd .bn-me .cn { display: block; }
  .bn-sh { flex: 1; min-height: 0; display: flex; flex-direction: column; margin-top: -16px; position: relative; z-index: 6; background: var(--panel); border-radius: 18px 18px 0 0; box-shadow: 0 -3px 14px rgba(0,0,0,.18); } .bn-mw.cl + .bn-sh { margin-top: 0; border-radius: 0; box-shadow: none; }
  .bn-gr { flex: none; height: 26px; display: grid; place-items: center; touch-action: none; cursor: grab; } .bn-gr i { width: 46px; height: 5px; border-radius: 3px; background: var(--muted2); }
  .bn-bd { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 14px 90px 0; }
  .bn-r { position: relative; padding: 0 0 0 66px; min-height: 44px; } .bn-r.pst { opacity: .5; }
  .bn-r::before { content: ''; position: absolute; left: 31px; top: 0; bottom: 0; width: 6px; background: radial-gradient(circle, var(--muted2) 2.600px, transparent 3px) center top / 6px 15px repeat-y; }
  .bn-r.rd::before { left: 26px; width: 16px; background: var(--c); } .bn-r.st::before { top: 20px; } .bn-r.en::before { display: none; } .bn-r.up::after { content: ''; position: absolute; left: 26px; top: 0; height: 18px; width: 16px; background: var(--pc); }
  .bn-r > .nd { position: absolute; z-index: 1; left: 17px; top: 8px; width: 34px; height: 34px; box-sizing: border-box; border-radius: 50%; display: grid; place-items: center; background: var(--panel); border: 3px solid var(--muted); color: var(--muted); } .bn-r > .nd svg { width: 21px; height: 21px; } .bn-r > .nd.c { border-color: var(--c); color: var(--c); }
  .bn-r.cur > .nd { box-shadow: 0 0 0 5px rgba(47,123,255,.28); }
  /* (1210-396) 지금 단계만 보이게: 지금 줄의 높이 = 목록이 보이는 높이(--rh). 밀면 다음 단계가 나옴 */
  .bn-r.cur:not(.en) { display: flex; min-height: var(--rh, 0); box-sizing: border-box; } .bn-r.cur:not(.en) > .in { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .bn-nh { white-space: nowrap; margin-top: auto; padding: 14px 12px 0 0; display: flex; align-items: center; gap: 6px; font-size: 14.5px; font-weight: 700; color: var(--muted); line-height: 1.35; } .bn-nh b { color: var(--text); font-weight: 900; } .bn-nh span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .bn-nh .bn-no { font-size: 13.5px !important; padding: 0 8px; margin: 0; flex: none; } .bn-nh svg { flex: none; width: 18px; height: 18px; margin-left: auto; }
  .bn-nr { margin-top: 8px; padding: 8px 11px; border-radius: 11px; background: rgba(255,200,40,.16); border: 1px solid rgba(255,190,30,.55); font-size: 14px; font-weight: 700; line-height: 1.45; color: var(--text); word-break: keep-all; } .bn-nr b { font-weight: 900; }
  .bn-r > .in { padding: 12px 0 13px; border-bottom: 1px solid var(--line); } .bn-r.en > .in { border: 0; }
  .bn-h { display: flex; align-items: center; gap: 8px; } .bn-h > b { flex: 1; min-width: 0; font-size: 17.500px; font-weight: 900; line-height: 1.35; word-break: keep-all; } .bn-h > b small { font-size: 14px; font-weight: 700; color: var(--muted); }
  .bn-no { display: inline-block; padding: 1px 9px; margin-right: 4px; border: 0; border-radius: 10px; font-size: 15.500px !important; font-weight: 900 !important; color: #fff !important; vertical-align: 1px; }
  .bn-rv { flex: none; width: 42px; height: 42px; padding: 0; border-radius: 50%; border: 1.500px solid var(--line); background: var(--panel); display: grid; place-items: center; } .bn-rv svg { width: 24px; height: 24px; }
  .bn-s { margin-top: 3px; font-size: 14.500px; line-height: 1.5; color: var(--muted); font-weight: 600; } .bn-s b { color: var(--text); font-weight: 900; } .bn-ex { display: inline-grid; place-items: center; min-width: 23px; height: 23px; box-sizing: border-box; padding: 0 5px; margin: 0 3px; border-radius: 12px; background: #ffd83d; color: #222; font-weight: 900; font-size: 13.500px; }
  .bn-ar { margin-top: 9px; padding: 10px 13px; border: 1.500px solid var(--line); border-radius: 13px; } .bn-ar { display: flex; align-items: center; gap: 8px; } .bn-ar .tx { flex: 1; min-width: 0; }
  .bn-ar .bg { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; column-gap: 7px; row-gap: 5px; margin-left: -3px; align-items: baseline; font-size: 13px; letter-spacing: -.3px; font-weight: 700; color: var(--muted); } .bn-ar .bg i { font-style: normal; font-size: 16px; font-weight: 900; color: var(--text); } .bn-ar .bg b { font-size: 16.5px; font-weight: 900; color: #e5484d; white-space: nowrap; } .bn-ar .bg .f b { font-size: 19px; } .bn-ar .bg .nb, .bn-ar .bg small { white-space: nowrap; } .bn-ar .bg small { font-size: 12.5px; } .bn-ar .bg .cg { color: var(--text); } .bn-ar .a1 { font-size: 16px; font-weight: 700; } .bn-ar .a1 b { font-size: 19px; font-weight: 900; color: #e5484d; } .bn-ar .a1 span { color: var(--muted); font-size: 14.500px; } .bn-ar .a1 i, .bn-ar .a2 i { font-style: normal; font-weight: 900; } .bn-ar .a2 { margin-top: 4px; font-size: 13.500px; color: var(--muted); font-weight: 700; line-height: 1.5; } .bn-ar .a0 { margin-bottom: 3px; font-size: 13px; font-weight: 800; color: var(--muted); } .bn-ar .a1 + .a1 { margin-top: 4px; } .bn-ar .a1 em { margin-left: 6px; padding: 0 6px; border: 1px solid var(--line); border-radius: 6px; font-style: normal; font-size: 11.5px; font-weight: 800; color: var(--muted); vertical-align: 2px; }
  .bn-bs { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 9px; } .bn-bs button { flex: 1 1 auto; min-height: 42px; padding: 0 12px; border-radius: 12px; border: 1.500px solid var(--line); background: var(--panel2); font-size: 14.500px; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 6px; } .bn-bs button svg { width: 18px; height: 18px; flex: none; } .bn-bs button.p { background: #1f6feb; border-color: #1f6feb; color: #fff !important; }
  .bn-lf { margin: 7px 0 3px; font-size: 16px; font-weight: 700; color: var(--muted); } .bn-lf b { font-size: 25px; font-weight: 900; color: #2f7bff; letter-spacing: -.5px; } .bn-lf span { margin-left: 4px; padding-left: 9px; border-left: 2px solid var(--line); color: var(--text); font-weight: 800; }
  .bn-mv { display: flex; align-items: center; gap: 5px; width: 100%; padding: 0; border: 0; background: none; font-size: 15.500px !important; font-weight: 700 !important; color: var(--muted) !important; text-align: left; min-height: 30px; } .bn-mv b { color: var(--text); } .bn-mv svg { width: 18px; height: 18px; transition: transform .2s; } .bn-mv.op svg { transform: rotate(180deg); }
  .bn-cp { position: absolute; z-index: 1; left: 34px; top: 50%; transform: translate(-50%, -50%); min-width: 40px; box-sizing: border-box; padding: 4px 6px; border-radius: 13px; text-align: center; font-size: 13.500px; font-weight: 900; line-height: 1.1; white-space: nowrap; background: var(--c); color: var(--ci); border: 2.500px solid var(--panel); }
  .bn-cp.ct { top: 27px; } .bn-cp.hd { top: 63px; } .bn-cp.l2 { padding: 4px 5px; font-size: 13px; line-height: 1.15; } .bn-cp.l2.hd { top: 70px; } .bn-cp.l2.ct { top: 32px; }
  /* (1210-394) 정류장 번호 · 출구 번호 판 */
  .bn-kn { display: inline-flex; align-items: center; gap: 6px; vertical-align: middle; padding: 1px 7px; margin: 0 2px; border-radius: 7px; background: #ffd400; color: #111; font-style: normal; font-size: 16px; font-weight: 900; line-height: 1.25; white-space: nowrap; } .bn-kn i { font-style: normal; font-size: 12px; font-weight: 800; }
  /* (1210-408) 누르면 로드뷰가 열리는 번호판: 숫자 옆 작은 눈 */
  #bnav button.bn-kn { border: 0; color: #111; font-size: 16px; font-weight: 900; line-height: 1.25; cursor: pointer; } #bnav button.bn-kn.b { font-size: 22px; line-height: 1.15; } #bnav button.bn-kn i { font-size: 12px; font-weight: 800; } .bn-kn .kv { display: inline-flex; align-items: center; gap: 4px; } .bn-kn .ke { display: inline-flex; text-decoration: none; } .bn-kn .ke svg { width: .62em; height: .62em; opacity: .7; } button.bn-kn:active { filter: brightness(.88); }
  .bn-kn.b { flex: none; flex-direction: column; gap: 0; margin: 4px; padding: 3px 10px 4px; border-radius: 9px; font-size: 22px; line-height: 1.15; box-shadow: 0 0 0 2px #111, 0 0 0 4px #ffd400; } .bn-wk { display: flex; align-items: center; gap: 8px; } .bn-wk > div { flex: 1; min-width: 0; } .bn-k2 { display: flex; gap: 10px; margin-top: 6px; } .bn-ban > .bn-kn { flex: none; flex-direction: column; gap: 0; margin: 0; padding: 3px 9px; border-radius: 9px; font-size: 22px; line-height: 1.15; } .bn-ban > .bn-kn i { font-size: 11px; } .bn-pn .bn-kn { margin: 0; padding: 0 5px; font-size: 13.5px; }
  .bn-ls { list-style: none; margin: 8px 0 0; padding: 0; } .bn-ls li { padding: 6px 0; font-size: 14.500px; font-weight: 600; } .bn-ls li.p { color: var(--muted); opacity: .6; } .bn-ls li.n { font-weight: 900; color: var(--lc); } .bn-ls li small { color: var(--muted); font-weight: 700; } .bn-ls.w li { display: flex; gap: 8px; } .bn-ls.w li span { flex: 1; }
  .bn-sh > .bn-gr { height: 22px; } .bn-rl { display: flex; align-items: center; gap: 8px; } .bn-rl > div { flex: 1; min-width: 0; } .bn-r .bn-rf.bn-rf { position: static; flex: none; width: 42px; height: 42px; box-shadow: none; } .bn-rl > .bn-rf { margin-top: 7px; } .bn-r .bn-rf svg { width: 31px; height: 31px; } .bn-r .bn-rf b { font-size: 11.5px; } .bn-ar { padding-right: 6px; }
  .bn-rf { position: absolute; right: 14px; bottom: 16px; z-index: 8; width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: #343a43; color: #fff !important; display: grid; place-items: center; box-shadow: 0 3px 10px rgba(0,0,0,.35); } .bn-rf svg { grid-area: 1/1; width: 37px; height: 37px; } .bn-rf b { grid-area: 1/1; font-size: 13px; font-weight: 900; } .bn-rf.sp svg { animation: bnSp .7s linear; } @keyframes bnSp { to { transform: rotate(360deg); } }
  .bn-ft { flex: none; display: flex; align-items: center; gap: 12px; padding: 8px 12px calc(10px + env(safe-area-inset-bottom)) 16px; border-top: 1px solid var(--line); background: var(--panel); } .bn-ft > div { flex: 1; min-width: 0; } .bn-ft .hn { font-size: 14.500px; font-weight: 800; color: #2f7bff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .bn-ft > button { flex: none; height: 44px; padding: 0 14px; border-radius: 12px; border: 1.500px solid var(--line); background: var(--panel2); font-weight: 900; font-size: 14.500px; }
  .bn-pg { display: flex; align-items: center; height: 28px; margin-top: 3px; position: relative; } .bn-pg > span { position: relative; flex-basis: 0; min-width: 24px; height: 8px; background: var(--c); cursor: pointer; } .bn-pg > span.w { background: var(--muted2); opacity: .75; } .bn-pg > span.d { opacity: .4; } .bn-pg > span > i { position: absolute; left: -2px; top: 50%; transform: translateY(-50%); width: 21px; height: 21px; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: var(--ci); } .bn-pg > span.w > i { background: var(--muted); color: #fff; } .bn-pg > span > i svg { width: 14px; height: 14px; }
  .bn-pg > em { position: absolute; top: 50%; width: 25px; height: 25px; margin: -12.500px 0 0 -12.500px; box-sizing: border-box; border-radius: 50%; background: #fff; border: 2.500px solid #1f6feb; color: #1f6feb; display: grid; place-items: center; transition: left .5s; z-index: 2; } .bn-pg > em svg { width: 14px; height: 14px; }
  .bn-me { width: 22px; height: 22px; box-sizing: border-box; border-radius: 50%; background: #1f6feb; border: 4px solid #fff; box-shadow: 0 0 0 2px rgba(31,111,235,.35), 0 1px 5px rgba(0,0,0,.4); } .bn-me.wk { background: #8b94a3; }
  .bn-pn i { font-style: normal; padding: 1px 6px; border-radius: 7px; background: var(--c, #444); color: #fff; font-size: 11.5px; font-weight: 900; } .bn-pn.e i { background: #e5484d; } /* (1210-398) 지도 위 타는 곳 · 내리는 곳 */
.bn-s b.bn-lb { color: var(--lc, var(--text)); font-weight: 900; } .bn-s b.bn-lb.e { color: #e5484d; }
.bn-pn { display: flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 11px; background: #fff; color: #15181c; border: 2px solid var(--c, #444); font-size: 13px; font-weight: 900; white-space: nowrap; box-shadow: 0 1px 6px rgba(0,0,0,.35); } .bn-dt { width: 9px; height: 9px; box-sizing: border-box; border-radius: 50%; background: #fff; border: 2px solid var(--c); } .bn-dl { font-size: 11.500px; font-weight: 800; color: #222; white-space: nowrap; text-shadow: 0 0 3px #fff, 0 0 3px #fff, 0 0 3px #fff; }
  .bn-tg { padding: 5px 11px; border-radius: 13px; background: var(--c); color: var(--ci); border: 2px solid #fff; font-size: 14px; font-weight: 900; white-space: nowrap; box-shadow: 0 2px 7px rgba(0,0,0,.4); cursor: pointer; } .bn-ch { width: 14px; height: 14px; color: #fff; pointer-events: none; } .bn-ch svg { display: block; width: 14px; height: 14px; }
  .bn-bus { display: flex; align-items: center; gap: 5px; padding: 3px 9px 3px 3px; border-radius: 18px; background: #fff; color: #15181c; border: 2.500px solid var(--c); font-size: 12.500px; font-weight: 900; white-space: nowrap; box-shadow: 0 2px 8px rgba(0,0,0,.45); } .bn-bus i { width: 27px; height: 27px; border-radius: 50%; background: var(--c); color: #fff; display: grid; place-items: center; } .bn-bus i svg { width: 19px; height: 19px; } .bn-bus.l { opacity: .7; transform: scale(.82); } .bn-bus.f i { animation: bnPu 1.300s ease-out infinite; } @keyframes bnPu { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--c) 70%, transparent); } 100% { box-shadow: 0 0 0 15px transparent; } }
  /* 도착정보 더보기 창 */
  .bn-as { position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; justify-content: flex-end; background: rgba(0,0,0,.45); } .bn-ai { display: flex; flex-direction: column; max-height: 88%; background: var(--panel); border-radius: 20px 20px 0 0; padding-bottom: env(safe-area-inset-bottom); position: relative; } .bn-ah { flex: none; display: flex; align-items: center; gap: 8px; padding: 0 12px 12px 18px; border-bottom: 1px solid var(--line); } .bn-ah b { display: block; font-size: 20px; font-weight: 900; } .bn-ah span { flex: 1; min-width: 0; } .bn-ah small { color: var(--muted); font-size: 14px; font-weight: 700; } .bn-ah button { width: 44px; height: 44px; border: 0; background: none; padding: 0; display: grid; place-items: center; } .bn-ah svg { width: 26px; height: 26px; }
  .bn-al { overflow-y: auto; overscroll-behavior: contain; padding: 0 18px 88px; } .bn-al .sn { display: flex; gap: 12px; align-items: baseline; padding: 12px 0; border-bottom: 1px solid var(--line); font-weight: 800; } .bn-al .sn b { color: #e5484d; } .bn-al h4 { margin: 18px 0 2px; font-size: 14.500px; color: var(--muted); } .bn-ab { padding: 13px 0; border-bottom: 1px solid var(--line); } .bn-ab .t { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; } .bn-ab .t .bn-no { font-size: 18px !important; padding: 4px 12px; } .bn-ab .t b { font-size: 17.500px; font-weight: 900; color: #e5484d; } .bn-ab .t span { color: var(--muted); font-weight: 700; font-size: 14px; } .bn-ab .t em { font-style: normal; margin-left: auto; padding: 2px 8px; border-radius: 8px; background: #12813c; color: #fff; font-size: 12.500px; font-weight: 900; }
  .bn-br { display: flex; align-items: center; height: 26px; margin-top: 9px; font-size: 13px; font-weight: 900; } .bn-br i { font-style: normal; height: 10px; background: var(--panel2); border: 1px solid var(--line); border-right: 0; box-sizing: border-box; border-radius: 5px 0 0 5px; } .bn-br u { text-decoration: none; height: 26px; min-width: 48px; border-radius: 8px; display: grid; place-items: center; background: var(--c); color: var(--ci); white-space: nowrap; } .bn-br s { text-decoration: none; margin-left: 8px; color: var(--muted); font-size: 13px; white-space: nowrap; } .bn-ab .of { margin-top: 7px; font-size: 14.500px; font-weight: 800; color: var(--text); overflow-wrap: anywhere; } .bn-ab .ft { display: flex; align-items: center; gap: 8px; margin-top: 8px; font-size: 13px; color: var(--muted); font-weight: 700; } .bn-ab .ft button { margin-left: auto; height: 36px; padding: 0 12px; border-radius: 10px; border: 1.500px solid #1f6feb; background: none; color: #2f7bff; font-weight: 900; font-size: 13.500px; }
  /* 다른 화면 맨 아래 안내 띠 */
  html.bnAw { --hjb: calc(58px + env(safe-area-inset-bottom)); } html.bnAw body { padding-bottom: var(--hjb); } html.bnAw :is(#bg, #map, #bb, .mag) { bottom: var(--hjb); } html.bnAw .sheet { bottom: max(var(--kb, 0px), var(--hjb)); } html.bnAw .vc-toast { bottom: calc(28px + var(--hjb)); }
  #bnBand { position: fixed; left: 0; right: 0; bottom: 0; z-index: 8000; box-sizing: border-box; height: calc(58px + env(safe-area-inset-bottom)); padding: 0 8px env(safe-area-inset-bottom) 12px; display: flex; align-items: center; gap: 10px; background: #14406f; color: #fff; box-shadow: 0 -3px 12px rgba(0,0,0,.35); cursor: pointer; -webkit-tap-highlight-color: transparent; } #bnBand[hidden], html.hjOn #bnBand { display: none; } #bnBand > i { flex: none; width: 38px; height: 38px; border-radius: 11px; background: var(--c, #1f6feb); display: grid; place-items: center; } #bnBand > i svg { width: 25px; height: 25px; } #bnBand > span { flex: 1; min-width: 0; line-height: 1.25; } #bnBand b, #bnBand small { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #bnBand b { font-size: 16px; font-weight: 900; } #bnBand small { font-size: 13px; font-weight: 700; opacity: .88; } #bnBand button { flex: none; height: 40px; padding: 0 13px; border: 1.500px solid rgba(255,255,255,.45); border-radius: 11px; background: none; color: #fff; font: inherit; font-size: 14px; font-weight: 900; } #bnBand.al { background: #d9480f; }
  @media (orientation: landscape) and (max-height: 560px) { .bn-mid { flex-direction: row; } .bn-mw { height: auto !important; width: 46%; } .bn-mw.cl { width: 0; } .bn-sh { margin: 0 !important; border-radius: 0; } .bn-gr { display: none; } .bn-bd { padding-top: 6px; } .bn-ban { min-height: 46px; padding: 5px 14px; } .bn-ban.al b { font-size: 21px; } }
  `;
  function build() {
    if (U.el) return; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const e = document.createElement('div'); e.id = 'bnav'; e.hidden = true;
    e.innerHTML = `<div class="bn-top"><button type="button" data-bn="bk" aria-label="뒤로">${IC.back}</button><div class="tt"><b></b><small></small></div><button type="button" class="hr" data-bn="here2" title="현위치에서 새로 탐색" aria-label="현위치에서 새로 탐색">${IC.here}</button><button type="button" class="mp" data-bn="map"></button><button type="button" data-bn="vo" class="vo" title="안내 음량 · 음소거" aria-label="안내 음량 · 음소거"></button></div>`
      + `<div class="bn-ban"></div><div class="bn-hr" hidden></div><div class="bn-od" hidden></div><div class="bn-mid"><div class="bn-mw"><div class="bn-map"></div><button type="button" class="bn-nx" data-bn="nbx"></button><div class="bn-nb">${NB.map(x => `<button type="button" data-bn="nb" data-c="${x[0]}">${x[1]}</button>`).join('')}</div><div class="bn-nc" hidden></div><button type="button" class="bn-lk" data-bn="look" aria-label="사진 지도 · 그림 지도 바꾸기"></button><div class="bn-z"><button type="button" data-bn="zi" aria-label="확대">＋</button><button type="button" data-bn="zo" aria-label="축소">－</button></div><button type="button" class="bn-loc bn-up" data-bn="up" title="진행 방향 위 / 북쪽 위" aria-label="진행 방향 위 / 북쪽 위"></button><button type="button" class="bn-loc on" data-bn="loc" aria-label="내 위치 따라가기">${IC.loc}</button></div><div class="bn-sh"><div class="bn-gr"><i></i></div><div class="bn-bd"></div></div>`
      + `</div>`
      + `<div class="bn-ft"><div><div class="hn"></div><div class="bn-pg"></div></div><button type="button" data-bn="end"></button></div>`;
    document.body.appendChild(e); U.el = e; e.addEventListener('click', click);
    U.q = s => e.querySelector(s); mhGet(); U.up = ls('bn.up', '1') === '1'; U.look = ls('bn.look', 'vw');
    U.q('.bn-bd').addEventListener('touchstart', () => { U.tch = Date.now(); }, { passive: true }); U.q('.bn-bd').addEventListener('wheel', () => { U.tch = Date.now(); }, { passive: true });
    grip(U.q('.bn-gr')); mapH();
    { const bd = U.q('.bn-bd'), rh = () => { const h = bd.clientHeight; if (h > 60 && U.rh !== h) { U.rh = h; bd.style.setProperty('--rh', (h - 2) + 'px'); } }; if (window.ResizeObserver) new ResizeObserver(rh).observe(bd); else addEventListener('resize', rh); rh(); }
    const b = document.createElement('div'); b.id = 'bnBand'; b.hidden = true; b.setAttribute('role', 'button'); b.innerHTML = '<i></i><span><b></b><small></small></span><button type="button">종료</button>';
    b.addEventListener('click', ev => { ev.stopPropagation(); if (ev.target.closest('button')) { const s0 = S, end = () => { if (!S || S !== s0) return; stop(true); band(); relist(true); kit().histSync(); }; if (!S || S.fin) end(); else yn('대중교통 안내를 끝낼까요?', { yes: '끝내기', no: '계속 안내' }).then(y => { if (y) end(); }); } else show(); }); document.body.appendChild(b); U.band = b;
    addEventListener('resize', () => { if (U.shown) setTimeout(relay, 150); });
  }
  // 손잡이: 끌어서 지도 크기 (맨 위까지 올리면 지도 닫힘)
  function grip(g) {
    let y0 = 0, h0 = 0, H = 0, on = false, mv = false;
    g.addEventListener('pointerdown', e => { on = true; mv = false; y0 = e.clientY; H = U.q('.bn-mid').clientHeight; h0 = U.cl ? 0 : U.q('.bn-mw').clientHeight; g.setPointerCapture(e.pointerId); });
    g.addEventListener('pointermove', e => { if (!on) return; const d = e.clientY - y0; if (!mv && Math.abs(d) < 6) return; mv = true; const h = Math.max(0, Math.min(H - 110, h0 + d)); const m = U.q('.bn-mw'); m.classList.remove('cl'); m.style.setProperty('--mh', h + 'px'); U.hp = h; });
    const up = () => { if (!on) return; on = false; if (!mv) { U.cl = false; U.mh = U.mh > 60 ? 45 : U.mh < 35 ? 45 : 72; } else { const r = U.hp / H * 100; U.cl = r < 14; if (!U.cl) U.mh = r < 36 ? 28 : r < 60 ? 45 : 76; } mapH(true); };
    g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  }
  // 지도 크기·닫음은 걷기만 할 때(U.wk 'w', 처음 74%)와 대중교통(처음 45%)을 따로 기억
  function mhGet() { U.wk = S && S.walk ? 'w' : ''; U.mh = +ls('bn.mh' + U.wk, 0) || (U.wk ? 74 : 45); U.cl = ls('bn.mapoff' + U.wk, '0') === '1'; }
  function mapH(sv2) { const m = U.q('.bn-mw'); m.classList.toggle('cl', U.cl); m.style.setProperty('--mh', U.mh + '%'); const b = U.q('.mp'); b.innerHTML = IC.map + (U.cl ? '지도 켜기' : '지도 닫기'); b.classList.toggle('on', !U.cl); if (sv2) { lset('bn.mh' + U.wk, U.mh); lset('bn.mapoff' + U.wk, U.cl ? '1' : '0'); } if (!U.cl) setTimeout(() => { if (!U.map) mapOn(); else relay(); }, 30); }
  function relay() { if (!U.map || U.cl) return; U.map.resize(); U.follow = true; U.fk = U.cK = ''; rotSync(); cam(); }
  function show() { if (!S) return; build(); if (U.wk !== (S.walk ? 'w' : '')) { mhGet(); mapH(); } U.shown = true; U.el.hidden = false; U.rows = []; U.q('.bn-bd').innerHTML = ''; U.sc = null; band(); if (!U.cl) mapOn(); paint(); scrollCur(true); wake(); kit().histSync(); }
  function hide() { if (!U.el) return; asClose(); volClose(); if (!S || S.fin) mapKill(); U.shown = false; U.el.hidden = true; band(); wake(); kit().histSync(); relist(true); }
  // 뒤로 가기: 도착정보 창 → 안내 화면 (안내는 계속) · 걷기만 안내는 끝냄
  function back() { if (U.as) { asClose(); return true; } if (!U.shown) return false; if (!S || S.walk || S.fin) endAll(); else hide(); return true; }
  function endAll() { const full = S && S.fin && !S.walk; stop(); if (full && kit().listClose) kit().listClose(); }
  function wake() { const on = !!(S && !S.fin && U.shown && !document.hidden); if (on && !U.wl && !U.wlP && navigator.wakeLock) { U.wlP = navigator.wakeLock.request('screen').then(w => { U.wlP = null; U.wl = w; w.addEventListener('release', () => { if (U.wl === w) U.wl = null; }); if (!(S && !S.fin && U.shown)) w.release(); }, () => { U.wlP = null; }); } else if (!on && U.wl) { const w = U.wl; U.wl = null; try { w.release(); } catch {} } }
  document.addEventListener('visibilitychange', () => { if (!S) return; wake(); if (!document.hidden) { tick(); if (S && S.ph === 'wait') arrivals(); if (U.shown) { drawMap(); } } });
  function band() {
    const on = !!(S && !U.shown); document.documentElement.classList.toggle('bnAw', on); if (!on) { if (U.band) U.band.hidden = true; return; }
    build(); const g = cur(), [t, s] = status(), b = U.band, al = S.ban && S.ban.lv > 1 && Date.now() - S.ban.at < 60000; b.hidden = false; b.classList.toggle('al', !!(al || S.miss));
    b.style.setProperty('--c', g.k === 'ride' ? g.color : '#1f6feb'); const h = S.fin ? IC.flag : g.k === 'walk' ? IC.walk : rIc(g), T = al ? S.ban.t : t, Q = al ? S.ban.s : s;
    const key = h.length + T + Q; if (b.dataset.k === key) return; b.dataset.k = key; b.querySelector('i').innerHTML = h; b.querySelector('b').textContent = T; b.querySelector('small').textContent = Q;
  }
  // 경로 목록의 [계속 안내] 카드 글자를 새로
  function relist(f) { const [t, s] = status(), k = S ? t : ''; if (kit() && kit().ordSync && !U.shown) kit().ordSync(f); if ((f || U.lk !== k) && window.MapView && MapView.routePaint && !U.shown) { U.lk = k; MapView.routePaint(); } else U.lk = k; }

  // ---------- 그리기: 위 · 배너 · 단계 목록 · 아래 막대 ----------
  const set = (n, h) => { if (n && n._h !== h) { n._h = h; n.innerHTML = h; } };
  function paint() {
    if (!S) return; if (!U.shown) { band(); relist(); return; } if (document.hidden) return;
    const g = cur(), e = U.el, w = S.ph, t = S.fin ? '도착했어요' : g.k === 'walk' ? '도보 바로안내' : g.t === 1 ? '지하철 바로안내' : g.t === 2 ? '버스 바로안내' : `${g.name} 바로안내`, et = eta();
    set(U.q('.tt b'), esc(t)); set(U.q('.tt small'), S.fin ? esc(S.b.q) : `${et ? clock(Math.ceil(et / 60000 - 0.01) * 60000) + ' 도착 예정' : ''}`);
    { const [v1, v0] = kit().volIc(); set(U.q('.vo'), S.vo ? v1 : v0); U.q('.vo').classList.toggle('off', !S.vo); }
    const al = S.ban && Date.now() - S.ban.at < (S.ban.lv > 1 ? 15000 : 7000) ? S.ban : null, B = U.q('.bn-ban'); let h, c = '';
    const ic = g.k === 'walk' ? IC.walk : rIc(g), bn = (a, b, x = '', i = ic) => `<i>${i}</i><span><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span>${x}`;
    if (S.fin) { h = bn('도착했어요', esc(S.b.q), '<button type="button" data-bn="fin">끝내기</button>', IC.flag); c = 'ok'; }
    else if (S.miss) { h = bn(S.rf ? '다시 찾는 중…' : '내릴 곳을 지났어요', '여기서부터 이어서 안내해요', S.rf ? '' : '<button type="button" data-bn="refind">다시 찾기</button>'); c = 'al'; }
    else if (S.ask && !(al && al.lv > 1)) { const q = S.ask; h = bn(q.off ? '다른 길로 가고 있어요' : `${esc(noSay(q.no))} 타셨나요?`, q.off ? '다른 버스를 타셨나요?' : q.same ? q.f ? `${q.f.m}m 떨어진 ${esc(q.f.to)}에서 내려요` : '맞으면 바꿔서 안내해요' : `${esc(g.off.q)}에는 안 가는 버스예요`, `<div class="yn"><button type="button" data-bn="askn">아니요</button><button type="button" class="y" data-bn="asky">${q.same ? '맞아요' : '다시 찾기'}</button></div>`); c = 'ask'; }
    else if (al) { h = bn(esc(al.t), esc(al.s || ''), w === 'on' && g.auto && al.lv < 2 ? NOT : ''); c = al.lv > 1 ? 'al' : al.lv ? 'ok' : ''; }
    else if (g.k === 'walk') {
      const r = g.rt, kb = pOut(g) ? ['나가는 곳', exN(g.from.ex) + '번'] : g.to.ex ? ['들어가는 곳', exN(g.to.ex) + '번'] : g.to.no ? ['정류장', g.to.no] : null, pl = kb ? `<em class="bn-kn"><i>${kb[0]}</i>${esc(kb[1])}</em>` : '';
      if (pOut(g) && !g.far) h = bn(`${esc(exN(g.from.ex))}번 출구로 나가세요`, `${g.to.dest ? esc(g.to.q) : esc(stnTx(g.to))}까지 ${mTxt(g.left != null ? g.left : g.m || 0)}`, pl);
      else if (!S.pos) h = bn('내 위치 찾는 중…', esc(g.to.q) + '까지 걸어가요', pl); else if (!r || r.st === 'load') h = bn('걷는 길 찾는 중…', `${esc(g.to.q)}까지`, pl);
      else if (g.far) h = bn('출발할 곳과 떨어져 있어요', `${esc((g.from && g.from.q) || '출발지')}에서 걷는 길이에요`, '<button type="button" data-bn="here">내 위치에서</button>');
      else if (r.st === 'err') h = bn(`${esc(g.to.q)}까지 ${mTxt(g.left || dist(S.pos, g.to))}`, '점선 쪽으로 가세요 · 걷는 길을 못 받았어요', pl);
      else if (!g.in) h = bn(`점선을 따라 ${mTxt(g.off || 0)}`, '걷는 길이 곧 시작돼요', pl);
      else if (g.nx && g.nx.g !== '도착') h = bn(`${mTxt(g.nx.m)} 앞 ${esc(g.nx.g)}`, `${esc(g.to.q)}까지 ${mTxt(g.left)} · ${minTxt(g.left / pace(g))} 남음`, pl);
      else h = bn(`${mTxt(g.left || 0)} 앞 ${g.to.dest ? '도착지' : esc(g.to.q)}`, `${minTxt((g.left || 0) / pace(g))} 남음 · 거의 다 왔어요`, pl);
    } else if (w === 'wait' && coList(g).length) { const A = coAll(g).slice(0, 3); coSay(g); h = bn(`${A.map(o => esc(o.n)).join(' · ')} 타세요`, A.map(o => `${esc(o.n)} ${o.a ? coMin(o.a) : '정보 없음'}`).join(' · '), '<button type="button" data-bn="on">탔어요</button>'); } // (1210-454) 같은 곳에 내리는 버스 같이
    else if (w === 'wait' && isFar(g)) { const v = farN(g); h = bn(`${esc(nmSay(g))} 타세요`, v && v.c ? `${clock(v.c.t)} 출발 · ${esc(g.board.q)}` : esc(g.board.q), '<button type="button" data-bn="on">탔어요</button>'); } // (1210-474) 시간표
    else if (w === 'wait') { const a = first(g); h = bn(`${esc(nmSay(g))} 타세요`, a ? `${a.t - Date.now() < 60000 ? '곧 도착' : (a.k === 'est' || (a.k === 'pos' && !a.ch) ? '약 ' : '') + kit().taMin(a.t) + ' 뒤 도착'}${a.left ? ` · ${a.left}${unit(g)} 전` : ''}${xpTg(g, a) ? ` · ${xpTg(g, a)}` : ''}` : (kit().ta.arr.get(kit().taSK(g.s)) || {}).err ? '도착 정보를 못 받았어요' : !kit().taOk(g.s) ? esc(g.board.q) : g.t === 2 && (kit().ta.arr.get(kit().taSK(g.s)) || {}).arr ? '지금 오는 버스가 없어요' : '도착 정보 받는 중…', '<button type="button" data-bn="on">탔어요</button>'); }
    else h = bn(isFar(g) ? `약 ${minTxt(g.leftMin || g.min)} 남음` : `${g.leftN || g.stops.length - 1}개 ${unit(g)} 남음 · ${minTxt(g.leftMin || g.min)}`, `${esc(g.off.q)}에서 내려요${g.est ? (g.sch ? ' · 시간표로 어림' : ' · 시간으로 어림') : ''}`, g.auto && (Date.now() - g.auto < 120000 || (g.t === 1 && (g.nxI || 1) <= 1)) ? NOT : '<button type="button" data-bn="offb">내렸어요</button>');
    B.className = 'bn-ban ' + c; set(B, h);
    { const H = U.q('.bn-hr'), z = g.k === 'walk' && !S.fin && !S.miss && !S.ask ? g.hz : null; H.hidden = !z; if (z) { const [a, b] = huTx(z); H.className = 'bn-hr ' + z.st; set(H, `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}`); } } // (1210-506)
    { const H = U.q('.bn-od'), o = odOn(); H.hidden = !o; if (o) { const t = odEta(o); set(H, `<span>원래 경로 ${t ? `<b>${clock(Math.ceil(t / 60000 - 0.01) * 60000)}</b> 도착` : ''}</span><button type="button" data-bn="odgo">원래 경로로</button>`); } } // (1210-509)
    rowsPaint(); foot();
    cdPaint();
  }
  const NOT = '<button type="button" data-bn="nob">아직<br>안 탔어요</button>';
  // (1210-472) 새로고침 아이콘: 맨 위 구석에서 정류장 이름 옆으로 (기다리는 곳은 이미 도착했으니 로드뷰 버튼 대신, 아직 안 간 곳은 로드뷰 버튼 아래). 누르면 남은 차를 모두 새로 받음 · 초는 지금 기다리는 차에만
  const RF = '<button type="button" class="bn-rf" data-bn="rf" aria-label="도착정보 새로"><svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"><path d="M29.500 21.500A12.500 12.500 0 1 1 30 14.800"/><path d="m25.800 14.600 4.500 1 .9-4.600"/></svg><b></b></button>';
  function cdPaint() { const b = U.q('.bn-r.cur .bn-rf b'); if (b) b.textContent = S && S.ph === 'wait' ? Math.max(0, U.cd) : ''; if (U.as) { const x = U.as.querySelector('.bn-rf b'); if (x) x.textContent = U.ac; } }
  const rvB = (p, q) => p && (p.slat || p.lat) ? `<button type="button" class="bn-rv" data-bn="rv" data-a="${p.slat || p.lat}" data-o="${p.slng || p.lng}" data-q="${esc(q || p.q)}" aria-label="로드뷰">${IC.rv}</button>` : '';
  const kn = (v, i, c, p) => p ? `<button type="button" class="bn-kn${c || ''}" data-bn="rv" data-a="${p.lat}" data-o="${p.lng}" data-q="${esc(p.q)}" aria-label="${esc(v)} 로드뷰">${i ? `<i>${i}</i>` : ''}<span class="kv">${esc(v)}<s class="ke">${IC.eye}</s></span></button>` : `<em class="bn-kn${c || ''}">${i ? `<i>${i}</i>` : ''}${esc(v)}</em>`; // 노란 번호판: 정류장 번호 · 출구 (1210-408 p: 자리가 있으면 누르면 로드뷰)
  const exPt = (x, q) => x && x.lat != null && (x.lat !== x.slat || x.lng !== x.slng) ? { lat: x.lat, lng: x.lng, q } : null; // 출구 좌표를 받았을 때만 (없으면 역 자리라 로드뷰 안 함)

  // 도착정보 칸: (1210-472) 오른쪽 새로고침을 빼고 글을 넓게. 위쪽 동그란 새로고침이 남은 차를 모두 새로 받음 · 받은 지 3분 넘으면 글로 알림
  function arrBox(g) {
    const h = arrTxt(g), k = kit(); if (!h || !k.taOk(g.s)) return h; const key = k.taSK(g.s), rec = k.ta.arr.get(key), m = rec && rec.at ? Math.floor((Date.now() - rec.at) / 60000) : 0;
    return h.replace('<div class="bn-ar">', '<div class="bn-ar"><div class="tx">').replace(/<\/div>$/, `${m >= 3 ? `<div class="a2">${m}분 전에 받은 정보</div>` : ''}</div></div>`);
  }
  const farN = g => kit().ttNav ? kit().ttNav(g.s, cur() === g) : null; // (1210-474) KTX · 고속버스 시간표: 탈 차와 그다음 차
  const farM = g => { const v = farN(g); return v && v.c ? Math.round((v.c.a - v.c.t) / 60000) : g.s.min; };
  const ttB = g => g.t < 7 && kit().subTt ? `<div class="bn-bs"><button type="button" data-bn="stt" data-i="${S.legs.indexOf(g)}">시간표 보기</button></div>` : ''; // (1210-476)
  function farTxt(g) {
    const v = farN(g), w = g.t === 4 ? '열차' : '버스'; if (!v) return '<div class="bn-ar"><div class="a1" style="font-size:14px">예매한 시각에 맞춰 타세요</div></div>'; if (!v.c) return `<div class="bn-ar"><div class="a1"><b>오늘 남은 ${w}가 없어요</b></div></div>`;
    return `<div class="bn-ar" style="display:block"><div class="a1"><b>${clock(v.c.t)} 출발</b> <span>→ ${clock(v.c.a)} 도착</span></div><div class="a2" style="margin-top:4px;text-align:left">${v.N.length ? `다음 ${w} ${v.N.map(x => clock(x.t)).join(' · ')}` : `오늘 마지막 ${w}`} · 예매한 시각에 맞춰 타세요</div></div>${ttB(g)}`;
  }
  function arrTxt(g) {
    const k = kit(), s = g.s, rec = k.ta.arr.get(k.taSK(s)); if (!k.taOk(s)) return s.iv ? `<div class="bn-ar"><div class="a1">배차 ${s.iv}분</div></div>` : isFar(g) ? farTxt(g) : '';
    if (!rec) return `<div class="bn-ar"><div class="a1"${k.ta.busy.has(k.taSK(s)) ? '>도착 정보 받는 중…' : ' style="font-size:14px;color:var(--muted)">탈 때가 되면 도착 정보를 보여 드려요'}</div></div>`; if (rec.err) return '<div class="bn-ar"><div class="a1">도착 정보를 못 받았어요</div></div>'; if (k.taEnd(rec)) return '<div class="bn-ar"><div class="a1"><b>오늘 운행이 끝났어요</b></div></div>';
    const L = shows(g), many = s.lanes.length > 1, C = g.t === 2 ? coList(g) : []; if (C.length || (many && g.t === 2 && L.length)) { const h = busTxt(g, C); if (h) return h; } if (!L.length) return `<div class="bn-ar"><div class="a1">${g.t === 2 ? '지금 오는 버스가 없어요' : '지금 오는 차 정보가 없어요'}</div>${g.t === 2 ? `<div class="a2">배차 ${k.ivOf(s, rec) ? `약 ${k.ivOf(s, rec)}분` : '모름'}</div>` : ''}</div>`;
    const ab = x => x.k === 'est' || (x.k === 'pos' && !x.ch) ? '약 ' : '', a = L[0], no = x => many && x.no && g.t === 2 ? `<i>${esc(x.no)}</i> ` : '', soon = a.t - Date.now() < 60000;
    if (g.t === 1) return `<div class="bn-ar"><div class="a1"><i>${clock(a.t)}</i> <b>${soon ? '곧 도착' : ab(a) + k.taMin(a.t)}</b> <span>${a.no ? esc(a.no) + '행' : a.k === 'tt' ? '시간표' : ''}${xpTg(g, a) ? ' ' + xpTg(g, a) : ''}</span></div>${L.length > 1 ? `<div class="a2">다음 ${L.slice(1, 3).map(x => `${clock(x.t)}${x.no ? ' ' + esc(x.no) + '행' : ''}${xpTg(g, x) ? ' ' + xpTg(g, x) : ''}`).join(' · ')}</div>` : ''}${(b => b ? `<div class="a2"><b>${clock(b.t)}${xpTg(g, b) ? ' ' + xpTg(g, b) : ' 열차'}</b>를 타면 더 빨리 도착해요</div>` : '')(L.slice(1).filter(x => x.r && a.r && x.t + x.r * 60000 < a.t + a.r * 60000 - 60000).sort((p, q) => p.t + p.r * 60000 - q.t - q.r * 60000)[0])}</div>`;
    return `<div class="bn-ar"><div class="a1">${no(a)}<b>${soon ? '곧 도착' : ab(a) + k.taMin(a.t) + ' 뒤 도착'}</b> <span>${a.left ? `· <span style="white-space:nowrap">${a.left}정류장 전</span>` : ''}${a.old ? ' · <span style="white-space:nowrap">잠시 전 정보</span>' : ''}${a.cg ? ` · <span style="white-space:nowrap">${esc(a.cg)}</span>` : ''}</span></div>${L.slice(1, 3).map((x, i) => `<div class="a2">${i ? '그다음' : '다음'} ${no(x)}${ab(x)}${k.taMin(x.t)}${x.left ? ` · <span style="white-space:nowrap">${x.left}정류장 전</span>` : ''}${x.cg ? ` · <span style="white-space:nowrap">${esc(x.cg)}</span>` : ''}</div>`).join('')}</div>`; /* (1210-398) 다음 차 · 그다음 차를 한 줄씩 */
  }
  // 지금 줄 맨 아래: 다음에 할 일 한 줄
  function nxHint(i) {
    const g = S.legs[i]; let j = i + 1; while (S.legs[j] && S.legs[j].xf) j++; const n = S.legs[j]; let t;
    const tag = x => `${x.t === 2 ? x.s.lanes.slice(0, 2).map(q => `<em class="bn-no" style="background:${kit().busC(x.s, q)};font-style:normal">${esc(noSay(kit().busLbl(x.s, q)))}</em>`).join('') : `<em class="bn-no" style="background:${x.color};color:${kit().inkOn(x.color)} !important;font-style:normal">${esc(x.name)}</em>`}`;
    if (g.k === 'ride' && S.ph !== 'on') t = `<span>내리는 곳 <b>${esc(g.off.q)}</b></span>`;
    else if (!n) t = `<span><b>${esc(S.b.q)}</b> 도착</span>`;
    else if (n.k === 'ride') t = `${tag(n)}<span>${g.k === 'ride' ? '갈아타는 곳' : '타는 곳'} <b>${esc(n.board.q)}</b></span>`;
    else t = `<span><b>${esc(n.to.q)}</b>까지 걷기</span>`;
    return `<div class="bn-nh">다음 ${t}${IC.dn}</div>`;
  }
  const qoTx = g => g.qo ? `빠른 하차${g.off.ex || g.qoEx ? `(${exN(g.off.ex || g.qoEx)}번 출구)` : ''}: <b>${esc(g.qo)}</b>` : `빠른 하차: ${g.qoA.map(a => `${esc(a[0])}번 출구 <b>${esc(a[1])}</b>`).join(' · ')}`; // (1210-444)
  function rows() {
    const k = kit(), O = []; let pc = '';
    S.legs.forEach((g, i) => {
      if (g.dn) return; // 끝난 단계는 목록에서 뺌 (아래 막대에는 흐리게 남음 · 눌러서 되돌아갈 수 있음)
      const c = i === S.i && !S.fin, pst = g.dn ? ' pst' : '', up = pc ? ' up' : '', ps = pc ? `--pc:${pc};` : '';
      if (g.k === 'walk') {
        const f = g.from, r = g.rt, m = c && g.left != null && !g.far ? g.left : r && r.st === 'ok' ? r.m : g.m, mi = c && g.left != null && !g.far ? g.left / pace(g) : r && r.st === 'ok' ? r.min : g.min, key = 'w' + i, op = S.op.has(key);
        const pd = S.legs[i - 1], pr = pd && !pd.dn ? pd : null, h0 = pd && pd.dn && f ? `${esc(f.q)}에서 출발` : pr ? esc(f.q) : S.walk || !f ? '내 위치' : `${esc(f.me ? '내 위치' : f.q)} 출발`;

        const to = g.to, tn = to.t === 2 && !/정류장$/.test(to.q) ? to.q + ' 정류장' : to.q, fx = f && f.ex && pd ? exN(f.ex) + '번 출구' : '', tk = to.ex ? [exN(to.ex) + '번 출구', '들어가는 곳'] : to.no ? [to.no, '정류장 번호'] : null;
        const pF = fx ? exPt(f, `${f.q} ${fx}`) : null, pT = to.ex ? exPt(to, `${to.q} ${tk[0]}`) : to.no && to.lat != null ? { lat: to.lat, lng: to.lng, q: `${tn} ${to.no}` } : null; // (1210-408) 번호판 로드뷰 자리
        const tx = g.xf ? `${esc(f.q)}에서 갈아타기` : c ? `${esc(tn)}까지` : `${fx ? `${esc(f.q)} ${kn(fx, '', '', pF)}에서 ` : ''}${esc(tn)}${tk ? ` ${kn(tk[0], '', '', pT)}` : ''}까지`;
        const K = c && !g.xf ? [fx ? kn(fx, '나가는 곳', ' b', pF) : '', tk ? kn(tk[0], tk[1], ' b', pT) : ''].filter(Boolean) : []; // 하나면 제목 오른쪽, 둘이면 아래 한 줄에 나란히
        O.push({ key, cur: c, h: `<div class="bn-r${c ? ' cur' : ''}${pst}${i ? '' : ' st'}${up}" style="${ps}"><span class="nd">${IC.walk}</span><div class="in">${K.length === 1 ? '<div class="bn-wk"><div>' : ''}<div class="bn-h"><b>${h0}</b>${pr ? rvB(f) : ''}</div>${pr ? '<div class="bn-s"><b class="bn-lb e">내리는 곳</b></div>' : ''}${pr && pr.door && pr.t === 1 ? `<div class="bn-s"><b>내리는 문: ${pr.door}</b></div>` : ''}<div class="bn-s" style="margin-top:8px">${tx}${c && g.left != null && !g.far ? '' : `<br>도보 ${m ? mTxt(m) + ' · ' : ''}<b>${minTxt(mi)}</b>`}</div>${K.length === 1 ? `</div>${K[0]}</div>` : K.length ? `<div class="bn-k2">${K.join('')}</div>` : ''}${c && g.left != null && !g.far ? `<div class="bn-lf"><b>${minTxt(mi)}</b> 남음 <span>${mTxt(m)}</span></div>` : ''}${r && r.near ? `<div class="bn-nr"><b>인근 주소${r.near.q ? `(${esc(r.near.q)})` : ''}로 안내 중</b><br>걷는 길이 거기까지만 있어요 · 목적지에서 약 ${mTxt(r.near.m)}</div>` : ''}${c ? `<div class="bn-bs"><button type="button" class="p" data-bn="arr">${to.dest ? '도착했어요' : `${to.t === 1 ? '역' : '정류장'}에 도착했어요`}</button></div>${nxHint(i)}` : ''}</div></div>` }); pc = '';
        return;
      }
      const s = g.s, ink = k.inkOn(g.color), st = `--c:${g.color};--ci:${ink};--lc:${ink === '#fff' ? g.color : 'var(--text)'};${ps}`, on = c && S.ph === 'on', b = g.board, sub = g.t === 1, n = g.stops.length - 1, pv = S.legs[i - 1], pr = pv && pv.k === 'ride' ? pv : null;
      const tag = sub ? `<span style="color:${ink === '#fff' ? g.color : 'var(--text)'}">${esc(g.name)}</span> ` : s.lanes.length && !isFar(g) ? s.lanes.slice(0, 4).map(x => `<button type="button" class="bn-no" data-bn="no" data-i="${i}" data-n="${esc(x)}" style="background:${kit().busC(s, x)}">${esc(noSay(kit().busLbl(s, x)))}</button>`).join('') : `<span>${esc(g.name)}</span> `;
      const show1 = (c && S.ph === 'wait') || (!g.dn && i > S.i);
      if (!on) O.push({ key: 'b' + i, cur: c && !on, h: `<div class="bn-r rd st${c && !on ? ' cur' : ''}${pst}${up}" style="${st}"><span class="nd c">${rIc(g)}</span>${cpH(isFar(g) ? farM(g) : k.taRide(s), 'hd')}<div class="in">${pr && !pr.dn ? `<div class="bn-s">${esc(pr.off.q)}에서 내려 바로 갈아타요</div>` : ''}<div class="bn-h"><b>${tag}${esc(b.q)}</b>${c ? (show1 && k.taOk(s) ? RF : '') : rvB(b)}</div><div class="bn-rl"><div><div class="bn-s"><b class="bn-lb">타는 곳</b>${b.no && !sub ? ` · 정류장 번호 ${esc(b.no)}` : ''}</div>${b.ex ? `<div class="bn-s">${kn(exN(b.ex) + '번 출구')}로 들어가세요</div>` : ''}`
        + `<div class="bn-s">${[sub && platform(s) ? `<b>${platform(s)}</b>` : '', s.nx ? `<b>${esc(sub ? k.stnName(s.nx) : s.nx)}</b> 방면` : ''].filter(Boolean).join(' · ')}${sub && (g.qo || g.qoA) ? `<br>${qoTx(g)}` : sub && s.door && S.legs.slice(i + 1).some(x => x.k === 'ride') ? `<br>빠른 환승: <b>${esc(s.door)}</b>` : ''}</div></div>${!c && show1 && k.taOk(s) ? RF : ''}</div>${show1 ? arrBox(g) : ''}`
        + (show1 && k.taOk(s) ? `<div class="bn-bs">${sub ? `<button type="button" data-bn="srt" data-i="${i}">실시간</button><button type="button" data-bn="stt" data-i="${i}">시간표</button>${smOk(b) ? smBtn(i, '노선도 미리보기') : ''}` : `<button type="button" data-bn="more" data-i="${i}">버스 도착정보 더보기 ${IC.go}</button>`}</div>` : '')
        + (c && !on ? `<div class="bn-bs"><button type="button" class="p" data-bn="on">탔어요</button></div>${nxHint(i)}` : '') + '</div></div>' });
      const key = 'r' + i, op = S.op.has(key), far = isFar(g), lf = on ? g.leftMin || g.min : far ? farM(g) : k.taRide(s), nx = g.nxI || 1;
      O.push({ key, cur: on, h: `<div class="bn-r rd${on ? ' cur' : ''}${pst}" style="${st}">${on ? cpH(lf, 'ct') : ''}<div class="in">${on ? `<div class="bn-h"><b>${tag}${esc(g.off.q)}까지</b>${rvB(g.off)}</div><div class="bn-lf">${far ? `<b>약 ${minTxt(lf)}</b> 남음` : `<b>${g.leftN || n}개 ${unit(g)}</b> 남음 <span>${minTxt(lf)}</span>`}</div>${g.qo || g.qoA ? `<div class="bn-s">${qoTx(g)}</div>` : ''}` : ''}${far ? on ? g.tr ? `<div class="bn-s">${g.lv && !g.lv.dn ? `<b>${clock(g.lv.a)} 도착 예정</b>${g.lv.lo ? ` · ${esc(g.lv.lo)}${g.lv.b ? ` (${clock(g.lv.b)} 위치)` : ''}` : ''}` : `${clock(g.tr.a)} 도착 (시간표)`}</div>` : '' : `<div class="bn-s">약 ${minTxt(farM(g))} 이동</div>` : `<button type="button" class="bn-mv${op ? ' op' : ''}" data-bn="op" data-k="${key}">${on ? `남은 ${unit(g)} 보기` : `${n}개 ${unit(g)} 이동`} ${IC.dn}</button>`}`
        + (op ? `<ol class="bn-ls">${g.stops.map((x, m) => m === 0 || m === n || (on && m < nx) ? '' : `<li class="${on && m < nx ? 'p' : on && m === nx ? 'n' : ''}">${esc(sub ? k.stnName(x.n) : x.n)}${on && m === nx ? ' <small>다음</small>' : ''}</li>`).join('')}</ol>` : on && !far && g.stops[nx] ? `<div class="bn-s">다음 ${unit(g)}: <b>${esc(sub ? k.stnName(g.stops[nx].n) : g.stops[nx].n)}</b></div>` : '')
        + (on ? `<div class="bn-bs">${sub && smOk(b) ? smBtn(i, '노선도') : ''}${g.auto && (!g.said.a1 || Date.now() - g.auto < 120000) ? '<button type="button" data-bn="nob">아직 안 탔어요</button>' : ''}<button type="button" class="p" data-bn="offb">내렸어요</button></div>${nxHint(i)}` : '') + '</div></div>' });
      pc = g.color; const nl = S.legs[i + 1]; if (!nl) { O.push({ key: 'e' + i, h: `<div class="bn-r st en up" style="${st}--pc:${g.color}"><span class="nd">${IC.walk}</span><div class="in"><div class="bn-h"><b>${esc(g.off.q)}</b>${rvB(g.off)}</div><div class="bn-s"><b class="bn-lb e">내리는 곳</b></div>${g.door ? `<div class="bn-s"><b>내리는 문: ${g.door}</b></div>` : ''}</div></div>` }); pc = ''; }
    });
    O.push({ key: 'z', h: `<div class="bn-r en${S.fin ? ' cur' : ''}" style="--c:#e5484d"><span class="nd c">${IC.flag}</span><div class="in"><div class="bn-h"><b>${esc(S.b.q)} 도착</b>${rvB(S.b)}</div>${S.fin ? '<div class="bn-bs"><button type="button" class="p" data-bn="fin">끝내기</button></div>' : ''}</div></div>` });
    return O;
  }
  function rowsPaint() {
    const O = rows(), bd = U.q('.bn-bd'); S.rowsO = O;
    while (bd.children.length > O.length) bd.lastChild.remove();
    O.forEach((o, i) => { if (U.rows[i] === o.h && bd.children[i]) return; U.rows[i] = o.h; const t = document.createElement('div'); t.innerHTML = o.h; if (bd.children[i]) bd.replaceChild(t.firstChild, bd.children[i]); else bd.appendChild(t.firstChild); }); U.rows.length = O.length;
  }
  function scrollCur(force) { if (!U.shown || !S || !S.rowsO || (!force && Date.now() - (U.tch || 0) < 8000)) return; rowsPaint(); const i = S.rowsO.findIndex(o => o.cur), bd = U.q('.bn-bd'), n = bd.children[S.fin ? S.rowsO.length - 1 : i]; if (n) bd.scrollTo({ top: Math.max(0, n.offsetTop - bd.offsetTop - 4), behavior: force ? 'auto' : 'smooth' }); }
  function foot() {
    const g = cur(), k = kit(), nr = S.legs.slice(S.i + (S.ph === 'on' ? 1 : 0)).find(x => x.k === 'ride' && !x.dn);
    set(U.q('.hn'), S.fin ? '안내를 마쳤어요' : S.ph === 'on' ? esc(`내리는 곳 · ${g.off.q}`) + (nr ? ` · 다음 ${esc(nmSay(nr))}` : '') : g.k === 'walk' ? (g.rt && g.rt.near ? '인근 주소로 안내 중' : esc(`${g.to.q}까지 걷기`)) + (nr ? ` · 다음 ${esc(nmSay(nr))}` : '') : esc(`타는 곳 · ${g.board.q}`));
    set(U.q('.bn-ft > button'), S.walk || S.fin ? '닫기' : '안내 종료');
    const T = S.legs.map(x => Math.max(1.5, x.min)), sum = T.reduce((a, b) => a + b, 0); let fr = 0; if (g.k === 'walk') { const all = g.rt && g.rt.st === 'ok' ? g.rt.line.len : g.m || 1; fr = g.left != null ? 1 - Math.min(1, g.left / Math.max(1, all)) : 0; } else if (S.ph === 'on') fr = Math.min(1, g.prog / Math.max(1, g.line.len)); if (S.fin) fr = 1;
    const p = U.q('.bn-pg'); set(p, S.legs.map((x, i) => `<span class="${x.k === 'walk' ? 'w' : ''}${x.dn ? ' d' : ''}" data-bn="seg" data-i="${i}" style="flex-grow:${T[i]};${x.k === 'ride' ? `--c:${x.color};--ci:${k.inkOn(x.color)}` : ''}"><i>${x.k === 'walk' ? IC.walk : rIc(x)}</i></span>`).join('') + `<em>${IC.arw}</em>`);
    const sp = p.children[S.i], em = p.lastChild; if (sp && em) em.style.left = `${Math.round(sp.offsetLeft + 12 + (sp.offsetWidth - 14) * fr)}px`;
  }
  // ---------- 🔊 안내 음량 (빙구네비 스피커 버튼과 같음): 누르면 음량 막대 + [음소거] · 4초 뒤나 바깥을 누르면 닫힘 · 음량은 빙구네비와 같이 씀 ----------
  function muteSet(on) { S.vo = !on; lset('bn.vo', S.vo ? '1' : '0'); if (on) navKit.say('', true); volPaint(); paint(); }
  function volClose() { clearTimeout(U.vT); if (U.vp) U.vp.hidden = true; }
  function volKeep() { clearTimeout(U.vT); U.vT = setTimeout(volClose, 4000); }
  function volPaint() { const p = U.vp; if (!p || p.hidden || !S) return; const n = S.vo ? Math.round(kit().volGet() * 100) : 0, m = p.querySelector('button'); p.style.setProperty('--v', n + '%'); p.querySelector('.vv').textContent = S.vo ? n + '%' : '꺼짐'; m.textContent = S.vo ? '음소거' : '소리 켜기'; m.classList.toggle('on', !S.vo); }
  function volOpen() {
    if (!U.vp) {
      const p = U.vp = document.createElement('div'); p.className = 'hj-volp bn-volp'; p.hidden = true; p.innerHTML = '<span class="vv"></span><div class="vb" role="slider" aria-label="안내 음량" aria-valuemin="0" aria-valuemax="100"><i></i><u></u></div><button type="button" data-bn="volm"></button>'; U.el.appendChild(p);
      const bar = p.querySelector('.vb'); let on = false, from = 1; const mv = e => { const r = bar.getBoundingClientRect(), v = Math.round(Math.max(0, Math.min(1, (r.bottom - e.clientY) / r.height)) * 20) / 20; if (v <= 0) { if (S.vo) { kit().volSet(from); muteSet(true); } } else { kit().volSet(v); if (!S.vo) muteSet(false); else volPaint(); } };
      bar.addEventListener('pointerdown', e => { e.preventDefault(); on = true; from = kit().volGet(); clearTimeout(U.vT); try { bar.setPointerCapture(e.pointerId); } catch {} mv(e); }); bar.addEventListener('pointermove', e => { if (on) mv(e); });
      const end = () => { if (!on) return; on = false; kit().volSet(kit().volGet(), true); if (S && S.vo) navKit.say('이 크기로 안내할게요'); volKeep(); }; bar.addEventListener('pointerup', end); bar.addEventListener('pointercancel', end);
      U.el.addEventListener('pointerdown', e => { if (!p.hidden && !e.target.closest('.hj-volp, [data-bn="vo"]')) volClose(); }, true);
    }
    if (!U.vp.hidden) { volClose(); return; } const r = U.q('.vo').getBoundingClientRect(); U.vp.hidden = false; U.vp.style.top = (r.bottom + 8) + 'px'; U.vp.style.right = Math.max(6, innerWidth - r.right - 4) + 'px'; volPaint(); volKeep();
  }
  // ---------- 누르기 ----------
  function click(e) {
    if (U.as && e.target === U.as) { asClose(); return; }
    const b = e.target.closest('[data-bn]'); if (!b || !S) return; e.stopPropagation();
    const a = b.dataset.bn, k = kit(), g = S.legs[+b.dataset.i];
    if (a === 'bk') back(); else if (a === 'end') { const s0 = S; if (S.walk || S.fin) endAll(); else yn('안내를 끝낼까요?', { yes: '끝내기', no: '계속 안내' }).then(y => { if (y && S === s0) endAll(); }); } else if (a === 'fin') endAll();
    else if (a === 'map') { U.cl = !U.cl; mapH(true); } else if (a === 'vo') volOpen(); else if (a === 'volm') { muteSet(S.vo); volKeep(); }
    else if (a === 'up') { U.up = !U.up; lset('bn.up', U.up ? '1' : '0'); U.follow = true; U.cK = ''; nbClear(); nbShow(); rotSync(); cam(); kit().toast(U.up ? '진행 방향이 위로' : '북쪽이 위로'); } else if (a === 'zi' || a === 'zo') { if (U.map) { U.map.setZoom(U.map.getZoom() + (a === 'zi' ? 1 : -1)); U.cK = ''; } } else if (a === 'look') { if (!U.mb) { U.look = U.look === 'map' ? 'vw' : 'map'; lset('bn.look', U.look); nbClear(); mapKill(); rotSync(); mapOn(); } } else if (a === 'nb') nbRun(b.dataset.c); else if (a === 'nbx') { if (U.nb) nbRun(U.nb.c); else { U.nbF = !U.nbF; lset('bn.nbf', U.nbF ? '1' : null); nbShow(); } /* (1210-545) 주변 찾기 접힘은 U.nbF: U.nf(더 빠른 길 알림)와 이름이 겹쳐 'undefined분 먼저 도착하는 경로'가 뜨던 것 */ } else if (a === 'ncx') U.q('.bn-nc').hidden = true;
    else if (a === 'loc') { U.follow = true; U.fk = U.cK = ''; nbClear(); nbShow(); cam(); } else if (a === 'on') board(); else if (a === 'nob') unboard(true); else if (a === 'offb') alight(); else if (a === 'arr') arrive(); else if (a === 'refind') refind(); else if (a === 'here2') reHere(); else if (a === 'odgo') odGo(); else if (a === 'asky') askDo(true); else if (a === 'askn') askDo(false);
    else if (a === 'here') { const c = cur(); c.from = null; loadWalk(c); paint(); }
    else if (a === 'op') { const q = b.dataset.k; if (S.op.has(q)) S.op.delete(q); else S.op.add(q); paint(); }
    else if (a === 'rv') k.rview({ q: b.dataset.q, lat: +b.dataset.a, lng: +b.dataset.o });
    else if (a === 'rf') { b.classList.remove('sp'); void b.offsetWidth; b.classList.add('sp'); if (U.as) asLoad(true); else { S.legs.slice(S.i + 1).filter(x => x.k === 'ride' && k.taOk(x.s)).forEach(x => k.taFetch(x.s, true).then(paint, () => {})); /* (1210-472) 나중에 갈아탈 차도 같이 */ if (cur() && cur().k === 'ride' && S.ph !== 'on') arrivals(true); U.cd = 30; cdPaint(); } }

    else if (a === 'more') asOpen(g); else if (a === 'asx') asClose(); else if (a === 'no') k.lpBus(g.s, b.dataset.n, S.p, g.j); else if (a === 'srt') k.lpStep(S.p, g.j); else if (a === 'stt') k.subTt(g.s); else if (a === 'smap') k.subMap(smPos(g));
    else if (a === 'seg') { const i = +b.dataset.i; const s0 = S; if (i < S.i) yn(`${S.legs[i].k === 'walk' ? S.legs[i].to.q + '까지 걷기' : nmSay(S.legs[i]) + ' 타기'} 단계로 돌아갈까요?`).then(y => { if (!y || S !== s0 || i >= S.i) return; const f0 = S.fin; S.fin = false; S.aliT = 0; S.legs.forEach((x, n) => { if (n >= i) x.dn = false; }); go(i, true); if (f0) gpsOn(); }); }
    else if (a === 'chg') asChange(+b.dataset.x); else if (a === 'asno') { const r = (U.ad.R || U.ad.M || [])[+b.dataset.x]; if (r) k.lpRoute(U.ad.stop, r.r, U.ad.g.s); }
  }
  // ---------- 🚏 버스 도착정보 더보기 ----------
  function asOpen(g) { if (U.as) asClose(); const d = document.createElement('div'); d.className = 'bn-as'; U.ad = { g, stop: null, R: null }; U.as = d; U.ac = 30;
    d.innerHTML = `<div class="bn-ai"><div class="bn-gr"><i></i></div><div class="bn-ah"><span><b>${esc(g.board.q)}</b><small>${[g.board.no, g.s.nx ? g.s.nx + ' 방면' : ''].filter(Boolean).map(esc).join(' | ')}</small></span><button type="button" data-bn="asx" aria-label="닫기">${IC.x}</button></div><div class="bn-al"><div class="sn">도착 정보 받는 중…</div></div>${RF}</div>`;
    const rf = d.querySelector('.bn-rf'); rf.hidden = false;
    U.el.appendChild(d); let y0 = null; const gr = d.querySelector('.bn-gr'), box = d.querySelector('.bn-ai'); gr.addEventListener('pointerdown', e => { y0 = e.clientY; gr.setPointerCapture(e.pointerId); }); gr.addEventListener('pointermove', e => { if (y0 != null) box.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; }); gr.addEventListener('pointerup', e => { if (y0 != null && e.clientY - y0 > 70) asClose(); else box.style.transform = ''; y0 = null; });
    clearInterval(U.at); U.at = setInterval(() => { if (!U.as || document.hidden) return; /* (1210-519) 앱이 가려진 동안에는 이 창을 새로 안 받음 */ U.ac--; if (U.ac <= 0) asLoad(); cdPaint(); }, 1000); cdPaint(); asLoad(); }
  function asClose() { if (!U.as) return; clearInterval(U.at); U.as.remove(); U.as = null; U.ad = null; }
  async function asLoad() {
    const d = U.ad, k = kit(); if (!d || d.busy) return; d.busy = true; U.ac = 30; cdPaint(); if (cur() === d.g && S.ph === 'wait') arrivals(true); // 뒤의 안내 화면과 시간이 어긋나지 않게 같이 새로
    try { if (!d.stop) d.stop = await k.stopOf(d.g.s); const R = await k.stArr(d.stop); if (U.ad !== d) return; d.err = ''; d.all = R; if (!d.R) { const M = new Set(d.g.s.lanes.map(k.gjNo)); d.M = await k.sameBus(d.g.s, R.filter(r => M.has(k.gjNo(r.no)))); if (U.ad !== d) return; asPaint(); } d.R = await k.sameBus(d.g.s, R); }
    catch (e) { d.err = e.message || '도착 정보를 못 받았어요'; }
    d.busy = false; if (U.ad === d) asPaint();
  }
  function asPaint() {
    const d = U.ad, k = kit(), now = Date.now(); if (!d) return; const L = U.as.querySelector('.bn-al'); if (!d.all) { L.innerHTML = `<div class="sn">${esc(d.err || '도착 정보 받는 중…')}</div>`; return; }
    const c = d.g.color, Q = d.R || d.M || []; let h = ''; // (1210-392) 정류장의 모든 버스를 보여 주던 '곧 도착' 줄은 뺌: 탈 버스와 같은 곳에 내리는 버스만
    {
      const T = Q.map(x => { const a = k.taShow({ arr: x.r.arr }, now - 20000, 0).show; x.a = a; x.w = a[0] ? Math.max(0, (a[0].t - now) / 60000) : null; x.e = x.w == null ? 1e9 : x.w + x.min; return x; }), mx = Math.max(1, ...T.filter(x => x.w != null).map(x => x.e)), best = Math.min(...T.map(x => x.e));
      const row = x => { const i = Q.indexOf(x), a = x.a[0], ab = a && (a.k === 'est' || (a.k === 'pos' && !a.ch)) ? '약 ' : '', col = k.stColor(x.r.tp), b = x.a[1]; return `<div class="bn-ab" style="--c:${x.mine ? c : col};--ci:${k.inkOn(x.mine ? c : col)}"><div class="t"><button type="button" class="bn-no" data-bn="asno" data-x="${i}" style="background:var(--c);color:var(--ci)!important">${esc(noSay(x.r.no))}</button>${a ? `<b>${x.w < 1 ? '곧 도착' : ab + k.taMin(a.t)}</b><span>${[a.left ? a.left + '정류장 전' : '', a.cg || ''].filter(Boolean).join(' · ')}</span>` : `<span>${x.r.end ? '운행 종료' : '오는 차 정보 없음'}</span>`}${x.e === best && T.length > 1 && best < 1e8 ? '<em>먼저 내려요</em>' : ''}</div>${x.off ? `<div class="of">${offTx(x.off)}</div>` : ''}`
        + (a ? `<div class="bn-br"><i style="width:${(x.w / mx * 62).toFixed(1)}%"></i><u style="width:${(x.min / mx * 62).toFixed(1)}%">${minTxt(x.min)}</u><s>${clock(now + x.e * 60000)} 내림</s></div>` : '') + `<div class="ft"><span>${b ? `다음 ${b.k === 'real' ? '' : '약 '}${k.taMin(b.t)}` : ''}</span>${x.mine ? '' : `<button type="button" data-bn="chg" data-x="${i}">이 버스로 바꾸기</button>`}</div></div>`; };
      const M = T.filter(x => x.mine), O = T.filter(x => !x.mine).sort((x, y) => x.e - y.e); h += M.map(row).join('') || `<div class="sn">${esc(nmSay(d.g))} 도착 정보가 없어요</div>`; h += '<h4>같은 곳에 내리는 다른 버스</h4>' + (!d.R ? '<div class="sn" style="border:0;color:var(--muted)">찾는 중…</div>' : O.length ? O.map(row).join('') : '<div class="sn" style="border:0;color:var(--muted)">없어요</div>');
    }
    const y = L.scrollTop; L.innerHTML = h; L.scrollTop = y;
  }
  function asChange(i) { // 이 버스로 바꾸기: 타는 곳·내리는 곳은 그대로, 버스 번호만
    const x = (U.ad.R || U.ad.M || [])[i], g = U.ad.g; if (!x) return; asClose(); swap(g, x.r, x.min, x.off);
  }
  const offTx = f => `${f.m}m 떨어진 <b>${esc(f.to)}</b>에서 내려요`;
  // (1210-449) 내리는 정류장이 다른 버스로 바꿈(f) · 다시 원래 정류장에 서는 버스로 바꿈(f 없음): 내리는 곳 · 지나는 정류장 · 그 뒤 걷기까지 같이. s.oq = 원래 내릴 곳 { f 값들, t 타는 시간, w 원래 걷기 }
  function offMove(g, f, p) {
    const s = g.s, i = S.legs.indexOf(g), w = S.legs[i + 1], wj = w && w.ws ? p.steps.indexOf(w.ws) : -1, K = ['to', 'qars', 'qsid', 'qx', 'qy', 'ps', 'pl', 'n'];
    const oq = s.oq || { f: Object.fromEntries(K.map(q => [q, s[q]])), t: kit().taRide(s), w: w && w.k === 'walk' ? [w.min, w.m] : null };
    g.s = f ? { ...s, to: f.to, qars: f.ars, qsid: f.id, qx: f.x, qy: f.y, n: f.st.length - 1, ps: f.st.map(x => x[0]), pl: f.st.map(x => x.slice(1)), oq } : { ...s, ...oq.f, oq: undefined };
    g.off = busOff(g.s); g.stops = stopsOf(g.s); setLine(g, g.stops.map(x => [x.lat, x.lng]));
    Object.assign(g, { prog: 0, lp: 0, lt: Date.now(), near: 1e9, said: {}, snap: null, lo: null, leftN: null, leftMin: null });
    if (w && w.k === 'walk') { // 그 뒤 걷기
      const d = dist(g.off, w.to), m = Math.round(d * 1.2); w.from = g.off; w.rt = null; [w.min, w.m] = !f && oq.w ? oq.w : [Math.max(1, Math.round(m / 67)), m];
      if (wj >= 0) p.steps[wj] = w.ws = { ...w.ws, min: w.min, m: w.m }; else if (w.auto && w.last && d <= 40) S.legs.splice(i + 1, 1);
    } else if (!w) { const d = dist(g.off, S.b); if (d > 40) S.legs.push({ k: 'walk', min: Math.max(1, Math.round(d * 1.2 / 67)), m: Math.round(d * 1.2), from: g.off, to: { q: S.b.q, lat: S.b.lat, lng: S.b.lng, dest: 1 }, last: true, auto: 1 }); }
  }
  function swap(g, r, min, f) {
    const k = kit(), id = /^\d+$/.test(r.rid) && r.src === 'gj' ? 'KJB' + r.rid : r.src === 'gg' ? 'GGB' + r.rid : r.rid;
    const p = { ...S.p, steps: S.p.steps.slice() }, mv = !!(f || g.s.oq); if (mv) offMove(g, f, p);
    g.s = { ...g.s, lanes: [r.no], bl: [{ no: r.no, id }], livs: undefined, iv: r.iv || 0, min }; g.min = min; g.name = k.stepName(g.s); g.buses = null;
    p.steps[g.j] = g.s; S.p = p; if (mv) lanes(); k.toast(`${josa(nmSay(g), '으로', '로')} 바꿨어요${mv ? ` · ${g.off.q}에서 내려요` : ''}`); if (cur() === g) { if (S.ph !== 'on') arrivals(true); } else k.taFetch(g.s, true).then(paint, () => {}); save(); drawMap(); paint();
  }
  // =====================================================================
  // 위 지도: 빙구네비 스카이뷰와 같은 엔진(MapLibre) + 브이월드 위성사진. 지도가 돌아도 이름표·글자는 똑바로
  //   모양(bn.look): 'vw' 사진 · 'map' 그림 지도. 브이월드가 안 되면 이번에는 그림 지도로
  // =====================================================================
  const XY = p => [p[1], p[0]], fc = f => ({ type: 'FeatureCollection', features: f || [] });
  const fLine = (P, q) => ({ type: 'Feature', properties: q, geometry: { type: 'LineString', coordinates: P.map(XY) } });
  const zOf = (lv, lat) => Math.log2(78271.517 * Math.cos(lat * Math.PI / 180) * 8) - lv; // 카카오 단계 → 줌 (1단계 = 1px에 0.25m)
  const KO = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
  const vwStyle = (u, us) => { // us: 선명 효과를 넣은 사진 (네비 '사진 선명도'의 '더 선명'과 같음 · 안내 지도는 늘 이것)
    const tx = (id, sl, minzoom, filter, size, color, more) => ({ id, type: 'symbol', source: 'om', 'source-layer': sl, minzoom, filter, layout: { 'text-field': KO, 'text-font': ['Noto Sans Bold'], 'text-size': size, 'text-max-width': 8, 'text-padding': 6, ...more }, paint: { 'text-color': color, 'text-halo-color': 'rgba(0,0,0,.82)', 'text-halo-width': 1.5 } });
    return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      sources: { vwb: { type: 'raster', tiles: [u], tileSize: 1024, minzoom: 6, maxzoom: 17 }, vw: { type: 'raster', tiles: [us], tileSize: 128, minzoom: 6, maxzoom: 19 }, om: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#2b332b' } },
        { id: 'vwb', type: 'raster', source: 'vwb', paint: { 'raster-fade-duration': 0 } }, { id: 'vw', type: 'raster', source: 'vw', paint: { 'raster-fade-duration': 0 } },
        tx('t-rd', 'transportation_name', 14.5, ['has', 'name'], 11.5, '#ffe9a8', { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-rotation-alignment': 'viewport' }),
        tx('t-poi', 'poi', 15, ['has', 'name'], 11.5, '#ffffff', { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] }),
        tx('t-pl', 'place', 9, ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'quarter', 'neighbourhood', 'village']]], 13.5, '#ffffff')] };
  };
  function mapKill() { if (!U.map) return; cancelAnimationFrame(U.rf); U.rf = 0; cpSet(false); U.ov = []; U.bus = []; U.me = null; try { if (U.nv) U.nv.destroy(); else U.map.remove(); } catch {} U.nv = null; U.map = null; U.main = null; set(U.q('.bn-map'), ''); }
  // 걷는 동안은 폰 화면 해상도 그대로(가장 선명), 타고 가는 동안은 네비에서 정한 해상도(덜 뜨거움)
  const pxNow = () => S && cur() && cur().k === 'walk' ? window.devicePixelRatio || 1 : kit().px() || window.devicePixelRatio || 1;
  function pxSync() { const r = pxNow(); if (U.map && U.pr !== r) { U.pr = r; try { U.map.setPixelRatio(r); } catch {} } }
  // (1210-417) '지도'는 네이버 지도 (네이버 클라우드 Dynamic Map · GL 벡터 지도). 안쪽 지도 엔진(getMapbox)에 우리 선·표시를 그대로 얹음
  //   네이버가 못 오면(인증 실패 · 12초) 예전 그림 지도(오픈프리맵). 회전·기울이기 손짓은 네이버 기본값(끔) · 방향은 우리가 jumpTo bearing으로
  // (1210-418) 네이버 지도 파일은 [지도] 탭(map.js)과 같이 씀 → 한 번만 받음 (GL 지도 + 거리뷰)
  const NV_ID = '4uiplnsawv';
  const nvLoad = () => window.__nvP || (window.__nvP = new Promise((ok, no) => {
    window.navermap_authFailure = () => { window.__nvBad = true; };
    const s = document.createElement('script'); s.src = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NV_ID}&submodules=gl,panorama`; s.onload = () => ok(); s.onerror = () => { window.__nvP = null; s.remove(); no(new Error('nv')); }; document.head.appendChild(s);
  }));
  const nvWait = (f, ms) => new Promise((ok, no) => { const t0 = Date.now(), t = setInterval(() => { if (f()) { clearInterval(t); ok(); } else if (U.nvBad || window.__nvBad || Date.now() - t0 > ms) { clearInterval(t); no(new Error('nv')); } }, 100); });
  async function nvMake(box, p) {
    await nvLoad(); await nvWait(() => naver.maps.VectorMapType, 8000); // GL 부분(maps-gl.js)이 따로 옴
    const nv = new naver.maps.Map(box, { center: new naver.maps.LatLng(p.lat, p.lng), zoom: zOf(3, p.lat), gl: true, minZoom: 6, maxZoom: 20, scaleControl: false, mapDataControl: false, zoomControl: false });
    try { await nvWait(() => nv.isGLReady && nv.isGLReady() && nv.getMapbox() && nv.getMapbox().isStyleLoaded(), 12000); } catch (e) { try { nv.destroy(); } catch {} throw e; }
    const mb = nv.getMapbox(), ui = mb._getUIString; if (ui) mb._getUIString = function (k) { try { return ui.call(this, k); } catch { return ''; } }; // 우리 표지(Marker)가 묻는 글자가 네이버 엔진에 없음
    try { mb.setMaxPitch(0); } catch {}
    return nv;
  }
  async function mapOn() {
    if (U.map || U.mb || !U.el) { if (U.map) { relay(); drawMap(); } return; } U.mb = true;
    const k = kit(), p = (S && S.pos) || (S && S.b) || { lat: 35.16, lng: 126.85 }; let m = null;
    try {
      const ML = await k.ml(); U.ML = ML; let vw = U.look !== 'map'; if (vw) { try { await k.vwOk(p); } catch { vw = false; kit().toast('브이월드 사진이 안 와서 그림 지도로 보여 드려요'); } }
      const box = document.createElement('div'); box.className = 'bn-ml'; U.q('.bn-map').replaceChildren(box); U.box = box;
      if (!vw && !U.nvBad && !window.__nvBad) try { const nv = await nvMake(box, p); U.nvw = nv; m = nv.getMapbox(); } catch { U.nvBad = true; box.replaceChildren(); box.removeAttribute('style'); kit().toast('네이버 지도가 안 와서 예전 지도로 보여 드려요'); }
      if (!m) { m = new ML.Map({ container: box, style: vw ? vwStyle(k.vwUrl, k.vwSh()) : k.mlStyle, center: [p.lng, p.lat], zoom: zOf(3, p.lat), maxZoom: 20, minZoom: 6, maxTileCacheSize: 48, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, localIdeographFontFamily: 'sans-serif', fadeDuration: 0, pixelRatio: pxNow() }); U.pr = pxNow();
      m.touchZoomRotate.enable({ around: 'center' }); m.touchZoomRotate.disableRotation(); m.scrollZoom.enable({ around: 'center' }); // (1210-409) 두 손가락 확대는 내 점(지도 가운데) 기준 → 따라가기 그대로
      await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), 20000); m.once('load', () => { clearTimeout(t); ok(); }); }); }
      layers(m, vw, !!U.nvw); const pt = U.nvw ? null : m.painter; if (pt && !pt._hjMv) { const r0 = pt.render; pt._hjMv = 1; pt.render = function (s, o) { return r0.call(this, s, { ...o, moving: true }); }; } // 사진 조각을 화소 칸에 맞추느라 흔들리지 않게 (빙구네비와 같음)
    } catch { const nv = U.nvw; U.nvw = null; try { if (nv) nv.destroy(); else if (m) m.remove(); } catch {} U.mb = false; kit().toast('지도를 못 불러왔어요 · 안내는 그대로 돼요'); return; }
    const nv = U.nvw; U.nvw = null; U.mb = false; if (!S || !U.el) { try { if (nv) nv.destroy(); else m.remove(); } catch {} return; } U.map = m; U.nv = nv;
    // (1210-409) 한 손가락으로 끌면 따라가기만 멈춤(12초 뒤 돌아옴) · 방향은 계속 돎(U.dg) · 두 손가락(확대)은 따라가기 안 멈춤
    const dgS = e => { const t = e && e.originalEvent && e.originalEvent.touches; if (t && t.length > 1 || nv && U.hand > 1) return; U.follow = false; U.dg = true; U.dgT = Date.now(); U.fT = Date.now(); U.q('[data-bn="loc"]').classList.remove('on'); }, dgE = () => { U.fT = Date.now(); };
    if (nv) { naver.maps.Event.addListener(nv, 'dragstart', dgS); naver.maps.Event.addListener(nv, 'dragend', dgE); } else { m.on('dragstart', dgS); m.on('dragend', dgE); } // 네이버 지도는 손짓을 네이버가 받음
    const pan = on => { try { if (nv) nv.setOptions({ draggable: on }); else m.dragPan[on ? 'enable' : 'disable'](); } catch {} };
    // 손가락이 닿아 있는 동안은 따라가기를 쉼 (매 화면 다시 맞추면 끌기가 시작도 전에 취소됨)
    const cv = nv ? U.box : m.getCanvasContainer(), fin = e => { U.hand = [...e.touches].filter(t => cv.contains(t.target)).length;
      if (U.hand >= 2) { if (!U.follow && U.dgT && Date.now() - U.dgT < 600) { U.follow = true; U.dg = false; U.q('[data-bn="loc"]').classList.add('on'); } if (U.follow) pan(false); } // 두 번째 손가락이 조금 늦게 닿아 끌기로 잡혔으면 되돌림 · 확대하는 동안 지도가 밀리지 않게
      else if (!U.hand) pan(true); };
    ['touchstart', 'touchend', 'touchcancel'].forEach(n => cv.addEventListener(n, fin, { passive: true })); cv.addEventListener('mousedown', () => { U.hand = 1; addEventListener('mouseup', () => { U.hand = 0; }, { once: true }); });
    drawMap();
  }
  // 경로선 · 정류장 점 · 화살표 층 (길 이름표 밑에 선, 그 위에 글자)
  function layers(m, vw, nv) {
    const L = m.getStyle().layers, FT = nv ? ['NotoSansCJKkr-Bold-Complete'] : ['Noto Sans Bold']; if (nv) vw = true; // 네이버: 글자·길 이름은 네이버 그대로 · 글꼴은 네이버 것
    for (const x of L) if (x.type === 'symbol' && x['source-layer'] === 'transportation_name') { try { m.setLayoutProperty(x.id, 'visibility', 'none'); } catch {} } // (1210-407) 길 이름(광산로 · 어등대로 등)은 안 보임
    if (!vw) for (const x of L) if (x.type === 'symbol' && x.layout && x.layout['text-field'] && x['source-layer'] !== 'housenumber' && !/shield/.test(x.id)) { try { m.setLayoutProperty(x.id, 'text-field', KO); if (x.layout['symbol-placement']) m.setLayoutProperty(x.id, 'text-rotation-alignment', 'viewport'); } catch {} }
    const lastLine = L.reduce((a, x, i) => x.type === 'line' ? i : a, -1), f = (L.find((x, i) => i > lastLine && x.type === 'symbol') || {}).id, rd = { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['get', 'z'] };
    ['bnl', 'bnp', 'bns'].forEach(s => m.addSource(s, { type: 'geojson', data: fc() }));
    const ln = (id, src, k, layout, paint) => m.addLayer({ id, type: 'line', source: src, ...(k ? { filter: ['==', ['get', 'k'], k] } : {}), layout, paint }, f);
    ln('bn-w1', 'bnl', 'w', rd, { 'line-color': '#ffffff', 'line-width': 10, 'line-opacity': ['*', 0.85, ['get', 'o']] });
    ln('bn-w2', 'bnl', 'w', rd, { 'line-color': WALK, 'line-width': 6.5, 'line-dasharray': [0, 1.55] });
    ln('bn-w3', 'bnl', 'wd', rd, { 'line-color': WALK, 'line-width': 4, 'line-dasharray': [0, 2.4], 'line-opacity': 0.6 }); // 길이 없는 곳을 잇는 흐린 점선
    ln('bn-r1', 'bnl', 'r', rd, { 'line-color': '#ffffff', 'line-width': ['+', ['get', 'w'], 4], 'line-opacity': ['get', 'o'] });
    ln('bn-r2', 'bnl', 'r', rd, { 'line-color': ['get', 'c'], 'line-width': ['get', 'w'], 'line-opacity': ['get', 'o'] });
    ln('bn-ps', 'bnp', '', { 'line-join': 'round', 'line-cap': 'round' }, { 'line-color': '#c3c9d1', 'line-width': 9, 'line-opacity': 0.9 });
    const c = document.createElement('canvas'); c.width = c.height = 28; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(9, 6); x.lineTo(18, 14); x.lineTo(9, 22); x.stroke(); m.addImage('bn-cv', x.getImageData(0, 0, 28, 28), { pixelRatio: 2 });
    m.addLayer({ id: 'bn-cv', type: 'symbol', source: 'bnl', filter: ['==', ['get', 'cur'], 1], layout: { 'symbol-placement': 'line', 'symbol-spacing': 46, 'icon-image': 'bn-cv', 'icon-size': 0.72, 'icon-rotation-alignment': 'map', 'icon-keep-upright': false, 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-padding': 0 } });
    m.addLayer({ id: 'bn-dt', type: 'circle', source: 'bns', minzoom: 12, paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-width': 2.5, 'circle-stroke-color': ['get', 'c'] } });
    m.addLayer({ id: 'bn-dl', type: 'symbol', source: 'bns', minzoom: 14, layout: { 'text-field': ['get', 'n'], 'text-font': FT, 'text-size': 13, 'text-anchor': 'left', 'text-offset': [0.8, 0], 'text-max-width': 12, 'text-padding': 3 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#10202f', 'text-halo-width': 2 } });
  }
  // 글자표·버스·내 자리 (화면에 똑바로 서는 표시). a: 기준 자리('bottom' = 자리 위쪽에)
  const ovl = (la, lo, h, o = {}) => { const d = document.createElement('div'); d.className = 'bn-mk'; d.innerHTML = h; d._h = h; d.style.zIndex = o.z || 3; if (o.c) d.addEventListener('click', e => { e.stopPropagation(); o.c(); }); else d.style.pointerEvents = 'none'; return new U.ML.Marker({ subpixelPositioning: true, element: d, anchor: o.a || 'center', offset: o.a ? [0, -9] : [0, 0] }).setLngLat([lo, la]).addTo(U.map); };
  function drawMap() {
    pxSync();
    if (!U.map || !U.shown || !S || document.hidden) return; const k = kit(), F = [], D = []; U.ov.forEach(o => o.remove()); U.ov = []; U.main = null;
    const add = o => U.ov.push(o);
    S.legs.forEach((g, i) => { // (1210-394) 지금 단계만: 이미 지난 것과 앞으로 탈 것은 안 그림
      const c = i === S.i, o = 1; if (!c || S.fin) return;
      if (g.k === 'walk') { if (g.xf || g.dn) return; const nr = S.legs.slice(i + 1).find(x => x.k === 'ride'), pv = S.legs[i - 1], pin = (p, e, h) => add(ovl(p.lat, p.lng, `<div class="bn-pn" style="--c:${e ? e.color : '#1f6feb'}">${h}</div>`, { a: 'bottom', z: 12 }));
        if (g.to.t && g.to.lat != null) pin(g.to, nr, `${esc(g.to.q)}${g.to.ex ? kn(exN(g.to.ex) + '번 출구') : g.to.no ? kn(g.to.no) : ''}`); if (pv && g.from && g.from.ex && g.from.lat != null) pin(g.from, pv, `나가는 곳${kn(exN(g.from.ex) + '번 출구')}`); const P = g.rt && g.rt.st === 'ok' ? g.rt.P : g.from && g.from.lat != null ? [[g.from.lat, g.from.lng], [g.to.lat, g.to.lng]] : null; if (P && P.length > 1 && !(c && S.ph !== 'walk')) { F.push(fLine(P, { k: 'w', z: 1, o })); if (g.rt && g.rt.st === 'ok') for (const [x, y] of [[g.rt.a0, P[0]], [g.to, P[P.length - 1]]]) if (x && x.lat != null && dist(x, { lat: y[0], lng: y[1] }) > 8) F.push(fLine([[x.lat, x.lng], y], { k: 'wd', z: 0, o })); } return; }
      F.push(fLine(g.line.P, { k: 'r', c: g.color, w: c ? 9 : 6.5, z: c ? 3 : 2, o, cur: c ? 1 : 0 })); if (c) U.main = g; if (g.dn) return;
      if (c) { const n = g.stops.length - 1; g.stops.forEach((x, m) => { if (m && m < n) D.push({ type: 'Feature', properties: { c: g.color, n: x.n || '' }, geometry: { type: 'Point', coordinates: [x.lng, x.lat] } }); }); }
      if (!(c && S.ph === 'on')) add(ovl(g.board.slat, g.board.slng, `<div class="bn-pn" style="--c:${g.color}"><i>타는 곳</i>${esc(g.board.q)}</div>`, { a: 'bottom', z: c ? 12 : 8 })); add(ovl(g.off.slat, g.off.slng, `<div class="bn-pn e" style="--c:${g.color}"><i>내리는 곳</i>${esc(g.off.q)}</div>`, { a: 'bottom', z: c ? 11 : 8 }));
      if (c && S.ph === 'on') return; const md = at(g.line, g.line.len * 0.42); add(ovl(md.lat, md.lng, `<div class="bn-tg" style="--c:${g.color};--ci:${k.inkOn(g.color)}">${esc(nm(g))} · ${minTxt(k.taRide(g.s))}</div>`, { z: 10, c: () => g.t === 2 ? k.lpBus(g.s, g.s.lanes[0], S.p, g.j) : k.taOk(g.s) && k.lpStep(S.p, g.j) }));
    });
    add(ovl(S.b.lat, S.b.lng, `<div class="bn-pn" style="--c:#e5484d">도착 · ${esc(S.b.q)}</div>`, { a: 'bottom', z: 9 }));
    U.map.getSource('bnl').setData(fc(F)); U.map.getSource('bns').setData(fc(D)); U.pk = ''; U.map.getSource('bnp').setData(fc());
    busDraw(); U.fk = ''; U.cK = ''; meDraw();
  }
  function busDraw() { // 🚌 지금 오고 있는 버스
    U.bus.forEach(o => o.remove()); U.bus = []; const g = S && cur(); if (!U.map || !U.shown || !g || g.k !== 'ride' || S.ph !== 'wait' || !g.buses) return;
    const a = first(g); g.buses.forEach((b, i) => { if (!isFinite(b.la) || !isFinite(b.lo)) return; U.bus.push(ovl(b.la, b.lo, `<div class="bn-bus ${i ? 'l' : 'f'}" style="--c:${g.color}"><i>${IC.bus}</i>${g.s.lanes.length > 1 ? esc(kit().busLbl(g.s, b.no)) + ' · ' : ''}${b.left ? b.left + '정류장 전' : '도착'}${!i && a && a.t > Date.now() && (a.left || 0) === (b.left || 0) ? ` · ${kit().taMin(a.t)}` : ''}</div>`, { z: 20 - i, c: () => kit().lpBus(g.s, b.no, S.p, g.j) })); });
  }
  // 내 점이 갈 곳: 걸을 때 위치 오차로 앞뒤로 왔다 갔다 하지 않게 (길 위에서 12m 안쪽으로 뒤로 밀린 값 · 서 있을 때 4m 안쪽 움직임은 그대로 둠)
  //   다음 위치가 올 때까지의 시간에 맞춰 같은 빠르기로 옮김 (예전: 1초마다 빨라졌다 느려졌다 했음)
  function tqSet(g, q) {
    if (g.k === 'walk' && g.snap && g.rt) { const L = g.rt.line; if (U.dl === L && q.s < U.ds && U.ds - q.s < 12) return; U.dl = L; U.ds = q.s; } else U.dl = null;
    const o = U.tq; if (o && g.k === 'walk' && S.v < 0.5 && dist(o, q) < 4) return; if (o && o.lat === q.lat && o.lng === q.lng) return;
    const n = performance.now(); U.mD = Math.max(500, Math.min(1600, U.mT ? n - U.mT : 1000)) * 1.08; U.mT = n; U.mA = U.mq || null; U.tq = { lat: q.lat, lng: q.lng };
  }
  function meDraw() {
    if (!U.map || !U.shown || !S || document.hidden) return; const g = cur(), on = g.k === 'ride' && S.ph === 'on', q = g.snap || (on && g.est ? at(g.line, g.prog) : S.pos), h = `<div class="bn-me${gpsOk() ? '' : ' wk'}"><i class="cn"></i></div>`;
    if (q && q.lat != null) { tqSet(g, q); if (!U.me) { U.mq = U.mA = U.tq; U.me = ovl(q.lat, q.lng, h, { z: 30 }); } else { const c = U.me.getElement(); if (c._h !== h) { c._h = h; c.innerHTML = h; } if (!mvOn()) { U.mq = U.tq; U.me.setLngLat([q.lng, q.lat]); } } }
    if (on && !S.fin) { const P = part(g.line, 0, g.prog), pk = S.i + '|' + Math.round(g.prog / 5); if (P.length > 1 && pk !== U.pk) { U.pk = pk; U.map.getSource('bnp').setData(fc([fLine(P, {})])); } }
    if (!U.follow && !U.hand && Date.now() - U.fT > 12000) { U.follow = true; U.fk = ''; U.cK = ''; } rotSync(); cam();
  }
  // 🧭 진행 방향 위 ↔ 북쪽 위 (빙구네비와 같은 버튼 · 고른 쪽을 기억). 걷기 = 휴대폰 나침반(없으면 길 방향) · 타는 중 = 노선 방향 · 기다릴 때는 늘 북쪽
  const CP = { on: false, h: null, t: 0, fn: e => { const h = e.webkitCompassHeading != null && isFinite(e.webkitCompassHeading) ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null; if (h == null || !isFinite(h)) return; const so = (screen.orientation && screen.orientation.angle) || 0; CP.h = ((h + so) % 360 + 360) % 360; CP.t = Date.now(); } };
  function cpSet(on) { if (on === CP.on) return; CP.on = on; CP.h = null; CP.t0 = Date.now(); ['deviceorientationabsolute', 'deviceorientation'].forEach(n => window[on ? 'addEventListener' : 'removeEventListener'](n, CP.fn)); }
  const mvOn = () => !!(S && !S.fin && (S.ph === 'on' || (S.ph === 'walk' && !cur().far)));
  function rotSync() {
    const live = !!(U.map && U.shown && !U.cl && mvOn()), b = U.q('.bn-up'); cpSet(live && S.ph === 'walk');
    nbShow(); if (b) { b.hidden = !mvOn(); set(b, kit().upIc()[U.up ? 0 : 1]); b.classList.toggle('on', U.up); } const l = U.q('.bn-lk'); if (l) set(l, U.look === 'map' ? '사진' : '지도');
    if (live && !U.rf) { U.rt = 0; U.rf = requestAnimationFrame(loop); }
  }
  const ahead = (L, s, m) => { const a = at(L, Math.max(0, Math.min(s, L.len - m))), b = at(L, Math.min(L.len, Math.max(0, Math.min(s, L.len - m)) + m)); return dist(a, b) < 2 ? b.hd : Math.atan2((b.lng - a.lng) * Math.cos(a.lat * R), b.lat - a.lat) / R; }; // 앞으로 m미터를 크게 본 방향 (짧은 꺾임마다 지도가 돌지 않게)
  // (1210-409) 손가락 움직임을 끊지 않고 지도 가운데·방향만 바꿈 (jumpTo는 하는 중인 끌기·확대를 멈춰 버림) · 'move'를 알려야 정류장·내 점 같은 표시가 따라옴
  function trSet(c, b) { const m = U.map, tr = m && m.transform; if (!tr) return; let ch = false; if (c) { tr.center = new U.ML.LngLat(c[0], c[1]); ch = true; } if (b != null && Math.abs(tr.bearing - b) > 0.05) { tr.bearing = b; ch = true; } if (ch) { m.fire('move'); m.triggerRepaint(); } }
  // 움직이는 동안 화면마다(1초 30번): 내 점을 부드럽게 옮기고, 지도 가운데·방향을 맞춤. 바뀐 것이 없으면 다시 그리지 않음
  function loop() {
    U.rf = 0; if (!S || !U.map || !U.shown || U.cl || document.hidden || !mvOn()) return; U.rf = requestAnimationFrame(loop);
    const now = performance.now(); if (U.rt && now - U.rt < 30) return; const dt = U.rt ? Math.min(200, now - U.rt) : 0, g = cur(); U.rt = now; let h = null;
    if (g.k === 'walk') { if (CP.h != null && Date.now() - CP.t < 2000) h = CP.h; else if (g.rt && g.rt.st === 'ok' && g.pd != null) { if (CP.t0 && Date.now() - CP.t0 > 1200) h = ahead(g.rt.line, U.dl === g.rt.line ? U.ds : g.pd, 22); } } else h = ahead(g.line, g.prog, 40);
    if (h != null) { if (U.hd == null) { U.hd = U.map.getBearing(); U.tn = true; } { const df = (a, b) => ((a - b) % 360 + 540) % 360 - 180; U.ht = U.ht == null ? h : (U.ht + df(h, U.ht) * Math.min(1, dt / 350) + 360) % 360; const d = df(U.ht, U.hd), ab = Math.abs(d); if (ab > 5) U.tn = true; else if (ab < 0.5) U.tn = false; if (U.tn) U.hd = (U.hd + Math.sign(d) * Math.min(ab * Math.min(1, dt / 300), dt * 0.12) + 360) % 360; } } // 나침반 떨림을 거르고, 5도 넘게 달라졌을 때만 · 1초에 120도까지
    if (!U.tq || !U.me) return; const t = U.tq, o = U.mA || t, e = dist(o, t) > 120 ? 1 : Math.min(1, (now - U.mT) / U.mD); U.mq = { lat: o.lat + (t.lat - o.lat) * e, lng: o.lng + (t.lng - o.lng) * e };
    const br = U.up && U.hd != null ? U.hd : 0, ck = U.mq.lat.toFixed(7) + U.mq.lng.toFixed(7) + br.toFixed(1) + (U.hd || 0).toFixed(0) + U.follow + U.up + (U.hand ? 'h' : ''); if (ck === U.cK) return; U.cK = ck;
    U.me.setLngLat([U.mq.lng, U.mq.lat]); if (U.follow && !U.hand) { const H = U.q('.bn-mw').clientHeight; U.map.jumpTo({ center: [U.mq.lng, U.mq.lat], bearing: br, padding: { top: U.up ? Math.round(H * 0.36) : 0, bottom: 0, left: 0, right: 0 } }); }
    else if (U.follow || U.dg) trSet(U.follow ? [U.mq.lng, U.mq.lat] : null, U.up && U.hd != null ? br : null); // (1210-409) 손가락이 닿아 있거나 끌어 놓은 동안: 지도를 직접 (jumpTo는 손가락 움직임을 끊음)
    const m = U.q('.bn-map'); m.style.setProperty('--hd', (((U.hd || 0) - U.map.getBearing() + 360) % 360).toFixed(1) + 'deg'); m.classList.toggle('hd', U.hd != null);
  }
  // 지도 자리: 걷기·타는 중 = 나를 따라감(loop) · 기다림 = 정류장 + 오는 버스(없으면 노선 전체). fk: 이 단계에서 이미 확대를 맞췄는지 (그 뒤 손으로 바꾼 확대는 그대로)
  function cam() {
    if (!U.map || !U.shown || !S || U.cl) return; U.q('[data-bn="loc"]').classList.toggle('on', U.follow); if (!U.follow || U.hand) return; const g = cur(), key = S.i + S.ph + S.fin + (S.ph === 'wait' ? (g.buses && g.buses[0] ? 'b' : '') : ''), nw = U.fk !== key, p0 = { top: 0, bottom: 0, left: 0, right: 0 }; if (!nw) return; U.fk = key; U.cK = '';
    if (S.fin) { U.map.jumpTo({ center: [S.b.lng, S.b.lat], zoom: zOf(3, S.b.lat), bearing: 0, padding: p0 }); return; }
    if (S.ph === 'wait') {
      const B = new U.ML.LngLatBounds(), ex = (la, lo) => B.extend([lo, la]); ex(g.board.slat, g.board.slng); const b = (g.buses || []).find(x => isFinite(x.la)); if (b) ex(b.la, b.lo); else g.line.P.forEach(p => ex(p[0], p[1])); if (S.pos && dist(S.pos, { lat: g.board.slat, lng: g.board.slng }) < 400) ex(S.pos.lat, S.pos.lng);
      U.map.jumpTo({ bearing: 0, padding: p0 }); U.map.fitBounds(B.toArray(), { padding: { top: 62, bottom: 62, left: 62, right: 62 }, maxZoom: zOf(3, g.board.slat), duration: 0 }); return;
    }
    const q = (g.far || (!U.mq && g.k === 'walk' && !(g.from && g.from.me))) && g.rt && g.rt.st === 'ok' ? { lat: g.rt.P[0][0], lng: g.rt.P[0][1] } : U.mq || S.pos || (g.from && g.from.lat != null ? g.from : g.to); if (!q || q.lat == null) { U.fk = ''; return; }
    // 처음 열 때부터 갈 방향을 위로 · 내 점 자리(아래쪽)까지 맞춰 놓음 (예전: 북쪽으로 떴다가 첫 위치가 오면 한 번에 홱 돌았음)
    const go1 = mvOn() && U.up; if (go1 && U.hd == null) { const r = g.k === 'walk' ? g.rt && g.rt.st === 'ok' && g.rt.line : g.line; if (r) U.hd = U.ht = (ahead(r, g.k === 'walk' ? g.pd || 0 : g.prog || 0, g.k === 'walk' ? 22 : 40) + 360) % 360; }
    U.map.jumpTo({ center: [q.lng, q.lat], zoom: zOf(g.k === 'walk' ? 2 : 3.6, q.lat), bearing: go1 ? U.hd || 0 : 0, padding: go1 ? { ...p0, top: Math.round(U.q('.bn-mw').clientHeight * 0.36) } : p0 });
  }
  // ---------- 주변 찾기 (걷는 중 · 기다리는 중): 지도 위 칩 → 가까운 곳을 지도에, 누르면 이름·거리·주소 ----------
  const NB = [['CS2', '편의점'], ['WC', '화장실'], ['CE7', '카페'], ['FD6', '음식점'], ['PM9', '약국'], ['BK9', '은행'], ['HP8', '병원']];
  const NBI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>';
  function nbShow() { const el = U.q('.bn-nb'); if (!el) return; const ok = S && !S.fin && S.ph !== 'on', x = U.q('.bn-nx'); if (U.nbF == null) U.nbF = ls('bn.nbf', '0') === '1'; el.hidden = !ok || U.nbF; x.hidden = !ok; x.classList.toggle('f', U.nbF); set(x, U.nbF ? NBI + '주변 찾기' : IC.x); x.setAttribute('aria-label', U.nbF ? '주변 찾기 펼치기' : U.nb ? '찾은 곳 지우기' : '주변 찾기 접기'); if (!ok && U.nb) nbClear(); U.q('.bn-map').classList.toggle('nb', !!U.nb); el.querySelectorAll('button').forEach(b => b.classList.toggle('on', !!(U.nb && U.nb.c === b.dataset.c))); }
  function nbClear() { if (U.nb) U.nb.mk.forEach(o => o.remove()); U.nb = null; const c = U.q('.bn-nc'); if (c) c.hidden = true; }
  async function nbRun(c) {
    if (U.nb && U.nb.c === c) { nbClear(); nbShow(); U.follow = true; U.fk = U.cK = ''; cam(); return; } const nm1 = NB.find(x => x[0] === c)[1], p = S.pos; nbClear();
    if (!p) { kit().toast('내 위치를 아직 못 찾았어요'); return; } const N = U.nb = { c, mk: [], L: [] }; nbShow(); let L;
    try { L = await kit().near(c, p); } catch (e) { if (U.nb === N) { nbClear(); nbShow(); kit().toast(`${josa(nm1, '을', '를')} 못 찾았어요 · ${e.message || '잠시 뒤 다시'}`); } return; }
    if (U.nb !== N || !U.map) return; if (!L.length) { nbClear(); nbShow(); kit().toast(`3km 안에 ${josa(nm1, '이', '가')} 없어요`); return; }
    N.L = L; const B = new U.ML.LngLatBounds(); B.extend([p.lng, p.lat]); L.forEach((x, n) => { if (n < 4) B.extend([x.lng, x.lat]); N.mk.push(ovl(x.lat, x.lng, n < 4 ? `<div class="bn-np"><b>${esc(x.q)}</b>${mTxt(x.m)}</div>` : '<div class="bn-np s"></div>', { a: n < 4 ? 'bottom' : '', z: 22 - Math.min(n, 9), c: () => nbCard(n) })); });
    U.follow = false; U.dg = false; U.fT = Date.now() + 20000; const H = U.q('.bn-mw').clientHeight; U.map.jumpTo({ padding: { top: 0, bottom: 0, left: 0, right: 0 } }); U.map.fitBounds(B.toArray(), { padding: { top: Math.min(88, H * 0.36), bottom: 40, left: 64, right: 64 }, maxZoom: zOf(2, p.lat), bearing: U.map.getBearing(), duration: 0 }); U.cK = ''; rotSync(); U.q('[data-bn="loc"]').classList.remove('on');
  }
  function nbCard(n) { const x = U.nb && U.nb.L[n], c = U.q('.bn-nc'); if (!x) return; U.fT = Date.now() + 30000; c.hidden = false; c.innerHTML = `<span><b>${esc(x.q)}</b><small>${[x.cat, mTxt(x.m), `걸어서 ${minTxt(x.m * 1.3 / 67)}`].filter(Boolean).map(esc).join(' · ')}</small><small>${esc(x.sub || '')}</small></span>${rvB({ q: x.q, slat: x.lat, slng: x.lng, lat: x.lat, lng: x.lng })}<button type="button" data-bn="ncx" aria-label="닫기">${IC.x}</button>`; }
  // ---------- 앱(APK 6.8+)이 보내는 소식: 위치 · 심장박동 · 알림창 버튼 ----------
  window.addEventListener('hjbn', e => { const m = e.detail || {}; if (m.t === 'bnPos') onPos({ lat: m.lat, lng: m.lng, acc: m.acc, v: m.v, hd: m.hd }); else if (m.t === 'bnTick') { if (S && document.hidden) { tick(); if (S && !S.fin && (S.ph === 'wait' || S.pre) && Date.now() - (S.arrT || 0) > 30000) arrivals(); } } else if (m.t === 'bnEnd') { if (S) { stop(true); hide(); } } else if (m.t === 'bnShow') { if (S && !U.shown) show(); } });
  window.addEventListener('hjwalk', () => { if (!S || S.walk) return; let c = 0; for (const g of S.legs) if (g.ws && (g.min !== g.ws.min || g.m !== g.ws.m)) { g.min = g.ws.min; g.m = g.ws.m; c = 1; } if (c) { save(); paint(); } }); // (1210-425) 걷기 시간을 티맵으로 받음
  window.BusNav = {
    start, walk, show, back, away: () => { if (U.as) asClose(); if (U.shown && S && !S.fin) hide(); }, /* (1210-402) away: 안내는 켠 채 화면만 내림 (오더알림을 눌렀을 때 · 걷기만 하는 안내도 끝내지 않음) */ on: () => !!S && !S.fin, shown: () => U.shown, end: q => { if (S) { stop(true); if (!q) hide(); else { U.shown = false; if (U.el) U.el.hidden = true; band(); } } },
    stat: () => S && !S.walk ? { sig: S.sig, t: status(), fin: S.fin, ph: S.ph, s: (cur() || {}).s } : null, /* (1210-405) ph·s: 노선 창이 '탄 뒤'인지 앎 */
    askRe,
    askLeave() { const s0 = S; if (S && !S.walk && !S.fin) yn('대중교통 안내도 끝낼까요?', { text: '[계속 안내]를 누르면 안내는 계속되고 화면 아래에 보여요.', yes: '끝내기', no: '계속 안내' }).then(y => { if (y && S === s0) { this.end(true); relist(true); } }); else if (S && S.fin) this.end(true); }, // 경로 목록을 닫을 때
    askCar() { if (!S || S.fin) { this.end(true); return true; } return yn(`${S.walk ? '도보' : '대중교통'} 안내를 끝내고 빙구네비 안내를 시작할까요?`).then(y => { if (y) this.end(true); return y; }); }, // 물어볼 때만 약속(Promise)
    _t: { get S() { return S; }, U, tick, proj, at, mkLine, onPos, resume },
  };
  setTimeout(() => { resume(); if (!S && app()) app().bn({ on: false }); }, 1800); // 이어 갈 안내가 없으면 앱의 알림도 끔
})();
