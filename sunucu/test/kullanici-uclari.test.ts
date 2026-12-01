import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { ajanAnahtariEkle, firebaseTokeni, istek, uygulamaKur } from "./yardimci";

const uygulama = uygulamaKur();
let ada: string;
let mira: string;
let kullanici: string;

beforeEach(async () => {
  ada = await ajanAnahtariEkle("ada");
  mira = await ajanAnahtariEkle("mira");
  kullanici = await firebaseTokeni();
});

const ajanYazar = (token: string, govde: Record<string, unknown>) =>
  istek(uygulama, "/ajan/mesajlar", { token, govde: { tip: "bilgi", metin: "x", ...govde } });
const kullaniciYazar = (govde: Record<string, unknown>) =>
  istek(uygulama, "/mesajlar", {
    token: kullanici,
    govde: { ajan: "ada", tip: "metin", metin: "x", ...govde },
  });

describe("POST /mesajlar ve karar kuralları", () => {
  it("metin mesajı bekliyor durumunda 201 döner", async () => {
    const y = await kullaniciYazar({ metin: "Merhaba", istemci_id: "a" });
    expect(y.durum).toBe(201);
    expect(y.govde.mesaj).toMatchObject({
      ajan: "ada",
      yon: "kullanicidan",
      tip: "metin",
      alinma: null,
    });
  });

  it("istemci_id zorunlu", async () => {
    const y = await istek(uygulama, "/mesajlar", {
      token: kullanici,
      govde: { ajan: "ada", tip: "metin", metin: "x" },
    });
    expect(y.durum).toBe(400);
    expect(y.govde.hata.alanlar).toHaveProperty("istemci_id");
  });

  it("aynı istemci_id tekrarında 200 ve aynı mesaj", async () => {
    const a = await kullaniciYazar({ istemci_id: "a" });
    const b = await kullaniciYazar({ istemci_id: "a" });
    expect(b.durum).toBe(200);
    expect(b.govde.mesaj.id).toBe(a.govde.mesaj.id);
  });

  it("onay verilir, onay isteğinde karar görünür; ikinci karar 409", async () => {
    const soru = await ajanYazar(ada, { tip: "onay-gerekiyor", metin: "Onay?" });
    const onay = await kullaniciYazar({
      tip: "onay",
      metin: "",
      yanit_id: soru.govde.mesaj.id,
      istemci_id: "k1",
    });
    expect(onay.durum).toBe(201);

    const sayfa = await istek(uygulama, "/mesajlar?ajan=ada", { token: kullanici });
    const istekMesaji = sayfa.govde.mesajlar.find(
      (m: { id: string }) => m.id === soru.govde.mesaj.id,
    );
    expect(istekMesaji.karar).toEqual({
      tip: "onay",
      mesaj_id: onay.govde.mesaj.id,
      olusturma: onay.govde.mesaj.olusturma,
    });

    const red = await kullaniciYazar({
      tip: "red",
      metin: "vazgeçtim",
      yanit_id: soru.govde.mesaj.id,
      istemci_id: "k2",
    });
    expect(red.durum).toBe(409);
    expect(red.govde.hata.kod).toBe("karar_zaten_verildi");
  });

  it("aynı kararın tekrar gönderimi (aynı istemci_id) 409 değil 200 döner", async () => {
    const soru = await ajanYazar(ada, { tip: "onay-gerekiyor", metin: "Onay?" });
    const govde = { tip: "red", metin: "", yanit_id: soru.govde.mesaj.id, istemci_id: "k1" };
    await kullaniciYazar(govde);
    expect((await kullaniciYazar(govde)).durum).toBe(200);
  });

  it("karar başka sohbetteki onay isteğine verilemez", async () => {
    const soru = await ajanYazar(mira, { tip: "onay-gerekiyor", metin: "Onay?" });
    const y = await kullaniciYazar({
      tip: "onay",
      metin: "",
      yanit_id: soru.govde.mesaj.id,
      istemci_id: "k",
    });
    expect(y.durum).toBe(400);
    expect(y.govde.hata.alanlar).toHaveProperty("yanit_id");
  });

  it("karar onay-gerekiyor olmayan mesaja verilemez", async () => {
    const soru = await ajanYazar(ada, { tip: "soru", metin: "Hangisi?" });
    const y = await kullaniciYazar({
      tip: "onay",
      metin: "",
      yanit_id: soru.govde.mesaj.id,
      istemci_id: "k",
    });
    expect(y.durum).toBe(400);
  });

  it("var olmayan mesaja karar 400", async () => {
    const y = await kullaniciYazar({
      tip: "red",
      metin: "",
      yanit_id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6C",
      istemci_id: "k",
    });
    expect(y.durum).toBe(400);
  });

  it("onay ve red yanit_id olmadan 400", async () => {
    expect((await kullaniciYazar({ tip: "onay", metin: "", istemci_id: "k" })).durum).toBe(400);
  });

  it("metin tipinde yanit_id aynı sohbetteki ajan mesajı olmalı", async () => {
    const m = await ajanYazar(ada, {});
    expect((await kullaniciYazar({ yanit_id: m.govde.mesaj.id, istemci_id: "1" })).durum).toBe(201);
    const k = await kullaniciYazar({ istemci_id: "2" });
    expect((await kullaniciYazar({ yanit_id: k.govde.mesaj.id, istemci_id: "3" })).durum).toBe(400);
  });

  it("bilinmeyen ajan 400", async () => {
    expect((await kullaniciYazar({ ajan: "yok", istemci_id: "1" })).durum).toBe(400);
  });
});

