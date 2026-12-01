import { AJAN_MESAJ_TIPLERI } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import { DOKUNMA_ASGARI, kontrastOrani, RENKLER, tipGorunumu } from "./tema";

describe("kontrastOrani", () => {
  it("siyah-beyaz 21:1", () => {
    expect(kontrastOrani("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });
});

describe("RENKLER (WCAG AA)", () => {
  for (const mod of ["acik", "koyu"] as const) {
    const r = RENKLER[mod];
    const ciftler: Array<[string, string, string, number]> = [
      ["metin/zemin", r.metin, r.zemin, 4.5],
      ["ikincilMetin/zemin", r.ikincilMetin, r.zemin, 4.5],
      ["metin/yuzey", r.metin, r.yuzey, 4.5],
      ["ikincilMetin/yuzey", r.ikincilMetin, r.yuzey, 4.5],
      ["kullaniciMetin/kullaniciBalon", r.kullaniciMetin, r.kullaniciBalon, 4.5],
      ["kodMetin/kodZemin", r.kodMetin, r.kodZemin, 4.5],
      ["baglanti/yuzey", r.baglanti, r.yuzey, 4.5],
      ["onayMetin/onay", r.onayMetin, r.onay, 4.5],
      ["redMetin/red", r.redMetin, r.red, 4.5],
      ["rozetMetin/rozet", r.rozetMetin, r.rozet, 4.5],
      ["bekleyenMetin/bekleyenZemin", r.bekleyenMetin, r.bekleyenZemin, 4.5],
    ];
    for (const [ad, on, arka, esik] of ciftler) {
      it(`${mod}: ${ad} >= ${esik}`, () => {
        expect(kontrastOrani(on, arka)).toBeGreaterThanOrEqual(esik);
      });
    }
    for (const tip of AJAN_MESAJ_TIPLERI) {
      it(`${mod}: ${tip} etiketi yüzey üzerinde okunur`, () => {
        expect(kontrastOrani(tipGorunumu(tip, mod).renk, r.yuzey)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe("tipGorunumu", () => {
  it("her ajan mesaj tipinin renk dışında bir etiketi de vardır", () => {
    for (const tip of AJAN_MESAJ_TIPLERI)
      expect(tipGorunumu(tip, "acik").etiket.length).toBeGreaterThan(0);
  });
});

it("dokunma alanı Android asgarisi 48dp", () => {
  expect(DOKUNMA_ASGARI).toBe(48);
});
