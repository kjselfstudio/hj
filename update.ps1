# =====================================================================
# 휴게소·충전소·CCTV 정보 업데이트 ('업데이트.bat'을 두 번 누르면 실행돼요)
#
#  1. 휴게소 (rest-info.js)
#     - 도로공사 '휴게소 위치 목록'에 빠진 휴게소를 찾아 위치(카카오맵)와 함께 넣음
#     - 도로공사 목록에 새로 생긴 휴게소는 rest-info.js에서 뺌 (앱이 도로공사 자료를 씀)
#     - 민자 휴게소 등의 주유·LPG·편의점 브랜드를 카카오맵에서 다시 확인 (매장 목록과 lock: true 인 곳은 그대로)
#     - 공기주입기·진공청소기: 도로공사 '휴게소 차량정비 시설 현황' CSV를 공공데이터포털에서 받음 (새 기준일이 나왔을 때만)
#  2. 도심 급속 충전소 (ev-city.js): 서울·인천·수원·광주 100kW 넘는 충전소 목록을 환경부 자료로 새로 만듦
#  3. CCTV·고속도로 충전소·TomTom: 앱이 저절로 새로 받는 자료라 인증키가 잘 되는지만 확인 (ITS 메인·백업 키 둘 다)
#  4. 단속카메라 (cam-data.js)      : 전국무인교통단속카메라표준데이터 (공공데이터포털 15028200)
#  5. 주의 구간 (zone-data.js)      : 어린이보호구역 15012891 · 노인장애인보호구역 15034532 · 과속방지턱 15028195 · 사고다발지역 15029185
#  6. 공중화장실 (toilet-data.js)   : 전국공중화장실표준데이터 15012892
#  7. 색깔유도선 (cgl-data.js)      : 한국도로공사_노면색깔유도선 현황 15118978 (CSV) + 카카오로 나들목·분기점 위치
#  8. 지하철 노선·역 (subway-data.js): OpenStreetMap (한 달에 한 번)
#     → 건수·기준일이 그대로면 받지 않음 · 20% 넘게 줄면 안 바꿈 · 받은 곳은 '업데이트-출처.json' (경로가 바뀌면 알려 줌)
#     → 지도 파일(map-data*.js)은 건드리지 않아요
#
#  인증키는 app.js 안의 키를 그대로 씀. 바뀐 파일만 GitHub에 올리면 돼요.
#  고치기 전 파일은 '업데이트-백업' 폴더에 남겨 둬요.
# =====================================================================
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$CI = [Globalization.CultureInfo]::InvariantCulture
$dir = $PSScriptRoot
$UTF8 = New-Object Text.UTF8Encoding $false
$log = New-Object Collections.Generic.List[string]
function Say([string]$s, [string]$color = 'Gray') { Write-Host $s -ForegroundColor $color; $log.Add($s) }

Say "=== 업데이트 시작: $(Get-Date -Format 'yyyy-MM-dd HH:mm') ===" 'Cyan'

# ---------- 인증키: app.js에서 읽음 (예전처럼 index.html 안에 있으면 거기서) ----------
$keySrc = if (Test-Path "$dir\app.js") { "$dir\app.js" } else { "$dir\index.html" }
$html = [IO.File]::ReadAllText($keySrc, [Text.Encoding]::UTF8)
function KeyOf($name) { $m = [regex]::Match($html, "const $name = '([^']+)'"); if (-not $m.Success) { throw "app.js에서 $name 를 찾지 못했어요" }; $m.Groups[1].Value }
$ITS_KEY = KeyOf 'DEFAULT_ITS_KEY'
$EV_KEY = KeyOf 'DEFAULT_EV_KEY'
$KAKAO_KEY = KeyOf 'DEFAULT_KAKAO_REST_KEY'
$EX_KEY = 'test'

# ---------- 인터넷에서 받기 (UTF-8, 실패하면 3번까지 다시) ----------
function Fetch([string]$url, [hashtable]$headers = @{}) {
  for ($t = 0; ; $t++) {
    try {
      $wc = New-Object Net.WebClient; $wc.Encoding = [Text.Encoding]::UTF8
      # 도로공사 서버는 브라우저 표시(User-Agent)가 없으면 400 오류를 냄
      $wc.Headers.Add('User-Agent', 'Mozilla/5.0')
      foreach ($k in $headers.Keys) { $wc.Headers.Add($k, $headers[$k]) }
      return $wc.DownloadString($url)
    } catch { if ($t -ge 2) { throw }; Start-Sleep -Seconds (2 * ($t + 1)) }
  }
}
function FetchJson([string]$url, [hashtable]$headers = @{}) { (Fetch $url $headers) | ConvertFrom-Json }
# 도로공사 목록 전체 (99개씩 여러 쪽)
function ExAll([string]$path) {
  $all = New-Object Collections.Generic.List[object]
  for ($p = 1; $p -le 20; $p++) {
    $j = FetchJson "https://data.ex.co.kr/openapi/$($path)?key=$EX_KEY&type=json&numOfRows=99&pageNo=$p"
    if ($j.code -and $j.code -ne 'SUCCESS') { throw "도로공사 자료 오류: $($j.message)" }
    foreach ($x in @($j.list)) { if ($x) { $all.Add($x) } }
    if ($all.Count -ge [int]$j.count -or -not @($j.list).Count) { break }
  }
  return ,$all
}
function Kakao([string]$path, [string]$query) { @((FetchJson "https://dapi.kakao.com/v2/local/$($path)?$query" @{ Authorization = "KakaoAK $KAKAO_KEY" }).documents) }
function Enc([string]$s) { [uri]::EscapeDataString($s) }
$changed = New-Object Collections.Generic.List[string]
$backup = "$dir\업데이트-백업"
function Backup([string]$file) { if (Test-Path "$dir\$file") { New-Item -ItemType Directory -Force $backup | Out-Null; Copy-Item "$dir\$file" "$backup\$([IO.Path]::GetFileNameWithoutExtension($file))_$(Get-Date -Format 'yyyyMMdd-HHmm')$([IO.Path]::GetExtension($file))" } }

# =====================================================================
# 1. 휴게소 (rest-info.js)
# =====================================================================
Say ''
Say '[1] 휴게소 정보 (rest-info.js)' 'Cyan'
$riPath = "$dir\rest-info.js"
$riOld = [IO.File]::ReadAllText($riPath, [Text.Encoding]::UTF8)
# 설명 줄(//)을 빼고, 끝에 남은 쉼표도 너그럽게 받아서 읽음
$body = ($riOld -split "`r?`n" | Where-Object { $_ -notmatch '^\s*//' }) -join "`n"
$s = $body.IndexOf('{', $body.IndexOf('REST_INFO')); $e = $body.LastIndexOf('}')
$jsonText = [regex]::Replace($body.Substring($s, $e - $s + 1), ',(\s*[}\]])', '$1')
try { $RI = $jsonText | ConvertFrom-Json } catch { throw "rest-info.js를 읽지 못했어요. 큰따옴표·쉼표를 확인하세요: $($_.Exception.Message)" }
$header = ($riOld.Substring(0, $riOld.IndexOf('window.REST_INFO'))).TrimEnd() + "`n"

$key = { param($n) ([string]$n -replace '\s', '') -replace '(휴게소|주유소|충전소)$', '' }
$closed = @($RI.closed | ForEach-Object { [string]$_ })
$merged = @(); if ($RI.merge) { foreach ($p in $RI.merge.PSObject.Properties) { $merged += @($p.Value | ForEach-Object { [string]$_ }) } }

Say '  도로공사 자료 받는 중…'
$loc = ExAll 'locationinfo/locationinfoRest'
$sar = ExAll 'business/serviceAreaRoute'
Say "  휴게소 위치 목록 $($loc.Count)곳, 휴게소 노선 자료 $($sar.Count)곳"
$locCodes = @{}; $locKeys = @{}
foreach ($r in $loc) { $locCodes[[string]$r.stdRestCd] = 1; $locKeys[(& $key $r.unitName)] = 1 }

# 지금 rest-info.js의 빠진 휴게소 (코드 → 줄)
$extraOld = [ordered]@{}; foreach ($a in @($RI.extra)) { if ($a) { $extraOld[[string]$a[0]] = $a } }
$extraNew = [ordered]@{}
$seen = @{}
$newCodes = New-Object Collections.Generic.List[string]
$needCheck = New-Object Collections.Generic.List[string]
foreach ($x in $sar) {
  $code = [string]$x.serviceAreaCode2; $name = [string]$x.serviceAreaName
  if (-not $code -or -not $name -or $seen[$code]) { continue }; $seen[$code] = 1
  if ($locCodes[$code] -or $locKeys[(& $key $name)] -or $closed -contains $code -or $merged -contains $code) { continue }
  if ($extraOld.Contains($code)) { $extraNew[$code] = $extraOld[$code]; continue }
  # 새로 빠진 휴게소: 카카오맵에서 위치 찾기
  $base = ($name -replace '\(.*?\)', '') -replace '휴게소$', ''
  $dm = [regex]::Match($name, '\((.*?)\)'); $want = if ($dm.Success) { "$($base)휴게소 $($dm.Groups[1].Value)방향" } else { "$($base)휴게소 양방향" }
  $docs = Kakao 'search/keyword.json' "query=$(Enc "$($base)휴게소")"
  # 정확히 맞는 이름(방향까지)을 찾았는지. 방향 없는 휴게소는 '○○휴게소'만 맞아도 됨
  $hit = $docs | Where-Object { $_.place_name -eq $want -or (-not $dm.Success -and $_.place_name -eq "$($base)휴게소") } | Select-Object -First 1
  $why = ''
  if (-not $hit) {
    $hit = $docs | Where-Object { $_.place_name -like "$($base)휴게소*" -and $_.category_name -match '휴게소' } | Select-Object -First 1
    if ($hit) { $why = "'$want'을 못 찾아 '$($hit.place_name)' 위치로 넣음" }
  }
  if (-not $hit -and $x.svarAddr) {
    $hit = Kakao 'search/address.json' "query=$(Enc (($x.svarAddr -replace '\s*외.*$', '') -replace '\(.*?\)', ''))" | Select-Object -First 1
    if ($hit) { $why = "휴게소를 못 찾아 주소($($x.svarAddr)) 위치로 넣음" }
  }
  if (-not $hit) { Say "  ! 위치를 못 찾아 넣지 못함: $name" 'Yellow'; continue }
  $road = if ($x.routeName) { ([string]$x.routeName).Split(',')[0] } else { '' }
  $extraNew[$code] = @($code, $name, $road, [math]::Round([double]$hit.x, 5), [math]::Round([double]$hit.y, 5))
  $newCodes.Add($code)
  Say "  + 새로 넣음: $name ($road)" 'Green'
  if ($why) { $needCheck.Add("$name ($code): $why") }
}
# 새로 넣은 휴게소가 다른 휴게소와 같은 자리로 잡혔으면(상행·하행이 한 곳으로 잡힌 경우 등) 확인 필요
foreach ($code in $newCodes) {
  $a = $extraNew[$code]
  $same = @($extraNew.Values | Where-Object { $_[0] -ne $code -and [double]$_[3] -eq [double]$a[3] -and [double]$_[4] -eq [double]$a[4] })
  if ($same.Count) { $needCheck.Add("$($a[1]) ($code): $($same[0][1])와 같은 자리로 잡힘. 방향이 바뀌었을 수 있어요") }
}
foreach ($c in $needCheck) { Say "  ! 확인 필요: $c" 'Yellow' }
# 예전에 넣었는데 이제 도로공사 목록에 있는 것은 뺌. 노선 자료에도 없는 것(직접 넣은 것)은 그대로 둠
foreach ($code in $extraOld.Keys) {
  if ($extraNew.Contains($code)) { continue }
  $a = $extraOld[$code]
  if ($locCodes[$code] -or $locKeys[(& $key $a[1])]) { Say "  - 도로공사 목록에 생겨서 뺌: $($a[1])" 'Green' }
  elseif ($closed -contains $code) { Say "  - 문 닫음(closed)이라 뺌: $($a[1])" }
  else { $extraNew[$code] = $a }
}
Say "  빠진 휴게소 $($extraNew.Count)곳"

