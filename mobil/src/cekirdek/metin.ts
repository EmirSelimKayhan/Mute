/**
 * Mesaj metni düz metindir (gereksinim 4). Okunabilirlik için yalnızca üç şey ayrıştırılır:
 * çitli kod blokları (```), satır içi kod (`...`) ve http(s) bağlantıları. Markdown değildir.
 */
export type SatirParcasi =
  | { tur: "metin"; metin: string }
  | { tur: "satirIciKod"; metin: string }
  | { tur: "baglanti"; metin: string };

export type MetinBlogu =
  | { tur: "paragraf"; parcalar: SatirParcasi[] }
  | { tur: "kod"; metin: string };

const CIT = /^```/;
const SATIR_ICI = /(`[^`\n]+`|https?:\/\/[^\s<>"'`]+)/g;
const SONDAKI_NOKTALAMA = /[.,;:!?)\]}'"]+$/;

function satiriParcala(metin: string): SatirParcasi[] {
  const parcalar: SatirParcasi[] = [];
  const ekle = (p: SatirParcasi) => {
    if (p.metin.length === 0) return;
    const son = parcalar[parcalar.length - 1];
    if (p.tur === "metin" && son?.tur === "metin") son.metin += p.metin;
    else parcalar.push(p);
  };
  let konum = 0;
  for (const eslesme of metin.matchAll(SATIR_ICI)) {
    const bulunan = eslesme[0];
    const bas = eslesme.index ?? 0;
    ekle({ tur: "metin", metin: metin.slice(konum, bas) });
    if (bulunan.startsWith("`")) {
      ekle({ tur: "satirIciKod", metin: bulunan.slice(1, -1) });
    } else {
      const noktalama = bulunan.match(SONDAKI_NOKTALAMA)?.[0] ?? "";
      ekle({ tur: "baglanti", metin: bulunan.slice(0, bulunan.length - noktalama.length) });
      ekle({ tur: "metin", metin: noktalama });
    }
    konum = bas + bulunan.length;
  }
  ekle({ tur: "metin", metin: metin.slice(konum) });
  return parcalar;
}

export function metniParcala(metin: string): MetinBlogu[] {
  const bloklar: MetinBlogu[] = [];
  const satirlar = metin.split("\n");
  let paragraf: string[] = [];
  let kod: string[] | null = null;

  const paragrafiKapat = () => {
    if (paragraf.length > 0) {
      bloklar.push({ tur: "paragraf", parcalar: satiriParcala(paragraf.join("\n")) });
      paragraf = [];
    }
  };

  for (const satir of satirlar) {
    if (CIT.test(satir.trim())) {
      if (kod === null) {
        paragrafiKapat();
        kod = [];
      } else {
        bloklar.push({ tur: "kod", metin: kod.join("\n") });
        kod = null;
      }
    } else if (kod !== null) {
      kod.push(satir);
    } else {
      paragraf.push(satir);
    }
  }
  if (kod !== null) bloklar.push({ tur: "kod", metin: kod.join("\n") });
  paragrafiKapat();
  return bloklar;
}
