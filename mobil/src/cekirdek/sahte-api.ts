/**
 * Sunucu hazır olana kadar kullanılan bellek içi API. docs/api.md Bölüm 3 davranışlarını taklit
 * eder: sıralama, sayfalama, istemci_id tekrarı, karar kuralları (400/409), okundu ve sayaçlar.
 * Uygulama yeniden başlayınca veri sıfırlanır.
 */
import {
  AJAN_GORUNEN_AD,
  AJANLAR,
  type Ajan,
  type AjanMesajTipi,
  KullaniciMesajGonderIstekSema,
  type Mesaj,
  SAYFA_VARSAYILAN,
  type Sohbet,
} from "@mute/ortak";
import { ApiHatasi, type MuteApi } from "./api";
import { ulidUret } from "./ulid";

export interface SahteApi extends MuteApi {
  /** Ajanın gelen kutusunu çekmesini taklit eder (mute gelen). */
  alindiIsaretle(ajan: Ajan): void;
  /** Ajandan yeni mesaj gelmesini taklit eder. */
  ajanMesajiEkle(ajan: Ajan, tip: AjanMesajTipi, metin: string): Mesaj;
}

export interface SahteAyarlar {
  saat?: () => number;
  /** Ağ gecikmesi taklidi (ms). Testlerde 0. */
  gecikme?: number;
}

type Ornek = [Ajan, "ajandan" | "kullanicidan", Mesaj["tip"], string, { alindi?: boolean }?];

const ORNEKLER: Ornek[] = [
  [
    "sef",
    "ajandan",
    "bilgi",
    "Günaydın. Bugün Atlas sunucu uçlarını, Mira Android ekranlarını yazıyor.",
  ],
  ["atlas", "ajandan", "ilerleme", "kimlik.ts: ajan anahtarı doğrulaması bitti, testler yeşil."],
  [
    "murphy",
    "ajandan",
    "hata",
    "Kabul kriteri 6 testi kırmızı:\n```\nexpected 403, received 201\n```\nAtlas'a ilettim.",
  ],
  [
    "ada",
    "ajandan",
    "onay-gerekiyor",
    "D1 yerine Workers KV ile önbellek eklensin mi? Ücretsiz katmanda kalıyor. Ayrıntı: https://developers.cloudflare.com/kv/",
  ],
  ["ada", "kullanicidan", "metin", "Maliyet tablosunu da ekler misin?", { alindi: true }],
  [
    "saul",
    "ajandan",
    "soru",
    "Bildirim sesi her ajan için aynı mı olsun, yoksa `onemli` kanalı ayrı mı?",
  ],
  [
    "mira",
    "ajandan",
    "tamamlandi",
    "Sohbet listesi ekranı hazır. Açık ve koyu temada kontrast 4.5:1 üstünde.",
  ],
  [
    "kerberos",
    "ajandan",
    "onay-gerekiyor",
    "APK imza anahtarını yedeklemek için harici diske kopyalayayım mı?",
  ],
  ["sef", "kullanicidan", "metin", "Bu akşam Murphy testleri bitirsin."],
];

