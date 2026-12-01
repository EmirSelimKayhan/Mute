#!/usr/bin/env node
// Mute CLI. Sözleşme: docs/api.md Bölüm 6. Karar: docs/kararlar/004.
// Bağımlılığı yoktur (Node 20+); Bulut Claude kurulum yapmadan çalıştırabilsin diye @mute/ortak'a bağlı değildir.
// Kural: anahtar hiçbir koşulda yazdırılmaz; gerekirse yalnızca öneki (ilk 12 karakter) gösterilir.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const CIKIS = { TAMAM: 0, KULLANIM: 1, KIMLIK: 2, AG: 3, ZAMAN_ASIMI: 4 };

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

Yapılandırma: MUTE_SUNUCU + MUTE_ANAHTAR ortam değişkenleri, yoksa ~/.mute/anahtarlar.json`;

/** @param {string[]} argv */
export function argumanlariAyir(argv) {
  /** @type {{ konum: string[], bayraklar: Record<string, string | true> }} */
  const sonuc = { konum: [], bayraklar: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const ad = a.slice(2);
      const sonraki = argv[i + 1];
      if (
        sonraki !== undefined &&
        !sonraki.startsWith("--") &&
        ad !== "json" &&
        ad !== "disa-aktar"
      ) {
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

/**
 * Sunucu adresini ve anahtarı bulur. Öncelik: ortam değişkenleri, sonra ~/.mute/anahtarlar.json.
 * @param {{ ben?: string, yonetim?: boolean }} secenek
 * @returns {{ sunucu: string, anahtar: string }}
 */
export function yapilandirmaOku(secenek) {
  if (process.env.MUTE_SUNUCU && process.env.MUTE_ANAHTAR && !secenek.yonetim) {
    return { sunucu: process.env.MUTE_SUNUCU, anahtar: process.env.MUTE_ANAHTAR };
  }
  const yol = join(homedir(), ".mute", "anahtarlar.json");
  let dosya;
  try {
    dosya = JSON.parse(readFileSync(yol, "utf8"));
  } catch {
    throw new KullanimHatasi(`Yapılandırma bulunamadı: ${yol}`);
  }
  if (secenek.yonetim) {
    if (!dosya.yonetim_anahtari) throw new KullanimHatasi("yonetim_anahtari tanımlı değil");
    return { sunucu: dosya.sunucu, anahtar: dosya.yonetim_anahtari };
  }
  if (!secenek.ben) throw new KullanimHatasi("--ben <ajan> gerekli");
  const anahtar = dosya.anahtarlar?.[secenek.ben];
  if (!anahtar) throw new KullanimHatasi(`'${secenek.ben}' için anahtar yok`);
  return { sunucu: dosya.sunucu, anahtar };
}

export class KullanimHatasi extends Error {}

async function ana() {
  const { konum, bayraklar } = argumanlariAyir(process.argv.slice(2));
  const komut = konum[0];
  if (!komut || bayraklar.yardim || bayraklar.help) {
    console.log(YARDIM);
    return CIKIS.TAMAM;
  }
  // TODO(Atlas): komutları docs/api.md Bölüm 6'ya göre uygula.
  console.error(`'${komut}' henüz uygulanmadı.`);
  return CIKIS.KULLANIM;
}

const dogrudanCalisti =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (dogrudanCalisti) {
  ana().then(
    (kod) => process.exit(kod),
    (hata) => {
      if (hata instanceof KullanimHatasi) {
        console.error(hata.message);
        process.exit(CIKIS.KULLANIM);
      }
      console.error(hata);
      process.exit(CIKIS.AG);
    },
  );
}
