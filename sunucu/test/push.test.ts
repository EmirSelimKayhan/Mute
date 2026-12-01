import { env } from "cloudflare:test";
import { exportPKCS8, generateKeyPair } from "jose";
import { beforeEach, describe, expect, it } from "vitest";
import { bildirimMesaji } from "../src/push";
import {
  ajanAnahtariEkle,
  type Cagri,
  firebaseTokeni,
  istek,
  sahteFetch,
  uygulamaKur,
} from "./yardimci";

const { privateKey } = await generateKeyPair("RS256", { extractable: true });
const SERVIS_HESABI = JSON.stringify({
  client_email: "push@mute-test.iam.gserviceaccount.com",
  private_key: await exportPKCS8(privateKey),
  token_uri: "https://oauth2.googleapis.com/token",
});
const ortam = { FCM_SERVIS_HESABI: SERVIS_HESABI };

type FcmYanit = (belirtec: string) => Response | undefined;

function kur(fcmYanit: FcmYanit = () => undefined, baslangic = Date.now()) {
  let zaman = baslangic;
  const sahte = sahteFetch((url, init) => {
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return Response.json({ access_token: "erisim-1", expires_in: 3600 });
    }
    const govde = JSON.parse(String(init.body));
    return fcmYanit(govde.message.token);
  });
  const uygulama = uygulamaKur({ fetch: sahte.fn, simdi: () => zaman });
  return {
    uygulama,
    cagrilar: sahte.cagrilar,
    ilerlet: (ms: number) => {
      zaman += ms;
    },
  };
}

const fcmCagrilari = (c: Cagri[]) => c.filter((x) => x.url.includes("fcm.googleapis.com"));
const fcmGovdeleri = (c: Cagri[]) =>
  fcmCagrilari(c).map((x) => JSON.parse(String(x.init.body)).message);

async function cihazEkle(belirtec: string) {
  const k = await firebaseTokeni();
  await istek(uygulamaKur(), "/cihazlar", { token: k, govde: { fcm_belirteci: belirtec } });
}

let ada: string;
beforeEach(async () => {
  ada = await ajanAnahtariEkle("ada");
});

describe("bildirimMesaji (api.md Bölüm 5 tablosu)", () => {
  const temel = {
    id: "01JE7Q8M3K9V0T1X2Y3Z4A5B6C",
    ajan: "ada" as const,
    yon: "ajandan" as const,
    yanit_id: null,
    olusturma: "2026-12-01T10:00:00.000Z",
    alinma: null,
    okunma: null,
  };

  it("onay-gerekiyor: onemli kanal, HIGH, başlık ek alır, tag mesaj kimliği", () => {
    const m = bildirimMesaji({ ...temel, tip: "onay-gerekiyor", metin: "Onay?", karar: null });
    expect(m.android.priority).toBe("HIGH");
    expect(m.android.notification).toMatchObject({
      title: "Ada · Onay gerekiyor",
      body: "Onay?",
      channel_id: "onemli",
      tag: temel.id,
      default_sound: true,
    });
    expect(m.data).toEqual({ tur: "yeni_mesaj", ajan: "ada", mesaj_id: temel.id });
  });

  it.each([
    ["soru", "onemli", "HIGH"],
    ["hata", "onemli", "HIGH"],
    ["bilgi", "normal", "HIGH"],
    ["tamamlandi", "normal", "HIGH"],
    ["ilerleme", "sessiz", "NORMAL"],
  ] as const)("%s -> kanal %s, öncelik %s", (tip, kanal, oncelik) => {
    const m = bildirimMesaji({ ...temel, tip, metin: "x" });
    expect(m.android.notification.channel_id).toBe(kanal);
    expect(m.android.priority).toBe(oncelik);
    expect(m.android.notification.title).toBe("Ada");
  });

  it("ilerleme sessizdir ve tag ilerleme-<ajan>", () => {
    const m = bildirimMesaji({ ...temel, tip: "ilerleme", metin: "x" });
    expect(m.android.notification.tag).toBe("ilerleme-ada");
    expect(m.android.notification).not.toHaveProperty("default_sound");
  });

  it("gövde ilk 200 karakterdir (çok baytlı karakter bölünmez)", () => {
    const m = bildirimMesaji({ ...temel, tip: "bilgi", metin: "ğ".repeat(150) + "😀".repeat(100) });
    expect(Array.from(m.android.notification.body)).toHaveLength(200);
  });
});