export function sahteApi(ayarlar: SahteAyarlar = {}): SahteApi {
  const saat = ayarlar.saat ?? Date.now;
  const gecikme = ayarlar.gecikme ?? 0;
  const bekle = () =>
    gecikme > 0 ? new Promise<void>((c) => setTimeout(c, gecikme)) : Promise.resolve();

  const mesajlar: Mesaj[] = [];
  const istemciHaritasi = new Map<string, string>();
  const cihazlar = new Map<string, string>();

  const zaman = (an: number) => new Date(an).toISOString();

  function ekle(m: Omit<Mesaj, "id" | "olusturma">, an = saat()): Mesaj {
    const tam: Mesaj = { id: ulidUret(an), olusturma: zaman(an), ...m };
    if (tam.tip !== "onay-gerekiyor") delete tam.karar;
    mesajlar.push(tam);
    return tam;
  }

  // Örnek veri: geçmişte, dakikalar arayla.
  const baslangic = saat() - ORNEKLER.length * 7 * 60_000;
  ORNEKLER.forEach(([ajan, yon, tip, metin, sec], i) => {
    const an = baslangic + i * 7 * 60_000;
    ekle(
      {
        ajan,
        yon,
        tip,
        metin,
        yanit_id: null,
        alinma: yon === "kullanicidan" && sec?.alindi ? zaman(an + 30_000) : null,
        okunma: null,
        karar: tip === "onay-gerekiyor" ? null : undefined,
      },
      an,
    );
  });

  const yeniden = () => [...mesajlar].sort((a, b) => (a.id < b.id ? 1 : -1));
  const kopya = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

  const api: SahteApi = {
    async sohbetler() {
      await bekle();
      const sohbetler: Sohbet[] = AJANLAR.map((ajan) => {
        const kendi = yeniden().filter((m) => m.ajan === ajan);
        return {
          ajan,
          gorunen_ad: AJAN_GORUNEN_AD[ajan],
          son_mesaj: kendi[0] ?? null,
          okunmamis: kendi.filter((m) => m.yon === "ajandan" && m.okunma === null).length,
          bekleyen: kendi.filter((m) => m.yon === "kullanicidan" && m.alinma === null).length,
        };
      });
      sohbetler.sort((a, b) => {
        if (a.son_mesaj && b.son_mesaj) return a.son_mesaj.id < b.son_mesaj.id ? 1 : -1;
        if (a.son_mesaj) return -1;
        if (b.son_mesaj) return 1;
        return AJANLAR.indexOf(a.ajan) - AJANLAR.indexOf(b.ajan);
      });
      return kopya({
        sohbetler,
        toplam_okunmamis: sohbetler.reduce((t, s) => t + s.okunmamis, 0),
      });
    },

    async mesajlar({ ajan, once, limit = SAYFA_VARSAYILAN }) {
      await bekle();
      const uygun = yeniden().filter((m) => (!ajan || m.ajan === ajan) && (!once || m.id < once));
      return kopya({ mesajlar: uygun.slice(0, limit), devami: uygun.length > limit });
    },

    async gonder(istek) {
      await bekle();
      const dogrulama = KullaniciMesajGonderIstekSema.safeParse(istek);
      if (!dogrulama.success) throw new ApiHatasi(400, "gecersiz_istek", "istek geçersiz");
      const varolan = istemciHaritasi.get(istek.istemci_id);
      if (varolan) return kopya(mesajlar.find((m) => m.id === varolan) as Mesaj);

      let hedef: Mesaj | undefined;
      if (istek.tip !== "metin") {
        hedef = mesajlar.find((m) => m.id === istek.yanit_id);
        if (!hedef || hedef.ajan !== istek.ajan || hedef.tip !== "onay-gerekiyor") {
          throw new ApiHatasi(400, "gecersiz_istek", "yanit_id bir onay isteğini göstermeli");
        }
        if (hedef.karar) {
          throw new ApiHatasi(409, "karar_zaten_verildi", "karar zaten verildi");
        }
      }
      const yeni = ekle({
        ajan: istek.ajan,
        yon: "kullanicidan",
        tip: istek.tip,
        metin: istek.metin,
        yanit_id: istek.yanit_id ?? null,
        alinma: null,
        okunma: null,
      });
      if (hedef && (istek.tip === "onay" || istek.tip === "red")) {
        hedef.karar = { tip: istek.tip, mesaj_id: yeni.id, olusturma: yeni.olusturma };
      }
      istemciHaritasi.set(istek.istemci_id, yeni.id);
      return kopya(yeni);
    },

    async okundu({ ajan, son_id }) {
      await bekle();
      let sayi = 0;
      for (const m of mesajlar) {
        if (
          m.yon === "ajandan" &&
          m.okunma === null &&
          m.id <= son_id &&
          (!ajan || m.ajan === ajan)
        ) {
          m.okunma = zaman(saat());
          sayi++;
        }
      }
      return sayi;
    },

    async cihazKaydet(belirtec) {
      await bekle();
      const varolan = cihazlar.get(belirtec);
      if (varolan) return varolan;
      const id = ulidUret(saat());
      cihazlar.set(belirtec, id);
      return id;
    },

    async cihazSil(id) {
      await bekle();
      for (const [b, i] of cihazlar) if (i === id) cihazlar.delete(b);
    },

    alindiIsaretle(ajan) {
      for (const m of mesajlar) {
        if (m.ajan === ajan && m.yon === "kullanicidan" && m.alinma === null) {
          m.alinma = zaman(saat());
        }
      }
    },

    ajanMesajiEkle(ajan, tip, metin) {
      return ekle({
        ajan,
        yon: "ajandan",
        tip,
        metin,
        yanit_id: null,
        alinma: null,
        okunma: null,
        karar: tip === "onay-gerekiyor" ? null : undefined,
      });
    },
  };
  return api;
}
