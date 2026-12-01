import { describe, expect, it } from "vitest";
import { sahteApi } from "./sahte-api";
import { mesajiBulanaKadarYukle } from "./vurgu";

describe("mesajiBulanaKadarYukle", () => {
  it("hedef mesaj ilk sayfada değilse eskiye doğru sayfalayıp bulur", async () => {
    const api = sahteApi();
    const hepsi = (await api.mesajlar({ limit: 100 })).mesajlar;
    const hedef = hepsi[hepsi.length - 1];
    if (!hedef) throw new Error("örnek veri boş");
    const sonuc = await mesajiBulanaKadarYukle(api, {}, hedef.id, { limit: 2 });
    expect(sonuc.bulundu).toBe(true);
    expect(sonuc.mesajlar.some((m) => m.id === hedef.id)).toBe(true);
  });

  it("mesaj hiç yoksa sayfa bitince bulunamadı der", async () => {
    const api = sahteApi();
    const sonuc = await mesajiBulanaKadarYukle(api, { ajan: "ada" }, "01JE00000000000000000ZZZZZ", {
      limit: 2,
    });
    expect(sonuc.bulundu).toBe(false);
    expect(sonuc.devami).toBe(false);
  });

  it("en fazla verilen sayfa sayısı kadar yükler", async () => {
    let cagri = 0;
    const api = sahteApi();
    const sayan = {
      ...api,
      mesajlar: async (s: Parameters<typeof api.mesajlar>[0]) => {
        cagri++;
        return api.mesajlar(s);
      },
    };
    await mesajiBulanaKadarYukle(sayan, {}, "01JE00000000000000000ZZZZZ", {
      limit: 1,
      azamiSayfa: 3,
    });
    expect(cagri).toBe(3);
  });
});
