// GitHub üzerinden güncelleme
//  - ANA KOPYA (içinde .git klasörü olan, yani senin bilgisayarın): paneldeki "GitHub'a gönder" değişiklikleri yükler.
//  - DİĞER KOPYALAR (arkadaşın): paneldeki "Güncelle" GitHub'daki en son hâli indirir, dosyaları yeniler, sunucuyu yeniden başlatır.
// Her bilgisayarın kendi ayarları (veri/ klasörü, yerel.json) ve GitHub'da olmayan dosyalar (şarkılar, videolar) asla silinmez/ezilmez.
const fs = require('fs');
const path = require('path');
const os = require('os');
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
function sayfaSurumu() { return anaKopya() ? null : kayitliSurum(); }

async function durum() {
  const ana = anaKopya();
  const s = { ana, depo: DEPO };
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
      fs.writeFileSync(hedef, yeni);
      degisen++;
      if (d === 'package.json' || d === 'package-lock.json') paketDegisti = true;
    }
    if (paketDegisti) await calistir(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { shell: true });
    fs.mkdirSync(path.dirname(SURUM_DOSYA), { recursive: true });
    fs.writeFileSync(SURUM_DOSYA, surum);
    return { degisen, surum };
  } finally {
    calisiyor = false;
    fs.rm(gecici, { recursive: true, force: true }, () => {});
  }
}

module.exports = { durum, gonder, guncelle, sayfaSurumu, anaKopya };
