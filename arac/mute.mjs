#!/usr/bin/env node
// Mute CLI. Sözleşme: docs/api.md Bölüm 6. Karar: docs/kararlar/004.
// Bağımlılığı yoktur (Node 20+); Bulut Claude kurulum yapmadan çalıştırabilsin diye @mute/ortak'a bağlı değildir.
// Kural: anahtar hiçbir koşulda yazdırılmaz; gerekirse yalnızca öneki (ilk 12 karakter) gösterilir.
// Tek istisna: `yonetim anahtar-uret --disa-aktar`, kullanıcı açıkça istediği için anahtarı bir kez basar;
// yalnızca stdout etkileşimli terminalse (G6).

import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const CIKIS = { TAMAM: 0, KULLANIM: 1, KIMLIK: 2, AG: 3, ZAMAN_ASIMI: 4 };

const AJANLAR = ["sef", "saul", "ada", "mira", "atlas", "murphy", "kerberos", "bulut"];
const AJAN_TIPLERI = ["bilgi", "ilerleme", "tamamlandi", "soru", "onay-gerekiyor", "hata"];
const METIN_AZAMI = 8000;
const ONEK_UZUNLUGU = 12;
const ONAY_ARALIGI_MS = 10_000;
const ONAY_AZAMI_MS = 9 * 60_000;
const ISTEK_ZAMAN_ASIMI_MS = 30_000;
const TEKRAR_BEKLEMELERI_MS = [1_000, 3_000];

const YARDIM = `Kullanım: mute <komut> [--ben <ajan>] [--json]

Komutlar:
  gonder [--tip <tip>] "metin"        Mesaj gönderir (varsayılan tip: bilgi)
  gelen                               Bekleyen mesajları yazdırır ve "alındı" yapar
  onay [--bekle 9m] "soru"            Onay isteği gönderir, istenirse kararı bekler
  ozet                                Ajan başına bekleyen mesaj sayısı (yalnızca sef)
  ben                                 Kimlik kontrolü
  yonetim anahtar-uret <ajan> [--disa-aktar]
  yonetim anahtar-iptal <ajan>
  yonetim cihazlar
  yonetim cihaz-iptal <id>

Tipler: ${AJAN_TIPLERI.join(", ")}
Bekleme süresi (--bekle): 30s, 9m veya 90 (saniye); en az 1 saniye, en fazla 9m. Değersiz --bekle 9m bekler.
Çıkış kodları: 0 başarılı, 1 kullanım, 2 kimlik, 3 ağ/sunucu, 4 onay beklemesi doldu
Yapılandırma: MUTE_SUNUCU + MUTE_ANAHTAR ortam değişkenleri, yoksa ~/.mute/anahtarlar.json`;

export class KullanimHatasi extends Error {}

class IstekHatasi extends Error {
  /** @param {number} cikis @param {string} mesaj @param {boolean} gecici */
  constructor(cikis, mesaj, gecici = false) {
    super(mesaj);
    this.cikis = cikis;
    this.gecici = gecici;
  }
}

const DEGERSIZ_BAYRAKLAR = new Set(["json", "disa-aktar", "yardim", "help"]);
// `--bekle` rakamla başlayan, boşluksuz değeri süre olarak alır; geçerliliğine sureCoz karar verir.
// Böylece "1h" gibi hatalı süre metne karışmaz, kullanım hatası olur (B2).
const SURE_ADAYI = /^\d\S*$/;
const SURE_BICIMI =
  "biçim: <sayı>s (saniye), <sayı>m (dakika) veya birimsiz sayı (saniye); en az 1 saniye, en fazla 9m";

/** @param {string[]} argv */
export function argumanlariAyir(argv) {
  /** @type {{ konum: string[], bayraklar: Record<string, string | true> }} */
  const sonuc = { konum: [], bayraklar: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const ad = a.slice(2);
      const sonraki = argv[i + 1];
      const degerAlir =
        sonraki !== undefined &&
        !sonraki.startsWith("--") &&
        !DEGERSIZ_BAYRAKLAR.has(ad) &&
        (ad !== "bekle" || SURE_ADAYI.test(sonraki));
      if (degerAlir) {
        sonuc.bayraklar[ad] = sonraki;
        i++;
      } else {
        sonuc.bayraklar[ad] = true;
      }
    } else {
      sonuc.konum.push(a);
    }
  }
  return sonuc;
}

