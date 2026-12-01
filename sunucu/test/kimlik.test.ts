import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ajanAnahtariEkle, firebaseTokeni, istek, uygulamaKur, YONETIM } from "./yardimci";

const uygulama = uygulamaKur();

describe("kimlik: başlık", () => {
  it("başlık yoksa 401 kimlik_yok", async () => {
    const y = await istek(uygulama, "/ajan/ben");
    expect(y.durum).toBe(401);
    expect(y.govde.hata.kod).toBe("kimlik_yok");
  });

  it("Bearer olmayan başlık 401", async () => {
    const yanit = await uygulama.fetch(
      new Request("http://localhost/v1/ajan/ben", { headers: { Authorization: "Basic abc" } }),
      env,
    );
    expect(yanit.status).toBe(401);
  });
});

describe("kimlik: ajan anahtarı (kabul kriteri 6)", () => {
  it("geçerli anahtarla ajan kendini görür", async () => {
    const anahtar = await ajanAnahtariEkle("ada");
    const y = await istek(uygulama, "/ajan/ben", { token: anahtar });
    expect(y.durum).toBe(200);
    expect(y.govde).toEqual({ ajan: "ada", gorunen_ad: "Ada" });
  });

  it("bilinmeyen anahtar 401", async () => {
    await ajanAnahtariEkle("ada");
    const sahte = `mute_ada_${"A".repeat(43)}`;
    const y = await istek(uygulama, "/ajan/ben", { token: sahte });
    expect(y.durum).toBe(401);
    expect(y.govde.hata.kod).toBe("kimlik_yok");
  });

  it("iptal edilmiş anahtar 401", async () => {
    const anahtar = await ajanAnahtariEkle("ada", "2026-12-01T00:00:00.000Z");
    const y = await istek(uygulama, "/ajan/ben", { token: anahtar });
    expect(y.durum).toBe(401);
  });

  it("anahtarın önekindeki ajan adı değiştirilerek başka ajan olunamaz", async () => {
    const anahtar = await ajanAnahtariEkle("mira");
    const sahte = anahtar.replace("mute_mira_", "mute_ada_");
    const y = await istek(uygulama, "/ajan/ben", { token: sahte });
    expect(y.durum).toBe(401);
  });

  it("bir ajan başka ajan adına yazamaz: gövdedeki ajan alanı yok sayılır", async () => {
    const anahtar = await ajanAnahtariEkle("mira");
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: anahtar,
      govde: { ajan: "ada", tip: "bilgi", metin: "ben ada'yım" },
    });
    expect(y.durum).toBe(201);
    expect(y.govde.mesaj.ajan).toBe("mira");
    const ada = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM mesajlar WHERE ajan_id = 'ada'",
    ).first<{
      n: number;
    }>();
    expect(ada?.n).toBe(0);
  });

  it("ajan anahtarı kullanıcı ucunda 403", async () => {
    const anahtar = await ajanAnahtariEkle("ada");
    const y = await istek(uygulama, "/sohbetler", { token: anahtar });
    expect(y.durum).toBe(403);
    expect(y.govde.hata.kod).toBe("yetki_yok");
  });

  it("ajan anahtarı yönetim ucunda 403", async () => {
    const anahtar = await ajanAnahtariEkle("ada");
    const y = await istek(uygulama, "/yonetim/cihazlar", { token: anahtar });
    expect(y.durum).toBe(403);
  });

  it("son_kullanim güncellenir", async () => {
    const anahtar = await ajanAnahtariEkle("ada");
    await istek(uygulama, "/ajan/ben", { token: anahtar });
    const satir = await env.DB.prepare(
      "SELECT son_kullanim FROM ajan_anahtarlari WHERE ajan_id = 'ada'",
    ).first<{ son_kullanim: string | null }>();
    expect(satir?.son_kullanim).not.toBeNull();
  });
});

