/** Sözleşmedeki hata biçimi: { hata: { kod, mesaj, alanlar? } }. Bkz. docs/api.md "Hata biçimi". */
import type { HataKodu } from "@mute/ortak";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodType, ZodTypeDef } from "zod";

export class HttpHata extends Error {
  constructor(
    readonly durum: ContentfulStatusCode,
    readonly kod: HataKodu,
    mesaj: string,
    readonly alanlar?: Record<string, string>,
  ) {
    super(mesaj);
  }

  govde() {
    return {
      hata: {
        kod: this.kod,
        mesaj: this.message,
        ...(this.alanlar ? { alanlar: this.alanlar } : {}),
      },
    };
  }
}

export const gecersizIstek = (mesaj: string, alanlar?: Record<string, string>) =>
  new HttpHata(400, "gecersiz_istek", mesaj, alanlar);
export const kimlikYok = (mesaj = "kimlik doğrulanamadı") => new HttpHata(401, "kimlik_yok", mesaj);
export const yetkiYok = (mesaj = "bu uca yetkiniz yok") => new HttpHata(403, "yetki_yok", mesaj);
export const bulunamadi = (mesaj = "bulunamadı") => new HttpHata(404, "bulunamadi", mesaj);
export const kararZatenVerildi = () =>
  new HttpHata(409, "karar_zaten_verildi", "bu onay isteğine daha önce karar verilmiş");

/** Veriyi şemayla doğrular; uymazsa alan bazlı 400 fırlatır. */
export function dogrula<T>(sema: ZodType<T, ZodTypeDef, unknown>, veri: unknown): T {
  const sonuc = sema.safeParse(veri);
  if (sonuc.success) return sonuc.data;
  const alanlar: Record<string, string> = {};
  for (const sorun of sonuc.error.issues) {
    const yol = sorun.path.join(".") || "_";
    alanlar[yol] ??= sorun.message;
  }
  const ilk = Object.entries(alanlar)[0];
  throw gecersizIstek(ilk ? `${ilk[0]}: ${ilk[1]}` : "geçersiz istek", alanlar);
}
