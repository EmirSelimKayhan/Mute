import type { KullaniciMesajGonderIstek } from "@mute/ortak";
import { describe, expect, it } from "vitest";
import {
  AgHatasi,
  ApiHatasi,
  hataMesaji,
  httpApi,
  kapaliApi,
  tekrarliGonder,
  YapilandirmaHatasi,
} from "./api";
import { idYap, mesajYap } from "./test-yardimci";

type Kayit = { url: string; yontem: string; yetki: string | null; govde: unknown };

/** Sırayla verilen yanıtları döndüren sahte fetch; her çağrıyı kaydeder. */
function sahteFetch(yanitlar: Array<Response | Error>) {
  const kayitlar: Kayit[] = [];
  const fetchFn = async (url: string, init?: RequestInit) => {
    const basliklar = new Headers(init?.headers);
    kayitlar.push({
      url,
      yontem: init?.method ?? "GET",
      yetki: basliklar.get("Authorization"),
      govde: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const siradaki = yanitlar.shift();
    if (!siradaki) throw new Error("beklenmeyen istek");
    if (siradaki instanceof Error) throw siradaki;
    return siradaki;
  };
  return { fetchFn, kayitlar };
}

const json = (durum: number, govde: unknown) =>
  new Response(JSON.stringify(govde), {
    status: durum,
    headers: { "Content-Type": "application/json" },
  });

const tokenlar = () => {
  const cagrilar: boolean[] = [];
  const tokenAl = async (zorla: boolean) => {
    cagrilar.push(zorla);
    return zorla ? "yeni-token" : "eski-token";
  };
  return { tokenAl, cagrilar };
};

describe("httpApi", () => {
  it("sohbetleri Bearer token ile /v1/sohbetler'den çeker", async () => {
    const { fetchFn, kayitlar } = sahteFetch([json(200, { sohbetler: [], toplam_okunmamis: 0 })]);
    const api = httpApi({ adres: "https://ornek.dev/", tokenAl: tokenlar().tokenAl, fetchFn });
    expect(await api.sohbetler()).toEqual({ sohbetler: [], toplam_okunmamis: 0 });
    expect(kayitlar[0]).toMatchObject({
      url: "https://ornek.dev/v1/sohbetler",
      yetki: "Bearer eski-token",
    });
  });

  it("mesajlar sorgusuna ajan, once ve limit parametrelerini ekler", async () => {
    const { fetchFn, kayitlar } = sahteFetch([json(200, { mesajlar: [], devami: false })]);
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: tokenlar().tokenAl, fetchFn });
    await api.mesajlar({ ajan: "ada", once: idYap(5), limit: 20 });
    expect(kayitlar[0]?.url).toBe(
      `https://ornek.dev/v1/mesajlar?ajan=ada&once=${idYap(5)}&limit=20`,
    );
  });

  it("401 alınca token'ı zorla yenileyip bir kez tekrar dener", async () => {
    const { fetchFn, kayitlar } = sahteFetch([
      json(401, { hata: { kod: "kimlik_yok", mesaj: "süre doldu" } }),
      json(200, { sohbetler: [], toplam_okunmamis: 0 }),
    ]);
    const t = tokenlar();
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: t.tokenAl, fetchFn });
    await api.sohbetler();
    expect(t.cagrilar).toEqual([false, true]);
    expect(kayitlar[1]?.yetki).toBe("Bearer yeni-token");
  });

  it("sözleşmedeki hata gövdesini ApiHatasi olarak fırlatır", async () => {
    const { fetchFn } = sahteFetch([
      json(409, { hata: { kod: "karar_zaten_verildi", mesaj: "zaten" } }),
    ]);
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: tokenlar().tokenAl, fetchFn });
    const istek: KullaniciMesajGonderIstek = {
      ajan: "ada",
      tip: "onay",
      metin: "",
      yanit_id: idYap(1),
      istemci_id: "x",
    };
    await expect(api.gonder(istek)).rejects.toMatchObject({
      durum: 409,
      kod: "karar_zaten_verildi",
    });
  });

  it("şemaya uymayan yanıtı sözleşme hatası sayar", async () => {
    const { fetchFn } = sahteFetch([json(200, { sohbetler: "yanlış" })]);
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: tokenlar().tokenAl, fetchFn });
    await expect(api.sohbetler()).rejects.toBeInstanceOf(ApiHatasi);
  });

  it("fetch'in fırlattığı hatayı AgHatasi'na çevirir", async () => {
    const { fetchFn } = sahteFetch([new TypeError("Network request failed")]);
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: tokenlar().tokenAl, fetchFn });
    await expect(api.sohbetler()).rejects.toBeInstanceOf(AgHatasi);
  });

  it("cihaz silmede 204 boş gövdeyi kabul eder", async () => {
    const { fetchFn, kayitlar } = sahteFetch([new Response(null, { status: 204 })]);
    const api = httpApi({ adres: "https://ornek.dev", tokenAl: tokenlar().tokenAl, fetchFn });
    await api.cihazSil(idYap(9));
    expect(kayitlar[0]).toMatchObject({
      yontem: "DELETE",
      url: `https://ornek.dev/v1/cihazlar/${idYap(9)}`,
    });
  });
});

