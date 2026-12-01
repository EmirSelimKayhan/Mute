/** Hono uygulamasını bağımlılıklarıyla kurar. Testler bağımlılıkları taklit ederek kurar. */
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { gecersizIstek, HttpHata } from "./hata";
import type { Bagimliliklar, HonoOrtam } from "./ortam";
import { ajanRotalari } from "./rotalar/ajan";
import { kullaniciRotalari } from "./rotalar/kullanici";
import { yonetimRotalari } from "./rotalar/yonetim";

export type { Bagimliliklar } from "./ortam";

export const SURUM = "0.1.0";
/** 8000 karakterlik metin UTF-8'de en fazla ~32 KB eder; 64 KB üstü gövde reddedilir. */
const GOVDE_AZAMI_BAYT = 64 * 1024;

export function uygulamaOlustur(
  bag: Partial<Bagimliliklar> & Pick<Bagimliliklar, "firebaseAnahtarlari">,
) {
  const tamBag: Bagimliliklar = {
    fetch: (...a) => fetch(...a),
    simdi: () => Date.now(),
    ...bag,
  };
  const uygulama = new Hono<HonoOrtam>().basePath("/v1");

  uygulama.use(async (c, next) => {
    c.set("bag", tamBag);
    await next();
  });
  uygulama.use(
    bodyLimit({
      maxSize: GOVDE_AZAMI_BAYT,
      onError: () => {
        throw gecersizIstek("gövde çok büyük");
      },
    }),
  );

  uygulama.get("/saglik", (c) => c.json({ durum: "ok", surum: SURUM }));
  uygulama.route("/ajan", ajanRotalari);
  uygulama.route("/yonetim", yonetimRotalari);
  uygulama.route("/", kullaniciRotalari);

  uygulama.notFound((c) => c.json({ hata: { kod: "bulunamadi", mesaj: "uç bulunamadı" } }, 404));

  uygulama.onError((hata, c) => {
    if (hata instanceof HttpHata) return c.json(hata.govde(), hata.durum);
    console.error(hata);
    return c.json({ hata: { kod: "sunucu_hatasi", mesaj: "beklenmeyen hata" } }, 500);
  });

  return uygulama;
}
