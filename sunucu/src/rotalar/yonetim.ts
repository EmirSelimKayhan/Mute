/** Yönetim uçları: docs/api.md Bölüm 4. Yalnızca YONETIM_ANAHTARI ile. */
import { type Ajan, AjanSema, UlidSema } from "@mute/ortak";
import { Hono } from "hono";
import { anahtarIptal, anahtarYenile } from "../anahtarlar";
import { cihazIptal, cihazListesi } from "../cihazlar";
import { bulunamadi } from "../hata";
import { kimlikGerekli } from "../kimlik";
import type { HonoOrtam } from "../ortam";

export const yonetimRotalari = new Hono<HonoOrtam>();

yonetimRotalari.use(kimlikGerekli("yonetim"));

function ajanParametresi(deger: string): Ajan {
  const sonuc = AjanSema.safeParse(deger);
  if (!sonuc.success) throw bulunamadi("ajan bulunamadı");
  return sonuc.data;
}

yonetimRotalari.post("/ajanlar/:ajan/anahtar", async (c) => {
  const ajan = ajanParametresi(c.req.param("ajan"));
  c.header("Cache-Control", "no-store");
  return c.json(await anahtarYenile(c.env.DB, ajan, c.get("bag").simdi()), 201);
});

yonetimRotalari.delete("/ajanlar/:ajan/anahtar", async (c) => {
  await anahtarIptal(c.env.DB, ajanParametresi(c.req.param("ajan")), c.get("bag").simdi());
  return c.body(null, 204);
});

yonetimRotalari.get("/cihazlar", async (c) => c.json({ cihazlar: await cihazListesi(c.env.DB) }));

yonetimRotalari.delete("/cihazlar/:id", async (c) => {
  const id = c.req.param("id");
  if (!UlidSema.safeParse(id).success) throw bulunamadi("cihaz bulunamadı");
  await cihazIptal(c.env.DB, id, c.get("bag").simdi());
  return c.body(null, 204);
});
