import { UlidSema } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import {
  kararDurumu,
  mesajlariBirlestir,
  okunacakSonId,
  sohbetleriSirala,
  teslimDurumu,
} from "./sohbet";
import { idYap, mesajYap, sohbetYap } from "./test-yardimci";

describe("idYap (test yardımcısı)", () => {
  it("şemaya uyan ve sıralı kimlik üretir", () => {
    expect(UlidSema.safeParse(idYap(1)).success).toBe(true);
    expect(idYap(2) > idYap(1)).toBe(true);
  });
});

describe("sohbetleriSirala", () => {
  it("Şef'i sunucu sırasından bağımsız olarak en üste sabitler (kabul kriteri 9)", () => {
    const sirali = sohbetleriSirala([
      sohbetYap({ ajan: "ada" }),
      sohbetYap({ ajan: "mira" }),
      sohbetYap({ ajan: "sef" }),
    ]);
    expect(sirali.map((s) => s.ajan)).toEqual(["sef", "ada", "mira"]);
  });

  it("diğer sohbetlerin sunucu sırasını korur", () => {
    const sirali = sohbetleriSirala([
      sohbetYap({ ajan: "sef" }),
      sohbetYap({ ajan: "murphy" }),
      sohbetYap({ ajan: "atlas" }),
    ]);
    expect(sirali.map((s) => s.ajan)).toEqual(["sef", "murphy", "atlas"]);
  });
});

describe("teslimDurumu", () => {
  it("alınmamış kullanıcı mesajı bekliyor", () => {
    expect(teslimDurumu(mesajYap({ id: idYap(1), yon: "kullanicidan", tip: "metin" }))).toBe(
      "bekliyor",
    );
  });

  it("alınmış kullanıcı mesajı alındı", () => {
    const m = mesajYap({
      id: idYap(1),
      yon: "kullanicidan",
      tip: "metin",
      alinma: "2026-12-01T10:01:00.000Z",
    });
    expect(teslimDurumu(m)).toBe("alindi");
  });

  it("ajan mesajında teslim durumu yoktur", () => {
    expect(teslimDurumu(mesajYap({ id: idYap(1) }))).toBeNull();
  });
});

describe("kararDurumu", () => {
  const istek = mesajYap({ id: idYap(1), tip: "onay-gerekiyor", karar: null });

  it("kararsız onay isteği açıktır", () => {
    expect(kararDurumu(istek)).toEqual({ tur: "acik" });
  });

  it("verilmiş karar kilitlenir ve tipi gösterilir", () => {
    const kararli = {
      ...istek,
      karar: { tip: "red" as const, mesaj_id: idYap(2), olusturma: "2026-12-01T10:02:00.000Z" },
    };
    expect(kararDurumu(kararli)).toEqual({ tur: "verildi", karar: "red" });
  });

  it("yerelde gönderilmekte olan karar da düğmeleri kilitler", () => {
    expect(kararDurumu(istek, "onay")).toEqual({ tur: "gonderiliyor", karar: "onay" });
  });

  it("onay isteği olmayan mesajda karar yoktur", () => {
    expect(kararDurumu(mesajYap({ id: idYap(1), tip: "soru" }))).toBeNull();
  });
});

describe("okunacakSonId", () => {
  it("okunmamış ajan mesajı varsa en yeni mesajın kimliğini döndürür", () => {
    const mesajlar = [
      mesajYap({ id: idYap(3), yon: "kullanicidan", tip: "metin" }),
      mesajYap({ id: idYap(2) }),
      mesajYap({ id: idYap(1), okunma: "2026-12-01T10:00:00.000Z" }),
    ];
    expect(okunacakSonId(mesajlar)).toBe(idYap(3));
  });

  it("bütün ajan mesajları okunmuşsa null döndürür", () => {
    const mesajlar = [
      mesajYap({ id: idYap(2), yon: "kullanicidan", tip: "metin" }),
      mesajYap({ id: idYap(1), okunma: "2026-12-01T10:00:00.000Z" }),
    ];
    expect(okunacakSonId(mesajlar)).toBeNull();
  });
});

describe("mesajlariBirlestir", () => {
  it("aynı kimlikte yeni sürümü tutar ve yeniden eskiye sıralar", () => {
    const eski = [mesajYap({ id: idYap(1), alinma: null, yon: "kullanicidan", tip: "metin" })];
    const yeni = [
      mesajYap({ id: idYap(2) }),
      mesajYap({
        id: idYap(1),
        yon: "kullanicidan",
        tip: "metin",
        alinma: "2026-12-01T10:05:00.000Z",
      }),
    ];
    const sonuc = mesajlariBirlestir(eski, yeni);
    expect(sonuc.map((m) => m.id)).toEqual([idYap(2), idYap(1)]);
    expect(sonuc[1]?.alinma).toBe("2026-12-01T10:05:00.000Z");
  });
});