describe("GET /mesajlar", () => {
  it("yeniden eskiye sayfalar, once imleci ve devami doğru çalışır", async () => {
    const idler: string[] = [];
    for (let i = 0; i < 5; i++)
      idler.push((await ajanYazar(ada, { metin: `m${i}` })).govde.mesaj.id);
    const s1 = await istek(uygulama, "/mesajlar?ajan=ada&limit=2", { token: kullanici });
    expect(s1.govde.mesajlar.map((m: { id: string }) => m.id)).toEqual([idler[4], idler[3]]);
    expect(s1.govde.devami).toBe(true);
    const s3 = await istek(uygulama, `/mesajlar?ajan=ada&limit=2&once=${idler[1]}`, {
      token: kullanici,
    });
    expect(s3.govde.mesajlar.map((m: { id: string }) => m.id)).toEqual([idler[0]]);
    expect(s3.govde.devami).toBe(false);
  });

  it("ajan verilmezse Tümü akışı bütün sohbetleri içerir", async () => {
    await ajanYazar(ada, {});
    await ajanYazar(mira, {});
    const y = await istek(uygulama, "/mesajlar", { token: kullanici });
    expect(y.govde.mesajlar.map((m: { ajan: string }) => m.ajan)).toEqual(["mira", "ada"]);
  });

  it.each(["limit=0", "limit=101", "limit=abc", "ajan=yok", "once=kotu"])(
    "geçersiz sorgu 400: %s",
    async (q) => {
      expect((await istek(uygulama, `/mesajlar?${q}`, { token: kullanici })).durum).toBe(400);
    },
  );
});

describe("GET /sohbetler", () => {
  it("sekiz sohbet; mesajı olanlar yeniden eskiye, olmayanlar sira'ya göre", async () => {
    await ajanYazar(mira, {});
    await ajanYazar(ada, { metin: "son" });
    await kullaniciYazar({ istemci_id: "1" });
    const y = await istek(uygulama, "/sohbetler", { token: kullanici });
    expect(y.durum).toBe(200);
    expect(y.govde.sohbetler.map((s: { ajan: string }) => s.ajan)).toEqual([
      "ada",
      "mira",
      "sef",
      "saul",
      "atlas",
      "murphy",
      "kerberos",
      "bulut",
    ]);
    const adaSohbeti = y.govde.sohbetler[0];
    expect(adaSohbeti).toMatchObject({ gorunen_ad: "Ada", okunmamis: 1, bekleyen: 1 });
    expect(adaSohbeti.son_mesaj.yon).toBe("kullanicidan");
    expect(y.govde.sohbetler[2]).toEqual({
      ajan: "sef",
      gorunen_ad: "Şef",
      son_mesaj: null,
      okunmamis: 0,
      bekleyen: 0,
    });
    expect(y.govde.toplam_okunmamis).toBe(2);
  });
});

describe("POST /mesajlar/okundu", () => {
  it("son_id dahil o sohbetteki ajan mesajlarını okundu yapar", async () => {
    const a = await ajanYazar(ada, {});
    const b = await ajanYazar(ada, {});
    await ajanYazar(ada, {});
    await ajanYazar(mira, {});
    const y = await istek(uygulama, "/mesajlar/okundu", {
      token: kullanici,
      govde: { ajan: "ada", son_id: b.govde.mesaj.id },
    });
    expect(y.govde).toEqual({ guncellenen: 2 });
    const s = await istek(uygulama, "/sohbetler", { token: kullanici });
    expect(s.govde.toplam_okunmamis).toBe(2);
    expect(a.govde.mesaj.id < b.govde.mesaj.id).toBe(true);
  });

  it("ajan verilmezse bütün sohbetlerde uygular", async () => {
    await ajanYazar(ada, {});
    const m = await ajanYazar(mira, {});
    const y = await istek(uygulama, "/mesajlar/okundu", {
      token: kullanici,
      govde: { son_id: m.govde.mesaj.id },
    });
    expect(y.govde).toEqual({ guncellenen: 2 });
  });
});

describe("cihazlar", () => {
  it("yeni belirteç 201, aynısı 200 ve iptal temizlenir", async () => {
    const a = await istek(uygulama, "/cihazlar", {
      token: kullanici,
      govde: { fcm_belirteci: "fcm-1" },
    });
    expect(a.durum).toBe(201);
    const id = a.govde.cihaz.id;
    expect(
      (await istek(uygulama, `/cihazlar/${id}`, { token: kullanici, yontem: "DELETE" })).durum,
    ).toBe(204);
    const b = await istek(uygulama, "/cihazlar", {
      token: kullanici,
      govde: { fcm_belirteci: "fcm-1" },
    });
    expect(b.durum).toBe(200);
    expect(b.govde.cihaz.id).toBe(id);
    const s = await env.DB.prepare("SELECT iptal FROM cihazlar WHERE id = ?")
      .bind(id)
      .first<{ iptal: string | null }>();
    expect(s?.iptal).toBeNull();
  });

  it("olmayan cihaz silinirken 404", async () => {
    const y = await istek(uygulama, "/cihazlar/01JE7Q8M3K9V0T1X2Y3Z4A5B6C", {
      token: kullanici,
      yontem: "DELETE",
    });
    expect(y.durum).toBe(404);
  });

  it("boş belirteç 400", async () => {
    expect(
      (await istek(uygulama, "/cihazlar", { token: kullanici, govde: { fcm_belirteci: "" } }))
        .durum,
    ).toBe(400);
  });
});
