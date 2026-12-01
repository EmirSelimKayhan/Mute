import type { Mesaj, Sohbet } from "@mute/ortak";

/** Şef sohbeti listede her zaman en üstte durur (kabul kriteri 9); diğerleri sunucu sırasında. */
export function sohbetleriSirala(sohbetler: readonly Sohbet[]): Sohbet[] {
  const sef = sohbetler.filter((s) => s.ajan === "sef");
  const digerleri = sohbetler.filter((s) => s.ajan !== "sef");
  return [...sef, ...digerleri];
}

export type TeslimDurumu = "bekliyor" | "alindi";

/** Kullanıcı mesajı için bekliyor/alındı; ajan mesajı için null. */
export function teslimDurumu(mesaj: Mesaj): TeslimDurumu | null {
  if (mesaj.yon !== "kullanicidan") return null;
  return mesaj.alinma ? "alindi" : "bekliyor";
}

export type KararTipi = "onay" | "red";
export type KararDurumu =
  | { tur: "acik" }
  | { tur: "gonderiliyor"; karar: KararTipi }
  | { tur: "verildi"; karar: KararTipi };

/**
 * Onay isteğinin düğme durumu. `yerelKarar`, sunucudan yanıt gelmeden önce kullanıcının bastığı
 * düğmedir; iki kez basılmasını önlemek için düğmeler hemen kilitlenir.
 */
export function kararDurumu(mesaj: Mesaj, yerelKarar?: KararTipi): KararDurumu | null {
  if (mesaj.tip !== "onay-gerekiyor") return null;
  if (mesaj.karar) return { tur: "verildi", karar: mesaj.karar.tip };
  if (yerelKarar) return { tur: "gonderiliyor", karar: yerelKarar };
  return { tur: "acik" };
}

/**
 * Ekranda okunmamış ajan mesajı varsa `POST /mesajlar/okundu` için `son_id` döndürür.
 * Sunucu son_id'ye kadarki ajan mesajlarını işaretlediği için en yeni mesajın kimliği yeterli.
 * `mesajlar` yeniden eskiye sıralıdır.
 */
export function okunacakSonId(mesajlar: readonly Mesaj[]): string | null {
  const okunmamisVar = mesajlar.some((m) => m.yon === "ajandan" && m.okunma === null);
  if (!okunmamisVar) return null;
  return mesajlar[0]?.id ?? null;
}

/** İki listeyi kimliğe göre birleştirir; aynı kimlikte `yeni` kazanır. Sonuç yeniden eskiye. */
export function mesajlariBirlestir(mevcut: readonly Mesaj[], yeni: readonly Mesaj[]): Mesaj[] {
  const harita = new Map<string, Mesaj>();
  for (const m of mevcut) harita.set(m.id, m);
  for (const m of yeni) harita.set(m.id, m);
  return [...harita.values()].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}