describe("tekrarliGonder", () => {
  const istek: KullaniciMesajGonderIstek = {
    ajan: "ada",
    tip: "metin",
    metin: "selam",
    istemci_id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6C",
  };
  const bekleme = async () => {};

  it("ağ hatasında aynı istemci_id ile tekrar dener", async () => {
    const gorulen: string[] = [];
    let deneme = 0;
    const mesaj = mesajYap({ id: idYap(1), yon: "kullanicidan", tip: "metin" });
    const gonder = async (i: KullaniciMesajGonderIstek) => {
      gorulen.push(i.istemci_id);
      deneme++;
      if (deneme < 3) throw new AgHatasi("koptu");
      return mesaj;
    };
    expect(await tekrarliGonder(gonder, istek, { bekle: bekleme })).toBe(mesaj);
    expect(gorulen).toEqual([istek.istemci_id, istek.istemci_id, istek.istemci_id]);
  });

  it("5xx hatasında da tekrar dener", async () => {
    let deneme = 0;
    const gonder = async () => {
      deneme++;
      if (deneme === 1) throw new ApiHatasi(503, "sunucu_hatasi", "meşgul");
      return mesajYap({ id: idYap(1) });
    };
    await tekrarliGonder(gonder, istek, { bekle: bekleme });
    expect(deneme).toBe(2);
  });

  it("4xx hatasında tekrar denemeden fırlatır", async () => {
    let deneme = 0;
    const gonder = async () => {
      deneme++;
      throw new ApiHatasi(400, "gecersiz_istek", "kötü");
    };
    await expect(tekrarliGonder(gonder, istek, { bekle: bekleme })).rejects.toBeInstanceOf(
      ApiHatasi,
    );
    expect(deneme).toBe(1);
  });

  it("deneme hakkı bitince son hatayı fırlatır", async () => {
    const gonder = async () => {
      throw new AgHatasi("koptu");
    };
    await expect(
      tekrarliGonder(gonder, istek, { bekle: bekleme, deneme: 2 }),
    ).rejects.toBeInstanceOf(AgHatasi);
  });
});

describe("hataMesaji", () => {
  it("ağ hatası için bağlantıyı kontrol etmesini söyler", () => {
    expect(hataMesaji(new AgHatasi("x"))).toMatch(/bağlantı/i);
  });

  it("karar zaten verildiyse bunu açıkça söyler", () => {
    expect(hataMesaji(new ApiHatasi(409, "karar_zaten_verildi", "x"))).toMatch(/zaten/i);
  });

  it("yetki yoksa hesabın izinli olmadığını söyler", () => {
    expect(hataMesaji(new ApiHatasi(403, "yetki_yok", "x"))).toMatch(/hesap/i);
  });

  it("geçersiz istekte sunucunun ham (İngilizce, zod) metnini göstermez, Türkçe genel metne düşer", () => {
    const ham = "limit: Too big: expected number to be <=100";
    const m = hataMesaji(new ApiHatasi(400, "gecersiz_istek", ham, { limit: "Too big" }));
    expect(m).not.toContain("Too big");
    expect(m).toMatch(/kabul etmedi/i);
  });

  it("geçersiz istekte metin alanı sorunluysa kullanıcıya mesaj kurallarını söyler", () => {
    const ham = "metin: Too big: expected string to have <=8000 characters";
    const m = hataMesaji(new ApiHatasi(400, "gecersiz_istek", ham, { metin: "Too big" }));
    expect(m).not.toContain("Too big");
    expect(m).toMatch(/8000/);
  });

  it("geçersiz istekte alan bilgisi yoksa da Türkçe genel metin döner", () => {
    expect(hataMesaji(new ApiHatasi(400, "gecersiz_istek", ""))).toMatch(/kabul etmedi/i);
  });
});

describe("kapaliApi", () => {
  const MESAJ = "Bu derlemede sunucu adresi tanımlı değil.";

  it("her çağrıyı yapılandırma hatasıyla reddeder, sahte veri döndürmez (kapalı-hata)", async () => {
    const api = kapaliApi(MESAJ);
    const cagrilar: Array<() => Promise<unknown>> = [
      () => api.sohbetler(),
      () => api.mesajlar({ ajan: "ada" }),
      () => api.gonder({ ajan: "ada", metin: "x", istemci_id: "a" } as KullaniciMesajGonderIstek),
      () => api.okundu({ son_id: idYap(1) }),
      () => api.cihazKaydet("b"),
      () => api.cihazSil("c"),
    ];
    for (const c of cagrilar) {
      await expect(c()).rejects.toBeInstanceOf(YapilandirmaHatasi);
    }
  });

  it("hata mesajı ekranda olduğu gibi gösterilir", async () => {
    const hata = await kapaliApi(MESAJ)
      .sohbetler()
      .catch((e: unknown) => e);
    expect(hataMesaji(hata)).toBe(MESAJ);
  });
});