/** "9m", "30s", "90" (saniye) veya true (en fazla süre). En fazla 9 dakika. */
export function sureCoz(deger) {
  if (deger === true) return ONAY_AZAMI_MS;
  const eslesme = String(deger).match(/^(\d+)(s|m)?$/);
  if (!eslesme) throw new KullanimHatasi(`--bekle süresi anlaşılamadı: ${deger} (${SURE_BICIMI})`);
  const ms = Number(eslesme[1]) * (eslesme[2] === "m" ? 60_000 : 1_000);
  if (ms <= 0 || ms > ONAY_AZAMI_MS)
    throw new KullanimHatasi(`--bekle süresi aralık dışında: ${deger} (${SURE_BICIMI})`);
  return ms;
}

const onek = (anahtar) => `${String(anahtar).slice(0, ONEK_UZUNLUGU)}…`;

function sunucuDuzelt(adres) {
  if (!adres) throw new KullanimHatasi("sunucu adresi tanımlı değil");
  let url;
  try {
    url = new URL(adres);
  } catch {
    throw new KullanimHatasi(`sunucu adresi geçersiz: ${adres}`);
  }
  const yerel = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && yerel)) {
    throw new KullanimHatasi("sunucu adresi https olmalı (şifresiz http yalnızca localhost için)");
  }
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "").replace(/\/v1$/, "");
}

/** @param {Ortam} o */
function dosyaOkuJson(o) {
  let metin;
  try {
    metin = o.dosyaOku();
  } catch {
    throw new KullanimHatasi(`Yapılandırma bulunamadı: ${o.dosyaYolu}`);
  }
  try {
    return JSON.parse(metin);
  } catch {
    throw new KullanimHatasi(`Yapılandırma dosyası geçerli JSON değil: ${o.dosyaYolu}`);
  }
}

/**
 * Sunucu adresini ve anahtarı bulur. Öncelik: ortam değişkenleri, sonra anahtarlar.json.
 * Yönetim komutları her zaman dosyadaki yönetim anahtarını kullanır.
 * @param {Ortam} o
 * @param {{ ben?: string | true, yonetim?: boolean }} secenek
 */
export function yapilandirmaOku(o, secenek) {
  const ben = typeof secenek.ben === "string" ? secenek.ben : undefined;
  if (secenek.ben === true) throw new KullanimHatasi("--ben <ajan> değer ister");
  if (o.env.MUTE_SUNUCU && o.env.MUTE_ANAHTAR && !secenek.yonetim) {
    const anahtar = o.env.MUTE_ANAHTAR;
    if (ben && !anahtar.startsWith(`mute_${ben}_`)) {
      throw new IstekHatasi(
        CIKIS.KIMLIK,
        `--ben ${ben} verildi ama MUTE_ANAHTAR (${onek(anahtar)}) başka ajana ait`,
      );
    }
    return { sunucu: sunucuDuzelt(o.env.MUTE_SUNUCU), anahtar };
  }
  const dosya = dosyaOkuJson(o);
  if (secenek.yonetim) {
    if (!dosya.yonetim_anahtari) throw new KullanimHatasi("yonetim_anahtari tanımlı değil");
    return { sunucu: sunucuDuzelt(dosya.sunucu), anahtar: dosya.yonetim_anahtari, dosya };
  }
  if (!ben) throw new KullanimHatasi("--ben <ajan> gerekli");
  const anahtar = dosya.anahtarlar?.[ben];
  if (!anahtar) throw new KullanimHatasi(`'${ben}' için anahtar yok`);
  return { sunucu: sunucuDuzelt(dosya.sunucu), anahtar };
}

/**
 * Tek bir HTTP isteği. Hata durumunu çıkış koduna çevirir. Anahtar hata metnine girmez.
 * @param {Ortam} o
 */