# 순서는 예전 파일 그대로, 새로 찾은 것은 뒤에 붙임 (괜히 파일이 바뀌지 않게)
$extraOut = New-Object Collections.Generic.List[object]
foreach ($code in $extraOld.Keys) { if ($extraNew.Contains($code)) { $extraOut.Add($extraNew[$code]) } }
foreach ($code in $extraNew.Keys) { if (-not $extraOld.Contains($code)) { $extraOut.Add($extraNew[$code]) } }

# ---------- 카카오맵 정보: 주유·LPG·편의점 브랜드 다시 확인 ----------
function OilBrand([string]$cat) {
  switch -regex ($cat) {
    'EX ?OIL|알뜰' { return '알뜰' } 'S-?OIL' { return 'S-OIL' } 'GS칼텍스' { return 'GS칼텍스' } '현대오일뱅크' { return 'HD현대오일뱅크' } '^SK' { return 'SK' } default { return '' }
  }
}
function LpgBrand([string]$cat) {
  switch -regex ($cat) {
    '^E1' { return 'E1' } '^SK' { return 'SK' } 'GS칼텍스' { return 'GS칼텍스' } '현대오일뱅크' { return 'HD현대오일뱅크' } 'S-?OIL' { return 'S-OIL' } default { return '' }
  }
}
Say '  카카오맵에서 주유·LPG·편의점 확인 중…'
$nameOfCode = @{}; foreach ($r in $loc) { $nameOfCode[[string]$r.stdRestCd] = [string]$r.unitName }
$kk = [ordered]@{}
if ($RI.kakao) { foreach ($p in $RI.kakao.PSObject.Properties) { $kk[$p.Name] = $p.Value } }
foreach ($k in @($kk.Keys)) {
  $v = $kk[$k]
  if (-not $v.at -or @($v.at).Count -lt 2 -or $v.lock -eq $true) { continue }
  $la = [double]$v.at[0]; $ln = [double]$v.at[1]
  $nm = if ($k -like 'p:*') { $k.Split(':')[1] } else { $nameOfCode[$k.Substring(2)] }
  $pre = ((([string]$nm) -replace '\(.*?\)', '') -replace '휴게소$', '')
  if ($pre.Length -gt 2) { $pre = $pre.Substring(0, 2) }
  $near = { param($d) $d.place_name -like "*$pre*" -or [int]$d.distance -le 150 }
  $ol = Kakao 'search/category.json' "category_group_code=OL7&x=$ln&y=$la&radius=350&sort=distance" | Where-Object { & $near $_ }
  $cs = Kakao 'search/category.json' "category_group_code=CS2&x=$ln&y=$la&radius=350&sort=distance" | Where-Object { & $near $_ }
  $cat = { param($d) ($d.category_name -split '>')[-1].Trim() }
  $oilD = $ol | Where-Object { $_.place_name -notmatch '충전소' -and (& $cat $_) -notmatch 'LPG|전기|수소' } | Select-Object -First 1
  $lpgD = $ol | Where-Object { (& $cat $_) -match 'LPG' } | Select-Object -First 1
  $cvsD = $cs | Select-Object -First 1
  $label = $k -replace '^p:', '' -replace '^c:', ''
  if ($k -like 'c:*') { $label = $nm }
  $set = {
    param($field, $new)
    $old = if ($v.PSObject.Properties[$field]) { [string]$v.$field } else { $null }
    if ($null -eq $new) { return }
    if ($old -eq $new) { return }
    # 브랜드를 모르면(빈 글자) 예전에 알던 브랜드를 지우지 않음
    if ($new -eq '' -and $old) { return }
    if ($v.PSObject.Properties[$field]) { $v.$field = $new } else { $v | Add-Member -NotePropertyName $field -NotePropertyValue $new }
    Say "  * $label $field : $(if ($null -eq $old) { '(없음)' } else { $old }) → $new" 'Green'
  }
  if ($oilD) { & $set 'oil' (OilBrand (& $cat $oilD)) }
  if ($lpgD) { & $set 'lpg' (LpgBrand (& $cat $lpgD)) }
  if ($cvsD) { $c = & $cat $cvsD; & $set 'cvs' $(if ($c -match '^(CU|GS25|이마트24|세븐일레븐|미니스톱|emart24)$') { $c } else { '편의점' }) }
}

# ---------- 차량정비 장비 (공기주입기·진공청소기): 도로공사 '휴게소 차량정비 시설 현황' CSV ----------
#  공공데이터포털에 1년에 한 번 새 파일이 올라옴. 기준일이 같으면 받지 않음
#  사이트가 사람 확인(그림 문자)을 요구하면, 직접 받은 CSV를 이 폴더에 넣으면 그 파일을 씀 (파일 이름에 '차량정비'가 들어가야 함)
Say '  차량정비 장비(공기주입기·진공청소기) 확인 중…'
$careOld = $RI.care
$careVer = if ($careOld -and $careOld.ver) { [string]$careOld.ver } else { '' }
$careList = if ($careOld -and $careOld.list) { $careOld.list } else { $null }
function CareParse([byte[]]$bytes) {
  # 이 CSV는 한글 윈도 글자(CP949). 혹시 UTF-8로 바뀌어도 읽게 둘 다 해 봄
  $txt = [Text.Encoding]::GetEncoding(949).GetString($bytes)
  if ($txt -notmatch '공기압') { $txt = [Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xFEFF) }
  $lines = @($txt -split "`r?`n" | Where-Object { $_.Trim() })
  if ($lines.Count -lt 2) { throw '파일이 비어 있어요' }
  $h = $lines[0].Split(',') | ForEach-Object { $_.Trim() }
  $ix = { param($re) for ($i = 0; $i -lt $h.Count; $i++) { if ($h[$i] -match $re) { return $i } }; throw "칸 '$re'를 찾지 못했어요" }
  $iN = & $ix '시설명'; $iA = & $ix '공기압'; $iV = & $ix '진공'; $iM = & $ix '매트'; $iG = & $ix '에어건'
  $o = [ordered]@{}
  foreach ($l in ($lines | Select-Object -Skip 1)) {
    $c = $l.Split(',')
    if ($c.Count -le [math]::Max([math]::Max($iA, $iV), [math]::Max($iM, $iG))) { continue }
    $nm = ($c[$iN] -replace '\s', '') -replace '휴게소$', ''
    if (-not $nm) { continue }
    $num = { param($s) $n = 0; [void][int]::TryParse(([string]$s).Trim(), [ref]$n); $n }
    $o[$nm] = @((& $num $c[$iA]), (& $num $c[$iV]), (& $num $c[$iM]), (& $num $c[$iG]))
  }
  return $o
}
$careNew = $null; $verNew = ''
try {
  try {
    $page = Fetch 'https://www.data.go.kr/data/15043715/fileData.do'
    $vm = [regex]::Match($page, '차량정비\s*시설\s*현황_(20\d{6})'); $pk = [regex]::Match($page, "fn_fileDataDown\('15043715',\s*'(uddi:[^']+)'")
    if (-not $vm.Success -or -not $pk.Success) { throw '공공데이터포털 화면이 바뀌어서 파일을 찾지 못했어요' }
    $verNew = $vm.Groups[1].Value
    if ($verNew -ne $careVer -or -not $careList) {
      $ua = @{ 'User-Agent' = 'Mozilla/5.0' }
      $r = Invoke-WebRequest -UseBasicParsing -Method Post -Headers $ua -Uri 'https://www.data.go.kr/tcs/dss/selectFileDataDownload.do' -Body @{ publicDataDetailPk = $pk.Groups[1].Value; publicDataPk = '15043715'; atchFileId = ''; fileDetailSn = '1'; publicDataTyCode = 'PR0051' }
      $fj = $r.Content | ConvertFrom-Json
      if (-not $fj.status -or -not $fj.atchFileId) { throw '파일 받기 정보를 얻지 못했어요' }
      $lim = (Invoke-WebRequest -UseBasicParsing -Method Post -Headers $ua -Uri 'https://www.data.go.kr/cmm/cmm/check-limit.json' -Body @{ atchFileId = $fj.atchFileId; fileDetailSn = $fj.fileDetailSn }).Content | ConvertFrom-Json
      if ($lim.needCaptcha) { throw "공공데이터포털이 사람 확인을 요구해요. https://www.data.go.kr/data/15043715/fileData.do 에서 CSV를 직접 받아 이 폴더에 넣고 다시 실행하세요" }
      $wc = New-Object Net.WebClient; $wc.Headers.Add('User-Agent', 'Mozilla/5.0')
      $careNew = CareParse ($wc.DownloadData("https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=$($fj.atchFileId)&fileDetailSn=$($fj.fileDetailSn)&dataNm=care"))
    }
  } catch {
    # 인터넷으로 못 받으면, 직접 받아 둔 CSV가 폴더에 있는지 봄
    $local = Get-ChildItem -Path $dir -Filter '*차량정비*.csv' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (-not $local) { throw }
    $vm = [regex]::Match($local.Name, '(20\d{6})'); $verNew = if ($vm.Success) { $vm.Groups[1].Value } else { $local.LastWriteTime.ToString('yyyyMMdd') }
    Say "  인터넷으로 못 받아서 폴더에 있는 파일을 씀: $($local.Name)" 'Yellow'
    if ($verNew -ne $careVer -or -not $careList) { $careNew = CareParse ([IO.File]::ReadAllBytes($local.FullName)) }
  }
  if ($null -eq $careNew) { Say "  → 차량정비 자료 그대로 ($careVer 기준, 새 파일 없음)" }
  elseif ($careNew.Count -lt 100) { Say "  ! 차량정비 자료가 $($careNew.Count)곳뿐이라 바꾸지 않았어요" 'Yellow' }
  else {
    $careVer = $verNew; $careList = [pscustomobject]$careNew
    $airN = @($careNew.Values | Where-Object { $_[0] -gt 0 -or $_[3] -gt 0 }).Count
    Say "  + 차량정비 자료 새로 넣음: $($careNew.Count)곳, 공기주입기 있는 곳 $airN ($verNew 기준)" 'Green'
  }
} catch { Say "  ! 차량정비 자료를 받지 못했어요 (예전 자료 그대로): $($_.Exception.Message)" 'Yellow' }

