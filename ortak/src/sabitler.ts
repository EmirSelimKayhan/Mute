/**
 * Mute sabitleri. Kaynak: docs/veri-modeli.md ve docs/api.md.
 * Bu dosyayı değiştirmek API sözleşmesini değiştirmektir: önce Ada'ya haber verin.
 */

export const AJANLAR = [
  "sef",
  "saul",
  "ada",
  "mira",
  "atlas",
  "murphy",
  "kerberos",
  "bulut",
] as const;
export type Ajan = (typeof AJANLAR)[number];

export const AJAN_GORUNEN_AD: Record<Ajan, string> = {
  sef: "Şef",
  saul: "Saul",
  ada: "Ada",
  mira: "Mira",
  atlas: "Atlas",
  murphy: "Murphy",
  kerberos: "Kerberos",
  bulut: "Bulut Claude",
};

export const YONLER = ["ajandan", "kullanicidan"] as const;
export type Yon = (typeof YONLER)[number];

export const AJAN_MESAJ_TIPLERI = [
  "bilgi",
  "ilerleme",
  "tamamlandi",
  "soru",
  "onay-gerekiyor",
  "hata",
] as const;
export type AjanMesajTipi = (typeof AJAN_MESAJ_TIPLERI)[number];

export const KULLANICI_MESAJ_TIPLERI = ["metin", "onay", "red"] as const;
export type KullaniciMesajTipi = (typeof KULLANICI_MESAJ_TIPLERI)[number];

export type MesajTipi = AjanMesajTipi | KullaniciMesajTipi;

export const METIN_AZAMI = 8000;
export const SAYFA_VARSAYILAN = 50;
export const SAYFA_AZAMI = 100;
export const ALINDI_AZAMI = 100;

/** Android bildirim kanalları. Uygulama ilk açılışta bu kimliklerle oluşturur. */
export const BILDIRIM_KANALLARI = ["onemli", "normal", "sessiz"] as const;
export type BildirimKanali = (typeof BILDIRIM_KANALLARI)[number];

export const TIP_KANAL: Record<AjanMesajTipi, BildirimKanali> = {
  "onay-gerekiyor": "onemli",
  soru: "onemli",
  hata: "onemli",
  bilgi: "normal",
  tamamlandi: "normal",
  ilerleme: "sessiz",
};

/** Bir ajanın ilerleme mesajları için iki push arasındaki en kısa süre. */
export const ILERLEME_PUSH_ARALIGI_MS = 10 * 60 * 1000;

export const ANAHTAR_ONEKI = "mute_";
export const YONETIM_ANAHTAR_ONEKI = "mute_yonetim_";

export const HATA_KODLARI = [
  "gecersiz_istek",
  "kimlik_yok",
  "yetki_yok",
  "bulunamadi",
  "karar_zaten_verildi",
  "cok_fazla_istek",
  "sunucu_hatasi",
] as const;
export type HataKodu = (typeof HATA_KODLARI)[number];

/** Uygulamanın derin bağlantı şeması: mute://sohbet/<ajan>?mesaj=<id> */
export const DERIN_BAGLANTI_SEMASI = "mute";