async function istekAt(o, yap, yontem, yol, govde) {
  let yanit;
  try {
    yanit = await o.fetch(`${yap.sunucu}/v1${yol}`, {
      method: yontem,
      headers: {
        Authorization: `Bearer ${yap.anahtar}`,
        ...(govde === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: govde === undefined ? undefined : JSON.stringify(govde),
      signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS),
    });
  } catch (hata) {
    throw new IstekHatasi(
      CIKIS.AG,
      `sunucuya ulaşılamadı: ${hata?.name === "TimeoutError" ? "zaman aşımı" : hata?.message}`,
      true,
    );
  }
  const metin = await yanit.text().catch(() => "");
  let veri = null;
  try {
    veri = metin ? JSON.parse(metin) : null;
  } catch {
    veri = null;
  }
  if (yanit.ok) return { durum: yanit.status, veri };
  const sunucuMesaji = veri?.hata?.mesaj ?? `HTTP ${yanit.status}`;
  if (yanit.status === 401 || yanit.status === 403) {
    throw new IstekHatasi(CIKIS.KIMLIK, `kimlik hatası (${onek(yap.anahtar)}): ${sunucuMesaji}`);
  }
  if (yanit.status === 429 || yanit.status >= 500) {
    throw new IstekHatasi(CIKIS.AG, `sunucu hatası: ${sunucuMesaji}`, true);
  }
  throw new IstekHatasi(CIKIS.KULLANIM, sunucuMesaji);
}

/** Geçici hatalarda (ağ, 5xx, 429) tekrar dener. Yalnızca tekrarı güvenli isteklerde kullanılır. */
async function tekrarlaIstek(o, yap, yontem, yol, govde) {
  for (let deneme = 0; ; deneme++) {
    try {
      return await istekAt(o, yap, yontem, yol, govde);
    } catch (hata) {
      const bekleme = TEKRAR_BEKLEMELERI_MS[deneme];
      if (!(hata instanceof IstekHatasi) || !hata.gecici || bekleme === undefined) throw hata;
      await o.bekle(bekleme);
    }
  }
}

function metinAl(konum) {
  const metin = konum.slice(1).join(" ");
  if (!metin.trim()) throw new KullanimHatasi("metin gerekli");
  // UTF-16 kod birimi (string.length): sunucu ve mobille aynı birim (docs/api.md, B1).
  if (metin.length > METIN_AZAMI)
    throw new KullanimHatasi(`metin en fazla ${METIN_AZAMI} karakter olabilir`);
  return metin;
}

function mesajSatiri(m) {
  const zaman = String(m.olusturma).replace("T", " ").slice(0, 16);
  const ek = m.yanit_id ? ` -> ${m.yanit_id}` : "";
  return `[${zaman}] ${m.id} (${m.tip}${ek})\n${m.metin || "(not yok)"}`;
}

/** Mesaj gönderir; aynı istemci_id ile tekrar denendiği için çift kayıt olmaz. */
async function mesajGonder(o, yap, tip, metin) {
  const { veri } = await tekrarlaIstek(o, yap, "POST", "/ajan/mesajlar", {
    tip,
    metin,
    istemci_id: randomUUID(),
  });
  return veri.mesaj;
}

const komutlar = {
  async gonder(o, { konum, bayraklar }) {
    const tip = bayraklar.tip === undefined ? "bilgi" : bayraklar.tip;
    if (!AJAN_TIPLERI.includes(tip))
      throw new KullanimHatasi(`--tip şunlardan biri olmalı: ${AJAN_TIPLERI.join(", ")}`);
    const metin = metinAl(konum);
    const yap = yapilandirmaOku(o, { ben: bayraklar.ben });
    const mesaj = await mesajGonder(o, yap, tip, metin);
    o.yaz(bayraklar.json ? JSON.stringify({ mesaj }) : `Gönderildi: ${mesaj.id} (${mesaj.tip})`);
    return CIKIS.TAMAM;
  },

  async gelen(o, { bayraklar }) {
    const yap = yapilandirmaOku(o, { ben: bayraklar.ben });
    const { veri } = await tekrarlaIstek(o, yap, "GET", "/ajan/gelen");
    const mesajlar = veri.mesajlar ?? [];
    // 1. adım: yazdır. 2. adım: alındı işaretle. Arada çökülürse mesaj bekliyor kalır, kaybolmaz.
    if (bayraklar.json) o.yaz(JSON.stringify({ mesajlar }));
    else if (mesajlar.length === 0) o.yaz("Bekleyen mesaj yok.");
    else {
      o.yaz(`${mesajlar.length} bekleyen mesaj:`);
      for (const m of mesajlar) o.yaz(mesajSatiri(m));
    }
    if (mesajlar.length > 0) {
      await tekrarlaIstek(o, yap, "POST", "/ajan/gelen/alindi", {
        idler: mesajlar.map((m) => m.id),
      });
    }
    return CIKIS.TAMAM;
  },

  async onay(o, { konum, bayraklar }) {
    const sure = bayraklar.bekle === undefined ? null : sureCoz(bayraklar.bekle);
    const metin = metinAl(konum);
    const yap = yapilandirmaOku(o, { ben: bayraklar.ben });
    const mesaj = await mesajGonder(o, yap, "onay-gerekiyor", metin);
    if (sure === null) {
      o.yaz(bayraklar.json ? JSON.stringify({ mesaj }) : `Onay isteği gönderildi: ${mesaj.id}`);
      return CIKIS.TAMAM;
    }
    if (!bayraklar.json)
      o.yaz(
        `Onay isteği gönderildi: ${mesaj.id}. Karar bekleniyor (en fazla ${sure / 1000} sn)...`,
      );
    // Her turda aralık kadar, son turda kalan süre kadar beklenir; son sorgu süre dolduğu anda
    // yapılır. Böylece 10 sn'den kısa sürelerde de çıkış 4'ten önce en az bir kez bakılır (B3).
    const son = o.simdi() + sure;
    for (let kalan = sure; kalan > 0; kalan = son - o.simdi()) {
      await o.bekle(Math.min(ONAY_ARALIGI_MS, kalan));
      let cevaplar;
      try {
        ({
          veri: { mesajlar: cevaplar = [] } = {},
        } = await istekAt(o, yap, "GET", `/ajan/gelen?yanit_id=${encodeURIComponent(mesaj.id)}`));
      } catch (hata) {
        if (hata instanceof IstekHatasi && hata.gecici) {
          o.hataYaz(`uyarı: ${hata.message}; tekrar denenecek`);
          continue;
        }
        throw hata;
      }
      const karar = cevaplar.find((m) => m.tip === "onay" || m.tip === "red");
      if (!karar) continue;
      if (bayraklar.json) o.yaz(JSON.stringify({ mesaj, karar, cevaplar }));
      else {
        o.yaz(`Karar: ${karar.tip === "onay" ? "ONAY" : "RED"} (${karar.id})`);
        if (karar.metin) o.yaz(`Not: ${karar.metin}`);
        for (const m of cevaplar) if (m !== karar) o.yaz(mesajSatiri(m));
      }
      await tekrarlaIstek(o, yap, "POST", "/ajan/gelen/alindi", {
        idler: cevaplar.map((m) => m.id),
      });
      return CIKIS.TAMAM;
    }
    const uyari = `Süre doldu, karar gelmedi. Onay isteği: ${mesaj.id}`;
    if (bayraklar.json) o.yaz(JSON.stringify({ mesaj, karar: null }));
    o.hataYaz(uyari);
    return CIKIS.ZAMAN_ASIMI;
  },

  async ozet(o, { bayraklar }) {
    const yap = yapilandirmaOku(o, { ben: bayraklar.ben });
    const { veri } = await tekrarlaIstek(o, yap, "GET", "/ajan/ozet");
    if (bayraklar.json) o.yaz(JSON.stringify(veri));
    else {
      for (const [ajan, sayi] of Object.entries(veri.bekleyen)) o.yaz(`${ajan.padEnd(9)} ${sayi}`);
      o.yaz(`toplam    ${veri.toplam}`);
    }
    return CIKIS.TAMAM;
  },

  async ben(o, { bayraklar }) {
    const yap = yapilandirmaOku(o, { ben: bayraklar.ben });
    const { veri } = await tekrarlaIstek(o, yap, "GET", "/ajan/ben");
    if (typeof bayraklar.ben === "string" && veri.ajan !== bayraklar.ben) {
      throw new IstekHatasi(
        CIKIS.KIMLIK,
        `anahtar ${veri.ajan} ajanına ait, --ben ${bayraklar.ben} değil`,
      );
    }
    o.yaz(
      bayraklar.json
        ? JSON.stringify(veri)
        : `${veri.gorunen_ad} (${veri.ajan}), anahtar ${onek(yap.anahtar)} geçerli`,
    );
    return CIKIS.TAMAM;
  },

  async yonetim(o, { konum, bayraklar }) {
    const alt = konum[1];
    const hedef = konum[2];
    const yap = yapilandirmaOku(o, { yonetim: true });
    const ajanGerekli = () => {
      if (!AJANLAR.includes(hedef))
        throw new KullanimHatasi(`ajan şunlardan biri olmalı: ${AJANLAR.join(", ")}`);
      return hedef;
    };
    const dosyaKaydet = (dosya) => o.dosyaYaz(`${JSON.stringify(dosya, null, 2)}\n`);

    if (alt === "anahtar-uret") {
      const ajan = ajanGerekli();
      // G6: anahtar yalnızca kullanıcının kendi terminaline basılır. Çıktı yönlendirilmişse veya
      // komutu bir ajan çalıştırıyorsa (TTY değil) anahtar kayda girmesin diye hiçbir şey yapılmaz.
      if (bayraklar["disa-aktar"] && !o.etkilesimli) {
        throw new KullanimHatasi(
          "--disa-aktar yalnızca etkileşimli terminalde kullanılabilir (çıktı yönlendirilmiş veya terminal değil); anahtar üretilmedi",
        );
      }
      // Sunucu eski anahtarı iptal edeceği için önce dosyanın yazılabildiği doğrulanır.
      try {
        dosyaKaydet(yap.dosya);
      } catch (hata) {
        throw new KullanimHatasi(
          `anahtarlar.json yazılamıyor, anahtar üretilmedi: ${hata?.message}`,
        );
      }
      const { veri } = await istekAt(o, yap, "POST", `/yonetim/ajanlar/${ajan}/anahtar`);
      const dosya = { ...yap.dosya, anahtarlar: { ...yap.dosya.anahtarlar, [ajan]: veri.anahtar } };
      try {
        dosyaKaydet(dosya);
      } catch (hata) {
        o.hataYaz(
          `HATA: yeni anahtar dosyaya yazılamadı (${hata?.message}). Komutu tekrar çalıştırın.`,
        );
        return CIKIS.KULLANIM;
      }
      if (bayraklar.json) {
        o.yaz(
          JSON.stringify({
            ajan,
            onek: veri.onek,
            ...(bayraklar["disa-aktar"] ? { anahtar: veri.anahtar } : {}),
          }),
        );
      } else {
        o.yaz(
          `${ajan} için yeni anahtar üretildi (${onek(veri.anahtar)}), eskisi iptal edildi. ${o.dosyaYolu} güncellendi.`,
        );
        if (bayraklar["disa-aktar"]) o.yaz(`Anahtar (bir kez gösterilir): ${veri.anahtar}`);
      }
      return CIKIS.TAMAM;
    }
    if (alt === "anahtar-iptal") {
      const ajan = ajanGerekli();
      await istekAt(o, yap, "DELETE", `/yonetim/ajanlar/${ajan}/anahtar`);
      const { [ajan]: _silinen, ...kalan } = yap.dosya.anahtarlar ?? {};
      dosyaKaydet({ ...yap.dosya, anahtarlar: kalan });
      o.yaz(
        bayraklar.json ? JSON.stringify({ ajan, iptal: true }) : `${ajan} anahtarı iptal edildi.`,
      );
      return CIKIS.TAMAM;
    }
    if (alt === "cihazlar") {
      const { veri } = await tekrarlaIstek(o, yap, "GET", "/yonetim/cihazlar");
      if (bayraklar.json) o.yaz(JSON.stringify(veri));
      else if (veri.cihazlar.length === 0) o.yaz("Kayıtlı cihaz yok.");
      else
        for (const c of veri.cihazlar)
          o.yaz(`${c.id}  son görülme ${c.son_gorulme}${c.iptal ? `  İPTAL ${c.iptal}` : ""}`);
      return CIKIS.TAMAM;
    }
    if (alt === "cihaz-iptal") {
      if (!hedef) throw new KullanimHatasi("cihaz kimliği gerekli");
      await istekAt(o, yap, "DELETE", `/yonetim/cihazlar/${encodeURIComponent(hedef)}`);
      o.yaz(
        bayraklar.json
          ? JSON.stringify({ id: hedef, iptal: true })
          : `Cihaz iptal edildi: ${hedef}`,
      );
      return CIKIS.TAMAM;
    }
    throw new KullanimHatasi(
      "yonetim alt komutu: anahtar-uret, anahtar-iptal, cihazlar, cihaz-iptal",
    );
  },
};

/**
 * @typedef {{
 *   env: Record<string, string | undefined>,
 *   etkilesimli: boolean,
 *   yaz: (s: string) => void,
 *   hataYaz: (s: string) => void,
 *   dosyaYolu: string,
 *   dosyaOku: () => string,
 *   dosyaYaz: (icerik: string) => void,
 *   fetch: typeof fetch,
 *   simdi: () => number,
 *   bekle: (ms: number) => Promise<void>,
 * }} Ortam
 */

/** Komutu çalıştırır ve çıkış kodunu döner. Testler ortamı taklit eder. @param {Ortam} o */
export async function calistir(argv, o) {
  const ayrik = argumanlariAyir(argv);
  const komut = ayrik.konum[0];
  if (!komut || ayrik.bayraklar.yardim || ayrik.bayraklar.help) {
    o.yaz(YARDIM);
    return CIKIS.TAMAM;
  }
  const islev = Object.hasOwn(komutlar, komut) ? komutlar[komut] : undefined;
  if (!islev) {
    o.hataYaz(`Bilinmeyen komut: ${komut}\n\n${YARDIM}`);
    return CIKIS.KULLANIM;
  }
  try {
    return await islev(o, ayrik);
  } catch (hata) {
    if (hata instanceof KullanimHatasi) {
      o.hataYaz(hata.message);
      return CIKIS.KULLANIM;
    }
    if (hata instanceof IstekHatasi) {
      o.hataYaz(hata.message);
      return hata.cikis;
    }
    o.hataYaz(`beklenmeyen hata: ${hata?.message ?? hata}`);
    return CIKIS.AG;
  }
}

/** Gerçek ortam: süreç ortamı, ev dizinindeki dosya, global fetch. */
export function gercekOrtam() {
  const dosyaYolu = join(homedir(), ".mute", "anahtarlar.json");
  return {
    env: process.env,
    etkilesimli: Boolean(process.stdout.isTTY),
    yaz: (s) => console.log(s),
    hataYaz: (s) => console.error(s),
    dosyaYolu,
    dosyaOku: () => readFileSync(dosyaYolu, "utf8"),
    dosyaYaz: (icerik) => {
      // Yarım yazılmış dosya kalmasın: önce geçici dosyaya yaz, sonra taşı. Yalnızca sahibi okuyabilir.
      mkdirSync(dirname(dosyaYolu), { recursive: true, mode: 0o700 });
      const gecici = `${dosyaYolu}.${process.pid}.tmp`;
      writeFileSync(gecici, icerik, { mode: 0o600 });
      renameSync(gecici, dosyaYolu);
    },
    fetch: (...a) => fetch(...a),
    simdi: () => Date.now(),
    bekle: (ms) => new Promise((coz) => setTimeout(coz, ms)),
  };
}

const dogrudanCalisti =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (dogrudanCalisti) {
  // process.exit yerine exitCode: yönlendirilmiş stdout yarıda kesilmesin.
  calistir(process.argv.slice(2), gercekOrtam()).then((kod) => {
    process.exitCode = kod;
  });
}
