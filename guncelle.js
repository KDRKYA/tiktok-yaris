// GitHub üzerinden güncelleme
//  - ANA KOPYA (içinde .git klasörü olan, yani senin bilgisayarın): paneldeki "GitHub'a gönder" değişiklikleri yükler.
//  - DİĞER KOPYALAR (arkadaşın): paneldeki "Güncelle" GitHub'daki en son hâli indirir, dosyaları yeniler, sunucuyu yeniden başlatır.
// Her bilgisayarın kendi ayarları (veri/ klasörü, yerel.json) ve GitHub'da olmayan dosyalar (şarkılar, videolar) asla silinmez/ezilmez.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');

const DEPO = 'KDRKYA/tiktok-yaris';
const DAL = 'main';
const KOK = __dirname;
const SURUM_DOSYA = path.join(KOK, 'veri', 'surum.txt');
const KORUNAN = new Set(['veri', 'yerel.json', 'node_modules', '.git', 'baslat.bat']);   // baslat.bat çalışırken üstüne yazılırsa cmd şaşırır
const anaKopya = () => fs.existsSync(path.join(KOK, '.git'));

function calistir(komut, args, secenek = {}) {
  return new Promise((coz, red) => execFile(komut, args, { cwd: KOK, windowsHide: true, maxBuffer: 1 << 24, ...secenek }, (err, out, hata) => {
    if (err) { err.message = (String(hata || '').trim() || err.message).slice(0, 400); return red(err); }
    coz(String(out).trim());
  }));
}
const git = (...a) => calistir('git', a);

async function uzakSurum() {
  const r = await fetch(`https://api.github.com/repos/${DEPO}/commits/${DAL}`, { headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'tiktok-yaris' } });
  if (!r.ok) throw new Error('GitHub cevap vermedi (' + r.status + ')');
  return (await r.text()).trim();
}
function kayitliSurum() { try { return fs.readFileSync(SURUM_DOSYA, 'utf8').trim() || null; } catch { return null; } }
// Oyun/panel sayfası bu değer değişince kendini yeniler (yeni kod yüklensin)
// Sayfa kodunun özeti: oyun/panel dosyaları değişip sunucu yeniden açılınca, açık pencereler (exe, OBS) kendini yeniler
function sayfaSurumu() {
  const h = crypto.createHash('sha1');
  try {
    const pub = path.join(KOK, 'public');
    for (const f of fs.readdirSync(pub).filter(f => /\.(html|js)$/.test(f)).sort()) h.update(f).update(fs.readFileSync(path.join(pub, f)));
  } catch { return kayitliSurum(); }
  return h.digest('hex').slice(0, 12);
}

// ---------- PIN: güncelleme/gönderme için. PIN'in kendisi hiçbir yerde yazmaz; sadece tuzlu ve yavaş hesaplanan özeti
// pin.json'da durur. pin.json GitHub üzerinden herkese gider, yani PIN'i değiştirince arkadaşta da değişir.
// Değiştirmek için (ana bilgisayarda): node guncelle.js pin <yeni pin>  -> sonra GitHub'a gönder
// (Bir bilgisayarın yerel.json'ında kendi pinOzet/pinTuz'u varsa o bilgisayarda o geçerlidir.)
function jsonOku(ad) { try { return JSON.parse(fs.readFileSync(path.join(KOK, ad), 'utf8')); } catch { return {}; } }
function pinBilgi() {
  const y = jsonOku('yerel.json');
  if (y.pinOzet && y.pinTuz) return { ozet: y.pinOzet, tuz: y.pinTuz, tur: y.pinTur || 200000 };
  const p = jsonOku('pin.json');
  return p.ozet && p.tuz ? p : null;
}
const pinOzet = (pin, tuz, tur) => crypto.pbkdf2Sync(String(pin), tuz, tur, 32, 'sha256').toString('hex');
let yanlis = 0, kilit = 0;
function pinKontrol(pin) {
  const b0 = pinBilgi();
  if (!b0) return;   // PIN tanımlı değil
  if (Date.now() < kilit) throw new Error('Çok fazla yanlış deneme, ' + Math.ceil((kilit - Date.now()) / 1000) + ' sn sonra tekrar dene');
  const a = Buffer.from(pinOzet(pin || '', b0.tuz, b0.tur || 200000), 'hex'), b = Buffer.from(b0.ozet, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    if (++yanlis >= 5) { yanlis = 0; kilit = Date.now() + 60000; }
    throw new Error('PIN yanlış');
  }
  yanlis = 0;
}
function pinAyarla(pin) {
  const tuz = crypto.randomBytes(16).toString('hex'), tur = 6000000;   // ~1 sn: tahminle bulmayı çok yavaşlatır
  fs.writeFileSync(path.join(KOK, 'pin.json'), JSON.stringify({ tuz, tur, ozet: pinOzet(pin, tuz, tur) }, null, 2) + String.fromCharCode(10));
}

