# TikTok Yaris - internetten kurulum (buyuk zip gerekmez)
# TikTok-Yaris-Kur.bat bunu GitHub'dan indirip calistirir. Yaptiklari:
#   Node.js yoksa kurar -> oyunu GitHub'dan indirir -> Masaustu\TikTok-Yaris klasorune koyar -> gerekli paketleri kurar
#   -> masaustune "TikTok Yaris" kisayolu koyar -> oyunu acar. Var olan kurulumun ayarlarina (veri, yerel.json) dokunmaz.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$DEPO = 'KDRKYA/tiktok-yaris'
$hedef = if ($env:TIKTOK_YARIS_HEDEF) { $env:TIKTOK_YARIS_HEDEF } else { Join-Path ([Environment]::GetFolderPath('Desktop')) 'TikTok-Yaris' }

function Yaz($m, $renk = 'White') { Write-Host $m -ForegroundColor $renk }
function Bitir($m) { Yaz $m 'Red'; Read-Host 'Kapatmak icin Enter'; exit 1 }

Yaz '============================================' 'Cyan'
Yaz '   TikTok Yaris kurulumu' 'Cyan'
Yaz '============================================' 'Cyan'

# 1) Node.js
$env:Path += ";$env:ProgramFiles\nodejs"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Yaz 'Node.js kuruluyor (bir kere, birkac dakika)...' 'Yellow'
  try { winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements | Out-Host } catch {}
  $env:Path += ";$env:ProgramFiles\nodejs"
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Bitir 'Node.js kurulamadi. https://nodejs.org adresinden LTS surumunu kurup bu dosyayi tekrar calistir.' }
}
Yaz '[OK] Node.js hazir' 'Green'

# 2) Oyunu indir
Yaz 'Oyun indiriliyor...' 'Yellow'
try {
  # en son surum: git adresinden (GitHub API saatlik sinirina takilmaz)
  $refs = (Invoke-WebRequest "https://github.com/$DEPO.git/info/refs?service=git-upload-pack" -UseBasicParsing -Headers @{ 'User-Agent' = 'git/2.40 tiktok-yaris' }).Content
  if ($refs -is [byte[]]) { $refs = [Text.Encoding]::ASCII.GetString($refs) }
  $sha = ([regex]::Match($refs, '([0-9a-f]{40}) refs/heads/main')).Groups[1].Value
  if (-not $sha) { throw 'surum bulunamadi' }
  $zip = Join-Path $env:TEMP 'tiktok-yaris-kur.zip'
  Invoke-WebRequest "https://codeload.github.com/$DEPO/zip/$sha" -OutFile $zip -UseBasicParsing -Headers @{ 'User-Agent' = 'tiktok-yaris' }
} catch { Bitir ('Indirilemedi: ' + $_.Exception.Message + '  (internet baglantisini kontrol et)') }
$ac = Join-Path $env:TEMP 'tiktok-yaris-kur'
if (Test-Path $ac) { Remove-Item -Recurse -Force $ac }
Expand-Archive $zip $ac -Force
$kaynak = (Get-ChildItem $ac -Directory | Select-Object -First 1).FullName
Yaz '[OK] Indirildi' 'Green'

# 3) Klasore kopyala (ayarlar korunur)
New-Item -ItemType Directory -Force $hedef | Out-Null
robocopy $kaynak $hedef /E /NFL /NDL /NJH /NJS /NP /XD veri /XF yerel.json | Out-Null
if ($LASTEXITCODE -ge 8) { Bitir 'Dosyalar kopyalanamadi (oyun aciksa kapatip tekrar dene).' }
$yerel = Join-Path $hedef 'yerel.json'
if (-not (Test-Path $yerel)) { Set-Content $yerel '{ "altVideo": "video/alt-video.mp4", "videoBas": 0 }' -Encoding ASCII }
New-Item -ItemType Directory -Force (Join-Path $hedef 'veri') | Out-Null
Set-Content (Join-Path $hedef 'veri\surum.txt') $sha -Encoding ASCII
Remove-Item -Recurse -Force $ac, $zip -ErrorAction SilentlyContinue
Yaz "[OK] Oyun klasoru: $hedef" 'Green'

# 4) Paketler
Yaz 'Gerekli paketler kuruluyor...' 'Yellow'
Push-Location $hedef
& cmd /c 'npm install --omit=dev --no-audit --no-fund' | Out-Host
$npmKod = $LASTEXITCODE
Pop-Location
if ($npmKod -ne 0) { Bitir 'Paketler kurulamadi (internet baglantisini kontrol et, sonra tekrar calistir).' }
Yaz '[OK] Paketler kuruldu' 'Green'

# 5) Kisayol ve baslat
$exe = Join-Path $hedef 'TikTok Yaris.exe'
$m = New-Object -ComObject WScript.Shell
$k = $m.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'TikTok Yaris.lnk'))
$k.TargetPath = $exe; $k.WorkingDirectory = $hedef; $k.Save()
Yaz ''
Yaz 'KURULUM BITTI. Masaustundeki "TikTok Yaris" ile acarsin.' 'Green'
Yaz 'Panelde TikTok kullanici adini yazip BAGLAN''a bas.' 'Green'
if (-not $env:TIKTOK_YARIS_TEST) { Start-Process $exe -WorkingDirectory $hedef; Start-Sleep 3 }