describe("kimlik: yönetim anahtarı", () => {
  it("doğru yönetim anahtarı yönetim ucuna girer", async () => {
    const y = await istek(uygulama, "/yonetim/cihazlar", { token: YONETIM });
    expect(y.durum).toBe(200);
  });

  it("yanlış yönetim anahtarı 401", async () => {
    const y = await istek(uygulama, "/yonetim/cihazlar", { token: `${YONETIM}x` });
    expect(y.durum).toBe(401);
  });

  it("yönetim anahtarı kullanıcı ucunda 403", async () => {
    const y = await istek(uygulama, "/sohbetler", { token: YONETIM });
    expect(y.durum).toBe(403);
  });

  it("yönetim anahtarı ajan mesaj ucunda 403 (ajan adına yazamaz)", async () => {
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: YONETIM,
      govde: { tip: "bilgi", metin: "x" },
    });
    expect(y.durum).toBe(403);
  });
});

describe("kimlik: Firebase ID token", () => {
  it("geçerli token kullanıcı ucuna girer", async () => {
    const y = await istek(uygulama, "/sohbetler", { token: await firebaseTokeni() });
    expect(y.durum).toBe(200);
  });

  it("e-posta büyük/küçük harf farkı önemsenmez", async () => {
    const token = await firebaseTokeni({ email: "SAHIP@example.COM" });
    expect((await istek(uygulama, "/sohbetler", { token })).durum).toBe(200);
  });

  it("süresi dolmuş token 401", async () => {
    const token = await firebaseTokeni({}, -60);
    const y = await istek(uygulama, "/sohbetler", { token });
    expect(y.durum).toBe(401);
    expect(y.govde.hata.kod).toBe("kimlik_yok");
  });

  it("bozuk token 401", async () => {
    expect((await istek(uygulama, "/sohbetler", { token: "abc.def.ghi" })).durum).toBe(401);
  });

  it("izinli olmayan e-posta 403", async () => {
    const token = await firebaseTokeni({ email: "baskasi@example.com" });
    expect((await istek(uygulama, "/sohbetler", { token })).durum).toBe(403);
  });

  it("doğrulanmamış e-posta 403", async () => {
    const token = await firebaseTokeni({ email_verified: false });
    expect((await istek(uygulama, "/sohbetler", { token })).durum).toBe(403);
  });

  it("başka projenin token'ı (aud) 403", async () => {
    const token = await firebaseTokeni({ aud: "baska-proje" });
    expect((await istek(uygulama, "/sohbetler", { token })).durum).toBe(403);
  });

  it("Firebase token ajan ucunda 403", async () => {
    const y = await istek(uygulama, "/ajan/ben", { token: await firebaseTokeni() });
    expect(y.durum).toBe(403);
  });
});

describe("kimlik: yerel test kısayolu (Kerberos incelemesi)", () => {
  const ortam = { YEREL_TEST_KULLANICI: "yerel-gizli-deger" };
  const token = "yerel_test_yerel-gizli-deger";

  it("ortam değişkeni tanımlı ve istek localhost'a geliyorsa kullanıcı sayılır", async () => {
    expect((await istek(uygulama, "/sohbetler", { token, ortam })).durum).toBe(200);
  });

  it("ortam değişkeni tanımlı değilse çalışmaz", async () => {
    expect((await istek(uygulama, "/sohbetler", { token })).durum).toBe(401);
  });

  it("localhost dışındaki adreste (üretim) değişken tanımlı olsa bile çalışmaz", async () => {
    const y = await istek(uygulama, "/sohbetler", {
      token,
      ortam,
      adres: "https://mute-sunucu.ornek.workers.dev",
    });
    expect(y.durum).toBe(401);
  });

  it("yanlış değer 401", async () => {
    expect((await istek(uygulama, "/sohbetler", { token: "yerel_test_yanlis", ortam })).durum).toBe(
      401,
    );
  });

  it("ajan uçlarında kullanılamaz", async () => {
    expect((await istek(uygulama, "/ajan/ben", { token, ortam })).durum).toBe(403);
  });
});
