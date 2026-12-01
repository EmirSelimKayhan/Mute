/** Kullanıcı (telefon) uçları: docs/api.md Bölüm 3. */
import {
  CihazKayitIstekSema,
  KullaniciMesajGonderIstekSema,
  MesajlarSorguSema,
  OkunduIstekSema,
  UlidSema,
} from "@mute/ortak";
import { Hono } from "hono";
import { cihazIptal, cihazKaydet } from "../cihazlar";
import { bulunamadi, dogrula } from "../hata";
import { kimlikGerekli } from "../kimlik";
import { kullaniciMesajiKaydet, mesajSayfasi, okunduIsaretle, sohbetler } from "../mesajlar";
import type { HonoOrtam } from "../ortam";
import { govdeOku } from "./ortak";

export const kullaniciRotalari = new Hono<HonoOrtam>();

// Kök altına bağlandığı için ara katman tek tek uçlara eklenir (bilinmeyen uçlar 404 kalsın).
const kullanici = kimlikGerekli("kullanici");

kullaniciRotalari.get("/sohbetler", kullanici, async (c) => c.json(await sohbetler(c.env.DB)));

kullaniciRotalari.get("/mesajlar", kullanici, async (c) => {
  const sorgu = dogrula(MesajlarSorguSema, c.req.query());
  return c.json(await mesajSayfasi(c.env.DB, sorgu));
});

kullaniciRotalari.post("/mesajlar", kullanici, async (c) => {
  const istek = dogrula(KullaniciMesajGonderIstekSema, await govdeOku(c));
  const { mesaj, yeni } = await kullaniciMesajiKaydet(c.env.DB, istek, c.get("bag").simdi());
  return c.json({ mesaj }, yeni ? 201 : 200);
});

kullaniciRotalari.post("/mesajlar/okundu", kullanici, async (c) => {
  const { ajan, son_id } = dogrula(OkunduIstekSema, await govdeOku(c));
  return c.json({
    guncellenen: await okunduIsaretle(c.env.DB, ajan, son_id, c.get("bag").simdi()),
  });
});

kullaniciRotalari.post("/cihazlar", kullanici, async (c) => {
  const { fcm_belirteci } = dogrula(CihazKayitIstekSema, await govdeOku(c));
  const { id, yeni } = await cihazKaydet(c.env.DB, fcm_belirteci, c.get("bag").simdi());
  return c.json({ cihaz: { id } }, yeni ? 201 : 200);
});

kullaniciRotalari.delete("/cihazlar/:id", kullanici, async (c) => {
  const id = c.req.param("id");
  if (!UlidSema.safeParse(id).success) throw bulunamadi("cihaz bulunamadı");
  await cihazIptal(c.env.DB, id, c.get("bag").simdi());
  return c.body(null, 204);
});