// Güncellemeden sonra masaüstündeki "TikTok Yaris" kısayolu eski baslat.bat'ı gösteriyorsa uygulamaya (exe) çevrilir
function kisayolGuncelle() {
  const exe = path.join(KOK, 'TikTok Yaris.exe');
  if (process.platform !== 'win32' || !fs.existsSync(exe)) return;
  const ps = "$m=New-Object -ComObject WScript.Shell; $y=Join-Path ([Environment]::GetFolderPath('Desktop')) 'TikTok Yaris.lnk'; " +
    "if((Test-Path $y) -and ($m.CreateShortcut($y).TargetPath -notlike '*baslat.bat')){exit}; " +
    "$s=$m.CreateShortcut($y); $s.TargetPath=$env:YARIS_EXE; $s.WorkingDirectory=$env:YARIS_KOK; $s.Save()";
  execFile('powershell', ['-NoProfile', '-Command', ps], { windowsHide: true, env: { ...process.env, YARIS_EXE: exe, YARIS_KOK: KOK } }, () => {});
}

async function durum() {
  const ana = anaKopya();
  const s = { ana, depo: DEPO, pin: !!pinBilgi() };
  if (ana) {
    s.yerel = await git('rev-parse', 'HEAD').catch(() => null);
    s.degisiklik = (await git('status', '--porcelain').catch(() => '')).split('\n').filter(Boolean).length;
    s.sonMesaj = await git('log', '-1', '--format=%s · %cr').catch(() => '');
  } else s.yerel = kayitliSurum();
  try { s.uzak = await uzakSurum(); } catch (e) { s.hata = e.message; }
  s.yeniVar = !ana && !!s.uzak && s.uzak !== s.yerel;
  return s;
}

// ---------- Ana kopya: değişiklikleri GitHub'a gönder ----------
async function gonder() {
  if (!anaKopya()) throw new Error('Bu bilgisayar ana kopya değil');
  await git('add', '-A');
  const bekleyen = (await git('status', '--porcelain')).split('\n').filter(Boolean).length;
  if (bekleyen) await git('commit', '-m', 'Güncelleme ' + new Date().toLocaleString('tr-TR'));
  await git('push', 'origin', DAL);
  return { dosya: bekleyen, surum: await git('rev-parse', 'HEAD') };
}

// ---------- Diğer kopyalar: GitHub'dan indir ve kur ----------
function dosyalar(kok, alt = '') {
  const liste = [];
  for (const g of fs.readdirSync(path.join(kok, alt), { withFileTypes: true })) {
    const yol = path.join(alt, g.name);
    if (!alt && KORUNAN.has(g.name)) continue;
    if (g.isDirectory()) liste.push(...dosyalar(kok, yol)); else liste.push(yol);
  }
  return liste;
}
let calisiyor = false;
async function guncelle() {
  if (anaKopya()) throw new Error('Bu bilgisayar ana kopya: değişiklikler buradan GitHub\'a gönderilir, buraya güncelleme inmez');
  if (calisiyor) throw new Error('Güncelleme zaten sürüyor');
  calisiyor = true;
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-yaris-'));
  try {
    const surum = await uzakSurum();
    const r = await fetch(`https://codeload.github.com/${DEPO}/zip/${surum}`, { headers: { 'User-Agent': 'tiktok-yaris' } });
    if (!r.ok) throw new Error('İndirilemedi (' + r.status + ')');
    const zip = path.join(gecici, 'g.zip');
    fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    const cik = path.join(gecici, 'c'); fs.mkdirSync(cik);
    const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    await calistir(fs.existsSync(tar) ? tar : 'tar', ['-xf', zip, '-C', cik]);
    const ust = fs.readdirSync(cik).map(a => path.join(cik, a)).find(a => fs.statSync(a).isDirectory());
    if (!ust || !fs.existsSync(path.join(ust, 'server.js'))) throw new Error('İndirilen paket bozuk');
    // sadece içeriği değişen dosyaları yaz
    let degisen = 0, paketDegisti = false;
    for (const d of dosyalar(ust)) {
      const yeni = fs.readFileSync(path.join(ust, d)), hedef = path.join(KOK, d);
      let eski = null; try { eski = fs.readFileSync(hedef); } catch {}
      if (eski && eski.equals(yeni)) continue;
      fs.mkdirSync(path.dirname(hedef), { recursive: true });
      try { fs.writeFileSync(hedef, yeni); }
      catch (e) {   // çalışan .exe kilitli: eskisinin adı değiştirilir (Windows buna izin verir), yenisi yazılır
        if (!/\.exe$/i.test(d)) throw e;
        try { fs.rmSync(hedef + '.eski', { force: true }); } catch {}
        fs.renameSync(hedef, hedef + '.eski'); fs.writeFileSync(hedef, yeni);
      }
      degisen++;
      if (d === 'package.json' || d === 'package-lock.json') paketDegisti = true;
    }
    if (paketDegisti) await calistir(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm', 'install', '--omit=dev', '--no-audit', '--no-fund']);
    fs.mkdirSync(path.dirname(SURUM_DOSYA), { recursive: true });
    fs.writeFileSync(SURUM_DOSYA, surum);
    kisayolGuncelle();
    return { degisen, surum };
  } finally {
    calisiyor = false;
    fs.rm(gecici, { recursive: true, force: true }, () => {});
  }
}

module.exports = { durum, gonder, guncelle, sayfaSurumu, anaKopya, pinKontrol, kisayolGuncelle };

// node guncelle.js pin 1234  -> bu bilgisayarın güncelleme PIN'ini ayarlar
if (require.main === module && process.argv[2] === 'pin' && /^\d{4,8}$/.test(process.argv[3] || '')) { pinAyarla(process.argv[3]); console.log('PIN ayarlandı'); }
