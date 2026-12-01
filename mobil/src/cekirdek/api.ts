/**
 * Mute kullanıcı API'si (docs/api.md Bölüm 3). Yanıtlar `@mute/ortak` şemalarıyla doğrulanır;
 * sözleşmeden sapma sessizce geçmez, ApiHatasi olur.
 */
import {
  type Ajan,
  CihazKayitYanitSema,
  GuncellenenYanitSema,
  type HataKodu,
  HataYanitSema,
  type KullaniciMesajGonderIstek,
  METIN_AZAMI,
  type Mesaj,
  MesajYanitSema,
  type OkunduIstek,
  type SayfaliMesajlarYanit,
  SayfaliMesajlarYanitSema,
  type SohbetlerYanit,
  SohbetlerYanitSema,
} from "@mute/ortak";
import type { z } from "zod";

export interface MesajlarSorgusu {
  ajan?: Ajan;
  once?: string;
  limit?: number;
}

export interface MuteApi {
  sohbetler(): Promise<SohbetlerYanit>;
  mesajlar(sorgu: MesajlarSorgusu): Promise<SayfaliMesajlarYanit>;
  gonder(istek: KullaniciMesajGonderIstek): Promise<Mesaj>;
  okundu(istek: OkunduIstek): Promise<number>;
  cihazKaydet(fcmBelirteci: string): Promise<string>;
  cihazSil(id: string): Promise<void>;
}

export class ApiHatasi extends Error {
  constructor(
    readonly durum: number,
    readonly kod: HataKodu | "sozlesme_disi",
    mesaj: string,
    readonly alanlar?: Record<string, string>,
  ) {
    super(mesaj);
    this.name = "ApiHatasi";
  }
}

/** Uygulama yapılandırılmadan derlenmiş (ör. sürümde sunucu adresi yok). Mesaj ekranda gösterilir. */
export class YapilandirmaHatasi extends Error {
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "YapilandirmaHatasi";
  }
}

/**
 * Yapılandırma hatasında kullanılan API: her çağrı reddedilir. Sahte veriye düşmek yerine
 * kapalı kalır (docs/guvenlik.md G1).
 */
export function kapaliApi(mesaj: string): MuteApi {
  const reddet = () => Promise.reject(new YapilandirmaHatasi(mesaj));
  return {
    sohbetler: reddet,
    mesajlar: reddet,
    gonder: reddet,
    okundu: reddet,
    cihazKaydet: reddet,
    cihazSil: reddet,
  };
}

