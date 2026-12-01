/**
 * Sözleşme uyum derlemi: her şema için kabul/ret kararını ve hatalı alan yollarını sabitler.
 * Sunucudaki `dogrula` hata gövdesindeki `alanlar` anahtarlarını bu yollardan üretir
 * (sorun.path.join(".") || "_"), bu yüzden yollar sözleşmenin parçasıdır.
 * Beklenen değerler zod 3.25.76 ile üretildi; zod 4 geçişinde (ADR 007) aynen korunmalıdır.
 * Hata mesajlarının metni zod sürümüne bağlıdır ve burada sabitlenmez.
 */
import { describe, expect, it } from "vitest";
import {
  AjanAlindiIstekSema,
  AjanGelenSorguSema,
  AjanMesajGonderIstekSema,
  CihazKayitIstekSema,
  HataYanitSema,
  KullaniciMesajGonderIstekSema,
  MesajlarSorguSema,
  MesajSema,
  OkunduIstekSema,
  OzetYanitSema,
  PushVeriSema,
  UlidSema,
  ZamanSema,
} from "./index";

const ULID = "01JE7Q8M3K9V0T1X2Y3Z4A5B6C";
const ZAMAN = "2026-12-01T10:00:00.000Z";

type Sonuc = { ok: true; veri: unknown } | { ok: false; alanlar: string[] };

function sina(sema: { safeParse(v: unknown): unknown }, veri: unknown): Sonuc {
  const s = sema.safeParse(veri) as
    | { success: true; data: unknown }
    | { success: false; error: { issues: { path: PropertyKey[] }[] } };
  if (s.success) return { ok: true, veri: s.data };
  const alanlar = [...new Set(s.error.issues.map((i) => i.path.map(String).join(".") || "_"))];
  return { ok: false, alanlar: alanlar.sort() };
}

const red = (...alanlar: string[]) => ({ ok: false, alanlar: alanlar.sort() });

const mesaj = {
  id: ULID,
  ajan: "ada",
  yon: "ajandan",
  tip: "bilgi",
  metin: "x",
  yanit_id: null,
  olusturma: ZAMAN,
  alinma: null,
  okunma: null,
};

describe("temel şemalar", () => {
  it.each<[unknown, boolean]>([
    [ULID, true],
    ["01je7q8m3k9v0t1x2y3z4a5b6c", false],
    ["01JE7Q8M3K9V0T1X2Y3Z4A5B6", false],
    ["01JE7Q8M3K9V0T1X2Y3Z4A5B6I", false],
    [123, false],
    [null, false],
  ])("UlidSema %j -> %s", (veri, ok) => {
    expect(sina(UlidSema, veri).ok).toBe(ok);
  });

  it.each<[unknown, boolean]>([
    [ZAMAN, true],
    ["2026-12-01T10:00:00Z", false],
    ["2026-12-01T10:00:00.0Z", false],
    ["2026-12-01T10:00:00.000000Z", false],
    ["2026-12-01T10:00:00.000+03:00", false],
    ["2026-12-01T10:00:00.000", false],
    ["2026-12-01", false],
    ["2026-13-01T10:00:00.000Z", false],
    [1733047200000, false],
  ])("ZamanSema %j -> %s", (veri, ok) => {
    expect(sina(ZamanSema, veri).ok).toBe(ok);
  });
});

describe("AjanMesajGonderIstekSema", () => {
  it.each<[unknown, Sonuc | ReturnType<typeof red>]>([
    [{ tip: "metin", metin: "x" }, red("tip")],
    [{ tip: "bilgi", metin: "" }, red("metin")],
    [{ tip: "bilgi", metin: "a".repeat(8001) }, red("metin")],
    [{ tip: "bilgi" }, red("metin")],
    [{ tip: "bilgi", metin: "x", yanit_id: "kotu" }, red("yanit_id")],
    [{ tip: "bilgi", metin: "x", istemci_id: "" }, red("istemci_id")],
    [{ tip: "bilgi", metin: "x", istemci_id: "a".repeat(65) }, red("istemci_id")],
    [{}, red("tip", "metin")],
    [null, red("_")],
    [[], red("_")],
    ["metin", red("_")],
  ])("ret %j", (veri, beklenen) => {
    expect(sina(AjanMesajGonderIstekSema, veri)).toEqual(beklenen);
  });

  it("geçerli gövde kabul edilir, bilinmeyen alanlar atılır", () => {
    expect(
      sina(AjanMesajGonderIstekSema, {
        tip: "onay-gerekiyor",
        metin: "a".repeat(8000),
        yanit_id: null,
        istemci_id: "a".repeat(64),
        fazla: 1,
      }),
    ).toEqual({
      ok: true,
      veri: {
        tip: "onay-gerekiyor",
        metin: "a".repeat(8000),
        yanit_id: null,
        istemci_id: "a".repeat(64),
      },
    });
  });
});

