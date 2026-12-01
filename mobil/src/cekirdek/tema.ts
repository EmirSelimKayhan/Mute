/**
 * Mute tasarım token'ları. Bileşenler ham renk değil buradaki anlamsal adları kullanır.
 * Taban: slate nötrleri, indigo vurgu; kod dostu, sakin, okunur. Açık ve koyu tema ayrı tanımlı,
 * her metin/zemin çifti WCAG AA (4.5:1) için tema.test.ts'de denetlenir.
 * Yazı tipi: sistem (Roboto) + platform eş aralıklısı; APK'ya font gömülmez.
 */
import type { AjanMesajTipi } from "@mute/ortak";

export type TemaModu = "acik" | "koyu";

export interface Renkler {
  zemin: string;
  yuzey: string;
  yuzeyIkincil: string;
  kenar: string;
  metin: string;
  ikincilMetin: string;
  vurgu: string;
  vurguMetin: string;
  kullaniciBalon: string;
  kullaniciMetin: string;
  kodZemin: string;
  kodMetin: string;
  baglanti: string;
  onay: string;
  onayMetin: string;
  red: string;
  redMetin: string;
  rozet: string;
  rozetMetin: string;
  bekleyenZemin: string;
  bekleyenMetin: string;
  vurguluMesaj: string;
  hataZemin: string;
  hataMetin: string;
}

export const RENKLER: Record<TemaModu, Renkler> = {
  acik: {
    zemin: "#F8FAFC",
    yuzey: "#FFFFFF",
    yuzeyIkincil: "#F1F5F9",
    kenar: "#E2E8F0",
    metin: "#0F172A",
    ikincilMetin: "#475569",
    vurgu: "#4338CA",
    vurguMetin: "#FFFFFF",
    kullaniciBalon: "#4338CA",
    kullaniciMetin: "#FFFFFF",
    kodZemin: "#F1F5F9",
    kodMetin: "#0F172A",
    baglanti: "#1D4ED8",
    onay: "#15803D",
    onayMetin: "#FFFFFF",
    red: "#B91C1C",
    redMetin: "#FFFFFF",
    rozet: "#4338CA",
    rozetMetin: "#FFFFFF",
    bekleyenZemin: "#FEF3C7",
    bekleyenMetin: "#92400E",
    vurguluMesaj: "#FEF9C3",
    hataZemin: "#FEE2E2",
    hataMetin: "#991B1B",
  },
  koyu: {
    zemin: "#0F172A",
    yuzey: "#1E293B",
    yuzeyIkincil: "#273449",
    kenar: "#334155",
    metin: "#F8FAFC",
    ikincilMetin: "#A5B4C8",
    vurgu: "#818CF8",
    vurguMetin: "#1E1B4B",
    kullaniciBalon: "#4338CA",
    kullaniciMetin: "#FFFFFF",
    kodZemin: "#0B1220",
    kodMetin: "#E2E8F0",
    baglanti: "#93C5FD",
    onay: "#22C55E",
    onayMetin: "#052E16",
    red: "#F87171",
    redMetin: "#450A0A",
    rozet: "#818CF8",
    rozetMetin: "#1E1B4B",
    bekleyenZemin: "#451A03",
    bekleyenMetin: "#FCD34D",
    vurguluMesaj: "#3B3415",
    hataZemin: "#450A0A",
    hataMetin: "#FECACA",
  },
};

/** 4 tabanlı boşluk ölçeği (dp). */
export const BOSLUK = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const KOSE = { s: 6, m: 12, l: 18, tam: 999 } as const;
/** Android Material asgari dokunma hedefi. */
export const DOKUNMA_ASGARI = 48;

export const YAZI = {
  baslik: { fontSize: 20, lineHeight: 28, fontWeight: "600" as const },
  govde: { fontSize: 16, lineHeight: 24 },
  kucuk: { fontSize: 13, lineHeight: 18 },
  etiket: { fontSize: 12, lineHeight: 16, fontWeight: "600" as const, letterSpacing: 0.4 },
  kod: { fontSize: 14, lineHeight: 20, fontFamily: "monospace" },
} as const;

export interface TipGorunumu {
  etiket: string;
  renk: string;
}

const TIP_RENK: Record<TemaModu, Record<AjanMesajTipi, string>> = {
  acik: {
    bilgi: "#1D4ED8",
    ilerleme: "#475569",
    tamamlandi: "#15803D",
    soru: "#7E22CE",
    "onay-gerekiyor": "#B45309",
    hata: "#B91C1C",
  },
  koyu: {
    bilgi: "#93C5FD",
    ilerleme: "#A5B4C8",
    tamamlandi: "#86EFAC",
    soru: "#D8B4FE",
    "onay-gerekiyor": "#FCD34D",
    hata: "#FCA5A5",
  },
};

const TIP_ETIKET: Record<AjanMesajTipi, string> = {
  bilgi: "Bilgi",
  ilerleme: "İlerleme",
  tamamlandi: "Tamamlandı",
  soru: "Soru",
  "onay-gerekiyor": "Onay gerekiyor",
  hata: "Hata",
};

/** Mesaj tipinin görsel ayrımı: renk + metin etiketi (renk tek başına anlam taşımaz). */
export function tipGorunumu(tip: AjanMesajTipi, mod: TemaModu): TipGorunumu {
  return { etiket: TIP_ETIKET[tip], renk: TIP_RENK[mod][tip] };
}

function bilesen(k: number): number {
  const c = k / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function parlaklik(hex: string): number {
  const h = hex.replace("#", "");
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  return 0.2126 * bilesen(r) + 0.7152 * bilesen(g) + 0.0722 * bilesen(b);
}

/** WCAG 2 kontrast oranı. */
export function kontrastOrani(a: string, b: string): number {
  const [acik, koyu] = [parlaklik(a), parlaklik(b)].sort((x, y) => y - x) as [number, number];
  return (acik + 0.05) / (koyu + 0.05);
}
