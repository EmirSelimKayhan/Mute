import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ajanAnahtariEkle, firebaseTokeni, istek, uygulamaKur, YONETIM } from "./yardimci";

const uygulama = uygulamaKur();

describe("yönetim: anahtarlar", () => {
  it("yeni anahtar üretir, eskisini iptal eder, yalnızca özet saklanır", async () => {
    const eski = await ajanAnahtariEkle("ada");
    const y = await istek(uygulama, "/yonetim/ajanlar/ada/anahtar", {
      token: YONETIM,
      yontem: "POST",
    });
    expect(y.durum).toBe(201);
    expect(y.govde.ajan).toBe("ada");
    expect(y.govde.anahtar).toMatch(/^mute_ada_[A-Za-z0-9_-]{43}$/);
    expect(y.govde.onek).toBe(y.govde.anahtar.slice(0, 12));

    expect((await istek(uygulama, "/ajan/ben", { token: eski })).durum).toBe(401);
    expect((await istek(uygulama, "/ajan/ben", { token: y.govde.anahtar })).durum).toBe(200);

    const { results } = await env.DB.prepare("SELECT ozet FROM ajan_anahtarlari").all<{
      ozet: string;
    }>();
    for (const s of results) expect(s.ozet).not.toContain("mute_");
  });

  it("anahtar iptali sonrası ajan 401 alır", async () => {
    const anahtar = await ajanAnahtariEkle("ada");
    const y = await istek(uygulama, "/yonetim/ajanlar/ada/anahtar", {
      token: YONETIM,
      yontem: "DELETE",
    });
    expect(y.durum).toBe(204);
    expect((await istek(uygulama, "/ajan/ben", { token: anahtar })).durum).toBe(401);
  });

  it("bilinmeyen ajan 404", async () => {
    const y = await istek(uygulama, "/yonetim/ajanlar/yok/anahtar", {
      token: YONETIM,
      yontem: "POST",
    });
    expect(y.durum).toBe(404);
  });

  it("kullanıcı token'ı yönetim ucunda 403", async () => {
    const y = await istek(uygulama, "/yonetim/ajanlar/ada/anahtar", {
      token: await firebaseTokeni(),
      yontem: "POST",
    });
    expect(y.durum).toBe(403);
  });
});

describe("yönetim: cihazlar", () => {
  it("listeler (belirteç dönmez) ve iptal eder", async () => {
    const kullanici = await firebaseTokeni();
    const c = await istek(uygulama, "/cihazlar", {
      token: kullanici,
      govde: { fcm_belirteci: "gizli-fcm" },
    });
    const liste = await istek(uygulama, "/yonetim/cihazlar", { token: YONETIM });
    expect(liste.govde.cihazlar).toHaveLength(1);
    expect(JSON.stringify(liste.govde)).not.toContain("gizli-fcm");
    expect(Object.keys(liste.govde.cihazlar[0]).sort()).toEqual([
      "id",
      "iptal",
      "olusturma",
      "son_gorulme",
    ]);
    const sil = await istek(uygulama, `/yonetim/cihazlar/${c.govde.cihaz.id}`, {
      token: YONETIM,
      yontem: "DELETE",
    });
    expect(sil.durum).toBe(204);
    const sonra = await istek(uygulama, "/yonetim/cihazlar", { token: YONETIM });
    expect(sonra.govde.cihazlar[0].iptal).not.toBeNull();
  });
});
