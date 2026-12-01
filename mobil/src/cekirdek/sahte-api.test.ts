import { AJANLAR, MesajSema, SohbetlerYanitSema } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import { ApiHatasi } from "./api";
import { sahteApi } from "./sahte-api";

const sabitSaat = () => {
  let an = Date.parse("2026-12-01T10:00:00.000Z");
  return () => {
    an += 1000;
    return an;
  };
};

describe("sahteApi", () => {
  it("sekiz sohbetin hepsini şemaya uygun döndürür", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const yanit = await api.sohbetler();
    expect(SohbetlerYanitSema.safeParse(yanit).success).toBe(true);
    expect(yanit.sohbetler.map((s) => s.ajan).sort()).toEqual([...AJANLAR].sort());
  });

  it("örnek veride her ajan mesaj tipinden en az biri bulunur", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const { mesajlar } = await api.mesajlar({ limit: 100 });
    const tipler = new Set(mesajlar.map((m) => m.tip));
    for (const t of ["bilgi", "ilerleme", "tamamlandi", "soru", "onay-gerekiyor", "hata"]) {
      expect(tipler.has(t as never)).toBe(true);
    }
    for (const m of mesajlar) expect(MesajSema.safeParse(m).success).toBe(true);
  });

  it("mesajları yeniden eskiye sayfalar, once imleciyle devam eder", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const ilk = await api.mesajlar({ limit: 2 });
    expect(ilk.mesajlar).toHaveLength(2);
    expect(ilk.devami).toBe(true);
    const ikinci = await api.mesajlar({ limit: 2, once: ilk.mesajlar[1]?.id });
    expect((ikinci.mesajlar[0]?.id ?? "~") < (ilk.mesajlar[1]?.id ?? "")).toBe(true);
  });

  it("aynı istemci_id ile ikinci gönderim yeni kayıt oluşturmaz", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const istek = { ajan: "ada" as const, tip: "metin" as const, metin: "selam", istemci_id: "k1" };
    const a = await api.gonder(istek);
    const b = await api.gonder(istek);
    expect(b.id).toBe(a.id);
    expect(a.alinma).toBeNull();
  });

  it("karar verilen onay isteğinin karar alanını doldurur, ikinci karara 409 döner", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const { mesajlar } = await api.mesajlar({ limit: 100 });
    const istek = mesajlar.find((m) => m.tip === "onay-gerekiyor" && m.karar === null);
    if (!istek) throw new Error("örnek veride açık onay isteği yok");
    const karar = await api.gonder({
      ajan: istek.ajan,
      tip: "red",
      metin: "önce maliyet",
      yanit_id: istek.id,
      istemci_id: "k2",
    });
    const sonra = (await api.mesajlar({ ajan: istek.ajan, limit: 100 })).mesajlar.find(
      (m) => m.id === istek.id,
    );
    expect(sonra?.karar).toMatchObject({ tip: "red", mesaj_id: karar.id });
    await expect(
      api.gonder({
        ajan: istek.ajan,
        tip: "onay",
        metin: "",
        yanit_id: istek.id,
        istemci_id: "k3",
      }),
    ).rejects.toMatchObject({ durum: 409, kod: "karar_zaten_verildi" });
  });

  it("geçersiz gövdeyi 400 ile reddeder", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    await expect(
      api.gonder({ ajan: "ada", tip: "metin", metin: "  ", istemci_id: "k4" }),
    ).rejects.toBeInstanceOf(ApiHatasi);
  });

  it("okundu son_id'ye kadarki ajan mesajlarını işaretler ve sayacı düşürür", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const once = (await api.sohbetler()).toplam_okunmamis;
    expect(once).toBeGreaterThan(0);
    const { mesajlar } = await api.mesajlar({ limit: 1 });
    await api.okundu({ son_id: mesajlar[0]?.id ?? "" });
    expect((await api.sohbetler()).toplam_okunmamis).toBe(0);
  });

  it("alindiIsaretle bekleyen kullanıcı mesajlarını alındı yapar (ajan taklidi)", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    const m = await api.gonder({ ajan: "sef", tip: "metin", metin: "plan?", istemci_id: "k5" });
    api.alindiIsaretle("sef");
    const sonra = (await api.mesajlar({ ajan: "sef", limit: 100 })).mesajlar.find(
      (x) => x.id === m.id,
    );
    expect(sonra?.alinma).not.toBeNull();
  });

  it("cihaz kaydı aynı belirteç için aynı kimliği döndürür", async () => {
    const api = sahteApi({ saat: sabitSaat() });
    expect(await api.cihazKaydet("b")).toBe(await api.cihazKaydet("b"));
  });
});