# ---------- rest-info.js 쓰기 (한 줄에 하나씩, 고치기 쉽게) ----------
function J($v) {
  if ($null -eq $v) { return 'null' }
  if ($v -is [bool]) { return $(if ($v) { 'true' } else { 'false' }) }
  if ($v -is [double] -or $v -is [decimal] -or $v -is [int] -or $v -is [long] -or $v -is [single]) { return ([double]$v).ToString('0.#####', $CI) }
  if ($v -is [array] -or $v -is [Collections.IList]) { return '[' + ((@($v) | ForEach-Object { J $_ }) -join ', ') + ']' }
  if ($v -is [Management.Automation.PSCustomObject]) { return '{ ' + ((@($v.PSObject.Properties) | ForEach-Object { (J $_.Name) + ': ' + (J $_.Value) }) -join ', ') + ' }' }
  $s = [string]$v
  return '"' + ($s.Replace('\', '\\').Replace('"', '\"').Replace("`r", ' ').Replace("`n", ' ')) + '"'
}
function Props($o) { if ($o) { @($o.PSObject.Properties) } else { @() } }
$today = Get-Date -Format 'yyyy-MM-dd'
$sb = New-Object Text.StringBuilder
[void]$sb.Append($header).Append("window.REST_INFO = {`n")
[void]$sb.Append("  `"updated`": `"$today`",`n")
[void]$sb.Append("  `"extra`": [`n").Append((($extraOut | ForEach-Object { '    ' + (J @($_)) }) -join ",`n")).Append("`n  ],`n")
[void]$sb.Append("  `"kakao`": {`n").Append((($kk.Keys | ForEach-Object { '    ' + (J $_) + ': ' + (J $kk[$_]) }) -join ",`n")).Append("`n  },`n")
[void]$sb.Append("  `"fuelAlias`": {`n").Append(((Props $RI.fuelAlias | ForEach-Object { '    ' + (J $_.Name) + ': ' + (J $_.Value) }) -join ",`n")).Append("`n  },`n")
[void]$sb.Append("  `"closed`": " + (J @($closed)) + ",`n")
[void]$sb.Append("  `"merge`": {`n").Append(((Props $RI.merge | ForEach-Object { '    ' + (J $_.Name) + ': ' + (J @($_.Value)) }) -join ",`n")).Append("`n  },`n")
[void]$sb.Append("  `"oilCo`": {`n").Append(((Props $RI.oilCo | ForEach-Object { '    ' + (J $_.Name) + ': ' + (J $_.Value) }) -join ",`n")).Append("`n  }")
if ($careList) {
  [void]$sb.Append(",`n  `"care`": {`n    `"ver`": " + (J $careVer) + ",`n    `"list`": {`n")
  [void]$sb.Append(((Props $careList | ForEach-Object { '      ' + (J $_.Name) + ': ' + (J @($_.Value)) }) -join ",`n")).Append("`n    }`n  }")
}
[void]$sb.Append("`n};`n")
$riNew = $sb.ToString()
# 날짜만 다르면 바뀐 것이 아님
$norm = { param($t) ($t -replace '"updated": "[^"]*"', '') -replace "`r", '' }
if ((& $norm $riNew) -ne (& $norm $riOld)) { Backup 'rest-info.js'; [IO.File]::WriteAllText($riPath, $riNew, $UTF8); $changed.Add('rest-info.js'); Say '  → rest-info.js 바뀜' 'Green' }
else { Say '  → rest-info.js 바뀐 것 없음' }

# =====================================================================
# 2. 도심 급속 충전소 (ev-city.js)
# =====================================================================
Say ''
Say '[2] 도심 급속 충전소 (ev-city.js) — 몇 분 걸려요' 'Cyan'
$evCs = @'
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Linq; using System.Net; using System.Text; using System.Text.RegularExpressions; using System.Web.Script.Serialization;
public static class EvCityUpd
{
    static readonly CultureInfo CI = CultureInfo.InvariantCulture;
    class St { public string id, name, addr, busi, zs, park, use = "", lim = ""; public double lat, lng; public List<string> ids = new List<string>(); public double kw; public HashSet<char> conn = new HashSet<char>(); }
    static readonly Regex EXCL = new Regex("(버스|택시|운수사|직원|임직원|관계자|입주민|사원|회원)\\s*전용|버스\\s*충전|관계자\\s*외|외부(인)?\\s*(이용|사용|출입)\\s*(불가|금지)|\\s외\\s*(출입|이용|사용)\\s*(불가|제한|금지)");
    static readonly Regex CLOSED = new Regex("^\\s*(비개방|미개방)");
    // 시험용으로 등록된 충전소 (예: '테스트용', 좌표 33,125)
    static readonly Regex TEST = new Regex("테스트|시험용");
    // 지역별 좌표 범위 [위도 최소, 위도 최대, 경도 최소, 경도 최대]. 밖이면 좌표가 틀린 자료로 보고 뺌. 인천은 백령도·덕적도 같은 섬까지 넣음
    static readonly Dictionary<string, double[]> BOX = new Dictionary<string, double[]> {
        { "seoul", new[] { 37.40, 37.73, 126.75, 127.20 } }, { "incheon", new[] { 36.90, 38.00, 124.50, 126.85 } },
        { "suwon", new[] { 37.20, 37.37, 126.90, 127.10 } }, { "gwangju", new[] { 35.03, 35.29, 126.62, 127.04 } } };
    static string Conn(string t) { switch (t) { case "01": return "D"; case "03": return "DA"; case "04": return "C"; case "05": return "DC"; case "06": return "DAC"; case "07": return "A"; case "09": return "N"; case "10": return "CN"; default: return ""; } }
    static int Caution(string name, string text)
    {
        if (Regex.IsMatch(name, "택시")) return 1;
        if (Regex.IsMatch(name, "버스|차고지|여객|운수|교통(?!회관|공사|연수원|공원|광장)")) return 2;
        if (Regex.IsMatch(name, "차량기지")) return 3;
        if (Regex.IsMatch(name, "전시장|서비스센터|하이테크센터|블루핸즈|플래그십|자동차.*지점")) return 4;
        if (Regex.IsMatch(text + " " + name, "어려울|이용\\s*제한|이용이\\s*제한|이용자\\s*제한|제한될|확인\\s*필|전용")) return 5;
        return 0;
    }
    static string Get(string url) { for (int t = 0; ; t++) { try { var wc = new WebClient { Encoding = Encoding.UTF8 }; return wc.DownloadString(url); } catch (Exception) { if (t >= 4) throw; System.Threading.Thread.Sleep(3000 * (t + 1)); } } }
    static string S(Dictionary<string, object> r, string k) { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToString(v, CI).Trim() : ""; }
    public static int Run(string key, string outJs, string logPath)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        var log = new StringBuilder(); var sts = new Dictionary<string, St>();
        var zones = new[] { new[] { "11", "", "seoul" }, new[] { "28", "", "incheon" }, new[] { "41", "41110", "suwon" }, new[] { "12", "", "gwangju" } };
        var gj = new Regex("^(전남광주통합특별시|광주광역시)\\s*(동구|서구|남구|북구|광산구)\\b");
        foreach (var z in zones)
        {
            int rows = 0, kept = 0, excl = 0, odd = 0, total = int.MaxValue;
            var oddIds = new HashSet<string>();
            for (int page = 1; (page - 1) * 9999 < total; page++)
            {
                string url = "https://apis.data.go.kr/B552584/EvCharger/getChargerInfo?serviceKey=" + key + "&pageNo=" + page + "&numOfRows=9999&dataType=JSON&zcode=" + z[0] + (z[1] != "" ? "&zscode=" + z[1] : "");
                var root = (Dictionary<string, object>)js.DeserializeObject(Get(url));
                total = Convert.ToInt32(root["totalCount"], CI);
                var list = (object[])((Dictionary<string, object>)root["items"])["item"];
                foreach (Dictionary<string, object> r in list)
                {
                    rows++;
                    if (S(r, "delYn") == "Y" || S(r, "limitYn") == "Y") continue;
                    if (EXCL.IsMatch(S(r, "limitDetail")) || EXCL.IsMatch(S(r, "statNm")) || EXCL.IsMatch(S(r, "note")) || CLOSED.IsMatch(S(r, "useTime"))) { excl++; continue; }
                    string type = S(r, "chgerType"); if (type == "02" || type == "08" || type == "") continue;
                    if (S(r, "kindDetail") == "C001") continue;
                    string addr = S(r, "addr");
                    if (z[2] == "gwangju" && !gj.IsMatch(addr)) continue;
                    double ckw; if (!double.TryParse(S(r, "output"), NumberStyles.Float, CI, out ckw) || ckw <= 100) continue;
                    double lat, lng; if (!double.TryParse(S(r, "lat"), NumberStyles.Float, CI, out lat) || !double.TryParse(S(r, "lng"), NumberStyles.Float, CI, out lng)) continue;
                    double[] bx = BOX[z[2]];
                    if (TEST.IsMatch(S(r, "statNm")) || lat < bx[0] || lat > bx[1] || lng < bx[2] || lng > bx[3])
                    {
                        odd++;
                        string oid = S(r, "statId");
                        if (oddIds.Add(oid)) log.AppendLine("ODD\t" + oid + " " + S(r, "statNm") + " (" + lat.ToString(CI) + ", " + lng.ToString(CI) + ")");
                        continue;
                    }
                    string id = S(r, "statId"); St st;
                    if (!sts.TryGetValue(id, out st)) { st = new St { id = id, name = S(r, "statNm"), addr = addr, busi = S(r, "busiNm"), zs = S(r, "zscode"), park = S(r, "parkingFree"), lat = lat, lng = lng }; sts[id] = st; }
                    string cid = S(r, "chgerId"); if (!st.ids.Contains(cid)) st.ids.Add(cid);
                    foreach (char ch in Conn(type)) st.conn.Add(ch);
                    if (st.use == "") st.use = S(r, "useTime");
                    if (st.lim == "") st.lim = S(r, "limitDetail");
                    double kw; if (double.TryParse(S(r, "output"), NumberStyles.Float, CI, out kw) && kw > st.kw) st.kw = kw;
                    kept++;
                }
            }
            string ko = z[2] == "seoul" ? "서울" : z[2] == "incheon" ? "인천" : z[2] == "suwon" ? "수원" : "광주";
            log.AppendLine(ko + ": 충전기 " + rows + "대 중 100kW 넘는 것 " + kept + "대 (택시 차고지 등 못 쓰는 곳 " + excl + "대, 시험용·위치 틀린 곳 " + odd + "대 뺌)");
        }
        var pre = new Regex("^(서울특별시|인천광역시|경기도|전남광주통합특별시|광주광역시)\\s*");
        Func<string, string> esc = s => s.Replace("\\", "\\\\").Replace("'", "\\'").Replace("\r", " ").Replace("\n", " ");
        var sb = new StringBuilder();
        sb.Append("// 서울·인천·수원·광주 100kW 넘는 급속 충전소 (환경부 충전소 정보, ").Append(DateTime.Now.ToString("yyyy-MM-dd")).Append(" 기준). [충전소ID, 이름, 위도, 경도, 주소, 운영기관, 시군구코드, 100kW 넘는 충전기 ID들, 최대 kW, 무료주차, 커넥터(C DC콤보·N NACS·D 차데모·A AC3상), 이용시간, 주의(1 택시 차고지·2 버스·운수 회사·3 차량기지·4 전시장·서비스센터·5 안내문), 제한 내용]. 버스·운수사 전용 등은 뺌. '업데이트.bat'으로 만듦\n");
        sb.Append("window.EV_CITY={t:'").Append(DateTime.Now.ToString("yyyy-MM-dd")).Append("',s:[");
        bool first = true;
        foreach (var st in sts.Values.OrderBy(s => s.id, StringComparer.Ordinal))
        {
            if (!first) sb.Append(','); first = false;
            sb.Append("['").Append(st.id).Append("','").Append(esc(st.name)).Append("',").Append(Math.Round(st.lat, 5).ToString(CI)).Append(',').Append(Math.Round(st.lng, 5).ToString(CI))
              .Append(",'").Append(esc(pre.Replace(st.addr, ""))).Append("','").Append(esc(st.busi)).Append("','").Append(st.zs).Append("','").Append(string.Join(",", st.ids.OrderBy(x => x, StringComparer.Ordinal)))
              .Append("',").Append(st.kw.ToString(CI)).Append(',').Append(st.park == "Y" ? 1 : 0)
              .Append(",'").Append(string.Concat("CNDA".Where(ch => st.conn.Contains(ch)))).Append("','").Append(esc(st.use)).Append("',")
              .Append(Caution(st.name, st.use + " " + st.lim)).Append(",'").Append(esc(st.lim)).Append("']");
        }
        sb.Append("]};\n");
        File.WriteAllText(outJs, sb.ToString(), new UTF8Encoding(false));
        File.WriteAllText(logPath, log.ToString(), new UTF8Encoding(false));
        return sts.Count;
    }
}
'@
try {
  if (-not ('EvCityUpd' -as [type])) { Add-Type -TypeDefinition $evCs -ReferencedAssemblies System.Web.Extensions, System.Core }
  $tmp = "$env:TEMP\ev-city.new.js"; $tlog = "$env:TEMP\ev-city.new.log"
  $n = [EvCityUpd]::Run($EV_KEY, $tmp, $tlog)
  foreach ($l in (Get-Content $tlog -Encoding UTF8)) { if ($l -like "ODD`t*") { Say "      - 뺌: $($l.Substring(4))" } else { Say "  $l" } }
  $oldTxt = if (Test-Path "$dir\ev-city.js") { [IO.File]::ReadAllText("$dir\ev-city.js", [Text.Encoding]::UTF8) } else { '' }
  $newTxt = [IO.File]::ReadAllText($tmp, [Text.Encoding]::UTF8)
  # 지역별 충전소 수 (시군구코드 앞 두 자리: 11 서울, 28 인천, 41 수원, 12·29 광주)
  function EvCount([string]$txt) {
    $c = [ordered]@{ '서울' = 0; '인천' = 0; '수원' = 0; '광주' = 0 }
    foreach ($m in [regex]::Matches($txt, "\['[^']+','(?:[^'\\]|\\.)*',[\d.]+,[\d.]+,'(?:[^'\\]|\\.)*','(?:[^'\\]|\\.)*','(\d\d)")) {
      switch ($m.Groups[1].Value) { '11' { $c['서울']++ } '28' { $c['인천']++ } '41' { $c['수원']++ } { $_ -in '12', '29' } { $c['광주']++ } }
    }
    return $c
  }
  $oldC = EvCount $oldTxt; $newC = EvCount $newTxt
  $oldN = ([regex]::Matches($oldTxt, "\['[^']+','")).Count
  # 받다가 빠진 것 같으면 바꾸지 않음: 한 지역이라도 예전의 80% 아래로 줄었을 때
  $drop = @($oldC.Keys | Where-Object { $oldC[$_] -gt 0 -and $newC[$_] -lt $oldC[$_] * 0.8 })
  if ($drop.Count) {
    Say "  ! 충전소가 너무 많이 줄어서 ev-city.js를 바꾸지 않았어요 (자료를 덜 받았을 수 있어요. 다음에 다시 해 보세요):" 'Yellow'
    foreach ($k in $drop) { Say "      $k $($oldC[$k]) → $($newC[$k]) 곳" 'Yellow' }
  }
  elseif (($newTxt -replace "t:'[^']*'|\d{4}-\d{2}-\d{2} 기준", '') -eq ($oldTxt -replace "t:'[^']*'|\d{4}-\d{2}-\d{2} 기준", '')) { Say "  → ev-city.js 바뀐 것 없음 (충전소 $n 곳)" }
  else { Backup 'ev-city.js'; Copy-Item $tmp "$dir\ev-city.js" -Force; $changed.Add('ev-city.js'); Say "  → ev-city.js 바뀜 (충전소 $oldN → $n 곳: $((@($newC.Keys | ForEach-Object { "$_ $($oldC[$_])→$($newC[$_])" })) -join ' · '))" 'Green' }
} catch { Say "  ! 도심 충전소를 만들지 못했어요: $($_.Exception.Message)" 'Red' }

# =====================================================================
# 3. CCTV·고속도로 충전소: 앱이 저절로 받는 자료. 인증키만 확인
# =====================================================================
Say ''
Say '[3] CCTV·고속도로 충전소·TomTom (앱이 저절로 새로 받아요. 인증키만 확인)' 'Cyan'
# ITS 키 두 개(메인·백업) 모두: 한도 초과(4001)면 따로 알려 줌 (앱은 막힌 키를 자동으로 바꿈)
function ItsCheck([string]$label, [string]$k) {
  $txt = ''
  try { $wc = New-Object Net.WebClient; $wc.Encoding = [Text.Encoding]::UTF8; $txt = $wc.DownloadString("https://openapi.its.go.kr:9443/cctvInfo?apiKey=$k&type=ex&cctvType=4&minX=126.8&maxX=127.2&minY=37.2&maxY=37.5&getType=json") }
  catch {
    $we = $_.Exception; while ($we.InnerException -and -not ($we -is [Net.WebException])) { $we = $we.InnerException }
    try { $sr = New-Object IO.StreamReader($we.Response.GetResponseStream(), [Text.Encoding]::UTF8); $txt = $sr.ReadToEnd() } catch {}
    if (-not $txt) { Say "  ! ITS $label 키 확인 실패 (인터넷?): $($_.Exception.Message)" 'Red'; return }
  }
  $j = $null; try { $j = $txt | ConvertFrom-Json } catch {}
  $h = $null; if ($j) { if ($j.header) { $h = $j.header } elseif ($j.response) { $h = $j.response.header } }
  if ($h -and [string]$h.resultCode -eq '4001') { Say "  ! ITS $label 키: 이번 달 호출 한도를 넘었어요 (앱은 다른 키로 저절로 바꿔요)" 'Yellow'; return }
  $cn = if ($j -and $j.response) { @($j.response.data).Count } else { 0 }
  if ($cn -gt 0) { Say "  ITS $label 키 정상 (수도권 고속도로 CCTV $cn 개 확인)" 'Green' }
  else { Say "  ! ITS $label 키 응답이 이상해요: $(if ($h) { $h.resultMsg } else { $txt.Substring(0, [Math]::Min(150, $txt.Length)) })" 'Yellow' }
}
ItsCheck '메인' $ITS_KEY
$ITS_KEY2 = ''; try { $ITS_KEY2 = KeyOf 'DEFAULT_ITS_KEY2' } catch {}
if ($ITS_KEY2) { ItsCheck '백업' $ITS_KEY2 } else { Say '  (ITS 백업 키는 app.js에 없어요)' }
Say '  앱은 3일마다 CCTV 목록을 새로 받아요.'
# TomTom 키 두 개 (차로·제한 속도·터널): 아주 짧은 길 하나만 물어봄
$ttm = [regex]::Match($html, "const TT_KEYS = \['([^']*)', '([^']*)'\]")
if ($ttm.Success) {
  $n = 0
  foreach ($k in $ttm.Groups[1].Value, $ttm.Groups[2].Value) {
    $n++
    try { $j = FetchJson "https://kr-api.tomtom.com/routing/1/calculateRoute/37.26560,127.00000:37.26360,127.02860/json?instructionsType=text&language=ko-KR&traffic=false&travelMode=car&sectionType=lanes&key=$k"; if ($j.routes) { Say "  TomTom 키$n 정상 ($([math]::Round($j.routes[0].summary.lengthInMeters / 1000, 1))km 길 확인)" 'Green' } }
    catch { Say "  ! TomTom 키$n 확인 실패: $($_.Exception.Message) (키에 Domain 허용을 걸어 두었으면 PC에서는 403이 나와도 괜찮아요)" 'Yellow' }
  }
}
try {
  $j = FetchJson "https://apis.data.go.kr/B552584/EvCharger/getChargerInfo?serviceKey=$EV_KEY&pageNo=1&numOfRows=1&dataType=JSON&zcode=41"
  Say "  충전소 인증키 정상 (경기 충전기 $($j.totalCount)대). 앱은 고속도로 휴게소 충전소를 저절로 새로 받아요." 'Green'
} catch { Say "  ! 충전소 인증키 확인 실패: $($_.Exception.Message)" 'Red' }

# =====================================================================
# 4~8. 단속카메라 · 주의 구간 · 공중화장실 · 색깔유도선 · 지하철 (map-data*.js 지도 파일은 건드리지 않음)
#   - 건수(또는 파일 기준일)가 지난번과 같으면 받지 않음 (30일 지나면 한 번 다시 받아 확인)
#   - 새로 만든 내용이 지금 파일과 같으면 그대로 · 20% 넘게 줄면 바꾸지 않음 · 바꾸기 전 '업데이트-백업'에
#   - 받은 곳(자료 번호·표 이름·주소·기준일·건수)은 '업데이트-출처.json'에 적고, 예전과 주소가 다르면 알려 줌
# =====================================================================
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Web.Extensions
$JSS = New-Object Web.Script.Serialization.JavaScriptSerializer; $JSS.MaxJsonLength = [int]::MaxValue
$srcPath = "$dir\업데이트-출처.json"
$srcOld = $null; if (Test-Path $srcPath) { try { $srcOld = [IO.File]::ReadAllText($srcPath, [Text.Encoding]::UTF8) | ConvertFrom-Json } catch {} }
$srcNew = [ordered]@{}
$moved = New-Object Collections.Generic.List[string]
function SrcOld([string]$name) { if ($srcOld -and $srcOld.PSObject.Properties[$name]) { $srcOld.$name } else { $null } }
function SrcSet([string]$name, [string]$label, [hashtable]$info) {
  $o = SrcOld $name
  if ($o) {
    foreach ($k in 'pk', 'table', 'url') {
      if ($info[$k] -and $o.PSObject.Properties[$k] -and [string]$o.$k -and [string]$o.$k -ne [string]$info[$k]) { $m = "$label 다운로드 경로가 바뀌었어요: 예전 $($o.$k) → 새 $($info[$k])"; Say "  ! $m" 'Yellow'; $moved.Add($m) }
    }
  }
  $info['checked'] = (Get-Date -Format 'yyyy-MM-dd HH:mm'); $srcNew[$name] = [pscustomobject]$info
}
function SrcKeep([string]$name) { $o = SrcOld $name; if ($o) { $srcNew[$name] = $o } }
# 지난번과 같은 건수이고 30일 안에 확인했으면 true
function Fresh([string]$name, [string]$ver, [string]$file) {
  $o = SrcOld $name
  if (-not $o -or [string]$o.ver -ne $ver -or -not (Test-Path "$dir\$file")) { return $false }
  try { return ((Get-Date) - [datetime]$o.checked).TotalDays -lt 30 } catch { return $false }
}
function FileText([string]$f) { if (Test-Path "$dir\$f") { [IO.File]::ReadAllText("$dir\$f", [Text.Encoding]::UTF8) } else { '' } }
function Manual([string]$label, [string]$page, [string]$extra = '') {
  Say "  ! $label 자료를 받지 못해서 지금 파일을 그대로 둬요 (앱은 예전 자료로 계속 돼요)" 'Yellow'
  Say "    직접 확인: $page 를 열어 자료가 그대로 있는지 보세요." 'Yellow'
  if ($extra) { Say "    $extra" 'Yellow' }
  Say "    자료 번호·주소가 바뀌었으면 새 주소를 알려 주세요 (update.ps1을 고쳐요)." 'Yellow'
}
# 새 내용으로 바꿈 (날짜 줄만 다르면 그대로 · 20% 넘게 줄면 그대로 · 바꾸기 전 백업)
function Swap([string]$file, [string]$newText, [int]$oldN, [int]$newN, [string]$label, [string]$norm) {
  $old = FileText $file
  $a = if ($norm) { $old -replace $norm, '' } else { $old }; $b = if ($norm) { $newText -replace $norm, '' } else { $newText }
  if ($old -and ($a -replace "`r", '') -eq ($b -replace "`r", '')) { Say "  → $file 바뀐 것 없음 ($newN 개)"; return }
  if ($oldN -gt 0 -and $newN -lt $oldN * 0.8) { Say "  ! $label 이(가) $oldN → $newN 개로 20% 넘게 줄어서 $file 을 바꾸지 않았어요 (자료를 덜 받았을 수 있어요. 다음에 다시 해 보세요)" 'Yellow'; return }
  Backup $file; [IO.File]::WriteAllText("$dir\$file", $newText, $UTF8); $changed.Add($file)
  Say "  → $file 바뀜 ($label $oldN → $newN 개)" 'Green'
}
# 공공데이터포털 표준데이터: 목록 정보(건수·표 이름·칸) → 10000개씩 JSON (화면의 CSV 내려받기와 같은 주소)
function StdHead([string]$pk) {
  $ss = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $ref = "https://www.data.go.kr/data/$pk/standard.do"
  try { $null = Invoke-WebRequest -UseBasicParsing $ref -WebSession $ss -TimeoutSec 60 -UserAgent 'Mozilla/5.0' } catch {}
  $H = @{ 'X-Requested-With' = 'XMLHttpRequest'; Referer = $ref }
  $cl = (Invoke-WebRequest -UseBasicParsing "https://www.data.go.kr/download/columList.json?pk=$pk&ext=CSV" -WebSession $ss -TimeoutSec 60 -Headers $H -UserAgent 'Mozilla/5.0').Content | ConvertFrom-Json
  if (-not $cl.tableVO -or -not $cl.tableVO.svcTableNm -or -not [int]$cl.totalCount) { throw "자료($pk) 목록 정보를 읽지 못했어요 (사이트가 바뀌었을 수 있어요)" }
  return [pscustomobject]@{ pk = $pk; ref = $ref; ss = $ss; H = $H; total = [int]$cl.totalCount; table = [string]$cl.tableVO.svcTableNm; cols = @($cl.tableVO.colNmList); name = [string]$cl.fileName }
}
function StdRows($hd) {
  $all = New-Object Collections.Generic.List[object]
  $q = ($hd.cols | ForEach-Object { 'colNmList=' + [uri]::EscapeDataString($_) }) -join '&'
  $pages = [Math]::Ceiling($hd.total / 10000)
  for ($p = 1; $p -le $pages; $p++) {
    $u = "https://www.data.go.kr/download/standard.json?publicDataPk=$($hd.pk)&$q&totalCount=$($hd.total)&svcTableNm=$($hd.table)&perPage=10000&page=$p"
    $txt = $null
    for ($t = 0; -not $txt; $t++) {
      try { $r = Invoke-WebRequest -UseBasicParsing $u -WebSession $hd.ss -TimeoutSec 300 -Headers $hd.H -UserAgent 'Mozilla/5.0'; $txt = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()) }
      catch { if ($t -ge 2) { throw }; Start-Sleep -Seconds (3 * ($t + 1)) }
    }
    foreach ($x in $JSS.DeserializeObject($txt)) { $all.Add($x) }
  }
  if ($all.Count -lt $hd.total * 0.95) { throw "자료를 덜 받았어요 ($($all.Count)/$($hd.total)건)" }
  return , $all
}
function Num([object]$v) { $d = 0.0; if ([double]::TryParse(([string]$v).Trim(), [Globalization.NumberStyles]::Float, $CI, [ref]$d)) { $d } else { [double]::NaN } }

# ---------- 4. 단속카메라 (cam-data.js) ----------
Say ''
Say '[4] 단속카메라 (cam-data.js · 전국무인교통단속카메라표준데이터)' 'Cyan'
function CamBuild($rows) {
  $norm = { param($v) $s = ([string]$v).Trim(); if ($s -match '^0+(\d)') { $s = $s -replace '^0+', '' }; $s }
  $byKey = @{}; $res = New-Object Collections.Generic.List[object]; $date = ''
  foreach ($r in $rows) {
    $la = Num $r.LATITUDE; $ln = Num $r.LONGITUDE
    if ([double]::IsNaN($la) -or [double]::IsNaN($ln) -or $la -lt 33 -or $la -gt 39 -or $ln -lt 124 -or $ln -gt 132) { continue }
    $parts = @((([string]$r.REGLT_SE).Trim() -replace '\s', '') -split '\+' | ForEach-Object { & $norm $_ })
    $sec = & $norm $r.REGLT_SCTN_LC_SE
    $lim = 0; [void][int]::TryParse(([string]$r.LMTT_VE).Trim(), [ref]$lim)
    $t = $null
    if ($sec -eq '1') { $t = 'k' } elseif ($sec -eq '2') { $t = 'e' }
    elseif ($parts -contains '1' -and $parts -contains '2') { $t = 'b' } elseif ($parts -contains '1') { $t = 's' }
    elseif ($parts -contains '2') { $t = 'g' } elseif ($parts -contains '99' -and $lim -gt 0) { $t = 'x' }
    if (-not $t -or ($t -ne 'g' -and $lim -le 0)) { continue }
    if ($lim -gt 130) { $lim = 0 }
    $len = Num $r.OVRSPD_REGLT_SCTN_LT; if ([double]::IsNaN($len) -or $len -gt 60 -or $len -lt 0) { $len = 0 }
    $z = & $norm $r.PRTCAREA_TYPE; $zone = if ($z -eq '1') { 1 } elseif ($z -eq '2') { 2 } elseif ($z -eq '3') { 3 } else { 0 }
    $hw = if ([string]$r.ROAD_KND -eq '고속국도') { 1 } else { 0 }
    if ([string]$r.REFERENCE_DATE -gt $date) { $date = [string]$r.REFERENCE_DATE }
    $gx = [Math]::Floor($ln / 0.00035); $gy = [Math]::Floor($la / 0.0003); $hit = $null
    for ($i = -1; $i -le 1 -and -not $hit; $i++) { for ($j = -1; $j -le 1 -and -not $hit; $j++) {
      $k = "$($gx + $i),$($gy + $j),$t,$lim"
      if ($byKey.ContainsKey($k)) { foreach ($o in $byKey[$k]) { if ([Math]::Abs($o.la - $la) -lt 0.0003 -and [Math]::Abs($o.ln - $ln) -lt 0.00035) { $hit = $o; break } } }
    } }
    if ($hit) { if ($len -gt $hit.len) { $hit.len = $len }; if ($zone -and -not $hit.zone) { $hit.zone = $zone }; continue }
    $o = [pscustomobject]@{ la = $la; ln = $ln; t = $t; lim = $lim; len = $len; zone = $zone; hw = $hw }
    $k = "$gx,$gy,$t,$lim"; if (-not $byKey.ContainsKey($k)) { $byKey[$k] = New-Object Collections.Generic.List[object] }; $byKey[$k].Add($o); $res.Add($o)
  }
  $sb = New-Object Text.StringBuilder
  foreach ($o in ($res | Sort-Object la, ln)) {
    $s = '{0},{1},{2},{3}' -f [Math]::Round($o.la * 1e5), [Math]::Round($o.ln * 1e5), $o.t, $o.lim
    $tail = @($(if ($o.len -gt 0) { $o.len.ToString('0.##', $CI) } else { '' }), $(if ($o.zone) { [string]$o.zone } else { '' }), $(if ($o.hw) { 'h' } else { '' }))
    while ($tail.Count -and $tail[-1] -eq '') { $tail = @($tail | Select-Object -SkipLast 1) }
    if ($tail.Count) { $s += ',' + ($tail -join ',') }
    [void]$sb.Append($s).Append(';')
  }
  $js = "// 🚨 단속카메라 (공공데이터포털 '전국무인교통단속카메라표준데이터', 경찰청) — 주정차 단속 제외, 차로별 카메라는 하나로`r`n" +
    "// 한 줄(';'로 구분): 위도×1e5, 경도×1e5, 종류(s 과속 g 신호 b 신호·과속 k 구간단속 시작 e 구간단속 끝 x 기타), 제한속도, 구간 길이km, 보호구역(1 노인 2 어린이 3 장애인), h 고속도로`r`n" +
    "window.CAM_DATA = { date: '$date', rows: '$($sb.ToString().TrimEnd(';'))' };`r`n"
  return [pscustomobject]@{ text = $js; n = $res.Count; date = $date }
}
try {
  $hd = StdHead '15028200'
  if (Fresh 'cam' "$($hd.total)" 'cam-data.js') { Say "  → 그대로 (전국 $($hd.total)건 · 지난번과 같음)"; $o = SrcOld 'cam'; SrcSet 'cam' '단속카메라' @{ pk = $hd.pk; table = $hd.table; url = 'https://www.data.go.kr/download/standard.json'; ver = "$($hd.total)"; date = $o.date; n = $o.n } }
  else {
    Say "  전국 $($hd.total)건 받는 중… (1~3분)"
    $b = CamBuild (StdRows $hd)
    $old = FileText 'cam-data.js'; $oldDate = [regex]::Match($old, "date: '([^']*)'").Groups[1].Value
    $oldN = if ($old) { ([regex]::Match($old, "rows: '([^']*)'").Groups[1].Value -split ';').Count } else { 0 }
    Say "  기준일 $oldDate → $($b.date), 카메라 $oldN → $($b.n) 곳"
    Swap 'cam-data.js' $b.text $oldN $b.n '단속카메라' ''
    SrcSet 'cam' '단속카메라' @{ pk = $hd.pk; table = $hd.table; url = 'https://www.data.go.kr/download/standard.json'; ver = "$($hd.total)"; date = $b.date; n = $b.n }
  }
} catch { Say "  ! $($_.Exception.Message)" 'Yellow'; Manual '단속카메라' 'https://www.data.go.kr/data/15028200/standard.do'; SrcKeep 'cam' }

# ---------- 5. 주의 구간 (zone-data.js): 어린이·노인장애인 보호구역 · 과속방지턱 · 보행자 사고다발지역 ----------
Say ''
Say '[5] 주의 구간 (zone-data.js · 보호구역·과속방지턱·사고다발지역 표준데이터)' 'Cyan'
$ZS = [ordered]@{ kid = @('15012891', '어린이보호구역'); old = @('15034532', '노인장애인보호구역'); bump = @('15028195', '과속방지턱'); acc = @('15029185', '보행자 교통사고다발지역') }
function ZPack($rows, $grid, $extra) {
  $seen = @{}; $out = New-Object Collections.Generic.List[string]
  foreach ($r in $rows) {
    $la = Num $r.LATITUDE; $ln = Num $r.LONGITUDE
    if ([double]::IsNaN($la) -or [double]::IsNaN($ln) -or $la -lt 33 -or $la -gt 38.7 -or $ln -lt 124.5 -or $ln -gt 132) { continue }
    $ex = if ($extra) { & $extra $r } else { '' }
    if ($null -eq $ex) { continue }
    $key = [string][Math]::Round($la * 111000 / $grid) + ',' + [string][Math]::Round($ln * 88000 / $grid) + $ex
    if ($seen.ContainsKey($key)) { continue }; $seen[$key] = 1
    $out.Add([string][Math]::Round($la * 1e5) + ',' + [string][Math]::Round($ln * 1e5) + $ex)
  }
  return , $out
}
try {
  $hds = [ordered]@{}; foreach ($k in $ZS.Keys) { $hds[$k] = StdHead $ZS[$k][0] }
  $ver = ($ZS.Keys | ForEach-Object { "$($_)=$($hds[$_].total)" }) -join '|'
  if (Fresh 'zone' $ver 'zone-data.js') { Say "  → 그대로 ($(($ZS.Keys | ForEach-Object { "$($ZS[$_][1]) $($hds[$_].total)" }) -join ' · ') · 지난번과 같음)"; SrcSet 'zone' '주의 구간' @{ pk = (($ZS.Values | ForEach-Object { $_[0] }) -join ','); table = (($hds.Values | ForEach-Object { $_.table }) -join ','); url = 'https://www.data.go.kr/download/standard.json'; ver = $ver } }
  else {
    $R = @{}
    foreach ($k in $ZS.Keys) { Say "  $($ZS[$k][1]) $($hds[$k].total)건 받는 중…"; $R[$k] = StdRows $hds[$k] }
    $P = [ordered]@{
      kid = ZPack $R['kid'] 40 $null
      old = ZPack $R['old'] 40 { param($r) $t = [string]$r.LC_TYPE; if ($t -eq '2' -or $t -eq '02') { ',2' } else { ',1' } }
      bump = ZPack $R['bump'] 8 $null
      acc = ZPack @($R['acc'] | Where-Object { $y = 0; [void][int]::TryParse([string]$_.ACDNT_YEAR, [ref]$y); $y -ge 2021 -and [string]$_.ACDNT_TYPE_SE -ne '자전거' }) 120 $null
    }
    $old = FileText 'zone-data.js'; $bad = @()
    foreach ($k in $P.Keys) {
      $m = [regex]::Match($old, "$($k):`"([^`"]*)`""); $on = if ($m.Success -and $m.Groups[1].Value) { ($m.Groups[1].Value -split ';').Count } else { 0 }
      Say "  $($ZS[$k][1]): $on → $($P[$k].Count) 곳"
      if ($on -gt 0 -and $P[$k].Count -lt $on * 0.8) { $bad += $ZS[$k][1] }
    }
    $js = "// 주의 구간 (공공데이터포털 표준데이터): 어린이보호구역 · 노인장애인보호구역(2=장애인) · 과속방지턱 · 보행자 교통사고다발지역(2021년~, 자전거 뺌). 위도·경도 ×1e5`n" +
      "window.ZONE_DATA={kid:`"" + ($P['kid'] -join ';') + "`",old:`"" + ($P['old'] -join ';') + "`",bump:`"" + ($P['bump'] -join ';') + "`",acc:`"" + ($P['acc'] -join ';') + "`"};`n"
    if ($bad.Count) { Say "  ! $($bad -join ', ') 이(가) 20% 넘게 줄어서 zone-data.js를 바꾸지 않았어요 (다음에 다시 해 보세요)" 'Yellow' }
    else { $tot = 0; foreach ($k in $P.Keys) { $tot += $P[$k].Count }; $otot = 0; foreach ($m in [regex]::Matches($old, ':"([^"]*)"')) { if ($m.Groups[1].Value) { $otot += ($m.Groups[1].Value -split ';').Count } }; Swap 'zone-data.js' $js $otot $tot '주의 구간' '' }
    SrcSet 'zone' '주의 구간' @{ pk = (($ZS.Values | ForEach-Object { $_[0] }) -join ','); table = (($hds.Values | ForEach-Object { $_.table }) -join ','); url = 'https://www.data.go.kr/download/standard.json'; ver = $ver }
  }
} catch { Say "  ! $($_.Exception.Message)" 'Yellow'; Manual '주의 구간' 'https://www.data.go.kr/data/15012891/standard.do (어린이) · 15034532 (노인장애인) · 15028195 (과속방지턱) · 15029185 (사고다발)'; SrcKeep 'zone' }

# ---------- 6. 공중화장실 (toilet-data.js): 친구 경로 지역(서울·인천·경기·대전·세종·충남·충북·전북·광주·전남)만 ----------
Say ''
Say '[6] 공중화장실 (toilet-data.js · 전국공중화장실표준데이터)' 'Cyan'
function ToiletBuild($rows) {
  $re = '^(서울|인천|경기|대전|세종|충청남도|충남|충청북도|충북|전라북도|전북|광주|전라남도|전남)'
  $n = { param($v) $x = 0; if ([int]::TryParse([string]$v, [ref]$x)) { $x } else { 0 } }
  $yes = { param($v) [string]$v -match '^(Y|y|예|있음|O|유)' }
  $q = { param($s) '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }
  $f5 = { param($v) ($v.ToString('F5', $CI)).TrimEnd('0').TrimEnd('.') }
  $out = New-Object Collections.Generic.List[string]; $seen = @{}
  foreach ($r in $rows) {
    $addr = [string]$r.RDNMADR; if (-not $addr.Trim()) { $addr = [string]$r.LNMADR }
    $addr = $addr.Trim() -replace '\s+', ' '
    if ($addr -notmatch $re) { continue }
    $lat = Num $r.LATITUDE; $lng = Num $r.LONGITUDE
    if ([double]::IsNaN($lat) -or [double]::IsNaN($lng) -or $lat -lt 33 -or $lat -gt 39 -or $lng -lt 124 -or $lng -gt 132) { continue }
    $name = ([string]$r.TOILET_NM).Trim() -replace '\s+', ' '
    $key = '{0:F5},{1:F5},{2}' -f $lat, $lng, $name
    if ($seen.ContainsKey($key)) { continue }; $seen[$key] = 1
    $fl = 0
    if ((& $n $r.MEN_HANDICAP_TOILET_BOWL_NUMBER) + (& $n $r.LADIES_HANDICAP_TOILET_BOWL_NUMBER) + (& $n $r.MEN_HANDICAP_URINAL_NUMBER) -gt 0) { $fl += 1 }
    if (& $yes $r.EMG_BELL_YN) { $fl += 2 }
    $dp = ([string]$r.DIPERS_EXCHG_POSI).Trim(); if ($dp -and $dp -notmatch '^(없음|N|n|미설치|-|무)$') { $fl += 4 }
    if (& $yes $r.ENTERENT_CCTV_YN) { $fl += 8 }
    if (& $yes $r.UNISEX_TOILET_YN) { $fl += 16 }
    $ty = ([string]$r.TOILET_TYPE).Trim(); $tc = if ($ty -match '공중') { 0 } elseif ($ty -match '개방') { 1 } else { 2 }
    $open = ((([string]$r.OPEN_TIME).Trim() -replace '\s+', ' ') -replace '\s*\+\s*', ' · ').Trim('· ')
    if ($open.Length -gt 80) { $open = $open.Substring(0, 80) + '…' }
    $out.Add(('[{0},{1},{2},{3},{4},{5},{6},{7},{8},{9}]' -f (& $f5 $lat), (& $f5 $lng), (& $q $name), (& $q $addr), (& $q $open), $fl, (& $n $r.MEN_TOILET_BOWL_NUMBER), (& $n $r.MEN_URINE_NUMBER), (& $n $r.LADIES_TOILET_BOWL_NUMBER), $tc))
  }
  $hdr = "// 🚻 공중화장실 (공공데이터포털 '전국공중화장실표준데이터', 행정안전부) — 서울·인천·경기·대전·세종·충남·충북·전북·광주·전남, 좌표 있는 것만`n// 한 줄: [위도, 경도, 이름, 주소, 개방시간, 표시(1 장애인 2 비상벨 4 기저귀 8 CCTV 16 남녀공용), 남 대변기, 남 소변기, 여 대변기, 구분(0 공중 1 개방 2 기타)]`n"
  return [pscustomobject]@{ text = $hdr + "window.TOILET_DATA = { date: '$(Get-Date -Format yyyy-MM-dd)', rows: [`n" + ($out -join ",`n") + "`n] };`n"; n = $out.Count }
}
try {
  $hd = StdHead '15012892'
  if (Fresh 'toilet' "$($hd.total)" 'toilet-data.js') { Say "  → 그대로 (전국 $($hd.total)건 · 지난번과 같음)"; $o = SrcOld 'toilet'; SrcSet 'toilet' '공중화장실' @{ pk = $hd.pk; table = $hd.table; url = 'https://www.data.go.kr/download/standard.json'; ver = "$($hd.total)"; n = $o.n } }
  else {
    Say "  전국 $($hd.total)건 받는 중… (1~3분)"
    $b = ToiletBuild (StdRows $hd)
    $oldN = ([regex]::Matches((FileText 'toilet-data.js'), '(?m)^\[')).Count
    Swap 'toilet-data.js' $b.text $oldN $b.n '화장실' "date: '[^']*'"
    SrcSet 'toilet' '공중화장실' @{ pk = $hd.pk; table = $hd.table; url = 'https://www.data.go.kr/download/standard.json'; ver = "$($hd.total)"; n = $b.n }
  }
} catch { Say "  ! $($_.Exception.Message)" 'Yellow'; Manual '공중화장실' 'https://www.data.go.kr/data/15012892/standard.do'; SrcKeep 'toilet' }

# ---------- 7. 고속도로 노면 색깔유도선 (cgl-data.js): 도로공사 CSV(1년에 한두 번) + 카카오로 나들목·분기점 위치 ----------
Say ''
Say '[7] 노면 색깔유도선 (cgl-data.js · 한국도로공사_노면색깔유도선 현황)' 'Cyan'
function CglBuild([string]$csvText, [string]$verName) {
  $rows = $csvText | ConvertFrom-Csv
  $ic = @($rows | Where-Object { $_.비고 -match '나들목|분기점' -and $_.분기형태 -notmatch '영업소|졸음|하이패스' -and $_.'시설물 명칭' -notmatch '휴게소|졸음|영업소|SA' })
  if ($ic.Count -lt 100) { throw "CSV에서 나들목·분기점 줄이 $($ic.Count)개뿐이에요 (칸 이름이 바뀌었을 수 있어요)" }
  $facNames = { param($row)
    $first = ($row.비고 -split '[,\s]+') | Where-Object { $_ -match '나들목|분기점' } | Select-Object -First 1
    $kind = if ($first -eq '분기점') { '분기점' } else { '나들목' }
    foreach ($x in (($row.'시설물 명칭' -replace '\s', '') -split ',')) { if (-not $x) { continue }; $x = $x -replace 'IC$', '나들목' -replace 'JC$', '분기점'; if ($x -notmatch '(나들목|분기점)$') { $x = $x + $kind }; $x } }
  $normC = { param($c) $c = ($c -replace '\s', ''); if (!$c -or $c -match '미개통') { return '' }; $c = ($c -split '[,/(]')[0]
    if ($c -match '분홍') { 'p' } elseif ($c -match '연한녹색|연녹색|연두') { 'lg' } elseif ($c -match '녹색|초록') { 'g' } elseif ($c -match '청색|파랑') { 'b' } elseif ($c -match '주황') { 'o' } else { '' } }
  $kw = { param($q) try { @((FetchJson "https://dapi.kakao.com/v2/local/search/keyword.json?size=5&query=$(Enc $q)" @{ Authorization = "KakaoAK $KAKAO_KEY" }).documents) } catch { @() } }
  $fac = @{}; $miss = 0
  $names = @($ic | ForEach-Object { & $facNames $_ } | Select-Object -Unique)
  Say "  나들목·분기점 $($names.Count)곳 위치 찾는 중 (카카오)…"
  foreach ($nm in $names) {
    $base = $nm -replace '(나들목|분기점)$', ''; $kind = if ($nm -match '분기점$') { 'JC' } else { 'IC' }; $kor = if ($kind -eq 'JC') { '분기점' } else { '나들목' }
    $docs = & $kw "$base$kind"
    $hit = $docs | Where-Object { $pn = ($_.place_name -replace '\s', ''); $pn -match ('^' + [regex]::Escape($base) + $kind) -or $pn -match ('^' + [regex]::Escape($base) + $kor) } | Select-Object -First 1
    if (-not $hit) { $hit = $docs | Where-Object { ($_.place_name -replace '\s', '') -match ('^' + [regex]::Escape($base) + '.*' + $kind) } | Select-Object -First 1 }
    if ($hit) { $fac[$nm] = @([math]::Round([double]$hit.y, 5), [math]::Round([double]$hit.x, 5)) } else { $miss++ }
    Start-Sleep -Milliseconds 50
  }
  $dirC = @{}
  $alias = @{ '공항' = '무안국제공항'; '혁신도시' = '대구혁신도시'; '상매' = '상매동 대구'; '범물' = '범물동 대구'; '다부' = '다부IC'; '근덕' = '근덕면 삼척'; '서상' = '서상IC'; '내서' = '내서읍'; '현풍' = '현풍읍'; '기장' = '기장군청'; '언양' = '언양읍'; '달서' = '달서구청'; '분당' = '분당구청'; '판교' = '판교역'; '일산' = '일산동구청'; '서울' = '서울시청' }
  foreach ($d in @($ic | ForEach-Object { $_.방향 -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -notmatch '양방향|진입부|진출부|선$' } | Select-Object -Unique)) {
    $docs = & $kw $(if ($alias.ContainsKey($d)) { $alias[$d] } else { "$($d)시청" })
    if (-not $docs.Count) { $docs = & $kw "$($d)군청" }
    if (-not $docs.Count) { $docs = & $kw $d }
    if ($docs.Count) { $dirC[$d] = @([math]::Round([double]$docs[0].y, 4), [math]::Round([double]$docs[0].x, 4)) }
    Start-Sleep -Milliseconds 50
  }
  $out = New-Object Collections.Generic.List[string]; $seen = @{}
  foreach ($row in $ic) {
    $cl = & $normC $row.좌; $cr = & $normC $row.우
    if (!$cl -and !$cr) { continue }
    $dj = (@(($row.방향 -split ',') | ForEach-Object { $_.Trim() } | Where-Object { $_ }) | ForEach-Object { '"' + $_ + '"' }) -join ','
    $one = if ($row.분기형태 -match '1점1분기') { 1 } else { 0 }
    foreach ($nm in (& $facNames $row)) { if (-not $fac.ContainsKey($nm)) { continue }; $line = "[""$nm"",[$dj],""$cl"",""$cr"",$one]"; if ($seen.ContainsKey($line)) { continue }; $seen[$line] = 1; $out.Add($line) }
  }
  $fj = ($fac.GetEnumerator() | Sort-Object Name | ForEach-Object { '"' + $_.Name + '":[' + $_.Value[0].ToString($CI) + ',' + $_.Value[1].ToString($CI) + ']' }) -join ','
  $dcj = ($dirC.GetEnumerator() | Sort-Object Name | ForEach-Object { '"' + $_.Name + '":[' + $_.Value[0].ToString($CI) + ',' + $_.Value[1].ToString($CI) + ']' }) -join ','
  if ($miss) { Say "  (위치를 못 찾은 시설 $miss 곳은 뺌)" }
  $js = "// 고속도로 노면 색깔유도선 [시설, 방향들, 왼쪽 선 색, 오른쪽 선 색, 1점1분기(선 하나)] ($verName, 공공데이터포털). 나들목·분기점만, 좌표는 카카오 장소 검색`r`n" +
    "window.CGL_DATA={fac:{$fj},dir:{$dcj},rows:[" + ($out -join ',') + "]};`r`n"
  return [pscustomobject]@{ text = $js; n = $out.Count }
}
try {
  $CGL_PK = '15118978'; $csv = $null; $verName = ''; $atch = ''
  $local = Get-ChildItem -Path $dir -Filter '*노면색깔유도선*.csv' -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  try {
    $fj = (Invoke-WebRequest -UseBasicParsing -Method Post -UserAgent 'Mozilla/5.0' -TimeoutSec 60 "https://www.data.go.kr/tcs/dss/selectFileDataDownload.do?recommendDataYn=Y&publicDataPk=$CGL_PK&fileDetailSn=1").Content | ConvertFrom-Json
    if (-not $fj.atchFileId) { throw '파일 정보를 얻지 못했어요 (사이트가 바뀌었을 수 있어요)' }
    $atch = [string]$fj.atchFileId; $verName = [string]$fj.dataSetFileDetailInfo.dataNm
  } catch { if (-not $local) { throw }; Say "  인터넷으로 확인하지 못해서 폴더의 파일을 씀: $($local.Name)" 'Yellow'; $verName = $local.BaseName }
  $curName = [regex]::Match((FileText 'cgl-data.js'), '\((한국도로공사_노면색깔유도선[^,)]*)').Groups[1].Value
  if ($verName -and $verName -eq $curName) { Say "  → 그대로 ($verName · 새 파일 없음)" }
  else {
    if ($atch) {
      $lim = (Invoke-WebRequest -UseBasicParsing -Method Post -UserAgent 'Mozilla/5.0' -TimeoutSec 60 -Uri 'https://www.data.go.kr/cmm/cmm/check-limit.json' -Body @{ atchFileId = $atch; fileDetailSn = '1' }).Content | ConvertFrom-Json
      if ($lim.needCaptcha) { if (-not $local) { throw '공공데이터포털이 사람 확인(그림 문자)을 요구해요' } }
      else { $wc = New-Object Net.WebClient; $wc.Headers.Add('User-Agent', 'Mozilla/5.0'); $bytes = $wc.DownloadData("https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=$atch&fileDetailSn=1&dataNm=cgl"); $csv = [Text.Encoding]::GetEncoding(949).GetString($bytes); if ($csv -notmatch '분기형태') { $csv = [Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xFEFF) } }
    }
    if (-not $csv -and $local) { $bytes = [IO.File]::ReadAllBytes($local.FullName); $csv = [Text.Encoding]::GetEncoding(949).GetString($bytes); if ($csv -notmatch '분기형태') { $csv = [Text.Encoding]::UTF8.GetString($bytes).TrimStart([char]0xFEFF) } }
    Say "  새 파일: $verName (지금 앱: $curName)"
    $b = CglBuild $csv $verName
    $oldN = ([regex]::Matches((FileText 'cgl-data.js'), '\["[^"]+",\[')).Count
    Swap 'cgl-data.js' $b.text $oldN $b.n '유도선 줄' ''
  }
  SrcSet 'cgl' '노면 색깔유도선' @{ pk = $CGL_PK; url = 'https://www.data.go.kr/tcs/dss/selectFileDataDownload.do'; file = $atch; ver = $verName }
} catch { Say "  ! $($_.Exception.Message)" 'Yellow'; Manual '노면 색깔유도선' 'https://www.data.go.kr/data/15118978/fileData.do' "CSV를 직접 받아 이 폴더에 넣고(파일 이름에 '노면색깔유도선'이 들어가게) 다시 실행하면 그 파일을 써요."; SrcKeep 'cgl' }

# ---------- 8. 지하철 노선·역 (subway-data.js): OpenStreetMap (한 달에 한 번 확인, 역·노선 수가 바뀌었을 때만 바꿈) ----------
Say ''
Say '[8] 지하철 노선·역 (subway-data.js · OpenStreetMap)' 'Cyan'
$SUB_DEF = [ordered]@{
  '1' = @('1호선', '#0052A4'); '2' = @('2호선', '#00A84D'); '3' = @('3호선', '#EF7C1C'); '4' = @('4호선', '#00A5DE'); '5' = @('5호선', '#996CAC')
  '6' = @('6호선', '#CD7C2F'); '7' = @('7호선', '#747F00'); '8' = @('8호선', '#E6186C'); '9' = @('9호선', '#BDB092')
  'KJ' = @('경의중앙선', '#77C4A3'); 'A' = @('공항철도', '#0090D2'); 'KC' = @('경춘선', '#0C8E72'); 'SB' = @('수인분당선', '#FABE00')
  'SS' = @('신분당선', '#D4003B'); 'KK' = @('경강선', '#003DA5'); 'SH' = @('서해선', '#81A914'); 'GA' = @('GTX-A', '#9A6292')
  'I1' = @('인천1호선', '#7CA8D5'); 'I2' = @('인천2호선', '#ED8B00'); 'U' = @('의정부경전철', '#FDA600'); 'E' = @('용인경전철', '#509F22')
  'W' = @('우이신설선', '#B0CE18'); 'SL' = @('신림선', '#6789CA'); 'KG' = @('김포골드라인', '#A17800'); 'G1' = @('광주 1호선', '#009088')
}
function SubKey($t) {
  $ref = [string]$t.ref; $nm = [string]$t.name; $net = [string]$t.network
  if ($net -match '광주') { if ($ref -eq '1') { return 'G1' }; return $null }
  if ($ref -match '^[1-9]$') { return $ref }
  if ($ref -eq '인천1') { return 'I1' }; if ($ref -eq 'I2' -or $nm -match '인천 도시철도 2호선') { return 'I2' }
  if ($ref -match '신분당') { return 'SS' }; if ($ref -match '수인|분당') { return 'SB' }; if ($ref -match '공항') { return 'A' }
  if ($ref -match '경의') { return 'KJ' }; if ($ref -match '경춘') { return 'KC' }; if ($ref -match '경강') { return 'KK' }; if ($ref -match '서해') { return 'SH' }
  if ($ref -match 'GTX-A') { return 'GA' }; if ($ref -match '골드') { return 'KG' }; if ($ref -eq 'U' -or $nm -match '의정부') { return 'U' }
  if ($ref -match '용인' -or $nm -match '용인') { return 'E' }; if ($ref -eq 'Silim' -or $nm -match '신림') { return 'SL' }; if ($ref -eq 'W' -or $nm -match '우이') { return 'W' }
  return $null
}
function SubMerge($segs) {
  $used = New-Object bool[] $segs.Count; $ends = @{}
  $kf = { param($p) '{0:F6},{1:F6}' -f $p[0], $p[1] }
  for ($i = 0; $i -lt $segs.Count; $i++) { foreach ($p in @($segs[$i][0], $segs[$i][$segs[$i].Count - 1])) { $key = & $kf $p; if (-not $ends[$key]) { $ends[$key] = New-Object Collections.ArrayList }; [void]$ends[$key].Add($i) } }
  $res = @()
  for ($i = 0; $i -lt $segs.Count; $i++) {
    if ($used[$i]) { continue }; $used[$i] = $true
    $line = New-Object Collections.Generic.List[object]; $line.AddRange([object[]]$segs[$i])
    foreach ($side in 'end', 'start') {
      while ($true) {
        $p = if ($side -eq 'end') { $line[$line.Count - 1] } else { $line[0] }
        $cand = $ends[(& $kf $p)]; $nx = $null
        if ($cand) { foreach ($c in $cand) { if (-not $used[$c]) { $nx = $c; break } } }
        if ($null -eq $nx) { break }
        $used[$nx] = $true; $sg = [object[]]$segs[$nx]; $first = & $kf $sg[0]; $pk = & $kf $p
        if ($side -eq 'end') { if ($first -ne $pk) { [array]::Reverse($sg) }; for ($q = 1; $q -lt $sg.Count; $q++) { $line.Add($sg[$q]) } }
        else { if ($first -eq $pk) { [array]::Reverse($sg) }; $pre = New-Object Collections.Generic.List[object]; for ($q = 0; $q -lt $sg.Count - 1; $q++) { $pre.Add($sg[$q]) }; $line.InsertRange(0, $pre) }
      }
    }
    $res += , $line.ToArray()
  }
  return , $res
}
function SubSimp($pts, $tol) {
  $n = $pts.Count; if ($n -le 2) { return , $pts }
  $keep = New-Object bool[] $n; $keep[0] = $true; $keep[$n - 1] = $true
  $X = New-Object double[] $n; $Y = New-Object double[] $n
  for ($i = 0; $i -lt $n; $i++) { $X[$i] = $pts[$i][1] * 88.2; $Y[$i] = $pts[$i][0] * 111.32 }
  $st = New-Object Collections.Stack; $st.Push(@(0, ($n - 1)))
  while ($st.Count) {
    $ab = $st.Pop(); $a = $ab[0]; $b = $ab[1]; if ($b - $a -lt 2) { continue }
    $dx = $X[$b] - $X[$a]; $dy = $Y[$b] - $Y[$a]; $L = [Math]::Sqrt($dx * $dx + $dy * $dy); $md = -1; $mi = -1
    for ($i = $a + 1; $i -lt $b; $i++) {
      $d = if ($L -lt 1e-9) { [Math]::Sqrt(($X[$i] - $X[$a]) * ($X[$i] - $X[$a]) + ($Y[$i] - $Y[$a]) * ($Y[$i] - $Y[$a])) } else { [Math]::Abs($dy * $X[$i] - $dx * $Y[$i] + $X[$b] * $Y[$a] - $Y[$b] * $X[$a]) / $L }
      if ($d -gt $md) { $md = $d; $mi = $i }
    }
    if ($md -gt $tol) { $keep[$mi] = $true; $st.Push(@($a, $mi)); $st.Push(@($mi, $b)) }
  }
  $o = @(); for ($i = 0; $i -lt $n; $i++) { if ($keep[$i]) { $o += , $pts[$i] } }
  return , $o
}
function SubBuild([string]$osm) {
  $j = $osm | ConvertFrom-Json
  $ways = @{}; $nodes = @{}; $rels = @()
  foreach ($e in $j.elements) { if ($e.type -eq 'way') { $ways[[long]$e.id] = $e } elseif ($e.type -eq 'node') { $nodes[[long]$e.id] = $e } elseif ($e.type -eq 'relation') { $rels += $e } }
  if ($rels.Count -lt 20) { throw "노선 자료가 $($rels.Count)개뿐이에요" }
  $okRail = @('rail', 'subway', 'light_rail', 'monorail', 'narrow_gauge')
  $lineWays = @{}; $stops = New-Object Collections.ArrayList
  foreach ($r in $rels) {
    $k = SubKey $r.tags; if (-not $k) { continue }
    if (-not $lineWays[$k]) { $lineWays[$k] = New-Object 'Collections.Generic.HashSet[long]' }
    foreach ($m in $r.members) {
      if ($m.type -eq 'way' -and $m.role -notmatch 'platform') { $w = $ways[[long]$m.ref]; if ($w -and $w.geometry -and $okRail -contains [string]$w.tags.railway) { [void]$lineWays[$k].Add([long]$m.ref) } }
      elseif ($m.type -eq 'node' -and $m.role -match '^stop') { $nd = $nodes[[long]$m.ref]; if ($nd -and $nd.tags.name) { [void]$stops.Add(@([string]$nd.tags.name, [double]$nd.lat, [double]$nd.lon, $k)) } }
    }
  }
  $sb = New-Object Text.StringBuilder
  [void]$sb.Append("// 지하철 노선·역 (© OpenStreetMap 기여자, ODbL). 좌표: 위도·경도 × 100000, 선은 앞 점과의 차이`n")
  [void]$sb.Append("window.SUBWAY_DATA = { v: '$(Get-Date -Format yyyy-MM-dd)', L: {`n")
  $nl = 0
  foreach ($k in $SUB_DEF.Keys) {
    if (-not $lineWays[$k]) { continue }; $nl++
    $segs = @(); foreach ($id in $lineWays[$k]) { $g = $ways[$id].geometry; $segs += , ([object[]]($g | ForEach-Object { , @([double]$_.lat, [double]$_.lon) })) }
    $enc = @()
    foreach ($ln in (SubMerge $segs)) {
      $sp = SubSimp $ln 0.012; $pl = 0; $pg = 0; $nums = New-Object Collections.Generic.List[string]
      foreach ($p in $sp) { $la = [int][Math]::Round($p[0] * 1e5); $lo = [int][Math]::Round($p[1] * 1e5); $nums.Add([string]($la - $pl)); $nums.Add([string]($lo - $pg)); $pl = $la; $pg = $lo }
      $enc += '[' + ($nums -join ',') + ']'
    }
    [void]$sb.Append("  '$k': ['$($SUB_DEF[$k][0])', '$($SUB_DEF[$k][1])', [$($enc -join ',')]],`n")
  }
  [void]$sb.Append("}, S: [`n")
  $groups = $stops | Group-Object { $n = $_[0] -replace '\s*\(.*\)$', ''; if ($n -ne '서울역' -and $n.Length -gt 2) { $n = $n -replace '역$', '' }; $n }
  $nst = 0
  foreach ($g in $groups) {
    $cl = @()
    foreach ($p in $g.Group) {
      $hit = $null
      foreach ($c in $cl) { $dx = ($c.lon - $p[2]) * 88.2; $dy = ($c.lat - $p[1]) * 111.32; if ([Math]::Sqrt($dx * $dx + $dy * $dy) -lt 0.8) { $hit = $c; break } }
      if (-not $hit) { $hit = [pscustomobject]@{ lat = $p[1]; lon = $p[2]; sl = 0.0; sg = 0.0; n = 0; k = New-Object Collections.Generic.List[string] }; $cl += $hit }
      $hit.sl += $p[1]; $hit.sg += $p[2]; $hit.n++; $hit.lat = $hit.sl / $hit.n; $hit.lon = $hit.sg / $hit.n
      if (-not $hit.k.Contains($p[3])) { $hit.k.Add($p[3]) }
    }
    foreach ($c in $cl) { $ks = @($SUB_DEF.Keys | Where-Object { $c.k.Contains($_) }) -join ','; [void]$sb.Append("  ['$($g.Name -replace "'", "\'")', $([int][Math]::Round($c.lat * 1e5)), $([int][Math]::Round($c.lon * 1e5)), '$ks'],`n"); $nst++ }
  }
  [void]$sb.Append("] };`n")
  return [pscustomobject]@{ text = $sb.ToString(); st = $nst; lines = $nl }
}
try {
  $o = SrcOld 'subway'; $recent = $false
  if ($o -and (Test-Path "$dir\subway-data.js")) { try { $recent = ((Get-Date) - [datetime]$o.checked).TotalDays -lt 30 } catch {} }
  if ($recent) { Say "  → 그대로 (지난 확인 $($o.checked) · 한 달에 한 번 확인)"; SrcKeep 'subway' }
  else {
    $q = "[out:json][timeout:240];`n(rel[`"network`"~`"수도권 전철|광주.?도시철도`"][`"route`"~`"^(subway|light_rail|train)$`"];rel(id:7533582,7533583);)->.r;`n.r out body;`nway(r.r); out geom;`nnode(r.r); out;"
    $osm = $null; $used = ''
    foreach ($u in 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter') {
      try { Say "  OpenStreetMap에서 받는 중… ($u)"; $r = Invoke-WebRequest -Uri $u -Method Post -Body @{ data = $q } -TimeoutSec 300 -UserAgent 'map-data-builder/1.0' -UseBasicParsing; $osm = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray()); $used = $u; break }
      catch { Say "    받지 못함: $($_.Exception.Message)" }
    }
    if (-not $osm) { throw 'OpenStreetMap(Overpass) 서버에서 받지 못했어요' }
    $b = SubBuild $osm
    $old = FileText 'subway-data.js'
    $oSt = ([regex]::Matches($old, "(?m)^  \['")).Count; $oL = ([regex]::Matches($old, "(?m)^  '[A-Z0-9]+': \[")).Count
    Say "  노선 $oL → $($b.lines)개, 역 $oSt → $($b.st)곳"
    if ($oSt -eq $b.st -and $oL -eq $b.lines) { Say '  → subway-data.js 그대로 (역·노선 수가 같음)' }
    elseif ($b.lines -lt $oL) { Say "  ! 노선이 $oL → $($b.lines)개로 줄어서 바꾸지 않았어요 (자료를 덜 받았을 수 있어요)" 'Yellow' }
    else { Swap 'subway-data.js' $b.text $oSt $b.st '역' "v: '[^']*'" }
    SrcSet 'subway' '지하철 노선' @{ url = $used; ver = "$($b.lines)/$($b.st)" }
  }
} catch { Say "  ! $($_.Exception.Message)" 'Yellow'; Manual '지하철 노선' 'https://overpass-turbo.eu (OpenStreetMap)'; SrcKeep 'subway' }

# 받은 곳 기록 (이번에 확인 못 한 것은 예전 기록 그대로)
if ($srcOld) { foreach ($p in $srcOld.PSObject.Properties) { if (-not $srcNew.Contains($p.Name)) { $srcNew[$p.Name] = $p.Value } } }
[IO.File]::WriteAllText($srcPath, ([pscustomobject]$srcNew | ConvertTo-Json -Depth 5), $UTF8)

# =====================================================================
Say ''
if ($moved.Count) { Say "※ 다운로드 경로가 바뀐 자료 $($moved.Count)개:" 'Yellow'; foreach ($m in $moved) { Say "   - $m" 'Yellow' }; Say '' }
if ($needCheck.Count) {
  Say "※ 직접 확인할 휴게소 $($needCheck.Count)곳: 방향(상행·하행) 위치가 바뀌었을 수 있어요." 'Yellow'
  Say "   카카오맵에서 위치를 보고, 틀렸으면 rest-info.js의 extra에서 그 휴게소의 경도·위도를 고치세요." 'Yellow'
  foreach ($c in $needCheck) { Say "   - $c" 'Yellow' }
  Say ''
}
if ($changed.Count) { Say "=== 끝. GitHub에 올릴 파일: $($changed -join ', ') ===" 'Cyan' } else { Say '=== 끝. 바뀐 파일이 없어서 올릴 것이 없어요 ===' 'Cyan' }
[IO.File]::WriteAllText("$dir\업데이트-결과.txt", ($log -join "`r`n"), $UTF8)
Say '(이 내용은 업데이트-결과.txt 에도 저장했어요)'
