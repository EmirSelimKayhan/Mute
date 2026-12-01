/**
 * Bildirim kuralları (docs/api.md Bölüm 5). Native modüle bağımlı değildir; platform katmanı
 * bu tanımları expo-notifications çağrılarına çevirir.
 */
import { type Ajan, BILDIRIM_KANALLARI, type BildirimKanali, PushVeriSema } from "@mute/ortak";

export interface KanalTanimi {
  id: BildirimKanali;
  ad: string;
  aciklama: string;
  onem: "yuksek" | "varsayilan" | "dusuk";
  ses: boolean;
  titresim: boolean;
}

const TANIMLAR: Record<BildirimKanali, Omit<KanalTanimi, "id">> = {
  onemli: {
    ad: "Önemli",
    aciklama: "Onay isteği, soru ve hata",
    onem: "yuksek",
    ses: true,
    titresim: true,
  },
  normal: {
    ad: "Normal",
    aciklama: "Bilgi ve tamamlanan işler",
    onem: "varsayilan",
    ses: true,
    titresim: true,
  },
  sessiz: {
    ad: "Sessiz",
    aciklama: "İlerleme mesajları, ses ve titreşim yok",
    onem: "dusuk",
    ses: false,
    titresim: false,
  },
};

export function kanalTanimlari(): KanalTanimi[] {
  return BILDIRIM_KANALLARI.map((id) => ({ id, ...TANIMLAR[id] }));
}

/** Sohbet ekranının uygulama içi yolu. `tumu` Tümü akışıdır. */
export function sohbetYolu(ajan: Ajan | "tumu", mesajId?: string): string {
  const yol = `/sohbet/${ajan}`;
  return mesajId ? `${yol}?mesaj=${encodeURIComponent(mesajId)}` : yol;
}

/** Bildirime dokununca açılacak yol (mute://sohbet/<ajan>?mesaj=<id> ile aynı rota). */
export function bildirimdenYol(veri: unknown): string | null {
  const sonuc = PushVeriSema.safeParse(veri);
  if (!sonuc.success) return null;
  const v = sonuc.data;
  return v.tur === "yeni_mesaj" ? sohbetYolu(v.ajan, v.mesaj_id) : sohbetYolu(v.ajan);
}

/** Uygulama ön plandayken gelen veri mesajı: hangi sohbetin yenileneceği. */
export function onPlanVerisi(veri: unknown): { ajan: Ajan } | null {
  const sonuc = PushVeriSema.safeParse(veri);
  return sonuc.success ? { ajan: sonuc.data.ajan } : null;
}
