import { BILDIRIM_KANALLARI } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import { bildirimdenYol, kanalTanimlari, onPlanVerisi, sohbetYolu } from "./bildirim";
import { idYap } from "./test-yardimci";

describe("kanalTanimlari", () => {
  it("sözleşmedeki üç kanalı aynı kimliklerle tanımlar", () => {
    expect(kanalTanimlari().map((k) => k.id)).toEqual([...BILDIRIM_KANALLARI]);
  });

  it("sessiz kanal düşük önemli ve sessizdir (kabul kriteri 8)", () => {
    const sessiz = kanalTanimlari().find((k) => k.id === "sessiz");
    expect(sessiz).toMatchObject({ onem: "dusuk", ses: false, titresim: false });
  });

  it("önemli kanal yüksek önemli ve seslidir", () => {
    const onemli = kanalTanimlari().find((k) => k.id === "onemli");
    expect(onemli).toMatchObject({ onem: "yuksek", ses: true });
  });

  it("kilit ekranında hiçbir kanal mesaj içeriğini göstermez (G4)", () => {
    for (const k of kanalTanimlari()) expect(k.kilitEkrani, k.id).toBe("ozel");
  });
});

describe("sohbetYolu", () => {
  it("mesaj verilirse sorgu parametresi ekler", () => {
    expect(sohbetYolu("ada", idYap(1))).toBe(`/sohbet/ada?mesaj=${idYap(1)}`);
  });

  it("mesaj yoksa yalnızca sohbet yolunu verir", () => {
    expect(sohbetYolu("tumu")).toBe("/sohbet/tumu");
  });
});

describe("bildirimdenYol", () => {
  it("yeni_mesaj verisinden ilgili sohbete ve mesaja gider (kabul kriteri 2)", () => {
    expect(bildirimdenYol({ tur: "yeni_mesaj", ajan: "ada", mesaj_id: idYap(3) })).toBe(
      `/sohbet/ada?mesaj=${idYap(3)}`,
    );
  });

  it("bozuk veride null döner, uygulama çökmez", () => {
    expect(bildirimdenYol({ tur: "yeni_mesaj", ajan: "yok" })).toBeNull();
    expect(bildirimdenYol(undefined)).toBeNull();
  });
});

describe("onPlanVerisi", () => {
  it("yeni_mesaj ve durum_degisti için yenilenecek ajanı döndürür", () => {
    expect(onPlanVerisi({ tur: "yeni_mesaj", ajan: "ada", mesaj_id: idYap(1) })).toEqual({
      ajan: "ada",
    });
    expect(onPlanVerisi({ tur: "durum_degisti", ajan: "sef" })).toEqual({ ajan: "sef" });
  });

  it("tanınmayan veride null döner", () => {
    expect(onPlanVerisi({ tur: "baska" })).toBeNull();
  });
});