export class AgHatasi extends Error {
  constructor(mesaj: string) {
    super(mesaj);
    this.name = "AgHatasi";
  }
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export interface HttpApiAyarlari {
  /** Ör. https://mute.hesap.workers.dev (sonunda / olabilir, /v1 eklenir). */
  adres: string;
  /** Firebase ID token. `zorla` true ise süresi dolmamış olsa da yenilenir. */
  tokenAl: (zorla: boolean) => Promise<string>;
  fetchFn?: FetchFn;
}

export function httpApi(ayarlar: HttpApiAyarlari): MuteApi {
  const taban = `${ayarlar.adres.replace(/\/+$/, "")}/v1`;
  const fetchFn: FetchFn = ayarlar.fetchFn ?? ((u, i) => fetch(u, i));

  async function istek(yontem: string, yol: string, govde?: unknown): Promise<Response> {
    const gonder = async (zorla: boolean) => {
      const token = await ayarlar.tokenAl(zorla);
      const basliklar: Record<string, string> = { Authorization: `Bearer ${token}` };
      if (govde !== undefined) basliklar["Content-Type"] = "application/json; charset=utf-8";
      try {
        return await fetchFn(`${taban}${yol}`, {
          method: yontem,
          headers: basliklar,
          body: govde === undefined ? undefined : JSON.stringify(govde),
        });
      } catch (e) {
        throw new AgHatasi(e instanceof Error ? e.message : String(e));
      }
    };
    let yanit = await gonder(false);
    if (yanit.status === 401) yanit = await gonder(true);
    if (!yanit.ok) throw await hatayiOku(yanit);
    return yanit;
  }

  async function jsonIstek<S extends z.ZodTypeAny>(
    sema: S,
    yontem: string,
    yol: string,
    govde?: unknown,
  ): Promise<z.infer<S>> {
    const yanit = await istek(yontem, yol, govde);
    const ham: unknown = await yanit.json().catch(() => undefined);
    const sonuc = sema.safeParse(ham);
    if (!sonuc.success) {
      throw new ApiHatasi(yanit.status, "sozlesme_disi", `${yol} yanıtı sözleşmeye uymuyor`);
    }
    return sonuc.data;
  }

  return {
    sohbetler: () => jsonIstek(SohbetlerYanitSema, "GET", "/sohbetler"),
    mesajlar: (sorgu) => {
      const p = new URLSearchParams();
      if (sorgu.ajan) p.set("ajan", sorgu.ajan);
      if (sorgu.once) p.set("once", sorgu.once);
      if (sorgu.limit) p.set("limit", String(sorgu.limit));
      const qs = p.toString();
      return jsonIstek(SayfaliMesajlarYanitSema, "GET", `/mesajlar${qs ? `?${qs}` : ""}`);
    },
    gonder: async (i) => (await jsonIstek(MesajYanitSema, "POST", "/mesajlar", i)).mesaj,
    okundu: async (i) =>
      (await jsonIstek(GuncellenenYanitSema, "POST", "/mesajlar/okundu", i)).guncellenen,
    cihazKaydet: async (fcm_belirteci) =>
      (await jsonIstek(CihazKayitYanitSema, "POST", "/cihazlar", { fcm_belirteci })).cihaz.id,
    cihazSil: async (id) => {
      await istek("DELETE", `/cihazlar/${encodeURIComponent(id)}`);
    },
  };
}

async function hatayiOku(yanit: Response): Promise<ApiHatasi> {
  const ham: unknown = await yanit.json().catch(() => undefined);
  const sonuc = HataYanitSema.safeParse(ham);
  if (sonuc.success) {
    const { kod, mesaj, alanlar } = sonuc.data.hata;
    return new ApiHatasi(yanit.status, kod, mesaj, alanlar);
  }
  return new ApiHatasi(yanit.status, "sozlesme_disi", `HTTP ${yanit.status}`);
}

/** Tekrar denemeye değer mi: ağ kopması, 429 veya 5xx. 4xx istemcinin hatasıdır, tekrarlanmaz. */
function gecici(e: unknown): boolean {
  if (e instanceof AgHatasi) return true;
  if (e instanceof ApiHatasi) return e.durum === 429 || e.durum >= 500;
  return false;
}

export interface TekrarAyarlari {
  deneme?: number;
  bekle?: (ms: number) => Promise<void>;
}

const uyu = (ms: number) => new Promise<void>((coz) => setTimeout(coz, ms));

/**
 * Mesajı gönderir; geçici hatada **aynı** istemci_id ile tekrar dener. Sunucu aynı istemci_id'yi
 * tekrar kaydetmez (api.md Bölüm 3), bu yüzden çift mesaj oluşmaz.
 */
export async function tekrarliGonder(
  gonder: (i: KullaniciMesajGonderIstek) => Promise<Mesaj>,
  istek: KullaniciMesajGonderIstek,
  ayarlar: TekrarAyarlari = {},
): Promise<Mesaj> {
  const deneme = ayarlar.deneme ?? 3;
  const bekle = ayarlar.bekle ?? uyu;
  let sonHata: unknown;
  for (let i = 0; i < deneme; i++) {
    try {
      return await gonder(istek);
    } catch (e) {
      sonHata = e;
      if (!gecici(e) || i === deneme - 1) break;
      await bekle(1000 * 2 ** i);
    }
  }
  throw sonHata;
}

/** Kullanıcıya gösterilecek kısa, ne yapacağını söyleyen hata metni. */
export function hataMesaji(e: unknown): string {
  if (e instanceof YapilandirmaHatasi) return e.message;
  if (e instanceof AgHatasi) return "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.";
  if (e instanceof ApiHatasi) {
    switch (e.kod) {
      case "karar_zaten_verildi":
        return "Bu isteğe zaten karar verilmiş.";
      case "yetki_yok":
        return "Bu hesap Mute'u kullanmaya izinli değil.";
      case "kimlik_yok":
        return "Oturumun süresi doldu. Yeniden giriş yap.";
      case "cok_fazla_istek":
        return "Çok fazla istek gönderildi. Biraz sonra tekrar dene.";
      // Sunucunun metni zod'un İngilizce iletisidir ve sözleşmeye bağlı değildir (ADR 007);
      // kullanıcıya gösterilmez, hata ayıklama için e.message üzerinde kalır.
      case "gecersiz_istek":
        if (e.alanlar && "metin" in e.alanlar) {
          return `Mesaj kabul edilmedi: boş olamaz ve en fazla ${METIN_AZAMI} karakter olabilir.`;
        }
        return "Sunucu bu isteği kabul etmedi. Uygulama sürümü sunucuyla uyumsuz olabilir.";
      case "bulunamadi":
        return "Aranan kayıt bulunamadı.";
      default:
        return "Sunucuda bir sorun oluştu. Biraz sonra tekrar dene.";
    }
  }
  return "Beklenmeyen bir hata oluştu.";
}