describe("push gönderimi", () => {
  it("ajan mesajı iptal edilmemiş bütün cihazlara gider; belirteç önbelleğe alınır", async () => {
    await cihazEkle("cihaz-a");
    await cihazEkle("cihaz-b");
    const { uygulama, cagrilar } = kur();
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "selam" },
      ortam,
    });
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "iki" },
      ortam,
    });

    expect(cagrilar.filter((c) => c.url.includes("oauth2")).length).toBe(1);
    const fcm = fcmCagrilari(cagrilar);
    expect(fcm).toHaveLength(4);
    expect(fcm[0]?.url).toBe("https://fcm.googleapis.com/v1/projects/mute-test/messages:send");
    expect(new Headers(fcm[0]?.init.headers).get("Authorization")).toBe("Bearer erisim-1");
    expect(
      fcmGovdeleri(cagrilar)
        .map((m) => m.token)
        .sort(),
    ).toEqual(["cihaz-a", "cihaz-a", "cihaz-b", "cihaz-b"]);
  });

  it("OAuth isteği RS256 imzalı JWT taşır", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama, cagrilar } = kur();
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
      ortam,
    });
    const oauth = cagrilar.find((c) => c.url.includes("oauth2"));
    const form = new URLSearchParams(String(oauth?.init.body));
    expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:jwt-bearer");
    const [baslik, yuk] = (form.get("assertion") ?? "").split(".");
    expect(JSON.parse(atob(baslik ?? ""))).toMatchObject({ alg: "RS256" });
    expect(JSON.parse(atob((yuk ?? "").replace(/-/g, "+").replace(/_/g, "/")))).toMatchObject({
      iss: "push@mute-test.iam.gserviceaccount.com",
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
    });
  });

  it("iptal edilmiş cihaza gönderilmez; cihaz yoksa OAuth bile çağrılmaz", async () => {
    const { uygulama, cagrilar } = kur();
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
      ortam,
    });
    expect(cagrilar).toHaveLength(0);
  });

  it("ilerleme mesajları 10 dakikada en fazla bir push üretir, mesajlar yine kaydedilir", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama, cagrilar, ilerlet } = kur();
    const gonder = () =>
      istek(uygulama, "/ajan/mesajlar", {
        token: ada,
        govde: { tip: "ilerleme", metin: "%" },
        ortam,
      });
    expect((await gonder()).durum).toBe(201);
    ilerlet(60_000);
    expect((await gonder()).durum).toBe(201);
    ilerlet(9 * 60_000 - 1);
    await gonder();
    expect(fcmCagrilari(cagrilar)).toHaveLength(1);
    ilerlet(1);
    await gonder();
    expect(fcmCagrilari(cagrilar)).toHaveLength(2);
    // başka tip ve başka ajan sınırdan etkilenmez
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
      ortam,
    });
    expect(fcmCagrilari(cagrilar)).toHaveLength(3);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM mesajlar").first<{ n: number }>();
    expect(n?.n).toBe(5);
  });

  it("UNREGISTERED dönen cihaz iptal edilir, diğeri kalır", async () => {
    await cihazEkle("olu");
    await cihazEkle("canli");
    const { uygulama } = kur((belirtec) =>
      belirtec === "olu"
        ? Response.json(
            {
              error: {
                status: "NOT_FOUND",
                message: "Requested entity was not found.",
                details: [
                  {
                    "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
                    errorCode: "UNREGISTERED",
                  },
                ],
              },
            },
            { status: 404 },
          )
        : undefined,
    );
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
      ortam,
    });
    const { results } = await env.DB.prepare(
      "SELECT fcm_belirteci, iptal FROM cihazlar ORDER BY fcm_belirteci",
    ).all<{
      fcm_belirteci: string;
      iptal: string | null;
    }>();
    expect(results.find((r) => r.fcm_belirteci === "olu")?.iptal).not.toBeNull();
    expect(results.find((r) => r.fcm_belirteci === "canli")?.iptal).toBeNull();
  });

  it("belirteçle ilgisiz INVALID_ARGUMENT cihazı iptal etmez", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama } = kur(() =>
      Response.json(
        { error: { status: "INVALID_ARGUMENT", message: "Invalid JSON payload" } },
        { status: 400 },
      ),
    );
    await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
      ortam,
    });
    const s = await env.DB.prepare("SELECT iptal FROM cihazlar").first<{ iptal: string | null }>();
    expect(s?.iptal).toBeNull();
  });

  it("FCM hatası ajanın isteğini bozmaz", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama } = kur(() => new Response("patladı", { status: 500 }));
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "hata", metin: "x" },
      ortam,
    });
    expect(y.durum).toBe(201);
  });

  it("servis hesabı tanımlı değilse push atlanır, mesaj kaydedilir", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama, cagrilar } = kur();
    const y = await istek(uygulama, "/ajan/mesajlar", {
      token: ada,
      govde: { tip: "bilgi", metin: "x" },
    });
    expect(y.durum).toBe(201);
    expect(cagrilar).toHaveLength(0);
  });

  it("tekrar istek (aynı istemci_id) ikinci push üretmez", async () => {
    await cihazEkle("cihaz-a");
    const { uygulama, cagrilar } = kur();
    const govde = { tip: "bilgi", metin: "x", istemci_id: "tekrar" };
    await istek(uygulama, "/ajan/mesajlar", { token: ada, govde, ortam });
    await istek(uygulama, "/ajan/mesajlar", { token: ada, govde, ortam });
    expect(fcmCagrilari(cagrilar)).toHaveLength(1);
  });

  it("alindi işaretlenince yalnızca veri taşıyan durum_degisti sinyali gider", async () => {
    await cihazEkle("cihaz-a");
    const kullanici = await firebaseTokeni();
    const k = await istek(uygulamaKur(), "/mesajlar", {
      token: kullanici,
      govde: { ajan: "ada", tip: "metin", metin: "x", istemci_id: "1" },
    });
    const { uygulama, cagrilar } = kur();
    await istek(uygulama, "/ajan/gelen/alindi", {
      token: ada,
      govde: { idler: [k.govde.mesaj.id] },
      ortam,
    });
    const [m] = fcmGovdeleri(cagrilar);
    expect(m.data).toEqual({ tur: "durum_degisti", ajan: "ada" });
    expect(m.notification).toBeUndefined();
    expect(m.android.notification).toBeUndefined();

    // hiçbir şey güncellenmezse sinyal yok
    await istek(uygulama, "/ajan/gelen/alindi", {
      token: ada,
      govde: { idler: [k.govde.mesaj.id] },
      ortam,
    });
    expect(fcmCagrilari(cagrilar)).toHaveLength(1);
  });
});
