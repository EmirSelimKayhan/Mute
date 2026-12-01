import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { ajanAnahtariEkle, firebaseTokeni, istek, uygulamaKur, YONETIM } from "./yardimci";

const uygulama = uygulamaKur();
let ada: string;
let kullanici: string;

beforeEach(async () => {
  ada = await ajanAnahtariEkle("ada");
  kullanici = await firebaseTokeni();
});

const kullaniciYazar = (govde: Record<string, unknown>) =>
  istek(uygulama, "/mesajlar", {
    token: kullanici,
    govde: { ajan: "ada", tip: "metin", ...govde },
  });

describe("POST /ajan/mesajlar", () => {
  it("mesajı kaydeder ve sözleşmedeki biçimde 201 döner", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "tamamlandi", metin: "Mimari onaylandı." },
    });
    expect(y.durum).toBe(201);
    expect(y.govde.mesaj).toMatchObject({
      ajan: "ada",
      yon: "ajandan",
      tip: "tamamlandi",
      metin: "Mimari onaylandı.",
      yanit_id: null,
      alinma: null,
      okunma: null,
    });
    expect(y.govde.mesaj).not.toHaveProperty("karar");
    expect(y.govde.mesaj.olusturma).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it("onay-gerekiyor mesajında karar null olarak bulunur", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "onay-gerekiyor", metin: "Onaylıyor musun?" },
    });
    expect(y.govde.mesaj.karar).toBeNull();
  });

  it("aynı istemci_id ile tekrar 200 ve aynı mesaj, yeni kayıt yok", async () => {
    const govde = { tip: "bilgi", metin: "x", istemci_id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6C" };
    const ilk = await istek(uygulama, "/ajan/mesajlar", { token: ada, govde });
    const ikinci = await istek(uygulama, "/ajan/mesajlar", { token: ada, govde });
    expect(ikinci.durum).toBe(200);
    expect(ikinci.govde.mesaj.id).toBe(ilk.govde.mesaj.id);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM mesajlar").first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it("aynı istemci_id farklı ajanlarda çakışmaz", async () => {
    const mira = await ajanAnahtariEkle("mira");
    const govde = { tip: "bilgi", metin: "x", istemci_id: "ortak" };
    expect((await istek(uygulama, "/ajan/mesajlar", { token: ada, govde })).durum).toBe(201);
    expect((await istek(uygulama, "/ajan/mesajlar", { token: mira, govde })).durum).toBe(201);
  });

  it.each([
    [{ tip: "metin", metin: "x" }, "tip"],
    [{ tip: "bilgi", metin: "" }, "metin"],
    [{ tip: "bilgi", metin: "a".repeat(8001) }, "metin"],
    [{ tip: "bilgi" }, "metin"],
    [{ tip: "bilgi", metin: "x", yanit_id: "kotu" }, "yanit_id"],
  ])("şemaya uymayan gövde 400 ve alan bilgisi: %j", async (govde, alan) => {
    const y = await istek(uygulama, "/ajan/mesajlar", { token: ada, govde });
    expect(y.durum).toBe(400);
    expect(y.govde.hata.kod).toBe("gecersiz_istek");
    expect(y.govde.hata.alanlar).toHaveProperty(alan);
  });

  it("8000 karakter sınırda kabul edilir", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "ş".repeat(8000) },
    });
    expect(y.durum).toBe(201);
  });

  it("bozuk JSON 400", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", { token: ada, hamGovde: "{bozuk" });
    expect(y.durum).toBe(400);
    expect(y.govde.hata.kod).toBe("gecersiz_istek");
  });

  it("64 KB üstü gövde 400", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      hamGovde: JSON.stringify({ tip: "bilgi", metin: "x", dolgu: "a".repeat(70_000) }),
    });
    expect(y.durum).toBe(400);
  });

  it("yanit_id aynı sohbetteki kullanıcı mesajını göstermeli", async () => {
    const k = await kullaniciYazar({ metin: "soru", istemci_id: "k1" });
    const dogru = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "cevap", yanit_id: k.govde.mesaj.id },
    });
    expect(dogru.durum).toBe(201);
    expect(dogru.govde.mesaj.yanit_id).toBe(k.govde.mesaj.id);

    const baska = await istek(uygulama, "/mesajlar", {
      token: kullanici,
      govde: { ajan: "mira", tip: "metin", metin: "x", istemci_id: "k2" },
    });
    const yanlis = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "cevap", yanit_id: baska.govde.mesaj.id },
    });
    expect(yanlis.durum).toBe(400);
  });
});

