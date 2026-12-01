import type { Mesaj } from "@mute/ortak";
import type { MesajlarSorgusu, MuteApi } from "./api";
import { mesajlariBirlestir } from "./sohbet";

export interface VurguSonucu {
  mesajlar: Mesaj[];
  devami: boolean;
  bulundu: boolean;
}

/**
 * Bildirimden açılan mesaj ilk sayfada olmayabilir (arada çok mesaj gelmişse).
 * Hedef bulunana, sayfa bitene ya da `azamiSayfa` dolana kadar eskiye doğru yükler.
 */
export async function mesajiBulanaKadarYukle(
  api: Pick<MuteApi, "mesajlar">,
  sorgu: Omit<MesajlarSorgusu, "once" | "limit">,
  hedefId: string,
  ayar: { limit?: number; azamiSayfa?: number } = {},
): Promise<VurguSonucu> {
  const azami = ayar.azamiSayfa ?? 5;
  let mesajlar: Mesaj[] = [];
  let devami = true;
  for (let i = 0; i < azami && devami; i++) {
    const once = mesajlar[mesajlar.length - 1]?.id;
    const sayfa = await api.mesajlar({ ...sorgu, once, limit: ayar.limit });
    mesajlar = mesajlariBirlestir(mesajlar, sayfa.mesajlar);
    devami = sayfa.devami;
    if (mesajlar.some((m) => m.id === hedefId)) return { mesajlar, devami, bulundu: true };
  }
  return { mesajlar, devami, bulundu: false };
}