describe("AjanGelenSorguSema", () => {
  it("boş ve geçerli sorgu kabul, kötü ULID ret", () => {
    expect(sina(AjanGelenSorguSema, {})).toEqual({ ok: true, veri: {} });
    expect(sina(AjanGelenSorguSema, { yanit_id: ULID }).ok).toBe(true);
    expect(sina(AjanGelenSorguSema, { yanit_id: "x" })).toEqual(red("yanit_id"));
  });
});

describe("AjanAlindiIstekSema", () => {
  it.each<[unknown, Sonuc | ReturnType<typeof red>]>([
    [{ idler: [] }, red("idler")],
    [{ idler: Array(101).fill(ULID) }, red("idler")],
    [{ idler: [ULID, "x"] }, red("idler.1")],
    [{ idler: ["x", "y"] }, red("idler.0", "idler.1")],
    [{ idler: ULID }, red("idler")],
    [{}, red("idler")],
  ])("ret %j", (veri, beklenen) => {
    expect(sina(AjanAlindiIstekSema, veri)).toEqual(beklenen);
  });

  it("1 ve 100 öğe kabul edilir", () => {
    expect(sina(AjanAlindiIstekSema, { idler: [ULID] }).ok).toBe(true);
    expect(sina(AjanAlindiIstekSema, { idler: Array(100).fill(ULID) }).ok).toBe(true);
  });

  it("sınırı aşan dizi kötü öğelerle birlikte yine de reddedilir", () => {
    const s = sina(AjanAlindiIstekSema, { idler: Array(101).fill("x") });
    expect(s.ok).toBe(false);
    if (!s.ok) expect(s.alanlar).toContain("idler");
  });

  it("sınırı aşan dizi öğeleri gezmeden tek sorunla reddedilir (GHSA-mrhx-c7xc-m3w5)", () => {
    const s = AjanAlindiIstekSema.safeParse({ idler: Array(100_000).fill("x") });
    expect(s.success).toBe(false);
    expect(s.error?.issues).toHaveLength(1);
    expect(s.error?.issues[0]?.path).toEqual(["idler"]);
  });
});

describe("MesajlarSorguSema", () => {
  it.each<[unknown, unknown]>([
    [{}, { limit: 50 }],
    [{ limit: "1" }, { limit: 1 }],
    [{ limit: "100" }, { limit: 100 }],
    [
      { ajan: "ada", once: ULID, limit: "7" },
      { ajan: "ada", once: ULID, limit: 7 },
    ],
  ])("kabul %j", (veri, beklenen) => {
    expect(sina(MesajlarSorguSema, veri)).toEqual({ ok: true, veri: beklenen });
  });

  it.each<[unknown, string[]]>([
    [{ limit: "0" }, ["limit"]],
    [{ limit: "101" }, ["limit"]],
    [{ limit: "1.5" }, ["limit"]],
    [{ limit: "abc" }, ["limit"]],
    [{ limit: "" }, ["limit"]],
    [{ ajan: "kimse" }, ["ajan"]],
    [{ once: "x" }, ["once"]],
  ])("ret %j", (veri, alanlar) => {
    expect(sina(MesajlarSorguSema, veri)).toEqual(red(...alanlar));
  });
});

describe("KullaniciMesajGonderIstekSema", () => {
  const temel = { ajan: "ada", tip: "metin", metin: "selam", istemci_id: "x" };

  it.each<[unknown, string[]]>([
    [{ ...temel, metin: "   " }, ["metin"]],
    [{ ...temel, metin: "" }, ["metin"]],
    [{ ...temel, tip: "onay", metin: "" }, ["yanit_id"]],
    [{ ...temel, tip: "red", yanit_id: null }, ["yanit_id"]],
    [{ ...temel, tip: "bilgi" }, ["tip"]],
    [{ ...temel, ajan: "kimse" }, ["ajan"]],
    [{ ...temel, istemci_id: undefined }, ["istemci_id"]],
    [{ ...temel, istemci_id: "" }, ["istemci_id"]],
    [{ ...temel, yanit_id: "x" }, ["yanit_id"]],
    // metin sınırı aşınca (devam edilebilir sorun) üst düzey kural da çalışır:
    [{ ...temel, tip: "onay", metin: "a".repeat(8001) }, ["metin", "yanit_id"]],
    // tip hatası (devam edilemez) üst düzey kuralı durdurur:
    [{ ...temel, tip: "onay", metin: 5 }, ["metin"]],
    [{}, ["ajan", "tip", "metin", "istemci_id"]],
  ])("ret %j", (veri, alanlar) => {
    expect(sina(KullaniciMesajGonderIstekSema, veri)).toEqual(red(...alanlar));
  });

  it.each<[unknown]>([
    [temel],
    [{ ...temel, tip: "onay", metin: "", yanit_id: ULID }],
    [{ ...temel, tip: "red", metin: "neden", yanit_id: ULID }],
    [{ ...temel, metin: "a".repeat(8000) }],
  ])("kabul %j", (veri) => {
    expect(sina(KullaniciMesajGonderIstekSema, veri).ok).toBe(true);
  });
});

