/**
 * İstek ve yanıt şemaları (zod 4, bkz. docs/kararlar/007). Sözleşme: docs/api.md.
 * Sunucu gelen istekleri bu şemalarla doğrular; mobil uygulama tipleri buradan alır.
 */
import { z } from "zod";
import {
  AJAN_MESAJ_TIPLERI,
  AJANLAR,
  ALINDI_AZAMI,
  HATA_KODLARI,
  KULLANICI_MESAJ_TIPLERI,
  METIN_AZAMI,
  SAYFA_AZAMI,
  SAYFA_VARSAYILAN,
  YONLER,
} from "./sabitler";

/** ULID: 26 karakter Crockford base32. */
export const UlidSema = z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/, "geçersiz ULID");
/** ISO 8601, UTC ("Z"), tam olarak milisaniye hassasiyetinde. */
export const ZamanSema = z.iso.datetime({ offset: false, precision: 3 });

export const AjanSema = z.enum(AJANLAR);
export const YonSema = z.enum(YONLER);
export const AjanMesajTipiSema = z.enum(AJAN_MESAJ_TIPLERI);
export const KullaniciMesajTipiSema = z.enum(KULLANICI_MESAJ_TIPLERI);

// ---------- Nesneler ----------

export const KararSema = z.object({
  tip: z.enum(["onay", "red"]),
  mesaj_id: UlidSema,
  olusturma: ZamanSema,
});
export type Karar = z.infer<typeof KararSema>;

export const MesajSema = z.object({
  id: UlidSema,
  ajan: AjanSema,
  yon: YonSema,
  tip: z.union([AjanMesajTipiSema, KullaniciMesajTipiSema]),
  metin: z.string().max(METIN_AZAMI),
  yanit_id: UlidSema.nullable(),
  olusturma: ZamanSema,
  alinma: ZamanSema.nullable(),
  okunma: ZamanSema.nullable(),
  /** Yalnızca tip "onay-gerekiyor" ise bulunur. */
  karar: KararSema.nullable().optional(),
});
export type Mesaj = z.infer<typeof MesajSema>;

export const HataYanitSema = z.object({
  hata: z.object({
    kod: z.enum(HATA_KODLARI),
    mesaj: z.string(),
    alanlar: z.record(z.string(), z.string()).optional(),
  }),
});
export type HataYanit = z.infer<typeof HataYanitSema>;

// ---------- Ajan uçları ----------

export const AjanMesajGonderIstekSema = z.object({
  tip: AjanMesajTipiSema,
  metin: z.string().min(1).max(METIN_AZAMI),
  yanit_id: UlidSema.nullable().optional(),
  istemci_id: z.string().min(1).max(64).optional(),
});
export type AjanMesajGonderIstek = z.infer<typeof AjanMesajGonderIstekSema>;

export const AjanGelenSorguSema = z.object({
  yanit_id: UlidSema.optional(),
});

export const AjanAlindiIstekSema = z.object({
  idler: z.array(UlidSema).min(1).max(ALINDI_AZAMI),
});
export type AjanAlindiIstek = z.infer<typeof AjanAlindiIstekSema>;

export const AjanBenYanitSema = z.object({ ajan: AjanSema, gorunen_ad: z.string() });
export const MesajYanitSema = z.object({ mesaj: MesajSema });
export const MesajlarYanitSema = z.object({ mesajlar: z.array(MesajSema) });
export const GuncellenenYanitSema = z.object({ guncellenen: z.number().int().nonnegative() });
export const OzetYanitSema = z.object({
  // partialRecord: zod 4 ile enum anahtarlı record bütün anahtarları zorunlu kılar; sözleşme kısmiye izin verir.
  bekleyen: z.partialRecord(AjanSema, z.number().int().nonnegative()),
  toplam: z.number().int().nonnegative(),
});

// ---------- Kullanıcı uçları ----------

export const SohbetSema = z.object({
  ajan: AjanSema,
  gorunen_ad: z.string(),
  son_mesaj: MesajSema.nullable(),
  okunmamis: z.number().int().nonnegative(),
  bekleyen: z.number().int().nonnegative(),
});
export type Sohbet = z.infer<typeof SohbetSema>;

export const SohbetlerYanitSema = z.object({
  sohbetler: z.array(SohbetSema),
  toplam_okunmamis: z.number().int().nonnegative(),
});
export type SohbetlerYanit = z.infer<typeof SohbetlerYanitSema>;

export const MesajlarSorguSema = z.object({
  ajan: AjanSema.optional(),
  once: UlidSema.optional(),
  limit: z.coerce.number().int().min(1).max(SAYFA_AZAMI).default(SAYFA_VARSAYILAN),
});
export type MesajlarSorgu = z.infer<typeof MesajlarSorguSema>;

export const SayfaliMesajlarYanitSema = z.object({
  mesajlar: z.array(MesajSema),
  devami: z.boolean(),
});
export type SayfaliMesajlarYanit = z.infer<typeof SayfaliMesajlarYanitSema>;

export const KullaniciMesajGonderIstekSema = z
  .object({
    ajan: AjanSema,
    tip: KullaniciMesajTipiSema,
    metin: z.string().max(METIN_AZAMI),
    yanit_id: UlidSema.nullable().optional(),
    istemci_id: z.string().min(1).max(64),
  })
  .superRefine((d, ctx) => {
    if (d.tip === "metin" && d.metin.trim().length === 0) {
      ctx.addIssue({ code: "custom", path: ["metin"], message: "boş olamaz" });
    }
    if ((d.tip === "onay" || d.tip === "red") && !d.yanit_id) {
      ctx.addIssue({ code: "custom", path: ["yanit_id"], message: "onay ve red için zorunlu" });
    }
  });
export type KullaniciMesajGonderIstek = z.infer<typeof KullaniciMesajGonderIstekSema>;

export const OkunduIstekSema = z.object({
  ajan: AjanSema.optional(),
  son_id: UlidSema,
});
export type OkunduIstek = z.infer<typeof OkunduIstekSema>;

export const CihazKayitIstekSema = z.object({
  fcm_belirteci: z.string().min(1).max(4096),
});
export const CihazKayitYanitSema = z.object({ cihaz: z.object({ id: UlidSema }) });

// ---------- Yönetim uçları ----------

export const AnahtarUretYanitSema = z.object({
  ajan: AjanSema,
  anahtar: z.string(),
  onek: z.string(),
});
export const CihazlarYanitSema = z.object({
  cihazlar: z.array(
    z.object({
      id: UlidSema,
      olusturma: ZamanSema,
      son_gorulme: ZamanSema,
      iptal: ZamanSema.nullable(),
    }),
  ),
});

// ---------- Push veri alanı ----------

export const PushVeriSema = z.discriminatedUnion("tur", [
  z.object({ tur: z.literal("yeni_mesaj"), ajan: AjanSema, mesaj_id: UlidSema }),
  z.object({ tur: z.literal("durum_degisti"), ajan: AjanSema }),
]);
export type PushVeri = z.infer<typeof PushVeriSema>;