describe("kuyruk: GET /ajan/gelen ve POST /ajan/gelen/alindi", () => {
  it("bekleyenleri eskiden yeniye döndürür, durumu değiştirmez", async () => {
    const a = await kullaniciYazar({ metin: "bir", istemci_id: "1" });
    const b = await kullaniciYazar({ metin: "iki", istemci_id: "2" });
    const y1 = await istek(uygulama, "/ajan/gelen", { token: ada });
    expect(y1.govde.mesajlar.map((m: { id: string }) => m.id)).toEqual([
      a.govde.mesaj.id,
      b.govde.mesaj.id,
    ]);
    const y2 = await istek(uygulama, "/ajan/gelen", { token: ada });
    expect(y2.govde.mesajlar).toHaveLength(2);
  });

  it("başka ajanın kuyruğunu göstermez", async () => {
    await kullaniciYazar({ metin: "ada'ya", istemci_id: "1" });
    const mira = await ajanAnahtariEkle("mira");
    const y = await istek(uygulama, "/ajan/gelen", { token: mira });
    expect(y.govde.mesajlar).toEqual([]);
  });

  it("alindi işaretler; başka sohbetin veya zaten alınmış kimlikler atlanır", async () => {
    const a = await kullaniciYazar({ metin: "bir", istemci_id: "1" });
    const m = await istek(uygulama, "/mesajlar", {
      token: kullanici,
      govde: { ajan: "mira", tip: "metin", metin: "x", istemci_id: "2" },
    });
    const idler = [a.govde.mesaj.id, m.govde.mesaj.id];
    const y = await istek(uygulama, "/ajan/gelen/alindi", { token: ada, govde: { idler } });
    expect(y.govde).toEqual({ guncellenen: 1 });
    const tekrar = await istek(uygulama, "/ajan/gelen/alindi", { token: ada, govde: { idler } });
    expect(tekrar.govde).toEqual({ guncellenen: 0 });
    expect((await istek(uygulama, "/ajan/gelen", { token: ada })).govde.mesajlar).toEqual([]);

    const sayfa = await istek(uygulama, "/mesajlar?ajan=ada", { token: kullanici });
    expect(sayfa.govde.mesajlar[0].alinma).not.toBeNull();
  });

  it("100 kimlik kabul edilir (D1 parametre sınırına takılmaz), 101 reddedilir", async () => {
    const yuz = Array.from(
      { length: 100 },
      (_, i) => `01JE7Q8M3K9V0T1X2Y3Z4A${String(i).padStart(4, "0")}`,
    );
    expect(
      (await istek(uygulama, "/ajan/gelen/alindi", { token: ada, govde: { idler: yuz } })).durum,
    ).toBe(200);
    const yuzbir = [...yuz, "01JE7Q8M3K9V0T1X2Y3Z4B0000"];
    expect(
      (await istek(uygulama, "/ajan/gelen/alindi", { token: ada, govde: { idler: yuzbir } })).durum,
    ).toBe(400);
  });

  it("yanit_id süzgeci yalnızca o mesaja cevapları döndürür", async () => {
    const soru = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "onay-gerekiyor", metin: "Onay?" },
    });
    await kullaniciYazar({ metin: "alakasız", istemci_id: "1" });
    const karar = await kullaniciYazar({
      tip: "onay",
      metin: "",
      yanit_id: soru.govde.mesaj.id,
      istemci_id: "2",
    });
    const y = await istek(uygulama, `/ajan/gelen?yanit_id=${soru.govde.mesaj.id}`, { token: ada });
    expect(y.govde.mesajlar.map((m: { id: string }) => m.id)).toEqual([karar.govde.mesaj.id]);
  });
});

describe("GET /ajan/ozet", () => {
  it("sef sekiz ajanın bekleyen sayısını görür", async () => {
    await kullaniciYazar({ metin: "1", istemci_id: "1" });
    await kullaniciYazar({ metin: "2", istemci_id: "2" });
    const sef = await ajanAnahtariEkle("sef");
    const y = await istek(uygulama, "/ajan/ozet", { token: sef });
    expect(y.durum).toBe(200);
    expect(y.govde.toplam).toBe(2);
    expect(y.govde.bekleyen).toEqual({
      sef: 0,
      saul: 0,
      ada: 2,
      mira: 0,
      atlas: 0,
      murphy: 0,
      kerberos: 0,
      bulut: 0,
    });
  });

  it("yönetim anahtarı da görebilir", async () => {
    expect((await istek(uygulama, "/ajan/ozet", { token: YONETIM })).durum).toBe(200);
  });

  it("sef olmayan ajan 403", async () => {
    const y = await istek(uygulama, "/ajan/ozet", { token: ada });
    expect(y.durum).toBe(403);
    expect(y.govde.hata.kod).toBe("yetki_yok");
  });
});