describe("diğer istek şemaları", () => {
  it("OkunduIstekSema", () => {
    expect(sina(OkunduIstekSema, { son_id: ULID }).ok).toBe(true);
    expect(sina(OkunduIstekSema, { ajan: "mira", son_id: ULID }).ok).toBe(true);
    expect(sina(OkunduIstekSema, {})).toEqual(red("son_id"));
    expect(sina(OkunduIstekSema, { ajan: "x", son_id: "y" })).toEqual(red("ajan", "son_id"));
  });

  it("CihazKayitIstekSema", () => {
    expect(sina(CihazKayitIstekSema, { fcm_belirteci: "a".repeat(4096) }).ok).toBe(true);
    expect(sina(CihazKayitIstekSema, { fcm_belirteci: "a".repeat(4097) })).toEqual(
      red("fcm_belirteci"),
    );
    expect(sina(CihazKayitIstekSema, { fcm_belirteci: "" })).toEqual(red("fcm_belirteci"));
  });
});

describe("yanıt şemaları (mobil doğrulama)", () => {
  it("MesajSema: karar alanı isteğe bağlı ve null olabilir", () => {
    expect(sina(MesajSema, mesaj).ok).toBe(true);
    expect(sina(MesajSema, { ...mesaj, karar: null }).ok).toBe(true);
    expect(
      sina(MesajSema, {
        ...mesaj,
        tip: "onay-gerekiyor",
        karar: { tip: "onay", mesaj_id: ULID, olusturma: ZAMAN },
      }).ok,
    ).toBe(true);
    expect(sina(MesajSema, { ...mesaj, tip: "metin", yon: "kullanicidan" }).ok).toBe(true);
    expect(sina(MesajSema, { ...mesaj, tip: "yok" })).toEqual(red("tip"));
    expect(sina(MesajSema, { ...mesaj, karar: { tip: "belki" } })).toEqual(
      red("karar.tip", "karar.mesaj_id", "karar.olusturma"),
    );
  });

  it("HataYanitSema: alanlar dize sözlüğüdür", () => {
    const hata = { kod: "gecersiz_istek", mesaj: "m" };
    expect(sina(HataYanitSema, { hata }).ok).toBe(true);
    expect(sina(HataYanitSema, { hata: { ...hata, alanlar: { metin: "çok uzun" } } }).ok).toBe(
      true,
    );
    expect(sina(HataYanitSema, { hata: { ...hata, alanlar: { metin: 1 } } })).toEqual(
      red("hata.alanlar.metin"),
    );
    expect(sina(HataYanitSema, { hata: { ...hata, kod: "bilinmiyor" } })).toEqual(red("hata.kod"));
  });

  it("OzetYanitSema: bekleyen kısmi olabilir, bilinmeyen ajan reddedilir", () => {
    expect(sina(OzetYanitSema, { bekleyen: {}, toplam: 0 }).ok).toBe(true);
    expect(sina(OzetYanitSema, { bekleyen: { ada: 2 }, toplam: 2 })).toEqual({
      ok: true,
      veri: { bekleyen: { ada: 2 }, toplam: 2 },
    });
    expect(sina(OzetYanitSema, { bekleyen: { ada: -1 }, toplam: 0 })).toEqual(red("bekleyen.ada"));
    expect(sina(OzetYanitSema, { bekleyen: { kimse: 1 }, toplam: 1 }).ok).toBe(false);
  });

  it("PushVeriSema", () => {
    expect(sina(PushVeriSema, { tur: "yeni_mesaj", ajan: "ada", mesaj_id: ULID }).ok).toBe(true);
    expect(sina(PushVeriSema, { tur: "durum_degisti", ajan: "ada" }).ok).toBe(true);
    expect(sina(PushVeriSema, { tur: "yeni_mesaj", ajan: "ada" })).toEqual(red("mesaj_id"));
    expect(sina(PushVeriSema, { tur: "baska" })).toEqual(red("tur"));
    expect(sina(PushVeriSema, {})).toEqual(red("tur"));
  });
});
