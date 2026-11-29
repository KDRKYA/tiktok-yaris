// Hareket çeşitliliği: yayın boyunca ekrandaki HER ŞEY 4 dakikalık dönemlerle değişir.
// - Arka plan (dağlar): yakınlaşma ve kaydırma (kamera yavaşça kayıyor gibi)
// - Renk tonu: ekranın genel rengi ve parlaklığı
// - Şerit çizgileri: akış hızı, yüksekliği, parlaklığı
// - Soldaki rozetler (ikon + puan): yeri ve boyu
// - Kurtlar: sağa-sola kayma ve boy (aşağı-yukarı OYNAMAZ, koşu animasyonuna dokunulmaz)
// - Jeton büyümesi: ne kadar büyüdüğü, hızı ve geri otururken esnemesi
// Her dönemin son 40 sn'sinde bir sonrakine çok yavaş (smootherstep) geçilir; dönem içinde de
// çok yavaş dalgalanma vardır, hiçbir an birebir tekrar etmez. Oyun ve panel aynı hesabı kullanır.
(function (kok) {
  const DONEM = 240;     // sn (4 dk)
  const GECIS = 40;      // sn: dönem sonunda bir sonrakine geçiş süresi
  const KURT = 8;        // en fazla şerit sayısı
  // Tohum günden gelir: her gün farklı bir dizi, ama oyun ve panel aynı günü görür
  const TOHUM = Math.floor((Date.now() + 3 * 3600e3) / 86400e3) % 100000;

  function rastgele(seed) {   // küçük, deterministik üreteç (mulberry32)
    let a = (seed * 2654435761) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // önceki dönemden en az "fark" kadar uzaklaş, [alt, ust] aralığında kal
  function uzaklas(onceki, r1, r2, alt, ust, fark, ek) {
    let v = onceki + (r1 < 0.5 ? -1 : 1) * (fark + ek * r2);
    if (v < alt || v > ust) v = onceki - (v - onceki);   // sınırdan taşarsa öbür yöne
    return Math.max(alt, Math.min(ust, v));
  }
  // [alan adı, alt, üst, en az fark, ek fark]
  const ALANLAR = [
    ['kosu',       0.85, 1.15, 0.06, 0.06],   // kayma temposu
    ['olcek',      0.975, 1.025, 0.012, 0.008],// kurt boyu
    ['kayma',      3, 11, 2.5, 2],            // kurtların sağa-sola kayması (px)
    ['zoom',       1.015, 1.05, 0.01, 0.008], // arka plan yakınlaşma
    ['panX',      -1, 1, 0.5, 0.4],           // arka plan yatay kaydırma (payın oranı)
    ['panY',      -1, 1, 0.5, 0.4],           // arka plan dikey kaydırma
    ['tonA',       0.035, 0.085, 0.015, 0.015],// renk tonu yoğunluğu
    ['parlak',    -0.05, 0.05, 0.025, 0.02],  // genel parlaklık (- karartır, + aydınlatır)
    ['cizgiHiz',   0.75, 1.3, 0.12, 0.1],     // çizgi akış hızı
    ['cizgiY',    -3.5, 3.5, 2, 1.5],         // çizgi yüksekliği (px)
    ['cizgiParlak',0.8, 1.15, 0.1, 0.06],     // çizgi parlaklığı
    ['rozetX',     0, 16, 5, 4],              // rozet yatay yeri (px)
    ['rozetY',    -4, 4, 2.5, 1.5],           // rozet dikey yeri (px)
    ['rozetOlcek', 0.93, 1.07, 0.04, 0.03],   // rozet boyu
    ['nabizBoy',   0.14, 0.20, 0.02, 0.015],  // jeton değince büyüme miktarı (0.17 = %17)
    ['nabizHz',    4.2, 6.0, 0.4, 0.3],       // jeton büyümesinin hızı (yay frekansı, Hz; büyük = daha çabuk)
    ['nabizSonum', 0.45, 0.70, 0.06, 0.05],   // geri otururken esneme (küçük = biraz daha esner)
  ];

  // [alan, alt, üst, en az fark, ek fark] — her dönem farklı ama hep hafif (göze batmaz)
  const EFEKT = [
    ['efGuc',   0.55, 1.0, 0.15, 0.1],    // hale ve lider parıltısının gücü
    ['efIz',    0.35, 1.0, 0.2, 0.15],    // arkadan dökülen iz kıvılcımlarının sıklığı
    ['efVurus', 0.45, 1.0, 0.15, 0.1],    // jeton değince çıkan kıvılcım miktarı
    ['efBeyaz', 0.10, 0.45, 0.1, 0.08],   // kıvılcımlarda beyaz oranı (kalanı şerit rengi)
  ];
  const onbellek = [];
  function profil(i) {
    if (i < 0) i = 0;
    if (onbellek[i]) return onbellek[i];
    const r = rastgele(TOHUM * 1009 + i * 7919 + 1);
    const p = {};
    if (i === 0) for (const [ad, alt, ust] of ALANLAR) p[ad] = alt + (ust - alt) * (0.25 + 0.5 * r());
    else { const o = profil(i - 1); for (const [ad, alt, ust, fark, ek] of ALANLAR) p[ad] = uzaklas(o[ad], r(), r(), alt, ust, fark, ek); }
    // renk tonu (derece): bir öncekinden en az 70° uzakta
    p.ton = i === 0 ? r() * 360 : (profil(i - 1).ton + (r() < 0.5 ? -1 : 1) * (70 + 90 * r()) + 360) % 360;
    p.hayvan = []; p.faz = [];
    for (let k = 0; k < KURT; k++) { p.hayvan.push(0.9 + 0.2 * r()); p.faz.push(r() * Math.PI * 2); }
    // hayvan efektleri (hale, iz kıvılcımları, değme patlaması): ayrı üreteç, yukarıdaki değerleri hiç değiştirmez
    const re = rastgele(TOHUM * 31 + i * 101 + 7);
    for (const [ad, alt, ust, fark, ek] of EFEKT) p[ad] = i === 0 ? alt + (ust - alt) * (0.25 + 0.5 * re()) : uzaklas(profil(i - 1)[ad], re(), re(), alt, ust, fark, ek);
    p.efTip = Math.floor(re() * 3);   // değme efekti: 0 kıvılcım, 1 halka, 2 ikisi birden (hafif)
    return (onbellek[i] = p);
  }

  const yumusak = x => x * x * x * (x * (x * 6 - 15) + 10);   // smootherstep: başı ve sonu hiç sarsıntısız
  const karis = (a, b, w) => a + (b - a) * w;
  const aciKaris = (a, b, w) => { let d = ((b - a + 540) % 360) - 180; return (a + d * w + 360) % 360; };   // tonu kısa yoldan döndür

  // t saniyedeki (yayın başından beri) değerler
  function deger(t) {
    t = Math.max(0, t);
    const i = Math.floor(t / DONEM), u = t - i * DONEM;
    const a = profil(i);
    let w = 0, b = a;
    if (u > DONEM - GECIS) { w = yumusak((u - (DONEM - GECIS)) / GECIS); b = profil(i + 1); }
    const d = { donem: i, saniye: t, gecis: w };
    for (const [ad] of ALANLAR) d[ad] = karis(a[ad], b[ad], w);
    for (const [ad] of EFEKT) d[ad] = karis(a[ad], b[ad], w);
    d.efTip = a.efTip;
    d.ton = aciKaris(a.ton, b.ton, w);
    // dönem içi çok yavaş dalgalanma (birbirine bölünmeyen periyotlar → tekrar etmez)
    d.kosu *= 1 + 0.012 * Math.sin(t * 0.0731) + 0.008 * Math.sin(t * 0.1737 + 1.3);
    d.olcek *= 1 + 0.004 * Math.sin(t * 0.0419 + 0.7);
    d.zoom += 0.004 * Math.sin(t * 0.0233 + 0.4);
    d.panX = Math.max(-1, Math.min(1, d.panX + 0.25 * Math.sin(t * 0.0171 + 2.1)));
    d.panY = Math.max(-1, Math.min(1, d.panY + 0.25 * Math.sin(t * 0.0137 + 0.9)));
    d.ton = (d.ton + 12 * Math.sin(t * 0.0097 + 1.7) + 360) % 360;
    d.cizgiY += 0.8 * Math.sin(t * 0.0291 + 0.3);
    d.rozetY += 0.8 * Math.sin(t * 0.0353 + 2.6);
    d.hayvan = []; d.faz = [];
    for (let k = 0; k < KURT; k++) {
      d.hayvan.push(karis(a.hayvan[k], b.hayvan[k], w) * (1 + 0.01 * Math.sin(t * (0.061 + k * 0.013) + k)));
      d.faz.push(karis(a.faz[k], b.faz[k], w));
    }
    return d;
  }

  kok.Degisim = { DONEM, GECIS, KURT, TOHUM, ALANLAR, profil, deger };
})(typeof window !== 'undefined' ? window : globalThis);
