/**
 * Mute API girişi. Sözleşme: docs/api.md. Uçları Atlas uygular.
 * Önerilen modül sınırları:
 *   kimlik.ts  : Bearer değerini ayırt eder (yönetim / ajan / Firebase) ve doğrular
 *   mesajlar.ts: mesaj kaydı, kuyruk, karar kuralları (D1 sorguları)
 *   push.ts    : FCM HTTP v1 gönderimi, erişim belirteci önbelleği, ilerleme sınırı
 *   rotalar/   : ajan, kullanıcı ve yönetim uçları (Hono)
 */
import { Hono } from "hono";
import type { Ortam } from "./ortam";

export const SURUM = "0.1.0";

const uygulama = new Hono<{ Bindings: Ortam }>().basePath("/v1");

uygulama.get("/saglik", (c) => c.json({ durum: "ok", surum: SURUM }));

uygulama.notFound((c) =>
  c.json({ hata: { kod: "bulunamadi", mesaj: "uç bulunamadı" } }, 404),
);

uygulama.onError((hata, c) => {
  console.error(hata);
  return c.json({ hata: { kod: "sunucu_hatasi", mesaj: "beklenmeyen hata" } }, 500);
});

export default uygulama;
